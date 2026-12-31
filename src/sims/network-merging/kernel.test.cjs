const test = require("node:test");
const assert = require("node:assert/strict");
const { NetworkMergingKernel, selfTest } = require("../../../.test-build/sims/network-merging/kernel.js");
const { createWorkspace, redrawPicture, PICTURE_SIDE, PICTURE_QUARTERS } = require("../../../.test-build/sims/weights-as-tissue/network.js");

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
  const expected = new Float32Array(PICTURE_SIDE * PICTURE_SIDE * 3);
  redrawPicture(k.networks.b, createWorkspace(), expected);
  assert.deepEqual(k.pictures.blend, expected);
  assert.deepEqual(k.layout, { a: null, blend: null, b: null });
  assert.ok(k.readState().every(v => v === 0));
});

test("each quarter redraw is exactly equal to the same cells of a whole redraw", () => {
  const k = new NetworkMergingKernel();
  k.init(128, 56, { seed: 5, mode: "strangers" });
  k.step(1 / 60);
  const work = createWorkspace();
  const whole = new Float32Array(PICTURE_SIDE * PICTURE_SIDE * 3);
  const partial = new Float32Array(whole.length);
  redrawPicture(k.networks.a, work, whole);
  for (let quarter = 0; quarter < PICTURE_QUARTERS; quarter++) {
    partial.fill(-1);
    redrawPicture(k.networks.a, work, partial, quarter);
    for (let y = 0; y < PICTURE_SIDE; y++) {
      for (let x = 0; x < PICTURE_SIDE; x++) {
        const offset = (y * PICTURE_SIDE + x) * 3;
        const redrawn = (x % 2) + 2 * (y % 2) === quarter;
        for (let c = 0; c < 3; c++) {
          assert.equal(partial[offset + c], redrawn ? whole[offset + c] : -1);
        }
      }
    }
  }
});
