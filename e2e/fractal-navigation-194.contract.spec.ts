import { test, expect, type Page, type Browser } from "@playwright/test";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/194-fractal-smooth-navigation.md
const contract = process.env.FRACTAL_NAV === "194" ? test : test.skip;

// A busy view near the seahorse valley. On 4a270fcf4: a held 200 px downward drag
// leaves the canvas's top strip (x 200..880, y 0..150) at 13 distinct colours (page
// background); the true view there has 9131. A true x2 zoom of this view differs from
// the old frame scaled x2 about the centre by 0.032 mean luminance, and from the old
// frame unscaled by 0.098.
const BUSY = { centerX: -0.745, centerY: 0.113, zoom: 300, cycleSpeed: 0 };
const NOTCH = Math.exp(0.25); // today's wheel step for deltaY -100 (pixel mode), kept

const fv = (page: Page, call: string) => page.evaluate((c) => (new Function("fv", `return fv.${c}`))((document.querySelector(".sim-view__canvas") as any).fractalView), call);

async function open(page: Page, slug = "mandelbrot", seed: Record<string, number> | null = { cycleSpeed: 0 }) {
  if (seed) await page.addInitScript(([s, v]) => {
    if (sessionStorage.getItem(`seeded194:${s}`)) return;
    sessionStorage.setItem(`seeded194:${s}`, "1");
    localStorage.setItem(`el:values:${s}`, JSON.stringify({ __format: 2, ...v }));
  }, [slug, seed] as const);
  await page.goto(`/#/${slug}`);
  await expect.poll(() => page.evaluate(() => typeof (document.querySelector(".sim-view__canvas") as any)?.fractalView?.frameLog)).toBe("function");
  // Only the canvas paints or takes the pointer; HUD buttons are clicked by event while hidden.
  await page.addStyleTag({ content: "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }" });
  await idle(page);
}

async function idle(page: Page) {
  expect(await page.evaluate(async () => {
    const h = (document.querySelector(".sim-view__canvas") as any).fractalView;
    return Promise.race([h.idle().then(() => "idle"), new Promise((r) => setTimeout(() => r("busy"), 90_000))]);
  })).toBe("idle");
}

// Records view() every animation frame, and the frame log length, from now on.
async function record(page: Page) {
  await page.evaluate(() => {
    const h = (document.querySelector(".sim-view__canvas") as any).fractalView;
    const w = window as any;
    w.__nav = { views: [], from: h.frameLog().length, run: true };
    const tick = () => { w.__nav.views.push(h.view()); if (w.__nav.run) requestAnimationFrame(tick); };
    tick();
  });
}

async function stop(page: Page) {
  return page.evaluate(() => {
    const w = window as any; w.__nav.run = false;
    const h = (document.querySelector(".sim-view__canvas") as any).fractalView;
    return { zooms: w.__nav.views.map((v: any) => v.zoom) as number[], frames: h.frameLog().slice(w.__nav.from) as { kind: string; zoom: number }[], end: h.view() };
  });
}

const between = (zooms: number[], a: number, b: number) => new Set(zooms.filter((z) => z > Math.min(a, b) * (1 + 1e-9) && z < Math.max(a, b) * (1 - 1e-9))).size;
// A glide: no recorded zoom outside start..target, at least one strictly inside (count printed).
function glides(zooms: number[], a: number, b: number) {
  expect(zooms.filter((z) => z < Math.min(a, b) * (1 - 1e-9) || z > Math.max(a, b) * (1 + 1e-9)), "no overshoot").toEqual([]);
  console.log(`194 intermediate zooms ${a} to ${b}: ${between(zooms, a, b)}`);
  expect(between(zooms, a, b), "the zoom passes through an intermediate value").toBeGreaterThanOrEqual(1);
}
const close = (a: number, b: number, rel = 1e-9) => Math.abs(a - b) <= rel * Math.abs(b);

