const assert = require("node:assert/strict");
const test = require("node:test");
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, readFileSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");

const ROOT = resolve(__dirname, "../../..");

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/213-picture-networks-256.md
const skip = process.env.NETWORKS_213 !== "1" && "set NETWORKS_213=1";
const BUILD = resolve(ROOT, ".test-build/sims");
const load = (name) => (skip ? {} : require(resolve(BUILD, name)));
const { WeightsAsTissueKernel } = load("weights-as-tissue/kernel.js");
const { NetworkMergingKernel } = load("network-merging/kernel.js");
const network = load("weights-as-tissue/network.js");
const targets = load("weights-as-tissue/targets.js");

const SIDE = 256;
const PIXELS = SIDE * SIDE;
const CELLS = 64;
const CELL_VALUES = CELLS * CELLS * 3;
const PARAMETERS = 4851;
const WEIGHTS = 4752;
const IDS = ["butterfly", "planarian", "aw-mark"];
const NEW_ART_SHA256 = {
  "butterfly-256.png": "b54a022f1af9694ba3120ba83c39d83ccc16fbc4a5967fec067fa1d832c45527",
  "planarian-256.png": "16054301d16d62b0634f63351750bdb3e23ad995138e4ced01ddfce9537c104d",
  "aw-mark-256.png": "c60a4ea51aacd7f823149c15bc71df74ce92622508aabfb8923bc08bed664cd3",
};
const OLD_ART_SHA256 = {
  "butterfly-64.png": "108e2e3ab1e5baebad423920e16f014df6e3961517f602d4c4a545dca2eb57db",
  "planarian-64.png": "9feebbf129597094c0085be87dbb621d844f8c5a8cde5af782c3eed0334e42b9",
  "aw-mark-64.png": "d93f642b6dda3a43237be0bee693248c6cdbbefbe2a876adaf32ac0ed0251eed",
  "butterfly-96.png": "f6296ab476c7e13177e9efc7e1451de006f2d9549f2f87dcb0084cf2ebbebdc1",
  "planarian-40.png": "be2f9f976069293f1c9f3914725e320df9e2deca4aa7d8acf6ee00971d0e9284",
  "aw-mark-40.png": "37a4e6077f04904d95e8b804008fbc15683d2d048b570508a483715de7edc45e",
};
// The network, written out here so that nothing below trusts the build's own
// arithmetic: rows, columns and the offset of each matrix; its biases follow it.
const LAYERS = [
  { rows: 48, cols: 48, weights: 0, biases: 2304 },
  { rows: 48, cols: 48, weights: 2352, biases: 4656 },
  { rows: 3, cols: 48, weights: 4704, biases: 4848 },
];
const FREQUENCY_SEED = 0x243f6a88;
const FREQUENCY_SCALE = 7;
const STRANGER_SEED_MASK = 0x9e3779b9;
const BATCH = 1024;
const RATE = 0.005;
const PHASE_MULTIPLIER = 37;
// Mean absolute difference between the build's 4,851 parameters and this
// file's own trainer after sixteen steps. The orchestrator's reference build
// read 0, and this trainer rewritten in single precision read 5e-9; the same
// trainer visiting the phases in plain order read 0.0057, and visiting only
// the four phases the 64 by 64 picture is drawn from read 0.0044.
const SAME_TRAINING = 2e-5;
// The same comparison after 130 steps, past two laps of the 64 phases.
const SAME_AFTER_LAPS = 1e-4;
const LAPS = 130;
const OTHER_TRAINING = 1e-3;
// Mean squared error over all 65,536 pixels of the 256 drawing, by this file's
// own forward pass. Five seeds a picture on the orchestrator's harness read at
// most 0.0068 (butterfly, 600 steps), 0.0058 (butterfly, 900), 0.0021
// (planarian, 900) and 0.0011 (AW mark, 900). The network the base teaches
// the 64 cell raster reads 0.0086 and 0.0080 on the butterfly at those steps.
const LEARNT = {
  butterfly: { 600: 0.0075, 900: 0.0068 },
  planarian: { 900: 0.003 },
  "aw-mark": { 900: 0.0015 },
};
const PARENT_LEARNT = { a: 0.0068, b: 0.003 };
const SIBLING_FADE_AT_MOST = 0.022;
const STRANGER_FADE_AT_LEAST = 0.027;
// A wiped half of every matrix, and the 60 per cent opening lesion, on the
// butterfly: the error when struck and after the steps given to heal.
const STRUCK_AT_LEAST = 0.05;
const HALF_WIPE_HEALED = { steps: 300, error: 0.0105 };
const LESION_HEALED = { steps: 400, error: 0.0098 };
// A quarter holds 1,024 cells. A redraw of a network that is still learning
// moves nearly all of them; an eighth is the least that counts as redrawn.
const REDRAWN = 128;
const DRAWN_FROM_NOW = 2e-5;
// Milliseconds a step() call may cost on the desktop grid, best batch of
// fifteen, and megabytes of typed arrays: see the card's Contract test section
// for the readings behind them.
const TISSUE_MS = 24;
const MERGING_MS = 54;
const MODULE_MB = 20;
const KERNEL_MB = 6;
const DESKTOP = [486, 304];
const TISSUE_LAYOUTS = {
  "810x506": { picture: [82, 29, 448, 7], weights: [[536, 265, 4], [536, 67, 4], [536, 49, 4]] },
  "486x304": { picture: [13, 24, 256, 4], weights: [[275, 110, 2], [377, 110, 2], [326, 98, 2]] },
  "320x200": { picture: [10, 4, 192, 3], weights: [[208, 80, 1], [262, 80, 1], [235, 71, 1]] },
  "390x844": { picture: [3, 338, 384, 6], weights: [[0, 140, 4], [198, 140, 4], [99, 122, 4]] },
};
const MERGING_LAYOUTS = {
  "810x506": { a: [11, 125, 256, 4], blend: [277, 125, 256, 4], b: [543, 125, 256, 4] },
  "486x304": { a: [26, 88, 128, 2], blend: [179, 88, 128, 2], b: [332, 88, 128, 2] },
  "390x844": { a: [67, 569, 256, 4], blend: [67, 294, 256, 4], b: [67, 19, 256, 4] },
  "199x120": { a: null, blend: [67, 28, 64, 1], b: null },
};

