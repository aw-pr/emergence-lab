const test = require("node:test");
const assert = require("node:assert/strict");
const { fixed, decimal, binaryDecimal, referenceOrbit, centreDecimal, setCentre } =
  require("../../.test-build/app/highPrecision.js");

test("decimal centres survive sub-cell offsets, long inputs, and exponent notation", () => {
  const centre = fixed("-0.743643887037158704752191506114774");
  const delta = fixed("+.00397E-30");
  assert.equal(decimal(centre + delta), "-0.74364388703715870475219150611477003");
  assert.equal(fixed(decimal(centre + delta)) - centre, delta);
  assert.equal(fixed("0." + "1".repeat(4096)), fixed("0." + "1".repeat(160)));
  assert.equal(fixed("9e-999999"), 0n);
  const p = {};
  setCentre(p, "centerY", fixed(1) + delta, -1.5, 1.5);
  assert.equal(p.centerY, 1);
  assert.equal(fixed(centreDecimal(p, "centerY")) - fixed(1), delta);
  setCentre(p, "centerY", fixed("1.5") + delta, -1.5, 1.5);
  assert.equal(centreDecimal(p, "centerY"), "1.5");
});

test("reports the binary point actually sampled", () => {
  assert.equal(decimal(fixed(binaryDecimal(Math.fround(0.1)))), "0.100000001490116119384765625");
  assert.equal(decimal(fixed(binaryDecimal(0.1))), "0.1000000000000000055511151231257827021181583404541015625");
  assert.equal(fixed(binaryDecimal(2 ** -149)) * 2n ** 149n, fixed(1));
});

test("reference texture includes Z0 and the last escaped iterate", () => {
  assert.deepEqual([...referenceOrbit(0n, fixed(1), 5)], [0,0,-4,0, 0,1,-3,0, -1,1,-2,0, 0,-1,-3,0, -1,1,-2,0, 0,-1,-3,0]);
  assert.deepEqual([...referenceOrbit(fixed(1), 0n, 50)], [0,0,-4,0, 1,0,-3,0, 2,0,0,0, 5,0,21,0]);
});
