# Stage card 215-hybrid-drop: Hybrid mode stops carrying the points its sheets hide

## Metadata

- **Authored:** 2026-12-20
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** high
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/215-hybrid-drop
- **Dispatch:** serial
- **Requires GUI:** true
- **Worktree dependencies:** local-copy
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** Opus works this because it is a bounded port (about 100 spike lines in the hybrid build of `src/app/orbit3d.ts`) with a green reference and exact counters to hit; it does not need the frontier tier. Sol 6.1, the other family, judges from the browser suite, the diff and the look pack, as it did on cards 210 to 212. The operator asked for a cross-family pair at no more than high effort.
- **Open decisions:** none
- **Decided (operator):** after the 2026-12-20 spike, "lets just card up the change and work out what to do with the bulbs, i.e. we dont need all of them as surfaces, just optimise so we get the cloud detail." His brief for this card: compact the idle fully covered slots out of the point buffers in hybrid mode; freeze counters, not frame time; state a tolerance for the dust that differs; cover the Geometry switch back to cloud without a reload and the tablet tier; hybrid stays opt-in with no default changes; no iPad look for now. On the run: "once carding is finisged run in /yolo with 48 hour lease and high cost tollerance". On the dust (2026-12-20, about 17:54Z), shown that the drop renumbers the slots and on this Mac's GPU removes about a fifth of the faintest chaotic dust at the desktop tier, and offered the alternative of carrying each point's old slot number for the hash (pixel-identical, about 48 MB of the 174 MB saving, a change to the shared point shader): "lets land as carded please run. I've freed up some gpu for you to run." So the drop lands as the spike has it, with the dust tolerance of criterion 1 (d).

## Surfacing concern

Hybrid mode builds the same point layout as the cloud and then lets the sheets hide what they cover (card 212). At the desktop opening it uploads and submits 17,447,088 points every frame, of which 11,527,863 have a weight above zero. Of the rest, 5.44M sit in 680,003 "idle replaceable" slots: slots whose every row is fully covered by a sheet of its own period, which the band and cloud re-use did not take, and in which every row is hidden or at weight exactly 0. They draw nothing in any state (a zero weight is zero energy in every draw mode), yet they cost 174 MB of point buffers and a vertex-shader visit per point per frame. The tablet tier (512 grid) carries 89,598 such slots, 716,784 of its 2,537,680 points.

The 2026-12-20 spike (`docs/plans/2026-12-20-hybrid-drop.md`; commit `8b23bb4f1`, flag `?hybridSpend=drop`) compacts those slots out of the uploaded cloud. A reference build with the drop always on was measured on both tiers on 2026-12-20: every layout counter is exact and repeats from load to load, points with weight above zero and triangles do not move, cloud mode is byte-identical, and the 210, 211 and 212 suites pass every pixel and counter case.

**The dust is not equal.** The point shader culls a faint chaotic point by a hash of its slot index, and the spike assumed that renumbering the slots would light a different but statistically equal set of grains. It does not on this Mac (headless Chromium on Metal). The GPU's `sin` loses precision as the slot index grows: above about 262,144 the hash takes only a handful of values and a faint slot is kept far more often than its weight says, so landed hybrid already draws several times the faint dust its weights intend at the desktop tier. Compaction moves the surviving slots to lower indices, where the hash is fairer, so fewer faint grains are lit. Measured at the desktop tier against landed hybrid: mean luma 0.4% to 0.7% lower at every pose, a dust-only tile up to 7% lower, 99.1% or more of pixels within 16 levels, the count of lone bright pixels within 2%. At the tablet tier, where slot indices stay low, there is no measurable change. In 2x crops the picture reads the same. The change runs one way, towards less dust, and this card states a tolerance for it; it does not fix the hash.

## Objective

In hybrid mode, with no flag, the point buffers hold only slots that can draw: the idle fully covered slots are compacted out at build time, the hybrid picture reads the same within the stated dust tolerance, and cloud mode is untouched. `HYBRID_215=1 npx playwright test -c e2e/hybrid-drop-215.config.ts` shows it.

## Visual goal

