const assert = require("node:assert/strict");
const test = require("node:test");
const { createHash } = require("node:crypto");
const { mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const { spawnSync } = require("node:child_process");
const { inflateSync } = require("node:zlib");
const { resolve } = require("node:path");
const { availableParallelism } = require("node:os");
const { Worker } = require("node:worker_threads");

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/200-nca-cut-trained-default.md
const skip = process.env.NCA_200 !== "1" && "set NCA_200=1";
const ROOT = resolve(__dirname, "../../..");
const KERNEL_PATH = resolve(ROOT, ".test-build/sims/neural-cellular-automaton/kernel.js");
const MODEL_PATH = resolve(ROOT, ".test-build/sims/neural-cellular-automaton/model.js");
const EVIDENCE = resolve(ROOT, "state/uat/200-nca-cut-trained-default/readings.json");
const C = 16, SEEDS = 120, STUCK = 1e-4, MARGIN = 19;
const SPIKE_SHA = "406481dca7e5f8c085818f7fd9c9bf0f783af9b6d1dfda3daf8e7cf9f806ebff";
const W = (name) => resolve(ROOT, "src/sims/neural-cellular-automaton/weights", name);
const sha = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
const git = (...args) => spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });

function target40() {
  const buf = readFileSync(resolve(ROOT, "art/targets/planarian-40.png"));
  let off = 8, w = 0, h = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off), type = buf.toString("ascii", off + 4, off + 8), d = buf.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") { w = d.readUInt32BE(0); h = d.readUInt32BE(4); assert.equal(d[8] * 100 + d[9], 806, "8-bit RGBA"); }
    if (type === "IDAT") idat.push(d);
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)), st = w * 4, px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    const f = raw[y * (st + 1)];
    for (let i = 0; i < st; i += 1) {
      const a = i >= 4 ? px[y * st + i - 4] : 0, b = y > 0 ? px[(y - 1) * st + i] : 0, c = i >= 4 && y > 0 ? px[(y - 1) * st + i - 4] : 0;
      const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      px[y * st + i] = (raw[y * (st + 1) + 1 + i] + pred) & 255;
    }
  }
  const out = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h; i += 1) {
    const al = Math.fround(px[i * 4 + 3] / 255);
    for (let c = 0; c < 3; c += 1) out[i * 4 + c] = Math.fround(Math.fround(px[i * 4 + c] / 255) * al);
    out[i * 4 + 3] = al;
  }
  return out;
}

// Card 178's cut-and-regrow metric through the lab's own kernel: grow 100 updates on 64x64 from the centre seed,
// zero every channel of rows 32 to 63, run 300 more, MSE against the planarian (64x64x4 values, target at (12, 12)).
function cutAndRegrow(K, weights, seed, t) {
  const k = new K();
  k.init(64, 64, { weights, organisms: 1, fireRate: 0.5, seed });
  for (let i = 0; i < 100; i += 1) k.step(1 / 60);
  const before = Float32Array.from(k.readFullState()), cut = Float32Array.from(before);
  cut.fill(0, 32 * 64 * C);
  k.loadFullState(cut);
  const after = k.readFullState();
  // The cut must really happen: the lower half held living cells and now holds nothing.
  let lowerAlive = 0, lowerLeft = 0;
  for (let i = 32 * 64; i < 64 * 64; i += 1) { if (before[i * C + 3] > 0.1) lowerAlive += 1; if (after[i * C + 3] !== 0) lowerLeft += 1; }
  assert.ok(lowerAlive > 50 && lowerLeft === 0, `${weights}, seed ${seed}: the cut removed ${lowerAlive} living cells and left ${lowerLeft}`);
  for (let i = 0; i < 300; i += 1) k.step(1 / 60);
  const s = k.readFullState();
  let sum = 0;
  for (let y = 0; y < 64; y += 1) for (let x = 0; x < 64; x += 1) for (let c = 0; c < 4; c += 1) {
    const tx = x - 12, ty = y - 12, d = s[(y * 64 + x) * C + c] - (tx >= 0 && ty >= 0 && tx < 40 && ty < 40 ? t[(ty * 40 + tx) * 4 + c] : 0);
    sum += d * d;
  }
  k.destroy();
  return sum / 16384;
}
function summary(mse) {
  const sorted = [...mse].sort((a, b) => a - b);
  return { mse, stuck: mse.filter((v) => v > STUCK).length, median: (sorted[SEEDS / 2 - 1] + sorted[SEEDS / 2]) / 2 };
}

// Seeds are independent, so they run on worker threads (each seed's result is the same on any thread); 2 x 120 runs
// of 400 updates take about 5 minutes on one thread and well under 2 on several, inside one shell command under load.
function runSeeds(weights, seeds, t) {
  const code = `const { parentPort, workerData: d } = require("node:worker_threads"); const assert = require("node:assert/strict");
    const C = ${C}; ${cutAndRegrow.toString()}
    const { NeuralCellularAutomatonKernel: K } = require(d.kernel);
    parentPort.postMessage(d.seeds.map((seed) => [seed, cutAndRegrow(K, d.weights, seed, d.t)]));`;
  return new Promise((done, fail) => {
    const w = new Worker(code, { eval: true, workerData: { kernel: KERNEL_PATH, weights, seeds, t } });
    w.once("message", done);
    w.once("error", fail);
  });
}
async function measure(weights, seeds, t, threads) {
  const parts = await Promise.all(Array.from({ length: threads }, (_, j) => runSeeds(weights, seeds.filter((_, i) => i % threads === j), t)));
  const bySeed = new Map(parts.flat());
  return seeds.map((seed) => bySeed.get(seed));
}

