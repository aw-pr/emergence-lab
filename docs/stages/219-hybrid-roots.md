# Stage card 219-hybrid-roots: Hybrid child sheets meet their parents at the root, not along a wall

## Metadata

- **Authored:** 2026-12-21
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Sonnet 5.5 <claude-sonnet-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** high
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/219-hybrid-roots
- **Dispatch:** serial
- **Requires GUI:** true
- **Worktree dependencies:** local-copy
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** the work is a port, an exact copy of a reference whose file ids criterion 3 pins, so the worker seat is Sonnet 5.5; the operator asked on 2026-12-21 for less Anthropic use this week, and the worker is the lighter of the two seats. Sol 6.1, the other family, judges from the browser suites, the diff and the look pack, as it did on cards 210 to 212 and 215 to 217.
- **Open decisions:** none
- **Decided (operator):** after the looks at cards 216 and 217 on 2026-12-21 the operator wrote: "okay that might be slight better but we still have thick lines connecting s there anything we can do about that?" Asked whether the fix should be one card, and shown frames of the trial, the operator wrote: "2 okay one card if it makes sense. We could use astra for high thinkingh instead of fable as my anthropic week is uring fast" and "3 the trial fix is certainly better there are weird spikes but i wonder of they follow the actual geometary. We might as well run wit hthat"; and then: "astra spend none and lets go with what you have obviously the red bits are uindesirable but lets see what it comes out like." Asked to choose between (A) landing the fix as it stands, the hooks and needles left for the next card, Sonnet 5.5 porting and Sol verifying with no Astra, which also moves card 211's bulb-rim limit from 1.1 to 1.14, and (B) adding the own-outline cut to this card with Astra building it, the operator wrote: "A yes lets o that".

## Surfacing concern

After cards 216 and 217 landed the operator looked at hybrid on `dev` and wrote: "okay that might be slight better but we still have thick lines connecting s there anything we can do about that?" The operator's two screenshots are `docs/plans/assets/2026-12-21-hybrid-roots/operator-column.png` and `operator-road.png`: beside the c = -1.25 root a bright kinked column joins the period-2 sheet to the period-4 sheets, and along the seam a dashed line and a comb of stripes run beside the outline.

One cause, in how the sheet mesh is built. On every mesh edge between a cell of period p and a cell of period kp, `locateSeam` gives both sheets the parent's heights. That is true only at the single root, where the two cycles coincide. The sheets' cells are dilated by two cells, so parent and child cells are adjacent for about ten cells either side of each root, and along that whole stretch the child sheet is pulled onto the parent's heights: a wall of triangles stands between the child's true surface and the parent's. Of 742 seam edges on the desktop mesh, 714 are forced together where the two sheets truly differ by more than 0.02 in orbit height (up to 0.53). Card 216's dashed-line and comb non-goals are the same wall seen from other angles, and the dashes come from vertex normals that alternate in sign along it.

A reference removes it. The child keeps its own cycle's heights at seam vertices; at each root the nearest seam on each side is closed onto the root, so the child sheet still reaches its parent at a point; and vertex normals are oriented upward. The operator saw frames of an earlier trial of it and wrote: "the trial fix is certainly better there are weird spikes but i wonder of they follow the actual geometary. We might as well run wit hthat". The reference is `docs/plans/assets/2026-12-21-hybrid-roots/reference-3c530e467.diff`. It was cleaned from the trial, measured at the desktop, tablet and phone grids and reviewed adversarially by the other family before this card was frozen; what the review found and what was done about it is in the Readiness review.

## Objective

In hybrid mode a child sheet meets its parent at the root and nowhere else: no wall of triangles beside the period-doubling and bulb roots, no dashed line along the seams, and the hanging sheets still reach the sheet they grow from. Cloud mode and the points do not change. `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts` shows it.

## Visual goal

The operator's screenshots of the fault are `docs/plans/assets/2026-12-21-hybrid-roots/operator-column.png` and `operator-road.png`; the operator's words on it: "we still have thick lines connecting". Target: the right half of `root125-lit.png`, `root125-flat.png`, `ridge-lit.png` and `p3stem-flat.png` in the same folder, each of which shows today's build on the left and the reference on the right. The column beside each root is gone and the two sheets are seen as separate surfaces that touch at the root; the seam shows no dashes; a hanging sheet runs up to its parent and meets it. A wall or column between sheets, a dashed seam, a hanging sheet that stops short of its parent, a hole, a missing or torn sheet, or an outline rougher than the reference's is a defect. Thin hooks and needles of child sheet beside a root, where the child is drawn a little past its own true outline, are on the reference too and are not a defect on this card (named non-goal below).

## Inputs (read these in your own context)

- `docs/plans/assets/2026-12-21-hybrid-roots/reference-3c530e467.diff`: the change itself.
- `src/app/orbit3d.ts`: `locateSeam` and the hybrid build that calls `buildOrbitSurface`.
- `src/app/orbitSurface.ts`: `buildOrbitSurface`, `surfaceNormals`, `smoothContourChainHeights`.
- `src/app/hybridEdge.ts`: `continueCycle`, `cycleHasLowerPeriod` and `CYCLE_BRANCH_JUMP_LIMIT`, which the change calls and does not edit.
- `src/sims/logistic-mandelbrot/kernel.test.cjs`: the mesh tests.
- `e2e/hybrid-roots-219.contract.spec.ts` and `e2e/hybrid-roots-219.config.ts`.
- The images under `docs/plans/assets/2026-12-21-hybrid-roots/`.

