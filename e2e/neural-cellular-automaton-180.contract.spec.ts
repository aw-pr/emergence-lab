import { test, expect, type Page } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/180-nca-exhibit.md
const contract = process.env.NCA_180 === "1" ? test : test.skip;
const SLUG = "neural-cellular-automaton";
const LOOK = resolve("state/uat/180-nca-exhibit/look");
const DASH = /[\u2013\u2014]/;
const P = (organisms: number, fireRate: number) => ({ weights: "planarian", organisms, fireRate });
const PRESETS = [
  { id: "grow", label: "Grow from one cell", params: P(1, 0.5) },
  { id: "three-organisms", label: "Three at once", params: P(3, 0.5) },
  { id: "slow-cells", label: "A quarter of cells fire", params: P(1, 0.25) },
  { id: "all-at-once", label: "Every cell at once", params: P(1, 1) },
];
const GROUPING = { sections: [], ungrouped: ["weights", "organisms", "fireRate"], view: [] };
type Box = [number, number, number, number];
const CENTRE: Box = [0.25, 0.08, 0.75, 0.92];
const WIDE: Box = [0.03, 0.08, 0.97, 0.9];

async function shot(page: Page, name: string): Promise<DecodedImage> {
  const png = await page.locator(".sim-view__canvas").screenshot();
  mkdirSync(LOOK, { recursive: true });
  writeFileSync(resolve(LOOK, `oracle-${name}.png`), png);
  return decodePng(png);
}
function crop(img: DecodedImage, [a, b, c, d]: Box): DecodedImage {
  const x0 = Math.floor(img.width * a), x1 = Math.floor(img.width * c), y0 = Math.floor(img.height * b), y1 = Math.floor(img.height * d);
  const out = new Uint8Array((x1 - x0) * (y1 - y0) * 4);
  for (let y = y0; y < y1; y += 1) out.set(img.rgba.subarray((y * img.width + x0) * 4, (y * img.width + x1) * 4), (y - y0) * (x1 - x0) * 4);
  return { width: x1 - x0, height: y1 - y0, rgba: out };
}
const lit = (img: DecodedImage, i: number) => Math.max(img.rgba[i * 4], img.rgba[i * 4 + 1], img.rgba[i * 4 + 2]) > 40;
function litShare(img: DecodedImage) {
  let n = 0;
  for (let i = 0; i < img.width * img.height; i += 1) if (lit(img, i)) n += 1;
  return n / (img.width * img.height);
}
function litCentroid(img: DecodedImage) {
  let n = 0, sx = 0, sy = 0;
  for (let i = 0; i < img.width * img.height; i += 1) if (lit(img, i)) { n += 1; sx += i % img.width; sy += Math.floor(i / img.width); }
  return [sx / n / img.width, sy / n / img.height];
}
function colours(img: DecodedImage) {
  const m = new Set<number>();
  for (let p = 0; p < img.rgba.length; p += 4) if (Math.max(img.rgba[p], img.rgba[p + 1], img.rgba[p + 2]) > 40) m.add(((img.rgba[p] >> 3) << 10) | ((img.rgba[p + 1] >> 3) << 5) | (img.rgba[p + 2] >> 3));
  return m.size;
}
// Share of horizontally adjacent lit pixels that are identical: crisp cells many pixels wide score high, a smoothed field low.
function flatShare(img: DecodedImage) {
  let same = 0, all = 0;
  for (let y = 0; y < img.height; y += 5) for (let x = 1; x < img.width; x += 1) {
    const i = y * img.width + x, p = i * 4, q = p - 4;
    if (!lit(img, i)) continue;
    all += 1;
    if (img.rgba[p] === img.rgba[q] && img.rgba[p + 1] === img.rgba[q + 1] && img.rgba[p + 2] === img.rgba[q + 2]) same += 1;
  }
  return same / Math.max(1, all);
}
const iterations = (page: Page) =>
  page.evaluate(() => Number((document.querySelector(".controls__iteration")?.textContent ?? "0").replace(/[^0-9]/g, "")) || 0);
