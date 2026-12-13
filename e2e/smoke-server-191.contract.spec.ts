import { test, expect } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/191-smoke-serves-its-own-tree.md
const contract = process.env.SMOKE_191 === "1" ? test : test.skip;
const PORT = 5291;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const SMOKE_CONFIG = "e2e/smoke.config.ts";
const PICK = "live route loads and runs: gray-scott$|sandpile fills a large";
const read = (path: string) => readFileSync(path, "utf8");

function childEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (/^(TEST_|PW_|PLAYWRIGHT_|SMOKE_191$|NODE_OPTIONS$|CI$)/.test(key)) continue;
    env[key] = value;
  }
  return env;
}
function run(args: string[], timeoutMs: number): Promise<{ status: number | null; output: string }> {
  return new Promise((resolveRun) => {
    const child = spawn("npx", ["playwright", "test", ...args], { cwd: process.cwd(), env: childEnv(), stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", (chunk) => { output += String(chunk); });
    child.stderr.on("data", (chunk) => { output += String(chunk); });
    const timer = setTimeout(() => { output += "\n[contract: child timed out]"; child.kill("SIGTERM"); }, timeoutMs);
    child.on("close", (status) => { clearTimeout(timer); resolveRun({ status, output }); });
  });
}
function listening(port: number): Promise<boolean> {
  return new Promise((resolveCheck) => {
    const socket = connect({ host: "127.0.0.1", port });
    socket.once("connect", () => { socket.destroy(); resolveCheck(true); });
    socket.once("error", () => resolveCheck(false));
  });
}
async function portFree() {
  expect(await listening(PORT), `port ${PORT} is already in use: stop it only if you started it`).toBe(false);
}
async function released() {
  for (let i = 0; i < 60 && (await listening(PORT)); i += 1) await new Promise((r) => setTimeout(r, 500));
  expect(await listening(PORT), `the smoke run left a server on ${PORT}`).toBe(false);
}
const decoySource = (status: number) => `const http = require("node:http"); const fs = require("node:fs");
const page = fs.readFileSync("index.html", "utf8");
http.createServer((req, res) => { process.stdout.write("REQ " + req.url + "\\n"); res.writeHead(${status}, { "content-type": "text/html" }); res.end(page); })
  .listen(${PORT}, "127.0.0.1", () => process.stdout.write("DECOY READY\\n"));`;
function startDecoy(dir: string, status: number): Promise<{ child: ChildProcess; requests: () => string[] }> {
  writeFileSync(join(dir, "index.html"), "<!doctype html><title>decoy</title><p>Another tree.</p>");
  writeFileSync(join(dir, "decoy.cjs"), decoySource(status));
  return new Promise((resolveStart, rejectStart) => {
    const child = spawn(process.execPath, ["decoy.cjs"], { cwd: dir, stdio: ["ignore", "pipe", "pipe"] });
    let log = "";
    child.stdout!.on("data", (chunk) => { log += String(chunk); if (log.includes("DECOY READY")) resolveStart({ child, requests: () => log.split("\n").filter((l) => l.startsWith("REQ ")).map((l) => l.slice(4)) }); });
    child.once("exit", (code) => rejectStart(new Error(`decoy exited early (${code}): ${log}`)));
  });
}

contract("191 the smoke config starts its own server on 5291, never reuses one, and the spec names no port", async () => {
  const smoke = (await import("./smoke.config.ts")).default;
  const server = smoke.webServer;
  expect(server && !Array.isArray(server), "one webServer entry").toBe(true);
  const own = server as { command: string; url?: string; reuseExistingServer?: boolean };
  expect(own.reuseExistingServer).toBe(false);
  expect(own.url).toBe(ORIGIN);
  expect(own.command).toMatch(/^npm run dev -- /);
  expect(own.command).toMatch(/--host 127\.0\.0\.1(\s|$)/);
  expect(own.command).toMatch(/--port 5291(\s|$)/);
  expect(own.command).toMatch(/--strictPort(\s|$)/);
  expect(smoke.use?.baseURL).toBe(ORIGIN);
  const spec = read("e2e/smoke.spec.ts");
  expect(spec).toContain("const ALL_SLUGS = [");
  expect(spec).toContain("/src/app/registry.ts");
  expect(spec).not.toMatch(/5173|5174|localhost|127\.0\.0\.1|http:\/\//);
  expect(JSON.parse(read("package.json")).scripts["test:smoke"]).toBe("playwright test -c e2e/smoke.config.ts");
  const base = read("playwright.config.ts");
  for (const line of ['command: "npm run dev -- --port 5173 --strictPort"', 'url: "http://localhost:5173"', "reuseExistingServer: !process.env.CI", 'baseURL: "http://localhost:5173"', 'testDir: "./e2e"']) {
    expect(base, "the shared config still serves the sweeps as before").toContain(line);
  }
});

contract("191 the shared config no longer collects the smoke suite; the smoke config does; Gray-Scott and sweeps are unchanged", async () => {
  const shared = await run(["--list", "e2e/smoke.spec.ts"], 120_000);
  expect(shared.status, shared.output).not.toBe(0);
  expect(shared.output).toContain("No tests found");
  const own = await run(["-c", SMOKE_CONFIG, "--list"], 120_000);
  expect(own.status, own.output).toBe(0);
  const total = Number(/Total: (\d+) tests? in 1 file/.exec(own.output)?.[1] ?? 0);
  expect(total, own.output).toBeGreaterThanOrEqual(43);
  expect(own.output).toContain("live route loads and runs: gray-scott");
  expect(own.output).not.toMatch(/sweep\.spec\.ts|smoke-server-191/);
  const gray = await run(["-c", "e2e/gray-scott-gpu.config.ts", "--list"], 120_000);
  expect(gray.status, gray.output).toBe(0);
  expect(gray.output).toContain("gray-scott-gpu.spec.ts");
  expect(gray.output).not.toContain("smoke.spec.ts");
  const sweeps = await run(["--list", "e2e/sweep.spec.ts"], 120_000);
  expect(sweeps.status, sweeps.output).toBe(0);
  expect(Number(/Total: (\d+) tests? in 1 file/.exec(sweeps.output)?.[1] ?? 0), sweeps.output).toBeGreaterThanOrEqual(75);
});

async function refusedBy(status: number, refusal: string | RegExp) {
  expect(existsSync(SMOKE_CONFIG), `${SMOKE_CONFIG} exists`).toBe(true);
  await portFree();
  const dir = mkdtempSync(join(tmpdir(), "smoke-decoy-191-"));
  const decoy = await startDecoy(dir, status);
  try {
    const result = await run(["-c", SMOKE_CONFIG, "-g", PICK], 240_000);
    expect(result.status, result.output).not.toBe(0);
    expect(result.output).toMatch(refusal);
    expect(result.output).not.toMatch(/\d+ passed/);
    const fetched = decoy.requests();
    expect(fetched.length, "Playwright probed the decoy, so it was on the smoke port").toBeGreaterThan(0);
    expect(fetched.filter((path) => path !== "/" && path !== "/index.html"), "the decoy served nothing beyond the availability probe").toEqual([]);
  } finally {
    decoy.child.kill("SIGTERM");
    rmSync(dir, { recursive: true, force: true });
  }
  await released();
}

contract("191 a server from another directory answering 200 on the smoke port is refused before any test", async () => {
  await refusedBy(200, `${ORIGIN} is already used`);
});

contract("191 a server from another directory answering 500 on the smoke port is refused before any test", async () => {
  await refusedBy(500, /Port 5291 is already in use/);
});

contract("191 with the port free the smoke run starts its own server, passes, and stops it", async () => {
  expect(existsSync(SMOKE_CONFIG), `${SMOKE_CONFIG} exists`).toBe(true);
  await portFree();
  const result = await run(["-c", SMOKE_CONFIG, "-g", PICK], 360_000);
  expect(result.status, result.output).toBe(0);
  expect(result.output).toMatch(/\b2 passed\b/);
  expect(result.output).not.toMatch(/already used|\d+ failed|\d+ skipped/);
  await released();
});
// AUTOMETTA-CONTRACT-END
