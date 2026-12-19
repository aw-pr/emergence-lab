# Stage card 204-nca-butterfly-default: the neural cellular automaton opens on the 64 cell butterfly as trained, and everything the lab says about it is true

## Metadata

- **Authored:** 2026-12-19
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.3 Astra <gpt-6-3-astra@local>
- **Base branch:** dev
- **Run branch:** autometta/204-nca-butterfly-default
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Dispatch:** serial
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** The operator, on 2026-12-19: "we ahve load of astra and oai credits and loads of claude so you can use high thinking and high end models if it makes sense because of judgement." Opus 5.5 installs the set, regenerates the module and rewrites what a visitor reads; an Opus seat at medium effort built the orchestrator's reference of this card in one go. Astra verifies because the judgement that matters is the look pack against the Visual goal and the truth of the new text: the set misses its written hold bar and is accepted on sight, so a verdict that only counts passing numbers is worth little.
- **Open decisions:** none
- **Cold read:** pending
- **Decided (orchestrator, 2026-12-19, for the operator to revisit):** (1) The set is named `butterfly` in the Organism menu, not `butterfly-64`. (2) The generator sorts file names, so the menu reads `aw-mark`, `butterfly`, `planarian-regrowth`, `planarian` (the hyphen sorts before the full stop); the order is the generator's and is not hand edited. (3) A new preset, id `butterfly`, label "The butterfly", with the opening's parameters (butterfly, one organism, fire rate 0.5), goes first in the list; the six existing presets keep their ids, labels and parameters, so "Grow from one cell", "Three at once", "A quarter of cells fire" and "Every cell at once" still grow the original planarian. (4) `model.ts` exports the opening set's name once and both the CPU kernel and the GPU engine read it; the GPU engine's own fallback, `planarian` today, goes. (5) The essay says the butterfly has not been through the planarian cut test; nothing in this card re-measures that test for it, so the planarian figures stay attributed to the two planarian sets by name. (6) The gallery still is regenerated (card 200 left it alone; here the subject changes). (7) The browser contract raises the Simulation speed slider to its top for the long holds, so 16,000 updates take about 20 seconds; the opening case touches nothing. (8) Every bound is about 1.5 times the worst reading the orchestrator measured, and no bound is the 2026-12-05 hold bar, which this set misses. (9) Several organisms are left as they are (see "For the operator's look").

## Surfacing concern

The neural cellular automaton opens today on `planarian-regrowth`, the 40 cell planarian trained with cuts (card 200). On 2026-12-19 the orchestrator asked the operator: "Shall I card both changes (tile A for the two networks, and the automaton opening on the 64-cell butterfly as trained, accepting the missed hold figure on your look), or only the networks?" The operator replied: "yes please card the chages use ultracode if you need and it increeases the chances of success." This reverses the handoff's line of 2026-12-07, "Automaton stays on the planarian".

The set is the 64 cell butterfly exactly as it was trained on 7 December 2026: 20,000 steps, no retraining. It misses the bar written on 2026-12-05. That bar asked that the error at 4,000 updates be at most 1.25 times the grown error in the CPU kernel; this set reads 1.55, 1.89 and 1.87 on three seeds. Half-wipe regrowth passed 2 of 3 seeds and band recovery 3 of 3. **The bar is not met.** The operator accepted the set by look, and this card does not pin that bar. It pins what the set really does, with margin.

**The orchestrator's measurements of 2026-12-19.** Read the way the two contracts read. The first bullet is from a scratch tree with the set installed under another name; the others are from a throwaway reference build of this card (never committed to the repository).

