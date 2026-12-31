# Motion evidence audit, 13 December 2026

**A. Boids shows a defect in frame pacing on tablet emulation.** The plain GPU run had a 16.7 ms median but a 698.7 ms animation-frame gap (`state/uat/209-motion-evidence-audit/readings.json`, A2-tablet). **B. The self-sorting cells simulation moves as its cards promised.** Blue gathers on the left and yellow on the right, then a new field starts sorting in `state/uat/209-motion-evidence-audit/clips/self-sorting-cells.mp4`. **C. The fractal zoom moves as its cards promised.** The centred dive keeps cycling, a drag steers it and the stop holds, as recorded in `state/uat/209-motion-evidence-audit/readings.json`, C2 to C4, and `state/uat/209-motion-evidence-audit/look/C2-mandelbrot-stopped-1s.png`.

Tested revision `7f12545b3`. Frame and clip names below are relative to [the evidence directory](../../state/uat/209-motion-evidence-audit/). [The readings](../../state/uat/209-motion-evidence-audit/readings.json) include each fresh context's configuration, browser timestamps, raw intervals, exclusions and panel text. D used a 1440 by 900 desktop viewport, T used 1366 by 950 with touch, mobile emulation, a 1366 by 1024 screen and device pixel ratio 2, and F used 1280 by 800. D and F used device pixel ratio 1 and a screen larger than the viewport to keep the lab bar visible.

Pacing uses in-page animation-frame callbacks after warm-up. Tables give retained interval counts, the median, the nearest-rank 95th percentile and the maximum. An interval overlapping any screenshot bracket is excluded. The fps column transcribes the panel in time order at two-second targets, with the shared unit in the heading. The panel averages reciprocal frame durations in `src/app/renderer.ts`, `recordFps`. For a PNG, elapsed time is the midpoint of page reads before and after capture. Both ends have wall-clock timestamps and contemporaneous view or iteration readings. Filenames identify targets or burst order. The browser can render several updates during a single capture.

## A. Boids on the tablet tier

**A1. Opening configuration.** The A1 readings show `gpu-boids` and Ultra on both profiles, with 21,000 boids on T and 28,000 on D, matching card 197.

**A2. Plain page, no input.** The A2 readings show T taking twice D's median interval, with occasional long gaps on both while the iteration counters continued to advance. The cause of the longest callback gap is unresolved.

*A2, plain page for 20 s | headless Chromium, ANGLE Metal, this Mac*

| Profile | Intervals | Excluded | Median ms | p95 ms | Max ms | Panel readings (fps) |
|---|---:|---:|---:|---:|---:|---|
| T | 835 | 0 | 16.7 | 36.4 | 698.7 | 58, 66, 45, 66, 43, 68, 67, 62, 68, 66 |
| D | 2,034 | 0 | 8.3 | 16.6 | 175.8 | 123, 122, 107, 114, 121, 120, 113, 112, 97, 76 |

**A3. Tablet burst.** Across `look/A3-tablet-f01.png` to `look/A3-tablet-f12.png` the flock spreads out from the central curl. The outline advances coherently early in the burst, but individual motion becomes difficult to follow. The bright ring breaks into a more granular field from f02 to f03 (628.75 ms between midpoints), and the streaks brighten again from f11 to f12 (903.15 ms). The widest separation was f08 to f09 at 905.15 ms, with 11 callbacks between those midpoints. The trace records a genuine 875.1 ms callback stall overlapping the f08 capture. The PNGs do not resolve how the flock moved within that gap. The first midpoint was 8.369 s after navigation. For later samples, the end of the preceding bracket is the earliest possible next start. [Wall times, capture skew and adjacent pairs](../../state/uat/209-motion-evidence-audit/readings.json) are in `summary.burst` and `summary.sampling.A3-tablet`.

**A4. Touch input.** After one tap and a 300 CSS px drag, the A4 reading still identified `gpu-boids` and its 10 s post-drag median matched the no-input T median.

*A4, immediately after release | headless Chromium, ANGLE Metal, this Mac*

