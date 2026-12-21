# Stage card 216-hybrid-seams: Hybrid sheets meet cleanly at the period-doubling roots

## Metadata

- **Authored:** 2026-12-21
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** high
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/216-hybrid-seams
- **Dispatch:** serial
- **Depends on:** 217-hybrid-under
- **Requires GUI:** true
- **Worktree dependencies:** local-copy
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** the port itself is mechanical, an exact copy of a reference. Fable is kept as the worker, as the operator agreed for this card, for its critical read of a change to the sheet mesh builder's refinement and edge-matching logic (`src/app/orbitSurface.ts`, about 270 lines) in which review has already found two defects; that read is the last one before the change reaches `dev`. Sol 6.1, the other family, judges from the browser suites, the diff and the look pack, as it did on cards 210 to 212, 215 and 217.
- **Open decisions:** none
- **Decided (operator):** shown the bulb edge defects on 2026-12-20 he wrote: "yes lets od the edge bulb it seems to look fine on iphone". On 2026-12-20 at about 21:02Z he answered "yes" to a start prompt whose items read, in part: item 1, queue this card without asking again once it passes lint, its red test and a cross-family cold read, landing on `dev` only; item 3, "card 216 supersedes card 215's pinned checks (opening frame, triangle count) by name and pins new values in its own test, no old test edited"; item 4, "if the dashed-line fault needs more than a small change it becomes its own card after his look"; item 8, the seats above.

## Surfacing concern

In hybrid mode, the opening geometry, the ridge where the period-2 sheet meets the period-1 sheet at its root (c = -0.75), seen close from the cardioid side with the camera low, shows three faults: stepped teeth along the flank's outline, a raised slab one cell wide on the real axis, and black slivers (`docs/plans/assets/2026-12-20-hybrid-seams/operator-teeth.jpg`, `ridge-today.jpg`). The same shows at the c = -1.25 root, at the cardioid cusp, at a period-3 root and at the tablet tier.

Two causes, both in how the sheet mesh is built, both confirmed by a reference that removes the faults while keeping card 211's refinement and smooth outlines:

1. **The real-axis row.** The middle grid row is sampled on the real axis, but the rows beside it were mapped to the plane as if the grid were evenly spaced, so the sheet folded over itself in a one-cell strip along the axis (the slab and the slivers). The reference gives the mesh builder, the surface sampler and the sheet vertex shader one shared mapping in which the rows beside the axis interpolate to it.
2. **Pinned lips where a refined patch meets a coarser one.** Border vertices of a refined quad were bent onto the coarser neighbour's straight edge, which pulled the sheet off its true height in steps (the teeth). The reference leaves refined vertices at their sampled heights and gives the coarser triangle the finer quad's points on the shared side, so both sides of every edge carry the same vertices.

The reference is `docs/plans/assets/2026-12-20-hybrid-seams/reference-5d10b667a.diff`. A second agent reviewed it adversarially before this card was frozen and found and fixed two defects in its first draft: walls standing out of the sheet where a seam could not be located, and the new row mapping reaching the sampler the points use but not the code that places them, so that beside the axis a point was computed at one c and drawn at another. The diff includes both fixes: only the sheet takes the new mapping, and the points are sampled, placed and culled exactly as today. With it, the whole mesh at both tiers has no T-junction (27,649 on desktop and 23,249 on tablet today), no duplicate triangle and no edge used more than twice, and the builder and the shader agree on the row mapping to 1.8e-4 of a cell.

## Objective

In hybrid mode the sheets meet at the period-doubling roots with no stepped teeth, no raised slab and no black slivers, card 211's outlines stay smooth, and cloud mode does not change. `HYBRID_216=1 npx playwright test -c e2e/hybrid-seams-216.config.ts` shows it.

## Visual goal

