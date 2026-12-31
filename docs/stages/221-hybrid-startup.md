# Stage card 221-hybrid-startup: Show the real hybrid sheets while the point cloud finishes

## Metadata

- **Authored:** 2026-12-21
- **Orchestrator:** GPT-6.3 Astra <gpt-6-3-astra@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** high
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/221-hybrid-startup
- **Depends on:** 220-hybrid-fixed-detail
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

The operator reported a long load after accepting the fixed detail. On this Mac the prototype took 11.37 seconds from navigation, including 7.83 seconds in finalisation. The additional detail pass took 0.455 seconds. The sheet mesh and edge field were ready around six seconds. Blocking on the point pass before presenting them wastes several seconds of useful viewing.

## Objective

Present the actual finished sheets while the fixed cloud finishes at startup. Keep the existing loading state truthful and reduce the wait for the first picture without introducing work on zoom. Test with `HYBRID_221=1 npx playwright test -c e2e/hybrid-startup-221.config.ts`.

## Visual goal

The first meaningful image contains the actual current sheets at the current camera and reveal position. Then the points appear on the same geometry, without a flash, blank frame, restart of the camera or false complete signal. The settled picture matches card 220.

## Inputs (read these in your own context)

- `src/app/orbit3d.ts` including rebuildHybrid, finaliseHybrid, pendingSlice, cancellation, synchronous completion, draw, ready and drawSurface.
- `src/app/webglRenderer.ts`, `src/app/renderer.ts` and `src/app/simView.ts` for the loading attribute, ready gate, animation and paint lifecycle.
- `docs/stages/220-hybrid-fixed-detail.md`, `e2e/hybrid-fixed-detail-220.contract.spec.ts`, `e2e/hybrid-startup-221.contract.spec.ts` and their configs. Start only on landed 220.

## Intended path claims

1. `src/app/orbit3d.ts`
2. `src/sims/logistic-mandelbrot/kernel.test.cjs`

## Deliverables

1. `src/app/orbit3d.ts` separates useful first paint from the live point build. A scheduling trial yielded through two animation frames after installing the mesh, edge field and triangle count but before allocating the fallback positions and starting GPU sampling. That proved the paint opportunity only. Supply safe cancellation, single execution, synchronous draining and teardown. Keep the costly stacked CPU fallback allocation and writing lazy on GPU success where possible. Do not hold the finished cloud to manufacture a ratio.
2. `src/sims/logistic-mandelbrot/kernel.test.cjs` exercises production scheduling and lifecycle code, using the existing direct TypeScript import pattern. Cover a stale callback after replacement, disposal, a forced synchronous drain and exactly one valid continuation. Use a production helper in the first deliverable if useful. A Node test can load it via the repo TypeScript toolchain or use a browser for the renderer itself.

## Constraints

- Production scheduling is confined to the hybrid build. Keep the plain cloud, CPU fallback, camera, exposure, density, animation controls, saved settings and final vertex data unchanged. Never introduce URL probes, capture-only code, timers that fake progress, a reduced-detail substitute or storage of large browser caches.
- Existing CPU or unavailable surface cases can complete as before. Keep readiness false during an intermediate paint. A replacement, lost context or disposed renderer must invalidate pending work. No synchronous drain may spin on a queued animation callback.
- Capture first presented sheets and finished cloud times separately. The operator's wait motivates this stage. A full build with an artificial delay is a failure.

## Checks

- red: HYBRID_221=1 npx playwright test -c e2e/hybrid-startup-221.config.ts
- red/green after 220-hybrid-fixed-detail: HYBRID_220=1 npx playwright test -c e2e/hybrid-fixed-detail-220.config.ts
- green: npm run typecheck

## Acceptance criteria

1. Sol runs `HYBRID_221=1 npx playwright test -c e2e/hybrid-startup-221.config.ts` on a fresh headless Chromium Metal context per tier. Both pass with zero skipped. At DPR 2, 1440 by 900 desktop and 1366 by 1024 touch emulation show a real sheet pass and nonempty central framebuffer while building, on an earlier animation frame than the first large point draw. The intermediate image arrives by 80% (desktop) or 90% (tablet) of navigation-to-cloud elapsed time. A completed live GPU hybrid is required. Report the observed times even on failure. The verifier's run decides the timing verdict. A repeat requires evidence of an interrupted run.
2. Sol runs the other two Checks and Regression. The fixed cloud must still match 220. Report all four pixel comparisons, the return, counts and the lifecycle test outcomes. Verify the scheduler on the real production path. Do not pass on a skipped or disconnected test.
3. Sol reads `git diff --stat <dispatch-base> HEAD`, the actual diff and `git status --short`. Check the two deliverables, guarded GPU path, no held-back cloud, real geometry and no changes outside scope. Worker and verifier each run the startup command and record results. Sol also uses a local Vite browser session for a reload, navigating away during construction and returning, and a forced `?orbit3dSampler=cpu` load. The page must reach usable nonempty geometry on return and on CPU with no stale upload or page exception. Record default and CPU outcomes, and inspect the intermediate frame by capturing the presented canvas in a browser probe. An empty or ground-only preview fails. These are the only additional manual cases.

