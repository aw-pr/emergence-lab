import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { test, expect, type Browser, type Page } from "@playwright/test";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/226-hybrid-smooth-startup.md
const run = process.env.SMOOTH_226 === "1" ? test : test.skip;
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
// One row per frame the page presents. `build` and the spinner are read while the frame is
// drawn, so they describe the frame before. `e` is the light added since the last frame that
// drew neither sheets nor cloud, summed over every second pixel each way; it is read only in
// the light cases, because reading a frame back stalls the page behind the sampling work.
// There every second frame with a cloud is `bare`: its points are left out, so the light of
// the sheets and the light of the points are known apart while both are changing.
interface Row {
  t: number; e: number; sheets: boolean; cloud: boolean; bare: boolean; build: string | undefined;
  spin: string; glow: number;
}
interface Options {
  size?: "desktop" | "tablet" | "4k"; reduced?: boolean; light?: boolean; watch?: boolean;
  noWorker?: boolean; cut?: boolean; stored?: Values | null; query?: string;
}
const SIZES = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, hasTouch: false, isMobile: false },
  tablet: { viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  "4k": { viewport: { width: 3840, height: 2000 }, deviceScaleFactor: 1, hasTouch: false, isMobile: false },
};

// Added to a worker script's address so that a route can tell it from every other request.
const CUT = "smooth226-worker";

