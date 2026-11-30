# Stage card 196-boids-gpu-tablet-phone: Boids steps on the GPU on tablets and phones whenever the engine's own checks pass

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Verifier comparison:** Verifier set by the operator's comparison of 30 November 2026 (P-20261130-4abc), arm 6.1-sol
- **Base branch:** dev
- **Run branch:** autometta/196-boids-gpu-tablet-phone
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Path claims:** src/app/webglRenderer.ts, src/app/boidsGpu.ts, src/app/boidsGpu.test.cjs
- **Dispatch:** serial
- **Pairing rationale:** a small gate change in the WebGL2 backend that the Opus 5.5 family already knows: it wrote the engine (card 168) and made it the desktop default (card 169), each in one attempt. The verifier is Astra, the frontier verification seat, because a look is judged here: the look pack of desktop, tablet and phone frames must be read against the Visual goal, and a frame showing a named failure look fails the stage even when the numbers pass. The acceptance itself is a frozen Playwright contract both seats run.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-28; findings folded in.
- **Decided (orchestrator, 2026-11-27, for the operator to revisit after his own iPad look):** the GPU engine is allowed on every tier, with the same capability checks and the same CPU fallback as on the desktop; nothing about what opens changes in this card (the tablet keeps the Balanced grid and 7000 boids, the phone 5000). The finer tablet opening is card 197, which depends on this one.

## Surfacing concern

The operator, planning the week: "Review boids for look and feel on ipad and mobile which may be fidderent from the desktop. I like the current default on tehe desktop but it looks grainy and slow on my ipad." His iPad is an iPad Pro (`HANDOFF.md`, 2026-11-24).

On the planning base the tablet and phone never use the GPU engine. The `WebGL2Backend` constructor in `src/app/webglRenderer.ts` creates the Boids engine only when `detectDeviceTier() === "desktop"`, so a tablet or phone steps every boid in JavaScript (`src/sims/boids/kernel.ts`) every frame and uploads the four-channel grid as a texture. Cards 168 and 169 both list "tablet and phone GPU stepping" as out of scope; it was never carded. Card 168's reason for leaving them on the CPU, "they keep up", came from the CPU step measured on an M2 Max (4.9 ms for 7000 boids), which says nothing about an iPad.

Measured by the orchestrator on 2026-11-27, headless Chromium on this Mac, the planning base `4a270fcf4`, standalone `#/boids`:

| Profile | Tier | Canvas (CSS) | Backing store | Grid | Boids | Renderer |
|---|---|---|---|---|---|---|
| 2560x1440 at DPR 1 | desktop | 2560x1396 | 2560x1396 | 1733x945 | 28000 | `gpu-boids` |
| 1366x950 at DPR 2, touch (iPad Pro landscape) | tablet | 1366x906 | 2732x1812 | 786x521 | 7000 | CPU kernel (attribute absent) |
| 393x660 at DPR 3, touch (phone) | phone | 393x574 | 982x1435 | 393x574 | 5000 | CPU kernel (attribute absent) |

The engine already probes what it needs (WebGL2 with `EXT_color_buffer_float`; it renders into RGBA32F, RG16UI and R16F targets, blends only into R16F, and reads back with `readPixels` as float) and falls back to the CPU kernel when the probe or its own setup fails (`createGpuBoids` returns null, `seed` fails, or `boidsGpuEligible` refuses). With the tier test removed in a scratch copy, the tablet and phone grids above stepped on the GPU under emulation, held every boid finite and inside the torus after 600 engine steps on three loads each, and showed the same texture as their CPU frames: no lattice, no streaks along the axes.

What emulation cannot say: how fast an iPad steps either path. This Mac's GPU is not an iPad's, and the machine is loaded. No criterion here is about speed (see Out of scope); the operator judges that on his iPad afterwards.

## Objective

On the tablet and phone tiers, as on the desktop, Boids steps on the GPU engine whenever the backend is WebGL2 with float render targets, `?simulationRenderer=cpu` is absent and `boidsGpuEligible` passes; otherwise it steps on the CPU kernel exactly as today. Nothing that opens changes on any tier: same grids, counts, defaults, presets, colours, trails, bloom and thumbnail.

## Visual goal

