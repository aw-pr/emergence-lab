import { test, expect, type Page } from "@playwright/test";

// Two cases of card 192 and one of card 198, carried forward by card 235 to the viewer as
// cards 194 (re-projected gestures), 195 (zoom to 1e30) and 6caaec39b (Lit by default) left it.
const run = process.env.FRACTAL_235 === "1" ? test : test.skip;

// The limits of the card each case came from: the config carries card 198's 180 s per case.
const CASE_192_MS = 120_000;
const IDLE_192_MS = 60_000;
const IDLE_198_MS = 90_000;
const ZOOM_CEILING = 1e30;
const BUSY = { centerX: -0.745, centerY: 0.113, zoom: 300, cycleSpeed: 0 };
const CROP = { x: 140, y: 100, w: 740, h: 590 };

interface View { centerX: string; centerY: string; zoom: number }
interface LoggedFrame { kind: string; zoom: number }

// Card 192's cases assert the canvas is visible before they poll for the hook; card 198's only poll.
async function open(page: Page, seed: Record<string, number>, idleMs: number, { assertVisible }: { assertVisible: boolean }) {
  await page.addInitScript((v) => {
    if (sessionStorage.getItem("seeded235")) return;
    sessionStorage.setItem("seeded235", "1");
    localStorage.setItem("el:values:mandelbrot", JSON.stringify({ __format: 2, ...v }));
  }, seed);
  await page.goto("/#/mandelbrot");
  if (assertVisible) await expect(page.locator(".sim-view__canvas")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => typeof (document.querySelector(".sim-view__canvas") as any)?.fractalView))
    .toBe("object");
  // Only the canvas paints or takes the pointer: overlays (About, HUD, chart) stay out of shots.
  await page.addStyleTag({ content: "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }" });
  expect(await hook.idle(page, idleMs)).toBe("idle");
}

const hook = {
  view: (page: Page) =>
    page.evaluate(() => (document.querySelector(".sim-view__canvas") as any).fractalView.view() as View),
  setView: (page: Page, next: Record<string, string | number>) =>
    page.evaluate((n) => (document.querySelector(".sim-view__canvas") as any).fractalView.setView(n) as View, next),
  idle: (page: Page, withinMs: number) =>
    page.evaluate(async (ms) => {
      const fv = (document.querySelector(".sim-view__canvas") as any).fractalView;
      const outcome = await Promise.race([
        fv.idle().then(() => "idle"),
        new Promise((resolve) => setTimeout(() => resolve(`still busy after ${ms / 1000} s`), ms)),
      ]);
      return outcome as string;
    }, withinMs),
  renders: (page: Page) =>
    page.evaluate(() => (document.querySelector(".sim-view__canvas") as any).fractalView.renders() as { full: number; preview: number }),
  frames: (page: Page) =>
    page.evaluate(() => (document.querySelector(".sim-view__canvas") as any).fractalView.frameLog() as LoggedFrame[]),
};

function expectView(view: View, centerX: number, centerY: number, zoom: number, reading = "the zoom") {
  expect(typeof view.centerX, "centerX is a decimal string").toBe("string");
  expect(typeof view.centerY, "centerY is a decimal string").toBe("string");
  expect(view.centerX).toMatch(/^-?\d+(\.\d+)?(e-?\d+)?$/);
  expect(view.centerY).toMatch(/^-?\d+(\.\d+)?(e-?\d+)?$/);
  expect(Number(view.centerX)).toBe(centerX);
  expect(Number(view.centerY)).toBe(centerY);
  expect(view.zoom, reading).toBe(zoom);
}

