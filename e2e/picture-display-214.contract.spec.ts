import { test, expect, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/214-picture-networks-display.md
const contract = process.env.PICTURE_DISPLAY === "214" ? test : test.skip;
const TISSUE = "weights-as-tissue";
const MERGING = "network-merging";
const KERNEL_CLASS: Record<string, string> = { [TISSUE]: "WeightsAsTissueKernel", [MERGING]: "NetworkMergingKernel" };
const LOOK = resolve("state/uat/214-picture-networks-display/look");
const SIDE = 256;
const VALUES = SIDE * SIDE * 3;
// Screen picture error (mean squared, RGB in [0, 1]) against the 256 by 256
// drawing, premultiplied over black, read at the centre of each of the 65,536
// samples. No picture of 64 by 64 blocks can read below 0.00784 against the
// butterfly or 0.00299 against the planarian: those are the drawings' own
// errors against their 4 by 4 block averages.
const SHARP = { butterfly: 0.0068, planarian: 0.0027 };
// The kernel's own block picture, which the page shows when the graphics pass
// is off: learnt, and still blocks.
const BLOCKS_LEARNT = 0.02;
const BLOCKS_AT_LEAST = 0.0085;
const BROKEN = 0.03;
const SIBLING_FADE_AT_MOST = 0.022;
const STRANGER_FADE_AT_LEAST = 0.027;
// At an end of the slider the blend panel and its parent show one network in
// two places on the screen. The reference read 0.00004 between them; at the
// midpoint the same reading is 0.03 or more.
const ENDS_AGREE = 0.0003;
// The share of sharp edges between neighbouring samples that show a colour in
// between on screen: see blended() and the card for the readings.
const SMOOTH_AT_LEAST = 0.6;
const PATIENCE = 240_000;
// The thumbnails that show the 64 cell block pictures, and the share of their
// lit pixels whose right-hand neighbour is the same colour: 0.77 and 0.67. On
// the orchestrator's reference the new ones read 0.27 and 0.01.
const OLD_THUMBNAIL: Record<string, string> = {
  [TISSUE]: "48cfbf388ff5383ef6e12e2aac452a78cf9cdeb5a58b75d7e4fb4feb99e5cd02",
  [MERGING]: "43be998496657a53d3052aa272471fdcb5f3c3178dd1129ee67e59b4a92a13b4",
};
const THUMBNAIL_FLAT_AT_MOST = 0.45;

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
// Only the canvas paints: overlays stay out of shots. Controls take events.
async function open(page: Page, slug: string, query = "") {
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
// reads flat only where the drawing itself is flat.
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

// The drawing moved by whole samples, for telling a picture that sits one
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
  expect(pairs, `${name}: enough edges to judge`).toBeGreaterThanOrEqual(500);
  return between / pairs;
}

contract("214 d1: Weights as Tissue draws its network at 256 by 256 points, sharper than any block picture, and upright", async ({ page }) => {
  const problems = watch(page);
  await open(page, TISSUE);
  const g = await geometry(page, TISSUE);
  drawnOnTheGraphicsCard(g, "Weights as Tissue");
  const butterfly = artwork("butterfly");
  await shot(page, "tissue/01-opening");
  await reaches(page, g, [["picture", butterfly, SHARP.butterfly]], "the butterfly on screen comes within 0.0068 of the 256 drawing");
  const image = await shot(page, "tissue/02-learnt");
  upright(image, g, "picture", butterfly, "the butterfly");
  const seen = panel(image, g, "picture");
  const wings = flatBlocks(seen);
  expect(wings, `the picture is not blocks: ${wings} of its 4 by 4 sample blocks are flat`).toBeLessThanOrEqual(0.75);
  inPlace(seen, butterfly, "the butterfly");
  const smooth = blended(image, g, "picture");
  expect(smooth, `drawn smoothly between its samples: ${smooth} of sharp edges show a colour in between`).toBeGreaterThanOrEqual(SMOOTH_AT_LEAST);
  // The weight panels are still the grid's hard blocks: the two device pixels
  // either side of a block's centre are one colour.
  expect(g.weights.length, "three weight panels").toBe(3);
  for (const [n, w] of g.weights.entries()) {
    const [cols, rows] = [w.cols ?? 0, w.rows ?? 0];
    expect(cols * rows, `weight panel ${n} has cells`).toBeGreaterThan(0);
    const at = onScreen(image, g, { x: w.x, y: w.y, width: cols * (w.cellWidth ?? 0), height: rows * (w.cellHeight ?? 0) });
    let uneven = 0;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const x = at.left + ((c + 0.5) * at.width) / cols;
        const y = at.top + ((r + 0.5) * at.height) / rows;
        const [p, q] = [pixel(image, x - 1, y), pixel(image, x + 1, y)];
        if (image.rgba[p] !== image.rgba[q] || image.rgba[p + 1] !== image.rgba[q + 1] || image.rgba[p + 2] !== image.rgba[q + 2]) uneven += 1;
      }
    }
    expect(uneven, `weight panel ${n}: blocks, not a smoothed picture`).toBe(0);
  }
  expect(problems, "no page or console error").toEqual([]);
});

