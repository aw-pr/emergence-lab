const test = require("node:test");
const assert = require("node:assert/strict");
const { sanitiseFractalShading } = require("../../.test-build/app/fractalShading.js");

const defaults = { shading: "lit", lightAngle: 135, relief: 1, gloss: 0.5, texture: 0.3 };

test("missing and malformed fractal preferences use factory values", () => {
  for (const raw of [undefined, null, "lit", {}, {
    shading: "shiny", lightAngle: 361, relief: -0.1, gloss: NaN, texture: "0.5",
  }]) assert.deepEqual(sanitiseFractalShading(raw), defaults);
});

test("a saved Flat choice survives the Lit default", () => {
  assert.equal(sanitiseFractalShading({ shading: "flat" }).shading, "flat");
});

test("restore valid preferences independently and match the slider increments", () => {
  const saved = { shading: "lit", lightAngle: 360, relief: 0, gloss: 1, texture: 0 };
  assert.deepEqual(sanitiseFractalShading(saved), saved);
  assert.deepEqual(sanitiseFractalShading({ ...saved, texture: Infinity, relief: 1.11 }),
    { ...saved, texture: defaults.texture, relief: 1.1 });
});