- **Page, GPU path, before this card.** The set was installed under another name on a scratch tree and opened at 1440 by 900 (grid 115 by 68). Three desktop runs went to 30,000 updates each at the default speed. Each showed one connected lit region throughout, 1,845 to 1,868 lit cells, and a box steady to within one cell. The error against `art/targets/butterfly-64.png`, centred on the seed, was 0.0037 to 0.0045 at 300 updates, at most 0.0062 at 2,000, at most 0.0073 through 16,000 and 0.0069 to 0.0096 at 30,000. A drag wound read 0.011 just after and 0.0041 300 updates later. A tablet run (1366 by 1024, grid 109 by 78) read 0.0043 to 0.0088 through 16,000. A phone run (390 by 844, grid 64 by 124) read 0.0046 to 0.0064 through 16,000. The CPU path (`?simulationRenderer=cpu`) read 0.0042 to 0.0066 through 6,000.
- **CPU kernel, 115 by 68, seeds 1 to 6.** Error 0.0037 to 0.0043 at 300 updates and 0.0058 to 0.0073 at 4,000 (up to 0.0082 at 8,000). Lit cells 1,823 to 1,968 from 100 to 8,000 updates, one region at every reading, box 54 to 57 cells wide and 48 to 50 high. After the page's drag wound (a 48 cell band of radius 4 at update 400) the error was 0.030 and about 380 lit cells were gone; 300 updates later it was 0.0039 to 0.0051, one region again. The planarian sets score 0.127 against the butterfly, an empty grid 0.130, and the butterfly read the wrong way up about 0.074.
- **Reference build, page, eleven runs at the top speed.** First frame (300 to 440 updates) 0.0036 to 0.0065, 2,000 to 16,000 updates 0.0055 to 0.0092 on the desktop, 4,000 updates up to 0.0078 on the phone, 2,000 updates up to 0.0068 on the CPU path, 1,811 to 1,890 lit cells. A paused drag cleared about 335 lit cells (error 0.026) and read 0.0039 to 0.0044 300 updates later. These were taken with load averages between 19 and 81 on a shared machine. Every reading is taken by update count, so load slows the runs rather than failing them; the readings still vary from run to run (the first frame from 0.0036 to 0.0065), and every timing on this card is suspect.

**How the page chooses its opening** (read in `src/app/simView.ts` and `src/app/paramPersistence.ts`). The page opens on the kernel's schema defaults, plus per-sim and per-tier overrides; this sim has neither. A saved choice then replaces a default, and only values that differ from the opening default are ever saved. So a visitor who never chose an Organism opens on the butterfly, and one who did keeps it. Presets are applied only from the "Kernel preset" menu or a `?preset=` link; the menu's first entry, "Kernel default", is the opening. The new butterfly preset is therefore a convenience entry equal to the opening, not the mechanism that opens it.

**The provenance of the set.** The export carries `provenance.target` `butterfly-64.png`, seed 1, 20,000 steps, torch 2.15.0 on mps, mirrored for WebGL2 and final loss 0.0037954. The trainer that made it, a sized variant of `training/nca/train.py`, is not in the repository, and the export carries no code commit or code hash. Its `spec` block was copied from the planarian export with only the grid, target size and target offset updated. So `spec.seed` names cell (32, 32) where the run seeded (52, 52). `spec.loss` names 64 by 64 by 4 values after 64 to 96 updates, where the run used the whole 104 cell grid after 102 to 154. `spec.training.lr_schedule` says step 2,000 where the run's log shows the rate dropping at step 4,000. `provenance.source` reads "carding spike 2026-12-05", the day training started; it finished on 7 December after three sittings. `training/nca/README.md` records all of this in the card's commit.

## Objective

`#/neural-cellular-automaton` opens on the 64 cell butterfly, byte for byte the set trained on 7 December 2026, on both the GPU and the CPU path, on a desktop and a phone. An unknown Organism name falls back to it on both paths. The Organism menu offers four sets and the preset menu a butterfly preset. Everything the lab says and shows about the sim is true of the butterfly opening: the catalogue entry, the README line, the About text, the essay and the gallery still. The two frozen contracts pass, and the operator has a look pack of the desktop and the phone.

## Visual goal

Open these before writing anything and again before judging:

- `art/targets/butterfly-64.png`, the artwork.
- `docs/plans/assets/2026-12-19-nca-butterfly-hold-desktop.png`, the set on the page at 300, 4,000, 16,000 and 30,000 updates.
- `docs/plans/assets/2026-12-19-nca-butterfly-drag-wound.png`, a drag wound made while running: before, just after, 300 and 1,200 updates later.
- `docs/plans/assets/2026-12-19-nca-butterfly-drag-paused.png`, the browser contract's wound, made while paused: before, the black band, 300 updates later.
- `docs/plans/assets/2026-12-19-nca-butterfly-phone.png`, the phone at 300 and 16,000 updates.
- `docs/plans/assets/2026-12-19-nca-butterfly-thumbnail-reference.png`, the gallery still the reference build drew.
- `docs/plans/assets/2026-12-19-nca-butterfly-several-organisms.png`, two organisms at 16,000 updates, then three at 300 and at 4,000. This is the known limit described under "For the operator's look", not a target.

