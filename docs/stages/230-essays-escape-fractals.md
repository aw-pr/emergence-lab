# Stage card 230-essays-escape-fractals: The Mandelbrot, Julia and Burning Ship essays are full length and true of the sims

## Metadata

- **Authored:** 2026-12-27
- **Orchestrator:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Worker:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** high
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/230-essays-escape-fractals
- **Path claims:** essays/mandelbrot.md, essays/julia-set.md, essays/burning-ship.md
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

- `essays/mandelbrot.md`
- `essays/julia-set.md`
- `essays/burning-ship.md`

`ESSAYS_230=1 node --test src/app/essays230.contract.test.cjs` shows the mechanical half. The verifier's reading (criteria 3 to 5) shows the rest.

## Inputs (read these in your own context)

- the three essays above
- `essays/self-sorting-cells.md` and `essays/particle-life.md` (the depth, plainness and shape to match)
- `src/sims/mandelbrot/kernel.ts`, `src/sims/julia-set/kernel.ts`, `src/sims/burning-ship/kernel.ts`, `src/app/fractalDeep.ts`
- `src/app/about.ts` and `src/app/registry.ts` (these three sims' entries only)
- `src/app/presets.ts` (these three sims' presets only), `src/app/qualityProfiles.ts` (opening grid and device-tier overrides)
- `src/app/essays230.contract.test.cjs` (the frozen test)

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

**mandelbrot**

- Zoom runs to 1e30, with a different calculation at depth: check what the page does there before describing it.
- The old subtitle-like opening ("Quadratic cardioid shoreline") explains nothing to a new reader.
- The colour cycles by itself at the default Cycle speed.

**julia-set**

- The page opens at c = -0.4 + 0.6i and Zoom 1.45. Say what that c gives.
- Presets are Dendrite seed and Douady rabbit.

**burning-ship**

- The page opens at Center X -1.755, Center Y -0.03, Zoom 14, already close in on a ship, not on the whole set.
- Check which way up the picture is drawn and what the folds do and do not mirror.

## Confirmed sources and facts

Checked on the web on 2026-12-27. Every link in an essay must be one of the links the frozen test lists for it, which are the ones marked **Source** here.

### mandelbrot

- S1 **Source** B. B. Mandelbrot, "Fractal aspects of the iteration of z→λz(1−z) for complex λ and z" (Annals of the New York Academy of Sciences, 1980): the 1980 paper, on the closely related quadratic family. https://doi.org/10.1111/j.1749-6632.1980.tb29690.x
- S2 **Source** A. Douady and J. H. Hubbard, "On the dynamics of polynomial-like mappings" (Annales scientifiques de l'ENS, 1985): a foundational theory paper. Say no more than that of its contents. https://doi.org/10.24033/asens.1491
- S3 **Source** M. Shishikura, "The Hausdorff Dimension of the Boundary of the Mandelbrot Set and Julia Sets" (Annals of Mathematics, 1998): proves the boundary has dimension 2. https://doi.org/10.2307/121009
- S4 **Source** H.-O. Peitgen and P. H. Richter, *The Beauty of Fractals* (Springer, 1986): an illustrated survey. https://doi.org/10.1007/978-3-642-61717-1
- F1 Robert Brooks and Peter Matelski defined and drew the set in 1978 (published 1981), before Mandelbrot.
- F2 Mandelbrot first visualised it on 1 March 1980 at IBM's Thomas J. Watson Research Center, and at first conjectured that it was disconnected.
- F3 Adrien Douady and John Hubbard proved it is connected and named it after Mandelbrot.
- F4 Whether the set is locally connected (the MLC conjecture) is still unproven.
- F5 The small copies inside the set are near copies, not exact ones.

### julia-set

- S1 **Source** G. Julia, "Mémoire sur l'itération des fonctions rationnelles" (Journal de Mathématiques Pures et Appliquées, 1918): Julia's founding memoir. https://www.numdam.org/item/JMPA_1918_8_1__47_0/
- S2 **Source** P. Fatou, "Sur les équations fonctionnelles" (Bulletin de la Société Mathématique de France, 1919), the first of a series: Fatou's parallel founding work. https://doi.org/10.24033/bsmf.998
- S3 **Source** H.-O. Peitgen and P. H. Richter, *The Beauty of Fractals* (Springer, 1986): an illustrated survey. https://doi.org/10.1007/978-3-642-61717-1
- F1 The points whose sequence stays bounded form the *filled* Julia set. The Julia set proper is its boundary.
- F2 An escape radius of 2 is valid when |c| is at most 2. In general a radius R works when R² − R is at least |c|.
- F3 For c inside the Mandelbrot set the Julia set is connected. For c outside it the Julia set is a scatter of disconnected points, a Cantor set, sometimes called Fatou dust.
- F4 Julia's 199-page memoir won the French Academy's Grand Prix des Sciences Mathématiques in 1918, when Julia was 25.
- F5 The work was largely forgotten until Mandelbrot's citation of it in the 1970s helped bring it back.

### burning-ship

- S1 **Source** M. Michelitsch and O. E. Rössler, "The 'burning ship' and its quasi-Julia sets" (Computers & Graphics, 1992): the original description. The title in the old essay is wrong. https://doi.org/10.1016/0097-8493%2892%2990032-Q
- S2 **Source** "Burning Ship fractal" (Wikipedia): gives the formula, the 1992 attribution and the point that the map is not analytic. It does not survey named regions. https://en.wikipedia.org/wiki/Burning_Ship_fractal
- S3 **Source** H.-O. Peitgen and P. H. Richter, *The Beauty of Fractals* (Springer, 1986): background on escape-time fractals. It predates this one. https://doi.org/10.1007/978-3-642-61717-1
- F1 The map is not analytic: taking absolute values breaks the Cauchy-Riemann equations, the condition for being differentiable as a function of a complex number.
- F2 Many published images are flipped vertically so that the ship sits upright, so which half is "upper" depends on the renderer.
- F3 Small ships recur along the fractal, so it has not simply lost self-similarity.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `essays/mandelbrot.md`
2. `essays/julia-set.md`
3. `essays/burning-ship.md`
4. `state/uat/230-essays-escape-fractals/claims.md` (evidence, git-ignored): one table per essay with a row for every sentence that states a fact, in essay order. Columns: the sentence, its kind, its evidence. Kinds:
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

- red: ESSAYS_230=1 node --test src/app/essays230.contract.test.cjs
- green: node --test src/app/essays230.contract.test.cjs
- green: EM_DASH_184=1 node --test --test-name-pattern "no em dash is left|catalogue entry keeps|About entry keeps|catalogue slug" src/app/emDashSweep.contract.test.cjs

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Verifier: `ESSAYS_230=1 node --test src/app/essays230.contract.test.cjs` passes all 15 tests with none skipped. Base: 15 run, 9 fail.
2. Verifier: the third Check passes 4 tests, and `git diff --name-only HEAD` with `git status --short --untracked-files=all` lists exactly the three essays (git-ignored output and the `state` link aside).
3. Verifier, code truth: for every `code` row in `claims.md`, open the cited line and confirm the sentence is true of it. A `reasoning` row needs no line of its own: confirm that it follows from the rows it names. A sentence that is false of the kernel, controls, defaults, presets or colours is a FAIL.
4. Verifier, behaviour truth: rerun each evidence script and confirm its output supports the sentence. Judge each suggestion under "Parameters to try" on two points: a visitor can do it with the named control, and the stated result is what the script or the code shows.
5. Verifier, completeness: read the three essays once from top to bottom. A sentence that states a fact and has no row, or a `source` row that says more than the card's fact does, is a FAIL. Quote the sentence.

**Finish line.** Criteria 3 to 5 cover the sentences below the front matter in these three essays and nothing else. The front matter is fixed by the frozen test and is not judged for truth. Taste, wording, word choice and suggestions for more content are not failures: put them in `additional_findings`. When a sentence is wrong, name every wrong sentence found in the same reading, so one repair fixes them all.

## Contract test

- **Test file:** src/app/essays230.contract.test.cjs
- **Assertions digest:** sha256:415e87c0cbfa2becad640e368c0c4570008bafd5bc2494e9d476ddf11f936428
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

Run the Checks with `scripts/run-checks.sh --out FILE CARD` from the Autometta scripts root if it is available to your seat, repeating the call while it exits 3; otherwise run them one at a time. Write `state/envelopes/230-essays-escape-fractals.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes`, `worker_identity` as your final action. In `notes` give the word count of each essay, the exact commands and exits, the statements in the old essays that were wrong, and any fault found in the About or catalogue text. State the result honestly.

## Family-specific notes

None. Both seats run Node only; no network and no browser.

## Preparation

Ordinary card: strict lint, card-test, base red, positive and negative controls were run. The optional cold read was taken once for the batch. Preparation receipt: `state/prep-receipts/essays-20261227.json`.

## Recovery log

- Fixer round 1, dispatched 2026-12-27T21:11:11Z on base f6a81023b39681efbebd2a91fbf2c9a00e3c98c1. Fixed from baea4936a3f115f89d7a3d95b1579182070e943b (wip/230-essays-escape-fractals-attempt-1) in 119863e57c568a069f41ee1169b43c03021e9675. Statement about the picture that is true of only one of the two drawing paths, Symmetry of the escape values stated as symmetry of the rendered picture. Evidence in state/uat/230-essays-escape-fractals/fix/1/evidence.md.
