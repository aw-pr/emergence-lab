const assert = require("node:assert/strict");
const test = require("node:test");

const { SelfSortingCellsKernel, selfTest } = require("../../../.test-build/sims/self-sorting-cells/kernel.js");

function make(params, width, height) {
  const kernel = new SelfSortingCellsKernel();
  kernel.init(width, height, params);
  return kernel;
}

function metrics(kernel) {
  const out = new Float32Array(5);
  kernel.readMetrics(out);
  return out;
}

function cells(kernel) {
  return {
    values: Array.from(kernel.cellValues),
    algotypes: Array.from(kernel.cellAlgotypes),
    frozen: Array.from(kernel.cellFrozen),
    state: Array.from(kernel.readState()),
  };
}

function runToComplete(kernel, bound) {
  for (let s = 1; s <= bound; s += 1) {
    kernel.step(1 / 60);
    if (kernel.isComplete()) return s;
  }
  return -1;
}

function nonDecreasing(values) {
  return values.every((value, index) => index === 0 || value >= values[index - 1]);
}

test("selfTest passes", () => {
  assert.equal(selfTest(), true);
});

test("destroy releases the buffers and a later init on the same instance is a fresh start", () => {
  const params = { algotypes: "all-three", frozenShare: 0.1, activationsPerCell: 1, seed: 13 };
  const kernel = make(params, 40, 6);
  for (let s = 0; s < 25; s += 1) kernel.step(1 / 60);
  kernel.applyImpulse(20, 3, 2, 1);
  kernel.destroy();
  assert.equal(kernel.readState().length, 0);
  assert.equal(kernel.cellValues.length, 0);
  assert.equal(kernel.cellAlgotypes.length, 0);
  assert.equal(kernel.cellFrozen.length, 0);
  assert.doesNotThrow(() => kernel.step(1 / 60));
  assert.doesNotThrow(() => kernel.applyImpulse(1, 1, 3, 1));

  kernel.init(40, 6, params);
  const fresh = make(params, 40, 6);
  assert.deepEqual(cells(kernel), cells(fresh), "same params after destroy reset rather than resume");
  assert.deepEqual(Array.from(metrics(kernel)), Array.from(metrics(fresh)));
  for (let s = 0; s < 25; s += 1) kernel.step(1 / 60), fresh.step(1 / 60);
  assert.deepEqual(cells(kernel), cells(fresh), "and then runs as a fresh kernel does");
});

test("insertion restarts its left region after a broken cell", () => {
  const width = 30;
  const pinned = 15;
  const kernel = make({ algotypes: "insertion", frozenKind: "immovable", activationsPerCell: 2, seed: 5 }, width, 1);
  kernel.applyImpulse(pinned + 0.5, 0.5, 0.5, 1);
  assert.deepEqual(
    Array.from(kernel.cellFrozen).map((f, i) => (f ? i : -1)).filter((i) => i >= 0),
    [pinned],
    "radius 0.5 breaks one cell",
  );
  const pinnedValue = kernel.cellValues[pinned];
  const leftStart = Array.from(kernel.cellValues.slice(0, pinned)).sort((a, b) => a - b);

  assert.ok(runToComplete(kernel, 20000) > 0, "run completes");
  const values = Array.from(kernel.cellValues);
  assert.equal(values[pinned], pinnedValue, "the broken cell holds its place");
  assert.deepEqual(values.slice(0, pinned), leftStart, "the left segment sorts its own cells");
  assert.ok(nonDecreasing(values.slice(pinned + 1)), "cells right of the broken cell sort as a region of their own");
  assert.equal(nonDecreasing(values), false, "the whole row stays unsorted around the broken cell");
});

test("a selection cell's ideal moves right after a refused swap", () => {
  const width = 24;
  const kernel = make({ algotypes: "selection", frozenKind: "immovable", activationsPerCell: 1, seed: 3 }, width, 1);
  kernel.applyImpulse(0.5, 0.5, 0.5, 1);
  assert.equal(kernel.cellFrozen[0], 2, "column 0 pinned");
  assert.equal(kernel.isComplete(), false, "every selection cell still has ideal 0 left of it");

  const at = runToComplete(kernel, 5000);
  assert.ok(at > 0, "every ideal starts at the pinned column, so completion needs refusals to move it right");
  assert.ok(metrics(kernel)[4] > 0, "swaps happened past the pinned column");
  assert.ok(nonDecreasing(Array.from(kernel.cellValues).slice(1)), "the rest of the row sorts");
});

test("delayed gratification is 0 before any swap and finite throughout", () => {
  for (const algotypes of ["bubble", "insertion", "selection", "all-three"]) {
    const kernel = make({ algotypes, values: "repeated", frozenShare: 0.05, activationsPerCell: 0.5, seed: 17 }, 60, 10);
    const start = metrics(kernel);
    assert.equal(start[2], 0, `${algotypes}: delayed gratification before any swap`);
    assert.equal(start[4], 0, `${algotypes}: no swaps yet`);
    for (let s = 0; s < 300; s += 1) {
      kernel.step(1 / 60);
      const value = metrics(kernel)[2];
      assert.ok(Number.isFinite(value), `${algotypes} step ${s}: finite delayed gratification`);
    }
  }
});

