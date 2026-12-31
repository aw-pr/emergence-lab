const assert = require("node:assert/strict");
const test = require("node:test");
const { resolve } = require("node:path");

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/171-self-sorting-cells-kernel.md
const skip = process.env.SORTING_171 !== "1" && "set SORTING_171=1";
const KERNEL_PATH = process.env.SORTING_171_KERNEL
  ? resolve(process.env.SORTING_171_KERNEL)
  : resolve(__dirname, "../../../.test-build/sims/self-sorting-cells/kernel.js");
const mod = skip ? {} : require(KERNEL_PATH);
const K = mod.SelfSortingCellsKernel;

const _ = null;
const MIXES = ["bubble", "insertion", "selection", "bubble-insertion", "bubble-selection", "insertion-selection", "all-three"];
const SCHEMA = [
  ["algotypes", "enum", "bubble", _, _, _, MIXES, "Cells"],
  ["values", "enum", "distinct", _, _, _, ["distinct", "repeated"], "Cells"],
  ["cellSize", "number", 3, 1, 16, 1, _, "Cells"],
  ["frozenShare", "number", 0, 0, 0.5, 0.01, _, "Damage"],
  ["frozenKind", "enum", "movable", _, _, _, ["movable", "immovable"], "Damage"],
  ["brushSize", "number", 17, 4, 60, 1, _, "Damage"],
  ["activationsPerCell", "number", 0.25, 0.05, 4, 0.05, _, _],
  ["view", "enum", "value", _, _, _, ["value", "algotype", "frozen"], _],
];
const METRICS = [
  ["sortedness", "Sortedness", [0, 1], true],
  ["aggregation", "Aggregation", [0, 1], false],
  ["delayedGratification", "Delayed gratification", _, false],
  ["frozenShare", "Broken cells", [0, 1], false],
  ["swapsPerRow", "Swaps per row", _, false],
];

function make(params, w, h) {
  const k = new K();
  return k.init(w, h, params), k;
}
const cells = (k) => ({ v: Array.from(k.cellValues), a: Array.from(k.cellAlgotypes), f: Array.from(k.cellFrozen) });
const metrics = (k) => {
  const out = new Float32Array(8).fill(NaN);
  return k.readMetrics(out), out;
};
const row = (arr, y, w) => Array.from(arr.slice(y * w, y * w + w));
function inversions(r) {
  let n = 0;
  for (let i = 0; i < r.length; i += 1) for (let j = i + 1; j < r.length; j += 1) if (r[i] > r[j]) n += 1;
  return n;
}
function counts(r) {
  const m = new Map();
  for (const x of r) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m].sort((p, q) => p[0] - q[0]);
}
function rowsAscending(k, w, strict) {
  return k.cellValues.every((v, i) => i % w === 0 || (strict ? v > k.cellValues[i - 1] : v >= k.cellValues[i - 1]));
}
function runToComplete(k, bound) {
  for (let s = 1; s <= bound; s += 1) if ((k.step(1 / 60), k.isComplete())) return s;
  return -1;
}
function assertTerminal(k, label) {
  const before = [Array.from(k.readState()), cells(k)];
  for (let s = 0; s < 50; s += 1) k.step(1 / 60);
  assert.equal(k.isComplete(), true, `${label}: stays complete`);
  assert.deepEqual([Array.from(k.readState()), cells(k)], before, `${label}: no further change`);
}
function encode(view, value, algo, frozen, vmax) {
  const rank = (value - 1) / Math.max(1, vmax - 1);
  if (view === "value") return frozen ? 0 : 0.2 + 0.8 * rank;
  if (view === "algotype") return frozen ? 0 : [0.3, 0.65, 1][algo];
  return frozen === 1 ? 0.75 : frozen === 2 ? 1 : 0.1 + 0.3 * rank;
}