async function setColour(page: Page, key: string, value: string) {
  const el = page.locator(`[data-colour-key="${key}"]`);
  await expect(el).toHaveCount(1);
  await el.evaluate((node, v) => {
    const input = node as HTMLInputElement | HTMLSelectElement;
    input.value = v;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
  expect(await hook.idle(page, IDLE_198_MS)).toBe("idle");
}

// Luminance, 0 to 1, of the canvas crop, read from a screenshot.
async function luminance(page: Page): Promise<number[]> {
  const box = (await page.locator(".sim-view__canvas").boundingBox())!;
  const shot = await page.screenshot({ clip: { x: box.x + CROP.x, y: box.y + CROP.y, width: CROP.w, height: CROP.h }, scale: "css" });
  return page.evaluate(async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = new OffscreenCanvas(img.width, img.height); const g = c.getContext("2d")!; g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, img.width, img.height).data; const out: number[] = [];
    for (let i = 0; i < d.length; i += 4) out.push((0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255);
    return out;
  }, shot.toString("base64"));
}
const changed = (a: number[], b: number[], t: number) => a.filter((v, i) => Math.abs(v - b[i]) > t).length / a.length;
const sd = (f: number[]) => { const m = f.reduce((s, v) => s + v, 0) / f.length; return Math.sqrt(f.reduce((s, v) => s + (v - m) ** 2, 0) / f.length); };

run("setView clamp: setView clamps to the schema and keeps omitted members", async ({ page }) => {
  test.setTimeout(CASE_192_MS);
  await open(page, { cycleSpeed: 0 }, IDLE_192_MS, { assertVisible: true });
  expectView(await hook.setView(page, { centerX: -9, centerY: "-9", zoom: 0.01 }), -2, -1.5, 0.25);
  expectView(await hook.setView(page, { centerX: 5, centerY: 0, zoom: 1e40 }), 1, 0, ZOOM_CEILING, "the zoom ceiling");
  expectView(await hook.setView(page, { centerY: -0.25, zoom: 4 }), 1, -0.25, 4);
  expect(await hook.idle(page, IDLE_192_MS)).toBe("idle");
  // Malformed input throws and changes nothing (decided on card 192).
  for (const bad of [{ centerX: "1.2.3" }, { centerY: "abc" }, { zoom: Number.NaN }, { zoom: Infinity }]) {
    const threw = await page.evaluate((b) => { try { (document.querySelector(".sim-view__canvas") as any).fractalView.setView(b); return false; } catch { return true; } }, bad);
    expect(threw, `setView(${JSON.stringify(bad)}) throws`).toBe(true);
  }
  expectView(await hook.view(page), 1, -0.25, 4);
});

run("wheel gesture: view() follows the frame on screen through a wheel gesture of re-projected frames", async ({ page }) => {
  test.setTimeout(CASE_192_MS);
  await open(page, { cycleSpeed: 0 }, IDLE_192_MS, { assertVisible: true });
  const start = await hook.view(page);
  const counts = await hook.renders(page);
  const logged = (await hook.frames(page)).length;
  const box = (await page.locator(".sim-view__canvas").boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.4);
  for (let i = 0; i < 5; i += 1) {
    await page.mouse.wheel(0, -100);
    await page.waitForTimeout(16);
  }
  await expect.poll(async () => (await hook.view(page)).zoom).toBeGreaterThan(start.zoom);
  expect(await hook.idle(page, IDLE_192_MS)).toBe("idle");
  const end = await hook.view(page);
  expect(end.zoom).toBeGreaterThan(start.zoom);
  expect(Number(end.centerX)).not.toBe(Number(start.centerX));
  // The range inputs hold about 15 significant digits, so compare loosely.
  const near = (a: number, b: number) => Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(b));
  expect(near(Number(await page.locator('[data-param-key="zoom"]').inputValue()), end.zoom)).toBe(true);
  expect(near(Number(await page.locator('[data-param-key="centerX"]').inputValue()), Number(end.centerX))).toBe(true);
  const after = await hook.renders(page);
  const frames = (await hook.frames(page)).slice(logged);
  const settled = frames.findLastIndex((frame) => frame.kind === "full");
  expect(settled, "a full frame is logged once it settles").toBeGreaterThanOrEqual(0);
  const moving = frames.slice(0, settled).filter((frame) => frame.kind === "reprojected").map((frame) => frame.zoom);
  console.log(`235 renders before ${JSON.stringify(counts)} after the wheel ${JSON.stringify(after)}, frames ${JSON.stringify(frames)}`);
  expect(moving.length, "re-projected frames between the first notch and the settled frame").toBeGreaterThanOrEqual(3);
  const zooms = [start.zoom, ...moving, frames[settled].zoom];
  expect(zooms, "the zoom of the re-projected frames never falls").toEqual([...zooms].sort((a, b) => a - b));
  expect(after.full, "a full render once it settles").toBeGreaterThan(counts.full);
  await expect(page.locator(".sim-view__canvas")).toHaveAttribute("data-render-quality", "full");
  // idle() called in the same task as a wheel event waits for that wheel's full commit.
  const sameTask = await page.evaluate(async () => {
    const c = document.querySelector(".sim-view__canvas") as any, r = c.getBoundingClientRect();
    const before = c.fractalView.renders().full;
    c.dispatchEvent(new WheelEvent("wheel", { deltaY: -100, deltaMode: 0, clientX: r.left + r.width * 0.3, clientY: r.top + r.height * 0.6, bubbles: true, cancelable: true }));
    await c.fractalView.idle();
    return { added: c.fractalView.renders().full - before, quality: c.dataset.renderQuality };
  });
  expect(sameTask.added, "idle() did not resolve before the wheel's commit").toBeGreaterThanOrEqual(1);
  expect(sameTask.quality).toBe("full");
});

run("tablet Lit: Lit works on the tablet tier", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true, screen: { width: 1180, height: 820 } });
  const page = await ctx.newPage();
  await open(page, BUSY, IDLE_198_MS, { assertVisible: false });
  expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
  await setColour(page, "fractalShading", "flat");
  const flat = await luminance(page);
  await setColour(page, "fractalShading", "lit");
  const lit = await luminance(page);
  expect(changed(flat, lit, 0.05), "Lit differs from Flat").toBeGreaterThanOrEqual(0.2);
  expect(sd(lit), "not a flat field").toBeGreaterThanOrEqual(0.05);
  await ctx.close();
});
