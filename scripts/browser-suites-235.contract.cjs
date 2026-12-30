// Contract for card 235. Run with `node --test scripts/browser-suites-235.contract.cjs`.
// SUITES_TEETH=1 adds the slow part: a scratch copy of the tree is broken on purpose and the
// replacement cases must fail on it. That part drives a browser and the GPU.
const assert = require("node:assert/strict");
const test = require("node:test");
const { createHash } = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { cpSync, constants, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { join, resolve } = require("node:path");
const ROOT = resolve(__dirname, "..");

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/235-browser-suites.md
const LIST = "e2e/browser-suites.json";
const RUNNER = "scripts/run-browser-suites.cjs";
// The frozen tests of earlier cards, as they stand on 2026-12-28. Nothing in them changes.
const KEPT = {
  "fractal-hook-192": "6da0ddb7fe19b187fada0d8c7960d51a001d51e1c7c6efdeac945eb12e7f0811",
  "fractal-lit-198": "2cee53c13b703025b8c08d29f43ac62176aa7b3ce0376130fe0b653d9c993ff7",
  "hybrid-light-210": "d76c9e338276c17f2950d3cc3f42e7c69ddc29c6e40ee9f0157a8eb0d97ad20b",
  "hybrid-edge-211": "1614fe65b00fd65d4d0ce4002bfac91c716b4e0df51a56a9df10c74c4bf620af",
  "hybrid-cull-212": "7e738bd16516ade87ea3cfd690172d2d613356044f33ca001aade677e3998fa9",
  "hybrid-drop-215": "2127901a24711b8df04fb83a261478a00522dda5d7eb950eb5ed4b2604e68dc6",
  "hybrid-seams-216": "116f8e5f44ebf79a8eb54907033acbf4e83eeb72b7113731de458f2b8d6e05c5",
  "hybrid-under-217": "d4a150222099217c3fcebfc645b5bc050e672a8aef060c1af108fd553d20ddd0",
  "hybrid-roots-219": "0d44404ee17d745b3c6f568ff555b8284b6b6bd11926ac45dfc8c333228b06ec",
  "hybrid-fixed-detail-220": "5231461abf154644d7bf79b57a42d8781afe88f8c331618a491be2167895a664",
  "hybrid-startup-221": "19bb703688a4a7f88e06477d6e78e1c7748d20567aa55ef7bf0c0cb631fcc45a",
  "opens-cascade-224": "8eaeb4f7f167aebf6f4421d49541f79bf1abc6dc6f7cbefdd48920da8797c1e2",
  "eased-opening-225": "79ad5ed700d31780656f5f02d1eac9597a248f786ebe0255eaff373a50bf1ca8",
};
// Every case that is retired, and the card that retires it: [suite, how its title starts, card].
// The operator approved this list on 2026-12-28. A case that is not here still runs.
const RETIRED = [
  ["hybrid-edge-211", "sheet outlines in the flat diagnostic are smooth", "219-hybrid-roots"],
  ["hybrid-drop-215", "hybrid submits only slots that can draw", "216-hybrid-seams"],
  ["hybrid-drop-215", "the hybrid picture: the opening is the one layout", "216-hybrid-seams"],
  ["hybrid-drop-215", "switching Geometry in the panel", "216-hybrid-seams"],
  ["hybrid-seams-216", "cases 1 and 3:", "219-hybrid-roots"],
  ["hybrid-seams-216", "case 2:", "219-hybrid-roots"],
  ["hybrid-seams-216", "cases 4, 5 and 7:", "219-hybrid-roots"],
  ["hybrid-seams-216", "case 8:", "219-hybrid-roots"],
  ["hybrid-seams-216", "case 9:", "219-hybrid-roots"],
  ["hybrid-under-217", "from above unchanged, hybrid:", "216-hybrid-seams"],
  ["hybrid-under-217", "from above unchanged, opaque sheets:", "216-hybrid-seams"],
  ["hybrid-under-217", "hybrid counters unchanged", "216-hybrid-seams"],
  ["eased-opening-225", "arrival desktop:", "226-hybrid-smooth-startup"],
  ["eased-opening-225", "arrival tablet:", "226-hybrid-smooth-startup"],
  ["hybrid-cull-212", "the left end at the opening matches the cloud", "235-browser-suites"],
  ["hybrid-roots-219", "case 1:", "235-browser-suites"],
  ["hybrid-roots-219", "case 4:", "235-browser-suites"],
  ["hybrid-roots-219", "case 5:", "235-browser-suites"],
  ["hybrid-roots-219", "case 7:", "235-browser-suites"],
  ["hybrid-roots-219", "case 8:", "235-browser-suites"],
  ["fractal-hook-192", "setView clamps to the schema", "235-browser-suites"],
  ["fractal-hook-192", "view() follows the frame on screen", "235-browser-suites"],
  ["fractal-lit-198", "tablet tier: Lit works", "235-browser-suites"],
];
// How many different case titles each suite still runs.
const STILL_RUN = {
  "fractal-hook-192": 9, "fractal-lit-198": 6, "hybrid-light-210": 6, "hybrid-edge-211": 5, "hybrid-cull-212": 5,
  "hybrid-drop-215": 2, "hybrid-seams-216": 1, "hybrid-under-217": 4, "hybrid-roots-219": 3,
  "hybrid-fixed-detail-220": 2, "hybrid-startup-221": 2, "opens-cascade-224": 12, "eased-opening-225": 3,
};
// Suites with no retired case whose own cards may still change them.
const ALSO = ["hybrid-smooth-226", "hybrid-resize-227", "hybrid-cascade-234", "inside-out-cycling"];
const ROOTS = "hybrid-roots-235", FRACTAL = "fractal-235";
// What replaces each case the operator agreed to replace, by how the new title starts.
const REPLACEMENTS = {
  [ROOTS]: ["mesh:", "picture:", "outlines:", "geometry switch:", "frames:"],
  [FRACTAL]: ["setView clamp:", "wheel gesture:", "tablet Lit:"],
};
const run = (args, options = {}) => spawnSync(process.execPath, [join(options.cwd ?? ROOT, RUNNER), ...args],
  { cwd: options.cwd ?? ROOT, encoding: "utf8", maxBuffer: 1 << 28, timeout: options.timeout ?? 120_000, env: { ...process.env, ...options.env } });
const list = () => JSON.parse(readFileSync(join(ROOT, LIST), "utf8"));
// Every case Playwright itself finds in a suite, whatever the runner says.
const found = (suite) => {
  const done = spawnSync(process.execPath, [join(ROOT, "node_modules/playwright/cli.js"), "test", "-c", "e2e/" + suite + ".config.ts", "--list", "--reporter=json"],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28, timeout: 60_000 });
  const cases = [];
  const walk = (node) => {
    for (const spec of node.specs ?? []) for (const one of spec.tests) cases.push({ project: one.projectName, title: spec.title });
    for (const child of node.suites ?? []) walk(child);
  };
  for (const top of JSON.parse(done.stdout.slice(done.stdout.indexOf("{"))).suites) walk(top);
  assert.ok(cases.length > 0, "Playwright finds cases in " + suite);
  return cases;
};
const names = (cases) => cases.map(({ project, title }) => project + " / " + title).sort();
const listed = (args = []) => {
  const result = run(["--list", ...args]);
  assert.equal(result.status, 0, "the runner lists its cases: " + result.stderr.slice(0, 400));
  return JSON.parse(result.stdout);
};

