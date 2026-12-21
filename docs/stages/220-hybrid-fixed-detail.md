# Stage card 220-hybrid-fixed-detail: Fill dotted bulbs with fixed orbit samples and independent surfaces

## Metadata

- **Authored:** 2026-12-21
- **Orchestrator:** GPT-6.3 Astra <gpt-6-3-astra@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** high
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/220-hybrid-fixed-detail
- **Dispatch:** serial
- **Requires GUI:** true
- **Worktree dependencies:** local-copy
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Fix rounds:** 4
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** Opus 5.5 handles coupled WebGL and numerical work at high effort. Sol 6.1 independently checks the rendered result and regressions on the same Metal host. Both stages edit the same renderer, so keep them serial.
- **Open decisions:** none

## Surfacing concern

Eight successive heights omit part of an orbit with period above eight. Small leaves look like hollow rings. The operator supplied a crop, approved the 40 new surfaces and the fixed-detail experiment and explicitly rejected changing detail as the camera zooms. The dark-loop reproduction is similar to his crop. The crop alone does not identify the same parameter. The large shared mesh once stole the roots of smaller leaves. Reusing its dilation to extend the period ceiling recreates those cuts.

## Objective

Productionise the accepted fixed cloud and the 40 independent bulb surfaces as one hybrid geometry at the live GPU eight-sample opening. Preserve the point character outside these bulbs. Judge on Metal with `HYBRID_220=1 npx playwright test -c e2e/hybrid-fixed-detail-220.config.ts`. The point allocation, sheet replacement and orbit completion share one layout. Splitting them into independent landings would approve different pictures.

## Visual goal

See `docs/plans/assets/2026-12-21-hybrid-detail/`. The right panel of loop.png and fork.png shows the fixed cloud, the left the older hollow or striped result, the centre the regular grid. In surfaces.png the rightmost tall central teardrop is filled. Small background dots and faint overlapping branches exist in the target. Preserve them. The four native target crops are authoritative. Sparse grain is intended, concentric dark holes and conspicuous rows are defects.

## Inputs (read these in your own context)

- `docs/plans/assets/2026-12-21-hybrid-detail/prototype.diff` is the actual experiment against b7d62383d. Read it as a numerical and ordering reference. Its flags, debug globals, implicit types, provisional counters and unchecked failure paths are unsuitable for production.
- `src/app/orbit3d.ts`, `src/app/orbitSampler.ts`, `src/app/orbitPacking.ts`, `src/app/orbitSurface.ts`, `src/app/orbitSurfaceCurves.ts`, `src/app/orbitHierarchy.ts`.
- `src/sims/logistic-mandelbrot/kernel.test.cjs`, `e2e/hybrid-fixed-detail-220.contract.spec.ts` and its config, `docs/stages/219-hybrid-roots.md`.

## Intended path claims

1. `src/app/orbit3d.ts`
2. `src/app/orbitSampler.ts`
3. `src/app/orbitSurface.ts`
4. `src/app/orbitSurfaceCurves.ts`
5. `src/app/orbitBulbs.ts`
6. `src/app/orbitBulbs.json`
7. `src/app/orbitHybridDetail.ts`
8. `src/sims/logistic-mandelbrot/kernel.test.cjs`

## Deliverables

