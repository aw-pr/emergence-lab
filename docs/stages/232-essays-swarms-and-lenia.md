# Stage card 232-essays-swarms-and-lenia: The Boids, Physarum and Lenia essays are full length and true of the sims

## Metadata

- **Authored:** 2026-12-27
- **Orchestrator:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Worker:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** high
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/232-essays-swarms-and-lenia
- **Path claims:** essays/boids.md, essays/physarum.md, essays/lenia.md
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

- `essays/boids.md`
- `essays/physarum.md`
- `essays/lenia.md`

`ESSAYS_232=1 node --test src/app/essays232.contract.test.cjs` shows the mechanical half. The verifier's reading (criteria 3 to 5) shows the rest.

## Inputs (read these in your own context)

- the three essays above
- `essays/self-sorting-cells.md` and `essays/particle-life.md` (the depth, plainness and shape to match)
- `src/sims/boids/kernel.ts`, `src/sims/physarum/kernel.ts`, `src/sims/lenia/kernel.ts`, `src/app/boidsGpu.ts`
- `src/app/about.ts` and `src/app/registry.ts` (these three sims' entries only)
- `src/app/presets.ts` (these three sims' presets only), `src/app/qualityProfiles.ts` (opening grid and device-tier overrides)
- `src/app/essays232.contract.test.cjs` (the frozen test)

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

**boids**

- The page opens on desktop with 28,000 boids in five flocks already heading together, not from noise. Tablets and phones open with fewer (`qualityProfiles.ts`).
- Separation radius (27) is larger than Visual radius (14) by default: check how the kernel uses each.
- The old text dates the model to 1986 in one place and 1987 in another. Obstacle layouts are a feature of the page worth describing.
- Large neighbourhoods may be sampled, not summed: check before saying a boid sees every neighbour.

**physarum**

- Evaporation is the fraction of trail kept, so a higher number means slower loss. The old text is right but confusing on this.
- Check the kernel's sensing rule against Jones's: random turns, ties, and wrapping at the edges.

**lenia**

- Growth drift sweeps the growth centre slowly back and forth by default, so the rule itself moves. The old text does not say so.
- Check the claims about which way creatures change with the growth centre by measuring.

## Confirmed sources and facts

Checked on the web on 2026-12-27. Every link in an essay must be one of the links the frozen test lists for it, which are the ones marked **Source** here.

### boids

- S1 **Source** C. W. Reynolds, "Flocks, herds and schools: A distributed behavioral model" (ACM SIGGRAPH Computer Graphics, 1987): the model in which each simulated bird steers from what it perceives locally. https://doi.org/10.1145/37402.37406
- S2 **Source** C. Reynolds, "Boids: Background and Update": Reynolds's own page. Replaces the "boids.co.uk" pages in the old essay, which is a parked domain. https://www.red3d.com/cwr/boids/
- S3 **Source** I. D. Couzin and others, "Collective Memory and Spatial Sorting in Animal Groups" (Journal of Theoretical Biology, 2002): small changes in individual rules produce sharp changes in the group. https://doi.org/10.1006/jtbi.2002.3065
- S4 **Source** M. Ballerini and others, a field study of starlings (Proceedings of the National Academy of Sciences, 2008): each bird interacts with about six or seven neighbours whatever their distance. https://doi.org/10.1073/pnas.0711437105
- F1 Reynolds made the model in 1986 and published it at SIGGRAPH in 1987.
- F2 Obstacle avoidance and goal seeking were extra behaviours, not products of the three rules.
- F3 *Batman Returns* (1992) used modified versions of the software for bat swarms and penguin flocks. "Stampedes" is unconfirmed: drop it.
- F4 In the original, a boid's neighbourhood is set by a distance and an angle from its direction of flight. Check whether this kernel uses an angle.
- F5 Reynolds received an Academy Scientific and Technical Award in 1998.

### physarum

- S1 **Source** J. Jones, "Characteristics of Pattern Formation and Evolution in Approximations of Physarum Transport Networks" (Artificial Life, 2010): simple particle agents that follow a chemical trail form changing transport networks. https://doi.org/10.1162/artl.2010.16.2.16202
- S2 **Source** A. Tero and others, "Rules for Biologically Inspired Adaptive Network Design" (Science, 2010): networks grown by Physarum have efficiency, fault tolerance and cost comparable to the Tokyo rail system. https://doi.org/10.1126/science.1177894
- S3 **Source** T. Nakagaki, H. Yamada and Á. Tóth, "Maze-solving by an amoeboid organism" (Nature, 2000): the maze result. https://doi.org/10.1038/35035159
- F1 Tero's result is comparable performance, not a copy of the rail layout: the old wording overstates it. How the food was placed is unconfirmed: leave it out.
- F2 Pierre-Paul Grassé coined "stigmergy" in 1959 to describe how termites build nests.
- F3 Jones reports that changing the parameters gives spots, labyrinths and net-like patterns.
- F4 Whether this kernel's steering matches Jones's rule in detail is unconfirmed. Describe what the kernel does and do not claim it is identical.

### lenia

- S1 **Source** B. W.-C. Chan, "Lenia: Biology of Artificial Life" (Complex Systems, 2019): introduces the system and reports more than 400 species in 18 families. https://arxiv.org/abs/1812.05433
- S2 **Source** B. W.-C. Chan, "Lenia and Expanded Universe" (ALIFE, 2020): extends it to higher dimensions and to several kernels and channels, and reports self-replication there. https://arxiv.org/abs/2005.03742
- S3 **Source** S. Rafler, "Generalization of Conway's 'Game of Life' to a continuous domain - SmoothLife" (arXiv, 2011): an earlier continuous version of Life. https://arxiv.org/abs/1111.1567
- S4 **Source** Chan's Lenia project page, which links to demonstrations and code. https://chakazul.github.io/lenia.html
- F1 The name comes from the Latin *lenis*, "smooth".
- F2 The catalogue of species also varies the shape of the kernel, so "all living inside a three-parameter rule" is wrong.
- F3 The paper gives the glider *Orbium* a growth centre of 0.15 and a growth width of 0.016. Do not claim that Orbium appears in this sim unless a script shows it.
- F4 Many species were found by interactive evolutionary search.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `essays/boids.md`
2. `essays/physarum.md`
3. `essays/lenia.md`
4. `state/uat/232-essays-swarms-and-lenia/claims.md` (evidence, git-ignored): one table per essay with a row for every sentence that states a fact, in essay order. Columns: the sentence, its kind, its evidence. Kinds:
   - `code`: what the rule, a default, a range, a preset, a colour or an interaction is. Evidence is `file:line`.
   - `behaviour`: what changing a control does, or what the picture does over time. Evidence is a command and its output, from a small script beside the ledger that runs the compiled kernel (`npx tsc -p tsconfig.test.json` writes `.test-build/`) at the stated settings and prints a number that shows the effect. The grid follows the visitor's window, so measure any count, share or outcome at two or more ordinary grid sizes, one of them a power of two wide, and for as long as a visitor might watch. If the result changes with size or time, the sentence says so or is reworded to what holds at all of them. (Card 228 failed on this: a rule 90 picture measured at 1,440 cells wide goes dark at 1,024.) Before you finish, reread every sentence that gives a number, a bound or a word such as always, never, any, every, unchanged or less than, and try to break it: other starting points, other sizes, the lit WebGL picture as well as the plain Canvas one. An average, a formula's estimate or one run supports only "about", "typically" or "in tests". (Cards 228, 230 and 231 each failed on one such sentence.) Where the result follows directly from one line of code, `file:line` is enough.
   - `source`: history or science. Evidence is the fact's label on this card.
   - `reasoning`: follows from other rows. Name them.

## Constraints

- Change only the three essays. `src/`, `docs/`, the frozen test, the other essays and the About and catalogue text stay as they are. If About or catalogue text is wrong, say so in the envelope's notes and leave it.
- Front matter, title and section names are fixed by the frozen test (case e1).
- A sim that steps on the graphics card on desktop and on the processor elsewhere is described in words true of both, or the essay says which it means.
- No browser, dev server or graphics work: a model is training on this machine's graphics card. Keep each evidence script under about a minute.
- Run everything in the foreground. Make no commits.

## Checks

- red: ESSAYS_232=1 node --test src/app/essays232.contract.test.cjs
- green: node --test src/app/essays232.contract.test.cjs
- green: EM_DASH_184=1 node --test --test-name-pattern "no em dash is left|catalogue entry keeps|About entry keeps|catalogue slug" src/app/emDashSweep.contract.test.cjs

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Verifier: `ESSAYS_232=1 node --test src/app/essays232.contract.test.cjs` passes all 15 tests with none skipped. Base: 15 run, 9 fail.
2. Verifier: the third Check passes 4 tests, and `git diff --name-only HEAD` with `git status --short --untracked-files=all` lists exactly the three essays (git-ignored output and the `state` link aside).
3. Verifier, code truth: for every `code` row in `claims.md`, open the cited line and confirm the sentence is true of it. A `reasoning` row needs no line of its own: confirm that it follows from the rows it names. A sentence that is false of the kernel, controls, defaults, presets or colours is a FAIL.
4. Verifier, behaviour truth: rerun each evidence script and confirm its output supports the sentence. Judge each suggestion under "Parameters to try" on two points: a visitor can do it with the named control, and the stated result is what the script or the code shows.
5. Verifier, completeness: read the three essays once from top to bottom. A sentence that states a fact and has no row, or a `source` row that says more than the card's fact does, is a FAIL. Quote the sentence.

**Finish line.** Criteria 3 to 5 cover the sentences below the front matter in these three essays and nothing else. The front matter is fixed by the frozen test and is not judged for truth. Taste, wording, word choice and suggestions for more content are not failures: put them in `additional_findings`. When a sentence is wrong, name every wrong sentence found in the same reading, so one repair fixes them all.

## Contract test

- **Test file:** src/app/essays232.contract.test.cjs
- **Assertions digest:** sha256:c9581074e0b935f02e08dcecd121a577e7c502f60c7acbea2b0ac063de9a7e12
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

Run the Checks with `scripts/run-checks.sh --out FILE CARD` from the Autometta scripts root if it is available to your seat, repeating the call while it exits 3; otherwise run them one at a time. Write `state/envelopes/232-essays-swarms-and-lenia.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes`, `worker_identity` as your final action. In `notes` give the word count of each essay, the exact commands and exits, the statements in the old essays that were wrong, and any fault found in the About or catalogue text. State the result honestly.

## Family-specific notes

None. Both seats run Node only; no network and no browser.

## Preparation

Ordinary card: strict lint, card-test, base red, positive and negative controls were run. The optional cold read was taken once for the batch. Preparation receipt: `state/prep-receipts/essays-20261227.json`.
