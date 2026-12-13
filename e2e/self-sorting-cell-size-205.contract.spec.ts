import { test, expect, type Page } from "@playwright/test";
import { decodePng } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/205-self-sorting-cell-size.md
const contract = process.env.SORTING_205 === "1" ? test : test.skip;
const SLUG = "self-sorting-cells";
const BALANCED_CELLS = 640 * 640;

async function open(page: Page, hash: string) {
  await page.goto("about:blank");
  await page.goto(`/?simulationRenderer=cpu${hash}`);
  const canvas = page.locator(".sim-view__canvas");
  await expect(canvas).toBeVisible();
  await expect(page.locator(".sim-view")).not.toHaveClass(/sim-view--immersive/);
  await expect.poll(() => canvas.getAttribute("data-render-size")).toMatch(/^\d+x\d+$/);
  return canvas;
}
async function grid(page: Page): Promise<[number, number]> {
  const size = await page.locator(".sim-view__canvas").getAttribute("data-render-size");
  const [w, h] = (size ?? "0x0").split("x").map(Number);
  return [w, h];
}
const iterations = (page: Page) =>
  page.evaluate(() => Number((document.querySelector(".controls__iteration")?.textContent ?? "0").replace(/[^0-9]/g, "")) || 0);
async function setCellSize(page: Page, value: number) {
  const input = page.locator('input[data-param-key="cellSize"]');
  await expect(input).toHaveCount(1);
  await input.evaluate((el: HTMLInputElement, v) => {
    el.value = String(v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}
async function expectGrid(page: Page, label: string, wMin: number, wMax: number) {
  await expect.poll(async () => (await grid(page))[0], { message: `${label}: row cells` }).toBeGreaterThanOrEqual(wMin);
  const [w, h] = await grid(page);
  console.log(`205 ${label} grid ${w}x${h}`);
  expect(w, `${label}: row cells`).toBeLessThanOrEqual(wMax);
  const box = (await page.locator(".sim-view__canvas").boundingBox())!;
  expect(Math.abs(h / w - box.height / box.width), `${label}: square cells`).toBeLessThanOrEqual(0.02);
  expect(w * h, `${label}: within the Balanced cell cap`).toBeLessThanOrEqual(BALANCED_CELLS * 1.01);
  return [w, h];
}

contract("205 c1: the kernel declares Cell size, ignores it when stepping, and every preset carries one", async ({ page }) => {
  await page.goto("/");
  const got = await page.evaluate(async (slug) => {
    const { SelfSortingCellsKernel } = await import("/src/sims/self-sorting-cells/kernel.ts" as string);
    const { presetsFor } = await import("/src/app/presets.ts" as string);
    const k = new SelfSortingCellsKernel();
    const p = k.paramSchema.find((x: { key: string }) => x.key === "cellSize");
    const run = (cellSize: number) => {
      const r = new SelfSortingCellsKernel();
      r.init(90, 12, { algotypes: "all-three", values: "distinct", frozenShare: 0.05, frozenKind: "movable", activationsPerCell: 0.5, view: "value", seed: 4, cellSize });
      for (let s = 0; s < 120; s += 1) r.step(1 / 60);
      return Array.from(r.readState());
    };
    const fresh = (cellSize: number) => {
      const r = new SelfSortingCellsKernel();
      r.init(90, 12, { algotypes: "bubble", values: "distinct", frozenShare: 0, frozenKind: "movable", activationsPerCell: 0.5, view: "value", seed: 9, cellSize });
      return r;
    };
    const reused = fresh(3);
    for (let s = 0; s < 60; s += 1) reused.step(1 / 60);
    reused.init(90, 12, { algotypes: "bubble", values: "distinct", frozenShare: 0, frozenKind: "movable", activationsPerCell: 0.5, view: "value", seed: 9, cellSize: 2 });
    return {
      restarts: JSON.stringify(Array.from(reused.readState())) === JSON.stringify(Array.from(fresh(2).readState())),
      param: p && { type: p.type, default: p.default, min: p.min, max: p.max, step: p.step, group: p.group, live: p.live === true, label: p.label, info: p.info },
      same: JSON.stringify(run(3)) === JSON.stringify(run(13)),
      presets: presetsFor(slug).map((x: { id: string; params: Record<string, unknown> }) => [x.id, x.params.cellSize]),
    };
  }, SLUG);
  expect(got.param, "cellSize descriptor").toMatchObject({ type: "number", default: 3, min: 1, max: 16, step: 1, group: "Cells", live: false, label: "Cell size" });
  expect(typeof got.param?.info === "string" && got.param.info.trim().length > 0 && !/[–—]/.test(got.param.info), "info text, no en or em dash").toBe(true);
  expect(got.same, "the kernel's run does not depend on cellSize").toBe(true);
  expect(got.restarts, "a cellSize change on the same grid restarts the kernel's run").toBe(true);
  expect(got.presets).toEqual([
    ["bubble-sort", 3],
    ["insertion-sort", 13],
    ["selection-sort", 3],
    ["mixed-policies", 3],
    ["repeated-values", 13],
    ["broken-pushed-aside", 3],
    ["stuck-routed-around", 3],
  ]);
});

contract("205 c2: the route opens at three points a cell, and the insertion presets at thirteen", async ({ page }) => {
  await open(page, `#/${SLUG}`);
  await expect(page.locator('input[data-param-key="cellSize"]')).toHaveValue("3");
  await expectGrid(page, "default", 470, 490);
  await open(page, `#/${SLUG}?preset=insertion-sort`);
  await expect(page.locator('input[data-param-key="cellSize"]')).toHaveValue("13");
  await expectGrid(page, "insertion-sort", 105, 115);
  await open(page, `#/${SLUG}?preset=repeated-values`);
  await expectGrid(page, "repeated-values", 105, 115);
  await open(page, `#/${SLUG}?preset=selection-sort`);
  await expectGrid(page, "selection-sort", 470, 490);
});

contract("205 c3: changing Cell size re-grids and restarts the run, and the cell cap still holds at one point a cell", async ({ page }) => {
  await open(page, `#/${SLUG}`);
  await expectGrid(page, "default", 470, 490);
  await expect.poll(() => iterations(page)).toBeGreaterThan(60);
  const before = await iterations(page);
  await setCellSize(page, 6);
  await expectGrid(page, "cellSize 6", 235, 245);
  expect(await iterations(page), "the run restarted").toBeLessThan(before);
  await setCellSize(page, 1);
  await expectGrid(page, "cellSize 1", 800, 860);
  await expect.poll(() => iterations(page)).toBeGreaterThan(5);
});

contract("205 c4: a sim without Cell size keeps its own grid", async ({ page }) => {
  await open(page, "#/neural-cellular-automaton");
  await expect(page.locator('input[data-param-key="cellSize"]')).toHaveCount(0);
  expect((await grid(page)).join("x"), "automaton grid unchanged").toBe("115x68");
});
// One click on a paused frame in the frozen view: the broken disc covers about the same screen area at any Cell size.
async function brushArea(page: Page, hash: string, label: string) {
  await open(page, hash);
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
  console.log(`205 brush ${label}: ${n} pixels`);
  return n;
}

contract("205 c5: one brush click breaks about the same screen area at Cell size 3 as at 13", async ({ page }) => {
  const fine = await brushArea(page, `#/${SLUG}`, "cellSize 3");
  const coarse = await brushArea(page, `#/${SLUG}?preset=insertion-sort`, "cellSize 13");
  for (const [label, n] of [["cellSize 3", fine], ["cellSize 13", coarse]] as const) {
    expect(n, `${label}: disc area`).toBeGreaterThanOrEqual(5500);
    expect(n, `${label}: disc area`).toBeLessThanOrEqual(11500);
  }
  expect(fine / coarse, "same area on screen").toBeGreaterThanOrEqual(0.7);
  expect(fine / coarse, "same area on screen").toBeLessThanOrEqual(1.4);
});
// AUTOMETTA-CONTRACT-END
