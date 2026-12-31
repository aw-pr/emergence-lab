import { test, expect, type Page } from "@playwright/test";
import { decodePng } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/237-sim-loading-spinner.md
const contract = process.env.SPINNER_237 === "1" ? test : test.skip;
const SLUGS = [
  "gray-scott", "abelian-sandpile", "ising-model", "kuramoto-oscillators", "game-of-life",
  "belousov-zhabotinsky", "physarum", "boids", "particle-life", "lorenz-attractor",
  "clifford-dejong", "diffusion-limited-aggregation", "elementary-cellular-automata", "brians-brain",
  "mandelbrot", "julia-set", "burning-ship", "logistic-mandelbrot", "cyclic-ca",
  "lenia", "naming-game", "network-merging", "self-sorting-cells", "neural-cellular-automaton",
  "weights-as-tissue",
];
const SPINNER = ".sim-view__build-spinner";
const KERNEL = /\/src\/sims\/[a-z0-9-]+\/kernel\.ts/;
const HIDE = SPINNER + "{visibility:hidden!important}";

// The spinner as the screen shows it: the pixels inside its box that change when it alone is
// hidden. Computed style is not trusted for "shown".
async function spinnerPixels(page: Page): Promise<number> {
  const box = await page.locator(SPINNER).boundingBox();
  if (!box) return 0;
  const clip = { x: Math.floor(box.x) - 4, y: Math.floor(box.y) - 4, width: Math.ceil(box.width) + 8, height: Math.ceil(box.height) + 8 };
  const shown = decodePng(await page.screenshot({ clip }));
  const tag = await page.addStyleTag({ content: HIDE });
  const hidden = decodePng(await page.screenshot({ clip }));
  await tag.evaluate((node) => node.remove());
  let n = 0;
  for (let i = 0; i < shown.rgba.length; i += 4) {
    const d = Math.abs(shown.rgba[i] - hidden.rgba[i]) + Math.abs(shown.rgba[i + 1] - hidden.rgba[i + 1]) +
      Math.abs(shown.rgba[i + 2] - hidden.rgba[i + 2]);
    if (d >= 60) n += 1;
  }
  return n;
}

const gone = (page: Page) => page.evaluate((selector) => {
  const spinner = document.querySelector(selector);
  if (!spinner) return true;
  const style = getComputedStyle(spinner);
  return style.visibility === "hidden" || Number(style.opacity) === 0;
}, SPINNER);

const asked = (page: Page) => page.evaluate((selector) => {
  const spinner = document.querySelector(selector);
  if (!spinner) return false;
  const style = getComputedStyle(spinner);
  const box = spinner.getBoundingClientRect();
  // A ring that does not turn is not a spinner.
  const turning = style.animationName !== "none" && parseFloat(style.animationDuration) > 0;
  return style.visibility === "visible" && Number(style.opacity) >= 0.5 && box.width >= 20 && box.height >= 20 && turning;
}, SPINNER);

// Holds the sim's kernel module, as a slow connection does, until release() is called.
async function hold(page: Page): Promise<() => void> {
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route(KERNEL, async (route) => { await held; await route.continue(); });
  return release;
}

async function fresh(page: Page, slug: string) {
  await page.goto("about:blank");
  // A held module keeps Safari's engine from reaching "load".
  await page.goto("/#/" + slug, { waitUntil: "commit" });
  await page.waitForSelector(".sim-view__canvas", { state: "attached" });
}

contract("237 c0: the list is every sim the lab registers", async ({ page }) => {
  await page.goto("/");
  const slugs = await page.evaluate(async () => {
    const registry = await import(/* @vite-ignore */ "/src/app/registry.ts" as string);
    return registry.REGISTRY.map((entry: { slug: string }) => entry.slug);
  });
  expect([...slugs].sort()).toEqual([...SLUGS].sort());
});

