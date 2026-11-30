# Stage card 192-fractal-view-hook: The fractal viewers expose their view, a setter and a settled signal to tests

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Verifier change:** GPT-6.2 Sol to GPT-6.1 Sol on the operator's fleet decision of 30 November 2026.
- **Base branch:** dev
- **Run branch:** autometta/192-fractal-view-hook
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Path claims:** src/app/simView.ts, src/app/fractalCanvas.ts, src/app/renderer.ts, src/app/fractalHook.ts, e2e/fractal-hook-192.contract.spec.ts, e2e/fractal-hook-192.config.ts
- **Dispatch:** serial
- **Pairing rationale:** a small, mechanical seam in the page (no rendering change), so the Opus coding tier as worker. The cross-family Codex coding tier verifies: the acceptance is a frozen Playwright contract and a reading of the diff, with no look to judge.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-28; findings folded in.
- **Decided (operator, 2026-11-27):** the week's Mandelbrot work is the classic escape-time viewer ("The Mandelbrot set sim"; Julia and Burning Ship share its canvas code). The logistic-Mandelbrot deep-zoom arc is parked and stays parked. This card is the first of the arc that answers "Mandlebrot complex plane refinement. Improve resolution and zoom capability it should approach the quality of frax the ipad app": 193 (sharper detail), 194 (smooth navigation), 195 (deeper zoom) and 198 (the lit look) all depend on it.
- **Decided (orchestrator, 2026-11-27, for the operator to revisit):** the hook is not strictly read-only. Besides reading the view it carries one setter, `setView`, which goes through the page's own commit path (the one the Home button uses), because a deep view (card 195) cannot be reached through the range inputs, which hold a double and clamp to their step, and a frozen test must not depend on gesture feel that card 194 is about to change.
- **Decided (orchestrator, 2026-11-28, for the operator to revisit; each is the behaviour closest to the Home button today):** (1) `view()` is the view the page holds and commits (the values the renderer was given, the controls show and storage keeps), not the shader's float32 rounding of it. (2) `setView` does not cancel a gesture in progress: a wheel or Safari pinch commit still pending, or a drag released afterwards, lands later and wins, exactly as after a Home press; tests call `setView` only once `idle()` has resolved. (3) `setView` persists as Home does: stored values on a normal route, nothing in a saved-preset session. (4) `setView` validates every member before it changes anything: a string that is not a plain decimal, a non-finite number or a value of another type throws a `TypeError` and leaves the view untouched. (5) `full` counts every full-quality computation of the picture, whatever caused it (a new view, new parameters, a resize, a reset with the same parameters); colour-option, display-option and palette-cycling redraws are not computations and count nowhere. (6) At teardown every pending `idle()` promise resolves, so no caller hangs, and the expando is deleted.

## Surfacing concern

The arc's frozen tests need to read the view the page is showing, set a view exactly, and know when the page has finished drawing. Today none of that is exposed. Audit on `dev` at `4a270fcf4`, 2026-11-27 (headless Chromium, ANGLE Metal, 1440x900 at device pixel ratio 2, scripts in the orchestrator's scratch directory):

- The view is held as three kernel params, `centerX`, `centerY`, `zoom` (doubles), mirrored into range inputs (`[data-param-key="zoom"]` and so on). A test can read those inputs, but a range input sanitises to its step and bounds, and the deep views card 195 introduces need more digits than a double holds.
- The only settle signal is `canvas.dataset.renderQuality` (`preview` during a wheel or Safari pinch, `full` 140 ms after the last event). Nothing says whether a deferred commit is still pending, and the arc adds animated zooms (194) and progressive refinement (193), which `renderQuality` cannot describe.
- The default Mandelbrot cycles its palette (`cycleSpeed` 0.1), so the canvas never stops changing; screenshots alone cannot tell a test that the picture is final.
- The direct shader receives the centre as a float32 `vec2` (`gl.uniform2f`), so the picture is computed for a rounded centre: -0.743643887 becomes -0.7436438798904419, 0.0045 of a device pixel off at a zoom of 2500 on a 756-pixel short side (cold read 2026-11-28, reproduced with `Math.fround`). The hook therefore reports the view the page holds, not the shader's rounding.
- A ten-notch wheel burst produced 34 reduced-quality renders (1008x599 against a 2880x1712 display) and one full render; nothing counts them.

## Objective

On `#/mandelbrot`, `#/julia-set` and `#/burning-ship`, the canvas element (`.sim-view__canvas`) carries an expando `fractalView` that tests can read and drive, with no change to anything a visitor sees.

## Inputs (read these in your own context)

- `src/app/simView.ts` (the `if (fractal)` block: `previewFractalParams`, `commitFractalParams`, the HUD `home()` and `zoomBy`)
- `src/app/fractalCanvas.ts` (`attachFractalCanvasInteractions`: the preview, settle timer and commit)
- `src/app/renderer.ts` (`previewParams`, `commitParams`, `reinitGrid`, `currentParams`)
- `src/app/fractalView.ts`
- `src/app/boidsGpu.ts` (the `canvas.boidsGpu` expando, the pattern to follow)
- `e2e/fractal-hook-192.contract.spec.ts` (the frozen oracle)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

