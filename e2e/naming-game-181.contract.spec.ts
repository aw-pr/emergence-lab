import { test, expect, type Page, type Locator } from "@playwright/test";
import { readFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/181-naming-game-exhibit.md
const contract = process.env.NAMING_GAME === "181" ? test : test.skip;
const LOOK = "state/uat/181-naming-game-exhibit/look";
const KERNEL = "/src/sims/naming-game/kernel.ts";
const read = (p: string) => readFileSync(p, "utf8");
const folderIds = () => readdirSync("tools/naming-game/recordings").filter((f) => f.endsWith(".json")).sort()
  .map((f) => JSON.parse(read(join("tools/naming-game/recordings", f)))).filter((r) => r.status === "complete").map((r) => ({ id: r.id as string, synthetic: r.synthetic as boolean }));
const diff = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
type Shot = { metrics: number[]; complete: boolean | null; blocks: { c: number[]; uniform: boolean; ring: boolean }[] };

// The synthetic recording (tools/naming-game/recordings/synthetic-example-8.json, pinned by card 176) read by hand:
// 8 agents, 4 interactions a round, pool K F Q T. With roundsPerSecond 1 and step(1/16), s steps put the replay at
// s/16 rounds. Round 0: 0-7 T,K | 1-4 F,F | 3-6 F,T | 5-2 F,Q. Round 1: ... 4-5 F,F last; agents 0 and 7 on T.
const EXPECT: Record<string, { steps: number; view: string; metrics: [number, number]; lit: number[]; groups: number[][] }> = {
  s1: { steps: 1, view: "name", metrics: [0.125, 2], lit: [0, 7], groups: [[0], [7], [1, 2, 3, 4, 5, 6]] },
  s14: { steps: 14, view: "name", metrics: [0.5, 4], lit: [5, 2], groups: [[1, 3, 4, 5], [0, 6], [7], [2]] },
  s30: { steps: 30, view: "name", metrics: [0.75, 2], lit: [4, 5], groups: [[1, 2, 3, 4, 5, 6], [0, 7]] },
  s94: { steps: 94, view: "name", metrics: [1, 1], lit: [4, 0], groups: [[0, 1, 2, 3, 4, 5, 6, 7]] },
  f14: { steps: 14, view: "family", metrics: [0.5, 4], lit: [5, 2], groups: [[0, 1, 2, 3], [4, 5, 6, 7]] },
  s223: { steps: 223, view: "name", metrics: [1, 1], lit: [], groups: [[0, 1, 2, 3, 4, 5, 6, 7]] },
  s224: { steps: 224, view: "name", metrics: [1, 1], lit: [], groups: [[0, 1, 2, 3, 4, 5, 6, 7]] },
};

async function decode(page: Page, canvas: Locator) {
  const b64 = (await canvas.screenshot()).toString("base64");
  return page.evaluate(async (src) => {
    const image = new Image(); image.src = `data:image/png;base64,${src}`; await image.decode();
    const c = document.createElement("canvas"); c.width = image.width; c.height = image.height;
    const ctx = c.getContext("2d")!; ctx.drawImage(image, 0, 0);
    return Array.from(ctx.getImageData(0, 0, c.width, c.height).data);
  }, b64);
}
const changed = (a: number[], b: number[]) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; return n / (a.length / 4); };
const colours = (a: number[]) => { const s = new Set<number>(); for (let i = 0; i < a.length; i += 4) s.add((a[i] << 16) | (a[i + 1] << 8) | a[i + 2]); return s.size; };

