import { createHash } from "node:crypto";
import { buildPrompt } from "./prompt.mjs";

export const modelFamily = (model) => model.split(":")[0];

export function createAgents(config) {
  const models = config.models.flatMap(({ name, count }) => Array(count).fill(name));
  models.push(...Array(config.committed?.count ?? 0).fill(null));
  return models.map((model, id) => ({
    id, model, family: model === null ? null : modelFamily(model), committed: model === null,
  }));
}

function seededNumber(...parts) {
  return createHash("sha256").update(parts.join(":"), "utf8").digest().readUInt32BE();
}

function shuffle(input, ...seedParts) {
  const values = [...input];
  for (let index = values.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(seededNumber(...seedParts, index) / 2 ** 32 * (index + 1));
    [values[index], values[swap]] = [values[swap], values[index]];
  }
  return values;
}

export function roundInputs({ config, agents }, round) {
  const shuffled = shuffle(agents.map(({ id }) => id), config.seed, round, "pairing");
  const pairs = [];
  for (let index = 0; index < shuffled.length; index += 2) {
    pairs.push(shuffled.slice(index, index + 2));
  }
  const pools = agents.map(({ id, committed }) => committed ? null :
    shuffle(config.pool, config.seed, round, id, "pool"));
  return { pairs, pools };
}

export function decisionInput(recording, round, agent, pool, attempt) {
  const { config, rounds, agents } = recording;
  const model = agents[agent].model;
  const initialCount = config.initialConvention === null ? 0 : config.memoryLength;
  const memory = Array.from({ length: Math.max(0, initialCount - round) }, () => ({
    own: config.initialConvention, partner: config.initialConvention, payoff: config.payoff.match,
  }));
  for (const past of rounds.slice(Math.max(0, round - config.memoryLength), round)) {
    const interaction = past.interactions.find((entry) => entry.agents.includes(agent));
    const side = interaction.agents.indexOf(agent);
    memory.push({
      own: interaction.choices[side], partner: interaction.choices[1 - side],
      payoff: interaction.match ? config.payoff.match : config.payoff.mismatch,
    });
  }
  return {
    round, agent, model, pool, memory, generation: config.generation,
    prompt: buildPrompt({ pool, memory, interactionNumber: initialCount + round + 1 }),
    seed: seededNumber(config.seed, round, agent, attempt, "decision") % 2 ** 31,
  };
}

function tally(interactions, pool) {
  const frequencies = new Map();
  let matches = 0;
  for (const { choices, match } of interactions) {
    matches += Number(match);
    for (const name of choices) frequencies.set(name, (frequencies.get(name) ?? 0) + 1);
  }
  let leader = pool[0];
  for (const name of pool) {
    if ((frequencies.get(name) ?? 0) > (frequencies.get(leader) ?? 0)) leader = name;
  }
  return { leader, count: frequencies.get(leader), distinct: frequencies.size, matches };
}

export function updateSummary(summary, { config, rounds }) {
  const { population, pool, convergence } = config;
  const current = rounds.at(-1);
  const { leader, count, distinct, matches } = tally(current.interactions, pool);
  summary.rounds = rounds.length;
  summary.leadingName.push(leader);
  summary.leadingShare.push(count / population);
  summary.distinctNames.push(distinct);
  summary.matchRate.push(matches / current.interactions.length);

  const windowRounds = convergence.windowInteractions / current.interactions.length;
  if (summary.convergedRound === null && rounds.length >= windowRounds) {
    const window = rounds.slice(-windowRounds).flatMap(({ interactions }) => interactions);
    const recent = tally(window, pool);
    if (recent.matches >= Math.ceil(convergence.threshold * convergence.windowInteractions)) {
      summary.convergedRound = current.round;
      summary.convention = recent.leader;
      summary.stopReason = "converged";
    }
  }
}

export function rebuildSummary(recording) {
  const summary = {
    rounds: 0, stopReason: "round-cap", convergedRound: null, convention: null,
    leadingName: [], leadingShare: [], distinctNames: [], matchRate: [],
  };
  for (let end = 1; end <= recording.rounds.length; end += 1) {
    updateSummary(summary, { config: recording.config, rounds: recording.rounds.slice(0, end) });
  }
  return summary;
}

export function isComplete(config, summary) {
  const limit = summary.convergedRound === null ? config.maxRounds :
    Math.min(config.maxRounds, summary.convergedRound + config.holdRounds + 1);
  return summary.rounds >= limit;
}
