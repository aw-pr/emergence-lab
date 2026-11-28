// Frozen oracle for docs/stages/187-naming-game-group-sizes.md:
// NAMING_187=1 node --test tools/naming-game/group-sizes.contract.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { join, resolve, dirname, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const NG = join(ROOT, "tools/naming-game");
const skip = process.env.NAMING_187 !== "1" && "set NAMING_187=1";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/187-naming-game-group-sizes.md
const SCHEMA_SHA = "cdc239195d1302c60688d2837aefa66ec602536d2254225751dad153d5f62605";
const POOL10 = ["F", "J", "K", "M", "Q", "R", "T", "W", "X", "Z"];
const base = { committed: null, initialConvention: null, pool: POOL10, memoryLength: 5, holdRounds: 6 };
const one = (name, count, seed, maxRounds) => ({ ...base, models: [{ name, count }], seed, maxRounds });
const NEW = {
  "qwen3-4b-8": one("qwen3:4b", 8, 187001, 60),
  "qwen3-4b-48": one("qwen3:4b", 48, 187002, 60),
  "qwen3-4b-96": one("qwen3:4b", 96, 187003, 60),
  "llama4-scout-24": one("llama4:scout", 24, 187004, 30),
  "gpt-oss-20b-24": one("gpt-oss:20b", 24, 187005, 30),
  "gemma4-e4b-24": one("gemma4:e4b", 24, 187006, 30),
};
const EARLIER = ["synthetic-example-8", "qwen3-4b-24", "mixed-four-24", "mixed-four-committed-32"];
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const SCHEMA = readJson(join(NG, "recording.schema.json"));
const { ok, equal: eq, deepEqual: deq } = assert;
const pick = (o, ks) => Object.fromEntries(ks.map((k) => [k, o[k]]));
const ITS = ["id", "title", "synthetic"];

function validate(s, v, at = "$") {
  if (s.$ref) return validate(SCHEMA.$defs[s.$ref.split("/").pop()], v, at);
  const kind = v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v;
  const ts = [].concat(s.type ?? []);
  if (ts.length) ok(ts.includes(kind) || (kind === "integer" && ts.includes("number")), `${at}: ${kind}`);
  if ("const" in s) deq(v, s.const, at);
  if (s.enum) ok(s.enum.includes(v), at);
  if (typeof v === "string" && s.pattern) assert.match(v, new RegExp(s.pattern), at);
  if (typeof v === "number") ok((s.minimum ?? -Infinity) <= v && v <= (s.maximum ?? Infinity) && (!s.multipleOf || v % s.multipleOf === 0), at);
  if (Array.isArray(v)) {
    ok(v.length >= (s.minItems ?? 0) && v.length <= (s.maxItems ?? Infinity) && (!s.uniqueItems || new Set(v.map(JSON.stringify)).size === v.length), `${at}: items`);
    v.forEach((x, i) => s.items && validate(s.items, x, `${at}[${i}]`));
  }
  if (kind === "object") {
    for (const k of s.required || []) ok(k in v, `${at}: missing ${k}`);
    for (const [k, x] of Object.entries(v)) {
      const sub = s.properties?.[k] ?? s.additionalProperties;
      ok(sub !== false, `${at}: unexpected ${k}`);
      if (sub) validate(sub, x, `${at}.${k}`);
    }
  }
}

function top(xs, pool) { const t = {}; for (const x of xs) t[x] = (t[x] || 0) + 1; let b = pool[0]; for (const n of pool) if ((t[n] || 0) > (t[b] || 0)) b = n; return [b, t[b], Object.keys(t).length]; }

function check(rec) {
  validate(SCHEMA, rec);
  const c = rec.config, N = c.population, P = N / 2, nC = c.committed ? c.committed.count : 0;
  eq(N, c.models.reduce((s, m) => s + m.count, 0) + nC);
  eq(c.convergence.windowInteractions, 3 * N);
  deq(rec.agents.map((a) => a.model), c.models.flatMap((m) => Array(m.count).fill(m.name)).concat(Array(nC).fill(null)), "agent order");
  rec.agents.forEach((a, i) => deq([a.id, a.committed, a.family], [i, a.model === null, a.model && a.model.split(":")[0]]));
  deq(rec.provenance.models.map((m) => [m.name, m.family]), c.models.map((m) => [m.name, m.name.split(":")[0]]));
  const size = Object.fromEntries(rec.provenance.models.map((m) => [m.name, m.sizeBytes])), solo = (m) => size[m] >= c.solo.minBytes;
  const st = { leadingName: [], leadingShare: [], distinctNames: [], matchRate: [] };
  let conv = null, convention = null;
  rec.rounds.forEach((r, i) => {
    eq(r.round, i); eq(r.interactions.length, P);
    deq(r.interactions.flatMap((x) => x.agents).sort((a, b) => a - b), rec.agents.map((a) => a.id), "pairing");
    for (const it of r.interactions) {
      eq(it.match, it.choices[0] === it.choices[1]);
      it.agents.forEach((a, s) => {
        const ag = rec.agents[a], ch = it.choices[s];
        eq(it.models[s], ag.model); ok(c.pool.includes(ch));
        if (ag.committed) deq([ch, it.pools[s], it.attempts[s]], [c.committed.name, null, 0]);
        else { deq([...it.pools[s]].sort(), [...c.pool].sort()); ok(it.attempts[s] >= 1 && it.attempts[s] <= c.generation.maxAttempts); }
      });
    }
    const order = c.models.map((m) => m.name); if (i % 2) order.reverse();
    deq(r.batches.map((b) => b.model), order, "batch order");
    for (const b of r.batches) {
      eq(b.decisions, c.models.find((m) => m.name === b.model).count);
      if (solo(b.model)) deq(b.resident, [b.model], "solo");
      else ok(!b.resident.some(solo), "solo");
    }
    const [lead, k, d] = top(r.interactions.flatMap((x) => x.choices), c.pool);
    [lead, k / N, d, r.interactions.filter((x) => x.match).length / P].forEach((x, j) => Object.values(st)[j].push(x));
    if (conv === null && i >= 5) {
      const w = rec.rounds.slice(i - 5, i + 1).flatMap((x) => x.interactions);
      if (w.filter((x) => x.match).length >= Math.ceil(0.95 * 3 * N)) {
        conv = i; convention = top(w.flatMap((x) => x.choices), c.pool)[0];
      }
    }
  });
  const inv = rec.provenance.invocations;
  let next = 0; for (const v of inv) { eq(v.firstRound, next, "invocations"); next += v.rounds; }
  eq(next, rec.rounds.length, "invocations");
  if (rec.status === "running") return eq(rec.summary, null);
  deq(inv.map((v) => v.exit), [...Array(inv.length - 1).fill("budget"), "complete"]);
  const last = conv === null ? c.maxRounds - 1 : Math.min(conv + c.holdRounds, c.maxRounds - 1);
  eq(rec.rounds.length, last + 1, "stopping rule");
  deq(rec.summary, { rounds: last + 1, stopReason: conv === null ? "round-cap" : "converged", convergedRound: conv, convention, ...st });
}