// The plane point the picture shows at a CSS position: device pixel i spans [i, i + 1) and
// shows centre + (i + 0.5 - size / 2) * s, plane y growing upward. On 4a270fcf4 a wheel notch
// at (0.7, 0.4) drifts 0.14 px in x and 43 px in y (it anchors the mirrored point); limit 1 px.
async function planeAt(page: Page, x: number, y: number) {
  return page.evaluate(([cx, cy]) => {
    const c = document.querySelector(".sim-view__canvas") as HTMLCanvasElement & { fractalView: any };
    const r = c.getBoundingClientRect(), v = c.fractalView.view();
    const px = (cx - r.left) * (c.width / r.width), py = (cy - r.top) * (c.height / r.height);
    const s = 3 / (Math.min(c.width, c.height) * v.zoom);
    return { re: Number(v.centerX) + (px - c.width / 2) * s, im: Number(v.centerY) - (py - c.height / 2) * s, s };
  }, [x, y]);
}

const hud = (page: Page, label: string) => page.locator(`.fractal-hud button[aria-label="${label}"]`).dispatchEvent("click");
async function fullRenders(page: Page) { return (await fv(page, "renders()")).full as number; }

contract("a wheel notch re-projects at once, glides, and lands exactly on target about the pointer", async ({ page }) => {
  await open(page, "mandelbrot", BUSY);
  const box = (await page.locator(".sim-view__canvas").boundingBox())!;
  const x = Math.round(box.x + box.width * 0.7), y = Math.round(box.y + box.height * 0.4);
  const before = await planeAt(page, x, y);
  const full = await fullRenders(page);
  await page.mouse.move(x, y);
  await record(page);
  await page.mouse.wheel(0, -100);
  await idle(page);
  const r = await stop(page);
  expect(r.frames.length).toBeGreaterThan(0);
  expect(r.frames[0].kind, "the first frame after the wheel is the old picture re-projected").toBe("reprojected");
  glides(r.zooms, 300, 300 * NOTCH);
  expect(close(r.end.zoom, 300 * NOTCH)).toBe(true);
  for (const f of r.frames) if (f.kind === "full") expect(close(f.zoom, 300 * NOTCH), "no full render before the glide ends").toBe(true);
  expect(await fullRenders(page) - full, "one full render for the gesture").toBe(1);
  const after = await planeAt(page, x, y);
  expect(Math.abs(after.re - before.re) / after.s, "the point under the pointer stays put").toBeLessThan(1);
  expect(Math.abs(after.im - before.im) / after.s).toBeLessThan(1);
});

contract("a burst of notches accumulates into one target", async ({ page }) => {
  await open(page, "mandelbrot", BUSY);
  const box = (await page.locator(".sim-view__canvas").boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.6);
  const full = await fullRenders(page);
  for (let i = 0; i < 5; i += 1) { await page.mouse.wheel(0, -100); await page.waitForTimeout(16); }
  await idle(page);
  expect(close((await fv(page, "view()")).zoom, 300 * NOTCH ** 5)).toBe(true);
  expect(await fullRenders(page) - full).toBe(1);
});

contract("HUD, keys, double-click and Home glide and land exactly", async ({ page }) => {
  await open(page, "mandelbrot", BUSY);
  await record(page);
  await hud(page, "Zoom in");
  await idle(page);
  let r = await stop(page);
  glides(r.zooms, 300, 600);
  expect(r.end.zoom).toBe(600);
  expect(Number(r.end.centerX)).toBe(BUSY.centerX);
  expect(Number(r.end.centerY)).toBe(BUSY.centerY);
  await record(page);
  await page.keyboard.press("-");
  await idle(page);
  r = await stop(page);
  glides(r.zooms, 600, 300);
  expect(r.end.zoom).toBe(300);
  const box = (await page.locator(".sim-view__canvas").boundingBox())!;
  const x = Math.round(box.x + box.width * 0.35), y = Math.round(box.y + box.height * 0.55);
  const before = await planeAt(page, x, y);
  await record(page);
  await page.mouse.dblclick(x, y);
  await idle(page);
  r = await stop(page);
  glides(r.zooms, 300, 600);
  expect(close(r.end.zoom, 600)).toBe(true);
  const after = await planeAt(page, x, y);
  expect(Math.abs(after.re - before.re) / after.s).toBeLessThan(1);
  expect(Math.abs(after.im - before.im) / after.s).toBeLessThan(1);
  await record(page);
  await hud(page, "Reset fractal view");
  await idle(page);
  r = await stop(page);
  glides(r.zooms, 600, 1);
  expect([Number(r.end.centerX), Number(r.end.centerY), r.end.zoom]).toEqual([-0.5, 0, 1]);
});

