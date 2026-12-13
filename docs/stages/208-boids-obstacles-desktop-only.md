# Stage card 208-boids-obstacles-desktop-only: Boids obstacles exist only on the desktop tier

## Metadata

- **Authored:** 2026-12-10
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** GPT-6.2 Sol <gpt-6-2-sol@local>
- **Verifier:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Base branch:** dev
- **Run branch:** autometta/208-boids-obstacles-desktop-only
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Path claims:** src/app/simView.ts, src/app/controls.ts, src/app/qualityProfiles.ts, src/app/qualityProfiles.test.cjs
- **Dispatch:** serial
- **Operator criteria:** 6
- **Pairing rationale:** Cross-family. Sol builds a small gating change against exact, frozen cases. Fable verifies because the judgement is in the reading criterion (whether any path on a touch tier can still reach the obstacle editor) and the operator asked for Fable or Astra where judgement is needed, 2026-12-10: "just whatever model is best for each seats we have plenty of tokens this week. Maybe fable or astra are good when there is judgeemnet."
- **Open decisions:** none
- **Decided (operator, 2026-12-10):** "maybe lets just have bolders on the desktop". Asked whether the Obstacle layout control goes too: "Hide it too". Asked whether phones lose boulders as well as tablets: "Yes, both".
- **Decided (orchestrator, 2026-12-10, flagged to the operator):** the tier is read once when the sim view is built (`detectDeviceTier()`), as every other tier rule is. On the tablet and phone tiers a boulder field saved earlier (`localStorage` key `el:custom-obstacles:boids`) is neither restored nor erased, so the desktop still finds it. A saved `obstacleLayout` or `obstacleAmount` in `el:values:boids` is ignored at opening; whether that stored value survives a later parameter change on a touch tier is not specified and not asserted. A preset session on a touch tier follows the same rule: its obstacle layout and its custom obstacle field are not applied. Named obstacle layout slots (`el:custom-obstacle-layouts:boids`) are untouched and unreachable on touch tiers. Pressing Update preset on a touch tier saves the session as it is there, without obstacles, so it can drop the obstacles a desktop session saved into that preset; accepted, not asserted. A preset's `obstacleAmount` has no effect while the layout is `none`, so whether it is applied is immaterial.

## Surfacing concern

The operator, 2026-12-10: "boids is slow ob my ipad". On his iPad Pro (viewport 1590x1060 at DPR 2, tablet tier, WebGL2 with `EXT_color_buffer_float`) the live page read 8 fps. A diagnostic build served from this Mac reported, from the iPad itself, that every condition for the GPU flock engine held except one: the kernel had obstacles (`hasObstacles` true, a boulder field restored from storage). A tap on the canvas drops a boulder, the field is saved, and every later session restores it. Boulders and obstacle layouts are stepped by the CPU kernel (card 168), and card 197 opens that session at the GPU opening, so 21000 boids on the Ultra grid went to the iPad's CPU.

Readings taken on the iPad on 2026-12-10 with boulders present (kept, git-ignored, in `state/spike-boids-ipad/2026-12-10-ipad-results.jsonl` in the primary checkout): 21000 boids on the 1590x1016 grid, 512 to 590 ms a frame (2 fps), unchanged at half the display resolution and with bloom and trails off; 7000 boids on the same grid, 314 ms; 7000 boids on the Balanced grid (801x512), 242 ms (4 fps). So the CPU path is unusable on that iPad at any opening, and card 197's accepted risk ("A tap on the iPad hands the flock to the CPU at the new size") is the fault. The speed of the GPU path on the iPad has still not been read; that is the operator's look (criterion 6).

## Objective

On the tablet and phone tiers Boids has no obstacles: no gesture on the canvas places or removes one, a boulder field or obstacle layout saved earlier is not applied, and the boulder tools, their hint and the panel's Obstacles controls are not on the page. The flock therefore stays on the GPU engine whenever the engine's own checks pass. The desktop tier is unchanged in every respect.

## Inputs (read these in your own context)

