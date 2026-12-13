import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, linkSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath } from "node:url";
import {
  CliError, DeadlineError, createProvider, invocationClock, numberOption, parseChoice,
  parseCli, readJson, reportError,
} from "./cli.mjs";
import { createAgents, decisionInput, isComplete, modelFamily, rebuildSummary, roundInputs, updateSummary } from "./game.mjs";
import { buildPrompt } from "./prompt.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const HARNESS = join(ROOT, "tools/naming-game");
const runKeys = ["models", "committed", "initialConvention", "pool", "memoryLength", "seed", "maxRounds", "holdRounds"];
const modelPattern = /^[a-z0-9][a-z0-9._-]*:[a-z0-9][a-z0-9._-]*$/;
const namePattern = /^[A-Za-z0-9]{1,24}$/;

function harnessFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return harnessFiles(path);
    return entry.name.endsWith(".mjs") && !entry.name.endsWith(".test.mjs") ? [relative(ROOT, path)] : [];
  });
}

function harnessFacts() {
  const hash = createHash("sha256");
  for (const path of harnessFiles(HARNESS).sort()) {
    hash.update(path).update("\0").update(readFileSync(join(ROOT, path), "utf8")).update("\0");
  }
  const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
  return {
    commit: git("rev-parse", "HEAD"), dirty: Boolean(git("status", "--porcelain", "--", "tools/naming-game")),
    digest: `sha256:${hash.digest("hex")}`,
  };
}

function buildConfig(input) {
  function requireConfig(ok, field) {
    if (!ok) throw new CliError(2, `Invalid config field: ${field}.`);
  }
  const integer = (value, min) => Number.isSafeInteger(value) && value >= min;
  requireConfig(typeof input?.id === "string" && /^[a-z0-9][a-z0-9-]*$/.test(input.id), "id");
  requireConfig(typeof input.title === "string" && /^\S.*$/.test(input.title), "title");
  const { models, pool, committed, initialConvention, memoryLength, seed, maxRounds, holdRounds } = input;
  requireConfig(Array.isArray(models) && models.length > 0 && models.every((model) =>
    typeof model?.name === "string" && modelPattern.test(model.name) && integer(model.count, 1) &&
    Object.keys(model).length === 2), "models");
  requireConfig(new Set(models.map(({ name }) => name)).size === models.length, "models (duplicate name)");
  requireConfig(Array.isArray(pool) && pool.length >= 2 && new Set(pool).size === pool.length &&
    pool.every((name) => typeof name === "string" && namePattern.test(name)), "pool");
  requireConfig(committed === null || (pool.includes(committed?.name) && integer(committed.count, 1) &&
    Object.keys(committed).length === 2), "committed");
  requireConfig(initialConvention === null || pool.includes(initialConvention), "initialConvention");
  for (const [field, value, minimum] of [["memoryLength", memoryLength, 1], ["seed", seed, 0],
    ["maxRounds", maxRounds, 1], ["holdRounds", holdRounds, 0]]) {
    requireConfig(integer(value, minimum), field);
  }
  const population = models.reduce((total, { count }) => total + count, committed?.count ?? 0);
  requireConfig(integer(population, 2) && population % 2 === 0, "population (must be even)");
  return {
    population, models: models.map(({ name, count }) => ({ name, count })),
    committed: committed === null ? null : { name: committed.name, count: committed.count },
    initialConvention, pool, memoryLength, seed, maxRounds, holdRounds,
    payoff: { match: 100, mismatch: -50 },
    convergence: { windowInteractions: 3 * population, threshold: 0.95 },
    generation: {
      temperature: 0.5, topK: 10, numCtx: 4096, maxAttempts: 3,
      models: Object.fromEntries(models.map(({ name }) => [name, modelFamily(name) === "gpt-oss" ?
        { numPredict: 512, think: "low" } : { numPredict: 64, think: false }])),
    },
    solo: { minBytes: 40000000000 },
    promptExample: buildPrompt({ pool, memory: [], interactionNumber: 1 }),
  };
}

