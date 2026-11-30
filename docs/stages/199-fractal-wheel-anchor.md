# Stage card 199-fractal-wheel-anchor: Zooming with the wheel or a Safari pinch keeps the picture point under the pointer fixed in the fractal viewers

## Metadata

- **Authored:** 2026-11-28
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Verifier change:** GPT-6.2 Sol to GPT-6.1 Sol on the operator's fleet decision of 30 November 2026.
- **Base branch:** dev
- **Run branch:** autometta/199-fractal-wheel-anchor
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Path claims:** src/app/fractalCanvas.ts, src/app/fractalView.ts, src/app/fractalView.test.cjs, tsconfig.test.json, e2e/fractal-wheel-anchor-199.contract.spec.ts, e2e/fractal-wheel-anchor-199.config.ts
- **Dispatch:** serial
- **Pairing rationale:** a few lines in one interaction module, with the measurement already done, so the Opus coding tier as worker. The cross-family Codex coding tier verifies: the oracle reads the view from the parameter inputs and measures the anchor in the picture's own pixel mapping, and the orchestrator has confirmed on the picture itself that this measure tracks what the eye sees (below), so there is no look to judge.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-28; findings folded in.
- **Decided (operator, 2026-11-28):** split the wheel-anchor fix out of card 194 into its own small card that lands first, so the fix survives whatever happens to 194. What he values in this arc, in his words: "its mainly the zoom capability and colour cycling that i like and the really slick zoom and reposition"; of today's viewer: "it doesnt reposition dynamically we just move a screen and then redraw when its dropped". This card only makes the zoom land where he points; the slick, dynamic part is card 194.
- **Decided (orchestrator, 2026-11-28, for the operator to revisit):** (1) the fix covers every pointer-anchored zoom the three classic viewers have today: the wheel and Safari's `gesturechange` pinch, both of which go through `zoomAroundCursor` in `src/app/fractalCanvas.ts`. There is no double-click zoom today (the only `dblclick` handler in that file belongs to the logistic-Mandelbrot camera), the HUD's Zoom in and Zoom out and the `+` and `-` keys zoom about the current centre, where the mirror and the true point coincide, and Home and the `0` key restore the factory view. (2) `markus-lyapunov`, shelved and with a mapping that does not invert y, keeps its behaviour. (3) `complexAtPoint` and `zoomAroundPoint` keep their meaning: `e2e/smoke.spec.ts` ("shared fractal transforms preserve the pointer coordinate") pins their mutual consistency, so the fix belongs where the pointer becomes a grid point, as the drag already does through `PAN_INVERTS_BITMAP_Y`. (4, 2026-11-28) Where a view bound (the zoom range or a centre limit) stops the anchored move, the bound wins and the anchor gives way, as today's clamping does (the same rule as card 194). For example, at Mandelbrot `centerX = 1` a zoom in to the right of centre would need `centerX > 1`, which the clamp discards; that is correct.

## Surfacing concern

The wheel zooms about the wrong point today. Measured on `dev` at `4a270fcf4` (the tree this card is cut from), 2026-11-28, headless Chromium through ANGLE Metal, 1280x800 at device pixel ratio 1:

- All three classic fractals draw plane y growing upward on screen: raising `centerY` by 100 rows' worth moves each picture down 100 rows (mean luminance error of the shifted match 0.0058 against 0.0727 the other way for Mandelbrot, 0.0266 against 0.1775 for Julia, 0.0029 against 0.0050 for Burning Ship). That is why `panByBitmapDelta` negates a drag's dy.
- `zoomAroundCursor` hands the pointer's bitmap position straight to `zoomAroundPoint`, whose `complexAtPoint` grows y downward. A notch therefore keeps fixed the point mirrored across the canvas's horizontal centre line. After one notch at canvas pixel (800, 190) of the busy Mandelbrot view (-0.745, 0.113, zoom 300), the new frame matches the old one scaled about the mirrored point (800, 565) with mean luminance error 0.041, and scaled about the pointer with 0.080. With the throwaway fix described under Contract test applied, the same measurement reads 0.040 about the pointer and 0.080 about the mirror: the oracle's measure and the eye agree.
- Read in the picture's own mapping, a notch at (0.75, 0.25) of the canvas moves the point under the pointer 107 device pixels in y (and 0.142 in x, a half-pixel convention) on every one of the three sims; a Safari gesture zoom of 1.25 at (0.3, 0.2) moves it 113 pixels.

## Objective

On `#/mandelbrot`, `#/julia-set` and `#/burning-ship`, a wheel notch and a Safari pinch keep the picture point under the pointer (or between the fingers) where it is on screen. Nothing else changes: the step per notch, the settle timing, the drag, the HUD, the keys and every default stay as they are.

## Inputs (read these in your own context)

