# Stage card 172-capture-script: one command turns a sim and a built-in preset into an MP4 and a GIF for a post

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Verifier change:** GPT-6.2 Sol to GPT-6.1 Sol on the operator's fleet decision of 30 November 2026.
- **Base branch:** dev
- **Run branch:** autometta/172-capture-script
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Path claims:** scripts/capture-sim.mjs, .gitignore
- **Dispatch:** serial
- **Pairing rationale:** a small, well-specified Node script built on two patterns the repo already has (`scripts/capture-boids-flow.mjs` and `scripts/generate-thumbnails.mjs`), with a frozen Node test as the whole acceptance, so the mid Claude tier works it. The cross-family Codex coding tier verifies by running the frozen test and reading the script; nothing here is a look to judge. Requires GUI because the verifier's run of the test launches headless Chromium, which aborts in the Codex sandbox without it.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-27; findings folded in.
- **Decided (orchestrator, 2026-11-27, for the operator to revisit):** (a) by default a capture shows the sim's canvas only (no bar, legend, pills, panel tab, hint, chart or exit control), and `--region stage` shows the stage element instead, the canvas with whatever sits on it (legend, and the metrics chart once card 170 has landed), decided by the operator through the coordinator on 2026-11-27 so a post about the sorting or weights demo can carry its curve; (b) the page runs at twice the output size (`--scale 2`) and ffmpeg downscales, so a 640x400 GIF shows the 1280x800 desktop look rather than a crowded small-window grid; (c) the simulation advances at 60 rendered frames per simulated second, the 60 Hz display a visitor sees, and `--fps` must divide 60; (d) the defaults are 6 seconds, 20 frames a second, 640x400, output in `captures/`.

## Surfacing concern

Every Substack post this week carries a short GIF preview and a link to the live page (`docs/plans/2026-11-26-levin-emergence-week.md`, "Publishing workstream"; Substack cannot run custom code). No GIF or MP4 tooling exists in the repo. `scripts/capture-boids-flow.mjs` already shows the pieces: headless Chromium with `--use-angle=metal --enable-gpu`, an init script that replaces `requestAnimationFrame` with a gate the script releases one frame at a time, a style that hides everything but the canvas, a seeded preset store, and canvas screenshots at exact steps. `scripts/generate-thumbnails.mjs` shows how a script starts and stops its own Vite server. `ffmpeg` 9.0.2 is installed at the system level (`/opt/homebrew/bin/ffmpeg`, with `ffprobe`); `gifski` is not; ffmpeg 9 has dropped `-vsync` (use `-fps_mode`).

Deep links do not help today: `#/<slug>?preset=<id>` resolves only saved and trial presets, so a built-in preset id shows "Preset unavailable" (`src/app/router.ts`, `src/app/simView.ts`). Card 183 changes that later; this card must not rely on it. A built-in preset is applied through the page's own "Kernel preset" select in the parameters panel (`src/app/controls.ts`, `buildKernelPresetRow`: its option values are the ids in `src/app/presets.ts`), or by seeding a saved preset the way `capture-boids-flow.mjs` does.

Scratch probe, 2026-11-27, `4a270fcf4` (throwaway, not in the repo): a Playwright page on its own Vite server, viewport 640x400 with the screen equal to it (so the standalone page is immersive and the canvas fills the window), the canvas-only style, an rAF gate handing the app synthetic timestamps 1/60 s apart, the Game of Life "Dense ash" preset chosen through the Kernel preset select, a screenshot every 6 ticks, then `ffmpeg -framerate 10 -i frame-%04d.png -vf scale=320:200:flags=lanczos -c:v libx264 -pix_fmt yuv420p -r 10 -movflags +faststart out.mp4` and `ffmpeg -framerate 10 -i frame-%04d.png -vf "scale=320:200:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3" -loop 0 out.gif`. `ffprobe -count_frames` read 20 frames at 320x200 from each (h264 yuv420p for the MP4); both played. Frames 0 and 10 differed in 77% of pixels by more than 16 grey levels, frames 9 and 19 in 50%; 19 to 23% of pixels were brighter than 64, with about 220 grey levels. The same probe on Gray-Scott (GPU-stepped, "Coral") also gave 20 frames at the requested size with the pattern visibly growing, so the gate works for GPU engines too. Five captures of Game of Life gave byte-identical frames (observed; the cause was not isolated, so nothing relies on it).

