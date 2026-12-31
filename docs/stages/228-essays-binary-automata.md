# Stage card 228-essays-binary-automata: The Life, Brian's Brain and elementary automata essays are full length and true of the sims

## Metadata

- **Authored:** 2026-12-27
- **Orchestrator:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Worker:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** high
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/228-essays-binary-automata
- **Path claims:** essays/game-of-life.md, essays/brians-brain.md, essays/elementary-cellular-automata.md
- **Dispatch:** serial
- **Worktree dependencies:** local-copy
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Fix rounds:** 3
- **Amendment authority:** park
- **Pairing rationale:** Reading three kernels closely and writing true, readable prose about them is open-ended, so Opus writes at high effort. Sol 6.1 checks each claim against the code from the other family. The operator's brief of 2026-12-27 set Claude writing seats with Codex verifiers.
- **Open decisions:** none
- **Cold read:** GPT-6.1 Sol at high effort, read-only, 2026-12-27, one read for the six cards: no blockers. Its three contradictions (the sandpile's order rule away from threshold four, the meaning of g in Kuramoto's threshold, how a reasoning row is judged) and its question about front matter are settled in this text.
- **Decided (operator, 2026-12-27):** deepen the short essays, as files in the repository; showing them on the lab page is not part of this work. The rewrite supersedes one case of card 184 by name (see Regression).

## Surfacing concern

`essays/` holds one essay per simulation. The newer ones run from about 520 to 960 words. These three are short, and parts of them are not true of the simulation as it now runs: some suggest settings that do not exist. No code in `src/` loads an essay, so nobody has seen a test fail.

## Objective

Each of these three essays has the depth of the newer ones and every statement in it is true of the current kernel, controls and defaults:

- `essays/game-of-life.md`
- `essays/brians-brain.md`
- `essays/elementary-cellular-automata.md`

`ESSAYS_228=1 node --test src/app/essays228.contract.test.cjs` shows the mechanical half. The verifier's reading (criteria 3 to 5) shows the rest.

## Inputs (read these in your own context)

