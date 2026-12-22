import { test, expect, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/223-picture-photographs-exhibits.md
const contract = process.env.PICTURE_PHOTOGRAPHS === "223" ? test : test.skip;
const TISSUE = "weights-as-tissue";
const MERGING = "network-merging";
const KERNEL_CLASS: Record<string, string> = { [TISSUE]: "WeightsAsTissueKernel", [MERGING]: "NetworkMergingKernel" };
const LOOK = resolve("state/uat/223-picture-photographs-exhibits/look");
const SIDE = 256;
const VALUES = SIDE * SIDE * 3;
// The kernels lay their panels out in grid cells, 64 to a picture's side.
const LAYOUT_SIDE = 64;

// Every picture error below is a mean squared error over RGB in [0, 1], read
// off the screen at the centre of each of the 65,536 samples against the 256
// by 256 photograph premultiplied over black. For scale: a blank picture reads
// 0.0422 on the monarch and 0.0941 on the elephant, and no picture of 64 by 64
// blocks can read below 0.00503 or 0.00229, the photographs' own errors
// against their 4 by 4 block averages.

// A picture that is still training counts as learnt at or below this.
const LEARNT: Record<string, number> = { monarch: 0.0049, elephant: 0.0019, "aw-mark": 0.0011 };
// A learnt picture read again after a poll found it: training jitters.
const HELD_AT_MOST = 0.006;
// Network Merging's two parents once training has stopped at 900 steps.
const PARENT = { monarch: 0.0056, elephant: 0.003 };
// The kernel's own block picture, shown when the graphics pass is off: learnt.
const BLOCKS_LEARNT = 0.0084;
// And no sharper than this: no picture of 64 by 64 blocks can read below 0.00503.
const BLOCKS_AT_LEAST = 0.005;
// The heavy-damage strike leaves the picture at least this wrong.
const STRUCK_AT_LEAST = 0.026;
// The brush leaves the picture at least this wrong.
const BRUSHED_AT_LEAST = 0.15;
// The share of the monarch's 4 by 4 sample blocks that are one flat colour on
// screen, learnt or struck. The block picture reads 1. The photographs
// themselves read 0.743 (monarch) and 0.626 (elephant), their black ground,
// and a picture drawn at 256 points nears its photograph's share as it learns.
const TISSUE_FLAT_AT_MOST = 0.85;
// The same share for each of Network Merging's three panels.
const MERGING_FLAT_AT_MOST = 0.85;
// The share of sharp edges between samples that show a colour in between.
const SMOOTH_AT_LEAST = 0.75;
// Sharp edges the learnt monarch shows, so that share is judged on enough of them.
const EDGES_AT_LEAST = 370;
// Distinct colours, in steps of a twentieth, across the learnt weight blocks.
const WEIGHT_COLOURS_AT_LEAST = 48;
// The share of learnt weight blocks whose brightest channel reaches 0.2.
const WEIGHTS_BRIGHT_AT_LEAST = 0.73;
// The share of weight blocks the brush visibly changes.
const BRUSH_CHANGED_AT_LEAST = 0.44;
// The operator's: the sibling midpoint against the two parents laid over each other.
const SIBLING_FADE_AT_MOST = 0.019;
// The operator's: the same reading for strangers.
const STRANGER_FADE_AT_LEAST = 0.021;
// The operator's: strangers break by at least this many times the siblings' reading.
const STRANGER_OVER_SIBLING = 1.4;
// At an end of the slider the blend panel and its parent show one network;
// at the midpoint the same reading is about 0.013.
const ENDS_AGREE = 0.0003;
// The share of the blend's colour values above 0.15 once a picture has formed:
// 0.03 at 8 training steps, 0.27 at 48 and 0.28 to 0.31 from there to the fork.
const OPENING_LIT_ABOVE = 0.22;
// The blend has to be lit by this training step, the fork, long before training
// ends at 900. Counted in steps, not seconds, so a slow host reads the same.
const OPENING_BEFORE_STEP = 300;
// How far the sweep moves the blend from the learnt frame.
const SWEEP_MOVES_AT_LEAST = 0.041;
// The share of a thumbnail's lit pixels whose right-hand neighbour is the same
// colour: card 214's bound, which stays in force.
const THUMBNAIL_FLAT_AT_MOST = 0.45;
// A thumbnail has at least this many lit pixels.
const THUMBNAIL_LIT_AT_LEAST = 23_000;
// And at least this many colours among every 97th pixel.
const THUMBNAIL_COLOURS_AT_LEAST = 350;
// Training steps after which Network Merging has stopped training, at 900.
const MERGING_TRAINED = 910;
// Training steps given to the block picture.
const BLOCKS_STEPS = 1200;
// The heavy-damage strike falls at 600 steps; the page pauses itself here,
const STRIKE_SEEN = 603;
// and no later than here.
const STRIKE_PAUSED_BY = 612;
// Milliseconds a poll waits for a picture.
const PATIENCE = 240_000;
// The page seeds each network from Math.random; pinned so every network in
// this file starts from seed 1, the seed card 222's Node oracle reads.
const PAGE_SEED = 1;
// The thumbnails that show the two drawings.
const OLD_THUMBNAIL: Record<string, string> = {
  [TISSUE]: "b510d42e4e44da3776a9e67da6e2c31ca297a465649a2bf479400c1c164da0d9",
  [MERGING]: "24da08c2112c4107b96cc123c6eff3c4df5b134ff63713fd7c3c5da2941715cc",
};


type Arr = Float32Array;
interface Rect { x: number; y: number; width: number; height: number; scale?: number; cellWidth?: number; cellHeight?: number; rows?: number; cols?: number }
interface Geometry {
  grid: { w: number; h: number }; box: { x: number; y: number; width: number; height: number }; view: number;
  renderer: string; simulation: string | null; samples: string | null; panels: Record<string, Rect>; weights: Rect[];
}

const read = (path: string) => readFileSync(resolve(path), "utf8");
const mse = (a: Arr, b: Arr) => a.reduce((sum, v, i) => sum + (v - b[i]) ** 2, 0) / a.length;
function artwork(id: string): Arr {
  const image = decodePng(readFileSync(resolve(`art/targets/${id}-${SIDE}.png`)));
  expect([image.width, image.height], `${id} artwork size`).toEqual([SIDE, SIDE]);
  const rgb = new Float32Array(VALUES);
  for (let p = 0; p < SIDE * SIDE; p += 1) for (let c = 0; c < 3; c += 1) rgb[p * 3 + c] = (image.rgba[p * 4 + c] / 255) * (image.rgba[p * 4 + 3] / 255);
  return rgb;
}
function flip(art: Arr): Arr {
  const out = new Float32Array(VALUES);
  for (let j = 0; j < SIDE; j += 1) out.set(art.subarray((SIDE - 1 - j) * SIDE * 3, (SIDE - j) * SIDE * 3), j * SIDE * 3);
  return out;
}

function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`console error: ${message.text()}`);
  });
  return problems;
}
// Called before every navigation of every page this file opens.
const pinSeed = (page: Page) => page.addInitScript((seed) => { Math.random = () => seed / 0x100000000; }, PAGE_SEED);
// Only the canvas paints: overlays stay out of shots. Controls take events.
async function open(page: Page, slug: string, query = "") {
  await pinSeed(page);
  await page.goto(`/${query}#/${slug}`);
  const canvas = page.locator(".sim-view__canvas");
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await expect(canvas).toHaveAttribute("data-render-size", /^\d+x\d+$/, { timeout: 30_000 });
  await expect(canvas).toHaveAttribute("data-simulation-renderer", /.+/, { timeout: 30_000 });
  await expect(page.locator(".sim-view")).not.toHaveClass(/sim-view--immersive/);
  await page.addStyleTag({ content: "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }" });
}
const iterations = (page: Page) =>
  page.evaluate(() => Number((document.querySelector(".controls__iteration")?.textContent ?? "0").replace(/[^0-9]/g, "")) || 0);