- `src/app/fractalCanvas.ts` (`attachFractalCanvasInteractions`: `pixelToCss`, `zoomAroundCursor`, the wheel and Safari gesture handlers; the logistic-Mandelbrot handler above it is out of scope)
- `src/app/fractalView.ts` (`complexAtPoint`, `zoomAroundPoint`, `PAN_INVERTS_BITMAP_Y`, `panByBitmapDelta`)
- `src/app/webglRenderer.ts` (`complexCoordinate` in the fractal fragment shader and the vertex shader's `v_uv`: read only, to see the mapping)
- `e2e/smoke.spec.ts` (the two classic-fractal zoom tests near lines 334 and 500)
- `e2e/fractal-wheel-anchor-199.contract.spec.ts` (the frozen oracle)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

1. `src/app/fractalCanvas.ts` (with a small exported helper in `src/app/fractalView.ts` if that is cleaner): the wheel and Safari gesture zooms of the three classic fractals anchor the point the picture shows under the pointer. The mapping in one sentence, the same as card 194's: device pixel i spans [i, i + 1) and is drawn for index i of the slug's grid mapping, rows counted from the bottom (for Mandelbrot, centre + (i + 0.5 - size / 2) x scale, plane y growing upward). "Shown point" is measured on the display grid the canvas reports (`canvas.width` by `canvas.height`), not on the supersampled offscreen target: that target maps the same plane rectangle at a finer pitch, so the two agree to well under a display pixel (exactly, for Mandelbrot). Where a bound stops the anchored move, the bound wins (decision 4). `markus-lyapunov` keeps its anchor.
2. Optional: a unit test for a pure helper, `src/app/fractalView.test.cjs`, listed in `tsconfig.test.json` as "Testing a pure src/app module" in `docs/INTERFACE.md` describes.
3. `e2e/fractal-wheel-anchor-199.contract.spec.ts` and `e2e/fractal-wheel-anchor-199.config.ts` (the frozen oracle and its config, committed with this card; do not edit the frozen block).

## Constraints

- Nothing else changes: the wheel's step per notch (e^0.25 for deltaY -100 in pixel mode) and its ceilings, the 140 ms settle and the preview renders, the drag's distance and direction, the HUD and keys (Zoom in, Zoom out, `+` and `-` about the current centre; Home and `0` to the factory view), the clamps (decision 4), defaults, presets, palettes, colour cycling, thumbnails, every other sim.
- `complexAtPoint` and `zoomAroundPoint` keep their meaning (decision 3).
- `markus-lyapunov` and the logistic-Mandelbrot handlers (`attachLogisticMandelbrotCanvasInteractions`, its wheel, drag and double-click) are untouched.
- No change to `docs/INTERFACE.md`, the `SimKernel` shape or any kernel.
- No absolute home-directory paths in committed files.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with zero failures. Planning base `4a270fcf4` plus this card's oracle, 2026-11-28: exit 0; 526 tests, 443 pass, 0 fail, 83 skipped (a baseline note, not a pinned total). With the throwaway fix applied: the same.
2. Worker and verifier: `WHEEL_ANCHOR=199 npx playwright test -c e2e/fractal-wheel-anchor-199.config.ts` passes all 5 tests with no skips (its config starts its own Vite server on port 5299, viewport 1280x800 at device pixel ratio 1). The oracle reads the view from the parameter inputs (about 15 significant digits) and polls until the zoom reaches its target and `data-render-quality` reads `full`; it hides everything on the page but the canvas (a style tag, as `e2e/self-sorting-cells-174.contract.spec.ts` does) and presses the HUD by dispatched click while hidden. Its views sit well inside every centre and zoom bound, so no step meets a clamp. It holds: on each of the three sims, a wheel notch at (0.75, 0.25) and then at (0.25, 0.75) of the canvas lands on exactly e^0.25 times the zoom and keeps the shown point under the pointer within one device pixel on both axes, and on Mandelbrot a zoom-out notch at (0.75, 0.25) does the same; a Safari gesture zoom of 1.25 at (0.3, 0.2) on Mandelbrot does the same; the one-pixel limit is set to reject the mirror (107 pixels), not to police a half-pixel convention (0.142 pixels on the base); the HUD zooms in and back out about the centre exactly (centre and zoom checked after each), and a 200 px downward drag raises the centre by the dragged distance within 1% with x and zoom unchanged. Planning base: 4 fail on the y drift (107 device pixels for each wheel, 113 for the gesture, against 1), the intended red; the "unchanged" test passes. Without the flag all 5 skip.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/199-fractal-wheel-anchor.md` exits 0.
4. Verifier, by reading the diff (what the oracle cannot see cheaply, including ceilings, clamps at a centre limit, Julia and Burning Ship pinches, line-mode and ctrl-wheel deltas, preview rendering, the settle delay and the keys): the change is confined to where a pointer position becomes a grid point for the zoom; `complexAtPoint`, `zoomAroundPoint` and `panByBitmapDelta` keep their behaviour; `markus-lyapunov` and the logistic-Mandelbrot handlers are untouched; the wheel's factor, ceilings and settle timer are unchanged; both the wheel and the Safari gesture use the corrected anchor on all three sims; at a bound the clamp still wins (decision 4); the keys behave as before.
5. Verifier scope: apart from the `state` path the dispatch creates, `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list only the claimed files. No frozen block changes.

**Finish line (operator's fleet instruction, 30 November 2026).** Criterion 4 is judged by reading the code, diff or text for the items it names, one sentence each: the verifier builds no fixture and runs no input, viewport or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the worker's tests. These cases are the whole of criterion 4; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** e2e/fractal-wheel-anchor-199.contract.spec.ts
- **Oracle command:** `WHEEL_ANCHOR=199 npx playwright test -c e2e/fractal-wheel-anchor-199.config.ts` (all 5 skip without the flag)
- **Assertions digest:** sha256:226b79c83b0ecfb9b1085aa73c58e2f270db34254e10de00032d9facefe0fa8d
- **Oracle proof:** re-frozen 2026-11-28 after the cold read (a zoom-out notch on Mandelbrot; the centre checked after the HUD zoom-out). On `4a270fcf4`, on the block as committed: 4 of 5 fail on the y drift (107 device pixels for each first wheel notch, 113 for the gesture, against 1) and the "unchanged" test passes; without the flag all 5 skip. Green against a throwaway reference, run on the block as committed: in `zoomAroundCursor`, for every slug but `markus-lyapunov`, pass `{ x: fx - 0.5, y: height - 0.5 - fy }` to `zoomAroundPoint` instead of `{ x: fx, y: fy }` (three lines). It passed 5 of 5 (every drift printed as 0.000 px, the zoom-out notch included), `npm run verify` exited 0 with it applied (526 tests, 443 pass, 0 fail, 83 skipped), and the picture check in the Surfacing concern confirmed the zoom is visually anchored. The reference is not committed.

## Out of scope

Glides, re-projection, double-click and double-tap zoom, pointer pinch (card 194); anything the anchor does during a gesture beyond where the view lands; `markus-lyapunov`; the logistic-Mandelbrot gestures and camera; `src/sims/logistic-mandelbrot`, `src/app/orbit*.ts` and the parked branch `parked/logistic-mandelbrot-zoom` (parked by the operator: do not touch); other sims' kernels, defaults, presets and thumbnails; `docs/INTERFACE.md`; the publish scripts; anything in promo-flow. Nothing in this run publishes: no `publish:site`, no deploy, no push to a public remote. A real iPad is not available to either seat; Safari's gesture events are synthesised in Chromium, and the operator's own iPad look follows the run.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** about 10M tokens an attempt (Opus worker median 7.3M, Sol verifier median 2.6M, cache-inclusive, from this repo's cost log); five attempts at most.

## Dispatch envelope

Return the exact commands and exits, where the anchor is now computed and how, and the drift lines the oracle prints (each starting `199`). State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Family-specific notes

Run browser checks headless by default (WebGL2 works headless on this machine through ANGLE Metal). Go headed only if a criterion cannot be met headless, and batch such checks into one launch. Start your own Vite server on the port this card names with `--strictPort`; never reuse or stop a server you did not start, and never use 5173 or 5174.

Both roles need a browser, and this card declares Requires GUI. The operator's look server on port 5174 serves the primary checkout; leave it alone. The oracle's config starts its own server on 5299 from the run worktree; check `lsof -nP -iTCP:5299 -sTCP:LISTEN` first and stop only a server you started. Headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the Playwright config already passes them. Do not edit a source file while a Playwright run is using the dev server: Vite reloads the page under the test. Chromium delivers mouse positions as whole CSS pixels, so the oracle puts the pointer on whole pixels; Safari's `gesturestart` and `gesturechange` are synthesised as plain events carrying `scale`, `clientX` and `clientY`, which is all the handler reads.

Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/<stage-id>/`); that is expected, is not a change to the tree, and both seats may do it.

## Readiness review

Baselines on `4a270fcf4`, 2026-11-28: `npm run verify` exit 0 (526 tests, 443 pass, 0 fail, 83 skipped); the oracle red for the stated reason; green against the throwaway reference. No `Depends on`: the oracle reads the view from the parameter inputs, not from card 192's hook.

Ordering: this card lands ahead of 192 to 198. Every test that wheels or zooms about a point was checked against a corrected tree (2026-11-28): `e2e/smoke.spec.ts` "progressive pointer-centred zoom" wheels at (0.78, 0.42) and asserts only that zoom rose, centre x changed and Home restores both, so it survives; "shared fractal transforms preserve the pointer coordinate" exercises `complexAtPoint` and `zoomAroundPoint` directly, which this card leaves alone; card 192's wheel test at (0.7, 0.4) asserts zoom rose, centre x changed and the inputs agree with `view()`, and its same-task wheel at (0.3, 0.6) asserts only a full render, so both survive; card 194's oracle was written for the corrected anchor; 193, 195 and 198 do not wheel; the remaining wheel calls in `e2e/` drive the logistic-Mandelbrot camera; no `src/app/*.test.cjs` calls these functions. Nothing frozen pins today's mirrored result.
