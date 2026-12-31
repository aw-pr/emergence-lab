# Stage card 213-picture-networks-256: Both picture networks learn the 256 by 256 drawings on the same 48 wide network

## Metadata

- **Authored:** 2026-12-19
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** GPT-6.2 Sol <gpt-6-2-sol@local>
- **Verifier:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Base branch:** dev
- **Run branch:** autometta/213-picture-networks-256
- **Worker effort:** high
- **Verifier effort:** high
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Path claims:** scripts/build-weights-targets.mjs, src/sims/weights-as-tissue/targets.ts, src/sims/weights-as-tissue/network.ts, src/sims/weights-as-tissue/kernel.ts, src/sims/weights-as-tissue/kernel.test.cjs, src/sims/network-merging/kernel.ts, src/sims/network-merging/kernel.test.cjs
- **Dispatch:** serial
- **Pairing rationale:** Sol built card 202, the 64 cell version of these same modules, and has the best worker record in this repo on typed-array numerics; Opus verified 202 and reads the training order and the redraw rules against exact frozen cases. No seat needs a browser.
- **Open decisions:** none
- **Cold read:** GPT-6.1 Sol at high effort, read-only, 2026-12-19, verdict NOT READY on two points, both folded in: the Deliverables preamble made the tissue test file mandatory where deliverable 6 makes it conditional (preamble reworded); and the frozen oracle checks the quarter and whole redraws against its own evaluator to 0.00002, not against each other bit for bit (the exact equality is now a named test in deliverable 6). It found no criterion the verifier's seat could not judge.
- **Decided (orchestrator, 2026-12-19, for the operator to revisit):** (1) The network is not widened: the 48 wide network taught the finer drawing halves the error at the same cost a step, and wider ones barely beat it at equal training time. (2) A step still fits 1,024 pixels, now one of 64 interleaved sets, visited in the order `(37 * n) mod 64` so that consecutive steps land far apart in the picture. (3) The kernel's own picture stays 64 by 64 cells, now point samples of the network, so no panel, layout or state array changes size; the `loss` metric becomes the error of those 4,096 samples, a sample of the true error. Card 214 draws the picture at 256 points on the graphics card. (4) Between this card and 214 the page shows that 64 by 64 point sampling, a little rougher than today's picture; the operator's look belongs after 214. (5) A `step()` call costs about 1.7 times today's in Node (8.4 to 14.9 ms for Weights as Tissue, 20.5 to 32.7 ms for Network Merging while both parents train, read back to back on a busy machine), because the 64 by 64 picture now needs a pass of its own. The reference page still held a 16.7 ms median frame for Weights as Tissue on the orchestrator's Mac; slower devices are a look item on card 214. Not chosen: drawing the kernel's picture only from the four training phases that coincide with it, which would cost nothing extra and refresh each quarter about once in 64 steps. (6) Frozen tests of cards 173, 177, 179, 202 and 203 that pin the 64 cell raster are superseded by name and left unedited, as card 200 did, not re-pinned as card 202 did.

## Surfacing concern

The operator, on 2026-12-19: "we had started some visual models that we parked because they dont look very good. We need better images and more resolution can you investigate?" The orchestrator read that as the sims `UNRELEASED_SLUGS` holds back, the three that draw a picture above all, and told him so. Shown `docs/plans/assets/2026-12-19-picture-sims-investigation-summary.png` and asked whether to card the changes, he replied the same day: "yes please card the chages use ultracode if you need and it increeases the chances of success."

The investigation (`docs/plans/2026-12-19-picture-sims-resolution.md`) found that Weights as Tissue and Network Merging already reproduce the 64 by 64 raster card 202 gave them. The 64 hard cells are the limit. A network taught that raster and drawn as blocks cannot go below a mean squared error of about 0.0084 against the butterfly drawing however long it trains. The same 4,851 parameter network, taught the 256 by 256 drawing 1,024 pixels a step, reaches 0.0055 to 0.0058 by 900 steps and 0.0042 to 0.0046 by 2,000 (five seeds), with a training pass of the same size.

This card changes what the two kernels learn. It leaves what they draw into the grid the same shape, so that it can be judged in Node alone: the kernel's own picture stays 64 by 64 cells. Card 214, which depends on this one, draws each picture at 256 points on the graphics card from the live weights and brings the text and thumbnails into line.