async function setParam(page: Page, key: string, value: string | boolean) {
  await page.locator(`[data-param-key="${key}"]`).evaluate((el: HTMLInputElement, v) => {
    if (typeof v === "boolean") el.checked = v;
    else el.value = v;
    el.dispatchEvent(new Event(el.type === "range" ? "input" : "change"));
  }, value);
  await page.waitForTimeout(500);
}
async function choosePreset(page: Page, id: string) {
  const select = page.locator("label.control", { hasText: "Kernel preset" }).locator("select");
  await expect(select.locator(`option[value="${id}"]`), `the preset menu offers ${id}`).toHaveCount(1);
  await select.evaluate((el: HTMLSelectElement, v) => {
    el.value = v;
    el.dispatchEvent(new Event("change"));
  }, id);
  await page.waitForTimeout(500);
}
// The layout is a pure function of the grid size, so a second instance of the
// kernel at the page's grid reports where the page's panels are.
async function geometry(page: Page, slug: string): Promise<Geometry> {
  return page.evaluate(async ([slug, kernelClass]) => {
    const canvas = document.querySelector(".sim-view__canvas") as HTMLCanvasElement;
    const [w, h] = (canvas.dataset.renderSize ?? "0x0").split("x").map(Number);
    const kernel = new (await import(/* @vite-ignore */ `/src/sims/${slug}/kernel.ts`))[kernelClass]();
    kernel.init(w, h, { seed: 1 });
    const layout = JSON.parse(JSON.stringify(kernel.layout));
    const r = canvas.getBoundingClientRect();
    const panels = "picture" in layout ? { picture: layout.picture } : { a: layout.a, blend: layout.blend, b: layout.b };
    return {
      grid: { w, h }, box: { x: r.left, y: r.top, width: r.width, height: r.height }, view: window.innerWidth,
      renderer: canvas.dataset.renderer ?? "", simulation: canvas.dataset.simulationRenderer ?? null,
      samples: canvas.dataset.pictureSamples ?? null, panels, weights: layout.weights ?? [],
    };
  }, [slug, KERNEL_CLASS[slug]]);
}
// Where a rectangle of the grid lies in a screenshot, in device pixels. The
// grid is letterboxed into the canvas and on WebGL2 grid row 0 is the bottom.
function onScreen(image: DecodedImage, g: Geometry, r: Rect) {
  const device = image.width / g.view;
  const s = Math.min(g.box.width / g.grid.w, g.box.height / g.grid.h);
  const left = g.box.x + (g.box.width - g.grid.w * s) / 2 + r.x * s;
  const top = g.box.y + (g.box.height - g.grid.h * s) / 2 + (g.grid.h - r.y - r.height) * s;
  return { left: left * device, top: top * device, width: r.width * s * device, height: r.height * s * device };
}
const pixel = (image: DecodedImage, x: number, y: number) => (Math.floor(y) * image.width + Math.floor(x)) * 4;
// A picture panel read at the centre of each of its 256 by 256 samples, top row first.
function panel(image: DecodedImage, g: Geometry, name: string): Arr {
  const at = onScreen(image, g, g.panels[name]);
  const out = new Float32Array(VALUES);
  for (let j = 0; j < SIDE; j += 1) {
    for (let i = 0; i < SIDE; i += 1) {
      const o = pixel(image, at.left + ((i + 0.5) * at.width) / SIDE, at.top + ((j + 0.5) * at.height) / SIDE);
      for (let c = 0; c < 3; c += 1) out[(j * SIDE + i) * 3 + c] = image.rgba[o + c] / 255;
    }
  }
  return out;
}
async function shot(page: Page, name?: string) {
  const png = await page.screenshot();
  if (name) {
    mkdirSync(dirname(resolve(LOOK, name)), { recursive: true });
    writeFileSync(resolve(LOOK, `${name}.png`), png);
  }
  return decodePng(png);
}
async function reaches(page: Page, g: Geometry, pairs: Array<[string, Arr, number]>, label: string) {
  await expect.poll(async () => {
    const image = await shot(page);
    return Math.max(...pairs.map(([name, art, bound]) => mse(panel(image, g, name), art) / bound));
  }, { timeout: PATIENCE, intervals: [1000], message: label }).toBeLessThanOrEqual(1);
}
function upright(image: DecodedImage, g: Geometry, name: string, art: Arr, label: string) {
  const seen = panel(image, g, name);
  expect(mse(seen, flip(art)), `${label} is upright`).toBeGreaterThan(3 * mse(seen, art));
}
function drawnOnTheGraphicsCard(g: Geometry, label: string) {
  expect(g.renderer, `${label}: WebGL2`).toBe("webgl2");
  expect(g.simulation, `${label}: data-simulation-renderer`).toBe("gpu-picture");
  expect(g.samples, `${label}: data-picture-samples`).toBe("256");
}
// The share of a picture's 64 by 64 blocks of 4 by 4 samples that are one flat
// colour on screen. The block picture reads 1; a picture drawn at 256 points
// reads flat only where the photograph itself is flat.
function flatBlocks(seen: Arr): number {
  let flat = 0;
  for (let bj = 0; bj < 64; bj += 1) {
    for (let bi = 0; bi < 64; bi += 1) {
      let same = true;
      const first = ((bj * 4) * SIDE + bi * 4) * 3;
      for (let d = 0; d < 16 && same; d += 1) {
        const o = ((bj * 4 + (d >> 2)) * SIDE + bi * 4 + (d & 3)) * 3;
        same = seen[o] === seen[first] && seen[o + 1] === seen[first + 1] && seen[o + 2] === seen[first + 2];
      }
      if (same) flat += 1;
    }
  }
  return flat / 4096;
}

