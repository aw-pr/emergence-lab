import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/188-webgl-engine-registry.md
const contract = process.env.ENGINE_REGISTRY === "188" ? test : test.skip;

// Each set moves several schema defaults, so a dropped or defaulted params object shows.
const KU = { coupling: 2.4, frequencySpread: 0.6, noise: 0.03, timestep: 0.06, couplingMode: "local", initialPattern: "vortices", seed: 7 };
const GS = { Du: 0.2097, Dv: 0.105, F: 0.018, k: 0.0487, stencil: "nine-point", dt: 1, stepsPerFrame: 20 };
const SP = { initialPile: 30000, toppleThreshold: 4, grainsPerStep: 16, topplesPerStep: 2000, fitPile: false };
const BO = { obstacleLayout: "none", boidCount: 3000, initialFlocks: 3, visualRadius: 12, seed: 0 };

// draw() reads the frame back at once as the mean luma of 4 x 4 blocks.
const HARNESS = `
window.__e188Harness = async () => {
  const load = (url) => import(/* @vite-ignore */ url);
  const [{ WebGLRendererBackend }, ku, gs, sp, bo] = await Promise.all(["/src/app/webglRenderer.ts", "/src/sims/kuramoto-oscillators/kernel.ts",
    "/src/sims/gray-scott/kernel.ts", "/src/sims/abelian-sandpile/kernel.ts", "/src/sims/boids/kernel.ts"].map(load));
  const K = { kuramoto: ku.KuramotoOscillatorsKernel, grayScott: gs.GrayScottKernel, sandpile: sp.AbelianSandpileKernel, boids: bo.BoidsKernel };
  const MODE = { kuramoto: "field", grayScott: "field", sandpile: "grid", boids: "particle", fixture: "field" };
  const COLOUR = { kuramoto: { preset: "phase", contrast: 1.12 }, grayScott: { preset: "ice", contrast: 1.2 }, sandpile: { preset: "sandpile-classic" } };
  const EXPANDOS = ["grayScottReadState", "grayScottPassCount", "sandpileReadGrains", "sandpileReadState", "sandpileRoundCount", "boidsGpu"];
  const e = {
    make(w, h) {
      const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h }), backend = new WebGLRendererBackend(canvas);
      return backend.resizeDisplay(w, h), { canvas, backend, gl: canvas.getContext("webgl2"), w, h };
    },
    kernel: (name) => name !== "fixture" ? new K[name]() : { name: "Registry fixture", channelCount: 1, channelLabels: ["Value"], channelRanges: [[0, 1]],
      paramSchema: [], init() {}, step() {}, destroy() {}, readState: () => new Float32Array(64 * 48).fill(0.5) },
    draw(r, name, kernel, params, state) {
      r.backend.draw({ state: state ?? new Float32Array(0), kernel, mode: MODE[name], params, elapsedTime: 0, speedScale: 1,
        colourOptions: { preset: "viridis", invert: false, gamma: 1, contrast: 1, paletteCycleReverse: false, steps: 0, avalancheGlow: false, ...COLOUR[name] },
        displayOptions: { dotSize: 1, trailFade: 0, bloom: 0 } });
      const px = new Uint8Array(r.w * r.h * 4), blocks = new Array(16).fill(0);
      r.gl.readPixels(0, 0, r.w, r.h, r.gl.RGBA, r.gl.UNSIGNED_BYTE, px);
      for (let y = 0; y < r.h; y += 1) for (let x = 0; x < r.w; x += 1) {
        const i = (y * r.w + x) * 4;
        blocks[Math.floor((y * 4) / r.h) * 4 + Math.floor((x * 4) / r.w)] += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      }
      return { blocks: blocks.map((v) => v / ((r.w * r.h) / 16)), renderer: r.canvas.dataset.simulationRenderer ?? null };
    },
    mean(a, stride, c) { let s = 0, n = 0; for (let i = c; i < a.length; i += stride) { s += a[i]; n += 1; } return s / n; },
    expandos: (r) => EXPANDOS.filter((key) => key in r.canvas),
    start(name, w, h, p) { const r = e.make(w, h), k = e.kernel(name); r.backend.setGrid(w, h, k, MODE[name], p); return [r, k, r.backend]; },
    kuramoto(p, steps) {
      const [r, k, b] = e.start("kuramoto", 192, 128, p);
      const calls = [b.supportsDirectRendering("field", k, p), b.advanceDirect(0, p), b.advanceDirect(steps, p), b.applyDirectImpulse(96, 64, 12, 1), b.advanceDirect(20, p)];
      const out = { calls, expandos: e.expandos(r), ...e.draw(r, "kuramoto", k, p) };
      return b.destroy(), out;
    },
    grayScott(p) {
      const [r, k, b] = e.start("grayScott", 200, 136, p);
      const calls = [b.supportsDirectRendering("field", k, p), b.advanceDirect(0, p), b.applyDirectImpulse(0, 0, 6, 1), b.applyDirectImpulse(100.5, 67.5, 5.4, 1), b.advanceDirect(12, p)];
      const s = r.canvas.grayScottReadState();
      const out = { calls, passes: r.canvas.grayScottPassCount(), uv: [e.mean(s, 2, 0), e.mean(s, 2, 1)],
        expandos: e.expandos(r), ...e.draw(r, "grayScott", k, p) };
      return b.destroy(), out;
    },
    sandpile(p) {
      const [r, k, b] = e.start("sandpile", 200, 160, p);
      const calls = [b.supportsDirectRendering("grid", k, p), b.advanceDirect(0, p), b.advanceDirect(40, p), b.applyDirectImpulse(70, 95, 6, 1), b.advanceDirect(40, p)];
      const g = r.canvas.sandpileReadGrains(), histogram = [0, 0, 0, 0, 0];
      let total = 0, top = 0, cx = 0, cy = 0;
      g.forEach((v, i) => { total += v; top = Math.max(top, v); cx += (i % 200) * v; cy += Math.floor(i / 200) * v; histogram[Math.min(4, v)] += 1; });
      const out = { calls, total, top, histogram, centroid: [cx / total, cy / total], rounds: r.canvas.sandpileRoundCount(),
        expandos: e.expandos(r), ...e.draw(r, "sandpile", k, p) };
      return b.destroy(), out;
    },
    boids(p) {
      const [r, k, b] = e.start("boids", 320, 200, p);
      k.init(320, 200, p);
      const first = e.draw(r, "boids", k, p, k.readState()).renderer, h = r.canvas.boidsGpu;
      if (!h) return b.destroy(), { first, seeded: [] };
      const seeded = [h.count, h.steps];
      h.advance(90, 1 / 60);
      const s = h.read(), n = s.length / 4;
      let speed = 0;
      for (let j = 0; j < n; j += 1) speed += Math.hypot(s[j * 4 + 2], s[j * 4 + 3]);
      const direct = [b.supportsDirectRendering("particle", k, p), b.advanceDirect(1, p, 1 / 60), h.steps];
      h.hold(true);
      direct.push(b.advanceDirect(1, p, 1 / 60), h.steps);
      b.destroy();
      return { first, seeded, n, position: [e.mean(s, 4, 0), e.mean(s, 4, 1)], velocity: [e.mean(s, 4, 2), e.mean(s, 4, 3), speed / n], direct };
    },
  };
  window.__e188 = e;
};
`;

