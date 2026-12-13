const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
const { inflateSync } = require("node:zlib");
const { resolve } = require("node:path");

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/175-nca-cpu-kernel.md
const skip = process.env.NCA_175 !== "1" && "set NCA_175=1";
const ROOT = resolve(__dirname, "../../..");
const KERNEL_PATH = process.env.NCA_175_KERNEL ? resolve(process.env.NCA_175_KERNEL) : resolve(ROOT, ".test-build/sims/neural-cellular-automaton/kernel.js");
const MODEL_PATH = process.env.NCA_175_MODEL ? resolve(process.env.NCA_175_MODEL) : resolve(ROOT, ".test-build/sims/neural-cellular-automaton/model.js");
const C = 16;
const load = () => ({ mod: require(KERNEL_PATH), model: require(MODEL_PATH) });
const json = () => JSON.parse(readFileSync(resolve(ROOT, "src/sims/neural-cellular-automaton/weights/planarian.json"), "utf8"));

function decode(layer) {
  const b = Buffer.from(layer.data_b64, "base64");
  const out = new Float32Array(b.length / 4);
  for (let i = 0; i < out.length; i += 1) out[i] = b.readFloatLE(i * 4);
  return out;
}

// The executable spec at fire rate 1, the rule the weights were trained under: EVERY cell computes, alive or not; the
// alive-after test reads that new state (a dead cell's update can keep a neighbour alive); then the mask.
function reference(weights, W, H, cells) {
  const w1 = decode(weights.layers.w1), b1 = decode(weights.layers.b1), w2 = decode(weights.layers.w2);
  let s = new Float32Array(W * H * C), n = new Float32Array(W * H * C);
  for (let i = 0; i < cells.length; i += 2) for (let c = 3; c < C; c += 1) s[(cells[i + 1] * W + cells[i]) * C + c] = 1;
  const p = new Float64Array(48), h = new Float64Array(128);
  const alive = (st) => {
    const a = new Uint8Array(W * H);
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
      let m = -Infinity;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < W && yy < H) m = Math.max(m, st[(yy * W + xx) * C + 3]);
      }
      a[y * W + x] = m > 0.1 ? 1 : 0;
    }
    return a;
  };
  const at = (x, y, c) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : s[(y * W + x) * C + c]);
  return {
    get state() { return s; },
    step() {
      const pre = alive(s);
      for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
        const base = (y * W + x) * C;
        for (let c = 0; c < C; c += 1) {
          // Sobel-x rows dy = -1..1, columns dx = -1..1: [-1,0,1],[-2,0,2],[-1,0,1], over 8; Sobel-y its transpose.
          const gx = (at(x + 1, y - 1, c) - at(x - 1, y - 1, c) + 2 * (at(x + 1, y, c) - at(x - 1, y, c)) + at(x + 1, y + 1, c) - at(x - 1, y + 1, c)) / 8;
          const gy = (at(x - 1, y + 1, c) - at(x - 1, y - 1, c) + 2 * (at(x, y + 1, c) - at(x, y - 1, c)) + at(x + 1, y + 1, c) - at(x + 1, y - 1, c)) / 8;
          p[c * 3] = s[base + c]; p[c * 3 + 1] = gx; p[c * 3 + 2] = gy;
        }
        for (let j = 0; j < 128; j += 1) {
          let acc = b1[j];
          for (let i = 0; i < 48; i += 1) acc += w1[j * 48 + i] * p[i];
          h[j] = acc > 0 ? acc : 0;
        }
        for (let c = 0; c < C; c += 1) {
          let acc = 0;
          for (let j = 0; j < 128; j += 1) acc += w2[c * 128 + j] * h[j];
          n[base + c] = s[base + c] + acc;
        }
      }
      const post = alive(n);
      for (let i = 0; i < W * H; i += 1) if (!(pre[i] && post[i])) n.fill(0, i * C, i * C + C);
      [s, n] = [n, s];
    },
  };
}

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

// Mean over the 64x64x4 RGBA values of the window whose cell (32, 32) is (sx, sy); the target sits at (12, 12) in it.
function windowMse(state, W, sx, sy, t) {
  let sum = 0;
  for (let y = 0; y < 64; y += 1) for (let x = 0; x < 64; x += 1) for (let c = 0; c < 4; c += 1) {
    const tx = x - 12, ty = y - 12;
    const tv = tx >= 0 && ty >= 0 && tx < 40 && ty < 40 ? t[(ty * 40 + tx) * 4 + c] : 0;
    const d = state[((sy - 32 + y) * W + (sx - 32 + x)) * C + c] - tv;
    sum += d * d;
  }
  return sum / (64 * 64 * 4);
}