// The photograph moved by whole samples, for telling a picture that sits one
// sample off its rectangle from one that sits on it.
function shifted(art: Arr, dx: number, dy: number): Arr {
  const out = new Float32Array(VALUES);
  for (let j = 0; j < SIDE; j += 1) {
    for (let i = 0; i < SIDE; i += 1) {
      const [si, sj] = [i - dx, j - dy];
      if (si < 0 || sj < 0 || si >= SIDE || sj >= SIDE) continue;
      out.set(art.subarray((sj * SIDE + si) * 3, (sj * SIDE + si) * 3 + 3), (j * SIDE + i) * 3);
    }
  }
  return out;
}
function inPlace(seen: Arr, art: Arr, label: string) {
  const here = mse(seen, art);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    expect(mse(seen, shifted(art, dx, dy)), `${label}: the picture sits on its rectangle, not one sample ${dx}, ${dy} off it`).toBeGreaterThan(here);
  }
}
// Between two neighbouring samples that differ, a smoothly drawn picture
// shows a colour between them; a picture scaled up by repeating samples shows
// one or the other. Returns the share of such pairs with a colour between.
function blended(image: DecodedImage, g: Geometry, name: string): number {
  const at = onScreen(image, g, g.panels[name]);
  let pairs = 0;
  let between = 0;
  for (let j = 0; j < SIDE; j += 1) {
    for (let i = 0; i + 1 < SIDE; i += 1) {
      const y = at.top + ((j + 0.5) * at.height) / SIDE;
      const [left, middle, right] = [i + 0.5, i + 1, i + 1.5].map((x) => pixel(image, at.left + (x * at.width) / SIDE, y));
      for (let c = 0; c < 3; c += 1) {
        const [a, m, b] = [image.rgba[left + c], image.rgba[middle + c], image.rgba[right + c]];
        if (Math.abs(a - b) < 48) continue;
        pairs += 1;
        if (m > Math.min(a, b) + 8 && m < Math.max(a, b) - 8) between += 1;
      }
    }
  }
  expect(pairs, `${name}: enough edges to judge: ${pairs}, at least ${EDGES_AT_LEAST}`).toBeGreaterThanOrEqual(EDGES_AT_LEAST);
  return between / pairs;
}

async function press(page: Page, label: "Pause" | "Play") {
  await page.locator(".controls button", { hasText: new RegExp(`^${label}$`) }).first().dispatchEvent("click");
  await page.waitForTimeout(500);
}
// Grid cell (gx, gy) to CSS pixels, for the mouse and for comparing heights.
function toScreen(g: Geometry, gx: number, gy: number): [number, number] {
  const s = Math.min(g.box.width / g.grid.w, g.box.height / g.grid.h);
  return [g.box.x + (g.box.width - g.grid.w * s) / 2 + gx * s, g.box.y + (g.box.height - g.grid.h * s) / 2 + (g.grid.h - gy) * s];
}
interface WeightPanel extends Rect { rows: number; cols: number; cellWidth: number; cellHeight: number }
const weightPanels = (g: Geometry) => g.weights.map((w) => {
  const [rows, cols, cellWidth, cellHeight] = [w.rows ?? 0, w.cols ?? 0, w.cellWidth ?? 0, w.cellHeight ?? 0];
  return { ...w, rows, cols, cellWidth, cellHeight, width: cols * cellWidth, height: rows * cellHeight } as WeightPanel;
});
function weightBlockColours(image: DecodedImage, g: Geometry): number[][] {
  const out: number[][] = [];
  for (const w of weightPanels(g)) {
    const at = onScreen(image, g, w);
    for (let r = 0; r < w.rows; r += 1) {
      for (let c = 0; c < w.cols; c += 1) {
        const o = pixel(image, at.left + ((c + 0.5) * at.width) / w.cols, at.top + ((r + 0.5) * at.height) / w.rows);
        out.push([0, 1, 2].map((k) => image.rgba[o + k] / 255));
      }
    }
  }
  return out;
}
function changedShare(was: DecodedImage, now: DecodedImage, g: Geometry): number {
  const a = weightBlockColours(was, g);
  const b = weightBlockColours(now, g);
  return b.filter((c, i) => Math.max(...c.map((v, k) => Math.abs(v - a[i][k]))) > 0.04).length / b.length;
}
const within = (id: string, where = "on screen") => `the ${id} ${where} comes within ${LEARNT[id]} of the photograph (received: its error as a share of that)`;