- `src/app/simView.ts`: where `tier` is read (`detectDeviceTier()`), where `obstacleEditor` is defined and the saved field restored (`loadCustomObstacleField`, `restoreCustomObstacles`), `buildBoidsObstacleTools` and its insertion into the stage, the pointer block guarded by `obstacleEditor || renderer.supportsImpulse()` (`attachPointerImpulse`), the snapshot export that reads `obstacleEditor`, and where `ControlsPanel` is constructed
- `src/app/controls.ts`: `ControlsOptions`, the constructor, `restorePersistedParams` and the loop that builds one control per `paramSchema` descriptor (`data-param-key`)
- `src/app/qualityProfiles.ts` and `src/app/qualityProfiles.test.cjs`
- `src/app/pointerImpulse.ts`
- `e2e/boids-obstacles-desktop-208.contract.spec.ts` and `e2e/boids-obstacles-desktop-208.config.ts` (the frozen oracle)
- `docs/stages/197-boids-tablet-desktop-grid.md`, Metadata and Risks only

Do not read anything else unless you need to; keep your context lean.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `src/app/qualityProfiles.ts`: a new exported pure function saying whether a sim's obstacle editing is offered on a tier: true for Boids on the desktop tier, false for Boids on the tablet and phone tiers. Name it as you like. `src/app/qualityProfiles.test.cjs`: tests for the three tiers. Delete no existing assertion.
2. `src/app/simView.ts`: when deliverable 1 says no,
   - the saved boulder field is not read into the kernel and not rewritten or removed in storage;
   - the opening `obstacleLayout` is `none` whatever `el:values:boids` or a preset snapshot holds, and a snapshot's `customObstacles` is not imported;
   - `buildBoidsObstacleTools` is not called, so no `.boids-obstacle-tools` element exists;
   - no pointer or touch gesture on the canvas places or removes an obstacle, and nothing is written to `el:custom-obstacles:boids`.
3. `src/app/controls.ts`, only if deliverable 2 needs it: a way for the caller to leave named parameters out of the panel, used for `obstacleLayout` and `obstacleAmount`, so no element with `data-param-key="obstacleLayout"` or `data-param-key="obstacleAmount"` exists on a touch tier. Every other control is built as today.
4. Nothing else. The frozen oracle and its config exist already; add nothing inside the markers.

## Constraints

- The desktop tier is unchanged: a click drops a boulder and hands the flock to the CPU kernel, the field is saved and restored on reopening, Clear boulders returns the flock to the GPU, the boulder tools and both Obstacles controls are present, and a saved obstacle layout opens. The oracle asserts each.
- The openings cards 169, 196 and 197 landed do not change: desktop 28000 boids on 1733x945, tablet 21000 on 1366x906, phone 5000 on 393x574, each on `gpu-boids`; tablet with `?simulationRenderer=cpu` 7000 on 786x521.
- `src/sims/boids/kernel.ts`, `src/app/boidsGpu.ts`, `src/app/webglRenderer.ts`, `src/app/renderer.ts`, `src/app/persistence.ts` and `src/app/pointerImpulse.ts` are not modified. The kernel keeps its obstacle parameters and editor; the gate is in the app layer.
- No other sim's controls, pointer handling or About text changes.
- `docs/INTERFACE.md` does not change. No absolute home-directory paths in committed files.

## Checks

- green: npm run verify
- red: BOIDS_OBSTACLES=208 npx playwright test -c e2e/boids-obstacles-desktop-208.config.ts
- green: scripts/check-contract-test-gate.sh --verify-card docs/stages/208-boids-obstacles-desktop-only.md

## Acceptance criteria

