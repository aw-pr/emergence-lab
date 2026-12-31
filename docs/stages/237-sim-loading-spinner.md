# Stage card 237-sim-loading-spinner: Every sim shows the spinner until its first picture is drawn

## Metadata

- **Authored:** 2026-12-31
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** medium
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/237-sim-loading-spinner
- **Dispatch:** serial
- **Requires GUI:** true
- **Worktree dependencies:** local-copy
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Amendment authority:** decide-and-flag
- **Capabilities:** browser-evidence
- **Path claims:** src/app/simView.ts, src/app/renderer.ts, src/app/styles.css
- **Pairing rationale:** a narrow change in three known files whose shape a throwaway reference has already proven against the frozen test, so the worker is Opus 5.6 at medium effort and not a frontier model. Sol 6.1 reruns the browser contract in both engines and the regressions from the other family; its Codex seat starts Vite and Playwright, hence Requires GUI and a local copy of the dependencies.
- **Open decisions:** none
- **Decided (operator, 2026-12-31):** "can we make sure we have a spinner on loading for all syms. There was a blank delay on ipad on boids that was long enough to need a spinner for exameple." Asked whether to card this or make it in chat, he chose to card it.

## Surfacing concern

Only the Logistic Mandelbrot shows a loading spinner (`.sim-view__build-spinner`, shown by `src/app/styles.css` while the canvas carries `data-orbit3d-build="building"`). Every other sim shows its page with an empty canvas while two things happen: the kernel module is fetched, and then the renderer is built in one blocking step.

Measured by the orchestrator on 2026-12-31 (production build, headless Chromium Metal, Apple M2 Max): from the canvas appearing to its first draw call took 93 to 299 ms on a desktop viewport over 21 sims (Boids 142 ms, Lorenz 299 ms), and 188 to 354 ms on a tablet viewport at four times CPU slowdown (Boids 354 ms). In each case one long task covers nearly all of the gap, so nothing can be painted during it. The operator saw a longer blank on a real iPad on Boids, where the kernel also arrives over the network.

## Objective

On every sim page the existing spinner is on screen from the moment the page's layout appears until the sim's first frame has been drawn, and is then hidden. A kernel that fails to load shows the error and no spinner. The Logistic Mandelbrot keeps its present rule on top: its spinner stays until its whole picture is built.

## Visual goal

The operator's words: "make sure we have a spinner on loading for all syms". Opening any sim on a slow device shows the same small ring spinner in the middle of the stage, turning, where the empty canvas is today. It fades out as the picture appears and never sits over a running sim.

Failure: an empty stage with no spinner while a sim loads; a spinner that stays over a drawn, running sim; a spinner beside the load error; a second spinner or a different one for some sims.

## Inputs (read these in your own context)

