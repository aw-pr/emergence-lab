# Stage card 198-fractal-lit-colouring: The fractal viewers offer a Lit colour mode, a height-shaded, glossy, textured surface beside Flat

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** GPT-6.2 Astra <gpt-6-2-astra@local>
- **Verifier:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Base branch:** dev
- **Run branch:** autometta/198-fractal-lit-colouring
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 2
- **Depends on:** 192-fractal-view-hook
- **Dispatch:** serial
- **Pairing rationale:** Astra implements relief shading. Fable judges light direction, highlights, texture and the flat control.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-28; findings folded in. Claude Fable 5.2 reviewed the revised seats and evidence on 30 November 2026.
- **Decided (operator, 2026-11-27):** "Frax's lit look": height-shaded, glossy, textured colouring in the style of the Frax iPad app, rather than flat palette bands, in the classic escape-time viewer ("The Mandelbrot set sim"; Julia and Burning Ship share its canvas code), as part of "Mandlebrot complex plane refinement. Improve resolution and zoom capability it should approach the quality of frax the ipad app". Frax is described here in words only; no Frax screenshot or asset is used anywhere. iPad matters to him.
- **Decided (orchestrator, 2026-11-27, for the operator to revisit):** (1) Lit is a selectable mode and Flat stays the default on all three sims, so nothing that opens today changes (thumbnails, presets, and the frames cards 193 and 194 measure all rest on Flat). (2) Mandelbrot, Julia and Burning Ship all gain it; they share one shader. (3) The controls and their defaults are fixed by the oracle: Shading (Flat or Lit, default Flat), Light angle (degrees, 0 to 360 in steps of 1, default 135, the light from the upper left), Relief (0 to 2 in steps of 0.05, default 1), Gloss (0 to 1 in steps of 0.05, default 0.5), Texture (0 to 1 in steps of 0.05, default 0.3). (4) Lit adds light of its own: the default palettes are dark (Flat Mandelbrot at the oracle's busy view has mean luminance 0.06, Burning Ship 0.028), so palette colour multiplied by a light term alone would read as a darker Flat. The lit surface is brighter than Flat: in the oracle's crop its mean luminance is at least 0.1. (5) Shading is a per-sim display preference stored with the render options and follows them exactly: in a saved-preset session the render options come from the snapshot and nothing is written to storage, so shading opens at its defaults there and a change is not stored; "Reset to defaults" clears the stored render options outside a preset session and returns shading to its defaults in either case (`resetToDefaults` and `persistRenderOptions` in `src/app/controls.ts`). A saved preset neither captures nor restores shading (the saved-preset schema is unchanged). (7, 2026-11-28) Texture stays attached to the picture: during a gesture it moves and scales with the picture, and between settled views its scale may be re-chosen so its features stay about three device pixels or more across at any zoom; it never swims during a pan or crawls while the palette cycles. (6) Where a fractal is drawn without the WebGL2 fractal shader (the canvas-2D backend, or the CPU kernel that today draws Mandelbrot beyond a zoom of about 1.75e4 at 2880 pixels), Lit falls back to Flat and the controls stay.

## Surfacing concern

Audit on `dev` at `4a270fcf4`, 2026-11-27 and 2026-11-28 (headless Chromium, ANGLE Metal, Apple M2 Max, 1280x800 at device pixel ratio 1 unless stated; scripts in the orchestrator's scratch directory):

- Colouring today is flat: the escape shader maps the smooth iteration count over the iteration limit through the palette (Mandelbrot and Julia `inferno`, gamma 0.68; Burning Ship `ice`, gamma 0.7), with palette cycling as a uniform phase. There is no height, normal, light or texture anywhere, and the Colour section offers only Gamma, Contrast, Palette steps, Invert, cycling and Bloom.
- The oracle's crop (CSS x 140 to 880, y 100 to 690 of the canvas) in Flat: Mandelbrot at the busy view (-0.745, 0.113, zoom 300) has 64,161 distinct colours, mean luminance 0.0596, standard deviation 0.139, 99th percentile 0.678; Julia's opening view 0.239, 0.231, 0.972; Burning Ship's 0.028, 0.0277, 0.098. Flat frames are deterministic: two loads of the busy view differ in no pixel.
- Palette cycling at `cycleSpeed` 0.3 changes 93% (Mandelbrot), 99% (Julia) and 95% (Burning Ship) of the crop's pixels by more than 0.02 in luminance within 1.5 s.
- No control in the page carries a `data-colour-key` attribute today; the Colour section's range rows are built by `buildColourRangeControl` in `src/app/controls.ts`.
- `ColourMapOptions` is pinned by two existing checks: the frozen `src/app/sandpilePalettes.contract.test.cjs` deep-equals every sim's default colour options, and `src/app/savedPresets.ts` rejects a snapshot whose colour options carry any key beyond today's seven. New fields there would break both, so shading lives in its own options object.

Feasibility (orchestrator, 2026-11-28; a CPU stand-in, not the app): the real Flat crops above, shaded with one plain design (height = log of the smooth count from the CPU kernels, normals from its gradient times 6 x relief, a light at 45 degrees elevation, colour = palette x (0.3 + 0.7 diffuse) + 0.22 diffuse of white light, Blinn-Phong highlight to the 40th power x gloss, and a value-noise texture five pixels across darkening by up to 0.35 x texture), measured with the oracle's own metric functions: Mandelbrot busy view, Lit against Flat changes 79% of pixels by more than 0.05, standard deviation 0.124, mean 0.175, 75,933 distinct colours; light 135 against 315 changes 32%; gloss 1 against 0 raises the 99th percentile by 0.092; relief 1 against 0 changes 22%; texture 1 against 0 changes 56% by more than 0.02. Julia: 84% changed, deviation 0.21. Burning Ship: 85% changed, deviation 0.079. The same design without the white-light term leaves the mean below Flat's, which is why decision (4) exists. These stand-in numbers are indicative: the CPU field and the screenshot agree well on Burning Ship but less clearly on the other two (the GPU picture's plane y grows upward, the CPU kernel's downward), and the stand-in was run both ways, every threshold clearing in both (Mandelbrot changed 79% and 82%, deviation 0.124 and 0.115, mean 0.175 and 0.174; Burning Ship deviation 0.079 and 0.075).

## Objective

Each of the three fractal viewers has a Shading control in its Colour section. Flat is today's picture, unchanged. Lit turns the escape picture into a lit relief surface: the smooth iteration count (or a distance estimate) becomes a height field, lit from the Light angle with ambient, diffuse and its own white light, glossed with specular highlights, marked with a fine surface texture, and coloured from the palette, which still cycles. Relief, Gloss and Texture each visibly act on the frame, the settings survive a reload, and nothing that opens today changes.

## Visual goal

Reference: the same views in Flat on the base, captured by the worker before changing anything. The target is described in words; no Frax image is used.

- Target: at the busy seahorse view the filaments and spirals read as raised, rounded ridges of coloured enamel lit from the upper left, bright on the lit flanks, falling into soft shade on the far side, with small glossy highlights along the crests and a fine, even grain over the surface. Colour still comes from the palette and still cycles. The set's interior stays its Flat colour. At Relief 0 the surface lies flat; at Gloss 0 it is matte; at Texture 0 it is smooth. Turning the Light angle swings the shading round the ridges.
- Failure: a uniform tint or wash over the Flat picture (no relief); sparkle or speckle in the highlights (normals taken from a noisy height); terraces or contour steps (height from the integer count); a seam where the palette wraps or at the interior edge; halos around the interior; highlights blown to white over large areas; a lighting direction that does not follow the Light angle; texture that swims, crawls or flickers when the palette cycles or the view pans, or that shows as a screen-door pattern; a Lit frame darker and muddier than Flat. Numbers passing while a frame shows one of these is a FAIL.

## Inputs (read these in your own context)

- `src/app/webglRenderer.ts` (`FRACTAL_FRAGMENT_SHADER`, `drawGpuFractal`, `setFractalUniforms`, `updateFractalPalette`, and the logistic-Mandelbrot ground plane near `renderOrbit3dGroundTexture`, which also uses the fractal program and must not change)
- `src/app/controls.ts` (`buildColourDashboard`, `buildColourRangeControl`, `buildFractalPaletteCycleExtras`, `setColourOptions`, render-option persistence)
- `src/app/persistence.ts` (`RenderOptionsStore`, `loadRenderOptions`, `saveRenderOptions`)
- `src/app/colormap.ts` (`ColourMapOptions`, `defaultColourOptionsFor`: read, do not extend), `src/app/savedPresets.ts` (the snapshot validator: read, do not change), and `src/app/simView.ts` (`restoreRenderOptions` and `restoreDisplayOptions`: where render options are read, and how a preset session bypasses them)
- `src/app/renderer.ts`, `src/app/rendererBackend.ts` (how colour and display options reach the backend)
- the `canvas.fractalView` hook card 192 added (find it from `src/app/simView.ts`) and `docs/stages/192-fractal-view-hook.md`
- `docs/INTERFACE.md` ("Testing a pure src/app module"), if you add a unit test
- `e2e/fractal-lit-198.contract.spec.ts` (the frozen oracle)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

1. A shading options module (for example `src/app/fractalShading.ts`): the type `{ shading: "flat" | "lit", lightAngle, relief, gloss, texture }`, its defaults (Flat, 135, 1, 0.5, 0.3), and sanitising of stored values. Not a kernel parameter and not a field of `ColourMapOptions`.
2. Lit in the fractal shader (`src/app/webglRenderer.ts`, or its own program if that keeps the ground plane untouched): height field, normals, light, gloss and texture as the Objective says, on the WebGL2 path for all three fractals. Palette cycling recolours as today. Flat output is bit-for-bit what the viewer draws when you start. Texture features are at least three device pixels across at every zoom and stay attached to the picture as decision 7 says, so anti-aliased refinement (card 193) cannot average them away. If card 195 has landed and `src/app/fractalDeep.ts` colours deep Mandelbrot views, Lit applies there too.
3. Controls (`src/app/controls.ts`), in the Colour section of the three fractals only, each element carrying `data-colour-key` on the form element itself: a `<select data-colour-key="fractalShading">` with options `flat` (label Flat) and `lit` (label Lit); `<input type="range">` elements `lightAngle` (0 to 360, step 1), `relief` (0 to 2, step 0.05), `gloss` (0 to 1, step 0.05) and `texture` (0 to 1, step 0.05), so that their values read `"135"`, `"1"`, `"0.5"` and `"0.3"` at the defaults. All five are present and enabled whenever one of the three sims is open (they may be styled as secondary while Flat is chosen); an `input` or `change` event applies the value at once. No other sim gains any of them.
4. Persistence (`src/app/persistence.ts`): the five values are stored per slug in the render options (`el:render:<slug>`) and restored on reload; unknown or out-of-range stored values fall back to the defaults.
5. `src/app/renderer.ts` and `src/app/rendererBackend.ts`: only the seams that carry the options to the backend. A change of shading options recolours without recomputing the escape result where the backend already caches it, and in any case counts as no `full` or `preview` render in `fractalView.renders()`; `fractalView.idle()` waits until the recoloured frame is on screen.
6. Unit tests for the options module if you add one (`src/app/fractalShading.test.cjs`, with the module listed in `tsconfig.test.json` as `docs/INTERFACE.md` describes).
7. A look pack in `state/uat/198-fractal-lit-colouring/look/`, PNG each, at 1280x800 unless stated: one full-page frame of the busy view in Lit taken before hiding the page around the canvas; then canvas-only frames, each Lit view beside a Flat frame of the same view from the same build: the busy view in Flat and in Lit at the defaults, Lit at Light angle 315, Lit at Gloss 0 and at Gloss 1, Lit at Texture 0 and at Texture 1, the Spiral hub view (-0.761574, -0.0847596, zoom 96), Julia's and Burning Ship's opening views and the busy view on the tablet emulation (1180x820, ratio 2, coarse pointer), each in Flat and in Lit; and three Lit frames of the busy view 0.5 s apart while the palette cycles at 0.3, so texture crawl can be judged from stills. Name each by view and setting.
8. `e2e/fractal-lit-198.contract.spec.ts` and `e2e/fractal-lit-198.config.ts` (the frozen oracle and its config, committed with this card; do not edit the frozen block).

## Intended path claims

src/app/fractalShading.ts, src/app/fractalShading.test.cjs, tsconfig.test.json, src/app/webglRenderer.ts, src/app/controls.ts, src/app/persistence.ts, src/app/renderer.ts, src/app/rendererBackend.ts, src/app/simView.ts, src/app/fractalHook.ts, src/app/styles.css, e2e/fractal-lit-198.contract.spec.ts, e2e/fractal-lit-198.config.ts, src/app/fractalDeep.ts

`src/app/fractalDeep.ts` is claimed only if it exists (card 195 creates it); do not create it.

## Constraints

- Build on whatever the viewer has when you start: card 193 (anti-aliasing and progressive refinement), 194 (re-projected, eased navigation) and 195 (deep zoom by perturbation, Mandelbrot) may have landed already or may land after you. Lit must work on every path that exists (refined frames, re-projected frames during a gesture, a deep Mandelbrot view) and must not undo them; it shades the same escape data those paths produce. If they have not landed, do not build them.
- Nothing that opens today changes: Flat is the default and draws exactly what the viewer drew before this card; defaults, presets, palettes, views, gestures, thumbnails (`public/thumbnails/` unchanged) and every other sim stay as they are.
- `ColourMapOptions`, `defaultColourOptionsFor`, `src/app/savedPresets.ts` and the frozen `src/app/sandpilePalettes.contract.test.cjs` and its fixtures are untouched.
- The logistic-Mandelbrot orbit3d ground plane, drawn by the fractal program (kind 0, escape mask), keeps its output: keep its program and uniforms as they are, or give Lit its own program.
- No change to `docs/INTERFACE.md`, the `SimKernel` shape, any kernel or the param-groups snapshot (`docs/audits/2026-09-12-param-groups-before.json`).
- No absolute home-directory paths in committed files.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with zero failures. Planning base `4a270fcf4` plus this card's oracle, 2026-11-27: exit 0; 526 tests, 443 pass, 0 fail, 83 skipped (a baseline note, not a pinned total).
2. Worker and verifier: `FRACTAL_LIT=198 npx playwright test -c e2e/fractal-lit-198.config.ts` passes all 7 tests with no skips (its config starts its own Vite server on port 5298, viewport 1280x800 at device pixel ratio 1; the tablet test makes its own context, 1180x820 at ratio 2 with a coarse pointer). Planning base: on `4a270fcf4` alone the 6 fractal tests fail at the hook-presence poll in `open()` (no `canvas.fractalView` before card 192) and the guard passes (6 failed, 1 passed). On `4a270fcf4` with the first drafter's throwaway 192 hook applied in a scratch copy (the state this card starts from), the 6 fractal tests fail at the intended point, the first Shading control: `[data-colour-key="fractalShading"]` (or `lightAngle`) is not found; the "no shading controls on other sims" guard passes. The oracle hides everything on the page but the canvas before it reads pixels, and drives the controls through their `data-colour-key` elements while hidden. It holds, in the crop: Flat is the default with the five default values, Lit differs from Flat in at least 20% of pixels by more than 0.05, has a luminance deviation of at least 0.05, a mean of at least 0.1 and at least 5000 distinct colours, and switching back to Flat restores the Flat frame (at most 1% of pixels off by more than 0.02); Light angle 315 against 135 changes at least 10% of pixels by more than 0.05; Gloss 1 against 0 raises the 99th-percentile luminance by at least 0.02; Relief 1 against 0 changes at least 5% by more than 0.05; Texture 1 against 0 changes at least 1% by more than 0.02; Lit and a Light angle of 45 survive a reload, and the lit frame still cycles (at least 5% of pixels by more than 0.02 in 1.5 s at `cycleSpeed` 0.3); Julia, Burning Ship and the tablet tier each show Lit differing from Flat in 20% of pixels with deviation at least 0.05; Gray-Scott and logistic-Mandelbrot have no Shading control. It also checks the five controls' element types, ranges, steps and enabled state, and that the stored render options contain Lit before the reload.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/198-fractal-lit-colouring.md` exits 0.
4. Verifier, look pack: open every PNG in `state/uat/198-fractal-lit-colouring/look/` and judge the Lit frames against the Visual goal, beside the Flat frames: one sentence each. A named failure look in any frame is a FAIL even when the numbers pass.
5. Verifier, by reading the diff (what the oracle cannot see cheaply): Flat's shader path is unchanged; in Lit the palette cycles at the speed set, recolouring the shaded surface from the cached escape result rather than recomputing it where the path allows; a shading change recolours without a `full` render and `idle()` waits for the recoloured frame; invalid stored values fall back to defaults; shading is stored per slug and behaves in preset sessions and on Reset as decision 5 says; the interior keeps its Flat colour; Lit falls back to Flat on the canvas-2D and CPU paths and, if cards 193, 194 or 195 have landed, works on refined, re-projected and deep frames; the ground plane's program and uniforms are unchanged; `ColourMapOptions`, `src/app/savedPresets.ts` and the param-groups snapshot are unchanged; the shading values persist under the render options; texture is attached to the picture, not to the screen or to time.
6. Verifier: the dispatch envelope reports, as measurements and not pass or fail lines, the frame interval in Lit and in Flat at 1280x800 while the palette cycles.
7. Verifier scope: apart from the `state` path the dispatch creates, `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list only the intended path claims. No frozen block changes.

**Finish line (operator's fleet instruction, 30 November 2026).** Criterion 4 is judged on the PNGs in `state/uat/198-fractal-lit-colouring/look/`: the verifier captures no view or viewport of its own. Criterion 5 is judged by reading the code, diff or text for the items it names, one sentence each: the verifier builds no fixture and runs no input, viewport or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the worker's tests. These cases are the whole of criteria 4 and 5; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** e2e/fractal-lit-198.contract.spec.ts
- **Oracle command:** `FRACTAL_LIT=198 npx playwright test -c e2e/fractal-lit-198.config.ts` (all 7 skip without the flag)
- **Assertions digest:** sha256:d5f881d0dad10158591ebd4c5f80bf7ecf252ad55bc784d15077e52c5f8520be
- **Oracle proof:** re-frozen 2026-11-28 after the cold read (control types, ranges, steps and enabled state; Lit seen in the stored render options). Red on base, on the block as committed: with the throwaway 192 hook 6 of 7 fail at the first `data-colour-key` control (not found) and the guard passes; on `4a270fcf4` alone the previous block failed 6 of 7 at the hook-presence poll, unchanged in this block (not re-run on the plain base); without the flag all 7 skip. Positive side: assertions reviewed, not re-run against a reference, because a reference would be the lit shader, the worker's job. What was validated, 2026-11-28: the oracle's metric functions applied to a CPU lit stand-in over the base's real Flat crops (Surfacing concern) clear every Lit threshold with margin, in both vertical orientations of the stand-in (Burning Ship deviation is the tightest, 0.075 to 0.079 against 0.05); Flat statistics, cycling (93% or more of pixels per 1.5 s at 0.3) and frame determinism (0 pixels differ across loads) on the base. The stand-in is indicative, not a reference; the texture floor is a design floor, not a measurement.

## Out of scope

Making Lit the default; a lighting model beyond one directional light (no shadows cast across the picture, no environment maps); distance-estimate rendering as a separate mode; Lit on the canvas-2D or CPU paths; colour options of any other sim; saved-preset capture of shading; anti-aliasing and refinement (card 193); gesture feel (card 194); deeper zoom (card 195); `src/sims/logistic-mandelbrot`, `src/app/orbit*.ts` and the parked branch `parked/logistic-mandelbrot-zoom` (parked by the operator: do not touch); other sims' kernels, defaults, presets and thumbnails; `docs/INTERFACE.md`; the publish scripts; anything in promo-flow. Nothing in this run publishes: no `publish:site`, no deploy, no push to a public remote. A real iPad is not available to either seat: the tablet tier is checked by emulation, and the operator's own iPad look follows the run.

## Budget

- **Worker wall-clock:** 120 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** 10.2M per attempt. One attempt is estimated at 4.9M worker and 5.3M verifier tokens including cached reads, using the 30 November run estimate.

## Risks

- **A dark palette under a light.** Multiplying today's dark palettes by a light term darkens them; the oracle's mean and deviation floors fail such a design (decision 4). Add light of the surface's own.
- **Noisy normals.** A height taken from the raw integer count, or differentiated at one-pixel spacing in a speckled region, sparkles. Use the smooth count (or a distance estimate) and a gradient scaled to the pixel footprint.
- **Refinement averaging.** If card 193 has landed, every pixel is the mean of many jittered samples; per-sample random texture averages to nothing and a sub-pixel texture vanishes. Texture features of three device pixels or more, attached to the picture, survive.

## Dispatch envelope

Return the exact commands and exits, the shading model (height source, normal scale, light and gloss terms, how texture is generated and attached), where the options live and how they persist, the measurements of criterion 6, and the look-pack paths. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Family-specific notes

Run browser checks headless by default (WebGL2 works headless on this machine through ANGLE Metal). Go headed only if a criterion cannot be met headless, and batch such checks into one launch. Start your own Vite server on the port this card names with `--strictPort`; never reuse or stop a server you did not start, and never use 5173 or 5174.

Both roles need a browser, and this card declares Requires GUI. The operator's look server on port 5174 serves the primary checkout; leave it alone. The oracle's config starts its own server on 5298 from the run worktree; check `lsof -nP -iTCP:5298 -sTCP:LISTEN` first and stop only a server you started. Headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the Playwright config already passes them. The dev server serves modules with an HMR stamp in the URL, so a second `import()` of a module by its plain path is a second instance. Do not edit a source file while a Playwright run is using the dev server: Vite reloads the page under the test. The oracle hides everything but `.sim-view__canvas` with a style tag (as `e2e/self-sorting-cells-174.contract.spec.ts` does) before any pixel read, so the About panel, the HUD and any chart stay out of its crop; the look pack keeps one full-page frame taken before that.

Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/<stage-id>/`); that is expected, is not a change to the tree, and both seats may do it.

## Readiness review

Baselines on `4a270fcf4`, 2026-11-27: `npm run verify` exit 0 (526 tests, 443 pass, 0 fail, 83 skipped). Depends on 192 because the oracle waits on `fractalView.idle()` after every control change; without a settled signal a colour test would have to guess with time. Thresholds: Flat statistics, cycling share and determinism measured on the base (Surfacing concern); Lit thresholds sit under the CPU stand-in's readings with margins of at least 1.5 times (deviation on Burning Ship, 0.075 to 0.079 against 0.05) and up to 50 times (texture); the texture floor is a design floor (any visible texture clears it), not a measurement. Claims closure: `src/app/sandpilePalettes.contract.test.cjs` deep-equals every sim's `defaultColourOptionsFor` and `src/app/savedPresets.ts` lists the seven allowed colour keys, so the options stay out of `ColourMapOptions`; `src/app/paramGroups.test.cjs` snapshots kernel schemas, so the options are not kernel parameters; the ground plane in `src/app/webglRenderer.ts` shares the fractal program.

Ordering with the other cards of the arc (193, 194, 195 and 198 may land in any order after 192): Flat stays the default and is unchanged, so card 193's truth fixture and card 194's strip and pinch measurements, all made in Flat, keep their meaning whichever lands first. This card's oracle compares frames only within one run of its own, so a refined (193) or re-projecting (194) viewer changes no baseline it relies on; the one interaction, refinement averaging texture away, is closed by deliverable 2's three-pixel, picture-attached texture. Card 195's deep views are not exercised here.

## Recovery log

- **Attempt 1:** dispatched 2026-12-01T13:24Z on base `b1dfb9479`. Worker pass; verifier FAIL (Claude Fable 5.2, 13:53Z) on criterion 4 only, every other criterion PASS. Named failure look present: sparkle in the highlights from normals taken from a noisy height. Preserved at `be0a5c824` on `wip/198-fractal-lit-colouring-attempt-1`; envelope, verdict, logs and the 19-frame look pack at `state/uat/198-fractal-lit-colouring/attempt-1/`. The fix loop did not open ("invalid Spend basis"; Spend basis fixed in `43f462d53`).
- **Attempt 2:** repair re-brief by the orchestrator (Claude Opus 5.5), operator instruction 2026-12-01: "can you rebreif and put it into the codex clone to complete?" Same pairing and effort: the failed criterion is the look, which Fable judges.

## Recovery re-brief (attempt 2)

The implementation exists and passed every criterion but 4; do not rewrite it. All nine files are committed at `be0a5c824fc68497c10ce5371819c9d4ffdc7ffe` on the local branch `wip/198-fractal-lit-colouring-attempt-1`.

1. Restore them without writing the Git index (a `git checkout <sha> -- <paths>` cannot create `index.lock` in a linked worktree from your seat): for each of `src/app/controls.ts src/app/fractalShading.test.cjs src/app/fractalShading.ts src/app/persistence.ts src/app/renderer.ts src/app/rendererBackend.ts src/app/simView.ts src/app/webglRenderer.ts tsconfig.test.json`, run `git show be0a5c824fc68497c10ce5371819c9d4ffdc7ffe:<path> > <path>`, then confirm `git hash-object <path>` equals `git rev-parse be0a5c824fc68497c10ce5371819c9d4ffdc7ffe:<path>`.
2. Read `state/uat/198-fractal-lit-colouring/attempt-1/verifier.json` (criterion 4 and `additional_findings`) and open `attempt-1/look/busy-lit-gloss-1.png`, `burning-ship-lit.png` and `busy-lit.png` at native resolution before you change anything.
3. **The defect (verifier's diagnosis by reading).** The normal is taken from the single centre sample of each pixel (`fieldHeight` reads `field`, `src/app/webglRenderer.ts` about lines 805-810, used at about 838-846) over a two-pixel Sobel stencil, while only albedo and coverage are averaged over the refinement layers (about 826-832). Wherever the escape count varies within about two device pixels, the normal, the diffuse term and the power-36 highlight (about 852-855) flip pixel to pixel. Measured: at Gloss 1 on the busy view, 47% of pixels lifted more than 0.2 luminance over Gloss 0 are isolated single pixels and none of those lifted above 0.35 sits in a run above nine; in Burning Ship's towers (x 500-700, y 330-560) 33% of pixels sit more than 0.05 from their four neighbours' mean, against 3% in Flat.
4. **The fix the card already names (Risks):** take the height from the smooth escape count, averaged over the same refinement samples as the albedo, and scale the gradient to the pixel footprint, so highlights run along crests instead of scattering. Keep everything the verifier passed: light follows Light angle, no halo or seam at the interior, no terraces on the plain, highlights not blown, the 4-5 device-pixel grain, grain fixed while the palette cycles, Flat unchanged and the default.
5. **Also in the Visual goal, flagged by the verifier as a follow-up:** Lit dims and desaturates bright palette stops (`body /= 1.0 + max(0.0, peak - 0.45)`, about lines 859-860): Julia's yellow cores read khaki and Burning Ship is a grey-blue slab. Ease that compression so Lit is not darker or muddier than Flat in the bright stops, within the card's existing criteria.
6. Reproduce the speckle on the restored tree before the fix and show it gone after, with the same measures as point 3, and record both in the envelope. Then run acceptance criteria 1 to 3 and 5 once each, and recapture Deliverable 7's full look pack (all 19 frames) on the final tree, after your last source edit, so the verifier judges frames from the build it reviews.
