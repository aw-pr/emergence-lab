const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
const { createRequire } = require("node:module");
const { join, resolve } = require("node:path");

const ROOT = resolve(__dirname, "../..");

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/189-lab-docs-currency.md
const skip = process.env.DOCS_189 !== "1" && "set DOCS_189=1";
const PLANNED_SLUGS = [
  "self-sorting-cells",
  "weights-as-tissue",
  "network-merging",
  "neural-cellular-automaton",
  "naming-game",
];
const UNITS = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
];
const TENS = { 2: "twenty", 3: "thirty" };

const read = (relativePath) => readFileSync(join(ROOT, relativePath), "utf8");
const capitalise = (word) => word[0].toUpperCase() + word.slice(1);
const normalise = (text) => text.toLowerCase().replace(/\u2013/g, "-").replace(/\s+/g, " ").trim().replace(/[.:]$/, "").trim();

function numberWord(n) {
  if (n < 20) return UNITS[n];
  const tens = TENS[Math.floor(n / 10)];
  return n % 10 === 0 ? tens : `${tens}-${UNITS[n % 10]}`;
}

function wordValue(word) {
  for (let n = 1; n < 40; n += 1) if (numberWord(n) === word.toLowerCase()) return n;
  return Number.NaN;
}

// The registry decides the truth: CATALOGUE minus SHELVED_SLUGS, as REGISTRY exports it.
function loadRegistry() {
  const ts = require("typescript");
  const compiled = ts.transpileModule(read("src/app/registry.ts"), {
    fileName: "src/app/registry.ts",
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const requireBuilt = createRequire(join(ROOT, ".test-build/app/registry.js"));
  const exports = {};
  const shelved = new Function("require", "exports", `${compiled}\nreturn [...SHELVED_SLUGS];`)(
    (specifier) => requireBuilt(specifier.replace(/\.ts$/, ".js")),
    exports,
  );
  const visible = exports.REGISTRY.map((entry) => ({ slug: entry.slug, name: entry.name }));
  assert.ok(visible.length >= 20, `expected at least 20 registered sims, found ${visible.length}`);
  for (const { slug, name } of visible) {
    assert.ok(typeof name === "string" && name.length > 0, `${slug} has a name`);
    assert.ok(!shelved.includes(slug), `${slug} is shelved but visible`);
  }
  return { visible, shelved, catalogue: new Function("require", "exports", `${compiled}\nreturn CATALOGUE;`)(
    (specifier) => requireBuilt(specifier.replace(/\.ts$/, ".js")),
    {},
  ) };
}

function readmeSims() {
  const lines = read("README.md").split("\n");
  const start = lines.findIndex((line) => /^## The \S+\s*$/.test(line));
  assert.ok(start >= 0, "README.md has a '## The <count>' heading");
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith("## "));
  const body = end < 0 ? rest : rest.slice(0, end);
  return { heading: lines[start].slice("## The ".length).trim(), body };
}

test("README's sims heading and opening sentence state the registered count in words", { skip }, () => {
  const { visible } = loadRegistry();
  const { heading, body } = readmeSims();
  const word = numberWord(visible.length);
  assert.equal(heading, word);
  const opening = body.find((line) => line.trim().length > 0) ?? "";
  assert.ok(
    opening.startsWith(`${capitalise(word)} simulations, each a deterministic kernel`),
    `opening line: ${opening}`,
  );
});

test("README lists each registered sim once, its bold lead equal to its catalogue name", { skip }, () => {
  const { visible } = loadRegistry();
  const { body } = readmeSims();
  const leads = body
    .map((line) => line.match(/^- \*\*(.+?)\*\*/))
    .filter(Boolean)
    .map((match) => normalise(match[1]))
    .sort();
  const names = visible.map(({ name }) => normalise(name)).sort();
  assert.equal(leads.length, visible.length, `${leads.length} bullets for ${visible.length} registered sims`);
  assert.deepEqual(leads, names);
  const bare = body.filter((line) => /^- \*\*/.test(line) && !/^- \*\*.+?\*\*\s*\S/.test(line));
  assert.deepEqual(bare, [], "every bullet says something after its bold lead");
  const dashed = body.filter((line) => /[\u2013\u2014]/.test(line));
  assert.deepEqual(dashed, [], "the sims section holds no en dash or em dash");
});

test("README names no shelved sim and no planned sim that is not registered", { skip }, () => {
  const { visible, shelved, catalogue } = loadRegistry();
  const text = normalise(readmeSims().body.join("\n"));
  const registered = new Set(visible.map(({ slug }) => slug));
  const forbidden = [
    ...shelved.flatMap((slug) => [slug, normalise(catalogue.find((entry) => entry.slug === slug)?.name ?? slug)]),
    ...PLANNED_SLUGS.filter((slug) => !registered.has(slug)).flatMap((slug) => [slug, slug.replace(/-/g, " ")]),
  ];
  assert.ok(forbidden.length >= 2, "the shelved list is not empty");
  assert.deepEqual(forbidden.filter((phrase) => text.includes(phrase)), []);
});

test("CLAUDE.md and AGENTS.md state the registered count in their phase line", { skip }, () => {
  const { visible } = loadRegistry();
  for (const file of ["CLAUDE.md", "AGENTS.md"]) {
    const matches = [...read(file).matchAll(/a working set of (\d+) simulations/g)];
    assert.equal(matches.length, 1, `${file} has one 'a working set of N simulations'`);
    assert.equal(Number(matches[0][1]), visible.length, file);
  }
});

// Counts under 20 are not judged: the base registers 20 and the count only rises this
// week, so a smaller number is a dated remark ("the five sims landed"), not a total.
test("every '<count> simulations' or '<count> sims' of 20 or more in README, CLAUDE.md and AGENTS.md is the registered count", { skip }, () => {
  const { visible } = loadRegistry();
  const pattern = /\b(\d+|[A-Za-z]+(?:-[A-Za-z]+)?)\s+(simulations|sims)\b/g;
  const wrong = [];
  let seen = 0;
  for (const file of ["README.md", "CLAUDE.md", "AGENTS.md"]) {
    for (const [phrase, count] of read(file).matchAll(pattern)) {
      const value = /^\d+$/.test(count) ? Number(count) : wordValue(count);
      if (Number.isNaN(value) || value < 20) continue;
      seen += 1;
      if (value !== visible.length) wrong.push(`${file}: ${phrase}`);
    }
  }
  assert.ok(seen >= 3, `expected at least three count statements, found ${seen}`);
  assert.deepEqual(wrong, []);
});

test("README's kernel contract mention, CLAUDE.md and AGENTS.md carry the INTERFACE.md version", { skip }, () => {
  const version = read("docs/INTERFACE.md").match(/\*\*Status: reviewed contract, (v\d+\.\d+\.\d+)/)?.[1];
  assert.match(version ?? "", /^v1\.\d+\.\d+$/);
  const readme = read("README.md");
  const paragraph = readme.split(/\n\s*\n/).find((block) => block.includes("The kernel contract in"));
  assert.ok(paragraph, "README.md keeps its 'The kernel contract in' paragraph");
  assert.ok(paragraph.includes(version), `README kernel contract paragraph names ${version}`);
  for (const file of ["CLAUDE.md", "AGENTS.md"]) {
    const line = read(file).split("\n").find((text) => text.includes("`docs/INTERFACE.md`: kernel contract"));
    assert.ok(line && line.includes(version), `${file} Related line names ${version}`);
  }
});
// AUTOMETTA-CONTRACT-END
