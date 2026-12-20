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
- **Decided (operator):** after the 2026-12-20 spike, "lets just card up the change and work out what to do with the bulbs, i.e. we dont need all of them as surfaces, just optimise so we get the cloud detail." His brief for this card: compact the idle fully covered slots out of the point buffers in hybrid mode; freeze counters, not frame time; state a tolerance for "a different but equal set of faint dust"; cover the Geometry switch back to cloud without a reload and the tablet tier; hybrid stays opt-in with no default changes; no iPad look for now. On the run: "once carding is finisged run in /yolo with 48 hour lease and high cost tollerance".

## Surfacing concern

Hybrid mode builds the same point layout as the cloud and then lets the sheets hide what they cover (card 212). At the desktop opening it uploads and submits 17,447,088 points every frame, of which 11,527,863 have a weight above zero. Of the rest, 5.39M sit in 680,230 "idle replaceable" slots: slots whose every row is fully covered by a sheet of its own period and which the band and cloud re-use did not take. They draw nothing in any state (a zero weight is zero energy in every draw mode), yet they cost 174 MB of point buffers and a vertex-shader visit per point per frame.

The 2026-12-20 spike (`docs/plans/2026-12-20-hybrid-drop.md`; commit `8b23bb4f1`, flag `?hybridSpend=drop`) compacts those slots out of the uploaded cloud: 680,003 slots go (the other 227 keep a lit row), points submitted fall to 12,007,064, point buffers from 558.3 MB to 384.2 MB, points with weight above zero stay at 11,527,863, triangles stay at 754,734 and the picture is the same by eye. The one visible side effect is known and accepted: the point shader culls faint chaotic dust by a hash of the slot index, so renumbering the slots draws a different set of grains of the same density.

## Objective

In hybrid mode, with no flag, the point buffers hold only slots that can draw: the idle fully covered slots are compacted out at build time, the hybrid picture is the same by eye, and cloud mode is untouched. `HYBRID_215=1 npx playwright test -c e2e/hybrid-drop-215.config.ts` shows it.

## Visual goal

The operator's words on landed hybrid at his desktop: "oh wow that sa lot better! I like it." This card must leave that picture alone. Target: `docs/plans/assets/2026-12-20-hybrid-drop/cusp6x-rim-drop-x2.jpg` against `cusp6x-rim-base-x2.jpg`, and `opening-drop.jpg` against `opening-base.jpg`: the same sheets, the same outlines, the same density and sparkle of dust, grain for grain different only in which faint specks are lit. A hole, a missing sheet, a thinner or brighter fringe, or a band of dust that is visibly denser or sparser than the base is a defect.

## Inputs (read these in your own context)

- `docs/plans/2026-12-20-hybrid-drop.md` and the images it lists.
- The spike's drop, as a reference to port from and never to merge: `docs/plans/assets/2026-12-20-hybrid-drop/spike-drop-8b23bb4f1.diff` (the same change as `git show 8b23bb4f1 -- src/app/orbit3d.ts`). It copies into new arrays and sits behind a flag; this card wants neither (Deliverables, Constraints).
- `src/app/orbit3d.ts`: in `finaliseHybrid`, the live-cloud branch (`replaceableSlots`, the band and cloud re-use loop, the `drawnPoints` count, `packedCloud`); `applyLiveCloud` and `uploadPointBlock`; `refreshPointCount`; the point vertex shader's `cellId` lines; the point draw that sets `u_cellCount` and `u_boundaryDetailBaseCellCount`.
- `e2e/hybrid-drop-215.contract.spec.ts` and `e2e/hybrid-drop-215.config.ts`.

Do not read anything else unless you need to; keep your context lean.

## Intended path claims

1. `src/app/orbit3d.ts` for the compaction.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `src/app/orbit3d.ts`: in the hybrid build's live-cloud branch, after the sheet cull and after the band and cloud re-use, remove from the cloud handed to `applyLiveCloud` every idle replaceable slot in which no row can draw. Exactly:
   - A slot is a candidate only if it is in `replaceableSlots` and the re-use loop did not take it.
   - A candidate is removed only if every one of its rows is hidden (sample index at or beyond the sample count) or has weight exactly 0. A candidate with any other row stays; at the desktop opening 227 of the 680,230 stay and 680,003 go.
   - Kept slots keep their relative order, so each tier remains one contiguous range. The raised tier's base slot count (`boundaryDetailBaseSlots`) becomes the number of kept slots below the old base, and stays 0 when it was 0. `rowsBySampleIndex` and `slotCount` describe the kept slots.
   - It happens once per hybrid build, with no URL flag and no parameter.
2. The same file: the compaction holds no second copy of the point attributes. Kept slots keep their order, so a forward copy within each array never overwrites an element it has yet to read; compact each attribute array in place and hand `applyLiveCloud` views of the build's own arrays. Per-slot index or flag tables are fine.

## Constraints