| Profile | Intervals | Excluded | Median ms | p95 ms | Max ms | Panel readings (fps) |
|---|---:|---:|---:|---:|---:|---|
| T | 524 | 0 | 16.7 | 33.3 | 192.4 | 63, 67, 66, 67, 70 |

**A5. Stills.** In the tablet and desktop `look/A5-*-02s.png` frames, five close flocks are individually visible. The 08s frames show them sweeping into a ring and the 20s frames show the field spreading beyond the canvas edges. The 600 by 600 device-pixel centre crops show short marks following curved paths on both profiles, without an axis-aligned lattice. The tablet crop covers less of the scene and its bright marks are more widely spaced. The desktop crop resolves a denser set of dashes. [Tablet crop](../../state/uat/209-motion-evidence-audit/look/A5-tablet-08s-crop.png) and [desktop crop](../../state/uat/209-motion-evidence-audit/look/A5-desktop-08s-crop.png).

## B. Self-sorting cells

**B1. Opening speed and iteration rate.** Both B1 panels read speed 5 and Cell size 3, with grids of 480 by 285 on D and 455 by 302 on T. `speedProfileFor` in `src/app/savedPresets.ts` sets the opening to 5. On this grid path, `Renderer.tick` in `src/app/renderer.ts` adds that value to the accumulator, takes the integer part and calls `kernel.step(dt)` five times before drawing. On D the panel advanced 4,240 iterations in 10.015 s, or 423.36 iterations/s. It reset once between `iter 45` and `iter 1,175`, so the rate sums its positive advances across the reset.

**B2. Sorting in motion.** In `look/B2-default-f0.png`, `f120` and `f239` of the same series, a speckled field becomes a left-to-right blue, green and yellow gradient, then shows a speckled centre again. The [default clip](../../state/uat/209-motion-evidence-audit/clips/self-sorting-cells.mp4) shows the gradient finishing, holding and restarting. The [insertion clip](../../state/uat/209-motion-evidence-audit/clips/self-sorting-cells__insertion-sort.mp4) shows a different signature. The ordered stretch grows from the left within each row, with an irregular boundary and a mottled right end still visible in `look/B2-insertion-f119.png` compared with `look/B2-insertion-f0.png`. Both read as sorting at the opening speed. The two manifests record 240 and 120 frames respectively, both at 720 by 450 and 20 fps. `scripts/capture-sim.mjs` advances a synthetic clock at 60 ticks per simulated second. Real frame delivery is measured in B3 and B4.

**B3. Desktop opening.** At speed 5 the B3 reading had an 8.4 ms median and a 24.5 ms p95, with a 108.5 ms maximum.

*B3, desktop opening for 20 s | headless Chromium, ANGLE Metal, this Mac*

| Profile | Intervals | Excluded | Median ms | p95 ms | Max ms | Panel readings (fps) |
|---|---:|---:|---:|---:|---:|---|
| D | 1,825 | 0 | 8.4 | 24.5 | 108.5 | 116, 93, 92, 121, 92, 116, 121, 109, 94, 119 |

**B4. Tablet emulation only.** The frames `look/B4-tablet-02s.png`, `look/B4-tablet-08s.png` and `look/B4-tablet-20s.png` all show colour collecting at the ends of rows around a speckled middle. The panel read 600, 1,000 and 795 iterations just before those captures, so the last image belongs to a later sorting pass. The retained pacing readings had an 8.3 ms median and a 389.3 ms maximum, with 27 intervals excluded for capture.

*B4, tablet opening for 20 s | headless Chromium, ANGLE Metal, this Mac*

| Profile | Intervals | Excluded | Median ms | p95 ms | Max ms | Panel readings (fps) |
|---|---:|---:|---:|---:|---:|---|
| T | 1,999 | 27 | 8.3 | 16.6 | 389.3 | 121, 124, 80, 121, 120, 81, 65, 119, 122, 122 |

