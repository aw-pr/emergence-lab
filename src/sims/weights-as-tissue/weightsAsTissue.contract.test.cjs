const assert = require("node:assert/strict");
const test = require("node:test");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

const ROOT = resolve(__dirname, "../../..");

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/173-weights-as-tissue-kernel.md
// Re-pinned on 2026-12-05 for docs/stages/202-picture-networks-64.md: 64 cell
// pictures, a 48 wide network and training on one quarter of the picture a step.
const skip = process.env.TISSUE_173 !== "1" && "set TISSUE_173=1";
const KERNEL_PATH = process.env.TISSUE_173_KERNEL
  ? resolve(process.env.TISSUE_173_KERNEL)
  : resolve(ROOT, ".test-build/sims/weights-as-tissue/kernel.js");
const TARGETS_PATH = process.env.TISSUE_173_TARGETS
  ? resolve(process.env.TISSUE_173_TARGETS)
  : resolve(ROOT, ".test-build/sims/weights-as-tissue/targets.js");
const kernelModule = skip ? {} : require(KERNEL_PATH);
const targetsModule = skip ? {} : require(TARGETS_PATH);
const { WeightsAsTissueKernel } = kernelModule;

const PNG_SHA256 = {
  butterfly: "108e2e3ab1e5baebad423920e16f014df6e3961517f602d4c4a545dca2eb57db",
  planarian: "9feebbf129597094c0085be87dbb621d844f8c5a8cde5af782c3eed0334e42b9",
  "aw-mark": "d93f642b6dda3a43237be0bee693248c6cdbbefbe2a876adaf32ac0ed0251eed",
};
const TARGETS = ["butterfly", "planarian", "aw-mark"];
const SIDE = 64;
const PIXELS = SIDE * SIDE;
const VALUES = PIXELS * 3;
const PARAMETERS = 4851;
const SCHEMA = [
  ["target", "enum", "butterfly"],
  ["learningRate", "number", 0.005, 0.0005, 0.02, 0.0005],
  ["stepsPerFrame", "number", 1, 1, 8, 1],
  ["damageMode", "enum", "zero"],
  ["keepTraining", "boolean", true],
  ["openingLesion", "number", 0, 0, 0.9, 0.05],
];
const GRIDS = [[160, 128], [128, 160], [320, 200], [200, 320], [486, 304], [390, 844]];
// The grids the page gives a desktop and a portrait phone, with the smallest
// picture scale and weight block each must keep.
const SCREEN_FLOORS = { "486x304": [4, 2], "390x844": [6, 4] };
const BELOW_MINIMUM = [[64, 64], [128, 96], [96, 128]];

