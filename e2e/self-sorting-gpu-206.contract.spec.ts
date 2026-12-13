import { test, expect, type Page } from "@playwright/test";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/206-self-sorting-gpu.md
const run = process.env.SORTING_206 === "1" ? test : test.skip;
const gpu = "gpu-self-sorting";
async function open(page: Page, query = "?simulationRenderer=gpu", preset = "") {
  await page.goto("/" + query + "#/self-sorting-cells" + preset);
  const canvas = page.locator(".sim-view__canvas");
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute("data-render-size", /^\d+x\d+$/);
  return canvas;
}

run("c1 desktop opt-in, resolution, changing frames and insertion preset", async ({ page }) => {
  const canvas = await open(page);
  await expect(canvas).toHaveAttribute("data-simulation-renderer", gpu, { timeout: 5000 });
  await expect(canvas).toHaveAttribute("data-render-size", /^83\dx49\d$/);
  const frame = await canvas.screenshot();
  await expect.poll(async () => (await canvas.screenshot()).equals(frame)).toBe(false);
  await page.goto("about:blank");
  const cpu = await open(page, "?simulationRenderer=cpu");
  await expect(cpu).toHaveAttribute("data-render-size", /^480x28\d$/);
  await page.goto("about:blank");
  const insertion = await open(page, "?simulationRenderer=gpu", "?preset=insertion-sort");
  await expect(insertion).toHaveAttribute("data-simulation-renderer", gpu);
  await expect(insertion).toHaveAttribute("data-render-size", /^11\dx6\d$/);
});

for (const profile of ["touchDesktop", "cpu", "tablet", "phone", "noFloat"]) {
  run("c2 CPU fallback " + profile, async ({ browser }) => {
    const mobile = profile === "tablet" || profile === "phone";
    const width = profile === "tablet" ? 1366 : 393;
    const height = profile === "tablet" ? 950 : 660;
    const page = await browser.newPage(mobile ? {
      viewport: { width, height }, screen: { width, height: height + 100 },
      hasTouch: true, isMobile: true, deviceScaleFactor: 2,
    } : { viewport: { width: 1440, height: 900 }, screen: { width: 1920, height: 1200 } });
    try {
      if (profile === "touchDesktop") await page.addInitScript(() => {
        Object.defineProperty(navigator, "maxTouchPoints", { get: () => 1 });
      });
      if (profile === "noFloat") await page.addInitScript(() => {
        const get = WebGL2RenderingContext.prototype.getExtension;
        WebGL2RenderingContext.prototype.getExtension = function (ext: string) {
          return ext === "EXT_color_buffer_float" ? null : get.call(this, ext);
        } as typeof get;
      });
      const canvas = await open(page, profile === "touchDesktop" ? "" : "?simulationRenderer=" + (profile === "cpu" ? "cpu" : "gpu"));
      const counter = page.locator(".controls__iteration");
      await expect.poll(async () => Number((await counter.textContent())?.replace(/\D/g, ""))).toBeGreaterThan(1);
      expect(await canvas.getAttribute("data-simulation-renderer")).not.toBe(gpu);
      if (!mobile) await expect(canvas).toHaveAttribute("data-render-size", /^480x28\d$/);
    } finally { await page.close(); }
  });
}