test("the earlier frozen tests keep their bytes", () => {
  for (const [suite, digest] of Object.entries(KEPT)) {
    const bytes = readFileSync(join(ROOT, "e2e", suite + ".contract.spec.ts"));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), digest, suite);
  }
});

test("the list retires the approved cases, each with its card and its reason, and no other", () => {
  const { retired } = list();
  const unmatched = [...RETIRED];
  for (const entry of retired) {
    const at = unmatched.findIndex(([suite, start, by]) => entry.suite === suite && entry.title.startsWith(start) && entry.by === by);
    assert.notEqual(at, -1, "retired without approval: " + entry.suite + ": " + entry.title);
    unmatched.splice(at, 1);
    assert.ok(typeof entry.why === "string" && entry.why.length >= 30, "a reason for " + entry.title);
    assert.ok(existsSync(join(ROOT, "docs/stages", entry.by + ".md")), "the card " + entry.by);
  }
  assert.deepEqual(unmatched, [], "approved cases missing from the list");
});

test("one command runs every other case of every suite", () => {
  const cases = listed();
  const { retired } = list();
  for (const [suite, count] of Object.entries(STILL_RUN)) {
    const titles = new Set(cases[suite].map((one) => one.title));
    assert.equal(titles.size, count, suite + ": cases that still run");
    for (const entry of retired.filter((one) => one.suite === suite)) assert.ok(!titles.has(entry.title), "still runs: " + entry.title);
  }
  const suites = [...Object.keys(STILL_RUN), ...ALSO, ROOTS, FRACTAL];
  assert.deepEqual(Object.keys(cases).sort(), [...suites].sort(), "the suites that are run");
  for (const suite of suites) {
    const gone = RETIRED.filter(([of]) => of === suite);
    const left = found(suite).filter(({ title }) => !gone.some(([, start]) => title.startsWith(start)));
    assert.deepEqual(names(cases[suite]), names(left), suite + ": every case but the retired ones, in every browser it has");
  }
  for (const [suite, starts] of Object.entries(REPLACEMENTS)) {
    for (const start of starts) {
      assert.equal(cases[suite]?.filter(({ title }) => title.startsWith(start)).length, 1, suite + ": one case called " + start);
    }
  }
  assert.deepEqual(Object.keys(listed(["--only", "hybrid-startup-221,fractal-235"])).sort(), ["fractal-235", "hybrid-startup-221"]);
});

