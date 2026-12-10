import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/208-boids-obstacles-desktop-only.md
const contract = process.env.BOIDS_OBSTACLES === "208" ? test : test.skip;
const CANVAS = ".sim-view__canvas";
const TOOLS = ".boids-obstacle-tools";
const FIELD_KEY = "el:custom-obstacles:boids";
const VALUES_KEY = "el:values:boids";
const touch = (w: number, h: number, dpr: number, screenH: number, tier: string) => ({
  viewport: { width: w, height: h }, deviceScaleFactor: dpr, screen: { width: w, height: screenH }, hasTouch: true, isMobile: true, tier,
});
// A screen taller than the viewport (a browser toolbar) keeps the page out of immersive mode.
const PROFILES = {
  desktop: { viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1, screen: { width: 3200, height: 1800 },
    hasTouch: false, isMobile: false, tier: "desktop" },
  tablet: touch(1366, 950, 2, 1024, "tablet"), phone: touch(393, 660, 3, 852, "phone"),
};
// The GPU openings cards 169, 196 and 197 landed; this card changes none of them.
const OPENINGS = {
  desktop: { grid: "1733x945", count: 28000 }, tablet: { grid: "1366x906", count: 21000 }, phone: { grid: "393x574", count: 5000 },
};
type Profile = keyof typeof PROFILES;

async function newContext(browser: Browser, name: Profile, storage: Record<string, string> = {}) {
  const p = PROFILES[name];
  const context = await browser.newContext({
    viewport: p.viewport, deviceScaleFactor: p.deviceScaleFactor, screen: p.screen, hasTouch: p.hasTouch, isMobile: p.isMobile,
  });
  // Seeded once per context, so a reload keeps whatever the page then wrote.
  await context.addInitScript((entries) => {
    if (sessionStorage.getItem("seeded-208")) return;
    sessionStorage.setItem("seeded-208", "1");
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
  }, storage);
  return context;
}

async function open(context: BrowserContext, name: Profile, query = "") {
  const page = context.pages()[0] ?? await context.newPage();
  await page.goto("about:blank");
  await page.goto(`/${query}#/boids`);
  await expect(page.locator(CANVAS)).toBeVisible();
  await expect.poll(() => grid(page)).toMatch(/^\d+x\d+$/);
  const tier = await page.evaluate(async () => (await import("/src/app/qualityProfiles.ts" as string)).detectDeviceTier() as string);
  expect(tier, "the emulated profile is the tier it names").toBe(PROFILES[name].tier);
  return page;
}

const renderer = (page: Page) => page.locator(CANVAS).getAttribute("data-simulation-renderer");
const grid = (page: Page) => page.locator(CANVAS).getAttribute("data-render-size");
const hasEngine = (page: Page) => page.evaluate((s) => "boidsGpu" in (document.querySelector(s) as object), CANVAS);
const param = (page: Page, key: string) => page.locator(`[data-param-key="${key}"]`).inputValue();
const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);
const iterations = async (page: Page) =>
  Number(((await page.locator(".controls__iteration").textContent()) ?? "").replace(/[^0-9]/g, ""));

async function onTheGpuAtItsOpening(page: Page, name: Profile, label: string) {
  await expect.poll(() => renderer(page), { message: `${label}: GPU stepping engages` }).toBe("gpu-boids");
  expect(await hasEngine(page), `${label}: engine handle`).toBe(true);
  expect(await grid(page), `${label}: opening grid`).toBe(OPENINGS[name].grid);
  expect(await param(page, "boidCount"), `${label}: opening count`).toBe(String(OPENINGS[name].count));
}

// Every gesture that edits obstacles on the desktop: a click, a touch tap, a held drag and a second click on the first spot.
async function pokeTheCanvas(page: Page, touchScreen: boolean) {
  const box = (await page.locator(CANVAS).boundingBox())!;
  const at = (fx: number, fy: number) => [box.x + box.width * fx, box.y + box.height * fy] as const;
  const [cx, cy] = at(0.5, 0.5);
  if (touchScreen) {
    await page.touchscreen.tap(cx, cy);
    await page.touchscreen.tap(...at(0.3, 0.6));
  }
  await page.mouse.click(cx, cy);
  const [sx, sy] = at(0.25, 0.3);
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.waitForTimeout(600);
  for (let i = 1; i <= 12; i += 1) await page.mouse.move(sx + (box.width * 0.4 * i) / 12, sy + (box.height * 0.2 * i) / 12);
  await page.mouse.up();
  await page.mouse.click(...at(0.7, 0.7));
  await page.waitForTimeout(1500);
}

async function noObstacleControls(page: Page, label: string) {
  expect(await page.locator(`[data-param-key="boidCount"]`).count(), `${label}: the panel is built`).toBe(1);
  expect(await page.locator(`[data-param-key="visualRadius"]`).count(), `${label}: other controls stay`).toBe(1);
  expect(await page.locator(`[data-param-key="obstacleLayout"]`).count(), `${label}: no Obstacle layout control`).toBe(0);
  expect(await page.locator(`[data-param-key="obstacleAmount"]`).count(), `${label}: no Obstacle amount control`).toBe(0);
  expect(await page.locator(TOOLS).count(), `${label}: no boulder tools or hint`).toBe(0);
  expect(await page.getByText(/boulder|breakwater/i).count(), `${label}: no text offering boulders`).toBe(0);
}

