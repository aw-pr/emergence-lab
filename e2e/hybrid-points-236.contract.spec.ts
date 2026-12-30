import { createHash } from "node:crypto";
import { test, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { decodePng } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/236-hybrid-points-sooner.md
const run = process.env.POINTS_236 === "1" ? test : test.skip;
const SLUG = "logistic-mandelbrot";
const DESKTOP: BrowserContextOptions = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const TABLET: BrowserContextOptions = { viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
type Values = Record<string, number | boolean | string>;
// Nothing in the picture moves under these settings, so two frames of one pose are one frame.
const STILL: Values = {
  __format: 2, autoRotate: false, continuousSpin: false, cascadeReveal: false, realAxisSweep: false,
  cycleSpeed: 0, exposure: 1.35, geometryMode: "hybrid",
};
const at = (sampleCount: number): Values => ({ ...STILL, sampleCount, plottedIterations: sampleCount });

// How often a build may ask, on the page's own thread, whether a c lies in a small bulb's
// outline. The 48-sample desktop cloud holds 14,690,928 rows. Today 4,133,846 of them are asked
// about one by one, though the rows of a cell all share its c; asked once a cell it is far fewer.
const MOST_LOOKUPS = 600_000;

// The picture on dev at 974d72822: rows drawn, and the settled frame at two poses. The frames
// are this host's (headless Chromium on Metal), as in card 226's contract.
const PICTURE: [string, BrowserContextOptions, number, string, string, string][] = [
  ["desktop 48", DESKTOP, 48, "11328351", "8417e0f294320f03", "eb137c6a53b1e22c"],
  ["desktop 32", DESKTOP, 32, "11403123", "97c65e9686012e06", "6faed9ad50b89d01"],
  ["desktop 64", DESKTOP, 64, "10785471", "ddb06b722f631838", "65f3bba6514a48a0"],
  ["desktop 8", DESKTOP, 8, "8408892", "0b91eec06227b423", "d637ef68a0b6534c"],
  ["tablet 48", TABLET, 48, "3342404", "ab77179fdac64219", "6d3affb23e927748"],
];
// Card 234's view of the petals, at the closest zoom.
const PETALS = { azimuth: 2.4634733458407476, elevation: 0.4353309628405998, distance: 0.35, target: [-0.3706199310573519, 0.2677872087179267, -0.13862647258966077] };

type Hooked = { __camera236?: { camera: unknown; manualCameraDistance: boolean }; __lookups236?: number };

async function openSim(browser: Browser, options: BrowserContextOptions, values: Values) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(([slug, stored]) => {
    localStorage.setItem("el:values:" + slug, JSON.stringify(stored));
  }, [SLUG, values] as const);
  const rewrite = async (file: RegExp, change: (source: string) => string) => {
    await page.route(file, async (route) => {
      const response = await route.fetch();
      const body = change(await response.text());
      await route.fulfill({ response, body, headers: { ...response.headers(), "content-length": String(Buffer.byteLength(body)) } });
    });
  };
  // Only the test page has a handle to the renderer's existing private camera (as in card 234's test).
  await rewrite(/\/src\/app\/webglRenderer\.ts(\?.*)?$/, (source) => {
    const tag = "canvas.dataset.orbit3dCameraDistance = String(this.orbit3d.cameraReadout.distance);";
    return source.replace(tag, tag + " window.__camera236 = this.orbit3d;");
  });
  // And only there does the outline test count how often it is asked.
  await rewrite(/\/src\/app\/orbitBulbs\.ts(\?.*)?$/, (source) => source.replace("export function outlinesOf(", "function outlinesOf236(") + `
export function outlinesOf(sheets) {
  const outlines = outlinesOf236(sheets);
  globalThis.__lookups236 ??= 0;
  return { ...outlines, contains(re, im, period) { globalThis.__lookups236 += 1; return outlines.contains(re, im, period); } };
}
`);
  await page.goto("/#/" + SLUG);
  const canvas = page.locator(".sim-view__canvas");
  await expect(canvas, "the build completes").toHaveAttribute("data-orbit3d-build", "complete", { timeout: 120_000 });
  const data = () => canvas.evaluate((el) => ({ ...(el as HTMLElement).dataset }));
  const lookups = () => page.evaluate(() => (globalThis as Hooked).__lookups236);
  const close = async () => { await page.unrouteAll({ behavior: "ignoreErrors" }); await context.close(); };
  return { page, canvas, errors, data, lookups, close };
}

/** The settled canvas, as a hash of its pixels, once two frames in a row are the same frame. */
async function settled(page: Page, label: string): Promise<string> {
  const canvas = page.locator(".sim-view__canvas");
  let previous: Buffer | null = null;
  for (let i = 0; i < 40; i += 1) {
    const shot = await canvas.screenshot();
    if (previous && shot.equals(previous)) return createHash("sha256").update(decodePng(shot).rgba).digest("hex").slice(0, 16);
    previous = shot;
  }
  throw new Error(label + ": the picture never held still");
}

run("lookups desktop: a 48-sample build asks about each cell once, not each point, and again after a setting change", async ({ browser }) => {
  const session = await openSim(browser, DESKTOP, at(48));
  const first = await session.lookups();
  console.log("first build lookups", first);
  // Zero or none would mean the count is not wired to the pass it measures.
  expect(first, "first build: the outline test is asked").toBeGreaterThan(1_000);
  expect.soft(first, "first build: outline lookups on the page's thread").toBeLessThanOrEqual(MOST_LOOKUPS);
  await session.page.evaluate(() => { (globalThis as Hooked).__lookups236 = 0; });
  if (await session.page.locator('[data-param-key="sampleCount"]').isHidden()) await session.page.locator(".sim-view__sidebar-tab").click();
  const samples = session.page.locator('[data-param-key="sampleCount"]');
  await samples.fill("40");
  await samples.dispatchEvent("change");
  await expect.poll(session.lookups, { message: "the rebuild asks the outline test", timeout: 60_000 }).toBeGreaterThan(1_000);
  await expect(session.canvas, "the rebuild completes").toHaveAttribute("data-orbit3d-build", "complete", { timeout: 120_000 });
  const again = await session.lookups();
  console.log("rebuild lookups", again);
  expect.soft(again, "rebuild: outline lookups on the page's thread").toBeLessThanOrEqual(MOST_LOOKUPS);
  expect(session.errors, "page errors").toEqual([]);
  await session.close();
});

run("picture desktop and tablet: the same points drawn and the same settled frames as before", async ({ browser }) => {
  for (const [label, options, samples, drawn, opening, petals] of PICTURE) {
    const session = await openSim(browser, options, at(samples));
    const data = await session.data();
    expect(data.orbit3dGeometry, label + ": geometry").toBe("hybrid");
    expect(data.orbit3dSampler, label + ": sampler").toBe("gpu-sampled");
    const openingFrame = await settled(session.page, label + " opening");
    expect(await session.page.evaluate((camera) => {
      const renderer = (window as unknown as Hooked).__camera236;
      if (!renderer) return false;
      renderer.camera = camera;
      renderer.manualCameraDistance = true;
      return true;
    }, PETALS), label + ": the test reached the renderer's camera").toBe(true);
    await expect(session.canvas).toHaveAttribute("data-orbit3d-camera-distance", String(PETALS.distance));
    const petalsFrame = await settled(session.page, label + " petals");
    console.log(JSON.stringify([label, data.orbit3dHybridDrawnPoints, openingFrame, petalsFrame]));
    expect.soft(data.orbit3dHybridDrawnPoints, label + ": points drawn").toBe(drawn);
    expect.soft(openingFrame, label + ": the opening frame").toBe(opening);
    expect.soft(petalsFrame, label + ": the petals frame").toBe(petals);
    expect(session.errors, label + ": page errors").toEqual([]);
    await session.close();
  }
});
// AUTOMETTA-CONTRACT-END
