# Stage card 205-self-sorting-cell-size: Self-sorting cells open at three points a cell, with a Cell size setting, and the insertion presets stay coarse

## Metadata

- **Authored:** 2026-12-07
- **Orchestrator:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Worker:** GPT-6.2 Sol <gpt-6-2-sol@local>
- **Verifier:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Base branch:** dev
- **Run branch:** autometta/205-self-sorting-cell-size
- **Worker effort:** medium
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Path claims:** src/sims/self-sorting-cells/kernel.ts, src/app/renderer.ts, src/app/qualityProfiles.ts, src/app/presets.ts, docs/audits/2026-09-12-param-groups-before.json
- **Dispatch:** serial
- **Pairing rationale:** a narrow change across five known files whose exact shape a throwaway reference has already proven against the frozen tests, so a Codex coding-tier worker at medium effort fits. The worker needs a browser for the two Playwright contracts, hence Requires GUI. The Claude verifier judges the look pack (three point cells, crisp, the brush footprint) as well as the contracts, which is judgement as much as evidence.
- **Open decisions:** none
- **Cold read:** GPT-6.1 Sol, read-only, 2026-12-07 (`state/carding-2026-12-07/coldread/c205.md`). Its blocker, the brush shrinking to about half its on-screen radius, went to the operator, who chose to keep today's size (Deliverable 2, oracle c5). Its weak-oracle points folded in: the oracle now checks a restart when the grid comes out the same size and checks the grid's aspect. Left to criterion 6 and code reading: the wording of the info text and invalid `cellSize` values, which the schema's min and max already bound in the panel.
- **Decided (operator, 2026-12-07):** asked "on the self sorting cells can we increase the resolution to the point they are pixels? whats would that be like for performance?", then, put the measurements in this card's Surfacing concern, chose in order: a GPU version as well (card 206, opt-in behind `?simulationRenderer=gpu`, then card 207 makes it the default after a side-by-side look, the Boids pattern); one cell per CSS pixel on the GPU path once it is the default; a **Cell size** setting rather than more activations for insertion sort, because insertion sort cannot finish in minutes on a fine grid on either path; **3** points a cell for bubble, selection, mixed and broken-cell presets and **13** (today's size) for insertion sort and repeated values; and the frozen tests of cards 171 and 174 **re-pinned in place** rather than superseded, approving the exact scope listed under Contract test (the grid bounds, the crispness bound 0.7 to 0.6 and one title, beyond adding `cellSize`). Told that the brush, at least 4 cells and 3 per cent of the grid, would break a disc about half today's radius on screen at 3 point cells, he chose to **keep today's on-screen brush size**. For card 206 he chose to put **all three rules on the GPU**, insertion included, although insertion gains no speed there.

## Surfacing concern

Self-sorting cells opens at `computeScale` 0.075 (`src/app/qualityProfiles.ts`), about 144 by 81 cells on a 1920 by 1080 window and 108 by 64 at the 1440 by 900 test viewport. The operator wants it much finer. Each grid row is one array being sorted, so finer cells also mean longer rows.

Measured by the orchestrator on 2026-12-07 (the CPU kernel alone in Node v26, Apple M2 Max, default 0.25 activations a cell; the machine was shared, so single-step times are noisy and the early unsorted frames cost more than the later ones):

| Grid | A `step()` call | Frames to sorted at 60 a second |
|---|---|---|
| 144 by 81 (today) | 0.2 ms | bubble 668 (11 s), selection 1121, insertion preset 1394 |
| 640 by 360 (3 points a cell on a 1080p window) | bubble 3 to 4 ms, opening frames included (three seeds, re-measured; one run under heavy load read up to 11 ms); selection 2 to 6 ms | bubble 2771 (46 s), selection 5375 (90 s), mixed 6810, broken-cell presets 2814 and 5181 |
| 1920 by 1080 (pixels) | bubble 34 ms, insertion 15 ms, selection 8 ms | bubble about 8600, insertion about 3.8 million (about 18 hours) |

Bubble and selection take a number of frames proportional to the row width. Insertion takes a number proportional to its square, because an insertion cell moves only when every cell to its left is already sorted. At 576 cells a row, insertion sort at the slider's maximum of 4 activations still needed 21,401 frames (about 6 minutes) at 22 ms a step. So the insertion presets keep today's cell size, and a Cell size setting lets the operator choose.

## Objective