test("the runner refuses a list that names a case no suite has", () => {
  const altered = list();
  altered.retired[0] = { ...altered.retired[0], title: altered.retired[0].title + " (renamed)" };
  const scratch = mkdtempSync(join(ROOT, "test-results-235-"));
  try {
    const file = join(scratch, "suites.json");
    writeFileSync(file, JSON.stringify(altered));
    const result = run(["--list", "--suites", file]);
    assert.notEqual(result.status, 0, "a stale entry stops the runner");
    assert.match(result.stderr, /\(renamed\)/, "and is named");
    writeFileSync(file, JSON.stringify(list()));
    assert.equal(run(["--list", "--suites", file]).status, 0, "the same file unaltered is taken");
  } finally {
    rmSync(scratch, { recursive: true });
  }
});

test("the cycling suite expects the geometry the simulation opens with", () => {
  const text = readFileSync(join(ROOT, "e2e/inside-out-cycling.spec.ts"), "utf8");
  assert.doesNotMatch(text, /expect\(snapshot\.geometryMode\)\.toBe\("cloud"\)/);
  assert.match(text, /expect\(snapshot\.geometryMode\)\.toBe\("hybrid"\)/);
});

// Each fault is one edit to a scratch copy: [file, text that occurs once, what takes its place].
// `fails` are the replacement cases that must then fail, each on the assertion that reads the
// damage, by its message: a crash or a page that never loads is not a catch. `keeps` must pass.
const WORKER = ["src/app/orbitSheetWorker.ts", "const message = sheetStageMessage(stage);"];
const FAULTS = [
  {
    name: "the period-3 sheets stand off their own cycle", suite: ROOTS, keeps: [],
    fails: { "mesh:": /1a: seam positions where the child sheet's heights/, "picture:": /luma ratio to landed hybrid|sparkle share ratio/, "frames:": /frame sha256 on any of/ },
    edits: [[...WORKER, `if (stage.mesh) for (let v = 0; v < stage.mesh.periods.length; v += 1) {
    if (stage.mesh.periods[v] === 3) stage.mesh.positions[v * 3 + 2] += 0.08;
  }
  ` + WORKER[1]]],
  },
  {
    name: "the sheets' outlines are cut to whole cells", suite: ROOTS, fails: { "outlines:": /roughness/ }, keeps: [],
    edits: [[...WORKER, `if (stage.mesh) for (let v = 0; v < stage.mesh.positions.length; v += 3) {
    stage.mesh.positions[v] = Math.round(stage.mesh.positions[v]);
    stage.mesh.positions[v + 1] = Math.round(stage.mesh.positions[v + 1]);
  }
  ` + WORKER[1]]],
  },
  {
    name: "switching Geometry builds nothing", suite: ROOTS, fails: { "geometry switch:": /data-orbit3d-geometry after switching to cloud/ }, keeps: ["frames:"],
    edits: [["src/app/webglRenderer.ts", 'hybrid ? "hybrid" : "cloud",', '"hybrid",']],
  },
  {
    name: "the zoom ceiling, the wheel's moving frames and Lit are each lost", suite: FRACTAL,
    fails: { "setView clamp:": /the zoom ceiling/, "wheel gesture:": /re-projected frames/, "tablet Lit:": /Lit differs from Flat/ }, keeps: [],
    edits: [
      ["src/sims/mandelbrot/kernel.ts", "export const MAX_MANDELBROT_ZOOM = 1e30;", "export const MAX_MANDELBROT_ZOOM = 1e29;"],
      ["src/app/renderer.ts", 'this.logFractalFrame("reprojected");\n      return;\n    }\n    this.reinitGrid(', 'return;\n    }\n    this.reinitGrid('],
      ["src/app/renderer.ts", "fractalShading: this.fractalShading,", "fractalShading: undefined,"],
    ],
  },
];
for (const fault of FAULTS) {
  test("teeth: " + fault.name, { skip: process.env.SUITES_TEETH !== "1" && "set SUITES_TEETH=1", timeout: 1_800_000 }, () => {
    const copy = mkdtempSync(join(ROOT, "..", ".suites-235-"));
    try {
      for (const item of ["src", "e2e", "public", "scripts", "index.html", "package.json", "playwright.config.ts", "tsconfig.json", "vite.config.ts", "node_modules"]) {
        if (existsSync(join(ROOT, item))) cpSync(join(ROOT, item), join(copy, item), { recursive: true, dereference: item !== "node_modules", mode: constants.COPYFILE_FICLONE, verbatimSymlinks: item === "node_modules" });
      }
      for (const [file, before, after] of fault.edits) {
        const text = readFileSync(join(copy, file), "utf8");
        assert.equal(text.split(before).length, 2, file + ": the place to break occurs once");
        writeFileSync(join(copy, file), text.replace(before, () => after));
      }
      const result = run(["--only", fault.suite, "--json"], { cwd: copy, timeout: 1_700_000 });
      const report = JSON.parse(result.stdout);
      const outcome = (start) => report.cases.find((one) => one.suite === fault.suite && one.title.startsWith(start));
      console.log(JSON.stringify({ fault: fault.name, cases: report.cases.map(({ title, status, errors }) => [title.slice(0, 24), status, (errors ?? []).map((one) => one.slice(0, 120)).slice(0, 4)]) }));
      for (const [start, reading] of Object.entries(fault.fails)) {
        assert.equal(outcome(start)?.status, "failed", start + " catches it");
        assert.ok(outcome(start).errors.some((one) => reading.test(one)), start + " fails on its own reading, not on a crash");
      }
      for (const start of fault.keeps) assert.equal(outcome(start)?.status, "passed", start + " is not touched by it");
      assert.notEqual(result.status, 0, "a failed case fails the run");
    } finally {
      rmSync(copy, { recursive: true });
    }
  });
}
// AUTOMETTA-CONTRACT-END
