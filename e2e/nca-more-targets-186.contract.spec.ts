import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/186-nca-more-targets.md
const contract = process.env.NCA_TARGETS === "186" ? test : test.skip;
const SLUG = "neural-cellular-automaton";
const DIR = "src/sims/neural-cellular-automaton";
const LOOK = resolve("state/uat/186-nca-more-targets/look");
const json = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const P = (weights: string, organisms: number, fireRate: number) => ({ weights, organisms, fireRate });
const PRESETS = [
  { id: "grow", label: "Grow from one cell", params: P("planarian", 1, 0.5) },
  { id: "three-organisms", label: "Three at once", params: P("planarian", 3, 0.5) },
  { id: "slow-cells", label: "A quarter of cells fire", params: P("planarian", 1, 0.25) },
  { id: "all-at-once", label: "Every cell at once", params: P("planarian", 1, 1) },
  { id: "aw-mark", label: "The AW mark", params: P("aw-mark", 1, 0.5) },
  { id: "regrowth", label: "Trained with cuts", params: P("planarian-regrowth", 1, 0.5) },
];
const ISOLATE = "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }";
const KERNEL = "/src/sims/neural-cellular-automaton/kernel.ts";

// The AW mark premultiplied; flip=true mirrors it top to bottom, as the installed set grows it.
function aw(flip: boolean): number[] {
  const img = decodePng(readFileSync("art/targets/aw-mark-40.png")), out: number[] = [];
  for (let y = 0; y < 40; y += 1) for (let x = 0; x < 40; x += 1) {
    const i = ((flip ? 39 - y : y) * 40 + x) * 4, a = Math.fround(img.rgba[i + 3] / 255);
    for (let c = 0; c < 3; c += 1) out.push(Math.fround(Math.fround(img.rgba[i + c] / 255) * a));
    out.push(a);
  }
  return out;
}
const lit = (img: DecodedImage, i: number) => Math.max(img.rgba[i * 4], img.rgba[i * 4 + 1], img.rgba[i * 4 + 2]) > 40;
const iterations = (page: Page) =>
  page.evaluate(() => Number((document.querySelector(".controls__iteration")?.textContent ?? "0").replace(/[^0-9]/g, "")) || 0);

// Opens the route, picks a preset in the page, checks the page now runs its weights, grows it 300 updates
// and returns the canvas screenshot and the grid size.
async function grown(page: Page, preset: string, weights: string) {
  await page.goto("about:blank");
  await page.goto(`/#/${SLUG}`);
  const canvas = page.locator(".sim-view__canvas");
  await expect(canvas).toBeVisible();
  const close = page.locator(".sim-view__about-close");
  if (await close.isVisible()) await close.dispatchEvent("click");
  await page.addStyleTag({ content: ISOLATE });
  const select = page.locator("label.control--enum", { hasText: "Kernel preset" }).locator("select");
  await select.evaluate((el: HTMLSelectElement, id: string) => {
    el.value = id;
    el.dispatchEvent(new Event("change"));
  }, preset);
  expect(await select.inputValue(), "the page offers the preset").toBe(preset);
  await page.waitForTimeout(400);
  expect(await page.locator('select[data-param-key="weights"]').inputValue(), "the kernel runs the preset's weights").toBe(weights);
  await expect.poll(() => iterations(page), { timeout: 110_000, intervals: [250] }).toBeGreaterThanOrEqual(300);
  await page.locator(".controls button", { hasText: /^Pause$/ }).first().dispatchEvent("click");
  await page.waitForTimeout(400);
  const [w, h] = (await canvas.getAttribute("data-render-size"))!.split("x").map(Number);
  return { img: decodePng(await canvas.screenshot({ path: resolve(LOOK, `oracle-${preset}.png`) })), w, h };
}