The tablet and phone look as they do today at the same grid and count, now stepped on the GPU. References, all in this card's own look pack: for the tablet and phone, the same profile's CPU frames (`tablet-cpu-switch-08s.png`, `tablet-no-float-targets-08s.png`, `tablet-engine-fails-08s.png`, `phone-cpu-switch-08s.png`); for "no visible change on the desktop", `desktop-cpu-switch-08s.png`, the desktop on the CPU kernel, which this card does not touch. In every comparison, card 168's accepted difference holds: GPU trails are shorter and finer where the frame rate is higher. The desktop GPU path's code is unchanged by this card, and its grid, count, defaults and thumbnail are asserted by number in criterion 2, so the desktop frames are judged for the named failure looks and against that CPU reference, not against a frame from the planning base.

- Target: on each profile, the GPU frames show the same five flocks opening from close in, the same spacing between boids, the same colours, trails and bloom as that profile's CPU frame; the desktop frames are the desktop opening as it is today.
- Failure looks, each a FAIL even when the numbers pass: a blank or near-black canvas; a sparse field of scattered dots where the CPU frame shows a dense flock; the whole flock collapsed into one clump; a square or grid-aligned lattice or streaks along the axes; coarse blocky glyphs that the same profile's CPU frame does not show; flicker between frames; any visible change to the desktop frames. The tablet still reads coarser than the desktop in this card, because its grid is unchanged: that is card 197's job, not a failure here.

## Inputs (read these in your own context)

- `src/app/webglRenderer.ts`: the `WebGL2Backend` constructor where `this.boids` is created, `syncBoids`, `attachBoidsDiagnostics`, `simulationRendererOverrideFromUrl` and its comment
- `src/app/boidsGpu.ts`: `BoidsGpuConditions`, `boidsGpuEligible`, `createGpuBoids`, the `GpuBoidsSimulation` constructor and `allocate`
- `src/app/boidsGpu.test.cjs`
- `src/app/qualityProfiles.ts`: `detectDeviceTier`, `classifyDeviceTier`
- `docs/stages/168-boids-gpu-stepping.md`, `docs/stages/169-boids-gpu-default.md`
- `e2e/boids-gpu-mobile-196.contract.spec.ts` and `e2e/boids-gpu-mobile-196.config.ts` (the frozen oracle)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `src/app/webglRenderer.ts`: the Boids engine is created whenever float render targets exist, `?simulationRenderer=cpu` is absent and the backend was not built with `boidsOnCpu`, whatever the device tier. Remove the `detectDeviceTier` import if nothing else in the file uses it. Bring the doc comments on `this.boids` and `simulationRendererOverrideFromUrl` into line ("on every tier").
2. `src/app/boidsGpu.ts`: remove the `desktop` member from `BoidsGpuConditions` and its use in `boidsGpuEligible`, and drop "tablets and phones (they keep up)" from that function's doc comment. Remove `desktop: true` from the call in `syncBoids` (deliverable 1's file). No other behaviour change.
3. `src/app/boidsGpu.test.cjs`: remove `desktop: true` from `OPENING` and the `"tablet or phone"` row from the stay-on-CPU table. No other assertion changes.
4. Nothing else. `e2e/boids-gpu-mobile-196.contract.spec.ts` and its config exist already (the frozen oracle); add nothing inside the markers.

## Constraints

