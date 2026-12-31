# Stage card 171-self-sorting-cells-kernel: a self-sorting cells kernel, each row an array of cells that sort themselves

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** GPT-6.2 Sol <gpt-6-2-sol@local>
- **Verifier:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Base branch:** dev
- **Run branch:** autometta/171-self-sorting-cells-kernel
- **Worker effort:** high
- **Verifier effort:** high
- **Verifier panel:** false
- **Recovery attempts:** 8
- **Recovery attempt:** 4
- **Path claims:** src/sims/self-sorting-cells/kernel.ts, src/sims/self-sorting-cells/kernel.test.cjs
- **Dispatch:** serial
- **Pairing rationale:** Sol restores the bounded brush repair. Opus checks the exact edge, extreme inputs and allocation rule.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-27; findings folded in. Claude Opus 5.5 reviewed the revised seats and evidence on 30 November 2026.

## Surfacing concern

The operator approved the Levin emergence week on 2026-11-26 (`docs/plans/2026-11-26-levin-emergence-week.md`). Its first demo is self-sorting arrays after Zhang, Goldstein and Levin, *Classical sorting algorithms as a model of morphogenesis* (arXiv 2401.05375): every cell of an array runs its own sorting policy with no central controller, broken cells are routed around, and chimeric arrays of mixed policies clump by policy for a while before the sort pulls them apart. No kernel for it exists (`src/sims/self-sorting-cells/` is absent on `dev`). This card writes the kernel and its tests; card 174 registers it, so nothing a visitor sees changes here.

The orchestrator read the paper (arXiv v1, the only version, PDF) on 2026-11-27, including the three formula images on pages 9 and 10, and consulted the authors' published code (linked from the paper's Methods) for three points the prose leaves open: which side a bubble cell looks at, how insertion treats a broken cell, and what a selection cell does after a refused swap. Everything the worker needs is written below; do not fetch the paper or that code, and copy no code from it or from the prior-art demo at waveplate.github.io.

Measured by the orchestrator on 2026-11-27 with two throwaway references written from this card (kept outside the repo; the second used a different generator, a different order of draws and the opposite bubble coin), 100-cell rows, one activation per cell per step:

| Run | Steps to complete (10 seeds) | Paper |
|---|---|---|
| bubble, 100 by 8 | 115 to 140 | |
| insertion, 100 by 8 | 2577 to 3012 | |
| selection, 100 by 8 | 182 to 228 | |
| bubble-selection, repeated values, 100 by 8 | 154 to 194 | |
| all-three, 5% immovable broken cells, 100 by 16 | 331 to 736, final sortedness 0.92 to 0.93 | |
| swaps per row to sort: bubble, insertion, selection | 2494, 2494, 1007 | 2448.8, 2482.8, 1095.5 |
| bubble-selection, 100 by 32: aggregation start, peak | about 0.49, 0.59 to 0.61 (rise 0.093 to 0.123) | peak 0.72 (one array, noisier) |
| same, but every cell runs bubble whatever its label (negative control) | peak at most 0.034 above start | control peak 0.65 |
| delayed gratification, undamaged: bubble, insertion, selection | about 0.38, 1.08, 2.94 | 0.24, 1.1, highest of the three |

The swap counts agree with the paper's, which is the evidence that the rules below are the paper's. The chimeric clumping is robust: the smallest rise over twenty seed runs is nearly three times the largest rise in the control, so the oracle asserts it.

## Objective

`src/sims/self-sorting-cells/kernel.ts` implements the `SimKernel` contract (v1.4.0, including `applyImpulse`, `isComplete`, `metricSchema` and `readMetrics`) for the model below: every grid row is an independent array of `width` cells, each cell carries a value, an algotype and a broken state, and every move is a decision of one cell acting on its own local view. The frozen oracle passes, and the worker's own tests cover what the oracle does not.

## The model

### Cells and rows