contract("reduced motion lands every move at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "mandelbrot", BUSY);
  const box = (await page.locator(".sim-view__canvas").boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.4);
  await record(page);
  await page.mouse.wheel(0, -100);
  await idle(page);
  await hud(page, "Zoom in");
  await idle(page);
  await hud(page, "Reset fractal view");
  await idle(page);
  const r = await stop(page);
  const landings = [300, 300 * NOTCH, 600 * NOTCH, 1];
  expect(r.zooms.filter((z) => !landings.some((t) => close(z, t))), "no intermediate zoom under reduced motion").toEqual([]);
  for (const t of landings) expect(r.zooms.some((z) => close(z, t)), `landed on ${t}`).toBe(true);
  expect(r.end.zoom).toBe(1);
});

contract("a held drag shows the old picture moved and fills the uncovered strip, then lands exactly", async ({ page }) => {
  await open(page, "mandelbrot", BUSY);
  const box = (await page.locator(".sim-view__canvas").boundingBox())!;
  const full = await fullRenders(page);
  await record(page);
  await page.mouse.move(box.x + 600, box.y + 300);
  await page.mouse.down();
  for (let i = 1; i <= 10; i += 1) { await page.mouse.move(box.x + 600, box.y + 300 + i * 20); await page.waitForTimeout(30); }
  await page.waitForTimeout(1500);
  const strip = await page.screenshot({ clip: { x: box.x + 200, y: box.y, width: 680, height: 150 } });
  const distinct = await page.evaluate(async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = new OffscreenCanvas(img.width, img.height); const g = c.getContext("2d")!; g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, img.width, img.height).data; const seen = new Set<number>();
    for (let i = 0; i < d.length; i += 4) seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    return seen.size;
  }, strip.toString("base64"));
  expect(distinct, "the uncovered strip shows fractal, not background").toBeGreaterThanOrEqual(500);
  await page.mouse.up();
  await idle(page);
  const r = await stop(page);
  expect(r.frames[0].kind).toBe("reprojected");
  const moved = (Number(r.end.centerY) - BUSY.centerY) / (200 * 3 / (756 * 300)); // plane y grows upward
  expect(moved, "the picture follows the finger, no momentum").toBeGreaterThan(0.99);
  expect(moved).toBeLessThan(1.01);
  expect(Number(r.end.centerX)).toBe(BUSY.centerX);
  expect(await fullRenders(page) - full).toBe(1);
});

async function tablet(browser: Browser) {
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true, screen: { width: 1180, height: 820 } });
  const page = await ctx.newPage();
  await open(page, "mandelbrot", BUSY);
  expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
  return { ctx, page };
}

