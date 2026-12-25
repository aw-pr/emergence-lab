import { test, expect, type Browser, type Page } from "@playwright/test";
import { openControls } from "./harness/controls.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/224-mandelbrot-opens-cascade.md
const run = process.env.OPENS_224 === "1" ? test : test.skip;
const SLUG = "logistic-mandelbrot";
const KEY = "el:values:" + SLUG;
const DEFAULT = "__default__";
// The Cascade preset as this card leaves it: the base's values with colourMode changed from
// "mono" to "inside-out". The preset also sets
// plottedIterations 1 and cascadeReveal true, which the running reveal then moves: it counts
// plottedIterations up to sampleCount and switches cascadeReveal off, so those two are read
// through revealEnds and never as fixed values.
const CASCADE = {
  warmupIterations: 1500, sampleCount: 48, cascadeDuration: 18, realAxisSweep: true,
  sweepSpeed: 0.12, realSliceOnly: false, exposure: 1.35, pointDensity: 1, colourMode: "inside-out",
};
// The same keys under today's Kernel default on a desktop, whose reveal ends at 8.
const KERNEL = {
  warmupIterations: 1500, sampleCount: 8, cascadeDuration: 16.5, realAxisSweep: false,
  sweepSpeed: 0.1, realSliceOnly: false, exposure: 1.3, pointDensity: 1, colourMode: "inside-out",
};
// With the reveal switched off in the saved settings, nothing moves.
const STILL = { plottedIterations: 96, cascadeReveal: false };
const FULL_OBJECT = {
  warmupIterations: 1500, sampleCount: 48, plottedIterations: 48, cascadeReveal: false,
  realAxisSweep: false, realSliceOnly: false, exposure: 1.35, pointDensity: 1, colourMode: "period",
};
type Values = Record<string, number | boolean | string>;