Do not read anything else unless you need to; keep your context lean.

## Intended path claims

1. `src/app/orbit3d.ts` for the seam heights, the root finder's call and the order of the hybrid build.
2. `src/app/orbitSurface.ts` for the mesh builder, the seam and tip helpers and the normals.
3. `src/sims/logistic-mandelbrot/kernel.test.cjs` for the unit tests of the mesh.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root. The reference diff is the change, hunk for hunk; `git apply docs/plans/assets/2026-12-21-hybrid-roots/reference-3c530e467.diff` from the repo root is the expected way to make it; it applies cleanly on `dev` and gives the file ids of criterion 3. Read what it does before running the suites; do not change it. If you judge something in it wrong or risky, deliver the port all the same and say so in the envelope notes on a line beginning `REFERENCE CONCERN:`, with the file, the lines and what you would expect to see go wrong; the orchestrator reads those lines at landing.

1. `src/app/orbit3d.ts`:
   - `locateSeam` gives the kp sheet its own cycle's heights at a seam (`orbitChildSeamHeights`, continued from the outer cell's cycle point at that cell's own parameter and phased to the outer vertex's heights, read by the new `outerSeamHeights`), and falls back to the parent's heights only where that cycle cannot be continued; the p sheet keeps the parent's heights as today;
   - for each seam it finds the contact root (`orbitContactRoot`) and, when the root lies within the new `TIP_SEARCH_CELLS` of the seam, records the root's key, grid position (the new `gridOfParameter`, the exact inverse of the sheet's row mapping), distance, side and heights;
   - the hybrid build locates every seam first (`locateOrbitSurfaceSeams`), picks the tip snaps (`pickOrbitTipSnaps`) and then builds the mesh once, with the same cells and options for both passes.
2. `src/app/orbitSurface.ts`:
   - the body of `buildOrbitSurface` becomes `walkOrbitSurface`, shared by `buildOrbitSurface` and the new `locateOrbitSurfaceSeams`, which makes the same seam calls and builds no mesh;
   - the seam callback may return `tip` (the seam sits on a contact root) and `from` (where a moved seam lay before); a triangle that touches a tip vertex is kept past the height-jump limit; a triangle that a tip move would turn over in plan is dropped and the surface is walked again with that seam left where it was, at the root's heights (`ORBIT_TIP_DEMOTION_WALKS`, `ORBIT_TIP_FOLD_AREA`);
   - a build with a seam callback no longer runs `smoothContourChainHeights` and orients every triangle normal upward in `surfaceNormals`; builds without one are unchanged;
   - new exports `OrbitTipSeam`, `ORBIT_TIP_SNAP_CELLS`, `ORBIT_TIP_ON_ROOT_CELLS`, `pickOrbitTipSnaps`, `ORBIT_CONTINUATION_STEP_LIMIT`, `continueOrbitCycleAlong`, `orbitChildSeamHeights`, `orbitCycleMultiplier` and `orbitContactRoot`, and an import of `continueCycle`, `cycleHasLowerPeriod` and `CYCLE_BRANCH_JUMP_LIMIT` from `src/app/hybridEdge.ts`.
3. `src/sims/logistic-mandelbrot/kernel.test.cjs`: ten new tests after "selfTest passes", titled "a period-doubling seam away from the root keeps the child's own cycle, not the parent's", "the contact root is found where the child's tip meets the parent at the parent's heights", "tip snaps move the nearest seam on each side onto the root, or only set its heights when one is on it", "seam vertices keep the located heights unsmoothed, and the seam mesh stays sound", "a seam fold does not turn a vertex normal down or give a triangle mixed-sign normals", "a seam moved onto its root closes the child onto the parent there and nowhere else", "locating seams alone makes the same seam calls as a full build and builds no mesh", "a triangle touching a tip seam vertex is kept past the height-jump limit, and the same triangle without the tip is dropped", "a child seam continuation keeps to its own cycle instead of jumping to another of the same period" and "a tip move that would fold the child sheet over itself keeps the seam in place at the root's heights". No existing test changes.

## Constraints

- Cloud mode is untouched: frames and layout counters as today.
- The points are untouched: sampled, placed and culled as today, so every point counter at both tiers keeps its value.
- Card 211's refinement stays: no change to the refinement band, error bound, depth or leaf budget.
- Card 216's mesh stays conforming: no T-junction, no duplicate triangle, no edge used more than twice.
- `src/app/hybridEdge.ts` does not change.
- The pale band where the light slice crosses the sheets is designed and stays as it is.
- No URL flag, no parameter, no new canvas attribute, no default, preset, kernel schema or `SimKernel` change.
- The sheets' depth and blend state, the ground pass and the point pass are not touched; card 217's view from below stays as landed.
- Do not edit any frozen test. The frozen assertions this card moves are listed under "Frozen tests this card supersedes"; they are superseded by name, not edited.
- Run everything in the foreground and write the envelope as the final action. No release, no push, no publish.

## Checks