1. `src/app/orbit3d.ts` integrates the fixed build, upload, correct counters and independent sheets. Use the reference with mode=bulbs, limit 16, subdivision and off-grid sampling enabled, default probe 2. Make this the normal eligible path without URL flags. Keep the old path available inside the builder for unsupported settings and failure. No on-camera regeneration.
2. `src/app/orbitSampler.ts` retains exact input coordinate pairs for the relevant live slots. Keep them local to this build. The plain cloud must keep its layout and behaviour.
3. `src/app/orbitSurface.ts` exposes the shared area-weighted normals used for these meshes.
4. `src/app/orbitSurfaceCurves.ts` generalises the corrector to the multiplier disk with the old unit-radius default.
5. `src/app/orbitBulbs.ts` builds one validated mesh per selected bulb with the reference winding, cycles, hierarchy, root and outline. Reject unsuccessful geometry as a whole. Keep parent triangles. Suppress matching-period points only inside accepted outlines. Retain the existing triangle ceiling, including on tall windows.
6. `src/app/orbitBulbs.json` contains the 40 measured centre and period triples from the reference. Drop unused display labels if desired.
7. `src/app/orbitHybridDetail.ts` implements the typed, deterministic point transforms and packing. Recheck unresolved main sites at 20,000 iterations, discard escapes and redundant covered rows, reuse original sampling precision. For surviving periods 9–16 fill every phase and resample offset sites only when the period still matches. Use the reference phase distribution for periods 17–32. Share energy between samples and children. Retain positive original contributions on a failed detail resample. Preserve the existing visibility tiers and eight-step reveal. Never double pack a slot when two rows share reveal rank zero.
8. `src/sims/logistic-mandelbrot/kernel.test.cjs` adds production-linked tests of the new geometry, packing and fallback cases below. Use the existing TypeScript-loading test pattern as appropriate.

## Constraints

- No prototype helpers on window, inline paths, unchecked casts to any, test-only URL modes, frozen test edits, discarded verification or rendering a screenshot. Keep a real computed model. Fit helpers into the listed paths.
- Restrict the new build to live GPU hybrid, eight samples, with usable sheets and detail tier. For CPU, plain cloud, real slice, unsupported sample counts, prebaked input, absent detail tier or unavailable surface use the previous applicable path. A failed extra pass must never leave a hole due to suppressed points. Keep old draw-time failure handling outside this change. No edits to the kernel interface, animation, camera, defaults or zoom thresholds.
- Preserve repeatable density selection of whole orbits when a cycle spans multiple packed slots. The default density is one. The reference's raw slot hash is insufficient for split cycles at reduced density. Bound temporary arrays and avoid retaining scratch buffers, populate existing diagnostics from the actual buffers.

## Checks

- red: HYBRID_220=1 npx playwright test -c e2e/hybrid-fixed-detail-220.config.ts
- green: npm run typecheck

## Acceptance criteria

1. Sol runs `HYBRID_220=1 npx playwright test -c e2e/hybrid-fixed-detail-220.config.ts`. Both tests pass without skips. Desktop 1440 by 900 and emulated touch tablet 1366 by 1024 at DPR 2 compute 1,088,185 and 850,046 triangles and 8,408,892 and 1,293,315 positive rows respectively. Packed entries at most 8,553,376 and 1,319,912. The four desktop crops and repeated loop each have mean absolute RGB channel error below 0.30 levels of 255. The same point resources survive the camera sequence. Inspect the four screenshots against Visual goal. Only the named regions are judged.
2. Sol runs `npm run verify` and Regression. In the worker's new tests, require exercised and asserted cases for period 9 and 16 complete cycles, a period 23 selection with eight distinct phases, split-cycle density at 0.5 and 1, monotone reveal up to all samples, equal summed weight after subdivision, consistent occupied-row counters, a rejected bulb, exhausted triangle room, mismatched period and failed extra sampling. No point suppression for rejected geometry. Tests must use production code. No skipped new tests.
3. Sol inspects `git diff --stat <dispatch-base> HEAD`, the complete diff and `git status --short`. Only listed deliverables, each present and changed. Check the explicit fallback cases and no prototype escapes in Constraints. Worker supplies a Chromium smoke record for switching hybrid to cloud and back, forced CPU and a 4-sample opening. Sol independently repeats those three cases at 1440 by 900 DPR 2 via local Vite, UI or stored values (CPU via `?orbit3dSampler=cpu`). Require completed nonempty geometry, no page errors, matching selector and sampler, and restoration of the full hybrid counts on switching back. The listed cases are exhaustive for acceptance.

## Regression

