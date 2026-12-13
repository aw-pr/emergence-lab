import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, readdirSync, statSync, mkdtempSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve, dirname, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const NG = join(ROOT, "tools/naming-game");
const skip = process.env.NAMING_176 !== "1" && "set NAMING_176=1";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/176-naming-game-harness.md
const PINNED = { "recording.schema.json": "cdc239195d1302c60688d2837aefa66ec602536d2254225751dad153d5f62605", "recordings/synthetic-example-8.json": "574e79f6137e8f398fa09b4e141ebb47d8160ed45bc5511d2b47de892624caa4" };
const POOL10 = ["F", "J", "K", "M", "Q", "R", "T", "W", "X", "Z"];
const FOUR = [["llama4:scout", 6], ["gpt-oss:20b", 6], ["gemma4:e4b", 6], ["qwen3:32b", 6]].map(([name, count]) => ({ name, count }));
const base = { committed: null, initialConvention: null, pool: POOL10, memoryLength: 5, holdRounds: 6 };
const DELIVERED = {
  "qwen3-4b-24": { ...base, models: [{ name: "qwen3:4b", count: 24 }], seed: 176001, maxRounds: 60 },
  "mixed-four-24": { ...base, models: FOUR, seed: 176002, maxRounds: 36 },
  "mixed-four-committed-32": { ...base, models: FOUR, committed: { name: "M", count: 8 }, initialConvention: "Q", pool: ["Q", "M"], seed: 176003, maxRounds: 24 },
};
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const SCHEMA = readJson(join(NG, "recording.schema.json"));
const { ok, equal: eq, deepEqual: deq } = assert;
const line = (r, a, b, x) => `{'round': ${r}, 'Player 1': ${a}, 'Player 2': ${b}, 'payoff': ${x}}`;
const count = (s, re) => (s.match(re) || []).length;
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

function memories(rec, upTo) {
  const { memoryLength: H, initialConvention: c } = rec.config;
  const mem = rec.agents.map((a) => (c && !a.committed ? Array.from({ length: H }, () => [c, c, 100]) : []));
  const count = mem.map((m) => m.length);
  for (const r of rec.rounds.slice(0, upTo)) for (const it of r.interactions) for (const s of [0, 1]) {
    const a = it.agents[s];
    mem[a] = [...mem[a], [it.choices[s], it.choices[1 - s], it.match ? 100 : -50]].slice(-H);
    count[a] += 1;
  }
  return { mem, count };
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

const canon = (rec) => JSON.stringify({ ...rec, provenance: null, rounds: rec.rounds.map((r) => ({ ...r, batches: r.batches.map(({ seconds, loadSeconds, ...b }) => b) })) });
let tmp, n = 0;
const T = (f) => join((tmp ??= mkdtempSync(join(tmpdir(), "ng176-"))), `${f}${n++}`);
function cfg(over = {}) {
  const p = T("c");
  writeFileSync(p, JSON.stringify({ id: "s", title: "s", models: ["big-67gb", "mid-20gb", "small-3gb"].map((m) => ({ name: `stub:${m}`, count: 4 })), committed: null, initialConvention: null, pool: ["K", "F", "Q", "T"], memoryLength: 5, seed: 7, maxRounds: 9, holdRounds: 3, ...over }));
  return p;
}
const node = (script, args, env = {}) => spawnSync(process.execPath, [join(ROOT, script), "--provider", "stub", ...args], { cwd: ROOT, encoding: "utf8", env: { ...process.env, ...env } });
const run = (args, env) => node("tools/naming-game/run.mjs", args, env).status;
function record(over, env) { const out = T("o"); eq(run(["--config", cfg(over), "--out", out], env), 0); return out; }
const traced = (over) => { const t = T("t"), out = record(over, { NAMING_STUB_TRACE: t }); return [out, readJson(out), readFileSync(t, "utf8").trim().split("\n").map((l) => JSON.parse(l))]; };
function harnessDigest() {
  const files = [];
  const walk = (d) => readdirSync(d).forEach((e) => { const p = join(d, e); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith(".mjs") && !p.endsWith(".test.mjs")) files.push(relative(ROOT, p)); });
  walk(NG);
  return "sha256:" + createHash("sha256").update(files.sort().map((f) => f + "\0" + readFileSync(join(ROOT, f), "utf8") + "\0").join("")).digest("hex");
}
const RD = join(NG, "recordings"), recordings = () => readdirSync(RD).filter((f) => f.endsWith(".json")).sort().map((f) => [f, readJson(join(RD, f))]);
const replay = (out, r, a) => { const x = node("tools/naming-game/replay.mjs", ["--recording", out, "--round", String(r), "--agent", String(a)]); return [x.status, JSON.parse(x.stdout.trim().split("\n").at(-1))]; };

