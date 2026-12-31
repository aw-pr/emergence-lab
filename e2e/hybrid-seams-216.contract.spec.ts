import { test, expect, type Browser, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/216-hybrid-seams.md
const contract = process.env.HYBRID_216 === "1" ? test : test.skip;

const SLUG = "logistic-mandelbrot";
const DESKTOP: BrowserContextOptions = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const TABLET: BrowserContextOptions = { viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
type Tier = "desktop" | "tablet";
const TIERS: [Tier, BrowserContextOptions][] = [["desktop", DESKTOP], ["tablet", TABLET]];

// Poses from above, as card 215 replays them: double-click reset, then
// pointer-centred wheel notches (deltaY -100) at an anchor in CSS pixels of the
// 1440 by 900 canvas; on the tablet the anchor is the same fraction.
const POSES = {
  opening: { anchor: null, steps: 0 },
  cusp6x: { anchor: { x: 540, y: 455 }, steps: 12 },
  cusp11x: { anchor: { x: 540, y: 455 }, steps: 16 },
  fork14x: { anchor: { x: 759, y: 512 }, steps: 20 },
  bulb6x: { anchor: { x: 839, y: 357 }, steps: 12 },
} as const;
type PoseId = keyof typeof POSES;
const CLOUD_POSES: PoseId[] = ["opening", "cusp6x", "cusp11x", "fork14x", "bulb6x"];

// Root poses, reached by real input only, in CSS pixels of each tier's canvas.
// From the double-click reset: one wheel notch at `pull` (which moves the orbit
// target beyond the root, so the root ends nearer the eye than the target),
// an orbit drag `swing` (dx turns the azimuth by -dx / width * 2 PI to the
// cardioid side, dy lowers the elevation by dy / height * PI to about -0.2),
// wheel notches at `close` (the root's place on screen after the swing) until
// the distance clamps at 0.35, then a Shift-drag `lift` that pans the root up
// into the frame. Azimuth and distance are read back; elevation and the pan
// are not exposed, so every judged frame also carries a landmark witness that
// a skipped swing or lift moves.
type Drag = { x: number; y: number; dx: number; dy: number };
type RootPose = { pull: { x: number; y: number; steps: number }; swing: Drag; close: { x: number; y: number; steps: number }; lift: Drag; azimuth: number; distance: string };
const ROOT_POSES: Record<string, RootPose> = {
  "desktop-ridge": {
    pull: { x: 1240, y: 140, steps: 1 }, swing: { x: 1100, y: 620, dx: 205, dy: -182 },
    close: { x: 682.4, y: 577.9, steps: 20 }, lift: { x: 1100, y: 650, dx: 0, dy: -220 },
    azimuth: 1.5689921041936539, distance: "0.35",
  },
  "tablet-ridge": {
    pull: { x: 1176.28, y: 159.29, steps: 1 }, swing: { x: 1043, y: 705, dx: 194.5, dy: -207.1 },
    close: { x: 650.8, y: 658.8, steps: 20 }, lift: { x: 1043, y: 740, dx: 0, dy: -250 },
    azimuth: 1.5688323925124654, distance: "0.35",
  },
  "desktop-root125": {
    pull: { x: 1340, y: 240, steps: 2 }, swing: { x: 1100, y: 620, dx: 205, dy: -182 },
    close: { x: 604.2, y: 761.5, steps: 20 }, lift: { x: 1100, y: 700, dx: 0, dy: -250 },
    azimuth: 1.5689921041936539, distance: "0.35",
  },
};
const AZIMUTH_TOLERANCE = 1e-6;

// Device-pixel boxes on each root pose. FLAT_BOX holds the ridge from its apex
// down: the raised real-axis slab shows there as pixels brighter than the
// sheet's modal flat luma by more than SLAB_LIFT, the slivers as pixels darker
// than SLIVER_LUMA. EDGE_BOX holds the flank of the period-2 sheet in the
// normals diagnostic: per row, the first column from x0 whose red exceeds its
// green by PINK_MARGIN is the flank edge (a row whose first such column is x0
// itself, or with none, is missing).
type Box = { x0: number; y0: number; x1: number; y1: number };
const FLAT_BOX: Record<string, Box> = {
  "desktop-ridge": { x0: 1250, y0: 650, x1: 1550, y1: 1150 },
  "tablet-ridge": { x0: 1200, y0: 1050, x1: 1500, y1: 1650 },
  "desktop-root125": { x0: 1130, y0: 550, x1: 1340, y1: 1010 },
};
const EDGE_BOX: Record<string, Box> = {
  "desktop-ridge": { x0: 1392, y0: 770, x1: 2100, y1: 1250 },
  "tablet-ridge": { x0: 1350, y0: 1100, x1: 2000, y1: 1440 },
};
const SLAB_LIFT = 30;
const SLIVER_LUMA = 25;
const PINK_MARGIN = 20;
const STRIP_REACH = 6;
const STRIP_LIFT = 12;
const STEP_PX = 4;
const MAX_SLIVER_PIXELS = 10;
const MAX_SLAB_PIXELS: Record<string, number> = { "desktop-ridge": 600, "tablet-ridge": 1500 };
const MAX_STRIP_PIXELS: Record<string, number> = { "desktop-root125": 500 };
const MAX_EDGE_JUMP = 6;
const MAX_EDGE_STEP_SUM = 12;
const MIN_EDGE_TRAVEL = 20;
// Landmarks unchanged by the fix: on `row` of the flat frame, the run of sheet
// pixels through `x` ends at the black background on both sides at `left` and
// `right` (moved by a skipped swing); on `column` the first background pixel
// from the top is on row `top` (moved by a skipped lift); and in the normals
// frame the flank edge sits at the stated column on rows of the lower flank.
type Witness = { row: number; x: number; left: number; right: number; column: number; top: number; flank: [number, number][] };
const WITNESS: Record<string, Witness> = {
  "desktop-ridge": { row: 1500, x: 1440, left: 914, right: 1841, column: 400, top: 387, flank: [[1350, 1700], [1450, 1780], [1550, 1868]] },
  "tablet-ridge": { row: 1750, x: 1366, left: 815, right: 1843, column: 400, top: 574, flank: [[1450, 1550], [1520, 1603], [1590, 1662]] },
  "desktop-root125": { row: 1300, x: 1300, left: 751, right: 1697, column: 400, top: 687, flank: [] },
};
const WITNESS_TOLERANCE = 12;

// Card 215's cloud literals, unchanged by this card.
const CLOUD_SHA: Record<PoseId, string> = {
  opening: "010e42edb5c9ce317d535bb7bfe3d7e77771f70c40805330873c1c7d0412d1db",
  cusp6x: "9afb684f756713d947aafde71e585020952db08132f325719be99934390e1de6",
  cusp11x: "eae7c85a7ee7d78082ca761e2196f2ecf17f093374c728c8afe2af13d606a27d",
  fork14x: "5e786cfb1231788aa5670b3761838ec9b9295f61efa70210f7f8d28242ceb64a",
  bulb6x: "100fb36e85a1e9c23759a57cdf3b9f387c595a6f68bd090ecfb1ede5d07750a3",
};
type Layout = { points: string; slots: string; visiblePoints: string; detailBaseSlots: string; detailPoints: string; mainBoundBytes: string; detailBoundBytes: string };
const CLOUD_LAYOUT: Record<Tier, Layout> = {
  desktop: { points: "17447088", slots: "2180886", visiblePoints: "17389214", detailBaseSlots: "1045353", detailPoints: "9084264", mainBoundBytes: "267610368", detailBoundBytes: "290696448" },
  tablet: { points: "2537680", slots: "317210", visiblePoints: "2517500", detailBaseSlots: "81537", detailPoints: "1885384", mainBoundBytes: "20873472", detailBoundBytes: "60332288" },
};
// Hybrid layout: card 215's literals, unchanged by this card.
const HYBRID_LAYOUT: Record<Tier, Layout> = {
  desktop: { points: "12007064", slots: "1500883", visiblePoints: "12003713", detailBaseSlots: "777716", detailPoints: "5785336", mainBoundBytes: "199095296", detailBoundBytes: "185130752" },
  tablet: { points: "1820896", slots: "227612", visiblePoints: "1813082", detailBaseSlots: "33258", detailPoints: "1554832", mainBoundBytes: "8514048", detailBoundBytes: "49754624" },
};
// What hybrid draws: card 215's literals except the triangle counts, which are
// the reference build's (215 read 754734 and 521846; conforming sides add
// triangles).
type Drawn = { hybridDrawnPoints: string; triangles: string; hybridCloudPoints: string; bandPoints: string };
const HYBRID_DRAWN: Record<Tier, Drawn> = {
  desktop: { hybridDrawnPoints: "11527863", triangles: "788348", hybridCloudPoints: "3978528", bandPoints: "306984" },
  tablet: { hybridDrawnPoints: "1609430", triangles: "550209", hybridCloudPoints: "397424", bandPoints: "130832" },
};
const BYTES_PER_POINT = 32;

// The hybrid opening on the reference build, sha256 of the decoded RGBA canvas
// screenshot. A hash passes when any of up to HYBRID_HASH_LOADS cold loads
// matches it.
const HYBRID_OPENING_SHA: Record<Tier, string> = {
  desktop: "80db441f27d63a7020e9daeed07fa2569bf3ef28aec685b2469a1c82bdf5145b",
  tablet: "63d23501273433e38fe086ddd09d250e5d59f1db01a3717d5b01242c65f268d2",
};
const HYBRID_HASH_LOADS = 3;

// Landed hybrid fingerprints (card 215's literals): whole-frame mean luma, the
// 6 by 6 tile mean lumas (row-major from the top left) and the sparkle share.
type Fingerprint = { mean: number; sparkle: number; tiles: number[] };
const LANDED_HYBRID: Record<string, Fingerprint> = {
  "desktop-opening": { mean: 9.6392, sparkle: 0.008921, tiles: [5.735, 1.144, 1.144, 1.235, 1.144, 1.78, 5.735, 1.144, 1.154, 2.999, 1.144, 1.144, 5.779, 1.144, 29.145, 40.642, 1.144, 1.144, 5.78, 1.144, 76.484, 66.39, 1.144, 1.144, 5.742, 3.339, 15.71, 23.533, 3.266, 1.144, 9.981, 3.285, 14.031, 8.102, 1.144, 1.144] },
  "desktop-cusp6x": { mean: 29.5433, sparkle: 0.012993, tiles: [6.131, 12.203, 18.074, 5.552, 10.728, 10.352, 5.741, 23.584, 54.885, 31.507, 42.302, 14.668, 5.779, 39.112, 87.418, 66.08, 59.245, 17.056, 5.78, 25.109, 33.888, 57.582, 97.484, 69.184, 5.742, 13.326, 45.189, 14.845, 21.411, 81.608, 9.981, 13.508, 13.771, 5.794, 13.066, 25.876] },
  "desktop-cusp11x": { mean: 37.0712, sparkle: 0.009419, tiles: [16.441, 27.095, 41.705, 51.867, 32.562, 36.668, 35.394, 48.445, 59.722, 49.073, 42.203, 44.91, 18.896, 60.282, 77.295, 73.502, 52.1, 49.223, 11.076, 38.576, 25.005, 41.52, 73.883, 95.405, 9.51, 31.622, 24.838, 30.945, 22.332, 17.186, 12.438, 22.719, 21.778, 6.038, 12.444, 19.864] },
  "desktop-bulb6x": { mean: 16.4318, sparkle: 0.006816, tiles: [5.738, 1.149, 1.147, 1.145, 1.94, 1.934, 5.739, 1.164, 1.19, 3.786, 1.864, 1.216, 5.791, 2.452, 10.448, 27.313, 2.327, 1.147, 7.433, 7.044, 69.294, 50.192, 4.055, 1.144, 19.639, 25.737, 72.361, 70.845, 2.202, 1.144, 38.008, 37.076, 74.618, 29.501, 2.617, 1.144] },
  "tablet-opening": { mean: 9.74, sparkle: 0.010744, tiles: [5.987, 1.144, 1.144, 1.144, 1.208, 1.733, 5.987, 1.144, 1.15, 1.872, 1.578, 1.144, 6.028, 2.614, 25.871, 38.302, 1.344, 1.144, 6.036, 2.298, 73.019, 65.563, 1.173, 1.144, 5.987, 5.416, 16.471, 24.094, 6.006, 1.144, 9.633, 5.39, 14.878, 9.333, 1.322, 1.144] },
  "tablet-cusp6x": { mean: 33.2081, sparkle: 0.014915, tiles: [23.417, 9.895, 4.575, 14.882, 2.433, 1.764, 33.138, 35.38, 53.459, 37.649, 18.713, 3.407, 57.259, 72.301, 70.458, 54.194, 19.393, 13.416, 36.94, 24.487, 38.004, 76.737, 74.622, 27.005, 20.768, 28.221, 30.466, 24.005, 58.238, 88.859, 22.029, 17.202, 1.929, 5.967, 37.738, 56.475] },
};
const JUDGED: Record<Tier, PoseId[]> = { desktop: ["opening", "cusp6x", "cusp11x", "bulb6x"], tablet: ["opening", "cusp6x"] };
// Bands around the reference build's readings over the six poses: mean ratio
// 0.9930 to 1.0002, lowest tile 0.9277 to 0.9999, highest tile 1.0000 to
// 1.0299 (tablet cusp 6x), sparkle 0.9869 to 1.0120.
const MEAN_LUMA_RATIO = [0.985, 1.003];
const TILE_FLOOR_LUMA = 2.0;
const TILE_RATIO = [0.9, 1.04];
const SPARKLE_RATIO = [0.97, 1.04];
const SPARKLE_LIFT = 25;
const ROUND_TRIP_PIXELS = 2000;

async function openSim(browser: Browser, options: BrowserContextOptions, values: Record<string, unknown>, query = "") {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(([slug, stored]) => {
    localStorage.setItem(`el:values:${slug}`, JSON.stringify(stored));
  }, [SLUG, { __format: 2, autoRotate: false, continuousSpin: false, cascadeReveal: false, cycleSpeed: 0, realAxisSweep: false, ...values }] as const);
  await page.goto(`/${query}#/${SLUG}`);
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

async function reset(page: Page, canvas: Locator) {
  await canvas.evaluate((el) => {
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, clientX: r.left + 700, clientY: r.top + 450 }));
  });
  await settle(page, canvas);
}

