# Stage card 238-sorting-brush-size: The Self-Sorting Cells brush is a third of its size, with a Brush size setting

## Metadata

- **Authored:** 2026-12-31
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** medium
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/238-sorting-brush-size
- **Depends on:** 237-sim-loading-spinner
- **Dispatch:** serial
- **Requires GUI:** true
- **Worktree dependencies:** local-copy
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Amendment authority:** decide-and-flag
- **Capabilities:** browser-evidence
- **Pairing rationale:** a narrow change in four known files whose shape a throwaway reference has already proven against the frozen tests, so the worker is Opus 5.6 at medium effort and not a frontier model. Sol 6.1 reruns the browser contracts and the look pack from the other family; its Codex seat starts Vite and Playwright, hence Requires GUI and a local copy of the dependencies. Serial after card 237 because both cards edit `src/app/renderer.ts`.
- **Open decisions:** none
- **Decided (operator, 2026-12-31):** "on self sorting cells the brush size is really large we could make it may be a/3 the siz and perhaps have a setting for it in parameters." Asked whether to card this or make it in chat, he chose to card it. These words supersede his choice of 2026-12-07 on card 205 to keep the brush at its size of that day, and they are the approval for the three re-pins listed under Contract test. The orchestrator chose, for him to confirm before queueing: the setting is a radius in CSS pixels, default 17 (a third of 52), from 4 to 60 so the old size stays reachable, live, in the Damage section.

## Surfacing concern

The brush radius comes from `impulseRadiusCells` in `src/app/renderer.ts`: `max(1, round(52 / cellSize))` cells, meant as 52 CSS pixels. Measured by the orchestrator on 2026-12-31 (headless Chromium Metal, 1440 by 900 at device pixel ratio 1, one click on a paused frame in the Broken cells view):

| Path | Disc today | Radius that area implies |
|---|---|---|
| CPU kernel (`?simulationRenderer=cpu`; tablets and phones) | 8172 pixels at Cell size 3, 8008 at 13 | about 51 CSS pixels |
| GPU engine (the desktop default) | about 25,600 pixels at Cell size 3 | about 90 CSS pixels |

The GPU engine's grid is coarser than `1 / cellSize` on screen, so a radius worked out from `cellSize` is too large there. `HANDOFF.md` has listed this as "sorting brush radius about 90 against 51 CSS px". A third of the intended size only reads as a third on both paths if the radius is worked out from the cells as they are shown.

## Objective

Self-Sorting Cells gains a **Brush size** setting: the radius of the brush in CSS pixels, 4 to 60, default 17. One click breaks a disc of about that radius on screen on both the GPU engine and the CPU kernel, at any Cell size. Changing it applies at once and keeps the run. No other sim's brush changes.

## Visual goal

The operator's words: "the brush size is really large we could make it may be a/3 the siz". On the default view one click in the Broken cells view leaves a small round patch about 34 CSS pixels across, about the width of a fingertip, where today it leaves one about 100 across on a tablet and about 180 on a desktop. A drag leaves a narrow stroke. With Brush size at 52 the patch is the size the tablet shows today.

Failure: a patch that is not round, a patch on the desktop GPU path that is visibly larger than on the CPU path at the same setting, a setting that restarts the run, or any change to another sim's poke.

## Inputs (read these in your own context)

