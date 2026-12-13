import { test, expect, type Page } from "@playwright/test";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/183-builtin-presets-deep-link.md
const contract = process.env.PRESET_183 === "1" ? test : test.skip;
const KEY = "el:saved-presets:v1";
const MITOSIS = { Du: "0.2097", Dv: "0.105", F: "0.0367", k: "0.0649" };
const GRAY_SCOTT_OPENING = { F: "0.018", k: "0.0487" };
const LIVING_LABYRINTH = { mu: "0.24", sigma: "0.028", radius: "14" };
const LORENZ_CLASSIC = { sigma: "10", rho: "28", beta: "2.6667", stepsPerFrame: "8", fade: "0.985", cycleSpeed: "0.05" };
const LORENZ_OPENING = { cycleSpeed: "0.08" };
const RESULT_STORES = /^el:(saved-presets|values|bounds|resolution|render|custom-obstacle)/;
const STATUS = /^Built-in preset: Mitosis\. Changes stay in this session until you save a copy\.$/;
const SAVED = {
  id: "mitosis",
  name: "Mine 183",
  snapshot: {
    slug: "gray-scott",
    params: { Du: 0.2097, Dv: 0.105, F: 0.05, k: 0.061, stencil: "nine-point", dt: 1, stepsPerFrame: 2 },
    colourOptions: { preset: "viridis", invert: false, gamma: 1, contrast: 1, steps: 0, paletteCycleReverse: false },
    displayOptions: { dotSize: 1, trailFade: 0, bloom: 0 },
    resolution: "balanced",
    stepsPerFrame: 1,
    autoCycle: false,
  },
};

async function open(page: Page, hash: string) {
  await page.goto("about:blank");
  await page.goto(`/${hash}`);
}
async function simOpens(page: Page) {
  await expect(page.locator(".sim-view__canvas")).toHaveAttribute("data-renderer", /webgl2|canvas2d/);
  await expect(page.getByRole("heading", { name: "Preset unavailable" })).toHaveCount(0);
  await expect(page).not.toHaveTitle(/Preset unavailable/);
}
async function expectParams(page: Page, params: Record<string, string>) {
  for (const [key, value] of Object.entries(params)) {
    await expect(page.locator(`[data-param-key="${key}"]`), key).toHaveValue(value);
  }
}
async function allParams(page: Page): Promise<Record<string, string>> {
  const values = await page.locator("[data-param-key]").evaluateAll((nodes) =>
    nodes.map((node) => {
      const input = node as HTMLInputElement;
      return [input.dataset.paramKey ?? "", input.type === "checkbox" ? String(input.checked) : input.value];
    }),
  );
  expect(values.length, "the parameters panel lists controls").toBeGreaterThan(2);
  return Object.fromEntries(values);
}
async function chooseKernelPreset(page: Page, id: string) {
  const select = page.locator(`select:has(option[value="${id}"])`);
  await expect(select).toHaveCount(1);
  await select.evaluate((element, value) => {
    const node = element as HTMLSelectElement;
    node.value = value;
    node.dispatchEvent(new Event("change", { bubbles: true }));
  }, id);
}
async function gridQuality(page: Page): Promise<string> {
  const select = page.locator('select:has(option[value="ultra"])');
  await expect(select).toHaveCount(1);
  return select.inputValue();
}
async function storedKeys(page: Page): Promise<string[]> {
  return page.evaluate(() => Array.from({ length: window.localStorage.length }, (_, i) => window.localStorage.key(i) ?? ""));
}
async function unavailable(page: Page, hash: string) {
  await open(page, hash);
  await expect(page.getByRole("heading", { name: "Preset unavailable" })).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("This preset is missing or does not match this route.");
  await expect(page.getByRole("link", { name: "Presets", exact: true })).toHaveAttribute("href", "#/presets");
  await expect(page.locator(".sim-view__canvas")).toHaveCount(0);
  await expect(page).toHaveTitle(/Preset unavailable/);
}

