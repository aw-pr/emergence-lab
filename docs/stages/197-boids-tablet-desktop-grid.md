# Stage card 197-boids-tablet-desktop-grid: Tablets open Boids on the desktop's grid and density, on the GPU

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.2 Astra <gpt-6-2-astra@local>
- **Verifier comparison:** Verifier set by the operator's comparison of 30 November 2026 (P-20261130-4abc), arm astra
- **Base branch:** dev
- **Run branch:** autometta/197-boids-tablet-desktop-grid
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Depends on:** 196-boids-gpu-tablet-phone
- **Dispatch:** serial
- **Pairing rationale:** an opening-default change across the quality profile and the sim view's start-up, with a persistence subtlety (a CPU-path opening value must never be stored as the user's choice), in code the Opus 5.5 family has changed before (cards 165, 168 and 169). The verifier is Astra, the frontier verification seat, because the point of the card is a look: whether the tablet frames read as the desktop's, scaled to the screen, and not as the coarse grid they replace. The acceptance itself is a frozen Playwright contract both seats run.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-28; findings folded in.
- **Decided (orchestrator, 2026-11-27, for the operator to revisit after his own iPad look):** the tablet tier opens Boids on the Ultra grid, the desktop's, with 21000 boids and the glyph size unchanged (`pointSize` 4), stepped on the GPU engine; when the backend steps Boids on the CPU kernel (`?simulationRenderer=cpu`, no float render targets, an engine that fails to build) the tablet keeps today's opening, the Balanced grid and 7000 boids, so the CPU path costs what it does today. The phone and the desktop do not change. No adaptive quality. Which opening a session gets is decided once, right after the renderer is built, by whether the GPU engine took the flock at that moment: a session that reopens with a saved obstacle layout other than `none` is ineligible from the first frame and gets the CPU opening; a session that reopens with saved dropped boulders gets the GPU opening, because the saved field is restored into the kernel after that decision, and the first frame then hands that 21000-boid flock to the CPU kernel exactly as a boulder dropped mid-session does. Accepted: the desktop does the same with 28000 boids today, Clear boulders hands the flock back to the GPU, and moving the decision after the restore is not a one-line change (the restore writes into a kernel the renderer has already seeded, and the engine notices obstacles only on its next draw). "Reset to defaults" (the panel's button, which clears the stored values and returns every control to the opening defaults) returns the path's opening, 7000 on the CPU path and 21000 on the GPU path; inside a preset session it does the same, as it already returns the other opening defaults there, and the preset's own count stays until it is pressed. The transport's "Reset" re-seeds with the current values and is unchanged.

## Surfacing concern

The operator, planning the week: "Review boids for look and feel on ipad and mobile which may be fidderent from the desktop. I like the current default on tehe desktop but it looks grainy and slow on my ipad." The desktop opening is the look to match and must not change.

Why the tablet reads as grainy, measured by the orchestrator on 2026-11-27 (headless Chromium on this Mac, planning base `4a270fcf4`, standalone `#/boids`; screenshots kept in the orchestrator's scratch, re-made by this card's oracle). The Boids grid is a cost ceiling (`RESOLUTION_TARGETS`), the boid glyph is drawn in grid cells (a halo of `pointSize / 2` = 2 cells, `boidsGlyphRadius` in `src/app/webglRenderer.ts`), and the neighbour radii and speed are in cells too. So a coarse grid is the desktop flock drawn larger:

| Profile | Grid | CSS px a cell | Device px a cell | Glyph halo (device px) | Boids | Boids a cell |
|---|---|---|---|---|---|---|
| Desktop, 2560x1440 at DPR 1 | 1733x945 | 1.48 | 1.48 | 2.95 | 28000 | 0.0171 |
| Desktop, Retina laptop window 1512x870 at DPR 2 | 1512x826 | 1.00 | 2.00 | 4.00 | 28000 | 0.0224 |
| Tablet today, 1366x950 at DPR 2 (iPad Pro landscape) | 786x521 | 1.74 | 3.48 | 6.95 | 7000 | 0.0171 |
| Phone, 393x660 at DPR 3 | 393x574 | 1.00 | 2.50 | 5.00 | 5000 | 0.0222 |

The tablet caps every Ultra-default sim at Balanced (`qualityProfileFor`), so its flock lives on a world 786 cells wide that is upscaled 3.5 times onto the screen. Side by side at 8 s, the desktop shows five flocks still sweeping round each other in fine short dashes; the tablet shows long, fat streaks on a lattice 3.5 device pixels apart, and the flock already fills the screen because the radii (14 and 27 cells) and the five-flock ring are 2.2 times larger relative to it. Bloom, trails and colours are the same code on every tier and are not the cause. The phone is already at one cell a CSS pixel and the laptop's density, so it is left alone.

With the tablet on the Ultra grid (a scratch reference, never committed), the grid becomes one cell a CSS pixel, the glyph halo 4 device pixels, exactly the Retina desktop's, and the tablet frames at 2, 8 and 20 s read as the desktop's: the five-flock disc, fine short dashes, the same spacing. 21000 boids keeps the density inside the desktop's own range on the iPad sizes measured: 0.0170 on a 12.9-inch landscape (1366x906 grid), 0.0165 portrait (1024x1246), 0.0236 on an 11-inch portrait (834x1066). The desktop count, 28000, would give 0.031 on the 11-inch.

That grid only makes sense on the GPU engine, which card 196 allows on tablets. The CPU kernel at 21000 boids on 1366x906 costs about what the desktop's 28000 does (measured in Node on this Mac under heavy load: 64.8 ms a step against 66.4 ms for the desktop opening and 11.2 ms for today's tablet; card 168 measured the desktop opening at about 22 ms uncontended). Hence today's opening on the CPU path. What emulation cannot say is how fast an iPad steps or draws either: no criterion here is about speed.

