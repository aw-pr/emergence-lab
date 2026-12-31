import { test, expect, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/204-nca-butterfly-default.md
const contract = process.env.NCA_BUTTERFLY === "204" ? test : test.skip;
const SLUG = "neural-cellular-automaton";
const LOOK = resolve("state/uat/204-nca-butterfly-default/look");
const NAMES = ["aw-mark", "butterfly", "planarian-regrowth", "planarian"];
// The gallery still that showed the planarian on the base (4e1a5f578).
const OLD_THUMBNAIL = "c4a79b47bbe9dc7f53bfb945fbd7ab88f690d7dacb7cbf0585c4bbccf481246b";
// Bounds. Orchestrator's readings of 2026-12-19 on the page (GPU path, 115 by 68 cells at 1440 by 900, opening untouched):
// three desktop runs, error against the upright artwork 0.0037 to 0.0045 at 300 updates, at most 0.0062 at 2,000,
// at most 0.0073 through 16,000 (0.0069 to 0.0096 at 30,000, not pinned); one connected region throughout; 1,845 to 1,868
// lit cells; box steady to within one cell. Phone (64 by 124): 0.0046 to 0.0064 through 16,000, 1,837 to 1,846 lit.
// CPU path (?simulationRenderer=cpu): 0.0042 to 0.0066 through 6,000. Drag wound: 0.011 just after, 0.0041 300 updates later.
// The reference build's own eight runs at the top speed (first frame at 300 to 440 updates) read 0.0036 to 0.0065 at the
// first frame, 0.0055 to 0.0092 at 16,000 on the desktop and up to 0.0078 at 4,000 on the phone; 1,811 to 1,890 lit cells;
// boxes within one cell. The bounds are about 1.5 times the worst reading. The drag cleared about 335 lit cells (error
// 0.026) and read 0.0039 to 0.0044 300 updates later. The artwork upside down scores about 0.074, three fused butterflies
// 0.056 to 0.10, the planarian 0.13.
const B = { grown: 0.01, held: 0.014, litMin: 1650, litMax: 2100, flipRatio: 3, flippedMin: 0.05, boxDrift: 5, woundShows: 0.012, healed: 0.01 };

const isolate = "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }";
const iterations = (page: Page) =>
  page.evaluate(() => Number((document.querySelector(".controls__iteration")?.textContent ?? "0").replace(/[^0-9]/g, "")) || 0);

function artwork(): Float32Array {
  const art = decodePng(readFileSync(resolve("art/targets/butterfly-64.png")));
  expect([art.width, art.height], "the artwork is 64 by 64").toEqual([64, 64]);
  const rgb = new Float32Array(64 * 64 * 3);
  for (let p = 0; p < 64 * 64; p += 1) for (let c = 0; c < 3; c += 1) rgb[p * 3 + c] = (art.rgba[p * 4 + c] / 255) * (art.rgba[p * 4 + 3] / 255);
  return rgb;
}

// One sample per grid cell, at the cell's centre on screen (rows top down). Lit: largest channel above 0.1. Regions:
// 4-connected lit regions of 8 or more cells. Error: mean squared RGB difference from the artwork centred on the seed
// cell, best over shifts of up to 2 cells, upright as drawn and, for contrast, flipped top to bottom.
function cells(image: DecodedImage, gw: number, gh: number) {
  const s = Math.min(image.width / gw, image.height / gh), ox = (image.width - gw * s) / 2, oy = (image.height - gh * s) / 2;
  const rgb = new Float32Array(gw * gh * 3);
  for (let y = 0; y < gh; y += 1) for (let x = 0; x < gw; x += 1) {
    const o = (Math.floor(oy + (y + 0.5) * s) * image.width + Math.floor(ox + (x + 0.5) * s)) * 4;
    for (let c = 0; c < 3; c += 1) rgb[(y * gw + x) * 3 + c] = image.rgba[o + c] / 255;
  }
  return rgb;
}
function reading(rgb: Float32Array, gw: number, gh: number, art: Float32Array, seed: [number, number]) {
  const lit = new Uint8Array(gw * gh);
  let n = 0, x0 = gw, x1 = -1, y0 = gh, y1 = -1;
  for (let i = 0; i < gw * gh; i += 1) {
    if (Math.max(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]) <= 0.1) continue;
    lit[i] = 1; n += 1;
    const x = i % gw, y = (i - x) / gw;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const seen = new Uint8Array(gw * gh), regions: number[] = [];
  for (let start = 0; start < gw * gh; start += 1) {
    if (!lit[start] || seen[start]) continue;
    let size = 0;
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const at = stack.pop()!, x = at % gw, y = (at - x) / gw;
      size += 1;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const j = ny * gw + nx;
        if (lit[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
      }
    }
    if (size >= 8) regions.push(size);
  }
  const error = (flip: boolean) => {
    let best = Infinity;
    for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) {
      let sum = 0;
      for (let ay = 0; ay < 64; ay += 1) for (let ax = 0; ax < 64; ax += 1) {
        const gx = seed[0] - 32 + ax + dx, gy = seed[1] - 32 + ay + dy, ty = flip ? 63 - ay : ay;
        for (let c = 0; c < 3; c += 1) {
          const v = gx < 0 || gy < 0 || gx >= gw || gy >= gh ? 0 : rgb[(gy * gw + gx) * 3 + c];
          sum += (v - art[(ty * 64 + ax) * 3 + c]) ** 2;
        }
      }
      best = Math.min(best, sum / (64 * 64 * 3));
    }
    return best;
  };
  return { lit: n, regions: regions.sort((a, b) => b - a), box: [x0, y0, x1, y1], upright: error(false), flipped: error(true) };
}
type Reading = ReturnType<typeof reading>;
function organism(r: Reading, label: string, bound: number) {
  expect(r.regions.length, `${label}: one lit region of 8 or more cells (${JSON.stringify(r.regions.slice(0, 5))})`).toBe(1);
  expect(r.regions[0], `${label}: the region holds nearly every lit cell`).toBeGreaterThanOrEqual(0.98 * r.lit);
  expect(r.lit, `${label}: lit cells`).toBeGreaterThanOrEqual(B.litMin);
  expect(r.lit, `${label}: lit cells`).toBeLessThanOrEqual(B.litMax);
  expect(r.upright, `${label}: error against the upright artwork`).toBeLessThanOrEqual(bound);
  expect(r.flipped, `${label}: reads upright, not upside down`).toBeGreaterThanOrEqual(Math.max(B.flippedMin, B.flipRatio * r.upright));
}