- `src/sims/self-sorting-cells/kernel.ts` (`paramSchema`, `init` and its `liveOnly` test, `applyImpulse`)
- `src/app/renderer.ts` (`impulseRadiusCells`, `configuredCellSize`, `pointerToCell`, `applyPointerImpulse`)
- `src/app/selfSortingGpu.ts` (`applyImpulse`, which already takes a fractional radius; do not change it)
- `docs/audits/2026-09-12-param-groups-before.json` and `src/app/paramGroups.test.cjs` (a snapshot of every sim's parameter sections)
- `e2e/sorting-brush-size-238.contract.spec.ts` and its config (this card's frozen oracle)
- `src/sims/self-sorting-cells/kernel.contract.test.cjs`, `e2e/self-sorting-cells-174.contract.spec.ts`, `e2e/self-sorting-cell-size-205.contract.spec.ts` (frozen oracles of cards 171, 174 and 205, re-pinned for this card)
- `docs/INTERFACE.md` (the `SimKernel` contract; a new parameter is schema content, not shape)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

All files listed here must be modified. Paths are relative to repo root.

1. `src/sims/self-sorting-cells/kernel.ts`: a parameter `{ key: "brushSize", label: "Brush size", type: "number", default: 17, min: 4, max: 60, step: 1, live: true, group: "Damage" }`, placed directly after `frozenKind` in `paramSchema`, with `info` text in British English of at least 20 characters and no en or em dash, saying it is the brush radius in CSS pixels and that a change applies at once and keeps the run. The kernel's behaviour does not depend on it: two runs that differ only in `brushSize` are the same, and an `init` call that changes only `brushSize` keeps the run (it stays out of the `liveOnly` comparison). `selfTest()` still returns true.
2. `src/app/renderer.ts`: in `impulseRadiusCells`, for a kernel whose `paramSchema` declares `brushSize` and whose params carry a finite number above 0 for it, the radius in cells is `max(1, brushSize / p)`, not rounded, where `p` is the width of one cell on screen in CSS pixels (from the canvas's bounding box and the same contain fit `pointerToCell` uses). Every other kernel's radius rule is unchanged, including the `cellSize` rule as the fallback when `brushSize` is absent.
3. `src/app/about.ts`: the self-sorting-cells interaction text says that changing the view, activation rate or brush size keeps the current run; the rest of the sentence and of the About text is unchanged.
4. `docs/audits/2026-09-12-param-groups-before.json`: the self-sorting-cells "Damage" section lists `frozenShare`, `frozenKind`, `brushSize`, so `src/app/paramGroups.test.cjs` passes. No other entry changes.

All four frozen blocks are already committed. Do not edit anything between their markers.

## Constraints

- The `SimKernel` interface shape is unchanged (`docs/INTERFACE.md`).
- No other sim's poke, parameter, preset or grid changes. Built-in presets do not carry `brushSize`; a built-in preset or a remembered setting without it opens at 17. Personal saved presets are out of scope (see Out of scope).
- The kernel's and the GPU engine's `applyImpulse` are unchanged; only the radius handed to them moves.
- The thumbnail and `src/app/thumbnail.ts` are unchanged.
- British English; no em or en dashes in code comments, labels or `info` text. No absolute home-directory paths in committed files.

## Checks

- red: BRUSH_238=1 npx playwright test -c e2e/sorting-brush-size-238.config.ts
- red: npm run build:test && SORTING_171=1 node --test src/sims/self-sorting-cells/kernel.contract.test.cjs
- red: SORTING_174=1 npx playwright test -c e2e/self-sorting-cells-174.config.ts
- red: SORTING_205=1 npx playwright test -c e2e/self-sorting-cell-size-205.config.ts
- green: SORTING_206=1 npx playwright test -c e2e/self-sorting-gpu-206.config.ts
- green: SORTING_207=1 npx playwright test -c e2e/self-sorting-gpu-207.config.ts
- green: npm run verify
- green: scripts/check-contract-test-gate.sh --verify-card docs/stages/238-sorting-brush-size.md

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Sol runs `BRUSH_238=1 npx playwright test -c e2e/sorting-brush-size-238.config.ts` (the config starts its own Vite server on port 5238; 1440 by 900 at device pixel ratio 1; headless Chromium Metal): 8 passed, none skipped, exit 0. The cases, c2 to c4 once on the GPU engine and once on the CPU kernel, are the whole of this criterion:
   - c1: the descriptor is exactly as Deliverable 1 gives it, directly after `frozenKind`; stepping ignores it; a change of it on a running kernel keeps the run.
   - c2: the page runs the engine the case names (`data-simulation-renderer` reads `gpu-self-sorting` on the GPU case only); the control opens at 17; one click breaks 600 to 1400 screen pixels on the default view (Cell size 1 on the GPU engine, 3 on the CPU kernel) and on the Insertion sort preset at 13 (a disc of radius 17 covers 908); no page error.
   - c3: at Brush size 52 one click breaks 5500 to 11,500 pixels (the old CPU size); at 40, 4000 to 6200 (a disc of radius 40 covers 5027); at 4, 9 to 150.
   - c4: setting Brush size to 40 on a running page leaves the iteration count climbing and the control at 40.
   - c5: Game of Life, Gray-Scott and the neural cellular automaton show no Brush size control.
2. Sol runs the three re-pinned contracts: `npm run build:test && SORTING_171=1 node --test src/sims/self-sorting-cells/kernel.contract.test.cjs` passes 13 of 13; `SORTING_174=1 npx playwright test -c e2e/self-sorting-cells-174.config.ts` (port 5274) passes 5 of 5; `SORTING_205=1 npx playwright test -c e2e/self-sorting-cell-size-205.config.ts` (port 5305) passes 5 of 5. Baseline on the base with the re-pins: 171 c1 fails on the schema list, 174 c1 fails on the Damage group, 205 c5 fails at "cellSize 3: disc area" (8172 where at most 1400 is expected).
3. Sol runs the remaining green Checks and reports each command with its exit and its passed, failed and skipped counts. `scripts/check-contract-test-gate.sh --verify-card` also exits 0 for cards 171, 174 and 205.
4. Sol, look pack, judged against the Visual goal in one sentence each: at 1440 by 900, the default view paused in the Broken cells view after one click and after one drag across the middle, on the GPU engine and with `?simulationRenderer=cpu`, and the GPU one again at Brush size 52. Five frames under `state/uat/238-sorting-brush-size/look/`. These frames are the whole of this criterion.
5. Sol reads the diff against the dispatch base and `git status --short` (the candidate is not committed; exclude the harness's `state` link), and checks these named points and no others: only the four claimed paths changed; `src/app/selfSortingGpu.ts`, `src/app/selfSortingShaders.ts` and `src/app/presets.ts` are untouched; the radius rule for kernels without `brushSize` reads as on the base.
6. Operator, not judged by either seat: a look on the iPad and the desktop on the live site after release (reset to defaults first), recorded in `HANDOFF.md`.

**Finish line.** The listed cases, frames and points are the whole of criteria 1, 4 and 5. Anything further the verifier finds goes in `additional_findings` as a proposed follow-up with its reproduction, and fails the stage only if it breaks a listed case or another criterion.

## Regression

The Checks are the regression list. Neighbour suites left out, with reasons. `EASED_225=1 npx playwright test -c e2e/eased-opening-225.config.ts` is a Logistic Mandelbrot suite; this card changes `src/app/renderer.ts` only inside the brush radius rule, which fractals never call. `npm run typecheck` is part of `npm run verify`. The suites that last touched `src/app/about.ts` read the About entries of other sims, and this card changes one sentence of the Self-Sorting Cells entry: `MERGING_EXHIBIT=179 npx playwright test -c e2e/network-merging-179.config.ts`, `NCA_BUTTERFLY=204 npx playwright test -c e2e/nca-butterfly-204.config.ts`, `PICTURE_DISPLAY=214 npx playwright test -c e2e/picture-display-214.config.ts`, `PICTURE_EXHIBITS=203 npx playwright test -c e2e/picture-exhibits-203.config.ts`, `PICTURE_PHOTOGRAPHS=223 npx playwright test -c e2e/picture-photographs-223.config.ts -x`, `TISSUE_EXHIBIT=177 npx playwright test -c e2e/weights-as-tissue-177.config.ts` and `src/sims/neural-cellular-automaton/butterfly-default.contract.test.cjs`. Card 174's contract, which does read this entry, is in the Checks.

## Contract test

- **Test file:** e2e/sorting-brush-size-238.contract.spec.ts
- **Oracle command:** `BRUSH_238=1 npx playwright test -c e2e/sorting-brush-size-238.config.ts` (all 8 skip without the flag)
- **Assertions digest:** sha256:55b9fe06051df873d09bfebf7ed1eed518b0703ea7458f735381d6b581857050
- **Oracle proof:** on the base `d46a80eb5` plus this card's files, with the flag, exit 1: 7 failed and 1 passed. c1 fails at "descriptor" (no `brushSize` in the schema), c2 at the control's value, c3 and c4 at the missing control; c5 passes and guards the other sims. Positive control: a throwaway reference, never committed, beside the carding lane, changed the four claimed paths as the Deliverables say. On it this oracle passed 8 of 8 (discs: GPU 920 and 988 pixels on the default view and the Insertion sort preset, CPU 918 and 988; at Brush size 52 GPU 8502 and CPU 8460; at 40 GPU 5046 and CPU 5022; at 4 GPU 42 and CPU 54), and the re-pinned oracles of cards 171, 174 and 205 passed 13 of 13, 5 of 5 and 5 of 5. Wrong builds of the reference, each caught: a radius worked out from `cellSize` and not from the cells as shown reads 2724 pixels on the GPU engine at the default and 25,580 at 52, failing c2 gpu and c3 gpu; the same rule rounded to whole cells reads 312 pixels at Cell size 13, failing c2; a descriptor without `live` fails c1 and the re-pinned 171 c1.
- **Re-pinned regressions (the operator's words of 2026-12-31 above):** each keeps its own card's marker, and only the listed assertion moved.
  - `src/sims/self-sorting-cells/kernel.contract.test.cjs` (card 171): one row added to `SCHEMA` after `frozenKind`, `["brushSize", "number", 17, 4, 60, 1, _, "Damage"]`. c1's live-flag check names `brushSize` as a third live key. Carried forward: the other 12 cases and every other row.
  - `e2e/self-sorting-cells-174.contract.spec.ts` (card 174): the "Damage" group in c1 lists `frozenShare`, `frozenKind`, `brushSize`. Carried forward: every other expectation in c1 and all of c2 to c5, the brush cases c4 and c5 included, which pass at the new size.
  - `e2e/self-sorting-cell-size-205.contract.spec.ts` (card 205): c5's disc area is 600 to 1400 pixels where it was 5500 to 11,500. Its claim, the same screen area at Cell size 3 as at 13, is carried forward, as are c1 to c4.
  - Old and new digests are recorded on cards 171, 174 and 205 with a dated note.

## Out of scope

Personal saved presets: `src/app/savedPresets.ts` rejects a saved preset that lacks any key of its sim's schema, so a personal preset of Self-Sorting Cells saved before this card no longer validates. That is how every added parameter has behaved since saved presets shipped (card 205's `cellSize` included); the operator is told before queueing and a fix is a card of its own. The brush of any other sim; a brush cursor or outline; drag gaps between pointer events; the paused Broken chart and synchronous metric readback listed beside the brush in `HANDOFF.md`; presets; the essay and the rest of the About text; the four frozen blocks between their markers.

## Budget

- **Worker wall-clock:** 45 minutes
- **Verifier wall-clock:** 60 minutes
- **Spend basis:** 10M tokens per attempt including cached reads, about 1.5M worker and 8.5M verifier, from 227-hybrid-resize, the comparable landed card with the same pair (worker 1.3M and 0.7M, verifier 6.7M to 8.4M a round). The default three-times loop allowance applies. No metered top-ups.

## Dispatch envelope

Run the card's Checks with `scripts/run-checks.sh --out FILE CARD`, repeating the same call while it exits 3; the worker's FILE goes in its temporary directory and the verifier's in its evidence directory. Write `state/envelopes/238-sorting-brush-size.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command with its exit and its passed, failed and skipped counts, and the pixel counts the 238 and 205 oracles log. Run everything in the foreground: never start a background process and wait for it. Missing evidence cannot earn PASS. No commit, push, release or publish by the worker.

## Family-specific notes

Each Playwright config starts its own Vite server (ports 5238, 5274, 5305, and those of the 206 and 207 configs). Check what is listening on a port before its suite and do not stop a server that is already there; leave the operator's servers on 5173 to 5176 alone. Headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the shared Playwright config passes them. Running the suites writes git-ignored output (`.test-build/`, `test-results/`, `state/uat/`); that is not a change to the tree.

## Readiness review

Prepared on 2026-12-31 on this Mac by the orchestrator, on throwaway copies of `dev` at `d46a80eb5` beside the carding lane (`standin-238.diff` and `standin-237.diff` under `state/carding-20261231-viewer/`, this machine only). Headless Chromium Metal.

Claims closure, proven by running: with the kernel and renderer changed, `npm run verify` failed only `src/app/paramGroups.test.cjs`, which led to the third claim (its fixture). Of the flagged contracts that read this sim, `SHIPPED_PRESETS`, `PARAM_PERSISTENCE`, `OPENING_DEFAULTS` and `DOCS_189` read the same on the reference as on the base (5 pass 2 fail, 6 pass, 4 pass, 2 pass 4 fail; the reds are older and unrelated). The three that moved are the re-pins.

Regression rehearsal on the reference with card 237's reference merged in first, as the queue will run them: every command in Checks gave its green result (238: 8 passed; 171: 13; 174: 5; 205: 5; 206: 10; 207: 8; `npm run verify` exit 0), and card 237's contract passed 79 of 79 on the merged copy.

Timing: the 238 oracle takes about 25 s green and about 7 minutes red, because each missing control waits out a 30 s expectation; give the red run a timeout of 15 minutes.

Cold read: GPT-6.1 Sol at high, read-only, on the lane at `d2cda0841` (`state/carding-20261231-viewer/coldread/answer.md`, this machine only). One blocker, personal saved presets, is real, older than this card and named in Out of scope for the operator. Folded in: the About sentence became Deliverable 3; c2 asserts the engine and no longer calls the GPU default "Cell size 3"; c3 gained Brush size 40 against a build right only at the named sizes. It confirmed the radius rule is well defined and that the three re-pins move only what is listed. Left as gaps: a letterboxed canvas (the rule names the contain fit; criterion 5 reads it) and c4's single reading after 600 ms, which a restart that catches up could pass; c1 holds the kernel to keeping its run.

Gaps. No touch viewport is in the frozen cases; tablets and phones run the CPU kernel, which the cpu cases cover at a desktop viewport. A device pixel ratio of 2 is not covered. Drag strokes are judged only in the look pack.

Preparation receipt: strict lint OK; base red, positive control, wrong builds, regression rehearsal on the merged references and one cross-family cold read as above; `autometta card-test` on the admission commit.

## Recovery log

- Never dispatched. On 2026-12-31, with the card prepared and about two hours spent on preparation, the operator said "just do them in chat". The orchestrator landed the reference change on `dev` at `c68ddae11` the same day; no worker or verifier ran. On that commit this card's contract passed 8 of 8, with the re-pinned contracts of cards 171, 174 and 205 at 13, 5 and 5, and `npm run verify` exited 0. The look pack and the diff reading in the criteria were not done by a second seat. The operator's look is owed.
