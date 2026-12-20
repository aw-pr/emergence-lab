import { test, expect, type Browser, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/215-hybrid-drop.md
const contract = process.env.HYBRID_215 === "1" ? test : test.skip;

const SLUG = "logistic-mandelbrot";
const DESKTOP: BrowserContextOptions = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const TABLET: BrowserContextOptions = { viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
type Tier = "desktop" | "tablet";
const TIERS: [Tier, BrowserContextOptions][] = [["desktop", DESKTOP], ["tablet", TABLET]];

// Poses of docs/plans/2026-12-18-hybrid-levers.md: double-click reset, then
// pointer-centred wheel notches (deltaY -100) at an anchor given in CSS pixels
// of the 1440 by 900 canvas. On the tablet the anchor is the same fraction of
// the canvas.
const POSES = {
  opening: { anchor: null, steps: 0 },
  cusp6x: { anchor: { x: 540, y: 455 }, steps: 12 },
  cusp11x: { anchor: { x: 540, y: 455 }, steps: 16 },
  fork14x: { anchor: { x: 759, y: 512 }, steps: 20 },
  bulb6x: { anchor: { x: 839, y: 357 }, steps: 12 },
} as const;
type PoseId = keyof typeof POSES;
const CLOUD_POSES: PoseId[] = ["opening", "cusp6x", "cusp11x", "fork14x", "bulb6x"];

// Cloud frames at dbaa46baa (the 212 spec's literals), sha256 of the decoded
// RGBA canvas screenshot on DESKTOP.
const CLOUD_SHA: Record<PoseId, string> = {
  opening: "010e42edb5c9ce317d535bb7bfe3d7e77771f70c40805330873c1c7d0412d1db",
  cusp6x: "9afb684f756713d947aafde71e585020952db08132f325719be99934390e1de6",
  cusp11x: "eae7c85a7ee7d78082ca761e2196f2ecf17f093374c728c8afe2af13d606a27d",
  fork14x: "5e786cfb1231788aa5670b3761838ec9b9295f61efa70210f7f8d28242ceb64a",
  bulb6x: "100fb36e85a1e9c23759a57cdf3b9f387c595a6f68bd090ecfb1ede5d07750a3",
};

// Layout counters. Cloud: the landed layout, unchanged by this card. Hybrid:
// the reference build with the idle slots dropped.
type Layout = { points: string; slots: string; visiblePoints: string; detailBaseSlots: string; detailPoints: string; mainBoundBytes: string; detailBoundBytes: string };
const CLOUD_LAYOUT: Record<Tier, Layout> = {
  desktop: { points: "17447088", slots: "2180886", visiblePoints: "17389214", detailBaseSlots: "1045353", detailPoints: "9084264", mainBoundBytes: "267610368", detailBoundBytes: "290696448" },
  tablet: { points: "2537680", slots: "317210", visiblePoints: "2517500", detailBaseSlots: "81537", detailPoints: "1885384", mainBoundBytes: "20873472", detailBoundBytes: "60332288" },
};
const HYBRID_LAYOUT: Record<Tier, Layout> = {
  desktop: { points: "12007064", slots: "1500883", visiblePoints: "12003713", detailBaseSlots: "777716", detailPoints: "5785336", mainBoundBytes: "199095296", detailBoundBytes: "185130752" },
  tablet: { points: "1820896", slots: "227612", visiblePoints: "1813082", detailBaseSlots: "33258", detailPoints: "1554832", mainBoundBytes: "8514048", detailBoundBytes: "49754624" },
};
// What hybrid draws, equal to landed hybrid: the drop removes nothing visible.
type Drawn = { hybridDrawnPoints: string; triangles: string; hybridCloudPoints: string; bandPoints: string };
const HYBRID_DRAWN: Record<Tier, Drawn> = {
  desktop: { hybridDrawnPoints: "11527863", triangles: "754734", hybridCloudPoints: "3978528", bandPoints: "306984" },
  tablet: { hybridDrawnPoints: "1609430", triangles: "521846", hybridCloudPoints: "397424", bandPoints: "130832" },
};
const BYTES_PER_POINT = 32;

// The hybrid opening after the drop, sha256 of the decoded RGBA canvas
// screenshot; byte-identical across cold loads of the reference build.
const HYBRID_OPENING_SHA: Record<Tier, string> = {
  desktop: "d0c384042097451188f8789d501ffb79411041a7cd8c02216dd47d2547f449ae",
  tablet: "269ffeeb013255dfca030fe6fe9f1728500f617fd73bee936c0367b60745c762",
};

// Landed hybrid (BASE) fingerprints: whole-frame mean luma, the 6 by 6 tile
// mean lumas (row-major from the top left) and the sparkle share.
type Fingerprint = { mean: number; sparkle: number; tiles: number[] };
const LANDED_HYBRID: Record<string, Fingerprint> = {
  "desktop-opening": { mean: 9.6392, sparkle: 0.008921, tiles: [5.735, 1.144, 1.144, 1.235, 1.144, 1.78, 5.735, 1.144, 1.154, 2.999, 1.144, 1.144, 5.779, 1.144, 29.145, 40.642, 1.144, 1.144, 5.78, 1.144, 76.484, 66.39, 1.144, 1.144, 5.742, 3.339, 15.71, 23.533, 3.266, 1.144, 9.981, 3.285, 14.031, 8.102, 1.144, 1.144] },
  "desktop-cusp6x": { mean: 29.5433, sparkle: 0.012993, tiles: [6.131, 12.203, 18.074, 5.552, 10.728, 10.352, 5.741, 23.584, 54.885, 31.507, 42.302, 14.668, 5.779, 39.112, 87.418, 66.08, 59.245, 17.056, 5.78, 25.109, 33.888, 57.582, 97.484, 69.184, 5.742, 13.326, 45.189, 14.845, 21.411, 81.608, 9.981, 13.508, 13.771, 5.794, 13.066, 25.876] },
  "desktop-cusp11x": { mean: 37.0712, sparkle: 0.009419, tiles: [16.441, 27.095, 41.705, 51.867, 32.562, 36.668, 35.394, 48.445, 59.722, 49.073, 42.203, 44.91, 18.896, 60.282, 77.295, 73.502, 52.1, 49.223, 11.076, 38.576, 25.005, 41.52, 73.883, 95.405, 9.51, 31.622, 24.838, 30.945, 22.332, 17.186, 12.438, 22.719, 21.778, 6.038, 12.444, 19.864] },
  "desktop-bulb6x": { mean: 16.4318, sparkle: 0.006816, tiles: [5.738, 1.149, 1.147, 1.145, 1.94, 1.934, 5.739, 1.164, 1.19, 3.786, 1.864, 1.216, 5.791, 2.452, 10.448, 27.313, 2.327, 1.147, 7.433, 7.044, 69.294, 50.192, 4.055, 1.144, 19.639, 25.737, 72.361, 70.845, 2.202, 1.144, 38.008, 37.076, 74.618, 29.501, 2.617, 1.144] },
  "tablet-opening": { mean: 9.74, sparkle: 0.010744, tiles: [5.987, 1.144, 1.144, 1.144, 1.208, 1.733, 5.987, 1.144, 1.15, 1.872, 1.578, 1.144, 6.028, 2.614, 25.871, 38.302, 1.344, 1.144, 6.036, 2.298, 73.019, 65.563, 1.173, 1.144, 5.987, 5.416, 16.471, 24.094, 6.006, 1.144, 9.633, 5.39, 14.878, 9.333, 1.322, 1.144] },
  "tablet-cusp6x": { mean: 33.2081, sparkle: 0.014915, tiles: [23.417, 9.895, 4.575, 14.882, 2.433, 1.764, 33.138, 35.38, 53.459, 37.649, 18.713, 3.407, 57.259, 72.301, 70.458, 54.194, 19.393, 13.416, 36.94, 24.487, 38.004, 76.737, 74.622, 27.005, 20.768, 28.221, 30.466, 24.005, 58.238, 88.859, 22.029, 17.202, 1.929, 5.967, 37.738, 56.475] },
};
const JUDGED: [Tier, PoseId][] = [["desktop", "opening"], ["desktop", "cusp6x"], ["desktop", "cusp11x"], ["desktop", "bulb6x"], ["tablet", "opening"], ["tablet", "cusp6x"]];
// Renumbering the slots lights a different, thinner set of chaotic dust
// grains (the per-slot hash), so the bounds give room on the dim side and, on
// the bright side, only what the reference build's own readings need.
const MEAN_LUMA_RATIO = [0.985, 1.003];
const TILE_FLOOR_LUMA = 2.0;
const TILE_RATIO = [0.9, 1.02];
const SPARKLE_RATIO = [0.97, 1.04];
// A sparkle pixel is brighter than the mean of its 7 by 7 neighbourhood by more
// than SPARKLE_LIFT (the 212 definition), counted over the whole frame.
const SPARKLE_LIFT = 25;
// A hybrid to cloud to hybrid round trip redraws a few dozen pixels of the
// opening differently from the cold load, on the landed build too.
const ROUND_TRIP_PIXELS = 2000;

async function openSim(browser: Browser, options: BrowserContextOptions, values: Record<string, unknown>) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(([slug, stored]) => {
    localStorage.setItem(`el:values:${slug}`, JSON.stringify(stored));
  }, [SLUG, { __format: 2, autoRotate: false, continuousSpin: false, cascadeReveal: false, cycleSpeed: 0, realAxisSweep: false, ...values }] as const);
  await page.goto(`/#/${SLUG}`);
  const canvas = page.locator(".sim-view__canvas");
  await waitBuilt(page, String(values.geometryMode));
  expect(await canvas.getAttribute("data-orbit3d-geometry"), "data-orbit3d-geometry after a cold load").toBe(String(values.geometryMode));
  return { context, page, canvas, errors };
}

async function waitBuilt(page: Page, geometry: string) {
  await page.waitForFunction((g) => {
    const c = document.querySelector<HTMLCanvasElement>(".sim-view__canvas");
    return c?.dataset.simulationRenderer === "gpu-orbit3d" && c?.dataset.orbit3dBuild === "complete"
      && Number(c?.dataset.orbit3dPoints) > 0 && c?.dataset.orbit3dGeometry === g;
  }, geometry, { timeout: 480_000, polling: 250 });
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
    await canvas.evaluate((el, { fx, fy, steps }) => {
      const r = el.getBoundingClientRect();
      for (let i = 0; i < steps; i += 1) {
        el.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, clientX: r.left + r.width * fx, clientY: r.top + r.height * fy, deltaY: -100 }));
      }
    }, { fx: pose.anchor.x / 1440, fy: pose.anchor.y / 900, steps: pose.steps });
    await settle(page, canvas);
  }
}

