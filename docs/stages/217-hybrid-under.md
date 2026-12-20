# Stage card 217-hybrid-under: Hybrid sheets show when the camera is under the ground plane

## Metadata

- **Authored:** 2026-12-20
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** medium
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/217-hybrid-under
- **Dispatch:** serial
- **Requires GUI:** true
- **Worktree dependencies:** local-copy
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** Opus works this because it is a one-line change in the frame draw of `src/app/orbit3d.ts` with a green reference and an exact test; it needs no frontier tier. Sol 6.1, the other family, judges from the browser suites, the diff and the look pack, as it did on cards 210 to 212 and 215.
- **Open decisions:** none
- **Decided (operator):** shown the view from under the ground plane on 2026-12-20 he wrote: "If you look at it from underneath the srfaces disapear I'm not sure how much of a problem that is, oinly wirth it if its an easy fix." It is a one-line fix (Surfacing concern). On the look it gives, he answered "yes" on 2026-12-20 at about 21:02Z to a start prompt whose item 2 read: "Underside look (217). From below, the sheets show through the ground plane as the points already do, and at surface opacity 1 they paint out the ground texture. Accept both." The same yes covered item 1, queueing this card without asking again once it passed lint, its red test and a cross-family cold read, landing on `dev` only.

## Surfacing concern

In hybrid mode, now the opening geometry, the lit sheets vanish when the camera goes under the ground plane; only the outline ring and the point fringe remain (`docs/plans/assets/2026-12-20-hybrid-under/operator-underside.jpg`, `underzoom-today.jpg`). The frame draw clears depth, draws the ground with the depth test on and depth writes on, then draws the sheets with the depth test on. From below, the ground is nearer the camera than every sheet, so every sheet fragment fails the test. Points are drawn with the depth test off, which is why they survive.

A throwaway reference changes one line: the ground pass stops writing depth. Measured on 2026-12-20 on this Mac: from below the sheets appear, lit on their undersides, as the same bulbs (`underzoom-fixed.jpg`); every view from above that was compared is identical byte for byte (default, flat diagnostic and opaque sheets); the frozen suites of cards 210, 211, 212 and 215, the inside-out contract and `npm run verify` read the same on the reference as on `dev`; frame time does not move.

## Objective

In hybrid mode the sheets are visible from under the ground plane, and nothing seen from above, nothing in cloud mode and no counter changes. `HYBRID_217=1 npx playwright test -c e2e/hybrid-under-217.config.ts` shows it.

## Visual goal

The operator's words: "If you look at it from underneath the srfaces disapear". Target: `docs/plans/assets/2026-12-20-hybrid-under/underzoom-fixed.jpg` against `underzoom-today.jpg`, with `underzoom-cloud.jpg` for what cloud mode shows at the same pose and `opening-fixed.jpg` for the unchanged view from above. From below the sheets read as the bulbs seen from above: the same discs, the same slice line across the cardioid, soft outlines, the ground texture still visible beyond them. A sheet that is missing, black, torn at its outline, or a view from above that differs from today's is a defect.

## Inputs (read these in your own context)

- `src/app/orbit3d.ts`: the frame draw that clears the accumulation target and draws ground, sheets and points in that order (the `if (ground)` block and the `drawSurface` call after it), and `drawSurface` (its depth and blend state).
- `e2e/hybrid-under-217.contract.spec.ts` and `e2e/hybrid-under-217.config.ts`.
- The images under `docs/plans/assets/2026-12-20-hybrid-under/`.

Do not read anything else unless you need to; keep your context lean.

## Intended path claims

1. `src/app/orbit3d.ts` for the ground pass.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `src/app/orbit3d.ts`: in the frame draw's `if (ground)` block, the ground is drawn with depth writes off (`gl.depthMask(false)` where it now sets `gl.depthMask(true)`). That one line is the whole change. The depth test setting of that block, the clear before it, the ground shader, the draw order, `drawSurface` and the point pass stay as they are.

## Constraints

- Views from above are unchanged, in the default render, the flat diagnostic and with opaque sheets (surface opacity 1). Cloud mode is unchanged from above and from below. No counter changes. The frozen suite and Regression sample this at named frames (criterion 1 (a), (d) to (g); suites 2 to 6); criterion 3, the diff being the one line, covers the rest.
- No URL flag, no parameter, no new canvas attribute, no default, preset, kernel schema or `SimKernel` change.
- The sheets' own depth and blend state is not touched: translucent sheets keep the depth test on with depth writes off; opaque sheets keep depth writes on among themselves.
- Do not reorder the passes or draw the ground a second time to make it cover the sheets from below. The operator accepted that from below the sheets show through the ground plane as the points already do.
- Do not edit any frozen test. A re-pin needs the operator's yes.
- Run everything in the foreground and write the envelope as the final action. No release, no push, no publish.