contract("tablet: a two-finger pinch zooms about the fingers, shows the scaled picture while held, and settles", async ({ browser }) => {
  const { ctx, page } = await tablet(browser);
  const box = (await page.locator(".sim-view__canvas").boundingBox())!;
  const cx = Math.round(box.x + box.width / 2), cy = Math.round(box.y + box.height / 2);
  const old = await page.screenshot({ clip: { x: cx - 200, y: cy - 200, width: 400, height: 400 }, scale: "css" });
  const anchor = await planeAt(page, cx, cy);
  const full = await fullRenders(page);
  await record(page);
  const cdp = await ctx.newCDPSession(page);
  const pts = (d: number) => [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pts(50) });
  for (let d = 55; d <= 100; d += 5) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pts(d) }); await page.waitForTimeout(30); }
  await page.waitForTimeout(1500);
  const held = await fv(page, "view()");
  expect(held.zoom / 300, "zoom follows the finger spread").toBeGreaterThan(1.96);
  expect(held.zoom / 300).toBeLessThan(2.04);
  const now = await page.screenshot({ clip: { x: cx - 200, y: cy - 200, width: 400, height: 400 }, scale: "css" });
  const fit = await page.evaluate(async ([a, b]) => {
    const load = async (s: string) => { const img = new Image(); img.src = `data:image/png;base64,${s}`; await img.decode(); const c = new OffscreenCanvas(img.width, img.height); const g = c.getContext("2d")!; g.drawImage(img, 0, 0); return g.getImageData(0, 0, img.width, img.height).data; };
    const p = await load(a), q = await load(b), L = (d: Uint8ClampedArray, i: number) => (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
    let scaled = 0, unscaled = 0;
    for (let y = 0; y < 400; y += 1) for (let x = 0; x < 400; x += 1) {
      const i = (y * 400 + x) * 4, j = ((Math.round(199.5 + (y - 199.5) / 2)) * 400 + Math.round(199.5 + (x - 199.5) / 2)) * 4;
      scaled += Math.abs(L(q, i) - L(p, j)); unscaled += Math.abs(L(q, i) - L(p, i));
    }
    return { scaled: scaled / 160000, unscaled: unscaled / 160000 };
  }, [old.toString("base64"), now.toString("base64")] as const);
  expect(fit.scaled, "the held frame is the picture scaled about the fingers").toBeLessThan(0.6 * fit.unscaled);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await idle(page);
  const r = await stop(page);
  expect(r.frames[0].kind).toBe("reprojected");
  expect(r.end.zoom / 300).toBeGreaterThan(1.96);
  expect(r.end.zoom / 300).toBeLessThan(2.04);
  const after = await planeAt(page, cx, cy);
  expect(Math.abs(after.re - anchor.re) / after.s, "the point between the fingers stays put").toBeLessThan(1);
  expect(Math.abs(after.im - anchor.im) / after.s).toBeLessThan(1);
  expect(await fullRenders(page) - full).toBe(1);
  await ctx.close();
});

contract("tablet: a double-tap zooms in about the tap with a glide", async ({ browser }) => {
  const { ctx, page } = await tablet(browser);
  const box = (await page.locator(".sim-view__canvas").boundingBox())!;
  const x = Math.round(box.x + box.width * 0.4), y = Math.round(box.y + box.height * 0.6);
  const before = await planeAt(page, x, y);
  await record(page);
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(120);
  await page.touchscreen.tap(x, y);
  await idle(page);
  const r = await stop(page);
  glides(r.zooms, 300, 600);
  expect(close(r.end.zoom, 600)).toBe(true);
  const after = await planeAt(page, x, y);
  expect(Math.abs(after.re - before.re) / after.s).toBeLessThan(1);
  expect(Math.abs(after.im - before.im) / after.s).toBeLessThan(1);
  await ctx.close();
});

for (const slug of ["julia-set", "burning-ship"]) {
  contract(`${slug} glides too`, async ({ page }) => {
    await open(page, slug);
    const start = (await fv(page, "view()")).zoom as number;
    const box = (await page.locator(".sim-view__canvas").boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await record(page);
    await page.mouse.wheel(0, -100);
    await idle(page);
    const r = await stop(page);
    expect(r.frames[0].kind).toBe("reprojected");
    glides(r.zooms, start, start * NOTCH);
    expect(close(r.end.zoom, start * NOTCH)).toBe(true);
  });
}
// AUTOMETTA-CONTRACT-END
