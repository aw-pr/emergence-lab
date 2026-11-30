# Stage card 183-builtin-presets-deep-link: a deep link with a built-in preset id opens that preset

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Verifier change:** GPT-6.2 Sol to GPT-6.1 Sol on the operator's fleet decision of 30 November 2026.
- **Base branch:** dev
- **Run branch:** autometta/183-builtin-presets-deep-link
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Path claims:** src/app/simView.ts, src/app/presetLibrary.ts
- **Dispatch:** serial
- **Pairing rationale:** a small, fully specified change to how one route resolves, in code that already handles personal and trial presets the same way; the Opus 5.5 worker tier lands this kind of TypeScript change first time. The verifier is the cross-family Codex coding tier: the acceptance is a frozen headless Playwright contract reading parameter values and page text, plus a diff read. Nothing here needs a look judged.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-27; findings folded in.
- **Decided (orchestrator, 2026-11-27, for the operator to revisit):** (1) Lookup order when ids clash: a personal preset saved in this browser, then a trial preset, then a built-in preset of the route's sim, so every link that resolves today resolves the same way. (2) A built-in id resolves only on the route without a variant (`#/<slug>?preset=<id>`); on a variant route it shows "Preset unavailable", because the Strange Attractors and Clifford and de Jong presets choose their own attractor and would contradict the variant in the path. (3) Ids match exactly, case included. (4) The page opens as a preset session, as a trial link does. Parameters follow one rule, the one the Kernel preset select already applies (`applyParams` in `src/app/controls.ts`): each key the preset gives takes the preset's value, and every other schema key takes the kernel's schema default. The opening overrides (`defaultParamOverridesFor`, `tierParamOverridesFor`) do not survive for keys the preset leaves out, exactly as when a visitor chooses the preset by hand; for example Lorenz's Classic butterfly opens with `cycleSpeed` 0.05, not the plain visit's 0.08. Colour, display and playback settings and auto-cycle are the sim's opening defaults. The grid is the sim's default grid treated as a default, not as a choice, so a CPU fallback withdraws it exactly as on a plain visit (Gray-Scott on the CPU opens at High, not Ultra); the reader's stored grid is neither read nor written. The presets panel says "Built-in preset: <label>. Changes stay in this session until you save a copy." (6) "Nothing saved" means: no write to the saved-preset library (`el:saved-presets:v1`) or to the per-sim stores of parameter values, slider bounds, grid quality, render options or obstacle layouts (`el:values`, `el:bounds`, `el:resolution`, `el:render`, `el:custom-obstacles`, `el:custom-obstacle-layouts` and their per-sim keys). Interface preferences, such as which panel sections are open (`el:sections`) and the controls-discovered flag, are outside this rule and may be written as on any visit. (5) The Kernel preset select is not changed by this card; it shows "Kernel default" during a built-in session, as it does during a trial session today.

## Surfacing concern

The operator publishes each sim as a live page that a Substack post links to, and a post needs to link a particular built-in preset, for example Gray-Scott's Mitosis. Today `#/gray-scott?preset=mitosis` shows "Preset unavailable".

How the route resolves today: `parseHash` (`src/app/router.ts`) puts the `preset` query value in `presetId`; `renderSimView` (`src/app/simView.ts`, near line 220) calls `resolveSavedPreset(id)` (`src/app/presetLibrary.ts`), which looks in the browser's personal store (`savedPresetStore`, `src/app/savedPresets.ts`) and then in `trialPresets()` (`src/app/trialPresets.ts`), and nowhere else. Any miss, or a hit whose snapshot names another slug or variant, throws, and the catch renders the "Preset unavailable" section with the message "This preset is missing or does not match this route. Choose another preset or save a new configuration." and a link to `#/presets`.

Built-in presets are the `PRESETS` table in `src/app/presets.ts`, read through `presetsFor(slug)`; they are partial parameter sets (`{ id, label, params }`) that the Kernel preset select in `src/app/controls.ts` applies with `applyParams`: every schema key takes the preset's value or, where the preset has none, the schema default. Their ids are unique only within one sim (`maze` and `classic` each occur twice), so a lookup must be by the route's slug. A resolved personal or trial preset becomes `snapshot`, which switches the view into a preset session (`presetSession: true` on `ControlsPanel`, so nothing persists) and seeds parameters, colours, display, resolution, playback rate and auto-cycle. That path is what a built-in link should reuse.

Personal ids are random UUIDs and trial ids start with `trial-`, so in practice no id clashes with a built-in one; the order still has to be stated, and a hand-edited or imported store can hold any id.

## Objective

`#/<slug>?preset=<id>` opens the sim with that built-in preset when `<id>` is one of `presetsFor(<slug>)` and no personal or trial preset has that id. Everything that resolves or fails today behaves as today.

## Inputs (read these in your own context)

