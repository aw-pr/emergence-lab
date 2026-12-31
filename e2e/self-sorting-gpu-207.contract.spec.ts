import { test, expect } from "@playwright/test";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/207-self-sorting-gpu-default.md
const run = process.env.SORTING_207 === "1" ? test : test.skip;
const route = "#/self-sorting-cells";
for (const scenario of ["plain", "gpu", "cpu", "noFloat", "failedShader", "tablet", "phone", "insertion"]) {
  run("self-sorting opening " + scenario, async ({ browser }) => {
    const mobile = scenario === "tablet" || scenario === "phone";
    const width = scenario === "phone" ? 393 : 1366;
    const page = await browser.newPage(mobile ? {
      viewport: { width, height: 840 }, screen: { width, height: 1024 },
      hasTouch: true, isMobile: true, deviceScaleFactor: 2,
    } : { viewport: { width: 1440, height: 900 }, screen: { width: 1920, height: 1200 }, deviceScaleFactor: 1 });
    try {
      await page.addInitScript(fault => {
        const gl = WebGL2RenderingContext.prototype;
        const get = gl.getExtension, compile = gl.shaderSource;
        if (fault === "noFloat") gl.getExtension = function (name: string) {
          if (name !== "EXT_color_buffer_float") return get.call(this, name);
          document.documentElement.dataset.sortFault = fault;
          return null;
        } as typeof get;
        if (fault === "failedShader") gl.shaderSource = function (shader, source) {
          if (source.includes("insertRule") && source.includes("selection")) {
            document.documentElement.dataset.sortFault = fault;
            source += "\ninvalid glsl;";
          }
          return compile.call(this, shader, source);
        };
      }, scenario);
      const query = scenario === "gpu" || scenario === "cpu" ? "?simulationRenderer=" + scenario : "";
      await page.goto("/" + query + route + (scenario === "insertion" ? "?preset=insertion-sort" : ""));
      const canvas = page.locator(".sim-view__canvas");
      await expect(canvas).toBeVisible();
      const iteration = () => page.locator(".controls__iteration").evaluate(el => Number(el.textContent?.replace(/\D/g, "")));
      await expect.poll(iteration, { timeout: 8000 }).toBeGreaterThan(5);
      const direct = ["plain", "gpu", "insertion"].includes(scenario);
      if (scenario === "noFloat" || scenario === "failedShader")
        await expect(page.locator("html")).toHaveAttribute("data-sort-fault", scenario, { timeout: 2000 });
      const backend = await canvas.getAttribute("data-simulation-renderer");
      expect(backend === "gpu-self-sorting", scenario + " GPU stepping").toBe(direct);
      const size = page.locator('input[data-param-key="cellSize"]');
      await expect(size).toHaveValue(scenario === "insertion" ? "13" : direct ? "1" : "3");
      if (!mobile) await expect(canvas).toHaveAttribute("data-render-size",
        scenario === "insertion" ? /^11\dx6\d$/ : direct ? /^83\dx49\d$/ : /^480x28\d$/);
      if (scenario === "plain") {
        const before = await canvas.screenshot();
        await expect.poll(async () => (await canvas.screenshot()).equals(before)).toBe(false);
        await size.evaluate((el: HTMLInputElement) => {
          el.value = "6";
          el.dispatchEvent(new Event("input", { bubbles: true }));
          el.dispatchEvent(new Event("change", { bubbles: true }));
        });
        await expect(canvas).toHaveAttribute("data-render-size", /^240x14\d$/);
        await page.reload();
        await expect(size).toHaveValue("6");
        await expect(canvas).toHaveAttribute("data-render-size", /^240x14\d$/);
        await expect(canvas).toHaveAttribute("data-simulation-renderer", "gpu-self-sorting");
      }
    } finally { await page.close(); }
  });
}
// AUTOMETTA-CONTRACT-END