function firstDifference(a, b) {
  assert.equal(a.length, b.length, "same length");
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return i;
  return -1;
}
function same(a, b, message) {
  assert.equal(firstDifference(a, b), -1, message);
}
function sameBytes(a, b, message) {
  assert.ok(Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(Buffer.from(b.buffer, b.byteOffset, b.byteLength)), message);
}
function differ(a, b, message) {
  assert.notEqual(firstDifference(a, b), -1, message);
}
function make(params, width = 320, height = 200) {
  const kernel = new WeightsAsTissueKernel();
  kernel.init(width, height, { stepsPerFrame: 1, ...params });
  return kernel;
}
function steps(kernel, n) {
  for (let i = 0; i < n; i += 1) kernel.step(1 / 60);
}
function metrics(kernel) {
  const out = new Float32Array(8);
  kernel.readMetrics(out);
  assert.ok(Number.isFinite(out[0]) && Number.isFinite(out[1]), "metrics are finite");
  return { loss: out[0], healing: out[1] };
}
function decodedTarget(id) {
  const { decodePng } = require(resolve(ROOT, "e2e/harness/frame.ts"));
  const bytes = readFileSync(resolve(ROOT, `art/targets/${id}-${SIDE}.png`));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), PNG_SHA256[id], `${id}: artwork unchanged`);
  const image = decodePng(bytes);
  assert.deepEqual([image.width, image.height], [SIDE, SIDE], `${id}: ${SIDE} by ${SIDE}`);
  const rgb = new Float32Array(VALUES);
  for (let p = 0; p < PIXELS; p += 1) {
    const alpha = image.rgba[p * 4 + 3] / 255;
    for (let c = 0; c < 3; c += 1) rgb[p * 3 + c] = (image.rgba[p * 4 + c] / 255) * alpha;
  }
  return rgb;
}
function pictureError(kernel, gridWidth, target) {
  const { picture } = kernel.layout;
  const state = kernel.readState();
  let best = Infinity;
  for (const flipped of [false, true]) {
    let sum = 0;
    for (let j = 0; j < SIDE; j += 1) {
      for (let i = 0; i < SIDE; i += 1) {
        const row = picture.y + (flipped ? SIDE - 1 - j : j) * picture.scale + Math.floor(picture.scale / 2);
        const col = picture.x + i * picture.scale + Math.floor(picture.scale / 2);
        for (let c = 0; c < 3; c += 1) {
          const d = state[(row * gridWidth + col) * 3 + c] - target[(j * SIDE + i) * 3 + c];
          sum += d * d;
        }
      }
    }
    best = Math.min(best, sum / VALUES);
  }
  return best;
}
function blockCentre(panel, r, c) {
  return [panel.x + (c + 0.5) * panel.cellWidth, panel.y + (r + 0.5) * panel.cellHeight];
}
function blockColour(kernel, gridWidth, panel, r, c) {
  const [x, y] = blockCentre(panel, r, c);
  const o = (Math.floor(y) * gridWidth + Math.floor(x)) * 3;
  const s = kernel.readState();
  return [s[o], s[o + 1], s[o + 2]];
}

test("173 c1: surface, channels, schema and metric hook", { skip }, () => {
  const kernel = make({ seed: 1 });
  assert.equal(kernel.name, "Weights as Tissue");
  assert.equal(kernel.channelCount, 3);
  assert.deepEqual([...kernel.channelLabels], ["Red", "Green", "Blue"]);
  assert.deepEqual(kernel.channelRanges.map((r) => [...r]), [[0, 1], [0, 1], [0, 1]]);
  assert.deepEqual(kernel.paramSchema.map((p) => (p.type === "number" ? [p.key, p.type, p.default, p.min, p.max, p.step] : [p.key, p.type, p.default])), SCHEMA);
  assert.deepEqual([...kernel.paramSchema.find((p) => p.key === "target").options], TARGETS);
  assert.deepEqual([...kernel.paramSchema.find((p) => p.key === "damageMode").options], ["zero", "noise"]);
  assert.ok(!kernel.paramSchema.some((p) => p.key === "seed"), "seed belongs to the renderer");
  assert.deepEqual(kernel.paramSchema.filter((p) => p.live === true).map((p) => p.key), ["learningRate", "stepsPerFrame", "damageMode", "keepTraining"], "live: true marks the live parameters");
  assert.deepEqual(kernel.metricSchema.map((m) => m.key), ["loss", "healing"]);
  assert.equal(kernel.metricSchema[0].featured, true);
  assert.deepEqual([...kernel.metricSchema[1].range], [0, 1]);
  assert.ok(kernel.params instanceof Float32Array && kernel.params.length === PARAMETERS, `${PARAMETERS} parameters`);
  assert.ok(kernel.readState() === kernel.readState(), "readState returns one stable buffer");
  assert.equal(kernel.trainingSteps, 0);
  assert.deepEqual([...targetsModule.TARGET_IDS], TARGETS);
  const ends = kernel.layout.weights.map((p) => [p.offset, p.offset + p.rows * p.cols]).sort((x, y) => x[0] - y[0]);
  ends.forEach(([start, end], i) => assert.ok(end <= PARAMETERS && (i === 0 || start >= ends[i - 1][1]), "matrices do not overlap"));
  assert.equal(typeof kernel.applyImpulse, "function");
  assert.equal(kernelModule.selfTest(), true);
  assert.equal(kernelModule.default, undefined, "no default export");
  const firstFunction = Object.entries(kernelModule).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).find(([, v]) => typeof v === "function");
  assert.equal(firstFunction[0], "WeightsAsTissueKernel", "the kernel class is the first function-valued export");
});