## Objective

On the tablet tier, Boids opens on the Ultra grid with 21000 boids whenever the GPU engine steps it, and on the Balanced grid with 7000 boids whenever the CPU kernel does. A value the user has saved still wins on both paths, and the CPU-path opening is never saved as the user's choice. The desktop and phone openings, the flocking rule, presets, colours, trails, bloom and thumbnail do not change.

## Visual goal

The tablet reads as the desktop does, scaled to its screen. References, all in this card's own look pack unless noted. Target: the `desktop-*` frames. Before (today's tablet opening, the coarse grid this card replaces): `tablet-cpu-switch-08s.png`, `tablet-no-float-targets-08s.png` and `tablet-engine-fails-08s.png`, and card 196's `tablet-*` frames in `state/uat/196-boids-gpu-tablet-phone/look/` if that folder exists. No change on the desktop: `desktop-cpu-switch-08s.png`, the desktop on the CPU kernel, which this card does not touch, with card 168's accepted difference (GPU trails shorter and finer). No change on the phone: card 196's `phone-*` frames if present; otherwise the phone frames are judged for the named failure looks only, its grid and count being asserted by number.

- Target: tablet and 11-inch frames at 2, 8 and 20 s show the desktop's opening: five flocks starting close in and sweeping round each other, fine short dashes about 4 device pixels across, the same spacing between boids and the same colours, trails and bloom as the desktop frames; the tablet CPU frames look as the tablet does today.
- Failure looks, each a FAIL even when the numbers pass: coarse blocky glyphs or the long fat streaks of the old grid on the GPU tablet frames; a sparse field of scattered dots; the flock collapsed into one clump; a blank or near-black canvas; a grid-aligned lattice or streaks along the axes; flicker; any visible change to the desktop or phone frames.

## Inputs (read these in your own context)

- `src/app/qualityProfiles.ts` (`tierParamOverridesFor`, `qualityProfileFor`, `cpuFallbackPreset`, `ULTRA_DEFAULTS`)
- `src/app/qualityProfiles.test.cjs`
- `src/app/simView.ts`, from where `factoryParams` is built to where `ControlsPanel` is constructed (the `cpuFallbackPreset` block after `new Renderer` is the seam Gray-Scott and the sandpile already use for the grid)
- `src/app/controls.ts` (`restorePersistedParams`, `persistParams`: values are stored against the opening defaults passed as `defaultParams`), `src/app/persistence.ts` (`loadValues`), `src/app/paramPersistence.ts`
- `src/app/renderer.ts` (`computeGridSize`, `usesDirectRendering`, `reset`, `setResolution`)
- `docs/stages/196-boids-gpu-tablet-phone.md`
- `e2e/boids-tablet-grid-197.contract.spec.ts` and `e2e/boids-tablet-grid-197.config.ts` (the frozen oracle)