test("171 c1: surface and schemas", { skip }, () => {
  const fns = Object.keys(mod).sort().filter((key) => typeof mod[key] === "function");
  assert.deepEqual(fns, ["SelfSortingCellsKernel", "selfTest"], "function exports");
  assert.equal(mod.selfTest(), true, "selfTest passes");
  const k = new K();
  assert.equal(k.name, "Self-Sorting Cells");
  assert.equal(k.channelCount, 1);
  assert.deepEqual(k.channelRanges.map((r) => Array.from(r)), [[0, 1]]);
  assert.ok(k.channelLabels.length === 1 && k.channelLabels[0].length > 0, "one labelled channel");
  assert.deepEqual(
    k.paramSchema.map((p) => [p.key, p.type, p.default, p.min ?? null, p.max ?? null, p.step ?? null, p.options ? Array.from(p.options) : null, p.group ?? null]),
    SCHEMA,
  );
  for (const p of k.paramSchema) {
    assert.ok(typeof p.info === "string" && p.info.trim().length > 0, `${p.key} has info text`);
    assert.equal(p.live === true, p.key === "view" || p.key === "activationsPerCell" || p.key === "brushSize", `${p.key}: live flag`);
    assert.ok(!/[\u2013\u2014]/.test(p.info + p.label), `${p.key}: no en or em dash`);
  }
  assert.deepEqual(
    k.metricSchema.map((m) => [m.key, m.label, m.range ? Array.from(m.range) : null, m.featured === true]),
    METRICS,
  );
  for (const fn of ["applyImpulse", "isComplete", "readMetrics", "destroy"]) assert.equal(typeof k[fn], "function", fn);
});

test("171 c2: determinism and defaults", { skip }, () => {
  const P = { algotypes: "all-three", values: "repeated", frozenShare: 0.05, frozenKind: "movable", activationsPerCell: 0.5, seed: 11 };
  const a = make(P, 120, 24), b = make(P, 120, 24);
  for (let s = 0; s < 300; s += 1) a.step(1 / 60), b.step(s % 2 ? 0.5 : 0);
  assert.deepEqual([cells(a), Array.from(a.readState())], [cells(b), Array.from(b.readState())], "same run whatever dt is");
  assert.equal(a.readState(), a.readState(), "readState returns a stable reference");
  a.init(120, 24, { ...P, seed: 12 });
  a.init(120, 24, P);
  assert.deepEqual(cells(a), cells(make(P, 120, 24)), "structural init resets");
  assert.notDeepEqual(cells(make({ ...P, seed: 12 }, 120, 24)).v, cells(a).v, "seed matters");
  const d = make({ seed: 3 }, 50, 4);
  assert.ok(d.cellValues instanceof Int32Array && d.cellAlgotypes instanceof Uint8Array && d.cellFrozen instanceof Uint8Array, "cell array types");
  assert.ok(d.cellAlgotypes.every((x) => x === 0) && d.cellFrozen.every((x) => x === 0), "defaults: bubble, no damage");
  assert.equal(d.readState().length, 200);
});

test("171 c3: initial rows", { skip }, () => {
  const a = make({ algotypes: "all-three", frozenShare: 0.05, frozenKind: "immovable", seed: 5 }, 100, 6);
  for (let y = 0; y < 6; y += 1) {
    assert.deepEqual(row(a.cellValues, y, 100).sort((p, q) => p - q), Array.from({ length: 100 }, (_, i) => i + 1));
    const t = counts(row(a.cellAlgotypes, y, 100));
    assert.ok(t.map((c) => c[0]).join() === "0,1,2" && t.every((c) => c[1] === 33 || c[1] === 34), "balanced thirds");
    assert.deepEqual(counts(row(a.cellFrozen, y, 100)), [[0, 95], [2, 5]], "round(share x width) broken");
  }
  const b = make({ algotypes: "bubble-selection", values: "repeated", seed: 6 }, 100, 4);
  for (let y = 0; y < 4; y += 1) {
    assert.deepEqual(counts(row(b.cellValues, y, 100)), Array.from({ length: 10 }, (_, i) => [i + 1, 10]));
    assert.deepEqual(counts(row(b.cellAlgotypes, y, 100)), [[0, 50], [2, 50]]);
  }
});

