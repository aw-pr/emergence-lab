const assert = require("node:assert/strict");
const test = require("node:test");
const { createHash } = require("node:crypto");
const { existsSync, readFileSync } = require("node:fs");
const { spawnSync } = require("node:child_process");
const { inflateSync } = require("node:zlib");
const { resolve } = require("node:path");

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/178-nca-training-pipeline.md
const skip = process.env.NCA_178 !== "1" && "set NCA_178=1";
const ROOT = resolve(__dirname, "../../..");
const WEIGHTS = process.env.NCA_178_WEIGHTS ? resolve(process.env.NCA_178_WEIGHTS) : resolve(ROOT, "training/nca/exports/planarian.json");
const TARGET = "art/targets/planarian-40.png";
const TARGET_SHA = "be2f9f976069293f1c9f3914725e320df9e2deca4aa7d8acf6ee00971d0e9284";
const C = 16;
const sha = (path) => createHash("sha256").update(readFileSync(resolve(ROOT, path))).digest("hex");
const git = (...args) => spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });

function decode(layer) {
  const b = Buffer.from(layer.data_b64, "base64");
  const out = new Float32Array(b.length / 4);
  for (let i = 0; i < out.length; i += 1) out[i] = b.readFloatLE(i * 4);
  return out;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The executable specification on a 64x64 grid, seed cell (32, 32), fire rate 0.5, one draw per cell per update, row-major.
// The trained rule updates every firing cell; this skips only cells with no alive-before cell in their 3x3, which is
// output-identical (such a cell is zeroed, and so is every neighbour whose alive-after test its alpha enters).
function reference(weights, rngSeed) {
  const W = 64, H = 64;
  const w1 = decode(weights.layers.w1), b1 = decode(weights.layers.b1), w2 = decode(weights.layers.w2);
  const rand = mulberry32(rngSeed), fire = new Uint8Array(W * H), near = new Uint8Array(W * H);
  let s = new Float32Array(W * H * C), n = new Float32Array(W * H * C);
  for (let c = 3; c < C; c += 1) s[(32 * W + 32) * C + c] = 1;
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
      for (let i = 0; i < W * H; i += 1) fire[i] = rand() < 0.5 ? 1 : 0;
      near.fill(0);
      for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (pre[y * W + x])
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (x + dx >= 0 && y + dy >= 0 && x + dx < W && y + dy < H) near[(y + dy) * W + x + dx] = 1;
      for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
        const base = (y * W + x) * C;
        if (!near[y * W + x] || !fire[y * W + x]) { n.set(s.subarray(base, base + C), base); continue; }
        for (let c = 0; c < C; c += 1) {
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
  const buf = readFileSync(resolve(ROOT, TARGET));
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

// Mean over 64*64*4 RGBA values; the 40x40 target at (12, 12), zero elsewhere.
function mse(state, t) {
  let sum = 0;
  for (let y = 0; y < 64; y += 1) for (let x = 0; x < 64; x += 1) for (let c = 0; c < 4; c += 1) {
    const tx = x - 12, ty = y - 12;
    const d = state[(y * 64 + x) * C + c] - (tx >= 0 && ty >= 0 && tx < 40 && ty < 40 ? t[(ty * 40 + tx) * 4 + c] : 0);
    sum += d * d;
  }
  return sum / (64 * 64 * 4);
}

test("178 c1: the exported weights carry real provenance from this pipeline", { skip }, () => {
  const w = JSON.parse(readFileSync(WEIGHTS, "utf8"));
  const pv = w.provenance;
  assert.deepEqual(Object.keys(pv).sort(), ["code_commit", "code_sha256", "device", "final_loss", "final_loss_definition", "seed", "source", "target",
    "target_sha256", "torch_version", "train_seconds", "train_steps"], "exactly the card's provenance keys");
  assert.equal(pv.source, "training/nca", "made by the pipeline, not the carding spike");
  assert.equal(pv.target, "planarian-40.png");
  assert.equal(sha(TARGET), TARGET_SHA, "the artwork is the one art/targets/README.md names");
  assert.equal(pv.target_sha256, TARGET_SHA);
  assert.ok(Number.isInteger(pv.seed), "seed recorded");
  assert.equal(pv.train_steps, 8000, "the full 8,000 steps");
  assert.ok(pv.train_seconds > 0, "train_seconds recorded");
  assert.ok(Number.isFinite(pv.final_loss) && pv.final_loss > 0 && pv.final_loss < 0.01, `final_loss ${pv.final_loss}`);
  assert.ok(typeof pv.final_loss_definition === "string" && pv.final_loss_definition.length > 10);
  const pin = readFileSync(resolve(ROOT, "training/nca/requirements.txt"), "utf8").match(/^torch==(\S+)$/im);
  assert.equal(pv.torch_version, pin && pin[1], "trained with the pinned torch");
  assert.equal(pv.device, "mps", "trained on the Mac GPU");
  assert.match(pv.code_commit, /^[0-9a-f]{40}$/);
  assert.equal(git("merge-base", "--is-ancestor", pv.code_commit, "HEAD").status, 0, "code_commit is HEAD or an ancestor of it");
  assert.deepEqual(Object.keys(pv.code_sha256).sort(), ["training/nca/nca_model.py", "training/nca/train.py"]);
  for (const [path, hex] of Object.entries(pv.code_sha256)) assert.equal(hex, sha(path), `${path} is the code that trained these weights`);
  assert.match(w.spec.training.damage, /half-plane/, "training damage includes half-plane cuts");
  assert.equal(w.spec.channels, 16);
  assert.equal(w.spec.fire_rate, 0.5);
  assert.equal(w.spec.alive_threshold, 0.1);
  assert.deepEqual([w.layers.w1.shape, w.layers.b1.shape, w.layers.w2.shape], [[128, 48], [128], [16, 128]]);
  for (const [key, n] of [["w1", 6144], ["b1", 128], ["w2", 2048]]) {
    const v = decode(w.layers[key]);
    assert.ok(v.length === n && v.every(Number.isFinite), `${key}: ${n} finite values`);
  }
});

test("178 c2: the pipeline files are present, pinned and ignored where they should be", { skip }, () => {
  for (const f of ["nca_model.py", "train.py", "export.py", "requirements.txt", "README.md"]) assert.ok(existsSync(resolve(ROOT, "training/nca", f)), `training/nca/${f}`);
  const pins = readFileSync(resolve(ROOT, "training/nca/requirements.txt"), "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  for (const line of pins) assert.match(line, /^[A-Za-z0-9_.-]+==[0-9][^\s]*$/, `pinned exactly: ${line}`);
  for (const name of ["torch==2.15.0", "numpy==", "pillow=="]) assert.ok(pins.some((l) => l.toLowerCase().startsWith(name)), `requirements pin ${name}`);
  assert.equal(git("check-ignore", "-q", "training/nca/.venv/bin/python").status, 0, "the venv is git-ignored");
  assert.equal(git("check-ignore", "-q", "training/nca/__pycache__/train.cpython-312.pyc").status, 0, "the cache is git-ignored");
  const listed = git("ls-files", "-co", "--exclude-standard", "training").stdout.split("\n").filter(Boolean);
  assert.ok(listed.includes("training/nca/exports/planarian.json"), "the export is in the tree");
  assert.deepEqual(listed.filter((f) => /\.(pt|log|tmp)$/.test(f)), [], "no checkpoint or log in the tree");
  assert.equal(git("diff", "--quiet", "HEAD", "--", "src").status, 0, "the lab's own weights and code are untouched");
});

test("178 c3: grown from one cell, the planarian matches its target on seeds 1 to 5", { skip }, (t) => {
  const w = JSON.parse(readFileSync(WEIGHTS, "utf8")), tg = target40();
  for (let seed = 1; seed <= 5; seed += 1) {
    const r = reference(w, seed), m = {};
    for (let i = 1; i <= 500; i += 1) { r.step(); if (i === 96 || i === 300 || i === 500) m[i] = mse(r.state, tg); }
    t.diagnostic(`seed ${seed}: ${JSON.stringify(m)}`);
    assert.ok(m[96] < 5e-4, `seed ${seed}: update 96 MSE ${m[96]}`);
    assert.ok(m[300] < 1e-4, `seed ${seed}: update 300 MSE ${m[300]}`);
    assert.ok(m[500] < 1e-4, `seed ${seed}: update 500 MSE ${m[500]}`);
  }
});

test("178 c4: cut through the lower half at update 100, it regrows by update 400 on seeds 1 to 20", { skip }, (t) => {
  const w = JSON.parse(readFileSync(WEIGHTS, "utf8")), tg = target40();
  const at400 = [];
  for (let seed = 1; seed <= 20; seed += 1) {
    const r = reference(w, seed);
    for (let i = 1; i <= 400; i += 1) {
      r.step();
      if (i === 100) r.state.fill(0, 32 * 64 * C);
      if (i === 101) assert.ok(mse(r.state, tg) > 1.5e-2, `seed ${seed}: the cut removed the lower half`);
    }
    at400.push(mse(r.state, tg));
  }
  t.diagnostic(`update 400 MSE, seeds 1 to 20: ${JSON.stringify(at400)}`);
  for (let i = 0; i < 20; i += 1) assert.ok(at400[i] < 1e-2, `seed ${i + 1}: update 400 MSE ${at400[i]}`);
  const sorted = [...at400].sort((a, b) => a - b);
  const median = (sorted[9] + sorted[10]) / 2;
  assert.ok(median < 5e-4, `median update 400 MSE over seeds 1 to 20: ${median}`);
});
// AUTOMETTA-CONTRACT-END