- The desktop opening is untouched: 28000 boids on the 1733x945 grid at 2560x1440, on `gpu-boids`; the frozen oracle asserts it, with the schema defaults and `public/thumbnails/boids.png` by hash.
- Tablet and phone openings are untouched: the Balanced-capped grid and 7000 boids on the tablet, 5000 on the phone (`tierParamOverridesFor` and `qualityProfileFor` unchanged).
- `boidsGpuEligible`'s other conditions (obstacle layout, dropped boulders, visual radius at most 16, at least the binning minimum of boids) and the engine's stepping are unchanged, as is `src/sims/boids/kernel.ts`.
- Thumbnails keep Boids on the CPU (`boidsOnCpu` in `src/app/thumbnail.ts`); do not regenerate any thumbnail.
- The flocking rule, presets, colours, trails and bloom do not change. No machine-adaptive quality of any kind (measuring frames at open and changing the grid or count): the operator declined it.
- `docs/INTERFACE.md` does not change. No absolute home-directory paths in committed files.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with zero failures. Planning base `4a270fcf4` with both re-frozen oracles, 2026-11-28: exit 0; 526 tests, 443 pass, 0 fail, 83 skipped (a baseline note, not a total to match; other cards add tests).
2. Worker and verifier: `BOIDS_GPU=196 npx playwright test -c e2e/boids-gpu-mobile-196.config.ts` passes all 8 tests with no skips (the config starts its own Vite server on 127.0.0.1:5296). Planning base `4a270fcf4` plus this oracle as committed (digest below), 2026-11-28: 6 pass, 2 fail at "tablet: GPU stepping engages" and "phone: GPU stepping engages" (`data-simulation-renderer` is null), the intended red; all 8 skip without the flag. The oracle holds: the desktop opening, defaults, tier counts and thumbnail unchanged on `gpu-boids`; under the tablet and phone profiles the page reports `gpu-boids` with the engine handle, on the unchanged grid and count, and after 600 engine steps (`advance(600, 1/60)` with the page's own stepping held) every boid is kept, finite, inside the torus and under the speed limit, at most 1% under the speed floor, spread over at least half the 32-cell tiles with no tile holding more than 2% of the flock; each GPU and CPU frame has at least 150 distinct colours, at least 12% of pixels off the background, and at least 10% of sampled pixels changing in a second; `?simulationRenderer=cpu` on the tablet, phone and desktop, a tablet with `EXT_color_buffer_float` withheld, and a tablet whose engine fails to build (the oracle breaks the Boids step shader, the only shader that declares `u_visualRadius`, so `createGpuBoids` returns null) step on the CPU kernel with no engine handle, on the same grid and count, with the iteration readout (`.controls__iteration`) advancing. Before any pixel check the oracle hides everything on the page except the sim canvas (`body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }`, as card 174's oracle does), so the About popover, the panel and stage 170's chart, if it has landed, never reach a frame statistic; it reads the controls only through `inputValue` and `textContent`, which work hidden, and taps nothing. The test writes the look pack (criterion 4) as it runs, including one full-page frame per GPU profile taken before the style is added.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/196-boids-gpu-tablet-phone.md` exits 0. Planning base plus this card and oracle as committed, 2026-11-28: exit 0 ("combined card and worktree check PASS", declared and actual digests equal).
4. Verifier (Astra), look pack: open the PNGs that criterion 2 writes to `state/uat/196-boids-gpu-tablet-phone/look/` together and judge them against the Visual goal: `desktop-02s.png`, `desktop-08s.png`, `desktop-20s.png`, `tablet-02s.png`, `tablet-08s.png`, `tablet-20s.png`, `phone-02s.png`, `phone-08s.png`, `phone-20s.png` (GPU, seconds after load; canvas only), the full-page frames `desktop-page.png`, `tablet-page.png` and `phone-page.png` (the page as a visitor sees it, taken just before the canvas-only frames; judge the canvas in them for the named failure looks, and do not judge the popover or panel over it), and the CPU references `tablet-cpu-switch-08s.png`, `tablet-no-float-targets-08s.png`, `tablet-engine-fails-08s.png`, `phone-cpu-switch-08s.png` and `desktop-cpu-switch-08s.png` (the desktop reference, see the Visual goal). Seeds differ between loads, so judge texture, spacing, flock shapes, trails and colours, not positions. Report one sentence per profile. Grain only shows at native resolution: before judging, write a 600 by 600 centre crop of each `08s` frame beside it (for example `sips -c 600 600 tablet-08s.png --out crop-tablet-08s.png` inside that folder) and compare the crops at 100%; a downscaled full frame hides the coarse-glyph failure look. A frame showing a named failure look is a FAIL.
5. Verifier, reading (what the oracle cannot see): flicker, flock shape and visual parity are judged in criterion 4, not by numbers. In the diff, confirm that no device-tier test remains anywhere on the path that creates, seeds or hands back the engine (the `WebGL2Backend` constructor, `syncBoids`, `boidsGpuEligible`), and that every other `boidsGpuEligible` condition (obstacle layout, dropped boulders, visual radius at most 16, the binning minimum) is unchanged, so the hand-over to the CPU for obstacles and large radii, which card 168's oracle covers on the desktop, works the same on touch tiers. One sentence each. Deliberately not exercised by the oracle, so read instead: a seeding failure (`seed` failing after the engine builds) is not forced by the oracle, and its fallback is the desktop's code, unchanged; the thumbnail is pinned by hash on the committed PNG only, because this card regenerates none and thumbnails render with `boidsOnCpu`, and criterion 6 shows any change to `public/thumbnails/`; a touch tap that drops a boulder hands the flock to the CPU through the same `boidsGpuEligible` condition (probed by the orchestrator, see Readiness review).
6. Verifier, scope: `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` show, apart from the `state` path the dispatch creates, only the claimed files. No frozen block changes.
7. Operator, not judged by either seat and not a criterion of this stage: his own look on his iPad after the run, comparing the plain page `#/boids` with `?simulationRenderer=cpu#/boids` on the same build. On a build with this card alone the two differ only in what steps the flock, so the comparison says whether stepping was what made it slow; once card 197 has landed they also differ in grid and count, and card 197 names a third comparison that separates the two.

