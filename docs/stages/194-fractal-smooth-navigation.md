# Stage card 194-fractal-smooth-navigation: Fractal gestures re-project the last frame at once, glide to exact targets and pinch on a tablet

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Verifier:** GPT-6.2 Astra <gpt-6-2-astra@local>
- **Base branch:** dev
- **Run branch:** autometta/194-fractal-smooth-navigation
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Depends on:** 192-fractal-view-hook
- **Dispatch:** serial
- **Pairing rationale:** UI and interaction work whose quality is a feel (re-projection under a moving gesture, eased glides, touch pinch and double-tap on one gesture state machine shared by three sims), so the frontier tier as worker: UI work, which answers card-lint's frontier-tier note. The frontier Codex tier verifies because the look pack (frames mid-glide, mid-pinch and mid-drag) must be judged for tearing, blank edges and jumps that the numbers bound but cannot see.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-28; findings folded in.
- **Decided (operator, 2026-11-27):** "Smooth navigation" (pinch and drag that stay fluid while the picture refines, on desktop and iPad) and "Smooth zooming and reframing", in the classic escape-time viewer, toward the feel of the Frax iPad app (described in words only; no Frax screenshot or asset is used). iPad matters to him.
- **Decided (orchestrator, 2026-11-27, for the operator to revisit):** (1) all three classic fractals gain this; they share `src/app/fractalCanvas.ts`. (2) The wheel's step per notch is unchanged (deltaY -100 in pixel mode zooms by e^0.25); only its delivery changes. (3) Double-click and double-tap zoom in by exactly 2 about the point; no gesture zooms out on a double-tap. (4) The Home button ("Reset fractal view") and the `0` key are the reframe control: they glide home. (5) No momentum: a drag stops where it is released. (6) Under reduced motion every move lands at once. (7) A glide lasts between 250 and 500 ms of elapsed time, whatever the frame rate, so that it is visibly smooth; the oracle requires only one recorded intermediate zoom and prints how many it saw. (8) Every pointer-anchored zoom (wheel, double-click, double-tap, pinch) keeps the picture point under the pointer where it is on screen. On the base it does not (see the Surfacing concern): this card fixes that for the three fractals, which is a visible change to the wheel, made because "zooming about the pointer" is the operator's ask. (9, 2026-11-28) Where a view bound (the zoom range or a centre limit) stops the anchored move, the bound wins and the anchor gives way, as today's clamping does. (10) Re-projection, glides and pinch are required on the WebGL2 path; the canvas-2D backend keeps today's behaviour (it may adopt the glides if that is trivial, and must stay correct either way). (11) The base frames in the look pack, where the base jumps rather than glides, are taken 100 ms after the input and once settled.

## Surfacing concern

