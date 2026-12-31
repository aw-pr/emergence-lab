import { test, expect, type Browser, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/210-hybrid-light.md
const contract = process.env.HYBRID_210 === "1" ? test : test.skip;

const SLUG = "logistic-mandelbrot";
const DESKTOP: BrowserContextOptions = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const TABLET: BrowserContextOptions = { viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

// Poses of docs/plans/2026-12-18-hybrid-levers.md: double-click reset, then
// pointer-centred wheel notches (deltaY -100) at a CSS-pixel anchor.
const POSES = {
  opening: { anchor: null, steps: 0 },
  cusp6x: { anchor: { x: 540, y: 455 }, steps: 12 },
  cusp11x: { anchor: { x: 540, y: 455 }, steps: 16 },
  fork14x: { anchor: { x: 759, y: 512 }, steps: 20 },
  bulb6x: { anchor: { x: 839, y: 357 }, steps: 12 },
} as const;
type PoseId = keyof typeof POSES;

// Cloud frames at dbaa46baa, sha256 of the decoded RGBA canvas screenshot.
const CLOUD_SHA: Record<PoseId, string> = {
  opening: "010e42edb5c9ce317d535bb7bfe3d7e77771f70c40805330873c1c7d0412d1db",
  cusp6x: "9afb684f756713d947aafde71e585020952db08132f325719be99934390e1de6",
  cusp11x: "eae7c85a7ee7d78082ca761e2196f2ecf17f093374c728c8afe2af13d606a27d",
  fork14x: "5e786cfb1231788aa5670b3761838ec9b9295f61efa70210f7f8d28242ceb64a",
  bulb6x: "100fb36e85a1e9c23759a57cdf3b9f387c595a6f68bd090ecfb1ede5d07750a3",
};

// Sheet patches in device pixels [x, y, w, h]; p1 is the period-1 sheet, p2 a period-2 sheet.
const PATCHES: Partial<Record<PoseId, [string, [number, number, number, number]][]>> = {
  opening: [["p1", [1280, 960, 192, 128]], ["p2", [1536, 768, 128, 128]]],
  cusp6x: [["p1", [1856, 960, 320, 128]]],
  cusp11x: [["p1", [2560, 1088, 192, 64]]],
  fork14x: [["p1", [1728, 1344, 128, 64]], ["p2", [2048, 1472, 192, 64]]],
};

// Base hybrid at dbaa46baa over the same patches: 16 px block mean RGB, hex.
const BASE_BLOCKS: Partial<Record<PoseId, string>> = {
  opening:
    "87849f86849b8381978382958784968682948882968f849e8f83a79583b1806b986a5076696c857c7b8f74778c787a8f797a907d7d957a7a917f7e928782948b8397867e999384ad63637c76738a8581987d7b9476768f76778f73768b76788f77779076768e7c7b9086809369667f71728a64657d6a6a836c6d866c6e856e708872738a73758b71738b71738a73748c615b7568647e5f5f795f607a62647d6d6e86676a816c6e856d6e876d6e876c6e876d6f8763567a6b627f7c76896968815f607960617b5f627b63667f696b84696b82686b82686b82392a3f5a4a6c7d6f9276738e64607761607660617860617a60647c61647d63667e6668802b24263829364d3d516e5e7d6d6086625d7a645f796463796c6a7f62637a63647c62647c372b396b54686a55705547634f455f4d445f4a415c4e44618a73719480817e6e7175616c6a5666594c614e465e5b516866496b7456717b5f6b7f6c6c7f73707a69706b5768655672453b55473c585241616046657253677e67698277737d6d75413750413951433b54443c554b405d604969785a6d84727140374f413851423a53453e5746405949445d574a69785c7640364e423951433c5446415849445c4e49604f4b635b4b6b63505d514257453f5749455d4a47604d4b6551486531283c",
  cusp6x:
    "878ba17e8398747a8e6e7387676e80636b7c6069795e68775c66765b657559647458637256627155617055617054606f535f6f525d6d515d6d515c6c9a9fb3989eb2989db2979cb19297ad8d91a88589a07d819874788e676e8160697a5d67775c66765b657559647458637256627155617054606f535f6e9ea2b59da1b49ba0b39a9fb3999eb2989eb2979db1969cb1959cb19399af8c92a880889b797f9472778c676e82636a7d5d67775b6575596474586372a6a7b9a3a6b8a2a5b7a0a3b69ea2b59ca1b49ba0b39a9fb3999eb2989eb1979db1959cb0959bb0949aaf9298ae8d92a983889f7a7f956c7387636b7e6b68728e8d9aa9a9b9a8a9b9a5a7b8a6a6b8a2a5b6a0a3b59ea2b59da1b49ba0b3999fb2989eb1979db1969cb0959bb0949aaf939aaf9299ae8f96ac0f0c0e0f0c0e1d191c444147706c769997a3aeadbcb1b0c0adadbea8a9bba3a5b89fa3b59da1b49ca0b39a9fb2999eb2979db1969cb0959bb0949aaf100f10100f10100e0f110f0f141212221d1e2c262a554f577f7c85b1aebabab7c7a7a8b9a4a6b7a2a5b6a0a3b59da2b49ca0b39a9fb2999eb2979db1100d100d0b0d0b0a0c0d0c0e1513151513150b0b0d100e11141213131012413d429f98a29894a1acaabaa8a9b9a4a6b7a2a5b6a0a3b59fa2b59da1b4",
  cusp11x:
    "a0a4b69fa3b59fa3b59ea2b59da2b49da1b49ca1b49ca1b49ba0b3979caf8f93a684899ba4a6b7a3a5b7a2a5b6a1a4b6a0a4b59fa3b59fa3b59ea2b49da2b49da1b49ca1b49ca0b3a8a9b9a7a8b9a6a7b8a4a7b8a4a6b7a3a5b7a2a5b7a1a4b6a0a4b59fa3b59ea3b59ea2b4a09eacadacbcacabbbaaaabaa8a9b9a7a8b9a6a7b8a4a7b8a4a6b7a3a5b7a2a5b6a1a4b6",
  fork14x:
    "afa3beb1a4b5b4adb6b0abb8a79fb4938fa97d7e986e708bc4c3dba09dbaa39ab7afa0b6b3abb5b1adb7aba4b69f99b29798b1c1bfd6a0a1ba9897b3a098b6ac9eb6b3a8b5b2adb77c7c929597aeb0b0c6a2a1b99798b29697b29d97b6aa9cb6a9a2b49e97b09091ad8a8fab898eab888daa8084a071748f63667f60647c5f637b5e637ab0abb2adabb5a79eb39a95af8d90ac898eaa898eaa888daa7f84a070738e63667f60637ca798b3afa2b0afacb3aba7b5a49bb19693ad8b8fab888eaa888daa878da97f84a06e718c9291b09f94b5aa9bb1afa6b0aeadb5a9a3b4a098b09191ac898eaa888daa888daa868ba8",
};

const OPENING_LUMA = [0.85, 1.15];
const ZOOM_LUMA = [0.8, 2.6];
const HUE_DEGREES = 10;
const CHROMA = [0.75, 1.5];
const ZOOM_CHROMA_FLOOR = 0.75;
const GUARD_SHARE = 0.5;
const GUARD_DELTA = 6;

// Cost against the base measured on the planning machine (card, Cost).
const BASE_TABLET_FRAME_MS: Record<"opening" | "cusp6x" | "cusp11x", number> = { opening: 4.1, cusp6x: 4.5, cusp11x: 4.3 };
const DESKTOP_FRAME_CEILING_MS = 16.7;
const BASE_BUILD_MS = 32_200;
const frameBound = (base: number) => Math.max(base * 1.25, base + 3);
const buildBound = (base: number) => Math.max(base * 1.5, base + 5000);

async function openSim(browser: Browser, options: BrowserContextOptions, values: Record<string, unknown>) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(([slug, stored]) => {
    localStorage.setItem(`el:values:${slug}`, JSON.stringify(stored));
  }, [SLUG, { __format: 2, autoRotate: false, continuousSpin: false, cascadeReveal: false, cycleSpeed: 0, realAxisSweep: false, ...values }] as const);
  const started = Date.now();
  await page.goto(`/#/${SLUG}`);
  const canvas = page.locator(".sim-view__canvas");
  await page.waitForFunction(() => {
    const c = document.querySelector<HTMLCanvasElement>(".sim-view__canvas");
    return c?.dataset.simulationRenderer === "gpu-orbit3d" && c?.dataset.orbit3dBuild === "complete" && Number(c?.dataset.orbit3dPoints) > 0;
  }, null, { timeout: 480_000, polling: 250 });
  const buildMs = Date.now() - started;
  expect(await canvas.getAttribute("data-orbit3d-geometry")).toBe(String(values.geometryMode));
  return { context, page, canvas, errors, buildMs };
}

async function settle(page: Page, canvas: Locator) {
  let previous = "";
  for (let i = 0; i < 60; i += 1) {
    await page.waitForTimeout(400);
    const now = await canvas.evaluate((el) => `${el.dataset.orbit3dCameraDistance}|${el.dataset.orbit3dCameraAzimuth}|${el.dataset.orbit3dBoundaryDetailOpacity}`);
    if (now === previous) break;
    previous = now;
  }
  await page.waitForTimeout(1500);
}

async function goTo(page: Page, canvas: Locator, id: PoseId) {
  const pose = POSES[id];
  await canvas.evaluate((el) => {
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, clientX: r.left + 700, clientY: r.top + 450 }));
  });
  await settle(page, canvas);
  if (pose.anchor && pose.steps > 0) {
    await canvas.evaluate((el, { x, y, steps }) => {
      const r = el.getBoundingClientRect();
      for (let i = 0; i < steps; i += 1) {
        el.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, clientX: r.left + x, clientY: r.top + y, deltaY: -100 }));
      }
    }, { ...pose.anchor, steps: pose.steps });
    await settle(page, canvas);
  }
}

