import { test, expect, type Page } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/179-network-merging.md
// Re-pinned on 2026-12-05 for docs/stages/203-picture-exhibits-butterfly.md, with
// the operator's approval of that day: 64 cell pictures on the 48 wide network,
// parent A learning the butterfly and parent B the planarian, the look frames
// under card 203's folder. A training step fits and redraws one quarter of a
// picture (card 202), so while the parents train the ends of the slider are
// exact for the networks (k2) and exact for the pictures once training has
// finished (k4); the bounds of k3 are the ones card 202's oracle measured.
const contract = process.env.MERGING_EXHIBIT === "179" ? test : test.skip;
const SLUG = "network-merging";
const KERNEL = resolve(process.env.MERGING_179_KERNEL ?? ".test-build/sims/network-merging/kernel.js");
const LOOK = resolve("state/uat/203-picture-exhibits-butterfly/look/merging");
const SCHEMA = [["mode", "enum", "siblings"], ["blend", "number", 0.5], ["autoSweep", "boolean", true], ["sweepSteps", "number", 480], ["stepsPerFrame", "number", 1]];
const GRIDS = [[200, 80], [80, 200], [258, 257], [320, 200], [200, 320], [486, 304], [390, 844]];
const SMALL = [[64, 64], [199, 120], [120, 199]];
const SIBLING_FADE_AT_MOST = 0.022;
const STRANGER_FADE_AT_LEAST = 0.027;
const LEARNT = 0.01;
const PATIENCE = 150_000;
const SIDE = 64;
const VALUES = SIDE * SIDE * 3;
const PARAMETERS = 4851;

type Name = "a" | "blend" | "b";
type Arr = Float32Array;
interface Rect { x: number; y: number; width: number; height: number; scale: number }
interface Geometry { grid: { w: number; h: number }; box: Omit<Rect, "scale">; renderer: string; layout: Record<Name, Rect> }

function artwork(id: string): Arr {
  const image = decodePng(readFileSync(resolve(`art/targets/${id}-${SIDE}.png`)));
  expect([image.width, image.height], `${id} artwork size`).toEqual([SIDE, SIDE]);
  const rgb = new Float32Array(VALUES);
  for (let p = 0; p < SIDE * SIDE; p += 1) for (let c = 0; c < 3; c += 1) rgb[p * 3 + c] = (image.rgba[p * 4 + c] / 255) * (image.rgba[p * 4 + 3] / 255);
  return rgb;
}
const mse = (a: Arr, b: Arr) => a.reduce((sum, v, i) => sum + (v - b[i]) ** 2, 0) / a.length;
const diff = (a: Arr, b: Arr) => (a.length !== b.length ? -2 : a.findIndex((v, i) => v !== b[i]));
async function make(params: Record<string, unknown>, w = 320, h = 200) {
  const kernel = new (await import(pathToFileURL(KERNEL).href)).NetworkMergingKernel();
  kernel.init(w, h, params);
  return kernel;
}
function calls(kernel: { step(dt: number): void }, n: number) {
  for (let i = 0; i < n; i += 1) kernel.step(1 / 60);
}
function metrics(kernel: { readMetrics(out: Arr): void }) {
  const out = new Float32Array(4);
  kernel.readMetrics(out);
  expect(Number.isFinite(out[0]) && Number.isFinite(out[1])).toBe(true);
  return { lossA: out[0], lossB: out[1] };
}
const inside = (r: Rect | null, w: number, h: number) =>
  !!r && Number.isInteger(r.scale) && r.scale >= 1 && r.width === SIDE * r.scale && r.height === r.width && r.x >= 0 && r.y >= 0 && r.x + r.width <= w && r.y + r.height <= h;
const runs = new Map<string, any>();
async function trained(mode: string, seed: number) {
  if (!runs.has(mode + seed)) {
    runs.set(mode + seed, await make({ seed, mode, autoSweep: false, blend: 0.5, stepsPerFrame: 4 }));
    calls(runs.get(mode + seed), 226);
  }
  return runs.get(mode + seed);
}

