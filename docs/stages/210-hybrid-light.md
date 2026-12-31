# Stage card 210-hybrid-light: Hybrid sheets glow like the limit of the dense cloud

## Metadata

- **Authored:** 2026-12-18
- **Orchestrator:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Worker:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** medium
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/210-hybrid-light
- **Dispatch:** serial
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 3
- **Recovery attempt:** 2
- **Fix rounds:** 1
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** Fable works this because it is open-ended renderer and shader work in `orbit3d.ts`, a 5,000-line file, and the same model built the lever in the spike in one session; the card hands it that spike to port, not to rediscover. Sol 6.1, the other family, judges independently from the browser: it runs the frozen suite and the regressions and reads the look pack against the reference images. Same family as 211's worker by design (serial cards on one file), different family from every verifier.
- **Open decisions:** none
- **Decided (operator):** on the 2026-12-18 contact sheet, of the combined levers: "oh the combined looks good ill take yor recomendation looks promising". The recommendation taken: three serial cards (light, edge, cull), hybrid stays opt-in, cloud unchanged, an operator look after each card. Later the same day, on the looks and the attempts: "hmm i domt want to do too much reviewing im not about can you just run with it and use your judgement", and at the start prompt he accepted three attempts per card and a stop at 18:00 GMT on 2026-12-19. So for this run the orchestrator makes the look after each card and the operator looks once at hand-back. On 2026-12-19, asked whether to re-read this card's desktop build base at seat priority (ceiling 22.35 s to 48.3 s, the 1.5 times rule unchanged) and carry on with 210, 211 and 212 under the same limits until 18:00 GMT: "okay yes approvw". That amendment is applied in criterion 1 (f) and the frozen test; see the amendment section below.

## Surfacing concern

Hybrid mode (`geometryMode: "hybrid"`) lights its sheets as a solid, depth-tested grey film. At the opening the sheets read at about 0.5 to 0.6 of the cloud's luminance and lose its hue (OKLab chroma at about 0.45 of cloud); zoomed in they turn grey-blue where cloud is purple (hue 29 to 36 degrees off at 6x, 11x and 14.6x). The 2026-12-18 spike (`spike/hybrid-edge-levers`, commit `45c05ee76`, flag `?hybridLight=continuum`) lit the sheet as the limit of the cloud: additive, two-sided, Inside-out colour per fragment, brightness from the cloud's points per pixel. With that lever on alone the patches match cloud within 7% at the opening and keep its hue within 2 degrees when zoomed. It is the first of three cards because each operator look is cumulative and the first look must not be a regression. Evidence, poses and rectangles: `docs/plans/2026-12-18-hybrid-levers.md`.

## Objective

In hybrid mode, with no flag, the sheets glow with the cloud's colour and brightness at the opening and stay lit in the cloud's hue when zoomed to the camera clamp, while cloud mode is unchanged pixel for pixel.

## Visual goal

The operator's words on the spike: "oh the combined looks good ill take yor recomendation looks promising". For this card the target is the light lever alone: compare `docs/plans/assets/2026-12-18-hybrid-levers/cusp6x-seams-light.jpg` with `cusp6x-seams-hybrid-today.jpg` and `cusp6x-seams-cloud.jpg`, and `opening-half-light.jpg` with `opening-half-hybrid-today.jpg` and `opening-half-cloud.jpg`. Sheets read as a lilac glow in the cloud's palette, not a grey film. At 11x (`cusp11x-light.jpg`) the sheets do not go nearly black. Still expected after this card, and not this card's job: the sawtooth seams (211) and the missing teardrop fringe (212).

## Inputs (read these in your own context)

- `docs/plans/2026-12-18-hybrid-levers.md` and the images it lists.
- `git show 45c05ee76` (the light lever on the spike branch `spike/hybrid-edge-levers`); `git show spike/hybrid-edge-levers:src/app/hybridLevers.ts` for the tuning defaults it reads (`gain` 1, `zoomGamma` 0.5, `clamp` 1.2, `grazing` 0.08).
- `src/app/orbit3d.ts` (surface pass, `drawSurface` and its shader, `surfaceOpacity`), `src/app/orbitSurface.ts`.
- `e2e/hybrid-light-210.contract.spec.ts` and `e2e/hybrid-light-210.config.ts`.