const button = (page: Page, name: string) => page.locator(".controls button", { hasText: new RegExp(`^${name}$`) }).first();
async function until(page: Page, n: number) {
  await expect.poll(() => iterations(page), { timeout: 110_000, intervals: [250] }).toBeGreaterThanOrEqual(n);
}
async function pause(page: Page) {
  await button(page, "Pause").dispatchEvent("click");
  const at = await iterations(page);
  await page.waitForTimeout(400);
  expect(await iterations(page), "paused").toBe(at);
  return at;
}
// Only the canvas paints once this is added: the About panel and card 170's chart stay out of shots and the pointer.
const ISOLATE = "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }";
async function open(page: Page, fullPage?: string) {
  await page.goto("about:blank");
  await page.goto(`/#/${SLUG}`);
  const canvas = page.locator(".sim-view__canvas");
  await expect(canvas).toBeVisible();
  await expect(page.locator(".sim-view")).not.toHaveClass(/sim-view--immersive/);
  await expect.poll(() => canvas.getAttribute("data-render-size")).toMatch(/^\d+x\d+$/);
  const [w, h] = (await canvas.getAttribute("data-render-size"))!.split("x").map(Number);
  expect(w, "grid columns at 1440x900").toBeGreaterThanOrEqual(95);
  expect(w, "grid columns at 1440x900").toBeLessThanOrEqual(135);
  expect(h, "grid rows at 1440x900").toBeGreaterThanOrEqual(64);
  expect(h, "grid rows at 1440x900").toBeLessThanOrEqual(80);
  const close = page.locator(".sim-view__about-close");
  if (await close.isVisible()) await close.dispatchEvent("click");
  await expect(page.locator(".sim-view__about-panel")).not.toBeVisible();
  if (fullPage) mkdirSync(LOOK, { recursive: true }), await page.screenshot({ path: resolve(LOOK, `oracle-${fullPage}.png`) });
  await page.addStyleTag({ content: ISOLATE });
  return { canvas, w, h };
}

contract("180 c1: registered with the card's name, family, About, presets, colours, grid mode, groups, essay and thumbnail", async ({ page }) => {
  await page.goto("/");
  const app = await page.evaluate(async (slug) => {
    const { REGISTRY } = await import("/src/app/registry.ts" as string);
    const { aboutFor } = await import("/src/app/about.ts" as string);
    const { presetsFor } = await import("/src/app/presets.ts" as string);
    const { defaultColourOptionsFor } = await import("/src/app/colormap.ts" as string);
    const { getRenderMode } = await import("/src/app/renderModes.ts" as string);
    const e = REGISTRY.find((x: { slug: string }) => x.slug === slug);
    return {
      entry: e && { name: e.name, family: e.family, subtitle: e.subtitle, description: e.description },
      about: aboutFor(slug) ?? null,
      presets: JSON.parse(JSON.stringify(presetsFor(slug))),
      colour: defaultColourOptionsFor(slug, 4),
      mode: getRenderMode(slug),
    };
  }, SLUG);
  expect(app.entry, "catalogue entry").toBeTruthy();
  expect(app.entry!.name).toBe("Neural Cellular Automaton");
  expect(app.entry!.family).toBe("Morphogenesis");
  for (const text of [app.entry!.subtitle, app.entry!.description, app.about?.history, app.about?.maths, app.about?.interaction]) {
    expect(typeof text === "string" && text.length > 30, "catalogue and About text present").toBe(true);
    expect(DASH.test(text as string), "no en or em dash").toBe(false);
  }
  expect(app.presets).toEqual(PRESETS);
  expect([app.colour.preset, app.colour.invert, app.colour.gamma, app.colour.contrast]).toEqual(["rgb", false, 1, 1]);
  expect(app.mode, "crisp cells: grid render mode").toBe("grid");
  const groups = JSON.parse(readFileSync("docs/audits/2026-09-12-param-groups-before.json", "utf8"));
  expect(groups[SLUG]).toEqual(GROUPING);
  const smoke = readFileSync("e2e/smoke.spec.ts", "utf8").match(/const ALL_SLUGS = \[([\s\S]*?)\];/);
  expect(smoke?.[1] ?? "", "ALL_SLUGS lists the sim").toContain(`"${SLUG}"`);
  const essay = readFileSync(`essays/${SLUG}.md`, "utf8");
  for (const line of ['title: "Neural Cellular Automaton"', `slug: "${SLUG}"`, 'family: "Morphogenesis"']) expect(essay).toContain(line);
  expect(essay).toMatch(/^subtitle: "[^"]{20,}"$/m);
  for (const part of ["## What it is", "## The rule", "## Why it is interesting", "## Parameters to try", "## Further reading", "https://distill.pub/2020/growing-ca"]) expect(essay).toContain(part);
  const words = essay.split(/\s+/).length;
  expect(words, "essay words").toBeGreaterThanOrEqual(350);
  expect(words, "essay words").toBeLessThanOrEqual(1000);
  expect(app.about!.history, "About cites the paper in plain text").toContain("Growing Neural Cellular Automata");
  expect(DASH.test(essay), "essay has no en or em dash").toBe(false);
  const thumb = decodePng(readFileSync(`public/thumbnails/${SLUG}.png`));
  expect([thumb.width, thumb.height]).toEqual([640, 400]);
  expect(litShare(thumb), "thumbnail shows a grown organism, not a blank or a flood").toBeGreaterThanOrEqual(0.03);
  expect(litShare(thumb)).toBeLessThanOrEqual(0.4);
  expect(colours(thumb), "thumbnail colours").toBeGreaterThanOrEqual(20);
  expect(flatShare(thumb), "thumbnail cells are crisp blocks").toBeGreaterThanOrEqual(0.5);
  const [cx, cy] = litCentroid(thumb);
  expect(Math.abs(cx - 0.5) + Math.abs(cy - 0.5), "organism centred in the thumbnail").toBeLessThanOrEqual(0.12);
});

