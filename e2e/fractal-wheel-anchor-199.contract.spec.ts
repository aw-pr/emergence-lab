import { test, expect, type Page } from "@playwright/test";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/199-fractal-wheel-anchor.md
const contract = process.env.WHEEL_ANCHOR === "199" ? test : test.skip;

const NOTCH = Math.exp(0.25); // today's wheel step for deltaY -100 (pixel mode), kept
// Views well inside every centre and zoom bound, so no step here meets a clamp.
const VIEWS: Record<string, { centerX: number; centerY: number; zoom: number }> = {
  mandelbrot: { centerX: -0.745, centerY: 0.113, zoom: 300 },
  "julia-set": { centerX: 0, centerY: 0, zoom: 1.45 },
  "burning-ship": { centerX: -1.755, centerY: -0.03, zoom: 14 },
};

async function open(page: Page, slug: string) {
  await page.addInitScript(([s, v]) => {
    if (sessionStorage.getItem(`seeded199:${s}`)) return;
    sessionStorage.setItem(`seeded199:${s}`, "1");
    localStorage.setItem(`el:values:${s}`, JSON.stringify({ __format: 2, cycleSpeed: 0, ...v }));
  }, [slug, VIEWS[slug]] as const);
  await page.goto(`/#/${slug}`);
  await expect(page.locator(".sim-view__canvas")).toHaveAttribute("data-render-quality", "full");
  // Only the canvas paints or takes the pointer; the HUD is pressed by dispatched event while hidden.
  await page.addStyleTag({ content: "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }" });
}

// The view as the parameter inputs hold it (about 15 significant digits).
async function view(page: Page) {
  const read = async (k: string) => Number(await page.locator(`[data-param-key="${k}"]`).inputValue());
  return { centerX: await read("centerX"), centerY: await read("centerY"), zoom: await read("zoom") };
}

async function settleAt(page: Page, zoom: number) {
  await expect.poll(async () => Math.abs((await view(page)).zoom / zoom - 1), { timeout: 30_000 }).toBeLessThan(1e-12);
  await expect(page.locator(".sim-view__canvas")).toHaveAttribute("data-render-quality", "full");
  return view(page);
}

// The plane point the picture shows at a CSS position: device pixel i spans [i, i + 1) and is
// drawn for index i of the slug's grid mapping, with rows counted from the bottom (plane y grows
// upward on screen). Returns the point and the plane size of one device pixel on each axis.
async function shown(page: Page, slug: string, v: { centerX: number; centerY: number; zoom: number }, cx: number, cy: number) {
  const g = await page.locator(".sim-view__canvas").evaluate((c: HTMLCanvasElement) => { const r = c.getBoundingClientRect(); return { W: c.width, H: c.height, left: r.left, top: r.top, k: c.width / r.width }; });
  const x = (cx - g.left) * g.k - 0.5, y = g.H - 0.5 - (cy - g.top) * g.k;
  if (slug === "mandelbrot") {
    const s = 3 / (Math.min(g.W, g.H) * v.zoom);
    return { re: v.centerX + (x - (g.W - 1) / 2) * s, im: v.centerY + (y - (g.H - 1) / 2) * s, sx: s, sy: s };
  }
  if (slug === "julia-set") {
    const vh = 3 / v.zoom, vw = vh * (g.W / g.H), sx = vw / (g.W - 1), sy = vh / (g.H - 1);
    return { re: v.centerX - vw / 2 + x * sx, im: v.centerY - vh / 2 + y * sy, sx, sy };
  }
  const vw = 3.4 / v.zoom, vh = vw * (g.H / g.W);
  return { re: v.centerX + (x / (g.W - 1) - 0.5) * vw, im: v.centerY + (y / (g.H - 1) - 0.5) * vh, sx: vw / (g.W - 1), sy: vh / (g.H - 1) };
}

