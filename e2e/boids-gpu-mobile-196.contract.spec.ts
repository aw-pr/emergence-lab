import { test, expect, type Browser, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/196-boids-gpu-tablet-phone.md
const contract = process.env.BOIDS_GPU === "196" ? test : test.skip;
const LOOK = path.resolve("state/uat/196-boids-gpu-tablet-phone/look");
const CANVAS = ".sim-view__canvas";
// public/thumbnails/boids.png on the planning base; this card changes no thumbnail.
const THUMBNAIL_SHA256 = "f905c00274111e290d64ea63b589d438eab295dcbd32fbe1ead222ee5bc23f96";
// Opening defaults at 946357cbc, unchanged since; this card changes none of them.
const DEFAULTS = {
  obstacleLayout: "none", obstacleAmount: 0.5, boidCount: 28000, initialFlocks: 5, visualRadius: 14,
  separationRadius: 27, maxSpeed: 36, alignment: 0.09, cohesion: 0.011, separation: 0.22, pointSize: 4,
};
interface Profile {
  viewport: { width: number; height: number }; deviceScaleFactor: number;
  screen: { width: number; height: number }; hasTouch: boolean; isMobile: boolean;
  tier: string; grid: string; count: number;
}
// The screen is larger than the viewport, as in a browser with its toolbar showing,
// so the standalone page stays out of immersive mode. Grids measured on the planning base.
const PROFILES: Record<"desktop" | "tablet" | "phone", Profile> = {
  desktop: { viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1, screen: { width: 3200, height: 1800 },
    hasTouch: false, isMobile: false, tier: "desktop", grid: "1733x945", count: 28000 },
  tablet: { viewport: { width: 1366, height: 950 }, deviceScaleFactor: 2, screen: { width: 1366, height: 1024 },
    hasTouch: true, isMobile: true, tier: "tablet", grid: "786x521", count: 7000 },
  phone: { viewport: { width: 393, height: 660 }, deviceScaleFactor: 3, screen: { width: 393, height: 852 },
    hasTouch: true, isMobile: true, tier: "phone", grid: "393x574", count: 5000 },
};
const STEPS = 600;
const MIN_TILE_SHARE = 0.5; // share of 32-cell tiles holding a boid: not one clump
const MAX_ONE_TILE = 0.02; // share of the flock inside the fullest tile: not one clump
const MIN_COLOURS = 150; // distinct 15-bit colours in a canvas frame: not blank or flat
const MIN_LIT = 0.12; // share of canvas pixels well off the background: not a sparse or empty field
const MIN_CHANGED = 0.1; // share of sampled pixels that change in a second: the flock moves

type Fault = "none" | "noFloat" | "noEngine";

async function openIn(browser: Browser, name: keyof typeof PROFILES, query = "", fault: Fault = "none") {
  const p = PROFILES[name];
  const context = await browser.newContext({
    viewport: p.viewport, deviceScaleFactor: p.deviceScaleFactor, screen: p.screen, hasTouch: p.hasTouch, isMobile: p.isMobile,
  });
  const page = await context.newPage();
  if (fault === "noFloat") {
    // A device without float render targets: the engine's own capability check must fail.
    await page.addInitScript(() => {
      const original = WebGL2RenderingContext.prototype.getExtension;
      WebGL2RenderingContext.prototype.getExtension = function (this: WebGL2RenderingContext, ext: string) {
        return ext === "EXT_color_buffer_float" ? null : original.call(this, ext as never);
      } as typeof original;
    });
  }
  if (fault === "noEngine") {
    // The engine fails to build: only the Boids step shader declares u_visualRadius, and it no longer compiles.
    await page.addInitScript(() => {
      const original = WebGL2RenderingContext.prototype.shaderSource;
      WebGL2RenderingContext.prototype.shaderSource = function (this: WebGL2RenderingContext, shader: WebGLShader, source: string) {
        return original.call(this, shader, source.includes("u_visualRadius") ? `${source}\nnot glsl;` : source);
      } as typeof original;
    });
  }
  await page.goto("about:blank");
  await page.goto(`/${query}#/boids`);
  await expect(page.locator(CANVAS)).toBeVisible();
  await expect.poll(() => page.locator(CANVAS).getAttribute("data-render-size")).toMatch(/^\d+x\d+$/);
  const tier = await page.evaluate(async () => {
    const { detectDeviceTier } = await import("/src/app/qualityProfiles.ts" as string);
    return detectDeviceTier() as string;
  });
  expect(tier, "the emulated profile is the tier it names").toBe(p.tier);
  return { context, page };
}

const renderer = (page: Page) => page.locator(CANVAS).getAttribute("data-simulation-renderer");
const grid = (page: Page) => page.locator(CANVAS).getAttribute("data-render-size");
const hasEngine = (page: Page) => page.evaluate((s) => "boidsGpu" in (document.querySelector(s) as object), CANVAS);
const countParam = (page: Page) => page.locator('[data-param-key="boidCount"]').inputValue();
const iterations = async (page: Page) =>
  Number(((await page.locator(".controls__iteration").textContent()) ?? "").replace(/[^0-9]/g, ""));

async function flockAfterSteps(page: Page, width: number, height: number) {
  return page.evaluate(({ s, steps, w, h }) => {
    const engine = (document.querySelector(s) as any).boidsGpu;
    engine.hold(true);
    const before = engine.steps as number;
    engine.advance(steps, 1 / 60);
    const after = engine.steps as number;
    const flock = engine.read() as Float32Array;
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
      tileShare: tiles.size / (Math.ceil(w / 32) * Math.ceil(h / 32)),
      oneTile: Math.max(...tiles.values()) / boids,
    };
  }, { s: CANVAS, steps: STEPS, w: width, h: height });
}

