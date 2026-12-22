# Stage card 222-picture-photographs: Both picture networks learn a monarch and an elephant cut from photographs

## Metadata

- **Authored:** 2026-12-22
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** GPT-6.2 Sol <gpt-6-2-sol@local>
- **Verifier:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Base branch:** dev
- **Run branch:** autometta/222-picture-photographs
- **Worker effort:** medium
- **Verifier effort:** high
- **Worktree dependencies:** local-copy
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Fix rounds:** 3
- **Path claims:** scripts/build-weights-targets.mjs, src/sims/weights-as-tissue/targets.ts, src/sims/weights-as-tissue/kernel.ts, src/sims/network-merging/kernel.ts, src/app/presets.ts
- **Dispatch:** serial
- **Amendment authority:** park
- **Pairing rationale:** Sol built cards 202 and 213 on these same modules and Opus verified both; the change is a small, exact swap, so the worker runs at medium effort. Neither seat needs a browser. The bound on Network Merging is the operator's, so any change to a frozen case parks for him.
- **Open decisions:** none
- **Cold read:** GPT-6.1 Sol at high effort, read-only, 2026-12-22, one read shared with card 223: READY, with no question, evidence gap or contradiction found. It checked the frozen digest, the lists of superseded and retained older cases against the older test files, and that every string p10 pins is in the Deliverables. Its seat could run no build, test or browser, so every numerical bound rests on the orchestrator's runs recorded under Contract test.
- **Decided (operator, 2026-12-22):** (1) The drawn butterfly and the drawn planarian leave the two network sims. Asked which pictures replace them, he chose "B in networks, A in automaton (Recommended)", the option that read: "Monarch B and the elephant in Weights as Tissue and Network Merging; monarch A stays for the automaton. Merging's pass mark loosens to siblings at most 0.019, strangers at least 0.021 and 1.4 times siblings (today 0.022, 0.027, 1.8 times). The frozen tests of cards 173, 177, 179, 202, 203, 213 and 214 that measure the old drawings are superseded by name." Monarch B is the monarch seen from above, `art/targets/monarch-256.png`. (2) The frozen cases this card moves are left unedited and superseded by name, as cards 213 and 214 did.
- **Decided (orchestrator, 2026-12-22, for the operator to revisit):** (1) The target ids become `monarch`, `elephant` and `aw-mark`, in that order, and `monarch` is the default. (2) A stored or shared setting that still names `butterfly` or `planarian` opens the monarch: an id the menu does not offer falls back to the default, as it does today. (3) The older drawings stay in `art/targets` untouched; older frozen tests still read them. (4) The neural cellular automaton keeps its drawn butterfly; nothing of it changes here.

## Surfacing concern

The operator, looking at card 214's result on 2026-12-20: "that looks better but can we get rid of the odd creature [the planarian] and change it with somethiung else." Asked what should replace it: "okay can we have an elephant?" and "cant we use pictures or photographs?" He then chose a front view of an elephant ("i like c fromt view lets gp with that") and asked for a monarch butterfly photograph beside it. On 2026-12-22 he asked for the change to be carded and run.

A photograph is harder for Network Merging than the drawings were. Measured on a throwaway reference of this card (never committed), with the pictures this card names, the halfway blend of two sibling networks is 0.0126 to 0.0161 from the two pictures laid over each other, and that of two strangers 0.0233 to 0.0270, between 1.6 and 2.3 times as far (ten seeds, `state/uat/planarian-replacement-20261220/measurements/SWEEP.md`). The drawings read 0.014 against 0.039 to 0.047. Four seeds in ten miss the frozen bound of cards 202 and 213 (strangers at least 0.027 and 1.8 times siblings), so the operator approved the bound in the Metadata.

This card changes what the two kernels learn and what their menus and labels call it. It is judged in Node alone. Card 223, which depends on it, brings the catalogue, the About text, the essays, the thumbnails and the browser tests into line.

## Objective

`weights-as-tissue` and `network-merging` train on the monarch and the elephant photographs at 256 by 256 in place of the drawn butterfly and planarian: the targets module serves `monarch`, `elephant` and `aw-mark`; Weights as Tissue opens on the monarch; in Network Merging parent A learns the monarch and parent B the elephant; presets and labels name the new pictures. The network, the training step, the redraw rules, every layout, `network.ts` and `docs/INTERFACE.md` are untouched.

## Inputs (read these in your own context)