- `src/app/simView.ts` (`renderSimView` from `buildLayout` to `new Renderer`, the `loadKernel` error path, `nextPaint`, and where `buildLayout` creates the spinner)
- `src/app/renderer.ts` (`drawFrame`, which hands every frame to the backend)
- `src/app/styles.css` (the "Orbit build spinner" block)
- `src/app/webglRenderer.ts` (only the lines that set and delete `canvas.dataset.orbit3dBuild`; do not change them)
- `e2e/sim-loading-spinner-237.contract.spec.ts` and its config (this card's frozen oracle)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

All files listed here must be modified. Paths are relative to repo root.

1. `src/app/simView.ts`: the page asks for the spinner as soon as the layout is built, for every sim, and by the time the renderer is constructed at least two animation frames have passed with the spinner asked for (so it has been painted before the blocking build). A kernel load failure withdraws the spinner before the error is shown. The spinner element stays the one `.sim-view__build-spinner` that `buildLayout` creates, a later sibling of the canvas; its `aria-label` becomes `Loading`.
2. `src/app/renderer.ts`: the first frame handed to the backend withdraws the spinner.
3. `src/app/styles.css`: the spinner shows for the new loading state as well as for `data-orbit3d-build="building"`, with the same look, fade and reduced-motion rule as today.

The reference used a canvas attribute (`data-sim-load="loading"`) set in `buildLayout`, deleted at the end of `Renderer.drawFrame` and in the load-error path, one extra CSS selector, and `await nextPaint()` before `new Renderer` for every render mode. The frozen test does not name the attribute; another mechanism that passes is acceptable.

The frozen block is already committed. Do not edit anything between its markers.

## Constraints

- One spinner element and one look. No new text, no progress bar, no change to the gallery or the preset library.
- `data-orbit3d-build` and everything that sets, reads or deletes it are unchanged, and the Logistic Mandelbrot's spinner still stays until its picture is complete (criterion 1, case c4, and the Regression suites).
- No sim's parameters, defaults, kernels or backends change. `src/app/mount.ts` and `src/app/element.ts` are unchanged.
- The wait before the renderer is built is at most two animation frames beyond what the kernel load already took.
- British English; no em or en dashes in code comments or labels. No absolute home-directory paths in committed files.

## Checks

- red: SPINNER_237=1 npx playwright test -c e2e/sim-loading-spinner-237.config.ts
- green: npm run verify
- green: scripts/check-contract-test-gate.sh --verify-card docs/stages/237-sim-loading-spinner.md

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Sol runs `SPINNER_237=1 npx playwright test -c e2e/sim-loading-spinner-237.config.ts` (the config starts its own Vite server on port 5237; 1440 by 900 at device pixel ratio 1; headless Chromium Metal and Playwright WebKit): 79 passed, none skipped, exit 0. Baseline on the base: exit 1, 74 failed and 5 passed. The cases are the whole of this criterion:
   - c0: the test's list of 25 sims is every sim the lab registers on the dev server.
   - c1, each sim, both engines: with the kernel module held back, the spinner is on screen (Chromium: at least 150 pixels inside its box change when it alone is hidden; WebKit: the page reports it visible at 0.5 opacity or more, because Playwright cannot take a WebKit screenshot while a module request is held); once the module is released the spinner goes, stays gone for half a second, the canvas shows a picture and the page logs no error.
   - c2, each sim, Chromium: at the renderer's first `getContext` call the spinner has been asked for over at least two animation frames.
   - c3, both engines: with the kernel request aborted, "Failed to load" is shown and the spinner is gone and stays gone.
   - c4, Chromium: on the Logistic Mandelbrot the spinner is asked for in every frame in which the canvas reads `data-orbit3d-build="building"`, and goes afterwards.
2. Sol runs the green Checks and the Regression commands and reports each command with its exit and its passed, failed and skipped counts.
3. Sol, look pack, judged against the Visual goal in one sentence each: with Chromium DevTools protocol CPU slowdown 6 and the kernel request delayed by 1.5 s, a frame of Boids and of Gray-Scott taken 1 s after navigation (spinner on an empty stage) and 3 s after the kernel is released (picture, no spinner), saved under `state/uat/237-sim-loading-spinner/look/`. These four frames are the whole of this criterion.
4. Sol reads the diff against the dispatch base and `git status --short` (the candidate is not committed; exclude the harness's `state` link), and checks these named points and no others: only the three claimed paths changed; `src/app/webglRenderer.ts` is untouched; the spinner is still one element created in `buildLayout` after the canvas.
5. Operator, not judged by either seat: a look on the iPad on the live site after release, Boids first, recorded in `HANDOFF.md`.

**Finish line.** The listed cases, frames and points are the whole of criteria 1, 3 and 4. Anything further the verifier finds goes in `additional_findings` as a proposed follow-up with its reproduction, and fails the stage only if it breaks a listed case or another criterion.

## Regression

Sol and the worker run `npm run verify` (exit 0). Sol also runs, one at a time, each on a server its own config starts with reuse off; these are the suites that read the spinner or wait on the build attribute:

- `RESIZE_227=1 npx playwright test -c e2e/hybrid-resize-227.config.ts` (port 5427): 6 passed.
- `CASCADE_234=1 npx playwright test -c e2e/hybrid-cascade-234.config.ts` (port 5434): 7 passed.
- `EASED_225=1 npx playwright test -c e2e/eased-opening-225.config.ts`: as on the base (rehearsal result below).
- `SMOOTH_226=1 npx playwright test -c e2e/hybrid-smooth-226.config.ts` (port 5426): recorded, not judged by a scheduled seat. Its frame timings miss under launchd on code that passes from a terminal (card 235, criterion 3); the orchestrator runs it from a terminal on the landed commit.

Any other failure in the judged commands fails the stage.

## Contract test

- **Test file:** e2e/sim-loading-spinner-237.contract.spec.ts
- **Oracle command:** `SPINNER_237=1 npx playwright test -c e2e/sim-loading-spinner-237.config.ts` (all 79 skip without the flag)
- **Assertions digest:** sha256:749244141ec4eb743308fe48c5556f64e5f2fce8a2c9c310cf2ea9b6edcde4a0
- **Oracle proof:** on the base `d46a80eb5` plus this card's files, with the flag, exit 1: 74 failed and 5 passed. Every c1 fails at "spinner on screen while the kernel is held" (0 pixels in Chromium) and every c2 but the Logistic Mandelbrot's at "frames with the spinner asked for before the renderer's first context" (0 where at least 2 is expected); c0, the Logistic Mandelbrot's c2, both c3 and c4 pass and guard what exists. Positive control: a throwaway reference, never committed, beside the carding lane, changed the three claimed paths as the Deliverables describe; on it the oracle passed 79 of 79 twice (2.9 and 3.4 minutes). Wrong builds of the reference, each failing the case that guards it: the spinner never withdrawn after the first frame fails c1 at "spinner gone after the first frame"; the load-error path not withdrawing it fails c3; the spinner asked for only immediately before the renderer is built fails c1 and c2.

## Out of scope

Shortening any sim's load; the cloud-geometry arrival and the other Logistic Mandelbrot load gains listed in `HANDOFF.md`; a spinner on the gallery or the preset library; the embed in Promo Flow beyond what `renderSimView` already gives it; Boids draw cost on the iPad; the frozen block between its markers.

## Budget

- **Worker wall-clock:** 45 minutes
- **Verifier wall-clock:** 60 minutes
- **Spend basis:** 10M tokens per attempt including cached reads, about 1.5M worker and 8.5M verifier, from 227-hybrid-resize, the comparable landed card with the same pair (worker 1.3M and 0.7M, verifier 6.7M to 8.4M a round). The default three-times loop allowance applies. No metered top-ups.

## Dispatch envelope

Run the card's Checks with `scripts/run-checks.sh --out FILE CARD`, repeating the same call while it exits 3; the worker's FILE goes in its temporary directory and the verifier's in its evidence directory. Write `state/envelopes/237-sim-loading-spinner.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command with its exit and its passed, failed and skipped counts. Run everything in the foreground: never start a background process and wait for it. Missing evidence cannot earn PASS. No commit, push, release or publish by the worker.

## Family-specific notes

The browser contract takes about 3 minutes green and 6 minutes red, so give its command a timeout of at least 15 minutes. Check `lsof -nP -iTCP:5237 -iTCP:5427 -iTCP:5434 -iTCP:5426 -sTCP:LISTEN` before a browser suite and do not stop a server that is already there; leave the operator's servers on 5173 to 5176 alone. Headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the shared Playwright config passes them. Running the suites writes git-ignored output (`test-results/`, `state/uat/`); that is not a change to the tree.

## Readiness review

pending

## Recovery log