**Finish line (operator's fleet instruction, 30 November 2026).** Criterion 4 is the frames it lists by name, on the desktop, tablet and phone profiles the oracle uses and no other profile. Criterion 5 is judged by reading the code, diff or text for the items it names, one sentence each: the verifier builds no fixture and runs no input, viewport or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the worker's tests. These cases are the whole of criteria 4 and 5; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** e2e/boids-gpu-mobile-196.contract.spec.ts
- **Oracle command:** `BOIDS_GPU=196 npx playwright test -c e2e/boids-gpu-mobile-196.config.ts` (all 8 skip without the flag)
- **Assertions digest:** sha256:747e2494aa3479c0837ec77c31773f16c898e6ec0e6fab36d60964bc94e7c9be
- **Oracle proof:** on the planning base `4a270fcf4` with the flag, the block as committed (2026-11-28), 6 of 8 pass and 2 fail; the first failing assertion is "tablet: GPU stepping engages", then "phone: GPU stepping engages" (`data-simulation-renderer` is null: the constructor never builds the engine off the desktop tier). The desktop test, the three `?simulationRenderer=cpu` tests, the no-float test and the engine-fails test pass on the base, so the regression and fallback assertions are satisfiable before the change; on the base the engine-fails test cannot discriminate, because the tablet never builds the engine there. Without the flag all 8 skip. Positive side, bounded: a scratch copy outside the repo with only the constructor's `detectDeviceTier() === "desktop"` test removed (not committed) passed 8 of 8 on the block as committed (2026-11-28); there the plain tablet stepped on `gpu-boids` and the engine-fails tablet fell back to the CPU kernel, so the broken shader is what moved it. Readings on that run: every boid finite, inside the torus and within the speed limits after 600 steps; tile share 1.0; fullest tile 0.37% (tablet) and 0.54% (phone); 342 to 484 distinct colours; 40% to 70% lit; 60% to 82% of sampled pixels changing in a second; the base's CPU frames on the same day gave 346 to 592 colours and 40% to 55% lit. On the first freeze (2026-11-27) the two GPU tests also passed on three further loads each. Readings over the first freeze's four loads: every boid finite, inside the torus and within the speed limits after 600 steps; 32-cell tile share 1.0 against the 0.5 floor; fullest tile 0.30% to 0.56% of the flock against the 2% ceiling; 470 to 661 distinct colours against 150; 30% to 81% of pixels lit against 12%; 41% to 79% of sampled pixels changing in a second against 10%. Thresholds were set from these readings and the base's CPU frames (434 colours, 36% lit at the lowest), with wide margin; a blank canvas gives a handful of colours and nothing lit.

## Superseded frozen assertions (read, do not edit, do not run as acceptance)

- `e2e/boids-gpu-default-169.contract.spec.ts`, test "169 plain URL on the tablet tier: Boids stays on the CPU kernel": superseded by this card; under `BOIDS_GPU=169` it will now fail, as intended.
- `e2e/boids-gpu-168.contract.spec.ts`: no tier assertion is superseded by this card (its test 1, the switch-absent page on the CPU, was already superseded by card 169).
- `src/app/boidsGpu.test.cjs` is not frozen; deliverable 3 changes it.

## Out of scope

The tablet's grid and boid count (card 197); any frame-rate, frame-interval or step-time criterion (speed is the operator's to judge on his iPad; report readings in the envelope if you take any); machine-adaptive quality; obstacle steering or visual radii above 16 on the GPU; time-based trail fade (card 185) and the engine registry (card 188); the flocking rule, presets, colours, trails, bloom; `src/sims/boids/kernel.ts`; thumbnails and `scripts/generate-thumbnails.mjs`; the Boids sweep and capture scripts (`scripts/sweep-boids-flow.mjs`, `scripts/capture-boids-flow.mjs`), whose tablet and phone contexts do not pin `?simulationRenderer=cpu` and will now meet a GPU-stepped page: knowingly stale historical tools, not updated here; other sims' kernels, defaults, presets and thumbnails; `docs/INTERFACE.md`; the frozen files `src/app/openingDefaults.base.json`, `src/app/openingDefaults.contract.test.cjs`, `e2e/sandpile-definition.contract.spec.ts`, `sandpileOpening.contract.test.cjs`, `sandpilePalettes.contract.test.cjs` and their fixtures, and the frozen 168 and 169 oracles; `HANDOFF.md`, `CLAUDE.md`; the publish scripts, any deploy, any push, and anything in promo-flow.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** about 11M tokens an attempt (Opus worker median 7.3M from this repo's cost log, Astra verifier about 3M), five attempts at most. Card 169, the same size of gate change, took its Opus worker one attempt and about 38 minutes.

