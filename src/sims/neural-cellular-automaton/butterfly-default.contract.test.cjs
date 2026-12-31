const assert = require("node:assert/strict");
const test = require("node:test");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { spawnSync } = require("node:child_process");
const { inflateSync } = require("node:zlib");
const { resolve } = require("node:path");
const { Worker } = require("node:worker_threads");

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/204-nca-butterfly-default.md
const skip = process.env.NCA_204 !== "1" && "set NCA_204=1";
const ROOT = resolve(__dirname, "../../..");
const DIR = "src/sims/neural-cellular-automaton";
const KERNEL_PATH = resolve(ROOT, ".test-build/sims/neural-cellular-automaton/kernel.js");
const MODEL_PATH = resolve(ROOT, ".test-build/sims/neural-cellular-automaton/model.js");
const PRESETS_PATH = resolve(ROOT, ".test-build/app/presets.js");
const INPUT = "training/nca/exports/butterfly-64.json";
const INSTALLED = `${DIR}/weights/butterfly.json`;
const INPUT_SHA = "f7f4c841af802a753cf7061bb6eaedfbe06972c99574584756cec84bd5efbed7";
const INPUT_BYTES = 47624;
// The three sets this card must not touch, and the planarian export card 178 made, as they stand on the base (4e1a5f578).
const UNCHANGED = {
  [`${DIR}/weights/aw-mark.json`]: "8250c82750edc46e974852493b17cb240655d53e11d03845717e60cb57112daa",
  [`${DIR}/weights/planarian.json`]: "406481dca7e5f8c085818f7fd9c9bf0f783af9b6d1dfda3daf8e7cf9f806ebff",
  [`${DIR}/weights/planarian-regrowth.json`]: "f4218894343b1744c6d8868b410a30746db46074bde46361bcbce34edf8e65d2",
  "training/nca/exports/planarian.json": "f4218894343b1744c6d8868b410a30746db46074bde46361bcbce34edf8e65d2",
};
// The generator sorts file names, and "planarian-regrowth.json" sorts before "planarian.json".
const NAMES = ["aw-mark", "butterfly", "planarian-regrowth", "planarian"];
const SET_NAME_LITERAL = /["'`](aw-mark|butterfly|planarian|planarian-regrowth)["'`]/;
const P = (weights, organisms, fireRate) => ({ weights, organisms, fireRate });
const PRESETS = [
  { id: "butterfly", label: "The butterfly", params: P("butterfly", 1, 0.5) },
  { id: "grow", label: "Grow from one cell", params: P("planarian", 1, 0.5) },
  { id: "three-organisms", label: "Three at once", params: P("planarian", 3, 0.5) },
  { id: "slow-cells", label: "A quarter of cells fire", params: P("planarian", 1, 0.25) },
  { id: "all-at-once", label: "Every cell at once", params: P("planarian", 1, 1) },
  { id: "aw-mark", label: "The AW mark", params: P("aw-mark", 1, 0.5) },
  { id: "regrowth", label: "Trained with cuts", params: P("planarian-regrowth", 1, 0.5) },
];
// The desktop page's grid at 1440 by 900 (115 by 68 cells) and three seeds.
const W = 115, H = 68, SEEDS = [1, 2, 3];
// Bounds. Orchestrator's readings of 2026-12-19, CPU kernel, 115 by 68, fire rate 0.5, seeds 1 to 6, on a reference build:
// error at 300 updates 0.0037 to 0.0043, at 4,000 updates 0.0058 to 0.0073 (8,000: up to 0.0082);
// lit cells 1,823 to 1,968 from 100 to 8,000 updates; one region of 8 or more cells at every reading;
// box 54 to 57 wide and 48 to 50 high, its centre within 1 cell of the seed; error against the unmirrored art 0.070 to 0.075.
// Wound (48-cell band of radius 4 at update 400): error 0.030 and about 380 lit cells gone just after,
// 0.0039 to 0.0051 300 updates later and 0.0047 to 0.0072 1,200 updates later, one region again by then.
// Wrong sets for scale: the planarian sets score 0.127 against the butterfly, an empty grid 0.130.
const B = {
  grown: 0.0065, held: 0.011, mirrorRatio: 5, litMin: 1650, litMax: 2100, width: [50, 60], height: [45, 55], centre: 3,
  woundAfterMin: 0.02, woundDropMin: 250, healed300: 0.0075, healed1200: 0.011,
};
const sha = (path) => createHash("sha256").update(readFileSync(resolve(ROOT, path))).digest("hex");

// The artwork premultiplied over black, RGB in [0, 1], rows top down as drawn.
function artwork() {
  const buf = readFileSync(resolve(ROOT, "art/targets/butterfly-64.png"));
  let off = 8, w = 0, h = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off), type = buf.toString("ascii", off + 4, off + 8), d = buf.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") { w = d.readUInt32BE(0); h = d.readUInt32BE(4); assert.equal(d[8] * 100 + d[9], 806, "8-bit RGBA"); }
    if (type === "IDAT") idat.push(d);
    off += 12 + len;
  }
  assert.deepEqual([w, h], [64, 64], "the artwork is 64 by 64");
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
  const out = new Float32Array(64 * 64 * 3);
  for (let p = 0; p < 64 * 64; p += 1) for (let c = 0; c < 3; c += 1) out[p * 3 + c] = (px[p * 4 + c] / 255) * (px[p * 4 + 3] / 255);
  return out;
}