## Checks

- red: HYBRID_217=1 npx playwright test -c e2e/hybrid-under-217.config.ts
- green: npm run verify

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. **Frozen suite.** The verifier runs `HYBRID_217=1 npx playwright test -c e2e/hybrid-under-217.config.ts` on the candidate: 7 passed, 0 skipped. The worker runs it too and reports its result, but the verifier's run decides. Poses are reached through the page's own input handlers, with no camera hook: `under` is the opening pose after a vertical mouse drag, driven through the browser's mouse input, that takes the camera below the plane; `underZoom` is `under` after eight wheel events dispatched on the canvas towards the cardioid, as the earlier hybrid suites zoom; `justAbove` is a grazing pose a little above the plane. Each pose starts from a double-click reset dispatched on the canvas. Cases:
   (a) Pose witness, and cloud from below unchanged: the desktop cloud frame at `under` equals the hash frozen from `dev`. A drag that misses leaves the opening frame, which has another hash, so this case also proves the camera went under the plane.
   (b) Sheets show from below, flat diagnostic (`?surfaceDiagnostic=flat`), hybrid at `underZoom`: in the box from (700, 150) to (1000, 350) CSS pixels the mean luma is at least 80 and at least half the pixels are brighter than luma 60; the canvas reports the flat diagnostic and a triangle count above 0.
   (c) Sheets show from below, default render: at `underZoom` the hybrid mean luma in that box is at least 1.2 times the cloud's in the same box, the cloud leg having first matched the `under` hash of case (a).
   (d) Hybrid from above unchanged: the desktop and tablet opening frames equal the hashes card 215 froze, and the desktop `justAbove` frame equals the hash frozen from `dev`.
   (e) Cloud from above unchanged: the five desktop cloud frames equal the hashes cards 210 to 212 and 215 froze.
   (f) Opaque sheets from above unchanged: the desktop hybrid opening frame with surface opacity 1 equals the hash frozen from `dev`.
   (g) Counters unchanged: the hybrid cold-load layout and drawn counters of card 215's case (b), desktop and tablet.
   An exact hash of a hybrid frame, in (d) and (f), passes when any of up to three cold loads matches; the suite does the loads itself and prints every hash it read. On today's `dev` such a hash misses about one load in eight under load, by one or two hundred scattered dust pixels (Readiness review). Cloud hashes are read once.
   Baseline on `dev`: (b) fails (mean luma 14.9, no pixel over 60) and (c) fails (ratio 0.40); the other five pass.
