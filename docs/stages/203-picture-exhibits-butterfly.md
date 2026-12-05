# Stage card 203-picture-exhibits-butterfly: Weights as Tissue and Network Merging open on the 64 cell butterfly, with presets, text and thumbnails true of it

## Metadata

- **Authored:** 2026-12-05
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.2 Astra <gpt-6-2-astra@local>
- **Base branch:** dev
- **Run branch:** autometta/203-picture-exhibits-butterfly
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Depends on:** 202-picture-networks-64
- **Dispatch:** serial
- **Amendment authority:** park
- **Pairing rationale:** The operator approved these seats on 2026-12-05. Opus rewrites the catalogue, About and essay text and drives the page; Astra judges the look pack against the Visual goal, which is the frontier-tier part of this card: the operator rejected the last pictures on sight, and the numbers had passed.
- **Open decisions:** none
- **Cold read:** GPT-6.1 Sol, read-only, 2026-12-05, on the card and its three specs; four findings, all folded in (a timing claim the frames cannot show, a failure look that would have rejected the planarian and AW mark frames, and two sentences on card 202 that the re-pinned specs had made stale).
- **Decided (orchestrator, 2026-12-05, for the operator to revisit):** (1) The Weights as Tissue presets become `butterfly` (the opening), `planarian`, `aw-mark` and `heavy-damage`; heavy damage now strikes the butterfly, where it struck the planarian. The three existing ids keep their names. (2) The essays and the About text are reworded, not only renumbered: the butterfly is what a visitor sees first, and the planarian stays in the text as the picture that came from Michael Levin's regeneration work and as one of the pictures on offer. The operator has not read the new wording; it is a look item. (3) Card 202 trains on one quarter of the picture a step, so while the parents of Network Merging are still training, the middle picture can lag its network by up to four frames. The frozen contract of card 179 therefore asserts the exact ends of the slider for the networks during training and for the pictures once training has finished (it asserted both during training); on screen the blend still has to match its parent within 0.002, and the reference measured 0.0002 at worst. (4) The desktop grid is left alone. On it the Weights as Tissue picture is 256 grid cells across where the 40 cell picture was 280; this card's look decides whether a later card should grow the grid.

## Surfacing concern

The operator, on 2026-12-05, looking at the planarian the picture sims draw: "can we make the resolution higher on the new sims" and "we need a better more recognisable picture with more detail" (spelling tidied). He chose the butterfly from `docs/plans/assets/2026-12-05-target-picture-candidates-2.png` and approved the plan put to him the same day ("Yes, card it as proposed"): 64 cells for the two networks that learn a picture in the browser, the planarian and the AW mark kept as pictures, the frozen tests of cards 173, 177 and 179 re-pinned from 40 to 64 cells with the new artwork and re-measured thresholds, and an operator look at the end of each exhibit card.

Card 202 gives the two kernels the pictures. On the tree it leaves, the lab still calls the opening picture a flatworm in its catalogue, its About text and both essays, the preset menu has no butterfly and strikes the planarian for heavy damage, both thumbnails show the 40 cell planarian, and the browser contract of card 177, re-pinned to the 64 cell pictures in this card's commit, still fails on the preset list (card 179's passes there). This card makes the lab true of the new pictures and hands the operator a look pack.

Measured by the orchestrator on 2026-12-05 on a throwaway reference of card 202 (never committed), read the way the contracts read a screenshot, three seeds on the 486 by 304 grid and three on 390 by 844: the on-screen butterfly reaches an error of 0.01 in 154 to 178 training steps; 65 to 67 distinct weight colours and 97 per cent of weight blocks with a channel at or above 0.2; the brush pattern of contract 177 raises the error to 0.17 to 0.18 and changes 56 to 60 per cent of the weight blocks, and training brings the error back to 0.01 in 126 to 152 steps; the heavy-damage strike raises it to 0.12 to 0.19 and it stays at or above 0.03 for 27 to 36 steps. In Network Merging both parents reach 0.01 on screen at 324 to 330 steps, and with the slider at zero during training the blend is within 0.0002 of parent A. Drawing black everywhere scores 0.130 against the butterfly, and the butterfly read upside down scores 0.087. The butterfly is exactly symmetric left to right, so no contract can tell it from its mirror image; the planarian and the AW mark are not symmetric and are also read.