The operator's screenshot of the fault is `docs/plans/assets/2026-12-20-hybrid-seams/operator-teeth.jpg`; his words on it: "yes lets od the edge bulb". Target: `ridge-fixed.jpg` against `ridge-today.jpg` (the lit render at the c = -0.75 ridge, closest zoom, enlarged twice), with `ridge-fixed-flat.jpg` against `ridge-today-flat.jpg` and `ridge-fixed-normals.jpg` against `ridge-today-normals.jpg` for the same view in the two diagnostics. The ridge reads as one smooth surface with a clean outline: no zigzag steps along the flank, no raised strip or dark band along the real axis, no black wedge. Elsewhere the picture is the landed hybrid picture. A tooth, a slab, a sliver, a hole, a missing or torn sheet, or an outline rougher than today's is a defect.

## Inputs (read these in your own context)

- `docs/plans/assets/2026-12-20-hybrid-seams/reference-5d10b667a.diff`: the change itself.
- `src/app/orbitSurface.ts`: `buildOrbitSurface` and inside it `appendBaseTriangle`, `appendTriangle` and today's `conformingSurfaceHeights` and `interpolateBaseEdge`.
- `src/app/orbit3d.ts`: `gridCoordinate`, `cellParameter`, `sampleSurfacePoint` and the hybrid build's band and cloud scans that call it, the height refinement (`considerHeightRefinement`, `admitHeightRefinement`), `sampleEdgePoint`, `locateSeam`, and the sheet vertex shader's mapping of a grid row to the imaginary part of c.
- `src/sims/logistic-mandelbrot/kernel.test.cjs`: the tests named "diagnostics-off hybrid geometry matches the regularised byte snapshot" and "depth-two refinement keeps its coarse-grid interface geometrically conforming".
- `e2e/hybrid-seams-216.contract.spec.ts` and `e2e/hybrid-seams-216.config.ts`.
- The images under `docs/plans/assets/2026-12-20-hybrid-seams/`.

Do not read anything else unless you need to; keep your context lean.

## Intended path claims

1. `src/app/orbitSurface.ts` for the mesh builder.
2. `src/app/orbit3d.ts` for the sampler and the sheet vertex shader.
3. `src/sims/logistic-mandelbrot/kernel.test.cjs` for the unit tests of the mesh.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root. The reference diff is the change, hunk for hunk; `git apply docs/plans/assets/2026-12-20-hybrid-seams/reference-5d10b667a.diff` from the repo root is the expected way to make it; it applies cleanly on `dev` and gives the file ids of criterion 3. Read what it does before running the suites; do not change it. If you judge something in it wrong or risky, deliver the port all the same and say so in the envelope notes on a line beginning `REFERENCE CONCERN:`, with the file, the lines and what you would expect to see go wrong; the orchestrator reads those lines at landing.

1. `src/app/orbitSurface.ts`:
   - coarse triangles beside a finer refined quad take that quad's points on the shared side (`sideDivisions`, `sidePoints`, `appendConformingTriangle`, `appendCentredFan`, called from `appendBaseTriangle` and `appendTriangle`), and `conformingSurfaceHeights` and `interpolateBaseEdge`, which bent border vertices, are removed;
   - a ring with no area in the grid plane draws nothing.
2. `src/app/orbit3d.ts`:
   - a new module-level `gridImaginary`, the imaginary part of c at a fractional grid row, continuous and monotonic, with the rows either side of the real-axis row interpolating to it; `cellParameter`, `sampleSurfacePoint` by default and the sheet vertex shader map a grid row through that rule, and the shader's separate snap to the axis goes;
   - `sampleSurfacePoint` takes the row mapping as a parameter, and the hybrid build's band and cloud scans pass a new `pointImaginary`, the mapping the points are placed and culled by today (the middle row on the axis, every other row evenly spaced);
   - the shared sample cache keeps only samples taken at the sheet's own c.
3. `src/sims/logistic-mandelbrot/kernel.test.cjs`: the byte snapshot test expects the new small mesh; the depth-two test asserts that the coarser neighbour uses the refined quad's side points at their exact sampled heights; a new `assertMeshTopology` helper and a regression test for the wall case.

## Constraints

