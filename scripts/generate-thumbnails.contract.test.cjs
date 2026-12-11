const assert = require("node:assert/strict");
const test = require("node:test");
const { spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const { mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } = require("node:fs");
const { createServer, connect } = require("node:net");
const { join, resolve } = require("node:path");

const ROOT = resolve(__dirname, "..");

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/190-thumbnail-single-slug.md
const skip = process.env.THUMBS_190 !== "1" && "set THUMBS_190=1";
const PORT = 5290;
const SCRIPT = join(ROOT, "scripts/generate-thumbnails.mjs");
const DIR = join(ROOT, "public/thumbnails");
const PAINT_TIMEOUT_MS = 180_000;
const REFUSAL_TIMEOUT_MS = 60_000;
const ARGUMENT_TIMEOUT_MS = 15_000;
const PORT_RELEASE_MS = 5_000;
const ONLY_TARGETS = [
  "game-of-life.png",
  "clifford-dejong__clifford.png",
  "clifford-dejong__dejong.png",
  "clifford-dejong__svensson.png",
];

function snapshot() {
  const files = new Map();
  for (const name of readdirSync(DIR).sort()) {
    const bytes = readFileSync(join(DIR, name));
    const { mtimeMs, atime, mtime } = statSync(join(DIR, name));
    files.set(name, { bytes, sha: createHash("sha256").update(bytes).digest("hex"), mtimeMs, atime, mtime });
  }
  return files;
}

function restore(before) {
  mkdirSync(DIR, { recursive: true });
  for (const name of readdirSync(DIR)) {
    if (!before.has(name)) rmSync(join(DIR, name), { force: true });
  }
  for (const [name, file] of before) {
    writeFileSync(join(DIR, name), file.bytes);
    utimesSync(join(DIR, name), file.atime, file.mtime);
  }
}

function pngSize(bytes) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(signature)) return null;
  if (bytes.subarray(12, 16).toString("latin1") !== "IHDR") return null;
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

function portListening(port) {
  return new Promise((resolvePromise) => {
    const socket = connect({ port, host: "localhost" });
    socket.once("connect", () => { socket.destroy(); resolvePromise(true); });
    socket.once("error", () => resolvePromise(false));
  });
}

function untouchedProblems(before, exempt) {
  let after;
  try { after = snapshot(); } catch { return ["public/thumbnails is missing"]; }
  const problems = [];
  for (const name of after.keys()) {
    if (!before.has(name) && !exempt.includes(name)) problems.push(`${name}: new file`);
  }
  for (const [name, file] of before) {
    if (exempt.includes(name)) continue;
    const now = after.get(name);
    if (!now) problems.push(`${name}: deleted`);
    else if (now.sha !== file.sha) problems.push(`${name}: bytes changed`);
    else if (now.mtimeMs !== file.mtimeMs) problems.push(`${name}: rewritten`);
  }
  return problems;
}

// Runs the generator in its own process group. While it runs, any change to a
// file it must leave alone stops it at once, so a wrong tree fails in seconds.
function runGenerator(args, before, exempt, timeoutMs) {
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], {
      cwd: ROOT,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.stderr.on("data", (chunk) => { output += chunk; });
    let stopped = null;
    const stop = (reason) => {
      if (stopped) return;
      stopped = reason;
      try { process.kill(-child.pid, "SIGKILL"); } catch {}
    };
    const guard = setInterval(() => {
      const problems = untouchedProblems(before, exempt);
      if (problems.length > 0) stop(`touched a file it must leave alone: ${problems[0]}`);
    }, 500);
    const timer = setTimeout(() => stop(`did not finish in ${timeoutMs} ms`), timeoutMs);
    child.once("exit", async (code) => {
      clearInterval(guard);
      clearTimeout(timer);
      // The generator must stop its own server: give it a moment, then look,
      // and only then clean up whatever is left in its process group.
      const deadline = Date.now() + PORT_RELEASE_MS;
      let serverLeft = await portListening(PORT);
      while (serverLeft && !stopped && Date.now() < deadline) {
        await new Promise((wait) => setTimeout(wait, 250));
        serverLeft = await portListening(PORT);
      }
      try { process.kill(-child.pid, "SIGKILL"); } catch {}
      resolvePromise({ code, output, stopped, serverLeft });
    });
  });
}

