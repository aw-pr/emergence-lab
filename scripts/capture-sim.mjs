#!/usr/bin/env node

import { execFile, spawn } from "node:child_process";
import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify, stripVTControlCharacters } from "node:util";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const HOST = "127.0.0.1";
const TICKS_PER_SECOND = 60;
const STARTUP_TIMEOUT = 60_000;
const CANVAS = ".sim-view__canvas[data-render-size]";
const STAGE = ".sim-view__stage";
const run = promisify(execFile);

function optionsFrom([slug, ...args]) {
  if (!slug || slug.startsWith("-")) throw new Error("a simulation slug is required");
  const { values } = parseArgs({
    args,
    options: {
      preset: { type: "string" },
      region: { type: "string", default: "canvas" },
      seconds: { type: "string", default: "6" },
      fps: { type: "string", default: "20" },
      size: { type: "string", default: "640x400" },
      out: { type: "string", default: join(ROOT, "captures") },
      port: { type: "string", default: "5272" },
      scale: { type: "string", default: "2" },
    },
  });
  const { region, preset = null } = values;
  if (region !== "canvas" && region !== "stage") throw new Error(`unknown region: ${region}`);

  const size = /^(\d+)x(\d+)$/.exec(values.size);
  const [width, height] = size?.slice(1).map(Number) ?? [];
  if (![width, height].every((n) => Number.isSafeInteger(n) && n > 0)) {
    throw new Error("size must be two positive integers in WxH form");
  }
  if (width % 2 || height % 2) throw new Error("size must be even in both dimensions");

  const fps = Number(values.fps);
  if (!Number.isInteger(fps) || fps < 1 || TICKS_PER_SECOND % fps !== 0) {
    throw new Error("fps must divide 60");
  }
  const seconds = Number(values.seconds);
  const frames = seconds * fps;
  if (!Number.isSafeInteger(frames) || frames < 2) {
    throw new Error("seconds times fps must give a whole number of frames, at least 2");
  }
  const scale = Number(values.scale);
  if (!Number.isInteger(scale) || scale < 1 || scale > 4) {
    throw new Error("scale must be an integer from 1 to 4");
  }
  const port = Number(values.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("port must be an integer from 1 to 65535");
  }
  if (port === 5173 || port === 5174) throw new Error(`port ${port} is reserved`);

  return { port, out: resolve(values.out), manifest: { slug, preset, region, scale, seconds, fps, frames, width, height } };
}

function portAnswers(host, port) {
  return new Promise((resolvePromise, reject) => {
    const socket = connect({ host, port });
    socket.setTimeout(2000);
    socket.once("connect", () => {
      socket.destroy();
      resolvePromise(true);
    });
    socket.once("error", (error) => {
      if (["ECONNREFUSED", "EAFNOSUPPORT", "ENETUNREACH"].includes(error.code)) {
        resolvePromise(false);
      } else {
        reject(new Error(`cannot check port ${port}: ${error.message}`));
      }
    });
    socket.once("timeout", () => {
      socket.destroy();
      reject(new Error(`timed out checking port ${port}`));
    });
  });
}

async function waitForServer(server, origin, port, signal) {
  let output = "";
  let errors = "";
  // Vite reports its URL after binding. An HTTP readiness probe could reach a
  // different server that acquired the port between our check and Vite's bind.
  const ready = new Promise((resolvePromise, reject) => {
    server.stdout.setEncoding("utf8").on("data", (chunk) => {
      output = (output + chunk).slice(-4096);
      const localUrl = /\bLocal:\s+(\S+)/.exec(stripVTControlCharacters(output))?.[1];
      if (localUrl === `${origin}/`) resolvePromise();
    });
    server.stderr.setEncoding("utf8").on("data", (chunk) => {
      errors = (errors + chunk).slice(-4096);
    });
    server.once("error", (error) => reject(new Error(`cannot start Vite on port ${port}: ${error.message}`)));
    server.once("close", (code) => {
      const detail = stripVTControlCharacters(errors).trim().split(/\r?\n/).slice(0, 2).join(" ");
      reject(new Error(`Vite exited before opening port ${port} (${code ?? "signal"})${detail ? `: ${detail}` : ""}`));
    });
  });
  await Promise.race([
    ready,
    delay(STARTUP_TIMEOUT, undefined, { ref: false, signal }).then(() => {
      throw new Error(`Vite did not open port ${port} within ${STARTUP_TIMEOUT / 1000} seconds`);
    }),
  ]);
}