Measured by the orchestrator on 2026-12-19, today's code and a throwaway reference of this card (never committed) back to back (Node v26.13.1, Apple M2 Max, 486 by 304 grid, best batch of fifteen, load average above 40 from other work):

| What | Today | This card's reference |
|---|---|---|
| Butterfly, error against the 256 drawing after 900 steps | cannot go below about 0.0084 (64 cell raster, drawn as blocks) | 0.0055 to 0.0058 |
| A `step()` call, Weights as Tissue | 8.4 ms | 14.9 to 15.7 ms |
| A `step()` call, Network Merging, both parents training | 20.5 ms | 32.7 to 34.9 ms |
| Typed arrays held by both modules, and by a kernel beyond its grid | 0.9 MB, 1.7 MB and 1.9 MB | 2.3 MB, 0.8 MB and 1.0 MB |

The training pass is the size it is today. The call costs about 1.7 times as much because the 64 by 64 picture is now sampled by a pass of its own, a quarter of it a call, where it used to fall out of the training pass for nothing. The reference computes its sines and cosines afresh for every batch, about 3 ms of each call; tables of them are allowed within the Memory rule and would win that back. On the reference page Weights as Tissue still held a 16.7 ms median frame (`docs/plans/2026-12-19-picture-sims-resolution.md`, the display table).

## Objective

`weights-as-tissue` and `network-merging` train their shared 48 wide network on the 256 by 256 drawings of the butterfly, the planarian and the AW mark, 1,024 pixels a step. Each kernel's own picture is 64 by 64 point samples of its network, one quarter redrawn a call. Layouts, panel sizes, the state array, the parameter schemas and everything under `src/app` are untouched.

## Inputs (read these in your own context)

