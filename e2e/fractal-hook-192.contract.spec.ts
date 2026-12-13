import { test, expect, type Page } from "@playwright/test";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/192-fractal-view-hook.md
const contract = process.env.FRACTAL_HOOK === "192" ? test : test.skip;

// Opening views on dev at 4a270fcf4 (kernel schema defaults; no tier override).
const OPENING: Record<string, [number, number, number]> = {
  mandelbrot: [-0.5, 0, 1],
  "julia-set": [0, 0, 1.45],
  "burning-ship": [-1.755, -0.03, 14],
};

interface View { centerX: string; centerY: string; zoom: number }

async function open(page: Page, slug: string, seed?: Record<string, number>) {
  if (seed) {
    await page.addInitScript(([s, v]) => {
      if (sessionStorage.getItem(`seeded192:${s}`)) return;
      sessionStorage.setItem(`seeded192:${s}`, "1");
      localStorage.setItem(`el:values:${s}`, JSON.stringify({ __format: 2, ...v }));
    }, [slug, seed] as const);
  }
  await page.goto(`/#/${slug}`);
  await expect(page.locator(".sim-view__canvas")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => typeof (document.querySelector(".sim-view__canvas") as any)?.fractalView))
    .toBe("object");
  // Only the canvas paints or takes the pointer: overlays (About, HUD, chart) stay out of shots.
  await page.addStyleTag({ content: "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }" });
}

const hook = {
  view: (page: Page) =>
    page.evaluate(() => (document.querySelector(".sim-view__canvas") as any).fractalView.view() as View),
  setView: (page: Page, next: Record<string, string | number>) =>
    page.evaluate((n) => (document.querySelector(".sim-view__canvas") as any).fractalView.setView(n) as View, next),
  idle: (page: Page) =>
    page.evaluate(async () => {
      const fv = (document.querySelector(".sim-view__canvas") as any).fractalView;
      const outcome = await Promise.race([
        fv.idle().then(() => "idle"),
        new Promise((resolve) => setTimeout(() => resolve("still busy after 60 s"), 60_000)),
      ]);
      return outcome as string;
    }),
  renders: (page: Page) =>
    page.evaluate(() => (document.querySelector(".sim-view__canvas") as any).fractalView.renders() as { full: number; preview: number }),
};

function expectView(view: View, centerX: number, centerY: number, zoom: number) {
  expect(typeof view.centerX, "centerX is a decimal string").toBe("string");
  expect(typeof view.centerY, "centerY is a decimal string").toBe("string");
  expect(view.centerX).toMatch(/^-?\d+(\.\d+)?(e-?\d+)?$/);
  expect(view.centerY).toMatch(/^-?\d+(\.\d+)?(e-?\d+)?$/);
  expect(Number(view.centerX)).toBe(centerX);
  expect(Number(view.centerY)).toBe(centerY);
  expect(view.zoom).toBe(zoom);
}

async function canvasShot(page: Page) {
  const buf = await page.locator(".sim-view__canvas").screenshot();
  return buf.toString("base64");
}

async function differingShare(page: Page, a: string, b: string) {
  return page.evaluate(async ([x, y]) => {
    const load = async (s: string) => {
      const img = new Image(); img.src = `data:image/png;base64,${s}`; await img.decode();
      const c = new OffscreenCanvas(img.width, img.height); const g = c.getContext("2d")!; g.drawImage(img, 0, 0);
      return g.getImageData(0, 0, img.width, img.height).data;
    };
    const p = await load(x), q = await load(y); let n = 0;
    for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 6) n += 1;
    return n / (p.length / 4);
  }, [a, b]);
}

for (const slug of Object.keys(OPENING)) {
  contract(`hook reports the opening view and settles: ${slug}`, async ({ page }) => {
    await open(page, slug);
    const members = await page.evaluate(() => {
      const h = (document.querySelector(".sim-view__canvas") as any).fractalView;
      return { slug: h.slug, fns: ["view", "setView", "idle", "renders"].map((k) => typeof h[k]) };
    });
    expect(members.slug).toBe(slug);
    expect(members.fns).toEqual(["function", "function", "function", "function"]);
    expect(await hook.idle(page)).toBe("idle");
    const [x, y, z] = OPENING[slug];
    expectView(await hook.view(page), x, y, z);
    expect((await hook.renders(page)).full).toBeGreaterThanOrEqual(1);
    await expect(page.locator(".sim-view__canvas")).toHaveAttribute("data-render-quality", "full");
  });
}

