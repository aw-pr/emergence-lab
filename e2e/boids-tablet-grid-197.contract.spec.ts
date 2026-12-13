import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/197-boids-tablet-desktop-grid.md
const contract = process.env.BOIDS_TABLET === "197" ? test : test.skip;
const LOOK = path.resolve("state/uat/197-boids-tablet-desktop-grid/look");
const CANVAS = ".sim-view__canvas";
// The thumbnail and opening defaults on the planning base; this card changes neither.
const THUMBNAIL_SHA256 = "f905c00274111e290d64ea63b589d438eab295dcbd32fbe1ead222ee5bc23f96";
const DEFAULTS = {
  obstacleLayout: "none", obstacleAmount: 0.5, boidCount: 28000, initialFlocks: 5, visualRadius: 14,
  separationRadius: 27, maxSpeed: 36, alignment: 0.09, cohesion: 0.011, separation: 0.22, pointSize: 4,
};
const touch = (w: number, h: number, dpr: number, screenH: number, tier: string) => ({
  viewport: { width: w, height: h }, deviceScaleFactor: dpr, screen: { width: w, height: screenH }, hasTouch: true, isMobile: true, tier,
});
// A screen taller than the viewport (a browser toolbar) keeps the page out of immersive mode.
const PROFILES = {
  desktop: { viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1, screen: { width: 3200, height: 1800 },
    hasTouch: false, isMobile: false, tier: "desktop" },
  tablet: touch(1366, 950, 2, 1024, "tablet"), ipad11: touch(834, 1110, 2, 1194, "tablet"), phone: touch(393, 660, 3, 852, "phone"),
};
// Decided on the card: tablet GPU path Ultra and 21000, CPU path Balanced and 7000.
const OPENINGS = {
  desktop: { grid: "1733x945", count: 28000 }, tablet: { grid: "1366x906", count: 21000 },
  ipad11: { grid: "834x1066", count: 21000 }, phone: { grid: "393x574", count: 5000 },
  tabletCpu: { grid: "786x521", count: 7000 },
};
const STEPS = 600;
const MIN_TILE_SHARE = 0.5; // 32-cell tiles holding a boid: not one clump
const MAX_ONE_TILE = 0.02; // flock share in the fullest tile: not one clump
const MIN_COLOURS = 150; // distinct 15-bit colours: not blank or flat
const MIN_LIT = 0.12; // pixels well off the background: not sparse or empty
const MIN_CHANGED = 0.1; // sampled pixels changing in a second: the flock moves

type Fault = "none" | "noFloat" | "noEngine";

async function newContext(browser: Browser, name: keyof typeof PROFILES, fault: Fault = "none") {
  const p = PROFILES[name];
  const context = await browser.newContext({
    viewport: p.viewport, deviceScaleFactor: p.deviceScaleFactor, screen: p.screen, hasTouch: p.hasTouch, isMobile: p.isMobile,
  });
  // noFloat: no float render targets, so the engine's own capability check fails.
  // noEngine: only the Boids step shader declares u_visualRadius; it stops compiling.
  if (fault !== "none") await context.addInitScript((f) => {
    const proto = WebGL2RenderingContext.prototype as any;
    const { getExtension, shaderSource } = proto;
    if (f === "noFloat") proto.getExtension = function (this: unknown, e: string) { return e === "EXT_color_buffer_float" ? null : getExtension.call(this, e); };
    if (f === "noEngine") proto.shaderSource = function (this: unknown, sh: unknown, src: string) { return shaderSource.call(this, sh, src.includes("u_visualRadius") ? `${src}\nnot glsl;` : src); };
  }, fault);
  return context;
}

async function open(context: BrowserContext, name: keyof typeof PROFILES, query = "") {
  const page = context.pages()[0] ?? await context.newPage();
  await page.goto("about:blank");
  await page.goto(`/${query}#/boids`);
  await expect(page.locator(CANVAS)).toBeVisible();
  await expect.poll(() => grid(page)).toMatch(/^\d+x\d+$/);
  const tier = await page.evaluate(async () => (await import("/src/app/qualityProfiles.ts" as string)).detectDeviceTier() as string);
  expect(tier, "the emulated profile is the tier it names").toBe(PROFILES[name].tier);
  return page;
}

