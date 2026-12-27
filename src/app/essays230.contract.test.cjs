const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

const ROOT = resolve(process.env.ESSAY_ROOT ?? resolve(__dirname, "../.."));

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/230-essays-escape-fractals.md
const skip = process.env.ESSAYS_230 !== "1" && "set ESSAYS_230=1";

// Control and preset names were read from the compiled kernels and presets on
// dev bb85599d5 (2026-12-27); links are the confirmed sources on the card.
const SHARED = ["Grid quality", "Kernel preset", "Palette", "Pause", "Play", "Reset"];
const ESSAYS = {
  "mandelbrot": {
    "front": {
      "title": "Mandelbrot",
      "family": "Escape-Time Fractals",
      "slug": "mandelbrot",
      "subtitle": "Iterating z² + c maps which points stay bounded forever."
    },
    "h1": "Mandelbrot",
    "sections": ["What it is", "The rule", "Why it's interesting", "Parameters to try", "Further reading"],
    "controls": ["Center X", "Center Y", "Zoom", "Max iterations", "Adaptive detail", "Palette phase", "Cycle speed", "Colour cycle multiplier"],
    "presets": ["Whole set", "Seahorse valley", "Spiral hub"],
    "links": ["https://doi.org/10.1111/j.1749-6632.1980.tb29690.x", "https://doi.org/10.24033/asens.1491", "https://doi.org/10.2307/121009", "https://doi.org/10.1007/978-3-642-61717-1"]
  },
  "julia-set": {
    "front": {
      "title": "Julia Set",
      "family": "Escape-Time Fractals",
      "slug": "julia-set",
      "subtitle": "A fixed seed c splits the plane into prisoner and escapee sets."
    },
    "h1": "Julia Set",
    "sections": ["What it is", "The rule", "Why it's interesting", "Parameters to try", "Further reading"],
    "controls": ["C real", "C imaginary", "Center X", "Center Y", "Zoom", "Max iterations", "Adaptive detail", "Palette phase", "Cycle speed", "Colour cycle multiplier"],
    "presets": ["Dendrite seed", "Douady rabbit"],
    "links": ["https://www.numdam.org/item/JMPA_1918_8_1__47_0/", "https://doi.org/10.24033/bsmf.998", "https://doi.org/10.1007/978-3-642-61717-1"]
  },
  "burning-ship": {
    "front": {
      "title": "Burning Ship",
      "family": "Escape-Time Fractals",
      "slug": "burning-ship",
      "subtitle": "Absolute-value iteration forges a jagged flaming hull."
    },
    "h1": "Burning Ship",
    "sections": ["What it is", "The rule", "Why it's interesting", "Parameters to try", "Further reading"],
    "controls": ["Center X", "Center Y", "Zoom", "Max iterations", "Adaptive detail", "Palette phase", "Cycle speed", "Colour cycle multiplier"],
    "presets": ["Harbour view", "Mast detail", "Ridge deep zoom"],
    "links": ["https://doi.org/10.1016/0097-8493%2892%2990032-Q", "https://en.wikipedia.org/wiki/Burning_Ship_fractal", "https://doi.org/10.1007/978-3-642-61717-1"]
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
  test(`230 ${slug} e1: front matter, title and sections`, { skip }, () => {
    const essay = parse(slug);
    assert.deepEqual(essay.front, want.front);
    assert.equal(essay.h1, want.h1);
    assert.deepEqual([...essay.sections.keys()], want.sections);
  });

  test(`230 ${slug} e2: 550 to 1000 words, no thin section`, { skip }, () => {
    const essay = parse(slug);
    const count = (text) => text.split(/\s+/).filter(Boolean).length;
    const words = count(essay.body);
    assert.ok(words >= 550 && words <= 1000, `${slug} has ${words} words`);
    for (const [name, text] of essay.sections) {
      assert.ok(count(text) >= 25, `${slug} "${name}" has ${count(text)} words`);
    }
  });

  test(`230 ${slug} e3: no em dash, no home path`, { skip }, () => {
    const { text, body } = parse(slug);
    assert.ok(body.trim().length > 0);
    assert.equal((text.match(/\u2014/g) ?? []).length, 0, "em dash");
    assert.doesNotMatch(text, /\/Users\//);
  });

  test(`230 ${slug} e4: every suggestion names a control the sim has`, { skip }, () => {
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

  test(`230 ${slug} e5: further reading links to confirmed sources only`, { skip }, () => {
    const essay = parse(slug);
    const items = bullets(essay.sections.get("Further reading"));
    assert.ok(items.length >= 2 && items.length <= 5, `${slug} has ${items.length} sources`);
    for (const item of items) assert.equal(links(item).length, 1, `one link each: ${item.slice(0, 70)}`);
    assert.deepEqual(links(essay.text).filter((url) => !want.links.includes(url)), [], "links not on the card");
  });
}
// AUTOMETTA-CONTRACT-END
