const test = require("node:test");
const assert = require("node:assert/strict");
const { NetworkMergingKernel, selfTest } = require("../../../.test-build/sims/network-merging/kernel.js");
const { createWorkspace, forward } = require("../../../.test-build/sims/weights-as-tissue/network.js");

test("Network Merging self-test", () => assert.equal(selfTest(), true));

test("200 steps and metric reads reuse the picture, weight and state buffers", () => {
  const k = new NetworkMergingKernel();
  k.init(128, 56, { seed: 0 });
  const buffers = [k.readState(), ...Object.values(k.networks), ...Object.values(k.pictures)];
  const out = new Float32Array(2);
  k.step(1 / 60);
  const start = process.memoryUsage().arrayBuffers;
  for (let i = 0; i < 200; i++) {
    k.step(1 / 60);
    k.readMetrics(out);
    k.readState();
  }
  assert.ok(process.memoryUsage().arrayBuffers <= start);
  [k.readState(), ...Object.values(k.networks), ...Object.values(k.pictures)].forEach(
    (buffer, index) => assert.strictEqual(buffer, buffers[index]),
  );
  assert.equal(k.trainingSteps, 201);
  assert.ok(out.every(Number.isFinite));
});

test("a live blend change on a tiny grid updates the prediction before stepping", () => {
  const k = new NetworkMergingKernel();
  const params = { seed: 0xffffffff, mode: "strangers", autoSweep: false };
  k.init(39, 120, { ...params, blend: 0 });
  k.step(1 / 60);
  const before = k.pictures.blend.slice();
  k.init(39, 120, { ...params, blend: 1 });
  assert.equal(k.trainingSteps, 1);
  assert.equal(k.alpha, 1);
  assert.deepEqual(k.networks.blend, k.networks.b);
  assert.notDeepEqual(k.pictures.blend, before);
  assert.deepEqual(k.pictures.blend, forward(k.networks.b, createWorkspace()));
  assert.deepEqual(k.layout, { a: null, blend: null, b: null });
  assert.ok(k.readState().every(v => v === 0));
});