- `art/targets/README.md`, `art/targets/monarch-256.png`, `art/targets/elephant-256.png` (committed with this card; the README rows carry their sha256 and sources)
- `scripts/build-weights-targets.mjs`
- `src/sims/weights-as-tissue/targets.ts` (generated; read its first 12 lines only)
- `src/sims/weights-as-tissue/kernel.ts`, `src/sims/network-merging/kernel.ts`
- `src/app/presets.ts` (the `weights-as-tissue` entry at the top)
- `src/sims/weights-as-tissue/picturePhotographs.contract.test.cjs` (this card's frozen oracle)
- `docs/stages/213-picture-networks-256.md` (the rules this card leaves in force)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

Paths are relative to repo root. All five files must change.

1. `scripts/build-weights-targets.mjs`: reads `monarch-256.png`, `elephant-256.png` and `aw-mark-256.png`, in that order, checks each sha256 against `art/targets/README.md` as it does today, and writes the same module shape. Nothing else about the script changes.
2. `src/sims/weights-as-tissue/targets.ts`: regenerated by that script, never edited by hand. `TARGET_IDS` reads `["monarch", "elephant", "aw-mark"]`.
3. `src/sims/weights-as-tissue/kernel.ts`: the `target` parameter defaults to `monarch` and offers the three ids; a `target` that is not one of the three (a stored `butterfly` or `planarian`, any other value, or none) opens the monarch. No other behaviour changes.
4. `src/sims/network-merging/kernel.ts`: parent A learns the monarch and parent B the elephant, siblings share the mixture of the two before the fork; the metric labels read `Monarch loss` and `Elephant loss`; the help text of the `blend` parameter names the monarch and the elephant. No other behaviour changes.
5. `src/app/presets.ts`: the `weights-as-tissue` presets are, in this order, `monarch` (label `Monarch`, target `monarch`), `elephant` (label `Elephant`, target `elephant`), `aw-mark` (unchanged) and `heavy-damage` (label unchanged, target `monarch`, opening lesion 0.6); the first three keep `openingLesion: 0`. No other entry of the file changes.

The frozen oracle and the two photographs are already committed. Do not edit anything between the oracle's markers.

## Constraints

**Only the pictures change.** `src/sims/weights-as-tissue/network.ts` is not touched: the network, its seed, its training step, the order of the 64 phases and the way a picture is drawn are card 213's. In the two kernels the training, redraw, loss, layout, brush, lesion, fork, finish and sweep code is unchanged; the diff is the ids, the default, the fallback and the words.

**Stale ids.** Any `target` value the menu does not offer trains on the monarch and reads its loss against the monarch, exactly as if no target had been named.

**Words.** No label, option or help text in either kernel's schemas or in the `weights-as-tissue` presets names a planarian or a flatworm. British English; no em or en dashes in code comments, labels or help text. No absolute home-directory paths in committed files.

**Not this card.** The catalogue, the About text, the essays and the thumbnails still describe the drawings when this card lands; card 223 owns them. Do not touch `src/app/registry.ts`, `src/app/about.ts`, `essays`, `public` or `e2e`.

**Artwork.** Nothing under `art` changes. `butterfly-256.png` and `planarian-256.png` stay where they are; older frozen tests read them.

## Checks

- green: npm run verify
- red: npm run build:test && PHOTOGRAPHS_222=1 node --test src/sims/weights-as-tissue/picturePhotographs.contract.test.cjs
- green: scripts/check-contract-test-gate.sh --verify-card docs/stages/222-picture-photographs.md

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage. The worker runs the same commands and reports its readings; the verifier's own run is the judgement.

1. Verifier: `npm run verify` exits 0 with zero failing tests. Judge the exit code and the fail count only; totals change as other cards land. Baseline, the commit that carries this card: exit 0.
2. Verifier: `npm run build:test && PHOTOGRAPHS_222=1 node --test src/sims/weights-as-tissue/picturePhotographs.contract.test.cjs` passes all 10 tests with no skips (under five minutes on the orchestrator's reference, on a busy machine). No case is host-timed. Run cases alone with an anchored pattern, `--test-name-pattern "^222 p5:"` and the like, if a shell command risks its time limit (an unanchored "222 p1" also selects p10). Baseline: red, exit 1; see Contract test.
3. Verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/222-picture-photographs.md` exits 0. Baseline: green; the declared and recomputed digests match.
4. Verifier: the older frozen cases this card leaves in force still pass, after `npm run build:test`: `TISSUE_173=1 node --test --test-name-pattern "^173 c(3|6|8|9|10|11):" src/sims/weights-as-tissue/weightsAsTissue.contract.test.cjs` reports 6 passed, `NETWORKS_202=1 node --test --test-name-pattern "^202 n(1|5|6|9|10|11):" src/sims/weights-as-tissue/pictureNetworks64.contract.test.cjs` reports 6 passed and `NETWORKS_213=1 node --test --test-name-pattern "^213 k(1|8|11|12|13):" src/sims/weights-as-tissue/pictureNetworks256.contract.test.cjs` reports 5 passed, each with no failing test; a run that matches no test is a failure. 213 k12 is host-timed: if it is the only failure, the verifier re-runs it alone once with `--test-name-pattern "^213 k12:"` and judges the second run. Baseline: 6, 6 and 5 pass on the base as well; they are guards.
5. Verifier, code read, one sentence each: (a) `src/sims/weights-as-tissue/network.ts` and `docs/INTERFACE.md` are unchanged and neither kernel class gained or lost a public member; (b) in both kernels the diff touches only target ids, the default, the stale-id fallback, labels and help text, and no line of training, redraw, loss, layout, brush, lesion, fork, finish or sweep code; (c) `src/app/presets.ts` changes only the `weights-as-tissue` entry.
6. Verifier, scope: the tree is uncommitted (workers make no commits), so judge it with `git status --porcelain --untracked-files=all` and `git diff --stat HEAD`: apart from the `state` path the dispatch creates, they list only the five claimed paths. Where the candidate is a preserved commit, `git diff --name-only <dispatch base> <candidate>` lists only those five instead. Nothing under `art`, `e2e`, `essays`, `public` or `docs` changed, and under `src/app` only `presets.ts`.

**Finish line.** Criterion 5 is judged by reading the diff for the three items it names: the verifier builds no fixture and runs no input, grid or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the repo's own tests. Anything further the verifier finds goes in `additional_findings` as a proposed follow-up with its reproduction, and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** src/sims/weights-as-tissue/picturePhotographs.contract.test.cjs
- **Oracle command:** `npm run build:test && PHOTOGRAPHS_222=1 node --test src/sims/weights-as-tissue/picturePhotographs.contract.test.cjs` (all 10 skip without the flag)
- **Assertions digest:** sha256:1cb55c8105803947eb1f2a1d839ba1af7fbf89b9b6353ccf934f9aa56d253b29
- **Oracle proof:** on the commit that carries this card, with `PHOTOGRAPHS_222=1`, 8 of the 10 fail, each for this card's reason: p2 and p3 on the ids (the module and the `target` options still read `butterfly`, `planarian`); p4 because sixteen calls of the kernel end 0.0155 from this file's trainer on the monarch (at most 0.00002); p5 on the monarch at 600 steps, error 0.104 (at most 0.0055); p6 on the loss at the reset and p7 on the loss right after the brush, both read against the monarch; p8 on parent A, error 0.104 against the monarch; p10 because a kernel given no target ends 0.0021 from this file's trainer on the monarch. p1 and p9 pass on the base and are guards: p1 reads the artwork committed with this card, and p9's bound is looser than the drawings' readings, so p8 is what proves the parents changed and p9 holds the new build to the operator's bound. On the throwaway reference (never committed) all 10 pass, in 4.8 minutes. Without the flag all 10 skip and the command exits 0.
- **Readings behind the bounds (reference build, 2026-12-22):** by this file's own forward pass over all 65,536 pixels. p5: the monarch reads 0.0044 (seed 3) and 0.0046 (seed 7) at 600 steps, at most 0.0055, and 0.0039 at 900, at most 0.0049; three more seeds read 0.0045 to 0.0049 and 0.0040 to 0.0044. The elephant reads 0.0021 at 900 (seed 4), at most 0.0026; three more seeds 0.0015 to 0.0021. The AW mark reads 0.0011, at most 0.0015, as in card 213. A blank picture reads 0.0422 against the monarch and 0.0941 against the elephant, and the best possible picture of 64 by 64 blocks 0.0050 and 0.0023. p7 (seed 4): half of every matrix wiped reads 0.080 (at least 0.05) and 0.0054 after 300 steps (at most 0.0065); the opening lesion moves the picture by 0.043 at once (at least 0.005), reads 0.048 (at least 0.03) and 0.0048 after 400 steps (at most 0.0058); seeds 1 and 2 heal to 0.0054 and 0.0049 to 0.0050. p8 (seeds 1 and 2, both modes): parent A 0.0041 to 0.0044 (at most 0.0052), parent B 0.0013 to 0.0024 (at most 0.0029). p9: seed 1 reads 0.0126 for siblings and 0.0270 for strangers, 2.1 times; seed 2 reads 0.0153 and 0.0243, 1.6 times. Across 64 seeds by the kernel's own pictures (seeds 1 to 10 on 2026-12-20, 11 to 64 on 2026-12-22) siblings read 0.0115 to 0.0167 against the 0.019 ceiling, strangers 0.0221 to 0.0526 against the 0.021 floor, and the ratio 1.54 to 3.82 against 1.4: every seed meets the operator's bound, and the nearest miss is the stranger floor, by 5 per cent.
- **What the block is:** card 213's frozen test with the pictures changed, the bounds measured again and one case added. Cases p1 to p9 are 213's k1 to k7, k9 and k10 on the photographs, with this file's own copy of the network and its trainer, so that training is proved unchanged on the new pictures (p4) and every bound is read by a forward pass the build did not write. p10 is new: stale ids, presets, labels and words. 213's k8, k11, k12 and k13 do not depend on the picture, still pass, and are run from 213's own file as criterion 4.

## Frozen tests this card supersedes (read, do not edit, do not run as acceptance)

These cases pin the drawn butterfly and planarian, their ids or the bound the operator replaced. The files stay exactly as they are and none of these cases is run as acceptance. Run under their own flags on the throwaway reference of this card on 2026-12-22 they failed as listed, and every other case in the three Node files passed there.

- `src/sims/weights-as-tissue/weightsAsTissue.contract.test.cjs` (card 173, `TISSUE_173=1`): c1 (the `target` options and default). c2, c4 and c7 were already superseded by card 213 and still fail; c5, also superseded by 213, happens to pass on the photographs and stays superseded.
- `src/sims/weights-as-tissue/pictureNetworks64.contract.test.cjs` (card 202, `NETWORKS_202=1`): n2 (the target ids) and n8 (siblings and strangers by the old bound). n3, n4 and n7 were already superseded by card 213 and still fail; n12, replaced by 213's k12, still passes and is not run.
- `src/sims/weights-as-tissue/pictureNetworks256.contract.test.cjs` (card 213, `NETWORKS_213=1`): k2, k3, k4, k5, k6, k7, k9 and k10. Each names the butterfly or the planarian, or reads a bound measured on them; p2 to p9 of this card's oracle are the same cases on the photographs.
- The browser contracts need a browser, which this card's seats do not have. Run on the throwaway reference on 2026-12-22, every browser case that compares the screen with the drawings failed: all five of card 177; e2 of card 179 (k3 was already superseded by card 213); x3 to x6 of card 203 (x1 was already superseded by card 214); and d1 of card 214, after which that run was stopped, because d2 to d5 read the same drawings. 179 k1, k2, k4 and e1 and 203 x2 passed there. Card 223 measures all of them again on the photographs.

Still in force and run as criterion 4: 173 c3, c6, c8, c9, c10 and c11; 202 n1, n5, n6, n9, n10 and n11; 213 k1, k8, k11, k12 and k13. Card 189's frozen test (`src/app/labDocsCurrency.contract.test.cjs`) is skipped without its flag and is not this card's to mend.

## Out of scope

Anything under `src/app` except `presets.ts`; `e2e`, `essays`, `public`, `art`, `docs/INTERFACE.md`; `src/sims/weights-as-tissue/network.ts`; the catalogue, About text, essays and thumbnails (card 223); the neural cellular automaton, its weights and `training/nca`; a different network, learning rate, fork or finish step; the frozen oracle between its markers; every older frozen test.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 60 minutes
- **Spend basis:** 4M per attempt. One attempt is estimated at 2.2M worker and 1.8M verifier tokens including cached reads; this repo's recent medians are 2.7M and 1.7M, and the change is smaller than card 213's, which used 5.6M.

## Dispatch envelope

Write `state/envelopes/222-picture-photographs.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes`, `worker_identity`. Return the exact commands and exits, the oracle's per-test results, and the `git diff --stat`. State PASS, FAIL or partial honestly.

## Family-specific notes

The card needs no browser and no network; every acceptance command runs in Node. Running them writes git-ignored build output (`.test-build/`, `dist/`); that is expected and is not a change to the tree. p2 runs `scripts/build-weights-targets.mjs` with `--out` into a temporary folder, and 213's k12 and k13 each start one short child `node` process; a sandbox that forbids child processes fails those cases for a reason that is not the candidate's, and the worker should say so in its envelope and not work around it. Run everything in the foreground and write the envelope as the final action.