contract("180 c2: every preset on the kernel at 115 by 68, read by its living-cell metric", async ({ page }) => {
  await page.goto("/");
  const cells = await page.evaluate(async (slug) => {
    const { NeuralCellularAutomatonKernel } = await import("/src/sims/neural-cellular-automaton/kernel.ts" as string);
    const { presetsFor } = await import("/src/app/presets.ts" as string);
    const out = new Float32Array(4), res: Record<string, number> = {};
    for (const preset of presetsFor(slug)) {
      const k = new NeuralCellularAutomatonKernel();
      k.init(115, 68, { ...preset.params, seed: 1 });
      for (let i = 0; i < 300; i += 1) k.step(1 / 60);
      k.readMetrics(out);
      res[preset.id] = out[0];
    }
    return res;
  }, SLUG);
  expect(cells.grow, "one organism").toBeGreaterThanOrEqual(400);
  expect(cells.grow, "one organism").toBeLessThanOrEqual(650);
  expect(cells["three-organisms"], "three organisms").toBeGreaterThanOrEqual(2.5 * cells.grow);
  expect(cells["slow-cells"], "slow cells still grow the organism").toBeGreaterThanOrEqual(400);
  expect(cells["slow-cells"]).toBeLessThanOrEqual(650);
  expect(cells["all-at-once"], "synchronous updates overgrow").toBeGreaterThanOrEqual(1.5 * cells.grow);
});

contract("180 c3: the route grows one crisp, centred organism from an invisible seed", async ({ page }) => {
  await open(page, "page");
  await pause(page);
  await button(page, "Reset").dispatchEvent("click");
  await page.waitForTimeout(400);
  const seed = crop(await shot(page, "seed"), CENTRE);
  expect(litShare(seed), "the seed cell has no colour yet").toBeLessThanOrEqual(0.002);
  await button(page, "Play").dispatchEvent("click");
  await until(page, 300);
  await pause(page);
  const grown = crop(await shot(page, "grown"), CENTRE);
  expect(litShare(grown), "share of the stage the organism covers").toBeGreaterThanOrEqual(0.06);
  expect(litShare(grown)).toBeLessThanOrEqual(0.35);
  expect(colours(grown), "distinct colours in the organism").toBeGreaterThanOrEqual(20);
  expect(flatShare(grown), "cells are crisp blocks, not smoothed").toBeGreaterThanOrEqual(0.7);
  const [cx, cy] = litCentroid(grown);
  expect(Math.abs(cx - 0.5), "centred across").toBeLessThanOrEqual(0.08);
  expect(Math.abs(cy - 0.5), "centred down").toBeLessThanOrEqual(0.1);
});

