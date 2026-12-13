import { test, expect, type Page } from "@playwright/test";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/195-mandelbrot-deep-zoom.md
const contract = process.env.DEEP_ZOOM === "195" ? test : test.skip;

// Views. I: the Misiurewicz point c = i, exact in any precision. S: a seahorse-valley
// boundary point given to 33 digits, far past what a double can hold at 1e20.
const I = { centerX: "0", centerY: "1", zoom: 1e30 };
const S = { centerX: "-0.743643887037158704752191506114774", centerY: "0.131825904205311970493132056385139", zoom: 1e20 };
const SHALLOW = { centerX: "-0.7436447860", centerY: "0.1318252536", zoom: 1e4 };
// Probe on 4a270fcf4 (float32 perturbation with rebasing against this BigInt reference):
// I at 1e30, counts 80 to 87, 46 distinct, all escape; S at 1e20, counts 8402 to 10702
// (5th to 95th percentile), 3719 distinct, 98.6% escape at a 12000 limit.
const FRAC = 256n;
const ONE = 1n << FRAC;

function fixed(s: string): bigint {
  const m = /^(-?)(\d+)(?:\.(\d*))?(?:e(-?\d+))?$/.exec(s);
  if (!m) throw new Error(`not a decimal: ${s}`);
  const digits = BigInt((m[2] + (m[3] ?? "")) || "0");
  const exp = Number(m[4] ?? 0) - (m[3] ?? "").length;
  const v = exp >= 0 ? digits * 10n ** BigInt(exp) * ONE : (digits * ONE) / 10n ** BigInt(-exp);
  return m[1] === "-" ? -v : v;
}

// Today's shader and kernel: an escape at exactly the limit counts as interior.
function escapeAt(cr: bigint, ci: bigint, max: number): number {
  let zr = 0n, zi = 0n;
  const four = 4n * ONE;
  for (let n = 1; n < max; n += 1) {
    const a = (zr * zr) >> FRAC, b = (zi * zi) >> FRAC;
    zi = ((zr * zi) >> (FRAC - 1n)) + ci;
    zr = a - b + cr;
    if (((zr * zr) >> FRAC) + ((zi * zi) >> FRAC) > four) return n;
  }
  return -1;
}

const abs = (v: bigint) => (v < 0n ? -v : v);

async function open(page: Page) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded195")) return;
    sessionStorage.setItem("seeded195", "1");
    localStorage.setItem("el:values:mandelbrot", JSON.stringify({ __format: 2, cycleSpeed: 0 }));
  });
  await page.goto("/#/mandelbrot");
  await expect.poll(() => page.evaluate(() => typeof (document.querySelector(".sim-view__canvas") as any)?.fractalView?.escape)).toBe("function");
  // Only the canvas paints or takes the pointer: overlays (About, HUD, chart) stay out of shots.
  await page.addStyleTag({ content: "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }" });
}

async function setAndSettle(page: Page, v: Record<string, string | number>) {
  return page.evaluate(async (next) => {
    const fv = (document.querySelector(".sim-view__canvas") as any).fractalView;
    fv.setView(next);
    const done = await Promise.race([fv.idle().then(() => true), new Promise((r) => setTimeout(() => r(false), 90_000))]);
    return { done, view: fv.view() };
  }, v);
}

