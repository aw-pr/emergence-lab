import { test, expect, type Page } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/174-self-sorting-cells-exhibit.md
const contract = process.env.SORTING_174 === "1" ? test : test.skip;
const SLUG = "self-sorting-cells";
const LOOK = resolve("state/uat/174-self-sorting-cells-exhibit/look");
const DASH = /[\u2013\u2014]/;
const P = (algotypes: string, values: string, frozenShare: number, frozenKind: string, activationsPerCell: number, view: string, cellSize = 3) =>
  ({ algotypes, values, frozenShare, frozenKind, activationsPerCell, view, cellSize });
const PRESETS = [
  { id: "bubble-sort", label: "Bubble sort", params: P("bubble", "distinct", 0, "movable", 0.25, "value") },
  { id: "insertion-sort", label: "Insertion sort", params: P("insertion", "distinct", 0, "movable", 4, "value", 13) },
  { id: "selection-sort", label: "Selection sort", params: P("selection", "distinct", 0, "movable", 0.25, "value") },
  { id: "mixed-policies", label: "Two policies clump", params: P("bubble-selection", "distinct", 0, "movable", 0.15, "algotype") },
  { id: "repeated-values", label: "Repeated values stay clumped", params: P("insertion-selection", "repeated", 0, "movable", 1, "algotype", 13) },
  { id: "broken-pushed-aside", label: "Broken cells pushed aside", params: P("bubble", "distinct", 0.03, "movable", 0.25, "value") },
  { id: "stuck-routed-around", label: "Stuck cells routed around", params: P("selection", "distinct", 0.03, "immovable", 0.25, "value") },
];
const GROUPING = {
  sections: [{ keys: ["algotypes", "values", "cellSize"], label: "Cells" }, { keys: ["frozenShare", "frozenKind", "brushSize"], label: "Damage" }],
  ungrouped: ["activationsPerCell"],
  view: ["view"],
};

function save(name: string, png: Buffer) {
  mkdirSync(LOOK, { recursive: true });
  writeFileSync(resolve(LOOK, `oracle-${name}.png`), png);
}
async function shot(page: Page, name: string): Promise<DecodedImage> {
  const png = await page.locator(".sim-view__canvas").screenshot();
  save(name, png);
  return decodePng(png);
}
// A crop clear of the canvas edges.
function stage(img: DecodedImage): DecodedImage {
  const x0 = Math.floor(img.width * 0.03), x1 = Math.floor(img.width * 0.72);
  const y0 = Math.floor(img.height * 0.38), y1 = Math.floor(img.height * 0.92);
  const out = new Uint8Array((x1 - x0) * (y1 - y0) * 4);
  for (let y = y0; y < y1; y += 1) out.set(img.rgba.subarray((y * img.width + x0) * 4, (y * img.width + x1) * 4), (y - y0) * (x1 - x0) * 4);
  return { width: x1 - x0, height: y1 - y0, rgba: out };
}
function changed(a: DecodedImage, b: DecodedImage, i: number) {
  const p = i * 4;
  return Math.max(Math.abs(a.rgba[p] - b.rgba[p]), Math.abs(a.rgba[p + 1] - b.rgba[p + 1]), Math.abs(a.rgba[p + 2] - b.rgba[p + 2])) > 24;
}
function changedShare(a: DecodedImage, b: DecodedImage) {
  let n = 0;
  for (let i = 0; i < a.width * a.height; i += 1) if (changed(a, b, i)) n += 1;
  return n / (a.width * a.height);
}
function colourShares(img: DecodedImage) {
  const m = new Map<number, number>();
  for (let p = 0; p < img.rgba.length; p += 4) {
    const k = ((img.rgba[p] >> 3) << 10) | ((img.rgba[p + 1] >> 3) << 5) | (img.rgba[p + 2] >> 3);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.values()].sort((x, y) => y - x).map((n) => n / (img.width * img.height));
}
function lineChanges(img: DecodedImage) {
  const y = Math.floor(img.height / 2);
  let n = 0;
  for (let x = 1; x < img.width; x += 1) if (changedPixel(img, y * img.width + x, y * img.width + x - 1)) n += 1;
  return n;
}
function changedPixel(img: DecodedImage, i: number, j: number) {
  const p = i * 4, q = j * 4;
  return Math.max(Math.abs(img.rgba[p] - img.rgba[q]), Math.abs(img.rgba[p + 1] - img.rgba[q + 1]), Math.abs(img.rgba[p + 2] - img.rgba[q + 2])) > 8;
}
// Identical horizontal neighbours: crisp cells near 0.9, smoothed near 0.1.
function flatShare(img: DecodedImage) {
  let same = 0, all = 0;
  for (let y = 0; y < img.height; y += 7) for (let x = 1; x < img.width; x += 1) {
    const p = (y * img.width + x) * 4, q = p - 4;
    all += 1;
    if (img.rgba[p] === img.rgba[q] && img.rgba[p + 1] === img.rgba[q + 1] && img.rgba[p + 2] === img.rgba[q + 2]) same += 1;
  }
  return same / all;
}
const luma = (img: DecodedImage, i: number) => 0.2126 * img.rgba[i * 4] + 0.7152 * img.rgba[i * 4 + 1] + 0.0722 * img.rgba[i * 4 + 2];
const iterations = (page: Page) =>
  page.evaluate(() => Number((document.querySelector(".controls__iteration")?.textContent ?? "0").replace(/[^0-9]/g, "")) || 0);

