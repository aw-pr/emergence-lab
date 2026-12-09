import { test, expect, type Page } from "@playwright/test";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/198-fractal-lit-colouring.md
const contract = process.env.FRACTAL_LIT === "198" ? test : test.skip;

const BUSY = { centerX: -0.745, centerY: 0.113, zoom: 300, cycleSpeed: 0 };
const CROP = { x: 140, y: 100, w: 740, h: 590 };
// Decided on the card: Flat by default; Lit with light angle 135, relief 1, gloss 0.5, texture 0.3.
const DEFAULTS = { fractalShading: "lit", lightAngle: "135", relief: "1", gloss: "0.5", texture: "0.3" };

async function open(page: Page, slug = "mandelbrot", seed: Record<string, number> = BUSY, fresh = true) {
  if (fresh) await page.addInitScript(([s, v]) => {
    if (sessionStorage.getItem(`seeded198:${s}`)) return;
    sessionStorage.setItem(`seeded198:${s}`, "1");
    localStorage.setItem(`el:values:${s}`, JSON.stringify({ __format: 2, ...v }));
  }, [slug, seed] as const);
  await page.goto(`/#/${slug}`);
  await expect.poll(() => page.evaluate(() => typeof (document.querySelector(".sim-view__canvas") as any)?.fractalView)).toBe("object");
  // Only the canvas paints or takes the pointer: overlays (About, HUD, chart) stay out of shots.
  await page.addStyleTag({ content: "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }" });
  await settle(page);
}

async function settle(page: Page) {
  expect(await page.evaluate(async () => {
    const h = (document.querySelector(".sim-view__canvas") as any).fractalView;
    return Promise.race([h.idle().then(() => "idle"), new Promise((r) => setTimeout(() => r("busy"), 90_000))]);
  })).toBe("idle");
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
  await settle(page);
}

// Luminance of the canvas crop, read from a screenshot.
async function frame(page: Page): Promise<number[]> {
  const box = (await page.locator(".sim-view__canvas").boundingBox())!;
  const shot = await page.screenshot({ clip: { x: box.x + CROP.x, y: box.y + CROP.y, width: CROP.w, height: CROP.h }, scale: "css" });
  return page.evaluate(async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = new OffscreenCanvas(img.width, img.height); const g = c.getContext("2d")!; g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, img.width, img.height).data; const out: number[] = [];
    for (let i = 0; i < d.length; i += 4) out.push(((0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255) * 4096 + ((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]) * 8192);
    return out;
  }, shot.toString("base64"));
}
// Each entry packs luminance (low part) and the RGB colour (high part).
const lum = (f: number[]) => f.map((v) => (v % 8192) / 4096);
const distinct = (f: number[]) => new Set(f.map((v) => Math.floor(v / 8192))).size;
const changed = (a: number[], b: number[], t: number) => { const p = lum(a), q = lum(b); let n = 0; for (let i = 0; i < p.length; i += 1) if (Math.abs(p[i] - q[i]) > t) n += 1; return n / p.length; };
const mean = (f: number[]) => lum(f).reduce((s, v) => s + v, 0) / f.length;
const sd = (f: number[]) => { const m = mean(f); return Math.sqrt(lum(f).reduce((s, v) => s + (v - m) ** 2, 0) / f.length); };
const p99 = (f: number[]) => lum(f).sort((x, y) => x - y)[Math.floor(f.length * 0.99)];

contract("Lit is the default and a lit surface; Flat is the old look", async ({ page }) => {
  await open(page);
  for (const [key, value] of Object.entries(DEFAULTS)) await expect(page.locator(`[data-colour-key="${key}"]`)).toHaveValue(value);
  // Decided on the card: element types, ranges and steps.
  expect(await page.locator('[data-colour-key="fractalShading"]').evaluate((e) => [e.tagName, ...Array.from((e as HTMLSelectElement).options, (o) => o.value)])).toEqual(["SELECT", "flat", "lit"]);
  for (const [key, min, max, step] of [["lightAngle", "0", "360", "1"], ["relief", "0", "2", "0.05"], ["gloss", "0", "1", "0.05"], ["texture", "0", "1", "0.05"]]) {
    expect(await page.locator(`[data-colour-key="${key}"]`).evaluate((e) => { const i = e as HTMLInputElement; return [i.type, i.min, i.max, i.step, i.disabled]; })).toEqual(["range", min, max, step, false]);
  }
  await setColour(page, "fractalShading", "flat");
  const flat = await frame(page);
  await setColour(page, "fractalShading", "lit");
  const lit = await frame(page);
  expect(changed(flat, lit, 0.05), "Lit differs from Flat").toBeGreaterThanOrEqual(0.2);
  expect(sd(lit), "not a flat field").toBeGreaterThanOrEqual(0.05);
  expect(mean(lit), "a lit surface, not a dark field").toBeGreaterThanOrEqual(0.1);
  expect(distinct(lit)).toBeGreaterThanOrEqual(5000);
  await setColour(page, "fractalShading", "flat");
  expect(changed(flat, await frame(page), 0.02), "back to Flat is the old frame").toBeLessThanOrEqual(0.01);
});

