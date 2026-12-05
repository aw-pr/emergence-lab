import { test, expect, type Page } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

const ROOT = process.cwd();

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/177-weights-as-tissue-exhibit.md
// Re-pinned on 2026-12-05 for docs/stages/203-picture-exhibits-butterfly.md, with
// the operator's approval of that day: 64 cell pictures, the butterfly as the
// opening picture, and the look frames under card 203's folder. The five cases
// and their bounds are the ones card 177 landed with.
const contract = process.env.TISSUE_EXHIBIT === "177" ? test : test.skip;
const SLUG = "weights-as-tissue";
const LOOK = resolve(ROOT, "state/uat/203-picture-exhibits-butterfly/look/tissue");
// Screen picture error (mean squared, RGB in [0, 1]) against the artwork,
// premultiplied over black. On the butterfly the kernel's loss is about 0.006
// at 150 training steps and 0.004 at 300; drawing black everywhere scores 0.130
// (0.096 on the planarian, 0.118 on the AW mark), and the butterfly read upside
// down scores 0.087.
const LEARNT = 0.01;
const BROKEN = 0.03;
const PATIENCE = 150_000;
const SIDE = 64;

interface Rect { x: number; y: number; width: number; height: number }
interface WeightPanel extends Rect { layer: number; rows: number; cols: number; cellWidth: number; cellHeight: number }
interface Geometry {
  grid: { w: number; h: number };
  box: Rect;
  renderer: string;
  picture: Rect & { scale: number };
  weights: WeightPanel[];
}

function artwork(id: string): Float32Array {
  const image = decodePng(readFileSync(resolve(ROOT, `art/targets/${id}-${SIDE}.png`)));
  expect([image.width, image.height], `${id} artwork size`).toEqual([SIDE, SIDE]);
  const rgb = new Float32Array(SIDE * SIDE * 3);
  for (let p = 0; p < SIDE * SIDE; p += 1) {
    const alpha = image.rgba[p * 4 + 3] / 255;
    for (let c = 0; c < 3; c += 1) rgb[p * 3 + c] = (image.rgba[p * 4 + c] / 255) * alpha;
  }
  return rgb;
}

async function open(page: Page, isolate = true) {
  await page.goto(`/#/${SLUG}`);
  const canvas = page.locator(".sim-view__canvas");
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await expect(canvas).toHaveAttribute("data-render-size", /^\d+x\d+$/, { timeout: 30_000 });
  await expect(page.locator(".sim-view")).not.toHaveClass(/sim-view--immersive/);
  if (isolate) await canvasOnly(page);
}
// Only the canvas paints: the About popover, the parameters panel and any chart
// stay out of every shot and every drag. Controls are driven by events.
const canvasOnly = (page: Page) =>
  page.addStyleTag({ content: "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }" });
const iterations = (page: Page) =>
  page.evaluate(() => Number((document.querySelector(".controls__iteration")?.textContent ?? "0").replace(/[^0-9]/g, "")) || 0);
async function press(page: Page, label: "Pause" | "Play") {
  await page.locator(".controls button", { hasText: new RegExp(`^${label}$`) }).first().dispatchEvent("click");
  await page.waitForTimeout(500);
}
async function setParam(page: Page, key: string, value: string | boolean) {
  await page.locator(`[data-param-key="${key}"]`).evaluate((el: HTMLInputElement, v) => {
    if (typeof v === "boolean") el.checked = v;
    else el.value = v;
    el.dispatchEvent(new Event("change"));
  }, value);
  await page.waitForTimeout(500);
}

// The layout is a pure function of the grid size, so a second instance of the
// kernel at the page's grid reports where the page's panels are.
async function geometry(page: Page): Promise<Geometry> {
  return page.evaluate(async (slug) => {
    const canvas = document.querySelector(".sim-view__canvas") as HTMLCanvasElement;
    const [w, h] = (canvas.dataset.renderSize ?? "0x0").split("x").map(Number);
    const mod = await import(/* @vite-ignore */ `/src/sims/${slug}/kernel.ts`);
    const kernel = new mod.WeightsAsTissueKernel();
    kernel.init(w, h, { seed: 1 });
    const layout = JSON.parse(JSON.stringify(kernel.layout));
    kernel.destroy();
    const r = canvas.getBoundingClientRect();
    return {
      grid: { w, h },
      box: { x: r.left, y: r.top, width: r.width, height: r.height },
      renderer: canvas.dataset.renderer ?? "",
      picture: layout.picture,
      weights: layout.weights,
    };
  }, SLUG);
}

