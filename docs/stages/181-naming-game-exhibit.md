# Stage card 181-naming-game-exhibit: The naming game as a replay sim, registered, with essay and thumbnail

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Verifier:** GPT-6.2 Astra <gpt-6-2-astra@local>
- **Base branch:** dev
- **Run branch:** autometta/181-naming-game-exhibit
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Depends on:** 176-naming-game-harness
- **Dispatch:** stacked
- **Path claims:** src/sims/naming-game/kernel.ts, src/sims/naming-game/kernel.test.cjs, src/app/registry.ts, src/app/about.ts, src/app/presets.ts, src/app/renderModes.ts, src/app/colormap.ts, src/app/qualityProfiles.ts, tsconfig.test.json, docs/audits/2026-09-12-param-groups-before.json, e2e/smoke.spec.ts, essays/naming-game.md, public/thumbnails/naming-game.png, scripts/generate-thumbnails.mjs
- **Pairing rationale:** a new exhibit end to end (kernel, visual design of a categorical block grid, registration across shared app files, an essay that must state the science exactly) is high-complexity UI work, so the frontier Fable tier writes it. The verifier must judge a look pack against a Visual goal as well as run a Playwright contract, which is a look to judge: the frontier Codex tier, Astra, with a browser through Requires GUI.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-27; findings folded in.

## Surfacing concern

Card 176 (`docs/stages/176-naming-game-harness.md`) delivers a naming-game harness and recorded runs of local open models playing the game of Ashery, Aiello and Baronchelli (Science Advances 2025, arXiv 2410.08948): a homogeneous `qwen3:4b` population, a mixed population of four model families, and a committed-minority run. A kernel cannot call a model, so the visitor sees a replay. This card builds the `naming-game` sim that replays every recording in `tools/naming-game/recordings/` on the grid, registers it, and writes its essay, About text and thumbnail. It is idea 4 of `docs/plans/2026-11-26-levin-emergence-week.md`: "the controlled, measurable version of what Moltbook shows in the wild".

Read card 176's "Surfacing concern" for the paper as read on 2026-11-27 (population, pairing, pool, memory, payoff, prompt, convention, collective bias, committed minority, and that mixed populations are not in the paper) and its "The game as this harness plays it" for how a round is defined here. The essay states the science from those sections and the paper, not from memory.

Survey facts checked on `dev` (`4a270fcf4`) on 2026-11-27:

- Card 176 commits `src/sims/naming-game/recordings.generated.ts` (`NAMING_GAME_REPLAYS`, interface `NamingGameReplay`) and `src/sims/naming-game/recordingIndex.generated.ts` (`NAMING_GAME_RECORDINGS`: id, title, synthetic), built from the recordings folder by `scripts/build-naming-game-recordings.mjs`, sorted by id. The kernel imports them as `./recordings.generated.js` and `./recordingIndex.generated.js`: a kernel imports a sibling with a `.js` specifier (`src/sims/markus-lyapunov/kernel.ts:1-10` imports `../fractal/detail.js`), which `tsconfig.json` (Bundler), `tsconfig.test.json` (Node16) and Vite all resolve to the `.ts` file. Kernels never import from `src/app`.
- The renderer re-initialises the kernel on every parameter change (`Renderer.updateParams`, `src/app/renderer.ts:237`), so switching the view or the recording restarts the replay from round 0. That is accepted.
- A kernel with three channels is drawn as direct RGB from channels 0 to 2 by the generic fallback in `defaultColourOptionsFor` (`src/app/colormap.ts:356-360`, contrast 1.12), as Particle Life does with its own case at `colormap.ts:347-351`. Grid-mode slugs (`GRID_SLUGS`, `src/app/renderModes.ts:3`) are drawn with nearest sampling; every other slug gets the smooth presentation, which would blur block edges.
- The thumbnail painter steps a kernel 48 times by default (`src/app/thumbnail.ts:97`), less than one round of replay at the defaults; `STEPS_BY_SLUG` in `scripts/generate-thumbnails.mjs:28` overrides it per slug.
- A new catalogue entry fails `src/app/paramGroups.test.cjs` until `docs/audits/2026-09-12-param-groups-before.json` gains its key (`scripts/param-groups-snapshot.cjs` prints it). `src/app/presets.ts` is in `tsconfig.test.json`'s include list, so anything it imports must compile under Node16 (a `.js` specifier).

## Objective