contract("179 k1: kernel surface, schema, metrics and layout", async () => {
  const module = await import(pathToFileURL(KERNEL).href);
  expect(Object.keys(module).sort().find((key) => typeof module[key] === "function")).toBe("NetworkMergingKernel");
  expect(module.selfTest()).toBe(true);
  const kernel = await make({ seed: 1 });
  expect([kernel.name, kernel.channelCount, [...kernel.channelLabels]]).toEqual(["Network Merging", 3, ["Red", "Green", "Blue"]]);
  expect(kernel.channelRanges.map((r: number[]) => [...r])).toEqual([[0, 1], [0, 1], [0, 1]]);
  const schema = kernel.paramSchema;
  expect(schema.map((p: any) => [p.key, p.type, p.default])).toEqual(SCHEMA);
  expect([...schema[0].options]).toEqual(["siblings", "strangers"]);
  expect(schema.filter((p: any) => p.type === "number").map((p: any) => [p.min, p.max, p.step])).toEqual([[0, 1, 0.01], [120, 1800, 30], [1, 4, 1]]);
  expect(schema.filter((p: any) => p.live === true).map((p: any) => p.key), "live: true").toEqual(["blend", "autoSweep", "sweepSteps", "stepsPerFrame"]);
  expect(kernel.metricSchema.map((m: any) => m.key)).toEqual(["lossA", "lossB"]);
  expect(kernel.metricSchema[0].featured).toBe(true);
  const { networks: n, pictures: p } = kernel;
  expect([n.a, n.b, n.blend, p.a, p.blend, p.b].map((x) => x instanceof Float32Array && x.length)).toEqual([PARAMETERS, PARAMETERS, PARAMETERS, VALUES, VALUES, VALUES]);
  const state = kernel.readState();
  calls(kernel, 1);
  expect(kernel.readState(), "stable buffer").toBe(state);
  for (const [w, h] of GRIDS) {
    const k = await make({ seed: 1 }, w, h);
    const rects: Rect[] = ["a", "blend", "b"].map((name) => k.layout[name]);
    const floor = Math.max(1, Math.min(Math.floor((Math.max(w, h) - 16) / (3 * SIDE)), Math.floor((Math.min(w, h) - 16) / SIDE)));
    expect(k.readState().length).toBe(w * h * 3);
    rects.forEach((r, i) => {
      expect(inside(r, w, h) && r.scale === rects[0].scale && r.scale >= floor, `${w}x${h}: equal scale >= ${floor}, inside`).toBe(true);
      for (const o of rects.slice(i + 1)) expect(r.x + r.width <= o.x || o.x + o.width <= r.x || r.y + r.height <= o.y || o.y + o.height <= r.y, `${w}x${h}: no overlap`).toBe(true);
    });
    const [A, M, B] = rects;
    expect(w >= h ? A.x < M.x && M.x < B.x : (A.y - M.y) * (M.y - B.y) > 0, `${w}x${h}: order`).toBe(true);
  }
  for (const [w, h] of SMALL) {
    const k = await make({ seed: 1 }, w, h);
    calls(k, 1);
    expect([k.readState().length, k.layout.a, k.layout.b, inside(k.layout.blend, w, h)], `${w}x${h}: the blend alone`).toEqual([w * h * 3, null, null, true]);
  }
});