const sha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
// The 256 drawing as the kernel must hold it: RGB premultiplied by alpha, top-left row first.
function artwork(id) {
  const { decodePng } = require(resolve(ROOT, "e2e/harness/frame.ts"));
  const image = decodePng(readFileSync(resolve(ROOT, `art/targets/${id}-${SIDE}.png`)));
  assert.deepEqual([image.width, image.height], [SIDE, SIDE], `${id} artwork size`);
  const rgb = new Float32Array(PIXELS * 3);
  for (let p = 0; p < PIXELS; p += 1) {
    const alpha = image.rgba[p * 4 + 3] / 255;
    for (let c = 0; c < 3; c += 1) rgb[p * 3 + c] = (image.rgba[p * 4 + c] / 255) * alpha;
  }
  return rgb;
}
function mse(a, b) {
  assert.equal(a.length, b.length, "same length");
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += (a[i] - b[i]) ** 2;
  return sum / a.length;
}
function diff(a, b) {
  if (a.length !== b.length) return -2;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return i;
  return -1;
}
function meanAbsoluteDifference(a, b) {
  assert.equal(a.length, b.length, "same length");
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
}

// This file's own copy of the seeded stream, the frequency table, the forward
// pass and one Adam step, written from the card and not from the build.
function seeded(seed) {
  let state = seed >>> 0;
  const uniform = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let bits = state;
    bits = Math.imul(bits ^ (bits >>> 15), bits | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 0x100000000;
  };
  return { uniform, normal: () => Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform()) };
}
const FREQUENCIES = (() => {
  const random = seeded(FREQUENCY_SEED);
  return Float64Array.from({ length: 48 }, () => FREQUENCY_SCALE * random.normal());
})();
function initial(seed) {
  const random = seeded(seed);
  const params = new Float32Array(PARAMETERS);
  for (const { cols, weights, biases } of LAYERS) {
    for (let i = weights; i < biases; i += 1) params[i] = Math.sqrt(2 / cols) * random.normal();
  }
  return params;
}
// Pixel (x, y) of the 256 picture, counted from its top-left corner.
function features(pixels, out) {
  for (let n = 0; n < pixels.length; n += 1) {
    const x = pixels[n] % SIDE;
    const u = (x + 0.5) / SIDE;
    const v = ((pixels[n] - x) / SIDE + 0.5) / SIDE;
    for (let k = 0; k < 24; k += 1) {
      const angle = 2 * Math.PI * (FREQUENCIES[2 * k] * u + FREQUENCIES[2 * k + 1] * v);
      out[n * 48 + 2 * k] = Math.sin(angle);
      out[n * 48 + 2 * k + 1] = Math.cos(angle);
    }
  }
}
function layerForward(params, { rows, cols, weights, biases }, input, output, count, sigmoid) {
  for (let n = 0; n < count; n += 1) {
    for (let r = 0; r < rows; r += 1) {
      let sum = params[biases + r];
      const w = weights + r * cols;
      for (let c = 0; c < cols; c += 1) sum += params[w + c] * input[n * cols + c];
      output[n * rows + r] = sigmoid ? 1 / (1 + Math.exp(-sum)) : Math.max(0, sum);
    }
  }
}
const work = {
  input: new Float32Array(BATCH * 48), h1: new Float32Array(BATCH * 48), h2: new Float32Array(BATCH * 48), out: new Float32Array(BATCH * 3),
};
// The network's RGB at a list of pixels, in list order.
function drawPixels(params, pixels) {
  const picture = new Float32Array(pixels.length * 3);
  for (let from = 0; from < pixels.length; from += BATCH) {
    const chunk = pixels.subarray(from, Math.min(pixels.length, from + BATCH));
    features(chunk, work.input);
    layerForward(params, LAYERS[0], work.input, work.h1, chunk.length, false);
    layerForward(params, LAYERS[1], work.h1, work.h2, chunk.length, false);
    layerForward(params, LAYERS[2], work.h2, work.out, chunk.length, true);
    picture.set(work.out.subarray(0, chunk.length * 3), from * 3);
  }
  return picture;
}
const EVERY_PIXEL = Uint32Array.from({ length: PIXELS }, (_, p) => p);
// Cell (i, j) of the kernel's own 64 by 64 picture is pixel (4i + 2, 4j + 2).
const CELL_PIXELS = Uint32Array.from({ length: CELLS * CELLS }, (_, cell) => (4 * Math.floor(cell / CELLS) + 2) * SIDE + 4 * (cell % CELLS) + 2);
const trueError = (params, target) => mse(drawPixels(params, EVERY_PIXEL), target);
const cellPicture = (params) => drawPixels(params, CELL_PIXELS);
function atCells(target) {
  const out = new Float32Array(CELL_VALUES);
  for (let cell = 0; cell < CELL_PIXELS.length; cell += 1) out.set(target.subarray(CELL_PIXELS[cell] * 3, CELL_PIXELS[cell] * 3 + 3), cell * 3);
  return out;
}
// Phase p holds the pixels with x mod 8 = p mod 8 and y mod 8 = p >> 3, rows first.
function phasePixels(phase) {
  const pixels = new Uint32Array(BATCH);
  let next = 0;
  for (let y = phase >> 3; y < SIDE; y += 8) for (let x = phase % 8; x < SIDE; x += 8) pixels[next++] = y * SIDE + x;
  return pixels;
}
function trainer(params, phaseOf = (step) => (PHASE_MULTIPLIER * step) % 64) {
  const m = new Float64Array(PARAMETERS);
  const v = new Float64Array(PARAMETERS);
  const gradient = new Float64Array(PARAMETERS);
  const d1 = new Float64Array(48);
  const d2 = new Float64Array(48);
  const d3 = new Float64Array(3);
  let steps = 0;
  const gather = (layer, input, at, delta, previous) => {
    const { rows, cols, weights, biases } = LAYERS[layer];
    previous?.fill(0);
    for (let r = 0; r < rows; r += 1) {
      const change = delta[r];
      if (change === 0) continue;
      const w = weights + r * cols;
      gradient[biases + r] += change;
      for (let c = 0; c < cols; c += 1) gradient[w + c] += change * input[at + c];
      if (previous) for (let c = 0; c < cols; c += 1) previous[c] += change * params[w + c];
    }
  };
  return {
    get steps() { return steps; },
    step(target) {
      const pixels = phasePixels(phaseOf(steps));
      features(pixels, work.input);
      layerForward(params, LAYERS[0], work.input, work.h1, BATCH, false);
      layerForward(params, LAYERS[1], work.h1, work.h2, BATCH, false);
      layerForward(params, LAYERS[2], work.h2, work.out, BATCH, true);
      gradient.fill(0);
      for (let n = 0; n < BATCH; n += 1) {
        for (let c = 0; c < 3; c += 1) {
          const prediction = work.out[n * 3 + c];
          d3[c] = (prediction - target[pixels[n] * 3 + c]) * (2 / (BATCH * 3)) * prediction * (1 - prediction);
        }
        gather(2, work.h2, n * 48, d3, d2);
        for (let j = 0; j < 48; j += 1) if (work.h2[n * 48 + j] === 0) d2[j] = 0;
        gather(1, work.h1, n * 48, d2, d1);
        for (let j = 0; j < 48; j += 1) if (work.h1[n * 48 + j] === 0) d1[j] = 0;
        gather(0, work.input, n * 48, d1);
      }
      steps += 1;
      const c1 = 1 - 0.9 ** steps;
      const c2 = 1 - 0.999 ** steps;
      for (let i = 0; i < PARAMETERS; i += 1) {
        m[i] = 0.9 * m[i] + 0.1 * gradient[i];
        v[i] = 0.999 * v[i] + 0.001 * gradient[i] * gradient[i];
        params[i] -= RATE * (m[i] / c1) / (Math.sqrt(v[i] / c2) + 1e-8);
      }
    },
  };
}

