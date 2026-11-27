const assert = require("node:assert/strict");
const test = require("node:test");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { readFileSync, readdirSync } = require("node:fs");
const { createRequire } = require("node:module");
const { join, resolve } = require("node:path");

const ROOT = resolve(__dirname, "../..");

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/184-em-dash-sweep.md
const skip = process.env.EM_DASH_184 !== "1" && "set EM_DASH_184=1";
const EM = "\u2014";
const EN = "\u2013";
const SWEPT_FILES = ["src/app/registry.ts", "src/app/about.ts"];

// Each swept unit, measured on planning base 4a270fcf4 (2026-11-27):
// [sha256 of its words, sha256 of its skeleton, marks, em dashes, en dashes].
// Words: maximal runs of letters and digits, joined by one space, case kept.
// Skeleton: the text with spaces, tabs, em dashes and the five marks removed
// (line breaks kept). Marks: count of the five marks , ; : ( ).
// After the sweep a unit has the same words, the same skeleton, no em dash,
// the same en dashes, and exactly one more mark per em dash it held.
const ESSAYS = {
  "abelian-sandpile.md": [
    "b5046fe8573c3a2ce9bc901a90cec2a3505c8ddd14b7f50b9455b7336ae8bc97",
    "f0e129cc6cb023cbe55d3b332defbf26b55ce2e5ed8b982e1d86edc556636304", 32, 4, 0],
  "belousov-zhabotinsky.md": [
    "0739ad8bd93f1bb3c05c231e52b880364d671174d7aa82e4b5afd6c23824de52",
    "4abb3589ee81869581d82fcae263374780accbc11d3d6201a1ff0a0ff10c731e", 29, 5, 4],
  "boids.md": [
    "8cef3d17772ded558728776f0746089afdd67f4ab9ab3019c0e9c4ed75f4c9a1",
    "0b73004b10e741fe0bbdca26ad8e5fa1fc9e891225a6fe43be6111a897ac5315", 40, 5, 0],
  "brians-brain.md": [
    "7884637bc1972b8da04bebfb468795eabf5a4f68965b0fa9fe6963eef0e95a0d",
    "ff6bec9da3c1935e21d5f14dca185074c226a0a5164b7fcce7e52d745ac35859", 32, 6, 1],
  "burning-ship.md": [
    "f90efa7b24328571a39e0a6aa51def3c7e5b81ae92c07eed9a3385d253075314",
    "e6627ae0a81bd522c121cea6b316e99cfe8831ec5e4631c5457f3e4ebbb63344", 35, 5, 0],
  "clifford-dejong.md": [
    "5d19f2a987c45df87419bbc0229849a5cb35089c60e9cd3983889da5533a2876",
    "bc69722199601d25fc55fbe7d76ea3191b4e82d4dc034b7a164374fc1f5731e7", 37, 8, 0],
  "cyclic-ca.md": [
    "3bb2c751d6b5bfcef8cc52b68c4e85fd259704e5a46219e1fdb0ff0f488042be",
    "00583110d9959763ba4d1f44366054ad230733805c478f1aeec5a0094f9b39e1", 49, 2, 0],
  "diffusion-limited-aggregation.md": [
    "0050fe92626a73e500157d6082ccbc599b3dc36fdd6829a3b921affc72a4b1ae",
    "09f3fc01d88b7f483f193dde5c5da181af2fd08abf93937ebdfcd5af047b9dfd", 41, 2, 0],
  "elementary-cellular-automata.md": [
    "f73e1a758297324b7f2f94ccf3d7a0df0087dd9d9254738553252f1e9692e76c",
    "0ce75951006c8a0b810f17a35b39fdbf46850b1879fbb2d1c96495cd903accaa", 43, 5, 0],
  "game-of-life.md": [
    "c4afe5a1f9f3a6ba8f6ee8388245318f53d4ab598ae5dccfd74d70b7cffb4223",
    "8d5c6a0e464e3a0ff1496c5ded1bfa6226689f399e0dc286fb3542a46e648ad1", 34, 4, 0],
  "gray-scott.md": [
    "50221355b461d5b9aeb35d3b624a9b22290f23ab4231ed154e9e6f372f3fafa9",
    "a286e64771a572dcd8efa4d82de38b9ed6e101827be1ee6bb37f1b6a8e8f3b7a", 32, 3, 1],
  "julia-set.md": [
    "3cf428be557dcbb396c7917c00e173aedc9cf2406ebdc085df02165d17764456",
    "280666717571996e279bc88e6877a05d6b5792316f8d4c4f9a405865f86a959b", 31, 3, 0],
  "lenia.md": [
    "a5e5555ffe1b62a2a421e56059096f74c4662af592dae0e23184f2fcd8b6ef98",
    "3de03592b865ed9ef6a0dede7762fc06edfc456850b12ce85c641f204065b5e0", 40, 7, 0],
  "logistic-mandelbrot.md": [
    "6f71e5438bd879abdf4c18126715166ca61e20d47c03a2e3fc1a67c15f2aaa11",
    "f80b3837fd3c87fa5dae1f504195e37f547b9ca9e0b6398e25afd00718817ccf", 103, 3, 0],
  "lorenz-attractor.md": [
    "b2d36543c8c95035bdb3549fabb315633db07d1474bb04cbd878e0aa889109df",
    "06999089130c9c59a2773ab88502f18a1b96b37cd1b23682cb50dd8f6f080160", 38, 6, 0],
  "mandelbrot.md": [
    "5bc9f759bc181171481fc5f988fc5fc12cb82c7542f69622963f87e8d8a0bff4",
    "52cb2017a8f312e19117d9f9279cbc09d88858bf7cfadb43b9b46a58b1f1cdba", 32, 2, 0],
  "particle-life.md": [
    "f828e83cf9d424a19eb94e7cfdb013c4293dbef6a5650e78e3fee7793d4ed575",
    "09e4761b6be81cdfdc2bd5e283229a5a07092b80e4ff022aff3dd476d265680f", 48, 7, 0],
  "physarum.md": [
    "f63dc0ca736dff26cc3e233009fc9b689e48e767b9a661fbe86a59b7a7579183",
    "0f8e1f63ac607ffb8bc880e45b5608cb76f3ab2a0aa7dbb66c92af8df43f43f4", 40, 7, 0],
};