A `naming-game` sim that replays a recorded naming-game run: one block per agent, coloured by the name it currently favours, or in a second view by its model family; rounds advancing with time; each pair lighting up as it plays. It reports the share of the population on the leading name (featured, so the v1.4.0 chart opens expanded once stage 170 lands) and the number of names in play. Every recording in the folder is selectable, one preset each, and a recording added to the folder later reaches the exhibit by re-running card 176's generator with no other edit.

## Visual goal

- **Target.** A dark background holding a tidy grid of separate, crisp, square-ish blocks, one per agent, with clear gutters between them, filling most of the canvas at every desktop aspect. In the name view each block wears a strong, clearly distinct colour for the name it favours; agents that have not yet played are a quiet grey. Early in the default mixed run the grid is a patchwork; as rounds pass one colour spreads until (if the run converged) nearly every block wears it. The pair currently playing is picked out by a bright frame inside its two blocks' edges, and the frame moves on several times a second at the default speed, so the eye can follow pairs meeting. In the family view the same grid shows four clearly distinct family colours (and a separate colour for committed agents in the minority run). The committed-minority preset opens, before any later pair has played, on three quarters of the blocks in the majority's colour (its agents start with a memory of `Q`) and a quarter in the committed colour (`M`), with only the first pair's play already shown, and then shows whatever happened next. Once a run has converged, a field of one colour is the science, not a defect. **Looping** (decided by the orchestrator, for the operator to revisit): the app turns auto-cycle on by default for a kernel with `isComplete()` (`src/app/simView.ts:503-510`), so a finished replay holds for 1.5 s (`CYCLE_HOLD_SECONDS`, `src/app/renderer.ts:41`) and restarts from round 0; switching "Auto-cycle runs" off keeps the final frame. No app change.
- **Failure looks** (any one is a FAIL even if every number passes): blocks blurred or soft-edged; blocks touching with no gutter, or squashed into slivers by the aspect; a field already uniform in the very first frame of a recording that starts with several names in play; no visible change in block colours across the whole replay of a recording whose names do change; two names still in play drawn in colours an observer cannot tell apart; a recording whose final rounds are not uniform drawn as if they were; no visible pair highlight, or one that flickers on every frame; the replay frozen, or racing to its end in a second or two; the family view looking the same as the name view; any text or label that calls the synthetic example a model run.

## Inputs (read these in your own context)