test("171 c4: views", { skip }, () => {
  const P = { algotypes: "all-three", frozenShare: 0.05, activationsPerCell: 1, seed: 9 };
  const k = make(P, 100, 8);
  for (let s = 0; s <= 120; s += 1) {
    if (s) k.step(1 / 60);
    if (s === 40) k.applyImpulse(50, 4, 3, 1);
    if (s % 40) continue;
    for (const view of ["algotype", "frozen", "value"]) {
      k.init(100, 8, { ...P, view });
      const c = cells(k);
      k.readState().forEach((x, i) => assert.ok(Math.abs(x - encode(view, c.v[i], c.a[i], c.f[i], 100)) < 1e-6, `step ${s} ${view} cell ${i}`));
    }
  }
  assert.deepEqual(cells(make({ ...P, view: "frozen" }, 100, 8)), cells(make(P, 100, 8)), "view never changes the start");
  const r = make({ values: "repeated", seed: 2 }, 100, 2);
  r.readState().forEach((x, i) => assert.ok(Math.abs(x - encode("value", r.cellValues[i], 0, 0, 10)) < 1e-6, "repeated: 1 to 10"));
});

test("171 c5: inverted-pair swaps and conservation", { skip }, () => {
  const configs = [
    { algotypes: "bubble" }, { algotypes: "insertion" }, { algotypes: "selection" }, { algotypes: "all-three" },
    { algotypes: "all-three", frozenShare: 0.05, frozenKind: "movable" },
    { algotypes: "all-three", frozenShare: 0.05, frozenKind: "immovable" },
    { algotypes: "bubble-selection", values: "repeated", frozenShare: 0.03 },
  ];
  configs.forEach((c, n) => {
    const k = make({ ...c, activationsPerCell: 1, seed: 30 + n }, 100, 6);
    const start = cells(k);
    let prev = start;
    let moved = 0;
    for (let s = 0; s < 400; s += 1) {
      k.step(1 / 60);
      const now = cells(k);
      for (let y = 0; y < 6; y += 1) {
        const a = row(prev.v, y, 100), b = row(now.v, y, 100);
        for (const key of ["v", "a", "f"]) assert.deepEqual(counts(row(now[key], y, 100)), counts(row(start[key], y, 100)), `${key} conserved`);
        if (a.some((x, i) => x !== b[i])) {
          moved += 1;
          assert.ok(inversions(b) < inversions(a), `config ${n} row ${y} step ${s}: inversions must fall`);
        }
      }
      prev = now;
    }
    assert.ok(moved > 0, `config ${n}: rows moved`);
  });
});

test("171 c6: undamaged rows sort", { skip }, () => {
  const cases = [["bubble", "distinct", 300], ["insertion", "distinct", 5000], ["selection", "distinct", 500], ["bubble-selection", "repeated", 500]];
  for (const [algotypes, values, bound] of cases) {
    for (const seed of [1, 2, 3]) {
      const k = make({ algotypes, values, activationsPerCell: 1, seed }, 100, 8);
      assert.equal(k.isComplete(), false, "start not complete");
      let inv = 0;
      for (let y = 0; y < 8; y += 1) inv += inversions(row(k.cellValues, y, 100)) / 8;
      const at = runToComplete(k, bound);
      assert.ok(at > 0, `${algotypes} ${seed} completes`);
      assert.ok(rowsAscending(k, 100, values === "distinct"), "every row sorted");
      const m = metrics(k);
      assert.ok(m[0] > 0.99999, "sortedness 1");
      if (algotypes === "bubble" || algotypes === "insertion") assert.ok(Math.abs(m[4] - inv) < 0.01, "one swap per inversion");
      if (values === "distinct") assert.ok(m[2] > 0.15, `delayed gratification ${m[2]}`);
      assertTerminal(k, `${algotypes} seed ${seed}`);
    }
  }
});