function harnessDigest() {
  const files = [];
  const walk = (d) => readdirSync(d).forEach((e) => { const p = join(d, e); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith(".mjs") && !p.endsWith(".test.mjs")) files.push(relative(ROOT, p)); });
  walk(NG);
  return "sha256:" + createHash("sha256").update(files.sort().map((f) => f + "\0" + readFileSync(join(ROOT, f), "utf8") + "\0").join("")).digest("hex");
}
const RD = join(NG, "recordings"), recordings = () => readdirSync(RD).filter((f) => f.endsWith(".json")).sort().map((f) => [f, readJson(join(RD, f))]);

test("the recording schema is the one card 176 pinned", { skip }, () => {
  eq(createHash("sha256").update(readFileSync(join(NG, "recording.schema.json"))).digest("hex"), SCHEMA_SHA);
});

test("every recording in the folder is valid, complete and arithmetically sound", { skip }, () => {
  const all = recordings();
  for (const [f, rec] of all) {
    deq([f, rec.status], [`${rec.id}.json`, "complete"]);
    check(rec);
    if (!rec.synthetic) eq(rec.provenance.harness.digest, harnessDigest(), `${f}: harness digest`);
  }
  const ids = all.map(([, r]) => r.id);
  for (const id of EARLIER) ok(ids.includes(id), `${id} kept`);
});

test("the six new runs are present with the card's configurations and provenance", { skip }, () => {
  const byId = Object.fromEntries(recordings().map(([, r]) => [r.id, r]));
  for (const [id, want] of Object.entries(NEW)) {
    const rec = byId[id];
    ok(rec, `${id} delivered`);
    const g = rec.config.generation;
    deq(pick(rec.config, Object.keys(want)), want, id);
    deq(pick(readJson(join(NG, "configs", `${id}.json`)), Object.keys(want)), want, `${id} config`);
    deq([rec.synthetic, rec.provenance.ollamaVersion !== "stub", g.temperature, g.topK, g.numCtx], [false, true, 0.5, 10, 4096], id);
    eq(rec.config.population, want.models[0].count);
    ok(/^[0-9a-f]{64}$/.test(rec.provenance.models[0].digest));
  }
  const sizes = ["qwen3-4b-8", "qwen3-4b-48", "qwen3-4b-96"].map((id) => byId[id].provenance.models[0].digest);
  eq(new Set(sizes).size, 1, "this card's size runs use one qwen3:4b build");
});

test("the generated replay modules are current and carry every recording", { skip }, async () => {
  eq(spawnSync(process.execPath, [join(ROOT, "scripts/build-naming-game-recordings.mjs"), "--check"]).status, 0, "stale");
  const recs = recordings().map(([, r]) => r);
  const gen = (f) => import(pathToFileURL(join(ROOT, "src/sims/naming-game", f)).href);
  deq((await gen("recordingIndex.generated.ts")).NAMING_GAME_RECORDINGS, recs.map((x) => pick(x, ITS)));
  deq((await gen("recordings.generated.ts")).NAMING_GAME_REPLAYS, recs.map((rec) => {
    const { config: c, agents: ag, summary: s } = rec, fam = [...new Set(ag.filter((a) => a.family).map((a) => a.family))], its = rec.rounds.flatMap((x) => x.interactions);
    return { ...pick(rec, ITS), population: c.population, pool: c.pool, families: fam, models: fam.map((f) => ag.find((a) => a.family === f).model),
      agentFamily: ag.map((a) => (a.committed ? -1 : fam.indexOf(a.family))), committedName: c.committed?.name ?? null, initialConvention: c.initialConvention, rounds: rec.rounds.length,
      pairs: its.flatMap((y) => y.agents), choices: its.flatMap((y) => y.choices.map((ch) => c.pool.indexOf(ch))), leadingShare: s.leadingShare, distinctNames: s.distinctNames, convergedRound: s.convergedRound ?? -1, convention: s.convention };
  }));
  for (const id of Object.keys(NEW)) ok(recs.some((r) => r.id === id), id);
});
// AUTOMETTA-CONTRACT-END