The operator's words on landed hybrid at his desktop: "oh wow that sa lot better! I like it." This card must leave that picture alone to the eye. Target: `docs/plans/assets/2026-12-20-hybrid-drop/cusp6x-rim-drop-x2.jpg` against `cusp6x-rim-base-x2.jpg`, and `opening-drop.jpg` against `opening-base.jpg`: the same sheets, the same outlines, the same sparkle, the faint dust a shade thinner at most. A hole, a missing sheet, a changed outline, a fringe that has visibly thinned or brightened, or a band of dust that is plainly denser or sparser than the base is a defect.

## Inputs (read these in your own context)

- `docs/plans/2026-12-20-hybrid-drop.md` and the images it lists.
- The spike's drop, as a reference to port from and never to merge: `docs/plans/assets/2026-12-20-hybrid-drop/spike-drop-8b23bb4f1.diff` (the same change as `git show 8b23bb4f1 -- src/app/orbit3d.ts`). It sits behind a flag and writes a census block; this card wants neither.
- `src/app/orbit3d.ts`: in `finaliseHybrid`, the live-cloud branch (`replaceableSlots`, the band and cloud re-use loop, the `drawnPoints` count, `packedCloud`); `applyLiveCloud` and `uploadPointBlock`; `refreshPointCount`; the point vertex shader's `cellId` lines; the point draw that sets `u_cellCount` and `u_boundaryDetailBaseCellCount`.
- `e2e/hybrid-drop-215.contract.spec.ts` and `e2e/hybrid-drop-215.config.ts`.

Do not read anything else unless you need to; keep your context lean.

## Intended path claims

1. `src/app/orbit3d.ts` for the compaction.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `src/app/orbit3d.ts`: in the hybrid build's live-cloud branch, after the sheet cull and after the band and cloud re-use, remove from the cloud handed to `applyLiveCloud` every idle replaceable slot in which no row can draw. Exactly:
   - A slot is a candidate only if it is in `replaceableSlots` and the re-use loop did not take it.
   - A candidate is removed only if every one of its rows is hidden (sample index at or beyond the sample count) or has weight exactly 0. A candidate with any other row stays. Weights here are never negative or non-finite (a tier weight times one minus a cover between 0 and 1), so "exactly 0" and the reference's "not above 0" choose the same rows. At the desktop opening 680,003 of 680,230 candidates go and 227 stay; at the tablet tier 89,598 of 89,670 go and 72 stay.
   - Kept slots keep their relative order, so each tier remains one contiguous range. The raised tier's base slot count (`boundaryDetailBaseSlots`) becomes the number of kept slots below the old base, and stays 0 when it was 0. `rowsBySampleIndex` and `slotCount` describe the kept slots.
   - It happens once per hybrid build, with no URL flag, no parameter and no new canvas attribute.

   The spike copies the attributes into new arrays. Compacting each array in place is equally acceptable (a kept slot never moves to a higher index, so a forward copy never overwrites an element it has yet to read) and holds less memory during the build; the counters are the same either way.

## Constraints

- Cloud mode is untouched: no change to the cloud build, the point budgets, either shader or any uniform.
- Hybrid stays opt-in. No default, preset, kernel parameter, kernel schema or `SimKernel` change.
- Nothing that can draw is removed. The rule above is the whole rule: the 46,921 slots the re-use loop took stay, whatever their weights, and so does every slot with a lit row.
- The drop is decided at build time from the build's own arrays, never per frame and never from the camera. No point is lost while the camera moves; the backing store stays at the device pixel ratio.
- The density hash is left alone: the shader keeps hashing the slot index, and no per-vertex attribute is added to carry the old index. Which faint dust grains are lit therefore differs from the base, within the tolerance of criterion 1 (d).
- Where the sheet cull did not run (a build with no sheet coverage) covered rows keep their weight, so the same rule removes at most slots that have no visible row at all; add no second rule for that path. The stacked fallback cloud is not compacted.
- Existing canvas attributes keep their meaning. `data-orbit3d-points`, `-slots`, `-detail-base-slots`, `-detail-points`, `-visible-points`, `-main-bound-bytes` and `-detail-bound-bytes` describe the layout as submitted, so they fall; `-peak-geometry-bytes` is summed from the submitted arrays and falls with them. `data-orbit3d-hybrid-drawn-points`, `-triangles`, `-hybrid-cloud-points` and `-band-points` do not change. `-build-bytes` is not pinned by this card.
- Keep 210's light, 211's edge and 212's cull: the pixel and counter cases of their frozen suites stay green (Regression). Do not edit any frozen test; a re-pin needs the operator's yes.
- Run everything in the foreground and write the envelope as the final action. No release, no push, no publish.

