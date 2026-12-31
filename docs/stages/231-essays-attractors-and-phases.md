# Stage card 231-essays-attractors-and-phases: The Lorenz, Clifford and De Jong, and Kuramoto essays are full length and true of the sims

## Metadata

- **Authored:** 2026-12-27
- **Orchestrator:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Worker:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** high
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/231-essays-attractors-and-phases
- **Path claims:** essays/lorenz-attractor.md, essays/clifford-dejong.md, essays/kuramoto-oscillators.md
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

- `essays/lorenz-attractor.md`
- `essays/clifford-dejong.md`
- `essays/kuramoto-oscillators.md`

`ESSAYS_231=1 node --test src/app/essays231.contract.test.cjs` shows the mechanical half. The verifier's reading (criteria 3 to 5) shows the rest.

## Inputs (read these in your own context)

- the three essays above
- `essays/self-sorting-cells.md` and `essays/particle-life.md` (the depth, plainness and shape to match)
- `src/sims/lorenz-attractor/kernel.ts`, `src/sims/clifford-dejong/kernel.ts`, `src/sims/kuramoto-oscillators/kernel.ts`, the Kuramoto class in `src/app/webglRenderer.ts`
- `src/app/about.ts` and `src/app/registry.ts` (these three sims' entries only)
- `src/app/presets.ts` (these three sims' presets only), `src/app/qualityProfiles.ts` (opening grid and device-tier overrides)
- `src/app/essays231.contract.test.cjs` (the frozen test)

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

**lorenz-attractor**

- The page opens at sigma 14, rho 41.6, beta 8/3. The often quoted threshold rho = 24.74 holds for sigma 10 and beta 8/3 only. In general it is sigma(sigma + beta + 3)/(sigma - beta - 1), which is about 26.65 at sigma 14; recompute it.
- "Start two runs from almost the same point" is not possible with one trail.
- The sim holds five attractors. The three Greek-letter controls act on Lorenz alone.

**clifford-dejong**

- There are three maps, including Svensson's; the old text mentions the third only under Provenance.
- Drift amount opens at 0.5, so the four coefficients wander and the figure keeps changing. The old text says nothing of it.
- The Clifford formula with the lone c and d on the cosines is right for Clifford; check De Jong's and Svensson's formulas and their bounds in the code.
- The file has no front matter: add the values the frozen test lists. The opening line under the title may move into What it is.

**kuramoto-oscillators**

- The file has no front matter and no sections: add both as the frozen test lists.
- The page opens in local mode from a vortex and antivortex pair, with a little phase noise. A global mode couples each oscillator to the mean phase.
- The exact critical coupling belongs to the infinite, all-to-all model; say how that differs from four neighbours on a grid.

## Confirmed sources and facts

Checked on the web on 2026-12-27. Every link in an essay must be one of the links the frozen test lists for it, which are the ones marked **Source** here.

### lorenz-attractor

- S1 **Source** E. N. Lorenz, "Deterministic Nonperiodic Flow" (Journal of the Atmospheric Sciences, 1963): the original system. https://doi.org/10.1175/1520-0469%281963%29020%3C0130:DNF%3E2.0.CO;2
- S2 **Source** C. Sparrow, *The Lorenz Equations: Bifurcations, Chaos, and Strange Attractors* (Springer, 1982): a book-length analysis. https://doi.org/10.1007/978-1-4612-5767-7
- S3 **Source** W. Tucker, "A Rigorous ODE Solver and Smale's 14th Problem" (Foundations of Computational Mathematics, 2002): proves that the Lorenz attractor is a strange attractor. https://doi.org/10.1007/s002080010018
- S4 **Source** O. E. Rössler, "An equation for continuous chaos" (Physics Letters A, 1976): the Rössler system. https://doi.org/10.1016/0375-9601%2876%2990101-8
- S5 **Source** R. Thomas, "Deterministic chaos seen in terms of feedback circuits: Analysis, synthesis, 'labyrinth chaos'" (International Journal of Bifurcation and Chaos, 1999): the Thomas system. https://doi.org/10.1142/S0218127499001383
- F1 The famous rounding incident was in 1961, with a twelve-variable weather model on a Royal McBee LGP-30. The three-equation system came afterwards. The About text runs the two together: do not copy it.
- F2 Ellen Fetter ran the numerical simulations and drew the figures for the 1963 paper, and Margaret Hamilton helped with the early computations.
- F3 The phrase "strange attractor" was coined by David Ruelle and Floris Takens in 1971, after Lorenz's paper.
- F4 Philip Merilees supplied the title of Lorenz's 1972 talk about a butterfly in Brazil and a tornado in Texas. Lorenz's earlier image was a seagull.
- F5 The value 24.74 is where the two non-zero fixed points lose stability at sigma 10 and beta 8/3. Do not call it the exact onset of chaos.
- F6 The attractor's dimension is estimated at about 2.06.
- F7 Who first wrote down the "Aizawa" equations is disputed. Name the system without crediting anyone.

### clifford-dejong

- S1 **Source** P. Bourke, "Clifford Attractors": gives the equations and attributes them to Clifford Pickover. https://paulbourke.net/fractals/clifford/
- S2 **Source** P. Bourke, "Peter de Jong Attractors": gives the De Jong and Svensson equations and the 1987 source. https://paulbourke.net/fractals/peterdejong/
- F1 The Clifford map is attributed to Clifford Pickover, who worked for many years at IBM's Watson Research Center. It is also called the Pickover attractor.
- F2 Peter de Jong's map was published in A. K. Dewdney's "Computer Recreations" column in Scientific American in July 1987. The old "Usenet-era" claim is unconfirmed: drop it.
- F3 De Jong's map is x' = sin(a·y) − cos(b·x), y' = sin(c·x) − cos(d·y). The signs and the placing of the coefficients differ from Clifford's, so "replaces the weighted cosines with pure ones" is wrong.
- F4 Johnny Svensson's variant is x' = d·sin(a·x) − sin(b·y), y' = c·cos(a·x) + cos(b·y). Its bounds are |x'| at most |d| + 1 and |y'| at most |c| + 1. Check both formulas against the kernel, which decides.
- F5 The About text gives the Svensson map a left-right symmetry. The formula does not imply one: do not copy it.

### kuramoto-oscillators

- S1 **Source** Y. Kuramoto, "Self-entrainment of a population of coupled non-linear oscillators" (Lecture Notes in Physics, 1975): the original model. https://doi.org/10.1007/BFb0013365
- S2 **Source** S. H. Strogatz, "From Kuramoto to Crawford" (Physica D, 2000): reviews the onset of synchronisation. https://doi.org/10.1016/S0167-2789%2800%2900094-4
- S3 **Source** J. A. Acebrón and others, "The Kuramoto model: A simple paradigm for synchronization phenomena" (Reviews of Modern Physics, 2005): the broad review. https://doi.org/10.1103/RevModPhys.77.137
- S4 **Source** H. Hong, H. Park and M. Y. Choi, "Collective synchronization in spatially extended systems of coupled oscillators with random frequencies" (Physical Review E, 2005): shows that coupling on a lattice behaves very differently from coupling everyone to everyone. https://arxiv.org/abs/cond-mat/0408553
- F1 With all-to-all coupling and infinitely many oscillators there is an exact threshold, K_c = 2/(π·g(0)), where g(0) is the height, at its centre, of the probability density of natural frequencies. That density must be symmetric with a single peak. It is not the number on the sim's **Frequency spread** control.
- F2 On a lattice with random frequencies, full phase synchronisation does not occur up to four dimensions, and shared frequency needs more than two. So the sharp threshold does not carry over to this sim's local mode.
- F3 In the all-to-all model, oscillators whose natural frequency is below K·r in size lock, and the rest drift. Here r measures how coherent the population is.
- F4 Kuramoto built on Arthur Winfree's work of 1967.
- F5 The model is a simplified account of the kind of synchronisation seen in flashing fireflies and heart pacemaker cells. It also describes arrays of Josephson junctions.
- F6 The Millennium Bridge is a disputed example: leave it out.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `essays/lorenz-attractor.md`
2. `essays/clifford-dejong.md`
3. `essays/kuramoto-oscillators.md`
4. `state/uat/231-essays-attractors-and-phases/claims.md` (evidence, git-ignored): one table per essay with a row for every sentence that states a fact, in essay order. Columns: the sentence, its kind, its evidence. Kinds:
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

- red: ESSAYS_231=1 node --test src/app/essays231.contract.test.cjs
- green: node --test src/app/essays231.contract.test.cjs
- green: EM_DASH_184=1 node --test --test-name-pattern "no em dash is left|catalogue entry keeps|About entry keeps|catalogue slug" src/app/emDashSweep.contract.test.cjs

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Verifier: `ESSAYS_231=1 node --test src/app/essays231.contract.test.cjs` passes all 15 tests with none skipped. Base: 15 run, 11 fail.
2. Verifier: the third Check passes 4 tests, and `git diff --name-only HEAD` with `git status --short --untracked-files=all` lists exactly the three essays (git-ignored output and the `state` link aside).
3. Verifier, code truth: for every `code` row in `claims.md`, open the cited line and confirm the sentence is true of it. A `reasoning` row needs no line of its own: confirm that it follows from the rows it names. A sentence that is false of the kernel, controls, defaults, presets or colours is a FAIL.
4. Verifier, behaviour truth: rerun each evidence script and confirm its output supports the sentence. Judge each suggestion under "Parameters to try" on two points: a visitor can do it with the named control, and the stated result is what the script or the code shows.
5. Verifier, completeness: read the three essays once from top to bottom. A sentence that states a fact and has no row, or a `source` row that says more than the card's fact does, is a FAIL. Quote the sentence.

**Finish line.** Criteria 3 to 5 cover the sentences below the front matter in these three essays and nothing else. The front matter is fixed by the frozen test and is not judged for truth. Taste, wording, word choice and suggestions for more content are not failures: put them in `additional_findings`. When a sentence is wrong, name every wrong sentence found in the same reading, so one repair fixes them all.

## Contract test

- **Test file:** src/app/essays231.contract.test.cjs
- **Assertions digest:** sha256:16008eab7fdd318ccc7024315d91a8e651c4e19c92aec198b32ba6881c1b25eb
- **Oracle proof:** on `bb85599d5` plus this card, 11 of 15 cases fail, for the intended reasons: on every essay, length (e2: 167 to 384 words against 550), controls in bold (e4) and linked sources (e5), plus front matter and sections (e1) on the Clifford and Kuramoto essays, which have no front matter. Positive control: a scratch copy of the three files with the same front matter, filler prose, real control names in bold and the listed links passes all 15; the same copy with one invented control, one unlisted link, one em dash and a removed section fails exactly the case that guards each.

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

Run the Checks with `scripts/run-checks.sh --out FILE CARD` from the Autometta scripts root if it is available to your seat, repeating the call while it exits 3; otherwise run them one at a time. Write `state/envelopes/231-essays-attractors-and-phases.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes`, `worker_identity` as your final action. In `notes` give the word count of each essay, the exact commands and exits, the statements in the old essays that were wrong, and any fault found in the About or catalogue text. State the result honestly.

## Family-specific notes

None. Both seats run Node only; no network and no browser.

## Preparation

Ordinary card: strict lint, card-test, base red, positive and negative controls were run. The optional cold read was taken once for the batch. Preparation receipt: `state/prep-receipts/essays-20261227.json`.

## Recovery log

- Fixer round 1, dispatched 2026-12-27T21:52:24Z on base 96001bc3916b508ba049ac0c6555a21fa46798e3. Fixed from 5e463f823534dae331de4c2f10cbcda2cec88616 (wip/231-essays-attractors-and-phases-attempt-1) in 569cdc92230f0a03df55b610f7901cfa89a30d78. An average, or a figure from a small sample or a single random seed, stated as if it held for every start or run.. Evidence in state/uat/231-essays-attractors-and-phases/fix/1/evidence.md.
