# Stage card 201-fractal-sticky-zoom: The fractal viewers can keep zooming by themselves, steered by a drag, until the visitor stops them

## Metadata

- **Authored:** 2026-11-28
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.2 Astra <gpt-6-2-astra@local>
- **Verifier comparison:** Verifier set by the operator's comparison of 30 November 2026 (P-20261130-4abc), arm astra
- **Base branch:** dev
- **Run branch:** autometta/201-fractal-sticky-zoom
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Depends on:** 192-fractal-view-hook
- **Dispatch:** serial
- **Pairing rationale:** interaction work of a known shape (an animation loop that drives the page's existing preview and commit path, a HUD toggle, a key and a set of stop conditions); a throwaway reference of about 80 lines passed the frozen oracle on today's path, so the Opus coding tier as worker. The verifier is the frontier Codex tier because a look must be judged: whether the running zoom reads as a steady, continuous dive with no stutter, blank edges or jumps when it steers or stops, which the oracle's numbers bound but cannot see. That answers card-lint's frontier-tier note.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-28; findings folded in.
- **Decided (operator, 2026-11-28):** describing what he likes in the Frax iPad app (described here in words only; no Frax screenshot or asset is used): "There is also a stick zoom that keeps going without action". Asked whether he wants a zoom that carries on by itself once started: "yes lets build the zoom". What he values in this arc: "its mainly the zoom capability and colour cycling that i like and the really slick zoom and reposition".
- **Decided (orchestrator, 2026-11-28, for the operator to revisit):** he did not say how it starts or stops, so: (1) a toggle in the zoom HUD beside the existing buttons, a `<button>` with `aria-label="Keep zooming"` and `aria-pressed` reading `"true"` while it runs, and the `z` key (`z` or Shift with `z`, no other modifier, not in an editable field; a held key's repeats are ignored, so holding it toggles once) toggle it; `z` is free (today's fractal keys are `+`, `=`, `-` and `0` for the view, ArrowUp and ArrowDown for the cycle speed, Escape for the About panel and immersive view). (2) While it runs the view zooms in about the centre of the canvas at one doubling a second of elapsed time, a named constant (for example `STICKY_ZOOM_DOUBLINGS_PER_SECOND = 1`); nothing asserts the rate, the envelope reports it. (3) A drag steers: it moves the centre as a drag does today and the zoom carries on. (4) The dive ends, the toggle reading unpressed, when the visitor taps or clicks the picture without dragging, wheels, starts a pinch (Safari gesture events, or two pointers if card 194 is in the tree), presses Home (the HUD's "Reset fractal view" button or the `0` key, which are what the viewer calls Home today; a keyboard Home key does nothing in the viewer today and still does nothing), presses Escape, presses the toggle or `z` again, when the zoom ceiling is reached, when the page is hidden, or when the next frame could only be drawn on the slow CPU path (on WebGL2 today that is past a zoom of 3 / (shorter canvas side x 1e-7), 39,682.5 at 1280x756; with card 195's deep engine present, Mandelbrot runs on to its deep ceiling). It stops at the last view it could draw on the GPU. Escape stops it whatever else Escape does; it neither claims nor blocks the event; an Escape the browser consumes to leave native fullscreen never reaches the page and is not a required stop. Where the toggle cannot zoom at all (the canvas-2D backend, or a view already past the GPU limit) it stays in the HUD and a press ends at once: it reads unpressed and nothing moves. (5) What follows the end depends on the cause. After the toggle, `z`, Escape, a click, the ceiling, the GPU limit or a hidden page, the view stays exactly where the dive stopped and commits as a gesture's end does today (stored values, as the HUD and gestures store them, and a full-quality frame). After Home, a wheel notch or a pinch, the dive ends and that input then does what it does today: Home restores the factory view; the wheel or pinch zooms from where the dive stopped. (6) Palette cycling keeps running while it zooms. (7) Under `prefers-reduced-motion: reduce` the toggle is still offered, because the motion is started, steered and stopped by the visitor; the repo turns off only motion nobody asked for (the logistic-Mandelbrot orbit's auto-rotation, `src/app/renderer.ts`), and card 194 lands its glides at once, which is a different thing from a zoom the visitor explicitly runs.