contract("183 a built-in id opens that preset, the same as choosing it from the Kernel preset select", async ({ page }) => {
  await open(page, "#/gray-scott?preset=mitosis");
  await simOpens(page);
  await expectParams(page, MITOSIS);
  await expect(page.locator(".preset-tools__status")).toHaveText(STATUS);
  await expect(page.getByRole("button", { name: "Update preset", exact: true })).toHaveCount(0);
  const linked = await allParams(page);
  const linkedGrid = await gridQuality(page);

  await open(page, "#/gray-scott");
  await simOpens(page);
  await expectParams(page, GRAY_SCOTT_OPENING);
  expect(await gridQuality(page), "the link opens at the grid a plain visit opens at").toBe(linkedGrid);
  await chooseKernelPreset(page, "mitosis");
  await expectParams(page, MITOSIS);
  expect(await allParams(page)).toEqual(linked);
});

contract("183 a key the preset leaves out takes the schema default, as the Kernel preset select gives it", async ({ page }) => {
  await open(page, "#/lorenz-attractor");
  await simOpens(page);
  await expectParams(page, LORENZ_OPENING);
  await chooseKernelPreset(page, "classic");
  await expectParams(page, LORENZ_CLASSIC);
  const chosen = await allParams(page);

  await open(page, "#/lorenz-attractor?preset=classic");
  await simOpens(page);
  await expectParams(page, LORENZ_CLASSIC);
  await expect(page.locator(".preset-tools__status")).toContainText("Built-in preset: Classic butterfly.");
  expect(await allParams(page)).toEqual(chosen);
});

contract("183 on the CPU path the link keeps the CPU fallback grid of a plain visit", async ({ page }) => {
  await open(page, "?simulationRenderer=cpu#/gray-scott");
  await simOpens(page);
  const plain = await gridQuality(page);
  expect(plain).toBe("high");
  await open(page, "?simulationRenderer=cpu#/gray-scott?preset=mitosis");
  await simOpens(page);
  await expectParams(page, MITOSIS);
  expect(await gridQuality(page)).toBe(plain);
});

contract("183 a built-in id works for another sim and saves nothing but interface preferences", async ({ page }) => {
  await open(page, "#/lenia?preset=living-labyrinth");
  await simOpens(page);
  await expectParams(page, LIVING_LABYRINTH);
  await expect(page.locator(".preset-tools__status")).toContainText("Built-in preset: Living labyrinth.");

  await open(page, "#/gray-scott?preset=mitosis");
  await simOpens(page);
  await expectParams(page, MITOSIS);
  const keys = await storedKeys(page);
  expect(keys.filter((key) => RESULT_STORES.test(key)), `stored keys: ${keys.join(", ")}`).toEqual([]);

  await open(page, "#/gray-scott");
  await simOpens(page);
  await expectParams(page, GRAY_SCOTT_OPENING);
});

contract("183 an unknown id, another sim's id and a variant route still show Preset unavailable", async ({ page }) => {
  await unavailable(page, "#/gray-scott?preset=no-such-preset-183");
  await unavailable(page, "#/lenia?preset=mitosis");
  await unavailable(page, "#/gray-scott?preset=Mitosis");
  await unavailable(page, "#/lorenz-attractor/rossler?preset=classic");
});

contract("183 a saved preset with the same id still wins over the built-in one", async ({ page }) => {
  await open(page, "#/");
  await page.evaluate(([key, entry]) => {
    window.localStorage.setItem(key, JSON.stringify({ format: "emergence-presets", version: 1, presets: [entry] }));
  }, [KEY, SAVED] as const);
  await open(page, "#/gray-scott?preset=mitosis");
  await simOpens(page);
  await expectParams(page, { F: "0.05", k: "0.061", stepsPerFrame: "2" });
  await expect(page.locator(".preset-tools__status")).toContainText("Personal preset: Mine 183.");
  await expect(page.locator(".preset-tools__status")).not.toContainText("Built-in preset");
});
// AUTOMETTA-CONTRACT-END
