# Hybrid drop: stop carrying the points the sheets hide (card 215)

Logistic-Mandelbrot hybrid geometry mode (`geometryMode: "hybrid"`, opt-in)
draws the periodic sheets as a surface mesh and keeps points for the rest.
Cards 210 to 212 landed its light, edge and cull on 2026-12-19 and 20, and the
operator's desktop look was: "oh wow that sa lot better! I like it. Did we get
more points in and could we do more leaf bulbs in a surface?" A throwaway spike
the same day (branch `spike/hybrid-next`, never to be merged) measured where
the points go and tried two things with them. This card lands the one part of
it that leaves the picture alone to the eye; "What changes in the picture"
below gives what it does change, as measured.

## What the spike measured

At the desktop opening (1440 by 900 CSS, device pixel ratio 2, 768 grid),
landed hybrid has 2,180,886 slots of 8 rows:

| | Landed hybrid | With the drop |
|---|---|---|
| Slots | 2,180,886 | 1,500,883 |
| Points submitted, main block (every frame) | 8,362,824 | 6,221,728 |
| Points submitted, raised detail block (near the camera only) | 9,084,264 | 5,785,336 |
| Points submitted, total | 17,447,088 | 12,007,064 |
| Points with weight above zero | 11,527,863 | 11,527,863 |
| Triangles | 754,734 | 754,734 |
| Point buffer bytes (8 floats a point) | 558,306,816 | 384,226,048 |

Card 212's cull multiplies a point's weight by one minus the coverage of the
sheet of its own period. A slot whose every row is covered at 0.999 or more is
"replaceable": the build re-uses 46,921 of them for band and cloud samples and
leaves 680,230 idle. Of those, 680,003 have every row hidden or at weight
exactly 0; the other 227 keep a row with a small positive weight (cover between
0.999 and 1). A zero weight is zero energy in every draw mode, so the 680,003
draw nothing, ever. They hold 5.44M of the 17.4M submitted points.

## The drop

Spike commit `8b23bb4f1` (flag `?hybridSpend=drop`; the diff is
`assets/2026-12-20-hybrid-drop/spike-drop-8b23bb4f1.diff`) builds a new cloud
without those slots after the cull and the re-use. Kept slots keep their
order, so each tier stays one contiguous range; the raised tier's base slot
count is recounted in kept slots (1,045,353 becomes 777,716) and
`rowsBySampleIndex` is recomputed. `applyLiveCloud` is handed the smaller
cloud; the upload, `u_cellCount` and the separately stored detail block need
no change.

The spike copies every attribute into new arrays. The same result can be had
in place, with no second copy: the layout is sample-major, a kept slot never
moves to a higher index, and the kept count is never above the old slot
count, so a forward copy within each array is safe. The card accepts either.

Tablet tier (1366 by 1024 CSS, device pixel ratio 2, touch, 512 grid), from
the reference build: 317,210 slots become 227,612 (89,598 of 89,670 idle
slots go, 72 keep a lit row), points submitted 2,537,680 become 1,820,896,
point buffers 81,205,760 bytes become 58,268,672, points with weight above
zero stay at 1,609,430 and triangles at 521,846.

Frame time on a busy host, flag off then on, two alternating pairs: opening
14.5 then 14.1 ms and 14.1 then 13.4 ms; cusp at 6x 11.6 then 11.0 ms. About
5% faster. The idle points were already rejected early in the vertex shader,
which is why the gain is much smaller than the 31% fall in points submitted.
The card freezes the counters, not the frame time.

## The one visible side effect

In hybrid mode the point shader culls a chaotic (period 0) point when
`hash(slot index) > draw density * weight`, so a weight below 1 is meant to be
a keep probability for the whole slot. The refinement tiers of chaotic points
carry weights of 0.15, 0.06 and 0.05. Compaction renumbers the slots, so a
different subset of that faint dust is lit.

The spike took the two subsets to be statistically equal. The reference
measurement on 2026-12-20 (headless Chromium on Metal, this Mac) shows they
are not. The hash is `fract(sin(slot * 12.9898) * 43758.5453)`, and the GPU's
`sin` loses precision as the slot index grows: read back from the GPU, above
about 262,144 it returns only a handful of values, so a faint slot is kept far
more often than its weight says. Landed hybrid therefore over-draws its faint
dust at the desktop tier (2.18M slots), and compaction, which moves the
surviving slots to lower indices where the hash is fairer, lights fewer
grains. Kept energy of the fractional chaotic points, compacted over original,
by the GPU's own hash: desktop main block 0.79, desktop detail block 0.89,
tablet main 0.98, tablet detail 0.92. An ideal float32 hash gives 0.96 to 1.04.

On screen, reference build over landed hybrid at device scale:

| Tier | Pose | Mean luma | Lowest 6 by 6 tile | Pixels within 16 levels | Lone bright pixels |
|---|---|---|---|---|---|
| Desktop | opening | 0.9929 | 0.935 | 0.9978 | 1.013 |
| Desktop | cusp 6x | 0.9937 | 0.971 | 0.9943 | 1.009 |
| Desktop | cusp 11x | 0.9960 | 0.973 | 0.9950 | 1.005 |
| Desktop | fork 14x | 0.9964 | 0.927 | 0.9906 | 1.007 |
| Desktop | bulb 6x | 0.9934 | 0.932 | 0.9949 | 0.996 |
| Tablet | opening | 1.0000 | 0.999 | 0.9999 | 1.000 |
| Tablet | cusp 6x | 1.0000 | 0.998 | 0.9983 | 1.000 |

So the loss runs one way, is small, confined to the faintest dust and absent at
the tablet tier; in 2x crops the picture reads the same. The card states it as
a tolerance and measures it against fingerprints of the landed
hybrid frames. Keeping the old numbering would cost one more attribute per
point (about 48 MB of the 174 MB saved) and a change to the shared point
shader; fixing the hash would change landed hybrid's look. Neither is part of
this card.

## Images

Canvas screenshots at 1440 by 900 CSS, device pixel ratio 2, desktop tier,
poses as in `docs/plans/2026-12-18-hybrid-levers.md`. All under
`docs/plans/assets/2026-12-20-hybrid-drop/`.

| Image | What it shows |
|---|---|
| `opening-base.jpg`, `opening-drop.jpg` | The opening, landed hybrid and with the drop. |
| `cusp6x-base.jpg`, `cusp6x-drop.jpg` | The cusp end at 6x, landed hybrid and with the drop. |
| `cusp6x-rim-base-x2.jpg`, `cusp6x-rim-drop-x2.jpg` | A rim crop of the cusp frame enlarged 2x: the same sheets and outlines, the dust reading the same to the eye, different grains. |

## Not part of this card

- Re-spending the freed slots as extra samples. The spike's test at weight
  0.03 showed only faint grain, and was partly blind because of the
  keep-probability line above; that question is being worked separately.
- The 30,392 re-used slots that an old fade ramp leaves at weight 0.
- Sheets for the period 9 and above leaf bulbs.
- Any default: hybrid stays opt-in.
