import { test, expect, type Page, type BrowserContextOptions } from "@playwright/test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const TRUTH_PNG = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "fractal-detail-193.truth.png")).toString("base64");

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/193-fractal-sharper-detail.md
const contract = process.env.FRACTAL_DETAIL === "193" ? test : test.skip;

// The "Spiral hub" view, palette still. The truth is the mean of 16 frames of dev at
// 4a270fcf4 jittered over a 4x4 grid of quarter-pixel offsets (luminance, 16-bit in
// R and G), cropped to x 140..880, y 100..690 of the 1280x756 canvas.
const SPIRAL = { centerX: -0.761574, centerY: -0.0847596, zoom: 96, cycleSpeed: 0 };
const CROP = { x0: 140, y0: 100, w: 740, h: 590 };
// Measured on 4a270fcf4 against the truth: one frame (the base's 1.5x supersample)
// error 0.00815, speckle 0.051; a near-box 16-sample stand-in (four 1/8-pixel-jittered
// frames at ratio 2, each box-downsampled, quantised to 8 bits) 0.00448, 0.036; a 3x3
// blur of one frame 0.0053, 0.0044; the truth's own speckle 0.028.
const MAX_ERROR = 0.006;
const SPECKLE = [0.014, 0.048];
const SAMPLES = { desktop: 16, tablet: 8, phone: 4 };

async function open(page: Page, slug: string, seed?: Record<string, number>) {
  if (seed) {
    await page.addInitScript(([s, v]) => {
      if (sessionStorage.getItem(`seeded193:${s}`)) return;
      sessionStorage.setItem(`seeded193:${s}`, "1");
      localStorage.setItem(`el:values:${s}`, JSON.stringify({ __format: 2, ...v }));
    }, [slug, seed] as const);
  }
  await page.goto(`/#/${slug}`);
  await expect.poll(() => page.evaluate(() => typeof (document.querySelector(".sim-view__canvas") as any)?.fractalView)).toBe("object");
  // Only the canvas paints or takes the pointer: overlays (About, HUD, chart) stay out of shots.
  await page.addStyleTag({ content: "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }" });
}

async function settle(page: Page) {
  const outcome = await page.evaluate(async () => {
    const fv = (document.querySelector(".sim-view__canvas") as any).fractalView;
    return Promise.race([fv.idle().then(() => "idle"), new Promise((r) => setTimeout(() => r("busy after 120 s"), 120_000))]);
  });
  expect(outcome).toBe("idle");
  const c = page.locator(".sim-view__canvas");
  return {
    samples: Number(await c.getAttribute("data-fractal-samples")),
    display: await c.getAttribute("data-display-size"),
    css: await c.evaluate((el) => { const r = el.getBoundingClientRect(); return [Math.floor(r.width * devicePixelRatio), Math.floor(r.height * devicePixelRatio)]; }),
  };
}

// Mean absolute luminance error against the truth, and the share of pixels that
// differ from the mean of their four neighbours by more than 0.05.
async function judge(page: Page) {
  const shot = (await page.locator(".sim-view__canvas").screenshot()).toString("base64");
  return page.evaluate(async ([s, t, crop]) => {
    const pixels = async (b64: string) => {
      const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
      const c = new OffscreenCanvas(img.width, img.height); const g = c.getContext("2d")!; g.drawImage(img, 0, 0);
      return { w: img.width, d: g.getImageData(0, 0, img.width, img.height).data };
    };
    const a = await pixels(s), b = await pixels(t);
    const L = new Float32Array(crop.w * crop.h); let err = 0;
    for (let y = 0; y < crop.h; y += 1) for (let x = 0; x < crop.w; x += 1) {
      const i = ((y + crop.y0) * a.w + x + crop.x0) * 4;
      const l = (0.2126 * a.d[i] + 0.7152 * a.d[i + 1] + 0.0722 * a.d[i + 2]) / 255;
      const j = (y * b.w + x) * 4;
      L[y * crop.w + x] = l;
      err += Math.abs(l - (b.d[j] * 256 + b.d[j + 1]) / 65535);
    }
    let speckled = 0, n = 0;
    for (let y = 1; y < crop.h - 1; y += 1) for (let x = 1; x < crop.w - 1; x += 1) {
      const k = y * crop.w + x; n += 1;
      if (Math.abs(L[k] - (L[k - 1] + L[k + 1] + L[k - crop.w] + L[k + crop.w]) / 4) > 0.05) speckled += 1;
    }
    return { error: err / (crop.w * crop.h), speckle: speckled / n, width: a.w };
  }, [shot, TRUTH_PNG, CROP] as const);
}