// Samples the frame's own escape data and checks it against the BigInt reference.
async function judge(page: Page, cells = 40) {
  const data = await page.evaluate((count) => {
    const fv = (document.querySelector(".sim-view__canvas") as any).fractalView;
    const e = fv.escape();
    const it = e.iterations as ArrayLike<number>;
    const seen = new Set<number>(); let escaped = 0;
    for (let i = 0; i < it.length; i += 1) { seen.add(it[i]); if (it[i] > 0) escaped += 1; }
    const samples = [];
    for (let j = 0; j < count; j += 1) {
      const x = 2 + Math.floor((((j * 7919) % 997) / 997) * (e.width - 4));
      const y = 2 + Math.floor((((j * 104729) % 991) / 991) * (e.height - 4));
      samples.push({ x, y, got: it[y * e.width + x], p: e.point(x, y), right: e.point(x + 1, y), down: e.point(x, y + 1) });
    }
    const c = document.querySelector(".sim-view__canvas") as HTMLCanvasElement;
    const hx = Math.floor(e.width / 2), hy = Math.floor(e.height / 2);
    return { width: e.width, height: e.height, max: e.maxIterations, length: it.length, distinct: seen.size,
      escapedShare: escaped / it.length, samples, aspect: c.width / c.height, hx, hy,
      o: e.point(2, 2), ox: e.point(2 + hx, 2), oy: e.point(2, 2 + hy),
      mid: e.point(hx, hy), view: fv.view() };
  }, cells);
  let stable = 0, exact = 0;
  const misses: string[] = [];
  for (const s of data.samples) {
    const cr = fixed(s.p.re), ci = fixed(s.p.im);
    const eps = abs(fixed(s.right.re) - cr) / 1000n;
    const ref = escapeAt(cr, ci, data.max);
    const shifted = [[eps, 0n], [-eps, 0n], [0n, eps], [0n, -eps]].map(([a, b]) => escapeAt(cr + a, ci + b, data.max));
    if (shifted.some((v) => v !== ref)) continue;
    stable += 1;
    if (s.got === ref) exact += 1; else misses.push(`(${s.x},${s.y}) page ${s.got} reference ${ref}`);
  }
  // Spacing over half the grid: float32 rounding of single steps (today's shallow shader) averages out.
  const dx = fixed(data.ox.re) - fixed(data.o.re), dy = fixed(data.o.im) - fixed(data.oy.im);
  const spacing = dx / BigInt(data.hx), spacingIm = dy / BigInt(data.hy);
  console.log(`195 ${data.view.zoom}: ${data.width}x${data.height}, limit ${data.max}, stable ${stable} of ${data.samples.length}, exact ${exact}, distinct ${data.distinct}, escaped ${data.escapedShare.toFixed(3)}`);
  return { ...data, stable, exact, misses, spacing, spacingIm, dx, dy };
}

function expectFaithful(r: Awaited<ReturnType<typeof judge>>, zoom: number) {
  expect(r.length).toBe(r.width * r.height);
  expect(Math.abs(r.width / r.height - r.aspect) / r.aspect, "escape grid covers the canvas").toBeLessThan(0.02);
  // Mandelbrot maps the short side of the picture to 3 / zoom.
  const span = (Number((r.spacing * 10n ** 40n) / ONE) / 1e40) * Math.min(r.width, r.height) * zoom;
  expect(Math.abs(span - 3) / 3, "escape grid is the view on screen").toBeLessThan(0.02);
  expect(r.dx > 0n && r.dy > 0n, "re grows rightward and im upward, as the picture shows").toBe(true);
  expect(Number((abs(r.spacingIm - r.spacing) * 1000n) / r.spacing), "square cells").toBeLessThanOrEqual(1);
  const off = (s: string, t: string) => Number(((abs(fixed(s) - fixed(t))) * 1000n) / r.spacing) / 1000;
  expect(off(r.mid.re, r.view.centerX), "centre cell sits on the view centre").toBeLessThanOrEqual(1);
  expect(off(r.mid.im, r.view.centerY)).toBeLessThanOrEqual(1);
  expect(r.stable, "enough point-stable samples to judge").toBeGreaterThanOrEqual(20);
  expect(r.exact / r.stable, `stable samples match the reference: ${r.misses.join("; ")}`).toBeGreaterThanOrEqual(0.95);
}

contract("c = i at 1e30 matches arbitrary precision", async ({ page }) => {
  await open(page);
  const { done, view } = await setAndSettle(page, I);
  expect(done).toBe(true);
  expect(view.zoom).toBe(1e30);
  expect(fixed(view.centerX)).toBe(0n);
  expect(fixed(view.centerY)).toBe(ONE);
  const r = await judge(page);
  expectFaithful(r, 1e30);
  expect(r.escapedShare).toBeGreaterThanOrEqual(0.5);
  expect(r.distinct, "structure, not a flat field").toBeGreaterThanOrEqual(20);
});

contract("a 33-digit seahorse centre at 1e20 matches arbitrary precision", async ({ page }) => {
  await open(page);
  const { done, view } = await setAndSettle(page, S);
  expect(done).toBe(true);
  const r = await judge(page);
  const cell = r.spacing;
  expect(abs(fixed(view.centerX) - fixed(S.centerX)) * 1_000_000n, "centre kept to a millionth of a cell").toBeLessThanOrEqual(cell);
  expect(abs(fixed(view.centerY) - fixed(S.centerY)) * 1_000_000n).toBeLessThanOrEqual(cell);
  expectFaithful(r, 1e20);
  expect(r.escapedShare, "automatic detail reaches the escapes at this depth").toBeGreaterThanOrEqual(0.5);
  expect(r.distinct).toBeGreaterThanOrEqual(500);
});

