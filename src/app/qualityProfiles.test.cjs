const assert = require("node:assert/strict");
const test = require("node:test");

const {
  classifyDeviceTier,
  offersObstacleEditing,
  qualityProfileFor,
  tierCpuFallbackParamsFor,
  tierParamOverridesFor,
} = require("../../.test-build/app/qualityProfiles.js");

test("classifyDeviceTier: fine pointer is always desktop", () => {
  assert.equal(classifyDeviceTier(false, 320), "desktop");
  assert.equal(classifyDeviceTier(false, 2560), "desktop");
});

test("classifyDeviceTier: coarse pointer below 768 is phone, at or above is tablet", () => {
  assert.equal(classifyDeviceTier(true, 767), "phone");
  assert.equal(classifyDeviceTier(true, 768), "tablet");
  assert.equal(classifyDeviceTier(true, 1024), "tablet");
});

test("offersObstacleEditing: Boids offers obstacle editing only on desktop", () => {
  assert.equal(offersObstacleEditing("boids", "desktop"), true);
  assert.equal(offersObstacleEditing("boids", "tablet"), false);
  assert.equal(offersObstacleEditing("boids", "phone"), false);
});

test("qualityProfileFor: logistic-mandelbrot defaults to extreme on desktop", () => {
  const profile = qualityProfileFor("logistic-mandelbrot", "fractal", "desktop");
  assert.equal(profile.defaultPreset, "extreme");
});

test("qualityProfileFor: logistic-mandelbrot caps to ultra on tablet", () => {
  const profile = qualityProfileFor("logistic-mandelbrot", "fractal", "tablet");
  assert.equal(profile.defaultPreset, "ultra");
});

test("qualityProfileFor: logistic-mandelbrot is forced to performance on phone", () => {
  const profile = qualityProfileFor("logistic-mandelbrot", "fractal", "phone");
  assert.equal(profile.defaultPreset, "performance");
});

test("qualityProfileFor: an ULTRA_DEFAULTS sim caps to balanced on tablet", () => {
  const profile = qualityProfileFor("game-of-life", "grid", "tablet");
  assert.equal(profile.defaultPreset, "balanced");
});

test("qualityProfileFor: tablet Boids opens on Ultra with a Balanced CPU fallback", () => {
  const profile = qualityProfileFor("boids", "particle", "tablet");
  assert.equal(profile.defaultPreset, "ultra");
  assert.equal(profile.cpuFallbackPreset, "balanced");
});

test("qualityProfileFor: an ULTRA_DEFAULTS sim stays ultra on desktop", () => {
  const profile = qualityProfileFor("boids", "grid", "desktop");
  assert.equal(profile.defaultPreset, "ultra");
});

test("qualityProfileFor: lenia's performance default is untouched by the tablet cap", () => {
  const profile = qualityProfileFor("lenia", "grid", "tablet");
  assert.equal(profile.defaultPreset, "performance");
});

test("qualityProfileFor: heavy sims force down to performance on phone even from high", () => {
  const profile = qualityProfileFor("gray-scott", "grid", "phone");
  assert.equal(profile.defaultPreset, "performance");
  assert.equal(profile.cpuFallbackPreset, undefined);
});

test("qualityProfileFor: gray-scott defaults to ultra on desktop with a high CPU fallback", () => {
  const profile = qualityProfileFor("gray-scott", "field", "desktop");
  assert.equal(profile.defaultPreset, "ultra");
  assert.equal(profile.cpuFallbackPreset, "high");
});

test("qualityProfileFor: gray-scott's tablet cap also withdraws the CPU fallback", () => {
  const profile = qualityProfileFor("gray-scott", "field", "tablet");
  assert.equal(profile.defaultPreset, "balanced");
  assert.equal(profile.cpuFallbackPreset, undefined);
});

test("qualityProfileFor: other sims do not carry a CPU fallback preset", () => {
  for (const slug of ["boids", "belousov-zhabotinsky", "kuramoto-oscillators", "logistic-mandelbrot"]) {
    const profile = qualityProfileFor(slug, "field", "desktop");
    assert.equal(profile.cpuFallbackPreset, undefined, slug);
  }
});

test("qualityProfileFor: a balanced-default sim is unaffected by any tier", () => {
  for (const tier of ["desktop", "tablet", "phone"]) {
    const profile = qualityProfileFor("julia-set", "grid", tier);
    assert.equal(profile.defaultPreset, "balanced");
  }
});

test("qualityProfileFor: sandpile uses device pixels on desktop and Balanced elsewhere", () => {
  const desktop = qualityProfileFor("abelian-sandpile", "grid", "desktop");
  assert.equal(desktop.defaultPreset, "extreme");
  assert.equal(desktop.cpuFallbackPreset, "balanced");
  for (const tier of ["tablet", "phone"]) {
    const profile = qualityProfileFor("abelian-sandpile", "grid", tier);
    assert.equal(profile.defaultPreset, "balanced");
    assert.equal(profile.cpuFallbackPreset, undefined);
  }
});

test("tierParamOverridesFor: Boids keeps the desktop density on the smaller tablet and phone grids", () => {
  assert.deepEqual(tierParamOverridesFor("boids", "desktop"), {});
  assert.deepEqual(tierParamOverridesFor("boids", "tablet"), { boidCount: 21000 });
  assert.deepEqual(tierParamOverridesFor("boids", "phone"), { boidCount: 5000 });
});

test("tierCpuFallbackParamsFor: only tablet Boids takes the smaller CPU flock", () => {
  assert.deepEqual(tierCpuFallbackParamsFor("boids", "tablet"), { boidCount: 7000 });
  assert.deepEqual(tierCpuFallbackParamsFor("boids", "desktop"), {});
  assert.deepEqual(tierCpuFallbackParamsFor("boids", "phone"), {});
  assert.deepEqual(tierCpuFallbackParamsFor("game-of-life", "tablet"), {});
});

test("tierParamOverridesFor: logistic-Mandelbrot opens with edge glow 1 on tablet and phone, and tail refinement off on tablet", () => {
  assert.deepEqual(tierParamOverridesFor("logistic-mandelbrot", "desktop"), {});
  assert.deepEqual(tierParamOverridesFor("logistic-mandelbrot", "tablet"), { edgeGlow: 1, tailRefinement: 0 });
  assert.deepEqual(tierParamOverridesFor("logistic-mandelbrot", "phone"), { edgeGlow: 1 });
});

test("tierParamOverridesFor: other sims take no tier override", () => {
  for (const tier of ["desktop", "tablet", "phone"]) {
    assert.deepEqual(tierParamOverridesFor("particle-life", tier), {});
  }
});