- Cloud mode is untouched: no change to the cloud build, the point budgets, either shader or any uniform.
- Hybrid stays opt-in. No default, preset, kernel parameter, kernel schema or `SimKernel` change.
- Nothing that can draw is removed. The rule above is the whole rule: the 46,921 slots the re-use loop took stay, whatever their weights, and so does every slot with a lit row.
- The drop is decided at build time from the build's own arrays, never per frame and never from the camera. No point is lost while the camera moves; the backing store stays at the device pixel ratio.
- The density hash is left alone: the shader keeps hashing the slot index, and no per-vertex attribute is added to carry the old index. Which faint dust grains are lit may therefore differ from the base, within the tolerance of criterion 1 (e).
- Where the sheet cull did not run (no sheet coverage, or the stacked CPU fallback) the rule removes nothing, because those rows keep their weight; add no second rule for those paths.
- Existing canvas attributes keep their meaning. `data-orbit3d-points`, `-slots`, `-detail-base-slots`, `-detail-points`, `-visible-points`, `-main-bound-bytes` and `-detail-bound-bytes` describe the layout as submitted, so they fall. `data-orbit3d-hybrid-drawn-points` and `data-orbit3d-triangles` do not change. No new attribute.
- Keep 210's light, 211's edge and 212's cull: their frozen suites stay green (Regression). Do not edit any frozen test; a re-pin needs the operator's yes.
- Run everything in the foreground and write the envelope as the final action. No release, no push, no publish.

## Checks

- red: HYBRID_215=1 npx playwright test -c e2e/hybrid-drop-215.config.ts
- green: npm run verify

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

TBD-CRITERIA

## Regression

From the repo root after `npm run verify`, the verifier runs:

1. `HYBRID_215=1 npx playwright test -c e2e/hybrid-drop-215.config.ts` (criterion 1).
2. `HYBRID_212=1 npx playwright test -c e2e/hybrid-cull-212.config.ts`: expected 6 passed.
3. `HYBRID_211=1 npx playwright test -c e2e/hybrid-edge-211.config.ts`: expected 6 passed.
4. `HYBRID_210=1 npx playwright test -c e2e/hybrid-light-210.config.ts`: expected 6 passed.
5. `INSIDE_OUT_CYCLING=1 npx playwright test e2e/inside-out-cycling.contract.spec.ts --output=test-results/inside-out-cycling-98`: expected 4 passed. The `--output` folder is required: this suite uses the default Playwright config, which clears its output folder at start, and without it the run would delete the look packs.
6. `node --test src/sims/logistic-mandelbrot/kernel.test.cjs`: expected exit 0.

Suites 2 to 4 each carry one host-timed case (frame time and build time). This card changes no timing bound and its own suite has no timed case. The verifier's run of each decides; the Family-specific notes say how a timing-only miss is handled.

## Contract test

- **Test file:** e2e/hybrid-drop-215.contract.spec.ts
- **Assertions digest:** TBD-DIGEST
- **Oracle command:** `HYBRID_215=1 npx playwright test -c e2e/hybrid-drop-215.config.ts`
- **Oracle proof:** see Readiness review.

## Out of scope

Re-spending the freed slots on more samples; lighting or dropping the 30,392 re-used slots that the old fade ramp leaves at weight 0; sheets for the period 9 and above leaf bulbs; the keep-probability line in the point shader; preserving the old slot index for the hash; frame-time targets; the default geometry mode; presets; the CPU fallback; an iPad look; publishing.

## Budget

- **Worker wall-clock:** 75 minutes
- **Verifier wall-clock:** 100 minutes
- **Spend basis:** 11M per attempt including cached reads, about 3.5M worker (a 100-line port and one browser suite) and 7.5M verifier (four browser suites, the diff and the look pack), the figures cards 210 to 212 recorded per dispatch. 33M default loop allowance. Preparation recorded separately.

## Dispatch envelope

Write `state/envelopes/215-hybrid-drop.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command, exit status and pass/skip counts, the case JSON lines the suite prints, and the look-pack path. No missing evidence may pass.

## Family-specific notes

Headless Chromium needs `--use-angle=metal --enable-gpu` (the config adds them). The suite starts its own dev server on 127.0.0.1:5312 and takes TBD-MINUTES on a quiet machine; the per-test timeout is 20 minutes. Run it in the foreground. Stop only servers your seat started. The run worktree has no `public/baked`; do not link one, the frozen cloud hashes are of the live build.

Worker: run `HYBRID_215=1 npx playwright test -c e2e/hybrid-drop-215.config.ts` and `npm run verify`, and nothing else from Regression. The 212, 211 and 210 suites are the verifier's; every extra browser run on the host makes their timed cases harder to read.

Verifier, before each of the 212, 211 and 210 suites: record `uptime` and `ps -Ao pri,pcpu,etime,comm -r | head -14`. If a `chrome-headless-shell` that is not yours is running, wait and look again each minute, for at most ten minutes, then run the suite whatever the state and record what you saw. If one of those suites fails only on a timing line of its cost case, record the readings, wait five minutes, repeat the check and run that suite once more, and no more than once; put every run in the verdict. A second timing-only miss is reported as an environment finding with both sets of readings, classed apart from a product failure: this card removes work from every frame and changes no timing bound. A failure in any other case is a real failure.

## Readiness review

TBD-READINESS