**B5. Desktop stills.** The `look/B5-desktop-02s.png` field has begun ordering at the ends, and its centre crop resolves hard-edged, square cells consistent with the 3-point setting. By `look/B5-desktop-20s.png` the rows form a blue-to-yellow gradient. The later crop has little cell-to-cell contrast, so the early crop is the better check for smoothing. [Early crop](../../state/uat/209-motion-evidence-audit/look/B5-desktop-02s-crop.png) and [late crop](../../state/uat/209-motion-evidence-audit/look/B5-desktop-20s-crop.png).

## C. The fractal zoom

**C1. Opening configuration.** The fresh Mandelbrot view reported `gpu-fragment`, Lit, centre `(-0.5, 0)` and zoom 1. The paused Lit and Flat comparison follows the motion cases below.

**C2. Keep zooming.** In `look/C2-mandelbrot-0000ms.png` through `look/C2-mandelbrot-8000ms.png` the two dark lobes expand outwards, the coloured channel between them opens up and small spirals on its right become distinct. The animation-frame trace retained `gpu-fragment` throughout and had no backwards zoom at the fixed centre `(-0.745, 0.113)`. The measured rate was 0.9999 doublings/s, calculated as `log2(last zoom / first zoom)` divided by the time between those same animation-frame samples. Card 201's target is one. There were 41 to 61 sampled callbacks between image midpoints, and the largest measured callback gap was 87.9 ms. The PNG midpoints fell 14.5 to 51.5 ms after their half-second targets. The animation-frame trace resolves motion between them.

After the second press the button read unpressed. The view held exactly at zoom `255.43280310582614` and the same centre on the read 1,004.2 ms later. The final spiral is in the same position in the [end frame](../../state/uat/209-motion-evidence-audit/look/C2-mandelbrot-8000ms.png) and [one-second frame](../../state/uat/209-motion-evidence-audit/look/C2-mandelbrot-stopped-1s.png), while its surroundings change colour.

To follow cycling during the move, the driver projected the same point `(-0.755, 0.133)` in the exterior channel through the views bracketing each capture. In the 2000ms, 3000ms and 4000ms PNGs it moves from canvas pixel `(629, 357)` to `(619, 337)` to `(599, 296)`. Its hue shifts from 294° through 2° to 53°, matching the visible change from violet through red to yellow. The pixel positions use the midpoint of the two projections. `C2.feature` records both bounds and the sampled RGB, and ends the track when the point leaves the canvas.

*C2, shallow dive for 8 s | headless Chromium, ANGLE Metal, this Mac*

| Profile | Intervals | Excluded | Median ms | p95 ms | Max ms | Panel readings (fps) |
|---|---:|---:|---:|---:|---:|---|
| F | 852 | 89 | 8.3 | 10.0 | 87.9 | 121, 121, 122, 121 |

**C3. Wheel glide.** In the six `look/C3-mandelbrot-*ms.png` frames, the silhouette expands and moves to the left of the pointer, the exterior fills the edges and the outline settles in place. Midpoints were 23.3, 71.2, 121.8, 223.8, 420.9 and 823.7 ms after the wheel event. The longest callback gap was 10.1 ms. From the opening zoom of 1, the hook recorded 49 intermediate zooms before settling at 1.2840254166877414. The gesture log starts with reprojection, ends the move with one full render and records 15 refinement entries at the settled zoom. The outline sharpens into the same settled position in the 400ms and 800ms frames, with no endpoint jump visible in the frames or view trace. Applying card 199's device-pixel calculation to the same pointer `(940, 222)` before and after the glide gave absolute drift of 0 px on each axis, within its one-device-pixel limit.

**C4. Steering during the dive.** The `look/C4-mandelbrot-100ms.png`, `300ms` and `500ms` frames show the crest of the round lobe moving down as it enlarges, with coloured detail entering above it. The 200 CSS px drag targeted 600 ms and ended at 613.7 ms. Capture midpoints were 146.8, 328.8 and 527.7 ms after the start, with 22 and 23 callbacks between them. The pre-capture centre Y readings rose from 0.13676 through 0.19424 to 0.24445, while zoom rose from 4.3214 through 4.9640 to 5.7037. The same trace shows the dive continuing through release, as card 201 decision 3 specifies.