## Objective

`node scripts/capture-sim.mjs <slug> [options]` writes a short MP4 and GIF of a sim, optionally on one of its built-in presets, with an exact frame count at the requested size, ready to drop into a post. It starts and stops its own server and browser, and fails clearly when it cannot do the job.

## Inputs (read these in your own context)

- `scripts/capture-boids-flow.mjs` (the rAF gate in `instrument`, `HIDE_UI`, the launch arguments) and `scripts/generate-thumbnails.mjs` (server start and stop)
- `src/app/presets.ts` (`presetsFor`), `src/app/registry.ts` (`findEntry`, `REGISTRY`), `src/app/controls.ts` (`buildKernelPresetRow`, `applyParams`), `src/app/persistence.ts` (`el:values:<slug>`)
- `src/app/renderer.ts` (`tick`: dt comes from the rAF timestamp), `src/app/simView.ts` (`updateImmersive`: a window equal to the screen is immersive)
- `scripts/capture-sim.contract.test.mjs` (the frozen oracle)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `scripts/capture-sim.mjs`, an ES module run with `node`. Usage: `node scripts/capture-sim.mjs <slug> [--preset <id>] [--region canvas|stage] [--seconds <n>] [--fps <n>] [--size <W>x<H>] [--out <dir>] [--port <n>] [--scale <n>]`. Defaults: no preset, region `canvas`, 6 seconds, 20 frames a second, 640x400, `captures/` under the repo root, port 5272, scale 2. In this order, each failure writing one line to stderr and exiting non-zero:
   1. Arguments: a slug is required; `--region` is `canvas` or `stage` (anything else: a message containing `unknown region: <value>`); `--size` is two positive even integers (odd: a message containing `size must be even`); `--fps` divides 60 (otherwise a message containing `fps must divide 60`); `--seconds` times `--fps` is a whole number of at least 2 (otherwise a message containing `whole number of frames`); `--scale` is an integer from 1 to 4. These checks need nothing on `PATH`.
   2. `ffmpeg` (looked up on `PATH`) must run, before any server or browser starts; otherwise a message containing `ffmpeg not found`.
   3. Check that nothing answers on the port; if anything does, refuse with a message containing `port <n>` (for example `port 5272 is in use`) and leave that listener alone. The script never talks to a server it did not start. Then start its own Vite server (`npm run dev -- --host 127.0.0.1 --port <port> --strictPort`) from the repo root, and headless Chromium with `--use-angle=metal --enable-gpu`. The slug must be in the app's registry (`unknown slug: <slug>` otherwise) and the preset among `presetsFor(slug)` ids (`unknown preset for <slug>: <id>` otherwise), both checked in the page against the app's own modules, not a copied list.
   4. Open `#/<slug>` in a context whose viewport and screen are both the output size times the scale, at device pixel ratio 1, so the standalone page is immersive and the canvas fills the window. Apply the preset through the page's Kernel preset select (or a seeded saved preset); never through a `?preset=` deep link.
   5. Fixed cadence: an init script, installed before any app script runs, gates `requestAnimationFrame` from the start of the document, so the app receives no frame until the script releases one, and serves `performance.now()` from the same synthetic clock, so every released tick, the first included, hands the app a time step of exactly 1/60 s (the renderer seeds its first step from `performance.now()` when it starts playing). The first counted tick is the first one released after the page reports a render size and the preset has been applied (applying a preset re-initialises the kernel synchronously); nothing is released before that. Frame k (from 0) of the output is the page after `(k + 1) * 60 / fps` counted ticks. Capture exactly `seconds * fps` frames. With `--region canvas` each frame shows the canvas only; with `--region stage` it shows the `.sim-view__stage` element and everything inside it (canvas, legend, any chart or HUD in the stage) and nothing outside it: the bar, the parameters panel, its tab and the hint, and in the immersive layout the exit control and the parked drawer with its handle, which are siblings of the stage painted over it, are all hidden for the capture by the same capture-only style that leaves the canvas alone in `canvas` mode (it hides everything, then shows the canvas, or the stage and its contents). Either way the frame fills the output size.
   6. Encode with ffmpeg: the MP4 as H.264, `yuv420p`, at the requested size and frame rate with `-movflags +faststart`; the GIF at the requested size, looping, with a generated palette. Names: `<slug>[__<preset>][__stage]` plus `.mp4`, `.gif` and `.json` (the preset part only with a preset, `__stage` only for the stage region), so the two regions never share a name. A file of the same name already in `--out` is replaced. Frames go to a temporary folder outside the repo, removed afterwards; `--out` ends up holding only those three files.
   7. The `.json` manifest: `slug`, `preset` (or `null`), `region`, `scale`, `seconds`, `fps`, `frames`, `width`, `height` and `params`, the sim's parameter values read back from the page after the preset is applied (for example from the panel's inputs or the page's stored values), never copied from `presets.ts`.
   8. On success and on every failure after step 3 has begun, close the browser and stop the server it started, and wait for the server to exit before the script exits, so the port is free for the next run.
