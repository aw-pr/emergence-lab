# Stage card 202-picture-networks-64: Both picture networks learn 64 cell pictures, the butterfly first, at a frame cost close to today's

## Metadata

- **Authored:** 2026-12-05
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** GPT-6.2 Sol <gpt-6-2-sol@local>
- **Verifier:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Base branch:** dev
- **Run branch:** autometta/202-picture-networks-64
- **Worker effort:** high
- **Verifier effort:** high
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Path claims:** scripts/build-weights-targets.mjs, src/sims/weights-as-tissue/targets.ts, src/sims/weights-as-tissue/network.ts, src/sims/weights-as-tissue/kernel.ts, src/sims/weights-as-tissue/kernel.test.cjs, src/sims/network-merging/kernel.ts, src/sims/network-merging/kernel.test.cjs
- **Dispatch:** serial
- **Pairing rationale:** The operator approved these seats on 2026-12-05. Sol wrote card 173's network and kernel and has the best worker record in this repo on typed-array numerics; Opus reads the training scheme and the redraw rules against exact frozen cases.
- **Open decisions:** none
- **Cold read:** GPT-6.1 Sol, read-only, 2026-12-05; three findings, all folded in (the line on a picture holding with training off now excepts the brush and the blend; criterion 6(c) names the passes, not the whole module). Its seat was read-only, so it could not run the commands; the by-hand run in the Codex workspace sandbox recorded under Oracle proof covers that.
- **Decided (orchestrator, 2026-12-05, for the operator to revisit):** (1) Network Merging blends the butterfly (A) with the planarian (B). The butterfly with the AW mark loses the sibling and stranger contrast at 64 cells: sibling midpoints measured 0.0215 to 0.0233 and strangers 0.036 to 0.043, a ratio as low as 1.5, and a longer shared start did not help. The butterfly with the planarian measured 0.011 to 0.014 against 0.041 to 0.055 over six seeds. The AW mark stays a picture in Weights as Tissue. (2) A training step fits one quarter of the picture, not all of it, which is what keeps the frame cost near today's (see Surfacing concern). The butterfly therefore reaches the picture error the planarian reached in 300 steps after about 600. (3) On the desktop grid the Weights as Tissue picture is 256 grid cells across, where today's is 280: a 64 cell picture scales by whole numbers and five times 64 does not fit 304 rows. It is larger than today's on a portrait phone (384 against 360), and the three Network Merging panels are larger on both (128 against 120, 256 against 240). Card 203's look decides whether the desktop grid should grow.

## Surfacing concern

The operator, on 2026-12-05, looking at the planarian the picture sims draw: "can we make the resolution higher on the new sims" and "we need a better more recognisable picture with more detail" (spelling tidied). He chose the butterfly from `docs/plans/assets/2026-12-05-target-picture-candidates-2.png`, chose the 48 wide network from `docs/plans/assets/2026-12-05-tissue-network-width.png`, and approved the plan put to him the same day ("Yes, card it as proposed"): 64 cells for the two networks that learn a picture in the browser, the planarian and the AW mark kept as pictures at 64 cells, and the frozen tests of cards 173, 177 and 179 re-pinned from 40 to 64 cells with the new artwork and re-measured thresholds. This card is the kernel half. Card 203 follows with the exhibits (presets, text, thumbnails and the browser contracts), and card 204 with the neural cellular automaton.

Measured by the orchestrator on 2026-12-05 (Node v26.13.1, Apple M2 Max, 486 by 304 grid, best batch):

| What | A `step()` call |
|---|---|
| Weights as Tissue today (40 cells, 32 wide) | 6.6 ms |
| Network Merging today, while both parents train | 16 to 17 ms |
| 64 cells, 48 wide, every step on the whole picture | 32 ms for one network |
| 64 cells, 48 wide, the scheme this card requires | 8.4 to 9.4 ms (tissue), 21 to 24 ms (merging) |