// q10 and q11 read no picture and stand first: a tree whose words or thumbnails
// still show the drawings fails at once.
contract("223 q10: registered and listed, and the catalogue, the About text and the essays describe the photographs", async ({ page }) => {
  await pinSeed(page);
  await page.goto("/");
  const app = await page.evaluate(async (slugs) => {
    const { REGISTRY } = await import("/src/app/registry.ts" as string);
    const { aboutFor } = await import("/src/app/about.ts" as string);
    const { presetsFor } = await import("/src/app/presets.ts" as string);
    const { defaultColourOptionsFor } = await import("/src/app/colormap.ts" as string);
    const { getRenderMode } = await import("/src/app/renderModes.ts" as string);
    return Object.fromEntries(slugs.map((slug) => {
      const entry = REGISTRY.find((x: { slug: string }) => x.slug === slug);
      const about = aboutFor(slug) ?? {};
      const colour = defaultColourOptionsFor(slug, 3);
      return [slug, {
        entry: entry ? [entry.name, entry.family] : null,
        subtitle: entry?.subtitle ?? "", description: entry?.description ?? "",
        parts: [typeof about.history, typeof about.maths, typeof about.interaction],
        about: [about.history, about.maths, about.interaction].join("\n"),
        presets: presetsFor(slug).map((p: { id: string; params: { target?: string; openingLesion?: number } }) => ({ id: p.id, target: p.params.target ?? null, lesion: p.params.openingLesion ?? 0 })),
        colour: [colour.preset, colour.gamma, colour.contrast],
        mode: getRenderMode(slug),
      }];
    }));
  }, [TISSUE, MERGING]);
  const [tissue, merging] = [app[TISSUE], app[MERGING]];

  expect(tissue.entry).toEqual(["Weights as Tissue", "Neural Networks"]);
  expect(merging.entry).toEqual(["Network Merging", "Neural Networks"]);
  expect(tissue.parts, "Weights as Tissue About: history, maths and interaction").toEqual(["string", "string", "string"]);
  expect(merging.parts.slice(0, 2), "Network Merging About: history and maths").toEqual(["string", "string"]);
  expect(tissue.colour).toEqual(["rgb", 1, 1]);
  expect(tissue.mode, "crisp blocks").toBe("grid");
  expect(tissue.presets.map((p: { id: string }) => p.id), "Weights as Tissue presets").toEqual(["monarch", "elephant", "aw-mark", "heavy-damage"]);
  expect(tissue.presets.map((p: { target: string }) => p.target), "their pictures").toEqual(["monarch", "elephant", "aw-mark", "monarch"]);
  expect(tissue.presets[3].lesion, "heavy damage wipes 60%").toBe(0.6);
  expect(merging.presets.map((p: { id: string }) => p.id), "Network Merging presets").toEqual(["siblings", "strangers", "midpoint"]);
  const [registry, smoke] = [read("src/app/registry.ts"), read("e2e/smoke.spec.ts")];
  const listed = Object.keys(JSON.parse(read("docs/audits/2026-09-12-param-groups-before.json")));
  for (const slug of [TISSUE, MERGING]) {
    expect(registry).toContain(`import("../sims/${slug}/kernel.ts")`);
    expect(smoke).toContain(`"${slug}",`);
    expect(listed).toContain(slug);
    const path = `public/thumbnails/${slug}.png`;
    expect(existsSync(resolve(path)), path).toBe(true);
    const thumb = decodePng(readFileSync(resolve(path)));
    expect([thumb.width, thumb.height]).toEqual([640, 400]);
    const colours = new Set<string>();
    for (let p = 0; p < thumb.width * thumb.height; p += 97) colours.add(Array.from(thumb.rgba.slice(p * 4, p * 4 + 3)).join(","));
    expect(colours.size, `${slug}: the thumbnail is a picture, not a flat field: ${colours.size} colours, at least ${THUMBNAIL_COLOURS_AT_LEAST}`).toBeGreaterThanOrEqual(THUMBNAIL_COLOURS_AT_LEAST);
  }

  const drawings = /planarian|flatworm|\bworm\b|blue spot/i;
  expect(tissue.subtitle, "Weights as Tissue subtitle: no worm, no blue spot").not.toMatch(drawings);
  expect(tissue.description, "Weights as Tissue description: no worm, no blue spot").not.toMatch(drawings);
  expect(tissue.description, "Weights as Tissue description names the monarch").toMatch(/monarch/i);
  expect(merging.subtitle, "Network Merging subtitle names the elephant").toMatch(/elephant/i);
  expect(merging.subtitle, "Network Merging subtitle: no planarian").not.toMatch(/planarian/i);
  for (const slug of [TISSUE, MERGING]) for (const word of [/photograph/i, /monarch/i, /elephant/i]) expect(app[slug].about, `${slug} About`).toMatch(word);
  expect(tissue.about, "Weights as Tissue About: the planarian is no longer a picture on offer").not.toMatch(/planarian is one of the pictures|the butterfly, the planarian/i);
  expect(merging.about, "Network Merging About: no planarian").not.toMatch(/planarian/i);
  for (const [name, text] of [["subtitle", merging.subtitle], ["description", merging.description], ["About", merging.about]]) {
    expect(text, `Network Merging ${name} does not name the AW mark`).not.toMatch(/monogram|AW mark/i);
  }
  const dash = /[\u2013\u2014]/;
  for (const slug of [TISSUE, MERGING]) for (const part of ["subtitle", "description", "about"]) expect(app[slug][part], `${slug} ${part}: no en or em dash`).not.toMatch(dash);
  const essay = (slug: string) => {
    const text = read(`essays/${slug}.md`);
    expect(text, `${slug} essay: front matter`).toMatch(new RegExp(`^---\\n[\\s\\S]*\\nslug: ${slug}\\n[\\s\\S]*?---\\n`));
    const subtitle = text.match(/^---\n[\s\S]*?\nsubtitle: (.*)\n[\s\S]*?---\n/)?.[1] ?? "";
    expect(subtitle.replace(/^"|"$/g, ""), `${slug}: the essay's subtitle is the catalogue's`).toBe(app[slug].subtitle);
    expect(text, `${slug} essay: no en or em dash`).not.toMatch(dash);
    for (const word of [/photograph/i, /monarch/i, /elephant/i]) expect(text, `${slug} essay`).toMatch(word);
    return text;
  };
  expect(essay(TISSUE), "Weights as Tissue essay: the drawings are gone").not.toMatch(/blue spot|purple edge|blue flatworm|two pale eyes|picture this exhibit began with/i);
  expect(essay(MERGING), "Network Merging essay: no planarian").not.toMatch(/planarian/i);
});