// Lit cells sampled at cell centres (row 0 at the top of the screen), and the best overlap with the AW silhouette
// upright, mirrored top to bottom or mirrored left to right, its centre on the lit centre, shifted up to 3 cells.
function overlap(img: DecodedImage, w: number, h: number) {
  const s = Math.min(img.width / w, img.height / h), ox = (img.width - w * s) / 2, oy = (img.height - h * s) / 2;
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && lit(img, Math.floor(oy + (y + 0.5) * s) * img.width + Math.floor(ox + (x + 0.5) * s));
  let n = 0, cx = 0, cy = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (on(x, y)) { n += 1; cx += x; cy += y; }
  const t = aw(false), mask = (x: number, y: number, flip: boolean, side = false) => t[((flip ? 39 - y : y) * 40 + (side ? 39 - x : x)) * 4 + 3] > 0.5;
  let tn = 0, tx = 0, ty = 0;
  for (let y = 0; y < 40; y += 1) for (let x = 0; x < 40; x += 1) if (mask(x, y, false)) { tn += 1; tx += x; ty += y; }
  const best = (flip: boolean, side = false) => {
    let top = 0;
    const bx = Math.round(cx / n - (side ? 39 - tx / tn : tx / tn)), by = Math.round(cy / n - (flip ? 39 - ty / tn : ty / tn));
    for (let dy = -3; dy <= 3; dy += 1) for (let dx = -3; dx <= 3; dx += 1) {
      let both = 0, either = 0;
      for (let y = -10; y < 50; y += 1) for (let x = -10; x < 50; x += 1) {
        const a = x >= 0 && y >= 0 && x < 40 && y < 40 && mask(x, y, flip, side), b = on(bx + dx + x, by + dy + y);
        if (a && b) both += 1;
        if (a || b) either += 1;
      }
      top = Math.max(top, both / Math.max(1, either));
    }
    return top;
  };
  return { n, upright: best(false), mirrored: Math.max(best(true), best(false, true)), cx: cx / n / w, cy: cy / n / h };
}

contract("186 c1: both sets are installed as committed, compiled in and offered as presets", async ({ page }) => {
  expect(json(`${DIR}/weights/aw-mark.json`), "aw-mark.json is the committed candidate").toEqual(json(`${DIR}/candidates/aw-mark.json`));
  expect(readFileSync(`${DIR}/weights/planarian-regrowth.json`).equals(readFileSync("training/nca/exports/planarian.json")), "planarian-regrowth.json is card 178's export, byte for byte").toBe(true);
  const regrowth = json(`${DIR}/weights/planarian-regrowth.json`);
  expect([regrowth.provenance.source, /half-plane/.test(regrowth.spec.training.damage)]).toEqual(["training/nca", true]);
  expect(json(`${DIR}/weights/planarian.json`).provenance.source, "the lab's planarian stays the spike's").toBe("carding spike 2026-11-27");
  const gen = spawnSync(process.execPath, ["scripts/nca-weights-module.mjs", "--check"], { encoding: "utf8" });
  expect(gen.status, `weights.ts is current: ${gen.stdout}${gen.stderr}`).toBe(0);
  await page.goto("/");
  const app = await page.evaluate(async ({ slug, sets }) => {
    const model = await import("/src/sims/neural-cellular-automaton/model.ts" as string);
    const { NeuralCellularAutomatonKernel: K } = await import("/src/sims/neural-cellular-automaton/kernel.ts" as string);
    const { presetsFor } = await import("/src/app/presets.ts" as string);
    const dec = (b64: string) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i += 1) u[i] = bin.charCodeAt(i); return new Float32Array(u.buffer); };
    const same = Object.entries(sets as Record<string, Record<string, { data_b64: string }>>).map(([name, layers]) => {
      const got = model.ncaWeights(name);
      return ["w1", "b1", "w2"].every((key) => { const want = dec(layers[key].data_b64); return got[key].length === want.length && got[key].every((v: number, i: number) => Object.is(v, want[i])); });
    });
    const k = new K();
    k.init(64, 64, {});
    return { options: [...k.paramSchema[0].options], presets: JSON.parse(JSON.stringify(presetsFor(slug))), same };
  }, { slug: SLUG, sets: { "aw-mark": json(`${DIR}/weights/aw-mark.json`).layers, "planarian-regrowth": regrowth.layers } });
  expect([...app.options].sort(), "the Organism options (in whatever order the generator lists them)").toEqual(["aw-mark", "planarian", "planarian-regrowth"]);
  expect(app.presets).toEqual(PRESETS);
  expect(app.same, "the kernel serves both sets bit for bit").toEqual([true, true]);
  const essay = readFileSync(`essays/${SLUG}.md`, "utf8");
  for (const label of ["The AW mark", "Trained with cuts"]) expect(essay, "the essay names the new presets").toContain(label);
  expect(/[\u2013\u2014]/.test(essay), "no en or em dash").toBe(false);
});

