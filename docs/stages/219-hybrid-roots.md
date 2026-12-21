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
- **Depends on:** none
- **Requires GUI:** true
- **Worktree dependencies:** local-copy
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** the work is a port, an exact copy of a reference whose file ids criterion 3 pins, so the worker seat is Sonnet 5.5; the operator asked on 2026-12-21 for less Anthropic use this week, and the worker is the lighter of the two seats. Sol 6.1, the other family, judges from the browser suites, the diff and the look pack, as it did on cards 210 to 212 and 215 to 217.
- **Open decisions:** TBD(operator's answer on scope and on card 211's bulb limit)
- **Decided (operator):** TBD(quotes)

## Surfacing concern

After cards 216 and 217 landed the operator looked at hybrid on `dev` and wrote: "okay that might be slight better but we still have thick lines connecting s there anything we can do about that?" The operator's two screenshots are `docs/plans/assets/2026-12-21-hybrid-roots/operator-column.png` and `operator-road.png`: beside the c = -1.25 root a bright kinked column joins the period-2 sheet to the period-4 sheets, and along the seam a dashed line and a comb of stripes run beside the outline.

One cause, in how the sheet mesh is built. On every mesh edge between a cell of period p and a cell of period kp, `locateSeam` gives both sheets the parent's heights. That is true only at the single root, where the two cycles coincide. The sheets' cells are dilated by two cells, so parent and child cells are adjacent for about ten cells either side of each root, and along that whole stretch the child sheet is pulled onto the parent's heights: a wall of triangles stands between the child's true surface and the parent's. Of 742 seam edges on the desktop mesh, 714 are forced together where the two sheets truly differ by more than 0.02 in orbit height (up to 0.53). Card 216's dashed-line and comb non-goals are the same wall seen from other angles, and the dashes come from vertex normals that alternate in sign along it.

A reference removes it. The child keeps its own cycle's heights at seam vertices; at each root the nearest seam on each side is closed onto the root, so the child sheet still reaches its parent at a point; and vertex normals are oriented upward. The operator saw frames of an earlier trial of it and wrote: "the trial fix is certainly better there are weird spikes but i wonder of they follow the actual geometary. We might as well run wit hthat". The reference is `docs/plans/assets/2026-12-21-hybrid-roots/reference-TBD.diff`. It was cleaned from the trial, measured at the desktop, tablet and phone grids and reviewed adversarially by the other family before this card was frozen; what the review found and what was done about it is in the Readiness review.

## Objective

In hybrid mode a child sheet meets its parent at the root and nowhere else: no wall of triangles beside the period-doubling and bulb roots, no dashed line along the seams, and the hanging sheets still reach the sheet they grow from. Cloud mode and the points do not change. `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts` shows it.

## Visual goal

The operator's screenshots of the fault are `docs/plans/assets/2026-12-21-hybrid-roots/operator-column.png` and `operator-road.png`; the operator's words on it: "we still have thick lines connecting". Target: the right half of `root125-lit.png`, `root125-flat.png`, `ridge-lit.png` and `p3stem-flat.png` in the same folder, each of which shows today's build on the left and the reference on the right. The column beside each root is gone and the two sheets are seen as separate surfaces that touch at the root; the seam shows no dashes; a hanging sheet runs up to its parent and meets it. A wall or column between sheets, a dashed seam, a hanging sheet that stops short of its parent, a hole, a missing or torn sheet, or an outline rougher than the reference's is a defect. Thin hooks and needles of child sheet beside a root, where the child is drawn a little past its own true outline, are on the reference too and are not a defect on this card (named non-goal below).

## Inputs (read these in your own context)

- `docs/plans/assets/2026-12-21-hybrid-roots/reference-TBD.diff`: the change itself.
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

All files listed here must be created or modified. Paths are relative to repo root. The reference diff is the change, hunk for hunk; `git apply docs/plans/assets/2026-12-21-hybrid-roots/reference-TBD.diff` from the repo root is the expected way to make it; it applies cleanly on `dev` and gives the file ids of criterion 3. Read what it does before running the suites; do not change it. If you judge something in it wrong or risky, deliver the port all the same and say so in the envelope notes on a line beginning `REFERENCE CONCERN:`, with the file, the lines and what you would expect to see go wrong; the orchestrator reads those lines at landing.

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