Do not read anything else unless you need to; keep your context lean.

## Intended path claims

src/app/qualityProfiles.ts, src/app/simView.ts, src/app/qualityProfiles.test.cjs

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `src/app/qualityProfiles.ts`:
   - `qualityProfileFor("boids", mode, "tablet")` returns `defaultPreset: "ultra"` and `cpuFallbackPreset: "balanced"`. Every other sim's tablet cap is unchanged, and so are the desktop and phone Boids profiles (`ultra` with no fallback; `balanced` with no fallback).
   - `tierParamOverridesFor("boids", "tablet")` returns `{ boidCount: 21000 }`; desktop `{}` and phone `{ boidCount: 5000 }` are unchanged. Update the comment above it (it explains the count as a density).
   - A new exported pure function giving the opening params a tier takes when the backend steps the sim on the CPU kernel: `{ boidCount: 7000 }` for Boids on the tablet, `{}` for every other sim and tier. Name it as you like (for example `tierCpuFallbackParamsFor`).
2. `src/app/simView.ts`: in the block after `new Renderer` that already withdraws a GPU-assuming grid when `!renderer.usesDirectRendering()`, apply deliverable 1's CPU-path params:
   - they become the opening defaults (`factoryParams`) before `ControlsPanel` is constructed, so the panel's "Reset to defaults" returns to them (also inside a preset session, as it does for every other opening default) and a later change of any other param never stores them;
   - each replaces the opening value unless the user has a saved value for that key (`loadValues(slug)`), which wins;
   - a preset session (`snapshot`) is untouched;
   - the kernel re-seeds with them (and the fallback grid) before the page settles.
3. `src/app/qualityProfiles.test.cjs`: the test "an ULTRA_DEFAULTS sim caps to balanced on tablet" uses a non-Boids member of `ULTRA_DEFAULTS` (for example `game-of-life`) instead of Boids; the Boids tier-count test expects `{ boidCount: 21000 }` on the tablet; add tests for the Boids tablet profile (`ultra`, fallback `balanced`) and for the CPU-path params (Boids tablet `{ boidCount: 7000 }`, `{}` for Boids on desktop and phone and for another sim on the tablet). Delete no other assertion.
4. Nothing else. `e2e/boids-tablet-grid-197.contract.spec.ts` and its config exist already (the frozen oracle); add nothing inside the markers.

## Constraints

