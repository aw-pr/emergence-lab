# Stage card 206-self-sorting-gpu: Desktop opt-in WebGL2 stepping for Self-Sorting Cells

## Metadata

- **Authored:** 2026-12-13
- **Orchestrator:** GPT-6.3 Astra <gpt-6-3-astra@local>
- **Worker:** GPT-6.3 Astra <gpt-6-3-astra@local>
- **Verifier:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Base branch:** dev
- **Run branch:** autometta/206-self-sorting-gpu
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Fix rounds:** 2
- **Amendment authority:** park
- **Depends on:** 205-self-sorting-cell-size
- **Dispatch:** serial
- **Capabilities:** browser-evidence
- **Pairing rationale:** Astra for parallel WebGL2 conflict resolution, numerical parity and UI integration. Opus independently inspects shaders, the readback and browser evidence. Like 209 this needs a GPU browser and is serial, with no overlap.
- **Open decisions:** none
- **Decided (operator):** desktop opt-in, random parallel rounds for every rule including insertion, one CSS point subject to resolution, retain coarse presets. Operator confirmed the desktop and iPad look at 205 on 2026-12-13. Default promotion requires a separate side-by-side look.

## Surfacing concern

A pixel grid costs about 34 ms per bubble step on CPU before drawing (205). Five steps per frame amplify this. A parallel engine can duplicate cells under competing swaps, use stale 1x1 kernel metrics, or converge by implementing a different rule. Exercise the real GPU state against independently seeded rows, checking damage, live views, metrics and convergence in addition to the canvas. Measure the cost of selection scatter and insertion scan before committing to all rules.

On M2 Max Metal, median of five synchronised probes after two warmups, selection point scatter plus gather and insertion prefix max respectively took 1.2/1.3 ms at 830x493 for one round, 2.5/2.4 ms for four. At 1920x1080 the pairs were 1.9/2.4 and 4.3/8 ms. These are synthetic pass costs, excluding simulation logic, metrics and display. No speedup is assumed. Insertion still takes quadratic time to finish.

## Objective

A fresh desktop visit to `/?simulationRenderer=gpu#/self-sorting-cells` sorts fine cells on WebGL2. The ordinary visit, explicit CPU, tablets, phones and ineligible contexts keep the current CPU simulation.

## Visual goal

Crisp individual cells resolving into horizontal ramps. A chimeric row colours by its moving policies. Damage stays legible when switching views. Blank flashes, cycling every frame, smoothing across cells and moving anchored damage are failures.

## Inputs (read these in your own context)

- `docs/INTERFACE.md`, `src/sims/self-sorting-cells/kernel.ts` (activate, computeComplete, readMetrics, applyImpulse, writeCell).
- `src/app/renderer.ts`, `src/app/rendererBackend.ts`, `src/app/webglRenderer.ts`, `src/app/boidsGpu.ts`, `src/app/simView.ts`, `src/app/presets.ts`.
- `e2e/self-sorting-gpu-206.contract.spec.ts` and `e2e/self-sorting-gpu-206.config.ts`.

## Intended path claims

1. `src/app/selfSortingGpu.ts`, optional `src/app/selfSortingShaders.ts`, `src/sims/self-sorting-cells/model.ts` and `src/sims/self-sorting-cells/kernel.ts` for the engine and shared pure seed logic.
2. `src/app/webglRenderer.ts`, `src/app/rendererBackend.ts`, `src/app/renderer.ts` for direct drawing, stepping, input, lifecycle and readings.
3. `src/app/simView.ts`, `src/app/qualityProfiles.ts` for eligible opening size and controls only.

## Deliverables