// Grid cell (gx, gy) to CSS pixels: the grid is letterboxed into the canvas,
// and on WebGL2 grid row 0 is the bottom of the screen.
function toScreen(g: Geometry, gx: number, gy: number): [number, number] {
  const s = Math.min(g.box.width / g.grid.w, g.box.height / g.grid.h);
  const ox = g.box.x + (g.box.width - g.grid.w * s) / 2;
  const oy = g.box.y + (g.box.height - g.grid.h * s) / 2;
  return [ox + gx * s, g.renderer === "webgl2" ? oy + (g.grid.h - gy) * s : oy + gy * s];
}

function pixel(image: DecodedImage, x: number, y: number): [number, number, number] {
  const o = (Math.floor(y) * image.width + Math.floor(x)) * 4;
  return [image.rgba[o] / 255, image.rgba[o + 1] / 255, image.rgba[o + 2] / 255];
}

// Error of the on-screen picture against the artwork read upright and read
// upside down; the screen's top-left picture pixel is the artwork's top-left.
function pictureErrors(image: DecodedImage, g: Geometry, target: Float32Array) {
  const p = g.picture;
  const [x0, yA] = toScreen(g, p.x, p.y);
  const [x1, yB] = toScreen(g, p.x + p.width, p.y + p.height);
  const top = Math.min(yA, yB);
  const block = (x1 - x0) / SIDE;
  const errors = { upright: 0, flipped: 0 };
  for (let j = 0; j < SIDE; j += 1) {
    for (let i = 0; i < SIDE; i += 1) {
      const seen = pixel(image, x0 + (i + 0.5) * block, top + (j + 0.5) * block);
      for (let c = 0; c < 3; c += 1) {
        errors.upright += (seen[c] - target[(j * SIDE + i) * 3 + c]) ** 2 / target.length;
        errors.flipped += (seen[c] - target[((SIDE - 1 - j) * SIDE + i) * 3 + c]) ** 2 / target.length;
      }
    }
  }
  return errors;
}

async function shot(page: Page, name?: string): Promise<DecodedImage> {
  const png = await page.screenshot();
  if (name) {
    mkdirSync(LOOK, { recursive: true });
    writeFileSync(resolve(LOOK, `${name}.png`), png);
  }
  return decodePng(png);
}

async function waitForPicture(page: Page, g: Geometry, target: Float32Array, below: number, label: string) {
  await expect
    .poll(async () => pictureErrors(await shot(page), g, target).upright, { timeout: PATIENCE, intervals: [1000], message: label })
    .toBeLessThanOrEqual(below);
}