async function captureAll(browser: Browser, geometryMode: string, ids: PoseId[], lookDir: string) {
  const session = await openSim(browser, DESKTOP, { geometryMode });
  const frames = {} as Record<PoseId, DecodedImage>;
  for (const id of ids) {
    await goTo(session.page, session.canvas, id);
    frames[id] = decodePng(await session.canvas.screenshot({ path: join(lookDir, `${id}.png`) }));
    expect(frames[id].width).toBe(2880);
    expect(frames[id].height).toBe(1800);
  }
  expect(session.errors).toEqual([]);
  await session.context.close();
  return { frames, buildMs: session.buildMs };
}

function meanRgb(image: DecodedImage, [x0, y0, w, h]: [number, number, number, number]) {
  const sum = [0, 0, 0];
  for (let y = y0; y < y0 + h; y += 1) {
    for (let x = x0; x < x0 + w; x += 1) {
      const i = (y * image.width + x) * 4;
      sum[0] += image.rgba[i]; sum[1] += image.rgba[i + 1]; sum[2] += image.rgba[i + 2];
    }
  }
  return sum.map((v) => v / (w * h));
}
const luma = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
function oklch([r, g, b]: number[]) {
  const lin = (v: number) => { const u = v / 255; return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; };
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const Bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { C: Math.hypot(A, Bb), h: (Math.atan2(Bb, A) * 180 / Math.PI + 360) % 360 };
}
const hueGap = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };

