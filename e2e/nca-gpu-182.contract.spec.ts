import { test, expect, type Page } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/182-nca-gpu-runtime.md
const contract = process.env.NCA_GPU === "182" ? test : test.skip;
const LOOK = resolve("state/uat/182-nca-gpu-runtime/look");
const P = { weights: "planarian", organisms: 1, fireRate: 0.5, seed: 1 };

// Drives a WebGLRendererBackend on a detached canvas, as card 188's oracle does, so no route or registration is needed.
const HARNESS = `
window.__n182 = async () => {
  const load = (url) => import(/* @vite-ignore */ url);
  const [{ WebGLRendererBackend }, { NeuralCellularAutomatonKernel: K }] = await Promise.all(["/src/app/webglRenderer.ts", "/src/sims/neural-cellular-automaton/kernel.ts"].map(load));
  const COLOUR = { preset: "rgb", invert: false, gamma: 1, contrast: 1, paletteCycleReverse: false, steps: 0, avalancheGlow: false };
  const e = {
    K,
    make(w, h, scale = 1) {
      const canvas = Object.assign(document.createElement("canvas"), { width: w * scale, height: h * scale }), backend = new WebGLRendererBackend(canvas);
      return backend.resizeDisplay(w * scale, h * scale), { canvas, backend, gl: canvas.getContext("webgl2"), k: new K(), w, h };
    },
    start(w, h, p, scale = 1) { const r = e.make(w, h, scale); r.p = p; r.backend.setGrid(w, h, r.k, "grid", p); return r; },
    expandos: (r) => ["ncaReadState", "ncaUpdateCount"].filter((key) => key in r.canvas),
    read: (r) => r.canvas.ncaReadState(),
    count: (r) => r.canvas.ncaUpdateCount(),
    run(r, n) { let ok = true; for (let left = n; left > 0; left -= 32) ok = r.backend.advanceDirect(Math.min(32, left), r.p) && ok; return ok; },
    draw(r, state) {
      r.backend.draw({ state: state ?? new Float32Array(0), kernel: r.k, mode: "grid", params: r.p, elapsedTime: 0, speedScale: 1,
        colourOptions: COLOUR, displayOptions: { dotSize: 1, trailFade: 0, bloom: 0 } });
      return r.canvas.dataset.simulationRenderer ?? null;
    },
    living(s) { let n = 0; for (let i = 3; i < s.length; i += 16) if (s[i] > 0.1) n += 1; return n; },
    diff(a, b) { if (a.length !== b.length) return Infinity; let d = 0; for (let i = 0; i < a.length; i += 1) d = Math.max(d, Math.abs(a[i] - b[i])); return d; },
    mse(s, t) {
      let sum = 0;
      for (let y = 0; y < 64; y += 1) for (let x = 0; x < 64; x += 1) for (let c = 0; c < 4; c += 1) {
        const tx = x - 12, ty = y - 12, d = s[(y * 64 + x) * 16 + c] - (tx >= 0 && ty >= 0 && tx < 40 && ty < 40 ? t[(ty * 40 + tx) * 4 + c] : 0);
        sum += d * d;
      }
      return sum / 16384;
    },
  };
  return e;
};`;

async function harness(page: Page, query = "") {
  await page.goto("about:blank");
  await page.goto(`/${query}`);
  await page.addScriptTag({ content: HARNESS });
  await page.evaluate(async () => { (window as any).__n = await (window as any).__n182(); });
}

// The planarian target, premultiplied, as the weights were trained against.
function target(): number[] {
  const img = decodePng(readFileSync("art/targets/planarian-40.png"));
  expect([img.width, img.height]).toEqual([40, 40]);
  const out: number[] = [];
  for (let i = 0; i < 1600; i += 1) {
    const a = Math.fround(img.rgba[i * 4 + 3] / 255);
    for (let c = 0; c < 3; c += 1) out.push(Math.fround(Math.fround(img.rgba[i * 4 + c] / 255) * a));
    out.push(a);
  }
  return out;
}