contract("179 k2: while training the ends are the parents' networks, linear between, live changes keep parents, fork at 300", async () => {
  for (const mode of ["siblings", "strangers"]) {
    const params = { seed: 21, mode, autoSweep: false, stepsPerFrame: 4 };
    const kernel = await make({ ...params, blend: 0 });
    for (const n of [10, 90]) {
      calls(kernel, n);
      for (const blend of [0, 1, 0.3]) {
        const a = Float32Array.from(kernel.networks.a);
        kernel.init(320, 200, { ...params, blend });
        expect(diff(kernel.networks.a, a), `${mode}: a live change keeps A`).toBe(-1);
        calls(kernel, 1);
        const { networks: net, pictures: pic } = kernel;
        expect(pic.blend.every(Number.isFinite), `${mode}: the blend picture is finite`).toBe(true);
        if (blend === 0) expect([diff(net.blend, net.a), kernel.alpha], `${mode}: blend 0 is A's network`).toEqual([-1, 0]);
        if (blend === 1) expect([diff(net.blend, net.b), kernel.alpha], `${mode}: blend 1 is B's network`).toEqual([-1, 1]);
        if (blend === 0.3) {
          const off = net.blend.findIndex((v: number, i: number) => ![v, net.a[i], net.b[i]].every(Number.isFinite)
            || !(Math.abs(v - (0.7 * net.a[i] + 0.3 * net.b[i])) <= 1e-6 * (1 + Math.abs(net.a[i]) + Math.abs(net.b[i]))));
          expect(off, `${mode}: finite, linear blend`).toBe(-1);
        }
      }
    }
  }
  const siblings = await make({ seed: 22, mode: "siblings", autoSweep: false, stepsPerFrame: 4 });
  calls(siblings, 75);
  expect(siblings.trainingSteps).toBe(300);
  expect(diff(siblings.networks.a, siblings.networks.b), "one parent for 300 steps").toBe(-1);
  calls(siblings, 1);
  expect(diff(siblings.networks.a, siblings.networks.b), "the forks part").toBeGreaterThanOrEqual(0);
  const strangers = await make({ seed: 22, mode: "strangers" });
  expect(diff(strangers.networks.a, strangers.networks.b), "strangers start apart").toBeGreaterThanOrEqual(0);
});

contract("179 k3: training finishes and holds; siblings cross-fade, strangers break", async () => {
  const butterfly = artwork("butterfly");
  const planarian = artwork("planarian");
  for (const seed of [1, 2]) {
    const fade: Record<string, number> = {};
    for (const mode of ["siblings", "strangers"]) {
      const kernel = await trained(mode, seed);
      expect(kernel.trainingSteps, `${mode}: stops at 900`).toBe(900);
      expect(Math.max(mse(kernel.pictures.a, butterfly), mse(kernel.pictures.b, planarian)), `${mode}: parents learnt`).toBeLessThanOrEqual(0.004);
      const parents = () => Float32Array.from([...kernel.networks.a, ...kernel.networks.b]);
      const held = parents();
      calls(kernel, 3);
      expect(diff(parents(), held), `${mode}: A and B hold after training`).toBe(-1);
      const m = metrics(kernel);
      expect(Math.abs(m.lossA - mse(kernel.pictures.blend, butterfly)), "lossA").toBeLessThanOrEqual(1e-5);
      expect(Math.abs(m.lossB - mse(kernel.pictures.blend, planarian)), "lossB").toBeLessThanOrEqual(1e-5);
      expect(kernel.alpha).toBe(0.5);
      fade[mode] = mse(kernel.pictures.blend, kernel.pictures.a.map((v: number, i: number) => 0.5 * v + 0.5 * kernel.pictures.b[i]));
    }
    expect(fade.siblings, `seed ${seed}: sibling midpoint`).toBeLessThanOrEqual(SIBLING_FADE_AT_MOST);
    expect(fade.strangers, `seed ${seed}: stranger midpoint`).toBeGreaterThanOrEqual(Math.max(STRANGER_FADE_AT_LEAST, 1.8 * fade.siblings));
  }
});