function blockHex(image: DecodedImage, [x0, y0, w, h]: [number, number, number, number], size = 16) {
  let out = "";
  for (let y = y0; y + size <= y0 + h; y += size) {
    for (let x = x0; x + size <= x0 + w; x += size) {
      const rgb = meanRgb(image, [x, y, size, size]);
      out += rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
    }
  }
  return out;
}
function changedShare(base: string, now: string) {
  expect(now.length).toBe(base.length);
  expect(base.length).toBeGreaterThan(0);
  let changed = 0;
  for (let k = 0; k < base.length; k += 6) {
    let delta = 0;
    for (let c = 0; c < 3; c += 1) {
      delta = Math.max(delta, Math.abs(parseInt(base.slice(k + 2 * c, k + 2 * c + 2), 16) - parseInt(now.slice(k + 2 * c, k + 2 * c + 2), 16)));
    }
    if (delta > GUARD_DELTA) changed += 1;
  }
  return changed / (base.length / 6);
}

function patchReadings(cloud: DecodedImage, hybrid: DecodedImage, id: PoseId) {
  return (PATCHES[id] ?? []).map(([name, rect]) => {
    const c = meanRgb(cloud, rect);
    const h = meanRgb(hybrid, rect);
    const co = oklch(c);
    const ho = oklch(h);
    return { pose: id, patch: name, cloudLuma: luma(c), ratio: luma(h) / luma(c), hueGap: hueGap(ho.h, co.h), chroma: ho.C / co.C };
  });
}