async function open(page: Page, query = "") {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto("about:blank");
  await page.goto(`/${query}#/${SLUG}`);
  const canvas = page.locator(".sim-view__canvas");
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await expect(canvas).toHaveAttribute("data-render-size", /^\d+x\d+$/, { timeout: 30_000 });
  await page.addStyleTag({ content: isolate });
  const [gw, gh] = (await canvas.getAttribute("data-render-size"))!.split("x").map(Number);
  // Seed cell on screen: the kernel seeds at (floor(W / 2), floor(H / 2)) and WebGL2 draws row 0 at the bottom.
  return { canvas, gw, gh, seed: [Math.floor(gw / 2), gh - 1 - Math.floor(gh / 2)] as [number, number], errors };
}
async function shoot(page: Page, view: Awaited<ReturnType<typeof open>>, name: string, art: Float32Array) {
  mkdirSync(LOOK, { recursive: true });
  const image = decodePng(await view.canvas.screenshot({ path: resolve(LOOK, `${name}.png`) }));
  return reading(cells(image, view.gw, view.gh), view.gw, view.gh, art, view.seed);
}
async function until(page: Page, target: number, timeout = 400_000) {
  await expect.poll(() => iterations(page), { timeout, intervals: [200] }).toBeGreaterThanOrEqual(target);
  return iterations(page);
}
async function fastest(page: Page) {
  const speed = page.locator("label.control--number", { hasText: "Simulation speed" }).locator('input[type="range"]');
  await speed.evaluate((el: HTMLInputElement) => { el.value = el.max; el.dispatchEvent(new Event("input", { bubbles: true })); });
  expect(Number(await speed.inputValue()), "the speed slider at its top").toBeGreaterThanOrEqual(8);
}
async function hold(page: Page, view: Awaited<ReturnType<typeof open>>, prefix: string, marks: number[]) {
  const art = artwork(), log: unknown[] = [];
  let first: Reading | null = null;
  for (const mark of marks) {
    const at = await until(page, mark);
    const r = await shoot(page, view, `${prefix}-${String(mark).padStart(6, "0")}`, art);
    log.push({ mark, at, ...r });
    writeFileSync(resolve(LOOK, `${prefix}.json`), JSON.stringify({ grid: [view.gw, view.gh], frames: log }, null, 1));
    organism(r, `${prefix} at ${at} updates`, mark <= 300 ? B.grown : B.held);
    first ??= r;
    for (let i = 0; i < 4; i += 1) expect(Math.abs(r.box[i] - first.box[i]), `${prefix} at ${at} updates: box ${JSON.stringify(r.box)} against ${JSON.stringify(first.box)}`).toBeLessThanOrEqual(B.boxDrift);
  }
}