for (const slug of SLUGS) {
  contract(`237 c1: ${slug} shows the spinner while its kernel is on the way, and drops it once the picture is drawn`, async ({ page, browserName }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const release = await hold(page);
    await fresh(page, slug);
    // Playwright cannot take a WebKit screenshot while a module request is held, so there the
    // page's own account stands in for the pixels.
    if (browserName === "chromium") {
      await expect.poll(() => spinnerPixels(page), { message: "spinner on screen while the kernel is held", timeout: 5_000 })
        .toBeGreaterThanOrEqual(150);
    }
    await expect.poll(() => asked(page), { message: "spinner asked for and turning while the kernel is held", timeout: 5_000 }).toBe(true);
    release();
    await expect.poll(() => gone(page), { message: "spinner gone after the first frame", timeout: 30_000 }).toBe(true);
    // The picture is there by the time the spinner has gone, and the spinner stays gone.
    const frame = decodePng(await page.locator(".sim-view__canvas").screenshot());
    await page.waitForTimeout(500);
    expect(await gone(page), "spinner stays gone").toBe(true);
    const colours = new Set<number>();
    for (let i = 0; i < frame.rgba.length; i += 4) colours.add((frame.rgba[i] << 16) | (frame.rgba[i + 1] << 8) | frame.rgba[i + 2]);
    expect(colours.size, "the canvas shows a picture").toBeGreaterThanOrEqual(2);
    expect(errors, "page errors").toEqual([]);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  contract(`237 c2: ${slug} has presented the spinner before its renderer starts to build`, async ({ page }) => {
    await page.addInitScript((selector) => {
      const w = window as any;
      const log = w.__spin237 = { frames: 0, atContext: -1 };
      const tick = () => {
        const spinner = document.querySelector(selector);
        if (spinner && log.atContext < 0) {
          const style = getComputedStyle(spinner);
          // Any frame in which the page has asked for the spinner counts; the fade runs on the compositor.
          if (style.visibility === "visible") log.frames += 1;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      const real = HTMLCanvasElement.prototype.getContext as any;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
        if (this.matches(".sim-view__canvas") && log.atContext < 0) log.atContext = log.frames;
        return real.apply(this, args);
      } as any;
    }, SPINNER);
    await fresh(page, slug);
    await page.waitForFunction(() => (window as any).__spin237.atContext >= 0, null, { timeout: 30_000 });
    const frames = await page.evaluate(() => (window as any).__spin237.atContext);
    // Two frames: the first asks for the spinner, the second proves the first was presented.
    expect(frames, "frames with the spinner asked for before the renderer's first context").toBeGreaterThanOrEqual(2);
  });
}

contract("237 c3: a kernel that fails to load shows the error and no spinner", async ({ page }) => {
  await page.route(KERNEL, (route) => route.abort());
  await fresh(page, "boids");
  await expect(page.locator(".sim-view--error")).toBeVisible();
  await expect(page.locator(".sim-view--error")).toContainText("Failed to load");
  await expect.poll(() => gone(page), { message: "no spinner beside the error", timeout: 5_000 }).toBe(true);
  await page.waitForTimeout(500);
  expect(await gone(page), "and it stays away").toBe(true);
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

contract("237 c4: the logistic Mandelbrot keeps its spinner until the whole picture is built", async ({ page }) => {
  await page.addInitScript((selector) => {
    const w = window as any;
    const rows: { build: boolean; shown: boolean }[] = w.__rows237 = [];
    const tick = () => {
      const canvas = document.querySelector(".sim-view__canvas") as HTMLElement | null;
      const spinner = document.querySelector(selector);
      if (canvas && spinner) {
        rows.push({ build: canvas.dataset.orbit3dBuild === "building", shown: getComputedStyle(spinner).visibility === "visible" });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, SPINNER);
  await fresh(page, "logistic-mandelbrot");
  await page.waitForFunction(() => {
    const rows = (window as any).__rows237 as { build: boolean }[];
    return rows.length > 10 && rows.some((row) => row.build) && !rows[rows.length - 1].build;
  }, null, { timeout: 90_000 });
  await expect.poll(() => gone(page), { timeout: 30_000 }).toBe(true);
  const rows = await page.evaluate(() => (window as any).__rows237 as { build: boolean; shown: boolean }[]);
  const building = rows.filter((row) => row.build);
  expect(building.length, "frames while building").toBeGreaterThanOrEqual(1);
  expect(building.every((row) => row.shown), "the spinner is asked for on every building frame").toBe(true);
});
// AUTOMETTA-CONTRACT-END
