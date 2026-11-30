# Stage card 193-fractal-sharper-detail: The fractal viewers refine each view to at least 16 samples a pixel on desktop, anti-aliased and still crisp

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.2 Astra <gpt-6-2-astra@local>
- **Verifier comparison:** Verifier set by the operator's comparison of 30 November 2026 (P-20261130-4abc), arm astra
- **Base branch:** dev
- **Run branch:** autometta/193-fractal-sharper-detail
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Depends on:** 192-fractal-view-hook
- **Dispatch:** serial
- **Pairing rationale:** renderer work of a known shape (jittered sample accumulation in a float render target, the same family as the Gray-Scott and Boids GPU engines that Opus workers wrote), so the Opus coding tier as worker. The verifier is the frontier Codex tier because a look must be judged: whether the settled frames read as anti-aliased and crisp rather than speckled or soft, which the numbers bound but cannot settle alone. That answers card-lint's frontier-tier note.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-28; findings folded in.
- **Decided (operator, 2026-11-27):** "Sharper detail": full device resolution, anti-aliasing and progressive refinement, crisp at any zoom, in the classic escape-time viewer, as part of approaching the quality of the Frax iPad app (described in words only; no Frax screenshot or asset is used). iPad matters to him.
- **Decided (orchestrator, 2026-11-27, for the operator to revisit):** all three classic fractals (Mandelbrot, Julia, Burning Ship) gain this, because they share one shader and one presentation path. Settled sample targets per device pixel: 16 on desktop, 8 on the tablet tier, 4 on the phone tier. The reconstruction filter is the pixel's own box (samples inside the pixel's footprint); a wider filter reads as blur against the oracle's truth.

## Surfacing concern