function kernel(W, H, params) {
  const { mod } = load();
  const k = new mod.NeuralCellularAutomatonKernel();
  k.init(W, H, { weights: "planarian", organisms: 1, fireRate: 0.5, ...params });
  return k;
}
const steps = (k, n) => { for (let i = 0; i < n; i += 1) k.step(1 / 60); };
const maxDiff = (a, b) => { assert.equal(a.length, b.length, "same length"); let d = 0; for (let i = 0; i < a.length; i += 1) d = Math.max(d, Math.abs(a[i] - b[i])); return d; };
const living = (full) => { let n = 0; for (let i = 3; i < full.length; i += C) if (full[i] > 0.1) n += 1; return n; };

test("175 c1: module shape, interface members and the parameter schema", { skip }, () => {
  const { mod, model } = load();
  assert.deepEqual(Object.keys(mod).filter((k) => typeof mod[k] === "function").sort(), ["NeuralCellularAutomatonKernel", "selfTest"]);
  assert.equal(mod.selfTest(), true);
  const k = kernel(64, 64, {});
  assert.equal(k.name, "Neural Cellular Automaton");
  assert.equal(k.channelCount, 4);
  assert.deepEqual(k.channelRanges.map((r) => [...r]), [[0, 1], [0, 1], [0, 1], [0, 1]]);
  assert.equal(k.channelLabels.length, 4);
  const schema = k.paramSchema.map((d) => [d.key, d.label, d.type, d.default, d.min ?? null, d.max ?? null, d.step ?? null, d.group ?? null, d.live === true]);
  assert.deepEqual(schema, [["weights", "Organism", "enum", "planarian", null, null, null, null, false], ["organisms", "Organisms", "number", 1, 1, 6, 1, null, false], ["fireRate", "Fire rate", "number", 0.5, 0.1, 1, 0.05, null, true]]);
  assert.deepEqual([...k.paramSchema[0].options], [...model.NCA_WEIGHT_SET_NAMES], "the weights options are the weight sets");
  assert.ok(k.paramSchema[0].options.includes("planarian"), "planarian is a weights option");
  assert.ok(!k.paramSchema.some((d) => d.key === "seed"), "seed is not a control");
  assert.deepEqual(k.metricSchema.map((m) => [m.key, m.label, m.featured === true, m.range ?? null]), [["livingCells", "Living cells", true, null]]);
  for (const f of ["applyImpulse", "readFullState", "loadFullState"]) assert.equal(typeof k[f], "function", f);
  assert.equal(k.readState(), k.readState(), "stable readState reference");
  assert.equal(k.readFullState(), k.readFullState(), "stable full-state reference");
  assert.equal(k.readState().length, 64 * 64 * 4);
  assert.equal(k.readFullState().length, 64 * 64 * C);
});

test("175 c2: model module seeds the cells and serves the committed weights bit for bit", { skip }, () => {
  const { model } = load();
  assert.deepEqual(Array.from(model.ncaSeedCells(64, 64, 1)), [32, 32]);
  assert.deepEqual(Array.from(model.ncaSeedCells(115, 68, 3)), [19, 34, 57, 34, 95, 34]);
  assert.deepEqual(Array.from(model.ncaSeedCells(7, 5, 2)), [1, 2, 5, 2]);
  assert.ok(model.NCA_WEIGHT_SET_NAMES.includes("planarian"));
  const w = json(), got = model.ncaWeights("planarian");
  for (const key of ["w1", "b1", "w2"]) {
    const want = decode(w.layers[key]);
    assert.equal(got[key].length, want.length, `${key} length`);
    assert.ok(got[key].every((v, i) => Object.is(v, want[i])), `${key} as in planarian.json`);
  }
  assert.deepEqual([w.layers.w1.shape, w.layers.b1.shape, w.layers.w2.shape], [[128, 48], [128], [16, 128]]);
  assert.equal(w.spec.fire_rate, 0.5);
  assert.equal(w.spec.alive_threshold, 0.1);
});