## Surfacing concern

Nothing in the three classic viewers moves without input today (measured on `4a270fcf4` through a stand-in for card 192's hook, 2026-11-28: with no input, two reads of the view 1.5 s apart are identical; only the palette cycles). Every zoom is a single step: a wheel notch, a HUD press, a key, a Safari pinch. The drag moves a CSS-transformed copy of the canvas and commits on release ("it doesnt reposition dynamically we just move a screen and then redraw when its dropped", the operator on today's viewer). Card 194 excludes momentum and fling, so a zoom that carries on by itself is new behaviour.

Measured for the oracle, 2026-11-28 (headless Chromium, ANGLE Metal, 1280x800 at device pixel ratio 1, display 1280x756): the direct shader draws Mandelbrot, Julia and Burning Ship up to a zoom of exactly 39,682 (`data-fractal-renderer` reads `gpu-fragment`) and hands over to the CPU kernel at 39,683 (the attribute disappears), the rule `pixelSpan >= 1e-7` in `supportsDirectRendering`. A throwaway reference on today's preview path (an animation loop calling the page's preview at each frame and its commit on stop, pointer events intercepted in the capture phase while it runs so a drag pans the running view) measured 0.99 to 1.00 doublings a second on all three sims.

## Objective

On `#/mandelbrot`, `#/julia-set` and `#/burning-ship`, a visitor can start a zoom that keeps going by itself into the centre of the picture, steer it by dragging, and stop it, with the picture committed where it stopped and the palette cycling throughout.

## Visual goal

Reference: the same views at rest on the base, captured by the worker before changing anything.

- Target: pressing Keep zooming starts a steady, continuous dive into the centre, the same speed throughout, the palette still cycling; dragging during the dive slides the picture under the finger while the dive carries on, so the visitor flies towards whatever they steer into the middle; stopping by the toggle, `z`, Escape, a click or a limit leaves the picture exactly where it was and sharpens it once (Home, the wheel and a pinch end the dive and then do what they do today).
- Failure: a dive that stutters, pulses or speeds up and slows down; blank, black or page-coloured edges during the dive or a drag; the picture jumping when a drag starts or ends, or when it stops; the colours freezing while it runs; a stop by the toggle, `z`, Escape, a click or a limit that springs back or lands somewhere else; a dive that runs on into blocky CPU frames. Numbers passing while a frame shows one of these is a FAIL.

## Inputs (read these in your own context)

- `src/app/simView.ts` (the `if (fractal)` block: `previewFractalParams`, `commitFractalParams`, the HUD `zoomBy`, `home`, the fractal keys, and the `canvas.fractalView` hook card 192 added)
- `src/app/fractalCanvas.ts` (`attachFractalCanvasInteractions`: wheel, Safari gestures, drag, the preview and settle timer) and, if card 194 has landed, its gesture model (find it from `fractalCanvas.ts`)
- `src/app/fractalView.ts` (`panByBitmapDelta`, `zoomAroundPoint`)
- `src/app/webglRenderer.ts` (`supportsDirectRendering`: the CPU handover rule) and `src/app/renderer.ts` (`previewParams`, `commitParams`)
- `docs/stages/192-fractal-view-hook.md` and, if present in the tree, `docs/stages/194-fractal-smooth-navigation.md`
- `e2e/fractal-sticky-zoom-201.contract.spec.ts` (the frozen oracle)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