const lit = (img: DecodedImage, i: number) => Math.max(img.rgba[i * 4], img.rgba[i * 4 + 1], img.rgba[i * 4 + 2]) > 40;
function stats(img: DecodedImage) {
  let n = 0, same = 0, pairs = 0;
  const colours = new Set<number>();
  for (let i = 0; i < img.width * img.height; i += 1) {
    if (!lit(img, i)) continue;
    n += 1;
    const p = i * 4;
    colours.add(((img.rgba[p] >> 3) << 10) | ((img.rgba[p + 1] >> 3) << 5) | (img.rgba[p + 2] >> 3));
    if (i % img.width > 0 && Math.floor(i / img.width) % 5 === 0) {
      pairs += 1;
      if (img.rgba[p] === img.rgba[p - 4] && img.rgba[p + 1] === img.rgba[p - 3] && img.rgba[p + 2] === img.rgba[p - 2]) same += 1;
    }
  }
  return { share: n / (img.width * img.height), colours: colours.size, flat: same / Math.max(1, pairs) };
}

contract("182 c1: the engine claims the kernel in grid mode and steps it as the CPU kernel does at fire rate 1", async ({ page }) => {
  await harness(page);
  const rows = await page.evaluate(() => {
    const e = (window as any).__n, out: unknown[] = [];
    for (const [w, h, organisms, checks] of [[64, 64, 1, [1, 8, 32]], [96, 64, 2, [32]]] as const) {
      const p = { weights: "planarian", organisms, fireRate: 1, seed: 7 }, r = e.start(w, h, p), cpu = new e.K();
      cpu.init(w, h, p);
      const row: unknown[] = [r.backend.supportsDirectRendering("grid", r.k, p), r.backend.supportsDirectRendering("field", r.k, p), e.expandos(r),
        r.backend.advanceDirect(0, p), e.draw(r)];
      let done = 0;
      for (const at of checks) {
        const ok = e.run(r, at - done);
        for (; done < at; done += 1) cpu.step(1 / 60);
        const s = e.read(r);
        row.push([ok, e.count(r), s.length === w * h * 16 && e.living(s) > 0 ? e.diff(s, cpu.readFullState()) : -1]);
      }
      out.push(row);
      r.backend.destroy();
    }
    return out;
  });
  for (const [i, row] of (rows as unknown[][]).entries()) {
    expect(row.slice(0, 5), `grid ${i}: claims grid mode only, expandos, ready, presented on the GPU`).toEqual([true, false, ["ncaReadState", "ncaUpdateCount"], true, "gpu-ping-pong"]);
    for (const [ok, count, d] of row.slice(5) as [boolean, number, number][]) {
      expect(ok, "advanceDirect stepped").toBe(true);
      expect(d, `grid ${i} after ${count} updates: max abs difference from the CPU kernel`).toBeGreaterThanOrEqual(0);
      expect(d, `grid ${i} after ${count} updates: max abs difference from the CPU kernel`).toBeLessThanOrEqual(1e-3);
    }
  }
  expect((rows as unknown[][]).map((row) => (row.slice(5) as number[][]).map((c) => c[1]))).toEqual([[1, 8, 32], [32]]);
});

contract("182 c2: under fire rate 0.5 the GPU grows and holds the planarian on seeds 1 to 5, reproducibly per seed", async ({ page }) => {
  await harness(page);
  const got = await page.evaluate((t) => {
    const e = (window as any).__n, mse: number[][] = [];
    for (let seed = 1; seed <= 5; seed += 1) {
      const r = e.start(64, 64, { weights: "planarian", organisms: 1, fireRate: 0.5, seed }), m: number[] = [];
      for (const at of [96, 300, 500]) { e.run(r, at - e.count(r)); m.push(e.mse(e.read(r), t)); }
      mse.push(m);
      r.backend.destroy();
    }
    const at50 = (seed: number) => { const r = e.start(64, 64, { weights: "planarian", organisms: 1, fireRate: 0.5, seed }); e.run(r, 50); const s = e.read(r).slice(); r.backend.destroy(); return s; };
    const a = at50(1), b = at50(1), c = at50(2);
    return { mse, again: e.diff(a, b), other: e.diff(a, c), alive: e.living(a) };
  }, target());
  for (const [i, [m96, m300, m500]] of got.mse.entries()) {
    expect(m96, `seed ${i + 1}: update 96 MSE`).toBeLessThan(5e-4);
    expect(m300, `seed ${i + 1}: update 300 MSE`).toBeLessThan(1e-4);
    expect(m500, `seed ${i + 1}: update 500 MSE`).toBeLessThan(1e-4);
  }
  expect(got.alive, "living cells at update 50").toBeGreaterThan(100);
  expect(got.again, "the same seed gives the same run").toBe(0);
  expect(got.other, "another seed fires other cells").toBeGreaterThan(0);
});