## Objective

`#/weights-as-tissue` opens on the butterfly at 64 cells and `#/network-merging` blends the butterfly with the planarian, and everything the lab says and shows about the two sims is true of that: presets, catalogue entries, About text, essays and thumbnails. The three browser contracts pass, and the operator has a look pack of both sims on a desktop and a phone.

## Visual goal

Open these before writing anything and again before judging: `art/targets/butterfly-64.png` (the artwork), `docs/plans/assets/2026-12-05-target-picture-candidates-2.png` (row D is what the operator chose, at each cell count) `docs/plans/assets/2026-12-05-tissue-network-width.png` (what the 48 wide network makes of it) and `docs/plans/assets/2026-12-05-picture-exhibits-reference-build.png` (twelve frames these same contracts took from the orchestrator's throwaway build: for scale, layout and what a passing run looked like there; your frames need not match it cell for cell).

- Target: the Weights as Tissue picture resolves from coloured static into the butterfly, upright: orange wings with a purple edge, a blue spot on each of the four wings, a brown body and two antennae. A visitor who has never seen the artwork can say what it is. It is plainly finer than the picture it replaces: the wing spots and the body are separate shapes, not smears. The three weight panels beside or beneath it are crisp blocks in two hues with zero weights black, as today. Network Merging shows the butterfly on one side, the planarian on the other and their blend between, each upright and each recognisable once learnt; with siblings the middle shows both subjects at once, and with strangers it breaks into a muddy patch.
- Failure looks (any one is a FAIL even when every number passes): a learnt picture whose subject cannot be recognised, whichever the frame is meant to show (the butterfly, the planarian or the AW mark); a learnt butterfly whose wing spots cannot be told from the wings; a checker or stipple of single cells in a picture that has been learnt or has healed (it is expected while a picture is still forming or has just been struck, as in `01-opening.png` and `tissue/10-heavy-damage-struck.png`, because a frame redraws one cell in four); a grey, black or blank picture panel in any frame but the damaged and struck ones, where a wrong picture is the point; a picture upside down; weights drawn as an unreadable smear; weight panels so small or so large that the picture is not the dominant panel; a layout that clips or overlaps a panel on the portrait phone; a thumbnail that still shows the planarian alone, or static.

## Inputs (read these in your own context)

- `docs/stages/202-picture-networks-64.md` (what the kernels now do: sizes, the quarter-picture training step, the redraw rules, the pictures each sim learns)
- `src/sims/weights-as-tissue/kernel.ts` and `src/sims/network-merging/kernel.ts` (labels and `info` text as card 202 left them; read, do not edit)
- `src/app/presets.ts`, `src/app/registry.ts`, `src/app/about.ts`
- `essays/weights-as-tissue.md`, `essays/network-merging.md`
- `scripts/generate-thumbnails.mjs`
- `art/targets/README.md` and the four images the Visual goal names
- `e2e/picture-exhibits-203.contract.spec.ts` and `e2e/picture-exhibits-203.config.ts` (this card's frozen oracle and its config)
- `e2e/weights-as-tissue-177.contract.spec.ts` and `e2e/network-merging-179.contract.spec.ts` (the two re-pinned oracles), with `e2e/weights-as-tissue-177.config.ts` and `e2e/network-merging-179.config.ts`
- `docs/stages/177-weights-as-tissue-exhibit.md` (its Recovery log: the lasting-scar reading of the healed weight panels, which this card keeps)

Do not read anything else unless you need to; keep your context lean.

## Intended path claims

src/app/presets.ts, src/app/registry.ts, src/app/about.ts, essays/weights-as-tissue.md, essays/network-merging.md, public/thumbnails/weights-as-tissue.png, public/thumbnails/network-merging.png, scripts/generate-thumbnails.mjs

## Deliverables

All files listed here must be created or modified, except where a line says "only if". Paths are relative to repo root.

1. `src/app/presets.ts`: the `"weights-as-tissue"` list is `butterfly` (the opening picture, first in the list), `planarian` (target `planarian`), `aw-mark` (target `aw-mark`) and `heavy-damage` (`openingLesion` 0.6 on the butterfly), each with a plain label. The `"network-merging"` list keeps its three ids and parameters.
2. `src/app/registry.ts`: the `weights-as-tissue` subtitle and description describe a network learning to draw a butterfly, and the `network-merging` subtitle asks its question of the butterfly and the planarian. Nothing else in either entry changes, and no other entry changes.
3. `src/app/about.ts`: in `weights-as-tissue`, the history keeps the planarian study as where the idea comes from but no longer says the network draws the worm, and the maths does not claim that each step compares the whole picture (a step fits one quarter of it; the four quarters interleave and take turns). In `network-merging`, the maths names the butterfly and the planarian as the two artworks. Sources and their links stay.
4. `essays/weights-as-tissue.md`: the frontmatter subtitle is the catalogue's, word for word; the opening describes what a visitor now sees (the butterfly); the picture is 64 by 64 and the network has 4,851 weights and biases; the training paragraph is true of one quarter of the picture a frame; the planarian keeps its paragraph as the picture Michael Levin's work suggested and as one of the pictures on offer. British English, no em or en dashes.
5. `essays/network-merging.md`: the frontmatter subtitle is the catalogue's; A learns the butterfly and B the planarian; 4,096 positions and 12,288 colour values; what to watch for at the midpoint is described from the page as it now looks, after you have looked. The Siblings and Strangers paragraphs stay true (the kernel's 300 shared steps and 900 in all are unchanged). British English, no em or en dashes.
6. `public/thumbnails/weights-as-tissue.png` and `public/thumbnails/network-merging.png`, each 640 by 400, drawn again by `node scripts/generate-thumbnails.mjs --only weights-as-tissue,network-merging --port 5304`. No other file under `public/thumbnails/` changes.
7. `scripts/generate-thumbnails.mjs`, only if a thumbnail does not show its learnt pictures at today's step counts (400 and 1080): the `STEPS_BY_SLUG` entry for that slug and nothing else.
8. The look pack. The three contracts write it under `state/uat/203-picture-exhibits-butterfly/look/`: `tissue/01-opening.png` to `tissue/11-heavy-damage-healed.png`, `merging/01-opening.png` to `merging/07-portrait.png` (frames `04-siblings-blend-0`, `-1` and `-0.5` among them) and `thumbnails/` with a copy of each thumbnail. `01-opening.png` is the whole page as a visitor sees it; every other frame shows the canvas alone. Run all three contracts on the final tree, after your last source edit, so the verifier judges frames from the build it reviews, and list the frames in the envelope.

The three frozen oracles are already committed. Do not edit anything between their markers.

## Constraints

- Nothing under `src/sims`, `art`, `training` or `e2e` changes, and nothing in `src/app` beyond the three files named. If a contract fails on the kernels' behaviour, that is card 202's ground: report it with the failing assertion and stop, do not patch a kernel here.
- Other sims' catalogue entries, About texts, presets, thumbnails and essays are unchanged.
- Text is British English with no em or en dashes; sources keep working links or full references. No new dependency. No absolute home-directory paths in committed files.
- The lasting-scar reading of card 177 stands: after the brush, weight rows that stay dark once the picture has healed are accepted, provided every damaged band shows lit blocks that the damaged frame does not.

## Checks

- green: npm run verify
- red: PICTURE_EXHIBITS=203 npx playwright test -c e2e/picture-exhibits-203.config.ts
- red: TISSUE_EXHIBIT=177 npx playwright test -c e2e/weights-as-tissue-177.config.ts
- red: MERGING_EXHIBIT=179 npx playwright test -c e2e/network-merging-179.config.ts
- green: scripts/check-contract-test-gate.sh --verify-card docs/stages/203-picture-exhibits-butterfly.md

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage. Each contract starts its own Vite server on its own port (5303, 5277, 5279) and waits for pictures, never for frame rates.

1. Worker and verifier: `npm run verify` exits 0 with zero failing tests. Judge the exit code and the fail count only. Baseline, the commit that carries this card: exit 0; see Contract test.
2. Worker and verifier: `PICTURE_EXHIBITS=203 npx playwright test -c e2e/picture-exhibits-203.config.ts` passes all 6 tests with no skips. Baseline: red; see Contract test for what fails on this commit and what still fails once card 202 has landed.
3. Worker and verifier: `TISSUE_EXHIBIT=177 npx playwright test -c e2e/weights-as-tissue-177.config.ts` passes all 5 tests with no skips. Baseline: red on this commit (40 cell pictures); once card 202 has landed, c1 alone fails, on the preset list.
4. Worker and verifier: `MERGING_EXHIBIT=179 npx playwright test -c e2e/network-merging-179.config.ts` passes all 6 tests with no skips. Baseline: red on this commit (40 cell pictures); green once card 202 has landed, so here it is a regression guard for the kernels and the page.
5. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card` exits 0 for each of `docs/stages/203-picture-exhibits-butterfly.md`, `docs/stages/177-weights-as-tissue-exhibit.md` and `docs/stages/179-network-merging.md`. Baseline: all three green.
6. Verifier, thumbnails: exactly two paths under `public/thumbnails` differ from the dispatch base, `public/thumbnails/weights-as-tissue.png` and `public/thumbnails/network-merging.png`, each modified. Where the candidate's changes are uncommitted, `git status --porcelain public/thumbnails` prints exactly those two lines, each with `M` in one status column and nothing else. Where the candidate is a preserved commit, `git diff --no-renames --name-status <dispatch base> <candidate> -- public/thumbnails` prints exactly two lines, `M` then each path. Baseline: prints nothing.
7. Verifier, scope: every path that differs from the dispatch base is in Intended path claims, apart from the `state` path the dispatch creates (`git status --porcelain --untracked-files=all` for an uncommitted candidate, `git diff --name-only <dispatch base> <candidate>` for a preserved commit; ignored paths such as `.test-build/`, `dist/` and `test-results/` do not appear). `git diff --stat <dispatch base> -- src/sims art training e2e` prints nothing.
8. Verifier, look pack: open every PNG under `state/uat/203-picture-exhibits-butterfly/look/` beside the four reference images and judge it against the Visual goal, one sentence of evidence per image. A frame showing a named failure look is a FAIL whatever criteria 2 to 4 say. The About popover open over the right of the stage in `01-opening.png` is the lab's desktop default, not a failure look. In `tissue/04-recovered.png` rows that stay dark are an accepted scar; every damaged band shows lit blocks that `tissue/03-damaged.png` does not.
9. Verifier, reading, one sentence of evidence each: (a) the two essays and the two About entries say nothing that card 202's kernels make untrue (picture size, parameter count, which picture each network learns, what a training step compares, the 300 and 900 step counts); (b) the planarian is still credited to Levin's regeneration work in the Weights as Tissue essay and About text; (c) every source cited before is still cited, with a working link or a full reference; (d) the new and changed lines read as British English and `grep -n` for the en and em dash characters over the two essays and over the changed lines of `about.ts` and `registry.ts` finds nothing; (e) no catalogue entry, About entry, preset list or essay of another sim changed.

**Finish line.** Criterion 8 is judged on the PNGs in the look folder and the four reference images: the verifier captures no further viewport, preset or state. Frames cannot show how quickly a picture forms; that is the worker's reported poll times and the operator's look, never a verifier judgement. Criterion 9 is judged by reading the two essays and the changed lines of `registry.ts`, `about.ts` and `presets.ts` for the five items it names. These cases are the whole of criteria 8 and 9; anything further the verifier finds goes in `additional_findings` as a proposed follow-up with its reproduction, and fails the stage only if it breaks a listed case or another criterion.

**After the verdict.** A pass here is not the end of the card's purpose: the operator looks at both sims on the live page before card 204 is queued, and his look can reopen this card.

## Contract test

- **Test file:** e2e/picture-exhibits-203.contract.spec.ts
- **Oracle command:** `PICTURE_EXHIBITS=203 npx playwright test -c e2e/picture-exhibits-203.config.ts` (all 6 skip without the flag)
- **Assertions digest:** sha256:b46ab8c6821f47d87afc972cf0382e39229b05a02e43f2f3ddf0c53157dae1f9
- **Oracle proof:** two bases, because this card starts from card 202's tree, not from today's. (a) Once card 202 has landed, measured on a throwaway copy of this tree carrying the orchestrator's reference of card 202 and nothing else (never committed): with `PICTURE_EXHIBITS=203` the file exits 1 with 4 failed and 2 passed. x1 fails first at `tissue subtitle names the butterfly` (the catalogue still says flatworm); x2 at `not the 40 cell thumbnail`; x3 at `the preset menu offers butterfly`, after the planarian and the AW mark presets drew their pictures; x4 at `the struck butterfly heals`, because the preset strikes the planarian (error 0.14 against the butterfly). x5 and x6 pass there and guard the kernels on the page. On the same copy contract 177 exits 1 with c1 alone failing, on the preset list, and contract 179 passes 6 of 6 in 1.8 minutes. (b) On the commit that carries this card (40 cell kernels): this file exits 1 with all 6 failed (x1 at `tissue subtitle names the butterfly`, x2 at `weights-as-tissue: not the 40 cell thumbnail`, x3 at `the sim opens on the butterfly` after its 150 s poll, x4 at `the strike shows in the picture`, x5 at `siblings: both parents learnt`, x6 at `three equal panels of at least two cells a pixel`); contract 177 exits 1 with all 5 failed (c1 on the preset list; c2 to c5 each at its learnt poll, because a 40 cell picture never matches the 64 cell artwork, so that run takes about ten minutes); contract 179 exits 1 with 3 failed and 3 passed (k1 on the kernel surface, k3 at `siblings: parents learnt`, e2 at `both parents learn`; k2, k4 and e1 pass there). Without their flags the three files skip every case, and `npm run verify` exits 0 (673 tests, 519 pass, 0 fail, 154 skipped; build clean). Positive side: on the same copy plus a minimal reference of this card (four presets, the catalogue, About and essay lines edited just far enough to be true, both thumbnails drawn by `scripts/generate-thumbnails.mjs --only`), all three contracts passed: this file 6 of 6 in 1.5 minutes, 177 5 of 5 in 52 seconds (c3, the brush on a paused page, took 37 s) and 179 6 of 6 in 1.7 minutes. The heavy-damage case paused the page inside its nine-frame allowance and read the struck picture. `npm run verify` exits 0 on that full reference too (673 tests, 519 pass, 0 fail, 154 skipped; build clean), with seven of this card's eight claimed paths changed (`scripts/generate-thumbnails.mjs` needed no change) and nothing outside the two cards' claims. The copy ran the frozen blocks this card and cards 177 and 179 record: the digests match. Twelve of that run's frames are in `docs/plans/assets/2026-12-05-picture-exhibits-reference-build.png`. The harness's baseline replay (`autometta card-test`) cannot run these: its disposable clone carries no dependencies (card 202 records the same gap).
- **Re-pinned regressions:** `e2e/weights-as-tissue-177.contract.spec.ts` and `e2e/network-merging-179.contract.spec.ts` keep their markers for cards 177 and 179; their new digests are recorded on those cards with dated notes. What moved, with the operator's approval of 2026-12-05: in both, the artwork and the sizes (64 cells, 12,288 values, 4851 parameters) and the look folder. In 177: the opening picture is the butterfly; the preset list adds `butterfly`, pins `planarian` to its picture and heavy damage to the butterfly; every bound (0.01 learnt, 0.03 broken, 25 distinct weight colours, 20 per cent bright, 30 per cent changed by the brush, upside down at least three times the upright error) is unchanged and was re-measured. In 179: parent A is the butterfly and parent B the planarian; the layout grids and the scale floor follow 64 cell panels (three panels from 200 by 80); k3's bounds are card 202's (parents at most 0.004, sibling midpoint at most 0.022, stranger midpoint at least 0.027 and 1.8 times the sibling's); k2 asserts the exact ends for the networks while training and k4 asserts them for the pictures once trained, at the change and a call later (decision 3 above); e2 also checks that parent B is upright.
- **Frozen contracts this card does not run:** contracts of other cards that pin wording, the slug set or the thumbnail set read red only under their own flags, as on the base (`src/app/emDashSweep.contract.test.cjs` among them). Card 173's and card 202's kernel oracles are node tests inside `npm run verify`, skipped without their flags; this card changes nothing they read.

## Out of scope

The kernels and everything under `src/sims`; the artwork; the neural cellular automaton, its catalogue entry, presets, essay and `README.md` line (card 204); `src/app/qualityProfiles.ts` and the desktop grid (decision 4); the colour, render-mode and gallery settings of the two sims; the metrics chart; preset deep links; `docs/INTERFACE.md`; other sims' text, presets and thumbnails; the three frozen oracles between their markers.

## Budget

- **Worker wall-clock:** 120 minutes
- **Verifier wall-clock:** 60 minutes
- **Spend basis:** 10.2M per attempt. One attempt is estimated at 4.9M worker and 5.3M verifier tokens including cached reads, the 30 November estimate cards 177 and 179 used for the same two exhibits.
- **Fix rounds:** 3

## Dispatch envelope

Write `state/envelopes/203-picture-exhibits-butterfly.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes`, `worker_identity`. Return the exact commands and exits; each contract's per-test results with how long each poll took to settle (a reported measurement, never a criterion); the grid the page chose at 1440 by 900 and at 390 by 844 for each sim; how the thumbnails were made; the look-pack paths; and one sentence on what you see at the sibling and stranger midpoints. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Run everything in the foreground: never start a background process and wait for it. Write the envelope as the final action.

## Family-specific notes

Both roles need a browser, and this card declares Requires GUI. The operator's look server on port 5174 serves the primary checkout; leave it alone. Each contract's config starts its own server from the run worktree on 5303, 5277 or 5279, and the thumbnail generator uses 5304; check `lsof -nP -iTCP:<port> -sTCP:LISTEN` first, stop only a server you started, and never use 5173 or 5174. Run the three contracts one after another, not at once. Headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the Playwright config already passes them. Run browser checks headless; go headed only if a criterion cannot be met headless, and batch such checks into one launch. Do not edit a source file while a Playwright run is in flight: the dev server reloads the page under the test.

The contracts hide everything on the page except the sim canvas before any pixel or pointer check and drive the controls by events, not clicks; the preset menu is the `select` in the "Kernel preset" row of the parameters panel. Contract 177's c3 draws 25 brush strokes on a paused page and each brush event redraws the whole 64 cell picture, so it runs for some tens of seconds without a frame; that is expected. The heavy-damage case pauses the page from inside, three frames after the strike at 600 steps, so its frame does not depend on the frame rate.

The machine is shared with model training and other runs, so the page may step slowly. The contracts wait for pictures with polls of up to 150 s; a slow page is not a failure and is never a reason to change a threshold. Running this card's commands writes git-ignored output (`.test-build/`, `dist/`, `test-results/` and `state/uat/203-picture-exhibits-butterfly/`); that is expected, is not a change to the tree, and both seats may do it.
