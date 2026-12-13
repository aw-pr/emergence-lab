const assert = require("node:assert/strict");
const test = require("node:test");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

const ROOT = resolve(__dirname, "../../..");

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/202-picture-networks-64.md
const skip = process.env.NETWORKS_202 !== "1" && "set NETWORKS_202=1";
const BUILD = resolve(process.env.NETWORKS_202_BUILD ?? resolve(ROOT, ".test-build/sims"));
const load = (name) => (skip ? {} : require(resolve(BUILD, name)));
const { WeightsAsTissueKernel } = load("weights-as-tissue/kernel.js");
const { NetworkMergingKernel } = load("network-merging/kernel.js");
const network = load("weights-as-tissue/network.js");

const SIDE = 64;
const PIXELS = SIDE * SIDE;
const VALUES = PIXELS * 3;
const PARAMETERS = 4851;
const WEIGHTS = 4752;
const ART_SHA256 = {
  "butterfly-64.png": "108e2e3ab1e5baebad423920e16f014df6e3961517f602d4c4a545dca2eb57db",
  "planarian-64.png": "9feebbf129597094c0085be87dbb621d844f8c5a8cde5af782c3eed0334e42b9",
  "aw-mark-64.png": "d93f642b6dda3a43237be0bee693248c6cdbbefbe2a876adaf32ac0ed0251eed",
  "butterfly-96.png": "f6296ab476c7e13177e9efc7e1451de006f2d9549f2f87dcb0084cf2ebbebdc1",
  "planarian-40.png": "be2f9f976069293f1c9f3914725e320df9e2deca4aa7d8acf6ee00971d0e9284",
  "aw-mark-40.png": "37a4e6077f04904d95e8b804008fbc15683d2d048b570508a483715de7edc45e",
};
// A phase holds 1024 pixels. A redraw of a network that is still learning
// moves nearly all of them; an eighth is the least that counts as redrawn.
const REDRAWN = 128;
const PARENTS_LEARNT = 0.004;
const SIBLING_FADE_AT_MOST = 0.022;
const STRANGER_FADE_AT_LEAST = 0.027;
// Milliseconds a step() call may cost on the desktop grid, best batch of
// fifteen. The orchestrator's prototype measured 9 and 23; training on the
// whole picture every step measured 32 and above 80.
const TISSUE_MS = 20;
const MERGING_MS = 45;
const DESKTOP = [486, 304];
const MERGING_GRIDS = [[200, 80], [80, 200], [258, 257], [320, 200], [200, 320], [486, 304], [390, 844]];
const MERGING_BLEND_ONLY = [[64, 64], [199, 120], [120, 199]];
const MERGING_SCREEN_FLOORS = { "486x304": 2, "390x844": 4 };