contract("182 c3: a fire-rate change keeps the GPU state and applies; a seed, organism or grid change resets", async ({ page }) => {
  await harness(page);
  const got = await page.evaluate(() => {
    const e = (window as any).__n, p = { weights: "planarian", organisms: 1, fireRate: 0.5, seed: 5 }, r = e.start(64, 64, p);
    e.run(r, 200);
    const a = e.read(r).slice();
    r.p = { ...p, fireRate: 1 };
    r.backend.setGrid(64, 64, r.k, "grid", r.p);
    const out: unknown[] = [e.diff(e.read(r), a), e.count(r)];
    e.run(r, 300);
    out.push(e.living(e.read(r)) / e.living(a));
    for (const [w, change] of [[64, { seed: 6 }], [64, { organisms: 2 }], [65, {}]] as const) {
      r.backend.setGrid(w, 64, r.k, "grid", { ...p, fireRate: 1, ...change });
      out.push([e.living(e.read(r)), e.count(r)]);
    }
    return r.backend.destroy(), out;
  });
  expect(got.slice(0, 2), "a live change keeps the grown state and the update count").toEqual([0, 200]);
  expect(got[2] as number, "fire rate 1 applies from the next update: the organism overgrows").toBeGreaterThanOrEqual(2);
  expect(got.slice(3), "seed, organisms and grid size each re-seed").toEqual([[1, 0], [2, 0], [1, 0]]);
});

contract("182 c4: the wipe zeroes all 16 channels of exactly the cells under the brush, and the organism regrows", async ({ page }) => {
  await harness(page);
  const got = await page.evaluate(() => {
    const e = (window as any).__n, r = e.start(64, 64, { weights: "planarian", organisms: 1, fireRate: 0.5, seed: 3 });
    e.run(r, 150);
    const before = e.read(r).slice(), l0 = e.living(before);
    const none = r.backend.applyDirectImpulse(30.3, 30.2, 6, 0), unchanged = e.diff(e.read(r), before);
    const hit = r.backend.applyDirectImpulse(30.3, 30.2, 6, 1), after = e.read(r);
    let under = 0, wrong = 0;
    for (let y = 0; y < 64; y += 1) for (let x = 0; x < 64; x += 1) {
      const inside = (x + 0.5 - 30.3) ** 2 + (y + 0.5 - 30.2) ** 2 <= 36;
      if (inside) under += 1;
      for (let c = 0; c < 16; c += 1) { const i = (y * 64 + x) * 16 + c; if (inside ? after[i] !== 0 : after[i] !== before[i]) wrong += 1; }
    }
    const l1 = e.living(after), kept = after.slice();
    // A second brush: radius 4 at strength 0.5 is a disc of radius 2.
    r.backend.applyDirectImpulse(40.6, 20.1, 4, 0.5);
    const again = e.read(r);
    let small = 0;
    for (let y = 0; y < 64; y += 1) for (let x = 0; x < 64; x += 1) {
      const inside = (x + 0.5 - 40.6) ** 2 + (y + 0.5 - 20.1) ** 2 <= 4;
      if (inside) small += 1;
      for (let c = 0; c < 16; c += 1) { const i = (y * 64 + x) * 16 + c; if (inside ? again[i] !== 0 : again[i] !== kept[i]) wrong += 1; }
    }
    e.run(r, 200);
    const out = [none, unchanged, hit, under, small, wrong, l0, l1 / l0, e.living(e.read(r)) / l0];
    return r.backend.destroy(), out;
  });
  const [none, unchanged, hit, under, small, wrong, l0, wiped, regrown] = got as [boolean, number, boolean, number, number, number, number, number, number];
  expect([none, unchanged, hit], "strength 0 changes nothing; strength 1 is handled on the GPU").toEqual([true, 0, true]);
  expect([under > 100, small], "cells under the two brushes").toEqual([true, 14]);
  expect(wrong, "channel values wrongly kept under the brush or changed outside it").toBe(0);
  expect(l0, "a grown organism before the wipe").toBeGreaterThanOrEqual(400);
  expect(wiped, "the wipe removes living cells").toBeLessThanOrEqual(0.9);
  expect(regrown, "living cells recover within 200 updates").toBeGreaterThanOrEqual(0.9);
  expect(regrown, "without overgrowing").toBeLessThanOrEqual(1.15);
});

