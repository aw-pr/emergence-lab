const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

const ROOT = resolve(process.env.ESSAY_ROOT ?? resolve(__dirname, "../.."));

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/232-essays-swarms-and-lenia.md
const skip = process.env.ESSAYS_232 !== "1" && "set ESSAYS_232=1";

// Control and preset names were read from the compiled kernels and presets on
// dev bb85599d5 (2026-12-27); links are the confirmed sources on the card.
const SHARED = ["Grid quality", "Kernel preset", "Palette", "Pause", "Play", "Reset"];
const ESSAYS = {
  "boids": {
    "front": {
      "title": "Boids",
      "family": "Swarm & Flocking",
      "slug": "boids",
      "subtitle": "Three steering urges turn scattered agents into a flock."
    },
    "h1": "Boids",
    "sections": ["What it is", "The rule", "Why it's interesting", "Parameters to try", "Further reading"],
    "controls": ["Obstacle layout", "Obstacle amount", "Boid count", "Initial flocks", "Visual radius", "Separation radius", "Max speed", "Alignment", "Cohesion", "Separation", "Point size (px)", "Simulation speed"],
    "presets": ["Balanced flock", "Tight flock", "Scatter"],
    "links": ["https://doi.org/10.1145/37402.37406", "https://www.red3d.com/cwr/boids/", "https://doi.org/10.1006/jtbi.2002.3065", "https://doi.org/10.1073/pnas.0711437105"]
  },
  "physarum": {
    "front": {
      "title": "Physarum",
      "family": "Stigmergy",
      "slug": "physarum",
      "subtitle": "Trail-following agents weave a slime-mould transport network."
    },
    "h1": "Physarum",
    "sections": ["What it is", "The rule", "Why it's interesting", "Parameters to try", "Further reading"],
    "controls": ["Agent count", "Sensor angle (°)", "Sensor distance", "Turn speed (°)", "Move speed", "Deposit amount", "Evaporation", "Steps per frame", "Simulation speed"],
    "presets": ["Veins", "Coral fans", "Filigree web", "Root mat", "Restless threads"],
    "links": ["https://doi.org/10.1162/artl.2010.16.2.16202", "https://doi.org/10.1126/science.1177894", "https://doi.org/10.1038/35035159"]
  },
  "lenia": {
    "front": {
      "title": "Lenia",
      "family": "Cellular Automata",
      "slug": "lenia",
      "subtitle": "A continuous Game of Life where soft blobs condense and glide."
    },
    "h1": "Lenia",
    "sections": ["What it is", "The rule", "Why it's interesting", "Parameters to try", "Further reading"],
    "controls": ["Growth centre (μ)", "Growth width (σ)", "Growth drift (μ swing)", "Time step", "Kernel radius", "Steps per frame", "Simulation speed"],
    "presets": ["Drifting soup", "Still spots", "Geminium storm", "Living labyrinth"],
    "links": ["https://arxiv.org/abs/1812.05433", "https://arxiv.org/abs/2005.03742", "https://arxiv.org/abs/1111.1567", "https://chakazul.github.io/lenia.html"]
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
  test(`232 ${slug} e1: front matter, title and sections`, { skip }, () => {
    const essay = parse(slug);
    assert.deepEqual(essay.front, want.front);
    assert.equal(essay.h1, want.h1);
    assert.deepEqual([...essay.sections.keys()], want.sections);
  });

  test(`232 ${slug} e2: 550 to 1000 words, no thin section`, { skip }, () => {
    const essay = parse(slug);
    const count = (text) => text.split(/\s+/).filter(Boolean).length;
    const words = count(essay.body);
    assert.ok(words >= 550 && words <= 1000, `${slug} has ${words} words`);
    for (const [name, text] of essay.sections) {
      assert.ok(count(text) >= 25, `${slug} "${name}" has ${count(text)} words`);
    }
  });

  test(`232 ${slug} e3: no em dash, no home path`, { skip }, () => {
    const { text, body } = parse(slug);
    assert.ok(body.trim().length > 0);
    assert.equal((text.match(/\u2014/g) ?? []).length, 0, "em dash");
    assert.doesNotMatch(text, /\/Users\//);
  });

  test(`232 ${slug} e4: every suggestion names a control the sim has`, { skip }, () => {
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

  test(`232 ${slug} e5: further reading links to confirmed sources only`, { skip }, () => {
    const essay = parse(slug);
    const items = bullets(essay.sections.get("Further reading"));
    assert.ok(items.length >= 2 && items.length <= 5, `${slug} has ${items.length} sources`);
    for (const item of items) assert.equal(links(item).length, 1, `one link each: ${item.slice(0, 70)}`);
    assert.deepEqual(links(essay.text).filter((url) => !want.links.includes(url)), [], "links not on the card");
  });
}
// AUTOMETTA-CONTRACT-END
