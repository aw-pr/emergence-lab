// Contract for card 172 (scripts/capture-sim.mjs). Not walked by `npm test`.
// Run: CAPTURE_172=1 node --test scripts/capture-sim.contract.test.mjs
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { createConnection, createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = join(ROOT, "scripts/capture-sim.mjs");

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/172-capture-script.md
const skip = process.env.CAPTURE_172 !== "1" && "set CAPTURE_172=1";
const opts = { skip, timeout: 480_000 };
const PORT = 5272, STAGE_PORT = 5372;
const W = 320, H = 200, FPS = 10, SECONDS = 2, FRAMES = 20;
const SIZE = ["--seconds", String(SECONDS), "--fps", String(FPS), "--size", `${W}x${H}`];

const made = [];
function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), "capture-172-"));
  made.push(dir);
  return dir;
}
after(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }); });

function capture(args, env = process.env) {
  assert.ok(existsSync(SCRIPT), "scripts/capture-sim.mjs exists");
  return spawnSync(process.execPath, [SCRIPT, ...args], { cwd: ROOT, env, encoding: "utf8", timeout: 450_000 });
}

function listening(port) {
  return new Promise((done) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    socket.once("connect", () => { socket.destroy(); done(true); });
    socket.once("error", (error) => done(error.code === "ECONNREFUSED" ? false : `probe error ${error.code}`));
  });
}

