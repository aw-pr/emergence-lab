import { test, expect, type Page } from "@playwright/test";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/201-fractal-sticky-zoom.md
const contract = process.env.STICKY_ZOOM === "201" ? test : test.skip;

// On 4a270fcf4 at 1280x756 the direct shader draws up to a zoom of 39682.5 (3 / (756 x 1e-7));
// beyond it the slow CPU kernel draws, and data-fractal-renderer is no longer "gpu-fragment".
const GPU_LIMIT = 3 / (756 * 1e-7);
const START: Record<string, { centerX: number; centerY: number; zoom: number }> = {
  mandelbrot: { centerX: -0.745, centerY: 0.113, zoom: 1 },
  "julia-set": { centerX: 0.1, centerY: 0.1, zoom: 1.45 },
  "burning-ship": { centerX: -1.755, centerY: -0.03, zoom: 14 },
};
interface View { centerX: string; centerY: string; zoom: number }

async function open(page: Page, slug: string, seed: Record<string, number> = START[slug]) {
  await page.addInitScript(([s, v]) => {
    if (sessionStorage.getItem(`seeded201:${s}`)) return;
    sessionStorage.setItem(`seeded201:${s}`, "1");
    localStorage.setItem(`el:values:${s}`, JSON.stringify({ __format: 2, ...v }));
  }, [slug, seed] as const);
  await page.goto(`/#/${slug}`);
  await expect.poll(() => page.evaluate(() => typeof (document.querySelector(".sim-view__canvas") as any)?.fractalView)).toBe("object");
  await idle(page);
  // Only the canvas paints or takes the pointer; the HUD is pressed by dispatched event while hidden.
  await page.addStyleTag({ content: "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }" });
}

async function idle(page: Page) {
  expect(await page.evaluate(async () => {
    const h = (document.querySelector(".sim-view__canvas") as any).fractalView;
    return Promise.race([h.idle().then(() => "idle"), new Promise((r) => setTimeout(() => r("busy"), 90_000))]);
  })).toBe("idle");
}

const view = (page: Page) => page.evaluate(() => (document.querySelector(".sim-view__canvas") as any).fractalView.view() as View);
const toggle = (page: Page) => page.locator('.fractal-hud button[aria-label="Keep zooming"]');
async function press(page: Page) {
  await expect(toggle(page), "one Keep zooming toggle in the HUD").toHaveCount(1);
  await toggle(page).dispatchEvent("click");
}

async function expectRunning(page: Page, past: number) {
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
  const z0 = (await view(page)).zoom;
  await expect.poll(async () => (await view(page)).zoom, { timeout: 60_000 }).toBeGreaterThan(z0 * past);
}

// Stopped: unpressed, settled and committed, and still after a further second.
async function expectStopped(page: Page, what: string) {
  await expect(toggle(page), `${what}: the toggle reads unpressed`).toHaveAttribute("aria-pressed", "false");
  await idle(page);
  const v = await view(page);
  const near = (a: number, b: number) => Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(b));
  for (const k of ["zoom", "centerX", "centerY"] as const) {
    expect(near(Number(await page.locator(`[data-param-key="${k}"]`).inputValue()), Number(v[k])), `${what}: ${k} committed`).toBe(true);
  }
  await expect(page.locator(".sim-view__canvas")).toHaveAttribute("data-render-quality", "full");
  await page.waitForTimeout(1000);
  expect(await view(page), `${what}: nothing moves after the stop`).toEqual(v);
  console.log(`201 ${what}: stopped at zoom ${v.zoom.toPrecision(6)}`);
  return v;
}

for (const slug of Object.keys(START)) {
  contract(`the toggle starts a zoom that keeps going, and stops it: ${slug}`, async ({ page }) => {
    await open(page, slug);
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
    const start = await view(page);
    await press(page);
    await expectRunning(page, 2);
    const at = () => page.evaluate(() => [performance.now(), (document.querySelector(".sim-view__canvas") as any).fractalView.view().zoom] as [number, number]);
    const [t1, z1] = await at();
    await expect.poll(async () => (await view(page)).zoom, { timeout: 30_000 }).toBeGreaterThan(z1);
    await page.waitForTimeout(500);
    const [t2, z2] = await at();
    await press(page);
    const v = await expectStopped(page, `${slug} toggle`);
    console.log(`201 ${slug}: measured ${(Math.log2(z2 / z1) / ((t2 - t1) / 1000)).toFixed(2)} doublings a second (reported, not judged)`);
    expect(v.zoom).toBeGreaterThan(start.zoom * 2);
    expect([Number(v.centerX), Number(v.centerY)], "it zooms about the centre").toEqual([Number(start.centerX), Number(start.centerY)]);
    await page.reload();
    await expect.poll(() => page.evaluate(() => typeof (document.querySelector(".sim-view__canvas") as any)?.fractalView)).toBe("object");
    const r = await view(page);
    expect([Number(r.centerX), Number(r.centerY), r.zoom], "the stopped view was stored").toEqual([Number(v.centerX), Number(v.centerY), v.zoom]);
  });
}