const sha = (image: DecodedImage) => createHash("sha256").update(image.rgba).digest("hex");

const ALL: PoseId[] = ["opening", "cusp6x", "cusp11x", "fork14x", "bulb6x"];
// A failed case restarts the worker; frames captured earlier in this run are
// kept under the run's output directory, which Playwright empties per run.
// The PNGs there (test-results/hybrid-210-frames/{cloud,hybrid}/<pose>.png)
// are the look pack.
async function armFrames(browser: Browser, geometryMode: string) {
  const dir = join(test.info().project.outputDir, "hybrid-210-frames", geometryMode);
  const files = ALL.map((id) => join(dir, `${id}.rgba`));
  if (!files.every((file) => existsSync(file))) {
    mkdirSync(dir, { recursive: true });
    const { frames } = await captureAll(browser, geometryMode, ALL, dir);
    ALL.forEach((id, k) => {
      const header = Buffer.alloc(8);
      header.writeUInt32BE(frames[id].width, 0);
      header.writeUInt32BE(frames[id].height, 4);
      writeFileSync(files[k], Buffer.concat([header, Buffer.from(frames[id].rgba)]));
    });
  }
  const read = (file: string): DecodedImage => {
    const bytes = readFileSync(file);
    return { width: bytes.readUInt32BE(0), height: bytes.readUInt32BE(4), rgba: new Uint8Array(bytes.subarray(8)) };
  };
  return { frames: Object.fromEntries(ALL.map((id, k) => [id, read(files[k])])) as Record<PoseId, DecodedImage> };
}
const cloudFrames = (browser: Browser) => armFrames(browser, "cloud");
const hybridFrames = (browser: Browser) => armFrames(browser, "hybrid");

