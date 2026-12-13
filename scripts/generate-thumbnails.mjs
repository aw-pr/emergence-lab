// Pre-render deterministic still thumbnails for every gallery card (one per sim,
// one per strange-attractor variant) and write them as PNGs under
// public/thumbnails/. The gallery serves these static images instead of
// live-painting a WebGL still per card on every visit — instant, no context
// churn.
//
// Re-run whenever a kernel's default look changes:
//   node scripts/generate-thumbnails.mjs
//     Deletes public/thumbnails and repaints every card.
//   node scripts/generate-thumbnails.mjs --only <slug>[,<slug>...] [--port <n>]
//     Repaints only the named REGISTRY sims (every variant of each) and leaves
//     every other file in public/thumbnails untouched.
//   --port <n>  dev server port (default 5177); refused if anything answers on it.
//
// It boots the Vite dev server, drives the SAME paintKernelThumbnail path the
// app uses (via page-context dynamic import), and reads the canvas out as PNG.

import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { connect } from "node:net";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = resolve(ROOT, "public/thumbnails");
const VITE_BIN = resolve(ROOT, "node_modules/vite/bin/vite.js");
const DEFAULT_PORT = 5177;
const WIDTH = 640;
const HEIGHT = 400;
const PROBE_TIMEOUT_MS = 1_000;
const SERVER_STOP_GRACE_MS = 3_000;

// Slow-developing sims need more than the default 48 steps to reach a
// representative still. Offline generation makes this free.
const STEPS_BY_SLUG = {
  "weights-as-tissue": 400,
  "naming-game": 600,
  "network-merging": 1080,
  "self-sorting-cells": 200,
  "neural-cellular-automaton": 300,
  "abelian-sandpile": 2000,
  "particle-life": 600,
  "gray-scott": 1100,
  "cyclic-ca": 1000,
  "diffusion-limited-aggregation": 220,
  // Clustered flocks need time to leave their seeding ring and form streams.
  boids: 300,
};

class Refusal extends Error {}

function parseOnly(raw) {
  if (raw === "") throw new Refusal("--only needs a comma-separated list of slugs, got an empty list");
  const slugs = raw.split(",").map((slug) => slug.trim());
  if (slugs.some((slug) => slug === "")) {
    throw new Refusal(`--only has an empty entry in "${raw}"`);
  }
  const seen = new Set();
  for (const slug of slugs) {
    if (seen.has(slug)) throw new Refusal(`--only names ${slug} more than once`);
    seen.add(slug);
  }
  return slugs;
}

function parsePort(raw) {
  const port = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Refusal(`--port must be a whole number from 1 to 65535, got "${raw}"`);
  }
  return port;
}

function parseArgs(argv) {
  const values = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const match = /^--(only|port)(?:=(.*))?$/s.exec(arg);
    if (!match) throw new Refusal(`unknown argument "${arg}"; expected --only <slug>[,<slug>...] and/or --port <n>`);
    const [, name, inline] = match;
    if (name in values) throw new Refusal(`--${name} given more than once`);
    let value = inline;
    if (value === undefined) {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) throw new Refusal(`--${name} needs a value`);
      value = next;
      i += 1;
    }
    values[name] = value;
  }
  return {
    only: values.only === undefined ? null : parseOnly(values.only),
    port: values.port === undefined ? DEFAULT_PORT : parsePort(values.port),
  };
}

function answersOn(host, port) {
  return new Promise((resolvePromise) => {
    const socket = connect({ host, port });
    const done = (listening) => {
      socket.destroy();
      resolvePromise(listening);
    };
    socket.setTimeout(PROBE_TIMEOUT_MS, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });
}

async function portInUse(port) {
  const answers = await Promise.all(["127.0.0.1", "::1", "localhost"].map((host) => answersOn(host, port)));
  return answers.some(Boolean);
}

function startServer(port) {
  const child = spawn(process.execPath, [VITE_BIN, "--port", String(port), "--strictPort"], {
    cwd: ROOT,
    stdio: "ignore",
  });
  const exited = new Promise((resolvePromise) => child.once("exit", resolvePromise));
  let stopping = null;
  const stop = () => {
    stopping ??= (async () => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      child.kill("SIGTERM");
      const timedOut = Symbol("timedOut");
      const outcome = await Promise.race([
        exited,
        new Promise((wait) => setTimeout(() => wait(timedOut), SERVER_STOP_GRACE_MS)),
      ]);
      if (outcome === timedOut) {
        child.kill("SIGKILL");
        await exited;
      }
    })();
    return stopping;
  };
  const killNow = () => {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
  };
  return { child, exited, stop, killNow };
}