async function wheelAt(page: Page, canvas: Locator, x: number, y: number, steps: number) {
  await canvas.evaluate((el, { x, y, steps }) => {
    const r = el.getBoundingClientRect();
    for (let i = 0; i < steps; i += 1) {
      el.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, clientX: r.left + x, clientY: r.top + y, deltaY: -100 }));
    }
  }, { x, y, steps });
  await settle(page, canvas);
}

async function drag(page: Page, canvas: Locator, d: Drag, shift: boolean) {
  const box = await canvas.boundingBox();
  expect(box, "canvas bounding box").not.toBeNull();
  if (shift) await page.keyboard.down("Shift");
  await page.mouse.move(box!.x + d.x, box!.y + d.y);
  await page.mouse.down();
  await page.mouse.move(box!.x + d.x + d.dx, box!.y + d.y + d.dy, { steps: 30 });
  await page.mouse.up();
  if (shift) await page.keyboard.up("Shift");
  await settle(page, canvas);
}

async function goTo(page: Page, canvas: Locator, id: PoseId) {
  const pose = POSES[id];
  await reset(page, canvas);
  if (pose.anchor && pose.steps > 0) {
    const r = await canvas.boundingBox();
    await wheelAt(page, canvas, (pose.anchor.x / 1440) * r!.width, (pose.anchor.y / 900) * r!.height, pose.steps);
  }
}

