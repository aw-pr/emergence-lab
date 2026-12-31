import { test, expect, type Browser, type Page } from "@playwright/test";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/227-hybrid-resize.md
const run = process.env.RESIZE_227 === "1" ? test : test.skip;
const SLUG = "logistic-mandelbrot";
type Values = Record<string, number | boolean | string>;
// Nothing in the picture moves by itself, so two loads of one size draw one picture.
const STILL: Values = {
  warmupIterations: 1500, sampleCount: 48, plottedIterations: 48, cascadeReveal: false,
  realAxisSweep: false, realSliceOnly: false, exposure: 1.35, pointDensity: 1,
  colourMode: "period", autoRotate: false,
};
type Size = [width: number, height: number];
interface Options { size: Size; touch?: boolean; values?: Values }
// One row per frame the page presents: were the sheets and the cloud both drawn in it, and
// what the page said about the build while it was drawn.
interface Row { t: number; sheets: boolean; cloud: boolean; build?: string; spin: string }
interface Work { rows: Row[]; workers: number; bytes: number }
interface Picture { triangles: string; mesh: string; points: string; blocks: number[]; hash: string }

async function open(browser: Browser, options: Options, wait = true): Promise<{ page: Page; errors: string[] }> {
  const context = await browser.newContext({
    viewport: { width: options.size[0], height: options.size[1] }, deviceScaleFactor: 2,
    hasTouch: options.touch === true, isMobile: options.touch === true, reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(([key, value]) => {
    localStorage.setItem(key as string, value as string);
    const w = window as any, proto = WebGL2RenderingContext.prototype;
    const log = w.__resize227 = { rows: [] as unknown[], sized: -1, workers: 0, bytes: 0, want: false, frame: null as unknown };
    w.addEventListener("resize", () => { log.sized = log.rows.length; });
    const Real = w.Worker;
    w.Worker = class extends Real { constructor(...args: unknown[]) { super(...args); log.workers += 1; } };
    const ours = (gl: WebGL2RenderingContext) => (gl.canvas as HTMLCanvasElement).matches?.(".sim-view__canvas");
    const data = proto.bufferData as any, sub = proto.bufferSubData as any;
    // Bytes of data the page hands to vertex and index buffers. Storage asked for by size alone
    // is not counted, so an upload in slices reads the same as one in a single call.
    proto.bufferData = function (this: WebGL2RenderingContext, ...args: any[]) {
      if (ours(this)) log.bytes += args[1]?.byteLength ?? 0;
      return data.apply(this, args);
    } as any;
    proto.bufferSubData = function (this: WebGL2RenderingContext, ...args: any[]) {
      if (ours(this)) log.bytes += args[2]?.byteLength ?? 0;
      return sub.apply(this, args);
    } as any;
    const indexed = proto.drawElements, arrays = proto.drawArrays;
    let sheets = false, cloud = false;
    proto.drawElements = function (mode, count, type, offset) {
      indexed.call(this, mode, count, type, offset);
      if (mode === this.TRIANGLES && count >= 100_000 && ours(this)) sheets = true;
    };
    proto.drawArrays = function (mode, first, count) {
      arrays.call(this, mode, first, count);
      if (!ours(this)) return;
      if (mode === this.POINTS && count > 10_000) cloud = true;
      // The tone-map pass to the page's own framebuffer ends a presented frame.
      if (mode !== this.TRIANGLE_STRIP || count !== 4 || this.getParameter(this.DRAW_FRAMEBUFFER_BINDING) !== null) return;
      const c = this.canvas as HTMLCanvasElement;
      if (log.want && sheets && cloud) {
        log.want = false;
        const W = this.drawingBufferWidth, H = this.drawingBufferHeight, px = new Uint8Array(W * H * 4);
        this.readPixels(0, 0, W, H, this.RGBA, this.UNSIGNED_BYTE, px);
        const cols = 48, lines = 32, sums = new Float64Array(cols * lines * 3), counts = new Float64Array(cols * lines);
        let hash = 0x811c9dc5;
        for (let y = 0, i = 0; y < H; y += 1) {
          const line = Math.floor(y * lines / H) * cols;
          for (let x = 0; x < W; x += 1, i += 4) {
            const cell = line + Math.floor(x * cols / W);
            for (let k = 0; k < 3; k += 1) sums[cell * 3 + k] += px[i + k];
            counts[cell] += 1;
            hash = Math.imul(hash ^ (px[i] | px[i + 1] << 8 | px[i + 2] << 16), 0x01000193);
          }
        }
        log.frame = { hash: (hash >>> 0).toString(16), blocks: Array.from(sums, (sum, at) => sum / counts[Math.floor(at / 3)]) };
      }
      const spinner = (c.getRootNode() as ParentNode).querySelector(".sim-view__build-spinner");
      const style = spinner ? getComputedStyle(spinner) : null;
      log.rows.push({
        t: performance.now(), sheets, cloud, build: c.dataset.orbit3dBuild,
        spin: !style ? "missing" : style.display === "none" ? "none" : style.visibility,
      });
      sheets = false; cloud = false;
    };
  }, ["el:values:" + SLUG, JSON.stringify({ ...STILL, ...options.values })] as const);
  await page.goto("/#/" + SLUG);
  if (wait) {
    await whole(page, options.size);
    await page.waitForTimeout(1200);
  }
  return { page, errors };
}
/** The build is complete and the canvas has the size asked for. */
async function whole(page: Page, [width, height]: Size): Promise<void> {
  await page.waitForFunction(([w, h]) => {
    const c = document.querySelector<HTMLCanvasElement>(".sim-view__canvas");
    return c?.dataset.orbit3dBuild === "complete" && c.dataset.orbit3dGeometry === "hybrid" &&
      c.width === w * 2 && c.height === h * 2;
  }, [width, height] as const, { timeout: 90_000, polling: 50 });
}
const clear = (page: Page) => page.evaluate(() => {
  const log = (window as any).__resize227;
  log.rows.length = 0; log.workers = 0; log.bytes = 0;
});
const work = (page: Page): Promise<Work> => page.evaluate(() => {
  const { rows, workers, bytes } = (window as any).__resize227;
  return { rows, workers, bytes };
});
const camera = (page: Page) => page.locator(".sim-view__canvas").evaluate((c) =>
  [(c as HTMLElement).dataset.orbit3dCameraDistance, (c as HTMLElement).dataset.orbit3dCameraAzimuth]);
/** Types a value into a number field of the settings panel. */
const set = (page: Page, key: string, value: number) => page.locator(`[data-param-key="${key}"]`).evaluate((node, next) => {
  const input = node as HTMLInputElement;
  input.value = next;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}, String(value));
/**
 * A new window size, then two settings that a finished picture takes without a build. A page that
 * ties its build to the window's size builds again here, not at the resize itself.
 */
async function resize(page: Page, size: Size): Promise<Work> {
  await clear(page);
  await page.setViewportSize({ width: size[0], height: size[1] });
  await page.waitForTimeout(700);
  for (const plotted of [40, 48]) {
    await set(page, "plottedIterations", plotted);
    await page.waitForTimeout(500);
  }
  await whole(page, size);
  await page.waitForTimeout(700);
  return work(page);
}
/** What is on the graphics card and on the screen. */
async function picture(page: Page): Promise<Picture> {
  await page.evaluate(() => { const log = (window as any).__resize227; log.frame = null; log.want = true; });
  await page.waitForFunction(() => (window as any).__resize227.frame !== null);
  return page.evaluate(() => {
    const c = document.querySelector(".sim-view__canvas") as any;
    const digest = (...arrays: Float32Array[]) => {
      let hash = 0x811c9dc5;
      for (const array of arrays) {
        const words = new Uint32Array(array.buffer, array.byteOffset, array.byteLength >> 2);
        for (let i = 0; i < words.length; i += 1) hash = Math.imul(hash ^ words[i], 0x01000193);
      }
      return (hash >>> 0).toString(16);
    };
    const surface = c.orbit3dReadSurface();
    if (!(surface.positions.length > 300_000)) throw new Error("no sheet mesh was read back");
    return {
      triangles: c.dataset.orbit3dTriangles, points: c.dataset.orbit3dPoints + "/" + c.dataset.orbit3dHybridDrawnPoints,
      mesh: digest(surface.positions, surface.periods, surface.centres), ...(window as any).__resize227.frame,
    };
  });
}
/** The same page with its whole picture built again at the size it has now: to the cloud and back. */
async function rebuilt(page: Page, size: Size): Promise<Picture> {
  for (const geometry of ["cloud", "hybrid"]) {
    await page.locator('select[data-param-key="geometryMode"]').evaluate((node, value) => {
      const select = node as HTMLSelectElement;
      select.value = value;
      select.dispatchEvent(new Event("input", { bubbles: true }));
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }, geometry);
    await page.waitForFunction((value) => {
      const c = document.querySelector<HTMLCanvasElement>(".sim-view__canvas");
      return c?.dataset.orbit3dBuild === "complete" && c.dataset.orbit3dGeometry === value;
    }, geometry, { timeout: 60_000, polling: 50 });
  }
  await whole(page, size);
  await page.waitForTimeout(1200);
  return picture(page);
}
/** The greatest difference between two pictures over a 48 by 32 grid, any of red, green and blue, in levels of 255. */
const apart = (now: Picture, other: Picture) => Math.max(...now.blocks.map((value, at) => Math.abs(value - other.blocks[at])));
/** Nothing was built: every frame had its sheets and its points, no spinner, no worker, no upload. */
function kept({ rows, workers, bytes }: Work, label: string): void {
  expect(rows.length, label + ": frames presented").toBeGreaterThan(30);
  const bare = rows.filter((row) => !row.sheets || !row.cloud);
  console.log(label, JSON.stringify({
    frames: rows.length, bare: bare.length, bareMs: bare.length ? Math.round(bare.at(-1)!.t - bare[0].t) : 0,
    workers, MB: Number((bytes / MB).toFixed(2)),
  }));
  expect(bare.length, label + ": frames without the sheets or without the points").toBe(0);
  expect(rows.filter((row) => row.build !== "complete").length, label + ": frames that report a build").toBe(0);
  expect(rows.filter((row) => row.spin !== "hidden").length, label + ": frames under the spinner").toBe(0);
  expect(workers, label + ": workers started").toBe(0);
  expect(bytes / MB, label + ": MB uploaded").toBeLessThan(1);
}
const MB = 1024 * 1024;

run("window: a resize, and the settings changed after it, build nothing", async ({ browser }) => {
  const { page, errors } = await open(browser, { size: [1440, 900] });
  const before = await picture(page);
  const pose = await camera(page);
  for (const size of [[1300, 900], [1300, 760]] as Size[]) {
    kept(await resize(page, size), "to " + size.join("x"));
    expect(await camera(page), "the camera at " + size.join("x")).toEqual(pose);
  }
  const now = await picture(page);
  expect(now.mesh, "the sheets on show stay").toBe(before.mesh);
  expect(now.points, "the points on show stay").toBe(before.points);
  kept(await resize(page, [1440, 900]), "back to 1440x900");
  const back = await picture(page);
  expect(back.mesh, "back at 1440x900: the sheets").toBe(before.mesh);
  expect(back.points, "back at 1440x900: the points").toBe(before.points);
  expect(back.hash, "back at 1440x900: the very same frame").toBe(before.hash);
  await set(page, "plottedIterations", 8);
  await page.waitForTimeout(500);
  expect((await picture(page)).hash, "fewer plotted iterations change the picture").not.toBe(before.hash);
  // Built again from nothing, the shorter window gets finer or coarser sheets of its own, and
  // the picture it had without them looks the same.
  await resize(page, [1300, 760]);
  const full = await rebuilt(page, [1300, 760]);
  console.log("kept against built again", JSON.stringify({ kept: now.triangles, full: full.triangles, apart: apart(now, full) }));
  expect(full.mesh, "a full build still follows the window's height").not.toBe(now.mesh);
  expect(Math.max(...full.blocks), "the picture is lit").toBeGreaterThan(40);
  expect(apart(now, full), "brightest difference from a full build, levels").toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
  await page.context().close();
});

run("turn: a tablet turned on its side builds nothing", async ({ browser }) => {
  const { page, errors } = await open(browser, { size: [1366, 1024], touch: true });
  const before = await picture(page);
  kept(await resize(page, [1024, 1366]), "turned");
  const now = await picture(page);
  expect(now.mesh, "the sheets on show stay").toBe(before.mesh);
  const full = await rebuilt(page, [1024, 1366]);
  console.log("turned against built again", JSON.stringify({ kept: now.triangles, full: full.triangles, apart: apart(now, full) }));
  expect(apart(now, full), "brightest difference from a full build, levels").toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
  await page.context().close();
});

run("reveal: a resize while the Cascade reveal plays does not start the picture again", async ({ browser }) => {
  const { page, errors } = await open(browser, { size: [1440, 900], values: { cascadeReveal: true, cascadeDuration: 30, plottedIterations: 1 } }, false);
  await whole(page, [1440, 900]);
  const plotted = () => page.locator('[data-param-key="plottedIterations"]').evaluate((node) => Number((node as HTMLInputElement).value));
  await expect.poll(plotted, { message: "the reveal is under way", timeout: 30_000 }).toBeGreaterThan(9);
  const from = await plotted();
  expect(from, "the reveal still has some way to go").toBeLessThan(30);
  await clear(page);
  await page.setViewportSize({ width: 1300, height: 760 });
  await page.waitForTimeout(3000);
  kept(await work(page), "during the reveal");
  await expect.poll(plotted, { message: "the reveal goes on", timeout: 20_000 }).toBeGreaterThan(from);
  expect(errors).toEqual([]);
  await page.context().close();
});

run("opening: a resize while the picture is still building does not start it again", async ({ browser }) => {
  const { page, errors } = await open(browser, { size: [1440, 900] }, false);
  // The sheets are up and the points are still to come.
  await page.waitForFunction(() => (window as any).__resize227.rows.some((row: Row) => row.sheets), null, { timeout: 60_000, polling: 20 });
  await page.setViewportSize({ width: 1400, height: 760 });
  await whole(page, [1400, 760]);
  await page.waitForTimeout(1000);
  const { rows } = await work(page);
  const sized = await page.evaluate(() => (window as any).__resize227.sized as number);
  const landed = rows.slice(sized + 3, sized + 6);
  expect(landed.map((row) => [row.sheets, row.cloud, row.build]), "the resize lands between the sheets and the points").toEqual(landed.map(() => [true, false, "building"]));
  expect(landed.length).toBe(3);
  const first = rows.findIndex((row) => row.sheets);
  expect(rows.slice(first).filter((row) => !row.sheets).length, "frames that lost their sheets").toBe(0);
  const cloud = rows.findIndex((row) => row.cloud);
  expect(cloud, "the points arrive").toBeGreaterThan(first);
  expect(rows.slice(cloud).filter((row) => !row.cloud).length, "frames that lost their points").toBe(0);
  kept(await resize(page, [1400, 760]), "a setting after the opening");
  expect(errors).toEqual([]);
  await page.context().close();
});

run("setting: a setting that needs a build still gets one, for the window's new size", async ({ browser }) => {
  const { page, errors } = await open(browser, { size: [1440, 900] });
  await clear(page);
  await page.setViewportSize({ width: 1440, height: 760 });
  await page.waitForTimeout(700);
  await set(page, "sampleCount", 32);
  await expect(page.locator(".sim-view__canvas")).toHaveAttribute("data-orbit3d-build", "building", { timeout: 20_000 });
  await whole(page, [1440, 760]);
  await page.waitForTimeout(1200);
  const { rows } = await work(page);
  expect(rows.some((row) => !row.sheets && !row.cloud), "a setting still clears the picture").toBe(true);
  const now = await picture(page);
  await page.context().close();
  const fresh = await open(browser, { size: [1440, 760], values: { sampleCount: 32, plottedIterations: 32 } });
  const other = await picture(fresh.page);
  console.log("at 32 samples", JSON.stringify({ now: now.triangles, fresh: other.triangles }));
  expect(now.mesh, "the sheets of a page opened at this size").toBe(other.mesh);
  expect([...errors, ...fresh.errors]).toEqual([]);
  await fresh.page.context().close();
});
// AUTOMETTA-CONTRACT-END