async function expectPortReleased(port = PORT) {
  let last;
  for (let i = 0; i < 40; i += 1) {
    last = await listening(port);
    if (last === false) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  assert.fail(`port ${port} still answers after the script exited (${last})`);
}

function probe(file) {
  const r = spawnSync("ffprobe", ["-v", "error", "-count_frames", "-select_streams", "v:0",
    "-show_entries", "stream=codec_name,pix_fmt,width,height,nb_read_frames,r_frame_rate", "-of", "json", file], { encoding: "utf8" });
  assert.equal(r.status, 0, `ffprobe ${file}: ${r.stderr}`);
  return JSON.parse(r.stdout).streams[0];
}

function greyFrames(file) {
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-f", "rawvideo", "-pix_fmt", "gray", "-"], { maxBuffer: 1 << 28 });
  assert.equal(r.status, 0, `ffmpeg decode ${file}`);
  const size = W * H, frames = [];
  for (let i = 0; i + size <= r.stdout.length; i += size) frames.push(r.stdout.subarray(i, i + size));
  return frames;
}

function changedShare(frames, a, b) {
  let changed = 0;
  for (let i = 0; i < W * H; i += 1) if (Math.abs(frames[a][i] - frames[b][i]) > 16) changed += 1;
  return changed / (W * H);
}

function expectMedia(mp4, gif) {
  const v = probe(mp4), g = probe(gif);
  assert.deepEqual([v.codec_name, v.pix_fmt, v.width, v.height, Number(v.nb_read_frames), v.r_frame_rate], ["h264", "yuv420p", W, H, FRAMES, `${FPS}/1`]);
  const bytes = readFileSync(mp4).toString("latin1");
  assert.ok(bytes.indexOf("moov") >= 0 && bytes.indexOf("moov") < bytes.indexOf("mdat"), "MP4 is faststart (moov before mdat)");
  assert.deepEqual([g.width, g.height], [W, H]);
  assert.ok(Number(g.nb_read_frames) > 1, `GIF frames ${g.nb_read_frames}`);
  assert.ok(readFileSync(gif).includes("NETSCAPE2.0"), "GIF loops");
}

let main, mainOut;
function mainCapture() {
  mainOut ??= tempDir();
  main ??= capture(["game-of-life", "--preset", "dense-ash", ...SIZE, "--out", mainOut]);
  return main;
}
const mainFile = (ext) => join(mainOut, `game-of-life__dense-ash.${ext}`);

test("172 capture exits 0 and writes a non-empty MP4, GIF and manifest", opts, async () => {
  const r = mainCapture();
  assert.equal(r.status, 0, `exit ${r.status}\n${r.stdout}\n${r.stderr}`);
  for (const ext of ["mp4", "gif", "json"]) assert.ok(statSync(mainFile(ext)).size > 0, `${ext} non-empty`);
  assert.deepEqual(readdirSync(mainOut).sort(), ["game-of-life__dense-ash.gif", "game-of-life__dense-ash.json", "game-of-life__dense-ash.mp4"], "only the three outputs are left in --out");
  await expectPortReleased();
});

test("172 MP4 and GIF: codec, size, exact frame count and rate, faststart, looping", opts, () => {
  assert.equal(mainCapture().status, 0);
  expectMedia(mainFile("mp4"), mainFile("gif"));
});

test("172 frames a second apart differ, and the frames are not blank", opts, () => {
  assert.equal(mainCapture().status, 0);
  const frames = greyFrames(mainFile("mp4"));
  assert.equal(frames.length, FRAMES);
  for (const [a, b] of [[0, FPS], [FRAMES - 1 - FPS, FRAMES - 1]]) {
    const share = changedShare(frames, a, b);
    assert.ok(share >= 0.05, `frames ${a} and ${b}: ${share.toFixed(3)} of pixels changed`);
  }
  for (const k of [0, FPS, FRAMES - 1]) {
    const bright = frames[k].filter((v) => v > 64).length / (W * H);
    assert.ok(bright >= 0.02, `frame ${k}: bright share ${bright.toFixed(3)}`);
    assert.ok(new Set(frames[k]).size >= 16, `frame ${k}: distinct grey levels`);
  }
});

test("172 manifest records the capture and the parameters read back from the page", opts, () => {
  assert.equal(mainCapture().status, 0);
  const m = JSON.parse(readFileSync(mainFile("json"), "utf8"));
  assert.deepEqual([m.slug, m.preset, m.region, m.seconds, m.fps, m.frames, m.width, m.height, m.scale], ["game-of-life", "dense-ash", "canvas", SECONDS, FPS, FRAMES, W, H, 2]);
  assert.deepEqual([m.params.birthMin, m.params.birthMax, m.params.surviveMin, m.params.surviveMax, m.params.seedDensity], [3, 3, 2, 3, 0.4]);
});

test("172 --region stage, --scale 1 and --port: a stage capture at the requested size", opts, async () => {
  const out = tempDir();
  const r = capture(["game-of-life", "--region", "stage", "--scale", "1", "--port", String(STAGE_PORT), ...SIZE, "--out", out]);
  assert.equal(r.status, 0, `exit ${r.status}\n${r.stdout}\n${r.stderr}`);
  assert.deepEqual(readdirSync(out).sort(), ["game-of-life__stage.gif", "game-of-life__stage.json", "game-of-life__stage.mp4"]);
  expectMedia(join(out, "game-of-life__stage.mp4"), join(out, "game-of-life__stage.gif"));
  const share = changedShare(greyFrames(join(out, "game-of-life__stage.mp4")), 0, FPS);
  assert.ok(share >= 0.05, `stage frames 0 and ${FPS}: ${share.toFixed(3)} of pixels changed`);
  const m = JSON.parse(readFileSync(join(out, "game-of-life__stage.json"), "utf8"));
  assert.deepEqual([m.slug, m.preset, m.region, m.frames, m.scale, m.params.birthMin, m.params.seedDensity], ["game-of-life", null, "stage", FRAMES, 1, 3, 0.28]);
  await expectPortReleased(STAGE_PORT);
  await expectPortReleased();
});

test("172 the default output folder is git-ignored", opts, () => {
  const r = spawnSync("git", ["check-ignore", "-q", "captures/game-of-life.mp4"], { cwd: ROOT });
  assert.equal(r.status, 0, "captures/ is ignored");
});

test("172 argument errors are refused before anything starts", opts, async () => {
  const out = tempDir();
  for (const [args, message] of [
    [["--size", "321x200"], /size must be even/i],
    [["--region", "everything"], /unknown region: everything/i],
    [["--fps", "7"], /fps must divide 60/i],
    [["--seconds", "0.25", "--fps", "10"], /whole number of frames/i],
  ]) {
    const r = capture(["game-of-life", ...args, "--out", out], { ...process.env, PATH: "/usr/bin:/bin" });
    assert.notEqual(r.status, 0, args.join(" "));
    assert.match(r.stderr, message);
  }
  assert.deepEqual(readdirSync(out), [], "nothing written");
  await expectPortReleased();
});

test("172 missing ffmpeg fails before anything starts", opts, async () => {
  for (const bin of ["/usr/bin/ffmpeg", "/bin/ffmpeg"]) assert.ok(!existsSync(bin), `${bin} must not exist for this check`);
  const out = tempDir();
  const r = capture(["game-of-life", "--seconds", "1", "--fps", "10", "--size", `${W}x${H}`, "--out", out], { ...process.env, PATH: "/usr/bin:/bin" });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /ffmpeg not found/i);
  assert.deepEqual(readdirSync(out), [], "nothing written");
  await expectPortReleased();
});

test("172 an occupied port is refused and the other listener is left alone", opts, async () => {
  const server = createServer((socket) => socket.end());
  await new Promise((r) => server.listen(PORT, "127.0.0.1", r));
  try {
    const r = capture(["game-of-life", ...SIZE, "--out", tempDir()]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, new RegExp(`port ${PORT}`, "i"));
    assert.equal(await listening(PORT), true, "the listener the script did not start is still there");
  } finally {
    await new Promise((r) => server.close(r));
  }
  await expectPortReleased();
});

test("172 an unknown slug fails with its name, and the server is stopped", opts, async () => {
  const r = capture(["no-such-sim", "--seconds", "1", "--fps", "10", "--size", `${W}x${H}`, "--out", tempDir()]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /unknown slug: no-such-sim/i);
  await expectPortReleased();
});

test("172 an unknown preset fails with its id, and the server is stopped", opts, async () => {
  const r = capture(["game-of-life", "--preset", "no-such-preset", "--seconds", "1", "--fps", "10", "--size", `${W}x${H}`, "--out", tempDir()]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /unknown preset for game-of-life: no-such-preset/i);
  await expectPortReleased();
});
// AUTOMETTA-CONTRACT-END