contract("a settled frame is anti-aliased to the truth, not blurred", async ({ page }) => {
  await open(page, "mandelbrot", SPIRAL);
  const s = await settle(page);
  expect(s.display).toBe(`${s.css[0]}x${s.css[1]}`);
  expect(s.display).toBe("1280x756");
  expect(s.samples, "samples per device pixel when settled").toBeGreaterThanOrEqual(SAMPLES.desktop);
  const r = await judge(page);
  console.log(`193 spiral hub: samples ${s.samples}, error ${r.error.toFixed(5)}, speckle ${r.speckle.toFixed(4)}`);
  expect(r.width).toBe(1280);
  expect(r.error, "mean luminance error against the 16-jitter truth").toBeLessThanOrEqual(MAX_ERROR);
  expect(r.speckle, "speckle no higher than four jittered frames").toBeLessThanOrEqual(SPECKLE[1]);
  expect(r.speckle, "speckle not smoothed away as a blur would").toBeGreaterThanOrEqual(SPECKLE[0]);
});

contract("refinement is progressive: a cheap first frame, then samples rise with one full render", async ({ page }) => {
  await open(page, "mandelbrot", SPIRAL);
  await settle(page);
  await page.evaluate(() => {
    const c = document.querySelector(".sim-view__canvas") as HTMLCanvasElement;
    (window as any).__samples193 = [];
    new MutationObserver(() => (window as any).__samples193.push(Number(c.dataset.fractalSamples))).observe(c, { attributes: true, attributeFilter: ["data-fractal-samples"] });
  });
  const before = await page.evaluate(() => (document.querySelector(".sim-view__canvas") as any).fractalView.renders().full);
  await page.evaluate(() => (document.querySelector(".sim-view__canvas") as any).fractalView.setView({ centerX: -0.7436447860, centerY: 0.1318252536, zoom: 2000 }));
  const s = await settle(page);
  const seen: number[] = await page.evaluate(() => (window as any).__samples193);
  expect(seen.length, "the sample count was updated as refinement went on").toBeGreaterThanOrEqual(2);
  console.log(`193 sample counts after a view change: ${seen.join(" ")}`);
  expect(seen[0], "the first frame of a new view is cheap").toBeLessThanOrEqual(4);
  expect(seen.every((n) => Number.isInteger(n) && n >= 1), "every frame on screen has a whole sample count").toBe(true);
  expect(Math.max(...seen)).toBe(s.samples);
  expect(s.samples).toBeGreaterThanOrEqual(SAMPLES.desktop);
  for (let i = 1; i < seen.length; i += 1) expect(seen[i], "samples only rise within one view").toBeGreaterThanOrEqual(seen[i - 1]);
  const after = await page.evaluate(() => (document.querySelector(".sim-view__canvas") as any).fractalView.renders().full);
  expect(after - before, "refinement passes are not full renders").toBe(1);
});

contract("refinement completes while the default palette cycles", async ({ page }) => {
  await open(page, "mandelbrot");
  const s = await settle(page);
  expect(s.samples).toBeGreaterThanOrEqual(SAMPLES.desktop);
  const a = await page.locator(".sim-view__canvas").screenshot();
  await page.waitForTimeout(1500);
  const b = await page.locator(".sim-view__canvas").screenshot();
  expect(a.equals(b), "the palette still cycles").toBe(false);
  expect(Number(await page.locator(".sim-view__canvas").getAttribute("data-fractal-samples"))).toBeGreaterThanOrEqual(SAMPLES.desktop);
});

for (const slug of ["julia-set", "burning-ship"]) {
  contract(`${slug} is refined too`, async ({ page }) => {
    await open(page, slug, { cycleSpeed: 0 });
    const s = await settle(page);
    expect(s.display).toBe(`${s.css[0]}x${s.css[1]}`);
    expect(s.samples).toBeGreaterThanOrEqual(SAMPLES.desktop);
  });
}

const TIERS: [keyof typeof SAMPLES, BrowserContextOptions][] = [
  ["tablet", { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true, screen: { width: 1180, height: 820 } }],
  ["phone", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, screen: { width: 390, height: 844 } }],
];
for (const [tier, options] of TIERS) {
  contract(`${tier} tier: full device resolution and refined`, async ({ browser }) => {
    const ctx = await browser.newContext(options);
    const page = await ctx.newPage();
    await open(page, "mandelbrot", SPIRAL);
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    const s = await settle(page);
    expect(s.display, "display backing is CSS size times the device pixel ratio").toBe(`${s.css[0]}x${s.css[1]}`);
    expect(s.samples).toBeGreaterThanOrEqual(SAMPLES[tier]);
    await ctx.close();
  });
}
// AUTOMETTA-CONTRACT-END