contract("204 b1: the page opens on the butterfly on the GPU path, with four organisms on offer and no errors", async ({ page }) => {
  const view = await open(page);
  const weights = page.locator('select[data-param-key="weights"]');
  expect(await weights.inputValue(), "the Organism control as the page opens").toBe("butterfly");
  expect(await weights.locator("option").evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value)), "the Organism menu").toEqual(NAMES);
  const presets = page.locator("label.control--enum", { hasText: "Kernel preset" }).locator("select option");
  expect(await presets.evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).textContent)), "the preset menu").toContain("The butterfly");
  await until(page, 300);
  expect(await view.canvas.getAttribute("data-simulation-renderer"), "the GPU path").toBe("gpu-ping-pong");
  const r = await shoot(page, view, "desktop-open-000300", artwork());
  writeFileSync(resolve(LOOK, "desktop-open.json"), JSON.stringify({ grid: [view.gw, view.gh], at: await iterations(page), ...r }, null, 1));
  organism(r, "the opening at 300 updates", B.grown);
  expect(view.errors, "console and page errors").toEqual([]);
});

contract("204 b2: on the desktop grid the opening holds one butterfly to 16,000 updates", async ({ page }) => {
  const view = await open(page);
  expect([view.gw, view.gh], "the desktop grid").toEqual([115, 68]);
  await fastest(page);
  await hold(page, view, "desktop-hold", [300, 2000, 4000, 8000, 16000]);
  expect(await view.canvas.getAttribute("data-simulation-renderer")).toBe("gpu-ping-pong");
  expect(view.errors, "console and page errors").toEqual([]);
});