contract("223 q11: both thumbnails were drawn again and show the photographs smoothly", async () => {
  for (const slug of [TISSUE, MERGING]) {
    const bytes = readFileSync(resolve(`public/thumbnails/${slug}.png`));
    expect(createHash("sha256").update(bytes).digest("hex"), `${slug}: not the thumbnail of the drawings`).not.toBe(OLD_THUMBNAIL[slug]);
    const thumb = decodePng(bytes);
    expect([thumb.width, thumb.height]).toEqual([640, 400]);
    let lit = 0;
    let flat = 0;
    for (let y = 0; y < thumb.height; y += 1) {
      for (let x = 0; x + 1 < thumb.width; x += 1) {
        const o = (y * thumb.width + x) * 4;
        if (thumb.rgba[o] + thumb.rgba[o + 1] + thumb.rgba[o + 2] <= 60) continue;
        lit += 1;
        if (thumb.rgba[o] === thumb.rgba[o + 4] && thumb.rgba[o + 1] === thumb.rgba[o + 5] && thumb.rgba[o + 2] === thumb.rgba[o + 6]) flat += 1;
      }
    }
    expect(lit, `${slug}: the thumbnail is a picture: ${lit} lit pixels, at least ${THUMBNAIL_LIT_AT_LEAST}`).toBeGreaterThanOrEqual(THUMBNAIL_LIT_AT_LEAST);
    expect(flat / lit, `${slug}: drawn smoothly, ${flat / lit} of lit pixels repeat their neighbour, at most ${THUMBNAIL_FLAT_AT_MOST}`).toBeLessThanOrEqual(THUMBNAIL_FLAT_AT_MOST);
    mkdirSync(resolve(LOOK, "thumbnails"), { recursive: true });
    copyFileSync(resolve(`public/thumbnails/${slug}.png`), resolve(LOOK, "thumbnails", `${slug}.png`));
  }
});

contract("223 q1: Weights as Tissue opens on the monarch, drawn at 256 by 256 points, smooth and upright, and the weights read", async ({ page }) => {
  const problems = watch(page);
  await open(page, TISSUE);
  expect(await page.evaluate(() => Math.random() * 0x100000000), "the page's seed is pinned").toBe(PAGE_SEED);
  const g = await geometry(page, TISSUE);
  drawnOnTheGraphicsCard(g, "Weights as Tissue");
  const monarch = artwork("monarch");
  await shot(page, "tissue/01-opening");
  await reaches(page, g, [["picture", monarch, LEARNT.monarch]], within("monarch"));
  const image = await shot(page, "tissue/02-learnt");
  upright(image, g, "picture", monarch, "the monarch");
  const seen = panel(image, g, "picture");
  const flat = flatBlocks(seen);
  expect(flat, `the picture is not blocks: ${flat} of its 4 by 4 sample blocks are flat, at most ${TISSUE_FLAT_AT_MOST}`).toBeLessThanOrEqual(TISSUE_FLAT_AT_MOST);
  inPlace(seen, monarch, "the monarch");
  const smooth = blended(image, g, "picture");
  expect(smooth, `drawn smoothly between its samples: ${smooth} of sharp edges show a colour in between, at least ${SMOOTH_AT_LEAST}`).toBeGreaterThanOrEqual(SMOOTH_AT_LEAST);
  // The weight panels are still the grid's hard blocks: the two device pixels
  // either side of a block's centre are one colour.
  expect(g.weights.length, "three weight panels").toBe(3);
  for (const [n, w] of weightPanels(g).entries()) {
    expect(w.cols * w.rows, `weight panel ${n} has cells`).toBeGreaterThan(0);
    const at = onScreen(image, g, w);
    let uneven = 0;
    for (let r = 0; r < w.rows; r += 1) {
      for (let c = 0; c < w.cols; c += 1) {
        const x = at.left + ((c + 0.5) * at.width) / w.cols;
        const y = at.top + ((r + 0.5) * at.height) / w.rows;
        const [p, q] = [pixel(image, x - 1, y), pixel(image, x + 1, y)];
        if (image.rgba[p] !== image.rgba[q] || image.rgba[p + 1] !== image.rgba[q + 1] || image.rgba[p + 2] !== image.rgba[q + 2]) uneven += 1;
      }
    }
    expect(uneven, `weight panel ${n}: blocks, not a smoothed picture`).toBe(0);
  }
  const blocks = weightBlockColours(image, g);
  const distinct = new Set(blocks.map((c) => c.map((v) => Math.round(v * 20)).join(","))).size;
  expect(distinct, `weight panels show many distinct weights: ${distinct} colours, at least ${WEIGHT_COLOURS_AT_LEAST}`).toBeGreaterThanOrEqual(WEIGHT_COLOURS_AT_LEAST);
  const bright = blocks.filter((c) => Math.max(...c) >= 0.2).length / blocks.length;
  expect(bright, `a fair share of weights read bright: ${bright}, at least ${WEIGHTS_BRIGHT_AT_LEAST}`).toBeGreaterThanOrEqual(WEIGHTS_BRIGHT_AT_LEAST);
  expect(problems, "no page or console error").toEqual([]);
});