1. The sticky zoom (for example `src/app/fractalStickyZoom.ts`, wired from `src/app/simView.ts`): the toggle, the key, the elapsed-time zoom about the centre, steering by drag, and every stop of decision 4, for the three classic fractals only. If card 194's gesture model is in the tree, the sticky zoom is one more state of it (its frames re-projected and logged with 194's existing `frameLog()` kinds, never a new kind); if not, it drives today's preview path each frame and today's commit on stop.
2. The `canvas.fractalView` hook: `idle()` stays pending while the sticky zoom runs and resolves once it has stopped and committed; `view()` reports the running view; no member changes meaning.
3. `src/app/styles.css`: the toggle matches the HUD's buttons and shows its pressed state.
4. A look pack in `state/uat/201-fractal-sticky-zoom/look/`: one full-page frame of a running Mandelbrot dive taken before hiding the page around the canvas; then canvas-only frames of the same dive about one second apart (three), one mid-drag while it runs, and the settled frame after a stop; and the same three dive frames on Julia. PNG each, named by moment.
5. Optional: unit tests for a pure helper (`src/app/fractalStickyZoom.test.cjs`, listed in `tsconfig.test.json` as `docs/INTERFACE.md` describes).
6. `e2e/fractal-sticky-zoom-201.contract.spec.ts` and `e2e/fractal-sticky-zoom-201.config.ts` (the frozen oracle and its config, committed with this card; do not edit the frozen block).

## Intended path claims

src/app/fractalStickyZoom.ts, src/app/fractalStickyZoom.test.cjs, tsconfig.test.json, src/app/simView.ts, src/app/fractalCanvas.ts, src/app/fractalMotion.ts, src/app/fractalHook.ts, src/app/renderer.ts, src/app/styles.css, e2e/fractal-sticky-zoom-201.contract.spec.ts, e2e/fractal-sticky-zoom-201.config.ts

`src/app/fractalMotion.ts` and `src/app/fractalHook.ts` are claimed only if they exist (cards 194 and 192 may have created them); do not create them for this card.

## Constraints