function signalServer(server, signal) {
  if (!server.pid) return false;
  try {
    return process.kill(-server.pid, signal);
  } catch (error) {
    if (error.code === "ESRCH") return false;
    throw error;
  }
}

async function stopServer(server, closed) {
  // npm, its shell and Vite share this process group and can exit separately.
  signalServer(server, "SIGTERM");
  const deadline = Date.now() + 3000;
  while (signalServer(server, 0) && Date.now() < deadline) await delay(50);
  signalServer(server, "SIGKILL");
  await closed;
}

function installFrameClock(ticksPerSecond) {
  const nativeFrame = window.requestAnimationFrame.bind(window);
  const nativeCancel = window.cancelAnimationFrame.bind(window);
  const callbacks = new Map();
  let nextId = 1;
  let tick = 0;
  const now = () => tick * 1000 / ticksPerSecond;

  // Renderer playback reads this clock while the first tick is still held.
  performance.now = now;
  window.requestAnimationFrame = (callback) => {
    const id = nextId++;
    callbacks.set(id, callback);
    return id;
  };
  window.cancelAnimationFrame = (id) => { callbacks.delete(id); };

  window.advanceCaptureClock = (count) => new Promise((resolvePromise, reject) => {
    let handle;
    const timeout = setTimeout(() => {
      nativeCancel(handle);
      reject(new Error("timed out advancing the capture clock"));
    }, 60_000);
    const advance = () => {
      tick += 1;
      try {
        for (const id of [...callbacks.keys()]) {
          const callback = callbacks.get(id);
          callbacks.delete(id);
          callback?.(now());
        }
      } catch (error) {
        clearTimeout(timeout);
        reject(error);
        return;
      }
      count -= 1;
      if (count > 0) {
        handle = nativeFrame(advance);
      } else {
        clearTimeout(timeout);
        resolvePromise();
      }
    };
    handle = nativeFrame(advance);
  });
}

async function captureFrames(browser, origin, manifest, temp, signal) {
  const { slug, preset, region, width, height, scale, fps, frames } = manifest;
  const viewport = { width: width * scale, height: height * scale };
  const context = await browser.newContext({ viewport, screen: viewport, deviceScaleFactor: 1 });
  await context.addInitScript(installFrameClock, TICKS_PER_SECOND);
  const page = await context.newPage();
  await page.goto(origin, { waitUntil: "domcontentloaded" });
  const invalid = await page.evaluate(async ({ slug, preset }) => {
    const { findEntry } = await import("/src/app/registry.ts");
    if (!findEntry(slug)) return `unknown slug: ${slug}`;
    const { presetsFor } = await import("/src/app/presets.ts");
    if (preset !== null && !presetsFor(slug).some(({ id }) => id === preset)) {
      return `unknown preset for ${slug}: ${preset}`;
    }
    return null;
  }, { slug, preset });
  if (invalid) throw new Error(invalid);

  signal.throwIfAborted();
  // Reload the document so the sim starts with a fresh, gated frame queue.
  await page.goto("about:blank");
  await page.goto(`${origin}/#/${encodeURIComponent(slug)}`, { waitUntil: "domcontentloaded" });
  await page.locator(CANVAS).waitFor({ state: "visible", timeout: STARTUP_TIMEOUT });
  if (preset !== null) {
    const label = page.locator("label", { has: page.getByText("Kernel preset", { exact: true }) });
    await label.locator("select").selectOption(preset, { force: true });
  }
  const params = await page.evaluate(async (slug) => {
    const { loadValues } = await import("/src/app/persistence.ts");
    const controls = Array.from(document.querySelectorAll("[data-param-key]"), (input) => {
      let value = input.value;
      if (input.type === "checkbox") value = input.checked;
      if (input.type === "range") value = input.valueAsNumber;
      return [input.dataset.paramKey, value];
    });
    return { ...Object.fromEntries(controls), ...loadValues(slug) };
  }, slug);

  const visible = region === "stage" ? `${STAGE}, ${STAGE} *` : CANVAS;
  await page.addStyleTag({ content: `body * { visibility: hidden !important; }
${visible} { visibility: visible !important; }` });
  const ticksPerFrame = TICKS_PER_SECOND / fps;
  for (let frame = 0; frame < frames; frame += 1) {
    signal.throwIfAborted();
    await page.evaluate((count) => window.advanceCaptureClock(count), ticksPerFrame);
    const filename = `frame-${String(frame).padStart(4, "0")}.png`;
    await page.screenshot({ path: join(temp, filename) });
  }
  return params;
}

