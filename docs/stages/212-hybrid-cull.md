# Stage card 212-hybrid-cull: The teardrop fringe returns in hybrid mode

## Metadata

- **Authored:** 2026-12-18
- **Orchestrator:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** medium
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/212-hybrid-cull
- **Depends on:** 211-hybrid-edge
- **Dispatch:** serial
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 3
- **Recovery attempt:** 2
- **Fix rounds:** 2
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** Opus works this because the cull is a bounded port (about 85 spike lines in the hybrid build loop of `orbit3d.ts`) with a clear reference; it does not need the frontier tier. Sol 6.1, the other family, judges from the browser, the diff and the look pack. Serial after 211 on the same file.
- **Open decisions:** none
- **Decided (operator):** of the combined spike arm, which includes this cull: "oh the combined looks good ill take yor recomendation looks promising". Standing constraint for this sim: the slow-converging fringe stays visible as dots. On the looks and the attempts, later the same day: "hmm i domt want to do too much reviewing im not about can you just run with it and use your judgement"; at the start prompt he accepted three attempts per card and a stop at 18:00 GMT on 2026-12-19. So for this run the orchestrator makes the look after each card and the operator looks once at hand-back.

## Surfacing concern

Hybrid removes every point the 768 grid calls periodic: of 17.4M points it removes 13.8M, and only about 5.3M of those sat under a drawn sheet (1.6M under a fully drawn sheet, 3.7M under a faded one); 5.7M were in periodic cells with no sheet triangle and 2.8M were removed on their own label alone. So most of the teardrop fringe at the opening is gone (`docs/plans/assets/2026-12-18-hybrid-levers/opening-left-end-hybrid-today.jpg` against `opening-left-end-cloud.jpg`). The spike's coverage cull (`spike/hybrid-edge-levers`, commit `6b167d5a4`, `?hybridCull=coverage`) removes a point only in proportion to the sheet drawn over it, and only if the point's own orbit reached that sheet's period, decided at build time in c only. The fringe returns (`opening-left-end-combined.jpg`); the combined arm draws about 12.4M points.

## Objective

In hybrid mode, with no flag, the teardrop fringe at the opening sparkles like the cloud's, with 210's light and 211's edge intact, cloud unchanged, and the frame time within the tablet bound.

## Visual goal

The operator's words on the combined arm: "oh the combined looks good ill take yor recomendation looks promising"; his standing constraint that the slow-converging fringe stays visible as dots. Target: `opening-left-end-combined.jpg` and `opening-half-combined.jpg` against `opening-left-end-light-edge.jpg` (211's state) and the cloud images; at the cusp end `cusp6x-seams-combined.jpg` and `cusp11x-combined.jpg`. The fringe tendrils around the period-2 teardrop and the left end read as points, as in cloud.

## Inputs (read these in your own context)

- `docs/plans/2026-12-18-hybrid-levers.md` and the images it lists.
- The coverage cull as it stands at the spike tip: `git show spike/hybrid-edge-levers:src/app/orbit3d.ts`, the relabel loop in `finaliseHybrid` (the `cullable` own-period test and the coverage weight). `6b167d5a4` is its first version and lacks the own-period test, so port from the tip, not from that commit alone. `git show 35dbe6c88` adds the spike's point census (`pointsDrawn`), useful as a check.
- `src/app/orbit3d.ts` (hybrid cloud build: `replaceableSlots`, the sheet coverage it reads, `resolvedCloud.weights`).
- `e2e/hybrid-cull-212.contract.spec.ts` and `e2e/hybrid-cull-212.config.ts`.

Do not read anything else unless you need to; keep your context lean.

## Intended path claims

1. `src/app/orbit3d.ts` for the cull and its census.
2. `src/app/webglRenderer.ts` for the one new data attribute.

## Deliverables