function lookDir(kind: "cloud" | "hybrid") {
  const dir = join(test.info().project.outputDir, "hybrid-215-frames", kind);
  mkdirSync(dir, { recursive: true });
  return dir;
}
async function capture(page: Page, canvas: Locator, id: PoseId, file: string) {
  await goTo(page, canvas, id);
  return decodePng(await canvas.screenshot({ path: file }));
}

const readLayout = (canvas: Locator) => canvas.evaluate((el) => ({
  points: el.dataset.orbit3dPoints, slots: el.dataset.orbit3dSlots, visiblePoints: el.dataset.orbit3dVisiblePoints,
  detailBaseSlots: el.dataset.orbit3dDetailBaseSlots, detailPoints: el.dataset.orbit3dDetailPoints,
  mainBoundBytes: el.dataset.orbit3dMainBoundBytes, detailBoundBytes: el.dataset.orbit3dDetailBoundBytes,
}));
const readDrawn = (canvas: Locator) => canvas.evaluate((el) => ({
  hybridDrawnPoints: el.dataset.orbit3dHybridDrawnPoints, triangles: el.dataset.orbit3dTriangles,
  hybridCloudPoints: el.dataset.orbit3dHybridCloudPoints, bandPoints: el.dataset.orbit3dBandPoints,
}));

