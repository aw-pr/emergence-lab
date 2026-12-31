import { test, expect, type Browser, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/217-hybrid-under.md
const contract = process.env.HYBRID_217 === "1" ? test : test.skip;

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

// Tilted poses. From the opening (elevation asin(2.15 / |eye|)), a vertical
// mouse drag at x = 1250 CSS px (clear of the marker, legend and panel tab)
// turns the elevation by dy / canvas CSS height * PI. under: elevation -1.20,
// the eye below the ground plane looking up; justAbove: -0.15, grazing the
// plane from above. underZoom: under, then 8 wheel notches at (660, 420).
const OPENING_ELEVATION = Math.asin(2.15 / Math.hypot(2.9, 2.15, -3.6));
const TILT = { under: -1.2, justAbove: -0.15 } as const;
const DRAG_X = 1250;
const UNDER_ZOOM = { x: 660, y: 420, steps: 8 };

// Card 215's literals, unchanged by this card: desktop cloud frames at the five
// poses, hybrid opening frames, hybrid cold-load counters.
const CLOUD_SHA: Record<PoseId, string> = {
  opening: "010e42edb5c9ce317d535bb7bfe3d7e77771f70c40805330873c1c7d0412d1db",
  cusp6x: "9afb684f756713d947aafde71e585020952db08132f325719be99934390e1de6",
  cusp11x: "eae7c85a7ee7d78082ca761e2196f2ecf17f093374c728c8afe2af13d606a27d",
  fork14x: "5e786cfb1231788aa5670b3761838ec9b9295f61efa70210f7f8d28242ceb64a",
  bulb6x: "100fb36e85a1e9c23759a57cdf3b9f387c595a6f68bd090ecfb1ede5d07750a3",
};
const HYBRID_OPENING_SHA: Record<Tier, string> = {
  desktop: "d0c384042097451188f8789d501ffb79411041a7cd8c02216dd47d2547f449ae",
  tablet: "269ffeeb013255dfca030fe6fe9f1728500f617fd73bee936c0367b60745c762",
};
type Layout = { points: string; slots: string; visiblePoints: string; detailBaseSlots: string; detailPoints: string; mainBoundBytes: string; detailBoundBytes: string };
const HYBRID_LAYOUT: Record<Tier, Layout> = {
  desktop: { points: "12007064", slots: "1500883", visiblePoints: "12003713", detailBaseSlots: "777716", detailPoints: "5785336", mainBoundBytes: "199095296", detailBoundBytes: "185130752" },
  tablet: { points: "1820896", slots: "227612", visiblePoints: "1813082", detailBaseSlots: "33258", detailPoints: "1554832", mainBoundBytes: "8514048", detailBoundBytes: "49754624" },
};
type Drawn = { hybridDrawnPoints: string; triangles: string; hybridCloudPoints: string; bandPoints: string };
const HYBRID_DRAWN: Record<Tier, Drawn> = {
  desktop: { hybridDrawnPoints: "11527863", triangles: "754734", hybridCloudPoints: "3978528", bandPoints: "306984" },
  tablet: { hybridDrawnPoints: "1609430", triangles: "521846", hybridCloudPoints: "397424", bandPoints: "130832" },
};
const BYTES_PER_POINT = 32;

// Frames measured on dev 702ba3f5f (sha256 of the decoded RGBA canvas
// screenshot, desktop), byte-identical across cold loads there and with the
// ground pass not writing depth.
const CLOUD_UNDER_SHA = "498c25046cd03cb34581dd704872f95e48d91cf88e40089c3a27e3144417f4ab";
const HYBRID_JUST_ABOVE_SHA = "667ee839240329fd86122ed99894094bad25673ff05e05e96288f5a45440369b";
const HYBRID_OPAQUE_OPENING_SHA = "98a6755a01c3d01661715d6508921942737c601ccf7d16ba23f0f5851fa8e0a2";

// Under-zoom statistics over a box inside the main disc, in CSS pixels of the
// 1440 by 900 canvas, on Rec. 709 luma. Measured on dev 702ba3f5f, where the
// ground plane hides the sheets from below: flat diagnostic mean 14.86 with no
// pixel over LIT_LUMA, default render 0.40 of the cloud's mean. With the ground
// pass not writing depth: flat mean 150.15 with every pixel over LIT_LUMA,
// default render 1.79 of the cloud. With the camera left above the plane (the
// drag skipped) the same zoom reads flat mean 5.83 and a ratio of 0.94, so the
// ratio bound sits above that as well as below the fixed reading.
const UNDER_BOX = { x0: 700, y0: 150, x1: 1000, y1: 350 };
const LIT_LUMA = 60;
const FLAT_MIN_MEAN = 80;
const FLAT_MIN_LIT_SHARE = 0.5;
const DEFAULT_MIN_RATIO_TO_CLOUD = 1.2;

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

async function wheel(page: Page, canvas: Locator, fx: number, fy: number, steps: number) {
  await canvas.evaluate((el, { fx, fy, steps }) => {
    const r = el.getBoundingClientRect();
    for (let i = 0; i < steps; i += 1) {
      el.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, clientX: r.left + r.width * fx, clientY: r.top + r.height * fy, deltaY: -100 }));
    }
  }, { fx, fy, steps });
  await settle(page, canvas);
}