- red: HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts
- green: npm run verify

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. **Frozen suite.** The verifier runs `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts` on the candidate: 8 passed, 0 skipped (about ten minutes). The worker runs it too and reports its result, but the verifier's run decides. Poses are reached through the page's own input handlers, with no camera hook: wheel events, an orbit drag and a Shift-drag pan, to the closest zoom the page allows (distance 0.35). Each pose asserts the camera azimuth and distance the page reports, and each judged frame carries a landmark witness that fails when part of the input is skipped. Case 1 reads the mesh the page itself builds, desktop and tablet. The eight tests are eight cases:
   (1) Mesh truth at the roots. (1a) At every seam vertex further than 2 cells from a root, the child sheet's heights are within 0.02 of the child's own cycle, which the test finds for itself: it starts from the attracting cycle at a grid cell within 8 cells and walks it to the seam in 512 uniform steps. At least 400 seams are judged on desktop and 300 on tablet, and none may be off. The walk is first shown to arrive on the right cycle at two inputs where a single solve lands on another. (1b) At each of the 32 contact roots the suite lists, a child vertex lies within 0.05 cell of the root and carries the parent's heights there within 0.005 at every rank. (1c) No vertex normal points down and no triangle has vertex normals of mixed vertical sign. (1d) No duplicate triangle, no edge used more than twice, no T-junction; a control mesh shows the detector finds one of each. (1e) Triangles 788,593 on desktop and 550,454 on tablet, and every point, layout, cloud and band counter keeps card 215's value.
   (2) Flat diagnostic, the column is gone: in boxes where today's build stands a wall between the two sheets (two at the c = -0.75 ridge and one at the c = -1.25 root on desktop, two at the c = -1.25 root on tablet) at most 2% of pixels are sheet (luma at least 100); and card 216's slab limits hold at the ridge (at most 600 pixels on desktop, 1,500 on tablet).
   (3) Flat diagnostic, the period-3 sheet beside c = -0.125 + 0.65i on desktop: on rows 320 and 360 of the frame the stem that hangs from the period-1 sheet is at least 8 and 11 pixels wide (it reaches its parent) and at most 60 (no column).
   (4) The picture elsewhere, against landed hybrid's fingerprints at the desktop opening, cusp 6x, cusp 11x and bulb 6x and the tablet opening and cusp 6x: mean luma within 0.985 to 1.003 of landed, lone bright pixels within 0.97 to 1.04 (both card 215's bands), every 6 by 6 tile within 0.9 to 1.04 (card 216's band) except at the three cusp poses, where the columns that stood in those tiles are gone and the band is 0.83 to 1.07 (desktop cusp 6x), 0.9 to 1.07 (desktop cusp 11x) and 0.88 to 1.12 (tablet cusp 6x). The same test saves the lit frames at the five root poses for the look pack and asserts only their poses.
   (5) Card 211's rim roughness on the flat diagnostic, its four rectangles and its measure: cusp 6x at most 1.24, cusp 11x 1.16, the fork 1.12 (all card 211's) and the bulb rim 1.14 (card 211: 1.1).
   (6) Cloud mode unchanged: card 215's five desktop cloud frame hashes and the cloud layout counters.
   (7) Geometry switched to cloud and back in the panel without a reload, as cards 215 and 216 froze it: after the switch to cloud the page reports cloud geometry, the cloud layout counters, none of the four hybrid-only attributes and the cloud opening frame hash; after the switch back the counters equal case (1e)'s and at most 2,000 pixels differ from the frame before the switch.
   (8) The hybrid opening on desktop and tablet and, from card 217, the desktop grazing pose just above the plane and the desktop opening with opaque sheets, each equal to the reference's hash on any of up to three cold loads.
   An exact hash of a hybrid frame passes when any of up to three cold loads matches; the suite does the loads itself and prints every hash it read (Readiness review). Zoomed poses are judged by counts and ratios only.
   Baseline on `dev`: 5 tests fail (cases 1, 2, 3, 7 and 8) and 3 pass (cases 4, 5 and 6, which hold what must not change).
2. **Regression.** The verifier runs `npm run verify` (exit 0) and the commands in Regression below with their stated expectations.
3. **Scope and port.** The verifier reads `git diff --name-only <dispatch base> HEAD` and `git status --porcelain --untracked-files=all`: only the three paths in Intended path claims change, apart from the dispatch's own `state/` evidence. Then, with the candidate's changes in place, `git hash-object` prints these ids, which are the three files with the reference applied to `dev`:
   - `src/app/orbit3d.ts`: `0f94d5fcff696c2611eaedad9d59d8757d34587c`
   - `src/app/orbitSurface.ts`: `8f73987f2fe0d6a8557e2068f18ad4997b11f5e3`
   - `src/sims/logistic-mandelbrot/kernel.test.cjs`: `7cf72cefa1a84ca561cd79480ff9b45a83a2977c`
   Other observations go in `additional_findings`.
