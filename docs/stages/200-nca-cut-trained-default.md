# Stage card 200-nca-cut-trained-default: the neural cellular automaton opens on the cut-trained planarian only if it regrows measurably better

## Metadata

- **Authored:** 2026-11-28
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Verifier change:** GPT-6.2 Sol to GPT-6.1 Sol on the operator's fleet decision of 30 November 2026.
- **Base branch:** dev
- **Run branch:** autometta/200-nca-cut-trained-default
- **Worker effort:** high
- **Verifier effort:** high
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Depends on:** 186-nca-more-targets
- **Dispatch:** serial
- **Pairing rationale:** mechanical work decided by a frozen measurement: run the comparison, change one default (and the copy that names it) or change nothing, and record the readings. Opus does that reliably. Sol verifies across families: acceptance is a frozen Node oracle plus a short reading. There is nothing to judge by eye, because both weight sets grow the same planarian (each meets MSE under 1e-4 against it at update 300) and the thumbnail is not regenerated.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-28; findings folded in.

## Surfacing concern

After card 186 the lab offers two planarian weight sets: the spike's `planarian` (the opening set, `src/sims/neural-cellular-automaton/weights/planarian.json`, trained with small circular wounds only) and `planarian-regrowth` (card 178's pipeline export, trained with half-plane cuts as well, installed by 186 byte for byte from `training/nca/exports/planarian.json`). The operator decided on 2026-11-28 that the sim should open on the cut-trained set **if, and only if, it regrows better**. Card 178's report cannot settle this: card 178 accepts a set without comparing it with the spike's set, and "better" has to survive noise between seeds. This card puts the decision in a frozen test, so neither the worker's judgement nor a report decides it.

**The metric**, card 178's cut test run through the lab's own kernel. Grow from the centre seed on a 64 by 64 grid at fire rate 0.5 for 100 updates. Zero every channel of rows 32 to 63 through the kernel's `loadFullState`. Run 300 more updates. Take the MSE against the premultiplied planarian placed at (12, 12), over the 64 by 64 by 4 values. A seed is **left in a wrong shape** when that MSE exceeds 1e-4 (card 178's line between regrown and stuck). The oracle does this for both sets on seeds 1 to 120 with the kernel's own generator. Seeds are independent, so it spreads them over worker threads; each seed's result is the same on any thread. It also checks that each cut really removed the lower half, and that the two names run different weights exactly when their files differ, so a no-op cut or two names wired to one set cannot pass as "no flip".

**The rule.** The opening set becomes `planarian-regrowth` exactly when it leaves at least **19 fewer of the 120 seeds** in a wrong shape than `planarian`, **and** its median MSE is no worse. Anything less (a tie, a small gain, a loss) changes nothing.