contract("186 c2: the AW mark grows from one cell and holds on seeds 1 to 5", async ({ page }) => {
  await page.goto("/");
  const got = await page.evaluate(async ({ kernel, t }) => {
    const { NeuralCellularAutomatonKernel: K } = await import(kernel);
    const mse: number[][] = [];
    for (let seed = 1; seed <= 5; seed += 1) {
      const k = new K(), m: number[] = [];
      k.init(64, 64, { weights: "aw-mark", organisms: 1, fireRate: 0.5, seed });
      for (let i = 1; i <= 500; i += 1) {
        k.step(1 / 60);
        if (i !== 96 && i !== 300 && i !== 500) continue;
        const s = k.readFullState();
        let sum = 0;
        // Mirrored mark at (12, 13): the mirror of rows 12..51 about the seed row 32.
        for (let y = 0; y < 64; y += 1) for (let x = 0; x < 64; x += 1) for (let c = 0; c < 4; c += 1) {
          const tx = x - 12, ty = y - 13, d = s[(y * 64 + x) * 16 + c] - (tx >= 0 && ty >= 0 && tx < 40 && ty < 40 ? t[(ty * 40 + tx) * 4 + c] : 0);
          sum += d * d;
        }
        m.push(sum / 16384);
      }
      mse.push(m);
    }
    return { mse };
  }, { kernel: KERNEL, t: aw(true) });
  for (const [i, [m96, m300, m500]] of got.mse.entries()) {
    expect(m96, `AW mark, seed ${i + 1}: update 96 MSE`).toBeLessThan(2.5e-3);
    expect(m300, `AW mark, seed ${i + 1}: update 300 MSE`).toBeLessThan(5e-4);
    expect(m500, `AW mark, seed ${i + 1}: update 500 MSE`).toBeLessThan(5e-4);
  }
});

contract("186 c3: chosen in the page, the AW mark grows centred and reads upright on screen", async ({ page }) => {
  const { img, w, h } = await grown(page, "aw-mark", "aw-mark");
  const o = overlap(img, w, h);
  expect(o.n, "lit cells").toBeGreaterThanOrEqual(300);
  expect(o.n, "lit cells").toBeLessThanOrEqual(900);
  expect(Math.abs(o.cx - 0.5), "centred across").toBeLessThanOrEqual(0.08);
  expect(Math.abs(o.cy - 0.5), "centred down").toBeLessThanOrEqual(0.12);
  expect(o.upright, "overlap with the upright mark").toBeGreaterThanOrEqual(0.6);
  expect(o.upright - o.mirrored, "upright, not mirrored either way").toBeGreaterThanOrEqual(0.15);
});

// Identity only: how card 178's export grows is card 178's acceptance and the look pack's, so a correct export cannot fail here.
contract("186 c4: chosen in the page, the cut-trained preset runs the cut-trained weights", async ({ page }) => {
  const { img } = await grown(page, "regrowth", "planarian-regrowth");
  expect(img.width * img.height, "a frame for the look pack").toBeGreaterThan(0);
});
// AUTOMETTA-CONTRACT-END