async function fresh(browser: Browser, tablet = false, stored?: Values | string): Promise<{ page: Page; errors: string[] }> {
  const context = await browser.newContext({
    viewport: tablet ? { width: 1366, height: 1024 } : { width: 1440, height: 900 },
    deviceScaleFactor: 2, hasTouch: tablet, isMobile: tablet,
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  if (stored) {
    await page.goto("/");
    const raw = typeof stored === "string" ? stored : JSON.stringify(stored);
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [KEY, raw] as const);
  }
  return { page, errors };
}
async function open(page: Page, hash = "#/" + SLUG): Promise<void> {
  await page.goto("about:blank");
  await page.goto("/" + hash);
  await expect(page.getByLabel("Kernel preset")).toHaveCount(1, { timeout: 60_000 });
}
async function built(page: Page): Promise<void> {
  const canvas = page.locator(".sim-view__canvas");
  await expect(canvas).toHaveAttribute("data-orbit3d-build", "complete", { timeout: 150_000 });
  await expect(canvas).toHaveAttribute("data-orbit3d-geometry", "hybrid");
}
async function params(page: Page): Promise<Values> {
  const pairs = await page.locator("[data-param-key]").evaluateAll((nodes) => nodes.map((node) => {
    const el = node as HTMLInputElement | HTMLSelectElement;
    const value = el instanceof HTMLInputElement && el.type === "checkbox" ? el.checked
      : el instanceof HTMLSelectElement ? el.value : Number(el.value);
    return [el.dataset.paramKey as string, value] as const;
  }));
  expect(pairs.length, "parameter controls").toBeGreaterThan(3);
  return Object.fromEntries(pairs);
}
async function holds(page: Page, expected: Values, label: string): Promise<void> {
  await expect.poll(async () => {
    const now = await params(page);
    return Object.fromEntries(Object.keys(expected).map((key) => [key, now[key]]));
  }, { message: label }).toEqual(expected);
}
// The reveal is the renderer's own work: it finishes on the sample count of the settings in force.
async function revealEnds(page: Page, sampleCount: number): Promise<void> {
  const seen: number[] = [];
  await expect.poll(async () => {
    const now = await params(page);
    seen.push(Number(now.plottedIterations));
    return [now.plottedIterations, now.cascadeReveal];
  }, { message: "the reveal ends on " + sampleCount, timeout: 120_000 }).toEqual([sampleCount, false]);
  expect(Math.max(...seen), "the reveal never passes the sample count").toBeLessThanOrEqual(sampleCount);
}
const saved = (page: Page) => page.evaluate((key) => localStorage.getItem(key), KEY);
// The sweep marker's real coordinate, read twice: the renderer, not the panel, says whether it travels.
async function markerTravel(page: Page): Promise<number> {
  const canvas = page.locator(".sim-view__canvas");
  const read = async () => Number(await canvas.getAttribute("data-orbit3d-marker-re"));
  const first = await read();
  expect(Number.isFinite(first), "marker coordinate").toBe(true);
  let travel = 0;
  for (let i = 0; i < 12 && travel < 0.01; i++) {
    await page.waitForTimeout(250);
    travel = Math.max(travel, Math.abs((await read()) - first));
  }
  return travel;
}

for (const tablet of [false, true]) {
  run("C1 " + (tablet ? "tablet" : "desktop") + ": a visitor with nothing saved opens on Cascade", async ({ browser }) => {
    const { page, errors } = await fresh(browser, tablet);
    await open(page);
    await expect(page.getByLabel("Kernel preset")).toHaveValue("cascade");
    await holds(page, CASCADE, "Cascade values");
    await built(page);
    await expect(page.locator(".sim-view__canvas")).toHaveAttribute("data-orbit3d-sampler", "gpu-sampled");
    expect(await markerTravel(page), "the sweep runs in the renderer").toBeGreaterThan(0.01);
    await revealEnds(page, 48);
    await holds(page, CASCADE, "Cascade values once the reveal has ended");
    if (tablet) await holds(page, { tailRefinement: 0, edgeGlow: 1 }, "tablet tier settings kept");
    expect(await saved(page), "opening and the reveal save nothing").toBeNull();
    expect(errors).toEqual([]);
    await page.context().close();
  });
}

run("C2: Reset returns to Cascade and a reload agrees", async ({ browser }) => {
  const { page, errors } = await fresh(browser, false, { __format: 2, exposure: 2, colourMode: "period", cascadeReveal: false });
  await open(page);
  await expect(page.getByLabel("Kernel preset")).toHaveValue(DEFAULT);
  await holds(page, { ...KERNEL, ...STILL, exposure: 2, colourMode: "period" }, "saved settings over the Kernel default");
  await openControls(page);
  await page.getByRole("button", { name: "Reset to defaults" }).dispatchEvent("click");
  await expect(page.getByLabel("Kernel preset")).toHaveValue("cascade");
  await holds(page, CASCADE, "Cascade after Reset");
  expect(await saved(page), "Reset clears the saved settings").toBeNull();
  await open(page);
  await expect(page.getByLabel("Kernel preset")).toHaveValue("cascade");
  await holds(page, CASCADE, "Cascade after Reset and reload");
  expect(errors).toEqual([]);
  await page.context().close();
});

run("C3: Kernel default still gives today's settings and survives a reload", async ({ browser }) => {
  const { page, errors } = await fresh(browser);
  await open(page);
  await expect(page.getByLabel("Kernel preset")).toHaveValue("cascade");
  await openControls(page);
  await page.getByLabel("Kernel preset").selectOption(DEFAULT);
  await holds(page, KERNEL, "Kernel default from the menu");
  expect(await saved(page), "the choice is saved").not.toBeNull();
  await open(page);
  await expect(page.getByLabel("Kernel preset")).toHaveValue(DEFAULT);
  await holds(page, KERNEL, "Kernel default after reload");
  await built(page);
  expect(await markerTravel(page), "no sweep under the Kernel default").toBe(0);
  await revealEnds(page, 8);
  expect(errors).toEqual([]);
  await page.context().close();
});

run("C4: a change made on Cascade survives a reload with the rest of Cascade", async ({ browser }) => {
  const { page, errors } = await fresh(browser);
  await open(page);
  await holds(page, CASCADE, "Cascade values");
  await openControls(page);
  await page.locator('[data-param-key="realSliceOnly"]').check();
  await holds(page, { ...CASCADE, realSliceOnly: true }, "the change");
  await open(page);
  await holds(page, { ...CASCADE, realSliceOnly: true }, "Cascade with the change after reload");
  expect(errors).toEqual([]);
  await page.context().close();
});

for (const [name, stored, expected, reveal] of [
  ["the hybrid contracts' saved settings", { __format: 2, autoRotate: false, continuousSpin: false, cascadeReveal: false, realAxisSweep: false, cycleSpeed: 0, geometryMode: "hybrid" },
    { ...KERNEL, ...STILL, autoRotate: false, continuousSpin: false, cycleSpeed: 0, geometryMode: "hybrid" }, 0],
  ["saved settings that match the Kernel default", { __format: 2 }, KERNEL, 8],
] as const) {
  run("C5: " + name + " open as they do today", async ({ browser }) => {
    const { page, errors } = await fresh(browser, false, stored);
    await open(page);
    await expect(page.getByLabel("Kernel preset")).toHaveValue(DEFAULT);
    await holds(page, expected, name);
    if (reveal) { await built(page); await revealEnds(page, reveal); }
    expect(JSON.parse((await saved(page)) as string), "saved settings untouched by opening").toEqual(stored);
    expect(errors).toEqual([]);
    await page.context().close();
  });
}

run("C5: a saved item the app cannot read counts as nothing saved", async ({ browser }) => {
  const { page, errors } = await fresh(browser, false, "{not json");
  await open(page);
  await expect(page.getByLabel("Kernel preset")).toHaveValue("cascade");
  await holds(page, CASCADE, "Cascade over an unreadable item");
  expect(errors).toEqual([]);
  await page.context().close();
});

run("C6: a preset link opens its own preset, not Cascade, and resets as today", async ({ browser }) => {
  const { page, errors } = await fresh(browser);
  await open(page, "#/" + SLUG + "?preset=full-object");
  await expect(page.getByLabel("Kernel preset")).toHaveValue(DEFAULT);
  await holds(page, FULL_OBJECT, "The full object");
  expect(await saved(page)).toBeNull();
  await openControls(page);
  await page.getByRole("button", { name: "Reset to defaults" }).dispatchEvent("click");
  await expect(page.getByLabel("Kernel preset")).toHaveValue(DEFAULT);
  await holds(page, KERNEL, "a preset link's Reset still gives the Kernel default");
  expect(await saved(page), "a preset link's Reset saves nothing").toBeNull();
  expect(errors).toEqual([]);
  await page.context().close();
});

for (const slug of ["mandelbrot", "gray-scott"]) {
  run("C7: " + slug + " still opens and resets on Kernel default", async ({ browser }) => {
    const { page, errors } = await fresh(browser);
    await open(page, "#/" + slug);
    const select = page.getByLabel("Kernel preset");
    await expect(select).toHaveValue(DEFAULT);
    const opened = await params(page);
    await openControls(page);
    const other = await select.evaluate((el) => Array.from((el as HTMLSelectElement).options).map((o) => o.value).find((v) => v !== "__default__"));
    expect(other, "a preset to move to").toBeTruthy();
    await select.selectOption(other as string);
    await page.getByRole("button", { name: "Reset to defaults" }).dispatchEvent("click");
    await expect(select).toHaveValue(DEFAULT);
    await expect.poll(() => params(page)).toEqual(opened);
    expect(errors).toEqual([]);
    await page.context().close();
  });
}

run("C8: the site embed opens on Cascade too", async ({ browser }) => {
  const { page, errors } = await fresh(browser);
  await page.route("**/opens-embed-test", (route) => route.fulfill({ contentType: "text/html",
    body: '<!doctype html><html><body><h1>Host site</h1><div id="embed"></div></body></html>' }));
  await page.goto("/opens-embed-test#/" + SLUG);
  await page.evaluate(async () => {
    const { defineLabElement } = await import("/src/app/element.ts" as string);
    defineLabElement();
    document.getElementById("embed")!.append(document.createElement("emergence-lab-sim"));
  });
  await expect(page.getByLabel("Kernel preset")).toHaveCount(1, { timeout: 60_000 });
  await expect(page.getByLabel("Kernel preset")).toHaveValue("cascade");
  await holds(page, CASCADE, "Cascade in the embed");
  expect(await saved(page)).toBeNull();
  expect(errors).toEqual([]);
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.context().close();
});
// AUTOMETTA-CONTRACT-END