- the three essays above
- `essays/self-sorting-cells.md` and `essays/particle-life.md` (the depth, plainness and shape to match)
- `src/sims/game-of-life/kernel.ts`, `src/sims/brians-brain/kernel.ts`, `src/sims/elementary-cellular-automata/kernel.ts`
- `src/app/about.ts` and `src/app/registry.ts` (these three sims' entries only)
- `src/app/presets.ts` (these three sims' presets only), `src/app/qualityProfiles.ts` (opening grid and device-tier overrides)
- `src/app/essays228.contract.test.cjs` (the frozen test)

Do not read anything else unless you need to; keep your context lean.

## What each essay must do

- Say what a visitor sees when the page opens, how the rule works as this kernel runs it, why it matters, what to try and where to read more. Explain the idea to a curious reader with no background; define a term the first time it appears.
- Where the kernel departs from the textbook model, say so plainly. A default that changes what the visitor sees belongs in the essay.
- **Every suggestion under "Parameters to try" can be carried out with a control the page has,** and what it says will happen does happen. Put the control's or preset's name in bold exactly as the page shows it. Bold nothing else.
- Keep what is already true and well put. Correct or drop the rest.
- Dates, names, results and references come only from "Confirmed sources and facts" below. Neither seat needs the web. If a historical claim in the present essay is not supported there, drop it.
- 550 to 1,000 words after the front matter. Depth comes from explanation, not padding; about 650 to 850 is usual.
- British English, plain words, short paragraphs. No em dash. No list of three used for rhythm, no "not X but Y" turns, no claims that something is stunning, famous or profound. Wrap or do not wrap lines as the file does now.

## Known leads

Found by the orchestrator while carding. Check each against the code; they are not a complete list.

**game-of-life**

- The page opens with **Spark rate** 0.1, which drips fresh random clusters into the board, so it is not pure Life until that is set to 0. The old essay does not mention it.
- "Seed from a glider or glider-gun pattern" is not possible: the sim starts from random cells (Seed density). Check what a drag on the canvas does.
- Birth, survival and Seed density settings wait for a reset, and shading shows cell age and a fading ghost trail.

**brians-brain**

- The old text has no named control in its suggestions; the controls are Birth count, Seed density and Dying value.
- Two-state automata such as Life do have gliders, and Life also moves; check the comparison with Life before keeping it.

**elementary-cellular-automata**

- Seed mode is a number: 0 one centre cell, 1 random, 2 stripes. Check what the page does when the grid is full, and what happens at the left and right edges.
- The speed control and **Steps per frame** are different settings.

## Confirmed sources and facts

Checked on the web on 2026-12-27. Every link in an essay must be one of the links the frozen test lists for it, which are the ones marked **Source** here.

### game-of-life

- S1 **Source** M. Gardner, "Mathematical Games: The fantastic combinations of John Conway's new solitaire game 'life'" (Scientific American, October 1970): introduced Life to the public. https://doi.org/10.1038/scientificamerican1070-120
- S2 **Source** E. Berlekamp, J. Conway and R. Guy, *Winning Ways for Your Mathematical Plays*, volume 4 (A K Peters, 2004 edition). https://doi.org/10.1201/9780429487309
- S3 **Source** P. Rendell, "Turing Universality of the Game of Life" (in Collision-Based Computing, Springer, 2002): on building a universal computer in Life. https://doi.org/10.1007/978-1-4471-0129-1_18
- F1 Conway chose the rules after long experiment so that behaviour would be hard to predict. Gardner gives the aims: no simple proof that a pattern can grow without limit, some patterns that seem to, and simple starts that change for a long time. "The simplest rule set that was still Turing complete" is wrong: drop it.
- F2 Conway offered $50 for a proof or disproof, by the end of 1970, that no pattern grows without limit. Bill Gosper's team at MIT won it in November 1970 with the glider gun.
- F3 Richard Guy found the glider in 1969 while the group was following the R-pentomino.
- F4 Life can emulate a universal computer, so no general method can decide whether a given pattern will ever appear.

### brians-brain

- S1 **Source** R. Rucker and J. Walker, *CelLab* manual, rules chapter: documents the Brain rule and credits Brian Silverman. https://www.fourmilab.ch/cellab/manual/rules.html
- S2 **Source** T. Toffoli and N. Margolus, *Cellular Automata Machines* (MIT Press, 1987): includes the same rule, according to the CelLab manual. https://doi.org/10.7551/mitpress/1763.001.0001
- S3 **Source** "Brian's Brain" (Wikipedia): the rule, the attribution to Silverman and the relation to Seeds. https://en.wikipedia.org/wiki/Brian%27s_Brain
- S4 **Source** J. M. Greenberg and S. P. Hastings, 1978, on discrete models of excitable media: a related family. https://doi.org/10.1137/0134040
- F1 The birth rule is that of Silverman's two-state rule Seeds. Brian's Brain adds the dying state.
- F2 Dying cells do not count as live neighbours, and nothing can be born into them.
- F3 Most of its patterns are gliders (spaceships), and there are oscillators too. So a contrast with Life's still lifes holds, and a contrast with Life's gliders does not.
- F4 No source confirms when Silverman devised it, or that spirals are typical. Give no date, and mention spirals only if a script or the code shows them.

### elementary-cellular-automata

- S1 **Source** S. Wolfram, "Statistical mechanics of cellular automata" (Reviews of Modern Physics, 1983): an early systematic study of these rules. Do not call it the source of the four classes. https://doi.org/10.1103/RevModPhys.55.601
- S2 **Source** S. Wolfram, "Universality and complexity in cellular automata" (Physica D, 1984): on classes of behaviour. https://doi.org/10.1016/0167-2789%2884%2990245-8
- S3 **Source** M. Cook, "Universality in Elementary Cellular Automata" (Complex Systems, 2004): proves that rule 110 is universal, as Wolfram had conjectured in 1985. https://doi.org/10.25088/complexsystems.15.1.1
- S4 **Source** S. Wolfram, *A New Kind of Science* (2002), page 317: says that Mathematica's integer generator used rule 30. https://www.wolframscience.com/nks/p317/
- F1 Mathematica used rule 30 for random integers in versions before 6.0.
- F2 Only 88 of the 256 rules are truly different once mirror images and swapped colours are set aside.
- F3 Rule 90 from a single cell draws a Sierpiński triangle.
- F4 Any deterministic automaton on a finite row must repeat in the end, so "never repeating" is wrong for a simulation.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `essays/game-of-life.md`
2. `essays/brians-brain.md`
3. `essays/elementary-cellular-automata.md`
4. `state/uat/228-essays-binary-automata/claims.md` (evidence, git-ignored): one table per essay with a row for every sentence that states a fact, in essay order. Columns: the sentence, its kind, its evidence. Kinds:
   - `code`: what the rule, a default, a range, a preset, a colour or an interaction is. Evidence is `file:line`.
   - `behaviour`: what changing a control does, or what the picture does over time. Evidence is a command and its output, from a small script beside the ledger that runs the compiled kernel (`npx tsc -p tsconfig.test.json` writes `.test-build/`) at the stated settings and prints a number that shows the effect. Where the result follows directly from one line of code, `file:line` is enough.
   - `source`: history or science. Evidence is the fact's label on this card.
   - `reasoning`: follows from other rows. Name them.

## Constraints

- Change only the three essays. `src/`, `docs/`, the frozen test, the other essays and the About and catalogue text stay as they are. If About or catalogue text is wrong, say so in the envelope's notes and leave it.
- Front matter, title and section names are fixed by the frozen test (case e1).
- A sim that steps on the graphics card on desktop and on the processor elsewhere is described in words true of both, or the essay says which it means.
- No browser, dev server or graphics work: a model is training on this machine's graphics card. Keep each evidence script under about a minute.
- Run everything in the foreground. Make no commits.

## Checks

- red: ESSAYS_228=1 node --test src/app/essays228.contract.test.cjs
- green: node --test src/app/essays228.contract.test.cjs
- green: EM_DASH_184=1 node --test --test-name-pattern "no em dash is left|catalogue entry keeps|About entry keeps|catalogue slug" src/app/emDashSweep.contract.test.cjs

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Verifier: `ESSAYS_228=1 node --test src/app/essays228.contract.test.cjs` passes all 15 tests with none skipped. Base: 15 run, 9 fail.
2. Verifier: the third Check passes 4 tests, and `git diff --name-only HEAD` with `git status --short --untracked-files=all` lists exactly the three essays (git-ignored output and the `state` link aside).
3. Verifier, code truth: for every `code` row in `claims.md`, open the cited line and confirm the sentence is true of it. A `reasoning` row needs no line of its own: confirm that it follows from the rows it names. A sentence that is false of the kernel, controls, defaults, presets or colours is a FAIL.
4. Verifier, behaviour truth: rerun each evidence script and confirm its output supports the sentence. Judge each suggestion under "Parameters to try" on two points: a visitor can do it with the named control, and the stated result is what the script or the code shows.
5. Verifier, completeness: read the three essays once from top to bottom. A sentence that states a fact and has no row, or a `source` row that says more than the card's fact does, is a FAIL. Quote the sentence.

**Finish line.** Criteria 3 to 5 cover the sentences below the front matter in these three essays and nothing else. The front matter is fixed by the frozen test and is not judged for truth. Taste, wording, word choice and suggestions for more content are not failures: put them in `additional_findings`. When a sentence is wrong, name every wrong sentence found in the same reading, so one repair fixes them all.

## Contract test

- **Test file:** src/app/essays228.contract.test.cjs
- **Assertions digest:** sha256:65c8246279c20ba218c1ac0a4b449f8ec7cc5e40fec5ea2dc5bf3b9982548bbb
- **Oracle proof:** on `bb85599d5` plus this card, 9 of 15 cases fail, for the intended reasons: on every essay, length (e2: 167 to 384 words against 550), controls in bold (e4) and linked sources (e5). Positive control: a scratch copy of the three files with the same front matter, filler prose, real control names in bold and the listed links passes all 15; the same copy with one invented control, one unlisted link, one em dash and a removed section fails exactly the case that guards each.

## Regression

- Superseded by name, on the operator's word of 2026-12-27, file unedited: card 184's case "each swept essay keeps its words, its other characters and its en dashes" (`src/app/emDashSweep.contract.test.cjs`, opt-in `EM_DASH_184=1`). It pins the old wording, so it reads red from here on. Its case "against HEAD, only the swept files change" compares uncommitted work with `HEAD`; it reads red in the run worktree and green again once the stage lands. The other four cases stay green (third Check).
- No other test reads these three essays.

## Out of scope

- Showing essays in the app; the other essays; About, catalogue, presets or kernel changes; anything on `main`, `publish`, the mirror or Promo Flow.

## Budget

- **Worker wall-clock:** 60 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** 7M per attempt, from card 223, whose essay and text work cost 1.8M for the worker and 6.9M to 8.2M for its browser-heavy verifier; this card has more reading and no browser.

## Dispatch envelope

Run the Checks with `scripts/run-checks.sh --out FILE CARD` from the Autometta scripts root if it is available to your seat, repeating the call while it exits 3; otherwise run them one at a time. Write `state/envelopes/228-essays-binary-automata.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes`, `worker_identity` as your final action. In `notes` give the word count of each essay, the exact commands and exits, the statements in the old essays that were wrong, and any fault found in the About or catalogue text. State the result honestly.

## Family-specific notes

None. Both seats run Node only; no network and no browser.

## Preparation

Ordinary card: strict lint, card-test, base red, positive and negative controls were run. The optional cold read was taken once for the batch. Preparation receipt: `state/prep-receipts/essays-20261227.json`.

## Recovery log

- Fixer round 1, dispatched 2026-12-27T19:36:04Z on base 4c6fed37fffc152f12644a3b8bde5f029f0c94ab. Fixed from 909469f8e3ae35661120458206f5f589dc9f9d36 (wip/228-essays-binary-automata-attempt-1) in fd12e1762f45a148da59f2cdff17eb6cecd04d20. Population claim measured at one grid width and stated for all widths. Evidence in state/uat/228-essays-binary-automata/fix/1/evidence.md.
