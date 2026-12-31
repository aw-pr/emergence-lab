# Stage card 229-essays-wave-media: The cyclic automaton, Belousov-Zhabotinsky and Gray-Scott essays are full length and true of the sims

## Metadata

- **Authored:** 2026-12-27
- **Orchestrator:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Worker:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** high
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/229-essays-wave-media
- **Path claims:** essays/cyclic-ca.md, essays/belousov-zhabotinsky.md, essays/gray-scott.md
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

- `essays/cyclic-ca.md`
- `essays/belousov-zhabotinsky.md`
- `essays/gray-scott.md`

`ESSAYS_229=1 node --test src/app/essays229.contract.test.cjs` shows the mechanical half. The verifier's reading (criteria 3 to 5) shows the rest.

## Inputs (read these in your own context)

- the three essays above
- `essays/self-sorting-cells.md` and `essays/particle-life.md` (the depth, plainness and shape to match)
- `src/sims/cyclic-ca/kernel.ts`, `src/sims/belousov-zhabotinsky/kernel.ts`, `src/sims/gray-scott/kernel.ts`, `src/sims/gray-scott/model.ts`, `src/app/grayScottGpu.ts`
- `src/app/about.ts` and `src/app/registry.ts` (these three sims' entries only)
- `src/app/presets.ts` (these three sims' presets only), `src/app/qualityProfiles.ts` (opening grid and device-tier overrides)
- `src/app/essays229.contract.test.cjs` (the frozen test)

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

**cyclic-ca**

- The old text recommends 6 to 8 or 12 to 16 states. The sim opens at 23 with a maximum of 24; measure what fewer states do.
- "Raise the threshold to favour turbulent mixing" needs measuring: a high threshold may freeze the field.

**belousov-zhabotinsky**

- There is no "refractory recovery rate" and there are no "reaction rates" to push. The controls are three diffusions, Feed, Damping and Steps per frame.
- The kernel's own comment says Damping above about 0.04 collapses the medium to a flat state.
- Check the direction of the A, B, C loop and whether any cell has a true refractory period in this kernel.

**gray-scott**

- The page opens at Feed rate 0.018 and Kill rate 0.0487, the Waves preset, not at spots or stripes.
- "V consumes U in a feed reaction" mixes two terms: check the equations. V is removed at a rate that involves both feed and kill.
- Check how the field is seeded; the old text says a central seed.

## Confirmed sources and facts

Checked on the web on 2026-12-27. Every link in an essay must be one of the links the frozen test lists for it, which are the ones marked **Source** here.

### cyclic-ca

- S1 **Source** R. Fisch, J. Gravner and D. Griffeath, "Cyclic Cellular Automata in Two Dimensions" (in Spatial Stochastic Processes, 1991): describes the phases. https://doi.org/10.1007/978-1-4612-0451-0_8
- S2 **Source** R. Fisch, "Cyclic cellular automata and related processes" (Physica D, 1990). https://doi.org/10.1016/0167-2789%2890%2990170-T
- S3 **Source** R. Fisch, J. Gravner and D. Griffeath, "Threshold-range scaling of excitable cellular automata" (Statistics and Computing, 1991): how the threshold and the neighbourhood's reach change the behaviour. https://doi.org/10.1007/BF01890834
- F1 The phases are debris, droplets, defects and demons, in that order. The About text gives another order: do not copy it.
- F2 A defect is a loop of cells that holds every state in turn. A demon is the efficient spiral centre such a loop can drive, and demons take over from the less efficient spirals.
- F3 With nearest neighbours and a threshold of 1, more states mean a longer opening phase and larger spirals.
- F4 David Griffeath introduced the automaton. The authors wrote of their "great surprise" that the random start settles into large spirals.
- F5 The old essay's ranges (6 to 8 states, 12 to 16 states) are unconfirmed. Replace them with what a script shows.

### belousov-zhabotinsky

- S1 **Source** A. N. Zaikin and A. M. Zhabotinsky, "Concentration wave propagation in two-dimensional liquid-phase self-oscillating system" (Nature, 1970): target waves spreading from pacemaker points in a thin unstirred layer. https://doi.org/10.1038/225535b0
- S2 **Source** A. T. Winfree, "Spiral Waves of Chemical Activity" (Science, 1972): an early report of spiral waves in the reaction. https://doi.org/10.1126/science.175.4022.634
- S3 **Source** A. M. Zhabotinsky, "Belousov-Zhabotinsky reaction" (Scholarpedia, 2007): a first-hand account of the history and mechanism. https://doi.org/10.4249/scholarpedia.1435
- S4 **Source** I. R. Epstein and J. A. Pojman, *An Introduction to Nonlinear Chemical Dynamics* (Oxford University Press, 1998). https://doi.org/10.1093/oso/9780195096705.001.0001
- F1 Boris Belousov found the reaction in about 1951 while looking for an inorganic counterpart of the Krebs cycle. The report was rejected twice, and a short account appeared in 1959 in a collection of radiation medicine papers.
- F2 Anatol Zhabotinsky took it up in the early 1960s and replaced citric acid with malonic acid.
- F3 Belousov's cerium version swings between colourless and yellow. Other catalysts give other colours.
- F4 In a real dish, rings spread from pacemaker points, and spirals usually form where a wave front is broken.
- F5 Belousov died in 1970 and was awarded the Lenin Prize in 1980.
- F6 Davidenko and colleagues recorded spiral waves in isolated heart muscle in 1992.

### gray-scott

- S1 **Source** A. M. Turing, "The chemical basis of morphogenesis" (Philosophical Transactions of the Royal Society B, 1952): the founding proposal that reaction and diffusion could make biological pattern. https://doi.org/10.1098/rstb.1952.0012
- S2 **Source** J. E. Pearson, "Complex Patterns in a Simple System" (Science, 1993): the variety of patterns in this model, dividing spots included. https://doi.org/10.1126/science.261.5118.189
- S3 **Source** P. Gray and S. K. Scott, "Autocatalytic reactions in the isothermal, continuous stirred tank reactor" (Chemical Engineering Science, 1983): the chemistry behind the model. https://doi.org/10.1016/0009-2509%2883%2980132-8
- S4 **Source** K. Sims, "Reaction-Diffusion Tutorial": a visual explanation with a map of feed and kill. https://www.karlsims.com/rd.html
- F1 One U and two V make three V, so V makes more of itself by using up U. "Feed" is the separate supply of fresh U.
- F2 Pearson's patterns arise from large disturbances, not from Turing's instability of a uniform state to tiny ones. So it is not "the textbook example of a Turing pattern": say it is a reaction-diffusion system in the tradition Turing began.
- F3 Lee, McCormick, Pearson and Swinney saw self-replicating spots in an experiment in 1994.
- F4 A standing Turing-type pattern was first shown in a chemical experiment by Castets and colleagues in 1990.
- F5 Kondo and Asai reported a reaction-diffusion wave on the skin of an angelfish in 1995. Sick and colleagues tied hair follicle spacing to such a mechanism in 2006.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `essays/cyclic-ca.md`
2. `essays/belousov-zhabotinsky.md`
3. `essays/gray-scott.md`
4. `state/uat/229-essays-wave-media/claims.md` (evidence, git-ignored): one table per essay with a row for every sentence that states a fact, in essay order. Columns: the sentence, its kind, its evidence. Kinds:
   - `code`: what the rule, a default, a range, a preset, a colour or an interaction is. Evidence is `file:line`.
   - `behaviour`: what changing a control does, or what the picture does over time. Evidence is a command and its output, from a small script beside the ledger that runs the compiled kernel (`npx tsc -p tsconfig.test.json` writes `.test-build/`) at the stated settings and prints a number that shows the effect. The grid follows the visitor's window, so measure any count, share or outcome at two or more ordinary grid sizes, one of them a power of two wide, and for as long as a visitor might watch. If the result changes with size or time, the sentence says so or is reworded to what holds at all of them. (Card 228 failed on this: a rule 90 picture measured at 1,440 cells wide goes dark at 1,024.) Where the result follows directly from one line of code, `file:line` is enough.
   - `source`: history or science. Evidence is the fact's label on this card.
   - `reasoning`: follows from other rows. Name them.

## Constraints

- Change only the three essays. `src/`, `docs/`, the frozen test, the other essays and the About and catalogue text stay as they are. If About or catalogue text is wrong, say so in the envelope's notes and leave it.
- Front matter, title and section names are fixed by the frozen test (case e1).
- A sim that steps on the graphics card on desktop and on the processor elsewhere is described in words true of both, or the essay says which it means.
- No browser, dev server or graphics work: a model is training on this machine's graphics card. Keep each evidence script under about a minute.
- Run everything in the foreground. Make no commits.

## Checks

- red: ESSAYS_229=1 node --test src/app/essays229.contract.test.cjs
- green: node --test src/app/essays229.contract.test.cjs
- green: EM_DASH_184=1 node --test --test-name-pattern "no em dash is left|catalogue entry keeps|About entry keeps|catalogue slug" src/app/emDashSweep.contract.test.cjs

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Verifier: `ESSAYS_229=1 node --test src/app/essays229.contract.test.cjs` passes all 15 tests with none skipped. Base: 15 run, 9 fail.
2. Verifier: the third Check passes 4 tests, and `git diff --name-only HEAD` with `git status --short --untracked-files=all` lists exactly the three essays (git-ignored output and the `state` link aside).
3. Verifier, code truth: for every `code` row in `claims.md`, open the cited line and confirm the sentence is true of it. A `reasoning` row needs no line of its own: confirm that it follows from the rows it names. A sentence that is false of the kernel, controls, defaults, presets or colours is a FAIL.
4. Verifier, behaviour truth: rerun each evidence script and confirm its output supports the sentence. Judge each suggestion under "Parameters to try" on two points: a visitor can do it with the named control, and the stated result is what the script or the code shows.
5. Verifier, completeness: read the three essays once from top to bottom. A sentence that states a fact and has no row, or a `source` row that says more than the card's fact does, is a FAIL. Quote the sentence.

**Finish line.** Criteria 3 to 5 cover the sentences below the front matter in these three essays and nothing else. The front matter is fixed by the frozen test and is not judged for truth. Taste, wording, word choice and suggestions for more content are not failures: put them in `additional_findings`. When a sentence is wrong, name every wrong sentence found in the same reading, so one repair fixes them all.

## Contract test

- **Test file:** src/app/essays229.contract.test.cjs
- **Assertions digest:** sha256:0a42d16e695cd341604020e241ed030e97df09ec03fc6fd410186b4daafa6cf2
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

Run the Checks with `scripts/run-checks.sh --out FILE CARD` from the Autometta scripts root if it is available to your seat, repeating the call while it exits 3; otherwise run them one at a time. Write `state/envelopes/229-essays-wave-media.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes`, `worker_identity` as your final action. In `notes` give the word count of each essay, the exact commands and exits, the statements in the old essays that were wrong, and any fault found in the About or catalogue text. State the result honestly.

## Family-specific notes

None. Both seats run Node only; no network and no browser.

## Preparation

Ordinary card: strict lint, card-test, base red, positive and negative controls were run. The optional cold read was taken once for the batch. Preparation receipt: `state/prep-receipts/essays-20261227.json`.