1. **Frozen suite.** TBD(r2)
2. **Regression.** The verifier runs `npm run verify` (exit 0) and the commands in Regression below with their stated expectations.
3. **Scope and port.** The verifier reads `git diff --name-only <dispatch base> HEAD` and `git status --porcelain --untracked-files=all`: only the three paths in Intended path claims change, apart from the dispatch's own `state/` evidence. Then, with the candidate's changes in place, `git hash-object` prints these ids, which are the three files with the reference applied to `dev`:
   - `src/app/orbit3d.ts`: `TBD`
   - `src/app/orbitSurface.ts`: `TBD`
   - `src/sims/logistic-mandelbrot/kernel.test.cjs`: `TBD`
   Other observations go in `additional_findings`.
4. **Look pack.** TBD(r2)
5. **Look after landing (orchestrator; the operator's own look is at hand-back).** This criterion is not due before landing: the verifier records it as the orchestrator's obligation and does not judge it, and it does not hold back the verifier's verdict. Served from a look worktree, the orchestrator looks at hybrid on a live page at the operator's two views, the c = -0.75 ridge, the c = -1.25 root, a period-3 root, the cardioid cusp and the opening, on desktop and at the tablet viewport, beside the same views of the build before this card, and records the verdict in the run log. An adverse look is parked for the operator, who decides whether to repair or revert.

Named non-goals, repeated at hand-back:
- **The hooks and needles.** Beside each root the child sheet is still drawn a little past its own true outline, as thin hooks, and from the cusp side the far sheets end in thin needles running to their tips (up to 3.6 cells past the outline at closest zoom beside c = -1.25). The sheets share one edge field, which near a contact follows the parent's outline, so the child is not cut at its own. The operator saw them on the trial ("obviously the red bits are uindesirable but lets see what it comes out like"). Cutting each sheet at its own outline is the next card.
- **Seams that keep the parent's heights.** TBD(r2 count) seams at or within about a cell of a root cannot be continued on the child's own cycle (the cycle degenerates at the root) and keep the parent's heights, as every seam did before this card.
- **The pale band** where the light slice crosses the sheets is designed (`SPLAT_LIGHT_SLICE`) and unchanged.
- **Points and the cull beside the real axis**, as card 216 left them.
- **Mesh blemishes this card does not remove:** TBD(r2: reversed and zero-area counts on dev and on the reference).
- **A build cut short by the triangle limit.** The seam walk locates seams across the whole grid, so a build stopped by `ORBIT_SURFACE_TRIANGLE_LIMIT` (1,199,999) could leave one tip open at a root whose seams straddle the cut. No preset reaches it: the largest orbit grid is 768, where the build makes TBD(r2) triangles.

### Frozen tests this card supersedes

TBD(r2)

## Regression

TBD(r2)

## Contract test

- **Test file:** e2e/hybrid-roots-219.contract.spec.ts
- **Assertions digest:** TBD
- **Oracle command:** `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts`
- **Oracle proof:** see Readiness review.

## Out of scope

The hooks and any cut of a sheet at its own outline; the pale band; the row mapping of the points and the cull; deep zoom; the default geometry mode; frame-time targets; the CPU fallback's defaults; a look on a real phone or tablet; publishing.

## Budget

- **Worker wall-clock:** 60 minutes
- **Verifier wall-clock:** 150 minutes
- **Spend basis:** TBD

## Dispatch envelope

Write `state/envelopes/219-hybrid-roots.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command, exit status and pass/skip counts, the case JSON lines the suite prints, the three `git hash-object` ids of criterion 3 and the look-pack path. No missing evidence may pass.

## Family-specific notes

Headless Chromium needs `--use-angle=metal --enable-gpu` (the configs add them). This card's suite starts its own dev server on 127.0.0.1:5319; the earlier hybrid suites use 127.0.0.1:5312 (card 216's uses 5316) and the inside-out suite 5173. Run each in the foreground, one at a time. Stop only servers your seat started. The run worktree has no `public/baked`; do not link one, the frozen literals are of the live build. Nothing here is timed, so a slow run is not a failure.

Worker: apply the reference, read it, then run `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts` and `npm run verify`, and nothing else from Regression; the earlier suites are the verifier's.

## Readiness review

TBD.
