# Stage card 211-hybrid-edge: No sawtooth seams and a smooth outline on hybrid sheets

## Metadata

- **Authored:** 2026-12-18
- **Orchestrator:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Worker:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** high
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/211-hybrid-edge
- **Depends on:** 210-hybrid-light
- **Dispatch:** serial
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 3
- **Recovery attempt:** 2
- **Fix rounds:** 2
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** Fable works this because it is the largest and most open-ended of the three levers (about 1,200 spike lines: cycle continuation, phase-ordered branches, a dilated mesh, a per-fragment signed-distance cut, seams between a period and its multiple) and the same model built it in the spike in one session; it ports, it does not rediscover. Sol 6.1, the other family, judges from the browser, the diff and the look pack. Serial after 210 on the same file.
- **Open decisions:** none
- **Decided (operator):** the jagged edge he means is "the dark sawtooth seams at the cusp end of the period-1 sheet at about 6x and 11x zoom" (confirmed 2026-12-18); his ask was to improve "the hybrid approach that could free up points for more detail if we can sort the jagged edge problem out"; of the combined spike arm: "oh the combined looks good ill take yor recomendation looks promising". The edge variant is the spike's `mu` (true-boundary cut), the one in the combined arm he saw. On the looks and the attempts, later the same day: "hmm i domt want to do too much reviewing im not about can you just run with it and use your judgement"; at the start prompt he accepted three attempts per card and a stop at 18:00 GMT on 2026-12-19. So for this run the orchestrator makes the look after each card and the operator looks once at hand-back.

## Surfacing concern

Hybrid numbers a cycle's branches by sorted height. Where two branches cross as seen from the side, the sorted order swaps and each branch gets a crease one 768-grid cell wide, which meshes as teeth: the dark sawtooth seams at the cusp end (`docs/plans/assets/2026-12-18-hybrid-levers/cusp6x-seams-hybrid-today.jpg`, `cusp6x-seams-hybrid-today-flat.jpg`). The spike (`spike/hybrid-edge-levers`, commit `56fcff72c`, `?hybridEdge=mu`) numbered branches by cycle phase, carried across each component by continuing the cycle from neighbouring cells; widened the mesh two cells past the data edge and cut it per fragment by a signed-distance field with a 2.5 px feather; placed seams where a period meets its multiple; and, in the `mu` variant, cut at the true component boundary (cycle multiplier 1) where the exact classifier applies. The teeth went; cutting the outline alone did not remove them. With the sampled-mask cut (`sdf`) the period-1 fold outline at 11x stayed stepped; `mu` smoothed it (`cusp11x-fold-combined-sampled-mask-edge.jpg` against `cusp11x-fold-combined.jpg`).

## Objective

In hybrid mode, with no flag, the sheets have no sawtooth seams and a smooth outline across the shipped camera range, judged on the flat diagnostic at the cusp end 6x and 11x, the fork at 14.6x and the bulb rim, with the 210 light intact and cloud unchanged.

## Visual goal