async function startOfRun() {
  assert.equal(await portListening(PORT), false, `port ${PORT} is busy; stop the server you started there`);
  const before = snapshot();
  assert.ok(before.size >= 26, `expected at least 26 committed thumbnails, found ${before.size}`);
  for (const name of ONLY_TARGETS) assert.ok(before.has(name), `${name} is committed`);
  return before;
}

async function assertRefused(args, expectedInOutput, before, { timeoutMs = REFUSAL_TIMEOUT_MS, portHeld = false } = {}) {
  const run = await runGenerator(args, before, [], timeoutMs);
  assert.equal(run.stopped, null, `generator ${JSON.stringify(args)} ${run.stopped}\n${run.output}`);
  assert.ok(Number.isInteger(run.code) && run.code !== 0, `generator ${JSON.stringify(args)} should exit non-zero, got ${run.code}\n${run.output}`);
  assert.ok(run.output.includes(expectedInOutput), `output names ${expectedInOutput}:\n${run.output}`);
  assert.deepEqual(untouchedProblems(before, []), []);
  if (!portHeld) assert.equal(run.serverLeft, false, `generator ${JSON.stringify(args)} left a server on ${PORT}`);
}

test("--only writes the named sims' thumbnails, every variant included, and touches no other file", { skip, timeout: 240_000 }, async () => {
  const before = await startOfRun();
  try {
    for (const name of ONLY_TARGETS) rmSync(join(DIR, name));
    const run = await runGenerator(["--only", "game-of-life,clifford-dejong", "--port", String(PORT)], before, ONLY_TARGETS, PAINT_TIMEOUT_MS);
    assert.equal(run.stopped, null, `generator ${run.stopped}\n${run.output}`);
    assert.equal(run.code, 0, `generator exited ${run.code}\n${run.output}`);
    const after = snapshot();
    for (const name of ONLY_TARGETS) {
      assert.ok(after.has(name), `${name} was written`);
      assert.deepEqual(pngSize(after.get(name).bytes), [640, 400], `${name} is a 640 by 400 PNG`);
      assert.ok(after.get(name).bytes.length > 2000, `${name} holds a picture, not an empty frame`);
    }
    assert.deepEqual(untouchedProblems(before, ONLY_TARGETS), []);
    assert.equal(run.serverLeft, false, `the generator left a server on ${PORT} after it exited`);
  } finally {
    restore(before);
  }
});

test("--only refuses an unknown or a shelved slug, names it and writes nothing", { skip, timeout: 180_000 }, async () => {
  const before = await startOfRun();
  try {
    await assertRefused(["--only", "game-of-life,not-a-sim", "--port", String(PORT)], "not-a-sim", before);
    await assertRefused(["--only", "swarmalators", "--port", String(PORT)], "swarmalators", before);
  } finally {
    restore(before);
  }
});

test("malformed arguments are refused at once, before any server or browser starts", { skip, timeout: 150_000 }, async () => {
  const before = await startOfRun();
  const quick = { timeoutMs: ARGUMENT_TIMEOUT_MS };
  try {
    await assertRefused(["--only", "", "--port", String(PORT)], "--only", before, quick);
    await assertRefused(["--port", String(PORT), "--only"], "--only", before, quick);
    await assertRefused(["--only", "game-of-life,,clifford-dejong", "--port", String(PORT)], "--only", before, quick);
    await assertRefused(["--only", "game-of-life,game-of-life", "--port", String(PORT)], "game-of-life", before, quick);
    await assertRefused(["--only", "game-of-life", "--port", "abc"], "--port", before, quick);
    await assertRefused(["--only", "game-of-life", "--port", "70000"], "--port", before, quick);
  } finally {
    restore(before);
  }
});

test("a port already in use is refused before anything is written", { skip, timeout: 120_000 }, async () => {
  const before = await startOfRun();
  const blocker = createServer((socket) => socket.destroy());
  await new Promise((resolvePromise) => blocker.listen(PORT, "127.0.0.1", resolvePromise));
  try {
    await assertRefused(["--only", "game-of-life", "--port", String(PORT)], String(PORT), before, { portHeld: true });
  } finally {
    await new Promise((resolvePromise) => blocker.close(resolvePromise));
    restore(before);
  }
});
// AUTOMETTA-CONTRACT-END