async function captureFromApp({ port, manifest }, temp, signal) {
  const listeners = await Promise.all([HOST, "::1"].map((host) => portAnswers(host, port)));
  if (listeners.some(Boolean)) throw new Error(`port ${port} is in use`);
  signal.throwIfAborted();

  const origin = `http://${HOST}:${port}`;
  const server = spawn("npm", ["run", "dev", "--", "--host", HOST, "--port", String(port), "--strictPort"], {
    cwd: ROOT,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const closed = new Promise((resolvePromise) => server.once("close", resolvePromise));
  let browser;
  try {
    await waitForServer(server, origin, port, signal);
    const { chromium } = await import("@playwright/test");
    signal.throwIfAborted();
    browser = await chromium.launch({
      headless: true,
      args: ["--use-angle=metal", "--enable-gpu"],
      handleSIGINT: false,
      handleSIGTERM: false,
    });
    return await captureFrames(browser, origin, manifest, temp, signal);
  } finally {
    try {
      await browser?.close();
    } finally {
      await stopServer(server, closed);
    }
  }
}

async function encode(args, signal) {
  try {
    await run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-nostdin", "-y", ...args], { signal });
  } catch (error) {
    signal.throwIfAborted();
    throw new Error(`ffmpeg failed: ${error.stderr?.trim() || error.message}`);
  }
}

async function writeOutputs(out, manifest, temp, signal) {
  const { slug, preset, region, fps, frames, width, height } = manifest;
  const name = slug + (preset === null ? "" : `__${preset}`) + (region === "stage" ? "__stage" : "");
  const input = ["-framerate", String(fps), "-start_number", "0", "-i", join(temp, "frame-%04d.png")];
  const scale = `scale=${width}:${height}:flags=lanczos`;
  // GIF timestamps are in centiseconds. Round the end of the loop as well.
  const gifTime = (frame) => Math.round(frame * 100 / fps);
  const finalDelay = gifTime(frames) - gifTime(frames - 1);

  await mkdir(out, { recursive: true });
  const staging = await mkdtemp(join(out, ".capture-"));
  try {
    await encode([...input, "-vf", scale, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
      join(staging, `${name}.mp4`)], signal);
    await encode([...input, "-vf", `${scale},split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3`,
      "-fps_mode", "passthrough", "-loop", "0", "-final_delay", String(finalDelay), join(staging, `${name}.gif`)], signal);
    await writeFile(join(staging, `${name}.json`), `${JSON.stringify(manifest, null, 2)}\n`);
    signal.throwIfAborted();
    for (const extension of ["mp4", "gif", "json"]) {
      const filename = `${name}.${extension}`;
      await rename(join(staging, filename), join(out, filename));
    }
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

async function main() {
  const options = optionsFrom(process.argv.slice(2));
  try {
    await run("ffmpeg", ["-version"], { timeout: 10_000 });
  } catch {
    throw new Error("ffmpeg not found or could not run on PATH");
  }

  const controller = new AbortController();
  const interrupt = (signal) => controller.abort(new Error(`capture interrupted by ${signal}`));
  process.on("SIGINT", interrupt);
  process.on("SIGTERM", interrupt);
  try {
    const temp = await mkdtemp(join(tmpdir(), "capture-sim-"));
    try {
      const params = await captureFromApp(options, temp, controller.signal);
      await writeOutputs(options.out, { ...options.manifest, params }, temp, controller.signal);
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
  } finally {
    process.off("SIGINT", interrupt);
    process.off("SIGTERM", interrupt);
  }
}

main().catch((error) => {
  console.error(String(error.message ?? error).split(/\r?\n/, 1)[0]);
  process.exitCode = 1;
});
