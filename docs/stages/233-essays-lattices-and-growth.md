# Stage card 233-essays-lattices-and-growth: The sandpile, Ising and aggregation essays are full length and true of the sims

## Metadata

- **Authored:** 2026-12-27
- **Orchestrator:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Worker:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** high
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/233-essays-lattices-and-growth
- **Path claims:** essays/abelian-sandpile.md, essays/ising-model.md, essays/diffusion-limited-aggregation.md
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

- `essays/abelian-sandpile.md`
- `essays/ising-model.md`
- `essays/diffusion-limited-aggregation.md`

`ESSAYS_233=1 node --test src/app/essays233.contract.test.cjs` shows the mechanical half. The verifier's reading (criteria 3 to 5) shows the rest.

## Inputs (read these in your own context)

- the three essays above
- `essays/self-sorting-cells.md` and `essays/particle-life.md` (the depth, plainness and shape to match)
- `src/sims/abelian-sandpile/kernel.ts`, `src/sims/ising-model/kernel.ts`, `src/sims/diffusion-limited-aggregation/kernel.ts`, `src/app/sandpileGpu.ts`
- `src/app/about.ts` and `src/app/registry.ts` (these three sims' entries only)
- `src/app/presets.ts` (these three sims' presets only), `src/app/qualityProfiles.ts` (opening grid and device-tier overrides)
- `src/app/essays233.contract.test.cjs` (the frozen test)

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

**abelian-sandpile**

- The page opens with a pile sized to the screen and adds no grains, so it shows a relaxation, not grain-by-grain growth.
- The relaxed single-source pile is not the "sandpile identity", which is a different object.
- "Many scattered seed points" is not a control, though a drag on the canvas pours grains.
- Check what happens at the edge of the grid, and how Topple threshold above four shares grains among four neighbours.

**ising-model**

- The old bullets name controls and say what they are for, not what a visitor will see.
- Check the update rule (Metropolis or heat bath, and the order cells are visited) and what the defaults of 2.269 and 0.35 updates mean.
- The file keeps its four front matter keys as they are: it has no subtitle and three keys are quoted.

**diffusion-limited-aggregation**

- Walkers start just beyond the cluster's edge (Spawn radius), not at the edge of the field, and a share of their steps is nudged inward (`INWARD_BIAS`), so the walk is not purely random.
- The page opens with four seed cells and Stickiness 0.45, so "a single seed" and "freezing the instant" are both false. Growth stops short of the boundary.

## Confirmed sources and facts

Checked on the web on 2026-12-27. Every link in an essay must be one of the links the frozen test lists for it, which are the ones marked **Source** here.

### abelian-sandpile

- S1 **Source** P. Bak, C. Tang and K. Wiesenfeld, "Self-organized criticality: An explanation of the 1/f noise" (Physical Review Letters, 1987): systems that evolve to a critical state on their own. https://doi.org/10.1103/PhysRevLett.59.381
- S2 **Source** D. Dhar, "Self-organized critical state of sandpile automaton models" (Physical Review Letters, 1990): an exact account of the critical state. https://doi.org/10.1103/PhysRevLett.64.1613
- S3 **Source** L. Levine, W. Pegden and C. K. Smart, "Apollonian structure in the Abelian sandpile" (Geometric and Functional Analysis, 2016): a mathematical account of the fractal pattern a large single stack leaves. https://arxiv.org/abs/1208.4839
- F1 A relaxed single-source pile and the "sandpile identity" are different objects.
- F2 Under the standard rule (threshold four, one grain to each neighbour) the final state does not depend on the order in which a given set of grains is added or toppled. Do not extend that to other values of **Topple threshold**: at five on a single cell, one drop of 20 grains leaves 0 and four drops of 5 leave 4. The final state does depend on where they are added. The About text says "where" does not matter: do not copy it.
- F3 In two dimensions avalanche sizes do not follow one simple power law (De Menech, Stella and Tebaldi, 1998). Say that they spread over a very wide range with no typical size.
- F4 Experiments on real sand by Jaeger, Liu and Nagel (1989) found no power-law avalanches.
- F5 Beggs and Plenz (2003) found power-law "neuronal avalanches" in slices of rat cortex.

### ising-model

- S1 **Source** E. Ising, "Beitrag zur Theorie des Ferromagnetismus" (Zeitschrift für Physik, 1925): the published account of Ising's thesis. https://doi.org/10.1007/BF02980577
- S2 **Source** L. Onsager, "Crystal Statistics. I. A Two-Dimensional Model with an Order-Disorder Transition" (Physical Review, 1944): the exact solution without a field, and the transition. https://doi.org/10.1103/PhysRev.65.117
- S3 **Source** N. Metropolis and others, "Equation of State Calculations by Fast Computing Machines" (Journal of Chemical Physics, 1953): the acceptance rule. It studied rigid discs, not the Ising model. https://doi.org/10.1063/1.1699114
- F1 Wilhelm Lenz proposed the model in 1920. Ising solved the one-dimensional case in 1924 and found no transition.
- F2 Rudolf Peierls showed in 1936 that a transition does occur in two dimensions or more, before Onsager's exact solution.
- F3 On the square lattice the critical temperature is 2J/(k·ln(1 + √2)), about 2.269 when J and k are 1.
- F4 Ising learned only in 1949 how important the model had become.

### diffusion-limited-aggregation

- S1 **Source** T. A. Witten and L. M. Sander, "Diffusion-Limited Aggregation, a Kinetic Critical Phenomenon" (Physical Review Letters, 1981): the model and its power-law density correlations. https://doi.org/10.1103/PhysRevLett.47.1400
- S2 **Source** M. Matsushita and others, "Fractal Structures of Zinc Metal Leaves Grown by Electrodeposition" (Physical Review Letters, 1984): a measured dimension of 1.66 ± 0.03, close to the model's. https://doi.org/10.1103/PhysRevLett.53.286
- S3 **Source** H. Fujikawa and M. Matsushita, "Fractal Growth of Bacillus subtilis on Agar Plates" (Journal of the Physical Society of Japan, 1989): bacterial colonies with dimension about 1.72. https://doi.org/10.1143/JPSJ.58.3875
- S4 **Source** L. Niemeyer, L. Pietronero and H. J. Wiesmann, on dielectric breakdown (Physical Review Letters, 1984): a related but separate model that gives fractal electrical discharges. https://doi.org/10.1103/PhysRevLett.52.1033
- F1 In two dimensions, off-lattice simulations give a fractal dimension of about 1.71. This sim is on a lattice, with an inward nudge and partial sticking: do not claim that number for it.
- F2 In the bacterial colonies, inner branches stopped growing although there was open space around them, which the authors read as screening by the outer ones.
- F3 The pattern also appears in mineral deposits and in one fluid pushed into another between plates (Hele-Shaw flow).
- F4 "Coral growth" is unconfirmed: drop it. Lightning belongs to the dielectric breakdown model, not to this one.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `essays/abelian-sandpile.md`
2. `essays/ising-model.md`
3. `essays/diffusion-limited-aggregation.md`
4. `state/uat/233-essays-lattices-and-growth/claims.md` (evidence, git-ignored): one table per essay with a row for every sentence that states a fact, in essay order. Columns: the sentence, its kind, its evidence. Kinds:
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

- red: ESSAYS_233=1 node --test src/app/essays233.contract.test.cjs
- green: node --test src/app/essays233.contract.test.cjs
- green: EM_DASH_184=1 node --test --test-name-pattern "no em dash is left|catalogue entry keeps|About entry keeps|catalogue slug" src/app/emDashSweep.contract.test.cjs

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Verifier: `ESSAYS_233=1 node --test src/app/essays233.contract.test.cjs` passes all 15 tests with none skipped. Base: 15 run, 9 fail.
2. Verifier: the third Check passes 4 tests, and `git diff --name-only HEAD` with `git status --short --untracked-files=all` lists exactly the three essays (git-ignored output and the `state` link aside).
3. Verifier, code truth: for every `code` row in `claims.md`, open the cited line and confirm the sentence is true of it. A `reasoning` row needs no line of its own: confirm that it follows from the rows it names. A sentence that is false of the kernel, controls, defaults, presets or colours is a FAIL.
4. Verifier, behaviour truth: rerun each evidence script and confirm its output supports the sentence. Judge each suggestion under "Parameters to try" on two points: a visitor can do it with the named control, and the stated result is what the script or the code shows.
5. Verifier, completeness: read the three essays once from top to bottom. A sentence that states a fact and has no row, or a `source` row that says more than the card's fact does, is a FAIL. Quote the sentence.

**Finish line.** Criteria 3 to 5 cover the sentences below the front matter in these three essays and nothing else. The front matter is fixed by the frozen test and is not judged for truth. Taste, wording, word choice and suggestions for more content are not failures: put them in `additional_findings`. When a sentence is wrong, name every wrong sentence found in the same reading, so one repair fixes them all.

## Contract test

- **Test file:** src/app/essays233.contract.test.cjs
- **Assertions digest:** sha256:9f14a44233538a4a5f57956445086873933b63d5e2557520f0e511e03845299d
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

Run the Checks with `scripts/run-checks.sh --out FILE CARD` from the Autometta scripts root if it is available to your seat, repeating the call while it exits 3; otherwise run them one at a time. Write `state/envelopes/233-essays-lattices-and-growth.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes`, `worker_identity` as your final action. In `notes` give the word count of each essay, the exact commands and exits, the statements in the old essays that were wrong, and any fault found in the About or catalogue text. State the result honestly.

## Family-specific notes

None. Both seats run Node only; no network and no browser.

## Preparation

Ordinary card: strict lint, card-test, base red, positive and negative controls were run. The optional cold read was taken once for the batch. Preparation receipt: `state/prep-receipts/essays-20261227.json`.

## Recovery log

- Fixer round 1, dispatched 2026-12-28T00:42:21Z on base 727791126f71f4af2a9e0584d2c4b278873ed05b. Fixed from 9d63befa01c7ecd530fde9d47043c0d0942e8c3f (wip/233-essays-lattices-and-growth-attempt-1) in 0fcc4b0ce74931ae2110d50de849c80dd7d74a1a. A claim that a control changes only speed or appearance, when it also affects where the run ends. Evidence in state/uat/233-essays-lattices-and-growth/fix/1/evidence.md.