contract("180 c4: a drag across the body wipes what it crosses, and the organism regrows", async ({ page }) => {
  const { canvas, w, h } = await open(page);
  await until(page, 300);
  const at = await pause(page);
  const before = await shot(page, "wipe-before");
  const box = (await canvas.boundingBox())!;
  const row = (Math.floor(h / 2) + 8.5) / h, x0 = (Math.floor(w / 2) - 15) / w, x1 = (Math.floor(w / 2) + 15) / w;
  await page.mouse.move(box.x + box.width * x0, box.y + box.height * row);
  await page.mouse.down();
  for (let k = 1; k <= 15; k += 1) await page.mouse.move(box.x + box.width * (x0 + ((x1 - x0) * k) / 15), box.y + box.height * row);
  await page.mouse.up();
  await page.waitForTimeout(400);
  const after = await shot(page, "wipe-after");
  const radius = Math.max(4, Math.round(0.03 * Math.min(w, h)));
  const band = ((radius + 1.5) / h) * after.height;
  let changed = 0, inBand = 0;
  for (let i = 0; i < after.width * after.height; i += 1) {
    if (lit(before, i) === lit(after, i)) continue;
    changed += 1;
    if (Math.abs(Math.floor(i / after.width) - row * after.height) <= band) inBand += 1;
  }
  const l0 = litShare(crop(before, CENTRE)), l1 = litShare(crop(after, CENTRE));
  expect(l1 / l0, "the wipe removes part of the organism").toBeLessThanOrEqual(0.92);
  expect(l1 / l0, "but not all of it").toBeGreaterThanOrEqual(0.4);
  expect(inBand / changed, "changes lie along the stroke").toBeGreaterThanOrEqual(0.95);
  await button(page, "Play").dispatchEvent("click");
  await until(page, at + 300);
  await pause(page);
  const l2 = litShare(crop(await shot(page, "wipe-regrown"), CENTRE));
  expect(l2 / l0, "living area recovers").toBeGreaterThanOrEqual(0.85);
  expect(l2 / l0, "without overgrowing").toBeLessThanOrEqual(1.15);
});

contract("180 c5: the three-organism preset grows three organisms side by side", async ({ page }) => {
  await open(page);
  await page.locator("label.control--enum", { hasText: "Kernel preset" }).locator("select").evaluate((el: HTMLSelectElement) => {
    el.value = "three-organisms";
    el.dispatchEvent(new Event("change"));
  });
  await page.waitForTimeout(400);
  await until(page, 300);
  await pause(page);
  const wide = crop(await shot(page, "three"), WIDE);
  const third = (k: number) => litShare(crop(wide, [k / 3, 0, (k + 1) / 3, 1]));
  const shares = [third(0), third(1), third(2)];
  for (const s of shares) expect(s, "an organism in each third").toBeGreaterThanOrEqual(0.04);
  expect(Math.min(...shares) / Math.max(...shares), "three alike").toBeGreaterThanOrEqual(0.7);
});

contract("180 c6: the fire rate is live: it keeps the organism, then every cell firing overgrows it; Reset starts again", async ({ page }) => {
  await open(page);
  await until(page, 200);
  await pause(page);
  const a = crop(await shot(page, "live-before"), CENTRE);
  await page.locator('input[data-param-key="fireRate"]').evaluate((el: HTMLInputElement) => {
    el.value = "1";
    el.dispatchEvent(new Event("input"));
  });
  await page.waitForTimeout(400);
  const b = crop(await shot(page, "live-after"), CENTRE);
  let same = 0;
  for (let i = 0; i < a.width * a.height; i += 1) if (lit(a, i) === lit(b, i)) same += 1;
  expect(same / (a.width * a.height), "a live change keeps the organism on screen").toBeGreaterThanOrEqual(0.99);
  expect(litShare(b)).toBeGreaterThanOrEqual(0.06);
  const from = await iterations(page);
  await button(page, "Play").dispatchEvent("click");
  await until(page, from + 300);
  await pause(page);
  expect(litShare(crop(await shot(page, "live-overgrown"), CENTRE)) / litShare(b), "the new fire rate applies").toBeGreaterThanOrEqual(2);
  await button(page, "Reset").dispatchEvent("click");
  await page.waitForTimeout(400);
  expect(litShare(crop(await shot(page, "reset"), CENTRE)), "Reset re-seeds").toBeLessThanOrEqual(0.002);
});
// AUTOMETTA-CONTRACT-END