async function harness(page: Page): Promise<void> {
  await page.goto("about:blank");
  await page.goto("/");
  await page.addScriptTag({ content: HARNESS });
  await page.evaluate(() => (window as any).__e188Harness());
}

function near(actual: number[], expected: number[], tolerance: number, label: string): void {
  expect(actual.length, label).toBe(expected.length);
  expected.forEach((v, i) => expect(Math.abs(actual[i] - v), `${label} [${i}] ${actual[i]}`).toBeLessThanOrEqual(tolerance));
}

// Read on base 4a270fcf4, 2026-11-27; the card gives the tolerances' basis.
const KU_LOCAL = [211.2, 193.1, 169.2, 192.5, 201, 147.2, 140.6, 185.8, 172.5, 148, 143.9, 188.1, 194.2, 173.6, 193.5, 211.6];
const KU_GLOBAL = [188.5, 182.6, 176.4, 181.6, 185.6, 166.3, 167.2, 179.4, 180.2, 170.2, 165.4, 181.9, 183.6, 177.9, 184.5, 188.2];
const GS_BLOCKS = [19.1, 24.7, 25, 17.1, 8.6, 42.1, 41.9, 9.3, 8.8, 42, 41.7, 9.6, 17.1, 25.6, 25.9, 15.2];
const SP_BLOCKS = [68, 68, 68, 68, 68, 74.3, 74.8, 68, 68, 76.1, 75.2, 68, 68, 68, 68, 68];
const GS_KEYS = ["grayScottReadState", "grayScottPassCount"];
const SP_KEYS = ["sandpileReadGrains", "sandpileReadState", "sandpileRoundCount"];
const ALL_FIVE = [true, true, true, true, true];