function save(path, recording, create = false) {
  const temp = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temp, `${JSON.stringify(recording, null, 2)}\n`, { flag: "wx" });
    if (create) {
      try {
        linkSync(temp, path);
      } catch (error) {
        if (error.code === "EEXIST") throw new CliError(2, "Output was created by another invocation.");
        throw error;
      }
    } else {
      renameSync(temp, path);
    }
  } finally {
    rmSync(temp, { force: true });
  }
}

function checkResume(recording, input, provider, harness) {
  const { provenance, config } = recording;
  if (recording.id !== input?.id) throw new CliError(4, "Cannot resume: config id changed.");
  for (const key of runKeys) {
    if (!isDeepStrictEqual(config[key], input[key])) throw new CliError(4, `Cannot resume: config ${key} changed.`);
  }
  const recordedProvider = provenance.ollamaVersion === "stub" ? "stub" : "ollama";
  if (recordedProvider !== provider) throw new CliError(4, "Cannot resume: provider changed.");
  if (provenance.harness.digest !== harness.digest) throw new CliError(4, "Cannot resume: harness digest changed.");
}

function newRecording(input, config, harness, facts, startedAt, provider) {
  const synthetic = provider === "stub";
  return {
    format: "naming-game-recording", formatVersion: 1, id: input.id, title: input.title,
    synthetic, status: "running", config,
    provenance: {
      harness, ollamaVersion: facts.version, models: facts.models, startedAt, finishedAt: null,
      invocations: [], modelSeconds: 0, note: synthetic ? "Synthetic run with scripted agents." : null,
    },
    agents: createAgents(config), rounds: [], summary: null,
  };
}

async function choose(recording, round, agent, pool, provider, clock) {
  let seconds = 0;
  let loadSeconds = 0;
  let lastError;
  const maxAttempts = recording.config.generation.maxAttempts;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const input = decisionInput(recording, round, agent.id, pool, attempt);
    const start = clock.elapsed();
    try {
      const response = await provider.decide(input);
      loadSeconds += response.loadSeconds;
      const { value, error } = parseChoice(response.content, pool);
      if (value !== undefined) {
        return { value, attempts: attempt, seconds: seconds + clock.elapsed() - start, loadSeconds };
      }
      lastError = error;
    } catch (error) {
      if (error instanceof DeadlineError) throw error;
      lastError = error.message;
    }
    seconds += clock.elapsed() - start;
  }
  throw new CliError(1, `Round ${round}, agent ${agent.id} (${agent.model}) failed all ${maxAttempts} attempts: ${lastError}.`);
}

async function playRound(recording, provider, clock, liveModels) {
  const { config, agents, rounds, provenance } = recording;
  const round = rounds.length;
  const { pairs, pools } = roundInputs(recording, round);
  const results = new Map();
  const batches = [];
  const sizes = new Map(provenance.models.map(({ name, sizeBytes }) => [name, sizeBytes]));
  const isSolo = (name) => sizes.get(name) >= config.solo.minBytes;
  const configured = (names) => names.filter((name) => sizes.has(name)).sort();
  const order = round % 2 === 0 ? config.models : config.models.toReversed();
  for (const { name, count } of order) {
    for (const resident of configured(liveModels)) {
      if (resident !== name && (isSolo(name) || isSolo(resident))) await provider.unload(resident);
    }
    let seconds = 0;
    let loadSeconds = 0;
    for (const agent of agents.filter(({ model }) => model === name)) {
      const result = await choose(recording, round, agent, pools[agent.id], provider, clock);
      results.set(agent.id, result);
      seconds += result.seconds;
      loadSeconds += result.loadSeconds;
    }
    liveModels = configured(await provider.resident());
    const conflicts = isSolo(name) ? liveModels.some((model) => model !== name) : liveModels.some(isSolo);
    if (!liveModels.includes(name) || conflicts) {
      throw new CliError(1, `Round ${round}: unexpected configured residency after the ${name} batch.`);
    }
    batches.push({ model: name, decisions: count, seconds, loadSeconds, resident: liveModels });
  }
  const interactions = pairs.map((ids) => {
    const choices = ids.map((id) => results.get(id)?.value ?? config.committed.name);
    return {
      agents: ids, models: ids.map((id) => agents[id].model), pools: ids.map((id) => pools[id]),
      choices, attempts: ids.map((id) => results.get(id)?.attempts ?? 0), match: choices[0] === choices[1],
    };
  });
  return { round, interactions, batches };
}