## Regression

Sol and worker run `npm run verify` (exit 0). Sol runs `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts --grep "case 6: cloud mode"` (one passing test). Card 220 exercises the changed hybrid rather than comparing it to pre-220 picture hashes, layouts or elapsed times. All earlier hybrid exclusions from 220 carry forward, including diagnostic-only old flat measurements. Unrelated simulation browser suites are outside this acceptance set.

## Contract test

- **Test file:** e2e/hybrid-startup-221.contract.spec.ts
- **Assertions digest:** sha256:cd448c15f75f9ac14c12de7dd329b7f0f41601ea250992969b937fab098ea00d
- **Oracle command:** `HYBRID_221=1 npx playwright test -c e2e/hybrid-startup-221.config.ts`
- **Oracle proof:** See Readiness review for the exercised base failure and controls.

## Out of scope

Changes to saved settings, the interface or simulation schema, camera laws, zoom-triggered sampling, the parked zoom branch, the gallery, the public embed, old contracts, deployments and unrelated baseline repairs. No new UI or URL switch. Do not change the host, quota settings or queue.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 90 minutes
- **Spend basis:** 12M tokens per attempt including cached reads, roughly two thirds worker and one third verifier. The nearby 219 card budgeted 13M for a reference port. Allow more for productionising the numerical prototype on 220 and less for the bounded startup change on 221. Four fix rounds and the default three-times loop allowance within existing gates. No metered top-ups.

## Dispatch envelope

Write `state/envelopes/221-hybrid-startup.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command and exit, pass and skip counts, raw measurements and paths to the screenshots or traces from this attempt. Missing evidence cannot earn PASS. Commit the code before the envelope. No push, release or publish by the worker.

## Family-specific notes

The GUI seat uses Chromium Metal through the supplied local server config. Run suites serially. Do not touch other servers. Worker runs the candidate Checks and writes evidence. Sol reruns them, runs Regression and inspects the diff and evidence. No operator criterion. Report observations beyond the closed cases as additional_findings.

## Readiness review

On b7d62383d, the red browser check reached both the indexed draw and cloud draw but found no earlier visible sheets (early=null). Both cases failed, exit 1. A separate scratch control based on the 220 visual reference, yielding twice via requestAnimationFrame, presented 65,849 bright pixels at 5.735 s before the 10.880 s cloud and 71,697 at 3.272 s before 4.336 s on the tablet viewport. Both passed at 80% in the trial. The tablet limit here includes headroom for scheduling jitter. This control did not implement cancellation or synchronous drain and is unsuitable to ship. The first server port was occupied by Python, so the final config owns 5421. Run this red again on landed 220 before implementing. A skipped 220, wrong base or unavailable GPU cannot count as a successful run.

Base checks on this Mac, Chromium Metal for browser work. npm run verify exited zero with 545 passing, 176 opt-in skips and no failures. The 219 cloud case passed. The separate 192 hook baseline failed two of eleven (clamp and wheel gesture), and 198 failed one of seven (tablet Lit). These are pre-existing failures in other fractals, excluded here. Old frozen suites remain intact. The independent verifier checks the listed regressions, not an estate-wide replay. All worker evidence and review findings must be resolved within the criteria or flagged, without altering historical oracles.

Preflight: typecheck exited 0. Run only on your own server with HYBRID_LEVERS_PORT unset. Check for existing listeners with `lsof -nP -iTCP:5319 -iTCP:5323 -iTCP:5421 -sTCP:LISTEN` before browser checks. Ports are 5319 for 219, 5323 for 220 and 5421 for 221. Do not stop an existing server.

Independent cold read at 3ca9404d, Claude Sonnet 5.5 medium, subscription, read-only. No blocking contradictions. The reviewer flagged timing, observer reachability and lifecycle evidence. Keep the existing renderer instrumentation seam. The loading attribute is set by simView before construction. The oracle observes the default framebuffer's tone-map strip in the same frame as an indexed surface draw. With the stock renderer this reached both tiers in the control. The tablet's shorter point pass makes its ratio more sensitive to scheduling and navigation cost. The port collision was on 5324, which was discarded. Use 5421. The default loop allowance is 36M.

Sol captures the intermediate canvas in a separate browser probe using the oracle's draw wrappers and the first early sample (copy immediately to a 2D canvas before the buffer is discarded). Require recognisable sheets and the same central pixel threshold as criterion 1. The probe is outside the timing run. On navigating away while loading, check that no later upload or draw from the invalidated generation reaches the returned renderer. Use a browser route wrapper to log the generation at continuation entry and upload, or production-linked tests of the same rejection path plus a clean browser navigation. Test reload during loading. For the CPU case use the URL and CPU sampler check from 220 with the dedicated server stopped before playing another suite. Only the worker's new production-linked tests and verifier review cover forced drain and cancellation in isolation. Lifecycle and compatibility checks cannot be inferred from an early paint alone. The worker runs npm run verify in addition to Checks on both cards.