- `docs/stages/176-naming-game-harness.md` (sections "Surfacing concern", "The game as this harness plays it", the run table)
- `tools/naming-game/recording.schema.json`, `tools/naming-game/recordings/synthetic-example-8.json`, and the head of each other recording (`config`, `agents`, `summary`)
- the two generated modules card 176 writes into the sim's folder (its deliverables 9 and 10)
- `docs/INTERFACE.md` (v1.4.0, the metrics hook), `src/sims/lenia/kernel.ts` (a kernel's local interface copy), `src/sims/particle-life/kernel.ts` (a three-channel RGB kernel)
- `src/app/registry.ts`, `src/app/about.ts`, `src/app/presets.ts` (`PRESETS`, `presetsFor`), `src/app/renderModes.ts`, `src/app/colormap.ts` (`defaultColourOptionsFor`), `scripts/generate-thumbnails.mjs`, `scripts/param-groups-snapshot.cjs`
- `essays/lenia.md` (essay frontmatter and tone)
- `e2e/naming-game-181.contract.spec.ts` and `e2e/naming-game-181.config.ts` (the frozen oracle)

Do not read anything else unless you need to; keep your context lean.

## Intended path claims

src/sims/naming-game/kernel.ts, src/sims/naming-game/kernel.test.cjs, src/app/registry.ts, src/app/about.ts, src/app/presets.ts, src/app/renderModes.ts, src/app/colormap.ts, src/app/qualityProfiles.ts, tsconfig.test.json, docs/audits/2026-09-12-param-groups-before.json, e2e/smoke.spec.ts, essays/naming-game.md, public/thumbnails/naming-game.png, scripts/generate-thumbnails.mjs

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `src/sims/naming-game/kernel.ts`: `export class NamingGameKernel implements SimKernel` (the first function-valued export), then `export function agentBlocks(width, height, population)` and `export function selfTest(): boolean`. It declares its own local copy of the interface, including the v1.4.0 metrics members, and imports only the two generated modules. Behaviour, fixed by this card (the oracle tests each point):
   - `name` "Naming Game"; three channels, red, green and blue, each with range `[0, 1]`; `channelLabels` `["Red", "Green", "Blue"]`.
   - `paramSchema`: `recording` (enum; options exactly the ids of `NAMING_GAME_RECORDINGS`, in order; default `mixed-four-24`, a real model run), `colourBy` (enum `["name", "family"]`, default `name`), `roundsPerSecond` (number, default 1, min 0.25, max 8, step 0.25). Labels and `info` text are yours.
   - `metricSchema`: `[{ key: "leadingShare", label, range: [0, 1], featured: true }, { key: "distinctNames", label }]` (`distinctNames` not featured).
   - **Replay clock.** `init` sets the replay position p to 0 rounds. `step(dt)` adds `dt x roundsPerSecond` (a `dt` up to 0.25 s is applied in full). With P = population / 2, interaction k (0 to P-1) of round r, in recorded order, becomes visible once p >= r + k/P: both its agents take their choice from it, and the pair is lit while p < r + (k+1)/P. Once p >= the number of rounds, everything is visible and nothing is lit. `isComplete()` is true once p >= rounds + 2.
   - **Favoured name.** An agent's favoured name is its choice in its most recent visible interaction; before that, the committed name for a committed agent, `initialConvention` for others if the recording has one, and otherwise none.
   - **Metrics.** `leadingShare` is the largest number of agents favouring one name, divided by the population; `distinctNames` is the number of different favoured names (agents with none do not count).
   - **Drawing.** `agentBlocks` returns one `{ x, y, w, h }` per agent in integer grid cells: disjoint, inside the grid, separated by background gutters at least one cell wide, and covering at least 40% of the grid for 8 agents on a 160 by 100 grid with every block at least 5 by 5 cells. An unlit block is filled uniformly with its colour. A lit block keeps its colour at its centre and carries a frame on every cell of its outermost ring that differs from that colour by at least 0.2 in some channel. Name colours come from a fixed palette indexed by pool position (at least ten colours, pairwise at least 0.2 apart in some channel), the no-name grey is at least 0.2 from every name colour, and family colours (plus a committed colour) are likewise at least 0.2 apart. The same name keeps its colour for the whole replay.
   - Deterministic, no allocation in `step`, `readState` or `readMetrics`, every metric finite, as `docs/INTERFACE.md` requires.
2. `src/sims/naming-game/kernel.test.cjs` (optional, your own unit tests; it runs under `npm test`, so it must pass). Require the kernel from `.test-build/sims/naming-game/kernel.js`; the include glob already covers it, and the generated modules compile with it.
3. `src/app/registry.ts`: a `CATALOGUE` entry, slug `naming-game`, name "Naming Game", family "Language-Model Agents" (a new gallery group; decided by the orchestrator, for the operator to revisit), subtitle and description in plain words, `load` importing `../sims/naming-game/kernel.ts` like the others.
4. `docs/audits/2026-09-12-param-groups-before.json`: the `naming-game` key, as `scripts/param-groups-snapshot.cjs` prints it.
5. `src/app/about.ts`: an `ABOUT["naming-game"]` entry (history, maths, interaction) that cites Ashery, Aiello and Baronchelli, says the replays are recorded runs of local open models (naming them), says mixed-family populations are this lab's extension of the paper, and says the synthetic example is scripted agents, not a model run.
6. `src/app/presets.ts`: one preset per entry of `NAMING_GAME_RECORDINGS`, built from that list (imported as `../sims/naming-game/recordingIndex.generated.js`), never a hand-written list: id the recording id, params `{ recording: id }`, label from the title. A synthetic recording's label contains the word "synthetic"; no other label does. If the title of a real run contains it, change the label, not the recording.
7. `src/app/renderModes.ts`: `naming-game` in `GRID_SLUGS`.
8. `e2e/smoke.spec.ts`: `naming-game` added to `ALL_SLUGS`. Do not run that suite (it uses port 5173 and reuses any server there).
9. `essays/naming-game.md`: frontmatter `title`, `family`, `slug: naming-game`, `subtitle`, in that order, as `essays/lenia.md` has. It explains the game as the harness plays it (random pairing each round, the pool, each agent's memory of its own last five plays, the payoff, the prompt's content), what counts as a convention having formed, the paper's collective-bias finding and its committed-minority experiment with the 2% to 67% range, that this lab's mixed populations go beyond the paper, what the committed-minority replay showed (if it did not tip, say "within its 24 rounds, 12 population rounds", never that it cannot), which models played and how they were run (local Ollama, no API), what the visitor's controls do, and that the synthetic example is scripted. It cites arXiv 2410.08948 and Science Advances 11 (20), eadu9368 (2025), and may cite arXiv 2510.22422. British English, no em or en dashes.
10. `public/thumbnails/naming-game.png`, 640 by 400. Generate only this sim's thumbnail. If `scripts/generate-thumbnails.mjs` accepts `--only <slug>` and `--port <n>` (stage 190 adds them; it is queued ahead of this card), run `node scripts/generate-thumbnails.mjs --only naming-game --port 5281`. If it does not accept them, do not run the full generator: copy the script to a temporary file outside the repo, restrict its slug list to this sim, its server to this card's port and its output to a temporary folder, run that, and copy the one PNG into `public/thumbnails/`. Either way no other file under `public/thumbnails/` may change. With the temporary copy, point its root at the run worktree and import Playwright from the worktree's `node_modules` (for example through `createRequire` on the worktree's `package.json`), since a file outside the repo resolves neither by itself. Add `"naming-game": 600` (twenty seconds of replay: the painter steps at 1/30 s, `src/app/thumbnail.ts:129`) to `STEPS_BY_SLUG` in `scripts/generate-thumbnails.mjs` so the still shows a replay in progress; change the number if the frame is not representative, and say so.
11. Optional, only if needed: `src/app/colormap.ts` (a `naming-game` case, for example contrast 1, if the generic RGB fallback's contrast 1.12 makes two palette colours hard to tell apart) and `src/app/qualityProfiles.ts` (a smaller grid, if the default grid makes `readState` costly; blocks must stay crisp). `tsconfig.test.json` only if a module you add under `src/app` needs it.
12. The look pack: the oracle's third test writes `state/uat/181-naming-game-exhibit/look/` (00-page, 01-default-2s, 02-default-5s, 03-default-20s, 04-family-view, 05-mixed-four-committed-32-8s, 06-qwen3-4b-24-8s, 07-synthetic-example-8-8s). `00-page` is the whole page as a visitor sees it, taken before the oracle hides everything but the canvas (see "Canvas isolation" under Contract test); 01 to 07 are the canvas alone. The look pack must show, for the default mixed recording, an early mixed frame (01), a middle frame (03) and the settled final frame: the oracle cannot capture the last one reliably, so add `08-<id>-settled.png` for each real recording yourself (auto-cycle off, `roundsPerSecond` raised, or by waiting), as canvas-only frames taken the same way. Add any other frame you think the verifier needs, there, named in the envelope.

**Honesty rule.** A synthetic recording is never presented to a visitor as a model run. If one ships, it is labelled synthetic in its preset name and in the About text, and it is never the default.

**A recording added later** (card 187 adds six): its author re-runs `node scripts/build-naming-game-recordings.mjs`, which rewrites the two generated modules; the kernel's `recording` options and the presets follow with no other edit. Nothing in this card may hard-code the list of recordings.

## Constraints

- Kernels never import from `src/app`; the kernel imports only its two generated siblings.
- Do not edit anything under `tools/naming-game/`, `scripts/build-naming-game-recordings.mjs` or the two generated modules: they are card 176's. If a generated module is wrong, stop with a `partial` envelope.
- No other sim's kernel, defaults, presets or thumbnail changes; no other file under `public/thumbnails/` changes.
- Do not edit `docs/INTERFACE.md`, `src/app/types.ts` or any chart code (stage 170 owns the chart). No criterion here depends on stage 170.
- Do not edit these frozen files, though they pin the slug or thumbnail set and read red under their own flags (expected, `HANDOFF.md`): `src/app/openingDefaults.base.json`, `src/app/openingDefaults.contract.test.cjs`, `e2e/sandpile-definition.contract.spec.ts`, `src/app/sandpileOpening.contract.test.cjs`, `src/app/sandpilePalettes.contract.test.cjs` and their `.base*.json` fixtures.
- Do not edit a source file while a Playwright run or the thumbnail generator is using the dev server: Vite reloads the page under it.
- Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.
- British English, no em or en dashes in anything you add. No absolute home-directory paths.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with zero failures. Baseline on planning base `4a270fcf4`, 2026-11-27: exit 0; 526 tests, 443 pass, 0 fail, 83 skipped (a baseline note only; other cards add tests).
2. Worker and verifier: `NAMING_GAME=181 npx playwright test -c e2e/naming-game-181.config.ts` passes all 3 tests with no skips (its config starts its own Vite server on port 5281 with `--strictPort`, viewport 1440 by 900, 240 s a test, 30 s an expectation). Without the flag all 3 skip. Baseline on `4a270fcf4` plus this card's oracle: 3 fail (registration regex; `ENOENT` on `tools/naming-game/recordings`, which card 176 creates; the canvas never appears at `#/naming-game`). Once card 176 has landed the second test fails instead at the kernel import.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/181-naming-game-exhibit.md` exits 0 ("combined card and worktree check PASS"). `--worktree` alone exits 2 when the oracle is untouched, as it should be.
4. Worker and verifier: in the run worktree, `git status --porcelain public/thumbnails` prints exactly one line, `?? public/thumbnails/naming-game.png`. Baseline: prints nothing.
5. Verifier, scope: `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list, apart from the `state` path the dispatch creates, only paths in this card's Intended path claims (the tree is uncommitted: deliverables show as modified or untracked). The frozen block's digest equals the one below.
6. Verifier, look pack: open every PNG in `state/uat/181-naming-game-exhibit/look/` and judge it against the Visual goal; a frame showing a named failure look is a FAIL even though criterion 2 passed. Also open `public/thumbnails/naming-game.png` and judge it the same way. `00-page` is the full page before the oracle hides everything but the canvas, so it may show the About popover over the right of the stage and, if stage 170 has landed, the metrics chart; neither is required, and neither is a failure look. Judge the blocks in it only where nothing covers them.
7. Verifier, reading (what the oracle cannot reach): open `#/naming-game` at one other desktop aspect (for example 1280 by 1024) and confirm the blocks stay crisp, separate and square-ish; read the kernel's palette (at least ten name colours, pairwise distinguishable), that `step`, `readState` and `readMetrics` allocate nothing, and that `roundsPerSecond` scales the replay. One sentence of evidence each.
8. Verifier: read `essays/naming-game.md` and the About entry against card 176's statement of the paper; any wrong statement of the game, the convention criterion, the collective-bias finding or the committed-minority result, or any claim that the paper tested mixed populations, is a FAIL (one sentence of evidence each).

**Finish line (operator's fleet instruction, 30 November 2026).** Criterion 6 is judged on the PNGs in `state/uat/181-naming-game-exhibit/look/` and `public/thumbnails/naming-game.png`. Criterion 7's live check is `#/naming-game` at 1280 by 1024 and at no other size; its other items and criterion 8 are read. These cases are the whole of criteria 6, 7 and 8; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** e2e/naming-game-181.contract.spec.ts
- **Oracle command:** `NAMING_GAME=181 npx playwright test -c e2e/naming-game-181.config.ts` (all 3 skip without the flag)
- **Assertions digest:** sha256:9ef47faafbe80fea849a97b8aefff341ee572ffb1b86c189892c3b0af826ce09
- **Canvas isolation:** on desktop the About popover opens by itself over the right of the stage, and once stage 170 lands its metrics chart opens expanded over the stage because `leadingShare` is featured; either would sit inside a `canvas.screenshot()`. So the third test, 2 s after the page opens, takes the full-page `00-page` frame and then adds a style that hides everything but the sim canvas (`body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }`), as `e2e/self-sorting-cells-174.contract.spec.ts` does. Every pixel check and every canvas frame after that sees the canvas alone. With the page hidden, Playwright cannot click or `selectOption`, so the test sets the `colourBy` select and the "Kernel preset" select by value and dispatches `change` (the app's handlers listen for `change`), then checks the `colourBy` or `recording` select holds the chosen value. It no longer opens the controls panel, so the stage keeps one size for every frame. The test neither needs the chart nor checks whether it is there.
- **Oracle proof:** re-frozen 2026-11-28 to isolate the canvas (previous digests `sha256:bee46cb695899221a0dae06950ca7481bb014aa961f7f38302d108516fb15b77` and, before the cold read, `sha256:b4609baad46233c69f493f792af986a5e1b5721df2e9d815165fa854decce3d4`). Only the third test changed: the hiding style after `00-page`, value-and-`change` select setting, the `colourBy` value checks, and the "Show controls" click removed. Red on base, fresh run 2026-11-28 on planning base `4a270fcf4` plus cards 176, 181 and 187 (so card 176's recordings folder exists): 3 of 3 fail. The first fails at the registration regex, the second at the kernel import ("Failed to fetch dynamically imported module" for `src/sims/naming-game/kernel.ts`, the post-176 form criterion 2 names), and the third because the canvas never appears at `#/naming-game`. Without the flag all 3 skip. The hidden-page approach was checked by a throwaway headless script outside the repo against the existing `cyclic-ca` sim on the same tree, its own Vite on 5281, at this config's viewport and screen. The About panel opened by itself at 1068,56 (360 by 429) over a 1440 by 856 canvas; with the sim paused, hiding changed 96% of the canvas pixels under it and 2.4% elsewhere (other page chrome over the stage). With the page hidden, `getByLabel("Kernel preset")` resolved to one `SELECT`. Setting it through that locator to `crystal-lattice` with a `change` event set the `neighbourhood` select to `vonNeumann` and changed 89% of the canvas. Setting `neighbourhood` the same way changed 83%. The iteration counter went from 68 to 100 in 1.5 s, and `selectOption` on the hidden page timed out, which is why the test does not use it. The second test's text is unchanged since digest `bee46c...`: on that block, its kernel literals (derived by hand from the synthetic recording) were checked against a throwaway reference kernel in the orchestrator's scratch directory (never committed). Run in Node over the same seven replay positions, metrics, lit pairs, colour groups, distinctness, completion at step 224 and reset all held. That reference was not re-run on this block. The app test and the registration test had no positive run: that would be the worker's job. Its two pixel thresholds were set by reasoning, not measurement: "the replay moves" needs 0.1% of canvas pixels changed over 3 s (a lit frame moves several times a second, and four blocks' frames at the expected block size are several times that), and "family view differs" needs 1% (blocks cover at least 40% of the grid and most change colour). The worker records both measured values in the envelope. The family and name frames are each captured 3 s after a parameter change, and every parameter change restarts the replay, so they sample the same replay time; the cold read's concern that replay motion alone could satisfy that comparison does not apply beyond the lit-frame difference.

## Out of scope

- The harness, its recordings and the generator (card 176); more recordings (card 187).
- The metrics chart and `src/app/types.ts` (stage 170); built-in preset deep links (stage 183); `docs/INTERFACE.md`.
- Other sims' kernels, defaults, presets and thumbnails; `src/app/openingDefaults.base.json` and the other frozen files named in Constraints.
- Any change in promo-flow, any `publish:site`, deploy or push to a public remote. Nothing in this run publishes.
- A text key or labels drawn in the canvas (the About text and the essay explain the colours).

## Budget

- **Worker wall-clock:** 120 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** about 16M tokens an attempt (Fable worker and Astra verifier, from this repo's cost log), five attempts at most.

## Dispatch envelope

Return the exact commands and exits, the measured changed-pixel shares behind the two thresholds in criterion 2, the grid size the default page used and the block size it gave, the thumbnail route you took (stage 190's flags or the temporary copy) and the steps you chose, and the look-pack paths. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. The envelope goes to `state/envelopes/181-naming-game-exhibit.json` with `stage_id`, `status`, `deliverables`, `notes`, `worker_identity`. Workers make no commits.

## Family-specific notes

Both seats: Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/181-naming-game-exhibit/`); that is expected, is not a change to the tree, and both seats may do it.

Both roles need a browser, and this card declares Requires GUI. The operator's look server on port 5174 serves the primary checkout; leave it alone. The oracle's config starts its own server on 5281 from the run worktree; check `lsof -nP -iTCP:5281 -sTCP:LISTEN` first and stop only a server you started. Headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the Playwright config already passes them. The dev server serves modules with an HMR stamp in the URL, so a second `import()` of a kernel module by its plain path is a second instance. Do not edit a source file while a Playwright run is using the dev server: Vite reloads the page under the test.

Run browser checks headless by default (WebGL2 works headless on this machine through ANGLE Metal). Go headed only if a criterion cannot be met headless, and batch such checks into one launch. Start your own Vite server on the port this card names with `--strictPort`; never reuse or stop a server you did not start, and never use 5173 or 5174.

## Readiness review

Claims closure: `presetsFor` (`src/app/presets.ts:918`) is the only reader of `PRESETS`; the "Kernel preset" select is built from it (`src/app/controls.ts:814`). `src/app/shippedPresets.contract.test.cjs` and the other preset contracts pin only their own sims and skip without their flags. `CATALOGUE` feeds the gallery, the thumbnail script and promo-flow's `registry.json` at publish time (not run here). The renderers branch on `kernel.name` and channel labels only for Boids, Particle Life, the attractors, Kuramoto, Gray-Scott, the sandpile and the fractals, so "Naming Game" with RGB labels takes the generic grid path. Kernel module loading in the oracle uses Vite's `/src/...` import inside the page, as `e2e/sweep.spec.ts` does.