async function run() {
  const startedAt = new Date().toISOString();
  const values = parseCli({
    config: { type: "string" }, out: { type: "string" }, resume: { type: "boolean" },
    "max-seconds": { type: "string" }, "deadline-seconds": { type: "string", default: "420" },
    "stop-after-rounds": { type: "string" },
  });
  const clock = invocationClock(values.provider, numberOption(values["deadline-seconds"], "deadline-seconds", 0, 480));
  const softLimit = values["max-seconds"] === undefined ? Infinity : numberOption(values["max-seconds"], "max-seconds", 0);
  const roundLimit = values["stop-after-rounds"] === undefined ? Infinity :
    numberOption(values["stop-after-rounds"], "stop-after-rounds", 1, Infinity, true);
  if (!values.out) throw new CliError(2, "Pass an output path with --out.");
  const exists = existsSync(values.out);
  if (exists && !values.resume) throw new CliError(2, "Output exists. Use --resume to continue it.");

  const input = readJson(values.config, "--config");
  const harness = harnessFacts();
  const previous = exists ? readJson(values.out, "the existing recording") : null;
  if (previous) checkResume(previous, input, values.provider, harness);
  const config = previous?.config ?? buildConfig(input);
  const provider = createProvider(values, clock, previous?.rounds.at(-1)?.batches.at(-1)?.resident);
  const names = config.models.map(({ name }) => name);
  const facts = await provider.facts(names);
  if (facts.models.length !== names.length) {
    const missing = names.filter((name) => !facts.models.some((model) => model.name === name));
    throw new CliError(2, `Missing ${values.provider} model(s): ${missing.join(", ")}.`);
  }
  if (previous && facts.models.some(({ digest }, index) => digest !== previous.provenance.models[index].digest)) {
    throw new CliError(4, "Cannot resume: an installed model digest changed.");
  }
  if (previous?.status === "complete") return 0;

  const recording = previous ?? newRecording(input, config, harness, facts, startedAt, values.provider);
  const stamp = () => new Date().toISOString();
  const invocation = { startedAt, finishedAt: stamp(), firstRound: recording.rounds.length, rounds: 0, exit: "budget" };
  recording.provenance.invocations.push(invocation);
  save(values.out, recording, !exists);
  const summary = rebuildSummary(recording);
  try {
    let liveModels = await provider.resident();
    while (invocation.rounds < roundLimit && (invocation.rounds === 0 || clock.elapsed() < softLimit)) {
      const round = await playRound(recording, provider, clock, liveModels);
      liveModels = round.batches.at(-1).resident;
      recording.rounds.push(round);
      recording.provenance.modelSeconds += round.batches.reduce((sum, { seconds }) => sum + seconds, 0);
      updateSummary(summary, recording);
      invocation.rounds += 1;
      invocation.finishedAt = stamp();
      if (isComplete(config, summary)) {
        invocation.exit = "complete";
        recording.status = "complete";
        recording.summary = summary;
        recording.provenance.finishedAt = invocation.finishedAt;
      }
      save(values.out, recording);
      if (recording.status === "complete") return 0;
    }
  } catch (error) {
    invocation.finishedAt = stamp();
    save(values.out, recording);
    throw error;
  }
  return 3;
}

try {
  process.exitCode = await run();
} catch (error) {
  reportError(error);
}