// Cell (i, j), counted from the picture's top-left corner, belongs to quarter
// (i mod 2) + 2 * (j mod 2). Returns how many cells of each quarter changed.
function changedByQuarter(before, after) {
  assert.equal(before.length, CELL_VALUES);
  assert.equal(after.length, CELL_VALUES);
  const changed = [0, 0, 0, 0];
  for (let cell = 0; cell < CELLS * CELLS; cell += 1) {
    const o = cell * 3;
    if (before[o] !== after[o] || before[o + 1] !== after[o + 1] || before[o + 2] !== after[o + 2]) {
      changed[((cell % CELLS) % 2) + 2 * (Math.floor(cell / CELLS) % 2)] += 1;
    }
  }
  return changed;
}
function onlyQuarter(changed, quarter, label) {
  changed.forEach((count, q) => {
    if (q === quarter) assert.ok(count >= REDRAWN, `${label}: quarter ${q} redrawn, ${count} cells changed`);
    else assert.equal(count, 0, `${label}: quarter ${q} untouched`);
  });
}
// The largest difference, over the cells of the named quarters, between a
// drawn picture and the network as it now stands.
function staleness(drawn, params, quarters = [0, 1, 2, 3]) {
  const now = cellPicture(params);
  let worst = 0;
  for (let cell = 0; cell < CELLS * CELLS; cell += 1) {
    if (!quarters.includes(((cell % CELLS) % 2) + 2 * (Math.floor(cell / CELLS) % 2))) continue;
    for (let c = 0; c < 3; c += 1) worst = Math.max(worst, Math.abs(drawn[cell * 3 + c] - now[cell * 3 + c]));
  }
  return worst;
}
function tissue(params, width = 320, height = 200) {
  const kernel = new WeightsAsTissueKernel();
  kernel.init(width, height, { stepsPerFrame: 1, ...params });
  return kernel;
}
function merging(params, width = 320, height = 200) {
  const kernel = new NetworkMergingKernel();
  kernel.init(width, height, params);
  return kernel;
}
function calls(kernel, n) {
  for (let i = 0; i < n; i += 1) kernel.step(1 / 60);
}
function tissueLoss(kernel) {
  const out = new Float32Array(8);
  kernel.readMetrics(out);
  assert.ok(Number.isFinite(out[0]), "loss is finite");
  return out[0];
}
function mergingLosses(kernel) {
  const out = new Float32Array(4);
  kernel.readMetrics(out);
  assert.ok(Number.isFinite(out[0]) && Number.isFinite(out[1]), "losses are finite");
  return { lossA: out[0], lossB: out[1] };
}
// The picture panel read back top row first: the picture's top row sits in
// the panel's highest grid rows.
function panelPicture(kernel, panel, gridWidth) {
  const state = kernel.readState();
  const half = Math.floor(panel.scale / 2);
  const out = new Float32Array(CELL_VALUES);
  for (let j = 0; j < CELLS; j += 1) {
    const row = panel.y + (CELLS - 1 - j) * panel.scale + half;
    for (let i = 0; i < CELLS; i += 1) {
      const from = (row * gridWidth + panel.x + i * panel.scale + half) * 3;
      out.set(state.subarray(from, from + 3), (j * CELLS + i) * 3);
    }
  }
  return out;
}
const tissuePicture = (kernel, gridWidth) => panelPicture(kernel, kernel.layout.picture, gridWidth);
// Each merging panel on the grid shows its picture exactly, top row highest.
function panelsShowPictures(kernel, gridWidth, label) {
  for (const name of ["a", "blend", "b"]) {
    assert.ok(kernel.layout[name], `${label}: panel ${name} is laid out`);
    assert.equal(diff(panelPicture(kernel, kernel.layout[name], gridWidth), kernel.pictures[name]), -1, `${label}: panel ${name} on the grid shows picture ${name}`);
  }
}
function mergingPictures(kernel) {
  return { a: Float32Array.from(kernel.pictures.a), b: Float32Array.from(kernel.pictures.b), blend: Float32Array.from(kernel.pictures.blend) };
}
// Zero the left half of every row of all three matrices with the brush.
function wipeHalf(kernel) {
  for (const panel of kernel.layout.weights) {
    for (let r = 0; r < panel.rows; r += 1) {
      for (let c = 0; c < panel.cols / 2; c += 1) kernel.applyImpulse(panel.x + (c + 0.5) * panel.cellWidth, panel.y + (r + 0.5) * panel.cellHeight, 0, 1);
    }
  }
}
function bestMsPerCall(kernel) {
  calls(kernel, 30);
  let best = Infinity;
  for (let batch = 0; batch < 15; batch += 1) {
    const started = performance.now();
    calls(kernel, 20);
    best = Math.min(best, (performance.now() - started) / 20);
  }
  return best;
}
const trainedRuns = new Map();
function trained(mode, seed) {
  const key = `${mode}:${seed}`;
  if (!trainedRuns.has(key)) {
    const kernel = merging({ seed, mode, autoSweep: false, blend: 0.5, stepsPerFrame: 4 });
    calls(kernel, 226);
    trainedRuns.set(key, kernel);
  }
  return trainedRuns.get(key);
}
const rect = (r) => (r ? [r.x, r.y, r.width, r.scale] : null);