contract("182 c5: a failed engine setup and ?simulationRenderer=cpu both leave the kernel on the CPU", async ({ page }) => {
  await harness(page);
  const failed = await page.evaluate((p) => {
    const e = (window as any).__n, f = e.make(64, 64), real = f.gl.checkFramebufferStatus.bind(f.gl);
    f.p = p;
    f.gl.checkFramebufferStatus = () => 0;
    let threw = false;
    try { f.backend.setGrid(64, 64, f.k, "grid", p); } catch { threw = true; }
    f.gl.checkFramebufferStatus = real;
    const first = f.backend.supportsDirectRendering("grid", f.k, p);
    f.backend.setGrid(64, 64, f.k, "grid", p);
    f.k.init(64, 64, p);
    const out = [threw, first, f.backend.supportsDirectRendering("grid", f.k, p), e.expandos(f).length, e.draw(f, f.k.readState())];
    return f.backend.destroy(), out;
  }, P);
  expect(failed, "a framebuffer failure falls back to the CPU kernel and stays there").toEqual([false, false, false, 0, "cpu-kernel"]);
  await harness(page, "?simulationRenderer=cpu");
  const forced = await page.evaluate((p) => {
    const e = (window as any).__n, r = e.start(64, 64, p);
    r.k.init(64, 64, p);
    const out = [r.backend.supportsDirectRendering("grid", r.k, p), e.expandos(r).length, e.draw(r, r.k.readState())];
    return r.backend.destroy(), out;
  }, P);
  expect(forced, "?simulationRenderer=cpu keeps the CPU kernel").toEqual([false, 0, "cpu-kernel"]);
});

contract("182 c6: the GPU picture is the CPU picture: same organism, place, orientation and crisp cells", async ({ page }) => {
  await harness(page);
  const [gpu, cpu] = await page.evaluate(() => {
    const e = (window as any).__n, p = { weights: "planarian", organisms: 1, fireRate: 0.5, seed: 2 };
    const g = e.start(115, 68, p, 10);
    e.run(g, 300);
    e.draw(g);
    const a = g.canvas.toDataURL("image/png");
    g.backend.destroy();
    history.replaceState(null, "", "/?simulationRenderer=cpu");
    const c = e.start(115, 68, p, 10);
    history.replaceState(null, "", "/");
    c.k.init(115, 68, p);
    for (let i = 0; i < 300; i += 1) c.k.step(1 / 60);
    e.draw(c, c.k.readState());
    const b = c.canvas.toDataURL("image/png");
    return c.backend.destroy(), [a, b];
  });
  mkdirSync(LOOK, { recursive: true });
  const [g, c] = [gpu, cpu].map((url, i) => {
    const png = Buffer.from(url.split(",")[1], "base64");
    writeFileSync(resolve(LOOK, `oracle-${i ? "cpu" : "gpu"}-300.png`), png);
    return decodePng(png);
  });
  expect([g.width, g.height]).toEqual([1150, 680]);
  const sg = stats(g), sc = stats(c);
  expect(sc.share, "the CPU reference frame shows the organism").toBeGreaterThanOrEqual(0.03);
  expect(sg.share / sc.share, "lit area against the CPU frame").toBeGreaterThanOrEqual(0.8);
  expect(sg.share / sc.share, "lit area against the CPU frame").toBeLessThanOrEqual(1.25);
  expect(sg.colours, "distinct colours in the GPU frame").toBeGreaterThanOrEqual(20);
  expect(sg.flat, "GPU cells are crisp blocks").toBeGreaterThanOrEqual(0.7);
  let both = 0, either = 0, hue = 0;
  for (let i = 0; i < g.width * g.height; i += 1) {
    if (lit(g, i) || lit(c, i)) either += 1;
    if (!(lit(g, i) && lit(c, i))) continue;
    both += 1;
    for (let k = 0; k < 3; k += 1) hue += Math.abs(g.rgba[i * 4 + k] - c.rgba[i * 4 + k]) / 3;
  }
  expect(both / either, "lit pixels shared with the CPU frame (a flipped or shifted organism fails)").toBeGreaterThanOrEqual(0.85);
  expect(hue / both, "mean colour difference from the CPU frame where both are lit, in levels of 255").toBeLessThanOrEqual(6);
});
// AUTOMETTA-CONTRACT-END