// Catalogue entries by slug: subtitle, description, then each variant's
// subtitle and description, joined by line breaks.
const ENTRIES = {
  "physarum": [
    "36532628d71d0f85d862df08869e0e4b3b2fc4dbdcc787777568b23c8137b192",
    "b863a5e5ef5f0654b952752629194bcca83827aa01337a85748ec51087cefb81", 3, 1, 0],
  "boids": [
    "289b1a354165fc15c4a960fa2227ff1d9dbbf6c9d326e0922e32a54bbc60d30c",
    "69bf3ee69f4fe985b05f42374756f11ffd9957b1b3950c4782158ee230e380d3", 2, 1, 0],
  "particle-life": [
    "ed97ed29a472412b71a97fceb8703ed7000ff99f3141fc08634492c73080aa21",
    "3569bbeb16d3031e4400e1b27ad0e220ae5c7ae00a7d8f62624246c3235cd1b0", 4, 2, 0],
  "swarmalators": [
    "81b7eb6c801ee40536bc3bb7cddedb69714f53d18808a46731d32bc8476ab5b3",
    "720d3826953af7fb5c9ef07a18bdd1165d2ce2493132bdbe668475f87eee3066", 3, 1, 0],
  "lorenz-attractor": [
    "204c2508a8532ca11c893b5b23d5e80257f5b1a63641784e329a575f297795da",
    "725aff27f2368c62bdeb3d1d202456af42c8a3c0a973b126e035288a1359cad3", 5, 4, 0],
  "clifford-dejong": [
    "c7a978cd03f9b57c548277f73d1b23311194faa32b8aa6f8941a5bd0e60d04d8",
    "60872a75e52fab8d4e79d0bbf3505e602c70e365bcee699eadf320a0e954969f", 12, 1, 0],
  "mandelbrot": [
    "0d71171a966bc158a485fb03f57a24afaba391fe64e1ecbda9c72fb5e863f210",
    "ad82a3f21cea5be8a687525c4f2a027dd39fb5f0bd242a46d442b534d26a242a", 1, 1, 0],
  "julia-set": [
    "35edc3bc45fede1028833965504b1003d056460aa91bf2fad25b167d76000d98",
    "0e38642bafec95389c8d9d19b55cc09eb9c6f06720f78ed79bc86d8181111d1e", 1, 1, 0],
  "burning-ship": [
    "d37169898e5bf3fd0cf94d84528166aab039e03f4c85006f6c335b99445125b8",
    "86e9aec400ca552342ca62db0997a3579fbfa5f4d187a57544ddd6bf1bfad3da", 0, 1, 0],
  "cyclic-ca": [
    "09f67e87ae49125df3994cbf199a1e98821c16dd9e8a430996d446126210f9fc",
    "2e720e7a6c9a02c0afe9196fed12c95164ef33617239820eeaa98351eba68d76", 2, 1, 0],
};

