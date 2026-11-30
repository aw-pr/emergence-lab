import { test, expect, type Page, type Locator, type Browser } from "@playwright/test";
import { join } from "node:path";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/170-metrics-chart.md
const contract = process.env.METRICS_CHART === "170" ? test : test.skip;
const LOOK = join(process.cwd(), "state/uat/170-metrics-chart/look");
const KEYS = ["magnetisation", "energy"];
const LABELS = ["Magnetisation", "Energy per spin"];
const CAPACITY = 512;
const STORE = "el:values:ising-model";
// Card 170, criterion 6.
const ISING_GOLDEN = "ea4771fb5e5cd125455edd01325db1bdae1a0d2ddddaa93f5232e9c429e6b978";
const FURNITURE = [".sim-view__legend", ".sim-view__sidebar-tab", ".sim-view__controls-hint", ".sim-view__pills", ".sim-view__immersive-exit", ".sim-view__drawer-handle"];
const CANVAS = { x: 0, y: 44, width: 1440, height: 856 };
type Box = { x: number; y: number; width: number; height: number };
type S = Page | Locator;

const chart = (s: S) => s.locator("[data-metrics-chart]");
const label = (s: S, key: string) => chart(s).locator(`[data-metric-label="${key}"]`);
const shot = (p: Page, name: string) => p.screenshot({ path: join(LOOK, `${name}.png`) });
const btn = (s: S, name: string) => s.getByRole("button", { name, exact: true });
const overlap = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const box = async (l: Locator): Promise<Box> => (await l.boundingBox())!;
const same = (a: Box, b: Box, what: string) => expect(Math.max(...(["x", "y", "width", "height"] as const).map((k) => Math.abs(a[k] - b[k]))), what).toBeLessThanOrEqual(1);
async function openSim(page: Page, slug: string) {
  await page.goto(`/#/${slug}`);
  await expect(page.locator(".sim-view__canvas")).toBeVisible();
  await expect.poll(() => page.locator(".sim-view__canvas").getAttribute("data-render-size")).toMatch(/^\d+x\d+$/);
  await page.waitForTimeout(800);
}
async function closeAbout(s: S) {
  await expect(btn(s, "About")).toHaveAttribute("aria-expanded", "true");
  await btn(s, "About").click();
  await expect(btn(s, "About")).toHaveAttribute("aria-expanded", "false");
}
function hist(s: S) {
  return chart(s).evaluate((el) => {
    const h = (el as any).metricsHistory;
    return { count: h.count, stride: h.stride, times: h.times() as number[], data: h.values() as number[][] };
  });
}
function line(s: S, key: string) {
  return chart(s).locator(`[data-metric-line="${key}"]`).evaluate((el) => {
    const g = el as unknown as SVGGeometryElement, len = g.getTotalLength(), m = g.getScreenCTM()!, b = g.getBBox(), s = g.ownerSVGElement!.getBoundingClientRect();
    const at = (l: number) => { const p = g.getPointAtLength(l); return { x: p.x * m.a + p.y * m.c + m.e, y: p.x * m.b + p.y * m.d + m.f }; };
    return { len, first: at(0), last: at(len), top: b.x * m.b + b.y * m.d + m.f, height: b.height * m.d, plotTop: s.top, plotHeight: s.height };
  });
}
async function clear(s: S, c: Box, what: string) {
  const st = await box(s.locator(".sim-view__stage")), cx = st.x + st.width / 2, cy = st.y + st.height / 2;
  expect(cx >= c.x && cx <= c.x + c.width && cy >= c.y && cy <= c.y + c.height, `${what}: centre`).toBe(false);
  for (const sel of FURNITURE) for (const el of await s.locator(sel).all()) {
    if (await el.isVisible()) expect(overlap(c, await box(el)), `${what}: ${sel}`).toBe(false);
  }
  const lg = await box(s.locator(".sim-view__legend"));
  const gap = lg.y - (c.y + c.height);
  expect(gap >= -1 && gap <= 24 && Math.abs(c.x - lg.x) <= 2, `${what}: above the legend`).toBe(true);
}
async function collapsed(s: S) {
  await expect(s.locator(".sim-view__stage [data-metrics-chart]")).toHaveCount(1);
  await expect(chart(s)).toHaveAttribute("data-expanded", "false");
  await expect(btn(chart(s), "Show chart")).toHaveAttribute("aria-expanded", "false");
  await expect(chart(s).locator("[data-metric-line]:visible")).toHaveCount(0);
  const c = await box(chart(s));
  expect(c.width <= 160 && c.height <= 48, "collapsed size").toBe(true);
  return c;
}
async function expand(s: S, tap = false) {
  await (tap ? btn(chart(s), "Show chart").tap() : btn(chart(s), "Show chart").click());
  await expect(chart(s)).toHaveAttribute("data-expanded", "true");
  await expect(btn(chart(s), "Hide chart")).toHaveAttribute("aria-expanded", "true");
  await expect(chart(s).locator("[data-metric-line]")).toHaveCount(2);
  for (const [i, key] of KEYS.entries()) await expect(label(s, key)).toContainText(LABELS[i]);
  await expect.poll(async () => (await hist(s)).data[0].length).toBeGreaterThanOrEqual(10);
  return box(chart(s));
}
async function pause(page: Page) {
  await btn(page, "Pause").click();
  await expect(btn(page, "Play")).toBeVisible();
  await page.waitForTimeout(300);
}
const iter = async (p: Page) => Number((await p.locator(".controls__iteration").textContent())!.replace(/\D/g, ""));
async function run(page: Page, values: Record<string, number | string> | null) {
  await page.goto("/");
  await page.evaluate(([k, v]) => (v ? localStorage.setItem(k, v) : localStorage.removeItem(k)), [STORE, values && JSON.stringify({ __format: 2, ...values })]);
  await openSim(page, "ising-model");
  await closeAbout(page);
  await btn(page, "Show controls").click();
  await expand(page);
}
async function known(page: Page, initialState: string, shown: string[]) {
  await run(page, { temperature: 0.1, coupling: 1.5, externalField: 0.5, initialState });
  await expect.poll(async () => (await hist(page)).count).toBeGreaterThanOrEqual(20);
  await pause(page);
  for (const [i, key] of KEYS.entries()) await expect(label(page, key)).toContainText(shown[i]);
  return { h: await hist(page), m: await line(page, "magnetisation"), e: await line(page, "energy") };
}
async function ctx(browser: Browser, baseURL?: string, o = {}) {
  const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 }, ...o });
  return { context, page: await context.newPage() };
}

