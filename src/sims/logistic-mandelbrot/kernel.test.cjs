const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const test = require("node:test");

const {
  LogisticMandelbrotKernel,
  selfTest,
} = require("../../../.test-build/sims/logistic-mandelbrot/kernel.js");
const model = require("../../../.test-build/sims/logistic-mandelbrot/model.js");
const surface = require("../../app/orbitSurface.ts");
const curves = require("../../app/orbitSurfaceCurves.ts");
const components = require("../../app/orbitSurfaceComponents.ts");
// orbitPacking.ts declares a parameter property, which type stripping cannot
// run; the app modules required here as TypeScript get the tsc build of it
// that the other packing tests use. Sources written for the tsc build import
// their siblings as .js, which under type stripping means the .ts beside it.
const { existsSync } = require("node:fs");
const { pathToFileURL, fileURLToPath } = require("node:url");
const compiledPacking = pathToFileURL(
  require("node:path").join(__dirname, "../../../.test-build/app/orbitPacking.js"),
).href;
require("node:module").registerHooks({
  resolve(specifier, context, nextResolve) {
    const parent = context.parentURL ?? "";
    if (specifier === "./orbitPacking.ts" && parent.includes("/src/app/")) {
      return { url: compiledPacking, shortCircuit: true };
    }
    if (specifier.startsWith(".") && specifier.endsWith(".js") && parent.includes("/src/")) {
      const emitted = new URL(specifier, parent);
      const source = new URL(specifier.replace(/\.js$/, ".ts"), parent);
      if (!existsSync(fileURLToPath(emitted)) && existsSync(fileURLToPath(source))) {
        return { url: source.href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
});
const bulbs = require("../../app/orbitBulbs.ts");
const hybridDetail = require("../../app/orbitHybridDetail.ts");
const orbit3d = require("../../app/orbit3d.ts");
const orbitSheets = require("../../app/orbitSheets.ts");
const paced = require("../../../.test-build/app/pacedSteps.js");

// Logistic conjugacy: x <- r*x*(1 - x) maps to z <- z^2 + c under
// z = r/2 - r*x with c = (r/2)*(1 - r/2); inverting, r = 1 + sqrt(1 - 4c).
const cFromR = (r) => (r / 2) * (1 - r / 2);
const zFromX = (r, x) => r / 2 - r * x;

function sampleCell(cRe, cIm) {
  const out = new Float32Array(model.DEFAULT_SAMPLE_COUNT);
  const measure = { interior: Number.NaN };
  const period = model.sampleAttractorCell(
    cRe,
    cIm,
    model.DEFAULT_WARMUP_ITERATIONS,
    model.DEFAULT_SAMPLE_COUNT,
    out,
    0,
    measure,
  );
  return { period, out, interior: measure.interior };
}

function defaultsFromSchema(kernel) {
  return Object.fromEntries(
    kernel.paramSchema.map((descriptor) => [
      descriptor.key,
      descriptor.default,
    ]),
  );
}

function runKernel(params = {}, width = 30, height = 20, steps = 8) {
  const kernel = new LogisticMandelbrotKernel();
  kernel.init(width, height, params);

  for (let index = 0; index < steps; index += 1) {
    kernel.step(1 / 60);
  }

  return kernel;
}

function surfaceCells({
  width = 2,
  height = 2,
  sampleCount = 1,
  samples = [0, 0, 0, 0],
  periods = [1, 1, 1, 1],
  escaped = [0, 0, 0, 0],
} = {}) {
  const count = width * height;
  return {
    width,
    height,
    sampleCount,
    samples: new Float32Array(samples),
    periods: new Int16Array(periods),
    interiors: Float32Array.from({ length: count }, (_value, index) => index / 10),
    boundaries: Float32Array.from({ length: count }, (_value, index) => index / 20),
    escaped: new Uint8Array(escaped),
  };
}

function assertMeshSound(mesh) {
  for (const attribute of [
    mesh.positions,
    mesh.normals,
    mesh.periods,
    mesh.interiors,
    mesh.boundaries,
    mesh.ranks,
    mesh.edgeFades,
    mesh.dissolves,
  ]) {
    assert.ok(attribute.every(Number.isFinite));
  }
  const vertexCount = mesh.positions.length / 3;
  assert.equal(mesh.normals.length, vertexCount * 3);
  assert.equal(mesh.periods.length, vertexCount);
  assert.equal(mesh.interiors.length, vertexCount);
  assert.equal(mesh.boundaries.length, vertexCount);
  assert.equal(mesh.ranks.length, vertexCount);
  assert.equal(mesh.edgeFades.length, vertexCount);
  assert.equal(mesh.dissolves.length, vertexCount);
  assert.ok(mesh.edgeFades.every((fade) => fade >= 0 && fade <= 1));
  assert.ok(mesh.dissolves.every((fade) => fade >= 0 && fade <= 1));
  assert.ok(mesh.indices.every((index) => index >= 0 && index < vertexCount));
  for (let vertex = 0; vertex < vertexCount; vertex += 1) {
    const offset = vertex * 3;
    const length = Math.hypot(
      mesh.normals[offset],
      mesh.normals[offset + 1],
      mesh.normals[offset + 2],
    );
    assert.ok(Math.abs(length - 1) < 1e-6);
  }
}

// Every triangle has area and the builder's winding in the grid plane, every
// edge is shared by at most two triangles in opposite directions, and no
// vertex of a sheet lies inside an edge only one triangle uses (a T-junction).
function assertMeshTopology(mesh) {
  const positions = mesh.positions;
  const sheet = (vertex) => `${mesh.periods[vertex]}|${mesh.ranks[vertex]}`;
  const edges = new Map();
  for (let offset = 0; offset < mesh.indices.length; offset += 3) {
    const corners = [0, 1, 2].map((corner) => mesh.indices[offset + corner]);
    const [a, b, c] = corners.map((vertex) => [positions[vertex * 3], positions[vertex * 3 + 1]]);
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    assert.ok(area < -1e-9, `triangle ${offset / 3} has area ${area} in the grid plane`);
    for (let corner = 0; corner < 3; corner += 1) {
      const from = corners[corner];
      const to = corners[(corner + 1) % 3];
      const key = from < to ? `${from}:${to}` : `${to}:${from}`;
      const uses = edges.get(key) ?? [];
      uses.push(from < to ? 1 : -1);
      edges.set(key, uses);
    }
  }
  const vertexCount = positions.length / 3;
  for (const [key, uses] of edges) {
    assert.ok(uses.length <= 2, `edge ${key} used ${uses.length} times`);
    if (uses.length === 2) {
      assert.notEqual(uses[0], uses[1], `edge ${key} folds`);
      continue;
    }
    const [from, to] = key.split(":").map(Number);
    const dx = positions[to * 3] - positions[from * 3];
    const dy = positions[to * 3 + 1] - positions[from * 3 + 1];
    const lengthSquared = dx * dx + dy * dy;
    for (let vertex = 0; vertex < vertexCount; vertex += 1) {
      if (vertex === from || vertex === to || sheet(vertex) !== sheet(from)) continue;
      const wx = positions[vertex * 3] - positions[from * 3];
      const wy = positions[vertex * 3 + 1] - positions[from * 3 + 1];
      const along = (wx * dx + wy * dy) / lengthSquared;
      const across = Math.abs(wx * dy - wy * dx) / Math.sqrt(lengthSquared);
      assert.ok(
        !(along > 1e-9 && along < 1 - 1e-9 && across < 1e-9),
        `vertex ${vertex} lies inside open edge ${key}`,
      );
    }
  }
}

function analyticSurfaceCells(width, height, sampleCount, sampler) {
  const count = width * height;
  const samples = new Float32Array(count * sampleCount);
  const periods = new Int16Array(count);
  const interiors = new Float32Array(count);
  const boundaries = new Float32Array(count);
  const dissolves = new Float32Array(count).fill(1);
  const escaped = new Uint8Array(count);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const cell = y * width + x;
      const sampled = sampler(x, y);
      periods[cell] = sampled.period;
      interiors[cell] = sampled.interior;
      boundaries[cell] = sampled.boundary;
      dissolves[cell] = sampled.dissolve ?? 1;
      escaped[cell] = sampled.escaped ? 1 : 0;
      for (let rank = 0; rank < sampleCount; rank += 1) {
        samples[cell * sampleCount + rank] = sampled.samples[rank] ?? 0;
      }
    }
  }
  return {
    width,
    height,
    sampleCount,
    samples,
    periods,
    interiors,
    boundaries,
    dissolves,
    escaped,
  };
}

function assertAnalyticContour({ sampler, distanceToBoundary, expectedPeriods }) {
  const cells = analyticSurfaceCells(5, 5, 2, sampler);
  const build = () => surface.buildOrbitSurface(
    cells,
    surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP,
    { sampler },
  );
  const first = build();
  const second = build();
  for (const key of [
    "positions",
    "normals",
    "periods",
    "interiors",
    "boundaries",
    "ranks",
    "edgeFades",
    "dissolves",
    "indices",
  ]) {
    assert.deepEqual(Array.from(first[key]), Array.from(second[key]), key);
  }
  assertMeshSound(first);

  const transitionVertices = [];
  const unique = new Set();
  const incidence = new Uint16Array(first.positions.length / 3);
  for (const index of first.indices) incidence[index] += 1;
  for (let vertex = 0; vertex < first.positions.length / 3; vertex += 1) {
    const x = first.positions[vertex * 3];
    const y = first.positions[vertex * 3 + 1];
    if (Number.isInteger(x) && Number.isInteger(y)) continue;
    assert.ok(
      distanceToBoundary(x, y) <= 1 / 8 + 1e-6,
      `transition ${x},${y} should track the analytic boundary`,
    );
    const key = [
      x.toFixed(8),
      y.toFixed(8),
      first.periods[vertex],
      first.ranks[vertex],
    ].join(":");
    assert.ok(!unique.has(key), `duplicate contour vertex ${key}`);
    unique.add(key);
    transitionVertices.push(vertex);
  }
  assert.ok(transitionVertices.length > 0);
  assert.ok(
    transitionVertices.some((vertex) => incidence[vertex] >= 2),
    "adjacent trimmed triangles should reuse contour vertices",
  );
  assert.deepEqual(
    new Set(Array.from(first.periods).filter((period) => period > 0)),
    new Set(expectedPeriods),
  );
  return first;
}

test("cloud-band classification shares the sheet dissolve coverage", () => {
  assert.equal(surface.orbitSurfaceDissolveCoverage(0.5, 4), 0);
  assert.equal(surface.orbitSurfaceDissolveCoverage(2.5, 4), 0.5);
  assert.equal(surface.orbitSurfaceDissolveCoverage(4.5, 4), 1);
  assert.equal(surface.isOrbitSurfaceCloudBandSample(0, false, 4.49, 4), true);
  assert.equal(surface.isOrbitSurfaceCloudBandSample(0, false, 4.5, 4), false);
  assert.equal(surface.isOrbitSurfaceCloudBandSample(1, false, 1, 4), false);
  assert.equal(surface.isOrbitSurfaceCloudBandSample(0, true, 1, 4), false);
});

test("hybrid cloud refinement uses the cloud path's deterministic 3 by 3 lattice", () => {
  const offsets = surface.orbitSurfaceCloudRefinementOffsets(3);
  assert.equal(offsets.length, 8);
  assert.deepEqual(offsets, surface.orbitSurfaceCloudRefinementOffsets(3));
  assert.ok(offsets.every(({ x, y }) =>
    Math.abs(x) <= 1 / 3 + 1e-12 && Math.abs(y) <= 1 / 3 + 1e-12));
  assert.ok(offsets.every(({ x, y }) => x !== 0 || y !== 0));
});

test("exact component classification reaches periods the sample window cannot", () => {
  const classify = (re, im) =>
    components.classifyOrbitSurfaceComponent(re, im);
  const sampled = (re, im) => {
    const out = new Float32Array(8);
    return model.sampleAttractorCell(re, im, 1500, 8, out, 0, { interior: 1 });
  };

  // The sampler reaches period 8 now that its detection window is decoupled
  // from the eight-value plot window; the exact classifier agrees.
  assert.equal(sampled(-1.3815474, 0), 8);
  assert.equal(classify(-1.3815474, 0).period, 8);

  assert.equal(classify(-0.5, 0).period, 1);
  assert.equal(classify(-1, 0).period, 2);
  assert.equal(classify(-1.7548777, 0).period, 3);
  assert.equal(classify(-1.3107026, 0).period, 4);
  assert.equal(classify(-0.5043, 0.5629).period, 5);

  // Chaotic and escaping parameters stay cloud, which is what keeps sheet off
  // chaotic parameter space.
  assert.equal(classify(-1.8, 0).period, 0);
  assert.equal(classify(0.6, 0).period, 0);
  assert.equal(classify(0.6, 0).escaped, true);
  assert.equal(classify(-1.8, 0).escaped, false);

  // Above period 8 the module declines rather than guessing.
  assert.equal(classify(-1.3969, 0).period, 0);
});

test("component classification is bounded by the accepted multiplier margin", () => {
  const centre = components.classifyOrbitSurfaceComponent(-1, 0);
  assert.equal(centre.period, 2);
  assert.ok(centre.multiplier < 1e-9);
  assert.ok(Math.abs(centre.confidence - 1) < 1e-9);
  assert.ok(centre.residual <= 1e-12);

  // c = -0.749 sits just inside the cardioid, where the multiplier is close to
  // one and the classification is deliberately withheld.
  const nearCusp = components.classifyOrbitSurfaceComponent(-0.749, 0);
  assert.equal(nearCusp.period, 0);
  const permissive = components.classifyOrbitSurfaceComponent(-0.749, 0, {
    multiplierMargin: 0,
  });
  assert.equal(permissive.period, 1);
  assert.ok(permissive.multiplier > 1 - components.ORBIT_SURFACE_COMPONENT_MULTIPLIER_MARGIN);
  assert.ok(permissive.multiplier < 1);

  // Repeated calls are byte-for-byte identical.
  assert.deepEqual(
    components.classifyOrbitSurfaceComponent(-1.3815474, 0),
    components.classifyOrbitSurfaceComponent(-1.3815474, 0),
  );
});

test("classified cycles fill the sample window with an exact repeating orbit", () => {
  const classification = components.classifyOrbitSurfaceComponent(-1.3815474, 0);
  const window = new Float32Array(8);
  assert.equal(
    components.writeOrbitSurfaceCycleSamples(classification, -1.3815474, 0, window, 0, 8),
    true,
  );
  // The window holds one full cycle and no lag pair, so the empirical estimator
  // still reports nothing; the classified label is what carries period 8.
  assert.equal(model.estimatePeriod(window, 0, 8), 0);
  assert.equal(new Set(window).size, 8);
  assert.equal(surface.orbitSurfaceSamplePeriod({
    samples: window,
    period: classification.period,
    interior: classification.multiplier,
    boundary: 0,
    escaped: false,
  }, 8), 8);

  // A period wider than the window is refused rather than truncated.
  const short = new Float32Array(4);
  assert.equal(
    components.writeOrbitSurfaceCycleSamples(classification, -1.3815474, 0, short, 0, 4),
    false,
  );

  const periodTwo = components.classifyOrbitSurfaceComponent(-1, 0);
  const pair = new Float32Array(8);
  components.writeOrbitSurfaceCycleSamples(periodTwo, -1, 0, pair, 0, 8);
  for (let index = 0; index + 2 < 8; index += 1) {
    assert.equal(pair[index], pair[index + 2]);
  }
});

test("component catalogue groups classified cells into per-component seeds", () => {
  // Two period-2 regions and one period-4 region on a four by two grid.
  const periods = Int16Array.from([2, 2, 0, 4, 2, 0, 0, 4]);
  const seedAt = (cell) => ({
    period: periods[cell],
    c: { re: cell, im: 0 },
    cycle: { re: -cell, im: 0 },
    multiplier: cell === 4 ? 0.1 : 0.9,
  });
  const regions = components.buildOrbitSurfaceComponentCatalogue(periods, 4, 2, seedAt);

  assert.deepEqual(
    regions.map((region) => [region.period, region.cellCount, region.firstCell]),
    [[2, 3, 0], [4, 2, 3]],
  );
  // The representative is the best-conditioned interior point in the region.
  assert.equal(regions[0].seed.c.re, 4);
  assert.equal(regions[0].seed.multiplier, 0.1);

  // A component seed carries exactly the fields the boundary corrector takes.
  const seed = regions[0].seed;
  assert.equal(typeof seed.period, "number");
  assert.equal(typeof seed.c.re, "number");
  assert.equal(typeof seed.cycle.im, "number");
});

test("analytic primary boundaries recover the known cardioid and period-2 extrema", () => {
  const periodOne = curves.tracePrimaryOrbitSurfaceBoundary(1, 1e-4);
  const periodTwo = curves.tracePrimaryOrbitSurfaceBoundary(2, 1e-4);
  const nearest = (curve, re, im) => Math.min(...curve.points.map((point) =>
    Math.hypot(point.c.re - re, point.c.im - im)));

  assert.ok(nearest(periodOne, 0.25, 0) < 1e-12);
  assert.ok(nearest(periodOne, -0.75, 0) < 1e-12);
  assert.ok(nearest(periodTwo, -0.75, 0) < 1e-12);
  assert.ok(nearest(periodTwo, -1.25, 0) < 1e-12);
  assert.ok(periodOne.maxChordError <= 1e-4);
  assert.ok(periodTwo.maxChordError <= 1e-4);
  assert.equal(periodOne.closed, true);
  assert.equal(periodTwo.closed, true);
});

test("cycle-multiplier corrector recovers a known period-1 boundary point", () => {
  const corrected = curves.correctOrbitSurfaceBoundaryPoint(
    1,
    Math.PI / 2,
    { re: 0.1, im: 0.45 },
    { re: 0.2, im: 0.45 },
  );
  assert.ok(Math.abs(corrected.cycle.re) < 1e-11);
  assert.ok(Math.abs(corrected.cycle.im - 0.5) < 1e-11);
  assert.ok(Math.abs(corrected.c.re - 0.25) < 1e-11);
  assert.ok(Math.abs(corrected.c.im - 0.5) < 1e-11);
  assert.ok(corrected.residual <= 1e-12);
});

test("cycle-multiplier corrector recovers the real period-3 component root", () => {
  const corrected = curves.correctOrbitSurfaceBoundaryPoint(
    3,
    0,
    { re: -1.74698, im: 0 },
    { re: -1.75, im: 0 },
    1e-11,
    40,
  );
  assert.ok(Math.abs(corrected.c.re + 1.75) < 1e-11);
  assert.ok(Math.abs(corrected.c.im) < 1e-11);
  assert.ok(Math.abs(corrected.cycle.re + 1.7469796037174672) < 1e-11);
  assert.ok(Math.abs(corrected.cycle.im) < 1e-11);
  assert.ok(corrected.residual <= 1e-11);
});

test("predictor-corrector tracing is deterministic and adapts to curvature", () => {
  const seed = {
    angle: 0,
    c: { re: 0.25, im: 0 },
    cycle: { re: 0.5, im: 0 },
  };
  const loose = curves.traceOrbitSurfaceBoundary(1, seed, {
    maxChordError: 2e-3,
  });
  const tight = curves.traceOrbitSurfaceBoundary(1, seed, {
    maxChordError: 2e-4,
  });
  const repeated = curves.traceOrbitSurfaceBoundary(1, seed, {
    maxChordError: 2e-4,
  });

  assert.ok(loose.points.length > 8);
  assert.ok(tight.points.length > loose.points.length);
  assert.ok(loose.maxChordError <= 2e-3);
  assert.ok(tight.maxChordError <= 2e-4);
  assert.equal(tight.closed, true);
  assert.deepEqual(tight, repeated);
  assert.ok(tight.points.every((point) => point.residual <= 1e-12));
});

test("component catalogue tracing reports covered and fallback components", () => {
  const regions = [
    {
      period: 1,
      cellCount: 8,
      firstCell: 3,
      seed: {
        period: 1,
        c: { re: 0, im: 0 },
        cycle: { re: 0, im: 0 },
        multiplier: 0,
        multiplierAngle: 0,
      },
    },
    {
      period: 4,
      cellCount: 1,
      firstCell: 9,
      seed: {
        period: 4,
        c: { re: 20, im: 20 },
        cycle: { re: 20, im: 20 },
        multiplier: 0.5,
        multiplierAngle: 0,
      },
    },
  ];
  const result = curves.traceOrbitSurfaceComponentCatalogue(regions, 1e-4);
  assert.deepEqual(
    result.traced.map(({ componentId, period }) => [componentId, period]),
    [["period-1-cell-3", 1]],
  );
  assert.deepEqual(
    result.fallback.map(({ componentId, period }) => [componentId, period]),
    [["period-4-cell-9", 4]],
  );
  assert.deepEqual(
    curves.traceOrbitSurfaceComponentCatalogue(regions, 1e-4),
    result,
  );
});

test("analytic curve geometry supplies membership, distance, and exact crossings", () => {
  const points = Array.from({ length: 65 }, (_value, index) => {
    const angle = index / 64 * Math.PI * 2;
    return { x: 4 + Math.cos(angle) * 2, y: 4 + Math.sin(angle) * 2 };
  });
  const curve = { componentId: "circle", period: 2, points };
  assert.equal(surface.orbitSurfaceCurveContains(curve, 4, 4), true);
  assert.equal(surface.orbitSurfaceCurveContains(curve, 0, 0), false);
  const proximity = surface.nearestOrbitSurfaceBoundary([curve], 4, 4);
  assert.ok(Math.abs(proximity.distance - 2 * Math.cos(Math.PI / 64)) < 1e-12);
  assert.equal(proximity.inside, true);
  const crossing = surface.locateOrbitSurfaceCurveTransition(
    { x: 4, y: 4 },
    { x: 7, y: 4 },
    2,
    [curve],
  );
  assert.equal(crossing.componentId, "circle");
  assert.ok(Math.abs(crossing.x - 6) < 1e-12);
  assert.ok(Math.abs(crossing.y - 4) < 1e-12);
  assert.equal(surface.orbitSurfaceCurveIntersectsRect([curve], 5, 3, 7, 5), true);
  assert.equal(surface.orbitSurfaceCurveIntersectsRect([curve], 0, 0, 1, 1), false);
});

test("curve-trimmed mesh vertices land on the curve and dissolve at true zero distance", () => {
  const width = 9;
  const height = 9;
  const points = Array.from({ length: 129 }, (_value, index) => {
    const angle = index / 128 * Math.PI * 2;
    return { x: 4 + Math.cos(angle) * 2.5, y: 4 + Math.sin(angle) * 2.5 };
  });
  const boundaryCurves = [{ componentId: "period-1-circle", period: 1, points }];
  const sampler = (x, y) => {
    const distance = Math.hypot(x - 4, y - 4);
    const inside = distance <= 2.5;
    return {
      samples: new Float32Array([0.1 + x * 0.002]),
      period: inside ? 1 : 0,
      interior: 0.4,
      boundary: 0.2,
      dissolve: inside
        ? surface.orbitSurfaceDissolveCoverage(2.5 - distance, 8)
        : 0,
      escaped: false,
    };
  };
  const preparedSamples = new Map();
  const preparingSampler = (x, y) => {
    const sample = sampler(x, y);
    preparedSamples.set(`${x},${y}`, sample);
    return sample;
  };
  const preparedSampler = (x, y) => {
    const sample = preparedSamples.get(`${x},${y}`);
    if (!sample) throw new Error(`sample was not prepared at ${x},${y}`);
    return sample;
  };
  const cells = analyticSurfaceCells(width, height, 1, sampler);
  const refinedCells = [];
  for (let y = 0; y + 1 < height; y += 1) {
    for (let x = 0; x + 1 < width; x += 1) {
      if (!surface.orbitSurfaceCurveIntersectsRect(
        boundaryCurves,
        x,
        y,
        x + 1,
        y + 1,
      )) {
        continue;
      }
      const plan = surface.planOrbitSurfaceCellRefinement(
        x,
        y,
        preparingSampler,
        1,
        (gridX, gridY) => ({ x: gridX * 8, y: gridY * 8 }),
        0.25,
        5,
        4096 - refinedCells.length,
        boundaryCurves,
      );
      refinedCells.push(...plan.cells);
    }
  }
  const mesh = surface.buildOrbitSurface(
    cells,
    surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP,
    { sampler: preparedSampler, refinedCells, boundaryCurves },
  );
  let trimmedVertices = 0;
  for (let vertex = 0; vertex < mesh.positions.length / 3; vertex += 1) {
    const x = mesh.positions[vertex * 3];
    const y = mesh.positions[vertex * 3 + 1];
    const nearest = surface.nearestOrbitSurfaceBoundary(boundaryCurves, x, y, 1);
    if (!nearest || nearest.distance > 1e-5) continue;
    assert.equal(mesh.dissolves[vertex], 0);
    trimmedVertices += 1;
  }
  assert.ok(trimmedVertices > 16);
  assertMeshSound(mesh);
});

test("an under-covering traced curve never bites the sampled silhouette", () => {
  // A sparse or partial trace can close an arc with one long chord. The
  // sampled orbit is the membership authority, so the built mesh must still
  // span the full sampled disc rather than being cut back to the chord.
  const width = 33;
  const height = 33;
  const centre = 16;
  const radius = 10;
  const sampler = (x, y) => {
    const inside = Math.hypot(x - centre, y - centre) <= radius;
    return {
      samples: new Float32Array([inside ? 0.1 + x * 0.002 : 0]),
      period: inside ? 1 : 0,
      interior: 0.4,
      boundary: 0.2,
      dissolve: inside ? 1 : 0,
      escaped: false,
    };
  };
  // A circle whose upper-left quadrant is replaced by a straight chord, so
  // the polygon under-covers the sampled disc in exactly that quadrant.
  const points = [];
  for (let index = 0; index <= 96; index += 1) {
    const angle = (Math.PI / 2) + (index / 96) * ((Math.PI * 2) * 0.75);
    points.push({
      x: centre + Math.cos(angle) * radius,
      y: centre + Math.sin(angle) * radius,
    });
  }
  points.push(points[0]);
  const boundaryCurves = [{ componentId: "under-cover", period: 1, points }];
  const cells = analyticSurfaceCells(width, height, 1, sampler);
  const cache = new Map();
  const totalSampler = (x, y) => {
    const key = `${x},${y}`;
    const cached = cache.get(key);
    if (cached) return cached;
    const sample = sampler(x, y);
    cache.set(key, sample);
    return sample;
  };
  const mesh = surface.buildOrbitSurface(
    cells,
    surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP,
    { sampler: totalSampler, boundaryCurves },
  );
  assert.ok(mesh.indices.length > 0);
  // Max radial extent of mesh vertices in the missing quadrant: the chord
  // sits at radius * cos(45 deg) = 7.07, the sampled disc reaches 10.
  let quadrantExtent = 0;
  for (let vertex = 0; vertex < mesh.positions.length / 3; vertex += 1) {
    const x = mesh.positions[vertex * 3];
    const y = mesh.positions[vertex * 3 + 1];
    if (x <= centre && y <= centre) {
      quadrantExtent = Math.max(
        quadrantExtent,
        Math.hypot(x - centre, y - centre),
      );
    }
  }
  assert.ok(
    quadrantExtent >= radius - 1.5,
    `sampled silhouette was bitten back to ${quadrantExtent} cells`,
  );
  assertMeshSound(mesh);
});

test("metadata matches the renderer contract", () => {
  const kernel = new LogisticMandelbrotKernel();

  assert.equal(kernel.name, "Logistic Mandelbrot");
  assert.equal(kernel.channelCount, 2);
  assert.deepEqual(kernel.channelLabels, [
    "Attractor density",
    "Estimated period",
  ]);
  assert.deepEqual(kernel.channelRanges, [
    [0, 1],
    [0, model.MAX_DETECTABLE_PERIOD],
  ]);

  assert.deepEqual(
    kernel.paramSchema.map((descriptor) => descriptor.key),
    [
      "geometryMode",
      "surfaceOpacity",
      "colourMode",
      "exposure",
      "edgeGlow",
      "tailRefinement",
      "boundaryDetail",
      "pointDensity",
      "zoomGrowth",
      "autoRotate",
      "continuousSpin",
      "realAxisSweep",
      "sweepSpeed",
      "cycleSpeed",
      "cycleBands",
      "cascadeReveal",
      "cascadeDuration",
      "warmupIterations",
      "sampleCount",
      "plottedIterations",
      "realSliceOnly",
      "modelSource",
    ],
  );

  for (const descriptor of kernel.paramSchema) {
    if (descriptor.type === "boolean") {
      assert.equal(typeof descriptor.default, "boolean");
      continue;
    }
    if (descriptor.type === "enum") {
      assert.equal(typeof descriptor.default, "string");
      assert.ok(descriptor.options.includes(descriptor.default));
      continue;
    }
    assert.equal(descriptor.type, "number");
    assert.equal(typeof descriptor.default, "number");
    assert.ok(descriptor.min <= descriptor.default);
    assert.ok(descriptor.default <= descriptor.max);
  }

  const colourMode = kernel.paramSchema.find((d) => d.key === "colourMode");
  assert.equal(colourMode?.default, "inside-out");
  assert.deepEqual(colourMode?.options, ["period", "inside-out", "mono", "cycle"]);
  const exposure = kernel.paramSchema.find((d) => d.key === "exposure");
  assert.equal(exposure?.default, 1.3);
  const cycleBands = kernel.paramSchema.find((d) => d.key === "cycleBands");
  assert.equal(cycleBands?.default, 4);
  const edgeGlow = kernel.paramSchema.find((d) => d.key === "edgeGlow");
  assert.equal(edgeGlow?.default, 0);

  const geometryMode = kernel.paramSchema.find((d) => d.key === "geometryMode");
  assert.deepEqual(geometryMode?.options, ["cloud", "hybrid"]);
  assert.equal(geometryMode?.default, "hybrid");

  const surfaceOpacity = kernel.paramSchema.find((d) => d.key === "surfaceOpacity");
  assert.deepEqual(
    [
      surfaceOpacity?.default,
      surfaceOpacity?.min,
      surfaceOpacity?.max,
      surfaceOpacity?.step,
    ],
    [0.4, 0.1, 1, 0.05],
  );

  const cycleSpeed = kernel.paramSchema.find((d) => d.key === "cycleSpeed");
  assert.equal(cycleSpeed?.default, 0.1);
  assert.equal(cycleSpeed?.min, 0);
  assert.equal(cycleSpeed?.max, 5);
  assert.equal(cycleSpeed?.step, 0.001);

  const continuousSpin = kernel.paramSchema.find(
    (d) => d.key === "continuousSpin",
  );
  assert.equal(continuousSpin?.type, "boolean");
  assert.equal(continuousSpin?.default, true);

  const boundaryDetail = kernel.paramSchema.find((d) => d.key === "boundaryDetail");
  assert.equal(boundaryDetail?.default, 1);
  assert.equal(boundaryDetail?.min, 0);
  assert.equal(boundaryDetail?.max, 1);

  const warmup = kernel.paramSchema.find((d) => d.key === "warmupIterations");
  assert.equal(warmup?.default, 1500);
  const samples = kernel.paramSchema.find((d) => d.key === "sampleCount");
  assert.equal(samples?.default, 8);
  const plotted = kernel.paramSchema.find((d) => d.key === "plottedIterations");
  assert.equal(plotted?.default, 96);
  assert.equal(plotted?.min, 1);
});

test("surface builder emits a deterministic finite period-1 sheet", () => {
  const cells = surfaceCells({ samples: [0.12, 0.12, 0.12, 0.12] });
  const first = surface.buildOrbitSurface(cells);
  const second = surface.buildOrbitSurface(cells);

  for (const key of [
    "positions",
    "normals",
    "periods",
    "interiors",
    "boundaries",
    "ranks",
    "edgeFades",
    "dissolves",
    "indices",
  ]) {
    assert.deepEqual(Array.from(first[key]), Array.from(second[key]));
  }
  assert.equal(first.positions.length / 3, 4);
  assert.equal(first.indices.length, 2 * 3);
  assert.deepEqual(Array.from(first.periods), [1, 1, 1, 1]);
  assert.deepEqual(Array.from(first.ranks), [0, 0, 0, 0]);
  assert.deepEqual(Array.from(first.normals), [
    0, 0, 1,
    0, 0, 1,
    0, 0, 1,
    0, 0, 1,
  ]);
  assertMeshSound(first);
});

test("uniform period-1 contour input is identical to the pre-contour builder", () => {
  const cells = surfaceCells({ samples: [0.12, 0.12, 0.12, 0.12] });
  const legacy = surface.buildOrbitSurface(cells);
  const sampler = () => ({
    samples: new Float32Array([0.12]),
    period: 1,
    interior: 0.5,
    boundary: 0.25,
    escaped: false,
  });
  const contoured = surface.buildOrbitSurface(
    cells,
    surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP,
    { sampler },
  );
  for (const key of [
    "positions",
    "normals",
    "periods",
    "interiors",
    "boundaries",
    "ranks",
    "edgeFades",
    "dissolves",
    "indices",
  ]) {
    assert.deepEqual(Array.from(contoured[key]), Array.from(legacy[key]), key);
  }
});

test("surface diagnostics default off and accept only the two analysis modes", () => {
  assert.equal(surface.orbitSurfaceDiagnosticMode(undefined), "off");
  assert.equal(surface.orbitSurfaceDiagnosticMode("off"), "off");
  assert.equal(surface.orbitSurfaceDiagnosticMode("flat"), "flat");
  assert.equal(surface.orbitSurfaceDiagnosticMode("normals"), "normals");
  assert.equal(surface.orbitSurfaceDiagnosticMode("lighting"), "off");
});

test("diagnostics-off hybrid geometry matches the regularised byte snapshot", () => {
  const width = 4;
  const height = 4;
  const sampleCount = 2;
  const sampler = (x, y) => {
    const side = x + 0.37 * y - 2.15;
    if (side <= 0) {
      return {
        samples: new Float32Array([0.08 + x * 0.01, 0.08 + x * 0.01]),
        period: 1,
        interior: 0.25,
        boundary: Math.min(1, Math.abs(side)),
        escaped: false,
      };
    }
    return {
      samples: new Float32Array([-0.22 + y * 0.005, 0.22 + y * 0.005]),
      period: 2,
      interior: 0.55,
      boundary: Math.min(1, Math.abs(side)),
      escaped: false,
    };
  };
  const cells = analyticSurfaceCells(width, height, sampleCount, sampler);
  const mesh = surface.buildOrbitSurface(
    cells,
    surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP,
    {
      sampler,
      refinedCells: [
        { x: 1, y: 0, depth: 2 },
        { x: 1, y: 1, depth: 2 },
        { x: 0, y: 2, depth: 2 },
        { x: 1, y: 2, depth: 2 },
      ],
    },
  );
  const digest = crypto.createHash("sha256");
  for (const key of [
    "positions",
    "normals",
    "periods",
    "interiors",
    "boundaries",
    "ranks",
    "edgeFades",
    "dissolves",
    "indices",
  ]) {
    const attribute = mesh[key];
    digest.update(key);
    digest.update(
      Buffer.from(attribute.buffer, attribute.byteOffset, attribute.byteLength),
    );
  }
  assert.equal(mesh.positions.length / 3, 195);
  assert.equal(mesh.indices.length / 3, 283);
  assert.equal(
    digest.digest("hex"),
    "f43e79497b0a323d7d031daad094c4a805c923b0b16f238bfd0a7dbc58fb5a73",
  );
});

test("a coarser neighbour takes a depth-two refined quad's side points at their exact heights", () => {
  const cells = surfaceCells({
    width: 3,
    height: 2,
    samples: [0, 0, 0, 0.3, 0.3, 0.3],
    periods: [1, 1, 1, 1, 1, 1],
    escaped: [0, 0, 0, 0, 0, 0],
  });
  const sampler = (x, y) => ({
    samples: new Float32Array([0.3 * y * y + x * 0.01]),
    period: 1,
    interior: 0.4,
    boundary: 0.2,
    escaped: false,
  });
  const mesh = surface.buildOrbitSurface(
    cells,
    surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP,
    { sampler, refinedCells: [{ x: 0, y: 0, depth: 2 }] },
  );

  for (const y of [0.25, 0.5, 0.75]) {
    const vertex = Array.from(
      { length: mesh.positions.length / 3 },
      (_value, index) => index,
    ).find((index) =>
      Math.abs(mesh.positions[index * 3] - 1) < 1e-8 &&
      Math.abs(mesh.positions[index * 3 + 1] - y) < 1e-8);
    assert.notEqual(vertex, undefined);
    assert.ok(Math.abs(mesh.positions[vertex * 3 + 2] - (0.3 * y * y + 0.01)) < 1e-6);
    let usedByCoarseNeighbour = false;
    for (let offset = 0; offset < mesh.indices.length; offset += 3) {
      const corners = [0, 1, 2].map((corner) => mesh.indices[offset + corner]);
      if (
        corners.includes(vertex) &&
        corners.some((corner) => mesh.positions[corner * 3] > 1 + 1e-8)
      ) {
        usedByCoarseNeighbour = true;
      }
    }
    assert.ok(usedByCoarseNeighbour, `side point at y ${y} is shared across the side`);
  }
  assertMeshSound(mesh);
  assertMeshTopology(mesh);
});

test("an unlocated seam beside a refined quad stands no wall up from its side points", () => {
  const sampler = (x, y) => x >= 1.9
    ? {
        samples: new Float32Array([-0.2, 0.2]),
        period: 2,
        interior: 0.4,
        boundary: 0.2,
        escaped: false,
      }
    : {
        samples: new Float32Array([0.1 + y * 0.3, 0]),
        period: 1,
        interior: 0.4,
        boundary: 0.2,
        escaped: false,
      };
  const cells = analyticSurfaceCells(3, 2, 2, sampler);
  const mesh = surface.buildOrbitSurface(
    cells,
    surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP,
    { sampler, seam: () => null, refinedCells: [{ x: 0, y: 0, depth: 2 }] },
  );
  assert.ok(mesh.indices.length > 0);
  assertMeshSound(mesh);
  assertMeshTopology(mesh);
});

test("surface builder gives an isolated vertex an up-facing normal", () => {
  const mesh = surface.buildOrbitSurface(surfaceCells({
    width: 1,
    height: 1,
    samples: [0.25],
    periods: [1],
    escaped: [0],
  }));

  assert.equal(mesh.indices.length, 0);
  assert.deepEqual(Array.from(mesh.normals), [0, 0, 1]);
  assertMeshSound(mesh);
});

test("surface builder feathers exposed topology without dimming the interior", () => {
  const width = 7;
  const height = 7;
  const count = width * height;
  const mesh = surface.buildOrbitSurface(surfaceCells({
    width,
    height,
    samples: Array.from({ length: count }, () => 0),
    periods: Array.from({ length: count }, () => 1),
    escaped: Array.from({ length: count }, () => 0),
  }));

  assert.ok(mesh.edgeFades[0] < mesh.edgeFades[width + 1]);
  assert.ok(mesh.edgeFades[width + 1] < mesh.edgeFades[3 * width + 3]);
  assert.equal(mesh.edgeFades[3 * width + 3], 1);
  assertMeshSound(mesh);
});

test("surface builder sorts phase-shifted period-2 samples into equal-rank sheets", () => {
  const mesh = surface.buildOrbitSurface(
    surfaceCells({
      sampleCount: 2,
      samples: [0.2, -0.2, -0.18, 0.18, 0.16, -0.16, -0.14, 0.14],
      periods: [2, 2, 2, 2],
    }),
  );

  assert.equal(mesh.positions.length / 3, 8);
  assert.equal(mesh.indices.length, 2 * 2 * 3);
  for (let cell = 0; cell < 4; cell += 1) {
    const low = mesh.positions[(cell * 2) * 3 + 2];
    const high = mesh.positions[(cell * 2 + 1) * 3 + 2];
    assert.ok(low < high);
    assert.deepEqual(Array.from(mesh.ranks.subarray(cell * 2, cell * 2 + 2)), [0, 1]);
  }
  for (let triangle = 0; triangle < mesh.indices.length; triangle += 3) {
    const ranks = Array.from(mesh.indices.subarray(triangle, triangle + 3), (index) =>
      mesh.ranks[index]);
    assert.equal(new Set(ranks).size, 1);
  }
  assertMeshSound(mesh);
});

test("surface triangles reject each invalid corner independently", () => {
  const cases = [
    {
      name: "escaped",
      cells: surfaceCells({ escaped: [1, 0, 0, 0] }),
    },
    {
      name: "period zero",
      cells: surfaceCells({ periods: [0, 1, 1, 1] }),
    },
    {
      name: "under-sampled period",
      cells: surfaceCells({
        sampleCount: 2,
        samples: [0, 0, 0, 0, 0, 0, 0, 0],
        periods: [3, 1, 1, 1],
      }),
    },
    {
      name: "mixed period",
      cells: surfaceCells({
        sampleCount: 2,
        samples: [0, 0.1, 0, 0, 0, 0, 0, 0],
        periods: [2, 1, 1, 1],
      }),
    },
    {
      name: "excessive height jump",
      cells: surfaceCells({
        samples: [surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP + 0.01, 0, 0, 0],
      }),
    },
  ];

  for (const fixture of cases) {
    const mesh = surface.buildOrbitSurface(fixture.cells);
    assert.equal(mesh.indices.length, 3, fixture.name);
    assertMeshSound(mesh);
  }
});

test("surface contour follows an oblique period-1 to period-2 split", () => {
  const signedDistance = (x, y) => x + 0.37 * y - 2.45;
  const sampler = (x, y) => {
    const side = signedDistance(x, y);
    if (side <= 0) {
      return {
        samples: new Float32Array([0.08 + x * 0.01, 0.08 + x * 0.01]),
        period: 1,
        interior: 0.25,
        boundary: Math.min(1, Math.abs(side)),
        escaped: false,
      };
    }
    return {
      samples: new Float32Array([-0.22 + y * 0.005, 0.22 + y * 0.005]),
      period: 2,
      interior: 0.55,
      boundary: Math.min(1, Math.abs(side)),
      escaped: false,
    };
  };
  const mesh = assertAnalyticContour({
    sampler,
    distanceToBoundary: (x, y) =>
      Math.abs(signedDistance(x, y)) / Math.hypot(1, 0.37),
    expectedPeriods: [1, 2],
  });
  const transitionVertices = [];
  for (let vertex = 0; vertex < mesh.positions.length / 3; vertex += 1) {
    const x = mesh.positions[vertex * 3];
    const y = mesh.positions[vertex * 3 + 1];
    if (Number.isInteger(x) && Number.isInteger(y)) continue;
    transitionVertices.push(vertex);
  }
  assert.ok(transitionVertices.length > 0);
  const incidence = new Uint16Array(mesh.positions.length / 3);
  for (const vertex of mesh.indices) incidence[vertex] += 1;
  assert.ok(transitionVertices
    .filter((vertex) => incidence[vertex] > 0)
    .every((vertex) => mesh.edgeFades[vertex] === 1));
});

test("surface contour follows an oblique period-1 to escaped split", () => {
  const signedDistance = (x, y) => x - 0.28 * y - 1.65;
  const sampler = (x, y) => {
    const side = signedDistance(x, y);
    if (side <= 0) {
      return {
        samples: new Float32Array([0.14 + y * 0.008, 0.14 + y * 0.008]),
        period: 1,
        interior: 0.35,
        boundary: Math.min(1, Math.abs(side)),
        escaped: false,
      };
    }
    return {
      samples: new Float32Array([0, 0]),
      period: 0,
      interior: 1,
      boundary: 0,
      escaped: true,
    };
  };
  assertAnalyticContour({
    sampler,
    distanceToBoundary: (x, y) =>
      Math.abs(signedDistance(x, y)) / Math.hypot(1, 0.28),
    expectedPeriods: [1],
  });
});

test("chaos contour tessellation is direct, crack-free, smoothed, and deterministic", () => {
  const signedDistance = (x, y) => x + 0.31 * y - 2.65;
  const sampler = (x, y) => {
    const side = signedDistance(x, y);
    if (side <= 0) {
      return {
        samples: new Float32Array([0.04 + x * x * 0.012 + y * 0.009]),
        period: 1,
        interior: 0.3,
        boundary: Math.min(1, Math.abs(side)),
        dissolve: Math.min(1, Math.max(0, -side / 2.5)),
        escaped: false,
      };
    }
    return {
      samples: new Float32Array([0]),
      period: 0,
      interior: 1,
      boundary: 0,
      dissolve: 0,
      escaped: false,
    };
  };
  const cells = analyticSurfaceCells(6, 6, 1, sampler);
  const build = () => surface.buildOrbitSurface(
    cells,
    surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP,
    { sampler },
  );
  const first = build();
  const second = build();
  for (const key of [
    "positions",
    "normals",
    "periods",
    "interiors",
    "boundaries",
    "ranks",
    "edgeFades",
    "dissolves",
    "indices",
  ]) {
    assert.deepEqual(Array.from(first[key]), Array.from(second[key]), key);
  }
  assertMeshSound(first);

  const transition = new Set();
  for (let vertex = 0; vertex < first.positions.length / 3; vertex += 1) {
    const x = first.positions[vertex * 3];
    const y = first.positions[vertex * 3 + 1];
    if (!Number.isInteger(x) || !Number.isInteger(y)) transition.add(vertex);
  }
  const edges = new Map();
  for (let offset = 0; offset < first.indices.length; offset += 3) {
    addEdge(first.indices[offset], first.indices[offset + 1]);
    addEdge(first.indices[offset + 1], first.indices[offset + 2]);
    addEdge(first.indices[offset + 2], first.indices[offset]);
  }
  const adjacency = new Map();
  let directContourEdges = 0;
  for (const edge of edges.values()) {
    if (edge.count !== 1 || !transition.has(edge.first) || !transition.has(edge.second)) {
      continue;
    }
    directContourEdges += 1;
    addNeighbour(edge.first, edge.second);
    addNeighbour(edge.second, edge.first);
  }
  assert.ok(directContourEdges > 2, "trimmed halves should join transition points directly");
  assert.ok([...adjacency.values()].every((neighbours) => neighbours.length <= 2));

  let smoothedVertices = 0;
  for (const [vertex, neighbours] of adjacency) {
    if (neighbours.length !== 2) continue;
    const x = first.positions[vertex * 3];
    const y = first.positions[vertex * 3 + 1];
    const raw = sampler(x, y).samples[0];
    const neighbourRaw = neighbours.map((neighbour) => sampler(
      first.positions[neighbour * 3],
      first.positions[neighbour * 3 + 1],
    ).samples[0]);
    const expected = raw * 0.5 + neighbourRaw[0] * 0.25 + neighbourRaw[1] * 0.25;
    assert.ok(Math.abs(first.positions[vertex * 3 + 2] - expected) < 1e-6);
    assert.equal(first.dissolves[vertex], 0);
    smoothedVertices += 1;
  }
  assert.ok(smoothedVertices > 0);
  assert.ok([...transition].some((vertex) => first.edgeFades[vertex] === 1));

  function addEdge(left, right) {
    const firstVertex = Math.min(left, right);
    const secondVertex = Math.max(left, right);
    const key = `${firstVertex}:${secondVertex}`;
    const edge = edges.get(key);
    if (edge) edge.count += 1;
    else edges.set(key, { first: firstVertex, second: secondVertex, count: 1 });
  }

  function addNeighbour(vertex, neighbour) {
    const neighbours = adjacency.get(vertex) ?? [];
    if (!neighbours.includes(neighbour)) neighbours.push(neighbour);
    adjacency.set(vertex, neighbours);
  }
});

test("projected contour refinement stops at the pixel budget without cracks", () => {
  const sampler = (x, y) => {
    const side = x + 0.18 * y * y - 2.7;
    return side <= 0
      ? {
          samples: new Float32Array([0.08 + x * 0.01]),
          period: 1,
          interior: 0.4,
          boundary: Math.min(1, Math.abs(side)),
          dissolve: Math.min(1, Math.max(0, -side / 2.5)),
          escaped: false,
        }
      : {
          samples: new Float32Array([0]),
          period: 0,
          interior: 1,
          boundary: 0,
          dissolve: 0,
          escaped: false,
        };
  };
  const cells = analyticSurfaceCells(5, 5, 1, sampler);
  const refinedCells = [];
  for (let y = 0; y < 4; y += 1) {
    for (let x = 0; x < 4; x += 1) {
      const periods = [sampler(x, y), sampler(x + 1, y), sampler(x, y + 1), sampler(x + 1, y + 1)]
        .map((sample) => sample.period);
      if (new Set(periods).size < 2) continue;
      const plan = surface.planOrbitSurfaceCellRefinement(
        x,
        y,
        sampler,
        1,
        (gridX, gridY) => ({ x: gridX * 11, y: gridY * 11 }),
        0.75,
        4,
        128 - refinedCells.length,
      );
      assert.ok(plan.maxErrorPx <= 0.75 + 1e-9);
      assert.equal(plan.budgetExhausted, false);
      refinedCells.push(...plan.cells);
    }
  }
  assert.ok(refinedCells.length > 0 && refinedCells.length <= 128);
  const first = surface.buildOrbitSurface(
    cells,
    surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP,
    { sampler, refinedCells },
  );
  const second = surface.buildOrbitSurface(
    cells,
    surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP,
    { sampler, refinedCells },
  );
  assert.deepEqual(Array.from(first.positions), Array.from(second.positions));
  assert.deepEqual(Array.from(first.indices), Array.from(second.indices));
  assertMeshSound(first);
});

test("c = 0 is the r = 2 logistic fixed point mapped to z = 0 (period 1)", () => {
  const r = 2;
  assert.equal(cFromR(r), 0);

  // Logistic fixed point x* = 1 - 1/r maps to z = 0.
  const zFixed = zFromX(r, 1 - 1 / r);
  assert.equal(zFixed, 0);

  const { period, out } = sampleCell(0, 0);
  assert.equal(period, 1);
  for (const value of out) {
    assert.ok(Math.abs(value - zFixed) < 1e-6);
  }
});

test("c = -1 is the r = 1 + sqrt(5) logistic 2-cycle mapped to {0, -1}", () => {
  const r = 1 + Math.sqrt(5);
  assert.ok(Math.abs(cFromR(r) - -1) < 1e-12);

  // Logistic 2-cycle: x± = (r + 1 ± sqrt((r - 3)(r + 1))) / (2r). At this r
  // the discriminant (r - 3)(r + 1) = (√5 - 2)(√5 + 2) = 1 exactly.
  const disc = Math.sqrt((r - 3) * (r + 1));
  assert.ok(Math.abs(disc - 1) < 1e-12);
  const mapped = [
    zFromX(r, (r + 1 + disc) / (2 * r)),
    zFromX(r, (r + 1 - disc) / (2 * r)),
  ].sort((a, b) => a - b);
  assert.ok(Math.abs(mapped[0] - -1) < 1e-9);
  assert.ok(Math.abs(mapped[1] - 0) < 1e-9);

  const { period, out } = sampleCell(-1, 0);
  assert.equal(period, 2);

  const observed = [out[0], out[1]].sort((a, b) => a - b);
  assert.ok(Math.abs(observed[0] - mapped[0]) < 1e-6);
  assert.ok(Math.abs(observed[1] - mapped[1]) < 1e-6);
  for (let index = 0; index + 2 < out.length; index += 1) {
    assert.ok(Math.abs(out[index + 2] - out[index]) < 1e-6);
  }
  assert.ok(Math.abs(out[1] - out[0]) > 0.5);
});

test("c = -1.76 sits inside the mapped logistic period-3 window (period 3)", () => {
  // The period-3 window opens at r = 1 + sqrt(8) and period-doubles near
  // r ≈ 3.8415; c = -1.76 maps back inside it.
  const r = 1 + Math.sqrt(1 - 4 * -1.76);
  assert.ok(r > 1 + Math.sqrt(8));
  assert.ok(r < 3.8415);

  const { period, out } = sampleCell(-1.76, 0);
  assert.equal(period, 3);

  for (let index = 0; index + 3 < out.length; index += 1) {
    assert.ok(Math.abs(out[index + 3] - out[index]) < 1e-6);
  }

  const levels = [out[0], out[1], out[2]];
  assert.ok(Math.abs(levels[0] - levels[1]) > 1e-3);
  assert.ok(Math.abs(levels[1] - levels[2]) > 1e-3);
  assert.ok(Math.abs(levels[0] - levels[2]) > 1e-3);
});

// Real-axis period-doubling cascade, derived here rather than quoted. The
// superstable parameter of a period-q window is where the critical orbit
// closes, f_c^q(0) = 0. Between two consecutive doublings the only parameter
// at which the critical orbit closes is the doubled cycle's own, so scanning
// down from the period-q/2 superstable parameter for the first sign change of
// f_c^q(0) and bisecting it lands on the period-q one, exactly. No literature
// constant enters: the recursion starts from c = 0, where f_c(0) = c.
function criticalOrbit(c, q) {
  let z = 0;
  for (let index = 0; index < q; index += 1) {
    z = z * z + c;
  }
  return z;
}

function nextSuperstableParameter(previous, q) {
  const step = 1e-5;
  let left = previous - step;
  let fLeft = criticalOrbit(left, q);

  for (let scan = 0; scan < 100000; scan += 1) {
    const right = left - step;
    const fRight = criticalOrbit(right, q);
    if (fLeft === 0) return left;

    if (fLeft > 0 !== fRight > 0) {
      let low = left;
      let high = right;
      let fLow = fLeft;
      for (let refine = 0; refine < 200; refine += 1) {
        const mid = (low + high) / 2;
        if (mid === low || mid === high) break;
        const fMid = criticalOrbit(mid, q);
        if (fMid === 0) return mid;
        if (fLow > 0 === fMid > 0) {
          low = mid;
          fLow = fMid;
        } else {
          high = mid;
        }
      }
      return (low + high) / 2;
    }

    left = right;
    fLeft = fRight;
  }

  throw new Error(`no period-${q} superstable parameter below ${previous}`);
}

const SUPERSTABLE_CASCADE = (() => {
  const byPeriod = new Map();
  let c = 0;
  for (const q of [2, 4, 8, 16, 32]) {
    c = nextSuperstableParameter(c, q);
    byPeriod.set(q, c);
  }
  return byPeriod;
})();

// Shipped kernel default: DEFAULT_KERNEL_WARMUP / DEFAULT_KERNEL_SAMPLES.
const SHIPPED_WARMUP = 1500;
const SHIPPED_SAMPLES = 8;

test("the derived cascade parameters are the superstable ones", () => {
  // c = -1 is the period-2 superstable parameter and c = -1.3107026413368328
  // the period-4 one; both are independently fixed elsewhere in this suite and
  // in scripts/spike-fp32-orbit.mjs, so they check the recursion itself.
  assert.ok(Math.abs(SUPERSTABLE_CASCADE.get(2) - -1) < 1e-12);
  assert.ok(Math.abs(SUPERSTABLE_CASCADE.get(4) - -1.3107026413368328) < 1e-12);

  for (const [q, c] of SUPERSTABLE_CASCADE) {
    // The critical orbit closes after exactly q steps, and after no proper
    // divisor of q, which is what makes the period q and not q/2.
    assert.ok(Math.abs(criticalOrbit(c, q)) < 1e-12);
    assert.ok(Math.abs(criticalOrbit(c, q / 2)) > 1e-6);
    // Strictly decreasing, as the cascade requires.
    if (q > 2) assert.ok(c < SUPERSTABLE_CASCADE.get(q / 2));
  }
});

test("the shipped default labels periods the plot window cannot hold", () => {
  const out = new Float32Array(SHIPPED_SAMPLES);

  for (const q of [8, 16, 32]) {
    const c = SUPERSTABLE_CASCADE.get(q);
    assert.equal(
      model.sampleAttractorCell(c, 0, SHIPPED_WARMUP, SHIPPED_SAMPLES, out, 0),
      q,
    );

    // The old window size, run over the very same plotted values: an
    // eight-value window can offer no lag pair beyond seven, so every one of
    // these reads as chaotic. That is what dev shipped.
    assert.equal(model.estimatePeriod(out, 0, SHIPPED_SAMPLES), 0);
  }
});

test("the detection window is set by the period cap, not by any plot control", () => {
  assert.equal(
    model.PERIOD_DETECTION_SAMPLES,
    2 * model.MAX_DETECTABLE_PERIOD,
  );

  // estimatePeriod clamps to count - 1. At the shipped default that clamp is
  // now looser than MAX_DETECTABLE_PERIOD, so the cap is what binds.
  const detection = model.periodDetectionWindow(SHIPPED_SAMPLES);
  assert.equal(detection, model.PERIOD_DETECTION_SAMPLES);
  assert.equal(
    Math.min(model.MAX_DETECTABLE_PERIOD, detection - 1),
    model.MAX_DETECTABLE_PERIOD,
  );

  // A plot window wider than the detection window is tested whole, never cut.
  assert.equal(model.periodDetectionWindow(96), 96);

  // And the cap is reachable in practice, not just arithmetically.
  const out = new Float32Array(SHIPPED_SAMPLES);
  assert.equal(
    model.sampleAttractorCell(
      SUPERSTABLE_CASCADE.get(32),
      0,
      SHIPPED_WARMUP,
      SHIPPED_SAMPLES,
      out,
      0,
    ),
    model.MAX_DETECTABLE_PERIOD,
  );
});

test("plotting fewer iterates does not shorten the detected period", () => {
  const width = 30;
  const height = 20;
  const full = runKernel({}, width, height).readState();
  const thinned = runKernel({ plottedIterations: 1 }, width, height).readState();

  for (let cell = 0; cell < width * height; cell += 1) {
    assert.equal(thinned[cell * 2 + 1], full[cell * 2 + 1]);
  }
});

test("the detection tail leaves plotted samples and escapes untouched", () => {
  // Same orbit, same warmup: the extra iterates are appended after the plot
  // window is filled, so nothing the renderer consumes moves.
  const c = SUPERSTABLE_CASCADE.get(8);
  const plotted = new Float32Array(SHIPPED_SAMPLES);
  const measure = { interior: Number.NaN };
  model.sampleAttractorCell(
    c,
    0,
    SHIPPED_WARMUP,
    SHIPPED_SAMPLES,
    plotted,
    0,
    measure,
  );

  // Superstable: the critical point is on the cycle, so one of the plotted
  // values is 0 and the cycle multiplier is 0.
  assert.ok(plotted.some((value) => Math.abs(value) < 1e-12));
  assert.ok(measure.interior < 1e-9);

  // An escaping cell still escapes, and its window is still zero-filled; the
  // tail never runs for it.
  const escaping = new Float32Array(SHIPPED_SAMPLES);
  assert.equal(
    model.sampleAttractorCell(0.5, 0, SHIPPED_WARMUP, SHIPPED_SAMPLES, escaping, 0),
    model.ESCAPED,
  );
  assert.ok(escaping.every((value) => value === 0));
});

test("c = 0.5 escapes and contributes nothing", () => {
  const { period, out } = sampleCell(0.5, 0);
  assert.equal(period, model.ESCAPED);
  assert.ok(out.every((value) => value === 0));
});

test("interior measure follows the attracting-cycle multiplier", () => {
  const fixedPointMultiplier = (c) => Math.abs(1 - Math.sqrt(1 - 4 * c));

  const centre = sampleCell(0, 0);
  assert.equal(centre.period, 1);
  assert.ok(Math.abs(centre.interior - 0) < 1e-12);

  const negative = sampleCell(-0.5, 0);
  assert.equal(negative.period, 1);
  assert.ok(Math.abs(negative.interior - fixedPointMultiplier(-0.5)) < 1e-2);
  assert.ok(Math.abs(negative.interior - (Math.sqrt(3) - 1)) < 1e-2);

  const boundaryward = sampleCell(0.24, 0);
  assert.equal(boundaryward.period, 1);
  assert.ok(Math.abs(boundaryward.interior - fixedPointMultiplier(0.24)) < 1e-2);
  assert.ok(Math.abs(boundaryward.interior - 0.8) < 1e-2);

  const chaotic = sampleCell(-1.9, 0);
  assert.equal(chaotic.period, 0);
  assert.equal(chaotic.interior, 1);

  assert.equal(sampleCell(0.5, 0).period, model.ESCAPED);
});

test("sampleAttractorGrid returns contract-shaped typed arrays", () => {
  const field = model.sampleAttractorGrid(
    {
      width: 12,
      height: 8,
      reMin: model.RE_MIN,
      reMax: model.RE_MAX,
      imMin: model.IM_MIN,
      imMax: model.IM_MAX,
    },
    model.DEFAULT_WARMUP_ITERATIONS,
    model.DEFAULT_SAMPLE_COUNT,
  );

  assert.equal(field.width, 12);
  assert.equal(field.height, 8);
  assert.equal(field.samples.length, 12 * 8 * model.DEFAULT_SAMPLE_COUNT);
  assert.equal(field.escaped.length, 12 * 8);
  assert.equal(field.period.length, 12 * 8);

  let escapedCells = 0;
  for (let cell = 0; cell < 12 * 8; cell += 1) {
    if (field.escaped[cell] === 1) {
      escapedCells += 1;
      assert.equal(field.period[cell], 0);
      for (let s = 0; s < field.sampleCount; s += 1) {
        assert.equal(field.samples[cell * field.sampleCount + s], 0);
      }
    }
    for (let s = 0; s < field.sampleCount; s += 1) {
      const value = field.samples[cell * field.sampleCount + s];
      assert.ok(value >= -model.SAMPLE_CLIP && value <= model.SAMPLE_CLIP);
    }
  }
  assert.ok(escapedCells > 0);
  assert.ok(escapedCells < 12 * 8);
});

test("kernel grid output dimensions and channel ranges honour the contract", () => {
  const width = 30;
  const height = 20;
  const kernel = runKernel({}, width, height);
  const state = kernel.readState();

  assert.ok(state instanceof Float32Array);
  assert.equal(state.length, width * height * kernel.channelCount);
  assert.equal(kernel.readState(), state);

  let inSet = 0;
  let escaped = 0;
  for (let cell = 0; cell < width * height; cell += 1) {
    const density = state[cell * 2];
    const period = state[cell * 2 + 1];

    assert.ok(density >= 0 && density <= 1);
    assert.ok(period >= 0 && period <= model.MAX_DETECTABLE_PERIOD);
    assert.ok(Number.isInteger(period));

    if (density === 0) {
      escaped += 1;
      assert.equal(period, 0);
    } else {
      inSet += 1;
    }
  }
  assert.ok(inSet > 0, "some cells hold a bounded attractor");
  assert.ok(escaped > 0, "some cells escape");

  // Cell centres nearest the main cardioid and the period-2 disc.
  const cellNear = (re, im) => {
    const x = Math.round(
      ((re - model.RE_MIN) / (model.RE_MAX - model.RE_MIN)) * width - 0.5,
    );
    const y = Math.round(
      ((im - model.IM_MIN) / (model.IM_MAX - model.IM_MIN)) * height - 0.5,
    );
    return y * width + x;
  };
  const cardioid = cellNear(-0.5, 0) * 2;
  assert.equal(state[cardioid], 1);
  assert.equal(state[cardioid + 1], 1);
  const disc = cellNear(-1, 0) * 2;
  assert.equal(state[disc], 0.5);
  assert.equal(state[disc + 1], 2);
});

test("missing params use schema defaults", () => {
  const defaults = defaultsFromSchema(new LogisticMandelbrotKernel());

  assert.deepEqual(
    Array.from(runKernel({}).readState()),
    Array.from(runKernel(defaults).readState()),
  );
});

test("repeated runs are deterministic for the same params and steps", () => {
  const params = { warmupIterations: 150, sampleCount: 32, plottedIterations: 32 };

  assert.deepEqual(
    Array.from(runKernel(params).readState()),
    Array.from(runKernel(params).readState()),
  );
});

test("plotted iterations = 1 collapses the density structure", () => {
  const width = 30;
  const height = 20;
  const full = runKernel({}, width, height).readState();
  const collapsed = runKernel({ plottedIterations: 1 }, width, height).readState();

  const densities = (state) =>
    new Set(
      Array.from({ length: width * height }, (_v, cell) => state[cell * 2]).filter(
        (value) => value > 0,
      ),
    );

  // Full window: cardioid (1), period-2 disc (0.5), and more bands coexist.
  assert.ok(densities(full).size > 2);

  // One plotted sample: every bounded cell collapses to a single level. The
  // period channel does not follow it down — how much of the orbit is drawn
  // is a plotting choice, and the orbit's period is not.
  assert.deepEqual(Array.from(densities(collapsed)), [1]);
  assert.ok(
    Array.from({ length: width * height }, (_v, cell) => collapsed[cell * 2 + 1])
      .some((period) => period > 0),
  );
});

test("real-slice-only repeats the bifurcation slice down every column", () => {
  const width = 30;
  const height = 20;
  const state = runKernel({ realSliceOnly: true }, width, height).readState();

  const row = (y) =>
    Array.from(state.subarray(y * width * 2, (y + 1) * width * 2));
  assert.deepEqual(row(0), row(10));
  assert.deepEqual(row(19), row(10));

  // Column at Re(c) = -1.35 maps to r = 1 + sqrt(6.4) ≈ 3.53, inside the
  // logistic period-4 window (3.4495 < r < 3.5441).
  const x = Math.round(
    ((-1.35 - model.RE_MIN) / (model.RE_MAX - model.RE_MIN)) * width - 0.5,
  );
  assert.equal(state[x * 2 + 1], 4);
});

test("destroy releases state and leaves step/readState safe", () => {
  const kernel = runKernel({}, 12, 10, 2);

  kernel.destroy();
  assert.equal(kernel.readState().length, 0);

  assert.doesNotThrow(() => {
    kernel.step(1 / 60);
  });
  assert.equal(kernel.readState().length, 0);
});

test("selfTest passes", () => {
  assert.equal(selfTest(), true);
});

// Fixed point and 2-cycle of z -> z^2 + c on the main cardioid's rim, where
// the fixed point's multiplier is e^{i theta}.
function cardioidRim(theta) {
  const lRe = Math.cos(theta);
  const lIm = Math.sin(theta);
  const cRe = lRe / 2 - (lRe * lRe - lIm * lIm) / 4;
  const cIm = lIm / 2 - (2 * lRe * lIm) / 4;
  // The 2-cycle solves z^2 + z + c + 1 = 0.
  const dRe = -3 - 4 * cRe;
  const dIm = -4 * cIm;
  const modulus = Math.hypot(dRe, dIm);
  const sRe = Math.sqrt((modulus + dRe) / 2);
  const sIm = Math.sign(dIm || 1) * Math.sqrt((modulus - dRe) / 2);
  return {
    cRe,
    cIm,
    fixed: { re: lRe / 2, im: lIm / 2 },
    twoCycle: [
      { re: (-1 + sRe) / 2, im: sIm / 2 },
      { re: (-1 - sRe) / 2, im: -sIm / 2 },
    ],
  };
}

test("a period-doubling seam away from the root keeps the child's own cycle, not the parent's", () => {
  const rim = cardioidRim(Math.PI - 0.3);
  const [first] = rim.twoCycle;
  const heights = surface.orbitChildSeamHeights(
    2, first.re + 0.01, first.im - 0.01, rim.cRe, rim.cIm, rim.cRe, rim.cIm, null, 2,
  );
  assert.ok(heights);
  const exact = rim.twoCycle.map((point) => point.re).sort((a, b) => a - b);
  const own = [...heights].sort((a, b) => a - b);
  for (let rank = 0; rank < 2; rank += 1) {
    assert.ok(Math.abs(own[rank] - exact[rank]) < 1e-9);
    assert.ok(Math.abs(own[rank] - rim.fixed.re) > 0.05);
  }
  // The phase follows the outer vertex's heights.
  const phased = surface.orbitChildSeamHeights(
    2, first.re + 0.01, first.im - 0.01, rim.cRe, rim.cIm, rim.cRe, rim.cIm, [own[1], own[0]], 2,
  );
  assert.ok(Math.abs(phased[0] - own[1]) < 1e-9);
  assert.ok(Math.abs(phased[1] - own[0]) < 1e-9);
});

test("the contact root is found where the child's tip meets the parent at the parent's heights", () => {
  for (const [k, theta, root] of [
    [2, Math.PI, { re: -0.75, im: 0 }],
    [3, (2 * Math.PI) / 3, { re: -0.125, im: Math.sqrt(3) * 3 / 8 }],
  ]) {
    const near = cardioidRim(theta - 0.05);
    const found = surface.orbitContactRoot(
      1, k, near.fixed.re, near.fixed.im, near.cRe, near.cIm, 2,
    );
    assert.ok(found, `root for k = ${k}`);
    assert.ok(Math.hypot(found.cRe - root.re, found.cIm - root.im) < 1e-9);
    // At the root the parent's fixed point is Re(lambda / 2) = cos(theta) / 2.
    assert.ok(Math.abs(found.heights[0] - Math.cos(theta) / 2) < 1e-9);
    // The outward normal points out of the cardioid, away from its centre.
    assert.ok(found.normalRe * root.re + found.normalIm * root.im > 0);
  }
  // On the root itself the child's own 2-cycle is the parent's fixed point
  // twice over, so a tip given the root's heights closes with no gap.
  const atRoot = cardioidRim(Math.PI);
  assert.ok(Math.abs(atRoot.twoCycle[0].re - atRoot.fixed.re) < 1e-7);
  assert.ok(Math.abs(atRoot.twoCycle[1].re - atRoot.fixed.re) < 1e-7);
});

test("tip snaps move the nearest seam on each side onto the root, or only set its heights when one is on it", () => {
  // Each seam's distance and side are measured from its own root's grid point.
  const seam = (x, y, root = { key: "r", x: 10, y: 20 }) => ({
    x,
    y,
    heights: [0],
    own: [0.5],
    tip: {
      rootKey: root.key,
      distance: Math.hypot(x - root.x, y - root.y),
      side: y < root.y ? -1 : 1,
      gx: root.x,
      gy: root.y,
      heights: [-0.25],
    },
  });
  const other = { key: "other", x: 10, y: 19.6 };
  const seams = [seam(10, 19.4), seam(10, 19.7), seam(10, 20.4), seam(10, 20.9), seam(10, 19.8, other)];
  surface.pickOrbitTipSnaps(seams);
  const moved = seams.filter((entry) => entry.from !== undefined);
  assert.deepEqual(moved.map((entry) => +entry.tip.distance.toFixed(6)).sort(), [0.2, 0.3, 0.4]);
  for (const entry of moved) {
    assert.deepEqual([entry.x, entry.y], [entry.tip.gx, entry.tip.gy]);
    assert.equal(entry.own, null);
    assert.equal(entry.atTip, true);
    assert.deepEqual(entry.heights, [-0.25]);
  }
  // Farther on its side than the nearest, and beyond 0.75 cells: both stay.
  assert.deepEqual([seams[0].x, seams[0].y, seams[0].own], [10, 19.4, [0.5]]);
  assert.deepEqual([seams[3].x, seams[3].y, seams[3].own], [10, 20.9, [0.5]]);

  const onRoot = [seam(10, 20.01), seam(10, 19.7)];
  surface.pickOrbitTipSnaps(onRoot);
  assert.deepEqual([onRoot[0].x, onRoot[0].y, onRoot[0].own, onRoot[0].heights, onRoot[0].from], [10, 20.01, null, [-0.25], undefined]);
  assert.deepEqual([onRoot[1].x, onRoot[1].y, onRoot[1].own], [10, 19.7, [0.5]]);
});

// Period 1 on the left, period 2 on the right of a 4 x 3 grid.
function seamFixture() {
  const sampler = (x) => x < 1.5
    ? { samples: new Float32Array([0.1, 0.1]), period: 1, interior: 0.3, boundary: 0.2, escaped: false }
    : { samples: new Float32Array([-0.3, 0.3]), period: 2, interior: 0.6, boundary: 0.2, escaped: false };
  return { sampler, cells: analyticSurfaceCells(4, 3, 2, sampler) };
}

function assertNormalsFaceUp(mesh) {
  const used = new Set(mesh.indices);
  for (const vertex of used) assert.ok(mesh.normals[vertex * 3 + 2] >= 0, `vertex ${vertex} faces down`);
  for (let offset = 0; offset < mesh.indices.length; offset += 3) {
    const signs = [0, 1, 2].map((corner) => Math.sign(mesh.normals[mesh.indices[offset + corner] * 3 + 2]));
    assert.ok(!(signs.includes(1) && signs.includes(-1)), `triangle ${offset / 3} has mixed-sign normals`);
  }
}

// Located seams leave some polygons wound against the grid, so
// assertMeshTopology applies only to meshes built without them.
test("seam vertices keep the located heights unsmoothed, and the seam mesh stays sound", () => {
  const { sampler, cells } = seamFixture();
  // Curved along the seam, so averaging a seam chain would move its middle.
  const seamHeight = (y, period, rank) => (period === 1 ? 0.1 : (rank === 0 ? -0.2 : 0.2)) + 0.2 * y * y;
  const mesh = surface.buildOrbitSurface(cells, surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP, {
    sampler,
    seam: (first, second, period, rank) => {
      const y = (first.y + second.y) / 2;
      return { x: (first.x + second.x) / 2, y, height: seamHeight(y, period, rank) };
    },
  });
  let seamVertices = 0;
  for (let vertex = 0; vertex < mesh.positions.length / 3; vertex += 1) {
    if (Math.abs(mesh.positions[vertex * 3] - 1.5) > 1e-9) continue;
    seamVertices += 1;
    const y = mesh.positions[vertex * 3 + 1];
    assert.ok(Math.abs(mesh.positions[vertex * 3 + 2] - seamHeight(y, mesh.periods[vertex], mesh.ranks[vertex])) < 1e-6);
  }
  assert.ok(seamVertices >= 9);
  assertMeshSound(mesh);
  assertNormalsFaceUp(mesh);
});

test("a seam fold does not turn a vertex normal down or give a triangle mixed-sign normals", () => {
  const { sampler, cells } = seamFixture();
  // Moving the child's seam vertices into its own cells folds its seam
  // triangles over in the grid plane, which turns eight of this mesh's
  // accumulated vertex normals down unless each face is oriented upward.
  const mesh = surface.buildOrbitSurface(cells, surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP, {
    sampler,
    seam: (first, second, period, rank) => {
      const y = (first.y + second.y) / 2;
      return {
        x: (first.x + second.x) / 2 + (period === 2 ? 0.4 : 0),
        y,
        height: (period === 1 ? 0.1 : (rank === 0 ? -0.3 : 0.3)) + 0.02 * y * y,
      };
    },
  });
  assert.ok(mesh.indices.length > 0);
  assertMeshSound(mesh);
  assertNormalsFaceUp(mesh);
});

test("a seam moved onto its root closes the child onto the parent there and nowhere else", () => {
  const { sampler, cells } = seamFixture();
  const parent = 0.1;
  const child = (rank) => (rank === 0 ? -0.3 : 0.3);
  const root = { x: 1.3, y: 1 };
  const mesh = surface.buildOrbitSurface(cells, surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP, {
    sampler,
    seam: (first, second, period, rank) => {
      if (first.y === root.y && second.y === root.y) return { ...root, height: parent };
      return {
        x: (first.x + second.x) / 2,
        y: (first.y + second.y) / 2,
        height: period === 1 ? parent : child(rank),
      };
    },
  });
  const at = (x, y) => Array.from({ length: mesh.positions.length / 3 }, (_value, index) => index)
    .filter((index) =>
      Math.abs(mesh.positions[index * 3] - x) < 1e-6 && Math.abs(mesh.positions[index * 3 + 1] - y) < 1e-6);
  const tip = at(root.x, root.y);
  assert.deepEqual([...new Set(tip.map((vertex) => mesh.periods[vertex]))].sort(), [1, 2]);
  assert.deepEqual([...new Set(tip.filter((vertex) => mesh.periods[vertex] === 2).map((vertex) => mesh.ranks[vertex]))].sort(), [0, 1]);
  for (const vertex of tip) assert.ok(Math.abs(mesh.positions[vertex * 3 + 2] - parent) < 1e-6);
  for (const y of [0, 2]) {
    const childSeam = at(1.5, y).filter((vertex) => mesh.periods[vertex] === 2);
    assert.equal(childSeam.length, 2);
    for (const vertex of childSeam) {
      assert.ok(Math.abs(mesh.positions[vertex * 3 + 2] - child(mesh.ranks[vertex])) < 1e-6);
    }
  }
  assertMeshSound(mesh);
  assertNormalsFaceUp(mesh);
});

test("locating seams alone makes the same seam calls as a full build and builds no mesh", () => {
  const sampler = (x, y) => {
    const side = x + 0.37 * y - 2.15;
    return side <= 0
      ? { samples: new Float32Array([0.08 + x * 0.01, 0.08 + x * 0.01]), period: 1, interior: 0.25, boundary: 0.2, escaped: false }
      : { samples: new Float32Array([-0.22 + y * 0.005, 0.22 + y * 0.005]), period: 2, interior: 0.55, boundary: 0.2, escaped: false };
  };
  const cells = analyticSurfaceCells(4, 4, 2, sampler);
  const options = (calls) => ({
    sampler,
    refinedCells: [
      { x: 1, y: 0, depth: 2 },
      { x: 1, y: 1, depth: 2 },
      { x: 0, y: 2, depth: 2 },
    ],
    seam: (first, second, period, rank) => {
      calls.push(`${first.x},${first.y}|${second.x},${second.y}|${period}|${rank}`);
      return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2, height: period === 1 ? 0.1 : (rank === 0 ? -0.2 : 0.2) };
    },
  });
  const located = [];
  const built = [];
  assert.equal(
    surface.locateOrbitSurfaceSeams(cells, surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP, options(located)),
    undefined,
  );
  const mesh = surface.buildOrbitSurface(cells, surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP, options(built));
  assert.ok(mesh.indices.length > 0);
  assert.ok(located.length > 0);
  assert.deepEqual([...located].sort(), [...built].sort());
});

test("a triangle touching a tip seam vertex is kept past the height-jump limit, and the same triangle without the tip is dropped", () => {
  const { sampler, cells } = seamFixture();
  const tipRow = 1;
  const build = (tip) => surface.buildOrbitSurface(cells, surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP, {
    sampler,
    seam: (first, second, period, rank) => {
      const onTipEdge = first.y === tipRow && second.y === tipRow;
      const own = rank === 0 ? -0.3 : 0.3;
      // On the tip edge rank 1 stands 0.4 above its neighbours, beyond the
      // 0.35 jump limit.
      const height = period === 1 ? 0.1 : onTipEdge && rank === 1 ? 0.7 : own;
      return {
        x: (first.x + second.x) / 2,
        y: (first.y + second.y) / 2,
        height,
        tip: tip && onTipEdge,
      };
    },
  });
  const tipVertices = (mesh) => Array.from({ length: mesh.positions.length / 3 }, (_value, index) => index)
    .filter((vertex) => mesh.periods[vertex] === 2 && mesh.ranks[vertex] === 1 &&
      Math.abs(mesh.positions[vertex * 3] - 1.5) < 1e-6 && Math.abs(mesh.positions[vertex * 3 + 1] - tipRow) < 1e-6);
  const spans = (mesh, vertex) => {
    const out = [];
    for (let offset = 0; offset < mesh.indices.length; offset += 3) {
      const corners = [0, 1, 2].map((corner) => mesh.indices[offset + corner]);
      if (!corners.includes(vertex)) continue;
      const z = corners.map((corner) => mesh.positions[corner * 3 + 2]);
      out.push(Math.max(...z) - Math.min(...z));
    }
    return out;
  };
  const kept = build(true);
  const dropped = build(false);
  const [keptTip] = tipVertices(kept);
  const [droppedTip] = tipVertices(dropped);
  assert.notEqual(keptTip, undefined);
  assert.notEqual(droppedTip, undefined);
  const keptSpans = spans(kept, keptTip);
  assert.ok(keptSpans.some((span) => span > surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP));
  assert.ok(spans(dropped, droppedTip).every((span) => span <= surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP));
  assert.ok(kept.indices.length > dropped.indices.length);
  assertMeshSound(kept);
});

test("a child seam continuation keeps to its own cycle instead of jumping to another of the same period", () => {
  const period = 6;
  const outer = { re: 0.38285174687687606, im: 0.21659459983375923 };
  const seed = { re: 0.4786955583759909, im: 0.3840326760496172 };
  const seam = { re: 0.37485174687687606, im: 0.20659459983375922 };
  const outerHeights = [];
  let zr = seed.re;
  let zi = seed.im;
  for (let step = 0; step < period; step += 1) {
    const nextRe = zr * zr - zi * zi + outer.re;
    zi = 2 * zr * zi + outer.im;
    zr = nextRe;
    outerHeights.push(zr);
  }
  const cycle = surface.continueOrbitCycleAlong(period, seed.re, seed.im, outer.re, outer.im, seam.re, seam.im);
  assert.notEqual(cycle, null, "the continuation reaches the seam");
  assert.ok(Math.abs(cycle.multiplier - 1.246119) < 1e-5, `multiplier ${cycle.multiplier}`);
  const heights = surface.orbitChildSeamHeights(
    period, seed.re, seed.im, outer.re, outer.im, seam.re, seam.im, outerHeights, 2,
  );
  assert.notEqual(heights, null, "the seam keeps the child's own heights");
  assert.equal(heights.length, period);
  // One Newton solve from the seed straight to the seam lands on a cycle of
  // multiplier 30.3; continued along the segment it has multiplier 1.246.
  const continued = [0.498682, 0.344519, -0.044363, -0.130053, 0.371194, 0.483978];
  const rotation = Array.from({ length: period }, (_value, shift) => shift).find((shift) =>
    continued.every((height, k) => Math.abs(heights[(k + shift) % period] - height) < 1e-5));
  assert.notEqual(rotation, undefined, `heights ${heights.map((h) => h.toFixed(6)).join(", ")}`);
});

// Plan overlap of two triangles' interiors (Sutherland-Hodgman), in cells squared.
function planOverlapArea(first, second) {
  const twice = (p) => (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]);
  const turn = twice(second) > 0 ? 1 : -1;
  let polygon = first;
  for (let edge = 0; edge < 3 && polygon.length > 0; edge += 1) {
    const a = second[edge];
    const b = second[(edge + 1) % 3];
    const side = (p) => turn * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    const input = polygon;
    polygon = [];
    for (let index = 0; index < input.length; index += 1) {
      const p = input[index];
      const q = input[(index + 1) % input.length];
      if (side(p) >= 0) polygon.push(p);
      if ((side(p) >= 0) !== (side(q) >= 0)) {
        const t = side(p) / (side(p) - side(q));
        polygon.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
      }
    }
  }
  let area = 0;
  for (let index = 0; index < polygon.length; index += 1) {
    const p = polygon[index];
    const q = polygon[(index + 1) % polygon.length];
    area += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(area) / 2;
}

function assertNoSheetOverlap(mesh) {
  const triangles = [];
  for (let offset = 0; offset < mesh.indices.length; offset += 3) {
    const corners = [0, 1, 2].map((corner) => mesh.indices[offset + corner]);
    triangles.push({
      sheet: `${mesh.periods[corners[0]]}|${mesh.ranks[corners[0]]}`,
      plan: corners.map((vertex) => [mesh.positions[vertex * 3], mesh.positions[vertex * 3 + 1]]),
      heights: corners.map((vertex) => mesh.positions[vertex * 3 + 2]),
    });
  }
  for (let i = 0; i < triangles.length; i += 1) {
    for (let j = i + 1; j < triangles.length; j += 1) {
      if (triangles[i].sheet !== triangles[j].sheet) continue;
      const overlap = planOverlapArea(triangles[i].plan, triangles[j].plan);
      const sameHeights = triangles[i].heights.every((h) => triangles[j].heights.some((g) => Math.abs(h - g) < 1e-6));
      assert.ok(overlap < 1e-6 || sameHeights, `triangles ${i} and ${j} of sheet ${triangles[i].sheet} overlap by ${overlap}`);
    }
  }
}

test("a tip move that would fold the child sheet over itself keeps the seam in place at the root's heights", () => {
  const { sampler, cells } = seamFixture();
  const root = { x: 2.1, y: 0.75 };
  const parent = 0.1;
  const seams = new Map();
  const seamOf = (first, second) => {
    const key = [first, second].map((p) => `${p.x},${p.y}`).sort().join("|");
    if (!seams.has(key)) {
      const x = (first.x + second.x) / 2;
      const y = (first.y + second.y) / 2;
      seams.set(key, {
        x,
        y,
        heights: [parent],
        own: [-0.3, 0.3],
        tip: { rootKey: "root", distance: Math.hypot(x - root.x, y - root.y), side: y < root.y ? -1 : 1, gx: root.x, gy: root.y, heights: [parent] },
      });
    }
    return seams.get(key);
  };
  const options = {
    sampler,
    seam: (first, second, period, rank) => {
      const seam = seamOf(first, second);
      return {
        x: seam.x,
        y: seam.y,
        height: period === 2 && seam.own ? seam.own[rank] : seam.heights[0],
        tip: seam.atTip,
        from: seam.from,
      };
    },
  };
  surface.locateOrbitSurfaceSeams(cells, surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP, options);
  surface.pickOrbitTipSnaps([...seams.values()]);
  // Both seams 0.65 cells from the root, one each side, are picked to move.
  assert.deepEqual([...seams.values()].filter((seam) => seam.from).map((seam) => [seam.from.x, seam.from.y]).sort(), [[1.5, 0.5], [1.5, 1]]);
  const mesh = surface.buildOrbitSurface(cells, surface.ORBIT_SURFACE_MAX_HEIGHT_JUMP, options);
  assertMeshSound(mesh);
  assertNoSheetOverlap(mesh);
  const used = new Set(mesh.indices);
  for (const rank of [0, 1]) {
    assert.ok(
      [...used].some((vertex) => mesh.periods[vertex] === 2 && mesh.ranks[vertex] === rank &&
        Math.abs(mesh.positions[vertex * 3 + 2] - parent) < 1e-6),
      `child rank ${rank} reaches the parent`,
    );
  }
  const at = (vertex, x, y) => Math.abs(mesh.positions[vertex * 3] - x) < 1e-6 && Math.abs(mesh.positions[vertex * 3 + 1] - y) < 1e-6;
  for (const [x, y] of [[1.5, 0.5], [1.5, 1]]) {
    for (const rank of [0, 1]) {
      const kept = [...used].filter((vertex) => mesh.periods[vertex] === 2 && mesh.ranks[vertex] === rank && at(vertex, x, y));
      assert.ok(kept.length > 0, `child rank ${rank} keeps its seam vertex at (${x}, ${y})`);
      for (const vertex of kept) {
        assert.ok(Math.abs(mesh.positions[vertex * 3 + 2] - parent) < 1e-6, `rank ${rank} at (${x}, ${y}) carries the root's height`);
      }
    }
  }
  assert.ok(![...used].some((vertex) => at(vertex, root.x, root.y)), "no used vertex lies at the root");
});

// Fixed hybrid detail (card 220): the bulb sheets and the point transforms
// at the live eight-sample opening, run on synthetic clouds through the
// production modules with a scripted sampler.

const DETAIL_ROWS = hybridDetail.HYBRID_DETAIL_SAMPLE_COUNT;
const DETAIL_CELL = 0.002;
const PHASE_STEP = 0.0005;

// A sampler whose cycle at c has the period of the nearest scripted site and
// whose k-th iterate encodes its phase: height = re + PHASE_STEP * (k mod p).
function scriptedSampler(sites, overrides = {}) {
  const calls = [];
  return {
    calls,
    sample(coordinates, warmupIterations, sampleCount) {
      calls.push({ cells: coordinates.length / 2, warmupIterations, sampleCount });
      if (overrides.fail?.({ warmupIterations, sampleCount })) return null;
      const cellCount = coordinates.length / 2;
      const samples = new Float32Array(cellCount * sampleCount);
      const sampleCentres = new Float32Array(cellCount * sampleCount);
      const periods = new Float32Array(cellCount);
      const escaped = new Uint8Array(cellCount);
      for (let cell = 0; cell < cellCount; cell += 1) {
        const re = coordinates[cell * 2];
        const im = coordinates[cell * 2 + 1];
        let nearest = sites[0];
        for (const site of sites) {
          if (Math.hypot(site.re - re, site.im - im) < Math.hypot(nearest.re - re, nearest.im - im)) nearest = site;
        }
        const period = overrides.period?.(nearest, { re, im, warmupIterations, sampleCount }) ?? nearest.truePeriod ?? nearest.period;
        periods[cell] = period;
        escaped[cell] = nearest.escapes ? 1 : 0;
        for (let k = 0; k < sampleCount; k += 1) {
          samples[cell + k * cellCount] = re + PHASE_STEP * (period > 0 ? k % period : k);
          sampleCentres[cell + k * cellCount] = re;
        }
      }
      return { cellCount, samples, sampleCentres, periods, escaped };
    },
  };
}

// One slot per site, rows 0..min(p, 8)-1 at sample indices 0.., as the live
// sampler writes them; the last `raised` sites form the raised tier. Idle
// slots after the main sites stand for the rows the hybrid cull freed: the
// repacked layout never takes more slots than the cloud had.
function detailCloud(sites, raised = 1) {
  const spare = sites.length * 2;
  const slotCount = sites.length + spare;
  const slotOf = (index) => (index < sites.length - raised ? index : index + spare);
  const count = slotCount * DETAIL_ROWS;
  const cloud = {
    positions: new Float32Array(count * 3),
    periods: new Float32Array(count),
    centres: new Float32Array(count),
    boundaries: new Float32Array(count).fill(0.5),
    weights: new Float32Array(count),
    sampleIndices: new Float32Array(count).fill(DETAIL_ROWS),
    rowsBySampleIndex: new Uint32Array(DETAIL_ROWS),
    sampleCount: DETAIL_ROWS,
    slotCount,
    boundaryDetailBaseSlots: slotCount - raised,
    buildBytes: 0,
  };
  const siteCoordinates = new Float64Array(slotCount * 2).fill(Number.NaN);
  let drawnPoints = 0;
  sites.forEach((site, index) => {
    const slot = slotOf(index);
    const rows = site.period > 0 ? Math.min(site.period, DETAIL_ROWS) : DETAIL_ROWS;
    for (let row = 0; row < rows; row += 1) {
      const point = row * slotCount + slot;
      cloud.positions.set([site.re, site.im, site.re + PHASE_STEP * row], point * 3);
      cloud.periods[point] = site.period;
      cloud.centres[point] = site.re;
      cloud.weights[point] = site.weight ?? 1;
      cloud.sampleIndices[point] = row;
      cloud.rowsBySampleIndex[row] += 1;
      drawnPoints += 1;
    }
    if (site.period > DETAIL_ROWS || (site.period === 0 && slot < slotCount - raised)) {
      siteCoordinates[slot * 2] = site.re;
      siteCoordinates[slot * 2 + 1] = site.im;
    }
  });
  return { cloud, siteCoordinates, drawnPoints };
}

const noOutlines = { contains: () => false };

function runDetail(sites, options = {}) {
  const { cloud, siteCoordinates, drawnPoints } = detailCloud(sites, options.raised ?? 1);
  const sampler = options.sampler ?? scriptedSampler(sites, options.overrides);
  const result = hybridDetail.applyHybridFixedDetail({
    cloud,
    siteCoordinates,
    sampler,
    outlines: options.outlines ?? noOutlines,
    warmupIterations: 1500,
    refineWarmup: 6000,
    cellWidth: DETAIL_CELL,
    cellHeight: DETAIL_CELL,
    drawnPoints,
    coarseCellOf: () => 0,
    sheetPeriods: null,
    sheetCoverage: null,
  });
  return { ...result, before: cloud, drawnBefore: drawnPoints, sampler };
}

// Sites spaced far beyond a cell, so every entry belongs to the nearest site.
function detailSites(periods, extra = []) {
  const sites = periods.map((period, index) => ({
    re: -1.2 + 0.05 * (index % 20),
    im: 0.1 + 0.05 * Math.floor(index / 20),
    period,
  }));
  return [...sites, ...extra];
}

function entriesOf(cloud) {
  const entries = [];
  for (let row = 0; row < cloud.sampleCount; row += 1) {
    for (let slot = 0; slot < cloud.slotCount; slot += 1) {
      const point = row * cloud.slotCount + slot;
      if (cloud.sampleIndices[point] >= cloud.sampleCount) continue;
      entries.push({
        slot,
        re: cloud.positions[point * 3],
        im: cloud.positions[point * 3 + 1],
        z: cloud.positions[point * 3 + 2],
        period: cloud.periods[point],
        weight: cloud.weights[point],
        rank: cloud.sampleIndices[point],
      });
    }
  }
  return entries;
}

function cyclesOf(entries) {
  const cycles = new Map();
  for (const entry of entries) {
    const key = `${entry.re},${entry.im}`;
    if (!cycles.has(key)) cycles.set(key, []);
    cycles.get(key).push(entry);
  }
  return [...cycles.values()];
}

const phaseOf = (entry) => Math.round((entry.z - Math.fround(entry.re)) / PHASE_STEP);

test("fixed detail keeps every phase of period 9 and 16 cycles and eight distinct phases of period 23", () => {
  const sites = detailSites([9, 16, 23, 9, 16, 23, 1, 3], [{ re: 0.2, im: 0.6, period: 12 }]);
  const { cloud, stats } = runDetail(sites);
  assert.equal(stats.detailSampled, true);
  assert.equal(stats.sites, 7);
  assert.equal(stats.matched, 7);
  const cycles = cyclesOf(entriesOf(cloud)).filter((cycle) => cycle[0].period > DETAIL_ROWS);
  const seen = new Map();
  for (const cycle of cycles) {
    const period = cycle[0].period;
    const phases = new Set(cycle.map(phaseOf));
    if (period <= 16) {
      assert.equal(cycle.length, period, `period ${period} stores every phase once`);
      assert.deepEqual([...phases].sort((a, b) => a - b), Array.from({ length: period }, (_, k) => k));
    } else {
      assert.equal(cycle.length, DETAIL_ROWS);
      assert.equal(phases.size, DETAIL_ROWS, "period 23 keeps eight distinct phases");
    }
    seen.set(period, (seen.get(period) ?? 0) + 1);
  }
  for (const period of [9, 16, 23]) assert.ok(seen.get(period) >= 2, `period ${period} cycles reach the layout`);
  // A cycle of period 9 to 16 overflows its own slot into a second one.
  const nine = cycles.find((cycle) => cycle[0].period === 9);
  assert.ok(new Set(nine.map((entry) => entry.slot)).size > 1);
});

test("fixed detail reveal is monotone over eight steps and ends on every distinct row", () => {
  const { cloud, drawnPoints } = runDetail(detailSites([9, 10, 11, 12, 13, 14, 15, 16, 23, 31, 2, 5, 0]));
  const entries = entriesOf(cloud);
  let previous = new Set();
  for (let step = 1; step <= DETAIL_ROWS; step += 1) {
    const visible = new Set(entries.filter((entry) => entry.rank < step && entry.weight > 0).map((entry) => `${entry.slot}:${entry.re}:${entry.z}`));
    for (const key of previous) assert.ok(visible.has(key), `step ${step} keeps step ${step - 1}`);
    assert.ok(visible.size >= previous.size);
    previous = visible;
  }
  assert.equal(previous.size, entries.length, "all rows visible at step eight");
  assert.equal(entries.length, drawnPoints);
  // Two rows of one cycle sharing rank zero never land in the same slot run.
  const cycleNine = cyclesOf(entries).find((cycle) => cycle[0].period === 9);
  assert.equal(cycleNine.filter((entry) => entry.rank === 0).length, 2);
});

test("fixed detail counters agree with the packed buffers", () => {
  const sites = detailSites([9, 16, 23, 1, 2, 3, 4, 0, 12]);
  const { cloud, drawnPoints, drawnBefore, stats } = runDetail(sites);
  const entries = entriesOf(cloud);
  assert.equal(cloud.positions.length, cloud.slotCount * DETAIL_ROWS * 3);
  for (let rank = 0; rank < DETAIL_ROWS; rank += 1) {
    assert.equal(cloud.rowsBySampleIndex[rank], entries.filter((entry) => entry.rank === rank).length, `rank ${rank}`);
  }
  assert.equal(entries.filter((entry) => entry.weight > 0).length, drawnPoints);
  assert.equal(entries.length, drawnPoints);
  assert.equal(drawnPoints, drawnBefore + stats.added);
  assert.ok(cloud.boundaryDetailBaseSlots > 0 && cloud.boundaryDetailBaseSlots < cloud.slotCount, "raised tier stays last");
});

test("fixed detail children share their site's energy", () => {
  const periods = Array.from({ length: 60 }, (_, index) => 9 + (index % 8));
  const sites = detailSites(periods).map((site, index) => ({ ...site, weight: [1, 0.4, 0.05][index % 3] }));
  const { cloud, stats, before } = runDetail(sites, { raised: 0 });
  assert.ok(stats.childrenKept > 0, "some sites add children");
  assert.ok(stats.moved > 0, "some sites move off-grid");
  const entries = entriesOf(cloud);
  for (const site of sites) {
    const near = entries.filter((entry) => Math.abs(entry.re - site.re) < 0.01 && Math.abs(entry.im - site.im) < 0.01);
    const total = near.reduce((sum, entry) => sum + entry.weight, 0);
    assert.ok(Math.abs(total - DETAIL_ROWS * site.weight) <= 0.00001, `site at ${site.re}, ${site.im}: ${total}`);
  }
  assert.equal(before.slotCount, sites.length * 3);
});

test("fixed detail density keeps or drops each split cycle whole", () => {
  const periods = Array.from({ length: 60 }, (_, index) => [9, 12, 16, 23][index % 4]);
  const { cloud } = runDetail(detailSites(periods));
  const cycles = cyclesOf(entriesOf(cloud)).filter((cycle) => cycle[0].period > DETAIL_ROWS);
  const split = cycles.filter((cycle) => new Set(cycle.map((entry) => entry.slot)).size > 1);
  assert.ok(split.length > 20, "cycles span several packed slots");
  for (const density of [0.5, 1]) {
    let keptCycles = 0;
    for (const cycle of split) {
      const kept = cycle.map((entry) => hybridDetail.hybridDetailKeeps(entry.re, entry.im, entry.period, density, 0));
      assert.ok(kept.every((value) => value === kept[0]), `density ${density} keeps the cycle whole`);
      if (kept[0]) keptCycles += 1;
    }
    if (density === 1) assert.equal(keptCycles, split.length);
    else assert.ok(keptCycles > 0 && keptCycles < split.length, `density 0.5 keeps ${keptCycles} of ${split.length}`);
  }
  // The selector is repeatable.
  const [first] = split[0];
  assert.equal(hybridDetail.orbitCycleSelector(first.re, first.im), hybridDetail.orbitCycleSelector(first.re, first.im));
});

test("fixed detail leaves a site whose resampled period does not match as it was", () => {
  const sites = detailSites([9, 16, 23]);
  const { cloud, stats } = runDetail(sites, {
    overrides: { period: (site, call) => (site.period === 16 && call.sampleCount === 32 ? 8 : undefined) },
  });
  assert.equal(stats.matched, 2);
  const sixteen = entriesOf(cloud).filter((entry) => entry.period === 16);
  assert.equal(sixteen.length, DETAIL_ROWS);
  assert.deepEqual(sixteen.map((entry) => entry.rank).sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
  for (const entry of sixteen) {
    assert.equal(entry.weight, 1);
    assert.equal(entry.re, Math.fround(sites[1].re));
  }
});

test("fixed detail keeps the original rows when an extra resample fails", () => {
  const sites = detailSites([9, 16, 23, 0, 2]);
  const failing = scriptedSampler(sites, { fail: (call) => call.sampleCount === 32 || call.warmupIterations === hybridDetail.HYBRID_DETAIL_SETTLE_ITERATIONS });
  const { cloud, stats, drawnPoints, drawnBefore } = runDetail(sites, { sampler: failing });
  assert.equal(stats.recheckSampled, false);
  assert.equal(stats.detailSampled, false);
  assert.ok(failing.calls.length >= 2, "both resamples were attempted");
  assert.equal(drawnPoints, drawnBefore);
  const entries = entriesOf(cloud);
  assert.equal(entries.length, drawnBefore);
  for (const period of [9, 16, 23, 0]) {
    const rows = entries.filter((entry) => entry.period === period);
    assert.equal(rows.length, DETAIL_ROWS, `period ${period} keeps its eight rows`);
    assert.ok(rows.every((entry) => entry.weight > 0));
  }
});

test("fixed detail settles an unresolved site and drops it when it escapes", () => {
  const sites = detailSites([0, 0, 9], [{ re: 0.3, im: 0.3, period: 2 }]);
  sites[0].truePeriod = 3;
  sites[1].escapes = true;
  const { cloud, stats } = runDetail(sites);
  assert.equal(stats.rechecked, 2);
  assert.equal(stats.recheckEscaped, 1);
  const entries = entriesOf(cloud);
  assert.equal(entries.filter((entry) => entry.re === Math.fround(sites[1].re)).length, 0, "escaped site is gone");
  const settled = entries.filter((entry) => entry.re === Math.fround(sites[0].re));
  assert.equal(settled.length, 3);
  assert.ok(settled.every((entry) => entry.period === 3));
});

const bulbGrid = { width: 1536, height: 1024, reMin: -2, reMax: 1, imMin: -1, imMax: 1 };

function emptyParentMesh(triangles = 1) {
  const one = () => new Float32Array(1);
  return {
    positions: new Float32Array(3),
    normals: new Float32Array(3),
    periods: one(),
    interiors: one(),
    boundaries: one(),
    ranks: one(),
    edgeFades: one(),
    dissolves: one(),
    indices: new Uint32Array(triangles * 3),
  };
}

test("the 40 measured bulbs mesh as valid independent sheets", () => {
  assert.equal(bulbs.ORBIT_BULB_SEEDS.length, 40);
  const parent = emptyParentMesh();
  const result = bulbs.appendOrbitBulbSheets(parent, bulbGrid);
  assert.equal(result.rejected.length, 0);
  assert.equal(result.accepted.length, 40);
  assert.equal(result.triangles, 299592);
  assert.equal(result.mesh.indices.length / 3, 1 + 299592);
  assert.deepEqual([...result.mesh.indices.subarray(0, 3)], [0, 0, 0], "parent triangles kept first");
  for (const key of ["positions", "normals", "periods", "interiors", "boundaries", "ranks", "edgeFades", "dissolves"]) {
    const width = key === "positions" || key === "normals" ? 3 : 1;
    assert.equal(result.mesh[key].length, result.mesh.periods.length * width, key);
  }
  const sheet = bulbs.buildOrbitBulbSheet(bulbs.ORBIT_BULB_SEEDS[0]);
  assert.equal(sheet.foldedFaces, 0);
  assert.ok(sheet.maxHeightJump <= bulbs.ORBIT_BULB_MAX_HEIGHT_JUMP);
  const seed = bulbs.ORBIT_BULB_SEEDS[0];
  assert.equal(result.outlines.contains(seed.re, seed.im, seed.period), true);
  assert.equal(result.outlines.contains(seed.re, seed.im, seed.period + 1), false);
});

test("the shared mesh draws cycles up to eight and refuses nine at every sample count", () => {
  for (const sampleCount of [8, 9, 48, 96]) {
    const label = `${sampleCount} samples`;
    const sampleOf = (period) => ({
      samples: new Float32Array(sampleCount),
      period,
      interior: 0,
      boundary: 0,
      escaped: false,
    });
    assert.equal(surface.orbitSurfaceDrawsPeriod(8, sampleCount), true, label);
    assert.equal(surface.orbitSurfaceDrawsPeriod(9, sampleCount), false, label);
    assert.equal(surface.orbitSurfaceDrawsPeriod(0, sampleCount), false, label);
    assert.equal(surface.orbitSurfaceSamplePeriod(sampleOf(8), sampleCount), 8, label);
    assert.equal(surface.orbitSurfaceSamplePeriod(sampleOf(9), sampleCount), 0, label);
    const meshOf = (period) => surface.buildOrbitSurface({
      width: 2,
      height: 2,
      sampleCount,
      samples: new Float32Array(4 * sampleCount),
      periods: new Int16Array(4).fill(period),
      interiors: new Float32Array(4),
      boundaries: new Float32Array(4).fill(1),
      escaped: new Uint8Array(4),
    });
    assert.equal(meshOf(8).indices.length / 3, 2 * 8, label);
    assert.equal(meshOf(9)?.indices.length ?? 0, 0, label);
  }
});

test("the sheet period ceiling leaves cycles to the cloud only above eight samples", () => {
  for (const period of [0, 8, 9, 10]) {
    assert.equal(surface.orbitSurfaceLeavesPeriodToCloud(period, 8), false, `period ${period}, 8 samples`);
  }
  for (const sampleCount of [9, 48, 96]) {
    const label = `${sampleCount} samples`;
    assert.equal(surface.orbitSurfaceLeavesPeriodToCloud(8, sampleCount), false, label);
    assert.equal(surface.orbitSurfaceLeavesPeriodToCloud(9, sampleCount), true, label);
    assert.equal(surface.orbitSurfaceLeavesPeriodToCloud(10, sampleCount), true, label);
  }
});

test("a bulb's sheet hides only the long cycles inside its outline", () => {
  const seed = bulbs.ORBIT_BULB_SEEDS.find((entry) => entry.period === 12);
  assert.ok(seed, "a bulb of period 12 is listed");
  const { outlines, acceptedOutlines } = bulbs.appendOrbitBulbSheets(emptyParentMesh(), bulbGrid, [seed]);
  const reach = Math.max(...acceptedOutlines[0].outline.map((point) => Math.hypot(point.re - seed.re, point.im - seed.im)));
  const points = [
    { re: seed.re, im: seed.im, period: 12, weight: 0.5 },
    { re: seed.re + reach * 1.01, im: seed.im, period: 12, weight: 0.5 },
    { re: seed.re, im: seed.im, period: 4, weight: 0.5 },
    { re: seed.re, im: seed.im, period: 0, weight: 0.5 },
    { re: seed.re, im: seed.im, period: 12, weight: 0 },
    { re: seed.re, im: seed.im, period: 12, weight: 0.5, idle: true },
  ];
  const cloud = {
    positions: Float32Array.from(points.flatMap((point) => [point.re, point.im, 0])),
    periods: Float32Array.from(points, (point) => point.period),
    weights: Float32Array.from(points, (point) => point.weight),
    sampleIndices: Float32Array.from(points, (point) => (point.idle ? 48 : 11)),
    sampleCount: 48,
  };
  const hidden = paced.runSteps(hybridDetail.hideBulbSheetPointsSteps(cloud, outlines));
  assert.equal(hidden, 1, "only a drawn point leaves the count");
  assert.deepEqual([...cloud.weights], [0, 0.5, 0.5, 0.5, 0, 0.5]);
});

test("hiding slot by slot matches the point rule and asks the outline once a cell", () => {
  const seed = bulbs.ORBIT_BULB_SEEDS.find((entry) => entry.period === 12);
  const { outlines, acceptedOutlines } = bulbs.appendOrbitBulbSheets(emptyParentMesh(), bulbGrid, [seed]);
  const reach = Math.max(...acceptedOutlines[0].outline.map((point) => Math.hypot(point.re - seed.re, point.im - seed.im)));
  const inside = { re: seed.re, im: seed.im, period: 12 };
  const alsoInside = { re: seed.re + reach * 0.05, im: seed.im, period: 12 };
  const outside = { re: seed.re + reach * 1.01, im: seed.im, period: 12 };
  const otherPeriod = { re: seed.re, im: seed.im, period: 10 };
  const short = { re: seed.re, im: seed.im, period: 4 };
  const chaotic = { re: seed.re, im: seed.im, period: 0 };
  const sampleCount = 48;
  const slots = [
    [inside, outside, alsoInside, short],
    [otherPeriod, inside],
    [chaotic],
    [outside, inside],
  ];
  const slotCount = slots.length;
  const total = slotCount * sampleCount;
  const cloud = {
    positions: new Float32Array(total * 3),
    periods: new Float32Array(total),
    weights: new Float32Array(total),
    sampleIndices: new Float32Array(total).fill(sampleCount),
    sampleCount,
    slotCount,
  };
  slots.forEach((cells, slot) => {
    let row = 0;
    for (const cell of cells) {
      for (let sample = 0; sample < (cell.period || sampleCount); sample += 1, row += 1) {
        const point = row * slotCount + slot;
        cloud.positions.set([cell.re, cell.im, sample], point * 3);
        cloud.periods[point] = cell.period;
        cloud.weights[point] = 0.5;
        cloud.sampleIndices[point] = sample;
      }
    }
  });
  const zeroWeight = 0;
  const idle = 5 * slotCount;
  cloud.weights[zeroWeight] = 0;
  cloud.sampleIndices[idle] = sampleCount;

  const byPoint = { ...cloud, weights: cloud.weights.slice() };
  const hidden = paced.runSteps(hybridDetail.hideBulbSheetPointsSteps(byPoint, outlines));
  assert.equal(hidden, 4 * 12 - 2, "the four cells inside, less the idle and the zero-weight row");

  let lookups = 0;
  const counted = {
    contains(re, im, period) {
      lookups += 1;
      return outlines.contains(re, im, period);
    },
  };
  for (let slot = 0; slot < slotCount; slot += 1) {
    hybridDetail.hideBulbSheetSlotPoints(cloud, counted, slot);
  }
  for (let point = 0; point < total; point += 1) {
    assert.equal(cloud.weights[point], byPoint.weights[point], `slot ${point % slotCount}, row ${Math.floor(point / slotCount)}`);
  }
  assert.equal(cloud.weights[idle], 0.5, "an idle row is left alone");
  assert.equal(lookups, 7, "one lookup for each cell of a cycle longer than eight");
});

test("a rejected bulb adds no triangles and hides no points", () => {
  const good = bulbs.ORBIT_BULB_SEEDS[0];
  const bad = { re: 0.9, im: 0.9, period: 9 };
  const result = bulbs.appendOrbitBulbSheets(emptyParentMesh(), bulbGrid, [good, bad]);
  assert.deepEqual(result.rejected.map((entry) => entry.reason), ["unsolved"]);
  assert.equal(result.accepted.length, 1);
  assert.equal(result.outlines.contains(bad.re, bad.im, 9), false);
  const sites = [
    { re: good.re, im: good.im, period: 9 },
    { re: bad.re, im: bad.im, period: 9 },
    { re: -0.1, im: 0.1, period: 1 },
  ];
  const { cloud, stats } = runDetail(sites, { outlines: result.outlines, raised: 0 });
  assert.equal(stats.suppressed, DETAIL_ROWS, "only the accepted bulb's points give way");
  const entries = entriesOf(cloud);
  assert.equal(entries.filter((entry) => entry.re === Math.fround(good.re)).length, 0);
  const near = (entry, seed) => Math.abs(entry.re - seed.re) < 0.01 && Math.abs(entry.im - seed.im) < 0.01;
  assert.equal(entries.filter((entry) => near(entry, bad)).length, 9, "the rejected bulb's cycle stays drawn");
});

test("bulbs past the triangle ceiling are rejected and the parent mesh is kept", () => {
  const room = 1000;
  const parent = emptyParentMesh(surface.ORBIT_SURFACE_TRIANGLE_LIMIT - room);
  const result = bulbs.appendOrbitBulbSheets(parent, bulbGrid);
  assert.equal(result.accepted.length, 0);
  assert.equal(result.rejected.length, 40);
  assert.ok(result.rejected.every((entry) => entry.reason === "triangle-ceiling"));
  assert.equal(result.mesh.indices.length, parent.indices.length);
  assert.ok(result.mesh.indices.length / 3 <= surface.ORBIT_SURFACE_TRIANGLE_LIMIT);
  const seed = bulbs.ORBIT_BULB_SEEDS[0];
  assert.equal(result.outlines.contains(seed.re, seed.im, seed.period), false);
});

test("the boundary corrector keeps its unit-radius default and reaches into the multiplier disk", () => {
  const unit = curves.correctOrbitSurfaceBoundaryPoint(1, Math.PI, { re: -0.5, im: 0 }, { re: -0.75, im: 0 });
  const explicit = curves.correctOrbitSurfaceBoundaryPoint(1, Math.PI, { re: -0.5, im: 0 }, { re: -0.75, im: 0 }, undefined, undefined, 1);
  assert.deepEqual(unit, explicit);
  const inside = curves.correctOrbitSurfaceBoundaryPoint(1, Math.PI, { re: -0.5, im: 0 }, { re: -0.75, im: 0 }, 1e-12, 24, 0.5);
  // Period 1 multiplier 2z = -0.5 at z = -0.25, c = z - z^2 = -0.3125.
  assert.ok(Math.abs(inside.c.re + 0.3125) < 1e-9 && Math.abs(inside.c.im) < 1e-9);
  assert.throws(() => curves.correctOrbitSurfaceBoundaryPoint(1, 0, { re: 0, im: 0 }, { re: 0, im: 0 }, 1e-12, 24, 1.5));
});

// A frame clock driven by hand: frame() runs the callbacks queued before it,
// as the browser runs one animation frame.
function manualFrames() {
  let nextHandle = 1;
  const queued = new Map();
  const cancelled = [];
  return {
    clock: {
      request(callback) {
        const handle = nextHandle;
        nextHandle += 1;
        queued.set(handle, callback);
        return handle;
      },
      cancel(handle) {
        cancelled.push(handle);
        queued.delete(handle);
      },
    },
    frame() {
      const due = [...queued.values()];
      queued.clear();
      for (const callback of due) callback();
    },
    queuedCallbacks: () => [...queued.values()],
    queuedCount: () => queued.size,
    cancelled,
  };
}

test("the hybrid point pass waits for two presented frames and then runs once", () => {
  const frames = manualFrames();
  const gate = new orbit3d.PresentedFrameYield(() => true, frames.clock);
  let runs = 0;
  gate.schedule(1, () => { runs += 1; });
  assert.equal(gate.pending, true);
  frames.frame();
  assert.equal(runs, 0, "the sheets have been drawn once, not yet presented");
  frames.frame();
  assert.equal(runs, 1);
  assert.equal(gate.pending, false);
  frames.frame();
  frames.frame();
  assert.equal(runs, 1);
  assert.equal(frames.queuedCount(), 0, "no frame is held after the pass");
  assert.equal(gate.drain(), false);
});

test("a replacement build drops the stale pass, even from a frame callback already taken", () => {
  const frames = manualFrames();
  let generation = 1;
  const gate = new orbit3d.PresentedFrameYield((g) => g === generation, frames.clock);
  const order = [];
  gate.schedule(1, () => order.push("stale"));
  frames.frame();
  const [staleSecondFrame] = frames.queuedCallbacks();
  generation = 2;
  gate.schedule(2, () => order.push("current"));
  assert.equal(frames.cancelled.length, 1, "the stale frame request is cancelled");
  staleSecondFrame();
  assert.deepEqual(order, []);
  frames.frame();
  frames.frame();
  assert.deepEqual(order, ["current"]);

  // A generation that moves on without a new schedule still drops the pass.
  gate.schedule(2, () => order.push("superseded"));
  generation = 3;
  frames.frame();
  frames.frame();
  assert.deepEqual(order, ["current"]);
  assert.equal(gate.pending, false);
});

test("disposing while the sheets are shown cancels the queued frame and runs nothing", () => {
  const frames = manualFrames();
  const gate = new orbit3d.PresentedFrameYield(() => true, frames.clock);
  let runs = 0;
  gate.schedule(1, () => { runs += 1; });
  frames.frame();
  gate.cancel();
  assert.equal(frames.cancelled.length, 1);
  assert.equal(frames.queuedCount(), 0);
  frames.frame();
  frames.frame();
  assert.equal(runs, 0);
  assert.equal(gate.drain(), false);
});

test("a synchronous drain runs the pass at once and the later frames do nothing", () => {
  const frames = manualFrames();
  const gate = new orbit3d.PresentedFrameYield(() => true, frames.clock);
  let runs = 0;
  gate.schedule(1, () => { runs += 1; });
  assert.equal(gate.drain(), true);
  assert.equal(runs, 1);
  assert.equal(frames.queuedCount(), 0, "the drain cancels the frame it would have waited on");
  frames.frame();
  frames.frame();
  assert.equal(runs, 1);
  assert.equal(gate.drain(), false);
});

// The renderer's own finishBuild, cancelBuild and build predicate, bound to
// a stand-in for the WebGL state they never touch.
function buildLifecycle({ contextLost = false } = {}) {
  const frames = manualFrames();
  const renderer = Object.create(orbit3d.Orbit3DPointCloud.prototype);
  Object.assign(renderer, {
    gl: { isContextLost: () => contextLost },
    buildGeneration: 4,
    building: true,
    buildTimer: null,
    pendingSlice: null,
  });
  const isCurrentBuild = orbit3d.Orbit3DPointCloud.prototype.isCurrentBuild;
  renderer.sheetPresentation = new orbit3d.PresentedFrameYield(
    (generation) => isCurrentBuild.call(renderer, generation),
    frames.clock,
  );
  let cloudPasses = 0;
  // The hybrid build's last slice: the sheets go up, then the point pass
  // waits for them to be presented.
  renderer.pendingSlice = () => {
    renderer.pendingSlice = null;
    renderer.sheetPresentation.schedule(renderer.buildGeneration, () => {
      cloudPasses += 1;
      renderer.building = false;
    });
  };
  return { frames, renderer, cloudPasses: () => cloudPasses };
}

test("finishBuild drains the held point pass synchronously, exactly once", () => {
  const { frames, renderer, cloudPasses } = buildLifecycle();
  renderer.pendingSlice(8);
  assert.equal(renderer.building, true, "still loading while the sheets are shown");
  renderer.finishBuild();
  assert.equal(cloudPasses(), 1);
  assert.equal(renderer.building, false);
  frames.frame();
  frames.frame();
  assert.equal(cloudPasses(), 1);

  const fromSlice = buildLifecycle();
  fromSlice.renderer.finishBuild();
  assert.equal(fromSlice.cloudPasses(), 1, "a drain from the slices runs through the held pass");
  assert.equal(fromSlice.frames.queuedCount(), 0);
});

test("cancelBuild drops the held point pass and later frames upload nothing", () => {
  const { frames, renderer, cloudPasses } = buildLifecycle();
  renderer.pendingSlice(8);
  frames.frame();
  renderer.cancelBuild();
  assert.equal(renderer.buildGeneration, 5);
  assert.equal(renderer.building, false);
  frames.frame();
  frames.frame();
  renderer.finishBuild();
  assert.equal(cloudPasses(), 0);
});

test("a lost context drops the held pass and finishBuild returns instead of spinning", () => {
  const { frames, renderer, cloudPasses } = buildLifecycle({ contextLost: true });
  renderer.finishBuild();
  assert.equal(cloudPasses(), 0);
  assert.equal(renderer.building, true, "the canvas never claims a complete build");
  frames.frame();
  frames.frame();
  assert.equal(cloudPasses(), 0);
});

const near = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${message}: ${actual} against ${expected}`);

test("the sheets' light follows the share of the build's work done, eases toward it and never falls", () => {
  // What the sheets are due: a third for being shown, a third with the
  // sampling, a quarter with the layout, and never the whole while work is left.
  assert.equal(orbit3d.orbit3dSheetGoal(0, 0, null), 0);
  near(orbit3d.orbit3dSheetGoal(600, 0, null), 0.175, "half their own share");
  near(orbit3d.orbit3dSheetGoal(1200, 0, null), 0.35, "their own share");
  near(orbit3d.orbit3dSheetGoal(9000, 0, null), 0.35, "no more for waiting alone");
  near(orbit3d.orbit3dSheetGoal(1200, 0.5, null), 0.525, "half the sampling");
  near(orbit3d.orbit3dSheetGoal(1200, 1, null), 0.7, "the sampling submitted");
  near(orbit3d.orbit3dSheetGoal(1200, 0, 0), 0.7, "the sampling done");
  near(orbit3d.orbit3dSheetGoal(1200, 0, 1000), 0.825, "half the layout");
  near(orbit3d.orbit3dSheetGoal(60000, 1, 60000), 0.95, "work is still left");
  for (let tenth = 0; tenth < 10; tenth += 1) {
    assert.ok(
      orbit3d.orbit3dSheetGoal(800, (tenth + 1) / 10, null) > orbit3d.orbit3dSheetGoal(800, tenth / 10, null),
      "more work done is more light due",
    );
  }

  // The light itself, a frame at a time toward a build with nothing left.
  assert.equal(orbit3d.ORBIT3D_SHEET_FADE_MS, 2200);
  const light = new orbit3d.SheetLight();
  assert.equal(light.step(0, 1), 0, "the first frame is dark");
  let previous = 0;
  let at150 = 0;
  let wholeAt = null;
  for (let ms = 10; ms <= 4000; ms += 10) {
    const now = light.step(10, 1);
    assert.ok(now >= previous, `never falls, at ${ms} ms`);
    assert.ok(now - previous <= 10 / orbit3d.ORBIT3D_SHEET_FADE_MS + 0.0051, `no jump at ${ms} ms`);
    if (ms === 150) at150 = now;
    if (wholeAt === null && now === 1) wholeAt = ms;
    previous = now;
  }
  assert.ok(at150 > 0 && at150 < 0.15, `still faint after 150 ms: ${at150}`);
  assert.ok(wholeAt !== null && wholeAt >= 2100, `whole no sooner than the fade allows: ${wholeAt}`);
  assert.equal(light.step(10, 1), 1);

  // A goal that stands still holds the light below it; one that drops leaves it where it was.
  const held = new orbit3d.SheetLight();
  for (let ms = 0; ms < 6000; ms += 10) held.step(10, 0.35);
  const plateau = held.step(10, 0.35);
  assert.ok(plateau > 0.34 && plateau <= 0.35, `waits at the light it is due: ${plateau}`);
  for (let ms = 0; ms < 2000; ms += 10) assert.equal(held.step(10, 0), plateau, "never falls");
  for (let ms = 0; ms < 6000; ms += 10) held.step(10, 0.95);
  assert.ok(held.step(10, 0.95) < 1, "not whole while work is left");
  for (let ms = 0; ms < 3000; ms += 10) held.step(10, 1);
  assert.equal(held.step(10, 1), 1, "whole once the build has nothing left");

  // The tone map's gamma is undone, so the light on screen follows the curve.
  assert.equal(orbit3d.orbit3dEnergyForLight(0), 0);
  near(orbit3d.orbit3dEnergyForLight(0.5), 0.5 ** 2.2, "half the light");
  assert.equal(orbit3d.orbit3dEnergyForLight(1), 1);
});

test("the share of points in is the square of the time over 5 s", () => {
  assert.equal(orbit3d.ORBIT3D_POINT_ARRIVAL_MS, 5000);
  const [startWhole, startBegun] = orbit3d.orbit3dPointArrival(0);
  assert.equal(startWhole, 0);
  assert.ok(startBegun > 0 && startBegun < 0.002, "next to nothing has begun on the first frame");
  const [earlyWhole] = orbit3d.orbit3dPointArrival(750);
  assert.ok(earlyWhole < 0.03, "well under half way after 750 ms");
  const [middleWhole, middleBegun] = orbit3d.orbit3dPointArrival(2500);
  near(middleWhole, 1 / 4, "the middle");
  near(middleBegun, ((2500 + orbit3d.ORBIT3D_POINT_RAMP_MS) / 5000) ** 2, "one ramp ahead");
  const [endWhole, endBegun] = orbit3d.orbit3dPointArrival(5000);
  assert.equal(endWhole, 1);
  assert.ok(endBegun > 1, "the last point in the order is whole at the end");
  assert.equal(orbit3d.orbit3dPointArrival(9000)[0], 1);
  let previous = -1;
  for (let ms = 0; ms <= 5000; ms += 50) {
    const [whole, begun] = orbit3d.orbit3dPointArrival(ms);
    assert.ok(whole > previous && begun > whole, `rising, with a ramp, at ${ms} ms`);
    previous = whole;
  }
});

test("the arrival order is a hash of the point's index and layers have a fractional edge", () => {
  const { pointVertex, surfaceVertex } = orbit3d.ORBIT3D_SHADER_SOURCES;
  assert.match(pointVertex, /arrivalOrder\(gl_VertexID\)/);
  assert.match(pointVertex, /clamp\(u_visibleIterations - a_sampleIndex, 0\.0, 1\.0\)/);
  assert.match(surfaceVertex, /clamp\(u_visibleIterations - a_rank, 0\.0, 1\.0\)/);
});

test("an arrival's clock starts on the frame after the one that first shows it", () => {
  const clock = new orbit3d.ArrivalClock();
  assert.equal(clock.firstFrameAt, null);
  assert.equal(clock.frame(1000), 0);
  assert.equal(clock.firstFrameAt, 1000);
  assert.equal(clock.frame(1400), 0, "the first frame's own cost is not counted");
  assert.equal(clock.frame(1700), 300);
  clock.reset();
  assert.equal(clock.firstFrameAt, null);
  assert.equal(clock.frame(5000), 0);
});

// The renderer's own arrival state on the stand-in buildLifecycle makes,
// started as a hybrid build starts it.
function arrivingBuild(options) {
  const lifecycle = buildLifecycle(options);
  Object.assign(lifecycle.renderer, {
    sheetArrival: new orbit3d.ArrivalClock(),
    pointArrival: new orbit3d.ArrivalClock(),
    fullPointCount: 0,
    detailRingCells: [],
    detailRingBoundedCells: [],
  });
  lifecycle.renderer.beginArrival();
  return lifecycle;
}

test("a build's sheets brighten with its work, its points ease in, and it reports building until they are whole", () => {
  const { renderer } = arrivingBuild();
  assert.equal(renderer.easedArrival, true);
  // The sampling begun beside the sheets is what their light follows.
  const pace = { sync: false, progress: 0 };
  renderer.sheetWait = { pace, doneAt: null };
  assert.equal(renderer.sheetFadeAt(100), 0);
  assert.equal(renderer.sheetFadeAt(116), 0, "the first frame's own cost is not counted");
  let previous = 0;
  const frame = (now) => {
    const fade = renderer.sheetFadeAt(now);
    assert.ok(fade >= previous, `the sheets never dim, at ${now} ms`);
    previous = fade;
    return fade;
  };
  for (let now = 132; now <= 4116; now += 16) frame(now);
  assert.ok(previous > 0.3 && previous <= 0.35, `a third of the light with no sampling done: ${previous}`);
  assert.equal(renderer.pointPassHeld(1000), true, "the points wait for sheets short of their light");
  assert.equal(renderer.pointPassHeld(2499), true);
  assert.equal(renderer.pointPassHeld(2500), false, "but no longer than 2.4 s from the sheets' first frame");
  pace.progress = 1;
  for (let now = 4132; now <= 8116; now += 16) frame(now);
  assert.ok(previous > 0.65 && previous <= 0.7, `two thirds with the sampling submitted: ${previous}`);
  renderer.sheetWait.doneAt = 8116;
  for (let now = 8132; now <= 14116; now += 16) frame(now);
  assert.ok(previous > 0.9 && previous < 1, `nearly whole while the points are laid out: ${previous}`);

  renderer.building = false;
  renderer.fullPointCount = 1000;
  assert.deepEqual(renderer.pointArrivalAt(20000).map((share) => share > 0), [false, true]);
  renderer.pointArrivalAt(20016);
  near(renderer.pointArrivalAt(22516)[0], 1 / 4, "the points' middle");
  assert.equal(renderer.stats.building, true, "the cloud is uploaded but still arriving");
  assert.equal(renderer.stats.pointsArriving, true);
  assert.equal(renderer.ready, true, "ready keeps its meaning");
  for (let now = 14132; now <= 17116; now += 16) frame(now);
  assert.equal(previous, 1, "the sheets are whole once the build has nothing left");
  assert.deepEqual(renderer.pointArrivalAt(25016), [0, 0], "whole: the shader's window closes");
});

test("the point pass waits for sheets short of their light, at most 2.4 s, and not for sheets never drawn", () => {
  assert.equal(orbit3d.ORBIT3D_POINT_PASS_MAX_WAIT_MS, 2400);
  assert.equal(orbit3d.orbit3dPointPassHeld(null, 0), false);
  assert.equal(orbit3d.orbit3dPointPassHeld(0, 0), true);
  assert.equal(orbit3d.orbit3dPointPassHeld(640, 1), true);
  assert.equal(orbit3d.orbit3dPointPassHeld(650, 2), false);
  assert.equal(orbit3d.orbit3dPointPassHeld(2399, 0), true);
  assert.equal(orbit3d.orbit3dPointPassHeld(orbit3d.ORBIT3D_POINT_PASS_MAX_WAIT_MS, 0), false);
});

test("the held point pass runs once when its hold lets go, and a replaced build, a lost context and a cancel drop it", () => {
  const frames = manualFrames();
  let generation = 1;
  let held = true;
  let runs = 0;
  const gate = new orbit3d.PresentedFrameYield((g) => g === generation, frames.clock);
  gate.schedule(1, () => { runs += 1; }, () => held);
  for (let frame = 0; frame < 6; frame += 1) frames.frame();
  assert.equal(runs, 0);
  assert.equal(frames.queuedCount(), 1, "one frame request while it is held");
  held = false;
  frames.frame();
  assert.equal(runs, 1);
  assert.equal(frames.queuedCount(), 0);
  frames.frame();
  assert.equal(runs, 1);

  held = true;
  gate.schedule(1, () => { runs += 1; }, () => held);
  frames.frame();
  frames.frame();
  generation = 2;
  frames.frame();
  frames.frame();
  assert.equal(runs, 1, "a build that is no longer current is dropped, not held");
  assert.equal(frames.queuedCount(), 0);
  assert.equal(gate.pending, false);

  gate.schedule(2, () => { runs += 1; }, () => held);
  frames.frame();
  frames.frame();
  frames.frame();
  gate.cancel();
  assert.equal(frames.queuedCount(), 0);
  frames.frame();
  assert.equal(runs, 1);

  gate.schedule(2, () => { runs += 1; }, () => held);
  frames.frame();
  frames.frame();
  assert.equal(gate.drain(), true, "a drain does not wait on the hold");
  assert.equal(runs, 2);
  assert.equal(frames.queuedCount(), 0);
  assert.equal(gate.drain(), false);

  const lost = buildLifecycle({ contextLost: true });
  let lostRuns = 0;
  lost.renderer.sheetPresentation.schedule(4, () => { lostRuns += 1; }, () => true);
  for (let frame = 0; frame < 4; frame += 1) lost.frames.frame();
  assert.equal(lostRuns, 0);
  assert.equal(lost.frames.queuedCount(), 0, "a lost context stops the wait");
});

test("reduced motion shows sheets and points whole on their first frame, with no wait", () => {
  const hadWindow = Object.hasOwn(globalThis, "window");
  const previous = globalThis.window;
  globalThis.window = { matchMedia: (query) => ({ matches: query.includes("prefers-reduced-motion: reduce") }) };
  try {
    const { renderer } = arrivingBuild();
    assert.equal(renderer.easedArrival, false);
    assert.equal(renderer.sheetFadeAt(100), 1);
    assert.equal(renderer.pointPassHeld(100), false);
    renderer.building = false;
    renderer.fullPointCount = 1000;
    assert.deepEqual(renderer.pointArrivalAt(100), [0, 0]);
    assert.equal(renderer.stats.building, false);
    assert.equal(renderer.stats.pointsArriving, false);
  } finally {
    if (hadWindow) globalThis.window = previous;
    else delete globalThis.window;
  }
});

test("finishBuild ends the easing: no wait for the fade, everything whole at once", () => {
  const { frames, renderer } = arrivingBuild();
  let pointPasses = 0;
  renderer.pendingSlice = () => {
    renderer.pendingSlice = null;
    renderer.sheetPresentation.schedule(
      renderer.buildGeneration,
      () => {
        pointPasses += 1;
        renderer.building = false;
        renderer.fullPointCount = 1000;
      },
      () => renderer.pointPassHeld(200),
    );
  };
  renderer.pendingSlice(8);
  assert.equal(renderer.sheetFadeAt(100), 0);
  frames.frame();
  frames.frame();
  frames.frame();
  assert.equal(pointPasses, 0, "held while the sheets fade");
  renderer.finishBuild();
  assert.equal(pointPasses, 1);
  assert.equal(renderer.building, false);
  assert.equal(frames.queuedCount(), 0);
  assert.equal(renderer.sheetFadeAt(120), 1);
  assert.deepEqual(renderer.pointArrivalAt(120), [0, 0]);
  assert.equal(renderer.stats.building, false);
  assert.equal(renderer.stats.pointsArriving, false);
});

test("one frame carries at most 0.1 s of camera, sweep and reveal motion", () => {
  assert.equal(orbit3d.ORBIT3D_MAX_FRAME_MOTION_SECONDS, 0.1);
  assert.equal(orbit3d.orbit3dFrameMotion(1 / 60), 1 / 60);
  assert.equal(orbit3d.orbit3dFrameMotion(0.1), 0.1);
  assert.equal(orbit3d.orbit3dFrameMotion(4.9), 0.1, "a busy frame pauses the motion");
  assert.equal(orbit3d.orbit3dFrameMotion(0), 0);
  assert.equal(orbit3d.orbit3dFrameMotion(-1), 0);
});

// A page's clock driven by hand, for a paced run: frames, timers and queued
// slices run only when the test says so.
function manualPage() {
  let nextHandle = 1;
  let now = 0;
  const frames = new Map();
  const timers = new Map();
  const queued = [];
  return {
    clock: {
      now: () => now,
      requestFrame(run) { frames.set(nextHandle, run); nextHandle += 1; return nextHandle - 1; },
      cancelFrame(handle) { frames.delete(handle); },
      setTimer(run) { timers.set(nextHandle, run); nextHandle += 1; return nextHandle - 1; },
      clearTimer(handle) { timers.delete(handle); },
      queue(run) { queued.push(run); },
    },
    frame(ms = 16) {
      now += ms;
      const due = [...frames.values()];
      frames.clear();
      for (const run of due) run();
    },
    slices() {
      let ran = 0;
      while (queued.length > 0 && ran < 10000) { queued.shift()(); ran += 1; }
      return ran;
    },
    pending: () => frames.size + timers.size + queued.length,
  };
}

test("a paced run works between frames, and a step that throws stops it for good", () => {
  const page = manualPage();
  const done = [];
  const failures = [];
  const steps = function* () {
    done.push("first");
    yield "chunk";
    done.push("second");
    yield "frame";
    done.push("third");
    throw new Error("a step failed");
  };
  const run = new paced.PacedRun(steps(), { sync: false }, () => true, (error) => failures.push(error.message), page.clock);
  assert.deepEqual(done, [], "nothing runs before the first frame");
  page.frame();
  page.slices();
  assert.deepEqual(done, ["first", "second"], "chunks follow one another; a frame step waits");
  assert.equal(run.running, true);
  page.frame();
  page.slices();
  assert.deepEqual(done, ["first", "second", "third"]);
  assert.deepEqual(failures, ["a step failed"], "the failure is reported once");
  assert.equal(run.running, false);
  assert.equal(page.pending(), 0, "no frame, timer or slice is left scheduled");
  page.frame();
  page.frame();
  assert.equal(page.slices(), 0);
  assert.deepEqual(failures, ["a step failed"]);
  assert.equal(run.finish(), false, "nothing is left to drain");

  // A throw while a drain runs the steps straight through is reported the same way.
  const drained = [];
  const failing = function* () {
    yield "frame";
    throw new Error("failed in the drain");
  };
  const other = new paced.PacedRun(failing(), { sync: false }, () => true, (error) => drained.push(error.message), page.clock);
  assert.equal(other.finish(), true);
  assert.deepEqual(drained, ["failed in the drain"]);
  assert.equal(other.running, false);
  assert.equal(page.pending(), 0);

  // A run whose build is no longer current drops its steps and schedules nothing.
  let current = true;
  let released = 0;
  const holding = function* () {
    try {
      for (;;) yield "frame";
    } finally {
      released += 1;
    }
  };
  const stale = new paced.PacedRun(holding(), { sync: false }, () => current, () => assert.fail("no failure"), page.clock);
  page.frame();
  current = false;
  page.frame();
  assert.equal(stale.running, false);
  assert.equal(released, 1, "what the steps held is released");
  assert.equal(page.pending(), 0);
});

test("finishBuild drains a paced point pass at once: no wait for the sheets, full strength on the next frame", () => {
  const { renderer } = arrivingBuild();
  const page = manualPage();
  let waited = 0;
  let passes = 0;
  renderer.sheetFadeAt(100);
  const pace = { sync: false };
  // The point pass as the build writes it: its work, then the wait for the sheets' light.
  const pass = function* () {
    yield "chunk";
    while (!pace.sync && renderer.pointPassHeld(200)) {
      waited += 1;
      yield "frame";
    }
    passes += 1;
    renderer.building = false;
    renderer.fullPointCount = 1000;
  };
  renderer.pointPass = new paced.PacedRun(pass(), pace, () => true, () => assert.fail("no failure"), page.clock);
  for (let frame = 0; frame < 5; frame += 1) {
    page.frame();
    page.slices();
  }
  assert.equal(passes, 0, "held while the sheets brighten");
  const waitedBefore = waited;
  assert.ok(waitedBefore >= 4);
  renderer.finishBuild();
  assert.equal(passes, 1);
  assert.equal(waited, waitedBefore, "the drain adds no wait");
  assert.equal(renderer.building, false);
  assert.equal(page.pending(), 0, "the pacing loop has stopped");
  assert.equal(renderer.sheetFadeAt(120), 1);
  assert.deepEqual(renderer.pointArrivalAt(120), [0, 0]);
  assert.equal(renderer.stats.building, false);
  assert.equal(renderer.stats.pointsArriving, false);
});

test("cancelBuild stops the workers and both paced runs, and a late slice does nothing", () => {
  const { renderer } = arrivingBuild();
  const page = manualPage();
  let stopped = 0;
  let steps = 0;
  const work = function* () {
    for (;;) {
      steps += 1;
      yield "frame";
    }
  };
  renderer.stopWorkers = () => { stopped += 1; };
  renderer.pointPass = new paced.PacedRun(work(), { sync: false }, () => true, () => assert.fail("no failure"), page.clock);
  renderer.cloudPass = new paced.PacedRun(work(), { sync: false }, () => true, () => assert.fail("no failure"), page.clock);
  page.frame();
  assert.equal(steps, 2);
  renderer.cancelBuild();
  assert.equal(stopped, 1, "the workers are terminated");
  assert.equal(renderer.stopWorkers, null);
  assert.equal(renderer.pointPass, null);
  assert.equal(renderer.cloudPass, null);
  assert.equal(page.pending(), 0, "pending slices are dropped");
  page.frame();
  page.slices();
  assert.equal(steps, 2);
});

test("the steady frame interval is a median, which one slow frame cannot move", () => {
  const pulse = new paced.FramePulse();
  assert.ok(Math.abs(pulse.baselineMs - 1000 / 60) < 1e-9, "60 Hz until frames say otherwise");
  for (let frame = 0; frame < 40; frame += 1) pulse.record(16.7);
  assert.equal(pulse.baselineMs, 16.7);
  const mark = pulse.count;
  assert.equal(pulse.worstSince(mark), 0, "no frame since the mark");
  pulse.record(500);
  assert.equal(pulse.baselineMs, 16.7, "one slow frame leaves the baseline where it was");
  assert.equal(pulse.worstSince(mark), 500);
  pulse.record(16.7);
  assert.equal(pulse.worstSince(mark), 500);
  assert.equal(pulse.worstSince(pulse.count - 1), 16.7, "an earlier frame's lateness is not a later tile's");
  for (let frame = 0; frame < 14; frame += 1) pulse.record(33.4);
  assert.equal(pulse.baselineMs, 16.7, "a run shorter than half the window does not move it either");
  for (let frame = 0; frame < 4; frame += 1) pulse.record(33.4);
  assert.equal(pulse.baselineMs, 33.4, "a page that settles at another rate does");
  const fast = new paced.FramePulse();
  for (let frame = 0; frame < 40; frame += 1) fast.record(2);
  assert.equal(fast.baselineMs, 8, "never taken as faster than 120 Hz");
});

test("a sampling tile shrinks for its own lateness only: one slow frame does not shrink it, sustained lateness does, and it recovers", () => {
  const LEAST = 1000;
  const MOST = 8000;
  const frame = 16.7;
  // A tile's flight is seen a frame at a time: back at the first look, or the fifth.
  const prompt = (work, worstFrameMs = frame) =>
    ({ work, flightMs: frame, worstFrameMs, baselineMs: frame });
  const pacing = paced.firstTilePacing(LEAST);
  assert.deepEqual(pacing, { work: LEAST, growth: 1.5, lateTiles: 0 });

  // On time: grows quickly at first, up to the most.
  paced.paceTile(pacing, prompt(pacing.work), LEAST, MOST);
  assert.equal(pacing.work, 1500);
  paced.paceTile(pacing, prompt(pacing.work), LEAST, MOST);
  assert.equal(pacing.work, 2250);

  // One slow frame beside a tile that was back promptly: something else's doing.
  paced.paceTile(pacing, prompt(pacing.work, 500), LEAST, MOST);
  assert.equal(pacing.work, 2250, "one slow frame does not shrink the tile");
  assert.equal(pacing.growth, 1.5);
  paced.paceTile(pacing, prompt(pacing.work), LEAST, MOST);
  assert.equal(pacing.work, 3375, "and the next tile on time grows as before");
  assert.equal(pacing.lateTiles, 0);

  // Late frames for a second tile running: sustained, so the tile gives way.
  paced.paceTile(pacing, prompt(pacing.work, 40), LEAST, MOST);
  assert.equal(pacing.work, 3375);
  paced.paceTile(pacing, prompt(pacing.work, 40), LEAST, MOST);
  assert.equal(pacing.work, Math.floor(3375 * 0.6), "sustained lateness shrinks it");
  assert.equal(pacing.growth, 1.15, "and it edges up from then on");

  // Recovery: on time again, it grows back, slowly.
  const shrunk = pacing.work;
  paced.paceTile(pacing, prompt(pacing.work), LEAST, MOST);
  assert.equal(pacing.work, Math.ceil(shrunk * 1.15));
  for (let tile = 0; tile < 40; tile += 1) paced.paceTile(pacing, prompt(pacing.work), LEAST, MOST);
  assert.equal(pacing.work, MOST, "up to the most and no further");

  // A tile slow to come back was too large whatever the frames did, and gives way at once.
  paced.paceTile(pacing, { work: pacing.work, flightMs: 5 * frame, worstFrameMs: frame, baselineMs: frame }, LEAST, MOST);
  assert.equal(pacing.work, Math.floor(MOST * 0.6));
  for (let tile = 0; tile < 20; tile += 1) {
    paced.paceTile(pacing, { work: pacing.work, flightMs: 5 * frame, worstFrameMs: 90, baselineMs: frame }, LEAST, MOST);
  }
  assert.equal(pacing.work, LEAST, "down to the least and no further");

  // Back after three frames, with frames on time: neither too large nor room for more.
  paced.paceTile(pacing, { work: 4000, flightMs: 3 * frame, worstFrameMs: frame, baselineMs: frame }, LEAST, MOST);
  assert.equal(pacing.work, LEAST);

  // No frame fell in the tile's flight: nothing was late.
  const quiet = paced.firstTilePacing(LEAST);
  paced.paceTile(quiet, { work: LEAST, flightMs: 4, worstFrameMs: 0, baselineMs: frame }, LEAST, MOST);
  assert.equal(quiet.work, 1500);
});

test("the sheet build gives the same sheets and sites run whole, or split across builds, sliced and resumed", () => {
  const job = {
    inputWidth: 256,
    inputHeight: 256,
    sampleCount: 8,
    warmupIterations: 200,
    orbitScale: 0.56,
    pixelsPerWorld: 900 / (2 * 0.35 * Math.tan(Math.PI / 4.8 / 2)),
    bulbSheets: true,
  };
  const digest = (stage, scans) => {
    const hash = crypto.createHash("sha256");
    const arrays = [
      ...Object.values(stage.mesh),
      ...Object.values(stage.fields),
      stage.meshPeriods,
      stage.bandBaseCells,
      stage.chaoticBaseCells,
      ...Object.values(scans.band),
      ...Object.values(scans.cloud),
    ];
    for (const array of arrays) {
      hash.update(new Uint8Array(array.buffer, array.byteOffset, array.byteLength));
    }
    const { fields, mesh, meshPeriods, bandBaseCells, chaoticBaseCells, meshMs, ...plain } = stage;
    hash.update(JSON.stringify(plain));
    return hash.digest("hex");
  };

  const whole = orbitSheets.createSheetBuild(job);
  const wholeStage = whole.runSheets(Number.POSITIVE_INFINITY);
  assert.equal(wholeStage.meshFailed, false);
  assert.ok(wholeStage.mesh.indices.length > 100_000, "a mesh was built");
  assert.ok(wholeStage.bulbOutlines.length > 0, "with bulb sheets");
  assert.equal(orbitSheets.sheetParentMesh(wholeStage).indices.length, wholeStage.parentIndices);
  const wholeScans = whole.runScans(Number.POSITIVE_INFINITY);
  assert.ok(wholeScans.band.interiors.length > 0 && wholeScans.cloud.interiors.length > 0);
  const expected = digest(wholeStage, wholeScans);

  // As the workers run it: three builds share the coarse rows, the first
  // takes the others' and builds the sheets a slice at a time.
  const lead = orbitSheets.createSheetBuild(job);
  lead.sampleRows(0, 3);
  lead.adoptRows([1, 2].map((index) => {
    const helper = orbitSheets.createSheetBuild(job);
    helper.sampleRows(index, 3);
    const rows = helper.packRows(index, 3);
    return structuredClone(rows, { transfer: orbitSheets.sheetRowsTransfer(rows) });
  }));
  let stage = lead.runSheets(8);
  let slices = 1;
  while (!stage) {
    stage = lead.runSheets(8);
    slices += 1;
  }
  assert.ok(slices > 3, "the build really was sliced");
  // The stage crosses to the page, which finds the sites from it alone.
  const message = orbitSheets.sheetStageMessage(stage);
  const received = structuredClone(message.stage, { transfer: message.transfer });
  const resumed = orbitSheets.createSheetBuild(job, received);
  assert.equal(resumed.runSheets(0), received, "a resumed build has its sheets");
  let scans = resumed.runScans(8);
  while (!scans) scans = resumed.runScans(8);
  assert.equal(digest(received, scans), expected);
  // And the worker, which kept its own copy of what the scans read, finds the same.
  const leadScans = lead.runScans(Number.POSITIVE_INFINITY);
  assert.deepEqual(leadScans.band.xy, scans.band.xy);
  assert.deepEqual(leadScans.cloud.samples, scans.cloud.samples);
});