- Build on whatever the viewer has when you start: cards 193 (refinement), 194 (re-projected, eased navigation), 195 (deep zoom), 198 (the Lit colour mode) and 199 (the wheel anchor) may have landed already or may land after you. The sticky zoom must work on every path that exists and must not undo them; if they have not landed, do not build them.
- Nothing that opens today changes: the toggle starts unpressed, nothing moves until the visitor starts it, and defaults, presets, palettes, the wheel, the drag when not running, the HUD's existing buttons and their labels, the existing keys, thumbnails and every other sim stay as they are.
- Palette cycling keeps running at the speed set while it zooms.
- It never draws a frame on the slow CPU path (decision 4).
- `markus-lyapunov` (shelved) and the logistic-Mandelbrot handlers are untouched.
- No change to `docs/INTERFACE.md`, the `SimKernel` shape or any kernel.
- No absolute home-directory paths in committed files.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with zero failures. Planning base `4a270fcf4` plus this card's oracle, 2026-11-28: exit 0; 526 tests, 443 pass, 0 fail, 83 skipped (a baseline note, not a pinned total).
2. Worker and verifier: `STICKY_ZOOM=201 npx playwright test -c e2e/fractal-sticky-zoom-201.config.ts` passes all 7 tests with no skips (its config starts its own Vite server on port 5201, viewport 1280x800 at device pixel ratio 1). The oracle reads the view through `canvas.fractalView`, hides everything on the page but the canvas (a style tag, as `e2e/self-sorting-cells-174.contract.spec.ts` does) and presses the HUD by dispatched click while hidden; it has no timing criterion, only generous polls and two one-second stillness checks. It holds: on each of the three sims the toggle starts unpressed, reads pressed once started, the zoom passes twice its start and keeps rising on successive reads with no input, and pressing the toggle again stops it about the same centre; a 200 px downward drag while it runs raises the centre by at least 190 pixels' worth at the final zoom, leaves x within a pixel, does not stop it, and the zoom still rises afterwards; Escape, a click without a drag, a wheel notch, Shift with `z` and Home each end it (Home then lands on the factory view, -0.5, 0, 1); after a toggle stop a reload opens the same stored view; Julia started at a zoom of 2e4 stops by itself above 3e4 and at or below 39,682.5, with `data-fractal-renderer` reading `gpu-fragment` on every animation frame sampled while the toggle read pressed (at least one) and after the stop; after every stop the toggle reads unpressed, `idle()` resolves, the parameter inputs agree with `view()` to 1e-12, quality is `full` and the view is unchanged a second later; with no input nothing changes in 1.5 s; Gray-Scott has no toggle. Planning base: with card 192's hook stood in by the first drafter's throwaway (the state this card starts from), 6 of 7 fail at the missing toggle (no `.fractal-hud button[aria-label="Keep zooming"]`) and the "nothing zooms by itself" guard passes; without the flag all 7 skip.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/201-fractal-sticky-zoom.md` exits 0.
4. Verifier, look pack: open every PNG in `state/uat/201-fractal-sticky-zoom/look/` and judge them against the Visual goal: one sentence each. A named failure look in any frame is a FAIL even when the numbers pass.
5. Verifier, by reading the diff and the look pack (what the oracle cannot see cheaply): the zoom is a function of elapsed time, not of frames; the page-hidden, pinch, ceiling and teardown stops exist, and each cause is followed by what decision 5 says; steering applies during the drag, not only at its end (the mid-drag look-pack frame); `z` is ignored in text fields and on key repeat; the toggle's pressed state is visible in its styling; the canvas-2D and past-the-limit cases end at once (decision 4); on stop the view commits once through the page's own commit path; palette cycling runs at its set speed throughout; under reduced motion the toggle is offered (decision 7); if card 194 is in the tree the sticky zoom is a state of its gesture model and logs only 194's existing frame kinds; if card 195 is in the tree Mandelbrot runs to the deep ceiling on WebGL2.
6. Verifier: the dispatch envelope reports, as measurements and not pass or fail lines, the rate the oracle prints (lines starting `201`) and the frame interval while the dive runs at 1280x800: the interval between animation-frame callbacks, median and worst over a few seconds.
7. Verifier scope: apart from the `state` path the dispatch creates, `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list only the intended path claims. No frozen block changes.

**Finish line (operator's fleet instruction, 30 November 2026).** Criterion 4 is judged on the PNGs in `state/uat/201-fractal-sticky-zoom/look/`: the verifier drives no gesture and captures no viewport of its own. Criterion 5 is judged by reading the code, diff or text for the items it names, one sentence each: the verifier builds no fixture and runs no input, viewport or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the worker's tests. Its look items use the same frames. These cases are the whole of criteria 4 and 5; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** e2e/fractal-sticky-zoom-201.contract.spec.ts
- **Oracle command:** `STICKY_ZOOM=201 npx playwright test -c e2e/fractal-sticky-zoom-201.config.ts` (all 7 skip without the flag)
- **Assertions digest:** sha256:2fe9a87d6c1b69a43a3d3af8995983ee6e49e4ab224ba2689c62365f90ac105b
- **Oracle proof:** re-frozen 2026-11-28 after the cold read (a reload keeps a stopped view; the Julia dive's renderer sampled on every animation frame while it runs; Shift with `z`). On `4a270fcf4` with the stand-in 192 hook, on the block as committed: 6 of 7 fail at the missing toggle and the "nothing zooms by itself" guard passes; without the flag all 7 skip. Green against a throwaway reference, run on the block as committed: about 80 lines in `src/app/simView.ts` on today's preview path (the toggle and `z`, repeats ignored; an animation loop zooming by `2^elapsed seconds` about the centre through `previewFractalParams`, stopping before the GPU limit or the zoom ceiling; pointer events intercepted in the capture phase while it runs, so a drag pans the running view through `panByBitmapDelta` and a click without movement stops it; wheel, Safari `gesturestart`, Home, Escape and page-hidden stops; `commitFractalParams` on stop). It passed 7 of 7 (0.99 to 1.00 doublings a second measured; the drag moved the centre 235 pixels' worth at the final zoom; Julia stopped at 39,680 with all 120 sampled frames on the GPU; each stopped view reopened unchanged after a reload), and `npm run verify` exited 0 with it applied (526 tests, 443 pass, 0 fail, 83 skipped). It is not committed and is not the intended design where card 194 is in the tree. The look (smoothness, edges during a drag) was not judged by the orchestrator; that is criterion 4.

## Out of scope

Zooming out by itself; a speed control; starting by long-press, flick or any gesture; momentum or fling after a drag (card 194 excludes them too); any change to what opens by default; zooming past where the GPU can draw; Julia and Burning Ship deep zoom (card 195); `markus-lyapunov`; the logistic-Mandelbrot gestures and camera; `src/sims/logistic-mandelbrot`, `src/app/orbit*.ts` and the parked branch `parked/logistic-mandelbrot-zoom` (parked by the operator: do not touch); other sims' kernels, defaults, presets and thumbnails; `docs/INTERFACE.md`; the publish scripts; anything in promo-flow. Nothing in this run publishes: no `publish:site`, no deploy, no push to a public remote. A real iPad is not available to either seat; the operator's own iPad look follows the run.

## Budget

- **Worker wall-clock:** 120 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** about 13M tokens an attempt (Opus worker median 7.3M, largest 14.1M; Astra verifier about 3M; cache-inclusive, from this repo's cost log); five attempts at most.

## Dispatch envelope

Return the exact commands and exits, where the sticky zoom lives and how it drives the page (today's preview path or card 194's gesture model), the stop conditions as implemented and what follows each, the measurements of criterion 6, and the look-pack paths. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Family-specific notes

Run browser checks headless by default (WebGL2 works headless on this machine through ANGLE Metal). Go headed only if a criterion cannot be met headless, and batch such checks into one launch. Start your own Vite server on the port this card names with `--strictPort`; never reuse or stop a server you did not start, and never use 5173 or 5174.

Both roles need a browser, and this card declares Requires GUI. The operator's look server on port 5174 serves the primary checkout; leave it alone. The oracle's config starts its own server on 5201 from the run worktree; check `lsof -nP -iTCP:5201 -sTCP:LISTEN` first and stop only a server you started. Headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the Playwright config already passes them. The dev server serves modules with an HMR stamp in the URL, so a second `import()` of a module by its plain path is a second instance. Do not edit a source file while a Playwright run is using the dev server: Vite reloads the page under the test. The oracle hides everything but `.sim-view__canvas` with a style tag before any pointer action and presses the toggle and Home by dispatched click on `.fractal-hud button[aria-label="..."]` while hidden, so keep those labels and click handlers; the look pack keeps one full-page frame taken before the style is added.

Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/<stage-id>/`); that is expected, is not a change to the tree, and both seats may do it.