1. `src/app/fractalHook.ts` (or the same code inside `src/app/simView.ts`; the worker chooses and says which): installs `canvas.fractalView` with exactly these members:
   - `slug`: `"mandelbrot"`, `"julia-set"` or `"burning-ship"`.
   - `view()`: `{ centerX: string, centerY: string, zoom: number }`, the view the page holds for the frame now on screen: the values it last handed the renderer (during a gesture, those of the frame most recently drawn, previewed or full; once settled, the committed view, which the parameter controls and storage also hold). The centre is a plain decimal string (digits, optional point and fraction, optional exponent) that parses back to exactly the value the page holds: today a double, so `String(double)`; card 195 later holds Mandelbrot's centre at higher precision and the string then carries all of it. It is not the shader's float32 rounding of the centre: the direct shader takes `u_center` as a `vec2`, so at a zoom of 2500 it computes about -0.7436438799 for a held -0.743643887, a few thousandths of a pixel away, and the hook reports the held value.
   - `setView(next)`: `next` has optional `centerX`, `centerY` (number or decimal string) and `zoom` (number). Omitted members keep their current values. Every given member is validated first; a malformed decimal string, a non-finite number or any other type throws a `TypeError` and nothing changes. Each value is then clamped to its parameter's schema range as a gesture clamps it. The view is applied at once (no animation, now or after card 194) through the same commit path as the Home button, so the renderer, the parameter widgets, the zoom HUD and the stored values follow (stored only where Home would store: not in a saved-preset session). It does not cancel a gesture in progress (see the decisions above). Returns `view()` after applying. One `setView` is one full render and no preview render.
   - `idle()`: a promise that resolves once no gesture, deferred commit, animation or progressive refinement is pending and the frame on screen is the final full-quality frame for `view()`. A wheel event dispatched in the same task as the call counts as pending. Palette cycling never counts as pending. If the page is already settled it resolves within a frame or two. Promises still pending at teardown resolve then.
   - `renders()`: `{ full: number, preview: number }` since the page opened. `full` counts computations of the picture at full quality, whatever caused them (the opening, a new view or new parameters, a resize, a reset with the same parameters); `preview` counts reduced-quality computations during a gesture. Colour-option, display-option and palette-cycling redraws, and refinement passes of an unchanged view (card 193), count as neither. Count where the renderer computes, not by watching DOM attributes.
   The expando is present whenever one of the three sims is open, on the GPU and the CPU paths alike (canvas 2D included), and absent on every other sim (`markus-lyapunov` shares the fractal gestures but is shelved in `src/app/registry.ts`; it gets no hook if it returns). It is deleted from the canvas element when the view is torn down, so a reference kept to the old canvas no longer has it.
2. `src/app/fractalCanvas.ts` and `src/app/renderer.ts`: only the seams the hook needs (for example, the interaction module reporting whether a deferred commit is pending, and render counters). No behaviour change.
3. `src/app/simView.ts`: installs and removes the hook.
4. `e2e/fractal-hook-192.contract.spec.ts` and `e2e/fractal-hook-192.config.ts` (the frozen oracle and its config, committed with this card; do not edit the frozen block).

## Constraints

- Later cards may add members to `canvas.fractalView` but never change or remove these; write the module so adding is easy.
- Nothing a visitor sees changes: defaults, presets, palettes, gestures, HUD, thumbnails, the Burning Ship and Julia views, `markus-lyapunov` and `logistic-mandelbrot`.
- `data-render-quality`, `data-render-size`, `data-fractal-renderer` and `data-fractal-supersample` keep their meanings (`e2e/smoke.spec.ts` reads them).
- No test reads the view from the range inputs in place of `view()`; the inputs stay as they are.
- No change to `docs/INTERFACE.md` or any kernel.
- No absolute home-directory paths in committed files.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with zero failures. Planning base `4a270fcf4` plus this card's oracle, 2026-11-27: exit 0; 526 tests, 443 pass, 0 fail, 83 skipped (a baseline note, not a pinned total; the e2e oracle is not part of `npm test`).
2. Worker and verifier: `FRACTAL_HOOK=192 npx playwright test -c e2e/fractal-hook-192.config.ts` passes all 11 tests with no skips (its config starts its own Vite server on port 5292, viewport 1280x800 at device pixel ratio 1). Planning base `4a270fcf4` with the oracle as frozen on 2026-11-28: 9 fail at the hook-presence poll (`canvas.fractalView` still undefined after 30 s), the intended red; the 2 no-hook guards (Gray-Scott, logistic-Mandelbrot) pass. Without the flag all 11 skip. The oracle hides everything on the page but the canvas (a style tag, as `e2e/self-sorting-cells-174.contract.spec.ts` does) once the hook is present, so the About panel and the HUD never sit in a screenshot or under the pointer; the parameter inputs and the HUD label are still read while hidden.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/192-fractal-view-hook.md` exits 0.
4. Verifier, by reading the diff (these are what the oracle cannot see cheaply): `idle()` waits on real state (pending deferred commit, an active drag, render quality, any refinement or animation the page already has), not on a fixed delay alone; `renders()` counts at the renderer, not by watching DOM attributes, and counts resizes and same-parameter resets as `full`; `setView` uses the Home button's commit path and validates before it changes anything; during a gesture `view()` returns the parameters of the frame most recently handed to the renderer, not the settled target; pending `idle()` promises resolve at teardown; the hook is installed on the canvas-2D path too and only for the three slugs.
5. Verifier scope: apart from the `state` path the dispatch creates, `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list only the claimed files. No frozen block changes.