1. Implement the production factory exercised by the frozen suite. Export synchronous `createSelfSortingGpu(gl,width,height,params)` from `src/app/selfSortingGpu.ts`. Its engine exposes `advance(n)` in simulation steps, `applyImpulse(x,y,radius,strength)`, `setLive(view,activationsPerCell)`, `destroy()` and diagnostic `read()` returning detached row-major arrays values, algotypes, frozen and state, five metrics in kernel order and boolean complete. Use these same textures in the app. No test-only simulator. Shared pure model code is allowed. Preserve the kernel's runtime arrays values, algotypes and frozen for seed comparison.
2. Randomly activate each eligible cell with probability rate/ceil(rate) per round for ceil(rate) rounds per step. Use seeded randomness. Respect the kernel's bubble direction, insertion prefix since the nearest broken cell, selection ideal cursor and failed-comparison advance, all mixtures, duplicates and both kinds of damage. Resolve concurrent claims into disjoint swaps, exchanging every attribute including ideal. A lost conflict can retry. No CPU stepping or full-grid readback in the frame loop. Compact reductions for metrics and completion are allowed. For delayed gratification use the net sorted-pair delta per row per round as one event under the kernel's episode rules. Count each accepted exchange once.
3. Wire opt-in direct rendering with canvas data-simulation-renderer=gpu-self-sorting. CPU fallback on missing EXT_color_buffer_float or failed engine creation. Clean up resources on reset, switch and disposal. A fresh eligible opening uses cellSize 1, honour saved choices and explicit changes, insertion-sort and repeated-values stay at 13. Retain the resolution caps. Keep live speed, activations, view, chart sampling, brush radius and auto-cycle working from actual GPU state. Do not use the dummy direct kernel for completion.
4. Supply evidence under `state/uat/206-self-sorting-gpu/` including a reproducible browser measurement script, commands and outputs for criteria 6 and 7. Provide the two local review URLs in the envelope.

## Constraints

Preserve SimKernel and the reviewed interface, dynamic kernel loading, existing CPU behaviour, other simulations, defaults outside this opt-in, and every frozen test. No new dependency. No publishing. Limit changes to Intended path claims, excluding ignored evidence.

## Checks

- green: npm run verify
- red: SORTING_206=1 npx playwright test -c e2e/self-sorting-gpu-206.config.ts

## Acceptance criteria

1. Both seats run the 206 command below. c1 passes on real WebGL2 with moving output and the specified grids.
2. Both seats, c2 passes all five CPU cases, plain, forced CPU, tablet, phone and no float.
3. Both seats, c3 to c5 pass seed and view parity, live changes, brush footprint and immovable damage.
4. Both seats, the same four engine cases conserve each row's tuples and perform swaps. Each undamaged single rule reaches exact sorted completion.
5. Both seats, the same cases pass all metric checks. The verifier also traces the five readings, completion and brush wiring through the actual production draw path in the candidate diff. Reject a dummy kernel, CPU shadow sort, fake diagnostic, per-frame whole-grid readback or a missing rule. Check the delayed gratification recurrence against deliverable 2 and the selection cursor on a failed comparison.
6. Worker and verifier run the supplied measurement script on Chromium Metal at 1440x900 DPR 1. Record median and p95 frame intervals over 120 frames for plain and opt-in openings, the grid and backend, and record displayed iteration and observed cycle (count automatic restarts from zero) at capture, then capture moving value frames plus algotype and frozen views before and after a brush stroke on all-three with immovable damage. Verify the Visual goal, intact brush through live changes and advancing metrics. Observe a completed small bubble grid hold then auto-cycle with the option enabled. Exercise reset and navigation away and back with no WebGL errors. Timings are descriptive. Report defects with reproductions.
7. Both seats run the script on seeds 3, 11, 19 at 16x5 distinct, no damage, rate 0.25, each single rule on CPU and GPU. Report steps to completion (stop at 4096, fail incomplete) and confirm matching final rows. Also report delayed gratification on both engines at completion and explain differences due to event ordering. For GPU bubble on seed 19, independently accumulate the per-row episode statistic from successive one-step readbacks through completion at rate 0.25 (one round per step), matching the reported metric within 0.00001. Also report same-neighbour fraction on all-three at step 32 on each engine and explain differences. Exact trajectories and a speed threshold are outside acceptance.
8. Both seats run npm run verify and the three regression commands below, all exit 0. Verifier checks git status --porcelain --untracked-files=all and git diff against the dispatch base (including uncommitted changes) for scope, interface and unchanged CPU semantics. Only the cases here decide acceptance. Other findings are follow-ups.