test("175 c3: at fire rate 1 the full state equals the trained rule's", { skip }, () => {
  const w = json();
  for (const [W, H, organisms, cells, checks] of [
    [64, 64, 1, [32, 32], [1, 8, 32]],
    [80, 64, 1, [40, 32], [32]],
    [96, 64, 2, [24, 32, 72, 32], [32]],
    [40, 24, 1, [20, 12], [48]],
  ]) {
    const k = kernel(W, H, { fireRate: 1, organisms, seed: 9 });
    const r = reference(w, W, H, cells);
    let done = 0;
    for (const at of checks) {
      for (; done < at; done += 1) { k.step(1 / 60); r.step(); }
      const d = maxDiff(k.readFullState(), r.state);
      assert.ok(d <= 1e-4, `${W}x${H}, ${organisms} organism(s), update ${at}: max diff ${d}`);
      assert.ok(living(r.state) > 0, "the reference is alive");
      const view = k.readState(), full = k.readFullState();
      for (let i = 0; i < W * H; i += 1) for (let c = 0; c < 4; c += 1) assert.equal(view[i * 4 + c], full[i * C + c]);
    }
  }
  // 3x1: the trained rule keeps the middle cell through its dead right neighbour's update; skipping every cell
  // that is not alive before erases it (checked against the spike's PyTorch model).
  const k = kernel(3, 1, { fireRate: 1, seed: 9 }), r = reference(w, 3, 1, []);
  const lone = Float32Array.from([-.065, -.126, .007, .119, -.12, .199, -.178, .162, -.124, -.052, -.118, -.111, -.034, .09, -.089, .211,
    .042, .01, -.118, .079, .115, .127, .167, -.2, -.043, .06, -.079, .062, -.039, .202, .078, .152,
    -.168, .096, -.144, .063, .129, -.142, .07, -.173, .125, .149, .156, -.183, .019, -.198, .131, .147]);
  k.loadFullState(lone);
  r.state.set(lone);
  assert.equal(maxDiff(k.readFullState(), lone), 0, "loadFullState copies in");
  assert.equal(k.readState()[3], lone[3], "and refreshes readState");
  k.step(1 / 60); r.step();
  assert.ok(r.state[C + 3] > 0.05, "the trained rule keeps the middle cell");
  const d = maxDiff(k.readFullState(), r.state);
  assert.ok(d <= 1e-4, `3x1, dead cells computed: max diff ${d}`);
});

test("175 c4: under fire rate 0.5 the planarian grows and persists on seeds 1 to 5", { skip }, () => {
  const t = target40();
  for (let seed = 1; seed <= 5; seed += 1) {
    const k = kernel(64, 64, { seed });
    const mse = {};
    for (let i = 1; i <= 500; i += 1) {
      k.step(1 / 60);
      if (i === 96 || i === 300 || i === 500) mse[i] = windowMse(k.readFullState(), 64, 32, 32, t);
    }
    assert.ok(mse[96] < 5e-4, `seed ${seed}: update 96 MSE ${mse[96]}`);
    assert.ok(mse[300] < 1e-4, `seed ${seed}: update 300 MSE ${mse[300]}`);
    assert.ok(mse[500] < 1e-4, `seed ${seed}: update 500 MSE ${mse[500]}`);
  }
});

test("175 c5: on a page-sized grid it grows at the centre and nothing lives outside its window", { skip }, () => {
  const t = target40();
  const k = kernel(115, 68, { seed: 2 });
  steps(k, 300);
  const full = k.readFullState();
  const mse = windowMse(full, 115, 57, 34, t);
  assert.ok(mse < 1e-4, `MSE in the window at update 300 is ${mse}`);
  let outside = 0;
  for (let y = 0; y < 68; y += 1) for (let x = 0; x < 115; x += 1) {
    const inWin = x >= 25 && x < 89 && y >= 2 && y < 66;
    if (!inWin && full[(y * 115 + x) * C + 3] > 0.1) outside += 1;
  }
  assert.equal(outside, 0, "living cells outside the 64x64 window");
  const k3 = kernel(115, 68, { seed: 2, organisms: 3 });
  steps(k3, 300);
  assert.ok(living(k3.readFullState()) > 2.5 * living(full), "three organisms, over 2.5 times the living cells");
});

