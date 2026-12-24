# Stage card 224-mandelbrot-opens-cascade: Logistic Mandelbrot opens on the Cascade preset

## Metadata

- **Authored:** 2026-12-24
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Sonnet 5.6 <claude-sonnet-5-6@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** medium
- **Verifier effort:** medium
- **Base branch:** dev
- **Run branch:** autometta/224-mandelbrot-opens-cascade
- **Path claims:** src/app/presets.ts, src/app/simView.ts, src/app/controls.ts
- **Dispatch:** serial
- **Requires GUI:** true
- **Worktree dependencies:** local-copy
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** A change of about 40 lines across three app files with exact, frozen criteria, so a coding-tier worker at medium is enough. Sol 6.1 reruns the browser contract and the regressions on the same Metal host and reads the diff from the other family. The operator chose this pair on 2026-12-24.
- **Open decisions:** none

## Surfacing concern

The operator asked on 2026-12-24: "can you set the kernel defaul to cascade", then chose "Mandelbrot opens on Cascade" and, told that changing the Kernel default itself would move what the hybrid contracts of cards 210 to 221 inherit, asked: "write the card for the narrower version". Today a visitor with nothing saved opens on the Kernel default and the Kernel preset menu reads "Kernel default" (`src/app/controls.ts`, `buildKernelPresetControl`; `src/app/simView.ts`, where `factoryParams` seeds `restorePersistedParams`).

His four answers the same day, each to a question put with these options:

- Reset: "Cascade". Reset to defaults returns to the Cascade opening and the menu shows Cascade. The Kernel default entry stays and still gives today's settings.
- Saved settings: "Keep saved settings". Only a visitor with nothing saved for this simulation opens on Cascade.
- Where: "Everywhere". Desktop, tablet and phone, the standalone app and the site embed, with hybrid geometry and the tablet's lighter settings kept.
- Seats: "Sonnet worker, Sol verifier".

## Objective

A visitor with no saved settings for Logistic Mandelbrot opens it on the existing Cascade preset, with the Kernel preset menu showing Cascade, and Reset to defaults returns there. Everything a visitor has saved, every preset link, the Kernel default entry and every other simulation behave as they do today. `OPENS_224=1 npx playwright test -c e2e/opens-cascade-224.config.ts` shows it.

## Visual goal

On a first visit the sheets build as today, drawn in the Cascade preset's single colour. The sweep marker travels along the real axis and the period-doubling reveal counts up to 48 plotted iterations over about 18 seconds. Nothing flashes through the Kernel default's colours first.

## Inputs (read these in your own context)

- `src/app/presets.ts`: the `logistic-mandelbrot` presets and `presetsFor`.
- `src/app/simView.ts`: `renderSimView` from the `loadedPreset` lookup to the `ControlsPanel` construction (`snapshot`, `factoryParams`, `restored`, `params`), and `defaultParamOverridesFor`.
- `src/app/controls.ts`: the `ControlsPanel` options and constructor, `buildKernelPresetControl`, `persistParams`, `resetToDefaults`, `applyParams` and `restorePersistedParams`.
- `src/app/persistence.ts` (`loadValues`, `saveValues`, `clearValues`) and `src/app/paramPersistence.ts` (`encodeStoredValues`).
- `src/app/renderer.ts`, `prepareOrbit3dAnimations` and `advanceOrbit3dAnimations`: the running reveal rewrites `plottedIterations` and `cascadeReveal` in the panel without saving them.
- `e2e/opens-cascade-224.contract.spec.ts` and `e2e/opens-cascade-224.config.ts`.

Do not read anything else unless you need to; keep your context lean.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `src/app/presets.ts` names the preset a simulation opens on: `logistic-mandelbrot` opens on its `cascade` preset. The opening values come from that preset entry. Do not copy its numbers anywhere.
2. `src/app/simView.ts` uses the opening preset when, and only when, the route carries no `preset` query, the simulation has no variant in the route, and no saved settings exist for the simulation. Opening values are the factory values with the preset's values over them and the device tier's overrides over those. With saved settings present the starting values are computed exactly as today.
3. `src/app/controls.ts` shows the opening preset in the Kernel preset menu when the panel opened on it, sends Reset to defaults to the opening preset's values and menu entry where a simulation has one, and keeps the Kernel default entry, the saved-settings format and `defaultParams` as they are.

No new test file is needed. The frozen browser contract and the existing unit tests are the evidence.

## Constraints

