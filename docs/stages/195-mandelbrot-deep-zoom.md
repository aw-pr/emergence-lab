# Stage card 195-mandelbrot-deep-zoom: The Mandelbrot viewer zooms to 1e30 on the GPU by perturbation, exact against arbitrary precision

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Verifier change:** GPT-6.2 Sol to GPT-6.1 Sol on the operator's fleet decision of 30 November 2026.
- **Base branch:** dev
- **Run branch:** autometta/195-mandelbrot-deep-zoom
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Depends on:** 192-fractal-view-hook
- **Dispatch:** serial
- **Pairing rationale:** the hardest numerics of the arc (perturbation against a high-precision reference orbit, rebasing, float32 range, a new exact view representation through pan, zoom, persistence and the hook), so the frontier tier as worker: high-complexity work, which answers card-lint's frontier-tier note. The verifier is the cross-family Codex coding tier: every acceptance line is a number the oracle computes against its own BigInt reference, with no look to judge, so Astra is not needed.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-28; findings folded in.
- **Decided (operator, 2026-11-27):** the classic escape-time viewer ("The Mandelbrot set sim"), not the parked logistic-Mandelbrot arc, which stays parked. "Deeper zoom": far past today's floating-point limit without the picture breaking into blocks. The quality bar is the Frax iPad app, described here in words only; no Frax screenshot or asset is used anywhere.
- **Decided (orchestrator, 2026-11-27, for the operator to revisit):** (1) the promised depth is a zoom of 1e30, Mandelbrot only; Julia and Burning Ship keep their 1e8 ceiling and their current paths (Julia perturbation is easy and could follow; Burning Ship's folding makes it a separate problem). (2) A deep view survives a reload with its full-precision centre, because losing the place on reload at 1e30 lands on an arbitrary point. (3) The automatic iteration rule is unchanged up to a zoom of 1e8 (every view that can open today); beyond that the worker chooses a rule that reaches the escapes of the oracle's seahorse view, and reports it. (4, 2026-11-28) The escape rule is today's: the shader and the CPU kernel count an escape at exactly the iteration limit as interior, and so do `escape()` and the oracle's reference, so no existing pixel changes colour. (5) `escape()` reports from whichever path drew the frame (direct shader, deep engine, or the CPU kernel and canvas-2D paths where those still run); `point()` is the c that path actually iterated, so on today's direct shader it is the float32-rounded point. (6) Every view at a zoom of 1e3 or less stays on today's direct shader, unchanged; above that the deep engine may take over wherever the worker measures the direct shader to be irregular or inexact (it must by the point a float32 pixel would be lost), and the envelope reports the takeover zoom. (7) The canvas-2D and no-float-target paths keep the 1e8 ceiling and clamp a stored deeper view to it. (8) A stored numeric zoom is restored as stored up to 1e30 (above 1e30 it is clamped); its numeric centre is used as an exact decimal. (9) The 1e15 look-pack frame uses the oracle's seahorse centre.

## Surfacing concern

Audit on `dev` at `4a270fcf4`, 2026-11-27 (headless Chromium, ANGLE Metal, Apple M2 Max, 1440x900 at device pixel ratio 2, display 2880x1712; scripts in the orchestrator's scratch directory):

- Escape time runs in a WebGL2 fragment shader in 32-bit floats (`FRACTAL_FRAGMENT_SHADER`, `src/app/webglRenderer.ts`), the view passed as `vec2 u_center` and `float u_zoom`. `supportsDirectRendering` hands over to the CPU kernel (`src/sims/mandelbrot/kernel.ts`, doubles, on the main thread) once a pixel spans less than 1e-7, which at this display is a zoom of about 1.75e4.
- The zoom ceiling is `MAX_FRACTAL_ZOOM` = 1e8 (`src/sims/fractal/detail.ts`), well inside double range (a double holds a pixel at about 1e13), so no view today breaks into blocks: the ceiling and the handover stop it first. The price is speed and look. One full CPU render blocks the main thread for 6.4 s at a zoom of 5e5 and 19.4 s at 5e7; opening a stored view at 1e8 took 38 s; at the handover the look changes (118,570 distinct colours on the GPU at 1.5e4 against 11,198 on the CPU at 2e4, and no supersampling).
- Iteration depth is `effectiveIterationLimit` (128 + 48 log2 zoom, capped at 4096): 128 at zoom 1, 765 at 1e4, 1403 at 1e8.
- The view is three doubles in the kernel params; nothing holds more precision.

Feasibility probe (orchestrator, same machine, a throwaway WebGL2 page, not the app): one reference orbit computed in BigInt fixed point and uploaded as an RG32F texture; per pixel, float32 deltas iterated as d <- 2 Z d + d^2 + dc, with rebasing (when |Z + d| < |d|, set d to Z + d and restart the reference index at 0, which also handles a reference that escapes). Compared with a 256-bit BigInt iteration of the same cell:

| View | Grid | Limit | GPU pass | Escaped | Distinct counts | Matches |
|---|---|---|---|---|---|---|
| c = i, zoom 1e30 | 2880x1712 | 4096 | 71 ms | 100% | 46 | 16 of 16 |
| c = i, zoom 1e34 | 2880x1712 | 4096 | 47 ms | 100% | 48 | 16 of 16 |
| c = i, zoom 1e36 | 480x300 | 2000 | 15 ms | 0% | 1 | 0 of 64 (float32 underflow) |
| seahorse, zoom 1e20 | 2880x1712 | 12000 | 566 ms | 98.6% | 3719 | see below |

At the seahorse view, float32 perturbation matched 43 of 64 random cells exactly; a double-precision run of the same algorithm matched 63 of 64. Every mismatch was a point-sensitive cell: restricted to cells whose reference count does not change when the point moves a thousandth of a cell, float32 matched 37 of 37 (1e20) and 52 of 52 (1e6). Hence the oracle judges stable cells only. Float32 runs out of exponent near 1e35 at this size, so 1e30 leaves four orders of margin.

## Objective

On the WebGL2 backend, `#/mandelbrot` zooms smoothly to a magnification of 1e30 and every view down there is computed faithfully: on point-stable sample cells the escape counts agree with an arbitrary-precision reference on at least 95% of cells, with no blocks or glitch patches, and a field is flat only where the reference is flat (a view inside the set may legitimately be interior everywhere). Everything that opens today looks and behaves as it does now.

## Inputs (read these in your own context)

- `src/app/webglRenderer.ts` (`FRACTAL_FRAGMENT_SHADER`, `supportsDirectRendering`, `drawGpuFractal`, `setFractalUniforms`, `fractalIterationLimit`, and the logistic-Mandelbrot ground plane near `renderOrbit3dGroundTexture`, which must not change)
- `src/app/renderer.ts`, `src/app/simView.ts`, `src/app/fractalCanvas.ts`, `src/app/fractalView.ts`
- the `canvas.fractalView` hook card 192 added (find it from `src/app/simView.ts`), and `docs/stages/192-fractal-view-hook.md` for its contract
- `src/sims/mandelbrot/kernel.ts`, `src/sims/fractal/detail.ts`
- `src/app/persistence.ts`, `src/app/controls.ts` (how param values are stored)
- `docs/INTERFACE.md` ("Testing a pure src/app module")
- `e2e/mandelbrot-deep-zoom-195.contract.spec.ts` (the frozen oracle)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

1. A high-precision arithmetic module (for example `src/app/highPrecision.ts`: BigInt fixed point or decimal strings) for the view centre, pan and zoom-about-a-point at any depth, and the reference orbit.
2. A deep-zoom engine for Mandelbrot in the WebGL2 backend (for example `src/app/fractalDeep.ts` plus changes in `src/app/webglRenderer.ts`): a reference orbit at the view centre in high precision, uploaded as a float texture, and per-pixel float32 perturbation with a glitch strategy (rebasing as in the probe, or another the worker measures as at least as exact, and says why). It takes over from the direct shader as decision 6 says (never at a zoom of 1e3 or less), and the CPU handover stops being used for Mandelbrot on WebGL2. A long pass is split (tiles or progressive passes) so no single draw risks the GPU watchdog. Where WebGL2 float render targets are missing, Mandelbrot behaves as today (the CPU kernel, ceiling 1e8 in effect).
3. The view at full precision for Mandelbrot: wheel, drag, pinch, the HUD buttons, the keys and Home move an exact centre, so a drag at 1e30 moves the centre by its sub-double step. The kernel params and range inputs keep the nearest double for display.
4. Mandelbrot's zoom ceiling becomes 1e30 (its own constant in `src/sims/mandelbrot/kernel.ts`; `MAX_FRACTAL_ZOOM` and `src/sims/fractal/detail.ts` stay as they are, so Julia and Burning Ship keep 1e8 and the sweep records that hash `detail.ts` stay valid). The automatic iteration rule is unchanged up to 1e8 and reaches the oracle seahorse view's escapes beyond it.
5. Persistence: a Mandelbrot view deeper than a double can hold is stored with its exact centre and restored on reload. Stored values written today (plain numbers under `el:values:mandelbrot`, which every oracle of this arc seeds) still open exactly as before.
6. The hook gains `escape()` and keeps every member card 192 defined. `view()` and `setView()` carry the exact centre for Mandelbrot (a `setView` string of any length is kept to at least a millionth of a cell); `view()` stays what card 192 defines, the view the page holds, now at the precision it holds. A tiled or multi-pass deep render of one view counts as one `full` render in `renders()`, and its passes are not previews. `escape()` returns `{ width, height, maxIterations, iterations, point }` for the frame now on screen once `idle()` has resolved: `iterations` is row-major from the top-left cell, length `width * height`, each entry the first n >= 1 with |z_n| > 2 for z_0 = 0, z_(n+1) = z_n^2 + c and n < `maxIterations`, or -1 if none (an escape at exactly `maxIterations` is interior, as today); `point(x, y)` returns `{ re, im }`, the exact decimal value of the c the page iterated for that cell (decision 5), each a plain decimal string: optional minus, at least one digit before any point, optional fraction, optional lowercase `e` exponent with an optional minus (no plus sign, no leading point), which is what the oracle's parser reads. The escape test is the same one the picture uses (the shader stops at |z|^2 > 4), recorded in the same loop that colours the cell. The cells are a square grid covering the canvas (the render grid or the first sample of each pixel), oriented as the picture is: x and re grow to the right, rows run downward and im grows upward, so the top-left cell has the largest im. It is regular to 0.1% measured over half the grid; single steps may be uneven by the float32 rounding of today's shallow shader (about 10% at 1e4). The picture is coloured from this same data, not from a separate computation. It works at every Mandelbrot zoom, shallow included.
7. Unit tests for the pure arithmetic (`*.test.cjs` beside the module, listed in `tsconfig.test.json` as `docs/INTERFACE.md` describes).
8. A look pack in `state/uat/195-mandelbrot-deep-zoom/look/`: the oracle's c = i and seahorse views at 1280x800, the c = i view on the tablet emulation, and one frame at the seahorse centre at a zoom of 1e15, each as PNG, for the operator; plus one full-page frame of the seahorse view taken before hiding the page around the canvas.
9. `e2e/mandelbrot-deep-zoom-195.contract.spec.ts` and `e2e/mandelbrot-deep-zoom-195.config.ts` (the frozen oracle and its config, committed with this card; do not edit the frozen block).

## Intended path claims

src/app/highPrecision.ts, src/app/highPrecision.test.cjs, src/app/fractalDeep.ts, src/app/fractalDeep.test.cjs, src/app/webglRenderer.ts, src/app/renderer.ts, src/app/rendererBackend.ts, src/app/simView.ts, src/app/fractalHook.ts, src/app/fractalCanvas.ts, src/app/fractalView.ts, src/app/persistence.ts, src/app/controls.ts, src/sims/mandelbrot/kernel.ts, src/sims/mandelbrot/kernel.test.cjs, tsconfig.test.json, e2e/mandelbrot-deep-zoom-195.contract.spec.ts, e2e/mandelbrot-deep-zoom-195.config.ts

## Constraints

- Palette cycling keeps running at the speed set on deep views drawn by the new engine, as it does on shallow ones today: recolour from the stored escape result rather than recomputing the orbit, where the path allows. The operator names colour cycling, with the zoom, as what he likes most in this arc.
- Build on whatever the viewer has when you start: card 193 (anti-aliasing and progressive refinement), 194 (re-projected, eased navigation) and 198 (a lit colour mode) may already have landed, or may land after you. Whatever of these exists must keep working at depth; do not undo or bypass it. If they have not landed, do not build them.
- Nothing that opens today changes: defaults, presets, thumbnails, the colouring rule (palette value from the smooth count over the iteration limit), the shallow iteration limits, Julia, Burning Ship and their 1e8 ceiling, every other sim.
- The logistic-Mandelbrot orbit3d ground plane is drawn by the fractal program (kind 0, escape mask); its output must not change. Keep its program and uniforms as they are, or give the deep path its own program.
- The `canvas.fractalView` members card 192 defined keep their meaning; you only add. `idle()` waits for the deep pipeline too.
- `e2e/smoke.spec.ts` reads `data-fractal-renderer` (`gpu-fragment` at the opening view) and `data-fractal-supersample`; keep those meanings at the opening view. A deep view may name its own renderer value.
- No change to `docs/INTERFACE.md` or the `SimKernel` shape.
- No absolute home-directory paths in committed files.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with zero failures. Planning base `4a270fcf4` plus this card's oracle, 2026-11-27: exit 0; 526 tests, 443 pass, 0 fail, 83 skipped (a baseline note, not a pinned total).
2. Worker and verifier: `DEEP_ZOOM=195 npx playwright test -c e2e/mandelbrot-deep-zoom-195.config.ts` passes all 6 tests with no skips (its config starts its own Vite server on port 5295, viewport 1280x800 at device pixel ratio 1; one test makes a tablet context, 1180x820 at ratio 2 with a coarse pointer). Planning base: on `4a270fcf4`, alone or with the first drafter's throwaway 192 hook applied in a scratch copy, all 6 fail at the first poll in `open()`: `canvas.fractalView.escape` is not a function (the poll reads `typeof ... escape` as "undefined" for 30 s; with the stand-in hook: 6 failed, 0 passed). Past the poll, the base would also fail the first assertion of the range test: card 192's reference run clamps `setView({ zoom: 1e12 })` to 1e8, the base's Mandelbrot ceiling. That is the intended red; what the base does at depth is in the Surfacing concern (no view past 1e8, the CPU handover beyond about 1.75e4). The oracle hides everything on the page but the canvas (a style tag, as `e2e/self-sorting-cells-174.contract.spec.ts` does) before its drag. The oracle holds: at c = i and zoom 1e30, and at the 33-digit seahorse centre and zoom 1e20, the page's own escape data agrees with a 256-bit BigInt iteration on at least 95% of the sampled cells whose count is stable under a thousandth-of-a-cell shift (at least 20 such cells of 40), the grid is the view on screen (spacing measured over half the grid, square to 0.1%, short side spanning 3 / zoom within 2%, re rightward and im upward, centre cell within one cell of the centre), and the field has structure (c = i: at least half escape, at least 20 distinct counts; seahorse: at least half escape, at least 500 distinct counts); a held 100-pixel downward drag at 1e30 moves the centre up by 3e2 / (756 x 1e30) within 2% and a reload keeps the exact centre; shallow views keep the limits 128, 446, 765 and 1403 and are faithful at a zoom of 100; Mandelbrot's ceiling is exactly 1e30 and Julia's and Burning Ship's stay 1e8; the tablet emulation is exact at c = i and 1e30.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/195-mandelbrot-deep-zoom.md` exits 0.
4. Verifier, by reading the diff (what the oracle cannot see cheaply): `escape()` reads back the data the frame is coloured from (no second computation) and its counts agree with the pixels; wheel, pinch, HUD, keys and Home move the exact centre at depth (the oracle drives only a drag); numeric centres stored today reopen unchanged; a tiled render counts as one `full`; the takeover from the direct shader is seamless (no jump in the picture across it) and never below 1e3; the canvas-2D and no-float-target paths behave as decision 7 says; palette cycling runs at its set speed on deep views and recolours without recomputing the reference orbit or the per-pixel iteration where the path allows (judge from the code and from a cycling deep view in the look pack); the deep path is GPU-resident perturbation with a stated glitch strategy; the logistic-Mandelbrot ground plane's program and uniforms are unchanged; `src/sims/fractal/detail.ts` is unchanged; the CPU kernel is no longer reached for Mandelbrot on WebGL2 with float targets.
5. Verifier: the look pack in `state/uat/195-mandelbrot-deep-zoom/look/` exists with the five frames named in deliverable 8; open them and confirm none is blank, blocky or a single flat colour (one sentence each). Its colours are today's rule, so deep views may read dark; that is not a failure here.
6. Verifier: the dispatch envelope reports the time to a settled frame for the c = i and seahorse views at 1280x800, as measurements, not pass or fail lines.
7. Verifier scope: apart from the `state` path the dispatch creates, `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list only the intended path claims. No frozen block changes.

**Finish line (operator's fleet instruction, 30 November 2026).** Criterion 4 is judged by reading the code, diff or text for the items it names, one sentence each: the verifier builds no fixture and runs no input, viewport or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the worker's tests. Criterion 5 is the five frames named in deliverable 8. These cases are the whole of criteria 4 and 5; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** e2e/mandelbrot-deep-zoom-195.contract.spec.ts
- **Oracle command:** `DEEP_ZOOM=195 npx playwright test -c e2e/mandelbrot-deep-zoom-195.config.ts` (all 6 skip without the flag)
- **Assertions digest:** sha256:2303b0c0b275aded6e09bc1567b94411a3baaa259f946a8250b11182c3aad033
- **Oracle proof:** re-frozen 2026-11-28 after the cold read (today's escape rule at the limit, half-grid spacing, orientation, drag direction, a strict parser, shallow exactness at a zoom of 100, printed counts). Red on base, on the block as committed: with the throwaway 192 hook all 6 fail at the `escape()` poll; on `4a270fcf4` alone the previous block failed 6 of 6 at the same poll, unchanged in this block (not re-run on the plain base); without the flag all 6 skip. Positive side: assertions reviewed, not re-run against a reference, because a reference would be the deep engine, the worker's job. Validated on the block as committed, 2026-11-28: the frozen helpers (the parser takes integers, negatives and negative exponents exactly and rejects a plus sign or a space; c = i + 5e-31 escapes at 83, c = 1 at 3, c = -0.5 never; an escape at exactly the limit reads -1); the point-stable counts at every oracle view (40, 28, 40 on the tablet, floor 20); and the oracle's own judge and `expectFaithful`, extracted and fed emulated reports: today's float32 shader at a zoom of 100 passes on both grids with every stable cell exact, fails at 1e4 (85%), and a float32-delta report of c = i at 1e30 passes every grid check on both grids. The GPU may round differently from the emulation (no fused multiply-add was modelled). Perturbation feasibility at 1e30 and 1e20 comes from the first drafter's GPU probe (Surfacing concern), not re-run.

## Superseded frozen assertions (read, do not edit, do not run as acceptance)

- `e2e/fractal-hook-192.contract.spec.ts`, test "setView clamps to the schema and keeps omitted members": it expects `setView({ centerX: 5, centerY: 0, zoom: 1e12 })` to clamp the zoom to 1e8, Mandelbrot's ceiling on its base. This card raises that ceiling to 1e30, so the test reads red under its own flag (`FRACTAL_HOOK=192`) once this lands. By rule it is not this card's acceptance and nobody runs it as such; do not edit it.

## Out of scope

Julia and Burning Ship deep zoom; zooms beyond 1e30 (extended-exponent deltas); series approximation or other speed-ups beyond what 1e30 needs; the canvas-2D and no-float-target paths beyond keeping today's behaviour; colouring changes (card 198); anti-aliasing and progressive refinement (card 193); gesture feel (card 194); `src/sims/logistic-mandelbrot`, `src/app/orbit*.ts` and the parked branch `parked/logistic-mandelbrot-zoom` (parked by the operator: do not touch); other sims' kernels, defaults, presets and thumbnails (`public/thumbnails/` unchanged); `docs/INTERFACE.md`; the publish scripts; anything in promo-flow. Nothing in this run publishes: no `publish:site`, no deploy, no push to a public remote. A real iPad is not available to either seat: the tablet tier is checked by emulation, and the operator's own iPad look follows the run.

## Budget

- **Worker wall-clock:** 150 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** about 16M tokens an attempt (a Fable worker and a Codex verifier, from this repo's cost log: Opus worker median 7.3M, largest 14.1M; Sol verifier median 2.6M); five attempts at most.

## Risks

- **Point-sensitive cells.** Float32 deltas disagree with the exact count on cells whose count changes within a thousandth of a cell (a third of the seahorse samples). The oracle ignores those, so a correct float32 engine passes; a glitch patch or a block still shows up as mismatches on stable cells.
- **Watchdog and wall-clock.** The seahorse view needs about ten thousand iterations a cell: 0.57 s for one 2880x1712 pass on the probe machine, more with anti-aliasing. Split passes; report times in the envelope.
- **ANGLE Metal arithmetic.** Fast-math reassociation can change float32 results; the probe ran through the same ANGLE path and matched, but check with the oracle, not by assumption.
- **The view representation touches every gesture path.** Keep the double params for display and derive them from the exact centre, not the other way round.

## Dispatch envelope

Return the exact commands and exits, the glitch strategy and why, the deep iteration rule, the oracle's stable and exact counts per view (it prints them, each line starting `195`), the takeover zoom of decision 6, the time to a settled frame for each oracle view, and the look-pack paths. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Family-specific notes

Run browser checks headless by default (WebGL2 works headless on this machine through ANGLE Metal). Go headed only if a criterion cannot be met headless, and batch such checks into one launch. Start your own Vite server on the port this card names with `--strictPort`; never reuse or stop a server you did not start, and never use 5173 or 5174.

Both roles need a browser, and this card declares Requires GUI. The operator's look server on port 5174 serves the primary checkout; leave it alone. The oracle's config starts its own server on 5295 from the run worktree; check `lsof -nP -iTCP:5295 -sTCP:LISTEN` first and stop only a server you started. Headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the Playwright config already passes them. The dev server serves modules with an HMR stamp in the URL, so a second `import()` of a module by its plain path is a second instance. Do not edit a source file while a Playwright run is using the dev server: Vite reloads the page under the test. The oracle hides everything but `.sim-view__canvas` with a style tag before its drag, so the About panel cannot take the pointer; the look pack keeps one full-page frame taken before that.

Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/<stage-id>/`); that is expected, is not a change to the tree, and both seats may do it.

## Readiness review

Baselines on `4a270fcf4`, 2026-11-27: `npm run verify` exit 0 (526 tests, 443 pass, 0 fail, 83 skipped); the oracle red for the stated reason. Depends on 192 because the oracle reads and sets the view through `canvas.fractalView`. Ordering with the other cards of the arc (193, 194, 195 and 198 may land in any order after 192): if card 193 has landed, `escape()` describes the first pass or the render grid, which 193 keeps regular, and `idle()` also waits for refinement at depth; if card 194 has landed, a drag still moves the centre by exactly the dragged distance with no momentum, so the drag test holds; card 198's Lit mode is not exercised and Flat stays the default. The colouring rule this card keeps is whatever the viewer has when it starts. No `Depends on` beyond 192 is needed. Claims closure: `MAX_FRACTAL_ZOOM` is imported by the Julia, Burning Ship and Markus-Lyapunov kernels, so Mandelbrot gets its own ceiling; `src/sims/julia-set/kernel.test.cjs` pins Julia's zoom max at 1e8; `e2e/sweep.spec.ts` hashes `src/sims/fractal/detail.ts` into sweep records, so that file stays untouched; `e2e/smoke.spec.ts` expects `gpu-fragment` at the opening view. Sample positions and the BigInt reference were checked against the views in the scratch probe: on a 1280x756 grid the 40 sample cells include 40 stable at c = i, 28 at the seahorse and 40 at c = i on the tablet's 2360x1640, against the oracle's floor of 20 (re-counted 2026-11-28 with the escape-at-the-limit rule). Today's direct shader at shallow views, emulated in float32 at the points it iterates (2026-11-28, Node, no fused multiply-add) and run through the oracle's own judge and `expectFaithful`: at a zoom of 10 and of 100 every stable cell is exact on both the 1280x756 and the 1920x1134 grids (100: 39 of 39 and 36 of 36) and every grid check passes; at 300 the 1920x1134 grid already falls to 36 of 38, at 1e3 to 36 of 37, and at 1e4 to 29 of 34 (85%) with single steps uneven by 10 to 13%. So the shallow exactness check sits at 100, decision 6 keeps every view up to 1e3 on today's shader (so cards 193 and 194, whose views are 96 to 2000, keep their pictures up to 1e3), and the deep engine may own more from there if the worker measures the same on the GPU. The same judge on an emulated float32-delta report of c = i at 1e30 (reference plus rounded deltas, counts from the reference) passes every grid check on both grids, so the half-grid spacing, orientation and square-cell checks admit a faithful report.