Your frames need not match these cell for cell.

- Target: one butterfly, upright, centred on the stage: orange wings with purple rims, a blue eyespot on each of the four wings, a brown body down the middle and two pale antennae at the top. A visitor who has never seen the artwork can say what it is. It grows from an invisible seed and keeps its outline; its colours may drift a little over thousands of updates. A drag band shows as a black stripe on a paused frame and is filled again 300 updates later. The phone shows the same butterfly, narrower margins at the sides. The gallery still shows the butterfly.
- Failure looks (any one is a FAIL even when every number passes): a planarian, an AW mark or any subject other than the butterfly in an opening or hold frame or in the gallery still; a butterfly upside down; wings whose eyespots cannot be told from the wings; a butterfly cut off by the edge of the canvas; two or more separate bodies, or debris away from the body, in a one-organism frame; a body that has spread into a blob or lost a wing; a grey, black or blank canvas in any frame but the wound frame; static or a checker of single cells in a grown or healed frame; a healed frame where the band is still a black stripe.

## Inputs (read these in your own context)

- `training/nca/exports/butterfly-64.json`, the set to install, and `training/nca/README.md` ("The 64 cell butterfly")
- `src/sims/neural-cellular-automaton/kernel.ts`, `src/sims/neural-cellular-automaton/model.ts`, `src/sims/neural-cellular-automaton/kernel.test.cjs` and `scripts/nca-weights-module.mjs`
- `src/app/ncaGpu.ts` (the fallback in `initialise`)
- `src/app/presets.ts` (the sim's entry only), `src/app/registry.ts` (the sim's entry only), `src/app/about.ts` (the sim's entry only), `README.md` (the automaton line) and `essays/neural-cellular-automaton.md`
- `scripts/generate-thumbnails.mjs` (the `--only` and `--port` flags)
- `src/sims/neural-cellular-automaton/butterfly-default.contract.test.cjs`, `e2e/nca-butterfly-204.contract.spec.ts` and `e2e/nca-butterfly-204.config.ts` (the frozen oracles: read them, never edit them)
- `docs/stages/200-nca-cut-trained-default.md` (the last change of opening set)

Do not read anything else unless you need to; keep your context lean.

## Intended path claims

src/sims/neural-cellular-automaton/weights/butterfly.json, src/sims/neural-cellular-automaton/weights.ts, src/sims/neural-cellular-automaton/model.ts, src/sims/neural-cellular-automaton/kernel.ts, src/sims/neural-cellular-automaton/kernel.test.cjs, src/app/ncaGpu.ts, src/app/presets.ts, src/app/registry.ts, src/app/about.ts, README.md, essays/neural-cellular-automaton.md, public/thumbnails/neural-cellular-automaton.png

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `src/sims/neural-cellular-automaton/weights/butterfly.json`: a byte for byte copy of `training/nca/exports/butterfly-64.json` (47,624 bytes, sha256 `f7f4c841af802a753cf7061bb6eaedfbe06972c99574584756cec84bd5efbed7`). Copy the file; do not parse and rewrite it.
2. `src/sims/neural-cellular-automaton/weights.ts`: regenerated with `node scripts/nca-weights-module.mjs`, never edited by hand; `node scripts/nca-weights-module.mjs --check` then exits 0.
3. `src/sims/neural-cellular-automaton/model.ts`: export the opening set's name, `butterfly`, once (for example `export const NCA_DEFAULT_WEIGHTS = "butterfly";`).
4. `src/sims/neural-cellular-automaton/kernel.ts`: the `weights` descriptor's default and the fallback for an unknown or missing name become that export. Nothing else in the kernel changes.
5. `src/app/ncaGpu.ts`: the engine's fallback for an unknown or missing name reads the same export, so it can never again differ from the kernel's. The file names no weight set literally. Nothing else changes.
6. `src/sims/neural-cellular-automaton/kernel.test.cjs`: the worker test that pins the `planarian-regrowth` fallback (it is not frozen and runs in `npm test`) follows the new default. Change nothing else in it.
7. `src/app/presets.ts`: in the sim's list only, a first preset `{ id: "butterfly", label: "The butterfly", params: { weights: "butterfly", organisms: 1, fireRate: 0.5 } }`; the six existing presets unchanged, in their order.
8. `src/app/registry.ts`: the sim's `subtitle` and `description` describe the butterfly (the subtitle names it); nothing about a flatworm or the planarian taking shape.
9. `README.md`: the automaton line matches the new subtitle.
10. `src/app/about.ts`: in the sim's entry only, the history says the rule was trained to grow a butterfly, and the interaction text stays true of the butterfly opening (it may say the planarian is still in the Organism menu). Plain text, no link, no Markdown.
11. `essays/neural-cellular-automaton.md`: the front matter subtitle, the opening description of what grows, the sentences naming the opening set and its file (now `weights/butterfly.json`) and the wound paragraph describe the butterfly. The cut-test statistics (42 and 10 of 120 seeds, the two medians) stay, attributed by name to the two planarian sets, and the essay does not claim the butterfly was cut-tested. The "Parameters to try" list names the butterfly preset and says the planarian presets grow the planarian.
12. `public/thumbnails/neural-cellular-automaton.png`: regenerated with `node scripts/generate-thumbnails.mjs --only neural-cellular-automaton --port <free port>` (check the port first; never 5173 or 5174). Only this thumbnail changes.
13. The look pack: the browser contract writes it under `state/uat/204-nca-butterfly-default/look/` (`desktop-open-000300.png`, `desktop-hold-*.png` to 16,000, `phone-hold-*.png`, `cpu-hold-*.png`, `drag-0-before.png`, `drag-1-after.png`, `drag-2-plus-0300.png`, and a JSON reading beside each group). Run it on the final tree, after your last source edit, and list the frames in the envelope.

## Frozen tests this card supersedes (read, do not edit, do not run as acceptance)

Only these assertions, each run under its own flag on 2026-12-19 on the lane base (`4e1a5f578` plus this card's files) and on the reference build with its changes uncommitted on top of this card's commit (the tree a worker leaves). No card runs another card's frozen suite as acceptance.

- `src/sims/neural-cellular-automaton/cut-trained-default.contract.test.cjs` (card 200, `NCA_200=1`): "200 c1" requires `git status` to show no added or changed weight file, preset or thumbnail (fails on the reference: this card adds one of each); "200 c2" requires the kernel's default to be the set its cut test favours, `planarian-regrowth` (fails: the default is `butterfly`); "200 c3" requires the essay to contain `planarian-regrowth.json` (fails: the essay names `weights/butterfly.json`). All three pass on the base.
- `e2e/nca-more-targets-186.contract.spec.ts` (card 186, `NCA_TARGETS=186`): "186 c1" pins the Organism options to the three planarian and AW mark names and the preset list to six (fails on the reference at the options). It passes on the base. 186 c2 to c4 pass on both.
- `e2e/neural-cellular-automaton-180.contract.spec.ts` (card 180, `NCA_180=1`): "180 c3" opens on the defaults and bounds the centre crop's lit share at 0.35, measured on the 40 cell planarian (fails on the reference at 0.546: the butterfly is larger). "180 c1" (a preset literal of four, which card 186 broke) and "180 c6" (fire rate 1 overgrowth at least 2 times; 1.48 on the base, 1.71 on the reference) already fail on the base and still fail. "180 c4" (the drag band ratios) was expected to move but passed on the reference run; it opens on the defaults and so is no longer that card's subject. 180 c2 and c5 pass on both.
- `src/sims/neural-cellular-automaton/kernel.contract.test.cjs` (card 175, `NCA_175=1`): "175 c1" pins the `weights` default `planarian`; it already fails on the base (`planarian-regrowth`) and still fails (`butterfly`). 175 c2 to c8 pass on both.
- `src/sims/neural-cellular-automaton/planarian-weights.contract.test.cjs` (card 178, `NCA_178=1`): "178 c2" requires `git diff --quiet HEAD -- src`, which this card's uncommitted edits under `src` break. It passes on the base. On the reference "178 c1" also failed, at "code_commit is HEAD or an ancestor of it", only because the throwaway reference had no history; it reads the planarian export alone and passes on any clone of the repository.

Not affected either way: card 182's oracle (`NCA_GPU=182`, every engine run names `planarian`; 6 of 6 on the base and on the reference) and card 205's c4 (it checks only the automaton's grid size).

## Constraints

- No retraining and no new kernel behaviour: the step rule, the seeding (`ncaSeedCells`), the alive rule, the GPU shaders, the grid size and the quality profile stay as they are.
- `docs/INTERFACE.md` stays at v1.4.0; the `SimKernel` contract does not change.
- `weights/aw-mark.json`, `weights/planarian.json`, `weights/planarian-regrowth.json`, the `candidates` folder, `training/` and `art/` stay byte for byte as they are.
- How several organisms are seeded does not change, even though three or more butterflies overlap (see "For the operator's look").
- Other sims' catalogue entries, About text, presets, thumbnails and essays are unchanged.
- British English; no en or em dash in anything this card writes. Repo-relative paths only; no absolute home-directory path in a committed file.
- Do not edit either frozen block, `e2e/nca-butterfly-204.config.ts` or any older frozen test.
- Run everything in the foreground. Never start a background process and wait for it. Do not edit a source file while a Playwright run is in flight. Write the dispatch envelope as your final action.

## Checks

- green: npm run verify
- red: npm run build:test && NCA_204=1 node --test src/sims/neural-cellular-automaton/butterfly-default.contract.test.cjs
- red: NCA_BUTTERFLY=204 npx playwright test -c e2e/nca-butterfly-204.config.ts
- green: scripts/check-contract-test-gate.sh --verify-card docs/stages/204-nca-butterfly-default.md

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage. The run worktree is uncommitted (workers make no commits); judge it as it stands and never compare with `dev`, which may have moved. Where a criterion runs a browser, the verifier's own run is the judgement; the worker reports its reading.

The Checks above, on the commit that carries this card: `npm run verify` exits 0 (both new oracles skip without their flags); the Node oracle exits 1 with 7 failed and 2 passed (c3 and c9 are guards); the browser oracle exits 1 with 8 failed; the gate exits 0.

1. **Verify.** Worker and verifier: `npm run verify` exits 0 with 0 failed tests, judged on the exit code and the failure count only, never on totals. Baseline: exit 0 on the lane base with this card's files (696 tests, 533 pass, 0 fail, 163 skipped; build clean), and the same counts on the reference build.
2. **Node oracle.** Worker and verifier: `npm run build:test && NCA_204=1 node --test src/sims/neural-cellular-automaton/butterfly-default.contract.test.cjs` reports 9 pass, 0 fail, 0 skipped. Baseline: 7 fail, 2 pass (see Contract test). It runs three seeds of 4,000 updates on worker threads: 68 to 70 seconds on the reference at load average 20 to 45, and 607 and 757 seconds at load averages 28 to 52. Nothing in it is timed; a slow run is not a failure.
3. **Browser oracle.** Verifier's run decides; the worker reports its own: `NCA_BUTTERFLY=204 npx playwright test -c e2e/nca-butterfly-204.config.ts` reports 8 passed, 0 failed, 0 skipped. Every wait is by update count with polls of up to 400 seconds inside a 480 second test timeout; on the reference the whole file took about one minute. A slow page is not a failure and never a reason to change a bound. Baseline: 8 failed.
4. **Gate and digests.** Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/204-nca-butterfly-default.md` exits 0, and `scripts/check-contract-test-gate.sh print src/sims/neural-cellular-automaton/butterfly-default.contract.test.cjs` prints exactly the Node oracle digest recorded under Contract test. Baseline: both hold on the commit that carries this card.
5. **Scope.** Verifier: `git status --porcelain --untracked-files=all` lists, apart from the `state` path the dispatch creates, only paths in Intended path claims (ignored output such as `.test-build/`, `dist/` and `test-results/` does not appear). `git diff --quiet HEAD -- training art docs/INTERFACE.md e2e src/sims/neural-cellular-automaton/weights/aw-mark.json src/sims/neural-cellular-automaton/weights/planarian.json src/sims/neural-cellular-automaton/weights/planarian-regrowth.json src/sims/neural-cellular-automaton/candidates src/sims/neural-cellular-automaton/butterfly-default.contract.test.cjs` exits 0, and `git status --porcelain public/thumbnails` prints exactly one line, ` M public/thumbnails/neural-cellular-automaton.png`. Baseline: all clean.
6. **Reading, code.** Verifier, one sentence each with line numbers: the `kernel.ts` diff changes only where the default comes from; the `ncaGpu.ts` diff changes only the fallback and its import; the `kernel.test.cjs` diff changes only the fallback test; the `presets.ts` diff only prepends the butterfly preset; `weights.ts` is the generator's output (criterion 2's c2 checks it).
7. **Reading, text.** Verifier, one sentence each: (a) every sentence of the sim's catalogue entry, README line, About entry and essay is true of the butterfly opening, read against the Visual goal and `training/nca/README.md`; (b) the cut-test figures are attributed to the planarian sets by name and the butterfly is not said to have passed or taken that test; (c) the essay still cites the Distill paper with a working link and the About history still cites it in plain text; (d) the changed lines read as British English and `perl -CSD -ne 'print "$ARGV:$.\n" if /[\x{2013}\x{2014}]/' essays/neural-cellular-automaton.md README.md` prints nothing, nor do the lines `git diff HEAD -- src/app/about.ts src/app/registry.ts` adds; (e) no other sim's catalogue entry, About entry, preset list or essay changed.
8. **Look pack, for the operator.** Verifier: open every PNG under `state/uat/204-nca-butterfly-default/look/` from the verifier's own run of criterion 3, and `public/thumbnails/neural-cellular-automaton.png`, beside the reference images in the Visual goal, and judge each against it, one sentence of evidence per image: the desktop opening, the desktop hold to 16,000 updates, the phone hold, the CPU hold, the drag (before, the black band, healed) and the gallery still. A frame showing a named failure look is a FAIL whatever criteria 2 and 3 say. Hand the same list of frames, with the JSON readings beside them, to the operator in the envelope.

**Finish line.** Criterion 8 is judged on the PNGs in the look folder and the gallery still: the verifier captures no further viewport, preset, organism count or state. Frames cannot show how fast the butterfly forms; that is the worker's reported times and the operator's look, never a verifier judgement. Criteria 6 and 7 are judged by reading the diff and the four texts for the items they name. These cases are the whole of criteria 6 to 8; anything further the verifier finds goes in `additional_findings` as a proposed follow-up with its reproduction, and fails the stage only if it breaks a listed case or another criterion.

**After the verdict.** A pass is not the end of this card's purpose: the operator looks at the sim on the live page, on a desktop and a phone, and his look can reopen this card.

## Contract test

- **Test file:** e2e/nca-butterfly-204.contract.spec.ts
- **Oracle command:** `NCA_BUTTERFLY=204 npx playwright test -c e2e/nca-butterfly-204.config.ts` (all 8 skip without the flag; own Vite server on port 5316, 1440 by 900, one worker, 480 second timeout)
- **Assertions digest:** sha256:666e189c26e2bb4272067541c813e6db7d07b65d0a10967416cafc301488f2f3
- **Node oracle file:** src/sims/neural-cellular-automaton/butterfly-default.contract.test.cjs (its frozen block also names this card; the gate tracks one file a card, so criterion 4 checks this one by hand)
- **Node oracle command:** `npm run build:test && NCA_204=1 node --test src/sims/neural-cellular-automaton/butterfly-default.contract.test.cjs` (all 9 skip without the flag)
- **Node oracle digest:** sha256:7b2056dbb916134d4dfe20a5f74a7ff9b639d882a0cc2f06fe483aafdf69bae4
- **What the two pin.** Node: c1 the installed file is the Input byte for byte with its sha256 and size; c2 `weights.ts` is the generator's output, lists the four names in the generator's order and serves the butterfly bit for bit; c3 (guard) the AW mark and both planarian sets and card 178's export keep their sha256 and are still served; c4 the default is `butterfly`, the default, an unknown name and a non-string value all run byte-identical butterfly states, another set does not, and `src/app/ncaGpu.ts` names no set literally; c5 seeds 1 to 3 on 115 by 68 grow one region of 1,650 to 2,100 lit cells, a box 50 to 60 by 45 to 55 centred within 3 cells of the seed, error at most 0.0065 at 300 updates and 0.011 at 4,000, mirrored for WebGL2; c6 the page's drag band clears at least 250 lit cells and shows (error at least 0.02), and 300 and 1,200 updates later the organism is one region again at errors of at most 0.0075 and 0.011; c7 the opening is deterministic for a seed, differs between seeds and is the butterfly at 200 updates (at most 0.0085; seed 11 reads 0.0052); c8 the preset list is the butterfly preset then the six existing ones, and the butterfly preset equals the kernel's defaults; c9 (guard) seeding and `docs/INTERFACE.md` v1.4.0 are unchanged. Browser: b1 the page opens on `butterfly` on `gpu-ping-pong` with the four names in the Organism menu, "The butterfly" in the preset menu, a grown organism at 300 updates and no console or page error; b2 on the 115 by 68 desktop grid one butterfly holds to 16,000 updates (lit 1,650 to 2,100, error against the upright artwork at most 0.01 at the first frame and 0.014 after, the wrong way up at least 0.05 and three times worse, box within 3 cells of the first frame's); b3 the same on a 390 by 844 phone (device scale 3, touch) to 4,000 updates on the GPU path; b4 the same on `?simulationRenderer=cpu` to 2,000 updates; b5 a drag on a paused page clears at least 150 lit cells and shows (at least 0.012), and 300 updates after play the organism is whole (at most 0.01); b6 the GPU engine with an unknown or missing name steps within 0.001 of the CPU butterfly at fire rate 1 and far from the cut-trained planarian; b7 the registry entry, README line, essay subtitle and file name, About history and the rendered catalogue card name the butterfly, the essay no longer says the sim opens on a planarian and every sentence with the 42 of 120 figure names a planarian (matched with line breaks collapsed and case ignored), no dashes; b8 the gallery still is not the old file (sha256 `c4a79b47bbe9dc7f53bfb945fbd7ab88f690d7dacb7cbf0585c4bbccf481246b`) and reads as one upright butterfly near the artwork. The readings behind each bound are in each file's comment and in Surfacing concern.
- **Oracle proof, red.** On the lane base `4e1a5f578` plus this card's files only, run 2026-12-19. Node: exit 1, 7 failed, 2 passed. c1 fails at ENOENT reading `weights/butterfly.json`; c2 at "the Organism names, in the generator's order" (`aw-mark`, `planarian-regrowth`, `planarian`); c4 at "the Organism default" (`planarian-regrowth`); c5 at "seed 1, 300 updates: 483 lit cells, expected 1650 to 2100" (an unknown name falls back to the planarian); c6 at "seed 1, before the wound: 483 lit cells"; c7 at "the opening at 200 updates is the butterfly (error 0.12670, at most 0.0085)"; c8 at the preset list (six presets, no butterfly). c3 and c9 pass: they are guards. Browser: exit 1, 8 failed. b1 at "the Organism control as the page opens" (`planarian-regrowth`); b2 at "desktop-hold at 405 updates: lit cells" (483); b3 at "the phone opens on the butterfly"; b4 at the Organism value; b5 at "before the drag: lit cells" (483; one of four red runs failed there one assertion earlier, on a second lit region of 1,740 cells that did not recur); b6 at "run 0: max difference from the CPU butterfly at fire rate 1" (6.5); b7 at "the registry entry"; b8 at "not the planarian still". Without their flags 9 and 8 skip.
- **Oracle proof, green.** On the throwaway reference build (never committed to the repository), which carries this card's files and the 13 deliverables, on this block: the Node oracle passed 9 of 9 twice (607 and 757 seconds at load averages 28 to 52; an earlier draft of the block, identical in its bounds, took 68 and 70 seconds at 20 to 45). The browser oracle passed 8 of 8 twice (55 seconds each); b6 read 0.000045 from the CPU butterfly and 33.3 from the cut-trained planarian. Earlier drafts of the block passed 8 of 8 six times and their b2 to b4 holds five more times; those runs supplied the readings. `npm run typecheck`, `npm test` and `npm run build` each exited 0 there. The frozen blocks there match the digests above.
- **Coverage not frozen.** The reading of the text (criterion 7), the code reading (criterion 6) and the look (criterion 8). The bounds pin a held butterfly near the artwork, not the 1.25 hold bar of 2026-12-05.

## For the operator's look

- **The missed bar.** In the CPU kernel the error at 4,000 updates is 1.55, 1.89 and 1.87 times the grown error on three seeds, against the 1.25 written on 2026-12-05. Half-wipe regrowth passed 2 of 3 seeds and band recovery 3 of 3. On the page the error climbs from about 0.004 at 300 updates to 0.0069 to 0.0096 at 30,000: the outline holds, the colours drift. Nothing here measures beyond 30,000 updates. You accepted the set by look; this card does not hide the miss.
- **Several organisms.** Seeds sit grid width divided by organism count apart and the butterfly is about 54 cells wide. On the 115 column desktop grid, two butterflies sit side by side and both hold to 16,000 updates, their wingtips within one or two cells of the canvas edges. Three or more fuse into one mass within 300 updates that grows to the full height of the grid by 1,000 (error 0.056 to 0.10); see `docs/plans/assets/2026-12-19-nca-butterfly-several-organisms.png`. The "Three at once" preset still names the planarian, so only a visitor who moves Organisms to 3 or more with the butterfly sees this. This card leaves the seeding alone.
- **The phone margin.** On a phone in portrait the grid's short side has a floor of 64 cells (64 by 124 at 390 by 844), which leaves about five cells each side of the butterfly. It held to 16,000 updates there as one region of 1,837 to 1,846 lit cells, its box steady, error 0.0046 to 0.0064. It reads as filling the width of the screen.
- **The provenance gaps.** The trainer is not in the repository, the export carries no code commit or hash, and four fields of its `spec` and `provenance` blocks describe the planarian run or the start date rather than this run (Surfacing concern; `training/nca/README.md`). The weights themselves are what was trained and are installed unchanged.
- **The wording.** The new catalogue line, About sentences and essay paragraphs are the worker's; you have not read them.

## Out of scope

Retraining, fine-tuning, mirroring or editing any weight set, export, candidate or artwork; the planarian and AW mark sets; the kernel's step rule, seeding, alive rule and the GPU shaders; the grid size, quality profile, colours and render mode; how several organisms are seeded; `docs/INTERFACE.md`; the trainer and its provenance (`training/nca/README.md` is the orchestrator's); other sims' text, presets and thumbnails; every older frozen suite and fixture; publishing of any kind (`publish:site`, the publish scripts, deploys, pushes to a public remote) and anything in promo-flow.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 75 minutes
- **Spend basis:** 6M per attempt. One attempt is estimated at 3M worker and 3M verifier tokens including cached reads: the change is twelve small edits and a generated module, and each oracle takes about a minute, but the verifier reads every look frame and the text.

## Dispatch envelope

Write `state/envelopes/204-nca-butterfly-default.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes` and `worker_identity`. Return the exact commands and exits; each oracle's per-test results and how long the browser run took (a reported reading, never a criterion); the grid the page chose at 1440 by 900 and at 390 by 844; the thumbnail command and the port used; the look-pack paths with their JSON readings; and every sentence of user-facing text you changed, before and after. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Workers make no commits. Run everything in the foreground: never start a background process and wait for it. Write the envelope as the final action.

## Family-specific notes

Codex seat (verifier): this card declares Requires GUI because both seats run the browser oracle, and a sandboxed Codex role aborts any browser at start without it. The run worktree's `node_modules` is the repository's, linked in by the dispatch.

Both roles: headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the Playwright config and the thumbnail generator already pass them. Run browser checks headless. The browser oracle starts its own Vite server on port 5316 with `--strictPort`; the thumbnail generator needs a free port of your choosing (the reference used 5317). Check `lsof -nP -iTCP:<port> -sTCP:LISTEN` first, stop only a server you started, and never use 5173 or 5174, which are the operator's. Run the two oracles one after the other, not at once.

The machine is shared with training and other runs, so the page may step slowly. The browser oracle waits by update count with polls of up to 400 seconds; a slow page is not a failure. Running this card's commands writes git-ignored output (`.test-build/`, `dist/`, `test-results/` and `state/uat/204-nca-butterfly-default/`); that is expected and both seats may do it.