**Finish line (operator's fleet instruction, 30 November 2026).** Criterion 4 is judged by reading the code, diff or text for the items it names, one sentence each: the verifier builds no fixture and runs no input, viewport or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the worker's tests. These cases are the whole of criterion 4; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** e2e/fractal-hook-192.contract.spec.ts
- **Oracle command:** `FRACTAL_HOOK=192 npx playwright test -c e2e/fractal-hook-192.config.ts` (all 11 skip without the flag)
- **Assertions digest:** sha256:8d35cd0afb88bb220861498092ac1379f313c2dade2bae7226a46b7344a55f3f
- **Oracle proof:** re-frozen 2026-11-28 after the cold read (canvas isolation, member types, exact render deltas for `setView`, lower clamps, malformed input, an `idle()` called in the wheel's own task, preview count during cycling, teardown on a kept canvas reference, view read-back on Julia and Burning Ship, a printed render-count line). On `4a270fcf4` with the flag: 9 of 11 fail at the hook-presence poll and the two no-hook guards pass; without the flag all 11 skip. Positive side, run on the block as committed: the first drafter's throwaway reference (render counters in `reinitGrid`, the hook in `simView.ts`, `idle()` as three consecutive `full` readings 100 ms apart, `setView` through `commitFractalParams` with schema clamping), extended in a scratch copy with input validation and deletion of the expando at dispose, passed 11 of 11 (printed `192 renders before {"full":2,"preview":0} after the wheel {"full":3,"preview":5}`); it is not committed and is not the intended design (its `idle()` polls a DOM attribute, which criterion 4 forbids). Earlier fixes kept: the range inputs hold about 15 significant digits, so the wheel test compares them within 1e-12 relative; setView's picture change on the dark default palette is 14% of pixels, so the threshold is 5%.

## Out of scope

Any change to what the viewer shows or how it responds (cards 193, 194, 195 and 198 do that); unshelving or a hook on `markus-lyapunov`, `logistic-mandelbrot` or any other sim; deep-view precision beyond a double (card 195); `src/sims/logistic-mandelbrot`, `src/app/orbit*.ts` and the parked branch `parked/logistic-mandelbrot-zoom` (parked by the operator: do not touch); other sims' kernels, defaults, presets and thumbnails; `docs/INTERFACE.md`; the publish scripts; anything in promo-flow. Nothing in this run publishes: no `publish:site`, no deploy, no push to a public remote.

## Budget

- **Worker wall-clock:** 120 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** about 10M tokens an attempt (Opus worker median 7.3M, Sol verifier median 2.6M, cache-inclusive, from this repo's cost log); five attempts at most.

## Dispatch envelope

Return the exact commands and exits, where the hook lives and how `idle()` decides, and the render counts the oracle prints (the line that starts `192 renders`). State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Family-specific notes

Run browser checks headless by default (WebGL2 works headless on this machine through ANGLE Metal). Go headed only if a criterion cannot be met headless, and batch such checks into one launch. Start your own Vite server on the port this card names with `--strictPort`; never reuse or stop a server you did not start, and never use 5173 or 5174.

Both roles need a browser, and this card declares Requires GUI. The operator's look server on port 5174 serves the primary checkout; leave it alone. The oracle's config starts its own server on 5292 from the run worktree; check `lsof -nP -iTCP:5292 -sTCP:LISTEN` first and stop only a server you started. Headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the Playwright config already passes them. The dev server serves modules with an HMR stamp in the URL, so a second `import()` of a module by its plain path is a second instance. Do not edit a source file while a Playwright run is using the dev server: Vite reloads the page under the test.

Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/<stage-id>/`); that is expected, is not a change to the tree, and both seats may do it.

## Readiness review

Baselines on `4a270fcf4`, 2026-11-27: `npm run verify` exit 0 (526 tests, 443 pass, 0 fail, 83 skipped); the oracle red for the stated reason. Claims closure: `e2e/smoke.spec.ts` reads `data-render-quality` and `data-fractal-supersample` after a wheel (around line 334); this card leaves both alone. `markus-lyapunov` uses the same `attachFractalCanvasInteractions` but is shelved (`SHELVED_SLUGS`, its route shows "Unknown simulation"), so the oracle cannot open it; it must not gain the hook. The opening views in the oracle are the kernel schema defaults (`src/sims/*/kernel.ts`): Mandelbrot (-0.5, 0) at 1, Julia (0, 0) at 1.45 with c = -0.4 + 0.6i, Burning Ship (-1.755, -0.03) at 14.
