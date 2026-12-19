const assert = require("node:assert/strict");
const test = require("node:test");

const {
  blurredMaskDistance,
  componentBoundaryDistance,
  continueCycle,
  continueCycleBranch,
  cycleHasLowerPeriod,
} = require("../../.test-build/app/hybridEdge.js");

function complexSqrt(re, im) {
  const modulus = Math.hypot(re, im);
  return [
    Math.sqrt((modulus + re) / 2),
    (im < 0 ? -1 : 1) * Math.sqrt((modulus - re) / 2),
  ];
}

// The fixed point of z^2 + c that attracts inside the main cardioid.
function fixedPoint(cRe, cIm) {
  const [re, im] = complexSqrt(1 - 4 * cRe, -4 * cIm);
  return [(1 - re) / 2, -im / 2];
}

// One point of the period-2 cycle, whose multiplier is 4 (c + 1).
function periodTwoPoint(cRe, cIm) {
  const [re, im] = complexSqrt(-3 - 4 * cRe, -4 * cIm);
  return [(-1 + re) / 2, im / 2];
}

function assertRoot(root, [re, im], multiplier) {
  assert.ok(root, "the cycle continued");
  assert.ok(Math.abs(root.re - re) < 1e-9, `re ${root.re} against ${re}`);
  assert.ok(Math.abs(root.im - im) < 1e-9, `im ${root.im} against ${im}`);
  assert.ok(Math.abs(root.multiplier - multiplier) < 1e-6, `multiplier ${root.multiplier} against ${multiplier}`);
}

test("a period-1 cycle continues to a neighbour inside its component, attracting", () => {
  const seed = fixedPoint(-0.7, 0.05);
  const expected = fixedPoint(-0.72, 0.05);
  const root = continueCycleBranch(1, seed[0], seed[1], -0.72, 0.05);
  assertRoot(root, expected, 2 * Math.hypot(expected[0], expected[1]));
  assert.ok(root.multiplier < 1);
});

test("a period-1 cycle continues just past its component's edge, repelling", () => {
  // c = -0.75 is where the fixed point's multiplier reaches modulus 1.
  const seed = fixedPoint(-0.74, 0);
  const expected = fixedPoint(-0.76, 0);
  const root = continueCycleBranch(1, seed[0], seed[1], -0.76, 0);
  assertRoot(root, expected, 2 * Math.abs(expected[0]));
  assert.ok(root.multiplier > 1);
});

test("a period-2 cycle continues to a neighbour inside its component, attracting", () => {
  const seed = periodTwoPoint(-1, 0.2);
  const root = continueCycleBranch(2, seed[0], seed[1], -1, 0.22);
  assertRoot(root, periodTwoPoint(-1, 0.22), 0.88);
  assert.ok(root.multiplier < 1);
  assert.equal(cycleHasLowerPeriod(2, root.re, root.im, -1, 0.22), false);
});

test("a period-2 cycle continues just past its component's edge, repelling", () => {
  // The period-2 component is the disc |c + 1| < 1/4.
  const seed = periodTwoPoint(-1, 0.24);
  const root = continueCycleBranch(2, seed[0], seed[1], -1, 0.26);
  assertRoot(root, periodTwoPoint(-1, 0.26), 1.04);
  assert.ok(root.multiplier > 1);
});

test("continuation past the period-1 root point returns null", () => {
  // c = 1/4 is the cusp: the fixed point's multiplier is exactly 1 there and
  // no real fixed point exists beyond it.
  const seed = fixedPoint(0.24, 0);
  assert.equal(continueCycle(1, seed[0], seed[1], 0.26, 0), null);
  assert.equal(continueCycleBranch(1, seed[0], seed[1], 0.26, 0), null);
});

test("continuation across the period-2 root point returns null, not the fixed point", () => {
  // c = -3/4 is the period-2 component's root point. Beyond it Newton lands
  // on the period-1 fixed point, which also solves f(f(z)) = z.
  const seed = periodTwoPoint(-0.76, 0);
  const collapsed = continueCycle(2, seed[0], seed[1], -0.74, 0);
  assert.ok(collapsed, "the raw solve finds a root");
  const fixed = fixedPoint(-0.74, 0);
  assert.ok(Math.abs(collapsed.re - fixed[0]) < 1e-9);
  assert.equal(cycleHasLowerPeriod(2, collapsed.re, collapsed.im, -0.74, 0), true);
  assert.equal(continueCycleBranch(2, seed[0], seed[1], -0.74, 0), null);
  assert.equal(continueCycleBranch(2, seed[0], seed[1], -0.75, 0), null);
});

test("a root far from its seed is another branch and is refused", () => {
  // Seeded from the other point of the period-2 cycle at c = -1 ({0, -1}).
  assert.ok(continueCycleBranch(2, 0, 0, -1.01, 0));
  assert.equal(continueCycleBranch(2, 0.4, 0, -1.01, 0), null);
});

test("the blurred mask distance is the distance to a straight edge", () => {
  const width = 16;
  const height = 8;
  const mask = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < 8; x += 1) mask[y * width + x] = 1;
  }
  const field = blurredMaskDistance(mask, width, height, 0.85, 3);
  // The edge lies between columns 7 and 8.
  for (let y = 0; y < height; y += 1) {
    for (let x = 6; x <= 9; x += 1) {
      const value = field[y * width + x];
      assert.ok(Math.abs(value - (7.5 - x)) < 0.12, `column ${x}: ${value}`);
    }
    assert.equal(field[y * width], 3);
    assert.equal(field[y * width + width - 1], -3);
  }
});

test("the component boundary sits where the continued multiplier reaches 1", () => {
  const width = 16;
  const height = 4;
  const periods = new Int16Array(width * height).fill(1);
  const multipliers = new Float32Array(width * height);
  // The multiplier reaches 1 at column 7.5; the sampled mask ends at 5.5.
  const mask = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      multipliers[y * width + x] = 0.2 * x - 0.5;
      mask[y * width + x] = x < 6 ? 1 : 0;
    }
  }
  const masked = blurredMaskDistance(mask, width, height, 0.85, 3);
  const field = componentBoundaryDistance(masked, periods, multipliers, width, height, 3);
  for (let x = 5; x <= 10; x += 1) {
    assert.ok(Math.abs(field[width + x] - (7.5 - x)) < 1e-4, `column ${x}: ${field[width + x]}`);
  }
  assert.ok(field[width + 7] > 0 && field[width + 8] < 0);
  assert.ok(masked[width + 7] < 0, "the sampled mask alone would cut two cells short");
});

test("cells without a continued cycle keep the sampled mask's distance", () => {
  const width = 8;
  const height = 2;
  const masked = Float32Array.from({ length: width * height }, (_, index) => (index % width) - 3.5);
  const periods = new Int16Array(width * height);
  const multipliers = new Float32Array(width * height).fill(Number.NaN);
  const field = componentBoundaryDistance(masked, periods, multipliers, width, height, 3);
  assert.deepEqual(Array.from(field), Array.from(masked));
});