contract("170 hook-less sims", async ({ page }) => {
  for (const slug of ["game-of-life", "boids"]) {
    await openSim(page, slug);
    await expect(chart(page), `${slug}: no chart`).toHaveCount(0);
    same(await box(page.locator(".sim-view__canvas")), CANVAS, `${slug} canvas`);
    if (slug === "boids") await shot(page, "no-metrics-boids");
  }
});

contract("170 pure module", async ({ page }) => {
  await page.goto("/");
  const r = await page.evaluate(async () => {
    const M = await import("/src/app/metricsHistory.ts" as string);
    const h = new M.MetricsHistory(2), snap = () => ({ count: h.count, stride: h.stride, times: h.times(), values: h.values() });
    for (let n = 0; n <= 512; n += 1) h.push([n, -2 * n]);
    const at513 = snap();
    for (let n = 513; n < 5000; n += 1) h.push([n, -2 * n]);
    h.push([Number.NaN, 0]);
    const at5000 = snap();
    const latest = h.latest();
    h.clear();
    const q = new M.MetricsHistory(2, 4);
    for (let n = 0; n < 10; n += 1) q.push([n, 0]);
    q.push([1, Number.NaN]);
    const f = (featured?: boolean) => ({ key: "a", label: "A", ...(featured === undefined ? {} : { featured }) });
    const d = (key: string, live?: boolean) => ({ key, label: key, type: "number", default: 1, ...(live ? { live } : {}) });
    const L = [d("rate", true), d("size")], N = [d("rate"), d("size")], p = { rate: 1, size: 2, seed: 5 };
    const re = (schema: object[], next: object, grid = false) => M.historyOnReinit(schema, p, { ...p, ...next }, grid);
    return { at513, at5000, latest, cleared: { ...snap(), latest: h.latest() },
      small: [q.count, q.stride, q.times(), q.values()[0], q.latest()],
      reinit: [re(L, { rate: 3 }), re(L, { size: 4 }), re(L, { rate: 3, size: 4 }), re(L, { rate: 3 }, true), re(L, { seed: 6 }), re(N, { rate: 3 }), re(N, {})],
      opening: [M.chartOpening(undefined), M.chartOpening([]), M.chartOpening([f(), f(false)]), M.chartOpening([f(false), f(true)])] };
  });
  const near = (a: number, b: number) => Math.abs(a - b) <= 1e-3;
  const a = r.at513, b = r.at5000;
  expect([a.count, a.stride, a.times.length, a.times[0], a.times[256]]).toEqual([513, 2, 257, 0, 512]);
  expect([b.count, b.stride, b.times.length, b.times[0], b.times[1], b.times[312]]).toEqual([5000, 16, 313, 0, 16, 4992]);
  expect(near(a.values[0][0], 0.5) && near(a.values[0][256], 512) && near(b.values[0][0], 7.5) && near(b.values[1][0], -15) && near(b.values[0][312], 4995.5), "means").toBe(true);
  expect(r.latest).toEqual([4999, -9998]);
  expect([r.cleared.count, r.cleared.stride, r.cleared.times.length, r.cleared.values.flat().length, r.cleared.latest]).toEqual([0, 1, 0, 0, null]);
  expect(r.small).toEqual([10, 4, [0, 4, 8], [1.5, 5.5, 8.5], [9, 0]]);
  expect(r.opening).toEqual(["none", "none", "collapsed", "expanded"]);
  expect(r.reinit).toEqual(["keep", "clear", "clear", "clear", "clear", "clear", "clear"]);
});