contract("179 k4: triangle-wave sweep, determinism, resets, and once trained the ends show the parents exactly", async () => {
  const kernel = await make({ seed: 3, sweepSteps: 120 });
  const twin = await make({ seed: 3, sweepSteps: 120 });
  expect(kernel.alpha).toBe(0);
  for (let n = 1; n <= 240; n += 1) {
    kernel.step(1 / 60);
    twin.step(1 / 60);
    if (n % 7 === 0) metrics(kernel);
    const t = n / 120 - Math.floor(n / 120);
    expect(Math.abs(kernel.alpha - (1 - Math.abs(1 - 2 * t))), `alpha after ${n} calls`).toBeLessThanOrEqual(1e-9);
  }
  expect(diff(kernel.readState(), twin.readState()), "deterministic, pure reads").toBe(-1);
  kernel.init(320, 200, { seed: 3, sweepSteps: 240 });
  calls(kernel, 60);
  expect(Math.abs(kernel.alpha - 0.5), "the call count survives a live change").toBeLessThanOrEqual(1e-9);
  for (const change of [{ seed: 4 }, { seed: 4, mode: "strangers" }]) {
    calls(kernel, 5);
    kernel.init(320, 200, change);
    const fresh = await make(change);
    expect([diff(kernel.networks.a, fresh.networks.a), diff(kernel.networks.b, fresh.networks.b), kernel.trainingSteps], JSON.stringify(change)).toEqual([-1, -1, 0]);
  }
  calls(kernel, 5);
  kernel.init(200, 320, { seed: 4, mode: "strangers" });
  expect(kernel.trainingSteps, "a new grid resets").toBe(0);
  const done = await trained("siblings", 2);
  const ends = [];
  for (const blend of [0, 1]) {
    done.init(320, 200, { seed: 2, mode: "siblings", autoSweep: false, blend, stepsPerFrame: 4 });
    const parent = blend === 0 ? "a" : "b";
    for (const when of ["at the change", "a call later"]) {
      expect([diff(done.networks.blend, done.networks[parent]), diff(done.pictures.blend, done.pictures[parent])], `trained, blend ${blend} is parent ${parent} ${when}`).toEqual([-1, -1]);
      if (when === "at the change") calls(done, 1);
    }
    ends.push(metrics(done));
  }
  expect(ends[0].lossA < ends[1].lossA && ends[1].lossB < ends[0].lossB, "losses rise away from each end").toBe(true);
});

// Only the canvas paints: overlays stay out of shots. Controls take events.
const canvasOnly = (page: Page) =>
  page.addStyleTag({ content: "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }" });
async function setParam(page: Page, key: string, value: string | boolean) {
  await page.locator(`[data-param-key="${key}"]`).evaluate((el: HTMLInputElement, v) => {
    if (typeof v === "boolean") el.checked = v;
    else el.value = v;
    el.dispatchEvent(new Event(el.type === "range" ? "input" : "change"));
  }, value);
}
async function geometry(page: Page): Promise<Geometry> {
  return page.evaluate(async (slug) => {
    const canvas = document.querySelector(".sim-view__canvas") as HTMLCanvasElement;
    const [w, h] = (canvas.dataset.renderSize ?? "0x0").split("x").map(Number);
    const kernel = new (await import(/* @vite-ignore */ `/src/sims/${slug}/kernel.ts`)).NetworkMergingKernel();
    kernel.init(w, h, { seed: 1 });
    const r = canvas.getBoundingClientRect();
    return { grid: { w, h }, box: { x: r.left, y: r.top, width: r.width, height: r.height }, renderer: canvas.dataset.renderer ?? "", layout: kernel.layout };
  }, SLUG);
}
// A panel off the screen, top row first; on WebGL2 grid row 0 is the bottom.
function panel(image: DecodedImage, g: Geometry, name: Name): Arr {
  const p = g.layout[name];
  const s = Math.min(g.box.width / g.grid.w, g.box.height / g.grid.h);
  const ox = g.box.x + (g.box.width - g.grid.w * s) / 2 + p.x * s;
  const oy = g.box.y + (g.box.height - g.grid.h * s) / 2 + (g.renderer === "webgl2" ? g.grid.h - p.y - p.height : p.y) * s;
  const out = new Float32Array(VALUES);
  for (let k = 0; k < VALUES; k += 1) {
    const pixel = Math.floor(k / 3);
    const o = (Math.floor(oy + (Math.floor(pixel / SIDE) + 0.5) * p.scale * s) * image.width + Math.floor(ox + ((pixel % SIDE) + 0.5) * p.scale * s)) * 4;
    out[k] = image.rgba[o + (k % 3)] / 255;
  }
  return out;
}
async function shot(page: Page, name?: string) {
  const png = await page.screenshot();
  if (name) {
    mkdirSync(LOOK, { recursive: true });
    writeFileSync(resolve(LOOK, `${name}.png`), png);
  }
  return decodePng(png);
}