async function open(page: Page) {
  await page.goto("about:blank");
  await page.goto(`/?simulationRenderer=cpu#/${SLUG}`);
  const canvas = page.locator(".sim-view__canvas");
  await expect(canvas).toBeVisible();
  await expect(page.locator(".sim-view")).not.toHaveClass(/sim-view--immersive/);
  await expect(canvas).toHaveAttribute("data-renderer", /webgl2|canvas2d/);
  // Only the canvas paints: overlays (now or from other cards) stay out of shots and pointer.
  await page.addStyleTag({ content: "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }" });
  await expect.poll(() => canvas.getAttribute("data-render-size")).toMatch(/^\d+x\d+$/);
  const [w, h] = (await canvas.getAttribute("data-render-size"))!.split("x").map(Number);
  console.log(`174 grid ${w}x${h}`);
  expect(w, "row cells").toBeGreaterThanOrEqual(400);
  expect(w, "row cells").toBeLessThanOrEqual(520);
  expect(h, "rows").toBeGreaterThanOrEqual(220);
  expect(h, "rows").toBeLessThanOrEqual(330);
  return canvas;
}
async function pause(page: Page) {
  await page.locator(".controls button", { hasText: /^Pause$/ }).first().dispatchEvent("click");
  const at = await iterations(page);
  await page.waitForTimeout(500);
  expect(await iterations(page), "paused").toBe(at);
}
async function setParam(page: Page, key: string, value: string) {
  await page.locator(`select[data-param-key="${key}"]`).evaluate((el: HTMLSelectElement, v: string) => {
    el.value = v;
    el.dispatchEvent(new Event("change"));
  }, value);
  await page.waitForTimeout(400);
}

contract("174 c1: registered with the card's name, family, About, presets, palette, grid mode and param groups", async ({ page }) => {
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
      colour: defaultColourOptionsFor(slug, 1),
      mode: getRenderMode(slug),
    };
  }, SLUG);
  expect(app.entry, "catalogue entry").toBeTruthy();
  expect(app.entry!.name).toBe("Self-Sorting Cells");
  expect(app.entry!.family).toBe("Morphogenesis");
  expect(app.about?.history ?? "", "About cites arXiv").toContain("2401.05375");
  for (const text of [app.entry!.subtitle, app.entry!.description, app.about?.history, app.about?.maths, app.about?.interaction]) {
    expect(/<a\b|\]\(/.test(text as string), "About plain text").toBe(false);
    expect(typeof text === "string" && text.length > 30, "text present").toBe(true);
    expect(DASH.test(text as string), "no en or em dash").toBe(false);
  }
  expect(app.presets).toEqual(PRESETS);
  expect(app.colour.preset).toBe("viridis");
  expect(app.colour.invert).toBe(false);
  expect(app.mode, "crisp cells: grid render mode").toBe("grid");
  const groups = JSON.parse(readFileSync("docs/audits/2026-09-12-param-groups-before.json", "utf8"));
  expect(groups[SLUG]).toEqual(GROUPING);
  const smoke = readFileSync("e2e/smoke.spec.ts", "utf8").match(/const ALL_SLUGS = \[([\s\S]*?)\];/);
  expect(smoke?.[1] ?? "", "ALL_SLUGS lists the sim").toContain(`"${SLUG}"`);
  const essay = readFileSync(`essays/${SLUG}.md`, "utf8");
  for (const line of ['title: "Self-Sorting Cells"', `slug: "${SLUG}"`, 'family: "Morphogenesis"']) expect(essay).toContain(line);
  expect(essay).toMatch(/^subtitle: "[^"]{20,}"$/m);
  for (const part of ["## What it is", "## The rule", "## Why it is interesting", "## Parameters to try", "## Further reading",
    "](https://arxiv.org/abs/2401.05375)", "](https://waveplate.github.io/sorting-as-morphogenesis)"]) expect(essay).toContain(part);
  const words = essay.split(/\s+/).length;
  expect(words, "essay words").toBeGreaterThanOrEqual(350);
  expect(words, "essay words").toBeLessThanOrEqual(900);
  expect(DASH.test(essay), "essay has no en or em dash").toBe(false);
  const thumb = decodePng(readFileSync(`public/thumbnails/${SLUG}.png`));
  expect([thumb.width, thumb.height]).toEqual([640, 400]);
  expect(colourShares(thumb).length, "thumbnail colours").toBeGreaterThanOrEqual(30);
  expect(lineChanges(thumb), "thumbnail edges").toBeGreaterThanOrEqual(20);
  expect(flatShare(thumb), "thumbnail cells crisp").toBeGreaterThanOrEqual(0.6);
});