**How the seed count and the margin were measured (2026-11-28).**
- **Seed count, from cost.** One thread runs the comparison at about 2.5 s a seed a set: 296 s for 2 by 120 runs, with a stand-in kernel at load average 8. Spread over threads (six a set here), the whole oracle took 36 to 41 s. 120 seeds a set therefore leaves wide room inside one foreground command, even if the machine is several times slower on the day (the spike saw the CPU kernel at up to five times today's cost under load).
- **Margin, from the spike's readings.** The spike's set was run with card 175's reference rule on seeds 1 to 160 under two generators (xorshift32 and mulberry32): 39% and 41% of the 320 runs stay above 1e-4. The method is the one used for 40 seeds: treat each set's stuck count as binomial at that rate and take the smallest margin that two identical sets reach with a chance of about 1%. Computed exactly (two independent binomials, 120 trials, p = 0.40), the chance of a gap of 19 or more is 0.73% (18 or more: 1.05%). The binomial model is slightly conservative against the data: on 20-seed blocks of the 320 readings, gaps of at least 6 and 7 occurred 2.3% and 0.8% of the time, where the model gives 3.7% and 1.7%.
- **What now flips reliably.** With the spike's true rate at 0.40, a set whose rate is 0.20 flips 79% of the time, 0.15 flips 96% and 0.125 flips 99%. The throwaway fine-tune of the spike's set with half-plane cuts (2,400 steps on the Mac GPU) left 17 and 16 of 120 seeds stuck under the two generators, against the spike's 42 and 45: gaps of 25 and 29, well past 19, so it flips under both. At 40 seeds and a margin of 10 the same set flipped under one generator and not the other.

**What a flip changes, decided by the orchestrator, 2026-11-28, for the operator to revisit:**
- Only the kernel's `weights` default, the factory default of the Organism control. What that does in the page (read in `src/app/controls.ts` and `src/app/simView.ts`): a visitor with no saved Organism choice opens on the cut-trained set, and "Reset to defaults" returns to it. "Reset" restarts the growth with whatever Organism is selected, and a saved choice keeps whatever was chosen; neither is changed here, since changing them would exceed this card's claims. Unknown names fall back to the default, as card 175 specifies, so after a flip they fall back to the cut-trained set (the oracle checks this).
- The copy that names the opening set changes with it. The essay changes on a flip (card 180 has it say the weights ship with their provenance in `weights/planarian.json` and describe their circular-wound training). The About text changes only if a sentence names a weight set as the one the sim opens on, or says something a flip makes false. By card 180's and 186's specifications it does neither: 180's About cites the paper and describes the model, and 186 adds that the Organism menu "also offers" a planarian trained with larger cuts, which stays true. So About is expected to stay as it is, unless the landed text says otherwise. Decided by the orchestrator, 2026-11-28.
- Presets do not change: they are explicit parameter sets. "Grow from one cell" keeps the spike's set (so the spike's planarian stays one click away) and "Trained with cuts" already names the new opening set.
- Nothing changes any weight file: no retraining, no mirroring, no copy, so `weights/planarian.json` stays the spike's file byte for byte.
- The thumbnail is not regenerated and stays byte-identical. Both sets grow the same planarian to MSE under 1e-4 by update 300 (card 178's acceptance, measured on the spike's set at 1.7e-5), so the still would look the same.
- The param-groups snapshot (`docs/audits/2026-09-12-param-groups-before.json`, checked by `src/app/paramGroups.test.cjs`) records only how parameter keys group (sections, ungrouped, view), not defaults. A flip leaves it valid, so it is not claimed.

## Objective

The frozen oracle computes the cut-and-regrow comparison above, every time, from the same seeds, and writes its readings to `state/uat/200-nca-cut-trained-default/readings.json`.
- **If it calls for a flip:** the kernel's `weights` default becomes `planarian-regrowth` and the essay (and the About text, if it names the opening set) says so.
- **If it does not:** no tracked file changes and the card's whole output is the evidence.

## Inputs (read these in your own context)