async function goTo(page: Page, canvas: Locator, id: PoseId) {
  const pose = POSES[id];
  await reset(page, canvas);
  if (pose.anchor && pose.steps > 0) await wheel(page, canvas, pose.anchor.x / 1440, pose.anchor.y / 900, pose.steps);
}

async function tilt(page: Page, canvas: Locator, elevation: number) {
  await reset(page, canvas);
  const box = await canvas.boundingBox();
  expect(box, "canvas bounding box").not.toBeNull();
  const dy = ((elevation - OPENING_ELEVATION) / Math.PI) * box!.height;
  const x = box!.x + DRAG_X;
  const y0 = box!.y + box!.height / 2 - dy / 2;
  await page.mouse.move(x, y0);
  await page.mouse.down();
  await page.mouse.move(x, y0 + dy, { steps: 30 });
  await page.mouse.up();
  await settle(page, canvas);
}

async function underZoom(page: Page, canvas: Locator) {
  await tilt(page, canvas, TILT.under);
  await wheel(page, canvas, UNDER_ZOOM.x / 1440, UNDER_ZOOM.y / 900, UNDER_ZOOM.steps);
}

function lookDir(kind: string) {
  const dir = join(test.info().project.outputDir, "hybrid-217-frames", kind);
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

const sha = (image: DecodedImage) => createHash("sha256").update(image.rgba).digest("hex");

const HYBRID_HASH_LOADS = 3;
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
function expectHashWithinLoads(reads: Record<string, string[]>, key: string, literal: string) {
  expect(reads[key].length, `${key} cold loads read`).toBeGreaterThan(0);
  expect(reads[key].length, `${key} cold loads read`).toBeLessThanOrEqual(HYBRID_HASH_LOADS);
  expect(reads[key], `${key} frame sha256 on any of up to ${HYBRID_HASH_LOADS} cold loads`).toContain(literal);
}

// Mean luma and the share of pixels above LIT_LUMA inside UNDER_BOX, scaled
// from CSS pixels to the frame's device pixels.
function boxStats(image: DecodedImage) {
  const scale = image.width / 1440;
  const x0 = Math.round(UNDER_BOX.x0 * scale), x1 = Math.round(UNDER_BOX.x1 * scale);
  const y0 = Math.round(UNDER_BOX.y0 * scale), y1 = Math.round(UNDER_BOX.y1 * scale);
  let sum = 0, lit = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = (y * image.width + x) * 4;
      const luma = 0.2126 * image.rgba[i] + 0.7152 * image.rgba[i + 1] + 0.0722 * image.rgba[i + 2];
      sum += luma;
      if (luma > LIT_LUMA) lit += 1;
    }
  }
  const n = (x1 - x0) * (y1 - y0);
  return { pixels: n, mean: sum / n, litShare: lit / n };
}