test("173 c2: targets are the artwork, premultiplied", { skip }, () => {
  assert.equal(targetsModule.TARGET_SIZE, SIDE);
  for (const id of TARGETS) {
    const expected = decodedTarget(id);
    const actual = targetsModule.targetRgb(id);
    assert.equal(actual.length, VALUES, `${id}: ${SIDE} x ${SIDE} x 3`);
    let worst = 0;
    for (let i = 0; i < VALUES; i += 1) worst = Math.max(worst, Math.abs(actual[i] - expected[i]));
    assert.ok(worst <= 1e-6, `${id}: largest difference ${worst}`);
  }
});

test("173 c3: layout fits every grid at or above the minimum", { skip }, () => {
  for (const [w, h] of GRIDS) {
    const kernel = make({ seed: 2 }, w, h);
    const { picture, weights } = kernel.layout;
    const label = `${w}x${h}`;
    assert.equal(kernel.readState().length, w * h * 3, `${label}: state length`);
    assert.ok(Number.isInteger(picture.scale) && picture.scale >= 1, `${label}: picture scale`);
    assert.equal(picture.width, SIDE * picture.scale);
    assert.equal(picture.height, SIDE * picture.scale);
    assert.ok(picture.width >= 0.4 * Math.min(w, h), `${label}: picture size`);
    assert.deepEqual(weights.map((p) => [p.layer, p.rows, p.cols]), [[0, 48, 48], [1, 48, 48], [2, 3, 48]]);
    const floors = SCREEN_FLOORS[label];
    if (floors) {
      assert.ok(picture.scale >= floors[0], `${label}: picture scale ${picture.scale}, at least ${floors[0]}`);
      for (const p of weights) assert.ok(Math.min(p.cellWidth, p.cellHeight) >= floors[1], `${label}: weight blocks of at least ${floors[1]} cells`);
    }
    const rects = [picture, ...weights.map((p) => ({ x: p.x, y: p.y, width: p.cols * p.cellWidth, height: p.rows * p.cellHeight }))];
    for (const p of weights) {
      assert.ok(Number.isInteger(p.cellWidth) && p.cellWidth >= 1 && Number.isInteger(p.cellHeight) && p.cellHeight >= 1, `${label}: block size`);
      assert.ok(picture.width * picture.height >= p.cols * p.cellWidth * p.rows * p.cellHeight, `${label}: picture largest`);
    }
    rects.forEach((a, i) => {
      assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.width <= w && a.y + a.height <= h, `${label}: inside`);
      rects.slice(i + 1).forEach((b) => {
        const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
        assert.ok(apart, `${label}: overlap`);
      });
    });
    const state = kernel.readState();
    for (let i = 0; i < state.length; i += 1) assert.ok(state[i] >= 0 && state[i] <= 1, label);
  }
  for (const [w, h] of BELOW_MINIMUM) {
    const small = make({ seed: 2 }, w, h);
    steps(small, 2);
    const state = small.readState();
    assert.equal(state.length, w * h * 3, `${w}x${h}: state length`);
    for (let i = 0; i < state.length; i += 1) assert.ok(state[i] >= 0 && state[i] <= 1, `${w}x${h}: values in range`);
  }
});

test("173 c4: it learns each picture, and the panel shows it", { skip }, () => {
  for (const id of TARGETS) {
    const target = decodedTarget(id);
    const kernel = make({ seed: 7, target: id }, 320, 200);
    steps(kernel, 1);
    assert.ok(metrics(kernel).loss >= 0.05, `${id}: untrained`);
    steps(kernel, 299);
    const early = metrics(kernel).loss;
    assert.ok(early <= 0.008, `${id}: loss ${early} after 300 training steps`);
    steps(kernel, 300);
    const { loss } = metrics(kernel);
    assert.ok(loss <= 0.004, `${id}: loss ${loss} after 600 training steps`);
    const error = pictureError(kernel, 320, target);
    assert.ok(error <= 0.004, `${id}: picture panel error ${error}`);
  }
});