// One reading of a full state: lit cells (largest colour channel, clamped, above 0.1), 4-connected lit regions of 8 or
// more cells, the lit bounding box, and the mean squared RGB error against the artwork centred on the seed cell, best
// over shifts of up to 2 cells. The set is mirrored for WebGL2, which draws row 0 at the bottom, so in the kernel's
// memory the butterfly is upside down: "mirrored" compares with the artwork flipped top to bottom, "upright" without.
function reading(s, W, H, art) {
  const rgb = new Float32Array(W * H * 3), lit = new Uint8Array(W * H);
  let n = 0, x0 = W, x1 = -1, y0 = H, y1 = -1;
  for (let i = 0; i < W * H; i += 1) {
    let m = 0;
    for (let c = 0; c < 3; c += 1) { const v = Math.min(1, Math.max(0, s[i * 16 + c])); rgb[i * 3 + c] = v; m = Math.max(m, v); }
    if (m > 0.1) { lit[i] = 1; n += 1; const x = i % W, y = (i - x) / W; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  const seen = new Uint8Array(W * H), regions = [];
  for (let start = 0; start < W * H; start += 1) {
    if (!lit[start] || seen[start]) continue;
    let size = 0;
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const at = stack.pop(), x = at % W, y = (at - x) / W;
      size += 1;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (lit[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
      }
    }
    if (size >= 8) regions.push(size);
  }
  const sx = Math.floor(W / 2), sy = Math.floor(H / 2);
  const error = (flipRows) => {
    let best = Infinity;
    for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) {
      let sum = 0;
      for (let ay = 0; ay < 64; ay += 1) for (let ax = 0; ax < 64; ax += 1) {
        const gx = sx - 32 + ax + dx, gy = sy - 32 + ay + dy, ty = flipRows ? 63 - ay : ay;
        for (let c = 0; c < 3; c += 1) {
          const v = gx < 0 || gy < 0 || gx >= W || gy >= H ? 0 : rgb[(gy * W + gx) * 3 + c];
          const e = v - art[(ty * 64 + ax) * 3 + c];
          sum += e * e;
        }
      }
      best = Math.min(best, sum / (64 * 64 * 3));
    }
    return best;
  };
  return { lit: n, regions: regions.sort((a, b) => b - a), box: [x0, y0, x1, y1], mirrored: error(true), upright: error(false) };
}

// One seed on its own thread: grow the named set from the centre seed, read at 300 and 4,000 updates, and from the state
// at update 400 cut the page's drag wound (a 48-cell band of radius 4, 10.5 rows off the seed row) into a fresh kernel
// and read it just after and 300 and 1,200 updates later.
function seedRun(K, weights, W, H, seed, art) {
  const k = new K();
  k.init(W, H, { weights, organisms: 1, fireRate: 0.5, seed });
  const out = { seed, hold: {}, wound: {} };
  let n = 0, at400 = null;
  for (const mark of [300, 4000]) {
    while (n < mark) { k.step(1 / 60); n += 1; if (n === 400) at400 = Float32Array.from(k.readFullState()); }
    out.hold[mark] = reading(k.readFullState(), W, H, art);
  }
  k.destroy();
  const w = new K();
  w.init(W, H, { weights, organisms: 1, fireRate: 0.5, seed: seed + 1000 });
  w.loadFullState(at400);
  out.wound.before = reading(w.readFullState(), W, H, art);
  const cx = Math.floor(W / 2), row = Math.floor(H / 2) - 10.5;
  for (let x = cx - 24; x <= cx + 24; x += 1) w.applyImpulse(x + 0.5, row, 4, 1);
  out.wound[0] = reading(w.readFullState(), W, H, art);
  let m = 0;
  for (const later of [300, 1200]) { while (m < later) { w.step(1 / 60); m += 1; } out.wound[later] = reading(w.readFullState(), W, H, art); }
  w.destroy();
  return out;
}
let runs = null;
function seedRuns() {
  if (runs) return runs;
  const art = artwork();
  runs = Promise.all(SEEDS.map((seed) => new Promise((done, fail) => {
    const code = `const { parentPort, workerData: d } = require("node:worker_threads");
      ${reading.toString()}
      ${seedRun.toString()}
      const { NeuralCellularAutomatonKernel: K } = require(d.kernel);
      parentPort.postMessage(seedRun(K, "butterfly", d.W, d.H, d.seed, d.art));`;
    const worker = new Worker(code, { eval: true, workerData: { kernel: KERNEL_PATH, W, H, seed, art } });
    worker.once("message", done);
    worker.once("error", fail);
  })));
  return runs;
}
function organism(r, label) {
  assert.equal(r.regions.length, 1, `${label}: one lit region of 8 or more cells (regions ${JSON.stringify(r.regions.slice(0, 5))})`);
  assert.ok(r.regions[0] >= 0.98 * r.lit, `${label}: the region holds nearly every lit cell (${r.regions[0]} of ${r.lit})`);
  assert.ok(r.lit >= B.litMin && r.lit <= B.litMax, `${label}: ${r.lit} lit cells, expected ${B.litMin} to ${B.litMax}`);
  const [x0, y0, x1, y1] = r.box, wide = x1 - x0 + 1, high = y1 - y0 + 1;
  assert.ok(wide >= B.width[0] && wide <= B.width[1] && high >= B.height[0] && high <= B.height[1], `${label}: box ${wide} by ${high}`);
  assert.ok(Math.abs((x0 + x1) / 2 - Math.floor(W / 2)) <= B.centre && Math.abs((y0 + y1) / 2 - Math.floor(H / 2)) <= B.centre, `${label}: box ${JSON.stringify(r.box)} centred on the seed`);
  assert.ok(r.upright >= B.mirrorRatio * r.mirrored, `${label}: mirrored for WebGL2 (mirrored ${r.mirrored.toFixed(5)}, upright ${r.upright.toFixed(5)})`);
}
const decode = (b64) => { const b = Buffer.from(b64, "base64"); return new Float32Array(b.buffer, b.byteOffset, b.length / 4); };
const sameFloats = (a, b) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

test("204 c1: the butterfly is installed byte for byte from the card's Input", { skip }, () => {
  assert.equal(readFileSync(resolve(ROOT, INPUT)).length, INPUT_BYTES, "the Input's size");
  assert.equal(sha(INPUT), INPUT_SHA, "the Input is the set trained on 7 December 2026");
  assert.ok(readFileSync(resolve(ROOT, INSTALLED)).equals(readFileSync(resolve(ROOT, INPUT))), `${INSTALLED} is the Input byte for byte`);
  const { provenance } = JSON.parse(readFileSync(resolve(ROOT, INSTALLED), "utf8"));
  assert.deepEqual([provenance.target, provenance.train_steps, provenance.seed], ["butterfly-64.png", 20000, 1]);
});

test("204 c2: weights.ts is the generator's output and serves the four sets, the butterfly bit for bit", { skip }, () => {
  const gen = spawnSync(process.execPath, ["scripts/nca-weights-module.mjs", "--check"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(gen.status, 0, `weights.ts is current: ${gen.stdout}${gen.stderr}`);
  const model = require(MODEL_PATH);
  assert.deepEqual([...model.NCA_WEIGHT_SET_NAMES], NAMES, "the Organism names, in the generator's order");
  const { layers } = JSON.parse(readFileSync(resolve(ROOT, INPUT), "utf8"));
  const served = model.ncaWeights("butterfly");
  for (const key of ["w1", "b1", "w2"]) assert.ok(sameFloats(served[key], decode(layers[key].data_b64)), `butterfly ${key} is served bit for bit`);
});

// Guard: holds on the base and on a correct change alike.
test("204 c3: the AW mark and both planarian sets are byte for byte what they were, and still served", { skip }, () => {
  for (const [path, digest] of Object.entries(UNCHANGED)) assert.equal(sha(path), digest, `${path} unchanged`);
  const model = require(MODEL_PATH);
  for (const name of ["aw-mark", "planarian", "planarian-regrowth"]) {
    const { layers } = JSON.parse(readFileSync(resolve(ROOT, `${DIR}/weights/${name}.json`), "utf8")), served = model.ncaWeights(name);
    for (const key of ["w1", "b1", "w2"]) assert.ok(sameFloats(served[key], decode(layers[key].data_b64)), `${name} ${key} is served bit for bit`);
  }
});

test("204 c4: the kernel opens on the butterfly and an unknown or missing name falls back to it, on the CPU and the GPU path", { skip }, () => {
  const { NeuralCellularAutomatonKernel: K } = require(KERNEL_PATH);
  const probe = new K();
  probe.init(64, 64, {});
  const weights = probe.paramSchema.find((p) => p.key === "weights");
  assert.equal(weights.default, "butterfly", "the Organism default");
  assert.deepEqual([...weights.options], NAMES, "the Organism options");
  const run = (params) => {
    const k = new K();
    k.init(80, 72, { organisms: 1, fireRate: 0.5, seed: 7, ...params });
    for (let i = 0; i < 40; i += 1) k.step(1 / 60);
    return Buffer.from(Float32Array.from(k.readFullState()).buffer);
  };
  const butterfly = run({ weights: "butterfly" });
  assert.ok(run({}).equals(butterfly), "the default parameters run the butterfly");
  assert.ok(run({ weights: "no-such-set" }).equals(butterfly), "an unknown name falls back to the butterfly");
  assert.ok(run({ weights: 42 }).equals(butterfly), "a value that is not a name falls back to the butterfly");
  assert.equal(run({ weights: "planarian-regrowth" }).equals(butterfly), false, "control: another set runs different weights");
  // The GPU engine is not in the Node build; its fallback must name no set of its own (the browser contract runs it).
  const gpu = readFileSync(resolve(ROOT, "src/app/ncaGpu.ts"), "utf8");
  assert.equal(SET_NAME_LITERAL.test(gpu), false, `src/app/ncaGpu.ts names no weight set literally (${(gpu.match(SET_NAME_LITERAL) ?? [""])[0]})`);
});

test("204 c5: in the CPU kernel the butterfly grows into one organism near the artwork and holds to 4,000 updates, seeds 1 to 3", { skip }, async (t) => {
  const got = await seedRuns();
  t.diagnostic(JSON.stringify(got.map((r) => ({ seed: r.seed, e300: +r.hold[300].mirrored.toFixed(5), e4000: +r.hold[4000].mirrored.toFixed(5), lit: [r.hold[300].lit, r.hold[4000].lit] }))));
  for (const r of got) {
    organism(r.hold[300], `seed ${r.seed}, 300 updates`);
    assert.ok(r.hold[300].mirrored <= B.grown, `seed ${r.seed}: error at 300 updates ${r.hold[300].mirrored.toFixed(5)}, at most ${B.grown}`);
    organism(r.hold[4000], `seed ${r.seed}, 4,000 updates`);
    assert.ok(r.hold[4000].mirrored <= B.held, `seed ${r.seed}: error at 4,000 updates ${r.hold[4000].mirrored.toFixed(5)}, at most ${B.held}`);
  }
});

test("204 c6: a drag wound across the grown butterfly closes, seeds 1 to 3", { skip }, async (t) => {
  const got = await seedRuns();
  t.diagnostic(JSON.stringify(got.map((r) => ({ seed: r.seed, before: +r.wound.before.mirrored.toFixed(5), after: +r.wound[0].mirrored.toFixed(5), at300: +r.wound[300].mirrored.toFixed(5), at1200: +r.wound[1200].mirrored.toFixed(5) }))));
  for (const r of got) {
    organism(r.wound.before, `seed ${r.seed}, before the wound`);
    assert.ok(r.wound.before.lit - r.wound[0].lit >= B.woundDropMin, `seed ${r.seed}: the band cleared ${r.wound.before.lit - r.wound[0].lit} lit cells`);
    assert.ok(r.wound[0].mirrored >= B.woundAfterMin, `seed ${r.seed}: the wound shows (error ${r.wound[0].mirrored.toFixed(5)})`);
    organism(r.wound[300], `seed ${r.seed}, 300 updates after the wound`);
    assert.ok(r.wound[300].mirrored <= B.healed300, `seed ${r.seed}: error 300 updates after the wound ${r.wound[300].mirrored.toFixed(5)}, at most ${B.healed300}`);
    organism(r.wound[1200], `seed ${r.seed}, 1,200 updates after the wound`);
    assert.ok(r.wound[1200].mirrored <= B.healed1200, `seed ${r.seed}: error 1,200 updates after the wound ${r.wound[1200].mirrored.toFixed(5)}, at most ${B.healed1200}`);
  }
});

test("204 c7: the opening is deterministic for a seed and differs between seeds", { skip }, (t) => {
  const { NeuralCellularAutomatonKernel: K } = require(KERNEL_PATH);
  const art = artwork();
  const at200 = (seed) => {
    const k = new K();
    k.init(W, H, { seed });
    for (let i = 0; i < 200; i += 1) k.step(1 / 60);
    return Float32Array.from(k.readFullState());
  };
  const a = at200(11), b = at200(11), c = at200(12);
  assert.ok(Buffer.from(a.buffer).equals(Buffer.from(b.buffer)), "seed 11 twice: identical full states");
  assert.equal(Buffer.from(a.buffer).equals(Buffer.from(c.buffer)), false, "seeds 11 and 12 differ");
  const r = reading(a, W, H, art);
  t.diagnostic(JSON.stringify({ seed: 11, updates: 200, mirrored: +r.mirrored.toFixed(5), lit: r.lit }));
  assert.ok(r.mirrored <= 0.0085, `the opening at 200 updates is the butterfly (error ${r.mirrored.toFixed(5)}, at most 0.0085)`);
});

test("204 c8: presets add the butterfly as the opening and leave the six others as they were", { skip }, () => {
  const { presetsFor } = require(PRESETS_PATH);
  assert.deepEqual(JSON.parse(JSON.stringify(presetsFor("neural-cellular-automaton"))), PRESETS);
  const { NeuralCellularAutomatonKernel: K } = require(KERNEL_PATH);
  const k = new K();
  k.init(64, 64, {});
  const defaults = Object.fromEntries(k.paramSchema.map((p) => [p.key, p.default]));
  assert.deepEqual(PRESETS[0].params, defaults, "the butterfly preset is the kernel's opening");
});

// Guard: holds on the base and on a correct change alike.
test("204 c9: seeding and the kernel contract are unchanged", { skip }, () => {
  const { ncaSeedCells } = require(MODEL_PATH);
  assert.deepEqual(ncaSeedCells(115, 68, 1), [57, 34]);
  assert.deepEqual(ncaSeedCells(115, 68, 3), [19, 34, 57, 34, 95, 34]);
  assert.deepEqual(ncaSeedCells(64, 124, 2), [16, 62, 48, 62]);
  assert.match(readFileSync(resolve(ROOT, "docs/INTERFACE.md"), "utf8"), /\*\*Status: reviewed contract, v1\.4\.0 \(2026-11-27\)\*\*/);
});
// AUTOMETTA-CONTRACT-END