## Checks

- red: HYBRID_215=1 npx playwright test -c e2e/hybrid-drop-215.config.ts
- green: npm run verify

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. **Frozen suite.** The verifier runs `HYBRID_215=1 npx playwright test -c e2e/hybrid-drop-215.config.ts` on the candidate: 5 passed, 0 skipped. The worker runs it too and reports its result, but the verifier's run decides. Cases:
   (a) Cloud unchanged: desktop cloud frames at the five poses are byte-identical to the hashes cards 210 to 212 froze, and on desktop and tablet the cloud layout counters equal the base's.
   (b) Exact counters, hybrid, cold load. Desktop: points 12,007,064; slots 1,500,883; visible points 12,003,713; detail base slots 777,716; detail points 5,785,336; main bound bytes 199,095,296; detail bound bytes 185,130,752; and, unchanged from the base, points with weight above zero 11,527,863, triangles 754,734, hybrid cloud points 3,978,528, band points 306,984. Tablet: points 1,820,896; slots 227,612; visible points 1,813,082; detail base slots 33,258; detail points 1,554,832; main bound bytes 8,514,048; detail bound bytes 49,754,624; and, unchanged, 1,609,430, 521,846, 397,424 and 130,832. On both tiers the two bound-byte figures sum to 32 bytes a point.
   (c) While the camera spins and zooms, on both tiers, the points, visible points, slots, points with weight above zero and triangles never change, and the backing store stays at the device pixel ratio.
   (d) The picture. The hybrid opening frame is byte-identical to the reference build's on desktop and on tablet: the rule in Deliverable 1 leaves one possible layout, and that layout's opening frame repeats exactly from load to load. Against landed hybrid's frames (fingerprints frozen in the test) at the desktop opening, cusp 6x, cusp 11x and bulb 6x and the tablet opening and cusp 6x: mean luma between 0.985 and 1.003 of landed; every tile of a 6 by 6 grid whose landed mean luma is at least 2 levels between 0.90 and 1.02; the share of lone bright pixels (brighter than their 7 by 7 neighbourhood mean by more than 25 levels) between 0.97 and 1.04. This is the stated dust tolerance. It gives room on the dim side and, on the bright side, only what the reference's own readings need (reference build: mean luma 0.9929 to 0.9964, lowest tile 0.927, lone bright pixels 0.996 to 1.013 at the desktop tier; 1.000 at the tablet tier).
   (e) Geometry switched in the panel without a reload, desktop: from hybrid to cloud, the counters and the opening frame equal a cold cloud load's exactly and the hybrid-only attributes (points drawn, band points, hybrid cloud points before and after) are gone; back to hybrid, the counters equal (b) and the opening frame differs from the cold hybrid frame of the same session in at most 2,000 of its 5,184,000 pixels (measured after the same round trip: reference build 53 to 123, landed hybrid 0 to 20).
   Baseline on `dev`: (a) and (c) pass; (b) fails at points (17,447,088), (d) fails at the opening hash and (e) fails at the hybrid counters after the round trip.