Audit on `dev` at `4a270fcf4`, 2026-11-27 (headless Chromium, ANGLE Metal, 1440x900 at device pixel ratio 2 and a tablet emulation at 1180x820, ratio 2, coarse pointer; scripts in the orchestrator's scratch directory):

- Wheel: each event jumps the view to its new zoom about the pointer with no easing, and the picture is recomputed at 0.35 of the display size (1008x599 against 2880x1712) on every animation frame of the burst, so it goes soft; 140 ms after the last event one full render replaces it. A ten-notch burst logged 34 preview renders and one full render. The old frame is never re-projected; each step is a fresh low-resolution computation.
- Drag: the canvas element is moved with a CSS transform, so the old frame does follow the pointer, but the strip it uncovers shows the page background (13 distinct colours in a 680x150 strip during a held 200 px drag, against 9131 in the true view) until release, when one full render lands. The drag moves the centre by exactly the dragged distance.
- Pinch: only Safari's `gesturestart`/`gesturechange` events zoom (preview renders, no centroid pan). With pointer events, as Chromium's touch emulation sends them, a two-finger spread from 100 to 400 px left the zoom at 1 and panned the centre by 0.55 instead, because the first finger is treated as a drag.
- Double-click and double-tap: nothing. The HUD `+` and `-` buttons and keys, and Home, jump instantly with one full render.
- The wheel zooms about the wrong point today. The picture's plane y grows upward on screen (raising `centerY` by 100 pixels' worth moves the picture down 100 rows; it is why `panByBitmapDelta` negates a drag's dy through `PAN_INVERTS_BITMAP_Y` in `src/app/fractalView.ts`), but `zoomAroundCursor` in `src/app/fractalCanvas.ts` hands the pointer's bitmap position to `zoomAroundPoint`, whose `complexAtPoint` grows y downward. So a wheel notch keeps fixed the point mirrored across the canvas's horizontal centre line, not the point under the pointer: after one notch at canvas pixel (800, 190) of the busy view, the new frame matches the old frame scaled about (800, 565) with mean luminance error 0.041, and scaled about the pointer with 0.080 (2026-11-28). The HUD and keys zoom about the centre, where the two agree. `e2e/smoke.spec.ts` ("shared fractal transforms preserve the pointer coordinate") pins the mathematical consistency of `complexAtPoint` and `zoomAroundPoint`, so the fix belongs where the pointer becomes a bitmap point (mirror y for the slugs that invert it, the same table the drag uses), not in those two functions.
- Exactness on the base, through a stand-in 192 hook (2026-11-28): with the pointer on whole CSS pixels, a wheel notch at the oracle's busy view lands on 300 e^0.25 exactly; read in the picture's own mapping (above), the point under the pointer drifts 0.142 px in x (the half-pixel difference between the shader's mapping and the base's `(size - 1) / 2` arithmetic) and 43 px in y at (0.7, 0.4) and at (0.3, 0.6) (the mirror), and 0.142 px on both axes at the centre; five quick notches land within 4e-16 of 300 e^1.25; the HUD's Zoom in lands on exactly 600 with the centre unchanged, `-` on exactly 300, Home on (-0.5, 0) at 1; a held 200 px drag moves the centre by the dragged distance to 1e-15. At a fractional pointer position (y 346.4) the anchor was 0.11 of a pixel off, because Chromium delivers mouse coordinates as whole pixels, so the oracle uses whole-pixel positions; a `touchscreen.tap` at whole CSS pixels on the tablet emulation is delivered at those whole pixels too.
- Re-projection is sound for this content: a true 2x zoom of a busy view differs from the old frame scaled 2x about the centre by 0.032 mean luminance, and from the old frame unscaled by 0.098 (0.039 against 0.057 at the Spiral hub view, 0.0054 against 0.0106 for the whole set).

## Objective

On `#/mandelbrot`, `#/julia-set` and `#/burning-ship`, every gesture answers at once with the last picture re-projected under it, every zoom (wheel, double-click, double-tap, HUD, keys, Home) glides with easing and lands exactly on its target about the right point, a two-finger pinch on a touch screen zooms and pans about the fingers, and the picture is recomputed at full quality once when the move ends.

## Visual goal

Reference: the same gestures on the base, captured by the worker before changing anything.

- Target: a wheel notch, a double-click or a HUD press starts moving the picture on the next frame and eases into place over a short glide (a few hundred milliseconds), the picture scaling smoothly about the pointer, then sharpens once when it lands. A drag carries the picture with the pointer and the uncovered edge fills with the fractal, at reduced quality if need be, never the page background. A held two-finger pinch shows the picture scaled about the fingers and stays there; letting go sharpens it in place. Home glides out to the whole set.
- Failure: a jump or a stutter at the start or end of a glide; a glide that overshoots, settles elsewhere or snaps at the end; the picture visibly going soft and blocky for the whole of a gesture (the base's preview look); blank, black or background-coloured edges during a drag or a zoom-out; tearing or a visible seam between re-projected and fresh pixels; two moves fighting (a pinch that also pans by one finger, a Safari gesture applied on top of a pointer pinch); a flash of the old frame after the sharp one lands. Numbers passing while a frame shows one of these is a FAIL.

## Inputs (read these in your own context)

- `src/app/fractalCanvas.ts` (`attachFractalCanvasInteractions`: wheel, Safari gesture events, drag, the preview and settle timer; the logistic-Mandelbrot handler above it is out of scope)
- `src/app/fractalView.ts` (`complexAtPoint`, `zoomAroundPoint`, `panByBitmapDelta`)
- `src/app/simView.ts` (the HUD's `zoomBy`, `home` and keys, `previewFractalParams`, `commitFractalParams`)
- `src/app/renderer.ts` (`previewParams`, `commitParams`) and `src/app/webglRenderer.ts` (`drawGpuFractal`, `present`)
- the `canvas.fractalView` hook card 192 added (find it from `src/app/simView.ts`) and `docs/stages/192-fractal-view-hook.md`
- `e2e/smoke.spec.ts` (the "progressive pointer-centred zoom" test near line 334, which describes today's wheel and Home)
- `e2e/fractal-navigation-194.contract.spec.ts` (the frozen oracle)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

1. `src/app/fractalCanvas.ts` (and a new module such as `src/app/fractalMotion.ts` for the glide and gesture state if that is cleaner): every pointer-anchored zoom keeps the picture point under the pointer fixed on screen (decision 8; `markus-lyapunov`, whose picture does not invert y, keeps its mapping); one gesture model for wheel, drag, pointer pinch (two touch pointers: zoom by the ratio of finger spreads, pan with their centroid, about the centroid), Safari gesture events (used only where pointer pinch is not happening, so the two can never apply together), double-click and double-tap (zoom in by 2 about the point, gliding), with an eased glide toward an accumulated target for every discrete zoom. Wheel notches during a glide extend its target rather than restarting from the last frame. A drag has no momentum.
2. Re-projection in the renderer (`src/app/webglRenderer.ts`, with seams in `src/app/renderer.ts` and `src/app/rendererBackend.ts`): while the view moves, each frame presents the last computed picture transformed to the current view at once, and fills uncovered area with fractal computed at reduced quality if need be; one full-quality computation happens when the move ends. No canvas CSS transform is left in place after a gesture.
3. `src/app/simView.ts`: the HUD buttons, the `+`, `-` and `0` keys and Home use the same glide; under `prefers-reduced-motion: reduce` every glide lands at once.
4. The `canvas.fractalView` hook gains `frameLog()`: an array (the most recent 500 at least, oldest first) of `{ kind, zoom }` for each frame presented since the page opened, where `kind` is `"reprojected"` (the last computed picture transformed, possibly with reduced-quality fill), `"preview"` (computed at reduced quality), `"full"` (computed at full quality) or `"refine"` (a refinement pass of an unchanged view, if card 193 has landed). Palette-cycling redraws are not logged. `view()` reports the view of the frame on screen through every glide; `idle()` waits for glides; `setView` still applies at once. No existing member changes meaning.
5. `e2e/smoke.spec.ts`: its fractal "progressive pointer-centred zoom" test updated to describe the new behaviour (wait on `fractalView.idle()` rather than on an immediate value after Home or a `preview` quality after a wheel); no other test in it changes.
6. A look pack in `state/uat/194-fractal-smooth-navigation/look/`: frames captured mid-glide (wheel at the busy view of the oracle, a wheel notch well off the centre line so the anchor can be seen, Home from it), during a held drag (showing the filled strip), during a held pinch on the tablet emulation, and the settled frame after each; plus the same gestures on the base for comparison, 100 ms after the input and settled (decision 11), and one full-page frame of the busy view taken before hiding the page around the canvas. PNG each, named by gesture and moment.
7. `e2e/fractal-navigation-194.contract.spec.ts` and `e2e/fractal-navigation-194.config.ts` (the frozen oracle and its config, committed with this card; do not edit the frozen block).

## Intended path claims

src/app/fractalCanvas.ts, src/app/fractalMotion.ts, src/app/fractalMotion.test.cjs, src/app/fractalView.ts, src/app/simView.ts, src/app/fractalHook.ts, src/app/renderer.ts, src/app/rendererBackend.ts, src/app/webglRenderer.ts, tsconfig.test.json, e2e/smoke.spec.ts, e2e/fractal-navigation-194.contract.spec.ts, e2e/fractal-navigation-194.config.ts

## Constraints

- Build on whatever the viewer has when you start: card 193 (anti-aliasing and progressive refinement), 195 (deep zoom by perturbation, Mandelbrot, with an exact high-precision centre) and 198 (a lit colour mode) may have landed already or may land after you. Glides and re-projection must work on every path that exists, at any depth the page allows, and must not undo them. If they have not landed, do not build them.
- Nothing that opens today changes: defaults, presets, palettes, the wheel's step per notch, the drag's distance mapping, the HUD's layout and labels, thumbnails, every other sim. The logistic-Mandelbrot gestures (`attachLogisticMandelbrotCanvasInteractions`) are untouched, and so is its ground plane render.
- Glides are animations of state: no frame-rate assumption; the target is exact whatever the frame rate.
- `markus-lyapunov` is shelved (`src/app/registry.ts`) but still calls `attachFractalCanvasInteractions`; keep it compiling and behaving sensibly, untested.
- No change to `docs/INTERFACE.md`, the `SimKernel` shape or any kernel.
- No absolute home-directory paths in committed files.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with zero failures. Planning base `4a270fcf4` plus this card's oracle, 2026-11-27: exit 0; 526 tests, 443 pass, 0 fail, 83 skipped (a baseline note, not a pinned total).
2. Worker and verifier: `FRACTAL_NAV=194 npx playwright test -c e2e/fractal-navigation-194.config.ts` passes all 9 tests with no skips (its config starts its own Vite server on port 5294, viewport 1280x800 at device pixel ratio 1; the tablet tests make their own context, 1180x820 at ratio 2 with a coarse pointer). Planning base: on `4a270fcf4` alone, all 9 fail at the first poll in `open()` (`canvas.fractalView.frameLog` is undefined for 30 s). With the first drafter's throwaway 192 hook and an always-empty `frameLog()` stub applied in a scratch copy, 7 fail at intended points and 2 pass: the wheel test finds no logged frame, the HUD test and the double-tap see 0 intermediate zooms against 1, the held drag's uncovered strip shows 1 colour (the page background) against 500, the pinch leaves the zoom at 1 against 2, and Julia and Burning Ship find no first frame; the burst of notches (one target, one full render) and reduced motion (every recorded zoom is a landing value) pass on the base, which jumps, and must keep passing. The oracle hides everything on the page but the canvas (a style tag, as `e2e/self-sorting-cells-174.contract.spec.ts` does) once the hook is present, presses the HUD buttons by dispatching a click on `.fractal-hud button[aria-label="..."]` while hidden, and puts the pointer on whole CSS pixels. The oracle holds: the first frame after a wheel, a drag, a pinch and (on Julia and Burning Ship) a wheel is `reprojected`; a wheel notch, the HUD, the `-` key, a double-click, a double-tap and Home each record at least one zoom strictly between start and target and none outside them, and end exactly on target (e^0.25 per notch, five notches accumulate, x2 for double-click and double-tap, home at (-0.5, 0) and 1), with the picture point under the pointer, tap or fingers held on screen to within one device pixel, both axes (convention: device pixel i spans [i, i + 1) and shows centre + (i + 0.5 - size / 2) x scale, plane y growing upward, which is the mapping the shader draws; on the base a notch at (0.7, 0.4) drifts 0.14 px in x, the half-pixel convention, and 43 px in y, the mirrored anchor); no full render before a glide ends and exactly one per gesture; under reduced motion every recorded zoom is one of the landing values and each landing is reached; a held 200 px drag shows at least 500 distinct colours in the uncovered strip and moves the centre by the dragged distance within 1%, the picture following the finger (centre y up for a downward drag); a held pinch from 100 to 200 px spread zooms by 2 within 2% and shows the old picture scaled about the fingers (mean error under 0.6 of the unscaled error).
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/194-fractal-smooth-navigation.md` exits 0.
4. Verifier, look pack: open every PNG in `state/uat/194-fractal-smooth-navigation/look/` and judge the mid-gesture and settled frames against the Visual goal, beside the base frames: one sentence each. A named failure look in any frame is a FAIL even when the numbers pass.
5. Verifier, by reading the diff (what the oracle cannot see cheaply): Safari gesture events and pointer pinch cannot both apply to one gesture; no canvas CSS transform outlives a gesture; glide easing is a function of elapsed time, monotone, without overshoot, with an exact final assignment of the target; the first frame after any gesture is presented on the next animation frame; the HUD Zoom out, `+` and `0` share the glide; `setView` stays immediate; `frameLog()` keeps at least 500 entries and excludes palette redraws; anchors hold during the glide, not only at its end; bounds win over the anchor (decision 9); the canvas-2D path behaves as decision 10 says; if cards 193, 195 or 198 have landed, their paths glide and re-project too.
6. Verifier: the dispatch envelope reports, as measurements and not pass or fail lines, the frame interval during a wheel glide and a held pinch at 1280x800, the glide duration chosen, and the intermediate-zoom counts the oracle prints (lines starting `194 intermediate zooms`).
7. Verifier scope: apart from the `state` path the dispatch creates, `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list only the intended path claims. No frozen block changes.

## Contract test

- **Test file:** e2e/fractal-navigation-194.contract.spec.ts
- **Oracle command:** `FRACTAL_NAV=194 npx playwright test -c e2e/fractal-navigation-194.config.ts` (all 9 skip without the flag)
- **Assertions digest:** sha256:0af95bc29fa4dd869f45726978a362c9138c66fd0cce7d000aa82e21dfba7033
- **Oracle proof:** re-frozen 2026-11-28 after the cold read. Red on base, on the block as committed: on `4a270fcf4` alone the previous block failed 9 of 9 at the frame-log poll, which this block keeps unchanged (not re-run on the plain base); with the stand-in hook and an empty frame log, 7 fail where the base lacks the feature and 2 pass (burst, reduced motion), as criterion 2 records; without the flag all 9 skip. Positive side: assertions reviewed, not re-run against a reference, because a reference would be the glide, re-projection and pinch engine, the worker's job. Validated on the base through the stand-in hook, 2026-11-28: every exact endpoint the oracle demands (one and five notches, HUD x2 with the centre unchanged, `-`, Home, the drag's distance to 1e-15 and its direction, centre y up for a downward drag); the reduced-motion and burst tests passing outright; whole-pixel delivery of mouse and touch positions; and, in the picture's own mapping, the base's wheel anchor drift of 0.142 px in x and 43 px in y off the centre line, against the 1 px limit, so the limit admits any half-pixel convention and rejects the mirror by a factor of 40. The strip (13 colours on the base, 1 with the page hidden, against 9131 in the true view, floor 500) and re-projection (scaled 0.032 against unscaled 0.098 at the busy view, ceiling 0.6 of unscaled) come from the first drafter's measurements, steps 86 and 138 to 140 of its history. Fixed before freezing: a reduced-motion test that could never pass; a fractional pointer; an anchor helper that encoded the base's mirrored wheel and a half-pixel convention the shader does not use; the three-intermediate-zoom count, a frame-rate criterion in disguise, replaced by one intermediate zoom, no overshoot and the exact landing, the count printed.

## Out of scope

Momentum or fling; rotation gestures; a zoom-out double-tap or two-finger tap; anti-aliasing and refinement (card 193); deeper zoom (card 195); colour (card 198); the logistic-Mandelbrot gestures and camera; `src/sims/logistic-mandelbrot`, `src/app/orbit*.ts` and the parked branch `parked/logistic-mandelbrot-zoom` (parked by the operator: do not touch); unshelving `markus-lyapunov`; other sims' kernels, defaults, presets and thumbnails; `docs/INTERFACE.md`; the publish scripts; anything in promo-flow. Nothing in this run publishes: no `publish:site`, no deploy, no push to a public remote. A real iPad is not available to either seat: the tablet tier is checked by emulation (Chromium pointer events, which iPad Safari also sends), and the operator's own iPad look, including Safari's gesture events, follows the run.

## Budget

- **Worker wall-clock:** 120 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** about 16M tokens an attempt (a Fable worker and an Astra verifier, from this repo's cost log: Opus worker median 7.3M, largest 14.1M; Astra verifier about 3M); five attempts at most.

## Risks

- **Timing-sensitive oracle reads.** The oracle samples `view()` every animation frame and needs one intermediate zoom per glide. A 250 to 500 ms glide gives that at any plausible frame rate; a glide that lands within one frame does not, and is not smooth anyway.
- **Accumulated wheel targets.** Five quick notches must land on e^1.25 exactly, so the target accumulates and the final assignment is the target, not the eased value.

## Dispatch envelope

Return the exact commands and exits, the glide model (easing, duration, how targets accumulate), how re-projection fills uncovered area, the measurements of criterion 6, what changed in `e2e/smoke.spec.ts`, and the look-pack paths. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Family-specific notes

Run browser checks headless by default (WebGL2 works headless on this machine through ANGLE Metal). Go headed only if a criterion cannot be met headless, and batch such checks into one launch. Start your own Vite server on the port this card names with `--strictPort`; never reuse or stop a server you did not start, and never use 5173 or 5174.

Both roles need a browser, and this card declares Requires GUI. The operator's look server on port 5174 serves the primary checkout; leave it alone. The oracle's config starts its own server on 5294 from the run worktree; check `lsof -nP -iTCP:5294 -sTCP:LISTEN` first and stop only a server you started. Headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the Playwright config already passes them. The dev server serves modules with an HMR stamp in the URL, so a second `import()` of a module by its plain path is a second instance. Do not edit a source file while a Playwright run is using the dev server: Vite reloads the page under the test. The oracle's pinch uses the Chrome DevTools protocol's `Input.dispatchTouchEvent`, which reaches the page as touch pointer events. The oracle hides everything but `.sim-view__canvas` with a style tag before any pixel or pointer check and clicks the HUD buttons by dispatched event while they are hidden, so keep the HUD's `aria-label`s ("Zoom in", "Zoom out", "Reset fractal view") and click handlers; the look pack keeps one full-page frame taken before the style is added.

Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/<stage-id>/`); that is expected, is not a change to the tree, and both seats may do it.

## Readiness review

Baselines on `4a270fcf4`, 2026-11-27: `npm run verify` exit 0 (526 tests, 443 pass, 0 fail, 83 skipped); the oracle red for the stated reason. Depends on 192 because the oracle reads `view()`, waits on `idle()` and counts `renders()`. The thresholds come from the audit numbers above (strip colours, re-projection errors, the drag's exact distance). Ordering with the other cards of the arc (193, 194, 195 and 198 may land in any order after 192): card 198 keeps Flat the default and unchanged, so the strip and pinch measurements, made in Flat, hold whichever lands first. If card 193 has landed, `idle()` already waits for refinement, so each test starts from a fully refined frame and the first logged frame after a gesture is still the gesture's own; refinement passes are logged as `refine` and are neither `full` renders nor intermediate zooms. If card 195 has landed, glides and re-projection run on its exact centre; the oracle's views are shallow and read the centre as a number. No `Depends on` beyond 192 is needed. Claims closure: `e2e/smoke.spec.ts` asserts a `preview` render quality straight after a wheel and Home values immediately after the click, both of which this card changes, so it is a deliverable; `markus-lyapunov` imports the same interaction module.