4. **Look pack.** The frozen run leaves `test-results/hybrid-roots-219/hybrid-219-frames/{flat,hybrid,rough,cloud}/`. The verifier opens `hybrid/desktop-root125.png` beside `root125-lit.png` and `operator-column.png`; `flat/desktop-root125.png` beside `root125-flat.png`; `hybrid/desktop-ridge.png` beside `ridge-lit.png` and `operator-road.png`; `flat/desktop-p3stem.png` beside `p3stem-flat.png`; `flat/desktop-ridge.png`, `flat/tablet-root125.png` and `hybrid/tablet-root125.png`; and `hybrid/desktop-opening-load1.png`. Each of the four reference images is a crop of the same pose's frame enlarged twice, today's build on the left and the reference on the right: `root125-lit.png` and `root125-flat.png` are the region of the desktop root125 frame from device pixel (940, 680), 520 wide and 320 high; `ridge-lit.png` is the region of the desktop ridge frame from (930, 400), 900 by 620; `p3stem-flat.png` is the region of the desktop p3stem frame from (1240, 180), 400 by 320. The verifier answers, one sentence each: at the c = -1.25 root, is the column between the period-2 sheet and the period-4 sheets gone on desktop and on tablet, in the flat frame and in the lit one; at the c = -0.75 ridge, is the curtain of vertical stripes beside the root gone; is the period-3 stem one solid strand that runs up into the bulb, with no column around it; at the opening, is any sheet missing, holed or torn. A defect named in Visual goal FAILS the stage even when every number passes. This list is the whole of the visual judgement; anything else goes in `additional_findings`. What the words mean in these frames, each checked on the reference build and on today's before this card was frozen:
   - The **column** is a wall of sheet standing between two sheets beside a root. In the flat frame it fills the space between them from edge to edge, as on the left of `root125-flat.png`, where the reference shows two sheets crossing at one point with background either side. In the lit frame it is the wide translucent block crossed by stripes on the left of `root125-lit.png`. At the ridge it is the ribbed curtain of bright vertical stripes on the left of `ridge-lit.png`. The pale shape on the right of that image, wide at the bottom of the frame and narrowing to a point under the bulb, is the period-2 sheet itself running to its root; the curtain hid it, and it is not a column.
   - A **hook** is the step-shaped notch of child sheet beside a root, at the top right of the reference half of `root125-lit.png` and `root125-flat.png`. A **needle** is a thin strand of child sheet running to a root. The two small dark lobes at the bottom corners of the reference half of those two images are background showing between the sheet and a needle that runs out to the corner; they are not holes. All of these are on the reference, are named non-goals and are not the column.
   - The **stem** is the solid strand on the right of `p3stem-flat.png` that runs from the bottom of the frame up into the pale oval, which is the period-3 bulb seen from underneath; it is 15 to 17 device pixels wide where case 3 measures it and widens toward the bottom, with a brighter strand inside it. Today's build shows a column about 177 pixels wide there with a thin strand inside that breaks into dashes; that strand is today's stem and does not count as the reference's.
   - **On both builds, and not a defect:** the pale teardrop at the c = -1.25 root (the period-2 bulb seen through the sheet); the dotted vertical line of points under the bulb in the ridge frames and the row of specks along the horizon; the purple loops and specks in the stem frame, which are cloud points; the pale band where the light slice crosses the sheets.
   - The **dashed line** of the operator's screenshots is not a separate question here: the frozen suite judges its cause on the mesh (case 1c) and the verifier is not asked to find it in a frame. On today's half of `root125-lit.png` one bright bent line crosses the column and is absent on the reference's half; that it is the dashed seam was not checked against the mesh.
5. **Look after landing (orchestrator; the operator's own look is at hand-back).** This criterion is not due before landing: the verifier records it as the orchestrator's obligation and does not judge it, and it does not hold back the verifier's verdict. Served from a look worktree, the orchestrator looks at hybrid on a live page at the operator's two views, the c = -0.75 ridge, the c = -1.25 root, a period-3 root, the cardioid cusp and the opening, on desktop and at the tablet viewport, beside the same views of the build before this card, and records the verdict in the run log. An adverse look is parked for the operator, who decides whether to repair or revert.

Named non-goals, repeated at hand-back:
- **The hooks and needles.** Beside each root the child sheet is still drawn a little past its own true outline, as thin hooks, and from the cusp side the far sheets end in thin needles running to their tips (up to 3.6 cells past the outline at closest zoom beside c = -1.25). The sheets share one edge field, which near a contact follows the parent's outline, so the child is not cut at its own. The operator saw them on the trial ("obviously the red bits are uindesirable but lets see what it comes out like"). Cutting each sheet at its own outline is the next card.
- **Seams that keep the parent's heights.** 8 of 742 seams on desktop and 11 of 573 on tablet, each on a root or within about a cell of one, cannot be continued on the child's own cycle (it runs into the parent's there) and keep the parent's heights, as every seam did before this card.
- **The pale band** where the light slice crosses the sheets is designed (`SPLAT_LIGHT_SLICE`) and unchanged.
- **Points and the cull beside the real axis**, as card 216 left them.
- **Mesh blemishes this card does not remove:** triangles wound the other way from their neighbours (860 on desktop and 623 on tablet; `dev` has 850 and 617), none of which folds over a shared edge on either build; triangles of no area where two seams land on one root (248 and 121; `dev` 55 and 4), which draw nothing; and a few vertical triangles away from the tips (27 and 0, the tallest 0.06 in orbit height; `dev` 96 and 6, the tallest 0.34).
- **Very tall windows.** The sheets' refinement follows the window's height, so the triangle count does too: 788,593 at 1440 by 900, 912,411 at 2560 by 1440 and wider, and 1,124,158 in a 1440 by 2560 portrait window, at device pixel ratio 2 (`dev` reads 245 to 249 fewer at each). In a portrait window about 3,000 CSS pixels tall (1000 by 3072) `dev` and the reference both reach `ORBIT_SURFACE_TRIANGLE_LIMIT` (1,199,999) and stop about a sixth of the grid short, so neither draws the sheets above Im c = 0.65. This card does not change that. Its seam walk still locates the seams in the undrawn part, which changes nothing drawn.

### Frozen tests this card supersedes

The fix changes the sheet mesh, so every exact hash of a hybrid frame and the triangle count move, and the measures card 216 took along the column's own outline have nothing left to measure. With the operator's yes to this card as it stands (Decided), the six frozen tests below are superseded by name and replaced by cases of this card's suite; the old files are not edited, and from this card on they are run with the `--grep` shown in Regression.

- **Moves, and takes this card's value:** the triangle count (788,348 to 788,593 on desktop and 550,209 to 550,454 on tablet, in card 216's counters test and its Geometry-switch test); the four frame hashes (the desktop and tablet openings, the grazing pose and the opaque opening); the tile band at the three cusp poses (criterion 1, case 4); card 211's bulb-rim limit, 1.1 to 1.14; and two counts of poses judged (three flat root poses become four, two lit root frames become five).
- **Dropped, with another measure in its place:** card 216's sliver count at the ridge and at the c = -1.25 root (its box straddled the column, and with the column gone the box sees background through the sheet) and its thin-strip count at the c = -1.25 root (built round the column's edges), both replaced by case 2's column share at the same poses; and the measures of card 216's normals-diagnostic test (its witness and its missing-row, travel, jump and step-sum limits), whose flank edge was the column's own edge, replaced by case 1c's normals read on the mesh. This card's suite takes no normals-diagnostic frame.
- **Everything else** those six tests assert lives on in this card's suite with the literal it had, among them card 216's slab limits, the mean-luma and sparkle bands, card 211's other three roughness limits, every point and layout counter, the cloud hashes and the pose readings.