test("readMetrics writes the five metrics and nothing past index 4", () => {
  const grids = [[50, 8], [0, 0], [1, 4], [7, 0]];
  for (const [width, height] of grids) {
    const kernel = make({ algotypes: "bubble-selection", activationsPerCell: 1, seed: 2 }, width, height);
    for (let s = 0; s < 5; s += 1) kernel.step(1 / 60);
    const out = new Float32Array(9).fill(-7);
    kernel.readMetrics(out);
    assert.ok(Array.from(out.slice(0, 5)).every(Number.isFinite), `${width}x${height}: finite metrics`);
    assert.deepEqual(Array.from(out.slice(5)), [-7, -7, -7, -7], `${width}x${height}: tail untouched`);
  }
});

test("out-of-range and unknown parameters fall back or clamp, and explicit defaults match missing keys", () => {
  const odd = make({ algotypes: "quicksort", values: 3, frozenShare: 9, frozenKind: "sticky", activationsPerCell: -1, view: "x", seed: 4 }, 40, 4);
  const normal = make({ frozenShare: 0.5, activationsPerCell: 0.05, seed: 4 }, 40, 4);
  for (let s = 0; s < 20; s += 1) odd.step(1 / 60), normal.step(1 / 60);
  assert.deepEqual(cells(odd), cells(normal));

  const kernel = make({ seed: 6 }, 40, 4);
  for (let s = 0; s < 20; s += 1) kernel.step(1 / 60);
  const mid = cells(kernel);
  const midMetrics = Array.from(metrics(kernel));
  kernel.init(40, 4, { algotypes: "bubble", values: "distinct", frozenShare: 0, frozenKind: "movable", activationsPerCell: 0.25, view: "value", seed: 6 });
  assert.deepEqual(cells(kernel), mid, "explicit defaults are no change, so the run is kept");
  assert.deepEqual(Array.from(metrics(kernel)), midMetrics, "metric counters are kept");
});

test("the brush ignores a negative or non-finite radius and a non-finite strength", () => {
  for (const [radius, strength] of [[-3, 1], [NaN, 1], [3, NaN], [3, -1]]) {
    const kernel = make({ seed: 3 }, 20, 10);
    kernel.applyImpulse(10, 5, radius, strength);
    assert.ok(kernel.cellFrozen.every((f) => f === 0), `radius ${radius}, strength ${strength}`);
  }
});

test("a press with a coordinate or radius beyond 1e9 in magnitude breaks nothing", () => {
  for (const args of [[1e200, 1e200, 1.1e200, 1], [1e200, 1e200, 1.5e200, 1], [-1e200, 0.5, 1e200, 1], [-1e16, 0.5, 1e16, 1], [1, 1, 1.5e9, 1], [1.5e9, 1, 4, 1], [1, -1.5e9, 4, 1]]) {
    const kernel = make({ seed: 4 }, 2, 2);
    kernel.applyImpulse(...args);
    assert.ok(kernel.cellFrozen.every((f) => f === 0), `applyImpulse(${args})`);
  }
});

test("inside the bound a large radius still covers the grid and the inclusive edge holds", () => {
  const reaching = make({ seed: 5 }, 2, 2);
  reaching.applyImpulse(1, 1, 1e9, 1);
  assert.ok(reaching.cellFrozen.every((f) => f !== 0), "a radius of 1e9 covers the whole grid");
  const far = make({ seed: 8 }, 2, 2);
  far.applyImpulse(-1e9, 0.5, 1e9, 1);
  assert.ok(far.cellFrozen.every((f) => f === 0), "the disc stops at x = 0 and every centre has x >= 0.5");
  const edge = make({ seed: 6 }, 2, 2);
  edge.applyImpulse(0.5, 0.5, 1, 1);
  assert.deepEqual(Array.from(edge.cellFrozen).map((f) => (f === 0 ? 0 : 1)), [1, 1, 1, 0], "the inclusive edge is unchanged");
});

test("a cell whose squared distance equals the squared radius exactly is broken", () => {
  const kernel = make({ seed: 7 }, 10, 10);
  kernel.applyImpulse(2.6875, 8, 7.8125, 1);
  assert.notEqual(kernel.cellFrozen[0], 0, "cell (0.5, 0.5): 2.1875 squared plus 7.5 squared is 7.8125 squared");
});

test("construction and destroy allocate no buffer: the views before init and after destroy are shared", () => {
  const a = new SelfSortingCellsKernel();
  const b = new SelfSortingCellsKernel();
  assert.equal(a.cellValues, b.cellValues);
  assert.equal(a.cellAlgotypes, b.cellAlgotypes);
  assert.equal(a.cellFrozen, b.cellFrozen);
  assert.equal(a.readState(), b.readState());
  a.init(8, 2, { seed: 1 });
  assert.notEqual(a.cellValues, b.cellValues);
  a.destroy();
  assert.equal(a.cellValues, b.cellValues);
  assert.equal(a.readState(), b.readState());
});