function weightBlockColours(image: DecodedImage, g: Geometry): number[][] {
  const out: number[][] = [];
  for (const panel of g.weights) {
    for (let r = 0; r < panel.rows; r += 1) {
      for (let c = 0; c < panel.cols; c += 1) {
        out.push(pixel(image, ...toScreen(g, panel.x + (c + 0.5) * panel.cellWidth, panel.y + (r + 0.5) * panel.cellHeight)));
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

contract("177 c1: registered, presented and listed", async ({ page }) => {
  expect(readFileSync(resolve(ROOT, "src/app/registry.ts"), "utf8")).toContain(`import("../sims/${SLUG}/kernel.ts")`);
  await page.goto("/");
  const app = await page.evaluate(async (slug) => {
    const { REGISTRY } = await import("/src/app/registry.ts" as string);
    const { aboutFor } = await import("/src/app/about.ts" as string);
    const { presetsFor } = await import("/src/app/presets.ts" as string);
    const { defaultColourOptionsFor } = await import("/src/app/colormap.ts" as string);
    const { getRenderMode } = await import("/src/app/renderModes.ts" as string);
    const e = REGISTRY.find((x: { slug: string }) => x.slug === slug);
    const c = defaultColourOptionsFor(slug, 3);
    return {
      entry: e ? [e.name, e.family] : null,
      about: aboutFor(slug) ?? null,
      presets: Object.fromEntries(presetsFor(slug).map((p: { id: string; params: object }) => [p.id, JSON.parse(JSON.stringify(p.params))])),
      colour: [c.preset, c.gamma, c.contrast],
      mode: getRenderMode(slug),
    };
  }, SLUG);
  expect(app.entry).toEqual(["Weights as Tissue", "Neural Networks"]);
  for (const part of ["history", "maths", "interaction"]) expect(typeof app.about?.[part], `About ${part}`).toBe("string");
  expect(Object.keys(app.presets)).toEqual(expect.arrayContaining(["butterfly", "planarian", "aw-mark", "heavy-damage"]));
  expect(app.presets.butterfly.target ?? "butterfly", "the butterfly preset is the opening picture").toBe("butterfly");
  expect(app.presets.planarian.target).toBe("planarian");
  expect(app.presets["aw-mark"].target).toBe("aw-mark");
  expect(app.presets["heavy-damage"].openingLesion).toBe(0.6);
  expect(app.presets["heavy-damage"].target ?? "butterfly", "heavy damage strikes the opening picture").toBe("butterfly");
  expect(app.colour).toEqual(["rgb", 1, 1]);
  expect(app.mode, "crisp blocks").toBe("grid");
  expect(readFileSync(resolve(ROOT, "e2e/smoke.spec.ts"), "utf8")).toContain(`"${SLUG}",`);
  const snapshot = JSON.parse(readFileSync(resolve(ROOT, "docs/audits/2026-09-12-param-groups-before.json"), "utf8"));
  expect(Object.keys(snapshot)).toContain(SLUG);
  const essay = readFileSync(resolve(ROOT, `essays/${SLUG}.md`), "utf8");
  expect(essay).toMatch(new RegExp(`^---\\n[\\s\\S]*\\nslug: ${SLUG}\\n[\\s\\S]*?---\\n`));
  expect(essay).not.toMatch(/[\u2013\u2014]/);
  const thumbnail = resolve(ROOT, `public/thumbnails/${SLUG}.png`);
  expect(existsSync(thumbnail)).toBe(true);
  const thumb = decodePng(readFileSync(thumbnail));
  expect([thumb.width, thumb.height]).toEqual([640, 400]);
  const lit = new Set<string>();
  for (let p = 0; p < thumb.width * thumb.height; p += 97) lit.add(Array.from(thumb.rgba.slice(p * 4, p * 4 + 3)).join(","));
  expect(lit.size, "the thumbnail is a picture, not a flat field").toBeGreaterThanOrEqual(40);
});

contract("177 c2: the sim opens on WebGL2, learns the butterfly upright, and the weights read", async ({ page }) => {
  await open(page, false);
  const g = await geometry(page);
  expect(g.renderer).toBe("webgl2");
  expect(g.weights.length).toBe(3);
  await page.waitForTimeout(1500);
  await shot(page, "01-opening");
  await canvasOnly(page);
  const target = artwork("butterfly");
  await waitForPicture(page, g, target, LEARNT, "the picture is learnt");
  const learnt = await shot(page, "02-learnt");
  const errors = pictureErrors(learnt, g, target);
  expect(errors.flipped, "the picture is upright, not upside down").toBeGreaterThan(3 * errors.upright);
  const blocks = weightBlockColours(learnt, g);
  const distinct = new Set(blocks.map((c) => c.map((v) => Math.round(v * 20)).join(",")));
  expect(distinct.size, "weight panels show many distinct weights").toBeGreaterThanOrEqual(25);
  const bright = blocks.filter((c) => Math.max(...c) >= 0.2).length;
  expect(bright / blocks.length, "a fair share of weights read bright").toBeGreaterThanOrEqual(0.2);
});

contract("177 c3: a brush drag over the weights breaks the picture, and training heals it", async ({ page }) => {
  await open(page);
  const target = artwork("butterfly");
  const g = await geometry(page);
  await waitForPicture(page, g, target, LEARNT, "learnt before the brush");
  await press(page, "Pause");
  const at = await iterations(page);
  await page.waitForTimeout(500);
  expect(await iterations(page), "paused").toBe(at);
  const before = await shot(page);
  for (const panel of g.weights) {
    for (let r = 0; r < panel.rows / 2; r += 2) {
      const y = panel.y + (r + 0.5) * panel.cellHeight;
      await page.mouse.move(...toScreen(g, panel.x + 0.5 * panel.cellWidth, y));
      await page.mouse.down();
      await page.mouse.move(...toScreen(g, panel.x + (panel.cols - 0.5) * panel.cellWidth, y), { steps: panel.cols });
      await page.mouse.up();
    }
  }
  const broken = await shot(page, "03-damaged");
  expect(pictureErrors(broken, g, target).upright, "the damage shows while paused").toBeGreaterThanOrEqual(BROKEN);
  expect(changedShare(before, broken, g), "the brush visibly changed the weight panels").toBeGreaterThanOrEqual(0.3);
  await press(page, "Play");
  await waitForPicture(page, g, target, LEARNT, "the picture heals");
  await shot(page, "04-recovered");
});

contract("177 c4: switching training off keeps the learnt picture; the AW mark draws upright", async ({ page }) => {
  await open(page);
  const target = artwork("butterfly");
  const g = await geometry(page);
  await waitForPicture(page, g, target, LEARNT, "learnt before the switch");
  await setParam(page, "keepTraining", false);
  await page.waitForTimeout(1000);
  const held = await shot(page);
  expect(pictureErrors(held, g, target).upright, "no reset to an untrained network").toBeLessThanOrEqual(LEARNT);
  await page.waitForTimeout(1000);
  const later = await shot(page);
  expect(changedShare(held, later, g), "no weight moves with training off").toBe(0);
  expect(pictureErrors(later, g, target).upright, "the picture holds").toBe(pictureErrors(held, g, target).upright);
  await setParam(page, "keepTraining", true);
  await setParam(page, "target", "aw-mark");
  const awMark = artwork("aw-mark");
  await waitForPicture(page, g, awMark, LEARNT, "the AW mark is learnt");
  const errors = pictureErrors(await shot(page, "05-aw-mark"), g, awMark);
  expect(errors.flipped, "the AW mark is upright").toBeGreaterThan(3 * errors.upright);
});

contract("177 c5: a portrait phone fits every panel and draws the butterfly upright", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL, viewport: { width: 390, height: 844 }, screen: { width: 790, height: 1244 },
    hasTouch: true, isMobile: true, deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  await open(page);
  const g = await geometry(page);
  expect(g.grid.h, "a portrait screen gets a portrait grid").toBeGreaterThan(g.grid.w);
  const panels = [g.picture, ...g.weights.map((p) => ({ ...p, width: p.cols * p.cellWidth, height: p.rows * p.cellHeight }))];
  const centreY = (r: Rect) => toScreen(g, r.x, r.y + r.height / 2)[1];
  panels.forEach((r, i) => {
    expect(r.x >= 0 && r.y >= 0 && r.x + r.width <= g.grid.w && r.y + r.height <= g.grid.h, "inside the grid").toBe(true);
    for (const o of panels.slice(i + 1)) expect(r.x + r.width <= o.x || o.x + o.width <= r.x || r.y + r.height <= o.y || o.y + o.height <= r.y, "no overlap").toBe(true);
    if (i > 0) {
      expect(g.picture.width * g.picture.height, "the picture dominates").toBeGreaterThanOrEqual(r.width * r.height);
      expect(centreY(g.picture), "the picture sits above the weights").toBeLessThan(centreY(r));
    }
  });
  const target = artwork("butterfly");
  await waitForPicture(page, g, target, LEARNT, "the butterfly is learnt in portrait");
  const errors = pictureErrors(await shot(page, "06-portrait"), g, target);
  expect(errors.flipped).toBeGreaterThan(3 * errors.upright);
  await context.close();
});
// AUTOMETTA-CONTRACT-END