contract("a drag steers while it keeps zooming", async ({ page }) => {
  await open(page, "mandelbrot");
  await press(page);
  await expectRunning(page, 2);
  const box = (await page.locator(".sim-view__canvas").boundingBox())!;
  const before = await view(page);
  await page.mouse.move(box.x + 600, box.y + 300);
  await page.mouse.down();
  for (let i = 1; i <= 10; i += 1) { await page.mouse.move(box.x + 600, box.y + 300 + i * 20); await page.waitForTimeout(30); }
  await page.mouse.up();
  const after = await view(page);
  // A downward drag raises the centre (plane y grows upward), by at least the dragged pixels at the latest zoom.
  const moved = (Number(after.centerY) - Number(before.centerY)) / (3 / (756 * after.zoom));
  console.log(`201 drag: moved ${moved.toFixed(1)} px at the final zoom`);
  expect(moved, "the drag moved the centre").toBeGreaterThan(190);
  expect(Math.abs(Number(after.centerX) - Number(before.centerX)) / (3 / (756 * after.zoom))).toBeLessThan(1);
  await expect(toggle(page), "the drag does not stop it").toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await view(page)).zoom, { timeout: 30_000 }).toBeGreaterThan(after.zoom);
  await press(page);
  await expectStopped(page, "after a drag");
});

contract("Escape, a click, a wheel notch, Home and the key each stop it", async ({ page }) => {
  await open(page, "mandelbrot");
  const box = (await page.locator(".sim-view__canvas").boundingBox())!;
  const cx = Math.round(box.x + box.width * 0.6), cy = Math.round(box.y + box.height * 0.3);
  const stops: [string, () => Promise<void>][] = [
    ["Escape", () => page.keyboard.press("Escape")],
    ["a click", () => page.mouse.click(cx, cy)],
    ["a wheel notch", async () => { await page.mouse.move(cx, cy); await page.mouse.wheel(0, -100); }],
    ["the key, with Shift", () => page.keyboard.press("Shift+Z")],
    ["Home", () => page.locator('.fractal-hud button[aria-label="Reset fractal view"]').dispatchEvent("click")],
  ];
  for (const [what, stop] of stops) {
    await page.keyboard.press("z");
    await expectRunning(page, 1.2);
    await stop();
    const v = await expectStopped(page, what);
    if (what === "Home") expect([Number(v.centerX), Number(v.centerY), v.zoom]).toEqual([-0.5, 0, 1]);
  }
});

contract("it stops by itself before the slow CPU path", async ({ page }) => {
  await open(page, "julia-set", { centerX: 0.1, centerY: 0.1, zoom: 2e4 });
  // Sample the renderer on every animation frame while the toggle reads pressed.
  await page.evaluate(() => {
    const c = document.querySelector(".sim-view__canvas") as HTMLCanvasElement, w = window as any;
    const b = document.querySelector('.fractal-hud button[aria-label="Keep zooming"]');
    w.__r201 = { seen: [] as string[], run: true };
    const tick = () => { if (b?.getAttribute("aria-pressed") === "true") w.__r201.seen.push(String(c.dataset.fractalRenderer)); if (w.__r201.run) requestAnimationFrame(tick); };
    tick();
  });
  await press(page);
  await expect.poll(async () => await toggle(page).getAttribute("aria-pressed"), { timeout: 60_000 }).toBe("false");
  const v = await expectStopped(page, "at the GPU limit");
  expect(v.zoom, "it zoomed").toBeGreaterThan(2e4 * 1.5);
  expect(v.zoom, "it stopped where the GPU still draws").toBeLessThanOrEqual(GPU_LIMIT * (1 + 1e-9));
  await expect(page.locator(".sim-view__canvas")).toHaveAttribute("data-fractal-renderer", "gpu-fragment");
  const seen: string[] = await page.evaluate(() => { const w = window as any; w.__r201.run = false; return w.__r201.seen; });
  console.log(`201 julia dive: ${seen.length} frames sampled while running`);
  expect(seen.length, "sampled while it ran").toBeGreaterThanOrEqual(1);
  expect(seen.filter((r) => r !== "gpu-fragment"), "every frame of the dive was drawn on the GPU").toEqual([]);
});

contract("nothing zooms by itself unless started, and other sims have no toggle", async ({ page }) => {
  await open(page, "mandelbrot");
  const v = await view(page);
  await page.waitForTimeout(1500);
  expect(await view(page), "no input, no change").toEqual(v);
  await page.goto("about:blank");
  await page.goto("/#/gray-scott");
  await expect(page.locator(".sim-view__canvas")).toHaveAttribute("data-renderer", /webgl2|canvas2d/);
  await page.waitForTimeout(1500);
  await expect(page.locator('[aria-label="Keep zooming"]')).toHaveCount(0);
});
// AUTOMETTA-CONTRACT-END