Do not read anything else unless you need to; keep your context lean.

## Intended path claims

1. `src/app/orbit3d.ts` for the sheet lighting pass and its uniforms.
2. `src/app/orbitSurface.ts` only if the mesh must carry per-vertex data the light needs (the spike added attributes there).

## Deliverables

1. Port the light lever from `45c05ee76` so it is what hybrid mode does: sheets drawn additively, two-sided, Inside-out (and every other colour mode's) palette per fragment, brightness from the cloud's point density per pixel, dimmed with zoom as in the spike (square root of the area law, exponent 0.5). No URL flag, no new user-facing parameter, no `SimKernel` or kernel schema change. The existing `?surfaceDiagnostic=flat` diagnostic keeps working; any tuning hook the worker keeps for diagnosis must not be needed to get the new behaviour.
2. Cloud mode untouched: same shaders, same uniforms, same frames.

## Constraints

- No point is lost while the camera moves; the backing store stays at the device pixel ratio (operator standing constraint for this sim).
- No change to the cloud path, the point budgets, the prebaked-cloud path, the mesh topology (211's job) or which points hybrid culls (212's job).
- Do not edit any frozen test, including the two named in Regression; a re-pin needs the operator's yes.
- iPad cost matters: the tablet-viewport frame-time bound below is binding.
- No release, no push, no publish.

## Checks

- red: HYBRID_210=1 npx playwright test -c e2e/hybrid-light-210.config.ts
- green: npm run verify

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. **Frozen suite.** Worker and verifier each run `HYBRID_210=1 npx playwright test -c e2e/hybrid-light-210.config.ts` on the candidate: 6 passed, 0 skipped. Cases: (a) cloud frames at the five poses are byte-identical to the base (sha256 of the decoded canvas RGBA); (b) at the opening, on the period-1 and period-2 patches, hybrid luminance is 0.85 to 1.15 of cloud, OKLab hue within 10 degrees, chroma 0.75 to 1.5 of cloud; (c) at 6x, 11x and 14.6x, on four patches, luminance 0.8 to 2.6 of cloud (floor and ceiling), hue within 10 degrees, chroma at least 0.75 of cloud; (d) no-op guard: at the opening, 6x, 11x and 14.6x at least 50% of the 16 px blocks in the judged patches differ from the base hybrid by more than 6 levels in some channel; (e) while the camera spins and zooms, every sampled frame keeps the rest values of `data-orbit3d-points`, `-visible-points`, `-hybrid-cloud-points` and `-triangles`, and the canvas backing store equals its CSS size times the device pixel ratio, at desktop and at the tablet viewport (these attributes are build-time figures, so the case guards that motion never rebuilds, swaps or thins the cloud; a per-frame thinning inside the draw call would not show in them, which criterion 3's diff reading covers); (f) median frame time with the camera spinning at the tablet viewport (1366 by 1024, DPR 2, touch) at the opening, 6x and 11x is at most max(1.25 x base, base + 3 ms) against the base medians 4.1, 4.5 and 4.3 ms; desktop medians at most 16.7 ms; desktop build to complete at most max(1.5 x 32.2 s, 32.2 s + 5 s), the base read at seat priority. Baseline: on dbaa46baa, 3 passed and 3 failed: (b) p1 luminance 0.60 (also hue 21 degrees, chroma 0.43), (c) 6x hue 36 degrees and chroma 0.44, (d) 0% of blocks changed; (a), (e), (f) pass. On the reference (spike with light on, see Contract test) 6 passed: opening ratios 0.93 and 0.94, zoomed ratios 1.62 to 2.29, hue within 2 degrees, guard 88% to 100%.
2. **Regression.** Verifier runs `npm run verify` (exit 0) and the commands in Regression below with their stated expectations.
3. **Scope.** Verifier reads `git diff --name-only <dispatch base> HEAD` and `git status --porcelain --untracked-files=all`: only paths in Intended path claims change, apart from the dispatch's own `state/` evidence. The draw path reads nothing from the camera to decide how many points to draw. The sheet's fragment colour comes from the same palette code the points use, for every colour mode and not only Inside-out (the frozen suite judges the default colour setup only, so this is a source reading). The diff adds no URL flag the new lighting depends on, no parameter in `src/sims/logistic-mandelbrot/kernel.ts`, and no change to `docs/INTERFACE.md`. Other observations go in `additional_findings` as follow-ups.
4. **Look pack.** The frozen run leaves the frames it judged at `test-results/hybrid-light-210/hybrid-210-frames/{cloud,hybrid}/<pose>.png` (the config gives each hybrid-lever suite its own output directory, so a later sibling suite does not wipe it) (poses `opening`, `cusp6x`, `cusp11x`, `fork14x`, `bulb6x`). The verifier opens the five hybrid frames next to the cloud frames and the reference images named in Visual goal and answers, one sentence each: is the grey film gone at the opening and at 6x; do the sheets at 11x and 14.6x stay lit in the cloud's hue, not grey and not nearly black. If the look pack shows grey film or nearly black sheets at any of those poses, the stage FAILS even when every number passes. This list is the whole of the visual judgement; anything else the verifier notices goes in `additional_findings`.
5. **Look after landing, before 211 is queued (delegated to the orchestrator for this run).** The orchestrator serves the landed `dev` from a look worktree with `public/baked` linked, looks at hybrid on a live page with the camera moving at the five poses against the reference images, and records the verdict in the run log. 211 is not queued until it is. An adverse look parks the sequence: no successor is queued, and whether to repair or revert the landed card is the operator's decision. The operator's own look is at hand-back.

Named non-goals, each put to the operator at hand-back:
- The real-axis slice glow becomes a wide pale band across the sheet at the fork and bulb poses (`fork14x-half-light.jpg`, `bulb6x-half-light.jpg`), where cloud has a thin faint line. Question: is the band acceptable for now, or a follow-up card?
- The zoom exponent 0.5 is a taste choice; zoomed sheets read brighter than cloud (1.6x to 2.3x on the patches). The 2.6 ceiling only stops a runaway. Question: are the zoomed sheets too bright?
- Steep sheets of small bulbs at the cusp end read as faint vertical bars; they are real sheets.

## Regression

From the repo root after `npm run verify`, the verifier runs:

1. `HYBRID_210=1 npx playwright test -c e2e/hybrid-light-210.config.ts` (criterion 1).
2. `INSIDE_OUT_CYCLING=1 npx playwright test e2e/inside-out-cycling.contract.spec.ts --output=test-results/inside-out-cycling-98` (card 98's frozen pin, which opens hybrid): expected 4 passed. The `--output` folder is required: this suite uses the default Playwright config, which clears its output folder at start, and without it the run would delete the look pack of criterion 4.
3. `node --test src/sims/logistic-mandelbrot/kernel.test.cjs`: expected exit 0.

The historical non-frozen suites that compare hybrid against a served baseline (`e2e/packed-cells.spec.ts`, `e2e/refine-levels.spec.ts`, `e2e/boundary-budget.spec.ts`, `e2e/inside-out-cycling.spec.ts`) are out of the acceptance gate; their expected outcome under the levers is recorded in `docs/plans/2026-12-18-hybrid-levers.md` under "Existing pins".

## Contract test

- **Test file:** e2e/hybrid-light-210.contract.spec.ts
- **Assertions digest:** sha256:ef0ebedfdffb641e3f239365e9790f0fd0ace266fe794b7f7dc79a3d1c188b43
- **Oracle command:** `HYBRID_210=1 npx playwright test -c e2e/hybrid-light-210.config.ts`
- **Oracle proof:** see Readiness review.

## Out of scope

The edge lever (phase-ordered branches, dilated mesh, true-boundary cut: card 211), the coverage cull (212), the pale band and the zoom exponent (named non-goals above), the default geometry mode, presets, the CPU fallback, publishing.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 60 minutes
- **Spend basis:** 5M per attempt including cached reads, about 3M worker (a 5,000-line file and a 226-line spike diff to port) and 2M verifier (a 6-minute browser suite twice plus the look pack). 15M default loop allowance over two fix rounds. Preparation recorded separately.

## Dispatch envelope

Write `state/envelopes/210-hybrid-light.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command, exit status and pass/skip counts, the case JSON lines the suite prints (`"case":...`), and the path of the look pack. No missing evidence may pass.

## Family-specific notes

Headless Chromium needs `--use-angle=metal --enable-gpu` (the config adds them, with vsync and the frame-rate limit off for the timing case). Run the suite in the foreground; it starts its own dev server on 127.0.0.1:5310 and takes about 6 minutes. Stop only servers your seat started.

## Readiness review

- **Base red (dbaa46baa, 2026-12-18, lane worktree, Chromium Metal headless, dev server reused on 127.0.0.1:5331 via `HYBRID_LEVERS_PORT`):** `HYBRID_210=1 npx playwright test -c e2e/hybrid-light-210.config.ts` exit 1, 3 failed, 3 passed, 0 skipped, 4.7 min. Failing assertions: opening "p1 luminance ratio" 0.60 (p2 0.51; hue 21 and 7 degrees; chroma 0.43 and 0.49); zoom "cusp6x p1 hue gap" 35.7 degrees (11x 29.2, fork 33.2 and 33.0; chroma 0.44 to 0.93); guard "opening changed block share" 0 at all four poses. Passing on base by design: cloud unchanged, motion (17 distinct camera readings over 90 frames, counts constant, backing store 2880 by 1800 and 2732 by 2048), cost (tablet 4.3, 4.7, 4.4 ms; desktop 8.9, 8.4, 8.0 ms; build 14.9 s).
- **Reference green:** `../emergence-lab-carding/ref-hybrid-210`, an export of `spike/hybrid-edge-levers` at `35dbe6c88` with only the light lever's default flipped on in `src/app/hybridLevers.ts`. Same command: exit 0, 6 passed. Opening ratios 0.93 and 0.94 (hue 1.7 and 0.2 degrees, chroma 1.14 and 0.96); zoomed ratios 1.62, 2.29, 1.76, 1.95 (hue at most 1.5 degrees, chroma 1.52 to 1.92); guard 88% to 100%; tablet 4.4, 4.7, 4.9 ms; desktop 8.8, 8.3, 7.8 ms; build 14.8 s. Its frames are byte-identical to the spike's `?hybridLight=continuum` frames the operator saw.
- **Later cards:** the all-levers reference (`ref-hybrid-212`) also passes this suite, 6 of 6 (opening 0.98 and 0.98, zoomed 1.68 to 2.31, tablet 4.5, 5.5, 5.4 ms, desktop 13.8, 11.8, 9.9 ms, build 9.2 s), so 210's suite stays a valid regression gate for 211 and 212.
- **Determinism:** two loads of the same tree give byte-identical frames at all five poses in both modes; the cloud hashes are the base's and the spike's.
- **Without `public/baked`:** with the lane's `public/baked` link removed, cloud frames at the opening and 6x and the hybrid opening frame were byte-identical to those taken with it (the default opening builds live; bakes are opt-in), so the frozen hashes and fingerprints hold in a run worktree without the bakes.
- **Seat probe:** not run in the Sol seat; Requires GUI is set and the suite uses the same Chromium Metal launch as cards 206 and 207. `autometta card-test` cannot replay npm checks here (its clone has no dependencies); the checks were replayed by hand in the lane worktree with linked `node_modules`.
- **Seat and device:** the Sol seat runs on the same Mac and GPU as these readiness runs (card 207 is the precedent for this pairing), which is what the frozen pixel hashes and the frame-time literals assume. Corrected 2026-12-19: a worker or verifier started by the tick runs its browser at scheduling priority 20, where the carding chat's browser ran at 46 to 54. On a quiet host the frame medians read the same from both (desktop 7.4 to 8.6 ms), but the build reads about 2.2 times longer from a seat (base 32.2 s against 14.8 s). So the build figures in the "Base red", "Reference green" and "Later cards" lines above (14.9 s, 14.8 s, 9.2 s) are chat readings and do not describe a seat, and the frozen build base is now the seat-priority reading. A seat's frame medians also rise with host load (a verifier read 17.7 ms at desktop 6x with the 1-minute load at 44). The tablet viewport is desktop Chromium emulation; it bounds cost at that viewport and says nothing about a real iPad.
- **Re-freeze (2026-12-19, operator-approved amendment):** one line of the frozen block changed, `BASE_BUILD_MS` 14_900 to 32_200; nothing else in the test changed. Digest before `sha256:02ce8251506788aa3c3be821c966dbce2a166d389885183c1f54b8d34783f802`, after `sha256:ef0ebedfdffb641e3f239365e9790f0fd0ace266fe794b7f7dc79a3d1c188b43`. Proof, the full suite with that one line changed, launched at seat priority (`taskpolicy -c utility`, browser at priority 20) with the host quiet (1-minute load 5 to 9): preserved candidate `3fa4e3911`, exit 0, 6 passed, 0 skipped, 5.6 min, desktop build 36,132 ms against the 48,300 ms ceiling, desktop medians 8.3, 8.0, 7.6 ms; base `e7e4bc015`, exit 1, 3 failed and 3 passed (opening light, zoomed light and the no-op guard fail; cloud, motion and cost pass), desktop build 38,206 ms. So the corrected test still fails the base for the card's reason and passes a valid candidate. Logs: `state/uat/210-hybrid-light/orchestrator/ab/cand-utility-full-repinned.log` and `base-utility-full-repinned.log` in the primary checkout (git-ignored), with the write-up `seat-priority-ab.md` one folder up.
- **Cold read:** GPT-6.1 Sol, other family, read-only, 2026-12-19 (`state/carding-20261218-hybrid-levers/coldread-210-211.md` in the primary checkout). Folded in: the cycling regression gets its own output folder so the look pack survives; an adverse look parks the sequence; the every-colour-mode promise is a source reading in criterion 3; the seat and tablet-emulation statements above. No finding left unassigned.


## PROPOSED-AMENDMENT

Proposed 2026-12-19 by the orchestrator after attempt 1. **Approved by the operator on 2026-12-19 ("okay yes approvw") and applied:** criterion 1 (f) carries the proposed wording, the frozen test reads `BASE_BUILD_MS = 32_200`, and the digest in Contract test is the re-frozen one (Readiness review, "Re-freeze"). The text below is the proposal as it was put to him, kept for the record; where it says "as written" it means the card before this amendment.

Criterion: 1, case (f), the desktop build line only.

As written: "desktop build to complete at most max(1.5 x 14.9 s, 14.9 s + 5 s)", which is 22.35 s, frozen as `BASE_BUILD_MS = 14_900`.

Why no seat can meet it: 14.9 s was read from the carding chat, whose browser runs at scheduling priority 46 to 54. A worker or verifier started by the tick runs its browser at priority 20, and there the unchanged base takes 31.4 to 38.2 s to build on this Mac with the host quiet (three independent readings: worker 32.2 s, verifier 31.4 s, orchestrator 32.2 s). Minutes apart on the same host the same base read 14.8 s at chat priority. The candidate is no slower than the base: 14.6 s against 14.8 s at chat priority, 34.8 s against 32.2 s at seat priority.

Proposed wording: "desktop build to complete at most max(1.5 x 32.2 s, 32.2 s + 5 s), the base read at seat priority", which is 48.3 s, frozen as `BASE_BUILD_MS = 32_200`. The 1.5 times rule, both frame-time lines and every other case stay as approved. The test is re-frozen with a new digest.

What the change does to the suite, run in full at seat priority: the candidate `3fa4e3911` gives 6 passed, 0 skipped (build 36.1 s); the base still fails the three light cases and passes the other three (build 38.2 s).

Not proposed for 211 or 212: with the edge lever the build is shorter, and their references read 14.2 to 15.7 s at seat priority against the same 22.35 s ceiling.

If yes: the orchestrator re-freezes the test, and the stage runs again from the preserved commit as attempt 2 of 3, so that a worker and a verifier each record 6 of 6. If no: the alternative is to run the seats at normal priority, which is a change to the fleet's launch job and not to this card.

Evidence: `state/uat/210-hybrid-light/orchestrator/seat-priority-ab.md` in the primary checkout (git-ignored), with raw logs beside it.

## Re-brief (attempt 2, 2026-12-19)

Attempt 1's implementation is sound and is preserved. This attempt restores it and records the evidence; it is not a rebuild.

What happened: attempt 1 changed `src/app/orbit3d.ts` only and passed cases (a) to (e) with the reference's readings. Case (f) failed on the desktop build line alone (31.5 to 39.6 s against 22.35 s), and two verifier runs failed the same line (35,963 and 35,694 ms). The cause was the card and not the work: the 14.9 s base was read from a chat, and a seat's browser runs at a lower scheduling priority, where the unchanged base builds in about 32 s. The operator approved re-reading that base at seat priority, so criterion 1 (f) and the frozen test now carry 32.2 s (ceiling 48.3 s). The second verifier run also read one desktop frame median over its limit (17.7 ms against 16.7 ms at 6x) with the host's 1-minute load at 44; on a quiet host the same candidate reads 7.6 to 8.6 ms.

Do this, in order:

1. Restore the preserved work exactly: `git checkout 3fa4e3911c298d5eb741c33508409b7cc0b4329d -- src/app/orbit3d.ts` (the commit is on `wip/210-hybrid-light-attempt-1`). Do not tune, refactor or extend it. The verifier passed its scope, source reading and look pack twice, and the file must stay byte-identical to that commit: `git diff 3fa4e3911c298d5eb741c33508409b7cc0b4329d -- src/app/orbit3d.ts` prints nothing.
2. Do not edit `e2e/hybrid-light-210.contract.spec.ts` or any other frozen test. The test in your worktree already carries the re-frozen base.
3. Run in the foreground, one command at a time, with nothing else of yours running: `npm run verify`, then `uptime`, then `HYBRID_210=1 npx playwright test -c e2e/hybrid-light-210.config.ts`, then Regression commands 2 and 3.
4. If the frozen suite fails only on a timing line of case (f) (a frame median or the build time), record the readings and `uptime`, wait five minutes and run it once more, and no more than once. Do not change code to chase a timing reading. If it fails again, return `partial` with both sets of readings. A failure in cases (a) to (e) is not expected: return it with the output and do not rework the lighting.
5. Write the envelope as the card says, with every run of the frozen suite in it (not only the last), the `uptime` readings, and the output of the `git diff` in step 1.

Worker effort is medium for this attempt because the work is a restore and a run; the pairing is unchanged.

## Recovery log

- Attempt 1, dispatched 2026-12-19T03:16:23Z from `e7e4bc015`: worker returned `partial` (5 passed, 1 failed), then two verifier FAILs (04:33Z and 04:53Z) on criterion 1 case (f): desktop build 35,963 and 35,694 ms against 22,350 ms, and in the second run a desktop 6x median of 17.7 ms against 16.7 ms under host load. Referee rulings `reverify`, then `park`. The verdict, envelope and logs are retained under `state/uat/210-hybrid-light/attempt-1/` in the primary checkout, and the work is preserved at `wip/210-hybrid-light-attempt-1` (`3fa4e3911`). Diagnosis: the build base on the card was read at chat priority and no seat can meet it (`state/uat/210-hybrid-light/orchestrator/seat-priority-ab.md`); not an implementation defect. Repair: the operator-approved amendment of criterion 1 (f) and the frozen test, in the commit that adds this entry; no fixer round was used. Next attempt is 2 of 3.