contract("223 q2: with the graphics pass off the page shows the kernel's own block picture, and says so", async ({ page }) => {
  const problems = watch(page);
  await open(page, TISSUE, "?simulationRenderer=cpu");
  const g = await geometry(page, TISSUE);
  expect(g.renderer).toBe("webgl2");
  expect(g.simulation, "data-simulation-renderer").toBe("cpu-kernel");
  expect(g.samples, "no data-picture-samples").toBeNull();
  const monarch = artwork("monarch");
  await reaches(page, g, [["picture", monarch, BLOCKS_LEARNT]], `the block picture learns the monarch to within ${BLOCKS_LEARNT} (received: its error as a share of that)`);
  await expect.poll(() => iterations(page), { timeout: PATIENCE, intervals: [1000], message: `${BLOCKS_STEPS} training steps` }).toBeGreaterThanOrEqual(BLOCKS_STEPS);
  const image = await shot(page, "tissue/03-blocks-fallback");
  const seen = panel(image, g, "picture");
  upright(image, g, "picture", monarch, "the block monarch");
  expect(flatBlocks(seen), "every 4 by 4 block of samples is one flat colour").toBe(1);
  const error = mse(seen, monarch);
  expect(error, `learnt as blocks: ${error}, at most ${BLOCKS_LEARNT}`).toBeLessThanOrEqual(BLOCKS_LEARNT);
  expect(error, `and no sharper than blocks can be: ${error}, at least ${BLOCKS_AT_LEAST}`).toBeGreaterThanOrEqual(BLOCKS_AT_LEAST);
  expect(problems, "no page or console error").toEqual([]);
});

contract("223 q3: the heavy-damage preset strikes the learnt monarch at 600 steps: the picture shows it at once and heals", async ({ page }) => {
  const problems = watch(page);
  await open(page, TISSUE);
  const g = await geometry(page, TISSUE);
  drawnOnTheGraphicsCard(g, "Weights as Tissue");
  const monarch = artwork("monarch");
  await choosePreset(page, "heavy-damage");
  // The page pauses itself three frames after the strike, so the shot shows
  // the struck picture at any frame rate.
  const pausedAt = await page.evaluate((from) => new Promise<number>((done) => {
    const count = () => Number((document.querySelector(".controls__iteration")?.textContent ?? "0").replace(/[^0-9]/g, "")) || 0;
    const tick = () => {
      if (count() < from) return void requestAnimationFrame(tick);
      Array.from(document.querySelectorAll(".controls button")).find((b) => b.textContent?.trim() === "Pause")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      done(count());
    };
    tick();
  }), STRIKE_SEEN);
  await page.waitForTimeout(500);
  const rest = await iterations(page);
  expect(rest, `the page paused within a few frames of the strike: ${rest}, at most ${STRIKE_PAUSED_BY}`).toBeLessThanOrEqual(STRIKE_PAUSED_BY);
  expect(pausedAt, `and after it: ${pausedAt}, at least ${STRIKE_SEEN}`).toBeGreaterThanOrEqual(STRIKE_SEEN);
  const struck = panel(await shot(page, "tissue/04-heavy-damage-struck"), g, "picture");
  const error = mse(struck, monarch);
  expect(error, `the strike shows in the picture: ${error}, at least ${STRUCK_AT_LEAST}`).toBeGreaterThanOrEqual(STRUCK_AT_LEAST);
  const flat = flatBlocks(struck);
  expect(flat, `the struck picture is drawn at 256 points too: ${flat} of its 4 by 4 sample blocks are flat, at most ${TISSUE_FLAT_AT_MOST}`).toBeLessThanOrEqual(TISSUE_FLAT_AT_MOST);
  await page.locator(".controls button", { hasText: /^Play$/ }).first().dispatchEvent("click");
  await reaches(page, g, [["picture", monarch, LEARNT.monarch]], `healed: ${within("monarch")}`);
  await shot(page, "tissue/05-heavy-damage-healed");
  expect(problems, "no page or console error").toEqual([]);
});

contract("223 q4: a brush drag over the weights breaks the picture while paused, and training heals it", async ({ page }) => {
  const problems = watch(page);
  await open(page, TISSUE);
  const g = await geometry(page, TISSUE);
  drawnOnTheGraphicsCard(g, "Weights as Tissue");
  const monarch = artwork("monarch");
  await reaches(page, g, [["picture", monarch, LEARNT.monarch]], `before the brush: ${within("monarch")}`);
  await press(page, "Pause");
  const at = await iterations(page);
  await page.waitForTimeout(500);
  expect(await iterations(page), "paused").toBe(at);
  const before = await shot(page);
  for (const w of weightPanels(g)) {
    for (let r = 0; r < w.rows / 2; r += 2) {
      const y = w.y + (r + 0.5) * w.cellHeight;
      await page.mouse.move(...toScreen(g, w.x + 0.5 * w.cellWidth, y));
      await page.mouse.down();
      await page.mouse.move(...toScreen(g, w.x + (w.cols - 0.5) * w.cellWidth, y), { steps: w.cols });
      await page.mouse.up();
    }
  }
  const broken = await shot(page, "tissue/06-brushed");
  const error = mse(panel(broken, g, "picture"), monarch);
  expect(error, `the damage shows while paused: ${error}, at least ${BRUSHED_AT_LEAST}`).toBeGreaterThanOrEqual(BRUSHED_AT_LEAST);
  const changed = changedShare(before, broken, g);
  expect(changed, `the brush visibly changed the weight panels: ${changed} of the blocks, at least ${BRUSH_CHANGED_AT_LEAST}`).toBeGreaterThanOrEqual(BRUSH_CHANGED_AT_LEAST);
  await press(page, "Play");
  await reaches(page, g, [["picture", monarch, LEARNT.monarch]], `healed: ${within("monarch")}`);
  await shot(page, "tissue/07-brush-healed");
  expect(problems, "no page or console error").toEqual([]);
});