test("173 c5: the brush zeroes weights, the loss jumps, training heals", { skip }, () => {
  const kernel = make({ seed: 3 }, 320, 200);
  steps(kernel, 600);
  const before = Float32Array.from(kernel.params);
  const hit = new Set();
  for (const panel of kernel.layout.weights) {
    for (let r = 0; r < panel.rows; r += 1) {
      for (let c = 0; c < panel.cols / 2; c += 1) {
        const [x, y] = blockCentre(panel, r, c);
        kernel.applyImpulse(x, y, 0, 1);
        hit.add(panel.offset + r * panel.cols + c);
      }
    }
  }
  for (let i = 0; i < before.length; i += 1) {
    if (hit.has(i)) assert.ok(kernel.params[i] === 0, `weight ${i} under the brush is zero`);
    else assert.equal(kernel.params[i], before[i], `weight ${i} away from the brush is untouched`);
  }
  const damaged = metrics(kernel);
  assert.ok(damaged.healing >= 0.49 && damaged.healing <= 0.51, `healing share ${damaged.healing}`);
  assert.ok(damaged.loss >= 0.03, `loss right after the damage ${damaged.loss}`);
  const zeroed = blockColour(kernel, 320, kernel.layout.weights[1], 5, 3);
  assert.ok(Math.max(...zeroed) <= 0.02, `a zeroed weight draws black, got ${zeroed}`);
  steps(kernel, 100);
  assert.ok(metrics(kernel).healing >= 0.49, "still healing at 100");
  steps(kernel, 200);
  const healed = metrics(kernel);
  assert.ok(healed.loss <= 0.006, `loss ${healed.loss} after 300 steps of recovery`);
  assert.equal(healed.healing, 0);
});

test("173 c6: weights read, two signs in two colours", { skip }, () => {
  const kernel = make({ seed: 4 }, 320, 200);
  steps(kernel, 300);
  const panel = kernel.layout.weights[1];
  const cells = [];
  for (let r = 0; r < panel.rows; r += 1) for (let c = 0; c < panel.cols; c += 1) cells.push([kernel.params[panel.offset + r * panel.cols + c], r, c]);
  cells.sort((a, b) => a[0] - b[0]);
  const negative = blockColour(kernel, 320, panel, cells[0][1], cells[0][2]);
  const positive = blockColour(kernel, 320, panel, cells.at(-1)[1], cells.at(-1)[2]);
  assert.ok(cells[0][0] < 0 && cells.at(-1)[0] > 0);
  assert.ok(Math.max(...negative) >= 0.2 && Math.max(...positive) >= 0.2, "strong weights are bright");
  assert.ok(Math.max(...negative.map((v, c) => Math.abs(v - positive[c]))) >= 0.3, "signs differ in colour");
});

test("173 c7: an opening lesion strikes at 600 steps and heals", { skip }, () => {
  const kernel = make({ seed: 5, openingLesion: 0.6 }, 320, 200);
  steps(kernel, 599);
  const learnt = metrics(kernel);
  assert.equal(learnt.healing, 0);
  steps(kernel, 1);
  const struck = metrics(kernel);
  assert.ok(struck.healing >= 0.58 && struck.healing <= 0.62, `healing share ${struck.healing}`);
  assert.ok(struck.loss >= 0.03 && struck.loss > 10 * learnt.loss, `loss ${learnt.loss} then ${struck.loss}`);
  steps(kernel, 400);
  assert.ok(metrics(kernel).loss <= 0.004, "the lesion heals within 400 steps");
});

test("173 c8: the brush changes only the weights it touches", { skip }, () => {
  for (const damageMode of ["zero", "noise"]) {
    const kernel = make({ seed: 6, damageMode }, 320, 200);
    steps(kernel, 20);
    const before = Float32Array.from(kernel.params);
    const { picture } = kernel.layout;
    kernel.applyImpulse(picture.x + picture.width / 2, picture.y + picture.height / 2, 12, 1);
    kernel.applyImpulse(picture.x + 1, picture.y + 1, 0, 1);
    same(kernel.params, before, damageMode);
    assert.equal(metrics(kernel).healing, 0);
    const panel = kernel.layout.weights[0];
    const index = panel.offset + 4 * panel.cols + 9;
    kernel.applyImpulse(...blockCentre(panel, 4, 9), 0, 0.5);
    for (let i = 0; i < before.length; i += 1) if (i !== index) assert.equal(kernel.params[i], before[i]);
    if (damageMode === "zero") assert.equal(kernel.params[index], Math.fround(before[index] * 0.5), "half strength halves");
    else assert.ok(kernel.params[index] !== before[index] && Number.isFinite(kernel.params[index]), "noise moves it");
  }
});