async function install(page: Page, options: Options): Promise<void> {
  await page.addInitScript(({ light, watch, noWorker, cut }) => {
    const w = window as any, proto = WebGL2RenderingContext.prototype;
    const indexed = proto.drawElements, arrays = proto.drawArrays;
    const log = w.__smooth226 = {
      rows: [] as unknown[], workers: [] as string[], messages: 0,
      want: false, still: null as null | { lit: number; hash: string },
    };
    const Real = w.Worker;
    if (noWorker) delete w.Worker;
    else if (watch && Real) {
      w.Worker = class extends Real {
        constructor(url: string | URL, settings?: WorkerOptions) {
          super(cut ? url + (String(url).includes("?") ? "&" : "?") + cut : url, settings);
          log.workers.push(String(url));
          (this as unknown as Worker).addEventListener("message", () => { log.messages += 1; });
        }
      };
    }
    let sheets = false, cloud = false, cloudFrames = 0, blank: Uint8Array | null = null, spare: Uint8Array | null = null;
    const ours = (gl: WebGL2RenderingContext) => (gl.canvas as HTMLCanvasElement).matches?.(".sim-view__canvas");
    proto.drawElements = function (mode: number, count: number, type: number, offset: number) {
      indexed.call(this, mode, count, type, offset);
      if (mode === this.TRIANGLES && count >= 100_000 && ours(this)) sheets = true;
    };
    proto.drawArrays = function (mode: number, first: number, count: number) {
      const points = mode === this.POINTS && count > 10_000 && ours(this);
      const bare = light && cloudFrames % 2 === 1;
      if (!(points && bare)) arrays.call(this, mode, first, count);
      if (points) cloud = true;
      if (!ours(this)) return;
      // The tone-map pass to the page's own framebuffer ends a presented frame.
      if (mode !== this.TRIANGLE_STRIP || count !== 4 ||
        this.getParameter(this.DRAW_FRAMEBUFFER_BINDING) !== null || log.rows.length >= 60_000) return;
      const t = performance.now();
      const c = this.canvas as HTMLCanvasElement;
      const W = this.drawingBufferWidth, H = this.drawingBufferHeight;
      let e = 0;
      const want = log.want && !(cloud && bare);
      const empty = watch && !blank && !sheets && !cloud;
      if (light || want || empty) {
        if (blank && blank.length !== W * H * 4) blank = null;
        if (!spare || spare.length !== W * H * 4) spare = new Uint8Array(W * H * 4);
        const px = spare;
        this.readPixels(0, 0, W, H, this.RGBA, this.UNSIGNED_BYTE, px);
        if (want) {
          log.want = false;
          let lit = 0, hash = 0x811c9dc5;
          const words = new Uint32Array(px.buffer);
          for (let i = 0; i < words.length; i += 1) hash = Math.imul(hash ^ words[i], 0x01000193);
          for (let i = 0; blank && i < px.length; i += 4) {
            if (Math.abs(px[i] + px[i + 1] + px[i + 2] - blank[i] - blank[i + 1] - blank[i + 2]) > 30) lit += 1;
          }
          log.still = { lit: lit / words.length, hash: (hash >>> 0).toString(16) };
        }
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
      }
      const spinner = (c.getRootNode() as ParentNode).querySelector(".sim-view__build-spinner");
      const style = spinner ? getComputedStyle(spinner) : null;
      log.rows.push({
        t, e, sheets, cloud, bare: cloud && bare, build: c.dataset.orbit3dBuild,
        spin: !style ? "missing" : style.display === "none" ? "none" : style.visibility,
        glow: Number(style?.opacity ?? 0),
      });
      cloudFrames = cloud ? cloudFrames + 1 : 0;
      sheets = false; cloud = false;
    };
  }, { light: options.light === true, watch: options.watch === true, noWorker: options.noWorker === true, cut: options.cut ? CUT : "" });
}
async function start(browser: Browser, options: Options = {}, before?: (page: Page) => Promise<unknown>):
Promise<{ page: Page; errors: string[] }> {
  const context = await browser.newContext({
    ...SIZES[options.size ?? "desktop"], reducedMotion: options.reduced ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  if (options.stored !== null) {
    await page.evaluate(([key, value]) => localStorage.setItem(key, value),
      [KEY, JSON.stringify(options.stored ?? STILL)] as const);
  }
  await install(page, options);
  await page.goto("about:blank");
  await before?.(page);
  await page.goto("/" + (options.query ?? "") + "#/" + SLUG);
  return { page, errors };
}
const rowsOf = (page: Page): Promise<Row[]> => page.evaluate(() => (window as any).__smooth226.rows as Row[]);
async function settled(page: Page, sampler = "gpu-sampled", rest = 1500): Promise<Row[]> {
  const canvas = page.locator(".sim-view__canvas");
  await expect(canvas).toHaveAttribute("data-orbit3d-build", "complete", { timeout: 150_000 });
  await expect(canvas).toHaveAttribute("data-orbit3d-geometry", "hybrid");
  await expect(canvas).toHaveAttribute("data-orbit3d-sampler", sampler);
  await page.waitForTimeout(rest);
  return rowsOf(page);
}
/** The settled frame: the share of its pixels that differ from the empty frame, and a hash of all of them. */
async function still(page: Page): Promise<{ lit: number; hash: string }> {
  await page.evaluate(() => { const log = (window as any).__smooth226; log.still = null; log.want = true; });
  await page.waitForFunction(() => (window as any).__smooth226.still !== null);
  return page.evaluate(() => (window as any).__smooth226.still);
}
async function changeSamples(page: Page, value: string): Promise<number> {
  const before = (await rowsOf(page)).length;
  await page.locator('[data-param-key="sampleCount"]').evaluate((node, next) => {
    const input = node as HTMLInputElement;
    input.value = next;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
  await expect(page.locator(".sim-view__canvas")).toHaveAttribute("data-orbit3d-build", "building", { timeout: 20_000 });
  return before;
}
// The last build in the rows: a run of frames with nothing drawn, then sheets, then cloud.
interface Build { rows: Row[]; s: number; c: number; done: number }
function lastBuild(all: Row[], label: string): Build {
  let from = all.length - 1;
  while (from > 0 && (all[from].sheets || all[from].cloud)) from -= 1;
  while (from > 0 && !all[from - 1].sheets && !all[from - 1].cloud) from -= 1;
  const rows = all.slice(from);
  const s = rows.findIndex((row) => row.sheets), c = rows.findIndex((row) => row.cloud);
  expect(rows[0].sheets || rows[0].cloud, label + ": an empty frame before the build").toBe(false);
  expect(s, label + ": sheets drawn").toBeGreaterThan(0);
  expect(c, label + ": sheets drawn before the cloud").toBeGreaterThan(s);
  const done = rows.findIndex((row, index) => index > c && row.build === "complete");
  expect(done, label + ": the build reports complete").toBeGreaterThan(c);
  const begun = rows.findIndex((row) => row.build === "building");
  expect(begun, label + ": the build reports building before the sheets show").toBeLessThanOrEqual(s);
  expect(rows.slice(begun, done).every((row) => row.build === "building"),
    label + ": building on every frame until complete").toBe(true);
  return { rows: rows.slice(begun), s: s - begun, c: c - begun, done: done - begun };
}
function spins(build: Build, label: string): void {
  const { rows, s, done } = build;
  // Criterion 4: the spinner turns for as long as the build runs, and then goes.
  const lost = rows.slice(0, done).filter((row) => row.spin !== "visible").length;
  expect(lost, label + ": frames without the spinner before complete").toBe(0);
  expect(Math.min(...rows.slice(s, done).map((row) => row.glow)), label + ": the spinner's opacity under the picture")
    .toBeGreaterThanOrEqual(0.5);
  const after = rows.filter((row) => row.t >= rows[done].t + 600);
  expect(after.length, label + ": frames watched after complete").toBeGreaterThan(20);
  expect(after.every((row) => row.spin === "hidden"), label + ": no spinner over the finished picture").toBe(true);
}
// Criterion 1: the page never freezes once the sheets show. The longest gap is judged on every
// build. Whether at most one gap passes 200 ms is returned: a busy host can stretch a run of
// frames, so that rule must hold on one of two loads, and a build that stalls fails on both.
// WebKit on the desktop now and then holds one frame for about a second, so there (`patient`)
// 600 ms is part of the rule for one of two loads, and no load may pass 2 s.
function flows(build: Build, label: string, patient = false): boolean {
  const { rows, s, c, done } = build;
  const spans = rows.slice(s + 1, done + 1).map((row, index) => [row.t - rows[s + index].t, rows[s + index].t - rows[s].t])
    .sort((a, b) => b[0] - a[0]);
  const gaps = spans.map(([gap]) => gap);
  console.log(label, JSON.stringify({
    frames: gaps.length, sheetsToCloudMs: Math.round(rows[c].t - rows[s].t),
    sheetsToCompleteMs: Math.round(rows[done].t - rows[s].t), median: gaps[gaps.length >> 1],
    longestAt: spans.slice(0, 6).map(([gap, from]) => Math.round(gap) + "@" + Math.round(from)),
    over50: gaps.filter((gap) => gap > 50).length, over100: gaps.filter((gap) => gap > 100).length,
    over200: gaps.filter((gap) => gap > 200).length,
  }));
  expect(gaps[0], label + ": longest gap between frames, ms").toBeLessThanOrEqual(patient ? 2000 : 600);
  return gaps[0] <= 600 && gaps.filter((gap) => gap > 200).length <= 1;
}
// Light over time: the sheets' own from the frames without points, the points' own from the
// frames with them, less the sheets' light at that moment.
interface Mark { t: number; e: number }
interface Light { sheets: Mark[]; points: Mark[]; S: number; C: number; T: number; still: number }
const at = (marks: Mark[], ms: number): number => marks.filter((mark) => mark.t <= marks[0].t + ms).pop()!.e;
const reaches = (marks: Mark[], level: number): number =>
  (marks.find((mark) => mark.e >= level)?.t ?? Number.POSITIVE_INFINITY) - marks[0].t;
const falls = (marks: Mark[]): number =>
  marks.reduce((most, mark, index) => Math.max(most, index ? marks[index - 1].e - mark.e : 0), 0);
function lightOf(build: Build, label: string): Light {
  const { rows, s, c } = build;
  expect(rows.every((row, index) => index < s || row.e >= 0), label + ": every frame measured").toBe(true);
  const sheets = rows.slice(s).filter((row) => !row.cloud || row.bare).map(({ t, e }) => ({ t, e }));
  const whole = rows.slice(c).filter((row) => row.cloud && !row.bare);
  let next = 0;
  const points = whole.map(({ t, e }) => {
    while (next < sheets.length - 1 && sheets[next].t < t) next += 1;
    const b = sheets[next], a = sheets[Math.max(0, next - 1)];
    const part = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 1;
    return { t, e: e - (a.e + (b.e - a.e) * part) };
  });
  const S = sheets[sheets.length - 1].e, T = whole[whole.length - 1].e, C = T - S;
  expect(S, label + ": the sheets add light").toBeGreaterThan(1_000_000);
  expect(C, label + ": the cloud adds light").toBeGreaterThan(0.2 * T);
  const tail = whole.filter((row) => row.t >= whole[whole.length - 1].t - 1000).map((row) => row.e);
  return { sheets, points, S, C, T, still: Math.max(...tail) - Math.min(...tail) };
}
// Criterion 7, and the reference the eased build is read against: under reduced motion the
// same page draws its sheets and points whole.
function lands(build: Build, label: string): Light {
  const light = lightOf(build, label);
  const { sheets, points, S, C, T } = light;
  const frames = build.done - build.c;
  console.log(label, JSON.stringify({ S, C, T, sheetsFirst: sheets[0].e / S, cloudFirst: points[0].e / C, completeFrames: frames }));
  expect(sheets[0].e, label + ": the sheets land whole").toBeGreaterThanOrEqual(0.98 * S);
  expect(points[0].e, label + ": the cloud lands whole").toBeGreaterThanOrEqual(0.98 * C);
  expect(frames, label + ": complete follows the cloud's first frame").toBeLessThanOrEqual(3);
  return light;
}
function eases(build: Build, full: Light, label: string): void {
  const { rows, s, c, done } = build;
  const light = lightOf(build, label);
  const { S, C } = full, sheets = light.sheets;
  // Points drawn with no light yet have not started.
  const points = light.points.slice(light.points.findIndex((mark) => mark.e > 0.001 * C));
  const sheetsUp = reaches(sheets, 0.9 * S), mostly = reaches(sheets, 0.75 * S), pointsStart = points[0].t - sheets[0].t;
  const finished = light.points.filter((mark) => mark.t <= rows[done].t).pop()!.e;
  console.log(label, JSON.stringify({
    frames: rows.length, sheetsFirst: sheets[0].e / S, sheets150: at(sheets, 150) / S, sheets75ms: Math.round(mostly), sheets90ms: Math.round(sheetsUp),
    cloudDrawnMs: Math.round(rows[c].t - rows[s].t), pointsStartMs: Math.round(pointsStart), sheetsAtPoints: at(sheets, pointsStart) / S, waitTo75: mostly / pointsStart,
    sheetsFall: falls(sheets) / S, pointsFall: falls(points) / C,
    pointsFirst: points[0].e / C, points750: at(points, 750) / C, points90ms: Math.round(reaches(points, 0.9 * C)),
    completeMs: Math.round(rows[done].t - points[0].t), completeAt: finished / C,
    hold: light.still / full.T, settledToReduced: light.T / full.T,
  }));
  // Criterion 2: the sheets brighten from nothing while the points are made.
  expect(sheets[0].e, label + ": the sheets' first frame is faint").toBeLessThanOrEqual(0.15 * S);
  expect(at(sheets, 150), label + ": the sheets are still rising after 150 ms").toBeLessThanOrEqual(0.65 * S);
  expect(sheetsUp, label + ": the sheets take at least 250 ms").toBeGreaterThanOrEqual(250);
  expect(at(sheets, pointsStart), label + ": the sheets are mostly up before the points start").toBeGreaterThanOrEqual(0.75 * S);
  expect(mostly / pointsStart, label + ": the sheets brighten with the wait for the points").toBeGreaterThanOrEqual(0.3);
  expect(falls(sheets), label + ": the sheets never dim while they build").toBeLessThanOrEqual(0.02 * S);
  // Criterion 3: the points thicken from nothing, and complete means the settled picture.
  expect(points[0].e, label + ": the cloud's first frame adds little").toBeLessThanOrEqual(0.1 * C);
  expect(at(points, 750), label + ": the cloud is under half way after 750 ms").toBeLessThanOrEqual(0.5 * C);
  expect(reaches(points, 0.9 * C), label + ": the cloud takes at least 1.5 s").toBeGreaterThanOrEqual(1500);
  expect(reaches(points, 0.9 * C), label + ": the cloud is in within 6.5 s").toBeLessThanOrEqual(6500);
  expect(falls(points), label + ": the cloud never dims while it arrives").toBeLessThanOrEqual(0.02 * C);
  expect(finished, label + ": complete only once the picture has settled").toBeGreaterThanOrEqual(0.98 * C);
  expect(light.still, label + ": the settled picture holds still").toBeLessThanOrEqual(0.005 * full.T);
  expect(Math.abs(light.T - full.T), label + ": the settled picture has the light it has without easing")
    .toBeLessThanOrEqual(0.01 * full.T);
}

for (const size of ["desktop", "tablet", "4k"] as const) {
  run("frames " + size + ": no freeze and a spinner until complete" + (size === "desktop" ? ", and again after a setting change" : ""),
    async ({ browser, browserName }) => {
      const patient = browserName === "webkit" && size === "desktop";
      const steady: Record<string, boolean> = { "first build": false, ...(size === "desktop" ? { rebuild: false } : {}) };
      for (let load = 1; load <= 2 && Object.values(steady).includes(false); load += 1) {
        const { page, errors } = await start(browser, { size });
        const judge = (build: Build, name: string) => {
          const label = size + " " + name + ", load " + load;
          steady[name] = flows(build, label, patient) || steady[name];
          spins(build, label);
        };
        judge(lastBuild(await settled(page), size + " first build"), "first build");
        if (size === "desktop") {
          // Criterion 5: a later build runs the same way. Only frames after the change count.
          const before = await changeSamples(page, "32");
          const rows = (await settled(page)).slice(before);
          expect(rows.filter((row) => !row.sheets && !row.cloud).length, "the picture clears for the rebuild").toBeGreaterThan(20);
          judge(lastBuild(rows, "rebuild"), "rebuild");
        }
        expect(errors).toEqual([]);
        await page.context().close();
      }
      for (const [name, held] of Object.entries(steady)) {
        expect(held, size + " " + name + ": a load with " + (patient ? "no gap longer than 600 ms and " : "") +
          "at most one gap longer than 200 ms").toBe(true);
      }
    });
}

// The settled frame of each size under the settings above, as `dev` drew it before this card.
const FRAMES = { desktop: "68dfe2c8", tablet: "b77d3b53" };
for (const size of ["desktop", "tablet"] as const) {
  run("light " + size + ": whole at once under reduced motion, otherwise sheets and points ease in" +
    (size === "desktop" ? ", and again after a setting change" : ""), async ({ browser }) => {
    const wholes: Light[] = [], hashes: string[] = [];
    for (const reduced of [true, false]) {
      const { page, errors } = await start(browser, { size, reduced, light: true });
      const label = size + (reduced ? " reduced motion" : "");
      const judge = (build: Build, step: number, name: string) => {
        if (reduced) wholes.push(lands(build, name));
        else eases(build, wholes[step], name);
      };
      judge(lastBuild(await settled(page), label + " first build"), 0, label + " first build");
      hashes.push((await still(page)).hash);
      if (size === "desktop") {
        const before = await changeSamples(page, "32");
        const rows = (await settled(page)).slice(before);
        expect(rows.filter((row) => !row.sheets && !row.cloud).length, "the picture clears for the rebuild").toBeGreaterThan(20);
        judge(lastBuild(rows, label + " rebuild"), 1, label + " rebuild");
      }
      expect(errors).toEqual([]);
      await page.context().close();
    }
    console.log(size, "settled frames", hashes.join(" "));
    expect(hashes, size + ": the settled frame is the one drawn before this card").toContain(FRAMES[size]);
  });
}

run("neighbour: no freeze and a spinner until complete beside a second page", async ({ browser }) => {
  // Criterion 6: another page of the lab is drawing its own finished picture throughout.
  const other = await start(browser, { stored: null });
  await settled(other.page);
  let steady = false;
  for (let load = 1; load <= 2 && !steady; load += 1) {
    const drawn = (await rowsOf(other.page)).length;
    const { page, errors } = await start(browser);
    const build = lastBuild(await settled(page), "neighbour");
    const shared = (await rowsOf(other.page)).length - drawn;
    console.log("neighbour frames", shared);
    expect(shared, "frames the other page drew meanwhile").toBeGreaterThan(100);
    steady = flows(build, "neighbour, load " + load);
    spins(build, "neighbour");
    expect(errors).toEqual([]);
    await page.context().close();
  }
  expect(steady, "neighbour: a load with at most one gap longer than 200 ms").toBe(true);
  await other.page.context().close();
});

const LEAST_COVER = 0.02;
// Criterion 8: a build whose worker cannot help still finishes, with its spinner and picture.
async function finishes(page: Page, errors: string[], label: string): Promise<{ ms: number; lit: number }> {
  const build = lastBuild(await settled(page), label);
  spins(build, label);
  const { lit, hash } = await still(page);
  const ms = build.rows[build.done].t;
  console.log(label, JSON.stringify({ completeMs: Math.round(ms), lit, hash }));
  expect(lit, label + ": the share of the frame the picture covers").toBeGreaterThan(LEAST_COVER);
  expect(errors, label + ": page errors").toEqual([]);
  return { ms, lit };
}
const forWorker = (url: URL): boolean => url.search.includes(CUT);

run("no worker: the build completes without the Worker constructor", async ({ browser }) => {
  const { page, errors } = await start(browser, { noWorker: true, watch: true });
  expect(await page.evaluate(() => typeof Worker), "Worker is gone").toBe("undefined");
  await finishes(page, errors, "no Worker");
  await page.context().close();
});
run("blocked worker: the build completes when the worker script cannot load", async ({ browser }) => {
  let blocked = 0;
  const { page, errors } = await start(browser, { watch: true, cut: true }, (target) => target.route(forWorker, (route) => {
    blocked += 1;
    return route.abort();
  }));
  await finishes(page, errors, "blocked worker");
  expect(blocked, "worker scripts blocked").toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as any).__smooth226.messages), "worker messages").toBe(0);
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.context().close();
});
run("silent worker: the build completes when the worker never answers", async ({ browser }) => {
  const working = await start(browser, { watch: true });
  const usual = await finishes(working.page, working.errors, "working worker");
  expect(await working.page.evaluate(() => (window as any).__smooth226.messages), "a working worker answers").toBeGreaterThan(0);
  await working.page.context().close();
  let silenced = 0;
  const { page, errors } = await start(browser, { watch: true, cut: true }, (target) => target.route(forWorker, (route) => {
    silenced += 1;
    return route.fulfill({ contentType: "text/javascript", body: "export {};" });
  }));
  const quiet = await finishes(page, errors, "silent worker");
  expect(silenced, "worker scripts silenced").toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as any).__smooth226.messages), "worker messages").toBe(0);
  expect(quiet.ms / usual.ms, "time to complete over the time with a working worker").toBeLessThanOrEqual(3);
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.context().close();
});