1. Port the coverage cull so it is what hybrid mode does, on top of 210 and 211: a point is culled only in proportion to the coverage of the sheet drawn over its parameter, and only if its own orbit reached that sheet's period; decided once at build time, in c only, never per frame or per camera pose. No URL flag, no user-facing parameter, no `SimKernel` or kernel schema change.
2. In hybrid mode the canvas carries `data-orbit3d-hybrid-drawn-points`: the number of hybrid point-pass points drawn with non-zero weight after the cull, set when the build completes. It counts the points finally drawn, after any reuse of freed slots; the spike's census `pointsDrawn` in `35dbe6c88` is taken before slot replacement, so it is a lower bound and a cross-check, not the definition. It is a diagnostic attribute beside the existing `data-orbit3d-hybrid-cloud-points`, whose meaning does not change.

## Constraints

- No point is lost while the camera moves: the cull depends on c only, never on the camera; the backing store stays at the device pixel ratio.
- Keep 210's light and 211's edge: their frozen suites stay green (Regression).
- No change to the cloud path or the point budgets.
- iPad cost matters: the tablet frame-time bound below is binding.
- Do not edit any frozen test; a re-pin needs the operator's yes.
- No release, no push, no publish.

## Checks

- red: HYBRID_212=1 npx playwright test -c e2e/hybrid-cull-212.config.ts
- green: npm run verify

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. **Frozen suite.** Worker and verifier each run `HYBRID_212=1 npx playwright test -c e2e/hybrid-cull-212.config.ts` on the candidate: 6 passed, 0 skipped. Cases: (a) cloud frames byte-identical to the base at the five poses; (b) at the opening, in the left-end rectangle (960, 760, 400, 300) and the left-column rectangle (900, 700, 300, 500), the share of sparkle pixels (brighter than their 7 by 7 neighbourhood mean by more than 25 luma levels, what a lone point draws) is 0.85 to 1.3 of cloud's; (c) at least 75% of the left-end rectangle is within 16 levels of the cloud frame in every channel; (d) no-op guard: at least 30% of the left end's 16 px blocks differ by more than 6 levels from the hybrid frame of the 211 reference (light plus edge), this card's starting point; (e) `data-orbit3d-hybrid-drawn-points` is present, at least 0.5 of `data-orbit3d-points` and at most all of them (hybrid today draws about 0.23), and while the camera spins and zooms it and the other build-time counts never change and the backing store stays at the device pixel ratio, desktop and tablet; (f) tablet frame time at most max(1.25 x base, base + 3 ms) against 4.1, 4.5 and 4.3 ms, desktop medians at most 20 ms (the light and edge already bring the opening to about 14 ms on the planning Mac, so 16.7 would fail a correct build on a busy machine), desktop build at most max(1.5 x 14.9 s, 14.9 s + 5 s). Baseline: on dbaa46baa, (b) sparkle ratio 0.56 (left end) and 0.54 (left column), (c) 39% near cloud and (e) no `data-orbit3d-hybrid-drawn-points` fail; (d) passes on the base because it is measured against the 211 reference, which the base differs from in 55% of blocks. On the 211 reference (the predecessor) (b) 0.67 and 0.70, (c) 60%, (d) 0% and (e) fail (the attribute reads 0 with the cull off). On the 212 reference 6 passed: 1.03 and 1.03, 86%, 60%, drawn 0.65 of built on desktop and 0.62 on the tablet tier. Timing figures in (f) were measured under a load average of 80 to 280 and are to be re-measured quiet by the orchestrator.
2. **Regression.** Verifier runs `npm run verify` (exit 0) and the commands in Regression below with their stated expectations.
3. **Scope.** Verifier reads `git diff --name-only <dispatch base> HEAD` and `git status --porcelain --untracked-files=all`: only the paths in Intended path claims change, apart from the dispatch's own `state/` evidence. One sentence with line numbers: where the cull reads the drawn sheet's coverage and the point's own period, and that nothing in it reads the camera. No URL flag the cull depends on, no kernel parameter. Other observations go in `additional_findings`.
4. **Look pack.** The frozen run leaves `test-results/hybrid-cull-212/hybrid-212-frames/{cloud,hybrid}/<pose>.png` (each hybrid-lever suite has its own output directory). The verifier compares `hybrid/opening.png` (left-end rectangle) and `hybrid/cusp6x.png`, `hybrid/cusp11x.png` with the reference images in Visual goal and answers, one sentence each: do the fringe tendrils at the left end read as points as in cloud; are 211's smooth outlines and 210's glow still there. A missing fringe, a returned sawtooth or grey film in the look pack FAILS the stage even when every number passes. This list is the whole of the visual judgement; anything else goes in `additional_findings`.
5. **Look after landing (delegated to the orchestrator for this run).** Served from a look worktree with `public/baked` linked, the orchestrator looks at hybrid on a live page with the camera moving, at the opening and the cusp end 6x and 11x on desktop, against the reference images, and records the verdict in the run log. An adverse look is parked for the operator, who decides whether to repair or revert. The operator's own look, on desktop and on the iPad, is at hand-back.

