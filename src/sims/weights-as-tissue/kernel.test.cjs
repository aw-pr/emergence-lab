const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, readFileSync, rmSync } = require("node:fs");
const { join, relative, resolve } = require("node:path");
const test = require("node:test");
const { WeightsAsTissueKernel, selfTest } = require("../../../.test-build/sims/weights-as-tissue/kernel.js");

const root = resolve(__dirname, "../../..");

test("Weights as Tissue targets regenerate byte for byte", () => {
  const scratch = mkdtempSync(join(root, ".test-build", "weights-targets-"));
  try {
    const output = join(scratch, "targets.ts");
    execFileSync(process.execPath, ["scripts/build-weights-targets.mjs", "--out", relative(root, output)], { cwd: root });
    assert.deepEqual(readFileSync(output), readFileSync(join(__dirname, "targets.ts")));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test("Weights as Tissue reuses its buffers across 200 training steps", () => {
  const kernel = new WeightsAsTissueKernel();
  kernel.init(320, 200, { seed: 1 });
  for (let i = 0; i < 20; i += 1) kernel.step(0);
  const state = kernel.readState();
  const params = kernel.params;
  const before = process.memoryUsage();
  for (let i = 0; i < 200; i += 1) kernel.step(0);
  const after = process.memoryUsage();

  assert.equal(kernel.readState(), state);
  assert.equal(kernel.params, params);
  assert.equal(kernel.trainingSteps, 220);
  assert.ok(after.heapUsed - before.heapUsed < 8 * 1024 * 1024, "heap growth stays within noise");
  assert.ok(after.arrayBuffers - before.arrayBuffers < 1024 * 1024, "typed-array storage remains bounded");
});

test("Weights as Tissue self-test", () => {
  assert.equal(selfTest(), true);
});