The row-by-row map is `state/uat/hybrid-bands-20261221/spec219/supersede-map.md` in the primary checkout.

- `e2e/hybrid-seams-216.contract.spec.ts`: "cases 1 and 3: flat diagnostic, the ridge at c = -0.75 (desktop, tablet) and the c = -1.25 root (desktop) carry no slab and no sliver" (replaced by case 2, which keeps its slab limits), "case 2: normals diagnostic, the flank of the period-2 sheet at the c = -0.75 ridge has no stepped teeth (desktop, tablet)" (dropped; case 1c judges the normals on the mesh), "cases 4, 5 and 7: hybrid cold load, counters, the opening frame on any of up to three loads, and the picture against landed hybrid" (cases 1e, 4 and 8), "case 8: switching Geometry in the panel without a reload rebuilds hybrid as a cold load does" (case 7) and "case 9: from above, carried forward from card 217: the grazing pose just above the plane and the opaque-sheet opening, each matched on any of up to three cold loads" (case 8).
- `e2e/hybrid-edge-211.contract.spec.ts`: "sheet outlines in the flat diagnostic are smooth at the cusp end 6x and 11x, the fork and the bulb rim" (case 5; the bulb-rim limit moves from 1.1 to 1.14, the reference reading 1.128, because the child's own outline now shows where the column hid it and the hooks roughen it).

## Regression

From the repo root after `npm run verify`, the verifier runs:

1. `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts` (criterion 1).
2. `HYBRID_217=1 npx playwright test -c e2e/hybrid-under-217.config.ts --grep "pose witness|sheets show from below|from above unchanged, cloud"`: expected 4 passed. Card 217's cases that neither card 216 nor this card moves: sheets still show from below, and cloud is unchanged from above and below.
3. `HYBRID_216=1 npx playwright test -c e2e/hybrid-seams-216.config.ts --grep "case 6: cloud mode"`: expected 1 passed. Card 216's other five tests are superseded above.
4. `HYBRID_215=1 npx playwright test -c e2e/hybrid-drop-215.config.ts --grep "cloud mode is unchanged|no point is lost"`: expected 2 passed.
5. `HYBRID_212=1 npx playwright test -c e2e/hybrid-cull-212.config.ts --grep-invert "frame time"`: expected 5 passed.
6. `HYBRID_211=1 npx playwright test -c e2e/hybrid-edge-211.config.ts --grep-invert "frame time|sheet outlines in the flat diagnostic are smooth"`: expected 4 passed.
7. `HYBRID_210=1 npx playwright test -c e2e/hybrid-light-210.config.ts --grep-invert "frame time"`: expected 5 passed.
8. `INSIDE_OUT_CYCLING=1 npx playwright test e2e/inside-out-cycling.contract.spec.ts --output=test-results/inside-out-cycling-98`: expected 4 passed. The `--output` folder is required: this suite uses the default Playwright config, which clears its output folder at start. That config reuses any server already listening on port 5173, so the verifier confirms the port is empty first or sets `CI=1`, which turns the reuse off.
9. `node --test src/sims/logistic-mandelbrot/kernel.test.cjs`: expected exit 0, 57 tests passing. It needs the `.test-build` folder that `npm run verify` creates, so it runs after verify.

Suites 2 to 7 read each frame once. If the only failed assertion in one of them is an exact hash of a hybrid frame, the verifier runs that suite again, up to two more times, and one run with every selected case passing is the pass; the verifier records each run. Any other failure, or three runs that each miss, fails the criterion.

`--grep-invert "frame time"` leaves out the one host-timed case of each earlier suite. This card times nothing.

## Contract test

- **Test file:** e2e/hybrid-roots-219.contract.spec.ts
- **Assertions digest:** sha256:c1db6d1acd374f59275adb92624703f431876f9ec2fec5228f937fbdbf4eae6e
- **Oracle command:** `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts`
- **Oracle proof:** see Readiness review.

## Out of scope

The hooks and any cut of a sheet at its own outline; the pale band; the row mapping of the points and the cull; deep zoom; the default geometry mode; frame-time targets; the CPU fallback's defaults; a look on a real phone or tablet; publishing.

## Budget

- **Worker wall-clock:** 60 minutes
- **Verifier wall-clock:** 150 minutes
- **Spend basis:** 13M per attempt including cached reads, about 2.5M worker (the diff read, one browser suite, verify) and 10.5M verifier (eight browser suites, the diff and the look pack); card 216 recorded 1.8M and 9.0M for one suite fewer and a diff half the length. 39M default loop allowance for one dispatch and its fix rounds. `Recovery attempts` is the ceiling on fresh worker dispatches across diagnosed requeues, each bounded by the same per-attempt basis and by the repo's daily token cap; whichever limit is reached first stops the stage. Preparation recorded separately.

## Dispatch envelope

Write `state/envelopes/219-hybrid-roots.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command, exit status and pass/skip counts, the case JSON lines the suite prints, the three `git hash-object` ids of criterion 3 and the look-pack path. No missing evidence may pass.

## Family-specific notes

Headless Chromium needs `--use-angle=metal --enable-gpu` (the configs add them). This card's suite starts its own dev server on 127.0.0.1:5319; the earlier hybrid suites use 127.0.0.1:5312 (card 216's uses 5316) and the inside-out suite 5173. Run each in the foreground, one at a time. Stop only servers your seat started. The run worktree has no `public/baked`; do not link one, the frozen literals are of the live build. Nothing here is timed, so a slow run is not a failure.

Worker: apply the reference, read it, then run `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts` and `npm run verify`, and nothing else from Regression; the earlier suites are the verifier's.

## Readiness review

- **Base red:** on the preparation branch at `735a0f3c6`, whose `src` is `dev`'s at `142c20aa3`, `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts` exits 1 in 655 s: 5 failed, 3 passed, 0 skipped. Each red test fails first on the fault itself and no pose witness or counter guard is among the failures:

  | Case | First failing assertion | Read on `dev` |
  |---|---|---|
  | 1 | desktop 1a, seams off the child's own continued cycle | 459 of 459 judged, the worst 0.49 in orbit height (tablet 310 of 310); then 1b at 17 of 32 roots on desktop and 20 on tablet, 1c with 1,420 mixed and 633 downward normals on desktop and 1,079 and 453 on tablet, and 1e's triangles, 788,348 and 550,209 |
  | 2 | desktop ridge, share of the column boxes showing sheet | 1.0, in every box on both tiers |
  | 3 | stem width on row 320 against the no-column bound of 60 | 177 |
  | 7 | drawn counters after switching back to hybrid | triangles 788,348 |
  | 8 | desktop opening hash | `80db441f...` on three loads |

  Cases 4, 5 and 6 pass on `dev`; they hold what must not change.
- **Reference green:** the same test at the same digest, pointed with `HYBRID_LEVERS_PORT=5383` at the reference branch served at `3c530e467`: 8 passed twice, in 565 s and 563 s, every printed reading equal between the two runs but the desktop cusp 11x ratios in the sixth decimal. The longest test takes 2.7 minutes against the config's 600 s. Readings on the reference: 1a, 0 of 459 seams off on desktop and 0 of 310 on tablet, none needing a second start; 1b, 32 of 32 roots on both tiers, the furthest tip vertex 0.047 cell from its root (the tablet 3 to 6 root at -0.1157 - 0.8380i; every other within 0.036); 1c and 1d, zero; column share 0 in every box; slab pixels 13 and 519; stem widths 15 and 17; roughness 1.156, 1.107, 1.066 and 1.128; tiles as in the table below. Table, logs and the hash study: `state/uat/hybrid-bands-20261221/spec219/` in the primary checkout (`proof-table.md`, `base-red.log`, `ref-green-f1.log`, `ref-green-f2.log`, `hashstudy-final/`).

  | Pose | mean | lowest tile | highest tile | sparkle | tile band |
  |---|---|---|---|---|---|
  | desktop opening | 0.9925 | 0.934 | 1.000 | 1.019 | 0.9 to 1.04 |
  | desktop cusp 6x | 0.9872 | 0.846 | 1.043 | 1.032 | 0.83 to 1.07 |
  | desktop cusp 11x | 0.9877 | 0.924 | 1.045 | 1.025 | 0.9 to 1.07 |
  | desktop bulb 6x | 0.9912 | 0.928 | 1.000 | 1.004 | 0.9 to 1.04 |
  | tablet opening | 0.9984 | 0.996 | 1.005 | 1.012 | 0.9 to 1.04 |
  | tablet cusp 6x | 0.9957 | 0.939 | 1.088 | 1.016 | 0.88 to 1.12 |

  The closest readings to a limit: the desktop cusp 6x mean, 0.9872 against 0.985; the same pose's lowest tile, 0.846 against 0.83; the bulb rim, 1.128 against 1.14. Each repeated to the fourth decimal across the two runs and the earlier reading.
- **The hashes:** three cold loads of each hashed frame on the reference. The tablet opening, the grazing pose and the opaque opening read one hash each on all three. The desktop opening read `d77af953...` on two loads and `61409bfd...` on one, 65 pixels apart; the frozen hash is the first, and both green runs matched it on their first load. Case 8 does up to three loads and passes on any match. A run in which all three miss is possible and was not seen; if case 8 ever fails with `61409bfd...` on all three desktop loads and nothing else red, that is this known wobble of the points, a harness matter for the orchestrator, and not a fault of the candidate.
- **Bounds this card moves, each named to the operator before queueing:** card 211's bulb-rim roughness limit, 1.1 to 1.14 (the reference reads 1.128; `dev` 1.051); card 216's tile band of 0.9 to 1.04 at three poses, to 0.83 to 1.07 at the desktop cusp 6x, 0.9 to 1.07 at the desktop cusp 11x and 0.88 to 1.12 at the tablet cusp 6x, where tiles lose the columns that stood in them and gain the needles and hooks (the upper bounds therefore freeze the hooks' brightness, and a later cut of each sheet at its own outline will move them again); the triangle counts and the four hashes; card 216's sliver, thin-strip and normals-flank measures, dropped as measures of the column. New on this card: the column share of at most 2% and the stem widths. Unchanged: card 216's slab limits, the mean and sparkle bands and card 211's other three limits. The operator's "A yes lets o that" answers the question that named the bulb-rim limit, the three bands, the counts and the hashes.
- **Pose witnesses, negative checks:** the trial build with its tips switched off (`?tip=0`, the spike branch on port 5382) fails case 1 on 1b alone among the mesh checks (24 of 32 roots on desktop, 23 on tablet) and on the triangle count, and fails case 3's floors with stem widths 2 and 6 against 8 and 11; so 1b and the stem floors are what hold the child to its parent, and 1a passes there, as it should. Case 1a's own walk is shown, inside the test, to reach the right cycle at the two inputs where a single solve lands on another (multipliers 0.66819 and 1.24612, where one solve reads 2.004 and 30.3). Case 1d's detector finds one duplicate, one overused edge and one T-junction in its control mesh. The witness readings of the five root poses are the same on `dev`, the reference and the tips-off build. Dropping each input of the two poses new on this card (tablet root125 and desktop p3stem) fails that pose's witness; this was run on the trial build through an exploration harness and not repeated on the final reference, whose poses and witnesses read the same. Not shown: no build exists whose seams sit on a wrong cycle of the right period, so 1a's red on that fault rests on its controls and on `dev`'s 459.
- **The reference:** local branch `ref/hybrid-roots-219`, commits by Claude Opus 5.5 on `dev` at `142c20aa3`, cleaned from the trial the operator saw (its query switches, its change to `src/app/hybridEdge.ts` and its debug globals are gone): the fix (`6e48fa0b3`), its unit tests (`4ab7cc390`), the seam-only first pass that replaced a throwaway first build (`925721944`), the tip triangles kept past the height-jump limit (`cf7b5b870`), the exact row inverse (`c69ab7355`), the stepped continuation (`2e84a412a`), the fold guard (`1823899dc`), the picker test (`79d155360`) and the two regressions asserting their results unconditionally (`3c530e467`, test only). `npm run verify` exit 0 at `3c530e467` (721 tests, 545 passed, 176 skipped; the kernel test file 57 of 57). The diff on this card is `git diff 142c20aa3 3c530e467 -- src`; applied to `dev` at `142c20aa3` it gives the three file ids of criterion 3 and leaves `src/app/hybridEdge.ts` at `8a59ad6661177e4c31eb79ff3dde2654379c57bf`. Measured on the served build at the 768, 512 and 192 grids (1440 by 900, 1366 by 1024 and a phone viewport, device pixel ratio 2):

  | | desktop | tablet | phone |
  |---|---|---|---|
  | contact roots found of those expected | 32 of 32 | 32 of 32 | 30 of 30 |
  | roots where a child rank stops short of the parent | 0 (largest gap 5.2e-8) | 0 | 0 |
  | closest pair of roots, in cells | 17.1 | 11.4 | 6.7 |
  | seams moved onto a root, and the smallest distance from one of them to any other root | 49, 17.1 cells | 48, 11.1 cells | 44, 5.9 cells |
  | triangles at moved tips that the move turns over in plan | 0 of 550 | 0 of 641 | 0 of 502 |
  | points, layout and cloud counters against `dev` | equal | equal | equal |

  The mesh at `925721944` is byte for byte the trial's at desktop and tablet; `cf7b5b870` adds 4, 18 and 35 triangles at tips that the trial left open (two roots on the tablet grid and two on the phone grid stopped 0.25 to 0.45 short of the parent, because the triangles touching the tip were dropped by the height-jump limit); `2e84a412a` changes heights at 44, 50 and 86 vertices beside roots. Cloud mode's counters and frames are `dev`'s. Notes, scripts and dumps: `state/uat/hybrid-bands-20261221/ref219/` in the primary checkout.
- **Two independent reviews of the reference, both "not safe to port as is", and why the card proceeds.** GPT-6.1 Sol, the verifier's family, read the diff adversarially and read-only, twice (`review-sol.log` and `review2-sol.log` in that folder).
  - The first read, of `cf7b5b870`, found that a single Newton solve could carry a child's seam cycle onto another cycle of the same period (a constructed period-6 input), that a tip move could fold a sheet in a constructed 4 by 3 mesh, that the seam walk and the build part company if the triangle limit is reached, that the unit tests did not protect the wiring, and that the row inverse was a third of a cell off beside the real axis. The four commits after `cf7b5b870` answer it.
  - The second read, of `79d155360`, passed the row inverse and the wiring and still said not safe: (1) the stepped continuation tries the whole segment first and accepts it when the cycle point moves less than 0.02, and a constructed period-3 input beside c = -1.75, where two cycles lie closer than that, lands on the wrong one; (2) the fold guard, when it fires, leaves that side's seam where it was at the root's heights, so the child stops one seam short of the root there; (3) a triangle turned over by a rounding-sized plan area passes the guard and keeps the tip exemption; (4) the continuation's regression test passed when the continuation returned nothing.
  - No code changed after the second read; the orchestrator decided each point on its measured reach in the shipped builds. (1) Every child continuation the served build made at the three grids was recomputed offline by a dense walk of 1,024 and 4,096 uniform steps from the same seed (`r7/dense.mjs`, `r7/dense.log`): 732 of 734 on desktop, 561 of 562 on tablet and 285 of 286 on the phone grid agree within 1e-6, and the other four, seams lying on a real-axis period-doubling root, within 5.5e-5; the same walk run on the reviewer's two inputs arrives on the reviewer's cycles, so it is not fooled where one solve is. The constructed case does not occur at these grids, and case 1a of the frozen suite checks every judged seam against its own dense continuation. Other grids and window sizes were not measured. (2) and (3) The guard never fires at the three grids, and the meshes are byte for byte the same with it and without it; the triangle of point (3) is the one the tip exemption keeps by design when the root lies a rounding error to the other side of the line, so the sign of that area changes nothing drawn. The guard is described on this card as what it does when it fires. (4) Fixed in the test-only commit. The limits that remain are under "Named non-goals".
- **Seams that keep the parent's heights:** the continuation gives up at 8 of 742 seams on desktop, 11 of 573 on tablet and 7 of 293 on the phone grid, each on a root or within about a cell of one, where the child's cycle runs into the parent's (`r7/nulls.log`). On a root the two sets of heights are the same. There the child's own heights differ from the parent's by at most 0.09 in orbit height on desktop (a 3 to 6 seam) and 0.31 on tablet (a 1 to 5 seam about a seventh of a cell from its root), and by nothing drawn wherever the tip rule has already given that seam the root's heights.
- **Build cost:** timed at `925721944` with the load average at 31 to 35, three loads of each build alternating: the surface build's median was 2,893 ms against `dev`'s 2,903 on desktop and 2,112 against 1,953 on tablet, inside the 15% spread between rounds. The seam walk is about 45% of a build pass on desktop and 37% on tablet, and the build pass is shorter by about as much because it finds every seam already located. The stepped continuation that came later could not be timed cleanly on the busy host; the walk's share of the build did not change. Nothing on this card is timed.
- **Looks by the orchestrator before queueing:** stills only, each opened from the reference and from `dev`. The four card images: on the reference half the column is gone at the c = -1.25 root in the lit and the flat frame, the curtain is gone at the ridge and the period-3 stem is one solid strand into the bulb. Full frames of the kind criterion 4 names, from a run of case 2 against the reference and from the base-red run: in `flat/desktop-ridge.png` `dev` shows a block of sheet about a third of the frame wide between the two sheets and the reference shows the period-2 sheet narrowing to the root with background either side; `flat/tablet-root125.png` on the reference shows the pinch, with a notch and two barbs of child sheet beside it (hooks); the desktop opening at the frozen hash shows every sheet whole. Whatever is on both builds and could be read as the defect is named in criterion 4. The tile crops at the three cusp poses show why those bands move: `dev`'s translucent columns leave the falling tiles, and needles and hooks enter the rising ones. Six of the twenty before-and-after crops of the last code change (`ref219/r6/`): nothing moves at viewing distance (96 pixels on the wide frame), and close up strands narrow and tips close. Not looked at before queueing: the live page in motion and the lit tablet frames, which are criterion 5's.
- **The triangle limit (the first review's third point):** measured rather than argued, after the second review pointed out that the count follows the window's height and not the grid alone. The figures are under "Very tall windows" in the named non-goals: the limit is reached only in a portrait window about 3,000 CSS pixels tall at device pixel ratio 2, `dev` reaches it in the same window, and the one tip the reference's seam walk then leaves open lies in the part neither build draws (`r7/run7b.log`, `r7/cap-1000x3072.png`). At 1200 by 1600 the reference has 32 of 32 roots closed and the fold guard does not fire.
- **Not frozen:** the phone grid (measured above, not in the suite); the hooks and needles; frame time; other window sizes.
- **Without `public/baked`:** every literal was read from builds with no baked cloud, as a seat's worktree has none. The frozen hashes are of the live build on this Mac's GPU; a seat on other hardware would fail the hash cases.
- **Seat and device:** the Sol seat runs on the same Mac and GPU as these readiness runs, with its browser at scheduling priority 20. Nothing this suite decides is timed. The tablet viewport is desktop Chromium emulation; it says nothing about a real iPad.
- **Preparation and dispatch base:** the card, the frozen test, its config, the reference diff and the images reach `dev` in preparation commits before the stage is queued, and the stage is dispatched from the `dev` commit that holds them. Criterion 3's diff starts at that dispatch base, so preparation is outside it.
- **`autometta card-test`:** TBD
- **Cold read:** TBD