contract("179 e1: registered, presented and listed", async () => {
  const read = (path: string) => readFileSync(resolve(path), "utf8");
  const registry = read("src/app/registry.ts");
  for (const [text, part] of [[registry, `import("../sims/${SLUG}/kernel.ts")`], [registry, `slug: "${SLUG}"`], [read("src/app/about.ts"), `"${SLUG}": {`], [read("e2e/smoke.spec.ts"), `"${SLUG}",`]]) expect(text).toContain(part);
  expect(Object.keys(JSON.parse(read("docs/audits/2026-09-12-param-groups-before.json")))).toContain(SLUG);
  const presets = read("src/app/presets.ts");
  const start = presets.indexOf(`"${SLUG}": [`);
  expect(start).toBeGreaterThanOrEqual(0);
  const own = presets.slice(start, presets.indexOf("\n  ],", start));
  for (const id of ["siblings", "strangers", "midpoint"]) expect(own).toContain(`id: "${id}"`);
  const essay = read(`essays/${SLUG}.md`);
  expect(essay).toMatch(new RegExp(`^---\\n[\\s\\S]*\\nslug: ${SLUG}\\n[\\s\\S]*?---\\n`));
  expect(essay).not.toMatch(/[\u2013\u2014]/);
  const thumb = decodePng(readFileSync(resolve(`public/thumbnails/${SLUG}.png`)));
  expect([thumb.width, thumb.height]).toEqual([640, 400]);
  const colours = new Set<string>();
  for (let p = 0; p < 256000; p += 97) colours.add(thumb.rgba.slice(p * 4, p * 4 + 3).join(","));
  expect(colours.size, "the thumbnail is a picture").toBeGreaterThanOrEqual(40);
});

contract("179 e2: opens live, learns upright, sweeps, the slider keeps the parents", async ({ page }) => {
  await page.goto(`/#/${SLUG}`);
  const canvas = page.locator(".sim-view__canvas");
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute("data-render-size", /^\d+x\d+$/);
  await expect(page.locator(".sim-view")).not.toHaveClass(/sim-view--immersive/);
  const g = await geometry(page);
  expect(g.renderer).toBe("webgl2");
  await page.waitForTimeout(1500);
  await shot(page, "01-opening");
  await canvasOnly(page);
  const opening = panel(await shot(page), g, "blend");
  expect(opening.filter((v) => v > 0.15).length / VALUES, "the blend draws from the start").toBeGreaterThan(0.02);
  const [butterfly, planarian] = [artwork("butterfly"), artwork("planarian")];
  await expect.poll(async () => {
    const image = await shot(page);
    return Math.max(mse(panel(image, g, "a"), butterfly), mse(panel(image, g, "b"), planarian));
  }, { timeout: PATIENCE, intervals: [1000], message: "both parents learn" }).toBeLessThanOrEqual(LEARNT);
  const learnt = await shot(page, "02-parents-learnt");
  const a = panel(learnt, g, "a");
  const b = panel(learnt, g, "b");
  const flip = (art: Arr) => {
    const out = new Float32Array(VALUES);
    for (let j = 0; j < SIDE; j += 1) out.set(art.subarray((SIDE - 1 - j) * SIDE * 3, (SIDE - j) * SIDE * 3), j * SIDE * 3);
    return out;
  };
  expect(mse(a, flip(butterfly)), "A is upright").toBeGreaterThan(3 * mse(a, butterfly));
  expect(mse(b, flip(planarian)), "B is upright").toBeGreaterThan(3 * mse(b, planarian));
  await expect.poll(async () => mse(panel(await shot(page), g, "blend"), panel(learnt, g, "blend")), { timeout: PATIENCE, intervals: [500] }).toBeGreaterThanOrEqual(0.005);
  await shot(page, "03-sweep");
  await setParam(page, "autoSweep", false);
  for (const [value, parent] of [["0", "a"], ["1", "b"], ["0.5", "a"]] as const) {
    await setParam(page, "blend", value);
    await page.waitForTimeout(1500);
    const image = await shot(page, `04-siblings-blend-${value}`);
    if (value !== "0.5") expect(mse(panel(image, g, "blend"), panel(image, g, parent)), `blend ${value} shows parent ${parent}`).toBeLessThanOrEqual(0.002);
    expect(mse(panel(image, g, "a"), butterfly), "A stays learnt").toBeLessThanOrEqual(LEARNT);
  }
});
// AUTOMETTA-CONTRACT-END