- Cloud mode is untouched: frames and layout counters as today.
- Card 211's refinement stays: no change to the refinement band, error bound, depth or leaf budget, and its frozen suite stays green.
- The points are untouched: the band and cloud scans sample, place and cull as today, so the point set and every point counter at both tiers keep card 215's values, and `sheetCoverageAt` keeps mapping rows as it does today (named non-goal below).
- No URL flag, no parameter, no new canvas attribute, no default, preset, kernel schema or `SimKernel` change.
- The sheets' depth and blend state, the ground pass and the point pass are not touched; card 217's view from below stays as landed.
- Do not edit any frozen test. The frozen assertions this card moves are listed under "Frozen tests this card supersedes"; they are superseded by name, not edited.
- Run everything in the foreground and write the envelope as the final action. No release, no push, no publish.

## Checks

- red: HYBRID_216=1 npx playwright test -c e2e/hybrid-seams-216.config.ts
- green: npm run verify

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. **Frozen suite.** The verifier runs `HYBRID_216=1 npx playwright test -c e2e/hybrid-seams-216.config.ts` on the candidate: 6 passed, 0 skipped. The worker runs it too and reports its result, but the verifier's run decides. Poses are reached through the page's own input handlers, with no camera hook: wheel events, an orbit drag and a Shift-drag pan, to the closest zoom the page allows (distance 0.35). Each pose asserts the camera azimuth and distance the page reports, and each judged frame carries a landmark witness that fails when part of the input is skipped. The six tests hold nine cases:
   (1) Flat diagnostic at the c = -0.75 ridge, desktop and tablet: at most 10 sliver pixels (darker than luma 25 inside the sheet box) and at most 600 slab pixels on desktop, 1,500 on tablet (more than 30 above the box's modal luma).
   (2) Normals diagnostic at the same ridge, desktop and tablet: the flank's outline, read row by row, has no missing row, travels at least 20 pixels, has no jump over 6 pixels between rows, and its jumps over 4 pixels sum to at most 12.
   (3) Flat diagnostic at the c = -1.25 root, desktop: at most 10 sliver pixels and at most 500 thin-strip pixels.
   (4) Hybrid cold-load counters, desktop and tablet: triangles 788,348 and 550,209, and every point counter keeps card 215's value at both tiers.
   (5) The hybrid opening frame, desktop and tablet, equals the reference's hash on any of up to three cold loads.
   (6) Cloud mode unchanged: card 215's five desktop cloud frame hashes and the cloud layout counters.
   (7) The picture elsewhere, against landed hybrid's fingerprints at the desktop opening, cusp 6x, cusp 11x and bulb 6x and the tablet opening and cusp 6x: mean luma within 0.985 to 1.003 of landed (card 215's band), every 6 by 6 tile within 0.9 to 1.04, lone bright pixels within 0.97 to 1.04 (card 215's band).
   (8) Geometry switched to cloud and back in the panel without a reload, as card 215 froze it: after the switch to cloud the page reports cloud geometry, the cloud layout counters, none of the four hybrid-only attributes and the cloud opening frame hash; after the switch back the counters equal case (4)'s and at most 2,000 pixels differ from the frame before the switch.
   (9) From above, carried forward from card 217: the desktop grazing pose just above the plane and the desktop opening with opaque sheets each equal the reference's hash on any of up to three cold loads.
   An exact hash of a hybrid frame passes when any of up to three cold loads matches; the suite does the loads itself and prints every hash it read (Readiness review). Zoomed poses are judged by counts and ratios only.
   Baseline on `dev`: 5 tests fail and the cloud test passes.
2. **Regression.** The verifier runs `npm run verify` (exit 0) and the commands in Regression below with their stated expectations.
3. **Scope and port.** The verifier reads `git diff --name-only <dispatch base> HEAD` and `git status --porcelain --untracked-files=all`: only the three paths in Intended path claims change, apart from the dispatch's own `state/` evidence. Then, with the candidate's changes in place, `git hash-object` prints these ids, which are the three files with the reference applied to `dev`:
   - `src/app/orbit3d.ts`: `0412b9292478fc1053caac271d7cb37e0ba01515`
   - `src/app/orbitSurface.ts`: `5c4e9167b927f29377e9841f50f96e9524ce1c05`
   - `src/sims/logistic-mandelbrot/kernel.test.cjs`: `25d1fccaac0980677fb18da7466ba68c8724c14a`
   Other observations go in `additional_findings`.
4. **Look pack.** The frozen run leaves `test-results/hybrid-seams-216/hybrid-216-frames/{flat,normals,hybrid,cloud}/`. The verifier opens `hybrid/desktop-ridge.png` (the lit render) beside `ridge-fixed.jpg` and `ridge-today.jpg`, `flat/desktop-ridge.png` beside `ridge-fixed-flat.jpg` and `ridge-today-flat.jpg`, `normals/desktop-ridge.png` beside `ridge-fixed-normals.jpg` and `ridge-today-normals.jpg`, `hybrid/tablet-ridge.png`, `flat/tablet-ridge.png`, `flat/desktop-root125.png`, and the first desktop opening frame under `hybrid/`. Each reference image is the region from device pixel (1250, 650) to (1650, 1250) of the desktop ridge frame, enlarged twice. The verifier answers, one sentence each: at the ridge, are the teeth, the slab and the slivers gone on desktop and on tablet; is the c = -1.25 root free of a slab and slivers; at the opening, is any sheet missing, holed or torn, or any outline rougher than in the landed picture. A defect named in Visual goal FAILS the stage even when every number passes. This list is the whole of the visual judgement; anything else goes in `additional_findings`. What the words mean in these frames, each checked on the reference build and on today's before this card was frozen:
   - The **teeth** are zigzag steps in the flank's outline: the boundary between the flank's two colours in the normals frame, the bright outline in the lit frame. That outline has one corner, where it meets the period-1 sheet's outline (it is in `ridge-fixed.jpg`); the corner is the join, not a tooth.
   - The **slab** is the raised strip along the real axis on the near ridge, with a dark band or black wedges at its ends, as in `ridge-today-flat.jpg`. The paler egg and the pale strand on the axis in the upper middle of the ridge frames are further sheets seen through the near one; they are on today's build too and are not the slab.
   - A **comb of vertical stripes** on the far part of the flank (upper right of the normals frame; faint vertical streaks in the lit frame) is on today's build as well, where it reaches further down the flank. It is not judged here (named non-goal below).
5. **Look after landing (orchestrator; the operator's own look is at hand-back).** This criterion is not due before landing: the verifier records it as the orchestrator's obligation and does not judge it, and it does not hold back the verifier's verdict. Served from a look worktree, the orchestrator looks at hybrid on a live page at the c = -0.75 ridge from the cardioid side, the c = -1.25 root, the cardioid cusp, a period-3 root and the opening, on desktop and at the tablet viewport, beside the same views of the build before this card, and records the verdict in the run log. An adverse look is parked for the operator, who decides whether to repair or revert.

Named non-goals, repeated at hand-back:
- **The dashed line.** A thin dashed line parallel to the period-1 outline past the join (the operator's first screenshot) comes from period-2 seam triangles lying over the period-1 sheet. This card removes the parallelogram at its end; a fainter line remains. By the operator's item 4 it is its own card after his look.
- **Points and the cull beside the real axis.** The points and the cull keep the grid's own row mapping while the sheet now interpolates to the axis row, so in the two rows next to the axis a point can sit up to half a cell from where the sheet's mapping would put it, and the cull disagrees with the drawn sheet by as much: on desktop about 1,570 points are hidden where the new sheet no longer fully covers them and about 370 the other way, of 11.5 million drawn. Nothing shows at any pose looked at. Moving the points and the cull to the sheet's mapping would move the point counters cards 212 and 215 pin and is offered to the operator as a follow-up card.
- **Mesh blemishes that `dev` already has** and this card does not change: reversed triangles (850 desktop, 617 tablet), folded edges (1,193 and 829), duplicate vertices where a seam lands on a grid corner (136 and 10) and the walls `dev` already stands (141 and 10).
- **Stepped teeth at the c = -1.25 root** have no frozen measure (no clean one was found there in the time allowed) and are not part of the verifier's judgement; the orchestrator looks at them after landing (criterion 5). The slab and slivers there are frozen (case 3).
- **The comb on the far flank.** In the normals diagnostic a comb of vertical stripes remains on the far part of the period-2 flank, shorter than today's; in the lit render it reads as faint vertical streaks beside the outline. This card does not remove it and its cause was not looked into. It is shown to the operator at hand-back.
- Why the teeth showed on one flank only is not explained.

### Frozen tests this card supersedes

The fix changes the sheet mesh, so every exact hash of a hybrid frame and the triangle count move. By the operator's item 3 the six frozen tests below are superseded by name and replaced by cases of this card's suite; the old files are not edited, and from this card on they are run with the `--grep` shown in Regression. The six tests hold 53 assertions. Nine move and take this card's value: the triangle count in four places, the desktop and tablet opening hashes, the grazing-pose and opaque-opening hashes, and the highest-tile bound. The other 44 do not move and live on in this card's suite with the literals they had. The row-by-row map is `state/carding-20261220-bulb-edges/spec216/supersede-map.md` in the primary checkout.

- `e2e/hybrid-drop-215.contract.spec.ts`: "hybrid submits only slots that can draw: exact counters on desktop and tablet" (replaced by case 4), "the hybrid picture: the opening is the one layout the rule allows, and zoomed frames stay within the stated dust tolerance of landed hybrid" (cases 5 and 7; the tile band's upper bound widens from 1.02 to 1.04, the reference reading 1.0299 at the tablet cusp 6x) and "switching Geometry in the panel without a reload rebuilds each mode as a cold load does" (case 8).
- `e2e/hybrid-under-217.contract.spec.ts`: "from above unchanged, hybrid: the opening on both tiers and the grazing pose just above the plane, each matched on any of up to three cold loads" (cases 5 and 9), "from above unchanged, opaque sheets: the hybrid opening at surface opacity 1, matched on any of up to three cold loads" (case 9) and "hybrid counters unchanged on desktop and tablet" (case 4).

## Regression

From the repo root after `npm run verify`, the verifier runs:

1. `HYBRID_216=1 npx playwright test -c e2e/hybrid-seams-216.config.ts` (criterion 1).
2. `HYBRID_217=1 npx playwright test -c e2e/hybrid-under-217.config.ts --grep "pose witness|sheets show from below|from above unchanged, cloud"`: expected 4 passed. These are card 217's cases this card does not move: sheets still show from below, and cloud is unchanged from above and below.
3. `HYBRID_215=1 npx playwright test -c e2e/hybrid-drop-215.config.ts --grep "cloud mode is unchanged|no point is lost"`: expected 2 passed.
4. `HYBRID_212=1 npx playwright test -c e2e/hybrid-cull-212.config.ts --grep-invert "frame time"`: expected 5 passed.
5. `HYBRID_211=1 npx playwright test -c e2e/hybrid-edge-211.config.ts --grep-invert "frame time"`: expected 5 passed.
6. `HYBRID_210=1 npx playwright test -c e2e/hybrid-light-210.config.ts --grep-invert "frame time"`: expected 5 passed.
7. `INSIDE_OUT_CYCLING=1 npx playwright test e2e/inside-out-cycling.contract.spec.ts --output=test-results/inside-out-cycling-98`: expected 4 passed. The `--output` folder is required: this suite uses the default Playwright config, which clears its output folder at start. That config reuses any server already listening on port 5173, so the verifier confirms the port is empty first or sets `CI=1`, which turns the reuse off.
8. `node --test src/sims/logistic-mandelbrot/kernel.test.cjs`: expected exit 0. It needs the `.test-build` folder that `npm run verify` creates, so it runs after verify.

Suites 2 to 6 read each frame once. If the only failed assertion in one of them is an exact hash of a hybrid frame, the verifier runs that suite again, up to two more times, and one run with every selected case passing is the pass; the verifier records each run. Any other failure, or three runs that each miss, fails the criterion.

`--grep-invert "frame time"` leaves out the one host-timed case of each earlier suite. This card times nothing: the reference builds about 1% slower and draws about 4% more triangles, and a timing line read on a busy host cost attempts on cards 210 and 212.

## Contract test

- **Test file:** e2e/hybrid-seams-216.contract.spec.ts
- **Assertions digest:** sha256:897bc253f4da827f6a87d898eec618e03c441643b129ff6458a3fa4ead1849b9
- **Oracle command:** `HYBRID_216=1 npx playwright test -c e2e/hybrid-seams-216.config.ts`
- **Oracle proof:** see Readiness review.

## Out of scope

The dashed line; the row mapping of the points and the cull; the mesh blemishes `dev` already has; the sheet draw failure fallback; deep zoom; the default geometry mode; frame-time targets; the CPU fallback's defaults; an iPad look; publishing.

## Budget

- **Worker wall-clock:** 75 minutes
- **Verifier wall-clock:** 120 minutes
- **Spend basis:** 11M per attempt including cached reads, about 3M worker (the diff read, one browser suite, verify) and 8M verifier (six browser suites, the diff and the look pack); card 217 recorded 0.5M and 6.9M for one suite fewer and a one-line diff. 33M default loop allowance for one dispatch and its fix rounds. `Recovery attempts` is the ceiling on fresh worker dispatches across diagnosed requeues, each bounded by the same per-attempt basis and by the repo's daily token cap; whichever limit is reached first stops the stage. Preparation recorded separately.

## Dispatch envelope

Write `state/envelopes/216-hybrid-seams.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command, exit status and pass/skip counts, the case JSON lines the suite prints, the three `git hash-object` ids of criterion 3 and the look-pack path. No missing evidence may pass.

## Family-specific notes

Headless Chromium needs `--use-angle=metal --enable-gpu` (the configs add them). This card's suite starts its own dev server on 127.0.0.1:5316 and takes about 7 minutes green on this Mac; the per-test timeout is 20 minutes. The earlier hybrid suites use 127.0.0.1:5312 and the inside-out suite 5173. Run each in the foreground, one at a time. Stop only servers your seat started. The run worktree has no `public/baked`; do not link one, the frozen hashes are of the live build. Nothing here is timed, so a slow run is not a failure.

Worker: apply the reference, read it, then run `HYBRID_216=1 npx playwright test -c e2e/hybrid-seams-216.config.ts` and `npm run verify`, and nothing else from Regression; the earlier suites are the verifier's.

## Readiness review

- **Base red (lane at `5e0144c7c`, which is `dev` at `e2fe80a28` plus this card's test; 2026-12-21, Chromium Metal headless, the config's own dev server on 127.0.0.1:5316):** `HYBRID_216=1 npx playwright test -c e2e/hybrid-seams-216.config.ts`: exit 1, 5 failed, 1 passed (the cloud test), 8.6 minutes. First failing assertion of each: cases 1 and 3, desktop ridge slivers at most 10, received 196; case 2, desktop ridge largest jump at most 6, received 17; cases 4, 5 and 7, desktop triangles 788348, received 754734; case 8, triangles after the switch back 788348, received 754734; case 9, the grazing pose hash, received `dev`'s on three loads. The assertions carried forward from the superseded tests pass on `dev`, as unmoved checks should.
- **Reference green (`ref/hybrid-216-on-217` at `936f65c00`, whose `src` is `dev` with the reference diff applied; served on 127.0.0.1:5368 through `HYBRID_LEVERS_PORT`):** six runs across the freezes below, each exit 0, 6 passed, 6.8 to 10.0 minutes, readings identical in all: three on the second freeze, two on the third and one on the final digest (6.9 minutes, mean luma 0.9930 to 1.0002 of landed at the six judged poses, every hash on its first load; log `state/carding-20261220-bulb-edges/spec216/final-green.log` in the primary checkout).

  | Case | Limit | Reference | `dev` |
  |---|---|---|---|
  | 1 flat, desktop ridge | slivers at most 10, slab at most 600 | 0 and 13 | 196 and 2,179 |
  | 1 flat, tablet ridge | slivers at most 10, slab at most 1,500 | 0 and 522 | 165 and 5,978 |
  | 3 flat, c = -1.25 root | slivers at most 10, thin strips at most 500 | 0 and 73 | 35 and 1,923 |
  | 2 normals, desktop ridge | missing 0, travel at least 20, largest jump at most 6, jumps over 4 px sum at most 12 | 0, 127, 1, 0 | 0, 231, 17, 45 |
  | 2 normals, tablet ridge | the same | 0, 34, 2, 0 | 47, 191, 25, 63 |

  The 522 slab pixels on the tablet reference are a teardrop of the point cloud inside the box, present on both builds. Case 7 on the reference: mean luma 0.9930 to 1.0002 of landed, tiles 0.9277 to 1.0299, lone bright pixels 0.9869 to 1.0120; `dev`, being landed hybrid, sits inside the bands too, so case 7 separates nothing and is there to catch a hole or a gross change. Case 8: 0 pixels differ after the round trip.
- **Freezes:** the test was frozen four times before queueing and only the last is recorded on this card. First against the reference at `ad690b2d6` (`sha256:a41628d5...`); second against `5d10b667a` after the point-scan fix (`sha256:a5f64702...`); third adding the superseded tests' unmoved assertions and the lit ridge frames after the cold read (`sha256:b449d5ad...`); last restoring card 215's mean-luma band of 0.985 to 1.003, which the third had widened to 1.006 without need, the reference reading at most 1.0002 (`sha256:897bc253...`). No pose, box, threshold or literal changed between the second and the last except those named.
- **Hash loads:** in five of the six green runs every hybrid hash matched on its first load. In one, while another agent's browser suites shared the GPU, the desktop opening and the grazing pose each matched on the second load (the first read a different hash each time, the scattered-dust miss card 217's Readiness review describes). The tablet opening and the opaque opening matched first time in all three.
- **Pose witnesses, negative checks (on the reference, one input dropped):** with the elevation half of the orbit drag skipped the flat witness fails (sheet luma 14.9 at device pixel (1440, 1500)) and the normals witness fails (flank edge at column 1980, expected 1700); with the pan skipped the flat witness fails (first background row 1174, expected 387) and the normals witness fails (edge at 1494, expected 1700). Proven for the desktop ridge, the first pose of each test, and for the c = -1.25 flat witness; not repeated for the tablet ridge. Run on the first freeze; the pose and witness code did not change in the re-freeze.
- **The reference and its review:** local branch `ref/hybrid-216`, four commits by Claude Opus 5.5 on `dev`: the fix (`df6594afc`), the unit tests (`7d643682f`), no fan over a ring with no area (`ad690b2d6`, found by the adversarial review: 1,561 walls on desktop against 145 on `dev`, down to 141) and the point scans keeping the grid's own row mapping (`5d10b667a`, found when the test drafter saw tablet point counters move). At `5d10b667a`, measured at both tiers: band and cloud sample sets identical to `dev` sample for sample; every point counter equal to `dev`'s; cloud counters identical; no T-junction, no duplicate triangle, no edge used more than twice; sheet sampler against shader within 1.8e-4 of a cell; `npm run verify` exit 0 (711 tests, 535 passed, 176 skipped). Notes: `state/carding-20261220-bulb-edges/review216/notes.md` and `tablet-counters.md` in the primary checkout. The first freeze of this test (digest `sha256:a41628d5...`) was against `ad690b2d6` and was replaced before queueing.
- **Earlier suites on the reference (`ref/hybrid-216-stack` at `f26589ab8`, 2026-12-21 00:21Z to 00:59Z, each suite on its own server, another agent's browsers on the GPU):** `npm run verify` exit 0; suite 215 in full 2 passed and 3 failed, the three named under "Frozen tests this card supersedes" (triangles 754734 against 788348, the opening hash), and with Regression's `--grep` 2 passed; suite 217 in full 4 passed and 3 failed, the three named there, and with the `--grep` 4 passed (sheets from below read flat mean 150.15 and ratio 1.788, as before this card); suites 212, 211 and 210 without the frame-time case 5 passed each; the inside-out contract 4 passed; the kernel test 47 of 47. No command needed a second run. Logs: `state/carding-20261220-bulb-edges/baseline216b/`.
- **Claims closure.** Row mapping after the change, by caller: the sheet (the mesh builder's samples through `sampleSurfacePoint`'s default, `sampleEdgePoint`, `locateSeam`, `cellParameter` at integer rows, the sheet vertex shader) uses `gridImaginary`; the hybrid band and cloud scans pass `pointImaginary` and so sample as on `dev`; point placement (`overwriteLiveCloudSlot` and the site writer beside it), the cull (`sheetCoverageAt`), the GPU and CPU coarse samplers, cloud mode, the refined point cloud and the refinement-error projector are not touched; prebaked centres map no rows. `conformingSurfaceHeights` and `interpolateBaseEdge` have no caller outside `src/app/orbitSurface.ts`. Three counters besides triangles move with the mesh and are not pinned by any frozen test that this card keeps: refined cells (30,220 to 30,000 on desktop), the refined share, and peak geometry bytes (364,694,648 to 365,231,168 on desktop, 70,844,488 to 71,296,252 on tablet).
- **Not frozen:** stepped teeth at the c = -1.25 root and anything at that root on the tablet tier; the lit render at the ridge, judged in the look pack and the look after landing; the cusp and the period-3 root, where the review's stills show `dev`'s strip and slab gone (`review216/shots/sheet-normal.jpg`, `sheet-lit.jpg`), judged in the look after landing; frame time (the reference builds about 1% slower and draws 4.5% more triangles).
- **A band that widens:** card 215 allowed each tile up to 1.02 of landed hybrid; this card's case 7 allows 1.04, because the reference reads 1.0299 in one tile at the tablet cusp 6x. That tile is the dimmest judged part of that frame (mean luma 17.3 on `dev`, 17.8 on the reference): in it thin sheet strands seen edge-on, which today's mesh leaves notched where a border was bent, are whole on the reference (6,332 pixels brighter and 738 darker of 155,000; `state/carding-20261220-bulb-edges/prelook216/tile-1-5.jpg`, today on the left, the reference in the middle, the difference on the right). That is a new tolerance under the operator's item 3, flagged for him at hand-back. The mean-luma and lone-bright-pixel bands are card 215's.
- **The reference's look pack, read by the orchestrator before queueing** (frames of the final green run, copies under `state/carding-20261220-bulb-edges/prelook216/`): at the desktop and tablet ridge the stepped outline, the strip on the axis and the black wedges of today's frames are gone in the lit, flat and normals renders; the c = -1.25 root shows clean silhouettes; the desktop opening reads as the landed opening. Two things a reader could mistake for defects are on today's build too and are spelled out in criterion 4: the paler egg and strand in the upper middle, and the comb of stripes on the far flank.
- **Without `public/baked`:** every literal was read from builds with no baked cloud, as a seat's worktree has none. The frozen hashes are of the live build on this Mac's GPU; a seat on other hardware would fail the hash cases.
- **Seat and device:** the Sol seat runs on the same Mac and GPU as these readiness runs, with its browser at scheduling priority 20. Nothing this suite decides is timed. The tablet viewport is desktop Chromium emulation; it says nothing about a real iPad.
- **Preparation and dispatch base:** the card, the frozen test, its config, the reference diff and the reference images reach `dev` in preparation commits before the stage is queued, and the stage is dispatched from the `dev` commit that holds them. Criterion 3's diff starts at that dispatch base, so preparation is outside it. Card 217, which this card depends on, landed at `e2fe80a28`.
- **`autometta card-test`:** replayed on the admission commit on `dev` before queueing; the receipt is under `state/card-tests/` in the primary checkout. A Playwright red check records its exit status only there, so the red proof is the base red above.
- **Cold read:** GPT-6.1 Sol, other family, read-only, 2026-12-21 01:17Z, of the lane at `2dacfd981` (`state/carding-20261220-bulb-edges/coldread-216.md` in the primary checkout). Folded in: `gridImaginary` is a module-level function of `src/app/orbit3d.ts`, not an export of `src/app/orbitSurface.ts` as the draft said, which the pinned file ids could not have met; the unmoved assertions of the superseded tests, above all the cloud leg of card 215's Geometry switch test, now live on in this suite; the look pack has a lit frame at the ridge; teeth at the c = -1.25 root are the orchestrator's look, not the verifier's; criterion 5 is not due before landing; "at most 2,000" pixels, as the test reads. It did not run the Checks or open the images; those rest on the proofs above and on the verifier. The test changed after the read only as the Freezes line says.