const sha = (image: DecodedImage) => createHash("sha256").update(image.rgba).digest("hex");

function lumaPlane(image: DecodedImage) {
  const luma = new Float64Array(image.width * image.height);
  for (let p = 0; p < luma.length; p += 1) {
    luma[p] = 0.2126 * image.rgba[p * 4] + 0.7152 * image.rgba[p * 4 + 1] + 0.0722 * image.rgba[p * 4 + 2];
  }
  return luma;
}
function fingerprint(image: DecodedImage): Fingerprint {
  const { width: w, height: h } = image;
  const luma = lumaPlane(image);
  const sat = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) {
    let row = 0;
    for (let x = 0; x < w; x += 1) {
      row += luma[y * w + x];
      sat[(y + 1) * (w + 1) + x + 1] = sat[y * (w + 1) + x + 1] + row;
    }
  }
  const box = (x0: number, y0: number, x1: number, y1: number) =>
    sat[y1 * (w + 1) + x1] - sat[y0 * (w + 1) + x1] - sat[y1 * (w + 1) + x0] + sat[y0 * (w + 1) + x0];
  const tiles: number[] = [];
  for (let ty = 0; ty < 6; ty += 1) {
    for (let tx = 0; tx < 6; tx += 1) {
      const x0 = Math.floor((tx * w) / 6), x1 = Math.floor(((tx + 1) * w) / 6);
      const y0 = Math.floor((ty * h) / 6), y1 = Math.floor(((ty + 1) * h) / 6);
      tiles.push(box(x0, y0, x1, y1) / ((x1 - x0) * (y1 - y0)));
    }
  }
  let sparkles = 0;
  for (let y = 3; y < h - 3; y += 1) {
    for (let x = 3; x < w - 3; x += 1) {
      if (luma[y * w + x] - box(x - 3, y - 3, x + 4, y + 4) / 49 > SPARKLE_LIFT) sparkles += 1;
    }
  }
  return { mean: box(0, 0, w, h) / (w * h), sparkle: sparkles / ((w - 6) * (h - 6)), tiles };
}
function differingPixels(a: DecodedImage, b: DecodedImage) {
  expect(b.width, "frame width").toBe(a.width);
  expect(b.height, "frame height").toBe(a.height);
  let count = 0;
  for (let i = 0; i < a.rgba.length; i += 4) {
    if (a.rgba[i] !== b.rgba[i] || a.rgba[i + 1] !== b.rgba[i + 1] || a.rgba[i + 2] !== b.rgba[i + 2]) count += 1;
  }
  return count;
}