for (const slug of ["gray-scott", "logistic-mandelbrot"]) {
  contract(`no hook on other sims: ${slug}`, async ({ page }) => {
    await page.goto(`/#/${slug}`);
    await expect(page.locator(".sim-view__canvas")).toHaveAttribute("data-renderer", /webgl2|canvas2d/);
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => (document.querySelector(".sim-view__canvas") as any).fractalView)).toBeUndefined();
  });
}

contract("setView commits like the Home button and survives a reload", async ({ page }) => {
  await open(page, "mandelbrot", { cycleSpeed: 0 });
  expect(await hook.idle(page)).toBe("idle");
  const before = await canvasShot(page);
  const fullBefore = (await hook.renders(page)).full;
  const previewBefore = (await hook.renders(page)).preview;
  const applied = await hook.setView(page, { centerX: "-0.743643887", centerY: "0.131825904", zoom: 2500 });
  expectView(applied, -0.743643887, 0.131825904, 2500);
  expectView(await hook.view(page), -0.743643887, 0.131825904, 2500);
  await expect(page.locator('[data-param-key="zoom"]')).toHaveValue("2500");
  expect(Number(await page.locator('[data-param-key="centerX"]').inputValue())).toBe(-0.743643887);
  await expect(page.locator(".fractal-hud__zoom")).toHaveText("×2.50K");
  expect(await hook.idle(page)).toBe("idle");
  expect((await hook.renders(page)).full - fullBefore, "one full render for one setView").toBe(1);
  expect((await hook.renders(page)).preview, "setView is not a gesture").toBe(previewBefore);
  await expect(page.locator(".sim-view__canvas")).toHaveAttribute("data-render-quality", "full");
  expect(await differingShare(page, before, await canvasShot(page)), "the picture follows setView").toBeGreaterThan(0.05);

  await page.reload();
  await expect
    .poll(() => page.evaluate(() => typeof (document.querySelector(".sim-view__canvas") as any)?.fractalView))
    .toBe("object");
  expectView(await hook.view(page), -0.743643887, 0.131825904, 2500);
});

contract("setView clamps to the schema and keeps omitted members", async ({ page }) => {
  await open(page, "mandelbrot", { cycleSpeed: 0 });
  expect(await hook.idle(page)).toBe("idle");
  expectView(await hook.setView(page, { centerX: -9, centerY: "-9", zoom: 0.01 }), -2, -1.5, 0.25);
  // One deep commit only: 1e8 renders on the CPU path today, which is slow.
  expectView(await hook.setView(page, { centerX: 5, centerY: 0, zoom: 1e12 }), 1, 0, 1e8);
  expectView(await hook.setView(page, { centerY: -0.25, zoom: 4 }), 1, -0.25, 4);
  expect(await hook.idle(page)).toBe("idle");
  // Malformed input throws and changes nothing (decided on the card).
  for (const bad of [{ centerX: "1.2.3" }, { centerY: "abc" }, { zoom: Number.NaN }, { zoom: Infinity }]) {
    const threw = await page.evaluate((b) => { try { (document.querySelector(".sim-view__canvas") as any).fractalView.setView(b); return false; } catch { return true; } }, bad);
    expect(threw, `setView(${JSON.stringify(bad)}) throws`).toBe(true);
  }
  expectView(await hook.view(page), 1, -0.25, 4);
});