// Only the canvas paints from here on, so the About popover, the panel and any chart stay out of
// the pixel checks; a full-page frame is kept first, as the visitor sees the page.
async function canvasOnly(page: Page, fullPageFile?: string) {
  if (fullPageFile) { mkdirSync(LOOK, { recursive: true }); writeFileSync(path.join(LOOK, fullPageFile), await page.screenshot()); }
  await page.addStyleTag({ content: "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }" });
}

async function frame(page: Page, file?: string) {
  const png = await page.locator(CANVAS).screenshot();
  if (file) { mkdirSync(LOOK, { recursive: true }); writeFileSync(path.join(LOOK, file), png); }
  return page.evaluate(async (b64) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const g = canvas.getContext("2d")!;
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
  console.log(`196 ${label}: ${a.colours} colours, ${a.lit.toFixed(3)} lit, ${share.toFixed(3)} changed in 1 s`);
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

async function gpuStepsTheFlock(browser: Browser, name: "tablet" | "phone") {
  const p = PROFILES[name];
  const { context, page } = await openIn(browser, name);
  await expect.poll(() => renderer(page), { message: `${name}: GPU stepping engages` }).toBe("gpu-boids");
  expect(await hasEngine(page)).toBe(true);
  expect(await grid(page), `${name}: grid unchanged`).toBe(p.grid);
  expect(await countParam(page), `${name}: opening count unchanged`).toBe(String(p.count));
  await canvasOnly(page, `${name}-page.png`);
  await lookFrames(page, name);
  const [w, h] = p.grid.split("x").map(Number);
  const f = await flockAfterSteps(page, w, h);
  console.log(`196 ${name} after ${STEPS} steps: ${JSON.stringify(f)}`);
  expect(f.stepped, "the engine advanced exactly the steps asked").toBe(STEPS);
  expect(f.engineCount).toBe(p.count);
  expect(f.boids, "the flock keeps its count").toBe(p.count);
  expect(f.finite, "every boid finite").toBe(p.count);
  expect(f.inside, "every boid inside the torus").toBe(p.count);
  expect(f.over, "no boid over the speed limit").toBe(0);
  expect(f.under, "at most 1% under the speed floor").toBeLessThanOrEqual(Math.floor(p.count * 0.01));
  expect(f.tileShare, "spread over the field, not one clump").toBeGreaterThanOrEqual(MIN_TILE_SHARE);
  expect(f.oneTile, "no single tile holds the flock").toBeLessThanOrEqual(MAX_ONE_TILE);
  await drawsAMovingField(page, `${name} GPU`);
  await context.close();
}

async function cpuKernelSteps(browser: Browser, name: keyof typeof PROFILES, query: string, fault: Fault, label: string) {
  const p = PROFILES[name];
  const { context, page } = await openIn(browser, name, query, fault);
  await page.waitForTimeout(8000);
  expect(await renderer(page), `${label}: not on the GPU engine`).not.toBe("gpu-boids");
  expect(await hasEngine(page), `${label}: no engine handle`).toBe(false);
  expect(await grid(page)).toBe(p.grid);
  expect(await countParam(page)).toBe(String(p.count));
  await canvasOnly(page);
  const before = await iterations(page);
  await drawsAMovingField(page, label, `${label.replace(/[^a-z]+/g, "-")}-08s.png`);
  expect(await iterations(page), `${label}: the CPU kernel advances`).toBeGreaterThan(before);
  await context.close();
}

contract("196 desktop: the opening is unchanged and steps on the GPU", async ({ browser }) => {
  const p = PROFILES.desktop;
  const { context, page } = await openIn(browser, "desktop");
  await expect.poll(() => renderer(page), { message: "desktop GPU stepping" }).toBe("gpu-boids");
  expect(await grid(page)).toBe(p.grid);
  expect(await countParam(page)).toBe(String(p.count));
  expect(await page.evaluate((s) => (document.querySelector(s) as any).boidsGpu.count, CANVAS)).toBe(p.count);
  const defaults = await page.evaluate(async () => {
    const { BoidsKernel } = await import("/src/sims/boids/kernel.ts" as string);
    return Object.fromEntries(new BoidsKernel().paramSchema.map((d: { key: string; default: unknown }) => [d.key, d.default]));
  });
  expect(defaults).toEqual(DEFAULTS);
  const tiers = await page.evaluate(async () => {
    const { tierParamOverridesFor } = await import("/src/app/qualityProfiles.ts" as string);
    return ["desktop", "tablet", "phone"].map((t) => tierParamOverridesFor("boids", t));
  });
  expect(tiers, "tier opening counts unchanged").toEqual([{}, { boidCount: 7000 }, { boidCount: 5000 }]);
  const thumbnail = createHash("sha256").update(readFileSync(path.resolve("public/thumbnails/boids.png"))).digest("hex");
  expect(thumbnail, "the Boids thumbnail is unchanged").toBe(THUMBNAIL_SHA256);
  await canvasOnly(page, "desktop-page.png");
  await lookFrames(page, "desktop");
  await drawsAMovingField(page, "desktop GPU");
  await context.close();
});

contract("196 tablet: the GPU engine steps the unchanged opening", async ({ browser }) => {
  await gpuStepsTheFlock(browser, "tablet");
});

contract("196 phone: the GPU engine steps the unchanged opening", async ({ browser }) => {
  await gpuStepsTheFlock(browser, "phone");
});

contract("196 tablet with ?simulationRenderer=cpu: the CPU kernel steps", async ({ browser }) => {
  await cpuKernelSteps(browser, "tablet", "?simulationRenderer=cpu", "none", "tablet cpu switch");
});

contract("196 tablet without float render targets: the CPU kernel steps", async ({ browser }) => {
  await cpuKernelSteps(browser, "tablet", "", "noFloat", "tablet no float targets");
});

contract("196 phone with ?simulationRenderer=cpu: the CPU kernel steps", async ({ browser }) => {
  await cpuKernelSteps(browser, "phone", "?simulationRenderer=cpu", "none", "phone cpu switch");
});

contract("196 tablet whose GPU engine fails to build: the CPU kernel steps", async ({ browser }) => {
  await cpuKernelSteps(browser, "tablet", "", "noEngine", "tablet engine fails");
});

contract("196 desktop with ?simulationRenderer=cpu: the CPU reference for the desktop frames", async ({ browser }) => {
  await cpuKernelSteps(browser, "desktop", "?simulationRenderer=cpu", "none", "desktop cpu switch");
});
// AUTOMETTA-CONTRACT-END