## Readiness review

Baselines on `4a270fcf4`, 2026-11-28: `npm run verify` exit 0 (526 tests, 443 pass, 0 fail, 83 skipped). Depends on 192 only, decided from the code: the oracle reads `view()` and waits on `idle()`, which card 192 adds; it does not depend on 194 or 195 because the behaviour is honest in both worlds (on today's path it drives the existing preview and commit, as the throwaway reference showed; with 194 it is one more state of 194's model) and the oracle's ceiling test uses Julia, whose GPU limit no card of the arc moves, so it holds whether or not 195 is present. Cards 194 and 195 are the two lowest-odds cards of the arc, and a dependency on either would likely block this one.

Indifference to the arc's other frozen tests, checked against each as written (201 is queued last, after 199, 192, 194, 193, 195 and 198, so any of them may be re-attempted with 201 in the tree): card 192's test reads the HUD only through `.fractal-hud__zoom`'s text; card 194's and 199's press HUD buttons by exact `aria-label` ("Zoom in", "Zoom out", "Reset fractal view") and use the keys `+`, `-` and `0`, none of which this card changes; `e2e/smoke.spec.ts` uses `getByRole("button", { name: "Reset fractal view" })`, which "Keep zooming" does not match; 193, 195 and 198 do not touch the HUD or the keys; card 194's frame-log kinds stay the four it defines (deliverable 1); nothing runs unless started, so no test that does not press the toggle or `z` sees a difference. No other card needs a sentence.