- The desktop opening is untouched: 28000 boids on the 1733x945 grid at 2560x1440, on `gpu-boids`, schema defaults and `public/thumbnails/boids.png` unchanged; the oracle asserts each.
- The phone opening is untouched: 5000 boids on its Balanced-capped grid (393x574 at 393x660), on the GPU after card 196.
- `pointSize` (glyph size) stays 4 on every tier; the finer grid is what makes the tablet glyph finer.
- No change to `src/app/webglRenderer.ts`, `src/app/boidsGpu.ts`, `src/app/renderer.ts` or `src/sims/boids/kernel.ts`: the engine, its gate (card 196) and the grid arithmetic are used as they are.
- The flocking rule, presets, colours, trails and bloom do not change. No machine-adaptive quality (measuring frames at open and changing the grid or count): the operator declined it. The tablet's opening is decided by tier and path only.
- `docs/INTERFACE.md` does not change. No absolute home-directory paths in committed files.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with zero failures. Planning base `4a270fcf4` with both re-frozen oracles, 2026-11-28: exit 0; 526 tests, 443 pass, 0 fail, 83 skipped (a baseline note, not a total to match; card 196 and others add tests).
2. Worker and verifier: `BOIDS_TABLET=197 npx playwright test -c e2e/boids-tablet-grid-197.config.ts` passes all 9 tests with no skips (the config starts its own Vite server on 127.0.0.1:5297). Planning base `4a270fcf4` plus this oracle as committed (digest below), 2026-11-28, without card 196: 4 pass (the four CPU-path tests), 5 fail: the desktop test at the Boids profile table (tablet `balanced`, no fallback, 7000), the tablet, 11-inch and phone tests at "GPU stepping engages" and the persistence test at "GPU after the CPU visit" (`data-simulation-renderer` null). With card 196's gate applied in a scratch copy, the base this card will actually run on: 5 pass (phone and the four CPU-path tests), 4 fail: the desktop test at the profile table, "tablet: opening grid" (786x521, not 1366x906), "ipad11: opening grid" (566x724, not 834x1066) and the persistence test at "the CPU path's count was not saved as a choice" (7000, not 21000). All 9 skip without the flag. The oracle holds: the desktop opening, schema defaults, thumbnail and the three tiers' Boids profiles (desktop `ultra` and `{}`, tablet `ultra` with fallback `balanced` and `{ boidCount: 21000 }`, phone `balanced` and `{ boidCount: 5000 }`); the 12.9-inch landscape tablet opens on `gpu-boids` at 1366x906 with 21000 boids and the 11-inch portrait at 834x1066 with 21000, the phone unchanged at 393x574 with 5000, each with `pointSize` 4; after 600 engine steps (`advance(600, 1/60)` with the page's own stepping held) every boid is kept, finite, inside the torus and under the speed limit, at most 1% under the speed floor, spread over at least half the 32-cell tiles with no tile holding more than 2% of the flock; each frame has at least 150 distinct colours, at least 12% of pixels off the background and at least 10% of sampled pixels changing in a second; `?simulationRenderer=cpu`, a tablet with `EXT_color_buffer_float` withheld and a tablet whose engine fails to build (the oracle breaks the Boids step shader, the only shader that declares `u_visualRadius`) open on the CPU kernel at 786x521 with 7000 boids, and the desktop with `?simulationRenderer=cpu` at 1733x945 with 28000, each with the iteration readout (`.controls__iteration`) advancing; and, in one tablet context, a change made on the CPU path is saved (read back from `localStorage` key `el:values:boids`) without saving its 7000, a saved count of 12000 is stored and wins on both paths, and the panel's "Reset to defaults" on the CPU path returns 7000 with no stored count, after which the GPU path opens on 21000 again. Before any pixel check the oracle hides everything on the page except the sim canvas (`body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }`, as card 174's oracle does), so the About popover, the panel and stage 170's chart, if it has landed, never reach a frame statistic; the persistence test, which taps "Show controls" and "Reset to defaults", takes no frames and adds no style. The test writes the look pack (criterion 4) as it runs, including one full-page frame per GPU profile taken before the style is added.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/197-boids-tablet-desktop-grid.md` exits 0. Planning base plus this card and oracle as committed, 2026-11-28: exit 0 ("combined card and worktree check PASS", declared and actual digests equal).
4. Verifier (Astra), look pack: open the PNGs that criterion 2 writes to `state/uat/197-boids-tablet-desktop-grid/look/` together and judge them against the Visual goal: `desktop-`, `tablet-`, `ipad11-` and `phone-` frames at `02s`, `08s` and `20s` (GPU, seconds after load; canvas only), the full-page frames `desktop-page.png`, `tablet-page.png`, `ipad11-page.png` and `phone-page.png` (the page as a visitor sees it, taken just before the canvas-only frames; judge the canvas in them for the named failure looks, and do not judge the popover or panel over it), and the CPU references `tablet-cpu-switch-08s.png`, `tablet-no-float-targets-08s.png`, `tablet-engine-fails-08s.png` and `desktop-cpu-switch-08s.png`, against the references the Visual goal names. Seeds differ between loads, so judge texture, glyph size, spacing, flock shapes, trails and colours, not positions. Report one sentence per profile. Grain only shows at native resolution: before judging, write a 600 by 600 centre crop of each `08s` frame beside it (for example `sips -c 600 600 tablet-08s.png --out crop-tablet-08s.png` inside that folder) and compare the crops at 100%; a downscaled full frame hides the coarse-glyph failure look this card exists to remove. A frame showing a named failure look is a FAIL.
5. Verifier, reading (what the oracle cannot see): flicker, visible glyph size and visual parity are judged in criterion 4, not by numbers. In the diff, confirm that the CPU-path params are applied to `factoryParams` before `ControlsPanel` is constructed, that a stored value for the key wins, and that a preset session's own values are not overwritten on opening; that the kernel is re-seeded with the CPU-path params before the page settles (for example `renderer.reset` with the updated params), so the CPU kernel steps 7000 boids and not the 21000 it was first built with; and that nothing changes which resolution a user has saved (the existing `chosenResolution` rule). The oracle reads the panel and storage, not the CPU kernel's own flock, so a missing re-seed shows only here. Also deliberately not exercised: a seeding failure (`seed` failing after the engine builds), which the oracle does not force, falls back through code card 196 leaves alone; a session reopened with a saved obstacle layout or saved dropped boulders (decided in Metadata, probed by the orchestrator, see Readiness review). One sentence each.
6. Verifier, scope: `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` show, apart from the `state` path the dispatch creates, only the intended path claims. No frozen block changes.
7. Operator, not judged by either seat and not a criterion of this stage: his own look on his iPad after the run, comparing the plain page `#/boids` (new opening, GPU) with `?simulationRenderer=cpu#/boids` (today's opening, CPU) on the same build, and, to separate stepping from the grid's cost, the plain page with the panel's Resolution set to Balanced and the boid count to 7000 (today's look, stepped on the GPU). If all three are equally slow, drawing the screen is the limit, which is a follow-up and not this card's. Before looking, he confirms the panel reads Ultra and 21000 (a value saved on the iPad earlier would mask the new opening; "Reset to defaults" in the panel clears it), and clears any dropped boulders (Clear boulders), which would otherwise keep the flock on the CPU.