contract("a drag at 1e30 moves the centre by a sub-double step, and a reload keeps it", async ({ page }) => {
  await open(page);
  expect((await setAndSettle(page, I)).done).toBe(true);
  const box = (await page.locator(".sim-view__canvas").boundingBox())!;
  const dims = await page.evaluate(() => { const c = document.querySelector(".sim-view__canvas") as HTMLCanvasElement; return { w: c.width, h: c.height, cssH: c.getBoundingClientRect().height }; });
  const x = box.x + box.width * 0.4, y = box.y + box.height * 0.4;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i += 1) { await page.mouse.move(x, y + i * 10); await page.waitForTimeout(30); }
  await page.waitForTimeout(400);
  await page.mouse.up();
  const after = await page.evaluate(async () => { const fv = (document.querySelector(".sim-view__canvas") as any).fractalView; await fv.idle(); return fv.view(); });
  expect(after.zoom).toBe(1e30);
  const expected = (100 * (dims.h / dims.cssH) * 3) / (Math.min(dims.w, dims.h) * 1e30);
  const moved = Number(((fixed(after.centerY) - ONE) * 10n ** 60n) / ONE) / 1e60; // plane y grows upward
  expect(moved / expected, "the centre moved by the dragged distance, picture following the finger").toBeGreaterThan(0.98);
  expect(moved / expected).toBeLessThan(1.02);
  expect(Number((abs(fixed(after.centerX)) * 10n ** 60n) / ONE) / 1e60).toBeLessThan(expected / 1000);
  await page.reload();
  await expect.poll(() => page.evaluate(() => typeof (document.querySelector(".sim-view__canvas") as any)?.fractalView?.view)).toBe("function");
  const reloaded = await page.evaluate(async () => { const fv = (document.querySelector(".sim-view__canvas") as any).fractalView; await fv.idle(); return fv.view(); });
  expect(reloaded.zoom).toBe(1e30);
  expect(fixed(reloaded.centerY)).toBe(fixed(after.centerY));
  expect(fixed(reloaded.centerX)).toBe(fixed(after.centerX));
});

contract("shallow views keep today's iteration rule and stay exact", async ({ page }) => {
  await open(page);
  // effectiveIterationLimit(128, zoom, true) on 4a270fcf4: 128, 446, 765, 1403. Exactness is
  // judged at 100, where today's float32 shader, emulated, passes this judge with every stable cell exact.
  for (const [zoom, limit] of [[1, 128], [100, 446], [1e4, 765], [1e8, 1403]] as const) {
    expect((await setAndSettle(page, { ...SHALLOW, zoom })).done).toBe(true);
    const r = await judge(page, zoom === 100 ? 40 : 8);
    expect(r.max, `limit at zoom ${zoom}`).toBe(limit);
    if (zoom === 100) expectFaithful(r, 100);
  }
});

contract("the zoom range is 1e30 for Mandelbrot and stays 1e8 for Julia and Burning Ship", async ({ page }) => {
  await open(page);
  const deep = await setAndSettle(page, { zoom: 1e31 });
  expect(deep.done).toBe(true);
  expect(deep.view.zoom).toBe(1e30);
  for (const slug of ["julia-set", "burning-ship"]) {
    await page.goto("about:blank");
    await page.goto(`/#/${slug}`);
    await expect.poll(() => page.evaluate(() => typeof (document.querySelector(".sim-view__canvas") as any)?.fractalView)).toBe("object");
    await expect(page.locator('[data-param-key="zoom"]')).toHaveAttribute("max", "100000000");
    const v = await page.evaluate(() => (document.querySelector(".sim-view__canvas") as any).fractalView.setView({ zoom: 1e30 }));
    expect(v.zoom).toBe(1e8);
  }
});

contract("tablet tier: c = i at 1e30 matches arbitrary precision", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true, screen: { width: 1180, height: 820 } });
  const page = await ctx.newPage();
  await open(page);
  expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
  expect((await setAndSettle(page, I)).done).toBe(true);
  const r = await judge(page);
  expectFaithful(r, 1e30);
  expect(r.distinct).toBeGreaterThanOrEqual(20);
  await ctx.close();
});
// AUTOMETTA-CONTRACT-END