Named non-goals, each put to the operator at hand-back:
- Kept fringe points show as rows of the cloud lattice along some rims at 11x (`cusp11x-combined.jpg`). Question: acceptable, or a follow-up card?
- Hybrid now draws far more points than today (the 212 reference reports 11,395,652 of 17,447,088 on desktop and 1,578,613 of 2,537,680 on the tablet tier, against about 4.0M and 0.4M hybrid cloud points today): the point saving that motivated hybrid ("could free up points for more detail") is mostly spent on the fringe. Question: is spending the freed points on more detail a next card?
- The desktop frame time rises (spike quiet run: hybrid today 7.3 to 8.4 ms, combined 8.9 to 13.6 ms; the frozen run measured 13.6 ms at the opening; this card's own frozen ceiling is 20 ms, but the 210 and 211 suites in Regression bind desktop medians at 16.7 ms, so 16.7 ms is the ceiling that decides; the all-levers reference meets it at 13.6 to 13.9 ms). Question: is that acceptable on the Mac?

## Regression

From the repo root after `npm run verify`, the verifier runs:

1. `HYBRID_212=1 npx playwright test -c e2e/hybrid-cull-212.config.ts` (criterion 1).
2. `HYBRID_211=1 npx playwright test -c e2e/hybrid-edge-211.config.ts`: expected 6 passed. Its desktop ceiling of 16.7 ms, and 210's, are stricter than this card's 20 ms and bind the candidate.
3. `HYBRID_210=1 npx playwright test -c e2e/hybrid-light-210.config.ts`: expected 6 passed.
4. `INSIDE_OUT_CYCLING=1 npx playwright test e2e/inside-out-cycling.contract.spec.ts --output=test-results/inside-out-cycling-98`: expected 4 passed. The `--output` folder is required: this suite uses the default Playwright config, which clears its output folder at start, and without it the run would delete the look packs.
5. `node --test src/sims/logistic-mandelbrot/kernel.test.cjs`: expected exit 0.

## Contract test

- **Test file:** e2e/hybrid-cull-212.contract.spec.ts
- **Assertions digest:** sha256:48b377281011c1d606933b72f0ead49ba43603e0a0c14d7f3107cb089d08dd2a
- **Oracle command:** `HYBRID_212=1 npx playwright test -c e2e/hybrid-cull-212.config.ts`
- **Oracle proof:** see Readiness review.

## Out of scope

Spending the freed points on more detail, the lattice rows at 11x, the light's exponent and pale band, the edge's comb, the default geometry mode, presets, the CPU fallback, publishing.

## Budget

- **Worker wall-clock:** 75 minutes
- **Verifier wall-clock:** 90 minutes
- **Spend basis:** 5M per attempt including cached reads, about 2.5M worker (an 85-line port) and 2.5M verifier (three browser suites, the diff and the look pack). 15M default loop allowance over two fix rounds. Preparation recorded separately.

## Dispatch envelope

Write `state/envelopes/212-hybrid-cull.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command, exit status and pass/skip counts, the case JSON lines the suite prints, and the look-pack path. No missing evidence may pass.

## Family-specific notes

Headless Chromium needs `--use-angle=metal --enable-gpu` (the config adds them). The suite starts its own dev server on 127.0.0.1:5312 and takes about 6 minutes on a quiet machine (32 minutes under a load average near 200; the per-test timeout is 20 minutes). Run it in the foreground. Stop only servers your seat started.

Timing lines (added by the orchestrator on 2026-12-19, after card 210): a seat's browser runs at a lower scheduling priority than an interactive chat's, so the frame-time and build-time readings of case (f) move with whatever else the host is doing (on card 210 the same tree read a build of 37.5 s and of 51.0 s twenty minutes apart). Record `uptime` before the frozen suite. If the suite fails only on a timing line of case (f), record the readings and `uptime`, wait five minutes and run it once more, and no more than once; put every run in the envelope, not only the last. Do not change code to chase a timing reading that a second run does not repeat. A failure in any other case is a real failure.

## Readiness review

- **Base red (dbaa46baa, 2026-12-19, lane worktree, Chromium Metal headless, dev server reused on 127.0.0.1:5331 via `HYBRID_LEVERS_PORT`):** `HYBRID_212=1 npx playwright test -c e2e/hybrid-cull-212.config.ts` second run: (b) "left-end sparkle ratio" 0.555 < 0.85, (c) "left-end share within 16 levels of cloud" 0.390 < 0.75, (e) attribute missing (`toMatch` on undefined); (d) passed (0.553). Case (a) hit the 20-minute per-test timeout in both base runs while the machine's load average stood between 80 and 280, after printing hashes equal to the frozen ones at all five poses (the frames on disk hash to the frozen values); it passed on both references. That is an environment gap, not a product red.
- **Predecessor red (`../emergence-lab-carding/ref-hybrid-211`, light and `mu` edge on, plus the one-line drawn-attribute patch):** exit 1, 4 failed, 2 passed, 28.5 min: (b) 0.674 and 0.699, (c) 0.601, (d) 0 "left-end changed block share", (e) "points drawn over points built" (0 with the cull off). Replay against the landed 211 before queueing; there the attribute is absent, so (e) fails on `toMatch` instead.
- **Reference green (`../emergence-lab-carding/ref-hybrid-212`, all three levers on, `webglRenderer.ts` patched to copy the spike's `cullCensus.pointsDrawn` into `data-orbit3d-hybrid-drawn-points`):** exit 0, 6 passed, 32.4 min under load. Sparkle 1.034 and 1.034, near cloud 0.859, guard 0.60, drawn 11,395,652 of 17,447,088 (desktop) and 1,578,613 of 2,537,680 (tablet), counts constant over 90 motion samples and 17 cameras. Cost, measured under load and to be re-measured quiet by the orchestrator: tablet 4.4, 5.9, 5.9 ms; desktop 13.6, 11.7, 9.8 ms; build 9.1 s.
- **Why the guard is against 211:** 212 starts from 211, and the 211 reference already differs from the base in 55% of the left-end blocks, so a base fingerprint would let a build without the cull pass. Against the 211 frame the 212 reference changes 60% and the 211 reference 0%.
- **Not frozen:** the lattice rows at 11x (non-goal above); spending the freed points.
- **Without `public/baked`:** see 210's Readiness review.
- **`autometta card-test`:** cannot replay npm checks here (its clone has no dependencies); replayed by hand.
- **Seat and device:** the Sol seat runs on the same Mac and GPU as these readiness runs. The tablet viewport is desktop Chromium emulation; it says nothing about a real iPad. Corrected 2026-12-19 after card 210's first attempt: a worker or verifier started by the tick runs its browser at scheduling priority 20 (the carding chat's ran at 46 to 54), where a build reads longer and frame medians rise with host load, so the chat readings above do not describe a seat.
- **Owed by the orchestrator before this card is queued, recorded in the run log and appended here:** the timing figures re-measured on a quiet machine, and this suite replayed red on the landed 211. Timing, done 2026-12-19 at seat priority (`taskpolicy -c utility`) on a quiet host (1-minute load 6 to 10), cost case only, on the all-levers reference. This suite: tablet 4.3, 5.0, 4.8 ms; desktop 14.0, 11.3, 8.8 ms; desktop build 14.2 s against the 22.35 s ceiling. The 210 suite: tablet 4.5, 5.0, 4.8 ms; desktop 14.7, 11.8, 9.1 ms; build 15.7 s. So the build base needs no change, and the desktop opening median sits 2.0 to 2.7 ms under the 16.7 ms ceiling that decides; because a seat's medians rise with host load, this card is queued only with the host quiet. Logs: `state/uat/210-hybrid-light/orchestrator/ab/ref212-utility-own212.log` and `ref212-utility-suite210.log` in the primary checkout (git-ignored). Red replay, done 2026-12-19 by the orchestrator against the landed 211 (`2ae8ee83a`, at dev tip `795a07531`, look worktree, the config's own server, 1-minute load 13 at the start): exit 1, 4 failed, 2 passed, 0 skipped, 3.9 min, the Predecessor red's cases with its numbers: (b) "left-end sparkle ratio" 0.675 < 0.85 (left column 0.699), (c) "left-end share within 16 levels of cloud" 0.601 < 0.75, (d) "left-end changed block share" 0 < 0.3, so the landed 211 matches the frame the guard was taken from, (e) `toMatch` on the absent attribute; (a) cloud hashes equal to the frozen ones and (f) cost pass (tablet 4.0, 4.4, 4.7 ms; desktop 9.9, 9.8, 8.5 ms; desktop build 10.5 s). Log: `state/uat/212-hybrid-cull/orchestrator/red-on-landed-211.log` in the primary checkout (git-ignored).
- **Cold read:** GPT-6.1 Sol, other family, read-only, 2026-12-19 (`state/carding-20261218-hybrid-levers/coldread-212.md` in the primary checkout). Folded in: which desktop ceiling decides (16.7 ms, through the 210 and 211 suites); the cull is ported from the spike tip, which has the own-period test the first cull commit lacks; the drawn-points attribute counts final points after slot replacement; the delegated look is recorded in the plan. Kept as written and binding: constant counts in motion do not prove coverage follows the drawn sheet, so the source reading and the look pack decide that. No finding left unassigned.

## Re-brief (attempt 2, 2026-12-20)

Attempt 1's implementation is sound and is preserved. This attempt restores it and records the evidence on a quiet host; it is not a rebuild, and no code changes whatever the readings.

What happened: attempt 1 changed `src/app/orbit3d.ts` and `src/app/webglRenderer.ts` and passed cases (a) to (e) with the reference's readings; the verifier passed scope, the source reading and the look pack. Every failure was a timing line read while the Mac was busy with other sessions' work (headless browsers on the same GPU, test runs, sweeps, an hourly backup). The worker's two runs of this suite failed case (f). The verifier's own run of this suite and of the 210 suite passed all six (this suite: tablet 4.4, 5.6, 5.5 ms; desktop 14.8, 12.7, 9.9 ms; build 15.4 s), and its two runs of the 211 suite failed that suite's cost case only. Criterion 1 needs a passing run from the worker as well as from the verifier, so no re-verification could clear the stage. The orchestrator did not queue this attempt until the host was quiet. Its two probes of this candidate at seat priority on the evening of 2026-12-19, taken while other sessions were using the GPU and the CPU, failed the 211 suite's cost case; a third on 2026-12-20 at 09:57Z, with no other session's browser running, passed it (tablet 4.3, 5.6, 5.1 ms; desktop 14.9, 12.6, 11.7 ms; desktop build 12.6 s). All three are in `state/uat/212-hybrid-cull/orchestrator/probe/` in the primary checkout.

This attempt is cut from `dev` at `2d558faba`. Since attempt 1's base (`4e1a5f578`) `dev` has gained only other cards' documents, frozen tests, art and training files; none of them touches `src/app/orbit3d.ts`, `src/app/webglRenderer.ts` or the 210, 211 and 212 suites.

Do this, in order:

1. Restore the preserved work exactly: `git checkout ee647c95a156d5138a314aafa2857351bee43b8f -- src/app/orbit3d.ts src/app/webglRenderer.ts` (the commit is on `wip/212-hybrid-cull-attempt-1`). Do not tune, refactor or extend it: `git diff ee647c95a156d5138a314aafa2857351bee43b8f -- src/app/orbit3d.ts src/app/webglRenderer.ts` prints nothing, before and after your runs.
2. Do not edit any frozen test.
3. Quiet check, worker and verifier, before each timed suite (the 212, 211 and 210 suites): record `uptime` and `ps -Ao pri,pcpu,etime,comm -r | head -14`. If a `chrome-headless-shell` that is not yours is running (another session using the same GPU; yours show the priority of your own seat and your own start time), wait and look again each minute, for at most ten minutes; then run the suite whatever the state, and record what you saw and how long you waited. Do not wait on the load average: your own previous suite raises it by 20 or more for several minutes. This serves the card's quiet-host condition; it changes no bound and no count of permitted runs.
4. Worker: run in the foreground, one command at a time, with nothing else of yours running: the quiet check, then `HYBRID_212=1 npx playwright test -c e2e/hybrid-cull-212.config.ts`, then `npm run verify`. That suite is the only timed receipt criterion 1 asks of the worker. Do not run the 211, 210 or cycling suites: the Regression list is the verifier's, and every extra browser run lengthens the time the host must stay quiet.
5. If the suite fails only on a timing line of case (f), record the readings and the quiet check, wait five minutes, repeat the quiet check and run it once more, and no more than once. Do not change code to chase a timing reading. If it fails again, return `partial` with both sets of readings. A failure in cases (a) to (e) is not expected: return it with the output and do not rework the cull.
6. Write the envelope as the card says, with every run of the suite in it (not only the last), each quiet check, the look-pack path and the output of the `git diff` in step 1.

Worker effort is medium for this attempt because the work is a restore and a run; the pairing is unchanged.

## Recovery log

- Attempt 1, dispatched 2026-12-19T20:11:04Z from `4e1a5f578`: worker returned `partial` (two runs of this suite, each 5 passed and 1 failed, case (f) only), then verifier FAIL at 21:15Z on criteria 1, 2, 6, 7 and 8, all classed environment: no passing worker receipt for criterion 1, and the 211 suite's cost case failed in both permitted runs (tablet 8.6 and 8.1 ms, then 10.0 and 12.1 ms, against 7.5 and 7.3 ms; desktop opening 20.4 then 19.5 ms against 16.7 ms), while the verifier's own 212 and 210 runs passed all six. Referee ruling `park`, recommending a second attempt on the preserved candidate with the card and frozen suites unchanged; no fixer round was used. The verdict, envelope, referee ruling and logs are retained under `state/uat/212-hybrid-cull/attempt-1/` in the primary checkout, and the work is preserved at `wip/212-hybrid-cull-attempt-1` (`ee647c95a`). Diagnosis: host contention from other sessions, not an implementation defect and not a test defect (`state/uat/212-hybrid-cull/orchestrator/probe/` holds the orchestrator's probes with a process sample beside each). Repair: none to the code; this re-brief restores the preserved work and adds a check for other sessions' browsers before each timed suite. The operator approved the second attempt on 2026-12-20 ("go now"). Next attempt is 2 of 3; a timing-only failure of attempt 2 parks the stage for the operator.