**Finish line (operator's fleet instruction, 30 November 2026).** Criterion 4 is the frames it lists by name, on the desktop, tablet, iPad 11 and phone profiles the oracle uses and no other profile. Criterion 5 is judged by reading the code, diff or text for the items it names, one sentence each: the verifier builds no fixture and runs no input, viewport or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the worker's tests. These cases are the whole of criteria 4 and 5; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** e2e/boids-tablet-grid-197.contract.spec.ts
- **Oracle command:** `BOIDS_TABLET=197 npx playwright test -c e2e/boids-tablet-grid-197.config.ts` (all 9 skip without the flag)
- **Assertions digest:** sha256:2940193e1dead9df8ea63aa73bd412cf12ecffa96a03e58b4f036c3f2cd12a4e
- **Oracle proof:** red as recorded under criterion 2, for the intended reasons on both bases. Positive side, bounded: a scratch copy outside the repo (card 196's one-line gate, the tablet Boids profile `ultra` with fallback `balanced`, `{ boidCount: 21000 }`, a `{ boidCount: 7000 }` CPU-path table, and about eight lines in `simView.ts` that apply it to `factoryParams` and to the opening params unless `loadValues` holds the key, then re-seed with `renderer.reset`; not committed) passed 9 of 9 on the block as committed (2026-11-28), including "Reset to defaults" on the CPU path returning 7000 with no stored count. Readings on that run: every boid finite, inside the torus and within the speed limits after 600 steps on every profile; tile share 0.992 to 1.0 against the 0.5 floor; fullest tile 0.13% to 0.54% of the flock against 2%; 461 to 672 distinct colours against 150; 39% to 78% lit against 12%; 65% to 87% changing in a second against 10%. The first freeze's run (2026-11-27), on a block without the canvas-only style, gave 526 to 654 colours, 52% to 82% lit and 48% to 78% changing. The scratch reference also proved the seam's timing: the engine has already seeded when the `cpuFallbackPreset` block runs, so `usesDirectRendering()` is true there on the GPU path and false on both CPU paths.

## Superseded frozen assertions (read, do not edit, do not run as acceptance)

- `e2e/boids-gpu-168.contract.spec.ts`, test "168 switch absent": its tier-count assertion `[{}, { boidCount: 7000 }, { boidCount: 5000 }]` now reads 21000 for the tablet (the test was already superseded by card 169 for its renderer assertion).
- `e2e/boids-gpu-default-169.contract.spec.ts`, test "169 plain URL on the desktop tier": the same tier-count assertion; its tablet test was superseded by card 196.
- `e2e/boids-gpu-mobile-196.contract.spec.ts`: the desktop test's tier-count assertion and the tablet test's grid (786x521) and count (7000) on the GPU path. Each runs only under its own flag.
- `src/app/sandpileOpening.contract.test.cjs`, test "the sandpile opens on the Balanced grid on every device tier; every other quality profile is unchanged" (runs only under `SANDPILE_OPENING=1`): its fixture `src/app/sandpileOpening.base.json` pins every Boids `tablet/*` profile to `balanced` with no fallback, which this card changes to `ultra` with fallback `balanced`. The test and fixture are frozen and listed in Out of scope; do not edit them.
- `src/app/qualityProfiles.test.cjs` is not frozen; deliverable 3 changes it.

## Out of scope

The desktop and phone openings; the GPU engine and its gate (card 196); any frame-rate, frame-interval or step-time criterion (speed is the operator's to judge on his iPad; report readings in the envelope if you take any); machine-adaptive quality; a CPU-path grid or count other than today's; obstacle steering or visual radii above 16 on the GPU; time-based trail fade (card 185) and the engine registry (card 188); the flocking rule, presets, colours, trails, bloom; `pointSize`; `src/sims/boids/kernel.ts`; thumbnails and `scripts/generate-thumbnails.mjs`; the sweep and capture scripts (`scripts/sweep-boids-flow.mjs`, `scripts/capture-boids-flow.mjs`), which describe the old tablet tier and stay as historical tools; other sims' kernels, defaults, presets, tablet caps and thumbnails; `docs/INTERFACE.md`; the frozen files `src/app/openingDefaults.base.json`, `src/app/openingDefaults.contract.test.cjs`, `e2e/sandpile-definition.contract.spec.ts`, `sandpileOpening.contract.test.cjs`, `sandpilePalettes.contract.test.cjs` and their fixtures, and the frozen 168, 169 and 196 oracles; `HANDOFF.md`, `CLAUDE.md`; the publish scripts, any deploy, any push, and anything in promo-flow.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** about 11M tokens an attempt (Opus worker median 7.3M from this repo's cost log, Astra verifier about 3M), five attempts at most.

## Risks

- **A tap on the iPad hands the flock to the CPU at the new size.** A tap drops a boulder, and boulders and obstacle layouts step on the CPU kernel (card 168), now at 21000 boids on the finer grid, which costs about what the desktop's CPU path does. Decided acceptable for the operator to judge on his iPad; not a criterion.
- **The pace on screen changes.** Speed is in cells a second, so on the finer grid a boid crosses about 36 CSS pixels a second where it crossed about 63 on the old tablet grid: the desktop's pace relative to the screen, but slower than the iPad today.
- **The iPad's GPU may be slower than this Mac's** at the larger grid (the presented grid has about three times the texels). Emulation cannot tell; the operator's two-URL comparison does.
- **A saved count equal to the other path's opening.** Values are stored as differences from the opening defaults, which now differ by path, so a user who saves exactly 7000 on the GPU path (or 21000 on the CPU path) has it dropped at the next change on the other path. Accepted as an edge case; not a criterion.
- **A session reopened with saved dropped boulders** gets the GPU opening and hands it to the CPU kernel on its first frame (Decided, above); the operator clears boulders before judging speed.
- **Opening order in `simView.ts`.** The renderer seeds the flock during construction, so the CPU-path params must reach it through a re-seed before the controls are built; persisting against stale defaults is the bug the oracle's last test catches.

## Dispatch envelope

Return the exact commands and exits, the profile and opening values as changed, the counts from criteria 1 and 2 with the oracle's logged readings (flock statistics and frame statistics per profile), the look-pack paths, and any readings of speed you took, labelled as information only. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Write the envelope to `state/envelopes/197-boids-tablet-desktop-grid.json` with `stage_id`, `status`, `deliverables`, `notes`, `worker_identity`. Workers make no commits.

## Family-specific notes

Run browser checks headless by default (WebGL2 works headless on this machine through ANGLE Metal). Go headed only if a criterion cannot be met headless, and batch such checks into one launch. Start your own Vite server on the port this card names with `--strictPort`; never reuse or stop a server you did not start, and never use 5173 or 5174.

Both roles need a browser, and this card declares Requires GUI. The operator's look server on port 5174 serves the primary checkout; leave it alone. The oracle's config starts its own server on 5297 from the run worktree; check `lsof -nP -iTCP:5297 -sTCP:LISTEN` first and stop only a server you started. Headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the Playwright config already passes them. The dev server serves modules with an HMR stamp in the URL, so a second `import()` of a kernel module by its plain path is a second instance. Do not edit a source file while a Playwright run is using the dev server: Vite reloads the page under the test. Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/197-boids-tablet-desktop-grid/`); that is expected, is not a change to the tree, and both seats may do it. The oracle emulates tablets and phones with Playwright contexts (coarse pointer through `hasTouch` and `isMobile`, a screen larger than the viewport so the page stays out of immersive mode); it cannot measure an iPad's speed, and nothing here asks you to.

## Readiness review

Baselines on `4a270fcf4`: `npm run verify` exit 0 (2026-11-27, re-run 2026-11-28 with both re-frozen oracles in the tree); the frozen oracle, re-frozen after the cold read on 2026-11-28, red on both bases for the stated reasons and 9 skipped without the flag; card 196's oracle on the same base red for its own reasons. Feasibility: the scratch reference above passed 9 of 9 on the block as committed (see Oracle proof). The two openings decided in Metadata for a reopened session were probed on that reference (2026-11-28, tablet profile, not frozen): with `{"obstacleLayout":"rocks"}` stored, the page opened on the CPU kernel at 786x521 with 7000; after a tap dropped a boulder and the page was reopened, it opened at 1366x906 with 21000 and stepped on the CPU kernel, and "Clear dropped boulders" brought `gpu-boids` back at the same grid and count. The frozen file typechecks under the repo's compiler options (checked with a scratch config, since no repo config includes `e2e/`) and is 15947 bytes. The numbers were decided from measurement, not taste: the Ultra grid gives the tablet exactly the Retina desktop's cell (1 CSS px, 2 device px) and glyph (4 device px); 21000 keeps the density inside the desktop's own 0.017 to 0.022 on 12.9-inch landscape and portrait and just above it (0.0236) on an 11-inch portrait. Claims closure: `tierParamOverridesFor` is read by `simView.ts` and by the 168, 169 and 196 frozen oracles (superseded, above); `qualityProfileFor` by `simView.ts`, `trialPresets.ts` (desktop only), `e2e/presets-150.spec.ts` (desktop), `e2e/sweep.spec.ts` (Markus-Lyapunov, desktop) and the two Boids sweep scripts (out of scope); the always-run `src/app/qualityProfiles.test.cjs` pins the tablet Boids profile and count (deliverable 3). `src/app/qualityProfiles.ts` is already in `tsconfig.test.json`. The CPU-path count must be applied to `factoryParams` before `ControlsPanel` is built, because `persistParams` stores every value that differs from `defaultParams`; the oracle's last test catches the opposite. Seats: the Codex verifiers of cards 168 and 169, under Requires GUI, ran the same shape of oracle (headless Chromium with WebGL2 through ANGLE Metal, a Vite server on a loopback port) and the contract gate, so the dispatched seat has what this card needs; the cold reader's gate run failed only because its read-only seat could not create a temporary file. Cold read by GPT-6.2 Sol (2026-11-28) folded in: the opening for a session with a saved obstacle field and the meaning of "Reset to defaults" are decided (Metadata); the reference frames are named in the Visual goal; the sandpile opening oracle is listed as superseded; the oracle now also reads storage, presses "Reset to defaults", forces an engine that fails to build, takes a desktop CPU reference and watches the CPU kernel's iteration readout advance; what it still cannot see, and why, is listed in criterion 5. Re-frozen again on 2026-11-28 for rule 22 (pixel checks on the canvas alone, a full-page frame first).

## Recovery log

None yet.