2. **Regression.** The verifier runs `npm run verify` (exit 0) and the commands in Regression below with their stated expectations.
3. **Scope.** The verifier reads `git diff --name-only <dispatch base> HEAD` and `git status --porcelain --untracked-files=all`: only the path in Intended path claims changes, apart from the dispatch's own `state/` evidence. One sentence with line numbers: where the candidate slots are chosen and tested, where the kept slots and the raised tier's base count are recounted, and that nothing in it reads the camera, a URL flag or a parameter. Other observations go in `additional_findings`.
4. **Look pack.** The frozen run leaves `test-results/hybrid-drop-215/hybrid-215-frames/{cloud,hybrid}/<tier>-<pose>.png`. The verifier opens `hybrid/desktop-opening.png` and `hybrid/desktop-cusp6x.png` beside the reference images in Visual goal and answers, one sentence each: are the sheets, their outlines and the fringe as in the base images; is there any hole, missing sheet or band of dust plainly denser or sparser than the base. A defect named in Visual goal FAILS the stage even when every number passes. This list is the whole of the visual judgement; anything else goes in `additional_findings`.
5. **Look after landing (orchestrator; the operator's own look is at hand-back).** Served from a look worktree, the orchestrator looks at hybrid on a live page with the camera moving, at the opening and the cusp end 6x and 11x on desktop, against landed hybrid served beside it at the same poses (the reference images show the opening and 6x), switches Geometry to cloud and back, and records the verdict and one frame-time reading against the base in the run log. An adverse look is parked for the operator, who decides whether to repair or revert. No iPad look for now, at the operator's word.

Named non-goals, each put to the operator at hand-back:
- At the desktop tier the faintest dust is about a fifth thinner than landed hybrid's, by the mechanism in Surfacing concern. He accepted that on 2026-12-20 ("lets land as carded"). Question: does it read well on his desktop, and is the dust rule a next card?
- Frame time is not frozen (operator: "Freeze counters, not frame time"). The spike read about 5% faster.

## Regression

From the repo root after `npm run verify`, the verifier runs:

1. `HYBRID_215=1 npx playwright test -c e2e/hybrid-drop-215.config.ts` (criterion 1).
2. `HYBRID_212=1 npx playwright test -c e2e/hybrid-cull-212.config.ts --grep-invert "frame time"`: expected 5 passed.
3. `HYBRID_211=1 npx playwright test -c e2e/hybrid-edge-211.config.ts --grep-invert "frame time"`: expected 5 passed.
4. `HYBRID_210=1 npx playwright test -c e2e/hybrid-light-210.config.ts --grep-invert "frame time"`: expected 5 passed.
5. `INSIDE_OUT_CYCLING=1 npx playwright test e2e/inside-out-cycling.contract.spec.ts --output=test-results/inside-out-cycling-98`: expected 4 passed. The `--output` folder is required: this suite uses the default Playwright config, which clears its output folder at start, and without it the run would delete the look packs.
6. `node --test src/sims/logistic-mandelbrot/kernel.test.cjs`: expected exit 0.

`--grep-invert "frame time"` leaves out the one host-timed case of each earlier suite ("frame time at the tablet viewport and build time stay within the cost bounds"). This card freezes counters, not frame time, at the operator's word: it removes work from every frame, and a timing line read on a busy host cost attempts on cards 210 and 212. The orchestrator reads the frame time before queueing and after landing (Readiness review, criterion 5).

## Contract test

- **Test file:** e2e/hybrid-drop-215.contract.spec.ts
- **Assertions digest:** sha256:358a4a4c048e97733b44b3a7f75f294b6bafedbd19ab7971868822a88da6bae2
- **Oracle command:** `HYBRID_215=1 npx playwright test -c e2e/hybrid-drop-215.config.ts`
- **Oracle proof:** see Readiness review.

## Out of scope

Fixing the slot hash; preserving the old slot index for the hash; re-spending the freed slots on more samples; lighting or dropping the 30,392 re-used slots that the old fade ramp leaves at weight 0; sheets for the period 9 and above leaf bulbs; the keep-probability line in the point shader; frame-time targets; the default geometry mode; presets; the CPU fallback; an iPad look; publishing.

## Budget

- **Worker wall-clock:** 75 minutes
- **Verifier wall-clock:** 100 minutes
- **Spend basis:** 11M per attempt including cached reads, about 3.5M worker (a 100-line port and one browser suite) and 7.5M verifier (four browser suites, the diff and the look pack), the figures cards 210 to 212 recorded per dispatch. 33M default loop allowance for one dispatch and its fix rounds. `Recovery attempts` is the ceiling on fresh worker dispatches across diagnosed requeues, each bounded by the same per-attempt basis and by the repo's daily token cap; whichever limit is reached first stops the stage. Preparation recorded separately.

## Dispatch envelope

Write `state/envelopes/215-hybrid-drop.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command, exit status and pass/skip counts, the case JSON lines the suite prints, and the look-pack path. No missing evidence may pass.

## Family-specific notes

Headless Chromium needs `--use-angle=metal --enable-gpu` (the config adds them). The suite starts its own dev server on 127.0.0.1:5312 and takes about 8 minutes on this Mac; the per-test timeout is 20 minutes. Run it in the foreground. Stop only servers your seat started. The run worktree has no `public/baked`; do not link one, the frozen hashes are of the live build.

Worker: run `HYBRID_215=1 npx playwright test -c e2e/hybrid-drop-215.config.ts` and `npm run verify`, and nothing else from Regression; the earlier suites are the verifier's.

## Readiness review

- **Base red (`cf975f9a8`, 2026-12-20, lane worktree, Chromium Metal headless, dev server reused on 127.0.0.1:5356 via `HYBRID_LEVERS_PORT`):** `HYBRID_215=1 npx playwright test -c e2e/hybrid-drop-215.config.ts`: exit 1, 2 passed, 3 failed, 7.7 minutes (the frozen test as recorded here; an earlier draft read the same). (a) and (c) passed. (b) "desktop data-orbit3d-points" expected 12007064, received 17447088. (d) "desktop hybrid opening frame sha256" expected `d0c38404...`, received `dc9daacb...`; its ratios against the landed fingerprints all read 1.0000 within 0.0002, the rounding of the stored fingerprints. (e) "data-orbit3d-points after switching back to hybrid" expected 12007064, received 17447088, after the cloud half of the switch had passed (counters, the four hybrid-only attributes absent and the cloud opening hash).
- **Base red as a seat runs it (same commit, the config's own dev server on 127.0.0.1:5312, `taskpolicy -c utility`, 17:32Z):** exit 1, 2 passed, 3 failed, 7.7 minutes, the same three assertions.
- **Reference green (`../emergence-lab-carding/ref-hybrid-215`, local branch `ref/hybrid-215`: the spike's drop with its flag removed, so hybrid drops with no flag):** three runs, each exit 0, 5 passed, 7.5 to 7.9 minutes (1-minute load 7 to 12); the third is of the frozen test as recorded here, the first two of a draft that lacked three of the four attribute checks in (e). (d) read the same to four decimals in both: mean luma 0.9929, 0.9937, 0.9960, 0.9934 (desktop opening, cusp 6x, cusp 11x, bulb 6x) and 1.0000, 1.0000 (tablet); lowest judged tile 0.935, 0.971, 0.973, 0.932, 1.000, 0.998; highest judged tile 1.0002, 1.0000, 0.9997, 1.0001, 1.0035, 1.0006; lone bright pixels 1.013, 1.009, 1.005, 0.996, 1.000, 1.000. (e) round trip 108 to 123 pixels in the first two runs. The reference with its drop switched off reads the base's counters and frames, so nothing else in it moves these figures.
- **Why the tolerance sits where it does:** the bounds of (d) are the reference's readings with room on the dim side only. The mean band (0.985 to 1.003) is 0.007 to 0.009 below the desktop readings and 0.003 above the tablet's; readings repeat to four decimals from load to load, and zoomed frames of one build differ by up to 2,199 pixels without moving any ratio. A build that brightens the picture, or dims a judged tile by more than a tenth, fails. The exact opening hash is what pins the layout; the ratios state how far that layout may sit from landed hybrid at the zoomed poses, where frames do not repeat byte for byte.
- **Earlier suites on the reference (2026-12-20, busy host, 1-minute load 19 to 30):** 212, 211 and 210 each 5 passed and 1 failed, the failure in each the host-timed cost case (212 tablet cusp 6x 9.8 ms against 7.5; 211 tablet opening 7.3 against 7.1; 210 tablet opening 7.5 against 7.1). Every pixel and counter case passed. Regression therefore runs them with `--grep-invert "frame time"`.
- **Claims closure.** Consumers of the slot index and the layout counts, read on `dev`: the point shader's `cellId` hash and `u_cellCount`; `u_boundaryDetailBaseCellCount` and `boundaryDetailBaseSlots`; `rowsBySampleIndex` and the visible-point count; `applyLiveCloud` and `uploadPointBlock`; the point draw; the diagnostic readers `readPoints` and `readSampleIndices`, which read the layout as bound. All are in `src/app/orbit3d.ts` and take the compacted cloud as they take any cloud. The refinement jobs hold coordinates, not slot indices. No exposure or energy term is normalised by the point count. `geometryMode` is part of the renderer's build key in `src/app/webglRenderer.ts`, so a panel switch is a full rebuild; that file needs no change and is outside the path claims. The canvas attributes the suite reads all exist on `dev`.
- **Not frozen:** the build with no sheet coverage and the stacked fallback (no seat reaches them; criterion 3's reading of the diff covers them); frame time (Regression); `data-orbit3d-peak-geometry-bytes`, which falls from 517,015,320 to 364,694,648 on desktop with the copying reference and may fall further with an in-place build; `data-orbit3d-build-bytes`; the fork at 14.6x, where the reference reads mean 0.9964 and lowest tile 0.927 (close to the tile bound, so it is left to the look).
- **Frame and build time, read by the orchestrator before queueing (2026-12-20, 17:21Z to 17:31Z; not frozen):** the host was not quiet enough for absolute figures: at seat priority (`taskpolicy -c utility`) landed hybrid itself missed the 212 suite's cost case (tablet opening 7.9 ms against 7.1; desktop opening 26.8 ms against 16.7, where a quiet host read 14.0 the day before), and so did the reference (tablet 8.6; desktop 25.3). So ratios only. The reference with its drop switched off and on, alternating, at seat priority: desktop opening 29.6 and 27.1 ms off against 25.6 and 25.5 ms on; cusp 6x 25.5 and 22.0 off against 22.0 and 20.8 on. On the spike build at chat priority, landed, drop, landed: opening 27.0, 25.7, 26.8 ms; cusp 6x 22.5, 21.2, 22.2. The drop reads 5 to 10% faster a frame. Desktop build time in the same alternation: 31.1 and 17.2 s off, 23.5 and 21.1 s on, so the host's swing is larger than any cost of the drop; at chat priority the reference built in 19.6 to 20.6 s with the drop and 19.4 s without, and the tablet in 7.7 to 8.1 s against 6.8 s (the base builds in 16.0 to 16.3 s and 7.1 to 7.7 s; the reference's extra seconds are the spike's census code, which this card does not port). Logs under `state/carding-20261220-hybrid-drop/quiet/` in the primary checkout.
- **`autometta card-test` (lane at `c548c150d`, 2026-12-20):** the card matches its commit, the contract gate passes, check 1 exits 1 and check 2 exits 0 on the host and in the sandbox seat, and the declared inputs exist. It warns that a Playwright spec has no replay runner, and its receipt records exit statuses only, so the red proof rests on the base red above. To be replayed on the admission commit before queueing.
- **Cold read:** GPT-6.1 Sol, other family, read-only, 2026-12-20, of the lane at `c548c150d` (`state/carding-20261220-hybrid-drop/coldread-215.md` in the primary checkout). Folded in: the weight invariant that makes the card's "exactly 0" and the reference's "not above 0" the same rule; (e) now checks all four hybrid-only attributes are gone in cloud mode; the tolerance is described by its bounds, not as one-sided; the orchestrator's 11x look is against landed hybrid served beside it; how `Recovery attempts` and the loop allowance bound the stage; the plan note's opening sentence. Carried as the open decision: whether the operator accepts the measured dust loss. Left as stated evidence limits: the paths with no executable coverage, and that nothing here speaks for a real iPad.
- **Without `public/baked`:** see 210's Readiness review. The frozen hashes are of the live build on this Mac's GPU; a seat on other hardware would fail (a) and (d).
- **Seat and device:** the Sol seat runs on the same Mac and GPU as these readiness runs, with its browser at scheduling priority 20. Nothing this suite decides is timed. The tablet viewport is desktop Chromium emulation; it says nothing about a real iPad.