Sol runs `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts --grep "case 6: cloud mode"` for the unchanged plain-cloud frames and layouts. Keep old frozen files intact. Cases 1, 4, 7 and 8 have stale counters or image baselines for the changed hybrid. Cases 2, 3 and 5 measure the older flat sheet population. Run cases 2, 3 and 5 as diagnostics and report changes with matched frames. An actual new wall, missing parent or broken root at -0.75, -1.25 or the period-3 stem fails code review. The new sheets may appear in the same view. Do not require a match to the old whole-frame picture. Older 210–217 hybrid picture and timing contracts also predate these sheets, layout or revised roots. This stage does not alter their frozen text. The remaining unrelated simulation suites are outside the acceptance set.

## Contract test

- **Test file:** e2e/hybrid-fixed-detail-220.contract.spec.ts
- **Assertions digest:** sha256:41e9ec63e91b30497d1978f253c9c7c1362d0c5b5b5047b6ba66e250f6c30b44
- **Oracle command:** `HYBRID_220=1 npx playwright test -c e2e/hybrid-fixed-detail-220.config.ts`
- **Oracle proof:** See Readiness review for the exercised base failure and controls.

## Out of scope

Changes to saved settings, the interface or simulation schema, camera laws, zoom-triggered sampling, the parked zoom branch, the gallery, the public embed, old contracts, deployments and unrelated baseline repairs. No new UI or URL switch. Do not change the host, quota settings or queue.

## Budget

- **Worker wall-clock:** 120 minutes
- **Verifier wall-clock:** 90 minutes
- **Spend basis:** 18M tokens per attempt including cached reads, roughly two thirds worker and one third verifier. The nearby 219 card budgeted 13M for a reference port. Allow more for productionising the numerical prototype on 220 and less for the bounded startup change on 221. Four fix rounds and the default three-times loop allowance within existing gates. No metered top-ups.

## Dispatch envelope

Write `state/envelopes/220-hybrid-fixed-detail.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command and exit, pass and skip counts, raw measurements and paths to the screenshots or traces from this attempt. Missing evidence cannot earn PASS. Commit the code before the envelope. No push, release or publish by the worker.

## Family-specific notes

The GUI seat uses Chromium Metal through the supplied local server config. Run suites serially. Do not touch other servers. Worker runs the candidate Checks and writes evidence. Sol reruns them, runs Regression and inspects the diff and evidence. No operator criterion. Report observations beyond the closed cases as additional_findings.

## Readiness review

Base b7d62383d, host Chromium Metal. The red command exited 1 with two failed and zero skipped. The first assertion received 788593 desktop triangles. Tablet drew 550454. Desktop errors for loop, fork, row and tower were 1.661, 1.486, 3.135 and 3.954. Real GPU geometry reached both tests. All four target crops are nonempty. The same test against an isolated copy of the approved Vite prototype with its bulbs flag defaulted on passed both in 22.7 seconds with zero error, including the return. That is a visual control only. The middle trial with regular samples misses the loop target by 0.892 and fork by 0.611. The previous 40-surface trial misses by 1.515 and 1.328. The private camera injection is confined to the test page. Named risk justifying the reference is numerical phase and mesh order drift that counters alone cannot detect.

Base checks on this Mac, Chromium Metal for browser work. npm run verify exited zero with 545 passing, 176 opt-in skips and no failures. The 219 cloud case passed. The separate 192 hook baseline failed two of eleven (clamp and wheel gesture), and 198 failed one of seven (tablet Lit). These are pre-existing failures in other fractals, excluded here. Old frozen suites remain intact. The independent verifier checks the listed regressions, not an estate-wide replay. All worker evidence and review findings must be resolved within the criteria or flagged, without altering historical oracles.

Preflight: typecheck exited 0. Run only on your own server with HYBRID_LEVERS_PORT unset. Check for existing listeners with `lsof -nP -iTCP:5319 -iTCP:5323 -iTCP:5421 -sTCP:LISTEN` before browser checks. Ports are 5319 for 219, 5323 for 220 and 5421 for 221. Do not stop an existing server.

Independent cold read at 3ca9404d, Claude Sonnet 5.5 medium, subscription, read-only. No blocking contradictions. Clarifications and evidence assignments follow. The review seat did not execute the tests. Both digests are checked separately by the gate.

- The worker may expose typed module functions for injected test data or failures. Keep the test inputs out of the runtime UI. The reference small.ts maps to orbitBulbs.ts and bulbs.json to orbitBulbs.json. Point validation and packing go into orbitHybridDetail.ts. The ceiling is ORBIT_SURFACE_TRIANGLE_LIMIT = 1,199,999. Keep the private camera test seam in webglRenderer.ts unchanged and preserve the identity of pointVao, detailVao, pointBuffer and detailBuffers.positions on the camera sequence. Do not retain the prototype's checkCoords, report or probe globals.
- Use the row crop (x 1135, y 555, width 432, height 454 at device resolution) for the tall leaf in surfaces.png. The row and tower crops cover small neighbours. Tablet checks geometry, counts and exceptions. Camera and pixel assertions are desktop. The production-linked cases in criterion 2 are worker tests reviewed by Sol. Weight conservation tolerance is 0.00001 absolute per parent. At steps 1 through 8 the visible set must contain the preceding step's set and finish with all distinct rows.
- For both cards use the forced CPU URL `http://127.0.0.1:5323/?orbit3dSampler=cpu#/logistic-mandelbrot` on a dedicated Vite server when the suite is stopped. Check data-orbit3d-sampler is cpu-sampled. For four samples seed sampleCount=4 in the same __format:2 settings as the oracle. Read data-orbit3d-geometry against the selected mode, expect gpu-sampled on this Mac without the override, and compare the switch-back to the candidate's own fresh desktop layout in criterion 1. Record the three probes separately. Do not modify a frozen test if an unexpected check fails. Park changes to acceptance. Operator look follows the build, with no extra operator gate for landing.
- The default loop allowance is three times the leading spend estimate, 54M here. No rollover to the next card. The red and positive proofs used the same source and assertion text as this card. Only the local server target differed in the positive trial.