// ABOUT entries by key: history, maths, interaction, joined by line breaks.
const ABOUT_ENTRIES = {
  "clifford-dejong": [
    "1434e7cb7e4b019715eca9d9791e35f2d90c227a2027ce7fa3332acdfb400882",
    "a29a31e134cd8298a3738dc4c2d3896820888ca85483cc5af4b5b73595a2c52b", 11, 1, 1],
  "clifford-dejong/clifford": [
    "cb9414bc347be5ccfcce00bd957347d0e20b4316fe2a7cf1f5c05a4509614540",
    "223158d34831c05fd1c3030d9e3bdad86b81517843cbeae7b8ec33ba66c5a327", 14, 2, 0],
  "clifford-dejong/dejong": [
    "272a00c3dd0e9f3f6d0f811b73f2a57dda543195c996738f59f63ef881d447bd",
    "6523f18f9be2763c7c88a19bb0d9798c5ab43d333f169a2cd6169e6162448b3a", 14, 1, 0],
  "clifford-dejong/svensson": [
    "d82dd4ce7f6a366ca037ccfe600bf3ab9acfa3e22f03caa36b375c2b20abe211",
    "14ff6cc9b768c623bd0f3366862cf004f54d9b185984902336bb31963362d866", 11, 2, 0],
};

// [slug, name, family, [[variant, name], ...]] for every catalogue entry.
const IDENTITIES = [
  ["gray-scott","Gray-Scott","Reaction\u2013Diffusion",[]],
  ["abelian-sandpile","Abelian Sandpile","Self-Organised Criticality",[]],
  ["ising-model","2D Ising Model","Statistical Physics",[]],
  ["kuramoto-oscillators","Kuramoto Oscillators","Synchronisation",[]],
  ["game-of-life","Game of Life","Cellular Automata",[]],
  ["belousov-zhabotinsky","Belousov\u2013Zhabotinsky","Reaction\u2013Diffusion",[]],
  ["physarum","Physarum","Stigmergy",[]],
  ["boids","Boids","Swarm & Flocking",[]],
  ["particle-life","Particle Life","Swarm & Flocking",[]],
  ["swarmalators","Swarmalators","Swarm & Flocking",[]],
  ["lorenz-attractor","Strange Attractors","Chaotic Systems",[["lorenz","Lorenz Attractor"],["rossler","Rössler Attractor"],["thomas","Thomas Attractor"],["aizawa","Aizawa Attractor"],["halvorsen","Halvorsen Attractor"]]],
  ["clifford-dejong","Clifford & De Jong","Chaotic Systems",[["clifford","Clifford Attractor"],["dejong","De Jong Attractor"],["svensson","Svensson Attractor"]]],
  ["diffusion-limited-aggregation","Diffusion-Limited Aggregation","Aggregation & Growth",[]],
  ["elementary-cellular-automata","Elementary Cellular Automata","Cellular Automata",[]],
  ["brians-brain","Brian's Brain","Cellular Automata",[]],
  ["mandelbrot","Mandelbrot","Escape-Time Fractals",[]],
  ["julia-set","Julia Set","Escape-Time Fractals",[]],
  ["burning-ship","Burning Ship","Escape-Time Fractals",[]],
  ["logistic-mandelbrot","Logistic Mandelbrot","Escape-Time Fractals",[]],
  ["markus-lyapunov","Markus\u2013Lyapunov Fractal","Escape-Time Fractals",[]],
  ["cyclic-ca","Cyclic Cellular Automaton","Cellular Automata",[]],
  ["lenia","Lenia","Cellular Automata",[]],
];

