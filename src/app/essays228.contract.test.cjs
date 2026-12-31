const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

const ROOT = resolve(process.env.ESSAY_ROOT ?? resolve(__dirname, "../.."));

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/228-essays-binary-automata.md
const skip = process.env.ESSAYS_228 !== "1" && "set ESSAYS_228=1";

// Control and preset names were read from the compiled kernels and presets on
// dev bb85599d5 (2026-12-27); links are the confirmed sources on the card.
const SHARED = ["Grid quality", "Kernel preset", "Palette", "Pause", "Play", "Reset"];
const ESSAYS = {
  "game-of-life": {
    "front": {
      "title": "Game of Life",
      "family": "Cellular Automata",
      "slug": "game-of-life",
      "subtitle": "Birth and survival rules on a grid breed gliders and still lifes."
    },
    "h1": "Game of Life",
    "sections": ["What it is", "The rule", "Why it's interesting", "Parameters to try", "Further reading"],
    "controls": ["Birth min", "Birth max", "Survive min", "Survive max", "Seed density", "Spark rate", "Age shading", "Simulation speed"],
    "presets": ["Conway", "Maze-like", "Dense ash"],
    "links": ["https://doi.org/10.1038/scientificamerican1070-120", "https://doi.org/10.1201/9780429487309", "https://doi.org/10.1007/978-1-4471-0129-1_18"]
  },
  "brians-brain": {
    "front": {
      "title": "Brian's Brain",
      "family": "Cellular Automata",
      "slug": "brians-brain",
      "subtitle": "A three-state automaton with refractory cells and travelling wavefronts."
    },
    "h1": "Brian's Brain",
    "sections": ["What it is", "The rule", "Why it's interesting", "Parameters to try", "Further reading"],
    "controls": ["Birth count", "Seed density", "Dying value", "Simulation speed"],
    "presets": ["Classic waves", "Sparse spirals", "Storm"],
    "links": ["https://www.fourmilab.ch/cellab/manual/rules.html", "https://doi.org/10.7551/mitpress/1763.001.0001", "https://en.wikipedia.org/wiki/Brian%27s_Brain", "https://doi.org/10.1137/0134040"]
  },
  "elementary-cellular-automata": {
    "front": {
      "title": "Elementary Cellular Automata",
      "family": "Cellular Automata",
      "slug": "elementary-cellular-automata",
      "subtitle": "A one-dimensional Wolfram rule grows row by row into complexity."
    },
    "h1": "Elementary Cellular Automata",
    "sections": ["What it is", "The rule", "Why it's interesting", "Parameters to try", "Further reading"],
    "controls": ["Rule", "Seed mode", "Steps per frame", "Simulation speed"],
    "presets": ["Rule 30 chaos", "Rule 90 triangles", "Rule 110 complexity", "Rule 184 traffic"],
    "links": ["https://doi.org/10.1103/RevModPhys.55.601", "https://doi.org/10.1016/0167-2789%2884%2990245-8", "https://doi.org/10.25088/complexsystems.15.1.1", "https://www.wolframscience.com/nks/p317/"]
  }
};

function parse(slug) {
  const text = readFileSync(resolve(ROOT, `essays/${slug}.md`), "utf8");
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  const body = match ? match[2] : text;
  const front = {};
  for (const line of match ? match[1].split("\n") : []) {
    const colon = line.indexOf(":");
    front[line.slice(0, colon)] = line.slice(colon + 1).trim().replace(/^"(.*)"$/, "$1");
  }
  const sections = new Map();
  let name = "";
  for (const line of body.split("\n")) {
    if (line.startsWith("## ")) {
      name = line.slice(3).trim();
      sections.set(name, "");
    } else if (name) sections.set(name, `${sections.get(name)}${line}\n`);
  }
  return { text, body, front, sections, h1: /^# (.+)$/m.exec(body)?.[1] ?? null };
}

// A bullet runs from its "- " to the next one, continuation lines included.
const bullets = (section) =>
  `\n${section ?? ""}`.split(/\n- /).slice(1).map((item) => item.replace(/\s+/g, " ").trim());
const bold = (text) => [...text.matchAll(/\*\*([^*]+)\*\*/g)].map((match) => match[1].replace(/\s+/g, " ").trim());
const links = (text) => [...text.matchAll(/https?:\/\/[^\s)>\]]+/g)].map((match) => match[0].replace(/[.,;]+$/, ""));

for (const [slug, want] of Object.entries(ESSAYS)) {
  test(`228 ${slug} e1: front matter, title and sections`, { skip }, () => {
    const essay = parse(slug);
    assert.deepEqual(essay.front, want.front);
    assert.equal(essay.h1, want.h1);
    assert.deepEqual([...essay.sections.keys()], want.sections);
  });

  test(`228 ${slug} e2: 550 to 1000 words, no thin section`, { skip }, () => {
    const essay = parse(slug);
    const count = (text) => text.split(/\s+/).filter(Boolean).length;
    const words = count(essay.body);
    assert.ok(words >= 550 && words <= 1000, `${slug} has ${words} words`);
    for (const [name, text] of essay.sections) {
      assert.ok(count(text) >= 25, `${slug} "${name}" has ${count(text)} words`);
    }
  });

  test(`228 ${slug} e3: no em dash, no home path`, { skip }, () => {
    const { text, body } = parse(slug);
    assert.ok(body.trim().length > 0);
    assert.equal((text.match(/\u2014/g) ?? []).length, 0, "em dash");
    assert.doesNotMatch(text, /\/Users\//);
  });

  test(`228 ${slug} e4: every suggestion names a control the sim has`, { skip }, () => {
    const essay = parse(slug);
    const real = new Set([...want.controls, ...want.presets, ...SHARED]);
    const tries = bullets(essay.sections.get("Parameters to try"));
    assert.ok(tries.length >= 3 && tries.length <= 6, `${slug} has ${tries.length} suggestions`);
    for (const item of tries) {
      const names = bold(item);
      assert.ok(names.length > 0, `no control in bold: ${item.slice(0, 70)}`);
    }
    assert.deepEqual(bold(essay.body).filter((name) => !real.has(name)), [], "bold names that are not controls");
    const own = new Set(tries.flatMap(bold).filter((name) => want.controls.includes(name)));
    assert.ok(own.size >= 2, `${slug} names ${own.size} of its own controls`);
  });

  test(`228 ${slug} e5: further reading links to confirmed sources only`, { skip }, () => {
    const essay = parse(slug);
    const items = bullets(essay.sections.get("Further reading"));
    assert.ok(items.length >= 2 && items.length <= 5, `${slug} has ${items.length} sources`);
    for (const item of items) assert.equal(links(item).length, 1, `one link each: ${item.slice(0, 70)}`);
    assert.deepEqual(links(essay.text).filter((url) => !want.links.includes(url)), [], "links not on the card");
  });
}
// AUTOMETTA-CONTRACT-END
