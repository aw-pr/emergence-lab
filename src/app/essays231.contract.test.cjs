const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

const ROOT = resolve(process.env.ESSAY_ROOT ?? resolve(__dirname, "../.."));

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/231-essays-attractors-and-phases.md
const skip = process.env.ESSAYS_231 !== "1" && "set ESSAYS_231=1";

// Control and preset names were read from the compiled kernels and presets on
// dev bb85599d5 (2026-12-27); links are the confirmed sources on the card.
const SHARED = ["Grid quality", "Kernel preset", "Palette", "Pause", "Play", "Reset"];
const ESSAYS = {
  "lorenz-attractor": {
    "front": {
      "title": "Lorenz Attractor",
      "family": "Chaotic Systems",
      "slug": "lorenz-attractor",
      "subtitle": "A three-variable flow traces the butterfly strange attractor."
    },
    "h1": "Lorenz Attractor",
    "sections": ["What it is", "The rule", "Why it's interesting", "Parameters to try", "Further reading"],
    "controls": ["Attractor", "Sigma (Lorenz)", "Rho (Lorenz)", "Beta (Lorenz)", "Steps per frame", "Fade", "Ribbon width", "Colour by height", "Colour cycle", "Simulation speed"],
    "presets": ["Classic butterfly", "Wide wings", "Dense wings", "Fast trace", "Rössler spiral", "Thomas coil", "Aizawa spindle", "Halvorsen bloom"],
    "links": ["https://doi.org/10.1175/1520-0469%281963%29020%3C0130:DNF%3E2.0.CO;2", "https://doi.org/10.1007/978-1-4612-5767-7", "https://doi.org/10.1007/s002080010018", "https://doi.org/10.1016/0375-9601%2876%2990101-8", "https://doi.org/10.1142/S0218127499001383"]
  },
  "clifford-dejong": {
    "front": {
      "title": "Clifford & De Jong",
      "family": "Chaotic Systems",
      "slug": "clifford-dejong",
      "subtitle": "Two sin/cos rules scatter millions of points into gauzy attractors."
    },
    "h1": "Clifford & De Jong Attractors",
    "sections": ["What it is", "The rule", "Why it cannot escape", "Colouring a histogram", "Parameters to try", "Provenance", "Further reading"],
    "controls": ["Map", "a", "b", "c", "d", "Drift amount", "Drift speed", "Points per frame", "Exposure", "Fade", "Colour by", "Colour cycle", "Simulation speed"],
    "presets": ["Clifford classic", "Clifford veils", "Clifford bloom", "De Jong classic", "De Jong swan", "De Jong heart", "Svensson drape", "Svensson moth", "Clifford morph", "De Jong morph"],
    "links": ["https://paulbourke.net/fractals/clifford/", "https://paulbourke.net/fractals/peterdejong/"]
  },
  "kuramoto-oscillators": {
    "front": {
      "title": "Kuramoto Oscillators",
      "family": "Synchronisation",
      "slug": "kuramoto-oscillators",
      "subtitle": "Coupled phases cross a threshold and begin to move together."
    },
    "h1": "Kuramoto oscillators",
    "sections": ["What it is", "The rule", "Why it is interesting", "Parameters to try", "Further reading"],
    "controls": ["Coupling", "Frequency spread", "Phase noise", "Time step", "Coupling mode", "Initial pattern", "Simulation speed"],
    "presets": ["Local phase waves", "Vortex field", "Global threshold", "Global lock"],
    "links": ["https://doi.org/10.1007/BFb0013365", "https://doi.org/10.1016/S0167-2789%2800%2900094-4", "https://doi.org/10.1103/RevModPhys.77.137", "https://arxiv.org/abs/cond-mat/0408553"]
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
  test(`231 ${slug} e1: front matter, title and sections`, { skip }, () => {
    const essay = parse(slug);
    assert.deepEqual(essay.front, want.front);
    assert.equal(essay.h1, want.h1);
    assert.deepEqual([...essay.sections.keys()], want.sections);
  });

  test(`231 ${slug} e2: 550 to 1000 words, no thin section`, { skip }, () => {
    const essay = parse(slug);
    const count = (text) => text.split(/\s+/).filter(Boolean).length;
    const words = count(essay.body);
    assert.ok(words >= 550 && words <= 1000, `${slug} has ${words} words`);
    for (const [name, text] of essay.sections) {
      assert.ok(count(text) >= 25, `${slug} "${name}" has ${count(text)} words`);
    }
  });

  test(`231 ${slug} e3: no em dash, no home path`, { skip }, () => {
    const { text, body } = parse(slug);
    assert.ok(body.trim().length > 0);
    assert.equal((text.match(/\u2014/g) ?? []).length, 0, "em dash");
    assert.doesNotMatch(text, /\/Users\//);
  });

  test(`231 ${slug} e4: every suggestion names a control the sim has`, { skip }, () => {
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

  test(`231 ${slug} e5: further reading links to confirmed sources only`, { skip }, () => {
    const essay = parse(slug);
    const items = bullets(essay.sections.get("Further reading"));
    assert.ok(items.length >= 2 && items.length <= 5, `${slug} has ${items.length} sources`);
    for (const item of items) assert.equal(links(item).length, 1, `one link each: ${item.slice(0, 70)}`);
    assert.deepEqual(links(essay.text).filter((url) => !want.links.includes(url)), [], "links not on the card");
  });
}
// AUTOMETTA-CONTRACT-END