const sha256 = (text) => createHash("sha256").update(text, "utf8").digest("hex");
const words = (text) => (text.match(/[\p{L}\p{N}]+/gu) ?? []).join(" ");
const skeleton = (text) => text.replace(/[ \t\u2014,;:()]/g, "");
const count = (text, pattern) => (text.match(pattern) ?? []).length;
const read = (relativePath) => readFileSync(join(ROOT, relativePath), "utf8");

function loadConstant(relativePath, name) {
  const ts = require("typescript");
  const compiled = ts.transpileModule(read(relativePath), {
    fileName: relativePath,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const requireBuilt = createRequire(join(ROOT, ".test-build/app/index.js"));
  return new Function("require", "exports", `${compiled}\nreturn ${name};`)(
    (specifier) => requireBuilt(specifier.replace(/\.ts$/, ".js")),
    {},
  );
}

const entryText = (entry) => [
  entry.subtitle ?? "",
  entry.description ?? "",
  ...(entry.variants ?? []).flatMap((variant) => [variant.subtitle ?? "", variant.description ?? ""]),
].join("\n");

const aboutText = (about) => [about.history, about.maths, about.interaction ?? ""].join("\n");

function unitProblems(label, text, expected) {
  if (typeof text !== "string" || text.length === 0) return [`${label}: missing or empty`];
  const [wordsHash, skeletonHash, marks, dashes, enDashes] = expected;
  const problems = [];
  if (count(text, /\u2014/g) !== 0) problems.push(`${label}: ${count(text, /\u2014/g)} em dash(es) remain`);
  if (sha256(words(text)) !== wordsHash) problems.push(`${label}: word sequence changed`);
  if (sha256(skeleton(text)) !== skeletonHash) {
    problems.push(`${label}: a character other than space, tab or , ; : ( ) changed`);
  }
  if (count(text, /\u2013/g) !== enDashes) problems.push(`${label}: en dash count changed`);
  const markCount = count(text, /[,;:()]/g);
  if (markCount !== marks + dashes) {
    problems.push(`${label}: ${markCount} marks, expected ${marks + dashes} (${marks} plus one per em dash)`);
  }
  return problems;
}

// Scope is the units pinned below. An em dash in a file or entry added after the
// planning base is reported by the worker and left alone, so it is not judged here.
test("no em dash is left in the 18 swept essays", { skip }, () => {
  const essays = readdirSync(join(ROOT, "essays")).filter((name) => name.endsWith(".md"));
  assert.ok(essays.length >= 20, `expected at least 20 essays, found ${essays.length}`);
  const remaining = Object.keys(ESSAYS)
    .map((name) => [`essays/${name}`, count(read(`essays/${name}`), /\u2014/g)])
    .filter(([, dashes]) => dashes > 0);
  assert.equal(Object.keys(ESSAYS).length, 18);
  assert.deepEqual(remaining, []);
});

test("each swept essay keeps its words, its other characters and its en dashes", { skip }, () => {
  assert.equal(Object.keys(ESSAYS).length, 18);
  const problems = Object.entries(ESSAYS).flatMap(([name, expected]) =>
    unitProblems(`essays/${name}`, read(`essays/${name}`), expected),
  );
  assert.deepEqual(problems, []);
});

test("each swept catalogue entry keeps its words, its other characters and its en dashes", { skip }, () => {
  const catalogue = loadConstant("src/app/registry.ts", "CATALOGUE");
  assert.equal(Object.keys(ENTRIES).length, 10);
  const problems = Object.entries(ENTRIES).flatMap(([slug, expected]) => {
    const entry = catalogue.find((candidate) => candidate.slug === slug);
    return entry ? unitProblems(`registry ${slug}`, entryText(entry), expected) : [`registry ${slug}: entry missing`];
  });
  assert.deepEqual(problems, []);
});

test("each swept About entry keeps its words, its other characters and its en dashes", { skip }, () => {
  const about = loadConstant("src/app/about.ts", "ABOUT");
  assert.equal(Object.keys(ABOUT_ENTRIES).length, 4);
  const problems = Object.entries(ABOUT_ENTRIES).flatMap(([key, expected]) =>
    about[key] ? unitProblems(`about ${key}`, aboutText(about[key]), expected) : [`about ${key}: entry missing`],
  );
  assert.deepEqual(problems, []);
});

test("every catalogue slug, name, family and variant name is unchanged", { skip }, () => {
  const catalogue = loadConstant("src/app/registry.ts", "CATALOGUE");
  assert.equal(IDENTITIES.length, 22);
  for (const [slug, name, family, variants] of IDENTITIES) {
    const entry = catalogue.find((candidate) => candidate.slug === slug);
    assert.ok(entry, `catalogue entry ${slug} is missing`);
    assert.deepEqual(
      [entry.name, entry.family ?? null, (entry.variants ?? []).map((variant) => [variant.variant, variant.name])],
      [name, family, variants],
      `catalogue entry ${slug}`,
    );
  }
  assert.ok(IDENTITIES.some(([, , family]) => family.includes(EN)), "the pinned families include an en dash");
});

test("against HEAD, only the swept files change, and only lines that held an em dash, one line for one line", { skip }, () => {
  const allowed = new Set([...Object.keys(ESSAYS).map((name) => `essays/${name}`), ...SWEPT_FILES]);
  const changed = execFileSync(
    "git",
    ["diff", "--name-only", "--no-ext-diff", "HEAD", "--", "essays", ...SWEPT_FILES],
    { cwd: ROOT, encoding: "utf8" },
  ).split("\n").filter(Boolean);
  assert.deepEqual(changed.filter((path) => !allowed.has(path)), [], "files changed outside the swept set");
  const diff = execFileSync(
    "git",
    ["diff", "-U0", "--no-color", "--no-ext-diff", "HEAD", "--", "essays", ...SWEPT_FILES],
    { cwd: ROOT, encoding: "utf8" },
  );
  const problems = [];
  let file = "";
  let hunk = null;
  const close = () => {
    if (hunk && hunk.removed.length !== hunk.added.length) {
      problems.push(`${file} ${hunk.header}: ${hunk.removed.length} line(s) removed, ${hunk.added.length} added`);
    }
    hunk = null;
  };
  for (const line of diff.split("\n")) {
    if (line.startsWith("diff --git ")) { close(); file = line.slice(11); continue; }
    if (line.startsWith("@@")) { close(); hunk = { header: line.split(" @@")[0], removed: [], added: [] }; continue; }
    if (!hunk) continue;
    if (line.startsWith("-")) {
      hunk.removed.push(line);
      if (!line.includes(EM)) problems.push(`${file}: a line without an em dash changed: ${line.slice(0, 80)}`);
    } else if (line.startsWith("+")) {
      hunk.added.push(line);
      if (line.includes(EM)) problems.push(`${file}: an added line holds an em dash: ${line.slice(0, 80)}`);
    }
  }
  close();
  assert.deepEqual(problems, []);
});
// AUTOMETTA-CONTRACT-END