contract("188 structure: field engines come from one table, with no per-engine branches", async () => {
  const source = readFileSync("src/app/webglRenderer.ts", "utf8");
  const start = source.indexOf("export class WebGLRendererBackend");
  const end = source.indexOf("\n}\n", start);
  expect(start > 0 && end > start, "class WebGLRendererBackend is still exported").toBe(true);
  const body = source.slice(start, end);
  for (const name of ["attachGrayScottDiagnostics", "attachSandpileDiagnostics", "releaseGrayScott", "releaseSandpile"]) {
    expect(source.includes(name), `${name} gone, comments too`).toBe(false);
  }
  expect(source.match(/supportsGpu[A-Z]\w*/g), "no supportsGpu gate of any name").toBeNull();
  expect(source.match(/\.(kuramoto|grayScott|sandpile)\b/g), "no per-engine field").toBeNull();
  expect(source.match(/\bconst GPU_FIELD_ENGINES\b/g)?.length, "one GPU_FIELD_ENGINES table").toBe(1);
  expect(source.match(/\binterface GpuFieldEngine\b/g)?.length, "one GpuFieldEngine interface").toBe(1);
  expect(body.includes("GPU_FIELD_ENGINES"), "the backend reads the table").toBe(true);
  const table = source.slice(source.indexOf("const GPU_FIELD_ENGINES"), source.indexOf("\n]", source.indexOf("const GPU_FIELD_ENGINES")));
  const at = ["new GpuKuramotoSimulation(", "createGpuGrayScott(", "createGpuSandpile("].map((call) => {
    expect(source.split(call).length - 1, `${call} appears once`).toBe(1);
    return table.indexOf(call);
  });
  expect(at[0] >= 0 && at[0] < at[1] && at[1] < at[2], "the three are table entries, in order").toBe(true);
  const shape = source.slice(source.indexOf("interface GpuFieldEngine"), source.indexOf("\n}", source.indexOf("interface GpuFieldEngine")));
  const members = ["ready", "failed", "initialise(", "advance(", "applyImpulse(", "bindForPresentation(", "releaseState(", "destroy("];
  expect(members.filter((m) => !shape.includes(m)), "GpuFieldEngine members missing").toEqual([]);
  expect(body.match(/createGpu\w+\(|new Gpu\w+Simulation\(/g), "the class builds only Boids by hand").toEqual(["createGpuBoids("]);
  expect(source.match(/is\w+State\(kernel\)\s*\|\|\s*is\w+State\(kernel\)/g), "no hand-written state check list").toBeNull();
});

contract("188 Kuramoto, local and global, steps, takes an impulse and presents as on base", async ({ page }) => {
  await harness(page);
  const got = await page.evaluate(([p]) => {
    const e = (window as any).__e188;
    return [e.kuramoto(p, 150), e.kuramoto({ ...p, couplingMode: "global", coupling: 0.35 }, 40)];
  }, [KU] as const);
  for (const [i, blocks] of [KU_LOCAL, KU_GLOBAL].entries()) {
    expect([got[i].calls, got[i].expandos, got[i].renderer], "calls, no expando, label").toEqual([ALL_FIVE, [], "gpu-ping-pong"]);
    near(got[i].blocks, blocks, 0.5, `Kuramoto ${i ? "global" : "local"} block luma`);
  }
});

contract("188 Gray-Scott, the sandpile and Boids step and present as on base", async ({ page }) => {
  await harness(page);
  const { gs, sp, bo } = await page.evaluate(([g, s, b]) => {
    const e = (window as any).__e188;
    return { gs: e.grayScott(g), sp: e.sandpile(s), bo: e.boids(b) };
  }, [GS, SP, BO] as const);
  expect([gs.calls, gs.expandos, gs.renderer, gs.passes], "calls, expandos, label, 12 x 20 passes").toEqual([ALL_FIVE, GS_KEYS, "gpu-ping-pong", 240]);
  near(gs.uv, [0.78389239, 0.059589149], 1e-5, "U and V means");
  near(gs.blocks, GS_BLOCKS, 0.5, "Gray-Scott block luma");

  expect([sp.calls, sp.expandos, sp.renderer, sp.rounds], "calls, expandos, label, rounds").toEqual([ALL_FIVE, SP_KEYS, "gpu-ping-pong", 80]);
  expect([sp.total, sp.top, ...sp.histogram], "grains, tallest cell, cells with 0 to 4+").toEqual([31576, 252, 30843, 236, 112, 196, 613]);
  near(sp.centroid, [99.718774, 80.140613], 1e-6, "grain centroid");
  near(sp.blocks, SP_BLOCKS, 0.5, "sandpile block luma");

  expect([bo.first, ...bo.seeded, bo.n], "seeded from the kernel on first draw").toEqual(["gpu-boids", 3000, 0, 3000]);
  near(bo.position, [160.648, 100.227], 0.5, "mean position");
  near(bo.velocity, [1.299, -0.258, 32.564], 0.1, "mean velocity and speed");
  expect(bo.direct, "advanceDirect steps Boids once, and not while held").toEqual([true, true, 91, true, 91]);
});

contract("188 expandos attach and release as the sim changes; other kernels get no engine", async ({ page }) => {
  await harness(page);
  const rows = await page.evaluate(([ku, g, s]) => {
    const e = (window as any).__e188;
    const r = e.make(128, 96), b = r.backend, c = r.canvas, out: unknown[] = [];
    const kG = e.kernel("grayScott"), kS = e.kernel("sandpile"), kK = e.kernel("kuramoto"), kF = e.kernel("fixture");
    b.setGrid(128, 96, kG, "field", g);
    b.advanceDirect(3, g);
    out.push(e.expandos(r), c.grayScottPassCount());
    b.setGrid(128, 96, kS, "grid", s);
    out.push(e.expandos(r), c.sandpileRoundCount());
    b.setGrid(128, 96, kK, "field", ku);
    out.push(e.expandos(r), b.supportsDirectRendering("field", kK, ku));
    b.setGrid(64, 48, kF, "field", {});
    out.push(e.expandos(r), b.supportsDirectRendering("field", kF, {}), b.advanceDirect(1, {}), b.applyDirectImpulse(1, 1, 2, 1));
    const r64 = { ...r, w: 64, h: 48 }, kP = { ...kF, name: "Abelian Sandpile", channelCount: 2, channelLabels: ["Stable height", "Avalanche activity"],
      channelRanges: [[0, 1], [0, 1]], readState: () => new Float32Array(64 * 48 * 2) };
    out.push(e.draw(r64, "fixture", kF, {}, kF.readState()).renderer);
    kK.init(64, 48, ku);
    out.push(e.draw(r64, "kuramoto", kK, ku, kK.readState()).renderer);
    b.setGrid(64, 48, kP, "grid", {});
    out.push(b.supportsDirectRendering("grid", kP, {}), e.draw(r64, "sandpile", kP, {}, kP.readState()).renderer);
    b.setGrid(64, 48, kG, "grid", g);
    kG.init(64, 48, g);
    out.push(e.draw(r64, "sandpile", kG, g, kG.readState()).renderer);
    b.setGrid(128, 96, kG, "field", g);
    out.push(e.expandos(r), c.grayScottPassCount(), b.advanceDirect(2, g), c.grayScottPassCount());
    out.push(b.supportsDirectRendering("grid", kG, g), b.supportsDirectRendering("field", kS, s), b.supportsDirectRendering("grid", kK, ku));
    b.destroy();
    return [...out, e.expandos(r)];
  }, [KU, GS, SP] as const);
  // Then: fixture, unready Kuramoto, schema-less sandpile shape, Gray-Scott in grid mode.
  expect(rows).toEqual([GS_KEYS, 60, SP_KEYS, 0, [], true, [], false, false, false, null, null, false, "cpu-kernel", "cpu-kernel", GS_KEYS, 0, true, 40, false, false, false, []]);
});

contract("188 a failed engine setup falls back to the CPU kernel and stays there", async ({ page }) => {
  await harness(page);
  const got = await page.evaluate(([g, s]) => {
    const e = (window as any).__e188;
    return ([["grayScott", g, "field"], ["sandpile", s, "grid"]] as const).map(([name, p, mode]) => {
      const f = e.make(64, 48), b = f.backend, k = e.kernel(name), real = f.gl.checkFramebufferStatus.bind(f.gl);
      f.gl.checkFramebufferStatus = () => 0;
      let threw = false;
      try { b.setGrid(64, 48, k, mode, p); } catch { threw = true; }
      f.gl.checkFramebufferStatus = real;
      const first = b.supportsDirectRendering(mode, k, p);
      b.setGrid(64, 48, k, mode, p);
      k.init(64, 48, p);
      const out = [threw, first, b.supportsDirectRendering(mode, k, p), e.expandos(f).length, e.draw(f, name, k, p, k.readState()).renderer];
      return b.destroy(), out;
    });
  }, [GS, SP] as const);
  expect(got).toEqual([[false, false, false, 0, "cpu-kernel"], [false, false, false, 0, "cpu-kernel"]]);
});

contract("188 the app opens each sim on its engine, and on its CPU kernel with ?simulationRenderer=cpu", async ({ page }) => {
  const sel = ".sim-view__canvas", hasBoidsGpu = () => page.evaluate((q) => "boidsGpu" in (document.querySelector(q) as object), sel);
  for (const [query, slug, value] of [["", "kuramoto-oscillators", "gpu-ping-pong"], ["", "gray-scott", "gpu-ping-pong"], ["", "abelian-sandpile", "gpu-ping-pong"],
    ["", "boids", "gpu-boids"], ["?simulationRenderer=cpu", "kuramoto-oscillators", "cpu-kernel"], ["?simulationRenderer=cpu", "gray-scott", "cpu-kernel"],
    ["?simulationRenderer=cpu", "abelian-sandpile", "cpu-kernel"], ["?simulationRenderer=cpu", "boids", null]]) {
    await page.goto("about:blank");
    await page.goto(`/${query}#/${slug}`);
    await expect(page.locator(sel)).toHaveAttribute("data-renderer", "webgl2");
    if (value) {
      await expect(page.locator(sel), `${query}${slug}`).toHaveAttribute("data-simulation-renderer", value);
    } else {
      const iteration = () => page.evaluate(() => Number((document.querySelector(".controls__iteration")?.textContent ?? "").replace(/[^0-9]/g, "")) || 0);
      await expect.poll(iteration).toBeGreaterThan(5);
      expect(await page.locator(sel).getAttribute("data-simulation-renderer")).toBeNull();
    }
    expect(await hasBoidsGpu(), `${query}${slug}`).toBe(value === "gpu-boids");
  }
});
// AUTOMETTA-CONTRACT-END
