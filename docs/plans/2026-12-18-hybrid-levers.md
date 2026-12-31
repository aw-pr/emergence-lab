# Hybrid levers: light, edge, cull (cards 210 to 212)

Logistic-Mandelbrot hybrid geometry mode (`geometryMode: "hybrid"`) draws the
periodic sheets as a surface mesh and keeps points for the rest. On 2026-12-18
it was worse than the default cloud at every pose: sawtooth seams on small
folded sheets, a grey film instead of a glow, and most of the teardrop fringe
missing. A throwaway spike (branch `spike/hybrid-edge-levers`, commits
`45c05ee76` light, `6b167d5a4` cull, `56fcff72c` edge, `35dbe6c88` counters)
built three levers behind query flags. The operator looked at the contact
sheet and said of the combined result: "oh the combined looks good ill take
yor recomendation looks promising". His original ask that day was to improve
"the hybrid approach that could free up points for more detail if we can sort
the jagged edge problem out", and he confirmed that the dark sawtooth seams at
the cusp end of the period-1 sheet at about 6x and 11x are the jagged edge he
means.

The recommendation he took: land the levers as three serial cards, each
followed by his look, with hybrid staying opt-in and cloud unchanged.

| Card | Lever | Spike flag it ports |
|---|---|---|
| 210 hybrid light | sheets glow like the limit of a dense cloud | `?hybridLight=continuum` |
| 211 hybrid edge | phase-ordered branches, dilated mesh, true-boundary cut | `?hybridEdge=mu` |
| 212 hybrid cull | the teardrop fringe returns | `?hybridCull=coverage` |

The spike branch is a reference to read and port from, never to merge. Its
files: `src/app/hybridLevers.ts` (flags, tuning hook), `src/app/hybridEdge.ts`
(cycle continuation, edge fields), `src/app/orbit3d.ts`, `src/app/orbitSurface.ts`.
Read it with `git show spike/hybrid-edge-levers:<path>` or
`git diff dbaa46baa spike/hybrid-edge-levers -- <path>`.

## Poses

All evidence frames are canvas screenshots at a 1440 by 900 CSS viewport,
device pixel ratio 2 (2880 by 1800 device pixels), desktop tier, with the
stored values `autoRotate: false, continuousSpin: false, cascadeReveal: false,
cycleSpeed: 0, realAxisSweep: false` and the chosen `geometryMode`. Each pose
starts from a double-click at CSS (700, 450) (camera reset), waits for the
camera to settle, then dispatches N wheel events with `deltaY: -100` at the
CSS anchor, and settles again.

| Pose id | Name in evidence | Anchor (CSS px) | Notches | Zoom |
|---|---|---|---|---|
| `opening` | `a_opening-s0` | none | 0 | 1x |
| `cusp6x` | `e_cusp_end-s12` | (540, 455) | 12 | about 6x |
| `cusp11x` | `e_cusp_end-s16` | (540, 455) | 16 | about 11x |
| `fork14x` | `b_p1p2_fork-s20` | (759, 512) | 20 | 14.6x, the camera clamp |
| `bulb6x` | `d2_bulb_high-s12` | (839, 357) | 12 | about 6x |

Frames at these poses are deterministic on the planning Mac (Chromium Metal,
`--use-angle=metal --enable-gpu`): two loads give byte-identical screenshots.

## Rectangles (device pixels, x, y, w, h)

| Use | Pose | Rectangle |
|---|---|---|
| zigzag seams, edge roughness | cusp6x | 650, 600, 700, 360 |
| 11x view, edge roughness | cusp11x | 200, 300, 1200, 800 |
| period-1 fold outline at 11x | cusp11x | 550, 550, 500, 400 |
| upper outline, edge roughness | fork14x | 1050, 450, 500, 400 |
| rim zigzag, edge roughness | bulb6x | 820, 1000, 300, 300 |
| left end (teardrop fringe) | opening | 960, 760, 400, 300 |
| left teardrop tails (fringe) | fork14x | 40, 950, 600, 300 |
| light patch p1 (period 1) | opening | 1280, 960, 192, 128 |
| light patch p2 (period 2) | opening | 1536, 768, 128, 128 |
| light patch p1 | cusp6x | 1856, 960, 320, 128 |
| light patch p1 | cusp11x | 2560, 1088, 192, 64 |
| light patch p1 | fork14x | 1728, 1344, 128, 64 |
| light patch p2 | fork14x | 2048, 1472, 192, 64 |

## Reference images

In `docs/plans/assets/2026-12-18-hybrid-levers/`. "light" is the spike with
only the light lever on, "light-edge" adds the `mu` edge, "combined" is all
three levers (the arm the operator approved). Crops are original pixels;
`*-half-*` are whole frames halved.