2. **Regression.** The verifier runs `npm run verify` (exit 0) and the commands in Regression below with their stated expectations.
3. **Scope.** The verifier reads `git diff --name-only <dispatch base> HEAD` and `git status --porcelain --untracked-files=all`: only the path in Intended path claims changes, apart from the dispatch's own `state/` evidence, and the diff of that file is the one line of Deliverable 1. One sentence with the line number. Other observations go in `additional_findings`.
4. **Look pack.** The frozen run leaves `test-results/hybrid-under-217/hybrid-217-frames/{cloud,hybrid}/`. The verifier opens `hybrid/desktop-underZoom.png` beside `underzoom-fixed.jpg` and `underzoom-today.jpg`, and `hybrid/desktop-opening-load1.png` beside `opening-fixed.jpg`, and answers, one sentence each: from below, do the sheets show as the same bulbs with whole outlines; is any sheet missing, black or torn; does the opening look as in `opening-fixed.jpg`. A defect named in Visual goal FAILS the stage even when every number passes. This list is the whole of the visual judgement; anything else goes in `additional_findings`.
5. **Look after landing (orchestrator; the operator's own look is at hand-back).** Served from a look worktree, the orchestrator looks at hybrid on a live page with the camera moving through the ground plane, from the opening down to the underside and back, at the opening zoom and zoomed in, and switches Geometry to cloud and back while under the plane, and records the verdict in the run log. An adverse look is parked for the operator, who decides whether to repair or revert.

Named non-goals, each accepted by the operator on 2026-12-20 and repeated at hand-back:
- From below the sheets show through the ground plane; the ground does not hide the part of a sheet behind it, exactly as it does not hide the points.
- With surface opacity 1, which is not the default, the sheets paint out the ground texture where they overlap it from below.

## Regression

From the repo root after `npm run verify`, the verifier runs:

1. `HYBRID_217=1 npx playwright test -c e2e/hybrid-under-217.config.ts` (criterion 1).
2. `HYBRID_215=1 npx playwright test -c e2e/hybrid-drop-215.config.ts`: expected 5 passed.
3. `HYBRID_212=1 npx playwright test -c e2e/hybrid-cull-212.config.ts --grep-invert "frame time"`: expected 5 passed.
4. `HYBRID_211=1 npx playwright test -c e2e/hybrid-edge-211.config.ts --grep-invert "frame time"`: expected 5 passed.
5. `HYBRID_210=1 npx playwright test -c e2e/hybrid-light-210.config.ts --grep-invert "frame time"`: expected 5 passed.
6. `INSIDE_OUT_CYCLING=1 npx playwright test e2e/inside-out-cycling.contract.spec.ts --output=test-results/inside-out-cycling-98`: expected 4 passed. The `--output` folder is required: this suite uses the default Playwright config, which clears its output folder at start, and without it the run would delete the look packs.
7. `node --test src/sims/logistic-mandelbrot/kernel.test.cjs`: expected exit 0. It needs the `.test-build` folder that `npm run verify` creates, so it runs after verify.

Suites 2 to 5 read each frame once. If the only failed assertion in one of them is an exact hash of a hybrid frame (in suite 2, the desktop or tablet hybrid opening frame sha256), the verifier runs that suite again, up to two more times, and one run with every case passing is the pass; the verifier records each run. Any other failure, or three runs that each miss, fails the criterion. This is the same one-load-in-eight miss that criterion 1 describes, on a test this card does not edit.

`--grep-invert "frame time"` leaves out the one host-timed case of each earlier suite. This card times nothing: the change removes a depth write and the reference read no frame-time difference, and a timing line read on a busy host cost attempts on cards 210 and 212.

## Contract test

- **Test file:** e2e/hybrid-under-217.contract.spec.ts
- **Assertions digest:** sha256:c5e3801ec5244eec3a294c3df5efe0653fb7ebccdbc141d338817c6208b74e77
- **Oracle command:** `HYBRID_217=1 npx playwright test -c e2e/hybrid-under-217.config.ts`
- **Oracle proof:** see Readiness review.

## Out of scope

The bulb edges (card 216); making the ground hide sheets from below; the look of opaque sheets from below; the point pass; the sheet draw failure fallback; the default geometry mode; frame-time targets; the CPU fallback; an iPad look; publishing.

## Budget

- **Worker wall-clock:** 45 minutes
- **Verifier wall-clock:** 120 minutes
- **Spend basis:** 6M per attempt including cached reads, about 1.5M worker (one line, one browser suite, verify) and 4.5M verifier (five browser suites, the diff and the look pack); card 215 recorded 1.2M and 3.6M for the same shape of work. 18M default loop allowance for one dispatch and its fix rounds. `Recovery attempts` is the ceiling on fresh worker dispatches across diagnosed requeues, each bounded by the same per-attempt basis and by the repo's daily token cap; whichever limit is reached first stops the stage. Preparation recorded separately.

## Dispatch envelope

Write `state/envelopes/217-hybrid-under.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command, exit status and pass/skip counts, the case JSON lines the suite prints, and the look-pack path. No missing evidence may pass.

## Family-specific notes

Headless Chromium needs `--use-angle=metal --enable-gpu` (the config adds them). The suite starts its own dev server on 127.0.0.1:5312 and takes 8 to 11 minutes on this Mac; the per-test timeout is 20 minutes. Run it in the foreground. Stop only servers your seat started. The run worktree has no `public/baked`; do not link one, the frozen hashes are of the live build. Another job may be using the GPU while the seats run; nothing here is timed, so a slow run is not a failure.

Worker: run `HYBRID_217=1 npx playwright test -c e2e/hybrid-under-217.config.ts` and `npm run verify`, and nothing else from Regression; the earlier suites are the verifier's.

## Readiness review

- **Base red (`702ba3f5f`, 2026-12-20, lane worktree, Chromium Metal headless, the config's own dev server on 127.0.0.1:5312):** `HYBRID_217=1 npx playwright test -c e2e/hybrid-under-217.config.ts`: exit 1, 5 passed, 2 failed, 5.8 minutes. (b) "flat diagnostic box mean luma" expected at least 80, received 14.856, with no pixel over luma 60. (c) "hybrid box mean luma over cloud box mean luma" expected at least 1.2, received 0.3988 (14.856 over 37.248). Cases (a), (d), (e), (f) and (g) passed, each hybrid hash on its first load.
- **Reference green (`../emergence-lab-carding/ref-hybrid-217`, local branch `ref/hybrid-217`: `dev` plus the one line of Deliverable 1; served on 127.0.0.1:5364 through `HYBRID_LEVERS_PORT`):** three runs, each exit 0, 7 passed, 6.5 to 7.9 minutes. Readings identical in all three: (b) mean luma 150.149, every box pixel over 60; (c) ratio 1.788 (66.607 over 37.248); every hash matched on its first load. A fourth run with the first load of every hybrid hash deliberately ignored passed 7 of 7 in 6.0 minutes on the second loads, so the repeat path works and fits the 20 minute per-test timeout.
- **Why a hybrid frame hash gets three loads:** in the first draft's runs, which read each frame once while three other agents' browsers shared the GPU, card 215's hybrid opening literal missed 1 of 10 openings on `dev` (tablet) and 2 of 14 on the reference (one desktop, 196 pixels; one tablet, 161 pixels). The differing pixels are scattered dust grains around the sheets, clear of the ground plane, and the miss is on unchanged `dev`, so it is not this card's change. In the amended test's four runs, 16 of 16 first loads matched. Cloud hashes never missed in any run. The literals are 215's and `dev`'s; only the number of loads allowed changed.
- **Pose witness, negative check:** with the drag removed in a throwaway copy, (a) read the cloud opening hash (`010e42ed...`) and failed, (b) read mean luma 5.83 and (c) read ratio 0.94. The 1.2 bound of (c) sits above that 0.94 and below the reference's 1.79, so no case passes on unfixed code or on a missed pose.
- **Earlier suites on `dev` and on the reference (2026-12-20, 20:11Z to 21:03Z, separate worktrees at `702ba3f5f` and `b578a5bab`, each suite on its own server, other agents' browsers on the GPU):** on both sides alike, suite 215 5 passed; suites 212, 211 and 210 without the frame-time case 5 passed each; the inside-out contract 4 passed; `npm run verify` exit 0 (710 tests, 534 passed, 176 skipped); the kernel test exit 0 (46 tests, 46 passed) once verify had built `.test-build` (`baseline/kernel-rerun-base-hybrid-217.log` and `baseline/kernel-rerun-ref-hybrid-217.log`, re-read at 22:06Z; the runs in `baseline/summary.md` came before verify and failed to load for want of that folder, which is why Regression puts the command after verify). These are the first runs of those suites since hybrid became the opening geometry (`ef5604fb9`). Logs: `state/carding-20261220-bulb-edges/baseline/` in the primary checkout.
- **Claims closure.** Depth state is set in four places, all in `src/app/orbit3d.ts`: the clear at the top of the frame draw (depth writes on for the clear), the ground pass (depth test on when the accumulation target has a depth buffer; depth writes on, which this card turns off), `drawSurface` (depth test on; opaque sheets write depth, translucent sheets do not) and the point pass (depth test off). No other pass reads the depth buffer and nothing culls faces. Sheet lighting is two-sided by construction, so undersides are lit. No sheet reaches below the plane as seen from above: the frames from above are identical with and without the line.
- **Sampled, not exhaustive:** "unchanged from above" is frozen at the desktop and tablet openings and the grazing pose (default render), the desktop opening with opaque sheets, five cloud poses, and through suites 210 to 212 and 215 the flat and normals diagnostics and the zoomed fingerprints at their poses. The reference comparison behind Surfacing concern read 0 differing pixels at the opening, cusp 6x, bulb 6x, a mirrored pose and the grazing pose in default, flat and opaque modes. Other poses rest on the one-line diff and on Claims closure.
- **Not frozen:** the view from below at the tablet tier (the tablet cases are the opening hash and the counters); opaque sheets from below, a named non-goal; frame time (the reference read 11.9 against 11.1 ms a redraw under the plane and 11.7 against 11.4 ms above it on a busy host, no difference).
- **Without `public/baked`:** every literal was read from builds with no baked cloud, as a seat's worktree has none. The frozen hashes are of the live build on this Mac's GPU; a seat on other hardware would fail the hash cases.
- **Seat and device:** the Sol seat runs on the same Mac and GPU as these readiness runs, with its browser at scheduling priority 20. Nothing this suite decides is timed. The tablet viewport is desktop Chromium emulation; it says nothing about a real iPad.
- **Preparation and dispatch base:** the card, the frozen test, its config and the five reference images reach `dev` in preparation commits before the stage is queued, and the stage is dispatched from the `dev` commit that holds them. Criterion 3's diff starts at that dispatch base, so preparation is outside it.
- **`autometta card-test`:** replayed on the admission commit on `dev` before queueing; the receipt is under `state/card-tests/` in the primary checkout. A Playwright red check records its exit status only there, so the red proof is the base red above.
- **Cold read:** GPT-6.1 Sol, other family, read-only, 2026-12-20 22:04Z, of the lane at `db572972b` (`state/carding-20261220-bulb-edges/coldread-217.md` in the primary checkout). It found the fix agrees with the renderer's depth state and no contradiction in the cause. Folded in: how preparation reaches `dev` and what the dispatch base is; the kernel test's passing re-run and its logs; the poses described as they are driven (mouse drag through browser input, wheel and reset as dispatched events); "unchanged from above" stated as sampled frames plus the one-line diff, not as an exhaustive claim. It did not run the Checks or open the images; those rest on the proofs above and on the verifier.
