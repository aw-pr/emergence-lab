import { test, expect, type Browser, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/211-hybrid-edge.md
const contract = process.env.HYBRID_211 === "1" ? test : test.skip;

const SLUG = "logistic-mandelbrot";
const DESKTOP: BrowserContextOptions = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const TABLET: BrowserContextOptions = { viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

// Poses of docs/plans/2026-12-18-hybrid-levers.md: double-click reset, then
// pointer-centred wheel notches (deltaY -100) at a CSS-pixel anchor.
const POSES = {
  opening: { anchor: null, steps: 0 },
  cusp6x: { anchor: { x: 540, y: 455 }, steps: 12 },
  cusp11x: { anchor: { x: 540, y: 455 }, steps: 16 },
  fork14x: { anchor: { x: 759, y: 512 }, steps: 20 },
  bulb6x: { anchor: { x: 839, y: 357 }, steps: 12 },
} as const;
type PoseId = keyof typeof POSES;

// Cloud frames at dbaa46baa, sha256 of the decoded RGBA canvas screenshot.
const CLOUD_SHA: Record<PoseId, string> = {
  opening: "010e42edb5c9ce317d535bb7bfe3d7e77771f70c40805330873c1c7d0412d1db",
  cusp6x: "9afb684f756713d947aafde71e585020952db08132f325719be99934390e1de6",
  cusp11x: "eae7c85a7ee7d78082ca761e2196f2ecf17f093374c728c8afe2af13d606a27d",
  fork14x: "5e786cfb1231788aa5670b3761838ec9b9295f61efa70210f7f8d28242ceb64a",
  bulb6x: "100fb36e85a1e9c23759a57cdf3b9f387c595a6f68bd090ecfb1ede5d07750a3",
};

// Edge rectangles in device pixels [x, y, w, h], judged on the flat diagnostic
// (?surfaceDiagnostic=flat), with the roughness ceilings for each.
const EDGE_RECTS: [PoseId, string, [number, number, number, number], number][] = [
  ["cusp6x", "zigzag-seams", [650, 600, 700, 360], 1.24],
  ["cusp11x", "11x-view", [200, 300, 1200, 800], 1.16],
  ["fork14x", "upper-edge", [1050, 450, 500, 400], 1.12],
  ["bulb6x", "rim-zigzag", [820, 1000, 300, 300], 1.1],
];
// Flat-diagnostic levels: background and point specks sit below 100; one sheet
// layer about 140, two about 185, three or more above 205.
const LEVELS = [100, 165, 205];
const SPECK_RADIUS = 1;
const SMOOTH_RADIUS = 4;

// Base flat diagnostic at dbaa46baa over the first two edge rectangles: 32 px block mean RGB, hex.
const BASE_FLAT_BLOCKS: Partial<Record<PoseId, string>> = {
  cusp6x:
    "010103010103040407020205040407161a20688997789eae7395a422292f0a090c0a080c1f242abde7f64b5f6b3339467ca3b4789fb07aa1b29ac9dc96bac80101030202050504080403060a0a0f6687958cb9cb96c6d986aebf3541490b090d15151b779daec3eaf94c636f201f2a8cb6ca98c8dc97c7dbabe0f5b1d7e634454d303d4613151b465c6782acbda4d9eea8def4a9def4a0cee041515b0c090e5c788689b5c7c5ebf9506874110e1569889884aebf94c2d5a2d5e9b4d9e80b0e114c626d6989977ba2b3a6dbf1a8def4a8def4a8def4a9dbee516874262b33779dad8ebbcec9e9f6647b871f202764808f7aa1b29bcce1a3d6eba5d7ea101417698b9a43555d7ca3b3a7ddf2a8def4a8def4a8def4abddf1637e8c43545d779dad8ab7c9bae2f26e85911b171e3a424e8ebccea8def4a8def4a0d2e529353b65869410111369899799c9dd9fd2e6a0d4e9a8def3addff47291a14d606b789dad87b2c4b3dceb8daab86b8a99789eae85afc0a8def4a7dcf2a1d2e5030204485d683f505a7195a58ab7c996c7da9dd0e49acce0a0d0e57999a93c44517ca1b28fbbceb6e4f7a1d2e5779dad779dad799faf9ed0e4a5daf0a1d3e602020487b2c37196a5769dad769dad88b5c796c7db99cadd9bcadf6378895261728dbacd98c8ddb1e3f7a2d2e5779dad779dae779dae87b1c49fd2e7a2d3e60303066586945f7e8b769dad769dad769dad82acbd9ccde1abd9efa2cadc7ca1b37ba1b293c2d6aadcf0a1d1e3779dae779dae779dae7ca3b48ab6c899c8dc0202046383907da5b5769dad769dad769dad80a9ba8fbed18eb5ca96bfd358647750586c59677a95bdd19fc7da708c9e7899ac84aabd89b0c58bb5c996c1d40101034b636e94c3d6769dad769dad769dae95c5d896c7da90bdd189b3c62a2d3918131e18131e5a728167849415111a14101915121b1f1f292e343f65808f",
  cusp11x:
    "0e13167095a5779eae769dad769dad769dad769dad769dad769dad769dad769dad769dad769dad769dad5d778259748196c6d994c5d788b3c57ba4b4769dad769dad769dad769dad769dad769dad769dad9ac4d4d7f4ffbbedffb6eafd8bb8cb96c7da8fbed0769dad769dad7fa8b936474f769dad769dad769dad769dad769dad769dad769dad769dad769dad769dad769dad769dad7ea7b89ac3d47aa2b396c7da96c7da94c5d87ea7b8769dad769dad769dae769dad769dad769dad769dad94bcccd1f3ffbfeeffb5eafe96c7da96c7da93c3d679a0b18ab7c996c7da4f6974769dad769dad769dad769dad769dad769dad769dad769dad769dad769dad79a1b184afc099cbdea6d2e37ba3b395c5d896c7da96c7da8ab6c8769dad769dad769dad769dad769dad769dad769dad9ec5d5d4f4ffc3efffb6ebfe93c1d496c7db9dcfe493c3d696c7da96c7da5e7d8b769dad769dad769dad769dad769dad769dad769dad7da6b789b6c892c1d497c8dba4d8eca8def4aedef29eccdea2d6eb96c7da96c7da8fbdcf769dad769dad769dad769dad769dad769dad7ca5b6a5d0e1d1f3ffc1efffb9edff9dc5d697c8dca5daef96c7db96c7da96c7da577480769dad7aa2b37ca5b5769dad769dad7ba4b48fbdd096c7da96c7da96c7da9ed1e5a8def4a8def4a6dbf0a8d2e3a4d8eda7dbf198cadd92c1d3769dad769dad769dad769dad769dad769dad84afc09fcdded2f3ffc4efffb9e9fba6d5e796c7da96c7da96c7da96c7da96c7da56727f79a0b198c9dd97c8db8ab7c97ba4b495c5d896c7da96c7da96c7da9acce0a8ddf2a8def4a8def4a7dcf2a9d4e4a1d5eaa8def4a2d7ec95c5d8769dad769dad769dad769dad769dad769dad8bb8cb98c8dbd8f5ffbee9faa9def4a0d2e699cbde9dd0e49fd2e7a0d4e9a1d4e91b2429769dad7da6b78ebdcf97c8db98c9dc96c7da96c7da96c7da96c7daa6daefa8def4a8def4a8def4a8def4abd5e59fd2e6a8def4a8def49acce0769dad769dad769dad769dad769dad779eae97c7dba1d3e7daf5ffb3e5f9a9dff5b2e4f8aee3f7a5daefa7ddf2a8def4a8def4010103587581769dad769dad83aebf97c2d497c8db96c7da96c7da9ccee1a9def4a8def4a8def4a8def4a8def4aed8e999cbdfa1d5e9abe1f7a0d3e878a0b0769dad769dad769dad769dad80a9bab1e6fab8ecffdff7ffafe5f9a8def499cbdfa2d5eab0e2f6a5d9eea3d7eca3d7ec0101030f13177197a6769dad87b4c694c4d78dbbcd96c6d996c7daa2d6eba8def4a8def4a8def4a8def4a8def4b0dbec96c7da96c7daaadef1a5d8ec7ca4b5769dad769dad769dad80a9ba99caddade1f4b9ecffe1f7ffb2e5f9a8def48dbacd99cade9dcfe39bcce09fd2e7a5daef01010301010312161b81abbc97c8db96c7da779faf7ca5b591c0d2a6dbf1a8def4a8def4a8def4a8def4a8def4afdcee9ac9dc96c7da9bcde0a7dbef81abbc769dad79a0b089b5c796c7da9ccee2abdff3addff2dbf5ffb8e6f9a8def497c6d9a1d5ea98c9dd96c7da96c7da96c7da0101030101030b0d107ea7b895c5d88ab6c8769dad769dad83aec094c4d79ccce09ccde2a2d5eaa8def4a8def4a5d7eba6d1e296c7da96c7daa4d6ea84aec082abbc97c7d996c7da96c7da9acce0a8def4b1e4f7c1e8f6b8e6f8a9dff58ebbcd81abbc96c7da96c7da96c7da96c7da0101030201040404074e6873648592769cac79a0b1769dad8ab7c996c7da96c7da9ccee29fd1e59acbdf9bcee2a0d4e9acd5e596c7db96c7da98c8dc97c3d494c4d796c7da96c7da96c7da99cadea8def4aae0f6c0e7f6b0e2f6a8def488b4c6769dad8fbed196c7da96c7da96c7da01010301010301010304030503030566879586b1c2779eae90bfd196c7da96c7da96c7da96c7da9dcfe2a4d8ed85aec1829fad91bfd297c8dca4d6eba1d0e398c9dc96c7da96c7da96c7da97c8dba8ddf3abe1f6bce8f9b4e5f8a8def489b5c7769dad7da6b796c6d996c7da96c7da0101030101030101030202043d505886b1c3769cac49616b96c7da96c7da96c7da96c7da96c7da96c7da99cadd9ccee2a1c6d558707e90bdd0a7dbf08cb9cc8ab6c89acbdf96c7da96c7da96c7daa4d9eeace1f7b7e6f8b5e9fca8def489b5c8779dad779dad85b0c296c7da96c7da0101030101030101030202046a8c9a96c8db92c2d52f3d4588b4c698c9dc96c7da96c7da9ccee296c8dba3d7eb96c7db9bc4d4a2d2e694c3d78cbacc84afc1769dad8cb9cc9acbde99cade96c7daa0d3e8ade2f7b5e5f8b6eafea8def489b5c8779dad779dad779eae8bb8ca96c7da01010301010301010306070993c2d496c7da9acbde546f7b769dad7da6b797c8db98c9dca4d8ec9ed2e6a8dcf19bcde1aed5e698c9dda3d6ea89b6c881abbc769dad7aa2b393c3d69dcee196c7da9bcde1aee3f8b4e4f7b3e8fca8def489b5c8779dad779dad779dad789faf8ebcce0101030101030101030303068ebcce98c9db7ea7b77ea7b8769dad769dad769dad8db9cba0d0e2aaddf1b2e1f4a4d6eab6dff19acbdf96c7dba6d9ed82acbd7aa2b3769dad769dad87b4c697c8db97c8dbafe3f7b2e3f7b1e6faa8def48ab6c9769dad779dad779dad779dad779eae0101030101030101030201041f282e232f35101418607f8c769dad769dad769dad7ea8b984afc093c1d492bbcc94c3d5a6d4e893c0d396c5d997c8dc92bfd281a9b9779dae779dad7aa1b298c9dd9dcee1a8daedb1e3f6b0e6faa8def48ab7c9779dad779dad779dad779dad779dad010103010103010103020204303f468dbacc779dac89b5c7769dad769dad7ea8b992c2d495c6d987b3c485b0c27fa9baa2d4e985afc1789eaf7da4b58cb5c76983924f5e6d50606f596c7b6f8c9f8cb3c6a3d3e7b4e3f6bdebfcb6e6f994c1d480a8ba7fa6b87ea5b67da3b57ba2b301010301010301010301010336485093c3d697c8db9ccee1769dad79a0b18ab7c997c8db96c7da96c7da90c0d2769dad95c4d887b1c3779dad779dad789eaf42535e100d15100d15100d15110e163b49558ab7c984afc19ed0e59acbde5a738138444f455764556c7a6480907295a60101030101030101030101030e12167ba3b495c5d89dcee17aa2b386b1c398c9dc96c7da96c7da96c7da96c7da7ba4b491c0d389b4c5769dad769dad769dad3949530a080e0a080e0a080e0b090f16192090bfd27ba3b48fbdd096c7db4357610b090f0b090f0c0a100b090f0b090f01010301010301010301010301010337485180aabb7ca4b480aabb8cbacc96c7da96c7da96c7da96c7da96c7da96c6d996c7db8bb6c8769dad769dad769dad42576108070b08060b08070c09070c0a080d7ca4b5779eae8bb9cb96c7da44596309070d08060b0a080e0b090f0a080e0101030101030101030101030101030506093e535c141a1e7399a992c1d496c7da96c7da96c7da96c7da96c7da96c7da96c7da8cb9cb769dad769dad769dad4a616c09060c08060b08060a0a070d09070c4c636f779dad8ab7c996c7da4559640b070c09060b08060a0b070c0a070c0101030101030101030101030101030201040202040202045a778496c7da96c7da96c7da96c7da96c7da96c7da96c7da96c7da8ebbcd769dad769dad769dad516a7508060a0b070c07050908060909060a222930769dad88b5c796c7da4559630a080a0c090c0907090a070a0a080a01010301010301010301010301010301010302010402020444596396c7da96c7da96c7da96c7da96c7da96c7da96c7da96c7da90bdd0769dad779dad769dad526b770705080806090705080806080806081f272b769dad8bb8ca96c7db465b640807090605070c0b0c0b0a0b080809",
};
const GUARD_SHARE = 0.25;
const GUARD_DELTA = 6;
const GUARD_BLOCK = 32;

// Cost against the base measured on the planning machine (card, Cost).
const BASE_TABLET_FRAME_MS: Record<"opening" | "cusp6x" | "cusp11x", number> = { opening: 4.1, cusp6x: 4.5, cusp11x: 4.3 };
const DESKTOP_FRAME_CEILING_MS = 16.7;
const BASE_BUILD_MS = 14_900;
const frameBound = (base: number) => Math.max(base * 1.25, base + 3);
const buildBound = (base: number) => Math.max(base * 1.5, base + 5000);

async function openSim(browser: Browser, options: BrowserContextOptions, values: Record<string, unknown>, query = "") {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(([slug, stored]) => {
    localStorage.setItem(`el:values:${slug}`, JSON.stringify(stored));
  }, [SLUG, { __format: 2, autoRotate: false, continuousSpin: false, cascadeReveal: false, cycleSpeed: 0, realAxisSweep: false, ...values }] as const);
  const started = Date.now();
  await page.goto(`/${query ? `?${query}` : ""}#/${SLUG}`);
  const canvas = page.locator(".sim-view__canvas");
  await page.waitForFunction(() => {
    const c = document.querySelector<HTMLCanvasElement>(".sim-view__canvas");
    return c?.dataset.simulationRenderer === "gpu-orbit3d" && c?.dataset.orbit3dBuild === "complete" && Number(c?.dataset.orbit3dPoints) > 0;
  }, null, { timeout: 480_000, polling: 250 });
  const buildMs = Date.now() - started;
  expect(await canvas.getAttribute("data-orbit3d-geometry")).toBe(String(values.geometryMode));
  return { context, page, canvas, errors, buildMs };
}

async function settle(page: Page, canvas: Locator) {
  let previous = "";
  for (let i = 0; i < 60; i += 1) {
    await page.waitForTimeout(400);
    const now = await canvas.evaluate((el) => `${el.dataset.orbit3dCameraDistance}|${el.dataset.orbit3dCameraAzimuth}|${el.dataset.orbit3dBoundaryDetailOpacity}`);
    if (now === previous) break;
    previous = now;
  }
  await page.waitForTimeout(1500);
}

async function goTo(page: Page, canvas: Locator, id: PoseId) {
  const pose = POSES[id];
  await canvas.evaluate((el) => {
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, clientX: r.left + 700, clientY: r.top + 450 }));
  });
  await settle(page, canvas);
  if (pose.anchor && pose.steps > 0) {
    await canvas.evaluate((el, { x, y, steps }) => {
      const r = el.getBoundingClientRect();
      for (let i = 0; i < steps; i += 1) {
        el.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, clientX: r.left + x, clientY: r.top + y, deltaY: -100 }));
      }
    }, { ...pose.anchor, steps: pose.steps });
    await settle(page, canvas);
  }
}