test("173 c9: deterministic", { skip }, () => {
  const run = (seed) => {
    const kernel = make({ seed, damageMode: "noise", stepsPerFrame: 2 }, 200, 320);
    const panel = kernel.layout.weights[1];
    for (let s = 0; s < 40; s += 1) {
      if (s === 10 || s === 25) kernel.applyImpulse(...blockCentre(panel, 8, 8), 3, 1);
      kernel.step(1 / 60);
    }
    return kernel;
  };
  const a = run(11);
  const b = run(11);
  assert.equal(a.trainingSteps, 80, "two updates a call");
  sameBytes(a.readState(), b.readState());
  sameBytes(a.params, b.params);
  assert.deepEqual(metrics(a), metrics(b));
  differ(run(12).params, a.params, "another seed is another network");
});

test("173 c10: readMetrics is a pure read", { skip }, () => {
  const sampled = make({ seed: 13 }, 320, 200);
  const silent = make({ seed: 13 }, 320, 200);
  const out = new Float32Array(4);
  for (let s = 0; s < 60; s += 1) {
    if (s === 30) for (const k of [sampled, silent]) k.applyImpulse(...blockCentre(k.layout.weights[0], 3, 3), 4, 1);
    sampled.step(1 / 60);
    silent.step(1 / 60);
    sampled.readMetrics(out);
    sampled.readMetrics(out);
  }
  sameBytes(sampled.readState(), silent.readState());
  sameBytes(sampled.params, silent.params);
  assert.deepEqual(metrics(sampled), metrics(silent));
});

test("173 c11: live params keep training state; others reset it", { skip }, () => {
  const base = { seed: 9, stepsPerFrame: 1 };
  const kernel = make(base);
  const twin = make(base);
  steps(kernel, 150);
  steps(twin, 150);
  const trained = Float32Array.from(kernel.params);
  kernel.init(320, 200, { ...base, keepTraining: false, damageMode: "noise" });
  same(kernel.params, trained, "a live change keeps the weights");
  assert.equal(kernel.trainingSteps, 150, "update count kept");
  steps(kernel, 1);
  const picture = Float32Array.from(kernel.readState());
  steps(kernel, 20);
  same(kernel.params, trained, "training off: weights hold");
  same(kernel.readState(), picture, "training off: the picture holds");
  kernel.init(320, 200, base);
  steps(kernel, 5);
  steps(twin, 5);
  sameBytes(kernel.params, twin.params, "a live change keeps the optimiser state");
  assert.equal(kernel.trainingSteps, 155);
  kernel.init(320, 200, { ...base, learningRate: 0.002 });
  steps(kernel, 1);
  steps(twin, 1);
  differ(kernel.params, twin.params, "a new learning rate applies at once");
  for (const change of [{ target: "aw-mark" }, { target: "aw-mark", openingLesion: 0.3 }, { target: "aw-mark", openingLesion: 0.3, seed: 10 }]) {
    steps(kernel, 5);
    kernel.init(320, 200, { ...base, ...change });
    assert.equal(kernel.trainingSteps, 0, "update count cleared");
    const fresh = make({ ...base, ...change });
    same(kernel.params, fresh.params, "fresh network");
    steps(kernel, 5);
    steps(fresh, 5);
    sameBytes(kernel.params, fresh.params, "optimiser cleared");
  }
  const fresh = make({ ...base, target: "aw-mark", openingLesion: 0.3, seed: 10 }, 200, 320);
  kernel.init(200, 320, { ...base, target: "aw-mark", openingLesion: 0.3, seed: 10 });
  same(kernel.params, fresh.params, "a new grid resets");
  assert.equal(kernel.trainingSteps, 0);
});
// AUTOMETTA-CONTRACT-END