run("CPU sampler: the build completes with a picture", async ({ browser }) => {
  const { page, errors } = await start(browser, { query: "?orbit3dSampler=cpu", watch: true });
  await settled(page, "cpu-sampled");
  const { lit } = await still(page);
  console.log("cpu", JSON.stringify({ lit }));
  expect(lit, "the share of the frame the picture covers").toBeGreaterThan(LEAST_COVER);
  expect(errors).toEqual([]);
  await page.context().close();
});

// Criterion 9: the library a host page embeds, built and laid out by the repo's own script.
run("embed: the published library starts its worker", async ({ browser }) => {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const host = join(root, "test-results/hybrid-smooth-226-host");
  mkdirSync(join(host, "public/labs"), { recursive: true });
  execFileSync("npm", ["run", "publish:site"], { cwd: root, env: { ...process.env, PROMO_FLOW_DIR: host }, stdio: "pipe" });
  const types: Record<string, string> = { ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png" };
  const server = createServer((request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url ?? "/", "http://host").pathname));
    if (path === "/labs/run") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end('<!doctype html><body style="margin:0"><script type="module">' +
        'const lab = await import("/labs/lib/emergence-lab.js"); const tag = lab.defineLabElement();' +
        'const node = document.createElement(tag); node.style.cssText = "display:block;height:100vh"; document.body.append(node);</script>');
      return;
    }
    const file = join(host, "public", path);
    if (!existsSync(file) || !statSync(file).isFile()) { response.writeHead(404); response.end(); return; }
    response.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
    createReadStream(file).pipe(response);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const context = await browser.newContext(SIZES.desktop);
  const page = await context.newPage();
  const errors: string[] = [], missing: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (reply) => { if (reply.status() >= 400 && /\.js$/.test(new URL(reply.url()).pathname)) missing.push(new URL(reply.url()).pathname); });
  await install(page, { watch: true });
  await page.goto("http://127.0.0.1:" + (server.address() as AddressInfo).port + "/labs/run#/" + SLUG);
  await settled(page);
  const { workers, messages } = await page.evaluate(() => {
    const { workers, messages } = (window as any).__smooth226;
    return { workers, messages };
  });
  console.log("embed", JSON.stringify({ workers, messages, missing }));
  expect(missing, "scripts the host does not have").toEqual([]);
  expect(workers.length, "workers started by the embedded lab").toBeGreaterThan(0);
  expect(messages, "messages the embedded lab had from its worker").toBeGreaterThan(0);
  expect(errors).toEqual([]);
  await context.close();
  await new Promise((resolve) => server.close(resolve));
});
// AUTOMETTA-CONTRACT-END
