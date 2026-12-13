const test = require("node:test");
const assert = require("node:assert/strict");
const { mandelbrotIterationLimit, deepPoint } = require("../../.test-build/app/fractalDeep.js");
const { fixed, binaryDecimal } = require("../../.test-build/app/highPrecision.js");

test("the adaptive limit meets the shallow limit continuously and respects manual detail", () => {
  for (const [zoom, expected] of [[1,128], [100,446], [1e4,765], [1e8,1403], [1e20,12000]]) {
    assert.equal(mandelbrotIterationLimit(128, zoom, true), expected);
    assert.equal(mandelbrotIterationLimit(128, zoom, false), 128);
  }
});

test("reported deep points include exactly the float offset used by the shader, top row first", () => {
  const params = { centerX: 0, centerY: 1, exactCenterY: "1." + "0".repeat(31) + "1", zoom: 1e30 };
  const point = deepPoint(params, 4, 2);
  const scale = Math.fround(3 / (2 * params.zoom));
  const dy = fixed(binaryDecimal(Math.fround(0.5 * scale)));
  assert.equal(fixed(point(0,0).im), fixed(params.exactCenterY) + dy);
  assert.equal(fixed(point(0,1).im), fixed(params.exactCenterY) - dy);
  assert.equal(fixed(point(3,0).re), fixed(binaryDecimal(Math.fround(1.5 * scale))));
});