for (const rule of ["bubble", "selection", "insertion", "all-three"]) {
  run("c3–c5 GPU rows, views, metrics, brush and completion " + rule, async ({ page }) => {
    await page.goto("/");
    const result = await page.evaluate(async rule => {
      const { SelfSortingCellsKernel } = await import("/src/sims/self-sorting-cells/kernel.ts" as string);
      const modulePath = "/src/app/selfSortingGpu.ts";
      const response = await fetch(modulePath);
      if (!response.ok || !response.headers.get("content-type")?.includes("javascript")) return "missing GPU module";
      const { createSelfSortingGpu } = await import(modulePath);
      const gl = document.createElement("canvas").getContext("webgl2")!;
      const mixed = rule === "all-three";
      const w = 16, h = 5;
      const params = { algotypes: rule, values: mixed ? "repeated" : "distinct", seed: 19, frozenShare: 0,
        frozenKind: "immovable", cellSize: 1, view: "value", activationsPerCell: 0.25 };
      const cpu = new SelfSortingCellsKernel();
      cpu.init(w, h, params);
      const engine = createSelfSortingGpu(gl, w, h, params);
      const check = (ok: boolean, message: string) => { if (!ok) throw Error(rule + ": " + message); };
      const near = (a: number, b: number) => Math.abs(a-b) < 0.00001;
      for (const view of ["algotype", "frozen", "value"]) {
        cpu.init(w, h, { ...params, view });
        engine.setLive(view, 0.25);
        const state = engine.read().state;
        check(state.length === w*h && cpu.readState().every((v: number, i: number) => near(v,state[i])), "seed view " + view);
      }
      if (mixed) {
        cpu.applyImpulse(6.5, 2.5, 1.1, 1);
        engine.applyImpulse(6.5, 2.5, 1.1, 1);
      }
      const initial = engine.read();
      const keys = (s: typeof initial) => Array.from({ length: h }, (_, y) =>
        Array.from({ length: w }, (_, x) => {
          const i = y*w+x;
          return [s.values[i],s.algotypes[i],s.frozen[i]].join("/");
        }));
      const start = keys(initial);
      const rows = (a: string[][]) => JSON.stringify(a.map(row => row.slice().sort()));
      check(!initial.complete && initial.metrics[4] === 0, "initial completion");
      for (const field of ["values","algotypes","frozen"]) {
        check(Array.from(cpu[field]).every((v,i) => v === initial[field][i]), "seed or brush " + field);
      }
      let last = initial;
      for (const n of [1, 7, 24, 96, 384, 1024]) {
        engine.advance(n);
        last = engine.read();
        const now = keys(last);
        check(rows(now) === rows(start), "row permutation");
        let sorted = h, same = 0, broken = 0;
        for (let i = 0; i < w*h; ++i) {
          const y = Math.floor(i/w), x = i%w;
          if (initial.frozen[i]) {
            ++broken;
            check(now[y][x] === start[y][x], "immovable cell moved");
          }
          if (x && last.values[i] >= last.values[i-1]) ++sorted;
          if (x && last.algotypes[i] === last.algotypes[i-1]) ++same;
        }
        const m = last.metrics;
        check(m.length === 5 && near(m[0],sorted/(w*h)) && near(m[1],same/((w-1)*h)) &&
          Number.isFinite(m[2]) && near(m[3],broken/(w*h)) && Number.isFinite(m[4]) && m[4]>=0, "metrics");
        if (last.complete) break;
      }
      check(last.metrics[4] > 0 && rows(start) === rows(keys(last)) && JSON.stringify(start) !== JSON.stringify(keys(last)), "no swaps");
      if (!mixed) {
        check(last.complete && last.metrics[0] === 1, "did not converge");
        for (let i=0; i<w*h; i++) check(last.values[i] === i%w+1, "wrong sorted row");
      }
      engine.setLive("frozen", 4);
      const live = engine.read();
      check(JSON.stringify(keys(live)) === JSON.stringify(keys(last)) && live.metrics[4] === last.metrics[4], "live reset");
      if (mixed) check(live.state[2*w+6] === 1 && last.metrics[3] === 5/(w*h), "brush footprint");
      engine.destroy();
      check(gl.getError() === gl.NO_ERROR, "GL error");
      if (rule === "bubble") {
        for (const frozenKind of ["immovable", "movable"]) {
          const damaged = { ...params, frozenKind, frozenShare: 0.25 };
          const k = new SelfSortingCellsKernel();
          k.init(w, h, damaged);
          const e = createSelfSortingGpu(gl, w, h, damaged);
          const seeded = e.read();
          check(near(seeded.metrics[3], 0.25) && rows(keys(seeded)) === rows(keys({
            values: k.values, algotypes: k.algotypes, frozen: k.frozen,
          })), "seeded damage");
          e.advance(512);
          const end = e.read();
          check(rows(keys(end)) === rows(keys(seeded)), "lost damaged tuple");
          if (frozenKind === "immovable") {
            for (let n=0; n<512; ++n) k.step(1/60);
            check(k.isComplete() && end.complete && end.metrics[0] < 1, "blocked completion");
            check(Array.from(k.values).every((v,i) => v === end.values[i]), "blocked segments");
          }
          e.destroy();
        }
      }
      return "ok";
    }, rule);
    expect(result).toBe("ok");
  });
}
// AUTOMETTA-CONTRACT-END