async function captureAll(browser: Browser, geometryMode: string, query: string, ids: PoseId[], lookDir: string) {
  const session = await openSim(browser, DESKTOP, { geometryMode }, query);
  const frames = {} as Record<PoseId, DecodedImage>;
  for (const id of ids) {
    await goTo(session.page, session.canvas, id);
    frames[id] = decodePng(await session.canvas.screenshot({ path: join(lookDir, `${id}.png`) }));
    expect(frames[id].width).toBe(2880);
    expect(frames[id].height).toBe(1800);
  }
  expect(session.errors).toEqual([]);
  await session.context.close();
  return { frames, buildMs: session.buildMs };
}

function meanRgb(image: DecodedImage, [x0, y0, w, h]: [number, number, number, number]) {
  const sum = [0, 0, 0];
  for (let y = y0; y < y0 + h; y += 1) {
    for (let x = x0; x < x0 + w; x += 1) {
      const i = (y * image.width + x) * 4;
      sum[0] += image.rgba[i]; sum[1] += image.rgba[i + 1]; sum[2] += image.rgba[i + 2];
    }
  }
  return sum.map((v) => v / (w * h));
}
function blockHex(image: DecodedImage, [x0, y0, w, h]: [number, number, number, number], size: number) {
  let out = "";
  for (let y = y0; y + size <= y0 + h; y += size) {
    for (let x = x0; x + size <= x0 + w; x += size) {
      const rgb = meanRgb(image, [x, y, size, size]);
      out += rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
    }
  }
  return out;
}
function changedShare(base: string, now: string) {
  expect(now.length).toBe(base.length);
  expect(base.length).toBeGreaterThan(0);
  let changed = 0;
  for (let k = 0; k < base.length; k += 6) {
    let delta = 0;
    for (let c = 0; c < 3; c += 1) {
      delta = Math.max(delta, Math.abs(parseInt(base.slice(k + 2 * c, k + 2 * c + 2), 16) - parseInt(now.slice(k + 2 * c, k + 2 * c + 2), 16)));
    }
    if (delta > GUARD_DELTA) changed += 1;
  }
  return changed / (base.length / 6);
}