contract("181 registration, essay, About, thumbnail and generated replays are in place", async () => {
  expect(read("src/app/registry.ts")).toMatch(/slug:\s*"naming-game"[\s\S]{0,900}import\("\.\.\/sims\/naming-game\/kernel\.ts"\)/);
  expect(read("e2e/smoke.spec.ts").match(/const ALL_SLUGS = \[([\s\S]*?)\];/)?.[1]).toContain('"naming-game"');
  expect(Object.keys(JSON.parse(read("docs/audits/2026-09-12-param-groups-before.json")))).toContain("naming-game");
  expect(read("src/app/renderModes.ts").match(/const GRID_SLUGS = new Set\(\[([\s\S]*?)\]\)/)?.[1]).toContain('"naming-game"');
  const about = read("src/app/about.ts"), at = about.indexOf('"naming-game": {');
  expect(at).toBeGreaterThan(0);
  const entry = about.slice(at, about.indexOf("\n  },", at));
  expect(entry).toMatch(/synthetic/i);
  expect(entry).toMatch(/Baronchelli/);
  const essay = read("essays/naming-game.md");
  expect(essay).toMatch(/^---\ntitle: .+\nfamily: .+\nslug: naming-game\nsubtitle: .+\n---\n/);
  expect(essay).toContain("2410.08948");
  for (const text of [essay, entry]) expect(text).not.toMatch(/[\u2013\u2014]/);
  expect(read("src/sims/naming-game/kernel.ts")).not.toMatch(/from\s+["'][^"']*\/app\//);
  const png = readFileSync("public/thumbnails/naming-game.png");
  expect([png.toString("latin1", 1, 4), png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(["PNG", 640, 400]);
  expect(spawnSync(process.execPath, ["scripts/build-naming-game-recordings.mjs", "--check"]).status).toBe(0);
});

contract("181 the kernel replays the synthetic recording exactly", async ({ page }) => {
  await page.goto("/");
  const ids = folderIds();
  const out = await page.evaluate(async ({ kernel, plan }) => {
    const mod = await import(/* @vite-ignore */ kernel);
    const [className, K] = Object.entries(mod).find(([, v]) => typeof v === "function") as [string, any];
    const W = 160, H = 100, blocks = mod.agentBlocks(W, H, 8), k = new K(), m = new Float32Array(4), shots: Record<string, unknown> = {};
    const shoot = (steps: number, view: string) => {
      k.init(W, H, { recording: "synthetic-example-8", colourBy: view, roundsPerSecond: 1 });
      for (let i = 0; i < steps; i++) k.step(1 / 16);
      m.fill(0); k.readMetrics(m);
      const st = k.readState(), cell = (x: number, y: number) => Array.from(st.slice((y * W + x) * 3, (y * W + x) * 3 + 3)) as number[];
      return { metrics: [m[0], m[1]], complete: k.isComplete ? k.isComplete() : null, blocks: blocks.map((b: any) => {
        const c = cell(b.x + (b.w >> 1), b.y + (b.h >> 1)); let uniform = true, ring = true;
        for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
          const d = Math.max(...cell(x, y).map((q, i) => Math.abs(q - c[i])));
          if (d > 0) uniform = false;
          if ((x === b.x || y === b.y || x === b.x + b.w - 1 || y === b.y + b.h - 1) && d < 0.2) ring = false;
        }
        return { c, uniform, ring };
      }) };
    };
    for (const [tag, [steps, view]] of Object.entries(plan)) shots[tag] = shoot(steps as number, view as string);
    shots.again = shoot(1, "name");
    return { className, selfTest: mod.selfTest(), name: k.name, channelCount: k.channelCount, channelRanges: k.channelRanges, schema: k.paramSchema, metricSchema: k.metricSchema, blocks, shots, len: k.readState().length };
  }, { kernel: KERNEL, plan: Object.fromEntries(Object.entries(EXPECT).map(([t, e]) => [t, [e.steps, e.view]])) });

  expect(out.className).toMatch(/Kernel$/);
  expect([out.selfTest, out.name, out.channelCount, out.len]).toEqual([true, "Naming Game", 3, 160 * 100 * 3]);
  expect(out.channelRanges).toEqual([[0, 1], [0, 1], [0, 1]]);
  const param = (key: string) => out.schema.find((p: any) => p.key === key);
  expect(param("recording")).toMatchObject({ type: "enum", default: "mixed-four-24", options: ids.map((r) => r.id) });
  expect(ids.find((r) => r.id === "mixed-four-24")?.synthetic).toBe(false);
  expect(param("colourBy")).toMatchObject({ type: "enum", default: "name", options: ["name", "family"] });
  expect(param("roundsPerSecond")).toMatchObject({ type: "number", default: 1, min: 0.25, max: 8 });
  expect(out.metricSchema.map((d: any) => [d.key, !!d.featured])).toEqual([["leadingShare", true], ["distinctNames", false]]);
  expect(out.metricSchema[0].range).toEqual([0, 1]);

  const blocks = out.blocks as { x: number; y: number; w: number; h: number }[];
  expect(blocks.length).toBe(8);
  let area = 0;
  blocks.forEach((b, i) => {
    expect(Number.isInteger(b.x) && Number.isInteger(b.y) && b.w >= 5 && b.h >= 5 && b.x >= 0 && b.y >= 0 && b.x + b.w <= 160 && b.y + b.h <= 100).toBe(true);
    area += b.w * b.h;
    blocks.slice(i + 1).forEach((o) => expect(b.x + b.w < o.x || o.x + o.w < b.x || b.y + b.h < o.y || o.y + o.h < b.y, `gutter ${i}`).toBe(true));
  });
  expect(area).toBeGreaterThanOrEqual(0.4 * 160 * 100);

  const shots = out.shots as Record<string, Shot>;
  for (const [tag, e] of Object.entries(EXPECT)) {
    const s = shots[tag];
    expect(s.metrics[0], tag).toBeCloseTo(e.metrics[0], 6);
    expect(s.metrics[1], tag).toBeCloseTo(e.metrics[1], 6);
    s.blocks.forEach((b, i) => { expect(b.ring, `${tag} agent ${i} lit`).toBe(e.lit.includes(i)); if (!e.lit.includes(i)) expect(b.uniform, `${tag} agent ${i} uniform`).toBe(true); });
    const rep = e.groups.map((g) => s.blocks[g[0]].c);
    e.groups.forEach((g) => g.forEach((i) => expect(diff(s.blocks[i].c, s.blocks[g[0]].c), `${tag} agent ${i}`).toBeLessThan(1e-6)));
    rep.forEach((a, i) => rep.slice(i + 1).forEach((b) => expect(diff(a, b), `${tag} colours distinct`).toBeGreaterThanOrEqual(0.2)));
  }
  expect(diff(shots.s30.blocks[1].c, shots.s14.blocks[1].c), "a name keeps its colour").toBeLessThan(1e-6);
  expect(diff(shots.s94.blocks[0].c, shots.s14.blocks[1].c), "everyone on F").toBeLessThan(1e-6);
  for (const g of [1, 4, 6]) expect(diff(shots.s1.blocks[1].c, shots.s14.blocks[g].c), "no name yet is its own colour").toBeGreaterThanOrEqual(0.2);
  expect(Math.max(...shots.f14.blocks.map((b, i) => diff(b.c, shots.s14.blocks[i].c))), "family view differs").toBeGreaterThanOrEqual(0.2);
  expect([shots.s223.complete, shots.s224.complete]).toEqual([false, true]);
  expect(shots.again).toEqual(shots.s1);
});

contract("181 the app replays, presets follow the recordings, the family view differs; look pack written", async ({ page }) => {
  mkdirSync(LOOK, { recursive: true });
  await page.goto("/#/naming-game");
  const canvas = page.locator(".sim-view__canvas");
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute("data-renderer", /webgl2|canvas2d/);
  const presets = await page.evaluate(async () => (await import(/* @vite-ignore */ "/src/app/presets.ts")).presetsFor("naming-game"));
  const ids = folderIds();
  expect(presets.map((p: any) => [p.id, p.params])).toEqual(ids.map((r) => [r.id, { recording: r.id }]));
  presets.forEach((p: any, i: number) => expect(/synthetic/i.test(p.label), p.id).toBe(ids[i].synthetic));
  const iteration = () => page.evaluate(() => Number((document.querySelector(".controls__iteration")?.textContent ?? "0").replace(/[^0-9]/g, "")) || 0);
  // Controls are driven by value and a change event, so they work while hidden and the panel stays shut.
  const choose = (select: Locator, value: string) => select.evaluate((el: HTMLSelectElement, v: string) => { el.value = v; el.dispatchEvent(new Event("change")); }, value);
  const colourBy = page.locator('select[data-param-key="colourBy"]');
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${LOOK}/00-page.png` });
  // Only the canvas paints from here: the About popover and any chart stay out of the pixel checks.
  await page.addStyleTag({ content: "body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }" });
  const a = await decode(page, canvas), i1 = await iteration();
  await canvas.screenshot({ path: `${LOOK}/01-default-2s.png` });
  await page.waitForTimeout(3000);
  const b = await decode(page, canvas);
  await canvas.screenshot({ path: `${LOOK}/02-default-5s.png` });
  expect(await iteration()).toBeGreaterThan(i1);
  expect(colours(a)).toBeGreaterThanOrEqual(3);
  expect(changed(a, b), "the replay moves").toBeGreaterThanOrEqual(0.001);
  await page.waitForTimeout(15000);
  await canvas.screenshot({ path: `${LOOK}/03-default-20s.png` });
  await choose(colourBy, "family");
  await expect(colourBy).toHaveValue("family");
  await page.waitForTimeout(3000);
  const fam = await decode(page, canvas);
  await canvas.screenshot({ path: `${LOOK}/04-family-view.png` });
  await choose(colourBy, "name");
  await expect(colourBy).toHaveValue("name");
  await page.waitForTimeout(3000);
  expect(changed(fam, await decode(page, canvas)), "family view differs from name view").toBeGreaterThanOrEqual(0.01);
  let prev = await decode(page, canvas);
  for (const [n, id] of [["05", "mixed-four-committed-32"], ["06", "qwen3-4b-24"], ["07", "synthetic-example-8"]]) {
    await choose(page.getByLabel("Kernel preset"), id);
    await expect(page.locator('[data-param-key="recording"]')).toHaveValue(id);
    await page.waitForTimeout(8000);
    await canvas.screenshot({ path: `${LOOK}/${n}-${id}-8s.png` });
    const now = await decode(page, canvas);
    expect(changed(prev, now), `${id} replaces the previous recording`).toBeGreaterThanOrEqual(0.01);
    prev = now;
  }
  for (const f of ["00-page", "01-default-2s", "02-default-5s", "03-default-20s", "04-family-view"]) expect(existsSync(`${LOOK}/${f}.png`)).toBe(true);
});
// AUTOMETTA-CONTRACT-END