Self-sorting cells gains a **Cell size** setting: how many CSS pixels each cell takes across, 1 to 16, default 3. The compute grid follows it (one cell per `cellSize` CSS pixels, still capped by the resolution preset's cell budget). The page opens at 3 points a cell (480 by 285 at the 1440 by 900 test viewport); the Insertion sort and Repeated values presets open at 13. Every other sim's grid is unchanged.

## Visual goal

The operator's words: "increase the resolution to the point they are pixels". On the default view at 3 points a cell, rows read as fine, crisp horizontal streaks of colour that visibly smooth into gradients, not as blocks. Each cell is a hard-edged 3 by 3 point square with no smoothing between cells. The brush breaks a disc of about the same size on screen as today's (radius about 52 points), now made of many more, finer cells. The Insertion sort preset looks as it does today.

Failure: smoothed or blurred cells, a grid that is not 3 points a cell, a brush disc that is far smaller on screen than before, or any change to another sim. A frame that shows one of these is a FAIL even when the numbers pass.

## Inputs (read these in your own context)

- `src/sims/self-sorting-cells/kernel.ts` (`paramSchema`, `init` and its `liveOnly` test)
- `src/app/renderer.ts` (`computeGridSize`, `reinitGrid`, `impulseRadiusCells`)
- `src/app/qualityProfiles.ts` (`qualityProfileFor`, the `computeScale` lines)
- `src/app/presets.ts` (the `"self-sorting-cells"` list)
- `docs/audits/2026-09-12-param-groups-before.json` and `src/app/paramGroups.test.cjs` (a snapshot of every sim's parameter sections, which a new grouped parameter changes)
- `e2e/self-sorting-cell-size-205.contract.spec.ts` and its config (this card's frozen oracle)
- `src/sims/self-sorting-cells/kernel.contract.test.cjs` (card 171's frozen oracle, re-pinned for this card)
- `e2e/self-sorting-cells-174.contract.spec.ts` and its config (card 174's frozen oracle, re-pinned for this card)
- `docs/INTERFACE.md` (the `SimKernel` contract; this card does not change its shape: a new parameter is schema content, not shape)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `src/sims/self-sorting-cells/kernel.ts`: a parameter `{ key: "cellSize", label: "Cell size", type: "number", default: 3, min: 1, max: 16, step: 1, group: "Cells" }`, placed directly after `values` in `paramSchema`, not `live`, with `info` text in British English and no en or em dash. The info says what it does and that a change restarts the run. The kernel's behaviour does not depend on it: two `init` calls that differ only in `cellSize` give the same run. But `init`'s `liveOnly` test includes `cellSize`, so a change to it restarts the kernel's run even when the capped grid comes out the same size (Cell size 1 and 2 both hit the Balanced cap on a large window), matching the renderer, which restarts its count and metrics. `selfTest()` still returns true.
2. `src/app/renderer.ts`: in `computeGridSize`, when the kernel's `paramSchema` declares `cellSize` and the current params carry a finite number of at least 1 for it, the compute scale is `1 / cellSize` in place of the quality profile's `computeScale`. Everything after that (the preset cell cap, the texture limit, the 64 cell floor) is unchanged, and so is every kernel that does not declare `cellSize`. A change to `cellSize` already re-grids and restarts the run through `reinitGrid`, because the parameter is not live. In `impulseRadiusCells`, for a kernel that declares `cellSize` with such a value, the brush radius is `max(1, round(52 / cellSize))` cells: 52 CSS points, which is today's radius (4 cells of about 13 points). Every other kernel's radius rule is unchanged.
3. `src/app/qualityProfiles.ts`: remove the `self-sorting-cells` `computeScale` line, which the parameter replaces.
4. `src/app/presets.ts`: every self-sorting-cells preset carries `cellSize`: 13 for `insertion-sort` and `repeated-values`, 3 for the other five. No other preset value changes.
5. `docs/audits/2026-09-12-param-groups-before.json`: the self-sorting-cells "Cells" section lists `algotypes`, `values`, `cellSize`, so `src/app/paramGroups.test.cjs` passes. No other entry changes.

All three frozen blocks are already committed. Do not edit anything between their markers.

## Constraints

- The `SimKernel` interface shape is unchanged (`docs/INTERFACE.md`).
- No other sim's grid, preset, parameter or quality profile changes. The thumbnail `public/thumbnails/self-sorting-cells.png` and `src/app/thumbnail.ts` are unchanged.
- The kernel's stepping, metrics, brush and completion rules are unchanged.
- Resolution presets keep their cell caps (`src/app/resolutionPreset.ts`); at 1 point a cell the Balanced cap still applies.
- British English; no em or en dashes in code comments, labels or `info` text. No absolute home-directory paths in committed files.

## Checks

- green: npm run verify
- red: SORTING_205=1 npx playwright test -c e2e/self-sorting-cell-size-205.config.ts
- red: npm run build:test && SORTING_171=1 node --test src/sims/self-sorting-cells/kernel.contract.test.cjs
- red: SORTING_174=1 npx playwright test -c e2e/self-sorting-cells-174.config.ts
- green: scripts/check-contract-test-gate.sh --verify-card docs/stages/205-self-sorting-cell-size.md

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with zero failing tests. Judge the exit code and the fail count only; totals change as other cards land. Baseline on the commit that carries this card: exit 0 (673 tests, 519 pass, 0 fail, 154 skipped).
2. Worker and verifier: `SORTING_205=1 npx playwright test -c e2e/self-sorting-cell-size-205.config.ts` passes all 5 tests with no skips (the config starts its own Vite server on port 5305; 1440 by 900 at device pixel ratio 1). Baseline: exit 1; c1 fails (no `cellSize` descriptor), c2 fails (no Cell size input), c3 fails (the grid is 108 cells a row where at least 470 is expected); c4 passes and guards the automaton's grid (115 by 68); c5 passes and guards the brush's on-screen area, which an implementation without the brush rule breaks (2304 pixels where at least 5500 is expected).
3. Worker and verifier: `npm run build:test && SORTING_171=1 node --test src/sims/self-sorting-cells/kernel.contract.test.cjs` passes all 13 tests. Baseline: exit 1; "171 c1: surface and schemas" fails on the schema list, and the other 12 pass.
4. Worker and verifier: `SORTING_174=1 npx playwright test -c e2e/self-sorting-cells-174.config.ts` passes all 5 tests with no skips (port 5274). Baseline: exit 1; c1 fails on the preset and grouping lists, and c3, c4 and c5 fail at "row cells" (108 where at least 400 is expected); c2 passes.
5. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/205-self-sorting-cell-size.md`, `scripts/check-contract-test-gate.sh --verify-card docs/stages/171-self-sorting-cells-kernel.md` and `scripts/check-contract-test-gate.sh --verify-card docs/stages/174-self-sorting-cells-exhibit.md` each exit 0. Baseline: all three exit 0 (declared and recomputed digests match).
6. Verifier, look pack: headless Chromium (`--use-angle=metal --enable-gpu`), 1440 by 900 at device pixel ratio 1. Save frames of the default view at about 2 s and 20 s, of the Insertion sort preset at about 2 s, and of the default view just after one brush stroke on a paused frame. Save them under `state/uat/205-self-sorting-cell-size/look/` and judge them against the Visual goal, one sentence each.
7. Verifier, speed, recorded and judged (the 5 s warm-up skips the opening frames; the Surfacing concern measured them at about the settled cost): in the same browser at 1920 by 1080, default view, 600 rendered frames after a 5 s warm-up. The median frame interval is at most 20 ms. If headless frame pacing makes the reading meaningless (every interval pinned to one value, or none under 30 ms with the page idle), say so and report the median `step()` time from 300 steps of a 640 by 360 kernel in Node instead; that is then "not judged", not a PASS, and the criterion fails closed.
8. Verifier, scope: the tree is uncommitted (workers make no commits), so judge it with `git status --porcelain --untracked-files=all` and `git diff --stat HEAD`. Apart from the `state` path the dispatch creates, they list only the five claimed paths. Where the candidate is a preserved commit, `git diff --name-only <dispatch base> <candidate>` lists only those five instead. Criterion 5 covers the three frozen blocks.
9. Operator, not judged by either seat: a look after landing on the desktop and on the iPad (the tablet opens at 3 points a cell too, about 455 by 341 cells), recorded in `HANDOFF.md`. Card 206 is not queued until it is.

**Finish line.** Criteria 6 and 7 are the listed frames and the one reading. These cases are the whole of them. Anything further the verifier finds goes in `additional_findings` as a proposed follow-up with its reproduction, and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Re-pin (207, 2026-12-13):** The original CPU grid and visual assertions run with explicit CPU selection.

- **Test file:** e2e/self-sorting-cell-size-205.contract.spec.ts
- **Oracle command:** `SORTING_205=1 npx playwright test -c e2e/self-sorting-cell-size-205.config.ts` (all 5 skip without the flag)
- **Assertions digest:** sha256:6b468d86ff48df89fbd3fce2ce976946fc35602fa851af3181e308fc9df8c698
- **Re-pinned:** 2026-12-31, for `docs/stages/238-sorting-brush-size.md`, on the operator's words of that day quoted there. The digest before was sha256:0b131126b99f31eb204b776a939066a8c3e93d4a6b626560347cc8c7c0bc6800. c5 expects a disc of 600 to 1400 pixels at both cell sizes where it expected 5500 to 11,500, because the brush opens at a third of its old radius; nothing else moved. This test is red until card 238 lands.
- **Oracle proof:** on the base `2087416eb` plus this card's files, with the flag, c1 to c3 fail as criterion 2 states and c4 and c5 pass. Positive side: a throwaway reference, never committed, in a copy of the tree beside the orchestrator's lane, changed the five claimed paths as the Deliverables say. On that copy this oracle passed 5 of 5 three times (brush discs 8172 and 8008 pixels at Cell size 3 and 13; grids: default 480 by 285, insertion and repeated values 111 by 66, Cell size 6 gives 240 by 143, Cell size 1 gives 830 by 493 under the Balanced cap), card 171's re-pinned oracle passed 13 of 13, card 174's re-pinned oracle passed 5 of 5 twice, and `npm run verify` exited 0 (673 tests, 519 pass, 0 fail, 154 skipped).
- **Re-pinned regressions (operator approval of this exact scope, 2026-12-07):**
  - `src/sims/self-sorting-cells/kernel.contract.test.cjs` keeps its marker for card 171. One row was added to `SCHEMA`: `["cellSize", "number", 3, 1, 16, 1, _, "Cells"]`, after `values`. Nothing else moved. Its new digest, sha256:c67b87853d744ff803ca619aace38fea206c817bb070b8ca110df09a5da19070, is recorded on card 171 with a dated note.
  - `e2e/self-sorting-cells-174.contract.spec.ts` keeps its marker for card 174. What moved: the preset list carries `cellSize` (13 for `insertion-sort` and `repeated-values`, 3 for the rest); the "Cells" group lists `cellSize`; `open()` expects 400 to 520 cells a row and 220 to 330 rows where it expected 64 to 140 and 48 to 90; c3's crispness bound is 0.6 where it was 0.7 (3 point cells cap the share of identical neighbouring pixels at two in three, and the reference read 0.667; a blurred frame reads about 0.1), and c3's title says four hundred and eighty to a row. Nothing else moved: the kernel runs of c2, the brush, the views and every other bound are as card 174 froze them. Its new digest, sha256:bfca8d9b4bdad070322ff8b82d92a3bc000e18af78be6d9ec14ff322f19b076d, is recorded on card 174 with a dated note.
- **Frozen contracts:** every other self-sorting-cells contract is one of the three above. The remaining frozen contracts are either part of `npm run verify` (skipped without their flags, as on the base) or browser specs for sims this card does not touch. Criterion 2's c4 guards the one other grid this card could plausibly move.

## Out of scope

The GPU engine (card 206) and making it the default or choosing a GPU grid (card 207); `activationsPerCell` defaults and presets beyond `cellSize`; the thumbnail; the essay and About text; tablet and phone tier overrides; the resolution preset caps; `docs/INTERFACE.md`; the three frozen blocks between their markers.

## Budget

- **Worker wall-clock:** 60 minutes
- **Verifier wall-clock:** 60 minutes
- **Spend basis:** 4M per attempt. That is an estimate of 1.5M worker and 2.5M verifier tokens including cached reads; this repo's recent medians are 1.9M and 1.3M, and the verifier runs two browser suites and a look pack.

## Dispatch envelope

Write `state/envelopes/205-self-sorting-cell-size.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes`, `worker_identity`. Return the exact commands and exits and each oracle's per-test results, including the grid sizes the 205 oracle logs. State PASS, FAIL or partial honestly. Run everything in the foreground: never start a background process and wait for it. Write the envelope as the final action.

## Family-specific notes

Both Playwright configs start their own Vite server (ports 5305 and 5274). Check `lsof -nP -iTCP:5305 -sTCP:LISTEN` and the same for 5274 first, and stop only a server you started. Leave the operator's look server on 5174 alone. Headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the shared Playwright config already passes them. Running the suites writes git-ignored output (`.test-build/`, `test-results/`, `state/uat/`); that is not a change to the tree.

## Readiness review

Claims closure, proven by running: a throwaway reference changed four source paths, and `npm run verify` on it then failed only `src/app/paramGroups.test.cjs`, which led to the fifth claim (its fixture). The 64 cell floor, the Balanced cap and the brush radius (3 per cent of the shorter side) need no change. The essay and About text say nothing about grid size (checked by reading). Seats: the Codex worker needs a browser for criteria 2 and 4, hence Requires GUI.