- Grid row `y` (0 to `height - 1`) is one array of `width` cells, read left to right; rows never interact.
- Each cell carries, and keeps when it moves: a **value** (integer), an **algotype** (0 bubble, 1 insertion, 2 selection), a **broken state** (0 active, 1 movable broken, 2 immovable broken) and, for selection cells, an **ideal position** (column index, starting at 0).
- **Values** `distinct`: each row is a shuffle of 1 to `width`. `repeated`: before shuffling, column `i` holds `floor(i * 10 / width) + 1`, so a 100-cell row holds ten copies of each of 1 to 10 (the paper's duplicate-value experiment).
- **Algotypes**: `algotypes` names one algotype or a mix. For a mix of `k` algotypes, column `i` gets the mix's `(i mod k)`-th member before an independent shuffle of the row, so every member has `floor(width / k)` or `ceil(width / k)` cells (the paper: "each combination ... represented equally"). Mix order: `bubble-insertion` is (bubble, insertion), `bubble-selection` (bubble, selection), `insertion-selection` (insertion, selection), `all-three` (bubble, insertion, selection).
- **Broken cells** ("Frozen Cells" in the paper): exactly `round(frozenShare * width)` distinct columns per row, chosen uniformly, all of kind `frozenKind`. A **movable** broken cell never initiates a move but can be moved by an active cell. An **immovable** broken cell never initiates a move and cannot be moved: any swap that would involve it is refused.
- All randomness comes from one seeded 32-bit generator (an xorshift32 as in `src/sims/ising-model/kernel.ts` is fine), seeded from `params.seed` (`Math.floor(seed) >>> 0`, 0 becomes 1, missing means 1). The renderer supplies a fresh seed on every load and reset and overrides any schema value (`reinitGrid` in `src/app/renderer.ts` passes `{ ...params, seed }`), so the seed is not a control. Nothing that depends on `view`, on `readMetrics` or on the brush draws from the generator.

### Scheduling

`step(dt)` ignores `dt`. At the start of a step compute `A = floor(width * activationsPerCell + carry)` and keep the fractional part as the new carry; then for each row in order, perform `A` activations. An activation picks a column uniformly at random from the whole row (broken cells included) and lets that cell act once. This stands in for the paper's threads, which "all ... have a chance to move at each time step" and take turns under one lock; a seeded random pick keeps the kernel deterministic.

### The three cell-view algotypes

An active cell at column `p` with value `v` acts by its algotype. A swap exchanges the two cells completely (value, algotype, broken state and ideal position move together) and is allowed only if neither cell is immovable.

- **Bubble** (paper: "Each cell is able to view and swap with either its left or right neighbor"): draw one fair coin. On one side (left), if `p > 0` and `v < value[p - 1]` and the swap is allowed, swap with the left neighbour. On the other (right), if `p < width - 1` and `v > value[p + 1]` and the swap is allowed, swap with the right neighbour. Only the side the coin picks is examined in that activation.
- **Insertion** (paper: "Each cell is able to view all cells to its left, and can swap only with its left neighbor ... moves to the left if cells to the left have been sorted"): the cell's left region runs from just after the nearest broken cell (of either kind) to its left, or from column 0 if there is none, up to `p - 1`. If `p > 0`, the left region is in non-decreasing order, `v < value[p - 1]` and the swap is allowed, swap with the left neighbour. A broken cell starts a new region so that one broken cell out of place does not stall every insertion cell to its right; the paper is silent here and this follows the authors' code.
- **Selection** (paper: "Each cell has an ideal target position ... initial value ... the most left position ... can view and swap with the cell that currently occupies its ideal position"): let `g` be the cell's ideal position. If `g > p`, set `g = p`. If `g == p`, do nothing. Otherwise, if `v < value[g]` and the swap is allowed, swap with the cell at `g` (a non-adjacent swap; the cell keeps `g` as its ideal, now its own column); else the swap is refused and the ideal moves one right, `g + 1`. The ideal is never reset. The clamp `g > p` never fired in sixty measured chimeric runs; it is there so that the invariant below holds by construction.

Invariant: every swap exchanges a pair whose left value is strictly greater than its right value, so each swap strictly lowers the row's inversion count. Every run therefore ends, and the oracle checks this on every step.

### Completion

`isComplete()` is true when no active cell in any row has a move available: no bubble cell has an allowed out-of-order neighbour on either side, no insertion cell meets its condition, and no selection cell has an ideal left of its column (`g < p`). An undamaged single-algotype row is then fully sorted; a row with broken cells may never be (an immovable cell out of place stays out of place, and two movable broken cells out of order next to each other stay that way), so completion does not wait for sortedness 1. Recompute the flag at the end of `init`, `step` and `applyImpulse` in one pass and have `isComplete()` return it. An empty grid (`width * height == 0`) and a one-column grid are always complete: no cell has a neighbour to act on.

### Measures (the metrics hook)

`metricSchema`, in this order:

| key | label | range | featured | value |
|---|---|---|---|---|
| `sortedness` | Sortedness | [0, 1] | true | mean over rows of `(1 + #{i >= 1 : value[i] >= value[i - 1]}) / width` |
| `aggregation` | Aggregation | [0, 1] | | mean over rows of `#{i >= 1 : algotype[i] == algotype[i - 1]} / (width - 1)`; a row of one cell counts 1 |
| `delayedGratification` | Delayed gratification | none | | mean episode index, defined below |
| `frozenShare` | Broken cells | [0, 1] | | broken cells of either kind / (width * height) |
| `swapsPerRow` | Swaps per row | none | | swaps since `init` / height |

- **Delayed gratification** follows the paper's Figure 6D and formula `D = (dS_increasing - dS_decreasing) / dS_decreasing`, applied to each row's own sortedness count, swap by swap (a swap that leaves the count unchanged is ignored). Per row keep the direction of the last change, the size `y` of the current fall (consecutive decreases starting from the last peak) and the size `x` of the rise that follows it. When a decrease follows a rise, close the episode if `x > 0` and `y > 0` with `D = (x - y) / y`, then start a new fall. Report the mean of all closed episodes plus each row's open episode that has `x > 0`; report 0 when there is none. A rise with no fall before it (the start of a run, or after a closed episode's rise with no new fall) is not an episode and adds nothing.
- **Degenerate grids:** every metric is finite. An empty grid (`width` or `height` 0) reports 0 for all five. A one-column grid reports sortedness 1 (`(1 + 0) / 1`), aggregation 1, delayed gratification 0, its broken share and swaps 0. The oracle asserts these.
- Report sortedness, aggregation and the delayed-gratification sums from counters kept up to date as cells swap (a swap touches at most four adjacent pairs), so `readMetrics` is a pure, allocation-free read with at most one pass over the rows.

