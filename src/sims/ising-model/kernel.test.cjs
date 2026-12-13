const assert = require("node:assert/strict");
const test = require("node:test");

const { IsingModelKernel, selfTest } = require("../../../.test-build/sims/ising-model/kernel.js");

function run(params = {}, steps = 12) {
  const kernel = new IsingModelKernel();
  kernel.init(36, 28, params);
  for (let i = 0; i < steps; i += 1) kernel.step(1 / 60);
  return Array.from(kernel.readState());
}

function alignment(state, width) {
  let equal = 0;
  let pairs = 0;
  const height = state.length / width;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const value = state[y * width + x];
      if (value === state[y * width + ((x + 1) % width)]) equal += 1;
      if (value === state[((y + 1) % height) * width + x]) equal += 1;
      pairs += 2;
    }
  }
  return equal / pairs;
}

test("metadata matches the renderer contract", () => {
  const kernel = new IsingModelKernel();
  assert.equal(kernel.name, "2D Ising Model");
  assert.equal(kernel.channelCount, 1);
  assert.deepEqual(kernel.channelLabels, ["Spin"]);
  assert.deepEqual(kernel.channelRanges, [[0, 1]]);
  assert.deepEqual(kernel.paramSchema.map((p) => p.key), [
    "temperature", "coupling", "externalField", "sweepsPerStep", "initialState",
  ]);
});

test("state reference is stable, bounded and deterministic", () => {
  const kernel = new IsingModelKernel();
  kernel.init(20, 12, { seed: 9 });
  const ref = kernel.readState();
  kernel.step(1 / 60);
  assert.equal(kernel.readState(), ref);
  assert.equal(ref.length, 240);
  assert.ok(ref.every((value) => value === 0 || value === 1));
  assert.deepEqual(run({ seed: 17 }), run({ seed: 17 }));
  assert.notDeepEqual(run({ seed: 17 }), run({ seed: 18 }));
});

test("low temperature orders domains more strongly than high temperature", () => {
  const low = run({ seed: 3, temperature: 0.5, sweepsPerStep: 2 }, 80);
  const high = run({ seed: 3, temperature: 5, sweepsPerStep: 2 }, 80);
  assert.ok(alignment(low, 36) > alignment(high, 36));
});

test("external field biases magnetisation", () => {
  const positive = run({ seed: 4, temperature: 1.5, externalField: 2, sweepsPerStep: 2 }, 45);
  const negative = run({ seed: 4, temperature: 1.5, externalField: -2, sweepsPerStep: 2 }, 45);
  const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
  assert.ok(mean(positive) > mean(negative));
});

test("initial-state modes and impulse are exact", () => {
  const kernel = new IsingModelKernel();
  kernel.init(12, 10, { initialState: "down" });
  assert.ok(kernel.readState().every((value) => value === 0));
  kernel.applyImpulse(6, 5, 3, 1);
  assert.ok(kernel.readState().some((value) => value === 1));
  assert.doesNotThrow(() => kernel.applyImpulse(-100, -100, 3, 1));
});

test("selfTest and destroy are safe", () => {
  assert.equal(selfTest(), true);
  const kernel = new IsingModelKernel();
  kernel.init(8, 8, {});
  kernel.destroy();
  assert.equal(kernel.readState().length, 0);
  assert.doesNotThrow(() => kernel.step(1));
});

function metrics(kernel) {
  const out = new Float32Array(2);
  kernel.readMetrics(out);
  return Array.from(out);
}

function uniform(initialState) {
  const kernel = new IsingModelKernel();
  kernel.init(40, 30, { seed: 5, temperature: 0.1, coupling: 1.5, externalField: 0.5, initialState });
  for (let i = 0; i < 100; i += 1) kernel.step(1 / 60);
  return metrics(kernel);
}

function recomputed(state, width, coupling, field) {
  const height = state.length / width;
  const spin = (x, y) => (state[(y % height) * width + (x % width)] > 0 ? 1 : -1);
  let spinSum = 0;
  let pairSum = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      spinSum += spin(x, y);
      pairSum += spin(x, y) * (spin(x + 1, y) + spin(x, y + 1));
    }
  }
  return [
    Math.fround(spinSum / state.length),
    Math.fround((0 - (coupling * pairSum + field * spinSum)) / state.length),
  ];
}

function goldenHash(sample) {
  const kernel = new IsingModelKernel();
  const out = new Float32Array(2);
  kernel.init(64, 48, { seed: 7 });
  for (let i = 0; i < 50; i += 1) {
    kernel.step(1 / 60);
    if (sample) kernel.readMetrics(out);
  }
  return require("node:crypto")
    .createHash("sha256")
    .update(Buffer.from(kernel.readState().buffer))
    .digest("hex");
}

test("metric schema is magnetisation and energy per spin, both autoscaled", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(new IsingModelKernel().metricSchema)), [
    { key: "magnetisation", label: "Magnetisation" },
    { key: "energy", label: "Energy per spin" },
  ]);
});

test("no Ising parameter is live", () => {
  assert.ok(new IsingModelKernel().paramSchema.every((p) => !("live" in p)));
});

test("metrics are exact on uniform states held cold", () => {
  assert.deepEqual(uniform("up"), [1, -3.5]);
  assert.deepEqual(uniform("down"), [-1, -2.5]);
});

test("metrics read zero before init", () => {
  assert.deepEqual(metrics(new IsingModelKernel()), [0, 0]);
});

test("metrics on a checkerboard are zero magnetisation and energy 2", () => {
  const kernel = new IsingModelKernel();
  kernel.init(40, 30, { coupling: 1, externalField: 0, initialState: "checkerboard" });
  assert.deepEqual(metrics(kernel), [0, 2]);
});

test("metrics match a recomputation from readState after random steps", () => {
  const kernel = new IsingModelKernel();
  kernel.init(36, 28, { seed: 11, coupling: 1.3, externalField: 0.4 });
  for (let i = 0; i < 50; i += 1) kernel.step(1 / 60);
  const [magnetisation, energy] = metrics(kernel);
  assert.ok(Math.abs(magnetisation) < 1 && magnetisation !== 0);
  assert.deepEqual([magnetisation, energy], recomputed(kernel.readState(), 36, 1.3, 0.4));
});

test("a whole-grid impulse on all down reads all up", () => {
  const kernel = new IsingModelKernel();
  kernel.init(40, 30, { seed: 3, temperature: 0.1, initialState: "down" });
  assert.deepEqual(metrics(kernel), [-1, -2]);
  kernel.applyImpulse(20, 15, 100, 1);
  assert.deepEqual(metrics(kernel), [1, -2]);
});

test("a partial impulse keeps the sums equal to a recomputation", () => {
  const kernel = new IsingModelKernel();
  kernel.init(36, 28, { seed: 13, externalField: 0.25 });
  for (let i = 0; i < 5; i += 1) kernel.step(1 / 60);
  kernel.applyImpulse(10, 9, 6, 1);
  kernel.applyImpulse(0, 0, 4, 1);
  assert.deepEqual(metrics(kernel), recomputed(kernel.readState(), 36, 1, 0.25));
});

test("stepping is byte-identical with and without readMetrics", () => {
  const golden = "ea4771fb5e5cd125455edd01325db1bdae1a0d2ddddaa93f5232e9c429e6b978";
  assert.equal(goldenHash(false), golden);
  assert.equal(goldenHash(true), golden);
});