**C5. Deep dive.** The [million-fold view](../../state/uat/209-motion-evidence-audit/look/C5-mandelbrot-1e6.png) resolves dark lobes rimmed by spirals, and the [trillion-fold view](../../state/uat/209-motion-evidence-audit/look/C5-mandelbrot-1e12.png) resolves a small bright structure in an orange field. At each settled view, the hook returned the requested zoom and exact centre strings `-0.743643887037158704752191506114774` and `0.131825904205311970493132056385139` with renderer `gpu-perturbation`. The five-second dive then advanced from 1e12 to 3.2038e13. Its 8.3 ms median was 1.0 times C2's, within the card's 1.5 times comparison.

*C5, dive from zoom 1e12 for 5 s | headless Chromium, ANGLE Metal, this Mac*

| Profile | Intervals | Excluded | Median ms | p95 ms | Max ms | Panel readings (fps) |
|---|---:|---:|---:|---:|---:|---|
| F | 600 | 0 | 8.3 | 9.8 | 10.4 | 122, 121 |

**Opening stills, C1.** The [full page](../../state/uat/209-motion-evidence-audit/look/C1-mandelbrot-lit-page.png) shows the paused opening. The [Lit canvas](../../state/uat/209-motion-evidence-audit/look/C1-mandelbrot-lit.png) has a dark blue exterior and pink highlights casting a shadow along the boundary. The [Flat canvas](../../state/uat/209-motion-evidence-audit/look/C1-mandelbrot-flat.png) has a nearly black exterior and a thin pink outline. Neither frame looks pale yellow at this phase. The transport remained paused at iteration 25 for both settled renders. In `src/app/renderer.ts`, `pause` stops the running tick, and `setFractalShading` repaints while the palette clock holds its elapsed time.

*C1, same paused phase, canvas pixels only | headless Chromium, ANGLE Metal, this Mac*

| Shading | Mean relative luminance | Fraction with HSV saturation below 0.15 |
|---|---:|---:|
| Lit | 0.021782 | 0.000252 |
| Flat | 0.000786 | 0.000255 |

Luminance uses linearised sRGB and weights 0.2126, 0.7152 and 0.0722. Saturation uses the sRGB channel range divided by the maximum, with zero for black, as specified in card 209, C1.

**C6. Other Lit openings.** In the [Julia set](../../state/uat/209-motion-evidence-audit/look/C6-julia-set-lit.png), the bright curled rims and shadows around the dark pits read as raised rosettes. In [Burning Ship](../../state/uat/209-motion-evidence-audit/look/C6-burning-ship-lit.png), the blue surface is darker, but highlights on the horizontal ledge and shadows on the ribs below give it relief.

## What headless Chromium on this Mac cannot show

The emulated tablet uses this Mac's GPU and Chromium's ANGLE Metal path. It cannot establish how an iPad's GPU or display delivers the flock, how Safari schedules frames, how a real touch gesture feels, or what the eye sees on a physical 120 Hz display. Browser callbacks and panel fps also cannot identify which frame reached a display refresh. The factory stills document one palette phase.

## Owed operator looks