The verifier checks each criterion except those declared in `Operator criteria`. Failure of any criterion assigned to the verifier is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with zero failures. Base `e7ee282ab` plus this card and oracle, 2026-12-10, host seat: exit 0; 674 tests, 520 pass, 0 fail, 154 skipped (a baseline note, not a total to match).
2. Worker and verifier: `BOIDS_OBSTACLES=208 npx playwright test -c e2e/boids-obstacles-desktop-208.config.ts` passes all 8 tests with no skips (the config starts its own Vite server on 127.0.0.1:5298). Base `e7ee282ab`, 2026-12-10, host seat, headless Chromium: exit 1, 1 passed (the desktop test), 7 failed, 0 skipped. The two "no obstacle controls" tests fail at "no Obstacle layout control" (1, not 0); the two "saved earlier" tests and the two "saved obstacle layout" tests fail at "GPU stepping engages" (`data-simulation-renderer` null, the operator's iPad fault reproduced); the CPU-kernel test fails at "no Obstacle layout control". All 8 skip without the flag. The oracle holds, per tier: on the tablet and the phone the page opens on `gpu-boids` at its opening grid and count; no element carries `data-param-key="obstacleLayout"` or `obstacleAmount` while `boidCount` and `visualRadius` do; no `.boids-obstacle-tools` element exists and no text on the page matches boulder or breakwater; after two touch taps, a mouse click, a 600 ms hold followed by a drag and a further click on the canvas the page is still on `gpu-boids`, the engine handle reports the whole flock (`count`) and goes on stepping (`steps` rises over a second), nothing is stored under `el:custom-obstacles:boids`, and reopening is on the GPU; with a boulder field saved by a real desktop session placed in storage the page opens on the GPU and the stored string is byte-equal afterwards; with `{"obstacleLayout":"rocks","obstacleAmount":0.8}` stored the page opens on the GPU at the tier's opening, and after the boid count is then set to 4000 (which re-reads storage and re-seeds) the engine holds 4000 boids and goes on stepping; on the tablet with `?simulationRenderer=cpu` the same controls are absent, gestures store nothing and the iteration readout advances. On the desktop a click saves a boulder and leaves `gpu-boids`, reopening restores it with the stored field unchanged, Clear boulders returns `gpu-boids`, the tools and both controls are present, and a stored `rocks` layout opens selected and off the GPU.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/208-boids-obstacles-desktop-only.md` exits 0.
4. Verifier, reading the diff, one sentence each; named cases: (a) on a touch tier the kernel's obstacle editor is reached from no handler in `simView.ts` (place rock, place capsule, remove, clear, import, restore); (b) a preset session on a touch tier applies neither the snapshot's `obstacleLayout` nor its `customObstacles`; (c) the tier is read once, from the existing `tier` value, not re-read on resize; (d) on the desktop tier every changed branch takes the path it took before; (e) on a touch tier neither a parameter change, the panel's Reset to defaults nor the transport's Reset can bring a stored `obstacleLayout` back into the params the kernel is seeded with. These five named cases are the whole of this criterion, superseding the count above. The verifier builds no fixture and runs no scenario of its own for this criterion; anything further it finds goes in `additional_findings` as a proposed follow-up with its reproduction, and fails the stage only if it breaks a listed case or another criterion.
5. Verifier, scope: `git status --porcelain --untracked-files=all` and `git diff --name-only "$dispatch_base" HEAD` show, apart from the `state` path the dispatch creates, only files in Path claims. No frozen block changes.
6. Operator, on his iPad after landing: Boids on the plain page, tapping and dragging on the canvas, stays smooth; he reports the fps the panel shows. This is the first reading of the GPU path's speed on an iPad and may itself show the tablet opening needs retuning, which would be a separate card.

## Contract test

- **Test file:** e2e/boids-obstacles-desktop-208.contract.spec.ts
- **Oracle command:** `BOIDS_OBSTACLES=208 npx playwright test -c e2e/boids-obstacles-desktop-208.config.ts` (all 8 skip without the flag)
- **Assertions digest:** sha256:e41b60d3c2ff89795ef84d6f2302be3ebdc83d7a39127729da9c860f01eba416
- **Oracle proof:** red on base `e7ee282ab` as recorded under criterion 2: 7 of 8 fail for the card's reason, and the desktop regression test passes, which is the witness that the gestures, selectors and storage keys the touch-tier cases rely on are real (a click does save a field and leave the GPU; the tools element and both controls do exist). No reference implementation was built: the change is a gate on existing branches and the card names no risk that needs one. Not covered by a frozen case, by decision: a preset session on a touch tier (criterion 4b, by reading).

## Out of scope

Obstacle steering on the GPU engine; any frame-rate criterion; the tablet and phone opening grids and counts; machine-adaptive quality; the flocking rule, presets, colours, trails, bloom; the kernel and its schema; deleting or migrating stored boulder fields, layouts or layout slots; the saved-presets validator; other sims; thumbnails; the frozen 168, 169, 196 and 197 oracles; `HANDOFF.md`, `CLAUDE.md`; the publish scripts, any deploy, any push, and anything in promo-flow.

## Budget

- **Worker wall-clock:** 60 minutes
- **Verifier wall-clock:** 40 minutes
- **Spend basis:** 6M per attempt. That is an estimate of 2.5M worker and 3.5M verifier tokens including cached reads; this repo's recent medians are 1.9M and 1.3M, and both seats run an eight-test browser oracle.

## Risks

- **The GPU path's speed on an iPad is still unmeasured.** Every iPad reading so far was taken with boulders present. Criterion 6 is the first look; this card does not promise a frame rate.
- **A stored obstacle layout may be dropped from storage on a touch tier.** Values are stored as differences from the opening defaults, so the next parameter change there may rewrite `el:values:boids` without it. Accepted; not asserted.
- **A touch laptop reports a fine pointer** and is the desktop tier, so it keeps boulders. Unchanged tier rule.

## Dispatch envelope

Return the exact commands and exits, the counts from criteria 1 and 2, and the files changed. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Write the envelope to `state/envelopes/208-boids-obstacles-desktop-only.json` with `stage_id`, `status`, `deliverables`, `notes`, `worker_identity`. Workers make no commits.

## Family-specific notes

Run browser checks headless (WebGL2 works headless on this machine through ANGLE Metal; the Playwright config already passes `--use-angle=metal --enable-gpu`). Both roles need a browser, and this card declares Requires GUI. The oracle's config starts its own Vite server on 5298 from the run worktree; check `lsof -nP -iTCP:5298 -sTCP:LISTEN` first and stop only a server you started. Never use 5173 or 5174. Do not edit a source file while a Playwright run is using the dev server: Vite reloads the page under the test. Running the acceptance commands writes git-ignored output (`.test-build/`, `dist/`, `test-results/`); that is expected and is not a change to the tree. The oracle emulates tablets and phones with Playwright contexts (coarse pointer through `hasTouch` and `isMobile`); it cannot measure an iPad's speed, and nothing here asks you to.

## Readiness review

Preparation receipt: interview (four operator decisions, recorded in Metadata), frozen oracle with base red, claims closure, strict lint, card-test and one cross-family cold read; no reference implementation. Cold read by GPT-6.2 Sol, read-only, 2026-12-10: it found no frozen assertion a correct implementation could not pass. Folded in: the oracle now reads the engine handle's `count` and `steps` after the gestures and after a parameter change with a stored layout (re-frozen, old digest sha256:4c53f36aa4efbc33639a7e7157fc407d97342c22693399c651f6181cce84ebf3; the new assertions were probed on the base on the tablet and phone profiles, where the handle reported 21000 and 5000 boids stepping, then 4000 after the change); Update preset and a preset's obstacle amount are decided in Metadata; criterion 4 gains case (e). Left to criterion 4a by decision: touch-drag and removal gestures and a forced-CPU session with a saved field, which the oracle cannot observe without a kernel hook this card does not add. Its seat findings (a read-only seat cannot run the three commands) do not apply to the dispatched seats, which have workspace-write and Requires GUI; the card-test replay is the evidence. Claims closure: `obstacleLayout` is read by `simView.ts` (opening params, snapshot export), `controls.ts` (panel), `webglRenderer.ts` (`boidsGpuEligible`, through `params`, unchanged), `savedPresets.ts` (validator, out of scope) and `trialPresets.ts` (all Boids presets use `none`); the boulder field by `simView.ts` and `persistence.ts` (unchanged). No always-run test pins the obstacle controls on a touch tier; the frozen 196 and 197 oracles pin only schema defaults, which do not change.

## Recovery log

None yet.