## Contract test

- **Re-pin (207, 2026-12-13):** The return to the CPU opening now selects CPU explicitly. A touch-capable desktop covers the plain CPU fallback. The normal desktop opening moves to the GPU and is asserted in 207.

- **Test file:** e2e/self-sorting-gpu-206.contract.spec.ts
- **Oracle command:** `SORTING_206=1 npx playwright test -c e2e/self-sorting-gpu-206.config.ts`
- **Assertions digest:** sha256:d797558c395d9fc5c22163d61a574560a81c58747453b2027f2887930fe0be2a
- **Oracle proof:** 7f12545b3 plus these files on Chromium Metal, 5 passed, 5 failed. c1 lacks the GPU marker and four engine cases report missing GPU module. A temporary CPU adapter passed all four reading cases. This proves the reader only. The verifier checks production residency and metric semantics independently.

## Regression

Run from the repo root, in order after verify:

1. `SORTING_171=1 node --test src/sims/self-sorting-cells/kernel.contract.test.cjs`
2. `SORTING_174=1 npx playwright test -c e2e/self-sorting-cells-174.config.ts`
3. `SORTING_205=1 npx playwright test -c e2e/self-sorting-cell-size-205.config.ts`

Baseline 7f12545b3, host, all exit 0. Verify 521 passed, 154 skipped. Enabled 171, 174 and 205 passed 13, 5 and 5 respectively, no skips. Other opt-in contracts excluded from the focused regression because they exercise different simulations, tooling or historical UI states outside this opt-in: 36, 70, 72, 97, 98, 100, 103 to 108, 137 to 148, 150 to 155, 157 to 165, 167 to 170, 172, 173, 175, 177 to 186, 188 to 203 and 208. No full opt-in sweep claimed.

## Out of scope

Default GPU, touch GPU, altering presets, new controls, changing speed defaults, release or deployment. Operator side-by-side approval gates 207 alone.

## Budget

- **Worker wall-clock:** 180 minutes
- **Verifier wall-clock:** 90 minutes
- **Spend basis:** 12M tokens per attempt including cached reads, estimated 8M worker and 4M verifier for three shader algorithms, UI integration and independent GPU evidence. Preparation measured separately. Two fix rounds within the default 36M loop allowance.

## Dispatch envelope

Write `state/envelopes/206-self-sorting-gpu.json` last with stage_id, status, worker_identity, deliverables and notes. Include exact evidence paths, rerun commands, results, exits, review links and limitations. Missing acceptance evidence prevents PASS.

## Family-specific notes

Run foreground commands. Playwright starts Vite on 5306, 5274 and 5305 respectively. Leave other servers alone. Use the repo launch flags for Metal.

## Readiness review

The direct path seeds the CPU kernel at 1x1. The renderer reads kernel completion and skips direct metrics today. Both integration sites and the controls that load initial parameters are in scope. Keep shared seeding pure and preserve the kernel API.

Independent cold read by Claude Opus 5.5 on 2026-12-13, draft 087e5e75. No confirmed blocker. The final c1 checks the return to CPU in the same context. The one-point default is transient, never persisted as user intent. On withdrawal or failed creation restore the normal three-point opening unless a saved or explicit value applies. Explicit built-in presets use their declared sizes, including 3. Resolve capability before applying the transient value or undo it as in cpuFallbackPreset. Enable the float extension inside the factory. Catch a throw or null result in the app. Optional backend hooks stay internal, outside SimKernel. Check extracted imports with both test build and Vite. The extended c3 to c5 test covers seeded movable and immovable cells and blocked completion, with all four CPU reader controls passing again. Capture cycles by observing automatic restarts. Criteria 5 to 7 require independent metric and cycle evidence.