contract("223 q5: switching training off keeps the learnt monarch; the AW mark draws upright", async ({ page }) => {
  const problems = watch(page);
  await open(page, TISSUE);
  const g = await geometry(page, TISSUE);
  drawnOnTheGraphicsCard(g, "Weights as Tissue");
  const monarch = artwork("monarch");
  await reaches(page, g, [["picture", monarch, LEARNT.monarch]], `before the switch: ${within("monarch")}`);
  await setParam(page, "keepTraining", false);
  await page.waitForTimeout(1000);
  const held = await shot(page);
  const error = mse(panel(held, g, "picture"), monarch);
  expect(error, `no reset to an untrained network: ${error}, at most ${HELD_AT_MOST}`).toBeLessThanOrEqual(HELD_AT_MOST);
  await page.waitForTimeout(1000);
  const later = await shot(page);
  expect(changedShare(held, later, g), "no weight moves with training off").toBe(0);
  expect(mse(panel(later, g, "picture"), monarch), "the picture holds").toBe(error);
  await setParam(page, "keepTraining", true);
  await setParam(page, "target", "aw-mark");
  const awMark = artwork("aw-mark");
  await reaches(page, g, [["picture", awMark, LEARNT["aw-mark"]]], within("aw-mark"));
  upright(await shot(page, "tissue/08-aw-mark"), g, "picture", awMark, "the AW mark");
  expect(problems, "no page or console error").toEqual([]);
});

contract("223 q6: the preset menu draws the elephant, the AW mark and the monarch again, each upright", async ({ page }) => {
  const problems = watch(page);
  await open(page, TISSUE);
  const g = await geometry(page, TISSUE);
  drawnOnTheGraphicsCard(g, "Weights as Tissue");
  await reaches(page, g, [["picture", artwork("monarch"), LEARNT.monarch]], `the sim opens on it: ${within("monarch")}`);
  for (const [id, frame] of [["elephant", "09-preset-elephant"], ["aw-mark", "10-preset-aw-mark"], ["monarch", "11-preset-monarch"]]) {
    await choosePreset(page, id);
    const art = artwork(id);
    await reaches(page, g, [["picture", art, LEARNT[id]]], `the ${id} preset: ${within(id)}`);
    upright(await shot(page, `tissue/${frame}`), g, "picture", art, id);
  }
  expect(problems, "no page or console error").toEqual([]);
});

contract("223 q7: Network Merging draws all three panels at 256 points; siblings cross-fade and strangers break, on screen", async ({ page }) => {
  const problems = watch(page);
  const [monarch, elephant] = [artwork("monarch"), artwork("elephant")];
  const fade: Record<string, number> = {};
  for (const [mode, frame] of [["siblings", "01-siblings-midpoint"], ["strangers", "02-strangers-midpoint"]]) {
    await open(page, MERGING);
    const g = await geometry(page, MERGING);
    drawnOnTheGraphicsCard(g, `Network Merging, ${mode}`);
    if (mode === "siblings") await choosePreset(page, "midpoint");
    else {
      await choosePreset(page, "strangers");
      await setParam(page, "autoSweep", false);
      await setParam(page, "blend", "0.5");
    }
    await expect.poll(() => iterations(page), { timeout: PATIENCE, intervals: [1000], message: `${mode}: training finishes at 900 steps` }).toBeGreaterThanOrEqual(MERGING_TRAINED);
    const image = await shot(page, `merging/${frame}`);
    const [a, blend, b] = ["a", "blend", "b"].map((name) => panel(image, g, name));
    const [errorA, errorB] = [mse(a, monarch), mse(b, elephant)];
    expect(errorA, `${mode}: parent A on screen is within ${PARENT.monarch} of the monarch photograph, read ${errorA}`).toBeLessThanOrEqual(PARENT.monarch);
    expect(errorB, `${mode}: parent B on screen is within ${PARENT.elephant} of the elephant photograph, read ${errorB}`).toBeLessThanOrEqual(PARENT.elephant);
    upright(image, g, "a", monarch, "A");
    upright(image, g, "b", elephant, "B");
    for (const [name, seen] of [["a", a], ["blend", blend], ["b", b]] as Array<[string, Arr]>) {
      const flat = flatBlocks(seen);
      expect(flat, `${mode}: panel ${name} is not blocks: ${flat} of its 4 by 4 sample blocks are flat, at most ${MERGING_FLAT_AT_MOST}`).toBeLessThanOrEqual(MERGING_FLAT_AT_MOST);
    }
    fade[mode] = mse(blend, a.map((v, i) => 0.5 * v + 0.5 * b[i]));
    if (mode === "siblings") {
      // The ends of the slider show the parents themselves.
      for (const [value, parent] of [["0", "a"], ["1", "b"]]) {
        await setParam(page, "blend", value);
        await expect.poll(async () => {
          const now = await shot(page);
          return mse(panel(now, g, "blend"), panel(now, g, parent));
        }, { timeout: 30_000, intervals: [500], message: `blend ${value} shows parent ${parent} to within ${ENDS_AGREE}` }).toBeLessThanOrEqual(ENDS_AGREE);
      }
    }
    await page.goto("about:blank");
  }
  expect(fade.siblings, `the sibling midpoint is close to the two pictures laid over each other: ${fade.siblings}, at most ${SIBLING_FADE_AT_MOST}`).toBeLessThanOrEqual(SIBLING_FADE_AT_MOST);
  expect(fade.strangers, `the stranger midpoint is not: ${fade.strangers}, at least ${STRANGER_FADE_AT_LEAST}`).toBeGreaterThanOrEqual(STRANGER_FADE_AT_LEAST);
  expect(fade.strangers, `strangers break further than siblings: ${fade.strangers} against ${fade.siblings}, at least ${STRANGER_OVER_SIBLING} times`).toBeGreaterThanOrEqual(STRANGER_OVER_SIBLING * fade.siblings);
  expect(problems, "no page or console error").toEqual([]);
});