// On 4a270fcf4 a notch at (0.75, 0.25) moves the shown point 107 device pixels in y (the
// zoom anchors the point mirrored across the horizontal centre line). The one-pixel limit is
// set to reject that mirror, not to police a half-pixel convention (0.142 px on the base).
async function expectAnchored(page: Page, slug: string, before: { re: number; im: number }, v: { centerX: number; centerY: number; zoom: number }, cx: number, cy: number, what: string) {
  const after = await shown(page, slug, v, cx, cy);
  const drift = [(after.re - before.re) / after.sx, (after.im - before.im) / after.sy];
  console.log(`199 ${slug} ${what} at (${cx}, ${cy}): drift ${drift.map((d) => d.toFixed(3)).join(", ")} px`);
  expect(Math.abs(drift[0]), `${what}: x drift in device pixels`).toBeLessThan(1);
  expect(Math.abs(drift[1]), `${what}: y drift in device pixels`).toBeLessThan(1);
}

for (const slug of Object.keys(VIEWS)) {
  contract(`a wheel notch keeps the shown point under the pointer: ${slug}`, async ({ page }) => {
    await open(page, slug);
    const box = (await page.locator(".sim-view__canvas").boundingBox())!;
    let v = await view(page);
    expect(v.zoom).toBe(VIEWS[slug].zoom);
    const steps = [[0.75, 0.25, -100], [0.25, 0.75, -100], ...(slug === "mandelbrot" ? [[0.75, 0.25, 100]] : [])];
    for (const [fx, fy, dy] of steps) {
      const cx = Math.round(box.x + box.width * fx), cy = Math.round(box.y + box.height * fy);
      const before = await shown(page, slug, v, cx, cy);
      await page.mouse.move(cx, cy);
      await page.mouse.wheel(0, dy);
      const next = await settleAt(page, dy < 0 ? v.zoom * NOTCH : v.zoom / NOTCH);
      await expectAnchored(page, slug, before, next, cx, cy, dy < 0 ? "wheel in" : "wheel out");
      v = next;
    }
  });
}

contract("a Safari gesture zoom keeps the shown point under the fingers", async ({ page }) => {
  await open(page, "mandelbrot");
  const box = (await page.locator(".sim-view__canvas").boundingBox())!;
  const cx = Math.round(box.x + box.width * 0.3), cy = Math.round(box.y + box.height * 0.2);
  const v = await view(page);
  const before = await shown(page, "mandelbrot", v, cx, cy);
  await page.locator(".sim-view__canvas").evaluate((c, [x, y]) => {
    const fire = (type: string, scale: number) => {
      const e = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperties(e, { scale: { value: scale }, clientX: { value: x }, clientY: { value: y } });
      c.dispatchEvent(e);
    };
    fire("gesturestart", 1);
    fire("gesturechange", 1.25);
    fire("gestureend", 1.25);
  }, [cx, cy]);
  const after = await settleAt(page, 300 * 1.25);
  await expectAnchored(page, "mandelbrot", before, after, cx, cy, "gesture");
});

contract("the HUD, the drag and the step per notch are unchanged", async ({ page }) => {
  await open(page, "mandelbrot");
  await page.locator('.fractal-hud button[aria-label="Zoom in"]').dispatchEvent("click");
  let v = await settleAt(page, 600);
  expect([v.centerX, v.centerY, v.zoom], "the HUD zooms about the centre").toEqual([-0.745, 0.113, 600]);
  await page.locator('.fractal-hud button[aria-label="Zoom out"]').dispatchEvent("click");
  v = await settleAt(page, 300);
  expect([v.centerX, v.centerY, v.zoom], "and back out about the centre").toEqual([-0.745, 0.113, 300]);
  const box = (await page.locator(".sim-view__canvas").boundingBox())!;
  await page.mouse.move(box.x + 600, box.y + 300);
  await page.mouse.down();
  for (let i = 1; i <= 10; i += 1) { await page.mouse.move(box.x + 600, box.y + 300 + i * 20); await page.waitForTimeout(30); }
  await page.mouse.up();
  await expect.poll(async () => (await view(page)).centerY, { timeout: 30_000 }).not.toBe(0.113);
  v = await view(page);
  const moved = (v.centerY - 0.113) / (200 * 3 / (756 * 300)); // a downward drag raises the centre
  expect(moved, "the drag moves the centre by the dragged distance, as today").toBeGreaterThan(0.99);
  expect(moved).toBeLessThan(1.01);
  expect(v.centerX).toBe(-0.745);
  expect(v.zoom).toBe(300);
});
// AUTOMETTA-CONTRACT-END