async function setGeometry(page: Page, value: "cloud" | "hybrid") {
  return page.evaluate((v) => {
    const label = [...document.querySelectorAll("label")].find((l) => (l.textContent ?? "").trim().startsWith("Geometry"));
    const control = label?.querySelector<HTMLSelectElement | HTMLInputElement>("select, input");
    if (!control) return { ok: false, before: "", after: "" };
    const proto = control.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const before = control.value;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(control, v);
    control.dispatchEvent(new Event("input", { bubbles: true }));
    control.dispatchEvent(new Event("change", { bubbles: true }));
    return { ok: true, before, after: control.value };
  }, value);
}

test.describe("215 hybrid drop", () => {
  contract("cloud mode is unchanged: frames and layout counters", async ({ browser }) => {
    const dir = lookDir("cloud");
    const frames: Record<string, string> = {};
    const layouts: Record<string, Layout> = {};
    const geometries: Record<string, string | null> = {};
    for (const [tier, options] of TIERS) {
      const session = await openSim(browser, options, { geometryMode: "cloud" });
      layouts[tier] = (await readLayout(session.canvas)) as Layout;
      geometries[tier] = await session.canvas.getAttribute("data-orbit3d-geometry");
      const poses = tier === "desktop" ? CLOUD_POSES : (["opening", "cusp6x"] as PoseId[]);
      for (const id of poses) {
        const frame = await capture(session.page, session.canvas, id, join(dir, `${tier}-${id}.png`));
        if (tier === "desktop") frames[id] = sha(frame);
      }
      expect(session.errors, `${tier} cloud page errors`).toEqual([]);
      await session.context.close();
    }
    console.log(JSON.stringify({ case: "cloud-unchanged", frames, layouts, geometries }));
    for (const id of CLOUD_POSES) expect(frames[id], `desktop cloud ${id} frame sha256`).toBe(CLOUD_SHA[id]);
    for (const [tier] of TIERS) {
      expect(geometries[tier], `${tier} data-orbit3d-geometry`).toBe("cloud");
      expect(layouts[tier], `${tier} cloud layout counters`).toEqual(CLOUD_LAYOUT[tier]);
    }
  });

  contract("hybrid submits only slots that can draw: exact counters on desktop and tablet", async ({ browser }) => {
    const rows: { tier: Tier; layout: Layout; drawn: Drawn }[] = [];
    for (const [tier, options] of TIERS) {
      const session = await openSim(browser, options, { geometryMode: "hybrid" });
      await session.page.waitForTimeout(1500);
      rows.push({ tier, layout: (await readLayout(session.canvas)) as Layout, drawn: (await readDrawn(session.canvas)) as Drawn });
      expect(session.errors, `${tier} hybrid page errors`).toEqual([]);
      await session.context.close();
    }
    console.log(JSON.stringify({ case: "hybrid-counters", rows }));
    for (const { tier, layout, drawn } of rows) {
      expect(layout.points, `${tier} data-orbit3d-points`).toBe(HYBRID_LAYOUT[tier].points);
      expect(layout, `${tier} hybrid layout counters`).toEqual(HYBRID_LAYOUT[tier]);
      expect(drawn, `${tier} hybrid drawn points, triangles, cloud points and band points`).toEqual(HYBRID_DRAWN[tier]);
      expect(Number(layout.mainBoundBytes) + Number(layout.detailBoundBytes), `${tier} main plus detail bound bytes against points times ${BYTES_PER_POINT}`)
        .toBe(Number(layout.points) * BYTES_PER_POINT);
    }
  });

  contract("no point is lost while the camera moves and the backing store stays at the device pixel ratio", async ({ browser }) => {
    for (const [tier, options] of TIERS) {
      const session = await openSim(browser, options, { geometryMode: "hybrid", autoRotate: true, continuousSpin: true });
      await session.page.waitForTimeout(1500);
      const read = (el: HTMLCanvasElement) => ({
        points: el.dataset.orbit3dPoints, visible: el.dataset.orbit3dVisiblePoints, slots: el.dataset.orbit3dSlots,
        drawn: el.dataset.orbit3dHybridDrawnPoints, triangles: el.dataset.orbit3dTriangles,
      });
      const rest = await session.canvas.evaluate(read);
      expect(Number(rest.points), `${tier} data-orbit3d-points at rest`).toBeGreaterThan(0);
      expect(Number(rest.triangles), `${tier} data-orbit3d-triangles at rest`).toBeGreaterThan(0);
      const samples = await session.canvas.evaluate(async (el: HTMLCanvasElement) => {
        const out: { counters: string; azimuth?: string; distance?: string; backing: boolean }[] = [];
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        for (let frame = 0; frame < 90; frame += 1) {
          if (frame % 30 === 15) el.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, clientX: cx, clientY: cy, deltaY: frame < 45 ? 100 : -100 }));
          await new Promise((resolve) => requestAnimationFrame(resolve));
          out.push({
            counters: [el.dataset.orbit3dPoints, el.dataset.orbit3dVisiblePoints, el.dataset.orbit3dSlots, el.dataset.orbit3dHybridDrawnPoints, el.dataset.orbit3dTriangles].join("|"),
            azimuth: el.dataset.orbit3dCameraAzimuth, distance: el.dataset.orbit3dCameraDistance,
            backing: el.width === Math.round(el.clientWidth * devicePixelRatio) && el.height === Math.round(el.clientHeight * devicePixelRatio),
          });
        }
        return out;
      });
      const cameras = new Set(samples.map((s) => `${s.azimuth}|${s.distance}`));
      const restKey = [rest.points, rest.visible, rest.slots, rest.drawn, rest.triangles].join("|");
      const changed = samples.filter((s) => s.counters !== restKey).length;
      const badBacking = samples.filter((s) => !s.backing).length;
      console.log(JSON.stringify({ case: "motion", tier, rest, cameras: cameras.size, samples: samples.length, changed, badBacking }));
      expect(cameras.size, `${tier} distinct camera poses while moving`).toBeGreaterThan(10);
      expect(changed, `${tier} frames whose points, visible points, slots, drawn points or triangles differ from rest`).toBe(0);
      expect(badBacking, `${tier} frames whose backing store is not CSS size times the device pixel ratio`).toBe(0);
      expect(session.errors, `${tier} page errors`).toEqual([]);
      await session.context.close();
    }
  });

  contract("the hybrid picture: the opening is the one layout the rule allows, and zoomed frames stay within the stated dust tolerance of landed hybrid", async ({ browser }) => {
    const dir = lookDir("hybrid");
    const openings: Partial<Record<Tier, string>> = {};
    const rows: { key: string; meanRatio: number; tileMin: number; tileMax: number; tilesJudged: number; sparkleRatio: number }[] = [];
    for (const [tier, options] of TIERS) {
      const session = await openSim(browser, options, { geometryMode: "hybrid" });
      for (const [judgedTier, id] of JUDGED) {
        if (judgedTier !== tier) continue;
        const frame = await capture(session.page, session.canvas, id, join(dir, `${tier}-${id}.png`));
        if (id === "opening") openings[tier] = sha(frame);
        const key = `${tier}-${id}`;
        const landed = LANDED_HYBRID[key];
        const now = fingerprint(frame);
        const ratios = landed.tiles.map((t, k) => (t >= TILE_FLOOR_LUMA ? now.tiles[k] / t : null)).filter((r): r is number => r !== null);
        rows.push({ key, meanRatio: now.mean / landed.mean, tileMin: Math.min(...ratios), tileMax: Math.max(...ratios), tilesJudged: ratios.length, sparkleRatio: now.sparkle / landed.sparkle });
      }
      expect(session.errors, `${tier} hybrid page errors`).toEqual([]);
      await session.context.close();
    }
    console.log(JSON.stringify({ case: "hybrid-picture", openings, rows }));
    for (const [tier] of TIERS) expect(openings[tier], `${tier} hybrid opening frame sha256`).toBe(HYBRID_OPENING_SHA[tier]);
    expect(rows.length, "judged poses").toBe(JUDGED.length);
    for (const row of rows) {
      expect(row.tilesJudged, `${row.key} tiles at or above the luma floor`).toBeGreaterThan(0);
      expect(row.meanRatio, `${row.key} mean luma ratio to landed hybrid`).toBeGreaterThanOrEqual(MEAN_LUMA_RATIO[0]);
      expect(row.meanRatio, `${row.key} mean luma ratio to landed hybrid`).toBeLessThanOrEqual(MEAN_LUMA_RATIO[1]);
      expect(row.tileMin, `${row.key} lowest tile luma ratio to landed hybrid`).toBeGreaterThanOrEqual(TILE_RATIO[0]);
      expect(row.tileMax, `${row.key} highest tile luma ratio to landed hybrid`).toBeLessThanOrEqual(TILE_RATIO[1]);
      expect(row.sparkleRatio, `${row.key} sparkle share ratio to landed hybrid`).toBeGreaterThanOrEqual(SPARKLE_RATIO[0]);
      expect(row.sparkleRatio, `${row.key} sparkle share ratio to landed hybrid`).toBeLessThanOrEqual(SPARKLE_RATIO[1]);
    }
  });

  contract("switching Geometry in the panel without a reload rebuilds each mode as a cold load does", async ({ browser }) => {
    const dir = lookDir("hybrid");
    const session = await openSim(browser, DESKTOP, { geometryMode: "hybrid" });
    const coldHybrid = await capture(session.page, session.canvas, "opening", join(dir, "desktop-opening-before-switch.png"));

    const toCloud = await setGeometry(session.page, "cloud");
    await waitBuilt(session.page, "cloud");
    await session.page.waitForTimeout(1500);
    const cloudGeometry = await session.canvas.getAttribute("data-orbit3d-geometry");
    const cloudLayout = (await readLayout(session.canvas)) as Layout;
    const cloudHybridOnly = await session.canvas.evaluate((el) => ({
      hybridDrawnPoints: el.dataset.orbit3dHybridDrawnPoints ?? null, bandPoints: el.dataset.orbit3dBandPoints ?? null,
      hybridCloudPoints: el.dataset.orbit3dHybridCloudPoints ?? null, hybridCloudPointsBefore: el.dataset.orbit3dHybridCloudPointsBefore ?? null,
    }));
    const cloudFrame = await capture(session.page, session.canvas, "opening", join(lookDir("cloud"), "desktop-opening-after-switch.png"));

    const toHybrid = await setGeometry(session.page, "hybrid");
    await waitBuilt(session.page, "hybrid");
    await session.page.waitForTimeout(1500);
    const hybridLayout = (await readLayout(session.canvas)) as Layout;
    const hybridDrawn = (await readDrawn(session.canvas)) as Drawn;
    const backFrame = await capture(session.page, session.canvas, "opening", join(dir, "desktop-opening-after-round-trip.png"));
    const roundTripPixels = differingPixels(coldHybrid, backFrame);
    console.log(JSON.stringify({ case: "geometry-switch", toCloud, toHybrid, cloudGeometry, cloudLayout, cloudHybridOnly, cloudFrame: sha(cloudFrame), hybridLayout, hybridDrawn, roundTripPixels }));

    expect(toCloud.ok && toCloud.after === "cloud", "the Geometry control took the value cloud").toBe(true);
    expect(cloudGeometry, "data-orbit3d-geometry after switching to cloud").toBe("cloud");
    expect(cloudLayout, "cloud layout counters after switching to cloud").toEqual(CLOUD_LAYOUT.desktop);
    expect(cloudHybridOnly, "hybrid-only attributes (drawn points, band points, hybrid cloud points before and after) in cloud mode")
      .toEqual({ hybridDrawnPoints: null, bandPoints: null, hybridCloudPoints: null, hybridCloudPointsBefore: null });
    expect(sha(cloudFrame), "cloud opening frame sha256 after switching to cloud").toBe(CLOUD_SHA.opening);
    expect(toHybrid.ok && toHybrid.after === "hybrid", "the Geometry control took the value hybrid").toBe(true);
    expect(hybridLayout.points, "data-orbit3d-points after switching back to hybrid").toBe(HYBRID_LAYOUT.desktop.points);
    expect(hybridLayout, "hybrid layout counters after switching back to hybrid").toEqual(HYBRID_LAYOUT.desktop);
    expect(hybridDrawn, "hybrid drawn counters after switching back to hybrid").toEqual(HYBRID_DRAWN.desktop);
    expect(roundTripPixels, "opening pixels that differ after a hybrid to cloud to hybrid round trip").toBeLessThanOrEqual(ROUND_TRIP_PIXELS);
    expect(session.errors, "page errors").toEqual([]);
    await session.context.close();
  });
});
// AUTOMETTA-CONTRACT-END