contract("view() follows the frame on screen through a wheel gesture", async ({ page }) => {
  await open(page, "mandelbrot", { cycleSpeed: 0 });
  expect(await hook.idle(page)).toBe("idle");
  const start = await hook.view(page);
  const counts = await hook.renders(page);
  const box = (await page.locator(".sim-view__canvas").boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.4);
  for (let i = 0; i < 5; i += 1) {
    await page.mouse.wheel(0, -100);
    await page.waitForTimeout(16);
  }
  await expect.poll(async () => (await hook.view(page)).zoom).toBeGreaterThan(start.zoom);
  expect(await hook.idle(page)).toBe("idle");
  const end = await hook.view(page);
  expect(end.zoom).toBeGreaterThan(start.zoom);
  expect(Number(end.centerX)).not.toBe(Number(start.centerX));
  // The range inputs hold about 15 significant digits, so compare loosely.
  const near = (a: number, b: number) => Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(b));
  expect(near(Number(await page.locator('[data-param-key="zoom"]').inputValue()), end.zoom)).toBe(true);
  expect(near(Number(await page.locator('[data-param-key="centerX"]').inputValue()), Number(end.centerX))).toBe(true);
  const after = await hook.renders(page);
  console.log(`192 renders before ${JSON.stringify(counts)} after the wheel ${JSON.stringify(after)}`);
  expect(after.preview, "reduced-quality renders during the gesture").toBeGreaterThan(counts.preview);
  expect(after.full, "a full render once it settles").toBeGreaterThan(counts.full);
  await expect(page.locator(".sim-view__canvas")).toHaveAttribute("data-render-quality", "full");
  // idle() called in the same task as a wheel event waits for that wheel's full commit.
  const sameTask = await page.evaluate(async () => {
    const c = document.querySelector(".sim-view__canvas") as any, r = c.getBoundingClientRect();
    const before = c.fractalView.renders().full;
    c.dispatchEvent(new WheelEvent("wheel", { deltaY: -100, deltaMode: 0, clientX: r.left + r.width * 0.3, clientY: r.top + r.height * 0.6, bubbles: true, cancelable: true }));
    await c.fractalView.idle();
    return { added: c.fractalView.renders().full - before, quality: c.dataset.renderQuality };
  });
  expect(sameTask.added, "idle() did not resolve before the wheel's commit").toBeGreaterThanOrEqual(1);
  expect(sameTask.quality).toBe("full");
});

contract("idle() resolves while the palette cycles", async ({ page }) => {
  await open(page, "mandelbrot");
  expect(await hook.idle(page)).toBe("idle");
  const counts = await hook.renders(page);
  const a = await canvasShot(page);
  await page.waitForTimeout(1500);
  expect(await differingShare(page, a, await canvasShot(page)), "default cycling still animates").toBeGreaterThan(0.01);
  expect(await hook.idle(page)).toBe("idle");
  expect((await hook.renders(page)).full, "cycling redraws are not full renders").toBe(counts.full);
  expect((await hook.renders(page)).preview, "nor preview renders").toBe(counts.preview);
});

contract("the hook is removed when the view is torn down", async ({ page }) => {
  await open(page, "mandelbrot", { cycleSpeed: 0 });
  await page.evaluate(() => { (window as any).__old192 = document.querySelector(".sim-view__canvas"); location.hash = "#/gray-scott"; });
  await expect(page.locator(".sim-view__canvas")).toHaveAttribute("data-renderer", /webgl2|canvas2d/);
  await expect.poll(() => page.evaluate(() => (window as any).__old192.fractalView === undefined && (document.querySelector(".sim-view__canvas") as any).fractalView === undefined)).toBe(true);
});

contract("Julia and Burning Ship round-trip their views and keep their other parameters", async ({ page }) => {
  await open(page, "julia-set", { cycleSpeed: 0 });
  expect(await hook.idle(page)).toBe("idle");
  expectView(await hook.setView(page, { centerX: "0.1", centerY: "-0.2", zoom: 3 }), 0.1, -0.2, 3);
  expectView(await hook.view(page), 0.1, -0.2, 3);
  expect(Number(await page.locator('[data-param-key="cRe"]').inputValue())).toBe(-0.4);
  expect(Number(await page.locator('[data-param-key="cIm"]').inputValue())).toBe(0.6);
  expect(await hook.idle(page)).toBe("idle");
  await page.goto("about:blank");
  await open(page, "burning-ship", { cycleSpeed: 0 });
  expect(await hook.idle(page)).toBe("idle");
  expectView(await hook.setView(page, { centerX: -1.744, centerY: -0.017, zoom: 72 }), -1.744, -0.017, 72);
  expect(await hook.idle(page)).toBe("idle");
  expectView(await hook.view(page), -1.744, -0.017, 72);
});
// AUTOMETTA-CONTRACT-END