contract("223 q8: Network Merging opens live, both parents learn upright, the blend sweeps, and the slider's ends show the parents", async ({ page }) => {
  const problems = watch(page);
  await open(page, MERGING);
  const g = await geometry(page, MERGING);
  drawnOnTheGraphicsCard(g, "Network Merging");
  await expect.poll(async () => panel(await shot(page), g, "blend").filter((v) => v > 0.15).length / VALUES, {
    timeout: PATIENCE, intervals: [250], message: `the blend draws: more than ${OPENING_LIT_ABOVE} of its values are lit`,
  }).toBeGreaterThan(OPENING_LIT_ABOVE);
  await shot(page, "merging/03-opening");
  const openedBy = await iterations(page);
  expect(openedBy, `the blend draws from the start: lit by training step ${openedBy}, before ${OPENING_BEFORE_STEP}`).toBeLessThan(OPENING_BEFORE_STEP);
  const [monarch, elephant] = [artwork("monarch"), artwork("elephant")];
  await reaches(page, g, [["a", monarch, PARENT.monarch], ["b", elephant, PARENT.elephant]],
    `both parents learn, A to within ${PARENT.monarch} and B to within ${PARENT.elephant} (received: the larger error as a share of its bound)`);
  const learnt = await shot(page, "merging/04-parents-learnt");
  upright(learnt, g, "a", monarch, "A");
  upright(learnt, g, "b", elephant, "B");
  const blend = panel(learnt, g, "blend");
  await expect.poll(async () => mse(panel(await shot(page), g, "blend"), blend), {
    timeout: PATIENCE, intervals: [500], message: `the sweep moves the blend by at least ${SWEEP_MOVES_AT_LEAST}`,
  }).toBeGreaterThanOrEqual(SWEEP_MOVES_AT_LEAST);
  await shot(page, "merging/05-sweep");
  await setParam(page, "autoSweep", false);
  for (const [value, parent] of [["0", "a"], ["1", "b"], ["0.5", "a"]] as const) {
    await setParam(page, "blend", value);
    await page.waitForTimeout(1500);
    const image = await shot(page, `merging/06-blend-${value}`);
    const [end, a] = [mse(panel(image, g, "blend"), panel(image, g, parent)), mse(panel(image, g, "a"), monarch)];
    if (value !== "0.5") expect(end, `blend ${value} shows parent ${parent}: ${end}, at most ${ENDS_AGREE}`).toBeLessThanOrEqual(ENDS_AGREE);
    expect(a, `A stays learnt at blend ${value}: ${a}, at most ${HELD_AT_MOST}`).toBeLessThanOrEqual(HELD_AT_MOST);
  }
  expect(problems, "no page or console error").toEqual([]);
});

contract("223 q9: on a portrait phone every panel fits and both sims draw at 256 points, upright", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL, viewport: { width: 390, height: 844 }, screen: { width: 790, height: 1244 },
    hasTouch: true, isMobile: true, deviceScaleFactor: 3,
  });
  const page = await context.newPage();
  const problems = watch(page);
  const [monarch, elephant] = [artwork("monarch"), artwork("elephant")];
  await open(page, TISSUE);
  let g = await geometry(page, TISSUE);
  expect(g.grid.h, "a portrait screen gets a portrait grid").toBeGreaterThan(g.grid.w);
  drawnOnTheGraphicsCard(g, "Weights as Tissue on the phone");
  const { picture } = g.panels;
  const panels: Rect[] = [picture, ...weightPanels(g)];
  expect(panels.length, "the picture and three weight panels").toBe(4);
  const centreY = (r: Rect) => toScreen(g, r.x, r.y + r.height / 2)[1];
  panels.forEach((r, i) => {
    expect(r.x >= 0 && r.y >= 0 && r.x + r.width <= g.grid.w && r.y + r.height <= g.grid.h, `Weights as Tissue panel ${i}: inside the grid`).toBe(true);
    for (const o of panels.slice(i + 1)) expect(r.x + r.width <= o.x || o.x + o.width <= r.x || r.y + r.height <= o.y || o.y + o.height <= r.y, `Weights as Tissue panel ${i}: no overlap`).toBe(true);
    if (i > 0) {
      expect(picture.width * picture.height, "the picture dominates").toBeGreaterThanOrEqual(r.width * r.height);
      expect(centreY(picture), "the picture sits above the weights").toBeLessThan(centreY(r));
    }
  });
  await reaches(page, g, [["picture", monarch, LEARNT.monarch]], within("monarch", "on the phone"));
  upright(await shot(page, "phone/01-tissue"), g, "picture", monarch, "the phone's monarch");
  await open(page, MERGING);
  g = await geometry(page, MERGING);
  expect(g.grid.h, "a portrait screen gets a portrait grid").toBeGreaterThan(g.grid.w);
  drawnOnTheGraphicsCard(g, "Network Merging on the phone");
  const rects = ["a", "blend", "b"].map((name) => g.panels[name]);
  rects.forEach((r, i) => {
    const scale = r?.scale ?? 0;
    expect(!!r && Number.isInteger(scale) && scale >= 2 && scale === rects[0].scale && r.width === LAYOUT_SIDE * scale && r.height === r.width, "three equal panels of at least two cells a pixel").toBe(true);
    expect(r.x >= 0 && r.y >= 0 && r.x + r.width <= g.grid.w && r.y + r.height <= g.grid.h, `Network Merging panel ${i}: inside the grid`).toBe(true);
    for (const o of rects.slice(i + 1)) expect(r.y + r.height <= o.y || o.y + o.height <= r.y, `Network Merging panel ${i}: stacked, no overlap`).toBe(true);
  });
  expect((rects[0].y - rects[1].y) * (rects[1].y - rects[2].y), "A, the blend and B in order").toBeGreaterThan(0);
  await expect.poll(() => iterations(page), { timeout: PATIENCE, intervals: [1000], message: "training finishes at 900 steps" }).toBeGreaterThanOrEqual(MERGING_TRAINED);
  const image = await shot(page, "phone/02-merging");
  const [errorA, errorB] = [mse(panel(image, g, "a"), monarch), mse(panel(image, g, "b"), elephant)];
  expect(errorA, `parent A on the phone: ${errorA}, at most ${PARENT.monarch}`).toBeLessThanOrEqual(PARENT.monarch);
  expect(errorB, `parent B on the phone: ${errorB}, at most ${PARENT.elephant}`).toBeLessThanOrEqual(PARENT.elephant);
  upright(image, g, "a", monarch, "A");
  upright(image, g, "b", elephant, "B");
  expect(problems, "no page or console error").toEqual([]);
  await context.close();
});
// AUTOMETTA-CONTRACT-END
