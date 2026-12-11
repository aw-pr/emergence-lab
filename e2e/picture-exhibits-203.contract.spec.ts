import { test, expect, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/203-picture-exhibits-butterfly.md
const contract = process.env.PICTURE_EXHIBITS === "203" ? test : test.skip;
const TISSUE = "weights-as-tissue";
const MERGING = "network-merging";
const KERNEL_CLASS: Record<string, string> = { [TISSUE]: "WeightsAsTissueKernel", [MERGING]: "NetworkMergingKernel" };
const LOOK = resolve("state/uat/203-picture-exhibits-butterfly/look");
const SIDE = 64;
const VALUES = SIDE * SIDE * 3;
// Screen picture error (mean squared, RGB in [0, 1]) against the artwork,
// premultiplied over black: the bounds the two re-pinned contracts use.
const LEARNT = 0.01;
const BROKEN = 0.03;
const SIBLING_FADE_AT_MOST = 0.022;
const STRANGER_FADE_AT_LEAST = 0.027;
const PATIENCE = 150_000;
// The thumbnails that showed the 40 cell planarian.
const OLD_THUMBNAIL: Record<string, string> = {
  [TISSUE]: "77997a21af986826b72bbb2e5609f29bf9ad3ad157381dab34a8f00d41aa6d81",
  [MERGING]: "75f42f2f34939cc9d81e793aacb17e5e710d0feb4a5739c868d87a78ecfd067a",
};

type Arr = Float32Array;
interface Rect { x: number; y: number; width: number; height: number; scale: number }
interface Geometry { grid: { w: number; h: number }; box: Omit<Rect, "scale">; renderer: string; panels: Record<string, Rect> }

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

// Only the canvas paints: overlays stay out of shots. Controls take events.
async function open(page: Page, slug: string) {
  await page.goto(`/#/${slug}`);
  const canvas = page.locator(".sim-view__canvas");
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await expect(canvas).toHaveAttribute("data-render-size", /^\d+x\d+$/, { timeout: 30_000 });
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
// The page's own preset menu, the "Kernel preset" row of the parameters panel.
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
    return { grid: { w, h }, box: { x: r.left, y: r.top, width: r.width, height: r.height }, renderer: canvas.dataset.renderer ?? "", panels };
  }, [slug, KERNEL_CLASS[slug]]);
}
// A 64 cell panel read off the screen, top row first; the grid is letterboxed
// into the canvas and on WebGL2 grid row 0 is the bottom of the screen.
function panel(image: DecodedImage, g: Geometry, name: string): Arr {
  const p = g.panels[name];
  const s = Math.min(g.box.width / g.grid.w, g.box.height / g.grid.h);
  const ox = g.box.x + (g.box.width - g.grid.w * s) / 2 + p.x * s;
  const oy = g.box.y + (g.box.height - g.grid.h * s) / 2 + (g.renderer === "webgl2" ? g.grid.h - p.y - p.height : p.y) * s;
  const out = new Float32Array(VALUES);
  for (let k = 0; k < VALUES; k += 1) {
    const pixel = Math.floor(k / 3);
    const o = (Math.floor(oy + (Math.floor(pixel / SIDE) + 0.5) * p.scale * s) * image.width + Math.floor(ox + ((pixel % SIDE) + 0.5) * p.scale * s)) * 4;
    out[k] = image.rgba[o + (k % 3)] / 255;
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
async function learnt(page: Page, g: Geometry, pairs: Array<[string, Arr]>, label: string) {
  await expect.poll(async () => {
    const image = await shot(page);
    return Math.max(...pairs.map(([name, art]) => mse(panel(image, g, name), art)));
  }, { timeout: PATIENCE, intervals: [1000], message: label }).toBeLessThanOrEqual(LEARNT);
}
function upright(image: DecodedImage, g: Geometry, name: string, art: Arr, label: string) {
  const seen = panel(image, g, name);
  expect(mse(seen, flip(art)), `${label} is upright`).toBeGreaterThan(3 * mse(seen, art));
}

contract("203 x1: the catalogue, the About text and the essays describe the pictures the sims now draw", async ({ page }) => {
  await page.goto("/");
  const app = await page.evaluate(async (slugs) => {
    const { REGISTRY } = await import("/src/app/registry.ts" as string);
    const { aboutFor } = await import("/src/app/about.ts" as string);
    return Object.fromEntries(slugs.map((slug) => {
      const entry = REGISTRY.find((x: { slug: string }) => x.slug === slug);
      const about = aboutFor(slug) ?? {};
      return [slug, { subtitle: entry?.subtitle ?? "", description: entry?.description ?? "", about: [about.history, about.maths, about.interaction].join("\n") }];
    }));
  }, [TISSUE, MERGING]);
  const dash = /[–—]/;
  const tissue = app[TISSUE];
  for (const [name, text] of [["subtitle", tissue.subtitle], ["description", tissue.description]]) {
    expect(text, `tissue ${name} names the butterfly`).toMatch(/butterfl/i);
    expect(text, `tissue ${name} no longer opens on the worm`).not.toMatch(/flatworm|planarian|\bworm\b/i);
  }
  expect(tissue.about, "tissue About: the network draws more than the worm").not.toMatch(/draws the worm/i);
  const merging = app[MERGING];
  expect(merging.subtitle, "merging subtitle names the butterfly").toMatch(/butterfl/i);
  for (const [name, text] of [["subtitle", merging.subtitle], ["description", merging.description], ["About", merging.about]]) {
    expect(text, `merging ${name} no longer names the AW mark`).not.toMatch(/monogram|AW mark/i);
  }
  expect(merging.about, "merging About names both artworks").toMatch(/butterfl[\s\S]*planarian|planarian[\s\S]*butterfl/i);
  for (const text of [tissue.subtitle, tissue.description, tissue.about, merging.subtitle, merging.description, merging.about]) expect(text).not.toMatch(dash);

  const essay = (slug: string) => {
    const text = read(`essays/${slug}.md`);
    const subtitle = text.match(/^---\n[\s\S]*?\nsubtitle: (.*)\n[\s\S]*?---\n/)?.[1] ?? "";
    expect(subtitle.replace(/^"|"$/g, ""), `${slug}: the essay's subtitle is the catalogue's`).toBe(app[slug].subtitle);
    expect(text, `${slug}: no en or em dash`).not.toMatch(dash);
    return text;
  };
  const tissueEssay = essay(TISSUE);
  expect(tissueEssay).toMatch(/butterfl/i);
  expect(tissueEssay, "the picture is 64 by 64").toContain("64 by 64");
  expect(tissueEssay, "the network has 4,851 weights and biases").toContain("4,851");
  for (const stale of ["40 by 40", "2,211"]) expect(tissueEssay, `tissue essay: ${stale} is stale`).not.toContain(stale);
  const mergingEssay = essay(MERGING);
  expect(mergingEssay).toMatch(/butterfl/i);
  expect(mergingEssay, "4,096 positions").toContain("4,096");
  expect(mergingEssay, "12,288 colour values").toContain("12,288");
  for (const stale of ["1,600", "4,800"]) expect(mergingEssay, `merging essay: ${stale} is stale`).not.toContain(stale);
  expect(mergingEssay, "the merging essay no longer blends towards the AW mark").not.toMatch(/monogram|AW mark/i);
});

contract("203 x2: both thumbnails were drawn again", async () => {
  for (const slug of [TISSUE, MERGING]) {
    const bytes = readFileSync(resolve(`public/thumbnails/${slug}.png`));
    expect(createHash("sha256").update(bytes).digest("hex"), `${slug}: not the 40 cell thumbnail`).not.toBe(OLD_THUMBNAIL[slug]);
    const thumb = decodePng(bytes);
    expect([thumb.width, thumb.height]).toEqual([640, 400]);
    const colours = new Set<string>();
    for (let p = 0; p < 256000; p += 97) colours.add(Array.from(thumb.rgba.slice(p * 4, p * 4 + 3)).join(","));
    expect(colours.size, `${slug}: the thumbnail is a picture`).toBeGreaterThanOrEqual(40);
    mkdirSync(resolve(LOOK, "thumbnails"), { recursive: true });
    copyFileSync(resolve(`public/thumbnails/${slug}.png`), resolve(LOOK, "thumbnails", `${slug}.png`));
  }
});

contract("203 x3: the preset menu draws the planarian, the AW mark and the butterfly again, each upright", async ({ page }) => {
  await open(page, TISSUE);
  const g = await geometry(page, TISSUE);
  expect(g.renderer).toBe("webgl2");
  await learnt(page, g, [["picture", artwork("butterfly")]], "the sim opens on the butterfly");
  for (const [id, frame] of [["planarian", "07-preset-planarian"], ["aw-mark", "08-preset-aw-mark"], ["butterfly", "09-preset-butterfly"]]) {
    await choosePreset(page, id);
    const art = artwork(id);
    await learnt(page, g, [["picture", art]], `the ${id} preset draws its picture`);
    upright(await shot(page, `tissue/${frame}`), g, "picture", art, id);
  }
});

contract("203 x4: the heavy-damage preset strikes the learnt butterfly at 600 steps, and it heals", async ({ page }) => {
  await open(page, TISSUE);
  const g = await geometry(page, TISSUE);
  const butterfly = artwork("butterfly");
  await choosePreset(page, "heavy-damage");
  // The page pauses itself three frames after the strike, so the shot shows
  // the struck picture at any frame rate. The picture stays broken for at
  // least 27 further steps on the orchestrator's reference.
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
  const struck = panel(await shot(page, "tissue/10-heavy-damage-struck"), g, "picture");
  expect(mse(struck, butterfly), "the strike shows in the picture").toBeGreaterThanOrEqual(BROKEN);
  await page.locator(".controls button", { hasText: /^Play$/ }).first().dispatchEvent("click");
  await learnt(page, g, [["picture", butterfly]], "the struck butterfly heals");
  await shot(page, "tissue/11-heavy-damage-healed");
});

contract("203 x5: at the midpoint siblings cross-fade and strangers break, on screen", async ({ page }) => {
  const [butterfly, planarian] = [artwork("butterfly"), artwork("planarian")];
  const fade: Record<string, number> = {};
  for (const [mode, frame] of [["siblings", "05-siblings-midpoint"], ["strangers", "06-strangers-midpoint"]]) {
    await open(page, MERGING);
    const g = await geometry(page, MERGING);
    if (mode === "siblings") await choosePreset(page, "midpoint");
    else {
      await choosePreset(page, "strangers");
      await setParam(page, "autoSweep", false);
      await setParam(page, "blend", "0.5");
    }
    await expect.poll(() => iterations(page), { timeout: PATIENCE, intervals: [1000], message: `${mode}: training finishes at 900 steps` }).toBeGreaterThanOrEqual(910);
    const image = await shot(page, `merging/${frame}`);
    const [a, blend, b] = ["a", "blend", "b"].map((name) => panel(image, g, name));
    expect(Math.max(mse(a, butterfly), mse(b, planarian)), `${mode}: both parents learnt`).toBeLessThanOrEqual(LEARNT);
    fade[mode] = mse(blend, a.map((v, i) => 0.5 * v + 0.5 * b[i]));
    await page.goto("about:blank");
  }
  expect(fade.siblings, "the sibling midpoint is close to the two pictures laid over each other").toBeLessThanOrEqual(SIBLING_FADE_AT_MOST);
  expect(fade.strangers, "the stranger midpoint is not").toBeGreaterThanOrEqual(Math.max(STRANGER_FADE_AT_LEAST, 1.8 * fade.siblings));
});

contract("203 x6: on a portrait phone the three merging panels stack and both parents learn upright", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL, viewport: { width: 390, height: 844 }, screen: { width: 790, height: 1244 },
    hasTouch: true, isMobile: true, deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  await open(page, MERGING);
  const g = await geometry(page, MERGING);
  expect(g.grid.h, "a portrait screen gets a portrait grid").toBeGreaterThan(g.grid.w);
  const rects = ["a", "blend", "b"].map((name) => g.panels[name]);
  rects.forEach((r, i) => {
    expect(!!r && Number.isInteger(r.scale) && r.scale >= 2 && r.scale === rects[0].scale && r.width === SIDE * r.scale && r.height === r.width, "three equal panels of at least two cells a pixel").toBe(true);
    expect(r.x >= 0 && r.y >= 0 && r.x + r.width <= g.grid.w && r.y + r.height <= g.grid.h, "inside the grid").toBe(true);
    for (const o of rects.slice(i + 1)) expect(r.y + r.height <= o.y || o.y + o.height <= r.y, "stacked, no overlap").toBe(true);
  });
  expect((rects[0].y - rects[1].y) * (rects[1].y - rects[2].y), "A, the blend and B in order").toBeGreaterThan(0);
  const [butterfly, planarian] = [artwork("butterfly"), artwork("planarian")];
  await learnt(page, g, [["a", butterfly], ["b", planarian]], "both parents learn on the phone");
  const image = await shot(page, "merging/07-portrait");
  upright(image, g, "a", butterfly, "A");
  upright(image, g, "b", planarian, "B");
  await context.close();
});
// AUTOMETTA-CONTRACT-END