Start on the iPad at the [live Emergence Lab](https://anthonywest.co.uk/labs). Use a fresh session for the opening defaults.

1. Open **Boids** on the plain page and show the controls. Confirm Ultra grid quality and 21,000 boids. Watch the moving flock, then tap once and drag across it. Read the panel fps before and after the gestures and report the figures alongside any visible hitch.
2. Open **Self-sorting cells**. Read Simulation speed and Cell size at opening. Watch the colours gather along each row, then report whether the sorting is legible at normal viewing distance. This is the iPad portion of card 205 criterion 9. The desktop look is outside 209, and card 206 remains gated until both looks are recorded.
3. Open **Mandelbrot** and confirm Lit at zoom 1. Describe the opening colour as it cycles. Press **Keep zooming**, watch the boundary and colour during one dive, then press again. Read the stopped zoom from the HUD and report whether the picture holds there.

The orchestrator records the operator's words and fps in `HANDOFF.md` after landing.

## Proposed follow-ups

- Investigate the long gaps in plain-page Boids on tablet emulation. Reproduce A2 with the driver below using `--cases A2`, and compare the raw interval tail with the no-input panel readings before drawing any tuning conclusion. [A2-tablet evidence](../../state/uat/209-motion-evidence-audit/readings.json)

## Commands run

All commands ran from the run worktree. Exit codes precede each group. The drivers started their own strict-port Vite child after checking for a listener and shut it down on exit.

**Exit 0.** Revision and date.

```sh
git rev-parse --short HEAD
date -u
```

**Exit 1 before each launch on the selected port.** No listener.

```sh
lsof -nP -iTCP:5309 -sTCP:LISTEN
lsof -nP -iTCP:5310 -sTCP:LISTEN
```

**Exit 0 each.** Fixed-cadence B2 clips and the selected PNGs.

```sh
node scripts/capture-sim.mjs self-sorting-cells --seconds 12 --fps 20 --size 720x450 --port 5309 --out state/uat/209-motion-evidence-audit/clips
node scripts/capture-sim.mjs self-sorting-cells --preset insertion-sort --seconds 6 --fps 20 --size 720x450 --port 5309 --out state/uat/209-motion-evidence-audit/clips
for n in 0 120 239; do ffmpeg -loglevel error -y -i state/uat/209-motion-evidence-audit/clips/self-sorting-cells.mp4 -vf "select=eq(n\,$n)" -frames:v 1 "state/uat/209-motion-evidence-audit/look/B2-default-f$n.png" || exit; done
for n in 0 119; do ffmpeg -loglevel error -y -i state/uat/209-motion-evidence-audit/clips/self-sorting-cells__insertion-sort.mp4 -vf "select=eq(n\,$n)" -frames:v 1 "state/uat/209-motion-evidence-audit/look/B2-insertion-f$n.png" || exit; done
```

**Exit 0 each.** Browser evidence and numeric summaries. The invocation without `--cases` is the exact C2 run. The retained desktop runs use the ordinary page layout. An initial run used a screen matching the viewport and was discarded. B4 was repeated because one capture missed its eight-second target. A dimension check also caught a CSS-resolution tablet capture. The final A3, A5 and B4 run used native device-pixel PNGs. Its B4 capture midpoints were 2.105, 8.071 and 20.297 s.

```sh
node state/uat/209-motion-evidence-audit/scratch/audit.mjs --port 5310 --out state/uat/209-motion-evidence-audit --cases A1,A2,A3,A4,A5,B1,B3,B4,B5
node state/uat/209-motion-evidence-audit/scratch/audit.mjs --port 5310 --out state/uat/209-motion-evidence-audit
node state/uat/209-motion-evidence-audit/scratch/audit.mjs --port 5310 --out state/uat/209-motion-evidence-audit --cases C3,C4,C5
node state/uat/209-motion-evidence-audit/scratch/audit.mjs --port 5310 --out state/uat/209-motion-evidence-audit --cases C1,C6
node state/uat/209-motion-evidence-audit/scratch/audit.mjs --port 5310 --out state/uat/209-motion-evidence-audit --cases B4
node state/uat/209-motion-evidence-audit/scratch/audit.mjs --port 5310 --out state/uat/209-motion-evidence-audit --cases A3,A5,B4
node state/uat/209-motion-evidence-audit/scratch/readings.mjs state/uat/209-motion-evidence-audit
```

For the verifier's separate C2 replay, use a fresh output directory. The driver checks port availability and writes its PNGs and readings beneath that directory.

```sh
tmp=$(mktemp -d)
node state/uat/209-motion-evidence-audit/scratch/audit.mjs --port 5312 --out "$tmp"
```

**Worker checks.** `test -f docs/audits/209-motion-evidence-audit.md` exited 1 on the base and 0 after writing. `npm run verify` exited 0 with 521 tests passed, 154 skipped and zero failures. `scripts/check-contract-test-gate.sh --worktree` exited 2 with no relevant changed files to inspect in the working tree.