contract("214 d2: with the graphics pass off the page shows the kernel's own block picture, and says so", async ({ page }) => {
  const problems = watch(page);
  await open(page, TISSUE, "?simulationRenderer=cpu");
  const g = await geometry(page, TISSUE);
  expect(g.renderer).toBe("webgl2");
  expect(g.simulation, "data-simulation-renderer").toBe("cpu-kernel");
  expect(g.samples, "no data-picture-samples").toBeNull();
  const butterfly = artwork("butterfly");
  await reaches(page, g, [["picture", butterfly, BLOCKS_LEARNT]], "the block picture learns the butterfly");
  await expect.poll(() => iterations(page), { timeout: PATIENCE, intervals: [1000], message: "1,200 training steps" }).toBeGreaterThanOrEqual(1200);
  const image = await shot(page, "tissue/03-blocks-fallback");
  const seen = panel(image, g, "picture");
  upright(image, g, "picture", butterfly, "the block butterfly");
  expect(flatBlocks(seen), "every 4 by 4 block of samples is one flat colour").toBe(1);
  const error = mse(seen, butterfly);
  expect(error, `learnt as blocks: ${error}`).toBeLessThanOrEqual(BLOCKS_LEARNT);
  expect(error, `and no sharper than blocks can be: ${error}`).toBeGreaterThanOrEqual(BLOCKS_AT_LEAST);
  expect(problems, "no page or console error").toEqual([]);
});

contract("214 d3: the picture on the graphics card follows the weights: the heavy-damage strike shows at once and heals", async ({ page }) => {
  const problems = watch(page);
  await open(page, TISSUE);
  const g = await geometry(page, TISSUE);
  drawnOnTheGraphicsCard(g, "Weights as Tissue");
  const butterfly = artwork("butterfly");
  await choosePreset(page, "heavy-damage");
  // The page pauses itself three frames after the strike, so the shot shows
  // the struck picture at any frame rate.
  const pausedAt = await page.evaluate(() => new Promise<number>((done) => {
    const count = () => Number((document.querySelector(".controls__iteration")?.textContent ?? "0").replace(/[^0-9]/g, "")) || 0;
    const tick = () => {
      if (count() < 603) return void requestAnimationFrame(tick);
      Array.from(document.querySelectorAll(".controls button")).find((b) => b.textContent?.trim() === "Pause")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      done(count());
    };
    tick();
  }));
  await page.waitForTimeout(500);
  expect(await iterations(page), "the page paused within a few frames of the strike").toBeLessThanOrEqual(612);
  expect(pausedAt).toBeGreaterThanOrEqual(603);
  const struck = panel(await shot(page, "tissue/04-heavy-damage-struck"), g, "picture");
  expect(mse(struck, butterfly), "the strike shows in the picture").toBeGreaterThanOrEqual(BROKEN);
  expect(flatBlocks(struck), "the struck picture is drawn at 256 points too").toBeLessThanOrEqual(0.75);
  await page.locator(".controls button", { hasText: /^Play$/ }).first().dispatchEvent("click");
  await reaches(page, g, [["picture", butterfly, SHARP.butterfly]], "the struck butterfly heals to within 0.0068 of the drawing");
  await shot(page, "tissue/05-heavy-damage-healed");
  expect(problems, "no page or console error").toEqual([]);
});

