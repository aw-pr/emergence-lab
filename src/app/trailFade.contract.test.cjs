const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

const ROOT = resolve(__dirname, "../..");

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/185-boids-trail-fade-by-time.md
const skip = process.env.TRAIL_185 !== "1" && "set TRAIL_185=1";
const MODULE_PATH = resolve(ROOT, ".test-build/app/trailFade.js");
const PRESETS_PATH = resolve(ROOT, ".test-build/app/savedPresets.js");
const fadeFor = (...args) => require(MODULE_PATH).trailFadeFor(...args);
const opts = (trailFade) => ({ dotSize: 2, trailFade, bloom: 0.3 });
const TOLERANCE = 1e-12;
const near = (actual, expected, label) => {
  assert.equal(typeof actual, "number", `${label}: a number`);
  assert.ok(Number.isFinite(actual), `${label}: finite`);
  assert.ok(Math.abs(actual - expected) <= TOLERANCE, `${label}: expected ${expected}, got ${actual}`);
};
const source = (relativePath) => readFileSync(resolve(ROOT, relativePath), "utf8");

test("185 at exactly 60 frames a second the factor is today's, bit for bit", { skip }, () => {
  for (const fade of [0.93, 0.5, 0.9, 0.97, 0.985, 0.0001]) {
    assert.equal(fadeFor("particle", opts(fade), 1 / 60), fade, `fade ${fade} at 1/60 s`);
  }
  assert.equal(fadeFor("particle", opts(0.99), 1 / 60), 0.985, "the 0.985 cap still applies to the setting");
  assert.equal(fadeFor("particle", opts(1), 1 / 60), 0.985, "a setting of 1 is capped at 0.985");
});