contract("174 c2: every preset runs to completion on the kernel with the card's readings", async ({ page }) => {
  await page.goto("/");
  const runs = await page.evaluate(async (slug) => {
    const { SelfSortingCellsKernel } = await import("/src/sims/self-sorting-cells/kernel.ts" as string);
    const { presetsFor } = await import("/src/app/presets.ts" as string);
    const presets = presetsFor(slug);
    const out = new Float32Array(8);
    const rows = [];
    for (const preset of presets) for (const seed of [1, 2, 3]) {
      const k = new SelfSortingCellsKernel();
      k.init(100, 16, { ...preset.params, seed });
      k.readMetrics(out);
      const start = [out[0], out[1]];
      let peak = out[1];
      let at = -1;
      for (let s = 1; s <= 3000 && at < 0; s += 1) {
        k.step(1 / 60);
        if (k.isComplete()) at = s;
        k.readMetrics(out);
        peak = Math.max(peak, out[1]);
      }
      rows.push({ id: preset.id, seed, at, start, peak, end: [out[0], out[1]] });
    }
    return rows;
  }, SLUG);
  expect(runs.map((r) => r.id), "shipped presets").toEqual(PRESETS.flatMap((p) => [p.id, p.id, p.id]));
  for (const r of runs) {
    const tag = `${r.id} seed ${r.seed}`;
    expect(r.at, `${tag}: completes within 3000 steps`).toBeGreaterThan(0);
    if (["bubble-sort", "insertion-sort", "selection-sort", "mixed-policies", "repeated-values"].includes(r.id)) {
      expect(r.end[0], `${tag}: fully sorted`).toBeGreaterThan(0.99999);
    } else {
      expect(r.end[0], `${tag}: damage leaves rows short of sorted`).toBeLessThan(1);
      expect(r.end[0], `${tag}: but mostly sorted`).toBeGreaterThanOrEqual(0.95);
    }
    if (r.id === "mixed-policies") expect(r.peak, `${tag}: clumps on the way`).toBeGreaterThanOrEqual(r.start[1] + 0.06);
    if (r.id === "repeated-values") expect(r.end[1], `${tag}: clumps survive`).toBeGreaterThanOrEqual(r.start[1] + 0.12);
  }
});

contract("174 c3: the route opens on crisp cells about four hundred and eighty to a row, varied and moving", async ({ page }) => {
  await open(page);
  await page.waitForTimeout(500);
  const before = await iterations(page);
  const a = stage(await shot(page, "open-a"));
  await page.waitForTimeout(1500);
  const b = stage(await shot(page, "open-b"));
  expect(await iterations(page), "the sim steps").toBeGreaterThan(before);
  expect(colourShares(a).length, "colours").toBeGreaterThanOrEqual(30);
  expect(lineChanges(a), "cell edges").toBeGreaterThanOrEqual(30);
  expect(flatShare(a), "cells crisp").toBeGreaterThanOrEqual(0.6);
  expect(changedShare(a, b), "moving").toBeGreaterThanOrEqual(0.05);
});