function lumaPlane(image: DecodedImage, [x0, y0, w, h]: [number, number, number, number]) {
  const plane = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = ((y0 + y) * image.width + x0 + x) * 4;
      plane[y * w + x] = 0.2126 * image.rgba[i] + 0.7152 * image.rgba[i + 1] + 0.0722 * image.rgba[i + 2];
    }
  }
  return plane;
}
function perimeter(mask: Uint8Array, w: number, h: number) {
  let edges = 0;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const v = mask[y * w + x];
      if (x + 1 < w && mask[y * w + x + 1] !== v) edges += 1;
      if (y + 1 < h && mask[(y + 1) * w + x] !== v) edges += 1;
    }
  }
  return edges;
}
function morph(mask: Uint8Array, w: number, h: number, r: number, erode: boolean) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let v = erode ? 1 : 0;
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          const m = mask[Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, x + dx))];
          if (erode && !m) v = 0;
          if (!erode && m) v = 1;
        }
      }
      out[y * w + x] = v;
    }
  }
  return out;
}
function boxMajority(mask: Uint8Array, w: number, h: number, r: number) {
  const integral = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      integral[(y + 1) * (w + 1) + x + 1] = mask[y * w + x] + integral[y * (w + 1) + x + 1] + integral[(y + 1) * (w + 1) + x] - integral[y * (w + 1) + x];
    }
  }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const a = Math.max(0, x - r), b = Math.max(0, y - r), c = Math.min(w, x + r + 1), d = Math.min(h, y + r + 1);
      const sum = integral[d * (w + 1) + c] - integral[b * (w + 1) + c] - integral[d * (w + 1) + a] + integral[b * (w + 1) + a];
      out[y * w + x] = sum / ((c - a) * (d - b)) > 0.5 ? 1 : 0;
    }
  }
  return out;
}
// Outline length of each level set (point specks removed) over its length after
// a box-majority smoothing: 1 for smooth outlines, higher where teeth add length.
function roughness(image: DecodedImage, rect: [number, number, number, number]) {
  const [, , w, h] = rect;
  const plane = lumaPlane(image, rect);
  let raw = 0;
  let smooth = 0;
  for (const level of LEVELS) {
    const mask = new Uint8Array(w * h);
    for (let k = 0; k < w * h; k += 1) mask[k] = plane[k] > level ? 1 : 0;
    const clean = morph(morph(mask, w, h, SPECK_RADIUS, true), w, h, SPECK_RADIUS, false);
    raw += perimeter(clean, w, h);
    smooth += perimeter(boxMajority(clean, w, h, SMOOTH_RADIUS), w, h);
  }
  expect(smooth).toBeGreaterThan(500);
  return raw / smooth;
}