const renderer = (page: Page) => page.locator(CANVAS).getAttribute("data-simulation-renderer");
const grid = (page: Page) => page.locator(CANVAS).getAttribute("data-render-size");
const hasEngine = (page: Page) => page.evaluate((s) => "boidsGpu" in (document.querySelector(s) as object), CANVAS);
const param = (page: Page, key: string) => page.locator(`[data-param-key="${key}"]`).inputValue();
const iterations = async (page: Page) =>
  Number(((await page.locator(".controls__iteration").textContent()) ?? "").replace(/[^0-9]/g, ""));
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("el:values:boids") ?? "{}") as Record<string, unknown>);
async function setParam(page: Page, key: string, value: number) {
  await page.locator(`[data-param-key="${key}"]`).evaluate((input: HTMLInputElement, v) => {
    input.value = String(v); input.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}

async function flockAfterSteps(page: Page, width: number, height: number) {
  return page.evaluate(({ s, steps, w, h }) => {
    const engine = (document.querySelector(s) as any).boidsGpu;
    engine.hold(true);
    const before: number = engine.steps; engine.advance(steps, 1 / 60); const after: number = engine.steps;
    const flock: Float32Array = engine.read();
    engine.hold(false);
    let finite = 0, inside = 0, over = 0, under = 0;
    const tiles = new Map<string, number>();
    for (let i = 0; i + 3 < flock.length; i += 4) {
      const [x, y, vx, vy] = [flock[i], flock[i + 1], flock[i + 2], flock[i + 3]];
      if ([x, y, vx, vy].every(Number.isFinite)) finite += 1;
      if (x >= 0 && x < w && y >= 0 && y < h) inside += 1;
      const speed = Math.hypot(vx, vy);
      if (speed > 36 * 1.01) over += 1;
      if (speed < 36 * 0.7 * 0.99) under += 1;
      const key = `${Math.floor(x / 32)},${Math.floor(y / 32)}`;
      tiles.set(key, (tiles.get(key) ?? 0) + 1);
    }
    const boids = flock.length / 4;
    return {
      stepped: after - before, boids, finite, inside, over, under, engineCount: engine.count as number,
      tileShare: tiles.size / (Math.ceil(w / 32) * Math.ceil(h / 32)), oneTile: Math.max(...tiles.values()) / boids,
    };
  }, { s: CANVAS, steps: STEPS, w: width, h: height });
}

const save = (file: string, png: Uint8Array) => { mkdirSync(LOOK, { recursive: true }); writeFileSync(path.join(LOOK, file), png); };
// Pixel checks see only the canvas (no popover, panel or chart); a full-page frame comes first.
async function canvasOnly(page: Page, fullPageFile?: string) {
  if (fullPageFile) save(fullPageFile, await page.screenshot());
  await page.addStyleTag({ content: "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }" });
}

async function frame(page: Page, file?: string) {
  const png = await page.locator(CANVAS).screenshot();
  if (file) save(file, png);
  return page.evaluate(async (b64) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const g = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
    g.drawImage(bitmap, 0, 0);
    const d = g.getImageData(0, 0, bitmap.width, bitmap.height).data;
    const colours = new Set<number>();
    let lit = 0;
    const sample: number[] = [];
    for (let i = 0; i < d.length; i += 4) {
      colours.add(((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3));
      if (Math.abs(d[i] - 5) + Math.abs(d[i + 1] - 8) + Math.abs(d[i + 2] - 18) > 60) lit += 1;
      if ((i >> 2) % 7 === 0) sample.push(d[i] + d[i + 1] + d[i + 2]);
    }
    return { colours: colours.size, lit: lit / (d.length / 4), sample };
  }, png.toString("base64"));
}

async function drawsAMovingField(page: Page, label: string, file?: string) {
  const a = await frame(page, file);
  await page.waitForTimeout(1000);
  const b = await frame(page);
  let changed = 0;
  for (let i = 0; i < a.sample.length; i += 1) if (Math.abs(a.sample[i] - b.sample[i]) > 30) changed += 1;
  const share = changed / a.sample.length;
  console.log(`197 ${label}: ${a.colours} colours, ${a.lit.toFixed(3)} lit, ${share.toFixed(3)} changed in 1 s`);
  expect(a.colours, `${label}: not a blank or flat canvas`).toBeGreaterThanOrEqual(MIN_COLOURS);
  expect(a.lit, `${label}: not a sparse or empty field`).toBeGreaterThanOrEqual(MIN_LIT);
  expect(share, `${label}: the flock moves`).toBeGreaterThanOrEqual(MIN_CHANGED);
}

async function lookFrames(page: Page, name: string) {
  const start = Date.now();
  for (const at of [2, 8, 20]) {
    await page.waitForTimeout(Math.max(0, at * 1000 - (Date.now() - start)));
    await frame(page, `${name}-${String(at).padStart(2, "0")}s.png`);
  }
}

async function opensOnTheGpu(browser: Browser, name: "desktop" | "tablet" | "ipad11" | "phone") {
  const { grid: expectedGrid, count } = OPENINGS[name];
  const context = await newContext(browser, name);
  const page = await open(context, name);
  await expect.poll(() => renderer(page), { message: `${name}: GPU stepping engages` }).toBe("gpu-boids");
  expect(await hasEngine(page)).toBe(true);
  expect(await grid(page), `${name}: opening grid`).toBe(expectedGrid);
  expect(await param(page, "boidCount"), `${name}: opening count`).toBe(String(count));
  expect(await param(page, "pointSize"), `${name}: glyph size unchanged`).toBe("4");
  await canvasOnly(page, `${name}-page.png`);
  await lookFrames(page, name);
  const [w, h] = expectedGrid.split("x").map(Number);
  const f = await flockAfterSteps(page, w, h);
  console.log(`197 ${name} after ${STEPS} steps: ${JSON.stringify(f)}`);
  expect(f.stepped, "the engine advanced exactly the steps asked").toBe(STEPS);
  expect(f.engineCount).toBe(count);
  expect(f.boids, "the flock keeps its count").toBe(count);
  expect(f.finite, "every boid finite").toBe(count);
  expect(f.inside, "every boid inside the torus").toBe(count);
  expect(f.over, "no boid over the speed limit").toBe(0);
  expect(f.under, "at most 1% under the speed floor").toBeLessThanOrEqual(Math.floor(count * 0.01));
  expect(f.tileShare, "spread over the field, not one clump").toBeGreaterThanOrEqual(MIN_TILE_SHARE);
  expect(f.oneTile, "no single tile holds the flock").toBeLessThanOrEqual(MAX_ONE_TILE);
  await drawsAMovingField(page, `${name} GPU`);
  return { context, page };
}

async function onTheCpu(browser: Browser, name: "tablet" | "desktop", query: string, fault: Fault, label: string) {
  const opening = name === "tablet" ? OPENINGS.tabletCpu : OPENINGS.desktop;
  const context = await newContext(browser, name, fault);
  const page = await open(context, name, query);
  await page.waitForTimeout(8000);
  expect(await renderer(page), `${label}: not on the GPU engine`).not.toBe("gpu-boids");
  expect(await hasEngine(page), `${label}: no engine handle`).toBe(false);
  expect(await grid(page), `${label}: the CPU path's grid`).toBe(opening.grid);
  expect(await param(page, "boidCount"), `${label}: the CPU path's count`).toBe(String(opening.count));
  await canvasOnly(page);
  const before = await iterations(page);
  await drawsAMovingField(page, label, `${label.replace(/[^a-z0-9]+/g, "-")}-08s.png`);
  expect(await iterations(page), `${label}: the CPU kernel advances`).toBeGreaterThan(before);
  await context.close();
}

contract("197 desktop: the opening is unchanged and steps on the GPU", async ({ browser }) => {
  const { context, page } = await opensOnTheGpu(browser, "desktop");
  const defaults = await page.evaluate(async () => {
    const { BoidsKernel } = await import("/src/sims/boids/kernel.ts" as string);
    return Object.fromEntries(new BoidsKernel().paramSchema.map((d: { key: string; default: unknown }) => [d.key, d.default]));
  });
  expect(defaults).toEqual(DEFAULTS);
  const profiles = await page.evaluate(async () => {
    const q = await import("/src/app/qualityProfiles.ts" as string);
    return ["desktop", "tablet", "phone"].map((t) => {
      const p = q.qualityProfileFor("boids", "particle", t);
      return { tier: t, preset: p.defaultPreset, fallback: p.cpuFallbackPreset ?? null, params: q.tierParamOverridesFor("boids", t) };
    });
  });
  expect(profiles).toEqual([
    { tier: "desktop", preset: "ultra", fallback: null, params: {} },
    { tier: "tablet", preset: "ultra", fallback: "balanced", params: { boidCount: 21000 } },
    { tier: "phone", preset: "balanced", fallback: null, params: { boidCount: 5000 } },
  ]);
  const thumbnail = createHash("sha256").update(readFileSync(path.resolve("public/thumbnails/boids.png"))).digest("hex");
  expect(thumbnail, "the Boids thumbnail is unchanged").toBe(THUMBNAIL_SHA256);
  await context.close();
});

const GPU_CASES = [["tablet", "tablet landscape: the desktop's grid and density"],
  ["ipad11", "11-inch tablet portrait: the desktop's grid and density"], ["phone", "phone: the opening is unchanged"]] as const;
for (const [name, title] of GPU_CASES) {
  contract(`197 ${title}, on the GPU`, async ({ browser }) => {
    const { context } = await opensOnTheGpu(browser, name);
    await context.close();
  });
}

const CPU_CASES = [["tablet", "?simulationRenderer=cpu", "none", "tablet cpu switch"],
  ["tablet", "", "noFloat", "tablet no float targets"], ["tablet", "", "noEngine", "tablet engine fails"],
  ["desktop", "?simulationRenderer=cpu", "none", "desktop cpu switch"]] as const;
for (const [name, query, fault, label] of CPU_CASES) {
  contract(`197 ${label}: the CPU kernel steps the CPU path's opening`, async ({ browser }) => {
    await onTheCpu(browser, name, query, fault, label);
  });
}

contract("197 tablet: the CPU opening is never stored; a saved count wins on both paths", async ({ browser }) => {
  const context = await newContext(browser, "tablet");
  let page = await open(context, "tablet", "?simulationRenderer=cpu");
  expect(await param(page, "boidCount")).toBe(String(OPENINGS.tabletCpu.count));
  await setParam(page, "pointSize", 6);
  await expect.poll(() => param(page, "pointSize")).toBe("6");
  const afterCpuChange = await stored(page);
  expect(afterCpuChange.pointSize, "the user's change is in storage").toBe(6);
  expect("boidCount" in afterCpuChange, "the CPU path's count is not in storage").toBe(false);
  page = await open(context, "tablet");
  await expect.poll(() => renderer(page), { message: "GPU after the CPU visit" }).toBe("gpu-boids");
  expect(await param(page, "pointSize"), "the user's change was saved").toBe("6");
  expect(await param(page, "boidCount"), "the CPU path's count was not saved as a choice").toBe(String(OPENINGS.tablet.count));
  expect(await grid(page)).toBe(OPENINGS.tablet.grid);
  await setParam(page, "boidCount", 12000);
  await expect.poll(() => param(page, "boidCount")).toBe("12000");
  expect((await stored(page)).boidCount, "a chosen count is in storage").toBe(12000);
  page = await open(context, "tablet", "?simulationRenderer=cpu");
  expect(await param(page, "boidCount"), "a saved count wins over the CPU opening").toBe("12000");
  expect(await grid(page)).toBe(OPENINGS.tabletCpu.grid);
  page = await open(context, "tablet");
  expect(await param(page, "boidCount"), "a saved count wins on the GPU path").toBe("12000");
  await expect.poll(() => renderer(page)).toBe("gpu-boids");
  page = await open(context, "tablet", "?simulationRenderer=cpu");
  await page.getByRole("button", { name: "Show controls", exact: true }).tap();
  await page.getByRole("button", { name: "Reset to defaults", exact: true }).tap();
  await expect.poll(() => param(page, "boidCount"), { message: "Reset to defaults: the CPU opening" }).toBe(String(OPENINGS.tabletCpu.count));
  expect(await grid(page)).toBe(OPENINGS.tabletCpu.grid);
  expect("boidCount" in (await stored(page)), "Reset to defaults leaves no stored count").toBe(false);
  page = await open(context, "tablet");
  expect(await param(page, "boidCount"), "the GPU path's opening is back").toBe(String(OPENINGS.tablet.count));
  await context.close();
});
// AUTOMETTA-CONTRACT-END