- `docs/INTERFACE.md` (v1.4.0; this card does not change the interface)
- `docs/plans/2026-12-19-picture-sims-resolution.md` (the measurements behind this card)
- `src/sims/weights-as-tissue/network.ts`, `src/sims/weights-as-tissue/kernel.ts`, `src/sims/weights-as-tissue/targets.ts`, `src/sims/weights-as-tissue/kernel.test.cjs`
- `src/sims/network-merging/kernel.ts`, `src/sims/network-merging/kernel.test.cjs`
- `scripts/build-weights-targets.mjs`
- `art/targets/README.md`, `art/targets/butterfly-256.png`, `art/targets/planarian-256.png`, `art/targets/aw-mark-256.png` (committed with this card; the README rows carry their sha256)
- `src/sims/weights-as-tissue/pictureNetworks256.contract.test.cjs` (this card's frozen oracle)
- `docs/stages/202-picture-networks-64.md`, `docs/stages/173-weights-as-tissue-kernel.md` and `docs/stages/179-network-merging.md` (the rules this card leaves in force: brush, healing, lesion, live parameters, sweep, fork and finish)
- `scripts/run-kernel-tests.cjs` (the guard that names a test whose compiled module is missing)

Do not read anything else unless you need to; keep your context lean.

## Intended path claims

The seven paths on the Path claims line, and nothing else. The artwork, its README rows and the frozen oracle are already committed.

## Deliverables

Paths are relative to repo root. Files 1 to 5 and the merging test file must change; the tissue test file changes only if a case of yours needs it.

1. `scripts/build-weights-targets.mjs`: reads `butterfly-256.png`, `planarian-256.png` and `aw-mark-256.png`, in that order, checks each sha256 against `art/targets/README.md` as it does today, and writes `TARGET_SIZE = 256`. The encoding and everything else about the generated module stay as they are.
2. `src/sims/weights-as-tissue/targets.ts`: regenerated by that script, never edited by hand. `targetRgb(id)` returns 196,608 premultiplied values, top-left row first.
3. `src/sims/weights-as-tissue/network.ts`: the network of the Constraints, unchanged in architecture and arithmetic, with a training step that fits one of 64 phases of the 256 drawing and a way to draw the 64 by 64 picture one quarter at a time or whole. It exports, by these names: `SAMPLE_SIDE` (256), `PHASE_COUNT` (64), `PICTURE_SIDE` (64), `FREQUENCIES` (the `Float64Array` of 48 values the private table holds today), `trainingPhase(step)`, and `LAYERS`, `PARAM_COUNT` and `WEIGHT_COUNT` with today's meanings. Other names are yours. The module still knows nothing of grids or panels.
4. `src/sims/weights-as-tissue/kernel.ts`: training, redraw and loss follow the Constraints; the layout is today's for every grid, which means the layout and drawing code that reads `TARGET_SIZE` today reads `PICTURE_SIDE` (64) instead; `params`, `layout` and `trainingSteps` stay public; `selfTest()` still returns true.
5. `src/sims/network-merging/kernel.ts`: parent A learns the 256 butterfly and parent B the 256 planarian, siblings share the mixture of the two before the fork; training, redraw and losses follow the Constraints; the layout is today's for every grid (`PICTURE_SIDE`, not `TARGET_SIZE`, as in deliverable 4) and each panel on the grid shows its picture exactly; `networks`, `pictures`, `layout`, `alpha` and `trainingSteps` stay public, and `pictures.a`, `pictures.b` and `pictures.blend` each hold 12,288 values; `selfTest()` returns true.
6. `src/sims/network-merging/kernel.test.cjs`, and `src/sims/weights-as-tissue/kernel.test.cjs` if a case of yours needs it: your own tests, true of the new scheme, including one that a quarter redraw and a whole redraw from the same parameters write strictly equal values for the cells of that quarter. On the orchestrator's reference the tissue file passed unchanged, and the merging file needed one comparison moved to a whole 64 by 64 redraw.

The frozen oracle is already committed. Do not edit anything between its markers.

## Constraints

**The network.** Unchanged, in `network.ts`: a Fourier-feature encoding with 24 frequency pairs, drawn once from the constant seed the module uses today (`0x243f6a88`), in today's draw order, each component standard normal times 7; two hidden layers of 48 rectified linear units; a sigmoid output layer of 3. That is 4,851 parameters, of which 4,752 are matrix weights. The initialiser, the seeded stream, the Adam constants (0.9, 0.999, 1e-8), the learning rate (0.005) and the arithmetic of a training step are today's. The oracle carries its own copy of all of it and compares parameters after sixteen steps.

**The training lattice.** Pixel `(x, y)` of the 256 by 256 drawing, counted from its top-left corner, has the inputs `u = (x + 0.5) / 256` and `v = (y + 0.5) / 256`. It belongs to phase `(x mod 8) + 8 * (y mod 8)`. Each of the 64 phases holds 1,024 pixels.

**A training step.** Training step `n`, where `n` is the kernel's `trainingSteps` before the step (in Network Merging both parents share it), fits phase `trainingPhase(n) = (37 * n) mod 64` only: one forward and one backward pass over that phase's 1,024 pixels against the 256 target, the mean squared error over its 3,072 values, one Adam update. No step runs a pass over all 65,536 pixels, and nothing else does either.

**The kernel's picture.** Each network a sim draws has a picture of 64 by 64 cells, 12,288 values, top row first, and the panel on the grid shows exactly it, as blocks, as today. Cell `(i, j)` is the network's output at pixel `(4i + 2, 4j + 2)` of the training lattice. Cell `(i, j)` belongs to quarter `(i mod 2) + 2 * (j mod 2)`.

- Once in every `step()` call that trains, after its training steps, one quarter is redrawn from the network's parameters as they then stand: quarter `c mod 4`, where `c` counts the earlier `step()` calls that redrew a quarter since the last full reset. The other three quarters keep the values they had. `stepsPerFrame` changes how many steps a call takes, not how much is redrawn.
- A whole redraw replaces all 4,096 cells from the current parameters. It happens at a full reset; in Weights as Tissue also whenever the brush changes a weight and in the call in which the opening lesion strikes; in Network Merging also for both parents and the blend in the call in which training step 900 completes. A call that redraws a picture whole need not advance `c`.
- A cell's value is the same whether a quarter pass or a whole redraw computed it from the same parameters, bit for bit. The frozen oracle checks both against its own evaluator to 0.00002; the exact equality is yours to test (deliverable 6).
- With training off, or finished, the picture of a trained network changes only at a whole redraw.

**Loss.** In Weights as Tissue the `loss` metric is always the mean squared error between the 12,288 values of the kernel's picture and the 256 target at the same 4,096 pixels, after a reset, a step or a brush stroke alike. It is a sample of the true error over the whole drawing, not the true error.

**The blend in Network Merging.** The blend network is recomputed from the parents on every call, as today, and its picture follows the same quarter rule from the blend network as it stands at the end of the call. It is redrawn whole at a full reset, at every live parameter change (as today, before any step) and in the call in which training step 900 completes; after that it keeps following the slider a quarter a call, as today. `lossA` and `lossB` are the blend picture's error, by the Loss rule above, against the butterfly and the planarian.

**Memory.** Work buffers are sized for one batch of 1,024 pixels. Neither module nor a kernel holds activations for a whole 256 by 256 picture. Tables of sines and cosines are allowed inside the two limits that follow: for the 4,096 picture cells, per axis, or for all 65,536 pixels at module level in single precision (about 12.6 MB), never per kernel. Loading both kernel modules holds at most 20 MB of typed arrays, and an initialised kernel at most 6 MB beyond its own state grid (the reference: 2.3 MB, 0.8 MB and 1.0 MB).

**Unchanged rules.** Everything else cards 173, 179 and 202 fixed stays: the parameter schemas, the `target` options and default, the live parameters, the brush, the healing metric, the opening lesion at step 600, `stepsPerFrame`, the fork at step 300, the finish at step 900, the sweep, the exact ends of the slider, determinism, no allocation in `step`, `readState`, `readMetrics` or `applyImpulse`, and every layout: the oracle pins the panel rectangles on eight grids as literals read from the base.

**Orientation.** Both kernels keep drawing the picture's top row in the panel's highest grid rows.

**Text.** British English; no em or en dashes in code comments, labels or `info` text. No absolute home-directory paths in committed files. No label, `info` string, preset, essay or About text changes in this card; card 214 owns the wording.

## Checks

- green: npm run verify
- red: npm run build:test && NETWORKS_213=1 node --test src/sims/weights-as-tissue/pictureNetworks256.contract.test.cjs
- green: scripts/check-contract-test-gate.sh --verify-card docs/stages/213-picture-networks-256.md

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage. The worker runs the same commands and reports its readings; the verifier's own run is the judgement.

1. Verifier: `npm run verify` exits 0 with zero failing tests. Judge the exit code and the fail count only; totals change as other cards land. Baseline, the commit that carries this card: exit 0.
2. Verifier: `npm run build:test && NETWORKS_213=1 node --test src/sims/weights-as-tissue/pictureNetworks256.contract.test.cjs` passes all 13 tests with no skips. It takes about five minutes on the orchestrator's reference; run cases alone with an anchored pattern, `--test-name-pattern "^213 k5:"` and the like, if a shell command risks its time limit (an unanchored "213 k1" also selects k10 to k13). k12 is the one host-timed case: at most 24 ms and 54 ms a call, about one and a half times what the reference read on a busy machine. If k12 is the only failure, the verifier re-runs it alone once with `--test-name-pattern "^213 k12:"`, reports the first run's readings from its failure message and the second run's verdict (a passing run prints no readings), and judges the second. Baseline: red, exit 1; see Contract test.
3. Verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/213-picture-networks-256.md` exits 0. Baseline: green; the declared and recomputed digests match.
4. Verifier: the older frozen cases this card leaves in force still pass. `TISSUE_173=1 node --test --test-name-pattern "^173 c(1|3|6|8|9|10|11):" src/sims/weights-as-tissue/weightsAsTissue.contract.test.cjs` and `NETWORKS_202=1 node --test --test-name-pattern "^202 n(1|2|5|6|8|9|10|11):" src/sims/weights-as-tissue/pictureNetworks64.contract.test.cjs` report 7 passed and 8 passed, with no failing test, after `npm run build:test`; a run that matches no test is a failure. Baseline: 7 and 8 pass on the base as well; they are guards.
5. Verifier, code read, one sentence each: (a) in `network.ts` the training step's forward and backward loops visit the 1,024 pixels of one phase, and the seed, the scale of 7, the draw order, the initialiser, the Adam constants and the update are the base's; (b) no function in `network.ts` or either kernel runs the network over all 65,536 pixels, and the only whole passes are the 4,096 cell redraws the Constraints list; (c) the training step and the picture passes in `network.ts`, and both kernels' `step`, `readState`, `readMetrics` and `applyImpulse`, allocate nothing per call (no `new`, array literals, spread, `map` or `slice` on those paths); (d) `docs/INTERFACE.md` is unchanged and neither kernel class gained a public method.
6. Verifier, scope: the tree is uncommitted (workers make no commits), so judge it with `git status --porcelain --untracked-files=all` and `git diff --stat HEAD`: apart from the `state` path the dispatch creates, they list only the seven claimed paths. Where the candidate is a preserved commit, `git diff --name-only <dispatch base> <candidate>` lists only those seven instead. Nothing under `art`, `src/app`, `e2e`, `essays`, `public` or `docs` changed.

**Finish line.** Criterion 5 is judged by reading the code for the four items it names: the verifier builds no fixture and runs no input, grid or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the worker's tests. Anything further the verifier finds goes in `additional_findings` as a proposed follow-up with its reproduction, and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** src/sims/weights-as-tissue/pictureNetworks256.contract.test.cjs
- **Oracle command:** `npm run build:test && NETWORKS_213=1 node --test src/sims/weights-as-tissue/pictureNetworks256.contract.test.cjs` (all 13 skip without the flag)
- **Assertions digest:** sha256:c4431545af5affd1a6f39231281765d6eeda0d8d2469c8aed486ed236bfa8bac
- **Oracle proof:** on the commit that carries this card, with `NETWORKS_213=1`, the file exits 1 with 8 of 13 failing: k2 fails first (`TARGET_SIZE` reads 64 where 256 is expected), then k3 (the sizes the module exports), k4 (the base's sixteen steps are 0.0041 from this file's trainer, where 0.00002 is allowed), k5 (butterfly, seed 3, 600 steps: 0.0086 over all 65,536 pixels, where 0.0075 is allowed), k6, k7 and k8 (the drawn picture is not point samples of the network on the 256 lattice: "the reset draws every cell from the network") and k9 (parent A reads 0.0080 where 0.0068 is allowed). k1, k10, k11, k12 and k13 pass there and guard the artwork, the contrast and the exact ends of the slider, the eight layouts, the frame cost and memory, and determinism and allocation. Without the flag all 13 skip. On the orchestrator's reference (never committed) all 13 pass, in 275 to 300 s on a busy machine. After an adversarial review the block gained four checks, each of which a mutant of the reference had passed without: Network Merging's three panels are read back off the grid and must equal its pictures exactly (k8 at the reset and after each call, k9 at the finish); at four steps a call Network Merging still redraws one quarter a call (k8); the training order is compared again after 130 steps, past two laps of the 64 phases (k4); and the first call after a full reset redraws quarter 0 (k7). The proofs here are of the block as committed.
- **Readings behind the bounds (reference build, 2026-12-19):** k4, parameters against the file's own trainer after sixteen steps: 0 (and 5e-9 with that trainer rewritten in single precision), bound 2e-5; the two wrong orders read 0.0057 and 0.0044, bound at least 1e-3. After 130 steps, past two laps of the 64 phases: 0 for both sims, bound 1e-4; a one-ulp change to every seventh starting weight moves that reading by 1e-8, and a kernel that cycles through only 16 of the phases reads 0.0093. k5: butterfly 0.00646 and 0.00648 at 600 steps (bound 0.0075; five seeds on the harness read at most 0.0068), 0.00562 and 0.00550 at 900 (0.0068); planarian 0.00210 at 900 (0.0030); AW mark 0.00105 at 900 (0.0015). k7: 0.165 when half of every matrix is wiped (at least 0.05), 0.00837 after 300 steps (0.0105), 0.00718 after the lesion and 400 steps (0.0098). k9: parent A 0.0056 to 0.0059 (0.0068), parent B 0.0017 to 0.0018 (0.0030). k10: sibling midpoints 0.0146 and 0.0139 (at most 0.022), strangers 0.0465 and 0.0388 (at least 0.027 and 1.8 times the sibling). k12: 15.7 ms and 34.9 ms a call with the machine's load average above 40 (24 and 54), 2.3 MB, 0.8 MB and 1.0 MB (20, 6 and 6). At the priority a queue seat runs at (`taskpolicy -c utility`) the reference read 14.6 to 14.8 ms and 32.1 to 32.5 ms, the same as from a chat; card 202's worker seat read today's kernels at 8.2 ms and 20.3 ms, which is also the chat reading (8.3 and 20.5).

## Frozen tests this card supersedes (read, do not edit, do not run as acceptance)

These cases pin the 64 cell raster that cards 173 and 202 fixed and this card moves. The files stay exactly as they are and none of these cases is run as acceptance. Run under their own flags on a throwaway reference of this card on 2026-12-19 they failed as listed, and every other case in the three files passed there.

- `src/sims/weights-as-tissue/weightsAsTissue.contract.test.cjs` (card 173, `TISSUE_173=1`): c2 (the targets are the 64 cell artwork: `256 !== 64`), c4 (the loss bound after 300 steps, read against the 64 cell raster), c5 (the loss after 300 steps of recovery) and c7 (the lesion heals within 400 steps, by the same loss).
- `src/sims/weights-as-tissue/pictureNetworks64.contract.test.cjs` (card 202, `NETWORKS_202=1`): n3 and n4 (the loss is the error against the 64 cell raster, and a step redraws the quarter it trained) and n7 (`lossA` against the 64 cell butterfly). n12, its frame cost bounds of 20 ms and 45 ms, still passed on the reference but is replaced by k12's 24 ms and 54 ms and is not run.
- `e2e/network-merging-179.contract.spec.ts` (card 179, `MERGING_EXHIBIT=179`): k3, which builds a kernel in the page and compares `lossA` with the blend picture's error against the 64 cell butterfly.

Still in force and run as criterion 4: cases c1, c3, c6, c8, c9, c10 and c11 of card 173 and n1, n2, n5, n6, n8, n9, n10 and n11 of card 202. The browser contracts of cards 177 and 203 and the other five cases of card 179 passed unchanged on the reference of this card. They need a browser, which this card's seats do not have; card 214 runs them. Card 189's frozen test (`src/app/labDocsCurrency.contract.test.cjs`) fails four cases on the base and on the reference alike, because `README.md`, `CLAUDE.md` and `AGENTS.md` say 24 simulations where the registry has 25; that is not this card's to mend.

## Out of scope

Drawing the picture at more than 64 by 64 cells, anything under `src/app`, `e2e`, `essays` or `public`, presets, the About text, catalogue entries and thumbnails (card 214); the neural cellular automaton and `training/nca` (card 204); `docs/INTERFACE.md`; `art/` as a whole; a different network width, frequency scale, learning rate, batch size, fork or finish step; moving training off the main thread or onto the graphics card; the frozen oracle between its markers; every older frozen test.

## Budget

- **Worker wall-clock:** 150 minutes
- **Verifier wall-clock:** 60 minutes
- **Spend basis:** 5.6M per attempt. One attempt is estimated at 3.6M worker and 2.0M verifier tokens including cached reads, the figure card 202 used for the same modules; this repo's recent medians are 2.7M and 1.7M.

## Dispatch envelope

Write `state/envelopes/213-picture-networks-256.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes`, `worker_identity`. Return the exact commands and exits; the oracle's per-test results; and the layout each kernel produces at 486x304 and 390x844. A passing oracle prints no readings, so if you have them from a probe of your own kept outside the tree, add the milliseconds per `step()` call for each sim and the true error after 600 and 900 steps for seed 3 on the butterfly; they are evidence, not a requirement. State PASS, FAIL or partial honestly.

## Family-specific notes

The card needs no browser and no network; every acceptance command runs in Node. Running them writes git-ignored build output (`.test-build/`, `dist/`); that is expected and is not a change to the tree. k2 runs `scripts/build-weights-targets.mjs` with `--out` into a temporary folder and k12 and k13 each start one short child `node` process; a sandbox that forbids child processes fails those cases for a reason that is not the candidate's, and the worker should say so in its envelope and not work around it.