const sha = (image: DecodedImage) => createHash("sha256").update(image.rgba).digest("hex");

const ALL: PoseId[] = ["opening", "cusp6x", "cusp11x", "fork14x", "bulb6x"];
// A failed case restarts the worker; frames captured earlier in this run are
// kept under the run's output directory, which Playwright empties per run.
// The PNGs there (test-results/hybrid-211-frames/{cloud,hybrid,flat}/<pose>.png)
// are the look pack.
async function armFrames(browser: Browser, tag: string, geometryMode: string, query: string) {
  const dir = join(test.info().project.outputDir, "hybrid-211-frames", tag);
  const files = ALL.map((id) => join(dir, `${id}.rgba`));
  if (!files.every((file) => existsSync(file))) {
    mkdirSync(dir, { recursive: true });
    const { frames } = await captureAll(browser, geometryMode, query, ALL, dir);
    ALL.forEach((id, k) => {
      const header = Buffer.alloc(8);
      header.writeUInt32BE(frames[id].width, 0);
      header.writeUInt32BE(frames[id].height, 4);
      writeFileSync(files[k], Buffer.concat([header, Buffer.from(frames[id].rgba)]));
    });
  }
  const read = (file: string): DecodedImage => {
    const bytes = readFileSync(file);
    return { width: bytes.readUInt32BE(0), height: bytes.readUInt32BE(4), rgba: new Uint8Array(bytes.subarray(8)) };
  };
  return { frames: Object.fromEntries(ALL.map((id, k) => [id, read(files[k])])) as Record<PoseId, DecodedImage> };
}
const cloudFrames = (browser: Browser) => armFrames(browser, "cloud", "cloud", "");
const hybridFrames = (browser: Browser) => armFrames(browser, "hybrid", "hybrid", "");
const flatFrames = (browser: Browser) => armFrames(browser, "flat", "hybrid", "surfaceDiagnostic=flat");