contract("204 b3: on a phone in portrait the same opening grows and holds to 4,000 updates", async ({ browser }) => {
  const context = await browser.newContext({ baseURL: "http://127.0.0.1:5316", viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const view = await open(page);
  expect(await page.locator('select[data-param-key="weights"]').inputValue(), "the phone opens on the butterfly").toBe("butterfly");
  expect(view.gw, "the short side's floor of 64 cells").toBeGreaterThanOrEqual(64);
  expect(view.gh).toBeGreaterThan(view.gw);
  await fastest(page);
  await hold(page, view, "phone-hold", [300, 4000]);
  expect(await view.canvas.getAttribute("data-simulation-renderer"), "the GPU path on the phone").toBe("gpu-ping-pong");
  expect(view.errors, "console and page errors").toEqual([]);
  await context.close();
});

contract("204 b4: with ?simulationRenderer=cpu the CPU path grows and holds the butterfly to 2,000 updates", async ({ page }) => {
  const view = await open(page, "?simulationRenderer=cpu");
  expect(await page.locator('select[data-param-key="weights"]').inputValue()).toBe("butterfly");
  await fastest(page);
  await hold(page, view, "cpu-hold", [300, 2000]);
  expect(await view.canvas.getAttribute("data-simulation-renderer"), "the CPU path").toBe("cpu-kernel");
  expect(view.errors, "console and page errors").toEqual([]);
});

contract("204 b5: a drag wound across the grown butterfly shows, then closes within 300 updates", async ({ page }) => {
  const view = await open(page), art = artwork();
  await until(page, 400);
  await page.locator(".controls button", { hasText: /^Pause$/ }).first().dispatchEvent("click");
  await page.waitForTimeout(400);
  const before = await shoot(page, view, "drag-0-before", art);
  organism(before, "before the drag", B.grown);
  const box = (await view.canvas.boundingBox())!, row = (Math.floor(view.gh / 2) + 10.5) / view.gh;
  const x0 = (Math.floor(view.gw / 2) - 24) / view.gw, x1 = (Math.floor(view.gw / 2) + 24) / view.gw;
  await page.mouse.move(box.x + box.width * x0, box.y + box.height * row);
  await page.mouse.down();
  for (let k = 1; k <= 24; k += 1) await page.mouse.move(box.x + box.width * (x0 + ((x1 - x0) * k) / 24), box.y + box.height * row);
  await page.mouse.up();
  await page.waitForTimeout(400);
  const after = await shoot(page, view, "drag-1-after", art);
  expect(before.lit - after.lit, "the drag cleared lit cells").toBeGreaterThanOrEqual(150);
  expect(after.upright, "the wound shows").toBeGreaterThanOrEqual(B.woundShows);
  const at = await iterations(page);
  await page.locator(".controls button", { hasText: /^Play$/ }).first().dispatchEvent("click");
  await until(page, at + 300);
  const healed = await shoot(page, view, "drag-2-plus-0300", art);
  writeFileSync(resolve(LOOK, "drag.json"), JSON.stringify({ grid: [view.gw, view.gh], before, after, at, healed }, null, 1));
  organism(healed, "300 updates after the drag", B.healed);
  expect(view.errors, "console and page errors").toEqual([]);
});

contract("204 b6: the GPU engine's unknown-name fallback runs the butterfly, as the CPU kernel's does", async ({ page }) => {
  await page.goto("/");
  const got = await page.evaluate(async () => {
    const load = (url: string) => import(/* @vite-ignore */ url);
    const [{ WebGLRendererBackend }, { NeuralCellularAutomatonKernel: K }] = await Promise.all(["/src/app/webglRenderer.ts", "/src/sims/neural-cellular-automaton/kernel.ts"].map(load));
    const gpu = (params: Record<string, unknown>) => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 115, height: 68 }), backend = new WebGLRendererBackend(canvas), k = new K();
      backend.resizeDisplay(115, 68);
      backend.setGrid(115, 68, k, "grid", params);
      let ok = backend.advanceDirect(0, params);
      ok = backend.advanceDirect(32, params) && ok;
      const state = Float32Array.from((canvas as any).ncaReadState());
      backend.destroy();
      return { ok, state };
    };
    const cpu = (weights: string) => { const k = new K(); k.init(115, 68, { weights, organisms: 1, fireRate: 1, seed: 7 }); for (let i = 0; i < 32; i += 1) k.step(1 / 60); return k.readFullState(); };
    const diff = (a: Float32Array, b: Float32Array) => { if (a.length !== b.length) return Infinity; let d = 0; for (let i = 0; i < a.length; i += 1) d = Math.max(d, Math.abs(a[i] - b[i])); return d; };
    const base = { organisms: 1, fireRate: 1, seed: 7 }, butterfly = cpu("butterfly"), other = cpu("planarian-regrowth");
    return [{ weights: "no-such-set", ...base }, { ...base }, { weights: "butterfly", ...base }].map((p) => {
      const r = gpu(p);
      return { ok: r.ok, toButterfly: diff(r.state, butterfly), toOther: diff(r.state, other) };
    });
  });
  mkdirSync(LOOK, { recursive: true });
  writeFileSync(resolve(LOOK, "gpu-fallback.json"), JSON.stringify(got, null, 1));
  for (const [i, r] of got.entries()) {
    expect(r.ok, `run ${i}: the GPU engine stepped`).toBe(true);
    expect(r.toButterfly, `run ${i}: max difference from the CPU butterfly at fire rate 1`).toBeLessThanOrEqual(1e-3);
    expect(r.toOther, `run ${i}: control, far from the cut-trained planarian`).toBeGreaterThan(0.05);
  }
});