PROPOSED-AMENDMENT

Criterion: 3
Reads now: 3. Sol inspects `git diff --stat <dispatch-base> HEAD`, the complete diff and `git status --short`. Only listed deliverables, each present and changed. Check the explicit fallback cases and no prototype escapes in Constraints. Worker supplies a Chromium smoke record for switching hybrid to cloud and back, forced CPU and a 4-sample opening. Sol independently repeats those three cases at 1440 by 900 DPR 2 via local Vite, UI or stored values (CPU via `?orbit3dSampler=cpu`). Require completed nonempty geometry, no page errors, matching selector and sampler, and restoration of the full hybrid counts on switching back. The listed cases are exhaustive for acceptance. Readiness review — For four samples seed sampleCount=4 in the same __format:2 settings as the oracle.
Proposed reading: 3. Sol inspects `git diff --stat <dispatch-base> HEAD`, the complete diff and `git status --short`. Only listed deliverables, each present and changed. Check the explicit fallback cases and no prototype escapes in Constraints. Worker supplies a Chromium smoke record for switching hybrid to cloud and back, forced CPU and a 16-sample hybrid opening. Sol independently repeats those three cases at 1440 by 900 DPR 2 via local Vite, UI or stored values (CPU via `?orbit3dSampler=cpu`). Require completed nonempty geometry, no page errors, matching selector and sampler, and restoration of the full hybrid counts on switching back. The listed cases are exhaustive for acceptance. Readiness review — For the third probe seed sampleCount=16 in the same __format:2 settings as the oracle. Confirm Orbit samples reads 16, geometry is hybrid and the sampler is gpu-sampled. Check that this count bypasses fixed detail and uses the existing hybrid path. Record the probe separately.
Reason: The existing schema and renderer clamp 4 to 8, so the prescribed opening exercises fixed detail. The card excludes lowering that minimum. Using 16 exercises the other GPU hybrid path and changes the named acceptance case, which requires operator approval. Sol must still verify it independently.
Ruling: state/uat/220-hybrid-fixed-detail/referee/1/ruling.json