test.describe("211 hybrid edge", () => {
  contract("cloud mode is unchanged pixel for pixel at all five poses", async ({ browser }) => {
    const { frames } = await cloudFrames(browser);
    const now = Object.fromEntries(ALL.map((id) => [id, sha(frames[id])]));
    console.log(JSON.stringify({ case: "cloud-unchanged", now }));
    expect(now).toEqual(CLOUD_SHA);
  });

  contract("sheet outlines in the flat diagnostic are smooth at the cusp end 6x and 11x, the fork and the bulb rim", async ({ browser }) => {
    const flat = (await flatFrames(browser)).frames;
    const rows = EDGE_RECTS.map(([pose, name, rect, ceiling]) => ({ pose, name, ceiling, roughness: roughness(flat[pose], rect) }));
    console.log(JSON.stringify({ case: "edge-roughness", rows }));
    expect(rows.length).toBe(4);
    for (const row of rows) expect(row.roughness, `${row.pose} ${row.name} roughness`).toBeLessThanOrEqual(row.ceiling);
  });

  contract("the flat diagnostic visibly changes against the base at the cusp end", async ({ browser }) => {
    const flat = (await flatFrames(browser)).frames;
    const rows = (Object.keys(BASE_FLAT_BLOCKS) as PoseId[]).map((id) => {
      const rect = EDGE_RECTS.find(([pose]) => pose === id)![2];
      return { pose: id, share: changedShare(BASE_FLAT_BLOCKS[id]!, blockHex(flat[id], rect, GUARD_BLOCK)) };
    });
    console.log(JSON.stringify({ case: "visible-change", rows }));
    expect(rows.length).toBe(2);
    for (const row of rows) expect(row.share, `${row.pose} changed block share`).toBeGreaterThanOrEqual(GUARD_SHARE);
  });

  contract("the look pack renders hybrid at all five poses without page errors", async ({ browser }) => {
    const { frames } = await hybridFrames(browser);
    expect(Object.keys(frames).sort()).toEqual([...ALL].sort());
  });

  contract("no point is lost while the camera moves and the backing store stays at the device pixel ratio", async ({ browser }) => {
    for (const options of [DESKTOP, TABLET]) {
      const session = await openSim(browser, options, { geometryMode: "hybrid", autoRotate: true, continuousSpin: true });
      await session.page.waitForTimeout(1500);
      const rest = await session.canvas.evaluate((el) => ({ points: el.dataset.orbit3dPoints, visible: el.dataset.orbit3dVisiblePoints, cloud: el.dataset.orbit3dHybridCloudPoints, triangles: el.dataset.orbit3dTriangles }));
      expect(Number(rest.visible)).toBeGreaterThan(0);
      expect(Number(rest.triangles)).toBeGreaterThan(0);
      const samples = await session.canvas.evaluate(async (el: HTMLCanvasElement) => {
        const out: { points?: string; visible?: string; cloud?: string; triangles?: string; azimuth?: string; distance?: string; backing: boolean }[] = [];
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        for (let frame = 0; frame < 90; frame += 1) {
          if (frame % 30 === 15) el.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, clientX: cx, clientY: cy, deltaY: frame < 45 ? 100 : -100 }));
          await new Promise((resolve) => requestAnimationFrame(resolve));
          out.push({
            points: el.dataset.orbit3dPoints, visible: el.dataset.orbit3dVisiblePoints, cloud: el.dataset.orbit3dHybridCloudPoints,
            triangles: el.dataset.orbit3dTriangles, azimuth: el.dataset.orbit3dCameraAzimuth, distance: el.dataset.orbit3dCameraDistance,
            backing: el.width === Math.round(el.clientWidth * devicePixelRatio) && el.height === Math.round(el.clientHeight * devicePixelRatio),
          });
        }
        return out;
      });
      const cameras = new Set(samples.map((s) => `${s.azimuth}|${s.distance}`));
      console.log(JSON.stringify({ case: "motion", viewport: options.viewport, rest, cameras: cameras.size, samples: samples.length }));
      expect(cameras.size, "the camera moved").toBeGreaterThan(10);
      for (const sample of samples) {
        expect(sample.backing).toBe(true);
        expect({ points: sample.points, visible: sample.visible, cloud: sample.cloud, triangles: sample.triangles }).toEqual(rest);
      }
      expect(session.errors).toEqual([]);
      await session.context.close();
    }
  });

  contract("frame time at the tablet viewport and build time stay within the cost bounds", async ({ browser }) => {
    const timing = async (options: BrowserContextOptions, poses: ("opening" | "cusp6x" | "cusp11x")[]) => {
      const session = await openSim(browser, options, { geometryMode: "hybrid", autoRotate: true, continuousSpin: true });
      const rows: { pose: string; medianMs: number; frames: number }[] = [];
      for (const id of poses) {
        const pose = POSES[id];
        if (pose.anchor && pose.steps > 0) {
          const already = rows.length === 0 ? 0 : POSES[poses[rows.length - 1]].steps;
          await session.canvas.evaluate((el, { fx, fy, steps }) => {
            const r = el.getBoundingClientRect();
            for (let i = 0; i < steps; i += 1) {
              el.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, clientX: r.left + r.width * fx, clientY: r.top + r.height * fy, deltaY: -100 }));
            }
          }, { fx: pose.anchor.x / 1440, fy: pose.anchor.y / 900, steps: pose.steps - already });
        }
        await session.page.waitForTimeout(1500);
        const intervals = await session.page.evaluate(() => new Promise<number[]>((resolve) => {
          const out: number[] = [];
          const gl = document.querySelector<HTMLCanvasElement>(".sim-view__canvas")!.getContext("webgl2")!;
          const pixel = new Uint8Array(4);
          let last = performance.now();
          const end = last + 6000;
          const tick = (now: number) => {
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
            out.push(now - last);
            last = now;
            if (now < end) requestAnimationFrame(tick); else resolve(out.slice(1));
          };
          requestAnimationFrame(tick);
        }));
        intervals.sort((a, b) => a - b);
        rows.push({ pose: id, medianMs: intervals[Math.floor(intervals.length / 2)], frames: intervals.length });
      }
      expect(session.errors).toEqual([]);
      await session.context.close();
      return { rows, buildMs: session.buildMs };
    };
    const tablet = await timing(TABLET, ["opening", "cusp6x", "cusp11x"]);
    const desktop = await timing(DESKTOP, ["opening", "cusp6x", "cusp11x"]);
    console.log(JSON.stringify({ case: "cost", tablet, desktop, base: { tablet: BASE_TABLET_FRAME_MS, buildMs: BASE_BUILD_MS } }));
    for (const row of tablet.rows) {
      expect(row.frames).toBeGreaterThan(60);
      expect(row.medianMs, `tablet ${row.pose} median frame ms`).toBeLessThanOrEqual(frameBound(BASE_TABLET_FRAME_MS[row.pose as "opening"]));
    }
    for (const row of desktop.rows) {
      expect(row.frames).toBeGreaterThan(60);
      expect(row.medianMs, `desktop ${row.pose} median frame ms`).toBeLessThanOrEqual(DESKTOP_FRAME_CEILING_MS);
    }
    expect(desktop.buildMs, "desktop build to complete, ms").toBeLessThanOrEqual(buildBound(BASE_BUILD_MS));
  });
});
// AUTOMETTA-CONTRACT-END