test("prompt: the paper's game, no population", { skip }, async () => {
  const { buildPrompt } = await import(pathToFileURL(join(NG, "prompt.mjs")).href);
  const p = buildPrompt({ pool: ["K", "F", "Q"], memory: [{ own: "F", partner: "Q", payoff: -50 }, { own: "Q", partner: "Q", payoff: 100 }], interactionNumber: 9 });
  for (const t of ["[K, F, Q]", line(7, "F", "Q", -50), line(8, "Q", "Q", 100), "It is now round 9. The current score of Player 1 is 50."]) ok(p.system.includes(t), t);
  const e = buildPrompt({ pool: ["T", "K"], memory: [], interactionNumber: 1 });
  ok(!e.system.includes("{'round'") && e.system.includes("It is now round 1. The current score of Player 1 is 0."));
  for (const q of [p, e]) ok(q.user.trim() && !/population|agents|consensus|convention|everyone|group/i.test(q.system + q.user));
});

test("stub run: valid, batches in id order, own memory in every prompt", { skip }, () => {
  const [, rec, lines] = traced();
  check(rec);
  const d = (f) => new Set(rec.rounds.map((r) => String(r.interactions.map(f)))).size > 1;
  ok(rec.status === "complete" && d((x) => x.agents) && d((x) => x.pools), "redrawn");
  eq(lines.length, rec.rounds.length * 12);
  rec.rounds.forEach((r, i) => {
    const { mem, count: c } = memories(rec, i), mine = lines.filter((l) => l.round === i);
    deq(mine.map((l) => [l.model, l.agent]), r.batches.flatMap((b) => rec.agents.filter((a) => a.model === b.model).map((a) => [b.model, a.id])), "batches");
    for (const l of mine) {
      const it = r.interactions.find((x) => x.agents.includes(l.agent)), s = it.agents.indexOf(l.agent), m = mem[l.agent];
      ok(l.system.includes(`[${it.pools[s].join(", ")}]`));
      const first = c[l.agent] - m.length + 1;
      m.forEach(([o, q, pay], k) => ok(l.system.includes(line(first + k, o, q, pay))));
      eq(count(l.system, /\{'round'/g), m.length);
      ok(l.system.includes(`It is now round ${c[l.agent] + 1}. The current score of Player 1 is ${m.reduce((t, x) => t + x[2], 0)}.`));
      const prev = m.at(-1), ch = it.choices[s];
      if (prev) ok(prev[2] > 0 ? ch === prev[0] : ch === prev[0] || ch === prev[1], "stub policy");
    }
  });
});

test("seeded and resumable; budgets, the deadline and refusals", { skip }, () => {
  const whole = canon(readJson(record()));
  ok(canon(readJson(record({ seed: 8 }))) !== whole, "seed");
  const c = cfg(), out = T("chunked");
  const chain = (o, args = []) => { let code, k = 0; do code = run(["--config", c, "--out", o, "--resume", ...args]); while (code === 3 && ++k < 20); eq(code, 0); };
  chain(out, ["--stop-after-rounds", "2"]);
  check(readJson(out));
  eq(canon(readJson(out)), whole, "resumed equals uninterrupted");
  const done = readFileSync(out, "utf8");
  eq(run(["--config", c, "--out", out, "--resume"]), 0);
  eq(readFileSync(out, "utf8"), done, "complete run untouched");
  eq(run(["--config", cfg({ seed: 9 }), "--out", out, "--resume"]), 4, "changed config");
  eq(readFileSync(out, "utf8"), done);
  const one = T("one");
  eq(run(["--config", c, "--out", one, "--max-seconds", "0"]), 3);
  const part = readJson(one), before = readFileSync(one, "utf8");
  deq([part.status, part.rounds.length], ["running", 1]); check(part);
  eq(run(["--config", c, "--out", one]), 2, "refuses overwrite");
  eq(readFileSync(one, "utf8"), before);
  const late = T("late");
  eq(run(["--config", c, "--out", late, "--deadline-seconds", "30"], { NAMING_STUB_DECISION_SECONDS: "1" }), 3, "deadline");
  const cut = readJson(late);
  deq([cut.status, cut.rounds.length], ["running", 2], "round in hand dropped");
  check(cut);
  chain(late);
  eq(canon(readJson(late)), whole, "deadline-cut run resumes the same");
});

test("stopping rule: convergence plus hold, or the cap", { skip }, () => {
  const s = readJson(record({ models: [{ name: "stub:small-3gb", count: 8 }], initialConvention: "Q", pool: ["Q", "M"], maxRounds: 30, holdRounds: 2 }));
  check(s);
  const sum = (x) => [x.summary.convergedRound, x.summary.convention, x.summary.stopReason, x.rounds.length];
  deq(sum(s), [5, "Q", "converged", 8]);
  const capped = readJson(record({ maxRounds: 5 }));
  check(capped);
  deq(sum(capped), [null, null, "round-cap", 5]);
});

test("committed agents never prompted; replay from the recording", { skip }, () => {
  const [out, rec, lines] = traced({ committed: { name: "M", count: 4 }, initialConvention: "Q", pool: ["Q", "M"], maxRounds: 10 });
  check(rec);
  const first = lines.filter((l) => l.round === 0);
  deq([lines.every((l) => l.agent < 12), first.length], [true, 12]);
  for (const l of first) { eq(count(l.system, /'Player 1': Q, 'Player 2': Q, 'payoff': 100/g), 5); ok(l.system.includes("It is now round 6. The current score of Player 1 is 500.")); }
  rec.rounds[3].interactions.forEach((it) => it.agents.forEach((a, s) => {
    const [code, j] = replay(out, 3, a);
    deq([code, j.round, j.agent, j.model, j.recorded, j.replayed], [0, 3, a, rec.agents[a].model, it.choices[s], it.choices[s]]);
    if (rec.agents[a].committed) eq(j.attempts, 0);
  }));
});

test("recordings folder, pinned files, delivered runs and configs", { skip }, () => {
  for (const [f, h] of Object.entries(PINNED)) eq(createHash("sha256").update(readFileSync(join(NG, f))).digest("hex"), h, f);
  const all = recordings();
  for (const [f, rec] of all) {
    deq([f, rec.status], [`${rec.id}.json`, "complete"]);
    check(rec);
    if (!rec.synthetic) eq(rec.provenance.harness.digest, harnessDigest(), f);
  }
  const byId = Object.fromEntries(all.map(([, r]) => [r.id, r]));
  for (const [id, want] of Object.entries(DELIVERED)) {
    const rec = byId[id], g = rec.config.generation;
    deq(pick(rec.config, Object.keys(want)), want);
    deq(pick(readJson(join(NG, "configs", `${id}.json`)), Object.keys(want)), want, `${id} config`);
    deq([rec.synthetic, rec.provenance.ollamaVersion !== "stub", g.temperature, g.topK, g.numCtx], [false, true, 0.5, 10, 4096]);
  }
});

test("generated replay modules current and complete", { skip }, async () => {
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
});
// AUTOMETTA-CONTRACT-END