test("213 k1: the 256 drawings are the committed files and the older renders are untouched", { skip }, () => {
  const readme = readFileSync(resolve(ROOT, "art/targets/README.md"), "utf8");
  for (const [file, expected] of Object.entries(NEW_ART_SHA256)) {
    assert.equal(sha256(resolve(ROOT, "art/targets", file)), expected, file);
    const row = readme.split("\n").find((line) => line.includes(`| \`${file}\` |`));
    assert.ok(row && row.includes(`sha256 \`${expected}\``), `${file}: the README row carries its sha256`);
  }
  for (const [file, expected] of Object.entries(OLD_ART_SHA256)) assert.equal(sha256(resolve(ROOT, "art/targets", file)), expected, file);
});

test("213 k2: the targets module serves the 256 drawings and regenerates byte for byte", { skip }, () => {
  assert.equal(targets.TARGET_SIZE, SIDE);
  assert.deepEqual([...targets.TARGET_IDS], IDS);
  for (const id of IDS) {
    const served = targets.targetRgb(id);
    assert.ok(served instanceof Float32Array && served.length === PIXELS * 3, `${id}: 196,608 values`);
    assert.equal(diff(served, artwork(id)), -1, `${id}: the premultiplied drawing, top-left row first`);
  }
  const folder = mkdtempSync(join(tmpdir(), "targets-213-"));
  try {
    const out = join(folder, "targets.ts");
    execFileSync(process.execPath, [resolve(ROOT, "scripts/build-weights-targets.mjs"), "--out", out], { cwd: ROOT, stdio: "pipe" });
    assert.ok(readFileSync(out).equals(readFileSync(resolve(ROOT, "src/sims/weights-as-tissue/targets.ts"))), "targets.ts is the generator's output");
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("213 k3: the same 48 wide network, with its frequency table and its sizes public", { skip }, () => {
  assert.deepEqual(network.LAYERS.map((l) => [l.rows, l.cols, l.weightOffset, l.biasOffset]), LAYERS.map((l) => [l.rows, l.cols, l.weights, l.biases]));
  assert.deepEqual(
    [network.PARAM_COUNT, network.WEIGHT_COUNT, network.SAMPLE_SIDE, network.PHASE_COUNT, network.PICTURE_SIDE],
    [PARAMETERS, WEIGHTS, SIDE, 64, CELLS],
  );
  assert.ok(network.FREQUENCIES instanceof Float64Array && network.FREQUENCIES.length === 48, "48 frequencies");
  FREQUENCIES.forEach((value, i) => assert.ok(Math.abs(network.FREQUENCIES[i] - value) <= 1e-12, `frequency ${i}`));
  for (let step = 0; step < 200; step += 1) assert.equal(network.trainingPhase(step), (PHASE_MULTIPLIER * step) % 64, `phase of step ${step}`);
  const drawn = tissue({ seed: 1 });
  assert.equal(drawn.params.length, PARAMETERS);
  assert.equal(diff(drawn.params, initial(1)), -1, "the same starting weights for a seed");
  const target = drawn.paramSchema.find((p) => p.key === "target");
  assert.deepEqual([target.default, [...target.options]], ["butterfly", IDS]);
  const { networks, pictures } = merging({ seed: 1 });
  assert.deepEqual(
    [networks.a, networks.b, networks.blend, pictures.a, pictures.blend, pictures.b].map((x) => x instanceof Float32Array && x.length),
    [PARAMETERS, PARAMETERS, PARAMETERS, CELL_VALUES, CELL_VALUES, CELL_VALUES],
  );
});

test("213 k4: a training step fits 1,024 pixels of the 256 drawing, phase (37 n) mod 64 at step n", { skip }, () => {
  const butterfly = artwork("butterfly");
  const planarian = artwork("planarian");
  const mixture = Float32Array.from(butterfly, (value, i) => (value + planarian[i]) / 2);
  const reference = (seed, target, steps, phaseOf) => {
    const params = initial(seed);
    const run = trainer(params, phaseOf);
    for (let n = 0; n < steps; n += 1) run.step(target);
    return params;
  };
  const same = (got, want, label) => {
    const off = meanAbsoluteDifference(got, want);
    assert.ok(off <= SAME_TRAINING, `${label}: ${off} from this file's trainer, at most ${SAME_TRAINING}`);
  };

  const one = tissue({ seed: 1 });
  calls(one, 16);
  assert.equal(one.trainingSteps, 16);
  same(one.params, reference(1, butterfly, 16), "Weights as Tissue, butterfly, sixteen calls");
  const plain = meanAbsoluteDifference(one.params, reference(1, butterfly, 16, (step) => step % 64));
  assert.ok(plain >= OTHER_TRAINING, `the phases in plain order are another training: ${plain}`);
  const coarse = meanAbsoluteDifference(one.params, reference(1, butterfly, 16, (step) => [18, 22, 50, 54][step % 4]));
  assert.ok(coarse >= OTHER_TRAINING, `the four picture quarters alone are another training: ${coarse}`);

  calls(one, LAPS - 16);
  assert.equal(one.trainingSteps, LAPS);
  const lapped = meanAbsoluteDifference(one.params, reference(1, butterfly, LAPS));
  assert.ok(lapped <= SAME_AFTER_LAPS, `Weights as Tissue, butterfly, ${LAPS} calls: ${lapped} from this file's trainer, at most ${SAME_AFTER_LAPS}`);

  const four = tissue({ seed: 2, target: "planarian", stepsPerFrame: 4 });
  calls(four, 4);
  assert.equal(four.trainingSteps, 16);
  same(four.params, reference(2, planarian, 16), "Weights as Tissue, planarian, four steps a call");

  const strangers = merging({ seed: 3, mode: "strangers", autoSweep: false, stepsPerFrame: 1 });
  calls(strangers, 8);
  same(strangers.networks.a, reference(3, butterfly, 8), "strangers, A on the butterfly");
  same(strangers.networks.b, reference((3 ^ STRANGER_SEED_MASK) >>> 0, planarian, 8), "strangers, B on the planarian");
  calls(strangers, LAPS - 8);
  assert.equal(strangers.trainingSteps, LAPS);
  const lappedA = meanAbsoluteDifference(strangers.networks.a, reference(3, butterfly, LAPS));
  assert.ok(lappedA <= SAME_AFTER_LAPS, `strangers, A on the butterfly, ${LAPS} calls: ${lappedA} from this file's trainer, at most ${SAME_AFTER_LAPS}`);
  const lappedB = meanAbsoluteDifference(strangers.networks.b, reference((3 ^ STRANGER_SEED_MASK) >>> 0, planarian, LAPS));
  assert.ok(lappedB <= SAME_AFTER_LAPS, `strangers, B on the planarian, ${LAPS} calls: ${lappedB} from this file's trainer, at most ${SAME_AFTER_LAPS}`);
  const siblings = merging({ seed: 3, mode: "siblings", autoSweep: false, stepsPerFrame: 2 });
  calls(siblings, 4);
  same(siblings.networks.a, reference(3, mixture, 8), "siblings before the fork, on the mixture");
  assert.equal(diff(siblings.networks.a, siblings.networks.b), -1, "one parent before the fork");
});

test("213 k5: the network learns the 256 drawing", { skip }, () => {
  for (const [id, seed] of [["butterfly", 3], ["butterfly", 7], ["planarian", 4], ["aw-mark", 5]]) {
    const target = artwork(id);
    const kernel = tissue({ seed, target: id });
    let at = 0;
    for (const [steps, bound] of Object.entries(LEARNT[id])) {
      calls(kernel, Number(steps) - at);
      at = Number(steps);
      assert.equal(kernel.trainingSteps, at);
      const error = trueError(kernel.params, target);
      assert.ok(error <= bound, `${id}, seed ${seed}, ${steps} steps: error ${error} over all 65,536 pixels, at most ${bound}`);
    }
  }
});

test("213 k6: the kernel's own picture is 64 by 64 point samples, one quarter redrawn a call, and the loss is its error", { skip }, () => {
  const target = atCells(artwork("butterfly"));
  const kernel = tissue({ seed: 1 });
  let before = tissuePicture(kernel, 320);
  assert.ok(staleness(before, kernel.params) <= DRAWN_FROM_NOW, "the reset draws every cell from the network");
  assert.ok(Math.abs(tissueLoss(kernel) - mse(before, target)) <= 1e-6, "loss at the reset");
  for (let n = 0; n < 9; n += 1) {
    kernel.step(1 / 60);
    assert.equal(kernel.trainingSteps, n + 1);
    const after = tissuePicture(kernel, 320);
    onlyQuarter(changedByQuarter(before, after), n % 4, `call ${n}`);
    assert.ok(staleness(after, kernel.params, [n % 4]) <= DRAWN_FROM_NOW, `call ${n}: the quarter shows the network as it now stands`);
    assert.ok(Math.abs(tissueLoss(kernel) - mse(after, target)) <= 1e-6, `loss after call ${n}`);
    before = after;
  }
  const fast = tissue({ seed: 1, stepsPerFrame: 4 });
  fast.step(1 / 60);
  const first = tissuePicture(fast, 320);
  fast.step(1 / 60);
  assert.equal(fast.trainingSteps, 8);
  onlyQuarter(changedByQuarter(first, tissuePicture(fast, 320)), 1, "four steps in a call still redraw one quarter");
});

test("213 k7: damage, the opening lesion and a reset redraw the whole picture; training off holds it; the network heals", { skip }, () => {
  const butterfly = artwork("butterfly");
  const target = atCells(butterfly);
  const base = { seed: 4, stepsPerFrame: 1 };
  const kernel = tissue(base);
  calls(kernel, 600);
  kernel.init(320, 200, { ...base, keepTraining: false });
  calls(kernel, 1);
  const held = tissuePicture(kernel, 320);
  const learnt = tissueLoss(kernel);
  calls(kernel, 3);
  assert.equal(kernel.trainingSteps, 600, "training off: no step");
  assert.equal(diff(tissuePicture(kernel, 320), held), -1, "training off: the picture holds");
  wipeHalf(kernel);
  const damaged = tissuePicture(kernel, 320);
  assert.ok(staleness(damaged, kernel.params) <= DRAWN_FROM_NOW, "the brush, with no step, redraws every cell");
  assert.ok(Math.abs(tissueLoss(kernel) - mse(damaged, target)) <= 1e-6, "loss right after the brush");
  assert.ok(tissueLoss(kernel) > learnt, "the damage raises the loss");
  const struck = trueError(kernel.params, butterfly);
  assert.ok(struck >= STRUCK_AT_LEAST, `half of every matrix wiped: error ${struck}`);
  kernel.init(320, 200, base);
  calls(kernel, HALF_WIPE_HEALED.steps);
  assert.equal(kernel.trainingSteps, 600 + HALF_WIPE_HEALED.steps);
  const healed = trueError(kernel.params, butterfly);
  assert.ok(healed <= HALF_WIPE_HEALED.error, `${HALF_WIPE_HEALED.steps} steps after the wipe: error ${healed}, at most ${HALF_WIPE_HEALED.error}`);

  const lesioned = tissue({ seed: 4, openingLesion: 0.6 });
  calls(lesioned, 599);
  const whole = tissuePicture(lesioned, 320);
  calls(lesioned, 1);
  assert.equal(lesioned.trainingSteps, 600);
  const cut = tissuePicture(lesioned, 320);
  assert.ok(staleness(cut, lesioned.params) <= DRAWN_FROM_NOW, "the opening lesion redraws every cell");
  assert.ok(Math.abs(tissueLoss(lesioned) - mse(cut, target)) <= 1e-6, "loss right after the lesion");
  assert.ok(mse(cut, whole) > 0.01, "the lesion shows at once");
  const out = new Float32Array(8);
  lesioned.readMetrics(out);
  assert.ok(Math.abs(out[1] - Math.round(0.6 * WEIGHTS) / WEIGHTS) <= 1e-6, `60 per cent of the weights healing, read ${out[1]}`);
  assert.ok(trueError(lesioned.params, butterfly) >= STRUCK_AT_LEAST, "the lesion breaks the picture");
  calls(lesioned, LESION_HEALED.steps);
  const regrown = trueError(lesioned.params, butterfly);
  assert.ok(regrown <= LESION_HEALED.error, `${LESION_HEALED.steps} steps after the lesion: error ${regrown}, at most ${LESION_HEALED.error}`);

  kernel.init(320, 200, { ...base, seed: 5 });
  assert.equal(kernel.trainingSteps, 0);
  const fresh = tissuePicture(kernel, 320);
  assert.equal(diff(kernel.params, initial(5)), -1, "a reset starts a new network");
  assert.ok(staleness(fresh, kernel.params) <= DRAWN_FROM_NOW, "a reset redraws every cell");
  assert.ok(Math.abs(tissueLoss(kernel) - mse(fresh, target)) <= 1e-6, "loss after the reset");
  calls(kernel, 1);
  onlyQuarter(changedByQuarter(fresh, tissuePicture(kernel, 320)), 0, "the first call after a reset");
});

test("213 k8: merging redraws one quarter of each 64 by 64 picture a call while it trains", { skip }, () => {
  const kernel = merging({ seed: 5, mode: "strangers", autoSweep: false, blend: 0.5, stepsPerFrame: 1 });
  let before = mergingPictures(kernel);
  for (const name of ["a", "b", "blend"]) assert.ok(staleness(before[name], kernel.networks[name]) <= DRAWN_FROM_NOW, `the reset draws picture ${name} in full`);
  panelsShowPictures(kernel, 320, "at the reset");
  for (let n = 0; n < 9; n += 1) {
    kernel.step(1 / 60);
    assert.equal(kernel.trainingSteps, n + 1);
    const after = mergingPictures(kernel);
    for (const name of ["a", "b", "blend"]) {
      onlyQuarter(changedByQuarter(before[name], after[name]), n % 4, `call ${n}, picture ${name}`);
      assert.ok(staleness(after[name], kernel.networks[name], [n % 4]) <= DRAWN_FROM_NOW, `call ${n}, picture ${name}: the quarter shows the network as it now stands`);
    }
    panelsShowPictures(kernel, 320, `call ${n}`);
    before = after;
  }
  const fast = merging({ seed: 5, mode: "strangers", autoSweep: false, blend: 0.5, stepsPerFrame: 4 });
  calls(fast, 1);
  const first = mergingPictures(fast);
  calls(fast, 1);
  assert.equal(fast.trainingSteps, 8);
  const second = mergingPictures(fast);
  for (const name of ["a", "b", "blend"]) onlyQuarter(changedByQuarter(first[name], second[name]), 1, `four steps a call, second call, picture ${name}`);
  const siblings = merging({ seed: 5, mode: "siblings", autoSweep: false, blend: 0.5, stepsPerFrame: 1 });
  calls(siblings, 9);
  assert.equal(diff(siblings.networks.a, siblings.networks.b), -1, "one parent before the fork");
  assert.equal(diff(siblings.pictures.a, siblings.pictures.b), -1, "and one picture");
  const forked = merging({ seed: 22, mode: "siblings", autoSweep: false, stepsPerFrame: 4 });
  calls(forked, 75);
  assert.equal(forked.trainingSteps, 300);
  assert.equal(diff(forked.networks.a, forked.networks.b), -1, "one parent for 300 steps");
  calls(forked, 1);
  assert.ok(diff(forked.networks.a, forked.networks.b) >= 0, "the forks part");
});

test("213 k9: the parents learn the 256 butterfly and planarian, finish at 900 steps and hold", { skip }, () => {
  const butterfly = artwork("butterfly");
  const planarian = artwork("planarian");
  for (const seed of [1, 2]) {
    for (const mode of ["siblings", "strangers"]) {
      const kernel = trained(mode, seed);
      const label = `${mode}, seed ${seed}`;
      assert.equal(kernel.trainingSteps, 900, `${label}: stops at 900`);
      const errorA = trueError(kernel.networks.a, butterfly);
      const errorB = trueError(kernel.networks.b, planarian);
      assert.ok(errorA <= PARENT_LEARNT.a, `${label}: A drew the butterfly, error ${errorA} over all 65,536 pixels`);
      assert.ok(errorB <= PARENT_LEARNT.b, `${label}: B drew the planarian, error ${errorB} over all 65,536 pixels`);
      for (const name of ["a", "b", "blend"]) assert.ok(staleness(kernel.pictures[name], kernel.networks[name]) <= DRAWN_FROM_NOW, `${label}: picture ${name} is drawn in full at the finish`);
      panelsShowPictures(kernel, 320, `${label}, at the finish`);
      const heldNetworks = Float32Array.from([...kernel.networks.a, ...kernel.networks.b]);
      const held = mergingPictures(kernel);
      calls(kernel, 3);
      assert.equal(diff(Float32Array.from([...kernel.networks.a, ...kernel.networks.b]), heldNetworks), -1, `${label}: the parents hold`);
      for (const name of ["a", "b", "blend"]) assert.equal(diff(kernel.pictures[name], held[name]), -1, `${label}: picture ${name} holds`);
      const losses = mergingLosses(kernel);
      assert.ok(Math.abs(losses.lossA - mse(kernel.pictures.blend, atCells(butterfly))) <= 1e-5, `${label}: lossA is the blend picture against the butterfly`);
      assert.ok(Math.abs(losses.lossB - mse(kernel.pictures.blend, atCells(planarian))) <= 1e-5, `${label}: lossB is the blend picture against the planarian`);
      assert.equal(kernel.alpha, 0.5);
    }
  }
});

test("213 k10: siblings cross-fade, strangers break, and the ends of the slider are the parents exactly", { skip }, () => {
  for (const seed of [1, 2]) {
    const fade = {};
    for (const mode of ["siblings", "strangers"]) {
      const { pictures } = trained(mode, seed);
      const midpoint = Float32Array.from(pictures.a, (v, i) => 0.5 * v + 0.5 * pictures.b[i]);
      fade[mode] = mse(pictures.blend, midpoint);
    }
    assert.ok(fade.siblings <= SIBLING_FADE_AT_MOST, `seed ${seed}: sibling midpoint ${fade.siblings}`);
    assert.ok(fade.strangers >= Math.max(STRANGER_FADE_AT_LEAST, 1.8 * fade.siblings), `seed ${seed}: stranger midpoint ${fade.strangers} against sibling ${fade.siblings}`);
  }
  for (const mode of ["siblings", "strangers"]) {
    const kernel = trained(mode, 1);
    const params = { seed: 1, mode, autoSweep: false, stepsPerFrame: 4 };
    for (const [blend, parent] of [[0, "a"], [1, "b"]]) {
      kernel.init(320, 200, { ...params, blend });
      assert.equal(kernel.trainingSteps, 900, `${mode}: a live change keeps the training`);
      for (const moment of ["at once", "a call later"]) {
        assert.equal(kernel.alpha, blend, `${mode}, blend ${blend}, ${moment}: alpha`);
        assert.equal(diff(kernel.networks.blend, kernel.networks[parent]), -1, `${mode}, blend ${blend}, ${moment}: the blend network is parent ${parent}`);
        assert.equal(diff(kernel.pictures.blend, kernel.pictures[parent]), -1, `${mode}, blend ${blend}, ${moment}: the blend picture is parent ${parent}'s`);
        calls(kernel, 1);
      }
    }
    kernel.init(320, 200, { ...params, blend: 0.3 });
    const { a, b, blend } = kernel.networks;
    const off = blend.findIndex((v, i) => !(Math.abs(v - (0.7 * a[i] + 0.3 * b[i])) <= 1e-6 * (1 + Math.abs(a[i]) + Math.abs(b[i]))));
    assert.equal(off, -1, `${mode}: a linear blend between the ends`);
    kernel.init(320, 200, { ...params, blend: 0.5 });
    calls(kernel, 1);
  }
});

test("213 k11: no panel moves", { skip }, () => {
  for (const [grid, expected] of Object.entries(TISSUE_LAYOUTS)) {
    const [w, h] = grid.split("x").map(Number);
    const { picture, weights } = tissue({ seed: 1 }, w, h).layout;
    assert.deepEqual({ picture: rect(picture), weights: weights.map((p) => [p.x, p.y, p.cellWidth]) }, expected, `Weights as Tissue at ${grid}`);
    assert.equal(picture.width, CELLS * picture.scale, `${grid}: a 64 cell picture`);
  }
  for (const [grid, expected] of Object.entries(MERGING_LAYOUTS)) {
    const [w, h] = grid.split("x").map(Number);
    const kernel = merging({ seed: 1 }, w, h);
    calls(kernel, 1);
    const { a, blend, b } = kernel.layout;
    assert.deepEqual({ a: rect(a), blend: rect(blend), b: rect(b) }, expected, `Network Merging at ${grid}`);
    assert.equal(kernel.readState().length, w * h * 3, `${grid}: state length`);
  }
});

test("213 k12: a frame of training stays affordable, and no picture-sized buffer is held", { skip }, () => {
  const drawn = bestMsPerCall(tissue({ seed: 1 }, ...DESKTOP));
  assert.ok(drawn <= TISSUE_MS, `Weights as Tissue: ${drawn.toFixed(1)} ms a call, at most ${TISSUE_MS}`);
  const merged = merging({ seed: 1, mode: "strangers" }, ...DESKTOP);
  const cost = bestMsPerCall(merged);
  assert.ok(merged.trainingSteps < 900, "measured while both parents train");
  assert.ok(cost <= MERGING_MS, `Network Merging: ${cost.toFixed(1)} ms a call, at most ${MERGING_MS}`);
  // Typed-array megabytes in a fresh process: after loading both kernels, and
  // for one initialised kernel of each sim beyond its own state grid.
  const script = `
    const mb = () => process.memoryUsage().arrayBuffers / 1048576;
    const start = mb();
    const tissue = require(${JSON.stringify(resolve(BUILD, "weights-as-tissue/kernel.js"))});
    const merging = require(${JSON.stringify(resolve(BUILD, "network-merging/kernel.js"))});
    const loaded = mb();
    const grid = (${DESKTOP[0]} * ${DESKTOP[1]} * 3 * 4) / 1048576;
    const one = new tissue.WeightsAsTissueKernel();
    one.init(${DESKTOP[0]}, ${DESKTOP[1]}, { seed: 1 });
    one.step(1 / 60);
    const afterTissue = mb();
    const two = new merging.NetworkMergingKernel();
    two.init(${DESKTOP[0]}, ${DESKTOP[1]}, { seed: 1 });
    two.step(1 / 60);
    console.log(JSON.stringify({ module: loaded - start, tissue: afterTissue - loaded - grid, merging: mb() - afterTissue - grid }));`;
  const held = JSON.parse(execFileSync(process.execPath, ["-e", script], { encoding: "utf8" }));
  assert.ok(held.module <= MODULE_MB, `loading both kernels holds ${held.module.toFixed(1)} MB, at most ${MODULE_MB}`);
  assert.ok(held.tissue <= KERNEL_MB, `a Weights as Tissue kernel holds ${held.tissue.toFixed(1)} MB beyond its grid, at most ${KERNEL_MB}`);
  assert.ok(held.merging <= KERNEL_MB, `a Network Merging kernel holds ${held.merging.toFixed(1)} MB beyond its grid, at most ${KERNEL_MB}`);
});

test("213 k13: both sims are deterministic and a call allocates no typed array", { skip }, () => {
  const run = (seed) => {
    const kernel = merging({ seed, sweepSteps: 120 });
    calls(kernel, 30);
    return kernel;
  };
  const first = run(3);
  const second = run(3);
  assert.equal(diff(first.readState(), second.readState()), -1, "same grid");
  for (const name of ["a", "b", "blend"]) {
    assert.equal(diff(first.networks[name], second.networks[name]), -1, `same network ${name}`);
    assert.equal(diff(first.pictures[name], second.pictures[name]), -1, `same picture ${name}`);
  }
  assert.deepEqual(mergingLosses(first), mergingLosses(second));
  assert.ok(diff(run(4).networks.a, first.networks.a) >= 0, "another seed is another network");
  const one = tissue({ seed: 6 });
  const other = tissue({ seed: 6 });
  calls(one, 30);
  calls(other, 30);
  assert.equal(diff(one.readState(), other.readState()), -1, "Weights as Tissue: same grid");
  assert.equal(diff(one.params, other.params), -1, "Weights as Tissue: same network");

  assert.equal(one.readState(), one.readState(), "readState returns the same buffer");
  // In a fresh process, so that nothing but the kernels can move the count.
  const script = `
    const tissue = new (require(${JSON.stringify(resolve(BUILD, "weights-as-tissue/kernel.js"))}).WeightsAsTissueKernel)();
    const merging = new (require(${JSON.stringify(resolve(BUILD, "network-merging/kernel.js"))}).NetworkMergingKernel)();
    tissue.init(320, 200, { seed: 6 });
    merging.init(320, 200, { seed: 6 });
    const panel = tissue.layout.weights[0];
    const out = new Float32Array(8);
    const turn = (n) => {
      tissue.step(1 / 60);
      merging.step(1 / 60);
      tissue.readState();
      merging.readState();
      tissue.readMetrics(out);
      merging.readMetrics(out);
      if (n % 50 === 0) tissue.applyImpulse(panel.x + 0.5 * panel.cellWidth, panel.y + 0.5 * panel.cellHeight, 2, 1);
    };
    for (let n = 0; n < 60; n += 1) turn(n);
    const before = process.memoryUsage().arrayBuffers;
    for (let n = 0; n < 300; n += 1) turn(n);
    console.log(process.memoryUsage().arrayBuffers - before);`;
  const grown = Number(execFileSync(process.execPath, ["-e", script], { encoding: "utf8" }));
  assert.equal(grown, 0, `300 calls of step, readState, readMetrics and the brush allocate no typed array, grew ${grown} bytes`);
});
// AUTOMETTA-CONTRACT-END