Audit on `dev` at `4a270fcf4`, 2026-11-27 (headless Chromium, ANGLE Metal, Apple M2 Max; scripts in the orchestrator's scratch directory):

- Resolution is already the device's: the display backing store is CSS size times the device pixel ratio (cap 3): 2880x1712 at 1440x900 and ratio 2; 2360x1640 on the tablet emulation (1180x820, ratio 2, coarse pointer). The escape-time shader then renders once into a scene target 1.3 to 1.5 times larger per side (`drawGpuFractal`, `data-fractal-supersample` 1.30 at 2880x1712, 1.47 on the tablet, 1.50 at 1280x756) and the presentation pass resamples it. That is the only anti-aliasing, and there is no refinement after it.
- The look: boundary filaments and spirals render as coloured speckle (single bright pixels against black). Against a truth built from 16 quarter-pixel-jittered frames of the Spiral hub view at 1280x756 (luminance): one frame's mean error is 0.00815 and 5.1% of pixels stand out from their neighbours by more than 0.05; the mean of four jittered frames gets 0.0038 and 4.1%; a 3x3 blur of one frame gets 0.0053 and 0.44% (it smooths away real structure). The truth itself is 2.8%. A near-box 16-sample stand-in independent of the truth's frames (four frames at device pixel ratio 2, jittered by an eighth of a CSS pixel and each box-downsampled 2x2, so 16 samples a pixel on the same quarter-pixel grid with a narrower per-frame filter), quantised to 8 bits as a screenshot is, scores 0.00448 and 3.6% (2026-11-28, through the oracle's own judge arithmetic). A second stand-in with a per-frame filter a quarter of the truth's (four tiles at twice the zoom and ratio 2, iterations pinned to the base's 444 so the colouring is unchanged, mosaicked and box-downsampled 4x4) scores 0.00462 and 3.8%. As the filter narrows toward the pure in-pixel box this card asks for, error and speckle rise slowly (truth's filter 2.8% speckle, half 3.6%, quarter 3.8%), so a correct box-filtered 16-sample frame should read about 0.0047 and 4.0% to the oracle; its bounds are set from that trend.
- The picture is recomputed in full on every animation frame while the default palette cycles (`cycleSpeed` 0.1 on Mandelbrot), because the palette phase is a uniform of the escape shader. Any accumulation therefore needs the escape result cached and only the colouring redone per frame.

## Objective

When the view stops changing, each of the three fractal viewers keeps improving the frame on screen until it holds at least 16 jittered samples per device pixel on desktop (8 on the tablet tier, 4 on the phone tier), so speckle becomes smooth, correctly averaged colour while edges stay sharp. The first frame of a new view is cheap (at most 4 samples a pixel) and its time is reported, not judged; refinement happens afterwards and survives palette cycling.

## Visual goal

Reference: the truth fixture `e2e/fractal-detail-193.truth.png` (the oracle's target, 16-bit luminance) and the same views on the base, captured by the worker before changing anything.

- Target: at the Spiral hub view the filaments read as continuous glowing threads with smooth falloff into black, the spiral arms resolve as lines rather than dotted trails, and the main body's edge is clean, not stair-stepped. Detail is no softer than the base: fine filaments are still one or two pixels wide.
- Failure: speckle or sparkle (isolated bright pixels) left in settled frames; a soft or smeared picture (a blur, a wide reconstruction filter, an upscaled lower-resolution render); flicker or crawling when the palette cycles; a visible seam or tile boundary from progressive passes; a frame that refines and then visibly jumps back. Numbers passing while a frame shows one of these is a FAIL.

## Inputs (read these in your own context)

- `src/app/webglRenderer.ts` (`FRACTAL_FRAGMENT_SHADER`, `drawGpuFractal`, `setFractalUniforms`, `present`, and the logistic-Mandelbrot ground plane near `renderOrbit3dGroundTexture`, which must not change)
- `src/app/renderer.ts` (`computeDisplaySize`, `resolutionScale`, `reinitGrid`, the frame loop)
- `src/app/qualityProfiles.ts` (device tiers: a coarse pointer is a tablet or a phone)
- the `canvas.fractalView` hook card 192 added (find it from `src/app/simView.ts`) and `docs/stages/192-fractal-view-hook.md`
- `e2e/smoke.spec.ts` (around lines 90 and 334: what it reads from `data-fractal-supersample` and `data-render-quality`)
- `e2e/fractal-detail-193.contract.spec.ts` (the frozen oracle)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

1. `src/app/webglRenderer.ts` (and a new module such as `src/app/fractalRefine.ts` if that is cleaner): for the three fractals on WebGL2, cache the escape result of each sample pass so that palette cycling recolours without recomputing, accumulate jittered samples within each pixel's footprint over successive frames after the view settles, and present the resolved frame. The first frame of a new view is drawn at no more than 4 samples per device pixel; refinement then runs a bounded amount of work per frame until the tier's target, and restarts from the beginning only when the view or a parameter that changes the escape result changes. The jitter sequence is deterministic (the same offsets in the same order for every view) and each pass uses one offset for every pixel, so a settled frame is reproducible and each pass is a regular grid.
2. `canvas.dataset.fractalSamples`: the number of samples per device pixel in the frame now on screen (an integer), updated as refinement proceeds, present on the three fractals only. Where a fractal is drawn without refinement (the canvas-2D backend, or the CPU kernel that draws deep Mandelbrot views before card 195), the attribute is absent, decided by the orchestrator, 2026-11-28, for the operator to revisit.
3. `src/app/qualityProfiles.ts`: the sample target per tier (16 desktop, 8 tablet, 4 phone) lives here, beside the other tier decisions.
4. The `canvas.fractalView` hook: `idle()` also waits until refinement reaches the target; `renders()` does not count refinement passes. No member changes meaning. If card 194 has landed, `frameLog()` logs each refinement pass as `"refine"`; if card 195 has landed, `escape()` still returns a regular square grid (the first pass, or the render grid) with the exact point of each cell, and a deep view refines too.
5. `src/app/renderer.ts` and `src/app/rendererBackend.ts`: only the seams needed (for example, telling the backend the view is settled, or letting it request further frames while refining).
6. `e2e/smoke.spec.ts`, only if its fractal expectations no longer describe the page (it reads `data-fractal-supersample` at least 1 after a full render and below 1 in a wheel preview); keep those meanings if you can, and say what you did.
7. A look pack in `state/uat/193-fractal-sharper-detail/look/`: for the Spiral hub view and the default Mandelbrot, Julia and Burning Ship views at 1280x800, a base frame (captured before your change, from a copy of the base build, or by checking out the base into a temporary directory) and a settled frame after; and the settled Spiral hub view on the tablet emulation; plus one full-page frame of the settled Spiral hub view taken before hiding the page around the canvas. PNG each, named by view and state.
8. `e2e/fractal-detail-193.contract.spec.ts`, `e2e/fractal-detail-193.config.ts` and `e2e/fractal-detail-193.truth.png` (the frozen oracle, its config and its truth fixture, committed with this card; do not edit them).

## Intended path claims

src/app/webglRenderer.ts, src/app/fractalRefine.ts, src/app/renderer.ts, src/app/rendererBackend.ts, src/app/qualityProfiles.ts, src/app/qualityProfiles.test.cjs, src/app/simView.ts, src/app/fractalHook.ts, e2e/smoke.spec.ts, e2e/fractal-detail-193.contract.spec.ts, e2e/fractal-detail-193.config.ts, e2e/fractal-detail-193.truth.png

## Constraints

- Build on whatever the viewer has when you start: card 194 (re-projected, eased navigation), 195 (deep zoom by perturbation, Mandelbrot) and 198 (a lit colour mode) may have landed already or may land after you. Refinement must work on every path that exists (including a deep Mandelbrot view and the lit mode, if present) and must not undo them. If they have not landed, do not build them.
- Nothing that opens today changes except that frames get smoother: defaults, presets, palettes, colouring rule, views, gestures, thumbnails (`public/thumbnails/` unchanged), every other sim.
- The display backing store stays at CSS size times the device pixel ratio under the existing caps (`displayDprCap`, `maxDisplayPixels`, `maxDisplayDimension`). No render below device resolution in a settled frame.
- The logistic-Mandelbrot orbit3d ground plane is drawn by the fractal program (kind 0, escape mask); its output must not change. Keep its program and uniforms as they are, or give refinement its own program.
- The CPU path (canvas 2D, or the CPU kernel where WebGL2 cannot run the fractal) keeps working as today; it need not refine.
- No change to `docs/INTERFACE.md`, the `SimKernel` shape or any kernel.
- No absolute home-directory paths in committed files.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with zero failures. Planning base `4a270fcf4` plus this card's oracle, 2026-11-27: exit 0; 526 tests, 443 pass, 0 fail, 83 skipped (a baseline note, not a pinned total).
2. Worker and verifier: `FRACTAL_DETAIL=193 npx playwright test -c e2e/fractal-detail-193.config.ts` passes all 7 tests with no skips (its config starts its own Vite server on port 5293, viewport 1280x800 at device pixel ratio 1; the tier tests make their own contexts: tablet 1180x820 at ratio 2 and phone 390x844 at ratio 3, both with a coarse pointer). Planning base: on `4a270fcf4` alone all 7 fail at the hook-presence poll in `open()` (no `canvas.fractalView` before card 192). On `4a270fcf4` with the first drafter's throwaway 192 hook applied in a scratch copy (the state this card will start from), all 7 fail at the intended assertion: `data-fractal-samples` is absent, so the settled sample count reads 0 against 16 (8 tablet, 4 phone), and the progressive test sees no sample updates; every display-size assertion before it passes, phone included (1170x2532 at ratio 3). The oracle hides everything on the page but the canvas (a style tag, as `e2e/self-sorting-cells-174.contract.spec.ts` does) once the hook is present; its crop never met an overlay on the base, so the truth is unaffected. The oracle holds: at the Spiral hub view, the settled frame's mean luminance error against the truth is at most 0.006 and its speckle share is between 0.014 and 0.048 (one base frame: 0.00815 and 0.051, rejected by the error bound; the near-box 16-sample stand-in: 0.00448 and 0.036; a 3x3 blur: 0.0053 and 0.0044, rejected by the speckle floor); at least 16 samples a pixel when settled (8 tablet, 4 phone; Julia and Burning Ship 16); the first frame of a new view at most 4, every count on screen a whole number of at least 1 that never falls within one view, with exactly one full render for the view change; refinement completes while the palette cycles; display size equals CSS size times the ratio on every tier.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/193-fractal-sharper-detail.md` exits 0.
4. Verifier, look pack: open every PNG in `state/uat/193-fractal-sharper-detail/look/` and judge the after frames against the Visual goal, beside the base frames: one sentence each. A named failure look in any frame is a FAIL even when the numbers pass.
5. Verifier, by reading the diff (what the oracle cannot see cheaply): palette cycling recolours a cached escape result rather than recomputing it; the logistic-Mandelbrot ground plane's program and uniforms are unchanged; samples stay inside each pixel's footprint; the jitter sequence is deterministic with one offset per pass; each frame does a bounded amount of refinement work; refinement restarts when an escape-affecting parameter changes (iterations, Julia's c) and not on a colour change; the canvas-2D and CPU paths keep working without the attribute; if cards 194, 195 or 198 have landed, refinement covers their paths. Julia, Burning Ship and the two tiers are checked by the oracle through their sample count and display size only, so judge their look-pack frames for a refined picture.
6. Verifier: the dispatch envelope reports, as measurements and not pass or fail lines, the time from a view change to the first frame and to the target sample count at 1280x800 for the Spiral hub view, on the base and after the change, and the frame interval while refining.
7. Verifier scope: apart from the `state` path the dispatch creates, `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list only the intended path claims. No frozen block or fixture changes.

**Finish line (operator's fleet instruction, 30 November 2026).** Criterion 4 is judged on the PNGs in `state/uat/193-fractal-sharper-detail/look/`: the verifier captures no view or viewport of its own. Criterion 5 is judged by reading the code, diff or text for the items it names, one sentence each: the verifier builds no fixture and runs no input, viewport or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the worker's tests. These cases are the whole of criteria 4 and 5; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** e2e/fractal-detail-193.contract.spec.ts
- **Oracle command:** `FRACTAL_DETAIL=193 npx playwright test -c e2e/fractal-detail-193.config.ts` (all 7 skip without the flag)
- **Assertions digest:** sha256:6ddb51c36ffecde10e49204d16c30bf046df3b5103d8b36e6a24dfdc3e105efc
- **Oracle proof:** re-frozen 2026-11-28 after the cold read (whole, never-falling sample counts; printed readings). Red on base, on the block as committed: with the throwaway 192 hook 7 of 7 fail at the settled sample count (0 against 16, 8 and 4) after every display-size assertion has passed; on `4a270fcf4` alone the previous block failed 7 of 7 at the hook-presence poll, which this block keeps unchanged (not re-run on the plain base); without the flag all 7 skip. Positive side: assertions reviewed, not re-run against a reference, because a reference would be the refinement engine itself, the worker's job. What was validated on the block as committed, 2026-11-28: the truth fixture regenerated from the base by the first drafter's script, with identical metrics; the oracle's judge arithmetic on one base frame (error 0.00815, speckle 0.0514, rejected by the error bound); two near-box 16-sample stand-ins independent of the truth's frames, with per-frame filters a half and a quarter of the truth's (0.00448 and 0.036; 0.00462 and 0.038), inside both bounds with about 23% margin on error and 20% on the speckle ceiling, extrapolating to about 0.0047 and 0.040 for a pure box; a 3x3 blur (speckle 0.0044, rejected by the floor of 0.014); display size equal to CSS size times the ratio on desktop, tablet (2360x1640) and phone (1170x2532). Bounds moved from 0.0045 and 0.045 to 0.006 and 0.048 on that measurement: at 0.0045 a correct box-filtered frame would have sat on the line.

## Out of scope

Deeper zoom (card 195); gesture feel and re-projection (card 194); new colour modes (card 198); refinement on the CPU path; temporal anti-aliasing during motion (refinement is for a settled view); `src/sims/logistic-mandelbrot`, `src/app/orbit*.ts` and the parked branch `parked/logistic-mandelbrot-zoom` (parked by the operator: do not touch); other sims' kernels, defaults, presets and thumbnails; `docs/INTERFACE.md`; the publish scripts; anything in promo-flow. Nothing in this run publishes: no `publish:site`, no deploy, no push to a public remote. A real iPad is not available to either seat: the tablet tier is checked by emulation, and the operator's own iPad look follows the run.

## Budget

- **Worker wall-clock:** 120 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** about 13M tokens an attempt (Opus worker median 7.3M, largest 14.1M; Astra verifier about 3M; cache-inclusive, from this repo's cost log); five attempts at most.

## Dispatch envelope

Return the exact commands and exits, the accumulation scheme (sample pattern, passes per frame, how cycling recolours), the oracle's error, speckle and sample-count lines (it prints them, each starting `193`), the measurements of criterion 6, what changed in `e2e/smoke.spec.ts` if anything, and the look-pack paths. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Family-specific notes

Run browser checks headless by default (WebGL2 works headless on this machine through ANGLE Metal). Go headed only if a criterion cannot be met headless, and batch such checks into one launch. Start your own Vite server on the port this card names with `--strictPort`; never reuse or stop a server you did not start, and never use 5173 or 5174.

Both roles need a browser, and this card declares Requires GUI. The operator's look server on port 5174 serves the primary checkout; leave it alone. The oracle's config starts its own server on 5293 from the run worktree; check `lsof -nP -iTCP:5293 -sTCP:LISTEN` first and stop only a server you started. Headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the Playwright config already passes them. The dev server serves modules with an HMR stamp in the URL, so a second `import()` of a module by its plain path is a second instance. Do not edit a source file while a Playwright run is using the dev server: Vite reloads the page under the test. The oracle hides everything but `.sim-view__canvas` with a style tag before reading pixels; the look pack keeps one full-page frame taken before that. The truth fixture was made at device pixel ratio 1 with the palette still; the oracle's Spiral hub test reproduces exactly those conditions, so do not change the crop, the view or the seed.

Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/<stage-id>/`); that is expected, is not a change to the tree, and both seats may do it.

## Readiness review

Baselines on `4a270fcf4`, 2026-11-27: `npm run verify` exit 0 (526 tests, 443 pass, 0 fail, 83 skipped); the oracle red for the stated reason. Depends on 192 because the oracle waits on `fractalView.idle()` and counts `renders()`; without a settled signal a refinement test would have to guess with time. The truth fixture was generated from the base by the orchestrator's scratch script (16 page loads at quarter-pixel offsets, seeded through stored values, cropped and averaged); the oracle's own judging code, run on one base frame, reproduces the scratch measurement (error 0.00816, speckle 0.0514). The fixture was regenerated on 2026-11-28 by the same script from the same base after the first copy was lost: its metrics match the first run exactly (single frame 0.00815 and 0.0514, four-jitter 0.0038, blur 0.00531) and it is 181,142 bytes as before.

Ordering with the other cards of the arc (193, 194, 195 and 198 may land in any order after 192): card 198 keeps Flat the default and unchanged, so the truth fixture, made in Flat, stays valid if 198 lands first; this oracle opens fresh contexts, so no stored Lit setting reaches it. Card 194 keeps `setView` immediate, so the progressive test's single full render holds after it. Card 195 leaves the direct shader in charge at zooms 96 and 2000 and must count a tiled deep render as one `full`. Deliverables 1 and 4 keep 195's `escape()` grid regular and 198's "back to Flat" frame reproducible if they landed first. No `Depends on` beyond 192 is needed. Claims closure: `e2e/smoke.spec.ts` reads `data-fractal-supersample` and `data-render-quality`; `src/app/qualityProfiles.test.cjs` covers the tier table.