- Cusp end 6x, zigzag-seams rectangle: `cusp6x-seams-{cloud,hybrid-today,light,edge-alone,cull-alone,light-edge,combined}.jpg`, flat diagnostic `cusp6x-seams-{hybrid-today,light-edge}-flat.jpg`.
- Cusp end 11x, 11x view rectangle: `cusp11x-{cloud,hybrid-today,light,light-edge,combined}.jpg`.
- Period-1 fold outline at 11x: `cusp11x-fold-{hybrid-today,combined-sampled-mask-edge,combined}.jpg`. The sampled-mask cut (spike `sdf`) leaves a stepped outline along the top of the fold; the true-boundary cut (`mu`) is smooth. The short comb at the cusp tip (left of the fold) remains in both.
- Opening: `opening-half-{cloud,hybrid-today,light,combined}.jpg`, left end `opening-left-end-{cloud,hybrid-today,light-edge,combined}.jpg`.
- Fork at 14.6x: `fork14x-half-{cloud,hybrid-today,light,combined}.jpg`. The wide pale band across the sheet in light and combined is where cloud has a thin faint real-axis line.
- Bulb 6x: `bulb6x-half-{cloud,hybrid-today,light}.jpg`.

## Spike findings the cards carry

- Sawtooth: the mesh numbered a cycle's branches by sorted height; where two branches cross the order swaps and each branch gets a crease one 768-grid cell wide. Numbering by cycle phase (continuation from neighbouring cells) removed the teeth; cutting the outline alone did not.
- Edge: mesh widened 2 cells past the data edge, cut per fragment by a signed-distance field with a 2.5 px feather, seams where a period meets its multiple. The `mu` variant cuts at the true component boundary and smooths the fold outline at 11x. A short comb remains at the cusp tip and on one seam at 11x in every variant. Outline height refinement, which the `mu` variant turns on as well as `refine`, leaves 81 quads over a 0.5 px height budget.
- Light: additive, two-sided, palette per fragment; within about 3% of cloud on period-1 and period-2 patches at the opening (6% on the patches above). The strict area law goes nearly black at 11x; the spike dims with its square root (exponent 0.5, a taste choice), which is brighter than cloud when zoomed (about 1.6x to 2.3x on the patches above). The real-axis slice glow becomes a wide pale band at the fork and bulb poses.
- Cull: today hybrid removes 13.8M of 17.4M points, only about 5.3M of them under a drawn sheet. The spike culls a point only in proportion to the sheet drawn over it, decided at build time in c only. Kept fringe points show as rows of the cloud lattice on some rims at 11x. The combined arm draws 12.4M points.
- Quiet frame times, median ms: tablet viewport (1366 by 1024, DPR 2, touch) cloud 3.0 to 3.5, hybrid today 3.2 to 3.4, combined 3.8 to 5.0; desktop hybrid today 7.3 to 8.4, combined 8.9 to 13.6.

## Operator look (every card)

For the run of 2026-12-19 the operator delegated the look between cards to the orchestrator ("can you just run with it and use your judgement") and looks once himself at hand-back; each card records this. What follows is the standing arrangement.

After each card lands, before the next is queued, the operator looks at a live
page with the camera moving, in a look worktree with `public/baked` linked (the
machine-local bakes stay selectable as on the operator's own checkout; the
default opening builds its 17.4M-point cloud live either way). The look and its
verdict are recorded in `HANDOFF.md`. A card whose numbers pass while its look
pack shows the defect it targets is a FAIL.

## Existing pins

Run on 2026-12-18 against the base `dbaa46baa` and the all-levers reference
(the spike with light, `mu` edge and coverage cull on by default).

| Pin | Kind | Base | All levers |
|---|---|---|---|
| `INSIDE_OUT_CYCLING=1 npx playwright test e2e/inside-out-cycling.contract.spec.ts` (card 98) | frozen | 4 passed | 4 passed |
| `npm test` (includes `src/sims/logistic-mandelbrot/kernel.test.cjs`; no `orbitSurface*` node test exists) | gate | pass | 523 passed, 0 failed |
| `e2e/boundary-budget.spec.ts` "the hybrid cloud follows the same point and draw caps" | historical, served baseline | passed | passed |
| `e2e/packed-cells.spec.ts:388` "frame mean luminance matches the served baseline in cloud and hybrid geometry" | historical, served baseline | passed | **fails**: hybrid Inside-out mean luminance 30% above the baseline (bound 5%) |
| `e2e/refine-levels.spec.ts:381` "the shipped build is identical to the served baseline in cloud and hybrid" | historical, served baseline | fails before the levers: expects sampler `gpu-sampled`, reads `cpu-sampled` (pre-existing, unrelated) | **fails**: same 30% (bound 1%) |
| `e2e/inside-out-cycling.spec.ts`, the six hybrid and sheet cases (spread 292 and 373, phase 406, direction 795, hierarchy 1218 and its real-axis-hybrid evidence) | historical | 6 passed | 6 passed |
| `e2e/tail-default.spec.ts` | historical | does not open hybrid | not run |

The two failing historical cases assert that hybrid's frame brightness equals
an unchanged served baseline; the light lever changes it on purpose. They are
not frozen contracts and not in `npm run verify`; no card re-pins them
without the operator's yes. The historical suites ran with the current tree on
localhost:5173 and the base on localhost:5174 (`--grep hybrid`).