contract("170 Ising kernel metrics", async ({ page }) => {
  await page.goto("/");
  const r = await page.evaluate(async () => {
    const { IsingModelKernel: K } = await import("/src/sims/ising-model/kernel.ts" as string);
    const hex = async (a: Float32Array) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", a.slice().buffer))).map((b) => b.toString(16).padStart(2, "0")).join("");
    const stepped = (sample: boolean) => {
      const k = new K(), out = new Float32Array(2);
      k.init(64, 48, { seed: 7 });
      for (let i = 0; i < 50; i += 1) { k.step(1 / 60); if (sample) k.readMetrics(out); }
      return k;
    };
    const plain = stepped(false);
    const out: Record<string, unknown> = { plain: await hex(plain.readState()), schema: new K().metricSchema ?? null };
    if (typeof plain.readMetrics !== "function") return out;
    const read = (k: { readMetrics(o: Float32Array): void }) => { const o = new Float32Array(2); k.readMetrics(o); return Array.from(o); };
    const down = new K(); down.init(40, 30, { seed: 3, temperature: 0.1, initialState: "down" });
    const downRead = read(down);
    down.applyImpulse(20, 15, 100, 1);
    return { ...out, sampled: await hex(stepped(true).readState()), downRead, afterImpulse: read(down) };
  }) as Record<string, number[] | string | null>;
  expect(r.plain, "stepping unchanged").toBe(ISING_GOLDEN);
  expect(JSON.parse(JSON.stringify(r.schema))).toEqual([{ key: "magnetisation", label: "Magnetisation" }, { key: "energy", label: "Energy per spin" }]);
  expect(r.sampled, "sampled").toBe(ISING_GOLDEN);
  expect(r.downRead).toEqual([-1, -2]);
  expect(r.afterImpulse, "after applyImpulse").toEqual([1, -2]);
});

contract("170 Ising collapsed, then expanded", async ({ page }) => {
  await openSim(page, "ising-model");
  await shot(page, "collapsed-desktop");
  same(await box(page.locator(".sim-view__canvas")), CANVAS, "Ising canvas");
  await clear(page, await collapsed(page), "collapsed");
  await closeAbout(page);
  const furniture = FURNITURE.slice(0, 2).concat(".sim-view__canvas").map((sel) => page.locator(sel));
  const before = await Promise.all(furniture.map(box));
  const c = await expand(page);
  expect(c.width <= 360 && c.height <= 200, "expanded size").toBe(true);
  await clear(page, c, "expanded");
  (await Promise.all(furniture.map(box))).forEach((b, i) => same(b, before[i], `no layout shift ${i}`));
  await page.waitForTimeout(3000);
  await shot(page, "expanded-desktop");
});