The operator's words: "the hybrid approach that could free up points for more detail if we can sort the jagged edge problem out", and of the combined arm "oh the combined looks good ill take yor recomendation looks promising". Target: `cusp6x-seams-light-edge.jpg` (this card's expected state, light plus edge) against `cusp6x-seams-light.jpg` (210's state, teeth still there) and `cusp6x-seams-cloud.jpg`; at 11x `cusp11x-light-edge.jpg` and the fold detail `cusp11x-fold-combined.jpg`; the flat diagnostic `cusp6x-seams-light-edge-flat.jpg` against `cusp6x-seams-hybrid-today-flat.jpg`. No dark sawtooth along the crossing at the cusp end; the top outline of the period-1 fold at 11x is a smooth curve, not steps. The missing teardrop fringe is 212's job.

## Inputs (read these in your own context)

- `docs/plans/2026-12-18-hybrid-levers.md` and the images it lists.
- `git show 56fcff72c` (edge lever, the `mu` path: `edgeMu`, which also turns on the height refinement near the outline), `git show spike/hybrid-edge-levers:src/app/hybridEdge.ts`, tuning defaults in `git show spike/hybrid-edge-levers:src/app/hybridLevers.ts` callers (`dilate` 2, `feather` 2.5, `heightErrorPx` 0.5, `refineDepth` 3, `leafBudget` 120000, `refineBand` 2.5).
- `src/app/orbit3d.ts` (surface build, `sortedHeights`, mesh upload, surface shader), `src/app/orbitSurface.ts`, `src/app/orbitSurfaceComponents.ts`.
- `docs/INTERFACE.md`, section on testing a pure `src/app` module (`tsconfig.test.json` include list, preflight in `scripts/run-kernel-tests.cjs`).
- `e2e/hybrid-edge-211.contract.spec.ts` and `e2e/hybrid-edge-211.config.ts`.

Do not read anything else unless you need to; keep your context lean.

## Intended path claims

1. `src/app/orbit3d.ts` for the surface build, the dilated mesh and the fragment cut.
2. `src/app/orbitSurface.ts` and `src/app/orbitSurfaceComponents.ts` for mesh assembly, seams and phase-ordered branches.
3. `src/app/hybridEdge.ts` (new, pure: cycle continuation and the edge fields), `src/app/hybridEdge.test.cjs` (new), `tsconfig.test.json` (add `src/app/hybridEdge.ts` to `include`).

## Deliverables

1. Port the spike's `mu` edge lever so it is what hybrid mode does, on top of 210's light: branches numbered by cycle phase (continuation from neighbouring cells), mesh widened two cells past the data edge, per-fragment cut by the signed-distance field with a 2.5 px feather, seams where a period meets its multiple, the true-boundary cut where the exact classifier applies (sampled-mask cut elsewhere), and the outline height refinement the `mu` path turns on. No URL flag, no user-facing parameter, no `SimKernel` or kernel schema change. `?surfaceDiagnostic=flat` keeps working and shows the new outline.
2. `src/app/hybridEdge.ts` as a pure module (no DOM, no WebGL) holding at least the cycle continuation, tested by `src/app/hybridEdge.test.cjs` through `.test-build/app/hybridEdge.js`, with `src/app/hybridEdge.ts` added to the `include` array of `tsconfig.test.json` (the preflight in `scripts/run-kernel-tests.cjs` already names a missing entry; do not edit it). Cases: a period-1 and a period-2 cycle continue to a neighbouring parameter inside the component with multiplier below 1 and to one just outside with multiplier above 1; continuation returns null near a root point (multiplier 1) rather than a wrong cycle.

## Constraints

- No point is lost while the camera moves; the backing store stays at the device pixel ratio.
- Keep 210's light: 210's frozen suite stays green (Regression).
- No change to the cloud path, the point budgets, or which points hybrid culls (212's job).
- iPad cost matters: the tablet frame-time bound below is binding. The triangle cap stays as it is.
- Do not edit any frozen test; a re-pin needs the operator's yes.
- No release, no push, no publish.

## Checks

- red: HYBRID_211=1 npx playwright test -c e2e/hybrid-edge-211.config.ts
- green: npm run verify

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. **Frozen suite.** Worker and verifier each run `HYBRID_211=1 npx playwright test -c e2e/hybrid-edge-211.config.ts` on the candidate: 6 passed, 0 skipped. Cases: (a) cloud frames byte-identical to the base at the five poses; (b) edge roughness on the flat diagnostic, the summed outline length of three luminance level sets (point specks removed) over its length after a 9 px box-majority smoothing, at most 1.24 in the cusp-end 6x zigzag rectangle, 1.16 in the 11x view rectangle, 1.12 in the fork upper-edge rectangle and 1.10 in the bulb rim rectangle; (c) no-op guard: at least 25% of the 32 px blocks of the flat diagnostic in the 6x and 11x rectangles differ from the base by more than 6 levels; (d) the rendered hybrid look pack captures at all five poses without page errors; (e) while the camera spins and zooms, the build-time point and triangle counts never change and the backing store stays at the device pixel ratio, desktop and tablet (a guard against motion rebuilding, swapping or thinning the cloud; a thinning inside the draw call is criterion 3's diff reading); (f) tablet frame time at most max(1.25 x base, base + 3 ms) against 4.1, 4.5 and 4.3 ms, desktop medians at most 16.7 ms, desktop build at most max(1.5 x 14.9 s, 14.9 s + 5 s). Baseline: on dbaa46baa, 2 failed and 4 passed: (b) "cusp6x zigzag-seams roughness" 1.342 (11x 1.234, fork 1.194, bulb 1.155, all over their ceilings), (c) 0% of blocks changed. On the 210 reference (light only, the predecessor) the same 2 fail with the same numbers: the light does not touch the flat diagnostic. On the 211 reference 6 passed: roughness 1.147, 1.094, 1.052, 1.052; guard 59% and 41%. The all-levers reference also passes (1.158, 1.092, 1.054, 1.057; guard 68% and 44%). The flat-diagnostic roughness does not separate the true-boundary cut from the sampled-mask cut (the `sdf` variant scores 1.182, 1.096, 1.029, 1.046 and would pass): that distinction rests on criteria 3 and 4.
2. **Regression.** Verifier runs `npm run verify` (exit 0, including `src/app/hybridEdge.test.cjs`) and the commands in Regression below with their stated expectations.
3. **Scope.** Verifier reads `git diff --name-only <dispatch base> HEAD` and `git status --porcelain --untracked-files=all`: only paths in Intended path claims change, apart from the dispatch's own `state/` evidence. No URL flag the new edge depends on, no kernel parameter, no `docs/INTERFACE.md` change. One sentence with line numbers each: where branches are ordered by cycle phase; where the cut uses the true component boundary. Other observations go in `additional_findings`.
4. **Look pack.** The frozen run leaves `test-results/hybrid-edge-211/hybrid-211-frames/{cloud,hybrid,flat}/<pose>.png` (each hybrid-lever suite has its own output directory). The verifier compares `hybrid/cusp6x.png` and `hybrid/cusp11x.png` (crop the rectangles in `docs/plans/2026-12-18-hybrid-levers.md`) with the reference images in Visual goal and answers, one sentence each: is there any dark sawtooth seam along the period-1 crossing at the cusp end at 6x or 11x, outside the two exempt rectangles named below; is the top outline of the period-1 fold at 11x (rectangle 550, 550, 500, 400) a smooth curve or stepped like `cusp11x-fold-combined-sampled-mask-edge.jpg`; is the 210 glow still there. A sawtooth seam or a stepped fold outline in the look pack FAILS the stage even when every number passes. Two rectangles of `hybrid/cusp11x.png` are exempt from the sawtooth question, because the reference itself keeps a short comb there (device pixels x, y, w, h): the cusp tip 680, 730, 100, 100 and one seam 1020, 440, 130, 100. Inside them a comb no longer than 100 px is the named non-goal below; a comb longer than that, or teeth anywhere outside them at 6x or 11x, fails. This list is the whole of the visual judgement; anything else goes in `additional_findings`.
5. **Look after landing, before 212 is queued (delegated to the orchestrator for this run).** Served from a look worktree with `public/baked` linked, the orchestrator looks at hybrid on a live page with the camera moving at the cusp end 6x and 11x, the fork and the bulb, against the reference images, and records the verdict in the run log before 212 is queued. An adverse look parks the sequence: no successor is queued, and whether to repair or revert the landed card is the operator's decision. The operator's own look is at hand-back.

Named non-goals, each put to the operator at hand-back:
- A short comb remains at the cusp tip and on one seam at 11x in every spike variant (`cusp11x-light-edge.jpg`, centre and upper right; in the full frame, the two exempt rectangles of criterion 4). Question: acceptable, or a follow-up card?
- The outline height refinement the `mu` path turns on leaves 81 quads over its 0.5 px budget at the depth cap (median residual 0.23 px, 95th centile 0.49 px). The two worst (166 and 111 px) are grid cells (8, 383) and (8, 384), c about -1.9668 on the real axis, a period-6 window inside the chaotic curtain at the far end of the real axis: at the opening they project to a thin vertical sliver at device x 1820 to 1890, y 266 to 1197 inside that curtain, are off screen at the cusp end 6x and 11x and at the fork, and fall at device x 2130 to 2470 at the bulb pose. The rest are at most 4.4 px, at the top edge of the domain (c about -0.13 - 0.988i and -0.05 +/- 0.98i). Question: is a residual inside the chaotic curtain acceptable?
- Steep sheets of small bulbs at the cusp end read as tall vertical bars; they are real sheets (hybrid today shows them thinner). Question: are they acceptable?

## Regression

From the repo root after `npm run verify`, the verifier runs:

1. `HYBRID_211=1 npx playwright test -c e2e/hybrid-edge-211.config.ts` (criterion 1).
2. `HYBRID_210=1 npx playwright test -c e2e/hybrid-light-210.config.ts`: expected 6 passed.
3. `INSIDE_OUT_CYCLING=1 npx playwright test e2e/inside-out-cycling.contract.spec.ts --output=test-results/inside-out-cycling-98`: expected 4 passed. The `--output` folder is required: this suite uses the default Playwright config, which clears its output folder at start, and without it the run would delete the look packs.
4. `node --test src/sims/logistic-mandelbrot/kernel.test.cjs`: expected exit 0.

## Contract test

- **Test file:** e2e/hybrid-edge-211.contract.spec.ts
- **Assertions digest:** sha256:1000c2a54a73acdc57426662be38f12fb87cdd33ce3f568fc9e731302f1b53cf
- **Oracle command:** `HYBRID_211=1 npx playwright test -c e2e/hybrid-edge-211.config.ts`
- **Oracle proof:** see Readiness review.

## Out of scope

The coverage cull (212), the light's zoom exponent and the pale band (210's non-goals), the triangle cap, the default geometry mode, presets, the CPU fallback, publishing.

## Budget

- **Worker wall-clock:** 150 minutes
- **Verifier wall-clock:** 75 minutes
- **Spend basis:** 8M per attempt including cached reads, about 5.5M worker (a 1,200-line spike diff into a 5,000-line file plus a new pure module and its test) and 2.5M verifier (two browser suites, the diff reading and the look pack). 24M default loop allowance over two fix rounds. Preparation recorded separately.

## Dispatch envelope

Write `state/envelopes/211-hybrid-edge.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command, exit status and pass/skip counts, the case JSON lines the suite prints, and the look-pack path. No missing evidence may pass.

## Family-specific notes

Headless Chromium needs `--use-angle=metal --enable-gpu` (the config adds them). The suite starts its own dev server on 127.0.0.1:5311 and takes about 8 minutes. Run it in the foreground. Stop only servers your seat started.

Timing lines (added by the orchestrator on 2026-12-19, after card 210): a seat's browser runs at a lower scheduling priority than an interactive chat's, so the frame-time and build-time readings of case (f) move with whatever else the host is doing (on card 210 the same tree read a build of 37.5 s and of 51.0 s twenty minutes apart). Record `uptime` before the frozen suite. If the suite fails only on a timing line of case (f), record the readings and `uptime`, wait five minutes and run it once more, and no more than once; put every run in the envelope, not only the last. Do not change code to chase a timing reading that a second run does not repeat. A failure in any other case is a real failure.

## Readiness review

- **Base red (dbaa46baa, 2026-12-18, lane worktree, Chromium Metal headless, dev server reused on 127.0.0.1:5331 via `HYBRID_LEVERS_PORT`):** `HYBRID_211=1 npx playwright test -c e2e/hybrid-edge-211.config.ts` exit 1, 2 failed, 4 passed, 0 skipped, 7.0 min. First failing assertions "cusp6x zigzag-seams roughness" (1.342 > 1.24) and "cusp6x changed block share" (0 < 0.25). Base cost: tablet 4.4, 5.4, 4.8 ms; desktop 9.0, 8.5, 8.1 ms; build 15.4 s.
- **Predecessor red (`../emergence-lab-carding/ref-hybrid-210`, light on):** exit 1, the same 2 failed with the same numbers, 4 passed. Replay against the landed 210 before queueing: the intended red is the same two cases. Replayed by the orchestrator on 2026-12-19 against the landed 210 (`01efbbce1`, look worktree, the config's own server, 1-minute load 6.7 to 7.5): exit 1, 2 failed, 4 passed, 0 skipped, 4.5 min; "cusp6x zigzag-seams roughness" 1.342 > 1.24 and "cusp6x changed block share" 0 < 0.25, roughness 1.342, 1.234, 1.194, 1.155 as above; cloud hashes, motion and cost pass. Log: `state/uat/211-hybrid-edge/orchestrator/red-on-landed-210.log` in the primary checkout (git-ignored).
- **Reference green (`../emergence-lab-carding/ref-hybrid-211`, spike `35dbe6c88` with light and `mu` edge defaults flipped on):** exit 0, 6 passed (second run; the first timed out in case (a) at 10.4 min while the machine's load average stood above 200, which is why the config's per-test timeout is 20 minutes). The all-levers reference: 6 passed (tablet 4.6, 5.6, 5.2 ms; desktop 13.9, 12.2, 9.9 ms; build 9.5 s).
- **Not frozen, by finding:** the stepped fold outline of the sampled-mask cut shows only in the rendered frame; neither flat-diagnostic roughness, rendered roughness nor an outline tracker separated `sdf` from `mu` with margin. Criteria 3 (diff reading) and 4 (look pack, fold rectangle) carry it.
- **Without `public/baked`:** see 210's Readiness review; the default opening builds live and the frames do not depend on the bakes.
- **`autometta card-test`:** cannot replay npm checks here (its clone has no dependencies); replayed by hand in the lane with linked `node_modules`.
- **Seat and device:** the Sol seat runs on the same Mac and GPU as these readiness runs, which is what the frozen pixel hashes and the frame-time literals assume. The tablet viewport is desktop Chromium emulation; it says nothing about a real iPad. The frame-time and build-time figures above were taken from the carding chat with the machine under heavy load. Corrected 2026-12-19 after card 210's first attempt: a worker or verifier started by the tick runs its browser at scheduling priority 20 (the chat's ran at 46 to 54), where a build reads longer and frame medians rise with host load. Read at seat priority (`taskpolicy -c utility`) on a quiet host (1-minute load 5 to 6), the cost case of this suite on this card's reference passed: tablet 4.5, 4.8, 4.7 ms; desktop 8.5, 8.2, 7.7 ms; desktop build 14.7 s against the 22.35 s ceiling. So this card's frozen build base needs no change, unlike 210's. Log: `state/uat/210-hybrid-light/orchestrator/ab/ref211-utility-own211.log` in the primary checkout (git-ignored).
- **Cold read:** GPT-6.1 Sol, other family, read-only, 2026-12-19 (`state/carding-20261218-hybrid-levers/coldread-210-211.md` in the primary checkout). Folded in: the exempt rectangles for the leftover comb; the cycling regression's own output folder; an adverse look parks the sequence; the plan's slip about refinement. Kept as written and binding: the frozen roughness cannot tell the true-boundary cut from the sampled-mask cut, so criteria 3 and 4 decide it; the motion case reads build-time counts, so the draw-path reading in criterion 3 stays mandatory. No finding left unassigned.

## Recovery log

- **Attempt 1:** dispatched 2026-12-19T12:47:07Z on base `0b20a5823` (run `run-20261219-124643`). Worker pass (Claude Fable 5.2): this card's suite 6 passed. Verifier FAIL (GPT-6.1 Sol, 15:27Z to 17:13Z) on criteria 1, 2, 4 and 6. Criteria 1, 2 and 4 were classed environment: the host slept on battery during the run, the suite took 55.1 minutes, the cloud capture and the cost case timed out and the look pack was two frames short; on the look-pack questions the verifier found no sawtooth seam outside the exempt rectangles, a smooth fold outline and 210's glow intact. Criterion 6 was an implementation defect: the port returned the sampled distance from `periodicDistanceAtGrid` unconditionally, dropping the base's traced-curve selection that feeds the hybrid cloud's band weights, against the constraint on which points hybrid culls. Preserved at `ff908df24` on `wip/211-hybrid-edge-attempt-1`; verdict, referee ruling and fixer evidence under `state/uat/211-hybrid-edge/`.
- **Fix loop, round 1:** referee `rebrief` (GPT-6.3 Astra); fixer (Claude Fable 5.2) restored the cloud's boundary distances from the dispatch base, commit `a1b0585fd`. On it: this card's suite 6 passed (build 14.1 s), `npm run verify` exit 0, cycling 4 passed, kernel 46 passed. The fixer returned `blocked`: 210's suite missed one line twice, "tablet cusp6x median frame ms" at 8.1 and 14.7 against 7.5, with the host's 1-minute load at 35 and 43 after those runs and frame counts halved. The loop closed as `blocked`.
- **Attempt 2:** orchestrator repair `186c167a8` on `repair/211-hybrid-edge-attempt-2`, the only child of `ff908df24`: the fixer's tree, minus `.test-build/app/hybridEdge.js` (a git-ignored build output the preserved attempt had picked up; the test build regenerates it). Diagnosis of the fixer's block: host contention, not a cost of the repair; the cost case of 210's suite at seat priority on the repair (twice), the worker's tree and the landed 210, back to back at load 9 to 16, passed four times with tablet medians of 4.5 to 6.9 ms and no ordering between the trees (`state/uat/211-hybrid-edge/orchestrator/ab-cost/index.md`). Operator, 2026-12-19, on putting the repair in front of a fresh verifier: "yes take yor recomendation". Next: verifier reassessment of `186c167a8`; no further attempt without the operator.
- **Attempt 2, outcome:** verifier PASS on all six criteria (GPT-6.1 Sol, 2026-12-19, 18:49Z to 19:04Z): this card's suite 6 passed (tablet 5.1, 6.2, 6.0 ms; desktop build 17.0 s), 210's suite 6 passed, `npm run verify` exit 0, cycling 4 passed, kernel 46 passed, 15 look-pack frames, cloud inputs byte-identical to the dispatch base. Landed as `2ae8ee83a`. Orchestrator look after landing (criterion 5), five poses with the camera moving: not adverse; frames under `state/uat/211-hybrid-edge/orchestrator/look/` in the primary checkout.