async function staysOnTheGpu(page: Page, name: Profile, label: string) {
  await pokeTheCanvas(page, true);
  expect(await renderer(page), `${label}: gestures on the canvas drop nothing`).toBe("gpu-boids");
  expect(await hasEngine(page), `${label}: engine kept after gestures`).toBe(true);
  expect(await param(page, "boidCount"), `${label}: count kept after gestures`).toBe(String(OPENINGS[name].count));
}

async function desktopBoulderField(browser: Browser) {
  const context = await newContext(browser, "desktop");
  const page = await open(context, "desktop");
  await onTheGpuAtItsOpening(page, "desktop", "desktop");
  const box = (await page.locator(CANVAS).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(() => stored(page, FIELD_KEY), { message: "desktop: a click saves a boulder" }).not.toBeNull();
  const field = (await stored(page, FIELD_KEY))!;
  expect(field.length, "desktop: the saved field holds the boulder").toBeGreaterThan(20);
  return { context, page, field };
}

contract("208 desktop: boulders, their tools and the layout control are unchanged", async ({ browser }) => {
  const { context, page, field } = await desktopBoulderField(browser);
  await expect.poll(() => renderer(page), { message: "desktop: a boulder hands the flock to the CPU kernel" }).not.toBe("gpu-boids");
  expect(await page.locator(TOOLS).count(), "desktop: boulder tools present").toBe(1);
  expect(await page.locator(`[data-param-key="obstacleLayout"]`).count(), "desktop: Obstacle layout control present").toBe(1);
  expect(await page.locator(`[data-param-key="obstacleAmount"]`).count(), "desktop: Obstacle amount control present").toBe(1);
  expect(await param(page, "obstacleLayout")).toBe("none");
  await open(context, "desktop");
  await page.waitForTimeout(3000);
  expect(await renderer(page), "desktop: the saved boulder is restored on reopening").not.toBe("gpu-boids");
  expect(await stored(page, FIELD_KEY), "desktop: the saved field is kept").toBe(field);
  await page.locator(".boids-obstacle-tools__clear").evaluate((b: HTMLElement) => b.click());
  await expect.poll(() => renderer(page), { message: "desktop: Clear boulders returns the flock to the GPU" }).toBe("gpu-boids");
  await context.close();

  const layout = await newContext(browser, "desktop", { [VALUES_KEY]: JSON.stringify({ obstacleLayout: "rocks" }) });
  const withLayout = await open(layout, "desktop");
  await withLayout.waitForTimeout(3000);
  expect(await param(withLayout, "obstacleLayout"), "desktop: a saved layout still opens").toBe("rocks");
  expect(await renderer(withLayout), "desktop: a layout steps on the CPU kernel").not.toBe("gpu-boids");
  await layout.close();
});

for (const name of ["tablet", "phone"] as const) {
  contract(`208 ${name}: no obstacle controls, and no gesture drops a boulder`, async ({ browser }) => {
    const context = await newContext(browser, name);
    const page = await open(context, name);
    await onTheGpuAtItsOpening(page, name, name);
    await noObstacleControls(page, name);
    await staysOnTheGpu(page, name, name);
    expect(await stored(page, FIELD_KEY), `${name}: nothing saved as a boulder field`).toBeNull();
    await open(context, name);
    await onTheGpuAtItsOpening(page, name, `${name} reopened`);
    await context.close();
  });

  contract(`208 ${name}: boulders saved earlier are neither restored nor erased`, async ({ browser }) => {
    const desktop = await desktopBoulderField(browser);
    await desktop.context.close();
    const context = await newContext(browser, name, { [FIELD_KEY]: desktop.field });
    const page = await open(context, name);
    await onTheGpuAtItsOpening(page, name, `${name} with saved boulders`);
    await noObstacleControls(page, `${name} with saved boulders`);
    await staysOnTheGpu(page, name, `${name} with saved boulders`);
    expect(await stored(page, FIELD_KEY), `${name}: the saved field is left as it was`).toBe(desktop.field);
    await context.close();
  });

  contract(`208 ${name}: a saved obstacle layout is ignored`, async ({ browser }) => {
    const context = await newContext(browser, name, { [VALUES_KEY]: JSON.stringify({ obstacleLayout: "rocks", obstacleAmount: 0.8 }) });
    const page = await open(context, name);
    await onTheGpuAtItsOpening(page, name, `${name} with a saved layout`);
    await noObstacleControls(page, `${name} with a saved layout`);
    await context.close();
  });
}

contract("208 tablet on the CPU kernel: no obstacle controls, nothing saved by a gesture", async ({ browser }) => {
  const context = await newContext(browser, "tablet");
  const page = await open(context, "tablet", "?simulationRenderer=cpu");
  await page.waitForTimeout(3000);
  expect(await renderer(page), "the CPU switch is honoured").not.toBe("gpu-boids");
  expect(await grid(page), "the CPU path's grid").toBe("786x521");
  expect(await param(page, "boidCount"), "the CPU path's count").toBe("7000");
  await noObstacleControls(page, "tablet cpu");
  await pokeTheCanvas(page, true);
  expect(await stored(page, FIELD_KEY), "tablet cpu: nothing saved as a boulder field").toBeNull();
  const before = await iterations(page);
  await page.waitForTimeout(1500);
  expect(await iterations(page), "tablet cpu: the kernel advances").toBeGreaterThan(before);
  await context.close();
});
// AUTOMETTA-CONTRACT-END