### Display

One channel, range [0, 1], chosen by the `view` parameter. `rank = (value - 1) / max(1, vmax - 1)` with `vmax = width` for distinct values and 10 for repeated.

| view | active cell | movable broken | immovable broken |
|---|---|---|---|
| `value` | `0.2 + 0.8 * rank` | 0 | 0 |
| `algotype` | bubble 0.3, insertion 0.65, selection 1.0 | 0 | 0 |
| `frozen` | `0.1 + 0.3 * rank` | 0.75 | 1.0 |

One palette channel was chosen over three: with three or more channels `buildMapper` (`src/app/colormap.ts`) shows channels 0 to 2 as raw RGB or averages them into one ramp, which would mix value, algotype and damage into one unreadable colour, and per-view colour would need per-sim renderer code. A `view` parameter is how this repo already offers display choices (`colourByAge`, `ageShading`, `colourByHeight`; card 174 hoists `view` into the View section). The renderer calls `init` again on any parameter change (`updateParams` in `src/app/renderer.ts`); `view` is a live parameter (below), so switching views keeps every cell where it is, brush damage included, and only changes what the channel carries. Broken cells read as dark gaps in the value and algotype views because that is where the eye looks for the hole a damaged cell leaves.

### Live parameters

`docs/INTERFACE.md` v1.4.0, decision 9 ("Live parameters may survive init", committed on the integration branch on 2026-11-28; the worktree's copy may predate it, and this section is the rule for this card): a kernel marks a parameter live with the optional descriptor member `live?: boolean` (`live: true`), which the page also reads (a re-initialisation that changes only live parameters keeps the metrics chart, so the sortedness curve survives a change of view). When `init` is called again with the same width and height and with every non-live parameter unchanged since the previous `init`, the kernel may keep its state and apply only the new live values; the first `init`, a grid change, or any change to a parameter that is not live is a full reset. This kernel uses it as follows.

- **Live:** `view` and `activationsPerCell`. Such an `init` keeps every cell (values, algotypes, broken states, ideal positions), the generator state, the activation carry, the metric counters and the completion flag exactly as they were, then applies the new view (rewriting the display channel at once) and the new rate (used from the next `step`). The run carries on from the same point: after a view-only `init`, `step` produces exactly what it would have produced without it.
- **Structural (a full reset):** `algotypes`, `values`, `frozenShare`, `frozenKind`, `seed`, `width` and `height`. Compare normalised values (after defaults and clamping), so a missing key and its explicit default are the same. The renderer's Reset changes the seed, so Reset always resets. An `init` with nothing changed at all keeps the run (it is a live-only `init` with no live change); `destroy` forgets the previous `init`, so `init` after `destroy` is a full reset.
- The `activationsPerCell` and `view` descriptors carry `live: true`; no other descriptor sets it (the oracle asserts the flag). The kernel's local copy of `ParamDescriptor` declares the optional `live?: boolean` member. Each `info` text still says in plain words whether a change applies at once or restarts the run.
- The oracle tests both paths (c13): a view-only `init` mid-run keeps the cells, damage included, rewrites the display, and the run then matches an untouched twin; a rate change keeps the cells; a change to each structural parameter, or to the grid, gives exactly a fresh kernel's start.

### The brush

`applyImpulse(x, y, radius, strength)`: with `r = radius * clamp(strength, 0, 1)`, every active cell of the grid whose centre `(column + 0.5, row + 0.5)` lies within `r` of `(x, y)` (inclusive) becomes broken, of kind `frozenKind`. Broken cells stay as they are. `strength <= 0`, or a non-finite coordinate, does nothing. Amended 2026-11-30 (see Amendment): the rule holds for `|x|`, `|y|` and `r` of at most 1e9, where membership is `dx * dx + dy * dy <= r * r` as evaluated in double precision with `dx = column + 0.5 - x` and `dy = row + 0.5 - y`; a press with `|x|`, `|y|` or `r` above 1e9 breaks nothing. Coordinates are not clamped: the part of the disc that lies outside the grid is ignored, so a centre just off the edge breaks the cells of its disc that fall inside, and a centre farther than `r` from the grid breaks none. That is the interface's "clamped or ignored" read as "ignored" (`docs/INTERFACE.md`, `applyImpulse`), and the renderer only ever passes points over the image. The oracle asserts strength 0, a fractional strength, the inclusive edge, a centre half off the grid, one far off it and a non-finite one. It draws nothing from the generator. The renderer's brush radius is at least 4 cells (`impulseRadiusCells`), so one press breaks a disc of about 50 cells; the kernel honours the full radius, as the Ising kernel does.

### Where this departs from the paper, and why

1. **Scheduling:** threads under one lock become seeded uniform random picks per row, so a run is reproducible. Per-cell activation rates are equal, as with the paper's threads.
2. **Sortedness** uses `>=` (the paper's monotonicity error, `S = 1 - E / N`); the paper's printed Sortedness formula uses a strict `>`, which would cap a fully sorted row of repeated values below 1. Identical for distinct values; the authors' code also uses `>=`.
3. **Aggregation** counts adjacent pairs, as the paper's formula does (its prose says "neighbouring cells that were all the same Algotype"). The paper reports a start of 0.5 "in all cases"; under its own formula a random three-algotype row starts near 1/3, which is what this kernel reports.
4. **Delayed gratification** is averaged over episodes across rows; the paper does not say how it combines episodes, so its Figure 7 values are not directly comparable (measured values are close for bubble and insertion, above).
5. **Broken cells** are placed at exactly `round(share * width)` distinct columns; the authors' code draws positions with replacement.
6. **A selection cell facing a movable broken cell** treats it as any other occupant. The authors' code also advances the ideal after such a swap; the paper does not mention it.
7. **Insertion** resets its left region at a broken cell (the paper is silent; the authors' code does this).
8. **Not modelled:** the paper's traditional top-down baselines and its opposite-direction chimeras (Figure 9). Decided by the orchestrator, 2026-11-27, for the operator to revisit.

## Inputs (read these in your own context)

- `docs/INTERFACE.md` (the contract, v1.4.0, especially the metrics hook and the notes for kernel authors; decision 9 on live parameters is restated in "Live parameters" below)
- `src/sims/ising-model/kernel.ts` and `kernel.test.cjs` (a small kernel with a seeded generator, an `applyImpulse` and its tests)
- `src/sims/lenia/kernel.ts` lines 1 to 30 (the local copy of the interface every kernel declares)
- `src/sims/diffusion-limited-aggregation/kernel.ts` (`isComplete`)
- `src/sims/self-sorting-cells/kernel.contract.test.cjs` (the frozen oracle; read it, never edit it)
- `src/app/registry.ts` lines 43 to 75 (`pickKernelExport`, `assertSimKernel`)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

1. `src/sims/self-sorting-cells/kernel.ts`: `export class SelfSortingCellsKernel` and `export function selfTest(): boolean`, and no other function-valued export (`pickKernelExport` takes the first one, and the browser lists exports alphabetically). A local copy of the interface including `MetricDescriptor`, `metricSchema`, `readMetrics` and the optional `ParamDescriptor.live`; no import at all (one file, so the module-resolution difference between `tsconfig.json` and `tsconfig.test.json` never arises). `name` "Self-Sorting Cells", one channel labelled as the worker sees fit, `channelRanges` `[[0, 1]]`. Public read-only typed arrays `cellValues` (Int32Array), `cellAlgotypes` (Uint8Array) and `cellFrozen` (Uint8Array), row-major, `width * height` long and current after every `init`, `step` and `applyImpulse`: the oracle observes the cells through them. They are for tests and diagnostics; nothing in `src/app` may read them. Buffers are allocated in `init` only (amended 2026-11-30, see Amendment: this means no buffer sized to the grid outside `init`; shared zero-length placeholder views before `init` and after `destroy` are allowed); `step`, `readState`, `readMetrics`, `isComplete` and `applyImpulse` allocate nothing (no `new`, array or object literals, closures or spread). `destroy` releases the buffers.
2. The parameter schema, exactly in this order (`info` text is the worker's, one or two plain sentences, British English, no en or em dash, saying what changes and whether a change applies at once or restarts the run; `activationsPerCell` and `view` also carry `live: true`, per "Live parameters"):

   | key | label | type | default | range / options | group |
   |---|---|---|---|---|---|
   | `algotypes` | Algotypes | enum | `bubble` | `bubble`, `insertion`, `selection`, `bubble-insertion`, `bubble-selection`, `insertion-selection`, `all-three` | Cells |
   | `values` | Values | enum | `distinct` | `distinct`, `repeated` | Cells |
   | `frozenShare` | Broken cells | number | 0 | 0 to 0.5, step 0.01 | Damage |
   | `frozenKind` | Broken cells can move | enum | `movable` | `movable`, `immovable` | Damage |
   | `activationsPerCell` | Activations per frame | number | 0.25 | 0.05 to 4, step 0.05 | none |
   | `view` | View | enum | `value` | `value`, `algotype`, `frozen` | none |

   Labels are not frozen by the oracle; keys, types, defaults, ranges, options, groups and the `live` flags are. Unknown or out-of-range values fall back to the default or clamp. Defaults decided by the orchestrator, 2026-11-27, for the operator to revisit: a pure bubble sort, no damage, value view, and 0.25 activations per cell, so at 60 frames a second a 100-cell row sorts by bubble in about 8 s and by selection in about 13 s, while insertion, which can only move one cell at a time at the sorted boundary, takes about 3 minutes (card 174's presets raise the rate for it).
3. `metricSchema` and `readMetrics` as in "Measures"; `isComplete` as in "Completion"; `applyImpulse` as in "The brush"; `readState` as in "Display".
4. `src/sims/self-sorting-cells/kernel.test.cjs`: the worker's own tests, at least six, requiring `../../../.test-build/sims/self-sorting-cells/kernel.js`. Cover what the oracle does not: `selfTest`; `destroy`, then `init` again on the same instance; insertion restarting its left region after a broken cell (build the case with `applyImpulse` at radius 0.5 on a fixed seed); a selection cell's ideal moving right after a refusal; delayed gratification staying finite and 0 before any swap; and `readMetrics` writing nothing past index 4.

## Constraints

- No registration: `src/app/**` (including `registry.ts`, `about.ts`, `presets.ts`, `colormap.ts`, `simView.ts`, `renderModes.ts`, `qualityProfiles.ts`), `e2e/**`, `essays/**`, `public/**`, `docs/audits/2026-09-12-param-groups-before.json` and `tsconfig*.json` are untouched. The new sim is invisible until card 174.
- The kernel imports nothing; it does not import from `src/app/**`.
- Deterministic: same params and the same number of `step` calls give identical `readState()` and cell arrays, whatever `dt` is; `readMetrics` and `isComplete` never change a run; a live-only `init` never changes where the run goes next, apart from the new rate.
- British English; no en or em dash in any new file. Repo-relative paths only.
- Do not edit the frozen block in the oracle.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with 0 failed tests. Judged on the exit code and the failure count only, never on totals, which other cards change. Baseline note: on planning base `4a270fcf4` plus this card's oracle, 2026-11-28, it exited 0 with 539 tests, 443 pass, 0 fail, 96 skipped (the oracle's 13 skip without the flag).
2. Worker and verifier: `npm run build:test && SORTING_171=1 node --test src/sims/self-sorting-cells/kernel.contract.test.cjs` reports 13 pass, 0 fail, 0 skipped. Planning base, 2026-11-27: the file fails at load with "Cannot find module .test-build/sims/self-sorting-cells/kernel.js" (1 fail), the intended red. Skips are not passes.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/171-self-sorting-cells-kernel.md` exits 0. Planning base with this card committed, 2026-11-27: exit 0 (declared and actual digests match). This card only adds untracked files, so `--worktree` on its own would exit 2 ("no relevant changed files") even on a correct tree; `--verify-card` checks the named oracle's digest and then gates the worktree, treating that case as a pass.
4. Worker and verifier: `npm run build:test && node --test src/sims/self-sorting-cells/kernel.test.cjs` passes with at least six tests and covers the cases in deliverable 4. Planning base: the file does not exist.
5. Verifier, reading: one sentence of evidence each, with line numbers, that the code implements as written: the bubble coin and both sides; the insertion left region and its reset at a broken cell; the selection ideal (clamp, swap, refusal and `g + 1`, never reset, moves with the cell); both broken kinds and the allowed-swap rule; the scheduling (`A` and its carry across steps, one uniform pick over the whole row per activation, a fair coin for bubble); that all four per-cell attributes travel together on every swap; each metric's formula and that it is maintained per swap; the delayed-gratification episode rule; the live and structural parameters (what a live `init` keeps and what it rewrites); the `isComplete` definition; the brush rule; the display table; that `step`, `readState`, `readMetrics`, `isComplete` and `applyImpulse` allocate nothing; and that `destroy` releases the buffers. The oracle sees whole steps, not single swaps, so these are the verifier's to read; a step that hides an illegal swap inside a legal net change is a FAIL here.
6. Verifier: `perl -CSD -ne 'print "$ARGV:$.\n" if /[\x{2013}\x{2014}]/' src/sims/self-sorting-cells/kernel.ts src/sims/self-sorting-cells/kernel.test.cjs` prints nothing. Planning base: both files absent.
7. Verifier scope: the run worktree is uncommitted (workers make no commits), so judge it as it stands: `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list, apart from the `state` path the dispatch creates, only the two paths in Path claims (ignored build output such as `.test-build/` does not appear). Do not compare with `dev`, which may have moved. The oracle file is unchanged (`git diff --quiet HEAD -- src/sims/self-sorting-cells/kernel.contract.test.cjs` exits 0).
8. Worker, reported and not judged: steps to complete for bubble, insertion and selection at 100 by 8, one activation per cell, seeds 1 to 3; delayed gratification at completion for each algotype undamaged and with 3% movable and 3% immovable broken cells (100 by 16, seeds 1 to 3); the aggregation start and peak for each mix at 100 by 32, seed 1; and milliseconds per `step` at 115 by 72 with the defaults and with `insertion` at 4 activations per cell. These are numbers for card 174's presets, not pass or fail lines.

**Finish line (operator's fleet instruction, 30 November 2026).** Criterion 5 is judged by reading the code, diff or text for the items it names, one sentence each: the verifier builds no fixture and runs no input, viewport or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the worker's tests. Its brush rule is checked with the frozen oracle's cases and these inputs only: `init(10, 10, {}); applyImpulse(2.6875, 8, 7.8125, 1)`; on a 2 by 2 grid `applyImpulse(1e200, 1e200, 1.1e200, 1)`, `applyImpulse(-1e200, 0.5, 1e200, 1)`, `applyImpulse(-1e16, 0.5, 1e16, 1)`, `applyImpulse(-1e9, 0.5, 1e9, 1)` and `applyImpulse(1, 1, 1e9, 1)`. The allocation item is read as amended. These cases are the whole of criterion 5; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** src/sims/self-sorting-cells/kernel.contract.test.cjs
- **Oracle command:** `npm run build:test && SORTING_171=1 node --test src/sims/self-sorting-cells/kernel.contract.test.cjs` (all 13 skip without the flag; `SORTING_171_KERNEL=<path>` points it at another build, which is how the references were run)
- **Assertions digest:** sha256:b2c08a472b3be7e151457884a397e5e409bfffb7b7e9ea71dc25da13e41016dd
- **Re-pinned:** 2026-12-31, for `docs/stages/238-sorting-brush-size.md`, on the operator's words of that day quoted there. The digest before was sha256:c67b87853d744ff803ca619aace38fea206c817bb070b8ca110df09a5da19070. One row was added to `SCHEMA` after `frozenKind` for the new `brushSize` parameter (`["brushSize", "number", 17, 4, 60, 1, _, "Damage"]`); c1's live-flag check names `brushSize` as a third live key beside `view` and `activationsPerCell`; nothing else moved, and the 13 cases are the same. This test is red until card 238 lands.
- **Re-pinned:** 2026-12-07, for `docs/stages/205-self-sorting-cell-size.md`, with the operator's approval of that day. The digest this card landed with was sha256:620e88c7a642fae62d9149085a13b0f6031b57bd0fdb10009b880e8f823e9b6e. One row was added to `SCHEMA` for the new `cellSize` parameter (`["cellSize", "number", 3, 1, 16, 1, _, "Cells"]`, after `values`); nothing else moved, and the 13 cases are the same.
- **Oracle proof:** on `4a270fcf4` with the flag the file fails at load, `Cannot find module` for the kernel the card creates; without it 13 of 13 skip (re-run 2026-11-28 after the cold read and decision 9). Positive side: two throwaway references written from this card (outside the repo; the second with a mulberry32 generator, values drawn after algotypes and the bubble coin reversed) each passed 13 of 13, and the first also passed compiled as `kernel.ts` through `npm run build:test` with no path override. Bounds come from those runs with margin: bubble 300 steps (worst 140), insertion 5000 (worst 3012), selection 500 (worst 228), repeated bubble-selection 500 (worst 194), immovable all-three 3000 (worst 736), chimeric 1000 (worst 203); aggregation rise at least 0.06 (worst 0.093; the negative control rose at most 0.034); end aggregation within 0.05 of the start (worst 0.023); start sortedness 0.45 to 0.55 (0.495 to 0.518); delayed gratification at completion above 0.15 (worst 0.364 undamaged, 0.696 with immovable damage); swaps per row at completion equal to the mean starting inversions for bubble and insertion (exact on both references, as the rules imply: every adjacent swap removes exactly one inversion). Mutants: a reference whose movable broken cells initiate moves fails c8; one whose `readMetrics` draws from the generator fails c10; one reporting delayed gratification as a constant 0 fails c6 and c7; one ignoring `strength` fails c9; one that resets on every `init` (no live path) fails c13, and so does one that keeps state across a grid change. One without the `live` flags fails c1. Removing the selection clamp is not caught, because the clamp never fires in practice.

## Out of scope

Registration and presentation (catalogue entry, param-groups snapshot, About text, presets, colour defaults, views in the View section, `ALL_SLUGS`, essay, thumbnail: card 174); the metrics chart and `src/app/types.ts` (card 170); `docs/INTERFACE.md`; every other sim's kernel, defaults, presets and thumbnails; the frozen opening-defaults and sandpile files (`src/app/openingDefaults.base.json`, `src/app/openingDefaults.contract.test.cjs`, `e2e/sandpile-definition.contract.spec.ts`, `src/app/sandpileOpening.contract.test.cjs`, `src/app/sandpilePalettes.contract.test.cjs` and their `.base*.json` fixtures); a GPU engine; traditional top-down sorting baselines; opposite-direction chimeras; publishing of any kind (`publish:site`, deploys, pushes to a public remote) and anything in promo-flow.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** 5.6M per attempt. One attempt is estimated at 3.6M worker and 2.0M verifier tokens including cached reads, using the 30 November run estimate.

## Dispatch envelope

Write `state/envelopes/171-self-sorting-cells-kernel.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes` and `worker_identity`. Return the exact commands and exits, the test counts for criteria 1, 2 and 4, and the criterion 8 measurements. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Workers make no commits. Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Family-specific notes

Neither role needs a browser or the network; everything runs in Node. Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/<stage-id>/`); that is expected, is not a change to the tree, and both seats may do it.

## Recovery log

- **Attempt 1:** dispatched 2026-11-30T01:06:54Z on base `5b0591319`. Worker pass, verifier FAIL on criterion 5 only (GPT-6.2 Sol): `applyImpulse(1e200, 1e200, 1.1e200, 1)` on a 2 by 2 grid broke all four cells. Preserved at `bf6ef8e3f` on `wip/171-self-sorting-cells-kernel-attempt-1`. Diagnosis: implementation defect; the squared distances overflow to Infinity, so the rejection never fires. Repair: orchestrator child commit `a9706ea11` on `repair/171-self-sorting-cells-kernel-attempt-2` (compare `Math.hypot` with the radius; one regression test), run-level limit of three attempts in force. Next: attempt 2, verifier reassessment of `a9706ea11`.
- **Attempt 2:** orchestrator repair `a9706ea11`, reassessed 2026-11-30T01:24:41Z. Verifier FAIL on criterion 5 (GPT-6.2 Sol), two points: the `Math.hypot` comparison rounds an exact inclusive edge outward (`applyImpulse(2.6875, 8, 7.8125, 1)` on 10 by 10 leaves cell (0.5, 0.5) active), a regression the repair introduced; and zero-length placeholder arrays are created at construction and in `destroy`, against "Buffers are allocated in `init` only". Verdict kept at `state/uat/171-self-sorting-cells-kernel/verdict-attempt-2-FAIL.json`. Next: attempt 3.
- **Attempt 3:** operator instruction, 2026-11-30: "Fix manually up yo 8 attempts and verify." (allowance raised from the run's 3 to 8 on that instruction). Orchestrator repair `2088fc1a7`, child of `a9706ea11`: squares decide the edge and `Math.hypot` only when a square overflows; one shared zero-length view per type before `init` and after `destroy`; two regression tests. Awaiting independent verification.
- **Attempt 3, dispatch route:** `reassess` refused a second verifier-only pass ("resolve the prior integration first"), so the repair goes through a worker dispatch under the re-brief below, then a fresh verifier. The operator approved clearing the failure-cap halt and a cap of 8 on 2026-11-30.

- **Attempt 3, outcome:** worker restored `2088fc1a7` unchanged (preserved as `c39b346d2` on `wip/171-self-sorting-cells-kernel-attempt-2`); verifier FAIL on criterion 5 (GPT-6.2 Sol), two new points: `applyImpulse(-1e200, 0.5, 1e200, 1)` and the same with 1e16 break two cells of a 2 by 2 grid, because `0.5 + 1e16` rounds to `1e16`; and the four shared zero-length arrays at module scope are allocations outside `init`. Artefacts at `state/uat/171-self-sorting-cells-kernel/attempt-3/`. Diagnosis: the criterion's meaning, settled by the Amendment. Next: attempt 4.
- **Attempt 4:** orchestrator repair `45393c0eb`, child of `2088fc1a7`: a press with `|x|`, `|y|` or `r` above 1e9 returns at once; the squared comparison decides everything else and the hypot branch is removed; tests for the bound on both sides. Worker tests 12 of 12, frozen oracle 13 of 13 with 0 skipped, `npm run verify` exit 0. Dispatched through the re-brief below.

## Amendment (2026-11-30, operator-approved)

Three verifiers read criterion 5's brush and allocation rules three ways. Asked how exact the brush must be, the operator chose "Bound the rule (Recommended)"; asked which reading of "Buffers are allocated in `init` only" the card should state, the operator chose "Allow empty arrays (Recommended)". The model section and deliverable 1 carry both amendments in place. Neither changes the frozen oracle, whose brush cases all lie far inside the bound (largest radius 100).

## Recovery re-brief (attempt 4)

The implementation exists; do not rewrite it. Every deliverable of this card, with both repairs, is committed at `45393c0eb81c65609e3bfdda30394a645191b42b` on the local branch `repair/171-self-sorting-cells-kernel-attempt-2`.

1. Restore the two files from the pinned repair and verify the contents from the worktree root.

   ```sh
   repair_commit=45393c0eb81c65609e3bfdda30394a645191b42b
   for file in src/sims/self-sorting-cells/kernel.ts src/sims/self-sorting-cells/kernel.test.cjs; do
     git show "$repair_commit:$file" > "$file" || exit 1
     test "$(git hash-object "$file")" = "$(git rev-parse "$repair_commit:$file")" || exit 1
   done
   ```

   Both files should show as untracked additions. The frozen oracle is already in the worktree.
2. Read the Amendment and the Recovery log above and confirm in your own run: `init(10, 10, {}); applyImpulse(2.6875, 8, 7.8125, 1)` breaks cell 0; `init(2, 2, {})` then each of `applyImpulse(1e200, 1e200, 1.1e200, 1)`, `applyImpulse(-1e200, 0.5, 1e200, 1)` and `applyImpulse(-1e16, 0.5, 1e16, 1)` breaks none; `applyImpulse(-1e9, 0.5, 1e9, 1)` on 2 by 2 breaks none and `applyImpulse(1, 1, 1e9, 1)` breaks all four.
3. Run acceptance criteria 1 to 4 and 6 once each and report the commands and exits in the envelope. Change the implementation only if one of them fails or you find the brush rule or the allocation rule as amended (no grid-sized buffer outside `init`; `step`, `readState`, `readMetrics`, `isComplete` and `applyImpulse` allocate nothing) still broken, and say exactly what you changed.

Scope and the frozen oracle are unchanged; the brush rule and the allocation rule read as amended.