A 64 cell picture has 2.56 times the pixels and the 48 wide network 2.2 times the arithmetic per pixel, so training on the whole picture each step would cost about five times today's and halve the frame rate on the machine the operator looks on. The scheme below trains on one interleaved quarter of the picture a step and redraws only what it has just computed.

With that scheme a prototype (`makeNet` in the orchestrator's scratch area, the same generator and draw order as `network.ts`) measured, over seeds 3, 4, 5, 7 and 11: picture error (mean squared error over the 12,288 premultiplied RGB values) after 300 steps of 0.0034 to 0.0040 for the butterfly, 0.0012 to 0.0035 for the planarian and 0.0006 to 0.0007 for the AW mark; after 600 steps 0.0015 to 0.0019, 0.0005 to 0.0009 and 0.0002 to 0.0003. Wiping half of every matrix after 600 steps raised the error to 0.098 to 0.179, and 300 more steps brought it to 0.0023 to 0.0031. A 60 per cent lesion at step 600 raised it to 0.089 to 0.133 and 400 steps brought it to 0.0015 to 0.0022. A throwaway reference built from this repo's three source files (never committed) reproduced those figures for the seeds the frozen tests use and passed the tests; see Oracle proof.

## Objective

`weights-as-tissue` and `network-merging` learn 64 by 64 pictures with one shared network 48 units wide. Weights as Tissue offers the butterfly (its default), the planarian and the AW mark; Network Merging blends a network that learnt the butterfly with one that learnt the planarian. A `step()` call costs about what it costs today because each training step fits, and redraws, one quarter of the picture. The 40 cell artwork, the neural cellular automaton and everything under `src/app` are untouched.

## Inputs (read these in your own context)

- `docs/INTERFACE.md` (v1.4.0; this card does not change the interface)
- `src/sims/weights-as-tissue/network.ts`, `src/sims/weights-as-tissue/kernel.ts`, `src/sims/weights-as-tissue/targets.ts`, `src/sims/weights-as-tissue/kernel.test.cjs`
- `src/sims/network-merging/kernel.ts`, `src/sims/network-merging/kernel.test.cjs`
- `scripts/build-weights-targets.mjs`
- `art/targets/README.md`, `art/targets/butterfly-64.png`, `art/targets/planarian-64.png`, `art/targets/aw-mark-64.png`
- `src/sims/weights-as-tissue/pictureNetworks64.contract.test.cjs` (this card's frozen oracle)
- `src/sims/weights-as-tissue/weightsAsTissue.contract.test.cjs` (card 173's frozen oracle, re-pinned for this card)
- `docs/stages/173-weights-as-tissue-kernel.md` and `docs/stages/179-network-merging.md` (the rules this card leaves in force: brush, healing, lesion, live parameters, sweep, fork and finish)
- `scripts/run-kernel-tests.cjs` (the guard that names a test whose compiled module is missing)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `scripts/build-weights-targets.mjs`: reads `butterfly-64.png`, `planarian-64.png` and `aw-mark-64.png`, in that order, checks each sha256 against `art/targets/README.md` as it does today, and writes `TARGET_SIZE = 64` and `TARGET_IDS = ["butterfly", "planarian", "aw-mark"]`. Nothing else about the generated module changes.
2. `src/sims/weights-as-tissue/targets.ts`: regenerated by that script, never edited by hand. `targetRgb(id)` returns 12,288 values.
3. `src/sims/weights-as-tissue/network.ts`: the network of the Constraints (64 by 64 samples, 24 frequency pairs, 48 hidden units, 4851 parameters), with a forward pass and a training step that can each be limited to one phase of the picture. How a caller names the phase is yours; `LAYERS`, `PARAM_COUNT` and `WEIGHT_COUNT` keep their names and meanings, and the module still knows nothing of grids or panels.
4. `src/sims/weights-as-tissue/kernel.ts`: the `target` parameter offers `butterfly`, `planarian` and `aw-mark`, default `butterfly`; training, redraw and loss follow the Constraints; the layout holds for the new sizes; every label and `info` string that names a picture or a count is true of the new ones; `selfTest()` still returns true.
5. `src/sims/network-merging/kernel.ts`: parent A learns the butterfly and parent B the planarian; training, redraw and losses follow the Constraints; three 64 cell panels are laid out by the rule below; the metric labels and every `info` string name the butterfly and the planarian, not the planarian and the AW mark; `selfTest()` returns true. Today's `selfTest()` asserts that the blend picture equals parent B's one training step in, which the scheme below makes untrue; restate it on the networks (blend 1 gives parent B's weights exactly).
6. `src/sims/network-merging/kernel.test.cjs`, and `src/sims/weights-as-tissue/kernel.test.cjs` if a case of yours needs it: your own tests, true of the new sizes and the scheme. On the orchestrator's reference the tissue file passed unchanged and may stay as it is. The merging test "a live blend change on a tiny grid updates the prediction before stepping" asserts that the blend picture equals parent B's one training step in; under the scheme below that holds for the networks at any time and for the pictures only once training has finished, so restate it. Keep the targets regeneration check and both buffer-reuse checks.

Both frozen oracles are already committed. Do not edit anything between their markers.

## Constraints

**The network.** One architecture for both sims, in `network.ts`: a Fourier-feature encoding of the pixel centre `(u, v) = ((x + 0.5) / 64, (y + 0.5) / 64)` with 24 frequency pairs, drawn once from the constant seed the module uses today (`0x243f6a88`), in today's draw order, each component standard normal times 7 (cycles per picture), giving 48 inputs; two hidden layers of 48 rectified linear units; a sigmoid output layer of 3. That is 4851 parameters, of which 4752 are matrix weights (48 by 48, 48 by 48, 3 by 48) in today's layout and initialisation (`sqrt(2 / columns)` times a standard normal, biases zero, one seeded stream in layer order). Adam and its constants are unchanged.

**Phases.** Pixel `(x, y)` of the picture, counted from the artwork's top-left corner, belongs to phase `(x mod 2) + 2 * (y mod 2)`. Each phase holds 1024 pixels.

**A training step.** Training step `n`, where `n` is the kernel's `trainingSteps` before the step (in Network Merging both parents share it), fits phase `n mod 4` only: the forward and backward passes run over that phase's 1024 pixels, the step's loss is the mean squared error over its 3072 values, and one Adam update follows. No step runs a pass over all 4096 pixels.

**The drawn picture.** Each network a sim draws has a drawn picture of 12,288 values, and the panel on the grid shows exactly it.

- A training step replaces the drawn picture's pixels of its phase with that step's forward output (computed before its update, as today's picture is). The other three phases keep the values they had.
- A whole redraw replaces all 4096 pixels from the network's current weights. It happens at a full reset; in Weights as Tissue also whenever the brush changes a weight and when the opening lesion strikes; in Network Merging also for both parents in the call in which training step 900 completes.
- A pixel's value is the same whether a phase pass or a whole redraw computed it from the same weights, bit for bit. The oracle relies on this.
- With training off, or finished, the drawn picture of a trained network (the Weights as Tissue network, either parent) changes only at a whole redraw: a brush stroke that changes a weight still redraws it at once, and so does a reset. The blend's picture is not covered by this line; it keeps following the blend, as the paragraph on the blend below says.

**Loss.** In Weights as Tissue the `loss` metric is always the mean squared error between the drawn picture and the whole target, after a reset, a step or a brush stroke alike. It is recomputed from the 12,288 drawn values, which costs nothing beside a pass.

**The blend in Network Merging.** The blend network is recomputed from the parents on every call, as today. Its drawn picture is redrawn one phase a call: phase `c mod 4`, where `c` is the count of `step()` calls completed since the last full reset, from the blend network as it stands at the end of that call. It is redrawn whole at a full reset, at every live parameter change (as today, before any step) and in the call in which training step 900 completes. `lossA` and `lossB` are the drawn blend picture's error against the butterfly and against the planarian. Before the fork a sibling pair has one parent, so the two parent pictures are equal.

**Unchanged rules.** Everything else cards 173 and 179 fixed stays: the schemas apart from the `target` options and default, the live parameters, the brush, the healing metric (now a share of 4752 weights), the opening lesion at step 600 (now `round(openingLesion * 4752)` weights), `stepsPerFrame`, the fork at step 300, the finish at step 900, the sweep, determinism, and no allocation in `step`, `readState`, `readMetrics` or `applyImpulse`. A whole redraw after each brush stroke costs about 10 ms at this size; that is accepted, and card 203's look judges how the brush feels.

**Layout, Weights as Tissue.** For every grid whose shorter side is at least 128 cells and longer side at least 160: the picture and the three weight panels lie inside the grid and do not overlap; the picture's `scale` and each panel's `cellWidth` and `cellHeight` are integers of at least 1; the picture is at least 40 per cent of the shorter side and at least as large in area as each weight panel. On the 486 by 304 grid the picture's scale is at least 4 and weight blocks are at least 2 cells; on 390 by 844 they are at least 6 and 4. Today's layout code meets all of this once its sizes and its small-grid threshold change. Below the minimum the small layout applies as today, and the kernel still steps with every state value in [0, 1].

**Layout, Network Merging.** Three panels of one integer scale, in the order A, blend, B along the longer side, when the longer side is at least 200 cells and the shorter at least 80; the blend alone when the shorter side is at least 64 and that does not hold; no panel when the shorter side is under 64. On 486 by 304 the scale is at least 2 and on 390 by 844 at least 4. Today's `placePanels` meets this with its two thresholds changed.

**Orientation.** Both kernels keep drawing the artwork's top row in the panel's highest grid rows, so the pictures stay upright on the WebGL2 backend.

**Text.** British English; no em or en dashes in code comments, labels or `info` text. No absolute home-directory paths in committed files.

## Checks

- green: npm run verify
- red: npm run build:test && TISSUE_173=1 node --test src/sims/weights-as-tissue/weightsAsTissue.contract.test.cjs
- red: npm run build:test && NETWORKS_202=1 node --test src/sims/weights-as-tissue/pictureNetworks64.contract.test.cjs
- green: scripts/check-contract-test-gate.sh --verify-card docs/stages/202-picture-networks-64.md

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with zero failing tests. Judge the exit code and the fail count only; totals change as other cards land. Baseline, the commit that carries this card: exit 0; see Contract test for the totals.
2. Worker and verifier: `npm run build:test && NETWORKS_202=1 node --test src/sims/weights-as-tissue/pictureNetworks64.contract.test.cjs` passes all 12 tests with no skips (about 100 s on the orchestrator's reference; run cases alone with `--test-name-pattern "202 n7"` and the like if a shell command risks its time limit). n12 is a wall-clock bound, about twice what the reference needs on a quiet machine; the machine is shared, so if n12 alone fails, re-run it alone with `--test-name-pattern "202 n12"`, report both results, and never change the bound or the code to suit a busy machine. Baseline: red, exit 1; n2, n3, n4, n5, n7 and n10 fail because the pictures are 40 cells and the network 32 wide, and n1, n6, n8, n9, n11 and n12 pass as regressions.
3. Worker and verifier: `npm run build:test && TISSUE_173=1 node --test src/sims/weights-as-tissue/weightsAsTissue.contract.test.cjs` passes all 11 tests with no skips (about 90 s on the reference, of which c5 is 50 s because it brushes 2376 weights one at a time). Baseline: red, exit 1; c1 to c4 fail on the 40 cell sizes and c5 to c11 pass.
4. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/202-picture-networks-64.md` and `scripts/check-contract-test-gate.sh --verify-card docs/stages/173-weights-as-tissue-kernel.md` each exit 0. Baseline: both green; each named oracle's declared and recomputed digests match.
5. Verifier: `node scripts/build-weights-targets.mjs --out .test-build/targets-202.ts && cmp .test-build/targets-202.ts src/sims/weights-as-tissue/targets.ts` exits 0, and the file's header names the three sha256 values `art/targets/README.md` gives for the 64 cell files. Baseline: `cmp` exits 0 on the base as well, where the script and the file agree at 40 cells; the header check is the part that is red there.
6. Verifier, code read, one sentence each: (a) in `network.ts` the training step's forward and backward loops visit the 1024 pixels of one phase, and the frequencies are 24 pairs scaled by 7 from seed `0x243f6a88`; (b) neither kernel's `step()` runs a pass over all 4096 pixels except at the whole redraws the Constraints list; (c) the forward pass and the training step in `network.ts`, and both kernels' `step`, `readState`, `readMetrics` and `applyImpulse`, allocate nothing per call (no `new`, array literals, spreads, `slice`, `map` or closures created per call); the workspace and optimiser factories allocate once per kernel, as today, and are not covered; (d) every label and `info` string in the two kernels that names a picture or a count names the new ones; (e) `network.ts` has no grid or panel concepts and nothing under `src/app` imports the sims' modules beyond what it imports today.
7. Verifier, scope: the tree is uncommitted (workers make no commits), so judge it with `git status --porcelain --untracked-files=all` and `git diff --stat HEAD`: apart from the `state` path the dispatch creates, they list only the seven claimed paths. Where the candidate is a preserved commit, `git diff --name-only <dispatch base> <candidate>` lists only those seven instead. Criterion 4 covers the two frozen blocks. `art/targets/planarian-40.png`, `art/targets/aw-mark-40.png` and everything under `training/nca` and `src/sims/neural-cellular-automaton` are byte for byte as on the base (`git diff --stat HEAD -- art training src/sims/neural-cellular-automaton` prints nothing).

**Finish line.** Criterion 6 is judged by reading the code for the five items it names: the verifier builds no fixture and runs no input, grid or scenario of its own for it, and behaviour is exercised only through the two frozen oracles, the commands this card names and the worker's tests. These cases are the whole of criterion 6; anything further the verifier finds goes in `additional_findings` as a proposed follow-up with its reproduction, and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** src/sims/weights-as-tissue/pictureNetworks64.contract.test.cjs
- **Oracle command:** `npm run build:test && NETWORKS_202=1 node --test src/sims/weights-as-tissue/pictureNetworks64.contract.test.cjs` (all 12 skip without the flag; `NETWORKS_202_BUILD` points it at another build's `sims` directory)
- **Assertions digest:** sha256:5d7c817ac20ed86cae5b7fa46e10d2b6d232c48a76d67fd139d5358ec22549a8
- **Oracle proof:** on the commit that carries this card, with `NETWORKS_202=1`, the file exits 1: n2 fails first (`LAYERS` reads 32 by 32 where 48 by 48 is expected), then n3 and n4 (the loss is not the error of a 64 cell drawn picture), n5 and n7 (pictures of 4800 values, not 12,288) and n10 (three 64 cell panels do not fit 200 by 80 under today's rule). n1, n6, n8, n9, n11 and n12 pass there and guard the artwork, the fork, the contrast, the exact ends, determinism and the frame cost. Without the flag all 12 skip and `npm run verify` exits 0 (673 tests, 519 pass, 0 fail, 154 skipped; build clean). Positive side: a throwaway reference, never committed (this repo's `network.ts`, both kernels, the generator and the merging kernel's own test patched in a copy of the tree beside the orchestrator's lane), passed all 12 cases here and all 11 of card 173's, and `npm run verify` exited 0 on that copy with the same totals. It changed six of the seven claimed paths; `src/sims/weights-as-tissue/kernel.test.cjs` needed no change. Its figures: butterfly error 0.00355 after 300 steps and 0.00157 after 600 for seed 7 (planarian 0.00177 and 0.00058, AW mark 0.00058 and 0.00023); half of every matrix wiped, 0.098 falling to 0.0025 in 300 steps; the 60 per cent lesion, 0.089 falling to 0.0015 in 400; sibling midpoints 0.0143 and 0.0144, strangers 0.0457 for seeds 1 and 2 (six prototype seeds: 0.011 to 0.014 and 0.041 to 0.055); 8.4 ms and 21 ms a call on the 486 by 304 grid; picture 256 and 384 cells, weight blocks 2 and 4, merging panels 128 and 256 on the two screen grids. Seat: all four Checks were also run by hand on the committed base inside the Codex workspace sandbox (`codex sandbox -P :workspace`, a clone with the usual dependency link) and gave the outcomes listed: the two oracles exit 1 on the cases named, `npm run verify` and the gate exit 0. The harness's own baseline replay (`autometta card-test`) cannot run them: its disposable clone carries no dependencies, so every npm command there exits 127.
- **Re-pinned regression:** `src/sims/weights-as-tissue/weightsAsTissue.contract.test.cjs` keeps its marker for card 173 and its 11 cases; its new digest is recorded on `docs/stages/173-weights-as-tissue-kernel.md` with a dated note. What moved, with the operator's approval of 2026-12-05: the artwork and its sha256 values, the sizes (64, 12,288, 4851, 48 wide panels), the `target` options and default, the layout grids (minimum 160 by 128, floors on the two screen grids, three grids below the minimum that must still step), c4 (each of the three pictures: error at most 0.008 after 300 steps and at most 0.004 after 600, where it was 0.004 after 300; the panel error bound is 0.004, the same quantity as the loss) and c5 (at most 0.006 after 300 steps of recovery, where it was 0.004). c6 to c11 are unchanged.
- **Frozen contracts this card does not run:** `e2e/weights-as-tissue-177.contract.spec.ts` and `e2e/network-merging-179.contract.spec.ts` are re-pinned to 64 cell pictures in the commit that carries card 203, so they are red on the base this card starts from. Once this card lands, 179 passes and 177 keeps one failing case, the preset list, which card 203 delivers. They need a browser and a local server, which this card's seats do not have; card 203 runs them and depends on this card. It is the only other unlanded card that runs either of them, and none runs card 173's oracle (checked 2026-12-05: only cards 173, 177, 179, 203 and this one name them). Every other frozen contract is either part of `npm run verify` (the ones under `src`, skipped without their flags as on the base) or a browser spec for a sim this card does not touch.

## Out of scope

Presets, the About text, the catalogue entries, essays, thumbnails, `src/app/qualityProfiles.ts` and anything else under `src/app`, `e2e` or `public` (card 203); the neural cellular automaton and `training/nca` (card 204); `docs/INTERFACE.md`; the 40 cell artwork and `art/` as a whole; a different network width, picture size, learning rate, fork or finish step; moving training off the main thread or onto the GPU; the two frozen oracles between their markers.

## Budget

- **Worker wall-clock:** 150 minutes
- **Verifier wall-clock:** 60 minutes
- **Spend basis:** 5.6M per attempt. One attempt is estimated at 3.6M worker and 2.0M verifier tokens including cached reads, the figure card 173 used for the same two modules; this repo's recent medians are 1.9M and 1.3M.

## Dispatch envelope

Write `state/envelopes/202-picture-networks-64.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes`, `worker_identity`. Return the exact commands and exits; both oracles' per-test results; the milliseconds per `step()` call n12 measured for each sim; the picture error after 300 and 600 steps for seed 7 on each of the three pictures; the sibling and stranger midpoint errors for seeds 1 and 2; and the layout each kernel produces at 486x304 and 390x844. State PASS, FAIL or partial honestly. Run everything in the foreground: never start a background process and wait for it. Write the envelope as the final action.

## Family-specific notes

The card needs no browser and no network; every acceptance command runs in Node. Running them writes git-ignored build output (`.test-build/`, `dist/`); that is expected and is not a change to the tree.

## Referee ruling

Round 1 (amend).
Criteria: 8
Reason: The verifier's FAIL entry 8 is a correct reading of the Constraint 'Layout, Weights as Tissue' and the candidate needs no change: the Constraint as written cannot be met. A 64 cell picture scales by whole numbers, so once the shorter side passes 160 cells the 40 per cent floor needs a 128 cell picture, and a 48 by 48 weight matrix beside or beneath it needs 176 cells along one side. On the 225 grids with both sides from 161 to 175 no layout of any kind can hold both. The card also says today's layout code, with its sizes and small-grid threshold changed, meets the Constraint, and the worker did exactly that; with that code's six cell gaps a 128 cell picture first fits at a width of 182 (landscape) or a height of 191 (portrait). The referee's sweep of every integer grid from 128 to 260 cells a side found the candidate under 40 per cent on 666 grids, all with the shorter side from 161 to 189 and the longer side at most 190, and every other clause of the Constraint holding on all 35,631 grids judged. The card scaled card 173's minimum (96 by 128 became 128 by 160) without rechecking that step: at 40 cells the move to an 80 cell picture needed a longer side of 118 or 127, inside the minimum of 128; at 64 cells it needs 182 or 191, outside the minimum of 160. Making the Constraint true changes its meaning, so this is an amendment and not a correction. It keeps the minimum, every other clause and the two screen-grid floors, and lowers the picture floor from 40 per cent to one third of the shorter side on the 900 grids with the shorter side over 160 and the longer side under 191 (the candidate's lowest there is 33.9 per cent, a 64 cell picture on 189 by 190). That is wider than the 225 impossible grids by 675: on those a gapless or rearranged packing exists, the candidate reaches 40 per cent on 234 of them and not on 441, and requiring it there would mean new layout code the card told the worker was not needed, for grids that, by the referee's reading of `src/app/renderer.ts` (not run in a browser), arise only when the canvas itself is under about 191 CSS pixels on both sides. The six grids frozen in card 173's c3 all stay under the 40 per cent arm. Neither frozen oracle changes, so the assertions digest stays as it is. For the operator: the floor on those 900 grids is the referee's decision to revisit, and card 173's c3 has no grid in that band.
Previous digest: sha256:5d7c817ac20ed86cae5b7fa46e10d2b6d232c48a76d67fd139d5358ec22549a8
Current digest: sha256:5d7c817ac20ed86cae5b7fa46e10d2b6d232c48a76d67fd139d5358ec22549a8
Ruling: state/uat/202-picture-networks-64/referee/1/ruling.json
Criterion: Constraint 'Layout, Weights as Tissue' (the verifier's FAIL entry 8; the card's acceptance criteria end at 7)
Reads now: **Layout, Weights as Tissue.** For every grid whose shorter side is at least 128 cells and longer side at least 160: the picture and the three weight panels lie inside the grid and do not overlap; the picture's `scale` and each panel's `cellWidth` and `cellHeight` are integers of at least 1; the picture is at least 40 per cent of the shorter side and at least as large in area as each weight panel. On the 486 by 304 grid the picture's scale is at least 4 and weight blocks are at least 2 cells; on 390 by 844 they are at least 6 and 4. Today's layout code meets all of this once its sizes and its small-grid threshold change. Below the minimum the small layout applies as today, and the kernel still steps with every state value in [0, 1].
Reads after: **Layout, Weights as Tissue.** For every grid whose shorter side is at least 128 cells and longer side at least 160: the picture and the three weight panels lie inside the grid and do not overlap; the picture's `scale` and each panel's `cellWidth` and `cellHeight` are integers of at least 1; the picture is at least as large in area as each weight panel; and the picture is at least 40 per cent of the shorter side where the shorter side is at most 160 cells or the longer side is at least 191. On the other grids in that range (shorter side 161 or more and longer side 190 or less: 900 near-square grids, on 225 of which no layout can hold a 128 cell picture and a 48 by 48 matrix at all) the picture is at least one third of the shorter side, and every other clause still holds. On the 486 by 304 grid the picture's scale is at least 4 and weight blocks are at least 2 cells; on 390 by 844 they are at least 6 and 4. Today's layout code meets all of this once its sizes and its small-grid threshold change. Below the minimum the small layout applies as today, and the kernel still steps with every state value in [0, 1].
The referee decided this reading and flagged it for the operator.
