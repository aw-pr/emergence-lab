const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

const ROOT = resolve(process.env.ESSAY_ROOT ?? resolve(__dirname, "../.."));

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/233-essays-lattices-and-growth.md
const skip = process.env.ESSAYS_233 !== "1" && "set ESSAYS_233=1";

// Control and preset names were read from the compiled kernels and presets on
// dev bb85599d5 (2026-12-27); links are the confirmed sources on the card.
const SHARED = ["Grid quality", "Kernel preset", "Palette", "Pause", "Play", "Reset"];
const ESSAYS = {
  "abelian-sandpile": {
    "front": {
      "title": "Abelian Sandpile",
      "family": "Self-Organised Criticality",
      "slug": "abelian-sandpile",
      "subtitle": "Toppling grains relax a critical pile into fractal terraces."
    },
    "h1": "Abelian Sandpile",
    "sections": ["What it is", "The rule", "Why it's interesting", "Parameters to try", "Further reading"],
    "controls": ["Initial pile", "Topple threshold", "Grains per step", "Topples per step", "Fit pile to screen", "Simulation speed"],
    "presets": ["Classic critical", "Fast avalanches", "High threshold", "Sandstorm", "Mandala"],
    "links": ["https://doi.org/10.1103/PhysRevLett.59.381", "https://doi.org/10.1103/PhysRevLett.64.1613", "https://arxiv.org/abs/1208.4839"]
  },
  "ising-model": {
    "front": {
      "title": "2D Ising Model",
      "slug": "ising-model",
      "family": "Statistical Physics"
    },
    "h1": null,
    "sections": ["What it is", "The rule", "Why it is interesting", "Parameters to try", "Further reading"],
    "controls": ["Temperature", "Coupling", "External field", "Updates per frame", "Initial state", "Simulation speed"],
    "presets": ["Critical domains", "Cold quench", "Hot noise", "Positive field"],
    "links": ["https://doi.org/10.1007/BF02980577", "https://doi.org/10.1103/PhysRev.65.117", "https://doi.org/10.1063/1.1699114"]
  },
  "diffusion-limited-aggregation": {
    "front": {
      "title": "Diffusion-Limited Aggregation",
      "family": "Aggregation & Growth",
      "slug": "diffusion-limited-aggregation",
      "subtitle": "Random walkers freeze on contact into branching dendrites."
    },
    "h1": "Diffusion-Limited Aggregation",
    "sections": ["What it is", "The rule", "Why it's interesting", "Parameters to try", "Further reading"],
    "controls": ["Walkers per step", "Max walk steps", "Spawn radius", "Stickiness", "Seed count", "Colour by accretion age", "Simulation speed"],
    "presets": ["Branching", "Dense coral", "Multi-seed"],
    "links": ["https://doi.org/10.1103/PhysRevLett.47.1400", "https://doi.org/10.1103/PhysRevLett.53.286", "https://doi.org/10.1143/JPSJ.58.3875", "https://doi.org/10.1103/PhysRevLett.52.1033"]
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
  test(`233 ${slug} e1: front matter, title and sections`, { skip }, () => {
    const essay = parse(slug);
    assert.deepEqual(essay.front, want.front);
    assert.equal(essay.h1, want.h1);
    assert.deepEqual([...essay.sections.keys()], want.sections);
  });

  test(`233 ${slug} e2: 550 to 1000 words, no thin section`, { skip }, () => {
    const essay = parse(slug);
    const count = (text) => text.split(/\s+/).filter(Boolean).length;
    const words = count(essay.body);
    assert.ok(words >= 550 && words <= 1000, `${slug} has ${words} words`);
    for (const [name, text] of essay.sections) {
      assert.ok(count(text) >= 25, `${slug} "${name}" has ${count(text)} words`);
    }
  });

  test(`233 ${slug} e3: no em dash, no home path`, { skip }, () => {
    const { text, body } = parse(slug);
    assert.ok(body.trim().length > 0);
    assert.equal((text.match(/\u2014/g) ?? []).length, 0, "em dash");
    assert.doesNotMatch(text, /\/Users\//);
  });

  test(`233 ${slug} e4: every suggestion names a control the sim has`, { skip }, () => {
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

  test(`233 ${slug} e5: further reading links to confirmed sources only`, { skip }, () => {
    const essay = parse(slug);
    const items = bullets(essay.sections.get("Further reading"));
    assert.ok(items.length >= 2 && items.length <= 5, `${slug} has ${items.length} sources`);
    for (const item of items) assert.equal(links(item).length, 1, `one link each: ${item.slice(0, 70)}`);
    assert.deepEqual(links(essay.text).filter((url) => !want.links.includes(url)), [], "links not on the card");
  });
}
// AUTOMETTA-CONTRACT-END