contract("214 d4: Network Merging draws all three panels at 256 points; siblings cross-fade and strangers break, on screen", async ({ page }) => {
  const problems = watch(page);
  const [butterfly, planarian] = [artwork("butterfly"), artwork("planarian")];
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
    await expect.poll(() => iterations(page), { timeout: PATIENCE, intervals: [1000], message: `${mode}: training finishes at 900 steps` }).toBeGreaterThanOrEqual(910);
    const image = await shot(page, `merging/${frame}`);
    const [a, blend, b] = ["a", "blend", "b"].map((name) => panel(image, g, name));
    const [errorA, errorB] = [mse(a, butterfly), mse(b, planarian)];
    expect(errorA, `${mode}: parent A on screen is within 0.0068 of the butterfly drawing, read ${errorA}`).toBeLessThanOrEqual(SHARP.butterfly);
    expect(errorB, `${mode}: parent B on screen is within 0.0027 of the planarian drawing, read ${errorB}`).toBeLessThanOrEqual(SHARP.planarian);
    upright(image, g, "a", butterfly, "A");
    upright(image, g, "b", planarian, "B");
    for (const [name, seen] of [["a", a], ["blend", blend], ["b", b]] as Array<[string, Arr]>) {
      expect(flatBlocks(seen), `${mode}: panel ${name} is not blocks`).toBeLessThanOrEqual(0.85);
    }
    fade[mode] = mse(blend, a.map((v, i) => 0.5 * v + 0.5 * b[i]));
    if (mode === "siblings") {
      // The ends of the slider show the parents themselves.
      for (const [value, parent] of [["0", "a"], ["1", "b"]]) {
        await setParam(page, "blend", value);
        await expect.poll(async () => {
          const now = await shot(page);
          return mse(panel(now, g, "blend"), panel(now, g, parent));
        }, { timeout: 30_000, intervals: [500], message: `blend ${value} shows parent ${parent}` }).toBeLessThanOrEqual(ENDS_AGREE);
      }
    }
    await page.goto("about:blank");
  }
  expect(fade.siblings, `the sibling midpoint is close to the two pictures laid over each other: ${fade.siblings}`).toBeLessThanOrEqual(SIBLING_FADE_AT_MOST);
  expect(fade.strangers, `the stranger midpoint is not: ${fade.strangers}`).toBeGreaterThanOrEqual(Math.max(STRANGER_FADE_AT_LEAST, 1.8 * fade.siblings));
  expect(problems, "no page or console error").toEqual([]);
});

contract("214 d5: on a portrait phone both sims draw at 256 points, upright", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL, viewport: { width: 390, height: 844 }, screen: { width: 790, height: 1244 },
    hasTouch: true, isMobile: true, deviceScaleFactor: 3,
  });
  const page = await context.newPage();
  const problems = watch(page);
  const [butterfly, planarian] = [artwork("butterfly"), artwork("planarian")];
  await open(page, TISSUE);
  let g = await geometry(page, TISSUE);
  expect(g.grid.h, "a portrait screen gets a portrait grid").toBeGreaterThan(g.grid.w);
  drawnOnTheGraphicsCard(g, "Weights as Tissue on the phone");
  await reaches(page, g, [["picture", butterfly, SHARP.butterfly]], "the phone's butterfly comes within 0.0068 of the drawing");
  upright(await shot(page, "phone/01-tissue"), g, "picture", butterfly, "the phone's butterfly");
  await open(page, MERGING);
  g = await geometry(page, MERGING);
  drawnOnTheGraphicsCard(g, "Network Merging on the phone");
  await expect.poll(() => iterations(page), { timeout: PATIENCE, intervals: [1000], message: "training finishes at 900 steps" }).toBeGreaterThanOrEqual(910);
  const image = await shot(page, "phone/02-merging");
  expect(mse(panel(image, g, "a"), butterfly), "parent A on the phone").toBeLessThanOrEqual(SHARP.butterfly);
  expect(mse(panel(image, g, "b"), planarian), "parent B on the phone").toBeLessThanOrEqual(SHARP.planarian);
  upright(image, g, "a", butterfly, "A");
  upright(image, g, "b", planarian, "B");
  expect(problems, "no page or console error").toEqual([]);
  await context.close();
});