## Risks

- **Fallout in suites that assumed tablets stay on the CPU.** The orchestrator's grep found two: card 169's frozen tablet test (superseded, above) and the `"tablet or phone"` row in `src/app/boidsGpu.test.cjs` (deliverable 3). `e2e/panel-minimised-167.contract.spec.ts` opens a tablet context but does not read the Boids flock. If another always-run suite turns red, stop with a partial envelope naming it rather than weakening it.
- **An iPad without float render targets.** The probe covers it: the oracle withholds `EXT_color_buffer_float` and expects the CPU kernel.
- **Cards 185 and 188 touch the same backend.** Name symbols, not line numbers, when you read; if one of them has landed first, apply the same gate change to wherever the Boids engine is now created.

## Dispatch envelope

Return the exact commands and exits, the gate as changed, the counts from criteria 1 and 2 with the oracle's logged readings (flock statistics and frame statistics per profile), the look-pack paths, and any readings of speed you took, labelled as information only. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Write the envelope to `state/envelopes/196-boids-gpu-tablet-phone.json` with `stage_id`, `status`, `deliverables`, `notes`, `worker_identity`. Workers make no commits.

## Family-specific notes

Run browser checks headless by default (WebGL2 works headless on this machine through ANGLE Metal). Go headed only if a criterion cannot be met headless, and batch such checks into one launch. Start your own Vite server on the port this card names with `--strictPort`; never reuse or stop a server you did not start, and never use 5173 or 5174.

Both roles need a browser, and this card declares Requires GUI. The operator's look server on port 5174 serves the primary checkout; leave it alone. The oracle's config starts its own server on 5296 from the run worktree; check `lsof -nP -iTCP:5296 -sTCP:LISTEN` first and stop only a server you started. Headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the Playwright config already passes them. The dev server serves modules with an HMR stamp in the URL, so a second `import()` of a kernel module by its plain path is a second instance. Do not edit a source file while a Playwright run is using the dev server: Vite reloads the page under the test. Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/196-boids-gpu-tablet-phone/`); that is expected, is not a change to the tree, and both seats may do it. The oracle emulates tablets and phones with Playwright contexts (coarse pointer through `hasTouch` and `isMobile`, a screen larger than the viewport so the page stays out of immersive mode); it cannot measure an iPad's speed, and nothing here asks you to.

## Readiness review

Baselines on `4a270fcf4`: `npm run verify` exit 0 (2026-11-27, re-run 2026-11-28 with both re-frozen oracles in the tree); the frozen oracle, re-frozen after the cold read on 2026-11-28, red on the two GPU tests for the stated reason, 8 skipped without the flag. The frozen file typechecks under the repo's compiler options (checked with a scratch config, since no repo config includes `e2e/`) and is 13934 bytes. Feasibility: a scratch copy with only the constructor's tier test removed passed 8 of 8 (see Oracle proof). Claims closure: `detectDeviceTier` appears in `webglRenderer.ts` only at the gate; `boidsGpuEligible` is called only from `syncBoids` and the unit test; `boidsOnCpu` is passed only by `src/app/thumbnail.ts`. Boulder handover on touch tiers, which this card makes reachable there for the first time (a tap drops a boulder): probed on the scratch copy under the tablet and phone profiles, a touch tap took the page off `gpu-boids` with the engine handle gone and the count kept (7000, 5000), and Clear dropped boulders brought `gpu-boids` back with the same count; not frozen, because card 168's oracle already covers the handover itself. Seats: the Codex verifiers of cards 168 and 169, under Requires GUI, ran the same shape of oracle (headless Chromium with WebGL2 through ANGLE Metal, a Vite server on a loopback port) and the contract gate, so the dispatched seat has what this card needs; the cold reader's gate run failed only because its read-only seat could not create a temporary file. Cold read by GPT-6.2 Sol (2026-11-28) folded in: the desktop reference frames are named; the oracle now also forces an engine that fails to build, takes a desktop CPU reference and watches the CPU kernel's iteration readout advance; what it still cannot see, and why, is listed in criterion 5. Re-frozen again on 2026-11-28 for rule 22 (pixel checks on the canvas alone, a full-page frame first) and a typecheck fix in the float-target shim. The look under emulation: GPU and CPU frames at the tablet and phone grids show the same texture; the tablet's coarseness comes from its grid, which card 197 changes.

## Recovery log

None yet.