// Returns the camera readout after the pose.
async function goToRoot(page: Page, canvas: Locator, key: string) {
  const pose = ROOT_POSES[key];
  await reset(page, canvas);
  await wheelAt(page, canvas, pose.pull.x, pose.pull.y, pose.pull.steps);
  await drag(page, canvas, pose.swing, false);
  await wheelAt(page, canvas, pose.close.x, pose.close.y, pose.close.steps);
  await drag(page, canvas, pose.lift, true);
  return canvas.evaluate((el) => ({ azimuth: el.dataset.orbit3dCameraAzimuth, distance: el.dataset.orbit3dCameraDistance }));
}

function lookDir(kind: string) {
  const dir = join(test.info().project.outputDir, "hybrid-216-frames", kind);
  mkdirSync(dir, { recursive: true });
  return dir;
}
async function shoot(canvas: Locator, file: string) {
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
const readAll = (canvas: Locator) => canvas.evaluate((el) => Object.fromEntries(Object.entries(el.dataset).filter(([k]) => k.startsWith("orbit3d"))));

const sha = (image: DecodedImage) => createHash("sha256").update(image.rgba).digest("hex");
const lumaAt = (image: DecodedImage, x: number, y: number) => {
  const i = (y * image.width + x) * 4;
  return 0.2126 * image.rgba[i] + 0.7152 * image.rgba[i + 1] + 0.0722 * image.rgba[i + 2];
};

// Slab and sliver pixels in a box of the flat diagnostic.
function flatStats(image: DecodedImage, box: Box) {
  const hist = new Map<number, number>();
  for (let y = box.y0; y < box.y1; y += 1) for (let x = box.x0; x < box.x1; x += 1) {
    const l = Math.round(lumaAt(image, x, y));
    hist.set(l, (hist.get(l) ?? 0) + 1);
  }
  const mode = [...hist].sort((a, b) => b[1] - a[1])[0][0];
  let slivers = 0, slab = 0;
  for (let y = box.y0; y < box.y1; y += 1) for (let x = box.x0; x < box.x1; x += 1) {
    const l = lumaAt(image, x, y);
    if (l < SLIVER_LUMA) slivers += 1;
    else if (l > mode + SLAB_LIFT) slab += 1;
  }
  return { pixels: (box.x1 - box.x0) * (box.y1 - box.y0), mode, slivers, slab };
}

// Thin strips: pixels brighter than both neighbours STRIP_REACH px away
// (left and right, or above and below) by more than STRIP_LIFT. A sheet join
// has a neighbour on one side only; the raised slab is a strip a few px wide.
function stripPixels(image: DecodedImage, box: Box) {
  let strips = 0;
  for (let y = box.y0; y < box.y1; y += 1) for (let x = box.x0; x < box.x1; x += 1) {
    const l = lumaAt(image, x, y);
    const across = l - Math.max(lumaAt(image, x - STRIP_REACH, y), lumaAt(image, x + STRIP_REACH, y));
    const along = l - Math.max(lumaAt(image, x, y - STRIP_REACH), lumaAt(image, x, y + STRIP_REACH));
    if (across > STRIP_LIFT || along > STRIP_LIFT) strips += 1;
  }
  return strips;
}

// The flank edge per row of the normals diagnostic, and its row-to-row jumps.
function edgeColumn(image: DecodedImage, x0: number, x1: number, y: number) {
  for (let x = x0; x < x1; x += 1) {
    const i = (y * image.width + x) * 4;
    if (image.rgba[i] > image.rgba[i + 1] + PINK_MARGIN) return x === x0 ? -1 : x;
  }
  return -1;
}
function edgeStats(image: DecodedImage, box: Box) {
  const columns: number[] = [];
  for (let y = box.y0; y < box.y1; y += 1) columns.push(edgeColumn(image, box.x0, box.x1, y));
  let missing = 0, maxJump = 0, stepSum = 0, steps = 0;
  for (let k = 0; k < columns.length; k += 1) {
    if (columns[k] < 0) { missing += 1; continue; }
    if (k === 0 || columns[k - 1] < 0) continue;
    const jump = Math.abs(columns[k] - columns[k - 1]);
    maxJump = Math.max(maxJump, jump);
    if (jump > STEP_PX) { stepSum += jump; steps += 1; }
  }
  const found = columns.filter((c) => c >= 0);
  const travel = found.length ? Math.abs(found[found.length - 1] - found[0]) : 0;
  return { rows: columns.length, missing, maxJump, steps, stepSum, travel };
}

function firstBackgroundRow(image: DecodedImage, column: number) {
  for (let y = 0; y < image.height; y += 1) if (lumaAt(image, column, y) < SLIVER_LUMA) return y;
  return -1;
}

function neck(image: DecodedImage, row: number, x: number) {
  let left = x, right = x;
  while (left > 0 && lumaAt(image, left - 1, row) >= SLIVER_LUMA) left -= 1;
  while (right < image.width - 1 && lumaAt(image, right + 1, row) >= SLIVER_LUMA) right += 1;
  return { centre: lumaAt(image, x, row), left, right };
}

function fingerprint(image: DecodedImage): Fingerprint {
  const { width: w, height: h } = image;
  const luma = new Float64Array(w * h);
  for (let p = 0; p < luma.length; p += 1) luma[p] = 0.2126 * image.rgba[p * 4] + 0.7152 * image.rgba[p * 4 + 1] + 0.0722 * image.rgba[p * 4 + 2];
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
function compare(key: string, image: DecodedImage) {
  const landed = LANDED_HYBRID[key];
  const now = fingerprint(image);
  const ratios = landed.tiles.map((t, k) => (t >= TILE_FLOOR_LUMA ? now.tiles[k] / t : null)).filter((r): r is number => r !== null);
  return { key, meanRatio: now.mean / landed.mean, tileMin: Math.min(...ratios), tileMax: Math.max(...ratios), tilesJudged: ratios.length, sparkleRatio: now.sparkle / landed.sparkle };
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

function expectPose(key: string, camera: { azimuth?: string; distance?: string }) {
  expect(Math.abs(Number(camera.azimuth) - ROOT_POSES[key].azimuth), `${key} data-orbit3d-camera-azimuth ${camera.azimuth} against ${ROOT_POSES[key].azimuth}`).toBeLessThanOrEqual(AZIMUTH_TOLERANCE);
  expect(camera.distance, `${key} data-orbit3d-camera-distance`).toBe(ROOT_POSES[key].distance);
}
function expectFlatWitness(key: string, image: DecodedImage) {
  const w = WITNESS[key];
  const n = neck(image, w.row, w.x);
  expect(n.centre, `${key} flat witness: sheet luma at (${w.x}, ${w.row})`).toBeGreaterThanOrEqual(SLIVER_LUMA);
  expect(Math.abs(n.left - w.left), `${key} flat witness: left end of the sheet on row ${w.row} at ${n.left}, expected ${w.left}`).toBeLessThanOrEqual(WITNESS_TOLERANCE);
  expect(Math.abs(n.right - w.right), `${key} flat witness: right end of the sheet on row ${w.row} at ${n.right}, expected ${w.right}`).toBeLessThanOrEqual(WITNESS_TOLERANCE);
  const top = firstBackgroundRow(image, w.column);
  expect(Math.abs(top - w.top), `${key} flat witness: first background row on column ${w.column} at ${top}, expected ${w.top}`).toBeLessThanOrEqual(WITNESS_TOLERANCE);
}
function expectNormalsWitness(key: string, image: DecodedImage) {
  const box = EDGE_BOX[key];
  for (const [row, column] of WITNESS[key].flank) {
    const found = edgeColumn(image, box.x0, box.x1, row);
    expect(Math.abs(found - column), `${key} normals witness: flank edge on row ${row} at ${found}, expected ${column}`).toBeLessThanOrEqual(WITNESS_TOLERANCE);
  }
}

// Card 217's grazing pose and opaque opening, carried forward: from the
// opening (elevation asin(2.15 / |eye|)) a vertical mouse drag at x = 1250 CSS
// px turns the elevation by dy / canvas CSS height * PI, to -0.15. Literals are
// the reference build's desktop frames (sha256 of the decoded RGBA canvas
// screenshot), each matched on any of up to HYBRID_HASH_LOADS cold loads.
const OPENING_ELEVATION = Math.asin(2.15 / Math.hypot(2.9, 2.15, -3.6));
const JUST_ABOVE_ELEVATION = -0.15;
const TILT_DRAG_X = 1250;
const HYBRID_JUST_ABOVE_SHA = "612e0e7e7ddb51b6810804aad53d4af622c645ebbb528eaaa7f2660146b66b98";
const HYBRID_OPAQUE_OPENING_SHA = "feb534bda1a931e5bc604908a2bff9759e86a90c7f70c4b7309997cf644956d9";

async function tilt(page: Page, canvas: Locator, elevation: number) {
  await reset(page, canvas);
  const box = await canvas.boundingBox();
  expect(box, "canvas bounding box").not.toBeNull();
  const dy = ((elevation - OPENING_ELEVATION) / Math.PI) * box!.height;
  const x = box!.x + TILT_DRAG_X;
  const y0 = box!.y + box!.height / 2 - dy / 2;
  await page.mouse.move(x, y0);
  await page.mouse.down();
  await page.mouse.move(x, y0 + dy, { steps: 30 });
  await page.mouse.up();
  await settle(page, canvas);
}

type HashTarget = { key: string; literal: string; pose: (page: Page, canvas: Locator) => Promise<void> };
async function hashesOverLoads(browser: Browser, options: BrowserContextOptions, values: Record<string, unknown>, targets: HashTarget[]) {
  const reads: Record<string, string[]> = Object.fromEntries(targets.map((t) => [t.key, [] as string[]]));
  for (let load = 1; load <= HYBRID_HASH_LOADS; load += 1) {
    const pending = targets.filter((t) => !reads[t.key].includes(t.literal));
    if (pending.length === 0) break;
    const session = await openSim(browser, options, values);
    for (const target of pending) {
      await target.pose(session.page, session.canvas);
      reads[target.key].push(sha(await shoot(session.canvas, join(lookDir("hybrid"), `${target.key}-load${load}.png`))));
    }
    expect(session.errors, `hybrid page errors on load ${load}`).toEqual([]);
    await session.context.close();
  }
  return reads;
}

const FLAT_KEYS: Record<Tier, string[]> = { desktop: ["desktop-ridge", "desktop-root125"], tablet: ["tablet-ridge"] };
const NORMALS_KEYS: Record<Tier, string[]> = { desktop: ["desktop-ridge"], tablet: ["tablet-ridge"] };

test.describe("216 hybrid seams", () => {
  contract("cases 1 and 3: flat diagnostic, the ridge at c = -0.75 (desktop, tablet) and the c = -1.25 root (desktop) carry no slab and no sliver", async ({ browser }) => {
    const rows: Record<string, unknown>[] = [];
    for (const [tier, options] of TIERS) {
      const session = await openSim(browser, options, { geometryMode: "hybrid" }, "?surfaceDiagnostic=flat");
      expect(await session.canvas.getAttribute("data-orbit3d-surface-diagnostic"), `${tier} data-orbit3d-surface-diagnostic`).toBe("flat");
      for (const key of FLAT_KEYS[tier]) {
        const camera = await goToRoot(session.page, session.canvas, key);
        const image = await shoot(session.canvas, join(lookDir("flat"), `${key}.png`));
        const w = WITNESS[key];
        const stats = { ...flatStats(image, FLAT_BOX[key]), strips: stripPixels(image, FLAT_BOX[key]) };
        rows.push({ key, camera, ...stats, neck: neck(image, w.row, w.x), top: firstBackgroundRow(image, w.column) });
        console.log(JSON.stringify({ case: "flat-row", ...rows[rows.length - 1] }));
        expectPose(key, camera);
        expectFlatWitness(key, image);
        expect.soft(stats.slivers, `${key} flat: sliver pixels (luma < ${SLIVER_LUMA}) in the ridge box`).toBeLessThanOrEqual(MAX_SLIVER_PIXELS);
        if (key in MAX_SLAB_PIXELS) expect.soft(stats.slab, `${key} flat: slab pixels (over the modal luma ${stats.mode} by ${SLAB_LIFT}) in the ridge box`).toBeLessThanOrEqual(MAX_SLAB_PIXELS[key]);
        if (key in MAX_STRIP_PIXELS) expect.soft(stats.strips, `${key} flat: thin strip pixels in the root box`).toBeLessThanOrEqual(MAX_STRIP_PIXELS[key]);
      }
      expect(session.errors, `${tier} flat page errors`).toEqual([]);
      await session.context.close();
    }
    console.log(JSON.stringify({ case: "flat", rows }));
    expect(rows.length, "root poses judged").toBe(3);
  });

  contract("case 2: normals diagnostic, the flank of the period-2 sheet at the c = -0.75 ridge has no stepped teeth (desktop, tablet)", async ({ browser }) => {
    const rows: Record<string, unknown>[] = [];
    for (const [tier, options] of TIERS) {
      const session = await openSim(browser, options, { geometryMode: "hybrid" }, "?surfaceDiagnostic=normals");
      expect(await session.canvas.getAttribute("data-orbit3d-surface-diagnostic"), `${tier} data-orbit3d-surface-diagnostic`).toBe("normals");
      for (const key of NORMALS_KEYS[tier]) {
        const camera = await goToRoot(session.page, session.canvas, key);
        const image = await shoot(session.canvas, join(lookDir("normals"), `${key}.png`));
        const box = EDGE_BOX[key];
        const stats = edgeStats(image, box);
        rows.push({ key, camera, ...stats, flank: WITNESS[key].flank.map(([row]) => [row, edgeColumn(image, box.x0, box.x1, row)]) });
        console.log(JSON.stringify({ case: "normals-row", ...rows[rows.length - 1] }));
        expectPose(key, camera);
        expectNormalsWitness(key, image);
        expect(stats.rows, `${key} normals: rows scanned`).toBeGreaterThan(0);
        expect.soft(stats.missing, `${key} normals: rows with no flank edge in the box`).toBe(0);
        expect.soft(stats.travel, `${key} normals: flank edge travel across the box`).toBeGreaterThanOrEqual(MIN_EDGE_TRAVEL);
        expect.soft(stats.maxJump, `${key} normals: largest row-to-row jump of the flank edge`).toBeLessThanOrEqual(MAX_EDGE_JUMP);
        expect.soft(stats.stepSum, `${key} normals: sum of flank edge jumps over ${STEP_PX} px`).toBeLessThanOrEqual(MAX_EDGE_STEP_SUM);
      }
      expect(session.errors, `${tier} normals page errors`).toEqual([]);
      await session.context.close();
    }
    console.log(JSON.stringify({ case: "normals", rows }));
    expect(rows.length, "root poses judged").toBe(2);
  });

  contract("cases 4, 5 and 7: hybrid cold load, counters, the opening frame on any of up to three loads, and the picture against landed hybrid", async ({ browser }) => {
    const dir = lookDir("hybrid");
    const counters: Record<string, unknown>[] = [];
    const reads: Record<Tier, string[]> = { desktop: [], tablet: [] };
    const pictures: ReturnType<typeof compare>[] = [];
    const ridges: { key: string; camera: { azimuth?: string; distance?: string } }[] = [];
    for (const [tier, options] of TIERS) {
      for (let load = 1; load <= HYBRID_HASH_LOADS; load += 1) {
        const session = await openSim(browser, options, { geometryMode: "hybrid" });
        if (load === 1) {
          await session.page.waitForTimeout(1500);
          counters.push({ tier, layout: await readLayout(session.canvas), drawn: await readDrawn(session.canvas), all: await readAll(session.canvas) });
        }
        await goTo(session.page, session.canvas, "opening");
        const opening = await shoot(session.canvas, join(dir, `${tier}-opening-load${load}.png`));
        reads[tier].push(sha(opening));
        if (load === 1) {
          pictures.push(compare(`${tier}-opening`, opening));
          for (const id of JUDGED[tier].filter((p) => p !== "opening")) {
            await goTo(session.page, session.canvas, id);
            pictures.push(compare(`${tier}-${id}`, await shoot(session.canvas, join(dir, `${tier}-${id}.png`))));
          }
          const key = `${tier}-ridge`;
          const camera = await goToRoot(session.page, session.canvas, key);
          await shoot(session.canvas, join(dir, `${key}.png`));
          ridges.push({ key, camera });
        }
        expect(session.errors, `${tier} hybrid page errors on load ${load}`).toEqual([]);
        await session.context.close();
        if (reads[tier].includes(HYBRID_OPENING_SHA[tier])) break;
      }
    }
    console.log(JSON.stringify({ case: "hybrid-cold", counters, reads, pictures, ridges }));
    for (const row of counters as { tier: Tier; layout: Layout; drawn: Drawn }[]) {
      expect.soft(row.layout.points, `${row.tier} data-orbit3d-points`).toBe(HYBRID_LAYOUT[row.tier].points);
      expect.soft(row.layout, `${row.tier} hybrid layout counters`).toEqual(HYBRID_LAYOUT[row.tier]);
      expect.soft(row.drawn, `${row.tier} hybrid drawn points, triangles, cloud points and band points`).toEqual(HYBRID_DRAWN[row.tier]);
      expect.soft(Number(row.layout.mainBoundBytes) + Number(row.layout.detailBoundBytes), `${row.tier} main plus detail bound bytes against points times ${BYTES_PER_POINT}`)
        .toBe(Number(row.layout.points) * BYTES_PER_POINT);
    }
    expect(counters.length, "tiers read").toBe(2);
    for (const [tier] of TIERS) {
      expect.soft(reads[tier].length, `${tier} cold loads read`).toBeGreaterThan(0);
      expect.soft(reads[tier].length, `${tier} cold loads read`).toBeLessThanOrEqual(HYBRID_HASH_LOADS);
      expect.soft(reads[tier], `${tier} hybrid opening frame sha256 on any of up to ${HYBRID_HASH_LOADS} cold loads`).toContain(HYBRID_OPENING_SHA[tier]);
    }
    expect(pictures.length, "judged poses").toBe(JUDGED.desktop.length + JUDGED.tablet.length);
    for (const row of pictures) {
      expect.soft(row.tilesJudged, `${row.key} tiles at or above the luma floor`).toBeGreaterThan(0);
      expect.soft(row.meanRatio, `${row.key} mean luma ratio to landed hybrid`).toBeGreaterThanOrEqual(MEAN_LUMA_RATIO[0]);
      expect.soft(row.meanRatio, `${row.key} mean luma ratio to landed hybrid`).toBeLessThanOrEqual(MEAN_LUMA_RATIO[1]);
      expect.soft(row.tileMin, `${row.key} lowest tile luma ratio to landed hybrid`).toBeGreaterThanOrEqual(TILE_RATIO[0]);
      expect.soft(row.tileMax, `${row.key} highest tile luma ratio to landed hybrid`).toBeLessThanOrEqual(TILE_RATIO[1]);
      expect.soft(row.sparkleRatio, `${row.key} sparkle share ratio to landed hybrid`).toBeGreaterThanOrEqual(SPARKLE_RATIO[0]);
      expect.soft(row.sparkleRatio, `${row.key} sparkle share ratio to landed hybrid`).toBeLessThanOrEqual(SPARKLE_RATIO[1]);
    }
    expect(ridges.length, "lit ridge frames").toBe(2);
    for (const { key, camera } of ridges) expectPose(key, camera);
  });

  contract("case 6: cloud mode is unchanged, frames and layout counters", async ({ browser }) => {
    const dir = lookDir("cloud");
    const frames: Record<string, string> = {};
    const layouts: Record<string, Layout> = {};
    for (const [tier, options] of TIERS) {
      const session = await openSim(browser, options, { geometryMode: "cloud" });
      layouts[tier] = (await readLayout(session.canvas)) as Layout;
      if (tier === "desktop") {
        for (const id of CLOUD_POSES) {
          await goTo(session.page, session.canvas, id);
          frames[id] = sha(await shoot(session.canvas, join(dir, `${tier}-${id}.png`)));
        }
      }
      expect(session.errors, `${tier} cloud page errors`).toEqual([]);
      await session.context.close();
    }
    console.log(JSON.stringify({ case: "cloud", frames, layouts }));
    for (const id of CLOUD_POSES) expect.soft(frames[id], `desktop cloud ${id} frame sha256`).toBe(CLOUD_SHA[id]);
    for (const [tier] of TIERS) expect.soft(layouts[tier], `${tier} cloud layout counters`).toEqual(CLOUD_LAYOUT[tier]);
  });

  contract("case 8: switching Geometry in the panel without a reload rebuilds hybrid as a cold load does", async ({ browser }) => {
    const dir = lookDir("hybrid");
    const session = await openSim(browser, DESKTOP, { geometryMode: "hybrid" });
    await goTo(session.page, session.canvas, "opening");
    const coldHybrid = await shoot(session.canvas, join(dir, "desktop-opening-before-switch.png"));
    const toCloud = await setGeometry(session.page, "cloud");
    await waitBuilt(session.page, "cloud");
    await session.page.waitForTimeout(1500);
    const cloudGeometry = await session.canvas.getAttribute("data-orbit3d-geometry");
    const cloudLayout = (await readLayout(session.canvas)) as Layout;
    const cloudHybridOnly = await session.canvas.evaluate((el) => ({
      hybridDrawnPoints: el.dataset.orbit3dHybridDrawnPoints ?? null, bandPoints: el.dataset.orbit3dBandPoints ?? null,
      hybridCloudPoints: el.dataset.orbit3dHybridCloudPoints ?? null, hybridCloudPointsBefore: el.dataset.orbit3dHybridCloudPointsBefore ?? null,
    }));
    await goTo(session.page, session.canvas, "opening");
    const cloudFrame = await shoot(session.canvas, join(lookDir("cloud"), "desktop-opening-after-switch.png"));
    const toHybrid = await setGeometry(session.page, "hybrid");
    await waitBuilt(session.page, "hybrid");
    await session.page.waitForTimeout(1500);
    const hybridLayout = (await readLayout(session.canvas)) as Layout;
    const hybridDrawn = (await readDrawn(session.canvas)) as Drawn;
    await goTo(session.page, session.canvas, "opening");
    const backFrame = await shoot(session.canvas, join(dir, "desktop-opening-after-round-trip.png"));
    const roundTripPixels = differingPixels(coldHybrid, backFrame);
    console.log(JSON.stringify({ case: "geometry-switch", toCloud, toHybrid, cloudGeometry, cloudLayout, cloudHybridOnly, cloudFrame: sha(cloudFrame), hybridLayout, hybridDrawn, roundTripPixels }));
    expect(toCloud.ok && toCloud.after === "cloud", "the Geometry control took the value cloud").toBe(true);
    expect(cloudGeometry, "data-orbit3d-geometry after switching to cloud").toBe("cloud");
    expect(cloudLayout, "cloud layout counters after switching to cloud").toEqual(CLOUD_LAYOUT.desktop);
    expect(cloudHybridOnly, "hybrid-only attributes (drawn points, band points, hybrid cloud points before and after) in cloud mode")
      .toEqual({ hybridDrawnPoints: null, bandPoints: null, hybridCloudPoints: null, hybridCloudPointsBefore: null });
    expect(sha(cloudFrame), "cloud opening frame sha256 after switching to cloud").toBe(CLOUD_SHA.opening);
    expect(toHybrid.ok && toHybrid.after === "hybrid", "the Geometry control took the value hybrid").toBe(true);
    expect.soft(hybridLayout.points, "data-orbit3d-points after switching back to hybrid").toBe(HYBRID_LAYOUT.desktop.points);
    expect.soft(hybridLayout, "hybrid layout counters after switching back to hybrid").toEqual(HYBRID_LAYOUT.desktop);
    expect.soft(hybridDrawn, "hybrid drawn counters after switching back to hybrid").toEqual(HYBRID_DRAWN.desktop);
    expect.soft(roundTripPixels, "opening pixels that differ after a hybrid to cloud to hybrid round trip").toBeLessThanOrEqual(ROUND_TRIP_PIXELS);
    expect(session.errors, "page errors").toEqual([]);
    await session.context.close();
  });

  contract("case 9: from above, carried forward from card 217: the grazing pose just above the plane and the opaque-sheet opening, each matched on any of up to three cold loads", async ({ browser }) => {
    const grazing = await hashesOverLoads(browser, DESKTOP, { geometryMode: "hybrid" }, [
      { key: "desktop-justAbove", literal: HYBRID_JUST_ABOVE_SHA, pose: async (page, canvas) => tilt(page, canvas, JUST_ABOVE_ELEVATION) },
    ]);
    const opaque = await hashesOverLoads(browser, DESKTOP, { geometryMode: "hybrid", surfaceOpacity: 1 }, [
      { key: "desktop-opening-opaque", literal: HYBRID_OPAQUE_OPENING_SHA, pose: async (page, canvas) => goTo(page, canvas, "opening") },
    ]);
    const reads = { ...grazing, ...opaque };
    console.log(JSON.stringify({ case: "carried-from-217", reads }));
    for (const [key, literal] of [["desktop-justAbove", HYBRID_JUST_ABOVE_SHA], ["desktop-opening-opaque", HYBRID_OPAQUE_OPENING_SHA]]) {
      expect(reads[key].length, `${key} cold loads read`).toBeGreaterThan(0);
      expect(reads[key].length, `${key} cold loads read`).toBeLessThanOrEqual(HYBRID_HASH_LOADS);
      expect.soft(reads[key], `${key} frame sha256 on any of up to ${HYBRID_HASH_LOADS} cold loads`).toContain(literal);
    }
  });
});
// AUTOMETTA-CONTRACT-END