2. `.gitignore`: one line ignoring `captures/` (with a short comment). Nothing captured is ever committed.

## Constraints

- Nothing under `src/` changes; the script drives the app as a visitor would, plus the rAF gate and the canvas-only style.
- No new dependency: `@playwright/test` and Node built-ins only, plus the system `ffmpeg`.
- Never use ports 5173 or 5174, and never reuse or stop a server the script did not start.
- No absolute home-directory paths in committed files. British English; no em or en dashes.
- Do not edit `scripts/capture-sim.contract.test.mjs`.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with 0 failures. Baseline note only (totals move as other cards land): planning base `4a270fcf4`, 2026-11-27: exit 0, 526 tests, 443 pass, 0 fail, 83 skipped. `npm test` does not walk `scripts/`, so the oracle is not part of it.
2. Worker and verifier: `CAPTURE_172=1 node --test scripts/capture-sim.contract.test.mjs`, run from the repo root, passes all 11 tests with no skips. It captures Game of Life on "Dense ash" for 2 s at 10 frames a second at 320x200 into a temporary folder and checks: the three files exist and are non-empty and are the only files written; the MP4 is H.264 `yuv420p`, 320x200, exactly 20 frames by `ffprobe -count_frames` at a frame rate of 10/1, with `moov` before `mdat` (faststart); the GIF is 320x200 with more than one frame and a NETSCAPE2.0 looping block; frames 0 and 10, and 9 and 19, each differ in at least 5% of pixels by more than 16 grey levels, and frames 0, 10 and 19 each have at least 2% of pixels brighter than 64 and at least 16 grey levels; the manifest's fields (region `canvas`, scale 2) and the preset's parameter values (B3/S23, seed density 0.4); a second capture with `--region stage --scale 1 --port 5372` and no preset gives `game-of-life__stage.*` with the same media checks, frames 0 and 10 differing in at least 5% of pixels, and a manifest with region `stage`, scale 1, preset `null` and the kernel's default seed density 0.28 (it does not assume a chart exists); `captures/` is git-ignored; with `PATH` cut to `/usr/bin:/bin`, an odd size, an unknown region, an fps of 7 and 2.5 frames are each refused with their message and nothing written, and a run needing ffmpeg is refused with `ffmpeg not found`; a listener the test holds on 5272 makes the script refuse with `port 5272` and is still there afterwards; an unknown slug and an unknown preset each exit non-zero with their message; and ports 5272 and 5372 refuse connections within 20 s after every run (a probe error other than a refused connection fails the test). Temporary folders are made only inside running tests and removed at the end. Nothing measures how long a capture takes. Planning base: 11 of 11 fail (see Oracle proof); without the flag all 11 skip.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/172-capture-script.md` exits 0. Planning base, with this card committed: exit 0 ("combined card and worktree check PASS").
4. Verifier: run `node scripts/capture-sim.mjs game-of-life --preset dense-ash --seconds 2 --fps 10 --size 320x200 --out <a new temporary folder outside the repo>`, decode frame 10 into the same folder with `ffmpeg -i <mp4> -vf "select=eq(n\,10)" -frames:v 1 <folder>/frame-10.png`, and confirm it shows only the sim's canvas, with no app chrome; then the same with `--region stage` added and a second new folder, and confirm frame 10 shows the canvas with its legend and nothing outside the stage. One sentence of evidence each.
5. Verifier, code read: the checks run in the order of deliverable 1, the ffmpeg check before any process starts; slug and preset are checked against the app's modules in the page; the preset is applied through the page, not the deep link; the two regions differ only in what is left visible; the manifest's `params` are read back from the page; server and browser are stopped on every exit path and the script waits for its server to exit; the temporary frame folder is removed; the first tick's time step is 1/60 s as in deliverable 1 step 5; an existing output file is replaced; and, not asserted by the oracle (cold read), the encoded cadence matches the simulated one, a stage frame shows no exit control or drawer, and `--scale 2` really renders at twice the output size.
6. Verifier scope: apart from the `state` path the dispatch creates, `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list only the claimed files, `scripts/capture-sim.mjs` and `.gitignore` (the run tree is uncommitted, so they show as untracked and modified). No frozen block changes. The verifier edits no tracked file and runs no git command that writes; the oracle itself uses only the read-only `git check-ignore`.

**Finish line (operator's fleet instruction, 30 November 2026).** Criterion 4 is the two runs it names (`game-of-life`, preset `dense-ash`, 2 seconds at 10 fps, 320x200, without and with `--region stage`), frame 10 of each. Criterion 5 is judged by reading the code, diff or text for the items it names, one sentence each: the verifier builds no fixture and runs no input, viewport or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the worker's tests. That includes the cadence, stage-frame and `--scale 2` items, which are read, not run. These cases are the whole of criteria 4 and 5; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** scripts/capture-sim.contract.test.mjs
- **Oracle command:** `CAPTURE_172=1 node --test scripts/capture-sim.contract.test.mjs` (all 11 skip without the flag)
- **Assertions digest:** sha256:eb55d77687027567de3acb9f9325cbb379f248fb5c78e6eb7e4102f63b2efa80
- **Oracle proof:** on `4a270fcf4`, 2026-11-27, 12 of 12 fail: eleven at "scripts/capture-sim.mjs exists" and one at "captures/ is ignored". Without the flag all 12 skip. Positive side: a throwaway reference script (about 125 lines, never committed) with the `.gitignore` line passed 12 of 12 (78 s for the first ten-test version on a loaded machine, 11 s for this one on a quieter one); its canvas frame 10 showed only the Game of Life canvas, its stage frame 10 the canvas with the "Alive" legend at the bottom left, and its manifest read back B3/S23 at seed density 0.4 from the page's stored values merged over the kernel's defaults. Its first run failed at a 30 s wait for the canvas: it had checked the slug on `/` and then changed only the hash under the rAF gate; loading `about:blank` before the sim's URL cleared it (cause not isolated; see Risks). The 5% frame-difference floor sits ten times under the 50% to 77% measured; the brightness and grey-level floors are about a tenth of what was measured. Re-freeze (orchestrator, 2026-11-27, before queueing): previous digest `sha256:9d6a514fb669c3dccb0b77c900ae875e56b03e44119affe45d13c2afd670866d`; added the `--region stage` capture test, the unknown-region refusal and `region` in the manifest, at the operator's request; nothing else changed. Re-freeze for the cold read (orchestrator, 2026-11-27): previous digest `sha256:237c42cda4ffef447440a3e9ec944e4993e94d69c59976027c439a87c4d44340`. Now 11 tests: added the MP4 frame rate, faststart and GIF looping checks, `scale` in the manifest, the stage capture at `--scale 1 --port 5372` named `game-of-life__stage.*` with its default parameters, the fps and frame-count refusals (with odd size and unknown region, all with `PATH` cut), an occupied-port refusal, a port probe that fails on any error but a refused connection, and temporary folders made only inside running tests and removed afterwards. On `4a270fcf4`: 11 of 11 fail (ten at "scripts/capture-sim.mjs exists", one at "captures/ is ignored"); 11 skip without the flag; no temporary folder is left. The reference, updated to refuse a busy port before starting Vite, to serve `performance.now()` from the gate's clock, to suffix `__stage` and to record `scale`, passed 11 of 11 in 70 s. A first try of that run used port 5299 for the custom-port check, found another lane's server already on it, and the old reference talked to that server instead of refusing: hence 5372 and the busy-port rule.

## Out of scope

Built-in presets in deep links (card 183); any region beyond `canvas` and `stage`, or capturing chrome outside the stage; audio, captions, cropping or a pan or zoom during a capture; uploading anywhere or touching a post; a seed option; other sims' kernels, defaults, presets and thumbnails; `scripts/generate-thumbnails.mjs` and `scripts/capture-boids-flow.mjs` (read them, do not change them); `docs/INTERFACE.md`; the publish scripts (`publish:site`, `scripts/publish-*.sh`, `scripts/deploy.sh`), any deploy or push, and anything in promo-flow. Nothing in this run publishes.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** about 10M tokens an attempt (Opus worker and Sol verifier, from this repo's cost log), five attempts at most.

## Risks

- A screenshot may catch the canvas before the compositor presents the last drawn frame; the probe's screenshots after a gated tick were correct for a CPU and a GPU sim, but check two consecutive frames differ on a moving sim.
- Observed, cause not isolated: under the rAF gate, opening `/` and then changing only the hash to `#/<slug>` left the reference waiting 30 s for the canvas's render size. Loading the sim's URL as a fresh document (after `about:blank`) worked.
- Killing `npm run dev` can leave Vite running in a child process; stop the whole process group and wait for it, or the next run's `--strictPort` fails.
- The machine is loaded; a capture can take a minute. Nothing asserts its speed.