contract("170 values, sampling, whole run, reset", async ({ page }) => {
  const up = await known(page, "up", ["1.00", "-3.50"]);
  expect(new Set(up.h.data[0]), "all-up magnetisation").toEqual(new Set([1]));
  expect(new Set(up.h.data[1]), "all-up energy").toEqual(new Set([-3.5]));
  const down = await known(page, "down", ["-1.00", "-2.50"]);
  expect(new Set(down.h.data[0]), "all-down magnetisation").toEqual(new Set([-1]));
  expect(new Set(down.h.data[1]), "all-down energy").toEqual(new Set([-2.5]));
  const top = up.m.plotTop, extent = up.m.plotHeight, left = up.m.first.x, right = up.m.last.x;
  expect(extent >= 60 && right - left >= 240, `plot ${right - left}x${extent}`).toBe(true);
  for (const k of [up, down]) {
    for (const l of [k.m, k.e]) {
      expect(l.height, "flat line").toBeLessThan(1);
      expect(Math.abs(l.first.y - (top + extent / 2)), "mid-height").toBeLessThanOrEqual(0.1 * extent);
    }
  }

  await run(page, null);
  await btn(page, "Reset").click();
  await expect.poll(async () => (await hist(page)).count, { timeout: 240_000 }).toBeGreaterThan(CAPACITY + 64);
  await pause(page);
  const h2 = await hist(page), m2 = await line(page, "magnetisation"), e2 = await line(page, "energy"), n2 = h2.data[0].length;
  expect(h2.count, "per frame").toBe(await iter(page));
  expect(n2 <= CAPACITY && h2.stride >= 2 && h2.times[0] === 0, `${n2}, ${h2.stride}, ${h2.times[0]}`).toBe(true);
  expect(Math.abs(m2.first.x - left) <= 1.5 && Math.abs(m2.last.x - right) <= 1.5, "spans").toBe(true);
  expect(Math.max(...h2.data[1]) - Math.min(...h2.data[1]) >= 0.3 && e2.height >= 0.8 * extent, "energy").toBe(true);
  const mLast = h2.data[0][n2 - 1], mLo = Math.min(...h2.data[0]), mHi = Math.max(...h2.data[0]);
  expect(mHi > mLo && m2.height >= 0.8 * extent, "magnetisation fills the plot").toBe(true);
  expect(Math.abs(m2.last.y - (m2.top + ((mHi - mLast) / (mHi - mLo)) * m2.height)), "newest point").toBeLessThanOrEqual(1.5 + 0.02 * extent);
  await btn(page, "Reset").click();
  await page.waitForTimeout(300);
  expect((await hist(page)).data.map((d) => d.length), "reset clears").toEqual([0, 0]);
  expect(await iter(page)).toBe(0);
  for (const l of await chart(page).locator("[data-metric-line]").all()) expect(await l.evaluate((el) => (el as any).getTotalLength())).toBe(0);
});

contract("170 embedded", async ({ page }) => {
  await page.setViewportSize({ width: 1372, height: 879 });
  await page.route("**/metrics-embed-170", (route) => route.fulfill({ contentType: "text/html",
    body: '<!doctype html><body style="margin:0"><div style="height:98px"></div><div id="embed" style="height:781px"></div>' }));
  await page.goto("/metrics-embed-170");
  await page.evaluate(async () => {
    (await import("/src/app/element.ts" as string)).defineLabElement();
    const lab = document.createElement("emergence-lab-sim");
    lab.setAttribute("sim", "ising-model");
    document.getElementById("embed")!.append(lab);
  });
  const lab = page.locator("emergence-lab-sim");
  await expect(lab.locator(".sim-view__canvas")).toBeVisible();
  await expect(lab.locator(".sim-view__bar")).toHaveCount(0);
  await clear(lab, await collapsed(lab), "embedded collapsed");
  await closeAbout(lab);
  await clear(lab, await expand(lab), "embedded expanded");
  await page.waitForTimeout(2000);
  await shot(page, "embedded-expanded");
  await page.evaluate(() => document.querySelector("emergence-lab-sim")!.setAttribute("sim", "game-of-life"));
  await page.waitForTimeout(1500);
  await expect(lab.locator(".sim-view__canvas")).toBeVisible();
  await expect(chart(lab)).toHaveCount(0);
});

contract("170 phone width and immersive", async ({ browser, baseURL }) => {
  const phone = await ctx(browser, baseURL, { viewport: { width: 390, height: 844 }, screen: { width: 790, height: 1244 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await openSim(phone.page, "ising-model");
  await clear(phone.page, await collapsed(phone.page), "phone collapsed");
  await shot(phone.page, "phone-collapsed");
  const c = await expand(phone.page, true), st = await box(phone.page.locator(".sim-view__stage"));
  expect(c.x >= st.x && c.x + c.width <= st.x + st.width && c.width <= st.width - 24 && c.height <= 200, "phone chart").toBe(true);
  await clear(phone.page, c, "phone expanded");
  await phone.page.waitForTimeout(2000);
  await shot(phone.page, "phone-expanded");
  await phone.context.close();

  const imm = await ctx(browser, baseURL, { screen: { width: 1440, height: 900 } });
  await openSim(imm.page, "ising-model");
  await expect(imm.page.locator(".sim-view")).toHaveClass(/sim-view--immersive/);
  await clear(imm.page, await collapsed(imm.page), "immersive collapsed");
  await clear(imm.page, await expand(imm.page), "immersive expanded");
  await imm.page.waitForTimeout(2000);
  await shot(imm.page, "immersive-expanded");
  await imm.context.close();
});
// AUTOMETTA-CONTRACT-END