test("171 c7: immovable damage", { skip }, () => {
  for (const seed of [1, 2, 3]) {
    const k = make({ algotypes: "all-three", frozenShare: 0.05, frozenKind: "immovable", activationsPerCell: 1, seed }, 100, 16);
    const start = cells(k);
    const pinned = start.f.map((f, i) => (f === 2 ? [i, start.v[i]] : null)).filter(Boolean);
    assert.equal(pinned.length, 80);
    let at = -1;
    for (let s = 1; s <= 3000 && at < 0; s += 1) {
      k.step(1 / 60);
      assert.ok(pinned.every(([i, v]) => k.cellFrozen[i] === 2 && k.cellValues[i] === v), `step ${s}: immovable cells hold`);
      if (k.isComplete()) at = s;
    }
    assert.ok(at > 0, `seed ${seed}: complete within 3000 steps`);
    assert.ok(metrics(k)[0] < 1, "complete though unsorted");
    assert.ok(metrics(k)[2] > 0.15, "delayed gratification");
    assertTerminal(k, `immovable seed ${seed}`);
  }
});

test("171 c8: movable damage", { skip }, () => {
  for (const frozenKind of ["movable", "immovable"]) {
    const k = make({ algotypes: "all-three", frozenKind, activationsPerCell: 2, seed: 4 }, 60, 10);
    k.applyImpulse(30, 5, 100, 1);
    assert.ok(k.cellFrozen.every((f) => f === (frozenKind === "movable" ? 1 : 2)), "brush covers grid");
    assert.equal(metrics(k)[3], 1);
    assert.equal(k.isComplete(), true, "nothing can act");
    const v = cells(k);
    for (let s = 0; s < 200; s += 1) k.step(1 / 60);
    assert.deepEqual(cells(k), v, "never moves");
  }
  const k = make({ algotypes: "bubble", frozenShare: 0.05, frozenKind: "movable", activationsPerCell: 1, seed: 2 }, 100, 16);
  const first = cells(k).f.join();
  let shifted = false;
  for (let s = 0; s < 400 && !shifted; s += 1) shifted = (k.step(1 / 60), cells(k).f.join() !== first);
  assert.ok(shifted, "movable cells get moved");
});

test("171 c9: brush", { skip }, () => {
  const broken = (k) => k.cellFrozen.filter((f) => f !== 0).length;
  const brushed = (...args) => {
    const k = make({ frozenKind: "immovable", seed: 3 }, 80, 40);
    k.applyImpulse(...args);
    return k;
  };
  for (const [args, n] of [[[40, 20, 4, 0], 0], [[40, 20, 4, 0.5], 12], [[40.5, 20.5, 1, 1], 5], [[-1, 20, 4, 1], 18], [[-50, -50, 4, 1], 0], [[NaN, 20, 4, 1], 0]]) {
    assert.equal(broken(brushed(...args)), n, `applyImpulse(${args}) breaks ${n}`);
  }
  const k = brushed(40, 20, 4, 1);
  k.applyImpulse(40, 20, 4, 1);
  assert.equal(broken(k), 52, "52 cells");
  k.cellFrozen.forEach((f, i) => f && assert.ok(((i % 80) - 39.5) ** 2 + (((i / 80) | 0) - 19.5) ** 2 <= 16 && f === 2 && k.readState()[i] === 0, `cell ${i}`));
  assert.ok(Math.abs(metrics(k)[3] - 52 / 3200) < 1e-6, "frozenShare");
});

test("171 c12: degenerate grids", { skip }, () => {
  const Z = [0, 0, 0, 0, 0];
  for (const [w, h, want] of [[0, 0, Z], [0, 5, Z], [7, 0, Z], [1, 5, [1, 1, 0, 0, 0]]]) {
    const k = make({ algotypes: "all-three", seed: 2 }, w, h);
    for (let s = 0; s < 5; s += 1) k.step(1 / 60);
    k.applyImpulse(0, 0, 2, 1);
    assert.ok(k.readState().length === w * h && k.isComplete(), `${w}x${h} is complete`);
    assert.deepEqual(Array.from(metrics(make({ seed: 2 }, w, h)).slice(0, 5)), want, `${w}x${h} metrics`);
  }
});