- `docs/stages/175-nca-cpu-kernel.md` (Deliverable 4: the schema, the fallback rule and `loadFullState`) and `docs/stages/186-nca-more-targets.md` (the two sets)
- the sim's folder `src/sims/neural-cellular-automaton/` as landed (`kernel.ts`, its `kernel.test.cjs`, the `weights` folder)
- `src/app/about.ts` (the sim's `ABOUT` entry only) and card 180's essay for the sim (neural-cellular-automaton.md under essays)
- `src/sims/neural-cellular-automaton/cut-trained-default.contract.test.cjs` (the frozen oracle: the metric and the rule; read it, never edit it)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

1. **Decide.** Run `npm run build:test && NCA_200=1 node --test src/sims/neural-cellular-automaton/cut-trained-default.contract.test.cjs` on the base. Its `c2` diagnostic line and `state/uat/200-nca-cut-trained-default/readings.json` (written by the oracle; git-ignored) give `flip`, the stuck counts and the medians. This first run is evidence. When a flip is due it is red by design: c2 fails at the opening-set assertion and c3 at the essay. Keep its output in `state/uat/200-nca-cut-trained-default/decide.txt`. The comparison is deterministic, so every later run computes the same decision from the same seeds; nothing here limits how often the oracle runs, only that the decision is never re-made by any other means.
2. **Only if `flip` is true, apply it:**
   - `src/sims/neural-cellular-automaton/kernel.ts`: the `weights` descriptor's `default` becomes `"planarian-regrowth"`, and an unknown or missing `weights` value falls back to it. Nothing else in the kernel changes.
   - `src/sims/neural-cellular-automaton/kernel.test.cjs`: card 175's worker tests. Update only a test that pins the old default or the old fallback, so `npm run verify` stays green; add none.
   - `essays/neural-cellular-automaton.md`: the sentences that say which set the sim opens on, where its provenance lives and what it was trained on now say it opens on the set trained with cuts, naming its file `weights/planarian-regrowth.json`, and quote the oracle's readings (stuck counts of 120 and medians for both sets). Nothing else changes.
   - `src/app/about.ts`: only under the rule in "What a flip changes" (a sentence naming the opening set, or one a flip makes false), the same correction in plain text (no link, no Markdown). Nothing else changes.
3. **If `flip` is false:** change no tracked file. The envelope carries the readings.
4. **Accept.** Run the same command again after step 2 (or with nothing changed after step 3). This acceptance run must report 3 pass, 0 fail, 0 skipped (criterion 2).

## Intended path claims

src/sims/neural-cellular-automaton/kernel.ts, src/sims/neural-cellular-automaton/kernel.test.cjs, src/app/about.ts, essays/neural-cellular-automaton.md

## Frozen tests this card supersedes (read, do not edit, do not run as acceptance)

Only on a flip, and only these assertions (rule 9: no card runs another card's frozen suite as acceptance). Each was checked against its file on 2026-11-28:

- `src/sims/neural-cellular-automaton/kernel.contract.test.cjs` (card 175), test "175 c1": its schema tuple pins the `weights` default `"planarian"`. Its other tests pass `weights: "planarian"` explicitly and are unaffected.
- `e2e/neural-cellular-automaton-180.contract.spec.ts` (card 180), tests c3, c4 and c6: they open the route on the defaults, so after a flip they grow the cut-trained set. Their pixel bands were measured on the spike's set and are expected to hold, since both sets grow the same planarian, but they are no longer that card's subject.
- `src/sims/neural-cellular-automaton/planarian-weights.contract.test.cjs` (card 178), test "178 c2": it requires `git diff --quiet HEAD -- src`, which a flip's uncommitted edits under `src/` break.

Already superseded by an earlier card, not by this one: card 180's c1, whose preset literal of four presets card 186 broke when it appended two. Not affected either way: card 180's c2 (explicit preset parameters) and c5 (it selects the three-organism preset, which names `planarian`); card 178's other tests (they read files only); card 182's oracle (every engine run names its weights); and card 186's oracle (it pins the presets and chooses them explicitly).

## Constraints

- The decision is the oracle's. No tuning, retraining, re-seeding or editing of any weight file, export, candidate or generated module; no preset change; no thumbnail generation (`public/thumbnails` byte-identical).
- On no flip, no tracked file changes.
- British English; no en or em dash in anything this card writes. Repo-relative paths only.
- Do not edit the frozen block.
- Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage. The run worktree is uncommitted (workers make no commits); judge it as it stands and never compare with `dev`, which may have moved.

1. **`npm run verify`.** Worker and verifier: `npm run verify` exits 0 with 0 failed tests, judged on the exit code and the failure count only, never on totals.
   - Baseline: measured 2026-11-28 in a throwaway worktree of `dev` with stand-ins for cards 175, 178, 180 and 186, on the re-frozen oracle.
   - No-flip branch: exit 0, 585 tests, 443 pass, 0 fail, 142 skipped.
   - Flip branch: the same after the flip was applied.
   - Not measured on the real landing of cards 175 to 186, which does not exist yet.
2. **The oracle (the acceptance run of deliverable 4).** Worker and verifier: `npm run build:test && NCA_200=1 node --test src/sims/neural-cellular-automaton/cut-trained-default.contract.test.cjs` reports 3 pass, 0 fail, 0 skipped.
   - Cost, a measurement and not a criterion: 2 sets by 120 seeds by 400 updates through the CPU kernel on worker threads. It took 36 to 41 s on 2026-11-28 at load average 8 with a stand-in kernel, against 296 s on one thread. It is a deterministic replay, not training, and the verifier runs it.
   - Red on the carding lane's tree (no kernel, no card 186 files), on the re-frozen oracle: 3 fail. c1 fails at reading `weights/planarian-regrowth.json` (ENOENT); c2 and c3 fail at the missing model module.
   - On the run's base (card 186 landed), what happens depends on the measurement. If a flip is due, the deciding run is red at c2's opening set and c3's essay, the intended red. If no flip is due, the oracle is green on the base by design, and the worker's output is the evidence alone.
   - Without the flag all 3 skip. Skips are not passes.
3. **The gate.** Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/200-nca-cut-trained-default.md` exits 0. Baseline: exit 0 with this card committed on the carding lane.
4. **The evidence.** Verifier, reading: `state/uat/200-nca-cut-trained-default/readings.json` (written again by the verifier's own run of criterion 2) shows `flip`, both stuck counts and medians. The tree matches it: on a flip, the kernel's default is `planarian-regrowth`; on no flip, nothing changed. One sentence.
5. **Scope.** Verifier: `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list, apart from the `state` path the dispatch creates, only paths in Intended path claims, and nothing at all on no flip. `git diff --quiet HEAD -- src/sims/neural-cellular-automaton/cut-trained-default.contract.test.cjs src/sims/neural-cellular-automaton/weights src/sims/neural-cellular-automaton/weights.ts src/sims/neural-cellular-automaton/candidates training src/app/presets.ts public/thumbnails` exits 0.
6. **Reading, on a flip only.** Verifier, one sentence each with line numbers:
   - the kernel diff changes only the `weights` default and its fallback;
   - any change to `kernel.test.cjs` only follows that change;
   - the essay (and About, if changed) says the sim opens on the set trained with cuts, names `weights/planarian-regrowth.json` and quotes the readings in `readings.json` correctly;
   - nothing else in the copy changed;
   - About changed only under the rule in "What a flip changes".
   Also read, on either branch, because the oracle does not test them: the copy's other sentences stay true; the generated `weights.ts` is untouched (criterion 5); no route or Reset behaviour was changed to force an opening (the claims exclude `src/app/controls.ts` and `src/app/simView.ts`).
7. **Dashes.** Verifier: `perl -CSD -ne 'print "$ARGV:$.\n" if /[\x{2013}\x{2014}]/' essays/neural-cellular-automaton.md src/sims/neural-cellular-automaton/kernel.ts src/sims/neural-cellular-automaton/kernel.test.cjs` prints nothing, and the lines `git diff HEAD -- src/app/about.ts` adds contain no en or em dash.
8. **Reported, not judged.** Worker: the readings (both stuck counts of 120, both medians, `flip`), the deciding run's output in `decide.txt`, and both runs' times.

**Finish line (operator's fleet instruction, 30 November 2026).** Criteria 4 and 6 are each judged by reading the code, diff or text for the items it names, one sentence each: the verifier builds no fixture and runs no input, viewport or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the worker's tests. These cases are the whole of criteria 4 and 6; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** src/sims/neural-cellular-automaton/cut-trained-default.contract.test.cjs
- **Oracle command:** `npm run build:test && NCA_200=1 node --test src/sims/neural-cellular-automaton/cut-trained-default.contract.test.cjs` (all 3 skip without the flag)
- **Assertions digest:** sha256:0fa8f65f7bc81b4dce5b0e233dfdf1adf6e13fc129ef3c1c6131c4509b0589a3
- **Oracle proof:** re-frozen 2026-11-28 for the cold read and the wider comparison (previous digest `sha256:c2e870c4e616a5f05e0d5feffd2e3d21ba0cdb272b3733ddf91300cfc9c599e6`).
  - **What changed:** 120 seeds and a margin of 19 on worker threads; the checks that each cut is applied and that the two names run different weights exactly when the files differ; an unknown name falls back to the opening set.
  - **Red on base:** red on the carding lane's tree as in criterion 2, on this block. Without the flag 3 of 3 skip.
  - **The stand-in worktree:** a throwaway git worktree of `dev`, outside the repo, nothing committed here. Its committed base held a stand-in for card 175's kernel (the exact rule, its own xorshift32 generator, `loadFullState`, a `weights` default from one constant), a generated weights module compiled by the real test build, a stub essay, and the files card 186 installs. Every run below is on the block as committed.
  - **No-flip branch:** with the spike's set standing in for card 178's export (the two sets identical), 3 of 3 passed in 36 s. Both sets left 42 of 120 seeds stuck, median 2.8e-5; `flip` false. The same 42 and median came from a single-thread run (296 s) on the same tree, so threading does not change the result. `npm run verify` exited 0.
  - **No-flip mutant:** a kernel whose `loadFullState` does nothing fails c2 at the cut check ("the cut removed 232 living cells and left 295").
  - **Flip branch:** with the throwaway fine-tune installed as both card 178's export and `planarian-regrowth.json`, the oracle measured 42 against 17 stuck (medians 2.8e-5 and 2.4e-5) and demanded the flip. c2 failed at the opening set ("planarian" against "planarian-regrowth") and c3 at the essay; this is the deciding run of deliverable 1.
  - **Flip mutant:** a weights module wiring `planarian-regrowth` to the spike's weights while the files differ fails c2 at "the kernel serves the two sets as different weights exactly when their files differ".
  - **Flip applied:** the stand-in's default set to `planarian-regrowth` and one essay sentence naming `weights/planarian-regrowth.json`. The acceptance run then passed 3 of 3 in 41 s, and `npm run verify` exited 0.
  - **Not proven:** card 178's real export, and therefore which branch the run will take; and the real kernel's generator, whose stuck counts will differ from the stand-in's (the margin rests on two generators for that reason).

## Out of scope

Retraining, mirroring or editing any weight set, export, candidate or the generated weights module (cards 175, 178, 186); the presets, colours, render mode, quality profile, catalogue entry, param-groups snapshot and thumbnail (cards 180 and 186); the GPU engine and its own fallback for unknown names (card 182); the planarian's orientation (the operator left it head down); `docs/INTERFACE.md`; other sims' kernels, defaults, presets and thumbnails; every other card's frozen suite and fixtures, including the frozen opening-defaults and sandpile files (`src/app/openingDefaults.base.json`, `src/app/openingDefaults.contract.test.cjs`, `e2e/sandpile-definition.contract.spec.ts`, `src/app/sandpileOpening.contract.test.cjs`, `src/app/sandpilePalettes.contract.test.cjs` and their `.base*.json` fixtures); publishing of any kind (`publish:site`, the publish scripts, deploys, pushes to a public remote) and anything in promo-flow.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** about 10M tokens an attempt (Opus worker median 7.3M, largest 14.1M, and Sol verifier median 2.6M, cache-inclusive, from this repo's cost log); five attempts at most.

## Dispatch envelope

Write `state/envelopes/200-nca-cut-trained-default.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes` and `worker_identity`. Return the exact commands and exits, the criterion 8 readings, which branch the oracle took and the files changed (none on no flip). State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Workers make no commits. Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Family-specific notes

Neither role needs a browser or the network; everything runs in Node and git reads (`git status` and `git diff` inside the oracle only read). The comparison runs on up to twelve worker threads and took well under a minute on this machine; under heavy load it may take a few minutes, which is fine, since nothing here is timed. Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/200-nca-cut-trained-default/`); that is expected, is not a change to the tree, and both seats may do it.
