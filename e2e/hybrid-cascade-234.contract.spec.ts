import { test, expect, type Browser, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/234-hybrid-cascade-sheets.md
const run = process.env.CASCADE_234 === "1" ? test : test.skip;
const SLUG = "logistic-mandelbrot";
const DESKTOP: BrowserContextOptions = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const TABLET: BrowserContextOptions = { viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
type Values = Record<string, number | boolean | string>;
// Nothing in the picture moves under these settings, so two frames of one pose are one frame.
const STILL: Values = {
  __format: 2, autoRotate: false, continuousSpin: false, cascadeReveal: false, realAxisSweep: false,
  cycleSpeed: 0, exposure: 1.35, geometryMode: "hybrid",
};
const at = (sampleCount: number, plottedIterations = sampleCount): Values => ({ ...STILL, sampleCount, plottedIterations });

// The eight-sample picture as cards 219 and 220 left it (card 220's contract freezes the same
// figures): the reference this card must not move.
const EIGHT = {
  desktop: { triangles: 1088185, drawn: 8408892 },
  tablet: { triangles: 850046, drawn: 1293315 },
};
// The points the 48-sample picture draws on a desktop. Today it draws 12,628,416, with the
// points of the forty small bulbs among them. A build that draws those bulbs as sheets leaves
// out the points of their cycles inside their outlines, about 1.3 million, and draws about
// 11,330,000; a build that hid every cycle longer than eight would draw about 8,490,000.
const DRAWN_48 = { min: 11_000_000, max: 11_650_000 };
// The plain cloud at 48 samples on a desktop, which this card does not touch.
const CLOUD_48 = { points: "14690928", triangles: "0" };

type Camera = { azimuth: number; elevation: number; distance: number; target: readonly [number, number, number] };
// `petals` is the operator's view of 2026-12-28: the top of the main body at the closest
// zoom, with the petals of its child bulbs standing on it. The other four are card 220's
// poses, each on one of the small bulbs or a row of them.
const POSES: Record<string, Camera> = {
  petals: { azimuth: 2.4634733458407476, elevation: 0.4353309628405998, distance: 0.35, target: [-0.3706199310573519, 0.2677872087179267, -0.13862647258966077] },
  loop: { azimuth: 3.6, elevation: -0.27, distance: 0.35, target: [(-0.84068 + 0.5) * 0.78, -1.023 * 0.56, 0.19922 * 0.85] },
  fork: { azimuth: 2.75, elevation: 0.15, distance: 0.35, target: [(-1.23047 + 0.5) * 0.78, 0.359 * 0.56, 0.11068 * 0.85] },
  row: { azimuth: 2.4634733458407476, elevation: 0.4353309628405998, distance: 0.842740681177343, target: [-0.3764689936574215, 0.2706979392474694, -0.14159986450679532] },
  tower: { azimuth: 2.4634733458407476, elevation: 0.4353309628405998, distance: 0.4625058920399318, target: [0.08108578614756949, -0.053903696295158135, 0.033126620220378225] },
};

// In the flat diagnostic (?surfaceDiagnostic=flat) one sheet layer reads luma about 150 and
// the background and the specks of the cloud below 35 (card 219's measure).
const SHEET_LUMA = 100;
// A pose is judged only where the eight-sample picture shows a real stretch of sheet.
const MIN_REFERENCE_SHEET = 20_000;
// Sheet of the eight-sample picture that the other picture does not draw, in device pixels:
// every such pixel in the frame, and the largest connected patch of them. A notch in a petal
// and a missing bulb are both patches; a one-pixel difference along an outline is not. The
// count of every pixel is judged at the close poses only: at the opening pose the cloud's own
// specks reach the sheet measure and differ from one sample count to the next.
const MAX_MISSING = 3_000;
const MAX_MISSING_PATCH = 100;

interface Session { page: Page; canvas: Locator; errors: string[]; data: () => Promise<Record<string, string | undefined>> }

async function openSim(browser: Browser, options: BrowserContextOptions, values: Values | null, query = ""): Promise<Session> {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  if (values) {
    await page.addInitScript(([slug, stored]) => {
      localStorage.setItem("el:values:" + slug, JSON.stringify(stored));
    }, [SLUG, values] as const);
  }
  // Only the test page has a handle to the renderer's existing private camera (as in card 220's test).
  await page.route(/\/src\/app\/webglRenderer\.ts(\?.*)?$/, async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    const tag = "canvas.dataset.orbit3dCameraDistance = String(this.orbit3d.cameraReadout.distance);";
    const body = source.replace(tag, tag + " window.__camera234 = this.orbit3d;");
    await route.fulfill({ response, body, headers: { ...response.headers(), "content-length": String(Buffer.byteLength(body)) } });
  });
  await page.goto("/" + query + "#/" + SLUG);
  const canvas = page.locator(".sim-view__canvas");
  await expect(canvas, "the build completes").toHaveAttribute("data-orbit3d-build", "complete", { timeout: 240_000 });
  const data = () => canvas.evaluate((el) => ({ ...(el as HTMLElement).dataset }));
  return { page, canvas, errors, data };
}
async function close(session: Session): Promise<void> {
  await session.page.unrouteAll({ behavior: "ignoreErrors" });
  await session.page.context().close();
}

/** The canvas at a pose (or as it opened), once two frames in a row are the same frame. */
async function frame(session: Session, pose: Camera | null, label: string): Promise<DecodedImage> {
  if (pose) {
    const hooked = await session.page.evaluate((camera) => {
      const renderer = (window as unknown as { __camera234?: { camera: unknown; manualCameraDistance: boolean } }).__camera234;
      if (!renderer) return false;
      renderer.camera = camera;
      renderer.manualCameraDistance = true;
      return true;
    }, pose);
    expect(hooked, label + ": the test reached the renderer's camera").toBe(true);
    await expect(session.canvas).toHaveAttribute("data-orbit3d-camera-distance", String(pose.distance));
  }
  let previous: Buffer | null = null;
  for (let i = 0; i < 40; i += 1) {
    const shot = await session.canvas.screenshot();
    if (previous && shot.equals(previous)) return decodePng(shot);
    previous = shot;
  }
  throw new Error(label + ": the picture never held still");
}

function sheetOf(image: DecodedImage): Uint8Array {
  const mask = new Uint8Array(image.width * image.height);
  for (let i = 0; i < mask.length; i += 1) {
    const luma = 0.2126 * image.rgba[i * 4] + 0.7152 * image.rgba[i * 4 + 1] + 0.0722 * image.rgba[i * 4 + 2];
    if (luma >= SHEET_LUMA) mask[i] = 1;
  }
  return mask;
}
const count = (mask: Uint8Array) => mask.reduce((sum, value) => sum + value, 0);
/** Pixels that are sheet in `reference` and not in `picture`: how many, and the largest 4-connected patch. */
function missingSheet(reference: Uint8Array, picture: Uint8Array, width: number): { total: number; patch: number } {
  const lost = new Uint8Array(reference.length);
  let total = 0;
  for (let i = 0; i < lost.length; i += 1) if (reference[i] === 1 && picture[i] === 0) { lost[i] = 1; total += 1; }
  let patch = 0;
  const stack: number[] = [];
  for (let start = 0; start < lost.length; start += 1) {
    if (lost[start] !== 1) continue;
    let size = 0;
    lost[start] = 2;
    stack.push(start);
    while (stack.length > 0) {
      const i = stack.pop() as number;
      size += 1;
      const x = i % width;
      for (const next of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (next >= 0 && next < lost.length && lost[next] === 1) { lost[next] = 2; stack.push(next); }
      }
    }
    patch = Math.max(patch, size);
  }
  return { total, patch };
}

type Frames = Record<string, { mask: Uint8Array; width: number; height: number }>;
async function framesOf(session: Session, poses: string[], label: string): Promise<Frames> {
  const out: Frames = {};
  for (const name of poses) {
    const image = await frame(session, name === "opening" ? null : POSES[name], label + " " + name);
    out[name] = { mask: sheetOf(image), width: image.width, height: image.height };
  }
  return out;
}
/** Every sheet the eight-sample frames show is in `frames`, pose by pose. */
function drawsTheSheets(reference: Frames, frames: Frames, label: string): void {
  for (const name of Object.keys(reference)) {
    const want = reference[name], got = frames[name];
    expect([got.width, got.height], label + " " + name + ": frame size").toEqual([want.width, want.height]);
    expect(count(want.mask), label + " " + name + ": sheet in the eight-sample frame").toBeGreaterThan(MIN_REFERENCE_SHEET);
    const lost = missingSheet(want.mask, got.mask, want.width);
    console.log(label, name, JSON.stringify({ reference: count(want.mask), drawn: count(got.mask), ...lost }));
    expect.soft(lost.patch, label + " " + name + ": largest patch of eight-sample sheet not drawn, px").toBeLessThanOrEqual(MAX_MISSING_PATCH);
    if (name !== "opening") {
      expect.soft(lost.total, label + " " + name + ": eight-sample sheet not drawn, px").toBeLessThanOrEqual(MAX_MISSING);
    }
  }
}
const FLAT = "?surfaceDiagnostic=flat";
const hybrid = (data: Record<string, string | undefined>, label: string) => {
  expect(data.orbit3dGeometry, label + ": geometry").toBe("hybrid");
};

for (const size of ["desktop", "tablet"] as const) {
  run("sheets " + size + ": at 48 samples every sheet of the eight-sample picture is drawn", async ({ browser }, info) => {
    const options = size === "desktop" ? DESKTOP : TABLET;
    const poses = size === "desktop" ? ["opening", "petals", "loop", "fork", "row", "tower"] : ["opening", "petals", "row"];
    // Chromium's counts are frozen figures; Safari's engine is judged on its own eight-sample picture.
    const chromium = info.project.name !== "webkit";

    const eight = await openSim(browser, options, at(8), FLAT);
    const eightData = await eight.data();
    hybrid(eightData, "8 samples");
    if (chromium) {
      expect(eightData.orbit3dSampler, "8 samples: sampler").toBe("gpu-sampled");
      expect(Number(eightData.orbit3dTriangles), "8 samples: triangles, unchanged").toBe(EIGHT[size].triangles);
      expect(Number(eightData.orbit3dHybridDrawnPoints), "8 samples: points drawn, unchanged").toBe(EIGHT[size].drawn);
    }
    const reference = await framesOf(eight, poses, "8 samples");
    expect(eight.errors, "8 samples: page errors").toEqual([]);
    await close(eight);

    const session = await openSim(browser, options, at(48), FLAT);
    const data = await session.data();
    hybrid(data, "48 samples");
    console.log(size, "48 samples", JSON.stringify({ triangles: data.orbit3dTriangles, drawn: data.orbit3dHybridDrawnPoints, points: data.orbit3dPoints }));
    expect.soft(Number(data.orbit3dTriangles), "48 samples: triangles, at least the eight-sample picture's")
      .toBeGreaterThanOrEqual(Number(eightData.orbit3dTriangles));
    expect(Number(eightData.orbit3dTriangles), "8 samples: triangles").toBeGreaterThan(100_000);
    if (chromium && size === "desktop") {
      expect.soft(Number(data.orbit3dHybridDrawnPoints), "48 samples: points drawn, without those under a bulb's sheet").toBeLessThanOrEqual(DRAWN_48.max);
      expect.soft(Number(data.orbit3dHybridDrawnPoints), "48 samples: points drawn, with every cycle outside the bulbs").toBeGreaterThanOrEqual(DRAWN_48.min);
    }
    drawsTheSheets(reference, await framesOf(session, poses, "48 samples"), size + " 48 samples");
    expect(session.errors, "48 samples: page errors").toEqual([]);
    await close(session);
  });
}

run("settings desktop: every sample count above eight, and a part-way reveal, draw the eight-sample sheets", async ({ browser }) => {
  const poses = ["opening", "petals", "loop"];
  const eight = await openSim(browser, DESKTOP, at(8), FLAT);
  const eightData = await eight.data();
  expect(Number(eightData.orbit3dTriangles), "8 samples: triangles, unchanged").toBe(EIGHT.desktop.triangles);
  const reference = await framesOf(eight, poses, "8 samples");
  await close(eight);
  // 9 is the first count above the kernel's least, 32 the longest cycle the sampler detects,
  // 64 the Bifurcation curtain preset's and 96 the kernel's most. The last row is the Cascade
  // reveal stopped at 8 of 48 iterations, by which every sheet is whole at 8 samples.
  const rows: [string, Values][] = [
    ["9 samples", at(9)], ["32 samples", at(32)], ["64 samples", at(64)], ["96 samples", at(96)],
    ["8 of 48 iterations", at(48, 8)],
  ];
  for (const [label, values] of rows) {
    const session = await openSim(browser, DESKTOP, values, FLAT);
    const data = await session.data();
    hybrid(data, label);
    expect.soft(Number(data.orbit3dTriangles), label + ": triangles, at least the eight-sample picture's")
      .toBeGreaterThanOrEqual(EIGHT.desktop.triangles);
    drawsTheSheets(reference, await framesOf(session, poses, label), label);
    expect(session.errors, label + ": page errors").toEqual([]);
    await close(session);
  }
});

run("opening desktop: a first visit opens on Cascade with the eight-sample sheets", async ({ browser }) => {
  const session = await openSim(browser, DESKTOP, null);
  const data = await session.data();
  hybrid(data, "first visit");
  expect(data.orbit3dSampler, "first visit: sampler").toBe("gpu-sampled");
  const samples = session.page.locator('[data-param-key="sampleCount"]');
  await expect(samples, "the Cascade opening's sample count").toHaveValue("48", { timeout: 60_000 });
  expect(Number(data.orbit3dTriangles), "first visit: triangles, at least the eight-sample picture's")
    .toBeGreaterThanOrEqual(EIGHT.desktop.triangles);
  // The reveal runs to its end with the build still whole.
  await expect(session.page.locator('[data-param-key="plottedIterations"]'), "the reveal ends on 48")
    .toHaveValue("48", { timeout: 120_000 });
  const after = await session.data();
  expect(after.orbit3dBuild, "the build after the reveal").toBe("complete");
  expect(after.orbit3dTriangles, "triangles after the reveal").toBe(data.orbit3dTriangles);
  expect(session.errors, "first visit: page errors").toEqual([]);
  await close(session);
});

run("cloud desktop: the plain cloud at 48 samples is the one drawn today", async ({ browser }) => {
  const session = await openSim(browser, DESKTOP, { ...at(48), geometryMode: "cloud" });
  const data = await session.data();
  expect(data.orbit3dGeometry, "geometry").toBe("cloud");
  expect(data.orbit3dSampler, "sampler").toBe("gpu-sampled");
  expect(data.orbit3dPoints, "points").toBe(CLOUD_48.points);
  expect(data.orbit3dTriangles, "triangles").toBe(CLOUD_48.triangles);
  expect(session.errors, "page errors").toEqual([]);
  await close(session);
});

run("CPU sampler desktop: at 48 samples every sheet of its own eight-sample picture is drawn", async ({ browser }) => {
  const query = "?orbit3dSampler=cpu&surfaceDiagnostic=flat";
  const poses = ["opening", "petals"];
  const eight = await openSim(browser, DESKTOP, at(8), query);
  const eightData = await eight.data();
  expect(eightData.orbit3dSampler, "8 samples: sampler").toBe("cpu-sampled");
  hybrid(eightData, "8 samples");
  expect(Number(eightData.orbit3dTriangles), "8 samples: triangles").toBeGreaterThan(100_000);
  const reference = await framesOf(eight, poses, "CPU 8 samples");
  await close(eight);
  const session = await openSim(browser, DESKTOP, at(48), query);
  const data = await session.data();
  expect(data.orbit3dSampler, "48 samples: sampler").toBe("cpu-sampled");
  hybrid(data, "48 samples");
  expect.soft(Number(data.orbit3dTriangles), "48 samples: triangles, at least the eight-sample picture's")
    .toBeGreaterThanOrEqual(Number(eightData.orbit3dTriangles));
  drawsTheSheets(reference, await framesOf(session, poses, "CPU 48 samples"), "CPU 48 samples");
  expect(session.errors, "page errors").toEqual([]);
  await close(session);
});
// AUTOMETTA-CONTRACT-END