contract("204 b7: the catalogue, README, About and essay name the butterfly as the opening", async ({ page }) => {
  const registry = readFileSync(resolve("src/app/registry.ts"), "utf8");
  const entry = registry.slice(registry.indexOf(`slug: "${SLUG}"`), registry.indexOf("load:", registry.indexOf(`slug: "${SLUG}"`)));
  expect(entry, "the registry entry").toMatch(/subtitle: "[^"]*butterfl[^"]*"/i);
  expect(entry).toMatch(/description:\s*"[^"]*butterfl/i);
  expect(entry, "no flatworm or planarian opening in the catalogue").not.toMatch(/flatworm|planarian takes shape/);
  const readme = readFileSync(resolve("README.md"), "utf8").split("\n").find((line) => line.startsWith("- **Neural Cellular Automaton.**")) ?? "";
  expect(readme, "README's automaton line").toMatch(/butterfl/i);
  expect(readme).not.toMatch(/flatworm/);
  const essay = readFileSync(resolve(`essays/${SLUG}.md`), "utf8"), prose = essay.replace(/\s+/g, " ");
  expect(essay.split("\n").find((line) => line.startsWith("subtitle:")), "the essay's subtitle").toMatch(/butterfl/i);
  expect(essay, "the essay names the opening set's file").toContain("weights/butterfly.json");
  expect(prose, "the essay no longer says the sim opens on a planarian").not.toMatch(/opens on the (cut-trained )?planarian/i);
  const cutTest = prose.split(/(?<=[.!?]) (?=[A-Z])/).filter((sentence) => /42 of 120/.test(sentence));
  expect(cutTest.length, "the essay keeps the planarian cut test's 42 of 120").toBeGreaterThanOrEqual(1);
  for (const sentence of cutTest) expect(sentence, "the 42 of 120 figure is attributed to a planarian").toMatch(/planarian/i);
  expect(/[\u2013\u2014]/.test(essay), "no en or em dash in the essay").toBe(false);
  await page.goto("/");
  const about = await page.evaluate(async (slug) => {
    const { aboutFor } = await import("/src/app/about.ts" as string);
    return aboutFor(slug) as Record<string, string>;
  }, SLUG);
  expect(about.history, "About's history").toMatch(/butterfl/i);
  expect(/[\u2013\u2014]/.test(Object.values(about).join(" ")), "no en or em dash in the automaton's About").toBe(false);
  await expect(page.locator(`a.gallery__link[href="#/${SLUG}"]`), "the catalogue card").toContainText(/butterfl/i);
});

contract("204 b8: the gallery still is regenerated and shows the butterfly", async () => {
  const file = resolve(`public/thumbnails/${SLUG}.png`), bytes = readFileSync(file);
  expect(createHash("sha256").update(bytes).digest("hex"), "not the planarian still").not.toBe(OLD_THUMBNAIL);
  const image = decodePng(bytes);
  expect([image.width, image.height], "the still's size").toEqual([640, 400]);
  // The still is drawn from a 115 by 72 grid (thumbnail scale 0.18); read it back one sample a cell.
  const gw = 115, gh = 72, r = reading(cells(image, gw, gh), gw, gh, artwork(), [Math.floor(gw / 2), gh - 1 - Math.floor(gh / 2)]);
  mkdirSync(LOOK, { recursive: true });
  writeFileSync(resolve(LOOK, "thumbnail.json"), JSON.stringify(r, null, 1));
  organism(r, "the gallery still", B.grown);
});
// AUTOMETTA-CONTRACT-END