- `src/app/simView.ts` (`renderSimView`: the preset block near line 220, `factoryParams`, the `snapshot` branches from near line 445 to 510, the `cpuFallbackPreset` withdrawal near line 535 (and `qualityProfileFor` in `src/app/qualityProfiles.ts`), `presetSession`, and the presets panel status near line 814)
- `src/app/presetLibrary.ts` (`resolveSavedPreset`)
- `src/app/presets.ts` (`presetsFor`, `ParamPreset`)
- `src/app/trialPresets.ts` (how a trial snapshot is built from a partial parameter set)
- `src/app/savedPresets.ts` (`PresetSnapshot`, `defaultDisplayOptionsFor`, `speedProfileFor`)
- `src/app/controls.ts` (`buildKernelPresetRow`, to see what choosing a preset does)
- `src/app/router.ts`
- `e2e/builtin-presets-183.contract.spec.ts` and `e2e/builtin-presets-183.config.ts` (the frozen oracle; read, do not edit)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `src/app/simView.ts`, and `src/app/presetLibrary.ts` only if the lookup reads better there (worker's choice; both are claimed): when the personal and trial lookups find nothing and the route has no variant, look the id up in `presetsFor(slug)`. On a hit, open the view as a preset session from a snapshot whose parameters are the kernel's schema defaults with the preset's `params` over them (decision 4: the Kernel preset select's rule, not `factoryParams`), and whose colour options, display options, playback rate and auto-cycle are the sim's opening defaults (`defaultColourOptionsFor`, `defaultDisplayOptionsFor`, `speedProfileFor(slug).initial`, auto-cycle on only where the kernel supports it). The grid starts at the quality profile's default and is not treated as a chosen grid, so the existing `cpuFallbackPreset` withdrawal still applies (today a snapshot's resolution counts as chosen, near line 500, which is right for personal and trial presets and wrong here). The presets panel status reads exactly `Built-in preset: <label>. Changes stay in this session until you save a copy.` and the page title is the sim's name, as for any other preset. On a miss, the "Preset unavailable" section renders exactly as today. "Save preset" during a built-in session saves a personal copy, as it does for a trial; "Update preset" is not offered.

A throwaway reference that passed the oracle needed about twenty-two changed lines in `src/app/simView.ts` alone; if the change grows much beyond that, stop and say why in the envelope.

## Constraints

- Lookup order: personal, then trial, then built-in (decision 1). A personal or trial preset that resolves today resolves the same way, including when its id equals a built-in id.
- A built-in id resolves only on `#/<slug>?preset=<id>` for its own slug, never on a variant route or another sim's route, and only by exact id (decisions 2 and 3).
- A built-in session writes nothing to the stores named in decision 6: after it, a plain `#/<slug>` opens at that sim's usual opening values. Interface preferences are outside this rule.
- Personal and trial deep links keep today's behaviour exactly, including their stored grid counting as chosen.
- No change to any preset's id, label or parameters, to `src/app/presets.ts`, `src/app/trialPresets.ts`, `src/app/savedPresets.ts`, `src/app/router.ts`, `src/app/controls.ts`, the saved-preset storage format, the presets library page or any default.
- The site-embedded view (`presetsEnabled: false`) has no presets panel, so it shows no status line; the parameters still apply there. Do not add a panel to it.
- British English, no em dashes or en dashes, repo-relative paths only, in code comments and the envelope alike.
- Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with 0 failures. Planning base `4a270fcf4`, 2026-11-27: exit 0, 526 tests, 443 pass, 0 fail, 83 skipped. This card adds no unit test; oracles of other cards queued ahead of it add skipped tests, so judge the exit and the failure count, not the totals.
2. Worker and verifier: `PRESET_183=1 npx playwright test -c e2e/builtin-presets-183.config.ts` passes all 6 tests with no skips (the config starts its own Vite server on 127.0.0.1:5283 with `--strictPort` and refuses one already listening; viewport 1440x900). Planning base `4a270fcf4`, 2026-11-27: 2 pass, 4 fail. All four failures are the intended red: each fails at its first deep-link check that the sim opens (the page is "Preset unavailable", so `.sim-view__canvas` is not found); in the Lorenz and CPU-grid tests the plain-visit half runs first and passes on the base, which confirms their literals. "Unknown id, another sim's id and a variant route" and "a saved preset with the same id still wins" pass on the base and must keep passing. Without the flag all 6 skip. The oracle checks: Mitosis's `Du`, `Dv`, `F` and `k` on the deep link, every parameter control and the grid equal to a fresh `#/gray-scott` with Mitosis chosen from the Kernel preset select, the exact status line, no "Update preset"; Lorenz's Classic butterfly with `cycleSpeed` 0.05 and every control equal to a fresh `#/lorenz-attractor` with Classic chosen; with `?simulationRenderer=cpu` the link opening Gray-Scott at High, the plain visit's CPU fallback grid; Lenia's Living labyrinth; after two built-in links no key from decision 6 in local storage, and a plain `#/gray-scott` still at `F` 0.018 and `k` 0.0487; "Preset unavailable" (heading, message, Presets link, no canvas, title) for an unknown id, another sim's id, a differently cased id and `#/lorenz-attractor/rossler?preset=classic`; and a stored personal preset with id `mitosis` winning with its own values and status.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/183-builtin-presets-deep-link.md` exits 0: it checks this card's named oracle and its digest whatever else has changed. Planning base, 2026-11-27: exit 0.
4. Verifier, by reading the diff: the built-in lookup runs only after both the personal and the trial lookups miss, is keyed by the route's slug, and the built-in path reuses the existing preset-session branches rather than a second copy of them. One sentence of evidence each.
5. Verifier scope: apart from the `state` path the dispatch creates, only the claimed files change: `src/app/simView.ts` and, if used, `src/app/presetLibrary.ts`. No frozen block changes. Every check in this card reads; none asks the verifier to edit a tracked file or run a git command that writes.

**Finish line (operator's fleet instruction, 30 November 2026).** Criterion 4 is judged by reading the code, diff or text for the items it names, one sentence each: the verifier builds no fixture and runs no input, viewport or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the worker's tests. These cases are the whole of criterion 4; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** e2e/builtin-presets-183.contract.spec.ts
- **Oracle command:** `PRESET_183=1 npx playwright test -c e2e/builtin-presets-183.config.ts` (all 6 skip without the flag)
- **Assertions digest:** sha256:20b7a223a2c319705a696f303af361d12683af57a993817fff68f6d152f1cecc
- **Oracle proof:** on `4a270fcf4` with the flag, 4 of 6 fail at "the sim opens" on their deep link (`.sim-view__canvas` not found: the route renders "Preset unavailable"), and the two regression tests pass, which also proves the hand-built personal preset fixture is accepted by the store's validator. Without the flag all 6 skip. Positive side: a throwaway reference in a scratch worktree outside the repo (18 lines added and 4 changed in `src/app/simView.ts`: the built-in lookup after a miss on a route without a variant, a snapshot from `defaultParamsFromSchema` plus the preset's parameters and the sim's opening defaults, the grid not counted as chosen, and the status line) passed 6 of 6 in 25.4 s and typechecked. The same reference switched to `factoryParams` and a chosen grid failed exactly the two tests added after the cold read: Lorenz `cycleSpeed` read 0.08 against 0.05, and the CPU grid read `ultra` against `high`. The parameter literals are the shipped `PRESETS` values and the Gray-Scott, Lorenz and Lenia defaults, read from `src/app/presets.ts`, `src/app/simView.ts` (`defaultParamOverridesFor`), `src/sims/gray-scott/model.ts`, `src/sims/lorenz-attractor/kernel.ts` and `src/sims/lenia/kernel.ts`. The reference was not committed.

## Out of scope

Changing any preset, adding presets, listing built-in presets on the presets library page (`#/presets`), selecting the preset in the Kernel preset select, deep links for variant routes, the router's syntax, the site-embedded chrome, any other sim's kernel, defaults, presets or thumbnails, `docs/INTERFACE.md`, the publish scripts (`publish:site`, `deploy`) and anything in promo-flow. Nothing in this card publishes, deploys or pushes; the Substack links work once the operator next publishes the site.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** about 10M tokens an attempt (Opus worker median 7.3M, Sol verifier median 2.6M, from this repo's cost log), five attempts at most.

## Dispatch envelope

Write `state/envelopes/183-builtin-presets-deep-link.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes` and `worker_identity`. Return the exact commands and exits, the oracle's per-test results, the size of the diff and where the lookup lives. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Workers make no commits.

## Family-specific notes

Both roles need a browser, and this card declares Requires GUI. Run browser checks headless by default (WebGL2 works headless on this machine through ANGLE Metal). Go headed only if a criterion cannot be met headless, and batch such checks into one launch. Start your own Vite server on the port this card names with `--strictPort`; never reuse or stop a server you did not start, and never use 5173 or 5174.

The operator's look server on port 5174 serves the primary checkout; leave it alone. The oracle's config starts its own server on 5283 from the run worktree; check `lsof -nP -iTCP:5283 -sTCP:LISTEN` first and stop only a server you started. Headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the Playwright config already passes them. Do not edit a source file while a Playwright run is using the dev server: Vite reloads the page under the test. The machine may be heavily loaded; the oracle allows 120 s a test and 30 s an expectation, and nothing in it is timed.

Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/183-builtin-presets-deep-link/`); that is expected, is not a change to the tree, and both seats may do it.

## Readiness review

Baselines on `4a270fcf4` on 2026-11-27: `npm run verify` exit 0 (526, 443, 0, 83); the oracle 2 of 4 red for the stated reason and 4 skipped without its flag. Claims closure: `resolveSavedPreset` has one caller (`renderSimView`); `presetHref` and the presets library build links only for personal and trial presets and are untouched; `mount.ts` passes `presetId` for both the standalone and the site-embedded view, so the embedded `/labs/run#/<slug>?preset=<id>` page gets the same parameters without the status line. How a spec reads applied parameters: every parameter control carries `data-param-key` (`src/app/controls.ts`), and its value is the applied value (`exactSliderStep` keeps off-step preset values such as Mitosis's `F` 0.0367 exact), the same hook card 157's and card 150's oracles use.
