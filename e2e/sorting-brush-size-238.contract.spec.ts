import { test, expect, type Page } from "@playwright/test";
import { decodePng } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/238-sorting-brush-size.md
const contract = process.env.BRUSH_238 === "1" ? test : test.skip;
const SLUG = "self-sorting-cells";
const DASH = /[\u2013\u2014]/;
// Both engines: the GPU one a desktop opens with, and the CPU kernel behind it.
const ENGINES = [["gpu", "/"], ["cpu", "/?simulationRenderer=cpu"]] as const;

async function open(page: Page, path: string, hash: string) {
  await page.goto("about:blank");
  await page.goto(path + hash);
  const canvas = page.locator(".sim-view__canvas");
  await expect(canvas).toBeVisible();
  await expect(page.locator(".sim-view")).not.toHaveClass(/sim-view--immersive/);
  await expect.poll(() => canvas.getAttribute("data-render-size")).toMatch(/^\d+x\d+$/);
  return canvas;
}
const iterations = (page: Page) =>
  page.evaluate(() => Number((document.querySelector(".controls__iteration")?.textContent ?? "0").replace(/[^0-9]/g, "")) || 0);
async function setBrush(page: Page, value: number) {
  const input = page.locator('input[data-param-key="brushSize"]');
  await expect(input).toHaveCount(1);
  await input.evaluate((el: HTMLInputElement, v) => {
    el.value = String(v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}
// One click on a paused frame in the frozen view: the screen pixels the broken disc changes.
async function brushArea(page: Page, path: string, hash: string, label: string, brush?: number) {
  await open(page, path, hash);
  if (brush !== undefined) await setBrush(page, brush);
  await page.addStyleTag({ content: "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }" });
  await page.locator('select[data-param-key="view"]').evaluate((el: HTMLSelectElement) => { el.value = "frozen"; el.dispatchEvent(new Event("change")); });
  await page.waitForTimeout(400);
  await page.locator(".controls button", { hasText: /^Pause$/ }).first().dispatchEvent("click");
  await page.waitForTimeout(400);
  const canvas = page.locator(".sim-view__canvas");
  const before = decodePng(await canvas.screenshot());
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(400);
  const after = decodePng(await canvas.screenshot());
  let n = 0;
  for (let i = 0; i < after.width * after.height; i += 1) {
    const p = i * 4;
    if (Math.max(Math.abs(after.rgba[p] - before.rgba[p]), Math.abs(after.rgba[p + 1] - before.rgba[p + 1]), Math.abs(after.rgba[p + 2] - before.rgba[p + 2])) > 24) n += 1;
  }
  console.log(`238 brush ${label}: ${n} pixels`);
  return n;
}

contract("238 c1: the kernel declares Brush size as a live Damage setting and ignores it when stepping", async ({ page }) => {
  await page.goto("/");
  const got = await page.evaluate(async () => {
    const { SelfSortingCellsKernel, selfTest } = await import("/src/sims/self-sorting-cells/kernel.ts" as string);
    const k = new SelfSortingCellsKernel();
    const keys = k.paramSchema.map((x: { key: string }) => x.key);
    const p = k.paramSchema.find((x: { key: string }) => x.key === "brushSize");
    const run = (extra: Record<string, number>) => {
      const r = new SelfSortingCellsKernel();
      r.init(90, 12, { algotypes: "all-three", values: "distinct", frozenShare: 0.05, frozenKind: "movable", activationsPerCell: 0.5, view: "value", seed: 4, cellSize: 3, ...extra });
      for (let s = 0; s < 120; s += 1) r.step(1 / 60);
      return Array.from(r.readState());
    };
    // A change of Brush size on a running kernel must not restart it.
    const live = new SelfSortingCellsKernel();
    const params = { algotypes: "bubble", values: "distinct", frozenShare: 0, frozenKind: "movable", activationsPerCell: 0.5, view: "value", seed: 9, cellSize: 3, brushSize: 17 };
    live.init(90, 12, params);
    for (let s = 0; s < 40; s += 1) live.step(1 / 60);
    const mid = Array.from(live.readState());
    live.init(90, 12, { ...params, brushSize: 40 });
    const kept = Array.from(live.readState());
    return { keys, p, same: JSON.stringify(run({})) === JSON.stringify(run({ brushSize: 40 })), kept: JSON.stringify(mid) === JSON.stringify(kept), ok: selfTest() };
  });
  expect(got.p, "descriptor").toBeTruthy();
  const { info, ...rest } = got.p;
  expect(rest).toEqual({ key: "brushSize", label: "Brush size", type: "number", default: 17, min: 4, max: 60, step: 1, live: true, group: "Damage" });
  expect(typeof info === "string" && info.length >= 20 && !DASH.test(info), "info text, no dashes").toBe(true);
  expect(got.keys.indexOf("brushSize"), "directly after frozenKind").toBe(got.keys.indexOf("frozenKind") + 1);
  expect(got.same, "stepping ignores Brush size").toBe(true);
  expect(got.kept, "a Brush size change keeps the run").toBe(true);
  expect(got.ok, "selfTest").toBe(true);
});

for (const [engine, path] of ENGINES) {
  contract(`238 c2 ${engine}: the brush opens a third of its old size on the default view and on the Insertion sort preset`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await open(page, path, `#/${SLUG}`);
    await expect(page.locator('input[data-param-key="brushSize"]')).toHaveValue("17");
    const backend = await page.locator(".sim-view__canvas").getAttribute("data-simulation-renderer");
    expect(backend === "gpu-self-sorting", "the engine under test").toBe(engine === "gpu");
    // A disc of radius 17 CSS pixels covers 908; the old one of radius 52 read about 8100.
    const fine = await brushArea(page, path, `#/${SLUG}`, `${engine} default`);
    const coarse = await brushArea(page, path, `#/${SLUG}?preset=insertion-sort`, `${engine} insertion`);
    for (const [label, n] of [["default", fine], ["insertion", coarse]] as const) {
      expect(n, `${label}: disc area`).toBeGreaterThanOrEqual(600);
      expect(n, `${label}: disc area`).toBeLessThanOrEqual(1400);
    }
    expect(errors, "page errors").toEqual([]);
  });

  contract(`238 c3 ${engine}: the Brush size setting sizes the disc, up to the old size and down to a few cells`, async ({ page }) => {
    // Radius 52 is the size before this card (205 c5 read 8172 and 8008 pixels there).
    const old = await brushArea(page, path, `#/${SLUG}`, `${engine} brush 52`, 52);
    expect(old, "brush 52: disc area").toBeGreaterThanOrEqual(5500);
    expect(old, "brush 52: disc area").toBeLessThanOrEqual(11500);
    // A setting between the named ones: radius 40 covers 5027.
    const mid = await brushArea(page, path, `#/${SLUG}`, `${engine} brush 40`, 40);
    expect(mid, "brush 40: disc area").toBeGreaterThanOrEqual(4000);
    expect(mid, "brush 40: disc area").toBeLessThanOrEqual(6200);
    const small = await brushArea(page, path, `#/${SLUG}`, `${engine} brush 4`, 4);
    expect(small, "brush 4: disc area").toBeGreaterThanOrEqual(9);
    expect(small, "brush 4: disc area").toBeLessThanOrEqual(150);
  });

  contract(`238 c4 ${engine}: changing Brush size keeps the run going`, async ({ page }) => {
    await open(page, path, `#/${SLUG}`);
    await expect.poll(() => iterations(page)).toBeGreaterThan(60);
    const before = await iterations(page);
    await setBrush(page, 40);
    await page.waitForTimeout(600);
    expect(await iterations(page), "the count carries on").toBeGreaterThan(before);
    await expect(page.locator('input[data-param-key="brushSize"]')).toHaveValue("40");
  });
}

contract("238 c5: sims without the setting show no Brush size control", async ({ page }) => {
  for (const slug of ["game-of-life", "gray-scott", "neural-cellular-automaton"]) {
    await open(page, "/", `#/${slug}`);
    await expect(page.locator('input[data-param-key="brushSize"]'), slug).toHaveCount(0);
  }
});
// AUTOMETTA-CONTRACT-END