contract("214 d6: the graphics pass does not slow training: Network Merging takes its steps as fast with it as without", async ({ page }) => {
  // Training steps completed in a fixed time from load, with the pass on and
  // off in turn, three times each. Both parents and the blend are redrawn on
  // the graphics card every frame of these windows.
  const steps: Record<string, number[]> = { gpu: [], cpu: [] };
  for (let round = 0; round < 3; round += 1) {
    for (const [mode, query] of [["gpu", ""], ["cpu", "?simulationRenderer=cpu"]]) {
      await open(page, MERGING, query);
      await page.waitForTimeout(6000);
      steps[mode].push(await iterations(page));
      await page.goto("about:blank");
    }
  }
  const best = (values: number[]) => Math.max(...values);
  expect(best(steps.cpu), "the page trains").toBeGreaterThan(30);
  expect(best(steps.gpu), `steps in six seconds: ${steps.gpu} with the pass, ${steps.cpu} without`).toBeGreaterThanOrEqual(0.6 * best(steps.cpu));
});

contract("214 d7: the About text and the essays say what the networks now learn and how the picture is drawn", async ({ page }) => {
  await page.goto("/");
  const app = await page.evaluate(async (slugs) => {
    const { REGISTRY } = await import("/src/app/registry.ts" as string);
    const { aboutFor } = await import("/src/app/about.ts" as string);
    return Object.fromEntries(slugs.map((slug) => {
      const entry = REGISTRY.find((x: { slug: string }) => x.slug === slug);
      const about = aboutFor(slug) ?? {};
      return [slug, { subtitle: entry?.subtitle ?? "", about: [about.history, about.maths, about.interaction].join("\n") }];
    }));
  }, [TISSUE, MERGING]);
  const dash = /[–—]/;
  for (const slug of [TISSUE, MERGING]) {
    expect(app[slug].about, `${slug} About: the drawing is 256 by 256`).toContain("256 by 256");
    expect(app[slug].about, `${slug} About: no en or em dash`).not.toMatch(dash);
  }
  expect(app[TISSUE].about, "tissue About: a step no longer fits a quarter of a 64 by 64 picture").not.toMatch(/one quarter of the 64 by 64 picture/);
  expect(app[TISSUE].about, "tissue About: a step fits 1,024 pixels").toContain("1,024");
  const essay = (slug: string) => {
    const text = read(`essays/${slug}.md`);
    const subtitle = text.match(/^---\n[\s\S]*?\nsubtitle: (.*)\n[\s\S]*?---\n/)?.[1] ?? "";
    expect(subtitle.replace(/^"|"$/g, ""), `${slug}: the essay's subtitle is the catalogue's`).toBe(app[slug].subtitle);
    expect(text, `${slug}: no en or em dash`).not.toMatch(dash);
    expect(text, `${slug} essay: the drawing is 256 by 256`).toContain("256 by 256");
    expect(text, `${slug} essay: 65,536 pixels`).toContain("65,536");
    expect(text, `${slug} essay: says where the picture is drawn`).toMatch(/graphics card/i);
    expect(text, `${slug} essay: and what shows without it`).toMatch(/64 by 64/);
    return text;
  };
  const tissueEssay = essay(TISSUE);
  expect(tissueEssay, "the network still has 4,851 weights and biases").toContain("4,851");
  expect(tissueEssay, "a step fits 1,024 pixels").toContain("1,024");
  for (const stale of ["once in four steps", "position in the 64 by 64 picture"]) expect(tissueEssay, `tissue essay: "${stale}" is stale`).not.toContain(stale);
  const mergingEssay = essay(MERGING);
  for (const stale of ["4,096 positions", "all 12,288"]) expect(mergingEssay, `merging essay: "${stale}" is stale`).not.toContain(stale);
});

contract("214 d8: both thumbnails were drawn again and show the 256 point pictures", async () => {
  for (const slug of [TISSUE, MERGING]) {
    const bytes = readFileSync(resolve(`public/thumbnails/${slug}.png`));
    expect(createHash("sha256").update(bytes).digest("hex"), `${slug}: not the block picture thumbnail`).not.toBe(OLD_THUMBNAIL[slug]);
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
    expect(lit, `${slug}: the thumbnail is a picture`).toBeGreaterThanOrEqual(20_000);
    expect(flat / lit, `${slug}: drawn smoothly, ${flat / lit} of lit pixels repeat their neighbour`).toBeLessThanOrEqual(THUMBNAIL_FLAT_AT_MOST);
    mkdirSync(resolve(LOOK, "thumbnails"), { recursive: true });
    copyFileSync(resolve(`public/thumbnails/${slug}.png`), resolve(LOOK, "thumbnails", `${slug}.png`));
  }
});
// AUTOMETTA-CONTRACT-END