test.describe("217 hybrid under", () => {
  contract("pose witness: cloud mode seen from under the ground plane is the frozen frame", async ({ browser }) => {
    const session = await openSim(browser, DESKTOP, { geometryMode: "cloud" });
    await tilt(session.page, session.canvas, TILT.under);
    const frame = await shoot(session.canvas, join(lookDir("cloud"), "desktop-under.png"));
    const camera = await session.canvas.evaluate((el) => ({ azimuth: el.dataset.orbit3dCameraAzimuth, distance: el.dataset.orbit3dCameraDistance }));
    console.log(JSON.stringify({ case: "cloud-under", sha: sha(frame), camera }));
    expect(sha(frame), "desktop cloud under-pose frame sha256").toBe(CLOUD_UNDER_SHA);
    expect(session.errors, "cloud page errors").toEqual([]);
    await session.context.close();
  });

  contract("sheets show from below: flat diagnostic at the under-zoom pose lights the main disc", async ({ browser }) => {
    const session = await openSim(browser, DESKTOP, { geometryMode: "hybrid" }, "?surfaceDiagnostic=flat");
    expect(await session.canvas.getAttribute("data-orbit3d-surface-diagnostic"), "data-orbit3d-surface-diagnostic").toBe("flat");
    expect(Number(await session.canvas.getAttribute("data-orbit3d-triangles")), "data-orbit3d-triangles").toBeGreaterThan(0);
    await underZoom(session.page, session.canvas);
    const stats = boxStats(await shoot(session.canvas, join(lookDir("hybrid"), "desktop-underZoom-flat.png")));
    console.log(JSON.stringify({ case: "flat-under-zoom", stats }));
    expect(stats.pixels, "box pixels").toBeGreaterThan(0);
    expect(stats.mean, `flat diagnostic box mean luma`).toBeGreaterThanOrEqual(FLAT_MIN_MEAN);
    expect(stats.litShare, `flat diagnostic share of box pixels over luma ${LIT_LUMA}`).toBeGreaterThanOrEqual(FLAT_MIN_LIT_SHARE);
    expect(session.errors, "hybrid flat page errors").toEqual([]);
    await session.context.close();
  });

  contract("sheets show from below: the default hybrid render against the cloud at the under-zoom pose", async ({ browser }) => {
    const means: Record<string, number> = {};
    let cloudUnder = "";
    for (const mode of ["cloud", "hybrid"] as const) {
      const session = await openSim(browser, DESKTOP, { geometryMode: mode });
      if (mode === "cloud") {
        await tilt(session.page, session.canvas, TILT.under);
        cloudUnder = sha(await shoot(session.canvas, join(lookDir("cloud"), "desktop-under-before-zoom.png")));
        await wheel(session.page, session.canvas, UNDER_ZOOM.x / 1440, UNDER_ZOOM.y / 900, UNDER_ZOOM.steps);
      } else {
        await underZoom(session.page, session.canvas);
      }
      const stats = boxStats(await shoot(session.canvas, join(lookDir(mode), "desktop-underZoom.png")));
      means[mode] = stats.mean;
      expect(session.errors, `${mode} page errors`).toEqual([]);
      await session.context.close();
    }
    const ratio = means.hybrid / means.cloud;
    console.log(JSON.stringify({ case: "default-under-zoom", cloudUnder, means, ratio }));
    expect(cloudUnder, "desktop cloud under-pose frame sha256 before the zoom").toBe(CLOUD_UNDER_SHA);
    expect(means.cloud, "cloud box mean luma").toBeGreaterThan(0);
    expect(ratio, "hybrid box mean luma over cloud box mean luma").toBeGreaterThanOrEqual(DEFAULT_MIN_RATIO_TO_CLOUD);
  });

  contract("from above unchanged, hybrid: the opening on both tiers and the grazing pose just above the plane, each matched on any of up to three cold loads", async ({ browser }) => {
    const opening = async (page: Page, canvas: Locator) => goTo(page, canvas, "opening");
    const justAbove = async (page: Page, canvas: Locator) => tilt(page, canvas, TILT.justAbove);
    const desktop = await hashesOverLoads(browser, DESKTOP, { geometryMode: "hybrid" }, [
      { key: "desktop-opening", literal: HYBRID_OPENING_SHA.desktop, pose: opening },
      { key: "desktop-justAbove", literal: HYBRID_JUST_ABOVE_SHA, pose: justAbove },
    ]);
    const tablet = await hashesOverLoads(browser, TABLET, { geometryMode: "hybrid" }, [
      { key: "tablet-opening", literal: HYBRID_OPENING_SHA.tablet, pose: opening },
    ]);
    const reads = { ...desktop, ...tablet };
    console.log(JSON.stringify({ case: "hybrid-above", reads }));
    expectHashWithinLoads(reads, "desktop-opening", HYBRID_OPENING_SHA.desktop);
    expectHashWithinLoads(reads, "tablet-opening", HYBRID_OPENING_SHA.tablet);
    expectHashWithinLoads(reads, "desktop-justAbove", HYBRID_JUST_ABOVE_SHA);
  });

  contract("from above unchanged, cloud: the five frozen poses", async ({ browser }) => {
    const frames: Partial<Record<PoseId, string>> = {};
    const session = await openSim(browser, DESKTOP, { geometryMode: "cloud" });
    for (const id of CLOUD_POSES) {
      await goTo(session.page, session.canvas, id);
      frames[id] = sha(await shoot(session.canvas, join(lookDir("cloud"), `desktop-${id}.png`)));
    }
    console.log(JSON.stringify({ case: "cloud-above", frames }));
    for (const id of CLOUD_POSES) expect(frames[id], `desktop cloud ${id} frame sha256`).toBe(CLOUD_SHA[id]);
    expect(session.errors, "cloud page errors").toEqual([]);
    await session.context.close();
  });

  contract("from above unchanged, opaque sheets: the hybrid opening at surface opacity 1, matched on any of up to three cold loads", async ({ browser }) => {
    const reads = await hashesOverLoads(browser, DESKTOP, { geometryMode: "hybrid", surfaceOpacity: 1 }, [
      { key: "desktop-opening-opaque", literal: HYBRID_OPAQUE_OPENING_SHA, pose: async (page, canvas) => goTo(page, canvas, "opening") },
    ]);
    console.log(JSON.stringify({ case: "opaque-above", reads }));
    expectHashWithinLoads(reads, "desktop-opening-opaque", HYBRID_OPAQUE_OPENING_SHA);
  });

  contract("hybrid counters unchanged on desktop and tablet", async ({ browser }) => {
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
});
// AUTOMETTA-CONTRACT-END
