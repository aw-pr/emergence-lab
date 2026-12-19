import { test, expect, type Browser, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/212-hybrid-cull.md
const contract = process.env.HYBRID_212 === "1" ? test : test.skip;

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

// Teardrop fringe rectangles at the opening, device pixels [x, y, w, h].
const FRINGE_RECTS: [string, [number, number, number, number]][] = [
  ["left-end", [960, 760, 400, 300]],
  ["left-column", [900, 700, 300, 500]],
];
// A sparkle pixel is brighter than the mean of its 7 by 7 neighbourhood by more
// than SPARKLE_LIFT: what a lone point draws and a smooth sheet does not.
const SPARKLE_LIFT = 25;
// data-orbit3d-hybrid-drawn-points: points the hybrid point pass draws with
// non-zero weight after the cull, as a share of data-orbit3d-points.
const DRAWN_SHARE_FLOOR = 0.5;
const SPARKLE_RATIO = [0.85, 1.3];
const NEAR_CLOUD_TOLERANCE = 16;
const NEAR_CLOUD_SHARE = 0.75;

// Hybrid with light and edge (the 211 reference build) over the left-end
// rectangle: 16 px block mean RGB, hex. 212 starts from 211.
const PREDECESSOR_FRINGE_BLOCKS =
  "010103010104010103020103010103040306020104010103453642271f2a18131e16121c19141f0302050101030202040101030101030101030101030e0c0e110f1102020401010301010301010309080d0101030101030101030101030101040101038164703a2f3b483a566d57815a496c0605090101030202040101030404070101030302050e0a11231b2502010304040601010301010303030501010302010403030506050707060a09070b53415c897281b28fa6a781a19f7aa40f0c120202050605090303060e0a0f0403060605093b30476b567f050407040306060408010103010103030305272125271f23281e24261e265b4e4f997295d19cb3bd8fa0bd959dc2a1a019141808070b0e0c11100d14422f480e0b12130f18624f755645670605090605090a080e0101030101030101032e2331635367b899bd5c4a6973567b8e719ca180ad8062948061928a65912c222b35272f403336382d316c59682620251c171d82687d44354715111a0f0d141d172401010301010301010307060a17131e5c4d6b624f736f5b7f826a97a487bb846a9a755d877760825b4f691d172418131e1e17243a2c40211823271d268a687c43363a221c1f201b1f2a232b010103010103020205070608271f2f8f658b755b777c64858e7292a185b4bb9fcac6abcda486b1a58cc0231d2c1c17231e19263a2f461b16221b1622705b83614d7219131d21182232262e0101030504060101034d3e56c79ec2dcb0cda3848bb08ca2795f78b792bbc8a1d7d6b5e1f8cbe4c19dd8645572231b26231c293b30461c17241e19262c24368067981b162217131e1a152001010307060a030205433349715881b388c4be92c9cfa4d5d6b2efe5bbfcebbcf7dcaceee0abf5d9b0f3d0afe455454c4d3d424b3d4042373a3c323832293349394e261e2c201a271e192601010303030502020534293f8a5e857f5986c0a0d4af92bea58eb5ae98bfbca8ced1bde3e6cefbeed7ffe8ceffc4b3d478618972567c57405e533d544e3a4a53414a4a3b3f493d3f3c323901010301010301010309070b796665a88c8aa6838d7d636f6a535e614b575c47545b45524e3c49ac8eb4d5b7dedbc8e8f0ddfee5c3ffdab6f7c9a9e5b094ca947baa79618b5b446459415a01010301010302020409080a30252c8a6988745a7668516c4b3a503a2e3e372b3a3b2f3d372d3a644f6da986c0a988c0cea9eae1bef7e1baffe2baffebc7ffecccffe2bbffdebafccbaae70101030101030101040504060c0a10423550584769453853392e452f263a261f2f382d434c3d5b4335479e76ada382bca988c7bd98ddc9a2ecdcb5fee4c3ffedd1ffe3bdffe2baffe3bbff0101030101030101030101030202041a1520624e745140604f3c583a2e3e342a3e88679c7e5c8a3d2f43644d5e9a7bb6b08fc6b28fd0b28ed2c39ce6d7b1f9dfb8ffdebaffdebaffdfbbff0101030101030101030303050706071812197f5f7f75576f6a575dd3a6b2d0a2bfd7a9c3c19bb1765f7133283458435fcaa4ccae8ac5ad89c9b28ed2bf98e1e5bff7e0bafdddb5ffdfb7ff01010301010302020405050748373f867470967884554256483850a98bbfb794d3b591d5b08dd07a6290261f2a2d242b77577dc29bd3ab89c5ad8bc9d1a7e1dbafead9b4f1debaf8d7adfa010103010103010103010103453448bd91b45e4b643f344128213198768d3b2c3a281d263226314d384e231c2b1d182030252d6d557e9a7cb7aa87c6b995d8cfa6f1c29be3be98e0c69ee8010103010103010103010103392b3a29213217121d130f160b080e09070a0706080202040e0b0f53434a2f2538100d151c161f43353d3f3047876ca0ac89c9c69cddc9a3ddcf9fe1bf98dd";
const GUARD_SHARE = 0.3;
const GUARD_DELTA = 6;

// Cost against the base measured on the planning machine (card, Cost).
const BASE_TABLET_FRAME_MS: Record<"opening" | "cusp6x" | "cusp11x", number> = { opening: 4.1, cusp6x: 4.5, cusp11x: 4.3 };
const DESKTOP_FRAME_CEILING_MS = 20;
const BASE_BUILD_MS = 14_900;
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

function lumaAt(image: DecodedImage, x: number, y: number) {
  const i = (y * image.width + x) * 4;
  return 0.2126 * image.rgba[i] + 0.7152 * image.rgba[i + 1] + 0.0722 * image.rgba[i + 2];
}
function sparkleShare(image: DecodedImage, [x0, y0, w, h]: [number, number, number, number]) {
  let count = 0;
  for (let y = y0 + 3; y < y0 + h - 3; y += 1) {
    for (let x = x0 + 3; x < x0 + w - 3; x += 1) {
      let sum = 0;
      for (let dy = -3; dy <= 3; dy += 1) for (let dx = -3; dx <= 3; dx += 1) sum += lumaAt(image, x + dx, y + dy);
      if (lumaAt(image, x, y) - sum / 49 > SPARKLE_LIFT) count += 1;
    }
  }
  return count / ((w - 6) * (h - 6));
}
function nearShare(image: DecodedImage, cloud: DecodedImage, [x0, y0, w, h]: [number, number, number, number]) {
  let count = 0;
  for (let y = y0; y < y0 + h; y += 1) {
    for (let x = x0; x < x0 + w; x += 1) {
      const i = (y * image.width + x) * 4;
      const delta = Math.max(Math.abs(image.rgba[i] - cloud.rgba[i]), Math.abs(image.rgba[i + 1] - cloud.rgba[i + 1]), Math.abs(image.rgba[i + 2] - cloud.rgba[i + 2]));
      if (delta <= NEAR_CLOUD_TOLERANCE) count += 1;
    }
  }
  return count / (w * h);
}

const sha = (image: DecodedImage) => createHash("sha256").update(image.rgba).digest("hex");

const ALL: PoseId[] = ["opening", "cusp6x", "cusp11x", "fork14x", "bulb6x"];
// A failed case restarts the worker; frames captured earlier in this run are
// kept under the run's output directory, which Playwright empties per run.
// The PNGs there (test-results/hybrid-212-frames/{cloud,hybrid}/<pose>.png)
// are the look pack.
async function armFrames(browser: Browser, geometryMode: string) {
  const dir = join(test.info().project.outputDir, "hybrid-212-frames", geometryMode);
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

test.describe("212 hybrid cull", () => {
  contract("cloud mode is unchanged pixel for pixel at all five poses", async ({ browser }) => {
    const { frames } = await cloudFrames(browser);
    const now = Object.fromEntries(ALL.map((id) => [id, sha(frames[id])]));
    console.log(JSON.stringify({ case: "cloud-unchanged", now }));
    expect(now).toEqual(CLOUD_SHA);
  });

  contract("the teardrop fringe at the opening sparkles like the cloud", async ({ browser }) => {
    const cloud = (await cloudFrames(browser)).frames.opening;
    const hybrid = (await hybridFrames(browser)).frames.opening;
    const rows = FRINGE_RECTS.map(([name, rect]) => {
      const cloudShare = sparkleShare(cloud, rect);
      return { name, cloudShare, ratio: sparkleShare(hybrid, rect) / cloudShare };
    });
    console.log(JSON.stringify({ case: "fringe-sparkle", rows }));
    expect(rows.length).toBe(2);
    for (const row of rows) {
      expect(row.cloudShare).toBeGreaterThan(0.02);
      expect(row.ratio, `${row.name} sparkle ratio`).toBeGreaterThanOrEqual(SPARKLE_RATIO[0]);
      expect(row.ratio, `${row.name} sparkle ratio`).toBeLessThanOrEqual(SPARKLE_RATIO[1]);
    }
  });

  contract("the left end at the opening matches the cloud pixel for pixel over most of its area", async ({ browser }) => {
    const cloud = (await cloudFrames(browser)).frames.opening;
    const hybrid = (await hybridFrames(browser)).frames.opening;
    const share = nearShare(hybrid, cloud, FRINGE_RECTS[0][1]);
    console.log(JSON.stringify({ case: "fringe-near-cloud", share }));
    expect(share, "left-end share within 16 levels of cloud").toBeGreaterThanOrEqual(NEAR_CLOUD_SHARE);
  });

  contract("the left end visibly changes against hybrid with light and edge", async ({ browser }) => {
    const hybrid = (await hybridFrames(browser)).frames.opening;
    const share = changedShare(PREDECESSOR_FRINGE_BLOCKS, blockHex(hybrid, FRINGE_RECTS[0][1]));
    console.log(JSON.stringify({ case: "visible-change", share }));
    expect(share, "left-end changed block share").toBeGreaterThanOrEqual(GUARD_SHARE);
  });

  contract("the points drawn are reported, many more than today, and none is lost while the camera moves; the backing store stays at the device pixel ratio", async ({ browser }) => {
    for (const options of [DESKTOP, TABLET]) {
      const session = await openSim(browser, options, { geometryMode: "hybrid", autoRotate: true, continuousSpin: true });
      await session.page.waitForTimeout(1500);
      const rest = await session.canvas.evaluate((el) => ({ points: el.dataset.orbit3dPoints, visible: el.dataset.orbit3dVisiblePoints, cloud: el.dataset.orbit3dHybridCloudPoints, triangles: el.dataset.orbit3dTriangles, drawn: el.dataset.orbit3dHybridDrawnPoints }));
      expect(Number(rest.visible)).toBeGreaterThan(0);
      expect(Number(rest.triangles)).toBeGreaterThan(0);
      expect(rest.drawn, "data-orbit3d-hybrid-drawn-points").toMatch(/^[0-9]+$/);
      expect(Number(rest.drawn), "points drawn over points built").toBeGreaterThanOrEqual(DRAWN_SHARE_FLOOR * Number(rest.points));
      expect(Number(rest.drawn)).toBeLessThanOrEqual(Number(rest.points));
      const samples = await session.canvas.evaluate(async (el: HTMLCanvasElement) => {
        const out: { points?: string; visible?: string; cloud?: string; triangles?: string; drawn?: string; azimuth?: string; distance?: string; backing: boolean }[] = [];
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        for (let frame = 0; frame < 90; frame += 1) {
          if (frame % 30 === 15) el.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, clientX: cx, clientY: cy, deltaY: frame < 45 ? 100 : -100 }));
          await new Promise((resolve) => requestAnimationFrame(resolve));
          out.push({
            points: el.dataset.orbit3dPoints, visible: el.dataset.orbit3dVisiblePoints, cloud: el.dataset.orbit3dHybridCloudPoints,
            triangles: el.dataset.orbit3dTriangles, drawn: el.dataset.orbit3dHybridDrawnPoints, azimuth: el.dataset.orbit3dCameraAzimuth, distance: el.dataset.orbit3dCameraDistance,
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
        expect({ points: sample.points, visible: sample.visible, cloud: sample.cloud, triangles: sample.triangles, drawn: sample.drawn }).toEqual(rest);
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
