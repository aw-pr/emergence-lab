# Stage card 175-nca-cpu-kernel: a CPU kernel for the growing neural cellular automaton, running the committed planarian weights

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Verifier change:** GPT-6.2 Sol to GPT-6.1 Sol on the operator's fleet decision of 30 November 2026.
- **Base branch:** dev
- **Run branch:** autometta/175-nca-cpu-kernel
- **Worker effort:** high
- **Verifier effort:** high
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Path claims:** src/sims/neural-cellular-automaton/kernel.ts, src/sims/neural-cellular-automaton/model.ts, src/sims/neural-cellular-automaton/weights.ts, src/sims/neural-cellular-automaton/kernel.test.cjs, scripts/nca-weights-module.mjs
- **Dispatch:** serial
- **Pairing rationale:** a self-contained CPU kernel written to an exact numerical specification (perception, a two-layer network, the alive mask) with a small code generator beside it; Opus has written most of this repo's kernels and the parity test leaves no room for judgement calls. Sol is the cross-family coding verifier: acceptance is a frozen Node oracle that carries the reference forward pass, plus a reading of the code against the specification, with no look to judge, so the frontier visual seat is not needed.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-28; findings folded in.

## Surfacing concern

The Levin week (`docs/plans/2026-11-26-levin-emergence-week.md`, demo 2) wants a growing neural cellular automaton after Mordvintsev, Randazzo, Niklasson and Levin, *Growing Neural Cellular Automata* (Distill 2020, https://distill.pub/2020/growing-ca): every cell runs the same tiny network, a shape grows from one cell, and it regrows when wiped. No kernel exists (`src/sims/neural-cellular-automaton/` holds only this card's oracle and the starting weights on `dev`). This card writes the CPU kernel; card 180 registers it, card 182 adds a GPU engine with this kernel as reference and fallback, and card 178 retrains the weights through a reproducible pipeline.

A spike on 2026-11-27 trained the regenerating variant of the paper on the operator's planarian (`art/targets/planarian-40.png`) for 8,000 steps through PyTorch on the Mac GPU and exported the weights this card commits as its starting set, `src/sims/neural-cellular-automaton/weights/planarian.json` (provenance block: "carding spike 2026-11-27"). That file stays the spike's: card 178 exports its retrained weights to `training/nca/exports/planarian.json` and never writes this one, and card 186 adds new sets beside it as new files, so every weight-dependent check below was measured on exactly the file the oracle reads. Measured with a JavaScript reference forward pass and those weights, on a 64 by 64 grid, MSE against the target as defined under "Growth and persistence" below:

| Reading | Value |
|---|---|
| Parity with PyTorch at fire rate 1, after 32 updates | 3.1e-6 maximum absolute difference |
| Update 96, fire rate 0.5, 20 seeds | at most 1.62e-4 |
| Updates 300 and 500, 20 seeds | at most 1.81e-5 |
| Cost of one update, grown organism, updates 100 to 300 (2026-11-28, load average about 5) | 64 by 64: 3.1 ms with the exact skip below, 14 ms computing every cell; 115 by 68: 3.5 ms (one organism) and 8.9 ms (three) with the skip, 27 ms without (the spike, under heavier load: 5 to 15 and 40 to 80 ms) |
| One organism grown on a 115 by 68 grid, update 300 | MSE 1.7e-5 in its window, 506 living cells; three organisms 1519 |
| A horizontal wipe 8 cells tall across the grown body | living cells back to 0.99 or more of the pre-wipe count within 200 updates on every one of 6 seeds |

Regrowth from a cut through half the body is imperfect with these weights (6 of 20 seeds settle into a slightly wrong shape); that is card 178's business, and nothing here asserts regrowth.

## Objective

`src/sims/neural-cellular-automaton/kernel.ts` implements the `SimKernel` contract (v1.4.0, with `applyImpulse`, `metricSchema` and `readMetrics`) for the growing NCA exactly as specified below, with `fireRate` live across `init` (decision 9), running weights compiled in from the committed JSON files, on whatever grid the renderer gives it. The pure pieces a GPU engine needs (seed placement, the decoded weights) live in a sibling `model.ts` that `src/app` may import. The frozen oracle passes, and the worker's own tests cover what it does not.

## The model (the contract)

State: 16 float32 channels per cell. The value of channel `c` of cell `(x, y)` on a `W` by `H` grid is `state[(y * W + x) * 16 + c]`. Channels 0 to 3 are red, green, blue and alpha, with red, green and blue already multiplied by alpha; alpha is channel 3; channels 4 to 15 are hidden. Outside the grid every channel reads 0 (zero padding; the grid is not a torus).

One update:

1. **Alive before.** A cell is alive if the largest alpha among the cells of its 3 by 3 neighbourhood that lie on the grid exceeds 0.1.
2. **Perception.** For each channel `c`, three values by 3 by 3 cross-correlation with zero padding: identity (`state` itself), Sobel-x with weights, rows `dy = -1..1` and columns `dx = -1..1`, `[[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]] / 8`, and Sobel-y, its transpose `[[-1, -2, -1], [0, 0, 0], [1, 2, 1]] / 8`. The perception vector has 48 entries in the order `p[c * 3 + k]`, `k` = 0 identity, 1 Sobel-x, 2 Sobel-y.
3. **Network.** `h = relu(w1 . p + b1)` with `w1` 128 by 48 and `b1` 128 long; `delta = w2 . h` with `w2` 16 by 128 and no bias. Matrices are stored out by in, row-major: `w1[j * 48 + i]`, `w2[c * 128 + j]`.
4. **Stochastic update.** Each cell fires independently with probability `fireRate`. Every firing cell gets `state + delta`, whether or not it is alive; a cell that does not fire keeps its state. All cells read the state from before this update (a double buffer).
5. **Alive after, and the mask.** Compute the alive mask of rule 1 again on the new state from rule 4, in which cells that were not alive before have also been updated. Every cell that was not alive both before and after has all 16 channels set to 0.

This is exactly the rule the weights were trained under (the spike's PyTorch model computes `delta` for every cell, masks it only by the fire draw, and applies the alive mask after), and it is the rule the oracle's reference computes, cell by cell, with no skip. A cell that was not alive before ends at zero itself, but its new alpha still enters the alive-after test of its eight neighbours, so it can keep a neighbour alive that would otherwise be zeroed.

**Skipping work is allowed only where it is exact.** A cell with no alive-before cell anywhere in its 3 by 3 neighbourhood cannot reach any cell that survives (it is zeroed, and so is every neighbour whose alive-after test its alpha enters), so its perception and network may be skipped. That skip is output-identical to the full rule (checked 2026-11-28 on 4,500 random small states and on grown, wiped and synchronous runs) and four to eight times faster on a grown organism; use it. Skipping every cell that is not alive before is NOT exact: on states reached from a seed it happens to give the same result, but the oracle's c3 loads a 3 by 1 state on which that skip erases a cell the trained rule keeps (the spike's PyTorch model agrees with the full rule there to 1.5e-8), and such a kernel fails.

**Seed.** `ncaSeedCells(W, H, n)` places `n` organisms (the `organisms` parameter) at `x_i = floor((2i + 1) * W / (2n))`, `y = floor(H / 2)`, for `i = 0..n-1`. Every other cell is zero; each seed cell has channels 3 to 15 set to 1.0 and channels 0 to 2 at 0. One organism on a 64 by 64 grid sits at (32, 32), where training put it.

**Randomness.** One seeded 32-bit generator per kernel (an xorshift32 or mulberry32 is fine), seeded from `params.seed` as `Math.floor(seed) >>> 0`, with 0 becoming 1 and a missing seed meaning 1. The renderer supplies a fresh seed on every load and reset (`reinitGrid` in `src/app/renderer.ts` passes `{ ...params, seed }`), so the seed is not a control. Only the fire draws use the generator; the brush, `readState` and `readMetrics` never do. A natural scheme, and the spike's, is one draw per cell per update in row-major order, whether or not the cell is alive.

**Live parameters** (`docs/INTERFACE.md` v1.4.0, decision 9, "Live parameters may survive init", committed on the integration branch the run is cut from; if the run worktree's copy predates it, the rule as written here is the contract). The renderer calls `init` on every parameter change, so without this a visitor who changes the fire rate would lose the organism they just grew. `fireRate` is live, and its descriptor says so with `live: true` (decision 9 adds the optional `live?: boolean` to `ParamDescriptor`; the page reads the flag and keeps the metrics chart across a re-initialisation in which only live parameters changed). When `init` is called with the same width and height and with `weights`, `organisms` and `seed` all unchanged since the previous `init`, the kernel keeps its state, its generator state and its living-cell count, and only the new fire rate applies, from the next update. The first `init`, a grid size change, or a change to `weights`, `organisms` or `seed` is a full reset (Reset changes the seed, so Reset always resets). Updates per frame is not a kernel parameter: it is the renderer's own speed control, which never calls `init` (`onStepsPerFrameChange` in `src/app/simView.ts` calls `renderer.setStepsPerFrame` only), so it already survives without a flag. Decided by the orchestrator, 2026-11-27, for the operator to revisit.

**Growth and persistence**, the oracle's measure: MSE is the mean, over the 64 by 64 window whose cell (32, 32) is the organism's seed cell and over the four RGBA channels, of the squared difference between the state and the target, where the target is `art/targets/planarian-40.png` premultiplied and placed at (12, 12) in the window, zero elsewhere.

## Inputs (read these in your own context)

- `docs/INTERFACE.md` (the contract, v1.4.0: the metrics hook and the notes for kernel authors)
- `src/sims/gray-scott/kernel.ts` lines 1 to 40 and `src/sims/gray-scott/model.ts` (a kernel with a pure sibling module imported by a relative specifier ending in .js, the form that compiles under both `tsconfig.json` and `tsconfig.test.json`)
- `src/sims/ising-model/kernel.ts` (a small kernel with a seeded generator and an `applyImpulse`)
- `src/app/registry.ts` lines 43 to 75 (`pickKernelExport`, `assertSimKernel`)
- `src/app/renderer.ts` `reinitGrid` (about line 792: with a backend that steps directly, the kernel is initialised at 1 by 1)
- `src/sims/neural-cellular-automaton/weights/planarian.json` (the starting weights and their `spec` block)
- `src/sims/neural-cellular-automaton/kernel.contract.test.cjs` (the frozen oracle and its reference forward pass; read it, never edit it)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

1. `scripts/nca-weights-module.mjs`: a dependency-free Node script that reads every `src/sims/neural-cellular-automaton/weights/*.json`, sorted by file name, and writes `src/sims/neural-cellular-automaton/weights.ts`. Each file becomes one weight set named after the file (`planarian.json` is `planarian`), carrying its `provenance` object unchanged and its three layers as the base64 strings and shapes from the JSON. The script refuses (exit 1, saying why) any file whose layer shapes are not `w1` [128, 48], `b1` [128], `w2` [16, 128]. With `--check` it writes nothing and exits 0 when `weights.ts` is exactly what it would write, 1 otherwise. Its output is deterministic (no date, no absolute path). Cards 178 and 186 rerun it after they add or replace a JSON file, so keep its use to one command with no arguments.
2. `src/sims/neural-cellular-automaton/weights.ts`: generated by deliverable 1 and committed, with a first-line comment naming the script and saying not to edit by hand. A plain data module with no imports. Base64, not a JSON import: `tsconfig.test.json` compiles kernels with `moduleResolution: "Node16"` and no `resolveJsonModule`, so a JSON import would need a shared config change, and the generated module keeps both builds as they are.
3. `src/sims/neural-cellular-automaton/model.ts`: pure and dependency-free apart from `import ... from "./weights.js"`. It exports at least `NCA_WEIGHT_SET_NAMES` (the set names, `planarian` among them), `ncaWeights(name)` returning `{ w1, b1, w2 }` as `Float32Array`s decoded little-endian from the base64 (decode each set once and reuse it; an unknown name throws), and `ncaSeedCells(width, height, organisms)` returning the seed cells as a flat array `[x0, y0, x1, y1, ...]` by the rule above. Card 182's GPU engine imports this module from `src/app`, which `docs/INTERFACE.md` allows for a sim's pure modules; nothing in it may touch the DOM or import from `src/app`.
4. `src/sims/neural-cellular-automaton/kernel.ts`: `export class NeuralCellularAutomatonKernel` and `export function selfTest(): boolean`, and no other function-valued export (`pickKernelExport` takes the first function export, and module namespaces list exports alphabetically). A local copy of the interface including `MetricDescriptor`, `metricSchema`, `readMetrics` and the optional `live?: boolean` on `ParamDescriptor`; it imports only from `./model.js`. Members:
   - `name` "Neural Cellular Automaton"; `channelCount` 4; `channelLabels` four strings (for example Red, Green, Blue, Alpha); `channelRanges` `[[0, 1], [0, 1], [0, 1], [0, 1]]`.
   - `readState()`: a `W * H * 4` buffer holding channels 0 to 3 of every cell, copied from the full state and current after every `init`, `step` and `applyImpulse`. Four channels, not sixteen: the renderer reads channels 0 to 2 as red, green and blue when there are three or more (`buildMapper` in `src/app/colormap.ts`, `colourFromRaw` in `src/app/webglRenderer.ts`), a four-channel grid uploads to the WebGL texture without repacking, and sixteen would give the legend sixteen rows. On a dark page the premultiplied colour is the picture as the paper shows it.
   - `readFullState()`: the `W * H * 16` state in the layout above, the same reference on consecutive calls. An extra read accessor on the class, for tests and diagnostics; the `SimKernel` shape is not changed, and nothing in `src/app` may call it.
   - `loadFullState(src)`: copies a `W * H * 16` `Float32Array` in the same layout into the current state, as if the run had reached it, and refreshes `readState()` and the living-cell count. It draws nothing from the generator and allocates nothing. Another extra member on the class, for tests (the oracle loads a hand-built state through it); nothing in `src/app` may call it.
   - The parameter schema, exactly this, in this order, all ungrouped (`info` text is the worker's: one or two plain sentences, British English, no en or em dash, saying what changes; for `weights` and `organisms` that a change restarts the growth, for `fireRate` that the organism carries on). `fireRate` carries `live: true`; `weights` and `organisms` carry no `live` flag:

     | key | label | type | default | range / options |
     |---|---|---|---|---|
     | `weights` | Organism | enum | `planarian` | `NCA_WEIGHT_SET_NAMES` |
     | `organisms` | Organisms | number | 1 | 1 to 6, step 1 |
     | `fireRate` | Fire rate | number | 0.5 | 0.1 to 1, step 0.05 (live) |

     Unknown or out-of-range values fall back to the default or clamp; `organisms` rounds to an integer. There is no `seed` control and no updates-per-frame parameter: each `step(dt)` performs exactly one update and ignores `dt`, so the renderer's own speed control sets updates per frame and its iteration counter counts updates (decided by the orchestrator, 2026-11-27, for the operator to revisit).
   - `applyImpulse(x, y, radius, strength)`, the wipe: with `r = radius * clamp(strength, 0, 1)`, every cell whose centre `(column + 0.5, row + 0.5)` lies within `r` of `(x, y)` (inclusive) has all 16 channels set to 0. `r <= 0` does nothing. It draws nothing from the generator and allocates nothing.
   - `metricSchema` exactly `[{ key: "livingCells", label: "Living cells", featured: true }]` (no `range`; the chart scales to the values), and `readMetrics(out)` writing the number of cells whose alpha (channel 3) exceeds 0.1 into `out[0]` and nothing else. A pure read: the count may be kept up to date in `step`, `init` and `applyImpulse` or counted in one pass inside `readMetrics`. The count rises as the organism grows, plateaus, dips at a wipe and recovers, which is why it is featured.
   - `init` follows "Live parameters" above: the structural key is width, height, `weights`, `organisms` and the parsed seed; when it is unchanged, `init` stores the new `fireRate` and returns without touching the state.
   - Buffers are allocated in `init` only (re-allocated when the grid size changes); `step`, `readState`, `readFullState`, `readMetrics` and `applyImpulse` allocate nothing. `init(1, 1, params)` must be safe (the renderer does this whenever card 182's GPU engine steps instead). `destroy` releases the buffers. `selfTest` returns true after a small internal check of your choosing that runs in well under a second.
5. `src/sims/neural-cellular-automaton/kernel.test.cjs`: the worker's own tests, at least six, requiring `../../../.test-build/sims/neural-cellular-automaton/kernel.js` and `model.js`. Cover what the oracle does not: `destroy`; a parameter outside its range clamping; an unknown `weights` name falling back to `planarian`; `organisms` 6 on a 64 by 64 grid (overlapping seeds stay finite); every value of `readState` and `readFullState` finite after 300 updates; `readMetrics` writing only `out[0]`; and both paths of the live rule beyond the oracle's (a live `init` with an unchanged fire rate keeps the run byte-identical to one never re-initialised; a live `init` that changes the fire rate on a 1 by 1 grid stays safe; a changed seed resets even when nothing else changes).

## Constraints

- No registration: `src/app/**`, `e2e/**`, `essays/**`, `public/**`, `docs/audits/**` and `tsconfig*.json` are untouched. The sim is invisible until card 180.
- `src/sims/neural-cellular-automaton/weights/planarian.json` and the oracle are committed by this card's planning commit and are not edited. Which card writes which weights file, settled 2026-11-28 so that neither this card nor card 178 can strand the other: this card owns `weights/planarian.json` (the spike's set) and nothing in this lane replaces it; card 178 writes only under `training/` (its export is `training/nca/exports/planarian.json`); card 186 adds `weights/aw-mark.json` and `weights/planarian-regrowth.json` as new files and reruns the generator. The oracle's weight-dependent thresholds (c4, c5, c6, c7) were measured on the spike's set and assume it; c2, c3 and c8 hold for any valid weights.
- The kernel imports only `./model.js`, and `model.ts` only `./weights.js`.
- Deterministic: the same params and seed and the same number of `step` calls give identical `readState()` and `readFullState()`, whatever `dt` is; `readMetrics` never changes a run.
- British English; no en or em dash in any new file. Repo-relative paths only.
- Do not edit the frozen block in the oracle.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage. The run worktree is uncommitted (workers make no commits); judge it as it stands and never compare with `dev`, which may have moved.

1. Worker and verifier: `npm run verify` exits 0 with 0 failed tests. Judged on the exit code and the failure count only, never on totals, which other cards change. Baseline note: on planning base `4a270fcf4` plus this card's planning commit, 2026-11-27, it exited 0 with 534 tests, 443 pass, 0 fail, 91 skipped (the oracle's 8 skip without the flag); re-run 2026-11-28 on this lane's tip `8f58c2eed` (the cards and frozen oracles of 175, 178 and 180, none of their implementations): exit 0, 538 tests, 443 pass, 0 fail, 95 skipped.
2. Worker and verifier: `npm run build:test && NCA_175=1 node --test src/sims/neural-cellular-automaton/kernel.contract.test.cjs` reports 8 pass, 0 fail, 0 skipped. Planning base, re-run 2026-11-28 on the re-frozen oracle: 8 fail, each at load with "Cannot find module .test-build/sims/neural-cellular-automaton/kernel.js", the intended red. Skips are not passes. The run takes about 20 s with a kernel that uses the exact skip and about a minute with one that computes every cell.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/175-nca-cpu-kernel.md` exits 0. Planning base with this card committed, 2026-11-27: exit 0 (declared and actual digests match).
4. Worker and verifier: `npm run build:test && node --test src/sims/neural-cellular-automaton/kernel.test.cjs` passes with at least six tests covering deliverable 5. Planning base: the file does not exist.
5. Worker and verifier: `node scripts/nca-weights-module.mjs --check` exits 0. Planning base: the script does not exist.
6. Verifier, reading: one sentence of evidence each, with line numbers, that the code implements as written: zero padding; the perception order and both Sobel kernels; `w1`, `b1`, `w2` indexing; the fire draw and the double buffer; that every firing cell is updated before the alive-after test, and that any skip is only of cells with no alive-before cell in their 3 by 3 neighbourhood; the alive mask before and after and the 16-channel zeroing; the seed rule; the wipe rule; the live rule (which key decides a reset, and that a live `init` touches neither state nor generator); the metric; `readState` as channels 0 to 3; that `step`, `readState`, `readFullState`, `readMetrics` and `applyImpulse` allocate nothing; that `model.ts` imports only `./weights.js` and `kernel.ts` only `./model.js`; and that `weights.ts` carries the `provenance` object of each JSON file unchanged. Also read, because the oracle does not test them: each `info` text says what the parameter changes (and for `fireRate` that the organism carries on); `readState()` and `readFullState()` keep their references across `step` (the renderer may hold them); a wipe over living cells draws nothing from the generator (the oracle proves this only for a wipe over empty cells); `loadFullState` draws nothing and allocates nothing; the generator script refuses a wrong shape and is deterministic; `ncaWeights` decodes each set once; `destroy` releases the buffers; and the worker's tests cover every item of deliverable 5.
7. Verifier: `perl -CSD -ne 'print "$ARGV:$.\n" if /[\x{2013}\x{2014}]/' src/sims/neural-cellular-automaton/*.ts src/sims/neural-cellular-automaton/kernel.test.cjs scripts/nca-weights-module.mjs` prints nothing. Planning base: those files are absent.
8. Verifier scope: `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list, apart from the `state` path the dispatch creates, only the paths in Path claims (ignored build output such as `.test-build/` does not appear), and `git diff --quiet HEAD -- src/sims/neural-cellular-automaton/kernel.contract.test.cjs src/sims/neural-cellular-automaton/weights` exits 0.
9. Worker, reported and not judged: milliseconds per update on a grown organism (updates 100 to 300) at 64 by 64 and at 115 by 68 with 1 and with 3 organisms; the living-cell count at update 300 in each case. Card 180 sizes its grid and presets from these.

**Finish line (operator's fleet instruction, 30 November 2026).** Criterion 6 is judged by reading the code, diff or text for the items it names, one sentence each: the verifier builds no fixture and runs no input, viewport or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the worker's tests. These cases are the whole of criterion 6; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** src/sims/neural-cellular-automaton/kernel.contract.test.cjs
- **Oracle command:** `npm run build:test && NCA_175=1 node --test src/sims/neural-cellular-automaton/kernel.contract.test.cjs` (all 8 skip without the flag; `NCA_175_KERNEL=<path>` and `NCA_175_MODEL=<path>` point it at other builds, which is how the stand-in below was run)
- **Assertions digest:** sha256:08615c8d8cc9d481661ba77569e63be52bd5bcf8882de1c22dc8d41e09fc6bdc
- **Oracle proof:** re-frozen 2026-11-28 for the cold read (previous digest `sha256:e9aa8adb9a2fb83d2f23f9fd50466556a710cff93a40ce3e8b1fddd772fbf8fe`). What changed: the reference now computes every cell (it used to copy cells that were not alive before, which is not the trained rule); c3 adds the 3 by 1 state through the new `loadFullState`; c1 checks labels, the full options list and the metric's label and missing range; c6 checks all four display channels after the wipe; c8 adds a live `init` at fire rate 0.5 that must leave the run identical to a twin never re-initialised (a kernel that reseeds its generator on a live `init` fails it). On `8f58c2eed` with the flag, 8 of 8 fail at load (`Cannot find module` for the kernel the card creates); without it 8 of 8 skip. Positive side, run on the block as committed: a throwaway stand-in kernel and model module (CommonJS, outside the repo, nothing committed) implementing this card with its own xorshift32 generator, the exact skip, `loadFullState` and the live rule passed 8 of 8 in 18 s. Its readings against the thresholds: MSE at update 96 between 7.3e-5 and 1.9e-4 on seeds 1 to 5 (threshold 5e-4); at updates 300 and 500 at most 1.77e-5 (1e-4); on 115 by 68, MSE 1.72e-5 in the window (1e-4), no living cell outside it, 506 living cells and 1519 for three organisms (more than 2.5 times one). Mutants, each run through the whole oracle: the stand-in skipping every cell not alive before fails only c3, at the 3 by 1 state (maximum difference 0.178 against 1e-4); the stand-in reseeding its generator on every `init` fails only c8, at "a live init keeps state and generator". The reference's trained-rule claim was checked against the spike's `nca_model.py` (PyTorch 2.11 on this machine): on the 3 by 1 state the PyTorch update and the reference agree to 1.5e-8; from the seed at fire rate 1, PyTorch on the CPU and on the Mac GPU (MPS) agree with the reference to 3.1e-6 and 2.2e-6 after 32 updates.

## Out of scope

Registration and presentation (catalogue entry, param-groups snapshot, About text, presets, colour defaults, render mode, grid size, `ALL_SLUGS`, essay, thumbnail: card 180); the GPU engine (card 182); training and new weights (cards 178 and 186); the metrics chart and `src/app/types.ts` (card 170); `docs/INTERFACE.md`; every other sim's kernel, defaults, presets and thumbnails; the frozen opening-defaults and sandpile files (`src/app/openingDefaults.base.json`, `src/app/openingDefaults.contract.test.cjs`, `e2e/sandpile-definition.contract.spec.ts`, `src/app/sandpileOpening.contract.test.cjs`, `src/app/sandpilePalettes.contract.test.cjs` and their `.base*.json` fixtures); publishing of any kind (`publish:site`, the publish scripts, deploys, pushes to a public remote) and anything in promo-flow.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** about 10M tokens an attempt (Opus worker median 7.3M, largest 14.1M, and Sol verifier median 2.6M, cache-inclusive, from this repo's cost log); five attempts at most.

## Dispatch envelope

Write `state/envelopes/175-nca-cpu-kernel.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes` and `worker_identity`. Return the exact commands and exits, the test counts for criteria 1, 2 and 4, and the criterion 9 measurements. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Workers make no commits. Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Family-specific notes

Neither role needs a browser or the network; everything runs in Node. Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/175-nca-cpu-kernel/`); that is expected, is not a change to the tree, and both seats may do it.