test("185 a frame with no usable elapsed time fades exactly as today", { skip }, () => {
  for (const seconds of [undefined, 0, -0.016, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(fadeFor("particle", opts(0.93), seconds), 0.93, `frame seconds ${String(seconds)}`);
    assert.equal(fadeFor("particle", opts(0.99), seconds), 0.985, `capped, frame seconds ${String(seconds)}`);
  }
  assert.equal(fadeFor("particle", opts(0.93)), 0.93, "argument omitted");
});

test("185 at 30 frames a second it is the square, at 120 the square root", { skip }, () => {
  near(fadeFor("particle", opts(0.93), 1 / 30), 0.8649, "0.93 at 1/30 s");
  near(fadeFor("particle", opts(0.93), 1 / 120), 0.9643650760992956, "0.93 at 1/120 s");
  near(fadeFor("particle", opts(0.9), 1 / 30), 0.81, "0.9 at 1/30 s");
  near(fadeFor("particle", opts(0.5), 1 / 120), 0.7071067811865476, "0.5 at 1/120 s");
  near(fadeFor("particle", opts(0.985), 1 / 30), 0.970225, "0.985 at 1/30 s");
  near(fadeFor("particle", opts(0.985), 1 / 120), 0.9924716620639604, "0.985 at 1/120 s (above the cap, by design)");
  near(fadeFor("particle", opts(0.99), 1 / 30), 0.970225, "the cap applies before the time scaling");
});

test("185 other frame rates follow the same per-second law", { skip }, () => {
  near(fadeFor("particle", opts(0.93), 1 / 144), 0.9702148000189253, "0.93 at 1/144 s");
  near(fadeFor("particle", opts(0.93), 1 / 90), 0.9527712249704606, "0.93 at 1/90 s");
  near(fadeFor("particle", opts(0.93), 1 / 24), 0.8340793543182808, "0.93 at 1/24 s");
  near(fadeFor("particle", opts(0.93), 0.05), 0.804357, "0.93 at 0.05 s");
  const seconds = [1 / 240, 1 / 144, 1 / 120, 1 / 60, 1 / 30, 1 / 24, 0.05, 0.1];
  const factors = seconds.map((s) => fadeFor("particle", opts(0.93), s));
  for (let i = 1; i < factors.length; i += 1) {
    assert.ok(factors[i] < factors[i - 1], `a longer frame fades more: ${seconds[i]} s against ${seconds[i - 1]} s`);
  }
  for (const factor of factors) assert.ok(factor > 0 && factor < 1, `factor ${factor} inside (0, 1)`);
});

test("185 a long or stalled frame is clamped to a tenth of a second", { skip }, () => {
  for (const seconds of [0.1, 0.25, 1, 5, 3600]) {
    near(fadeFor("particle", opts(0.93), seconds), 0.6469901834490002, `0.93 at ${seconds} s`);
    near(fadeFor("particle", opts(0.97), seconds), 0.8329720049289998, `0.97 at ${seconds} s`);
  }
  assert.ok(fadeFor("particle", opts(0.93), 3600) > 0.6, "a stalled tab does not wipe the trail");
});

test("185 trails stay off outside particle mode and when the setting is off", { skip }, () => {
  for (const mode of ["grid", "field", "smooth", "fractal", "orbit3d"]) {
    for (const seconds of [undefined, 1 / 60, 1 / 30, 5]) {
      assert.equal(fadeFor(mode, opts(0.93), seconds), 0, `${mode} at ${String(seconds)}`);
    }
  }
  for (const fade of [0, -0.5, Number.NaN, Number.POSITIVE_INFINITY, undefined, "0.93"]) {
    for (const seconds of [undefined, 1 / 60, 1 / 30]) {
      assert.equal(fadeFor("particle", { dotSize: 2, trailFade: fade, bloom: 0 }, seconds), 0, `setting ${String(fade)} at ${String(seconds)}`);
    }
  }
});

test("185 no default changes: Boids opens at 0.93, Particle Life at 0", { skip }, () => {
  const { defaultDisplayOptionsFor } = require(PRESETS_PATH);
  assert.deepEqual(defaultDisplayOptionsFor("boids"), { dotSize: 2, trailFade: 0.93, bloom: 0.3 });
  assert.deepEqual(defaultDisplayOptionsFor("particle-life"), { dotSize: 2, trailFade: 0, bloom: 0.15 });
});

test("185 the WebGL renderer uses the shared module and the test build compiles it", { skip }, () => {
  const renderer = source("src/app/webglRenderer.ts");
  assert.match(renderer, /import\s*\{[^}]*\btrailFadeFor\b[^}]*\}\s*from\s*["']\.\/trailFade\.ts["']/, "webglRenderer.ts imports trailFadeFor from ./trailFade.ts");
  assert.doesNotMatch(renderer, /function\s+trailFadeFor\s*\(/, "no private copy left in webglRenderer.ts");
  assert.match(renderer, /trailFadeFor\(\s*[^,()]+,\s*[^,()]+,\s*[^,()]+\)/, "the fade is computed with a frame-seconds argument");
  const forwarded = renderer.match(/\bframe\.frameSeconds\b/g) ?? [];
  assert.ok(forwarded.length >= 3, `each drawMappedState caller passes frame.frameSeconds (found ${forwarded.length})`);
  assert.match(source("src/app/rendererBackend.ts"), /\bframeSeconds\?\s*:\s*number\b/, "RendererBackendFrame has an optional frameSeconds");
  const tick = source("src/app/renderer.ts");
  assert.match(tick, /this\.draw\(\s*dt\s*\)/, "the tick hands its own dt to the draw it makes");
  assert.match(tick, /\bframeSeconds\b/, "the renderer puts it on the frame");
  assert.doesNotMatch(source("src/app/canvasRenderer.ts"), /trailFade\.ts/, "the canvas-2D fallback keeps its own fade");
  const include = JSON.parse(source("tsconfig.test.json")).include;
  assert.ok(Array.isArray(include) && include.includes("src/app/trailFade.ts"), "tsconfig.test.json lists src/app/trailFade.ts");
  assert.equal(include[0], "src/sims/**/kernel.ts", "kernels stay the first include entry");
});
// AUTOMETTA-CONTRACT-END