- "No saved settings" means the `el:values:logistic-mandelbrot` item is absent from local storage. Any stored item, including one holding only the format marker, counts as saved settings and opens as today.
- Opening the simulation, and the reveal running to its end, write nothing to local storage.
- Saved values stay recorded against the Kernel default, as `persistParams` does today. A visitor who opens on Cascade and changes one setting must reopen on Cascade with that change.
- Do not change the kernel's parameter schema, the Cascade preset's values, `defaultParamOverridesFor`, the tier overrides, the storage key or format, the gallery thumbnail, the About text or any renderer file. No migration of saved settings and no new URL switch.
- A `?preset=` link, a preset session's own Reset, and every simulation without an opening preset behave as on the base.
- Do not edit any file under `e2e/` or `docs/stages/`. The frozen contracts of earlier cards keep their bytes.
- Run each browser suite in the foreground, one at a time, on its own port. Do not wait on a background job or use a sleep to wait for one. Do not stop a server you did not start.

## Checks

- red: OPENS_224=1 npx playwright test -c e2e/opens-cascade-224.config.ts
- green: npm run typecheck

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Sol runs `OPENS_224=1 npx playwright test -c e2e/opens-cascade-224.config.ts` on headless Chromium Metal: 11 passed, none skipped, exit 0. The eleven cases are the whole of this criterion: C1 desktop and tablet (nothing saved opens on Cascade, the sweep runs in the renderer, the reveal ends on 48, nothing is saved), C2 (Reset returns to Cascade and a reload agrees), C3 (the Kernel default entry gives today's settings and survives a reload), C4 (a change made on Cascade survives a reload), C5 twice (saved settings open as today), C6 (a preset link opens its own preset), C7 twice (Mandelbrot and Gray-Scott still open and reset on Kernel default) and C8 (the site embed opens on Cascade). On the base 6 fail and 5 pass.
2. Sol runs `npm run typecheck` (exit 0) and the Regression commands, and reports each command with its exit and its passed, failed and skipped counts.
3. Sol reads `git diff --stat <dispatch-base> HEAD`, the diff and `git status --short`: only the three deliverables changed, the opening values are read from the `cascade` preset entry, and no line writes saved settings on opening. Sol then opens `#/logistic-mandelbrot` once in a fresh browser profile on a local Vite server and saves one screenshot taken after the reveal has ended to `state/evidence-224/opening.png`: it shows the sheets in the Cascade preset's single colour with the sweep marker on the real axis. This look and the diff reading are the only manual cases. Anything further Sol finds goes in `additional_findings` as a proposed follow-up with its reproduction, and fails the stage only when it breaks a listed case or another criterion.

## Regression

Sol and the worker run `npm run verify` (exit 0; on the base the unit run reports 564 passed, 0 failed, 186 skipped). Sol also runs, one at a time, each on a server its own config starts with reuse off:

- `HYBRID_221=1 npx playwright test -c e2e/hybrid-startup-221.config.ts` (port 5421): 2 passed. Card 221's contract opens the bare route, so after this card it measures the Cascade opening.
- `npx playwright test -c e2e/smoke.config.ts -g "ogistic|kernel preset select|controls info popup"` (port 5291): 8 passed and 1 failed, the same as the base. The one failure, "logistic-Mandelbrot reports and completes the GPU cloud path" (expected `gpu-sampled`, received `cpu-sampled`), is red on the base and stays outside this card.
- `SORTING_206=1 npx playwright test -c e2e/self-sorting-gpu-206.config.ts` (port 5306), which exercises the saved-settings restore this card edits.

Any other failure in these commands fails the stage. The hybrid contracts of cards 210 to 220 set saved settings before opening, and C5 freezes that such settings open as today, so they are outside this acceptance set. `PRESET_CONTRACT=150 npx playwright test -c e2e/presets-150.config.ts` is left out: on the base 6 of its 14 cases fail (four on a 180-second click timeout, one count, one `git diff` buffer overflow), so it cannot show a regression here. C6 freezes the preset link instead.

## Contract test

- **Test file:** e2e/opens-cascade-224.contract.spec.ts
- **Assertions digest:** sha256:b592a5434c7d364ed7905558395d2fe3ddd6da84bc37bd089f43dc5558690401
- **Oracle command:** `OPENS_224=1 npx playwright test -c e2e/opens-cascade-224.config.ts`
- **Oracle proof:** On `698415bd2` the command exits 1 with 6 failed and 5 passed. C1 desktop, C1 tablet, C2, C3 and C8 fail at the Kernel preset menu (expected `cascade`, received `__default__`) and C4 at "Cascade values". C5 twice, C6 and C7 twice pass: they freeze what must not change. See Readiness review for the positive and negative controls.

## Out of scope

Changing the Kernel default or the Cascade preset. Opening any other simulation on a preset. The menu's value on a later visit with saved settings, which stays as today. Saved presets, the Presets page, thumbnails, the gallery, About text, Promo Flow and its lab cards. Republishing the lab to the site, a release, a push to `main` or `publish`. The host, quota settings and the queue.

## Budget

- **Worker wall-clock:** 45 minutes
- **Verifier wall-clock:** 60 minutes
- **Spend basis:** 6M tokens per attempt including cached reads, about 2.5M worker (three files, of which `simView.ts` and `controls.ts` are about 2,000 and 1,500 lines, and one four-minute browser suite) and 3.5M verifier (the contract, four regression commands, the diff and one look). The comparable landed card is 212-hybrid-cull, an 85-line port with three browser suites, which measured 22.2M over two attempts (worker 6.6M, verifier 15.2M, referee 0.4M); this card is smaller and runs at medium effort. The default three-times loop allowance applies. No metered top-ups.

## Dispatch envelope

Write `state/envelopes/224-mandelbrot-opens-cascade.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command with its exit and its passed, failed and skipped counts. Missing evidence cannot earn PASS. Commit the code before the envelope. No push, release or publish by the worker.

## Family-specific notes

The GUI seat uses Chromium Metal through the card's own server config on port 5424. Check `lsof -nP -iTCP:5424 -iTCP:5421 -iTCP:5291 -iTCP:5306 -sTCP:LISTEN` before a browser suite and do not stop a server that is already there. The worker runs the Checks and `npm run verify` and records the results. Sol reruns them, runs Regression and reads the diff. No operator criterion: the operator looks at the opening in his own browser after landing.

## Readiness review

Prepared on 2026-12-24 on this Mac, headless Chromium Metal, base `698415bd2`. The host was busy throughout (load averages 24 to 28 from system indexing and backup), so no timing figure here is a reference.

What the base does today, found while freezing the test: saved values are stored as differences from the Kernel default (`persistParams`), so an item holding only the format marker means "saved, all at the Kernel default". The reveal belongs to the renderer: once the geometry is ready it sets `plottedIterations` to 1, counts it up to `sampleCount` and then switches `cascadeReveal` off, syncing both to the panel without saving them. The frozen cases therefore read those two keys through the reveal's end (48 on Cascade, 8 on the Kernel default) and never as fixed values. In hybrid geometry the Cascade preset builds in about the same time as the Kernel default (11.4 s against 11.1 s on desktop, 4.9 s against 4.1 s on the tablet viewport), with no page error.

Red on the base: `OPENS_224=1 npx playwright test -c e2e/opens-cascade-224.config.ts` exits 1, 6 failed and 5 passed, as Oracle proof records.

Positive control: a stand-in of 36 added lines across the three deliverables, in a disposable copy of the base and never committed, passes all 11 cases (exit 0). It is not a reference to port: it does not carry later changes to `factoryParams` (the self-sorting and CPU fallback paths) into the opening values, which the worker should handle properly.

Negative control: a second copy that applies the opening preset regardless of saved settings, preset links and simulation fails C5 twice, C6 and C7 twice, so the five cases that pass on the base do bite.

Regression rehearsal, each command on the base and on the stand-in:

| Command | Base | Stand-in |
| --- | --- | --- |
| `npm run typecheck` | exit 0 | exit 0 |
| `npm test` | 564 passed, 0 failed, 186 skipped | the same |
| `HYBRID_221=1 npx playwright test -c e2e/hybrid-startup-221.config.ts` | 2 passed | 2 passed |
| `npx playwright test -c e2e/smoke.config.ts -g "ogistic\|kernel preset select\|controls info popup"` | 8 passed, 1 failed | the same case fails the same way |
| `PRESET_CONTRACT=150 npx playwright test -c e2e/presets-150.config.ts` | 8 passed, 6 failed | 8 passed, 6 failed |
| `SORTING_206=1 npx playwright test -c e2e/self-sorting-gpu-206.config.ts` | not run | 10 passed |
| `SORTING_207=1 npx playwright test -c e2e/self-sorting-gpu-207.config.ts` | not run | 8 passed |
| `BOIDS_OBSTACLES=208 npx playwright test -c e2e/boids-obstacles-desktop-208.config.ts` | not run | 8 passed |

Card 221's contract stays green on the Cascade opening: the sheets still present before the first large point draw (desktop 5.9 s against 11.3 s, tablet 3.2 s against 4.8 s on the stand-in). Two of the stand-in's six presets-150 failures come from the copy itself, which is not a git checkout and lacks ignored sweep data.

Neighbour checks left out of Checks, with reasons. The picture, tissue, merging and self-sorting contracts of cards 203 to 205 reach `src/app/presets.ts` only through their own preset entries, which this card does not edit; `npm run verify` and C7 cover the lookup it adds. The 207 and 208 contracts passed on the stand-in and exercise the same restore line as 206, which Regression keeps.

Gaps. No phone-tier case is frozen: the phone takes the same code path as the tablet, with only `edgeGlow` overridden. The Safari and physical-device look is the operator's own, after landing. The gallery thumbnail still shows the Kernel default opening; changing it is out of scope.

Cold read: pending.
