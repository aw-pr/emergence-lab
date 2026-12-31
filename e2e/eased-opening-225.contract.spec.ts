import { test, expect, type Browser, type Page } from "@playwright/test";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/225-mandelbrot-eased-opening.md
const run = process.env.EASED_225 === "1" ? test : test.skip;
const SLUG = "logistic-mandelbrot";
const KEY = "el:values:" + SLUG;
type Values = Record<string, number | boolean | string>;
// Nothing in the picture moves by itself under these settings, so every change in the
// light on screen during a build is the build arriving.
const STILL: Values = {
  warmupIterations: 1500, sampleCount: 48, plottedIterations: 48, cascadeReveal: false,
  realAxisSweep: false, realSliceOnly: false, exposure: 1.35, pointDensity: 1,
  colourMode: "period", autoRotate: false,
};
// One row per frame the page presents. `e` is the light added since the last frame that
// drew neither sheets nor cloud, summed over every second pixel each way. `build`, `az`,
// `mk` and `it` are read while the frame is drawn, so they describe the frame before.
interface Row {
  t: number; e: number; sheets: boolean; cloud: boolean; build: string | undefined;
  az: number; mk: number; spin: string; it: string; reveal: boolean;
}

async function start(browser: Browser, stored: Values, options: { tablet?: boolean; reduced?: boolean } = {}):
Promise<{ page: Page; errors: string[] }> {
  const tablet = options.tablet === true;
  const context = await browser.newContext({
    viewport: tablet ? { width: 1366, height: 1024 } : { width: 1440, height: 900 },
    deviceScaleFactor: 2, hasTouch: tablet, isMobile: tablet,
    reducedMotion: options.reduced ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [KEY, JSON.stringify(stored)] as const);
  await page.addInitScript(() => {
    const w = window as any, proto = WebGL2RenderingContext.prototype;
    const indexed = proto.drawElements, arrays = proto.drawArrays;
    const log = w.__eased225 = { rows: [] as unknown[] };
    let sheets = false, cloud = false, blank: Uint8Array | null = null, spare: Uint8Array | null = null;
    const ours = (gl: WebGL2RenderingContext) => (gl.canvas as HTMLCanvasElement).matches?.(".sim-view__canvas");
    proto.drawElements = function (mode: number, count: number, type: number, offset: number) {
      indexed.call(this, mode, count, type, offset);
      if (mode === this.TRIANGLES && count >= 100_000 && ours(this)) sheets = true;
    };
    proto.drawArrays = function (mode: number, first: number, count: number) {
      arrays.call(this, mode, first, count);
      if (!ours(this)) return;
      if (mode === this.POINTS && count > 10_000) cloud = true;
      // The tone-map pass to the page's own framebuffer ends a presented frame.
      if (mode !== this.TRIANGLE_STRIP || count !== 4 ||
        this.getParameter(this.DRAW_FRAMEBUFFER_BINDING) !== null || log.rows.length >= 9000) return;
      const c = this.canvas as HTMLCanvasElement;
      const W = this.drawingBufferWidth, H = this.drawingBufferHeight;
      if (blank && blank.length !== W * H * 4) blank = null;
      if (!spare || spare.length !== W * H * 4) spare = new Uint8Array(W * H * 4);
      const px = spare;
      this.readPixels(0, 0, W, H, this.RGBA, this.UNSIGNED_BYTE, px);
      let e = 0;
      if (!sheets && !cloud) {
        spare = blank;
        blank = px;
      } else if (blank) {
        for (let y = 0; y < H; y += 2) {
          for (let i = y * W * 4, end = i + W * 4; i < end; i += 8) {
            const d = px[i] + px[i + 1] + px[i + 2] - blank[i] - blank[i + 1] - blank[i + 2];
            if (d > 0) e += d;
          }
        }
      } else e = -1;
      const spinner = document.querySelector(".sim-view__build-spinner");
      const field = (key: string) => document.querySelector('[data-param-key="' + key + '"]') as HTMLInputElement | null;
      log.rows.push({
        t: performance.now(), e, sheets, cloud, build: c.dataset.orbit3dBuild,
        az: Number(c.dataset.orbit3dCameraAzimuth), mk: Number(c.dataset.orbit3dMarkerRe),
        spin: spinner ? getComputedStyle(spinner).visibility : "missing",
        it: field("plottedIterations")?.value ?? "", reveal: field("cascadeReveal")?.checked === true,
      });
      sheets = false; cloud = false;
    };
  });
  await page.goto("about:blank");
  await page.goto("/#/" + SLUG);
  return { page, errors };
}
async function settled(page: Page, rest = 1500): Promise<Row[]> {
  const canvas = page.locator(".sim-view__canvas");
  await expect(canvas).toHaveAttribute("data-orbit3d-build", "complete", { timeout: 150_000 });
  await expect(canvas).toHaveAttribute("data-orbit3d-geometry", "hybrid");
  await expect(canvas).toHaveAttribute("data-orbit3d-sampler", "gpu-sampled");
  await page.waitForTimeout(rest);
  return page.evaluate(() => (window as any).__eased225.rows as Row[]);
}
// The last build in the rows: a run of frames with nothing drawn, then sheets, then cloud.
interface Build { rows: Row[]; s: number; c: number; S: number; C: number; T: number; done: number }
function lastBuild(all: Row[], label: string): Build {
  let from = all.length - 1;
  while (from > 0 && (all[from].sheets || all[from].cloud)) from -= 1;
  const rows = all.slice(from);
  const s = rows.findIndex((row) => row.sheets), c = rows.findIndex((row) => row.cloud);
  expect(rows[0].sheets || rows[0].cloud, label + ": an empty frame before the build").toBe(false);
  expect(s, label + ": sheets drawn").toBeGreaterThan(0);
  expect(c, label + ": sheets drawn before the cloud").toBeGreaterThan(s);
  expect(rows.every((row, index) => index < s || row.e >= 0), label + ": every frame measured").toBe(true);
  const S = rows[c - 1].e, T = rows[rows.length - 1].e, C = T - S;
  expect(S, label + ": the sheets add light").toBeGreaterThan(1_000_000);
  expect(C, label + ": the cloud adds light").toBeGreaterThan(0.2 * T);
  const done = rows.findIndex((row, index) => index > c && row.build === "complete");
  expect(done, label + ": the build reports complete").toBeGreaterThan(c);
  expect(rows.slice(0, done).every((row) => row.build === "building"), label + ": building on every frame before that").toBe(true);
  return { rows, s, c, S, C, T, done };
}
const at = (rows: Row[], from: number, ms: number): Row => {
  let index = from;
  while (index + 1 < rows.length && rows[index + 1].t <= rows[from].t + ms) index += 1;
  return rows[index];
};
const reaches = (rows: Row[], from: number, level: number): number =>
  (rows.slice(from).find((row) => row.e >= level)?.t ?? Number.POSITIVE_INFINITY) - rows[from].t;
function eases(build: Build, label: string): void {
  const { rows, s, c, S, C, T, done } = build;
  console.log(label, JSON.stringify({
    frames: rows.length, sheetsFirst: rows[s].e / S, sheets150: at(rows, s, 150).e / S,
    sheets90ms: reaches(rows, s, 0.9 * S), sheetsToCloudMs: rows[c].t - rows[s].t,
    cloudFirst: (rows[c].e - S) / C, cloud750: (at(rows, c, 750).e - S) / C,
    cloud90ms: reaches(rows, c, S + 0.9 * C), completeMs: rows[done].t - rows[c].t,
    completeAt: (rows[done].e - S) / C,
  }));
  // Criterion 1: the sheets brighten from nothing.
  expect(rows[s].e, label + ": the sheets' first frame is faint").toBeLessThanOrEqual(0.15 * S);
  expect(at(rows, s, 150).e, label + ": the sheets are still rising after 150 ms").toBeLessThanOrEqual(0.65 * S);
  expect(reaches(rows, s, 0.9 * S), label + ": the sheets take at least 250 ms").toBeGreaterThanOrEqual(250);
  expect(reaches(rows, s, 0.9 * S), label + ": the sheets are up within 1.2 s").toBeLessThanOrEqual(1200);
  expect(rows.slice(s, c).every((row) => row.build === "building"), label + ": still building under the sheets").toBe(true);
  expect(rows[c - 1].spin, label + ": the spinner turns until the points arrive").toBe("visible");
  // Criterion 2: the points thicken from nothing.
  expect(rows[c].e - S, label + ": the cloud's first frame adds little").toBeLessThanOrEqual(0.1 * C);
  expect(at(rows, c, 750).e - S, label + ": the cloud is under half way after 750 ms").toBeLessThanOrEqual(0.5 * C);
  expect(reaches(rows, c, S + 0.9 * C), label + ": the cloud takes at least 1.5 s").toBeGreaterThanOrEqual(1500);
  expect(reaches(rows, c, S + 0.9 * C), label + ": the cloud is in within 4.5 s").toBeLessThanOrEqual(4500);
  // Criterion 3: complete means the settled picture, and the spinner stops when the points start.
  expect(rows[done].e, label + ": complete only once the picture has settled").toBeGreaterThanOrEqual(S + 0.98 * C);
  const tail = rows.filter((row) => row.t >= rows[rows.length - 1].t - 1000).map((row) => row.e);
  expect(Math.max(...tail) - Math.min(...tail), label + ": the settled picture holds still").toBeLessThanOrEqual(0.005 * T);
  expect(rows.filter((row) => row.t >= rows[c].t + 600).every((row) => row.spin === "hidden"),
    label + ": no spinner over the arriving points").toBe(true);
}

for (const tablet of [false, true]) {
  run("arrival " + (tablet ? "tablet" : "desktop") + ": sheets and points ease in" + (tablet ? "" : ", and again after a setting change"),
    async ({ browser }) => {
      const { page, errors } = await start(browser, STILL, { tablet });
      eases(lastBuild(await settled(page), "first build"), "first build");
      if (!tablet) {
        // Criterion 4: a later build arrives the same way.
        const canvas = page.locator(".sim-view__canvas");
        const before = await page.evaluate(() => (window as any).__eased225.rows.length as number);
        await page.locator('[data-param-key="sampleCount"]').evaluate((node) => {
          const input = node as HTMLInputElement;
          input.value = "32";
          input.dispatchEvent(new Event("input", { bubbles: true }));
          input.dispatchEvent(new Event("change", { bubbles: true }));
        });
        await expect(canvas).toHaveAttribute("data-orbit3d-build", "building", { timeout: 20_000 });
        const rows = (await settled(page)).slice(before);
        expect(rows.filter((row) => !row.sheets && !row.cloud).length, "the picture clears for the rebuild").toBeGreaterThan(20);
        eases(lastBuild(rows, "rebuild"), "rebuild");
      }
      expect(errors).toEqual([]);
      await page.context().close();
    });
}

run("layers: the Cascade reveal starts at the first layer and each layer fades up", async ({ browser }) => {
  const samples = 8;
  const { page, errors } = await start(browser,
    { ...STILL, sampleCount: samples, plottedIterations: 1, cascadeReveal: true, cascadeDuration: 12 });
  await settled(page, 0);
  await expect.poll(async () => page.evaluate(() => {
    const rows = (window as any).__eased225.rows; const last = rows[rows.length - 1];
    return [last.it, last.reveal];
  }), { message: "the reveal ends on " + samples, timeout: 120_000 }).toEqual([String(samples), false]);
  await page.waitForTimeout(800);
  const build = lastBuild(await page.evaluate(() => (window as any).__eased225.rows as Row[]), "layers");
  const { rows, c, done, T } = build;
  // Criterion 5: no layer is skipped while the page is busy.
  expect(rows[c].it, "the cloud arrives on the first layer").toBe("1");
  const steps: number[] = [];
  for (let index = c + 1; index < rows.length; index += 1) {
    const rise = Number(rows[index].it) - Number(rows[index - 1].it);
    expect(rise === 0 || rise === 1, "layers are added one at a time, at frame " + index).toBe(true);
    if (rise === 1 && index > done) steps.push(index);
  }
  expect(steps.length, "layers added after the arrival has settled").toBeGreaterThanOrEqual(3);
  // Criterion 6: no frame after the arrival adds more than a small part of one layer's light.
  const layer = (T - rows[steps[0] - 1].e) / steps.length;
  let jump = 0;
  for (let index = done + 1; index < rows.length; index += 1) jump = Math.max(jump, (rows[index].e - rows[index - 1].e) / layer);
  console.log("layers", JSON.stringify({ steps: steps.length, layer, jump, frames: rows.length - done - 1, start: rows[c].it }));
  expect(layer, "a layer adds light").toBeGreaterThan(0.01 * T);
  expect(jump, "no layer lands in one frame").toBeLessThanOrEqual(0.25);
  const tail = rows.filter((row) => row.t >= rows[rows.length - 1].t - 500).map((row) => row.e);
  expect(Math.max(...tail) - Math.min(...tail), "the finished reveal holds still").toBeLessThanOrEqual(0.005 * T);
  expect(errors).toEqual([]);
  await page.context().close();
});

run("motion: the camera and the beam do not jump when the points land", async ({ browser }) => {
  const { page, errors } = await start(browser,
    { ...STILL, autoRotate: true, continuousSpin: true, realAxisSweep: true, sweepSpeed: 0.12 });
  const { rows, c, done } = lastBuild(await settled(page, 2500), "motion");
  // Criterion 7: one frame never moves the camera or the beam by more than a slow frame's worth.
  let turn = 0, slide = 0;
  for (let index = 1; index < rows.length; index += 1) {
    if (Number.isFinite(rows[index].az) && Number.isFinite(rows[index - 1].az))
      turn = Math.max(turn, Math.abs(rows[index].az - rows[index - 1].az));
    if (index >= c && Number.isFinite(rows[index].mk) && Number.isFinite(rows[index - 1].mk))
      slide = Math.max(slide, Math.abs(rows[index].mk - rows[index - 1].mk));
  }
  const last = rows[rows.length - 1];
  const rate = (last.az - rows[done].az) / ((last.t - rows[done].t) / 1000);
  const travel = rows[c].mk - last.mk;
  console.log("motion", JSON.stringify({ turn, slide, rate, travel, tailMs: last.t - rows[done].t }));
  expect(turn, "largest camera turn in one frame, radians").toBeLessThanOrEqual(0.02);
  expect(slide, "largest beam move in one frame, either way, from the cloud's first frame").toBeLessThanOrEqual(0.05);
  expect(last.t - rows[done].t, "time watched after complete").toBeGreaterThanOrEqual(2000);
  expect(rate, "the camera keeps turning at its usual rate").toBeGreaterThanOrEqual(0.03);
  expect(rate, "the camera keeps turning at its usual rate").toBeLessThanOrEqual(0.07);
  expect(travel, "the beam keeps sweeping").toBeGreaterThan(0.1);
  expect(errors).toEqual([]);
  await page.context().close();
});

run("reduced motion: everything lands at once", async ({ browser }) => {
  const { page, errors } = await start(browser, STILL, { reduced: true });
  const { rows, s, c, S, C, done } = lastBuild(await settled(page), "reduced motion");
  // Criterion 8.
  console.log("reduced", JSON.stringify({ sheetsFirst: rows[s].e / S, cloudFirst: (rows[c].e - S) / C, completeFrames: done - c }));
  expect(rows[s].e, "the sheets land whole").toBeGreaterThanOrEqual(0.98 * S);
  expect(rows[c].e - S, "the cloud lands whole").toBeGreaterThanOrEqual(0.98 * C);
  expect(done - c, "complete follows the cloud's first frame").toBeLessThanOrEqual(3);
  expect(errors).toEqual([]);
  await page.context().close();
});
// AUTOMETTA-CONTRACT-END