test("175 c6: the wipe zeroes all 16 channels of exactly the cells under the brush", { skip }, () => {
  const k = kernel(64, 64, { seed: 3 });
  steps(k, 150);
  const before = Float32Array.from(k.readFullState());
  const out = new Float32Array(4);
  k.readMetrics(out);
  const livingBefore = out[0];
  k.applyImpulse(30.3, 40.7, 6, 0);
  assert.equal(maxDiff(k.readFullState(), before), 0, "strength 0 changes nothing");
  k.applyImpulse(30.3, 40.7, 6, 0.5);
  k.applyImpulse(30.3, 30.2, 6, 1);
  const after = k.readFullState();
  let wiped = 0, wipedLiving = 0;
  for (let y = 0; y < 64; y += 1) for (let x = 0; x < 64; x += 1) {
    const under = (x + 0.5 - 30.3) ** 2 + (y + 0.5 - 40.7) ** 2 <= 9 || (x + 0.5 - 30.3) ** 2 + (y + 0.5 - 30.2) ** 2 <= 36;
    for (let c = 0; c < C; c += 1) {
      const i = (y * 64 + x) * C + c;
      if (under) assert.equal(after[i], 0, `${x},${y},${c} wiped`);
      else assert.equal(after[i], before[i], `${x},${y},${c} untouched`);
    }
    if (under) { wiped += 1; if (before[(y * 64 + x) * C + 3] > 0.1) wipedLiving += 1; }
  }
  assert.ok(wiped > 100 && wipedLiving > 50, `brush ${wiped} cells, ${wipedLiving} living`);
  const view = k.readState();
  for (let i = 0; i < 64 * 64 * 4; i += 1) assert.equal(view[i], after[(i >> 2) * C + (i & 3)], "readState follows the wipe");
  k.readMetrics(out);
  assert.equal(out[0], livingBefore - wipedLiving, "living-cell count follows the wipe");
  const a = kernel(64, 64, { seed: 4 }), b = kernel(64, 64, { seed: 4 });
  steps(a, 100); steps(b, 100);
  a.applyImpulse(3, 3, 2, 1);
  steps(a, 50); steps(b, 50);
  assert.equal(maxDiff(a.readFullState(), b.readFullState()), 0, "an empty wipe leaves the run identical");
});

test("175 c7: deterministic per seed; readMetrics is a pure read of the living cells", { skip }, () => {
  const a = kernel(64, 64, { seed: 11 }), b = kernel(64, 64, { seed: 11 }), c = kernel(64, 64, { seed: 12 });
  const out = new Float32Array(4);
  for (let i = 0; i < 80; i += 1) { a.step(1 / 60); a.readMetrics(out); b.step(i % 2 ? 0.5 : 0.001); c.step(1 / 60); }
  assert.ok(Buffer.from(a.readState().buffer).equals(Buffer.from(b.readState().buffer)), "readState identical with or without readMetrics");
  assert.equal(maxDiff(a.readFullState(), b.readFullState()), 0, "same seed, same run whatever dt");
  assert.ok(maxDiff(a.readFullState(), c.readFullState()) > 0, "another seed fires other cells");
  out.fill(-1);
  a.readMetrics(out);
  assert.equal(out[0], living(a.readFullState()));
  assert.ok(out[0] > 200, `living cells after 80 updates: ${out[0]}`);
  assert.deepEqual(Array.from(out.subarray(1)), [-1, -1, -1], "writes only its one metric");
  const tiny = kernel(1, 1, {});
  steps(tiny, 3);
  tiny.readMetrics(out);
  assert.ok(Number.isFinite(out[0]) && tiny.readState().length === 4, "a 1x1 grid is safe");
});

test("175 c8: fireRate is live across init; the seed, organisms and grid size reset", { skip }, () => {
  const P = { weights: "planarian", organisms: 1, fireRate: 0.5, seed: 5 };
  const k = kernel(64, 64, P), out = new Float32Array(1), twin = kernel(64, 64, P);
  steps(k, 60); steps(twin, 60);
  k.init(64, 64, { ...P });
  steps(k, 40); steps(twin, 40);
  assert.equal(maxDiff(k.readFullState(), twin.readFullState()), 0, "a live init keeps state and generator");
  const kept = Float32Array.from(k.readFullState());
  k.init(64, 64, { ...P, fireRate: 1 });
  assert.equal(maxDiff(k.readFullState(), kept), 0, "a live change keeps the grown state");
  const r = reference(json(), 64, 64, [32, 32]);
  r.state.set(kept);
  for (let i = 0; i < 8; i += 1) { k.step(1 / 60); r.step(); }
  assert.ok(maxDiff(k.readFullState(), r.state) <= 1e-4, "the new fire rate applies next update");
  for (const [W, change, cells] of [[64, { seed: 6 }, 1], [64, { organisms: 2 }, 2], [65, {}, 1]]) {
    k.init(W, 64, { ...P, fireRate: 1, ...change });
    k.readMetrics(out);
    assert.equal(out[0], cells, `a structural change (${JSON.stringify(change)}, width ${W}) re-seeds`);
  }
});
// AUTOMETTA-CONTRACT-END