test("171 c10: readMetrics", { skip }, () => {
  const P = { algotypes: "bubble-selection", values: "repeated", frozenShare: 0.04, activationsPerCell: 0.5, seed: 21 };
  const a = make(P, 120, 20), b = make(P, 120, 20);
  let swaps = 0;
  for (let s = 0; s < 300; s += 1) {
    a.step(1 / 60), b.step(1 / 60);
    const out = metrics(a);
    assert.deepEqual(Array.from(metrics(a).slice(0, 5)), Array.from(out.slice(0, 5)), "reads agree");
    assert.ok(out.slice(0, 5).every(Number.isFinite), "metrics finite");
    let sorted = 20 / 2400, same = 0;
    for (let i = 1; i < 2400; i += 1) if (i % 120) {
      sorted += (a.cellValues[i] >= a.cellValues[i - 1]) / 2400;
      same += (a.cellAlgotypes[i] === a.cellAlgotypes[i - 1]) / 2380;
    }
    assert.ok(Math.abs(out[0] - sorted) < 1e-4, "sortedness");
    assert.ok(Math.abs(out[1] - same) < 1e-4, "aggregation");
    assert.ok(Math.abs(out[3] - 100 / 2400) < 1e-6, "frozenShare");
    assert.ok(out[4] >= swaps, "swapsPerRow never falls");
    swaps = out[4];
  }
  assert.ok(swaps > 0);
  assert.deepEqual([cells(a), Array.from(a.readState())], [cells(b), Array.from(b.readState())], "sampling is pure");
});

test("171 c11: chimeric clumping", { skip }, () => {
  for (let seed = 1; seed <= 10; seed += 1) {
    const k = make({ algotypes: "bubble-selection", activationsPerCell: 1, seed }, 100, 32);
    const start = metrics(k);
    assert.ok(start[0] > 0.45 && start[0] < 0.55, "start about half sorted");
    let peak = start[1], at = -1;
    for (let s = 1; s <= 1000 && at < 0; s += 1) if ((k.step(1 / 60), k.isComplete())) at = s;
    else peak = Math.max(peak, metrics(k)[1]);
    assert.ok(at > 0, `seed ${seed} completes`);
    assert.ok(peak >= start[1] + 0.06, `seed ${seed}: peak ${peak}`);
    assert.ok(Math.abs(metrics(k)[1] - start[1]) < 0.05, "clumping undone");
  }
});
test("171 c13: live parameters keep the run, structural ones reset it", { skip }, () => {
  const P = { algotypes: "all-three", frozenShare: 0.03, activationsPerCell: 1, view: "value", seed: 8 };
  const run = (Q) => {
    const k = make(Q, 100, 8);
    for (let s = 0; s < 40; s += 1) k.step(1 / 60);
    return k.applyImpulse(50, 4, 3, 1), k;
  };
  const k = run(P), twin = run(P), mid = cells(k);
  k.init(100, 8, { ...P, view: "algotype" });
  assert.deepEqual(cells(k), mid, "view change keeps cells");
  k.readState().forEach((x, i) => assert.ok(Math.abs(x - encode("algotype", mid.v[i], mid.a[i], mid.f[i], 100)) < 1e-6, "display follows"));
  for (let s = 0; s < 30; s += 1) k.step(1 / 60), twin.step(1 / 60);
  assert.deepEqual(cells(k), cells(twin), "run carries on");
  const now = cells(k);
  k.init(100, 8, { ...P, activationsPerCell: 3 });
  assert.deepEqual(cells(k), now, "rate change keeps cells");
  for (const c of [{ algotypes: "bubble" }, { values: "repeated" }, { frozenShare: 0.05 }, { frozenKind: "immovable" }, { seed: 9 }]) {
    const r = run(P);
    r.init(100, 8, { ...P, ...c });
    assert.deepEqual(cells(r), cells(make({ ...P, ...c }, 100, 8)), `${Object.keys(c)} resets`);
  }
  const g = run(P);
  g.init(100, 9, P);
  assert.deepEqual(cells(g), cells(make(P, 100, 9)), "grid change resets");
});
// AUTOMETTA-CONTRACT-END