test.describe("210 hybrid light", () => {
  contract("cloud mode is unchanged pixel for pixel at all five poses", async ({ browser }) => {
    const { frames } = await cloudFrames(browser);
    const now = Object.fromEntries(ALL.map((id) => [id, sha(frames[id])]));
    console.log(JSON.stringify({ case: "cloud-unchanged", now }));
    expect(now).toEqual(CLOUD_SHA);
  });

  contract("at the opening the sheets match the cloud's luminance, hue and chroma", async ({ browser }) => {
    const cloud = (await cloudFrames(browser)).frames;
    const hybrid = (await hybridFrames(browser)).frames;
    const rows = patchReadings(cloud.opening, hybrid.opening, "opening");
    console.log(JSON.stringify({ case: "opening-light", rows }));
    expect(rows.length).toBe(2);
    for (const row of rows) {
      expect(row.cloudLuma).toBeGreaterThan(100);
      expect(row.ratio, `${row.patch} luminance ratio`).toBeGreaterThanOrEqual(OPENING_LUMA[0]);
      expect(row.ratio, `${row.patch} luminance ratio`).toBeLessThanOrEqual(OPENING_LUMA[1]);
      expect(row.hueGap, `${row.patch} hue gap`).toBeLessThanOrEqual(HUE_DEGREES);
      expect(row.chroma, `${row.patch} chroma ratio`).toBeGreaterThanOrEqual(CHROMA[0]);
      expect(row.chroma, `${row.patch} chroma ratio`).toBeLessThanOrEqual(CHROMA[1]);
    }
  });

  contract("zoomed to 6x, 11x and 14.6x the sheets keep the cloud's hue within a luminance floor and ceiling", async ({ browser }) => {
    const cloud = (await cloudFrames(browser)).frames;
    const hybrid = (await hybridFrames(browser)).frames;
    const rows = (["cusp6x", "cusp11x", "fork14x"] as PoseId[]).flatMap((id) => patchReadings(cloud[id], hybrid[id], id));
    console.log(JSON.stringify({ case: "zoom-light", rows }));
    expect(rows.length).toBe(4);
    for (const row of rows) {
      expect(row.cloudLuma).toBeGreaterThan(40);
      expect(row.ratio, `${row.pose} ${row.patch} luminance ratio`).toBeGreaterThanOrEqual(ZOOM_LUMA[0]);
      expect(row.ratio, `${row.pose} ${row.patch} luminance ratio`).toBeLessThanOrEqual(ZOOM_LUMA[1]);
      expect(row.hueGap, `${row.pose} ${row.patch} hue gap`).toBeLessThanOrEqual(HUE_DEGREES);
      expect(row.chroma, `${row.pose} ${row.patch} chroma ratio`).toBeGreaterThanOrEqual(ZOOM_CHROMA_FLOOR);
    }
  });

  contract("the judged patches visibly change against the base hybrid", async ({ browser }) => {
    const hybrid = (await hybridFrames(browser)).frames;
    const rows = (Object.keys(BASE_BLOCKS) as PoseId[]).map((id) => {
      const now = (PATCHES[id] ?? []).map(([, rect]) => blockHex(hybrid[id], rect)).join("");
      return { pose: id, share: changedShare(BASE_BLOCKS[id]!, now) };
    });
    console.log(JSON.stringify({ case: "visible-change", rows }));
    expect(rows.length).toBe(4);
    for (const row of rows) expect(row.share, `${row.pose} changed block share`).toBeGreaterThanOrEqual(GUARD_SHARE);
  });

  contract("no point is lost while the camera moves and the backing store stays at the device pixel ratio", async ({ browser }) => {
    for (const options of [DESKTOP, TABLET]) {
      const session = await openSim(browser, options, { geometryMode: "hybrid", autoRotate: true, continuousSpin: true });
      await session.page.waitForTimeout(1500);
      const rest = await session.canvas.evaluate((el) => ({ points: el.dataset.orbit3dPoints, visible: el.dataset.orbit3dVisiblePoints, cloud: el.dataset.orbit3dHybridCloudPoints, triangles: el.dataset.orbit3dTriangles }));
      expect(Number(rest.visible)).toBeGreaterThan(0);
      expect(Number(rest.triangles)).toBeGreaterThan(0);
      const samples = await session.canvas.evaluate(async (el: HTMLCanvasElement) => {
        const out: { points?: string; visible?: string; cloud?: string; triangles?: string; azimuth?: string; distance?: string; backing: boolean }[] = [];
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        for (let frame = 0; frame < 90; frame += 1) {
          if (frame % 30 === 15) el.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, clientX: cx, clientY: cy, deltaY: frame < 45 ? 100 : -100 }));
          await new Promise((resolve) => requestAnimationFrame(resolve));
          out.push({
            points: el.dataset.orbit3dPoints, visible: el.dataset.orbit3dVisiblePoints, cloud: el.dataset.orbit3dHybridCloudPoints,
            triangles: el.dataset.orbit3dTriangles, azimuth: el.dataset.orbit3dCameraAzimuth, distance: el.dataset.orbit3dCameraDistance,
            backing: el.width === Math.round(el.clientWidth * devicePixelRatio) && el.height === Math.round(el.clientHeight * devicePixelRatio),
          });
        }
        return out;
      });
      const cameras = new Set(samples.map((s) => `${s.azimuth}|${s.distance}`));
      console.log(JSON.stringify({ case: "motion", viewport: options.viewport, rest, cameras: cameras.size, samples: samples.length }));
      expect(cameras.size, "the camera moved").toBeGreaterThan(10);
      for (const sample of samples) {
        expect(sample.backing).toBe(true);
        expect({ points: sample.points, visible: sample.visible, cloud: sample.cloud, triangles: sample.triangles }).toEqual(rest);
      }
      expect(session.errors).toEqual([]);
      await session.context.close();
    }
  });

  contract("frame time at the tablet viewport and build time stay within the cost bounds", async ({ browser }) => {
    const timing = async (options: BrowserContextOptions, poses: ("opening" | "cusp6x" | "cusp11x")[]) => {
      const session = await openSim(browser, options, { geometryMode: "hybrid", autoRotate: true, continuousSpin: true });
      const rows: { pose: string; medianMs: number; frames: number }[] = [];
      for (const id of poses) {
        const pose = POSES[id];
        if (pose.anchor && pose.steps > 0) {
          const already = rows.length === 0 ? 0 : POSES[poses[rows.length - 1]].steps;
          await session.canvas.evaluate((el, { fx, fy, steps }) => {
            const r = el.getBoundingClientRect();
            for (let i = 0; i < steps; i += 1) {
              el.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, clientX: r.left + r.width * fx, clientY: r.top + r.height * fy, deltaY: -100 }));
            }
          }, { fx: pose.anchor.x / 1440, fy: pose.anchor.y / 900, steps: pose.steps - already });
        }
        await session.page.waitForTimeout(1500);
        const intervals = await session.page.evaluate(() => new Promise<number[]>((resolve) => {
          const out: number[] = [];
          const gl = document.querySelector<HTMLCanvasElement>(".sim-view__canvas")!.getContext("webgl2")!;
          const pixel = new Uint8Array(4);
          let last = performance.now();
          const end = last + 6000;
          const tick = (now: number) => {
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
            out.push(now - last);
            last = now;
            if (now < end) requestAnimationFrame(tick); else resolve(out.slice(1));
          };
          requestAnimationFrame(tick);
        }));
        intervals.sort((a, b) => a - b);
        rows.push({ pose: id, medianMs: intervals[Math.floor(intervals.length / 2)], frames: intervals.length });
      }
      expect(session.errors).toEqual([]);
      await session.context.close();
      return { rows, buildMs: session.buildMs };
    };
    const tablet = await timing(TABLET, ["opening", "cusp6x", "cusp11x"]);
    const desktop = await timing(DESKTOP, ["opening", "cusp6x", "cusp11x"]);
    console.log(JSON.stringify({ case: "cost", tablet, desktop, base: { tablet: BASE_TABLET_FRAME_MS, buildMs: BASE_BUILD_MS } }));
    for (const row of tablet.rows) {
      expect(row.frames).toBeGreaterThan(60);
      expect(row.medianMs, `tablet ${row.pose} median frame ms`).toBeLessThanOrEqual(frameBound(BASE_TABLET_FRAME_MS[row.pose as "opening"]));
    }
    for (const row of desktop.rows) {
      expect(row.frames).toBeGreaterThan(60);
      expect(row.medianMs, `desktop ${row.pose} median frame ms`).toBeLessThanOrEqual(DESKTOP_FRAME_CEILING_MS);
    }
    expect(desktop.buildMs, "desktop build to complete, ms").toBeLessThanOrEqual(buildBound(BASE_BUILD_MS));
  });
});
// AUTOMETTA-CONTRACT-END