contract("the light, gloss, relief and texture each act on the frame", async ({ page }) => {
  await open(page);
  await setColour(page, "fractalShading", "lit");
  await setColour(page, "lightAngle", "135");
  const a = await frame(page);
  await setColour(page, "lightAngle", "315");
  expect(changed(a, await frame(page), 0.05), "opposite light re-shades the slopes").toBeGreaterThanOrEqual(0.1);
  await setColour(page, "lightAngle", "135");
  await setColour(page, "gloss", "0");
  const matte = await frame(page);
  await setColour(page, "gloss", "1");
  expect(p99(await frame(page)) - p99(matte), "gloss adds highlights").toBeGreaterThanOrEqual(0.02);
  await setColour(page, "gloss", "0.5");
  await setColour(page, "relief", "0");
  const level = await frame(page);
  await setColour(page, "relief", "1");
  expect(changed(level, await frame(page), 0.05), "relief raises the surface").toBeGreaterThanOrEqual(0.05);
  await setColour(page, "texture", "0");
  const smooth = await frame(page);
  await setColour(page, "texture", "1");
  expect(changed(smooth, await frame(page), 0.02), "texture marks the surface").toBeGreaterThanOrEqual(0.01);
});

contract("Lit and its settings survive a reload, and the palette still cycles", async ({ page }) => {
  await open(page, "mandelbrot", { ...BUSY, cycleSpeed: 0.3 });
  await setColour(page, "fractalShading", "lit");
  await setColour(page, "lightAngle", "45");
  expect(await page.evaluate(() => localStorage.getItem("el:render:mandelbrot") ?? ""), "stored with the render options").toContain("lit");
  await page.reload();
  await expect.poll(() => page.evaluate(() => typeof (document.querySelector(".sim-view__canvas") as any)?.fractalView)).toBe("object");
  await page.addStyleTag({ content: "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }" });
  await settle(page);
  await expect(page.locator('[data-colour-key="fractalShading"]')).toHaveValue("lit");
  await expect(page.locator('[data-colour-key="lightAngle"]')).toHaveValue("45");
  const a = await frame(page);
  await page.waitForTimeout(1500);
  expect(changed(a, await frame(page), 0.02), "cycling animates the lit frame").toBeGreaterThanOrEqual(0.05);
});

for (const slug of ["julia-set", "burning-ship"]) {
  contract(`${slug} offers Lit too`, async ({ page }) => {
    await open(page, slug, { cycleSpeed: 0 });
    await expect(page.locator('[data-colour-key="fractalShading"]')).toHaveValue("lit");
    await setColour(page, "fractalShading", "flat");
    const flat = await frame(page);
    await setColour(page, "fractalShading", "lit");
    const lit = await frame(page);
    expect(changed(flat, lit, 0.05)).toBeGreaterThanOrEqual(0.2);
    expect(sd(lit)).toBeGreaterThanOrEqual(0.05);
  });
}

contract("tablet tier: Lit works", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true, screen: { width: 1180, height: 820 } });
  const page = await ctx.newPage();
  await open(page);
  expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
  const flat = await frame(page);
  await setColour(page, "fractalShading", "lit");
  const lit = await frame(page);
  expect(changed(flat, lit, 0.05)).toBeGreaterThanOrEqual(0.2);
  expect(sd(lit)).toBeGreaterThanOrEqual(0.05);
  await ctx.close();
});

contract("no shading controls on other sims", async ({ page }) => {
  for (const slug of ["gray-scott", "logistic-mandelbrot"]) {
    await page.goto("about:blank");
    await page.goto(`/#/${slug}`);
    await expect(page.locator(".sim-view__canvas")).toHaveAttribute("data-renderer", /webgl2|canvas2d/);
    await page.waitForTimeout(1500);
    await expect(page.locator('[data-colour-key="fractalShading"]')).toHaveCount(0);
  }
});
// AUTOMETTA-CONTRACT-END