// Paused stroke, 45% to 65% across at height fy; one event per 24 px, so discs overlap.
async function stroke(page: Page, fy: number, name: string) {
  const canvas = page.locator(".sim-view__canvas");
  const before = await shot(page, `${name}-before`);
  const box = (await canvas.boundingBox())!;
  const y = box.y + box.height * fy;
  await page.mouse.move(box.x + box.width * 0.45, y);
  await page.mouse.down();
  for (let k = 1; k <= 12; k += 1) await page.mouse.move(box.x + box.width * (0.45 + (0.2 * k) / 12), y);
  await page.mouse.up();
  await page.waitForTimeout(400);
  const after = await shot(page, `${name}-after`);
  let n = 0, inside = 0, lift = 0;
  for (let i = 0; i < after.width * after.height; i += 1) {
    if (!changed(before, after, i)) continue;
    n += 1;
    const x = i % after.width, yy = Math.floor(i / after.width);
    if (Math.abs(yy - after.height * fy) <= 100 && x >= after.width * 0.45 - 100 && x <= after.width * 0.65 + 100) inside += 1;
    lift += luma(after, i) - luma(before, i);
  }
  const share = n / (after.width * after.height);
  expect(share, `${name}: share of pixels the stroke changed`).toBeGreaterThanOrEqual(0.005);
  expect(share, `${name}: share of pixels the stroke changed`).toBeLessThanOrEqual(0.4);
  expect(inside / n, `${name}: changes lie along the stroke, not mirrored`).toBeGreaterThanOrEqual(0.95);
  return { lift: lift / n, after };
}
function bandLift(img: DecodedImage, fy: number) {
  let band = 0, nb = 0, all = 0;
  for (let i = 0; i < img.width * img.height; i += 1) {
    const x = i % img.width, y = Math.floor(i / img.width), l = luma(img, i);
    all += l;
    if (Math.abs(y - img.height * fy) <= 20 && x >= img.width * 0.5 && x <= img.width * 0.6) (band += l), (nb += 1);
  }
  return band / nb - all / (img.width * img.height);
}

contract("174 c4: each brush disc breaks the cells under it, and a view switch keeps them", async ({ page }) => {
  await open(page);
  await page.waitForTimeout(500);
  await pause(page);
  const s1 = await shot(page, "brush-paused");
  await page.waitForTimeout(500);
  expect(changedShare(s1, await shot(page, "brush-held")), "paused frame holds").toBeLessThanOrEqual(0.001);
  const { lift, after } = await stroke(page, 0.35, "brush-value");
  expect(lift, "darker in value view").toBeLessThan(0);
  await setParam(page, "view", "frozen");
  expect(bandLift(await shot(page, "brush-view-frozen"), 0.35), "damage survives a view switch").toBeGreaterThanOrEqual(40);
  await setParam(page, "view", "value");
  expect(changedShare(after, await shot(page, "brush-view-back")), "view switch keeps the cells").toBeLessThanOrEqual(0.001);
});

contract("174 c5: the three views of one paused chimeric array are clearly different", async ({ page }) => {
  await open(page);
  await pause(page);
  await setParam(page, "algotypes", "all-three");
  const frames: Record<string, DecodedImage> = {};
  for (const view of ["value", "algotype", "frozen"]) {
    await setParam(page, "view", view);
    frames[view] = stage(await shot(page, `view-${view}`));
  }
  expect(colourShares(frames.value).length, "value view colours").toBeGreaterThanOrEqual(30);
  const top3 = colourShares(frames.algotype).slice(0, 3).reduce((x, y) => x + y, 0);
  expect(top3, "three colours").toBeGreaterThanOrEqual(0.9);
  expect(colourShares(frames.algotype)[2], "third colour").toBeGreaterThanOrEqual(0.2);
  for (const [x, y] of [["value", "algotype"], ["value", "frozen"], ["algotype", "frozen"]]) {
    expect(changedShare(frames[x], frames[y]), `${x} and ${y} views differ`).toBeGreaterThanOrEqual(0.3);
  }
  expect((await stroke(page, 0.65, "brush-frozen")).lift, "bright in frozen view").toBeGreaterThan(0);
});
// AUTOMETTA-CONTRACT-END