let decided = null;
async function decide() {
  if (decided) return decided;
  const t = target40(), seeds = Array.from({ length: SEEDS }, (_, i) => i + 1);
  const threads = Math.max(1, Math.min(6, Math.floor(availableParallelism() / 2)));
  // The two names must run different weights exactly when the files differ, so two names wired to one set cannot pass.
  const { ncaWeights } = require(MODEL_PATH), layers = (f) => JSON.stringify(JSON.parse(readFileSync(W(f), "utf8")).layers);
  const sameFiles = layers("planarian.json") === layers("planarian-regrowth.json");
  const a = ncaWeights("planarian"), b = ncaWeights("planarian-regrowth");
  const sameServed = ["w1", "b1", "w2"].every((key) => a[key].length === b[key].length && a[key].every((v, i) => Object.is(v, b[key][i])));
  assert.equal(sameServed, sameFiles, "the kernel serves the two sets as different weights exactly when their files differ");
  const [spikeMse, cutsMse] = await Promise.all([measure("planarian", seeds, t, threads), measure("planarian-regrowth", seeds, t, threads)]);
  const spike = summary(spikeMse), cuts = summary(cutsMse);
  // Better only by the measured margin: at least MARGIN fewer of the 120 seeds left in a wrong shape (MSE over 1e-4
  // at the end), and a median no worse. A tie or a smaller gain changes nothing.
  const flip = cuts.stuck <= spike.stuck - MARGIN && cuts.median <= spike.median;
  decided = { flip, opening: flip ? "planarian-regrowth" : "planarian", margin: MARGIN, stuckAbove: STUCK, seeds: SEEDS, planarian: spike, "planarian-regrowth": cuts };
  mkdirSync(resolve(EVIDENCE, ".."), { recursive: true });
  writeFileSync(EVIDENCE, JSON.stringify(decided, null, 1));
  return decided;
}

test("200 c1: the weight files are as cards 175, 178 and 186 left them, and both sets are compiled in", { skip }, () => {
  assert.equal(sha(W("planarian.json")), SPIKE_SHA, "weights/planarian.json is the spike's file, byte for byte");
  assert.ok(readFileSync(W("planarian-regrowth.json")).equals(readFileSync(resolve(ROOT, "training/nca/exports/planarian.json"))), "planarian-regrowth.json is card 178's export");
  const touched = git("status", "--porcelain", "--untracked-files=all", "--", "src/sims/neural-cellular-automaton/weights", "src/sims/neural-cellular-automaton/candidates", "training", "src/app/presets.ts", "public/thumbnails");
  assert.equal(touched.status, 0);
  assert.equal(touched.stdout, "", "no weight file, export, preset or thumbnail is added or changed");
  const names = require(MODEL_PATH).NCA_WEIGHT_SET_NAMES;
  for (const name of ["planarian", "planarian-regrowth"]) assert.ok(names.includes(name), `${name} is a weight set`);
});

test("200 c2: the cut-and-regrow metric decides the opening set, and the kernel opens on it", { skip }, async (t) => {
  const d = await decide();
  t.diagnostic(JSON.stringify({ flip: d.flip, planarian: [d.planarian.stuck, d.planarian.median], "planarian-regrowth": [d["planarian-regrowth"].stuck, d["planarian-regrowth"].median] }));
  for (const set of ["planarian", "planarian-regrowth"]) assert.ok(d[set].mse.length === SEEDS && d[set].mse.every(Number.isFinite), `${set}: ${SEEDS} finite readings`);
  const { NeuralCellularAutomatonKernel: K } = require(KERNEL_PATH);
  const k = new K();
  k.init(64, 64, {});
  const weights = k.paramSchema.find((p) => p.key === "weights");
  assert.equal(weights.default, d.opening, `the opening set (${d.flip ? "flip: the cut-trained set regrows measurably better" : "no flip"})`);
  const other = new K(), unknown = new K();
  other.init(64, 64, { weights: d.opening, organisms: 1, fireRate: 0.5, seed: 7 });
  unknown.init(64, 64, { weights: "no-such-set", organisms: 1, fireRate: 0.5, seed: 7 });
  k.init(64, 64, { seed: 7 });
  for (let i = 0; i < 40; i += 1) { k.step(1 / 60); other.step(1 / 60); unknown.step(1 / 60); }
  const bytes = (x) => Buffer.from(x.readFullState().buffer);
  assert.ok(bytes(k).equals(bytes(other)), "the default parameters run the opening set");
  assert.ok(bytes(unknown).equals(bytes(other)), "an unknown weights name falls back to the opening set (card 175's fallback rule)");
});

test("200 c3: the copy changes only on a flip, and then names the opening set", { skip }, async () => {
  const d = await decide();
  const copy = ["src/app/about.ts", "essays/neural-cellular-automaton.md"];
  if (!d.flip) {
    const touched = git("status", "--porcelain", "--untracked-files=all", "--", "src/sims/neural-cellular-automaton/kernel.ts", ...copy);
    assert.equal(touched.stdout, "", "no flip: kernel, About and essay unchanged");
    return;
  }
  const essay = readFileSync(resolve(ROOT, copy[1]), "utf8");
  assert.ok(essay.includes("planarian-regrowth.json"), "the essay names the opening set's file");
  // About holds every sim's text (card 184 sweeps their dashes), so only the lines this card adds are checked there.
  const added = git("diff", "HEAD", "--", copy[0]).stdout.split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).join("\n");
  assert.equal(/[\u2013\u2014]/.test(essay + added), false, "no en or em dash in the essay or the added About lines");
});
// AUTOMETTA-CONTRACT-END