## Dispatch envelope

Write `state/envelopes/172-capture-script.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes` and `worker_identity`. Return the exact commands and exits, the ffmpeg command lines used, how the preset is applied and how the parameters are read back, and the path of one sample frame you looked at. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Workers make no commits. Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Family-specific notes

Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/172-capture-script/`); that is expected, is not a change to the tree, and both seats may do it.

Run browser checks headless by default (WebGL2 works headless on this machine through ANGLE Metal). Go headed only if a criterion cannot be met headless, and batch such checks into one launch. Start your own Vite server on the port this card names with `--strictPort`; never reuse or stop a server you did not start, and never use 5173 or 5174.

Both roles need a browser, and this card declares Requires GUI. The operator's look server on port 5174 serves the primary checkout; leave it alone. The script starts its own server on 5272 from the run worktree, and the oracle's custom-port run uses 5372; check `lsof -nP -iTCP:5272 -sTCP:LISTEN` and the same for 5372 before a run and stop only a server you started. Other lanes' servers sit on nearby ports (5299 was taken by another worktree on 2026-11-27), which is why the script refuses a busy port rather than talking to it. Do not edit a source file while a capture is using the dev server: Vite reloads the page under it.

## Readiness review

Baselines on `4a270fcf4`, 2026-11-27: `npm run verify` exit 0; the oracle 11 of 11 red, 11 of 11 skipped without the flag. `npm test` walks only `src/sims`, `src/app` and `e2e/harness` (`scripts/run-kernel-tests.cjs`), so the oracle runs by its own command. Neither `/usr/bin/ffmpeg` nor `/bin/ffmpeg` exists on this machine, which the missing-ffmpeg test relies on and asserts. Claims closure: no existing file imports or names `scripts/capture-sim.mjs`; `.gitignore` gains one line.