const sha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
function artwork(id) {
  const { decodePng } = require(resolve(ROOT, "e2e/harness/frame.ts"));
  const image = decodePng(readFileSync(resolve(ROOT, `art/targets/${id}-${SIDE}.png`)));
  const rgb = new Float32Array(VALUES);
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
// Pixel (x, y), counted from the artwork's top-left corner, belongs to phase
// (x mod 2) + 2 * (y mod 2). Returns how many pixels of each phase changed.
function changedByPhase(before, after) {
  assert.equal(before.length, VALUES);
  assert.equal(after.length, VALUES);
  const changed = [0, 0, 0, 0];
  for (let p = 0; p < PIXELS; p += 1) {
    const o = p * 3;
    if (before[o] !== after[o] || before[o + 1] !== after[o + 1] || before[o + 2] !== after[o + 2]) {
      changed[((p % SIDE) % 2) + 2 * (Math.floor(p / SIDE) % 2)] += 1;
    }
  }
  return changed;
}
function onlyPhase(changed, phase, label) {
  changed.forEach((count, q) => {
    if (q === phase) assert.ok(count >= REDRAWN, `${label}: phase ${q} redrawn, ${count} pixels changed`);
    else assert.equal(count, 0, `${label}: phase ${q} untouched`);
  });
}
function everyPhase(changed, label) {
  changed.forEach((count, q) => assert.ok(count >= REDRAWN, `${label}: phase ${q} redrawn, ${count} pixels changed`));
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
// The picture panel read back in artwork order: the artwork's top row sits in
// the panel's highest grid rows, as the landed kernel draws it.
function tissuePicture(kernel, gridWidth) {
  const { picture } = kernel.layout;
  const state = kernel.readState();
  const half = Math.floor(picture.scale / 2);
  const out = new Float32Array(VALUES);
  for (let j = 0; j < SIDE; j += 1) {
    const row = picture.y + (SIDE - 1 - j) * picture.scale + half;
    for (let i = 0; i < SIDE; i += 1) {
      const from = (row * gridWidth + picture.x + i * picture.scale + half) * 3;
      out.set(state.subarray(from, from + 3), (j * SIDE + i) * 3);
    }
  }
  return out;
}
function mergingPictures(kernel) {
  return { a: Float32Array.from(kernel.pictures.a), b: Float32Array.from(kernel.pictures.b), blend: Float32Array.from(kernel.pictures.blend) };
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

test("202 n1: the 64 cell artwork is the committed files and the older renders are untouched", { skip }, () => {
  for (const [file, expected] of Object.entries(ART_SHA256)) assert.equal(sha256(resolve(ROOT, "art/targets", file)), expected, file);
});

test("202 n2: one 48 wide network, shared by both sims", { skip }, () => {
  assert.deepEqual(network.LAYERS.map((layer) => [layer.rows, layer.cols]), [[48, 48], [48, 48], [3, 48]]);
  assert.equal(network.PARAM_COUNT, PARAMETERS);
  assert.equal(network.WEIGHT_COUNT, WEIGHTS);
  const drawn = tissue({ seed: 1 });
  assert.equal(drawn.params.length, PARAMETERS);
  const target = drawn.paramSchema.find((p) => p.key === "target");
  assert.deepEqual([target.default, [...target.options]], ["butterfly", ["butterfly", "planarian", "aw-mark"]]);
  const merged = merging({ seed: 1 });
  const { networks, pictures } = merged;
  assert.deepEqual(
    [networks.a, networks.b, networks.blend, pictures.a, pictures.blend, pictures.b].map((x) => x instanceof Float32Array && x.length),
    [PARAMETERS, PARAMETERS, PARAMETERS, VALUES, VALUES, VALUES],
  );
});

test("202 n3: a training step redraws one quarter of the picture, and the loss is the drawn picture's error", { skip }, () => {
  const target = artwork("butterfly");
  const kernel = tissue({ seed: 1 });
  let before = tissuePicture(kernel, 320);
  assert.ok(Math.abs(tissueLoss(kernel) - mse(before, target)) <= 1e-6, "loss at the reset");
  for (let n = 0; n < 9; n += 1) {
    kernel.step(1 / 60);
    assert.equal(kernel.trainingSteps, n + 1);
    const after = tissuePicture(kernel, 320);
    const changed = changedByPhase(before, after);
    // Step 0 redraws phase 0 from the weights the reset drew with, so it may change nothing.
    if (n === 0) assert.deepEqual(changed.slice(1), [0, 0, 0], "step 0: phases 1 to 3 untouched");
    else onlyPhase(changed, n % 4, `step ${n}`);
    assert.ok(Math.abs(tissueLoss(kernel) - mse(after, target)) <= 1e-6, `loss after step ${n}`);
    before = after;
  }
  const fast = tissue({ seed: 1, stepsPerFrame: 4 });
  fast.step(1 / 60);
  const first = tissuePicture(fast, 320);
  fast.step(1 / 60);
  assert.equal(fast.trainingSteps, 8);
  everyPhase(changedByPhase(first, tissuePicture(fast, 320)), "four steps in a call");
});

test("202 n4: damage and a reset redraw the whole picture; training off holds it", { skip }, () => {
  const target = artwork("butterfly");
  const base = { seed: 2, stepsPerFrame: 1 };
  const kernel = tissue(base);
  calls(kernel, 40);
  kernel.init(320, 200, { ...base, keepTraining: false });
  calls(kernel, 1);
  const held = tissuePicture(kernel, 320);
  const learnt = tissueLoss(kernel);
  calls(kernel, 3);
  assert.equal(diff(tissuePicture(kernel, 320), held), -1, "training off: the picture holds");
  const panel = kernel.layout.weights[1];
  for (let r = 0; r < panel.rows; r += 1) {
    for (let c = 0; c < panel.cols / 2; c += 1) kernel.applyImpulse(panel.x + (c + 0.5) * panel.cellWidth, panel.y + (r + 0.5) * panel.cellHeight, 0, 1);
  }
  const damaged = tissuePicture(kernel, 320);
  everyPhase(changedByPhase(held, damaged), "the brush, with no step");
  assert.ok(Math.abs(tissueLoss(kernel) - mse(damaged, target)) <= 1e-6, "loss right after the brush");
  assert.ok(tissueLoss(kernel) > learnt, "the damage raises the loss");
  kernel.init(320, 200, { ...base, seed: 3 });
  assert.equal(kernel.trainingSteps, 0);
  const fresh = tissuePicture(kernel, 320);
  everyPhase(changedByPhase(damaged, fresh), "a reset");
  assert.ok(Math.abs(tissueLoss(kernel) - mse(fresh, target)) <= 1e-6, "loss after the reset");
});

test("202 n5: merging redraws one quarter of each picture a call while it trains", { skip }, () => {
  const kernel = merging({ seed: 5, mode: "strangers", autoSweep: false, blend: 0.5, stepsPerFrame: 1 });
  kernel.step(1 / 60);
  let before = mergingPictures(kernel);
  for (let n = 1; n < 9; n += 1) {
    kernel.step(1 / 60);
    assert.equal(kernel.trainingSteps, n + 1);
    const after = mergingPictures(kernel);
    for (const name of ["a", "b", "blend"]) onlyPhase(changedByPhase(before[name], after[name]), n % 4, `call ${n}, picture ${name}`);
    before = after;
  }
  const siblings = merging({ seed: 5, mode: "siblings", autoSweep: false, blend: 0.5, stepsPerFrame: 1 });
  calls(siblings, 9);
  assert.equal(diff(siblings.networks.a, siblings.networks.b), -1, "one parent before the fork");
  assert.equal(diff(siblings.pictures.a, siblings.pictures.b), -1, "and one picture");
});

test("202 n6: siblings fork at 300 steps; strangers start apart", { skip }, () => {
  const siblings = merging({ seed: 22, mode: "siblings", autoSweep: false, stepsPerFrame: 4 });
  calls(siblings, 75);
  assert.equal(siblings.trainingSteps, 300);
  assert.equal(diff(siblings.networks.a, siblings.networks.b), -1, "one parent for 300 steps");
  calls(siblings, 1);
  assert.ok(diff(siblings.networks.a, siblings.networks.b) >= 0, "the forks part");
  const strangers = merging({ seed: 22, mode: "strangers" });
  assert.ok(diff(strangers.networks.a, strangers.networks.b) >= 0, "strangers start apart");
});

test("202 n7: the parents learn the butterfly and the planarian, finish at 900 steps and hold", { skip }, () => {
  const butterfly = artwork("butterfly");
  const planarian = artwork("planarian");
  for (const seed of [1, 2]) {
    for (const mode of ["siblings", "strangers"]) {
      const kernel = trained(mode, seed);
      const label = `${mode}, seed ${seed}`;
      assert.equal(kernel.trainingSteps, 900, `${label}: stops at 900`);
      assert.ok(mse(kernel.pictures.a, butterfly) <= PARENTS_LEARNT, `${label}: A drew the butterfly, error ${mse(kernel.pictures.a, butterfly)}`);
      assert.ok(mse(kernel.pictures.b, planarian) <= PARENTS_LEARNT, `${label}: B drew the planarian, error ${mse(kernel.pictures.b, planarian)}`);
      const heldNetworks = Float32Array.from([...kernel.networks.a, ...kernel.networks.b]);
      const held = mergingPictures(kernel);
      calls(kernel, 3);
      assert.equal(diff(Float32Array.from([...kernel.networks.a, ...kernel.networks.b]), heldNetworks), -1, `${label}: the parents hold`);
      for (const name of ["a", "b", "blend"]) assert.equal(diff(kernel.pictures[name], held[name]), -1, `${label}: picture ${name} holds`);
      const losses = mergingLosses(kernel);
      assert.ok(Math.abs(losses.lossA - mse(kernel.pictures.blend, butterfly)) <= 1e-5, `${label}: lossA is the blend against the butterfly`);
      assert.ok(Math.abs(losses.lossB - mse(kernel.pictures.blend, planarian)) <= 1e-5, `${label}: lossB is the blend against the planarian`);
      assert.equal(kernel.alpha, 0.5);
    }
  }
});

test("202 n8: siblings cross-fade and strangers break", { skip }, () => {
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
});

test("202 n9: once trained, the ends of the slider are the parents exactly", { skip }, () => {
  for (const mode of ["siblings", "strangers"]) {
    const kernel = trained(mode, 1);
    const params = { seed: 1, mode, autoSweep: false, stepsPerFrame: 4 };
    const ends = [];
    for (const [blend, parent] of [[0, "a"], [1, "b"]]) {
      kernel.init(320, 200, { ...params, blend });
      assert.equal(kernel.trainingSteps, 900, `${mode}: a live change keeps the training`);
      for (const moment of ["at once", "a call later"]) {
        assert.equal(kernel.alpha, blend, `${mode}, blend ${blend}, ${moment}: alpha`);
        assert.equal(diff(kernel.networks.blend, kernel.networks[parent]), -1, `${mode}, blend ${blend}, ${moment}: the blend network is parent ${parent}`);
        assert.equal(diff(kernel.pictures.blend, kernel.pictures[parent]), -1, `${mode}, blend ${blend}, ${moment}: the blend picture is parent ${parent}'s`);
        calls(kernel, 1);
      }
      ends.push(mergingLosses(kernel));
    }
    assert.ok(ends[0].lossA < ends[1].lossA && ends[1].lossB < ends[0].lossB, `${mode}: each loss is lowest at its own end`);
    kernel.init(320, 200, { ...params, blend: 0.3 });
    const { a, b, blend } = kernel.networks;
    const off = blend.findIndex((v, i) => !(Math.abs(v - (0.7 * a[i] + 0.3 * b[i])) <= 1e-6 * (1 + Math.abs(a[i]) + Math.abs(b[i]))));
    assert.equal(off, -1, `${mode}: a linear blend between the ends`);
    kernel.init(320, 200, { ...params, blend: 0.5 });
    calls(kernel, 1);
  }
});

test("202 n10: three 64 cell panels fit, and a small grid keeps the blend", { skip }, () => {
  const inside = (r, w, h) => !!r && Number.isInteger(r.scale) && r.scale >= 1 && r.width === SIDE * r.scale && r.height === r.width
    && r.x >= 0 && r.y >= 0 && r.x + r.width <= w && r.y + r.height <= h;
  for (const [w, h] of MERGING_GRIDS) {
    const kernel = merging({ seed: 1 }, w, h);
    const label = `${w}x${h}`;
    const rects = ["a", "blend", "b"].map((name) => kernel.layout[name]);
    const floor = MERGING_SCREEN_FLOORS[label] ?? 1;
    assert.equal(kernel.readState().length, w * h * 3, `${label}: state length`);
    rects.forEach((r, i) => {
      assert.ok(inside(r, w, h), `${label}: panel ${i} inside the grid`);
      assert.ok(r.scale === rects[0].scale && r.scale >= floor, `${label}: one scale of at least ${floor}`);
      for (const o of rects.slice(i + 1)) {
        assert.ok(r.x + r.width <= o.x || o.x + o.width <= r.x || r.y + r.height <= o.y || o.y + o.height <= r.y, `${label}: no overlap`);
      }
    });
    const [A, M, B] = rects;
    assert.ok(w >= h ? A.x < M.x && M.x < B.x : (A.y - M.y) * (M.y - B.y) > 0, `${label}: A, blend, B in order`);
  }
  for (const [w, h] of MERGING_BLEND_ONLY) {
    const kernel = merging({ seed: 1 }, w, h);
    calls(kernel, 1);
    assert.deepEqual([kernel.readState().length, kernel.layout.a, kernel.layout.b, inside(kernel.layout.blend, w, h)], [w * h * 3, null, null, true], `${w}x${h}: the blend alone`);
  }
});

test("202 n11: merging is deterministic", { skip }, () => {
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
});

test("202 n12: a frame of training stays affordable on the desktop grid", { skip }, () => {
  const drawn = bestMsPerCall(tissue({ seed: 1 }, ...DESKTOP));
  assert.ok(drawn <= TISSUE_MS, `Weights as Tissue: ${drawn.toFixed(1)} ms a call, at most ${TISSUE_MS}`);
  const merged = merging({ seed: 1, mode: "strangers" }, ...DESKTOP);
  const cost = bestMsPerCall(merged);
  assert.ok(merged.trainingSteps < 900, "measured while both parents train");
  assert.ok(cost <= MERGING_MS, `Network Merging: ${cost.toFixed(1)} ms a call, at most ${MERGING_MS}`);
});
// AUTOMETTA-CONTRACT-END