function waitForServer(url, timeoutMs, server) {
  const deadline = Date.now() + timeoutMs;
  let serverGone = false;
  server.exited.then(() => { serverGone = true; });
  return new Promise((resolvePromise, reject) => {
    const tick = async () => {
      if (serverGone) return reject(new Error(`dev server exited before it answered on ${url}`));
      try {
        const res = await fetch(url);
        if (res.ok) return resolvePromise();
      } catch {
        // not up yet
      }
      if (Date.now() > deadline) return reject(new Error(`server not up: ${url}`));
      setTimeout(tick, 250);
    };
    tick();
  });
}

async function main() {
  const { only, port } = parseArgs(process.argv.slice(2));
  const origin = `http://localhost:${port}`;

  if (await portInUse(port)) {
    throw new Refusal(`port ${port} is already in use; refusing to paint from a server this run did not start`);
  }

  if (only) {
    await mkdir(OUT_DIR, { recursive: true });
  } else {
    await rm(OUT_DIR, { recursive: true, force: true });
    await mkdir(OUT_DIR, { recursive: true });
  }

  const server = startServer(port);
  const onSignal = (signal) => {
    server.stop().finally(() => process.exit(signal === "SIGINT" ? 130 : 143));
  };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);
  process.once("exit", server.killNow);

  let browser = null;
  try {
    browser = await chromium.launch();
    await waitForServer(origin, 60_000, server);
    const page = await browser.newPage();
    await page.goto(origin, { waitUntil: "load" });

    const allCards = await page.evaluate(async () => {
      const { REGISTRY } = await import("/src/app/registry.ts");
      const out = [];
      for (const entry of REGISTRY) {
        if (entry.variants && entry.variants.length > 0) {
          for (const variant of entry.variants) {
            out.push({
              key: `${entry.slug}__${variant.variant}`,
              slug: entry.slug,
              params: variant.params ?? {},
            });
          }
        } else {
          out.push({ key: entry.slug, slug: entry.slug, params: {} });
        }
      }
      return out;
    });

    let cards = allCards;
    if (only) {
      const known = new Set(allCards.map((card) => card.slug));
      const unknown = only.filter((slug) => !known.has(slug));
      if (unknown.length > 0) {
        throw new Refusal(`--only names slugs not in REGISTRY (unknown or shelved): ${unknown.join(", ")}`);
      }
      const wanted = new Set(only);
      cards = allCards.filter((card) => wanted.has(card.slug));
    }

    for (const card of cards) {
      const steps = STEPS_BY_SLUG[card.slug];
      const dataUrl = await page.evaluate(
        async ({ slug, params, w, h, steps }) => {
          const { paintKernelThumbnail } = await import("/src/app/thumbnail.ts");
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          await paintKernelThumbnail(slug, canvas, {
            params,
            ...(steps ? { steps } : {}),
          });
          return canvas.toDataURL("image/png");
        },
        { slug: card.slug, params: card.params, w: WIDTH, h: HEIGHT, steps },
      );

      const base64 = dataUrl.replace(/^data:image\/png;base64,/, "");
      const file = resolve(OUT_DIR, `${card.key}.png`);
      await writeFile(file, Buffer.from(base64, "base64"));
      console.log(`  wrote thumbnails/${card.key}.png`);
    }

    console.log(`\nGenerated ${cards.length} thumbnails into public/thumbnails/`);
  } finally {
    if (browser) await browser.close();
    await server.stop();
  }
}

main().catch((error) => {
  console.error(error instanceof Refusal ? `generate-thumbnails: ${error.message}` : error);
  process.exit(error instanceof Refusal ? 2 : 1);
});
