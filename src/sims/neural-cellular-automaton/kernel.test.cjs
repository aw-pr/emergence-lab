const assert = require("node:assert/strict");
const test = require("node:test");
const { NeuralCellularAutomatonKernel } = require("../../../.test-build/sims/neural-cellular-automaton/kernel.js");
const { ncaSeedCells, ncaWeights } = require("../../../.test-build/sims/neural-cellular-automaton/model.js");

function createKernel(width, height, params = {}) {
  const kernel = new NeuralCellularAutomatonKernel();
  kernel.init(width, height, params);
  return kernel;
}

function advance(kernel, updates) {
  for (let i = 0; i < updates; i += 1) kernel.step(0);
}

function livingCells(kernel) {
  const metric = new Float32Array(1);
  kernel.readMetrics(metric);
  return metric[0];
}

function bytes(state) {
  return Buffer.from(state.buffer, state.byteOffset, state.byteLength);
}

test("destroy releases the read buffers and allows a fresh init", () => {
  const params = { seed: 12 };
  const kernel = createKernel(24, 20, params);
  const full = kernel.readFullState();
  const view = kernel.readState();
  advance(kernel, 10);
  kernel.destroy();
  assert.equal(kernel.readFullState().length, 0);
  assert.equal(kernel.readState().length, 0);
  assert.equal(livingCells(kernel), 0);
  kernel.destroy();

  kernel.init(24, 20, params);
  assert.notStrictEqual(kernel.readFullState(), full);
  assert.notStrictEqual(kernel.readState(), view);
  const fresh = createKernel(24, 20, params);
  advance(kernel, 10);
  advance(fresh, 10);
  assert.deepEqual(bytes(kernel.readFullState()), bytes(fresh.readFullState()));
});

test("numeric controls clamp to their bounds and round the organism count", () => {
  for (const [entered, expected] of [
    [{ organisms: -4, fireRate: 0 }, { organisms: 1, fireRate: 0.1 }],
    [{ organisms: 9, fireRate: 2 }, { organisms: 6, fireRate: 1 }],
    [{ organisms: 2.7, fireRate: 0.5 }, { organisms: 3, fireRate: 0.5 }],
  ]) {
    const kernel = createKernel(32, 20, entered);
    const twin = createKernel(32, 20, expected);
    assert.equal(livingCells(kernel), expected.organisms);
    advance(kernel, 8);
    advance(twin, 8);
    assert.deepEqual(bytes(kernel.readFullState()), bytes(twin.readFullState()));
  }
});

test("an unknown organism uses planarian-regrowth while direct weight lookup rejects it", () => {
  const kernel = createKernel(24, 24, { weights: "missing", seed: 7 });
  const cutTrained = createKernel(24, 24, { weights: "planarian-regrowth", seed: 7 });
  advance(kernel, 15);
  advance(cutTrained, 15);
  assert.deepEqual(bytes(kernel.readFullState()), bytes(cutTrained.readFullState()));
  assert.throws(() => ncaWeights("missing"), /Unknown NCA weight set/);
  assert.strictEqual(ncaWeights("planarian"), ncaWeights("planarian"));
});

test("six organisms on 64 by 64 stay finite in both buffers through update 300", () => {
  const kernel = createKernel(64, 64, { organisms: 6, seed: 2 });
  const full = kernel.readFullState();
  const view = kernel.readState();
  const cells = ncaSeedCells(64, 64, 6);
  assert.equal(livingCells(kernel), 6);
  for (let i = 0; i < cells.length; i += 2) {
    const cell = cells[i + 1] * 64 + cells[i];
    assert.equal(full[cell * 16 + 3], 1);
  }

  advance(kernel, 300);
  assert.strictEqual(kernel.readFullState(), full);
  assert.strictEqual(kernel.readState(), view);
  assert.ok(full.every(Number.isFinite));
  assert.ok(view.every(Number.isFinite));
});

test("coincident seeds leave one living cell on a one-cell grid", () => {
  const kernel = createKernel(1, 1, { organisms: 6 });
  assert.equal(livingCells(kernel), 1);
  assert.deepEqual(kernel.readFullState(), createKernel(1, 1).readFullState());
  advance(kernel, 12);
  assert.ok(kernel.readFullState().every(Number.isFinite));
  assert.ok(kernel.readState().every(Number.isFinite));
});

test("readMetrics writes only its first slot and reflects a loaded state", () => {
  const kernel = createKernel(2, 1);
  const state = new Float32Array(32);
  state[3] = 0.125;
  state[19] = 0.5;
  kernel.loadFullState(state);
  state.fill(0);

  const metrics = Float32Array.of(-1, 17, 23);
  kernel.readMetrics(metrics);
  assert.deepEqual(metrics, Float32Array.of(2, 17, 23));
  assert.equal(kernel.readState()[3], 0.125);
  assert.equal(kernel.readState()[7], 0.5);
});

test("reinitialising with the same fire rate leaves the run byte-identical", () => {
  const params = { fireRate: 0.35, seed: 31 };
  const kernel = createKernel(32, 24, params);
  const twin = createKernel(32, 24, params);
  advance(kernel, 30);
  kernel.init(32, 24, { ...params });
  advance(kernel, 30);
  advance(twin, 60);
  assert.deepEqual(bytes(kernel.readFullState()), bytes(twin.readFullState()));
  assert.deepEqual(bytes(kernel.readState()), bytes(twin.readState()));
});

test("a live fire rate change preserves the current one-cell grid", () => {
  const kernel = createKernel(1, 1, { fireRate: 1, seed: 8 });
  advance(kernel, 1);
  const full = kernel.readFullState();
  const view = kernel.readState();
  const snapshot = full.slice();
  const count = livingCells(kernel);

  kernel.init(1, 1, { fireRate: 0.25, seed: 8 });
  assert.strictEqual(kernel.readFullState(), full);
  assert.strictEqual(kernel.readState(), view);
  assert.deepEqual(full, snapshot);
  assert.equal(livingCells(kernel), count);
  advance(kernel, 12);
  assert.equal(view.length, 4);
  assert.ok(view.every(Number.isFinite));
  assert.ok(full.every(Number.isFinite));
});

test("changing only the seed resets state and the fire draws", () => {
  const kernel = createKernel(32, 24, { fireRate: 0.5, seed: 4 });
  advance(kernel, 40);
  assert.ok(livingCells(kernel) > 1);

  kernel.init(32, 24, { fireRate: 0.5, seed: 5 });
  const fresh = createKernel(32, 24, { fireRate: 0.5, seed: 5 });
  assert.equal(livingCells(kernel), 1);
  assert.deepEqual(bytes(kernel.readFullState()), bytes(fresh.readFullState()));
  advance(kernel, 20);
  advance(fresh, 20);
  assert.deepEqual(bytes(kernel.readFullState()), bytes(fresh.readFullState()));
});

test("a wipe over living cells and loading the same state preserve the fire draws", () => {
  const kernel = createKernel(48, 48, { seed: 7 });
  const twin = createKernel(48, 48, { seed: 7 });
  advance(kernel, 60);
  advance(twin, 60);
  const before = livingCells(kernel);
  kernel.applyImpulse(24.5, 24.5, 8, 1);
  assert.ok(livingCells(kernel) < before);
  twin.loadFullState(kernel.readFullState());
  assert.equal(livingCells(kernel), livingCells(twin));
  advance(kernel, 20);
  advance(twin, 20);
  assert.deepEqual(bytes(kernel.readFullState()), bytes(twin.readFullState()));
});
