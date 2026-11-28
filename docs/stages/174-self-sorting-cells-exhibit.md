# Stage card 174-self-sorting-cells-exhibit: self-sorting cells goes live, with views, presets, an essay and a thumbnail

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Verifier:** GPT-6.2 Astra <gpt-6-2-astra@local>
- **Base branch:** dev
- **Run branch:** autometta/174-self-sorting-cells-exhibit
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Depends on:** 171-self-sorting-cells-kernel
- **Dispatch:** serial
- **Pairing rationale:** UI and presentation work across a dozen shared app files plus the writing (essay and About text from a paper), where the worker must also judge a look and produce a look pack: that is frontier work for Fable. Astra verifies because the deciding question is visual (do the cells read as cells, do the views and presets show what the essay claims), which needs the frontier visual seat in the other family; the numeric half is a frozen Playwright contract it runs headless.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-27; findings folded in.

## Surfacing concern

Card 171 lands `src/sims/self-sorting-cells/kernel.ts`: every grid row is an array of cells that sort themselves by one of three cell-view policies (bubble, insertion, selection, after Zhang, Goldstein and Levin, arXiv 2401.05375), with broken cells, chimeric rows and the paper's measures as metrics. Nothing registers it, so no visitor can reach it. Read card 171 (`docs/stages/171-self-sorting-cells-kernel.md`, sections "The model", "Display" and "Live parameters") before anything else: its parameter schema, view encodings and rules are fixed and this card builds on them.

Three facts of the renderer shape this card (checked on `4a270fcf4`, 2026-11-27):

- The compute grid follows the canvas at `computeScale` cells per CSS pixel, capped by the quality preset and floored at 64 cells a side (`computeGridSize` in `src/app/renderer.ts`). At a 1440 by 900 viewport the canvas is 1440 by 856 CSS pixels, so with the default scale a row would be over a thousand one-pixel cells. The paper's arrays are 100 cells long. This card sets `computeScale` for the slug to 0.075 in `qualityProfileFor`, giving about 108 by 64 cells there (each cell about 13 CSS pixels), 64 cells a row on a phone and about 190 on a 2560-wide screen; the default quality preset is unchanged, because its cell cap never binds at this scale. Decided by the orchestrator, 2026-11-27, for the operator to revisit.
- Sims outside `GRID_SLUGS` (`src/app/renderModes.ts`) are presented smoothed, which would blur 13-pixel cells into a gradient. The slug joins `GRID_SLUGS` so each cell is a crisp block.
- `scripts/generate-thumbnails.mjs` paints each card at 640 by 400 through `paintKernelThumbnail` (`src/app/thumbnail.ts`), which runs the kernel at `thumbnailSimScale` times that size and draws it into the card with `drawImage`, smoothed by default. At scale 1 the thumbnail would be 640 one-pixel cells a row. The slug gets a scale near 0.16 (about 100 by 64 cells) and the upscale must not smooth (see deliverable 8). The full script deletes and regenerates every thumbnail, renders under software WebGL, trusts whatever server answers on its port, and did not finish inside one shell command on this machine (one image in 13 minutes under load, measured in another lane on 2026-11-27), so this card never runs it in full.

Pace, from card 171's measurements (100-cell rows, steps to complete): at the kernel default of 0.25 activations per cell, bubble about 500 steps (8 s at 60 frames a second), selection about 800; insertion only moves the one cell at its sorted boundary, so it needs about 2700 steps at 1 activation per cell and its preset runs at 4 (about 700 steps). Auto-cycle is on by default and the kernel reports completion, so a finished run holds for a moment and reseeds.

## Objective

`#/self-sorting-cells` opens a live exhibit: rows of crisp, visible cells sorting themselves, a pointer brush whose discs break the cells under them, three views (value, algotype, damage) that can be switched mid-run without disturbing the cells, seven presets that each show one finding of the paper, an About panel that cites the paper and names the prior-art demo in plain text, an essay that links both, and one new gallery thumbnail. Nothing about any other sim changes.

## Visual goal

- **Target, opening (default parameters, value view, viridis):** about a hundred cells to a row across the stage, each a distinct square-ish block, colours from dark violet through green to yellow by value; at load the field is speckled, and within seconds each row resolves left to right into a smooth dark-to-bright ramp, rows finishing at slightly different moments, then the frame holds and reseeds. A drag leaves a band of dark broken cells that the sort works around: the page places one brush disc per pointer event the browser delivers, so a slow drag leaves a solid band and a very fast one may leave a dotted trail; both are correct. Switching the view mid-run shows the same cells in the new colouring, damage included, never a fresh shuffle (the kernel's `view` is live, card 171).
- **Target, presets:** "Two policies clump" in the algotype view shows two colours that visibly gather into runs mid-sort and break up again as the rows finish; "Repeated values stay clumped" keeps its runs at the end; "Broken cells pushed aside" shows dark cells drifting with the sort and a few rows left slightly out of order; "Stuck cells routed around" shows dark cells that never move while values sort around them.
- **Target, views:** value is a ramp; algotype is exactly three flat colours, one per policy (two in a two-policy mix), plus the dark of any broken cells, which is not counted as a policy colour; frozen is a dim ramp with broken cells bright. In the algotype view a sorted row is not a ramp: the ramp test below applies to value-view frames only.
- **Failure looks** (any one is a FAIL even when the numbers pass): a uniform or blank field; a smooth blurred gradient in which separate cells cannot be picked out; hundreds of hairline one-pixel cells per row at the default grid; rows that never change, or (value view) that change without ever resolving into ramps; two views that look the same; a view switch that reshuffles the cells or clears the damage; noise that never organises; a drag that does nothing visible or marks cells away from the pointer; a thumbnail that is blank, blurred or hairline.

## Inputs (read these in your own context)

- `docs/stages/171-self-sorting-cells-kernel.md` (the model, schema, display table and measurements), and the kernel it landed in `src/sims/self-sorting-cells/`
- `docs/plans/2026-11-26-levin-emergence-week.md` (what the demo is for)
- `src/app/registry.ts` (`CATALOGUE`), `src/app/about.ts`, `src/app/presets.ts`, `src/app/simView.ts` (`VIEW_PARAM_KEYS`), `src/app/renderModes.ts`, `src/app/qualityProfiles.ts` (`qualityProfileFor`), `src/app/thumbnail.ts`, `scripts/generate-thumbnails.mjs`, `scripts/param-groups-snapshot.cjs` and `src/app/paramGroups.test.cjs`
- `essays/ising-model.md` and `essays/lenia.md` (essay shape and length)
- `e2e/self-sorting-cells-174.contract.spec.ts` and `e2e/self-sorting-cells-174.config.ts` (the frozen oracle and its config; read, never edit the frozen block)

Do not read anything else unless you need to; keep your context lean. Do not fetch the paper: card 171 and the facts below are enough. Do not open or copy code from the prior-art demo.

## Deliverables

1. `src/app/registry.ts`: a `CATALOGUE` entry after `lenia`: slug `self-sorting-cells`, name `Self-Sorting Cells`, family `Morphogenesis` (a new gallery group; decided by the orchestrator, 2026-11-27, for the operator to revisit), a one-line subtitle and a two-sentence description in the style of the others, and the usual `load` through `pickKernelExport`.
2. `docs/audits/2026-09-12-param-groups-before.json`: add exactly this key and change nothing else (`src/app/paramGroups.test.cjs` fails `npm test` until it exists): `"self-sorting-cells": {"sections": [{"keys": ["algotypes", "values"], "label": "Cells"}, {"keys": ["frozenShare", "frozenKind"], "label": "Damage"}], "ungrouped": ["activationsPerCell"], "view": ["view"]}`. `node scripts/param-groups-snapshot.cjs` prints what the test expects.
3. `src/app/simView.ts`: `VIEW_PARAM_KEYS["self-sorting-cells"] = ["view"]`, so the view choice sits in the View section. No other change to the file.
4. `src/app/about.ts`: an `ABOUT` entry with `history` (the preprint by Zhang, Goldstein and Levin, first posted in December 2023, cited in plain text with its arXiv number 2401.05375, and the prior-art demo at waveplate.github.io named in plain text; sorting as a minimal model of morphogenesis, cells as agents with no central controller), `maths` (the three cell-view policies in a sentence each, broken cells, sortedness as the share of cells not smaller than their left neighbour, aggregation as the share of neighbouring pairs with the same policy) and `interaction` (pressing or dragging breaks the cells under each brush disc, one disc per pointer event, so a fast drag can leave gaps; "Broken cells can move" decides whether they can still be pushed; changing the view or the activation rate keeps the run as it is, while any other parameter restarts it from the same seed and clears the damage). Two or three sentences a field, British English, no en or em dash. The About panel renders each field as plain text through `textContent` (`src/app/simView.ts`, outside this card's claims), so it carries no links and no markup: the citations there are plain text, and the clickable links live in the essay.
5. `src/app/presets.ts`: exactly these seven presets for the slug, in this order, every one carrying all six parameters:

   | id | label | algotypes | values | frozenShare | frozenKind | activationsPerCell | view |
   |---|---|---|---|---|---|---|---|
   | `bubble-sort` | Bubble sort | bubble | distinct | 0 | movable | 0.25 | value |
   | `insertion-sort` | Insertion sort | insertion | distinct | 0 | movable | 4 | value |
   | `selection-sort` | Selection sort | selection | distinct | 0 | movable | 0.25 | value |
   | `mixed-policies` | Two policies clump | bubble-selection | distinct | 0 | movable | 0.15 | algotype |
   | `repeated-values` | Repeated values stay clumped | insertion-selection | repeated | 0 | movable | 1 | algotype |
   | `broken-pushed-aside` | Broken cells pushed aside | bubble | distinct | 0.03 | movable | 0.25 | value |
   | `stuck-routed-around` | Stuck cells routed around | selection | distinct | 0.03 | immovable | 0.25 | value |

   Measured on card 171's two references, 100 by 16, seeds 1 to 3: every preset completes within 1459 steps; the five undamaged presets end fully sorted; "Two policies clump" peaks at least 0.09 above its starting aggregation; "Repeated values stay clumped" ends at aggregation 0.69 to 0.71 from about 0.5 (the paper reports 0.7 for this mix); "Broken cells pushed aside" ends at sortedness 0.989 to 0.991 and "Stuck cells routed around" at 0.971. Selection can jump over a stuck cell, which is why it is the policy shown routing around one (the paper finds selection the most tolerant of immovable damage).
6. `src/app/renderModes.ts`: the slug in `GRID_SLUGS`.
7. `src/app/qualityProfiles.ts`: in `qualityProfileFor`, `computeScale` 0.075 for the slug; nothing else changes for any slug.
8. `src/app/thumbnail.ts`: `thumbnailSimScale` near 0.16 for the slug, and the final `drawImage` into the card does not smooth when the simulation is smaller than the card (set `imageSmoothingEnabled` to false only in that case, so no other sim's thumbnail changes: Boids is the only other scale and it downsamples). `scripts/generate-thumbnails.mjs`: a `STEPS_BY_SLUG` entry for the slug chosen so the still is part-sorted, ramps forming in some rows and speckle left in others (at the kernel defaults on that grid a row sorts in about 500 steps, so somewhere near 150 to 250).
9. `public/thumbnails/self-sorting-cells.png`, 640 by 400. Generate only this sim's thumbnail. If `scripts/generate-thumbnails.mjs` accepts `--only <slug>` and `--port <n>` (stage 190 adds them; it is queued ahead of this card), run `node scripts/generate-thumbnails.mjs --only self-sorting-cells --port 5274`. If it does not accept them, do not run the full generator: copy the script to a temporary file outside the repo, restrict its slug list to this sim, its server to this card's port and its output to a temporary folder, run that, and copy the one PNG into `public/thumbnails/`. Either way no other file under `public/thumbnails/` may change. A copy outside the repo derives its root from its own location and cannot resolve Playwright by name, so point its root at the run worktree and import Playwright by its path under the worktree's `node_modules`. The orchestrator produced the same image with one in-page call on this card's dev server, `paintKernelThumbnail("self-sorting-cells", canvas, { params: {}, steps })` on a 640 by 400 canvas, read back with `toDataURL` (about 0.3 s); that is the path the script itself takes for each card.
10. `e2e/smoke.spec.ts`: `"self-sorting-cells"` appended to `ALL_SLUGS`. No other change; the smoke suite is not run as acceptance (it uses port 5173 and reuses whatever serves there).
11. `essays/self-sorting-cells.md`: frontmatter `title: "Self-Sorting Cells"`, `slug: "self-sorting-cells"`, `family: "Morphogenesis"`, `subtitle: "<one line>"`; sections `## What it is`, `## The rule`, `## Why it is interesting`, `## Parameters to try`, `## Further reading`; 350 to 900 words. It explains the three policies, the two kinds of broken cell, chimeric rows and what sortedness, delayed gratification and aggregation measure, and says plainly where this sim departs from the paper (card 171, "Where this departs from the paper": a seeded random scheduler instead of threads, `>=` in sortedness, aggregation counted over pairs). Further reading links the paper and the prior-art interactive demo as Markdown links, `[...](https://arxiv.org/abs/2401.05375)` and `[...](https://waveplate.github.io/sorting-as-morphogenesis)`, so both are clickable where the essay is rendered, saying this sim was written independently from the paper. British English, no en or em dash. No mention of the metrics chart (card 170 may or may not have landed).
12. Look pack: PNG screenshots written to `state/uat/174-self-sorting-cells-exhibit/look/` (git-ignored, kept after the worktree goes) at 1440 by 900 unless named otherwise: each of the seven presets at about 1 s, about half way and at completion (`<preset id>-start.png`, `-mid.png`, `-end.png`). Switch auto-cycle off in the panel before capturing presets, so a finished run holds instead of reseeding; the `mid` frame is taken at about half the iteration count the run takes, and the `end` frame is the first frame identical to one taken 1 s earlier (the run has stopped changing). The iteration counter keeps rising during a hold, so it does not mark completion; the three views of one paused `all-three` row set (`view-value.png`, `view-algotype.png`, `view-frozen.png`); a drag in the value view and in the frozen view, before and after (`brush-value-before.png` and so on); the default opening at 390 by 844 and 2560 by 1440 (`open-phone.png`, `open-wide.png`); and the new thumbnail. The oracle also writes `oracle-*.png` there. Capture with a throwaway script (outside the repo tree, importing Playwright by its path under the worktree's `node_modules`, or a throwaway spec and config under `e2e/` deleted afterwards); nothing for it is committed.

## Intended path claims

src/app/registry.ts, src/app/about.ts, src/app/presets.ts, src/app/simView.ts, src/app/renderModes.ts, src/app/qualityProfiles.ts, src/app/thumbnail.ts, scripts/generate-thumbnails.mjs, docs/audits/2026-09-12-param-groups-before.json, e2e/smoke.spec.ts, essays/self-sorting-cells.md, public/thumbnails/self-sorting-cells.png

## Constraints

- Builds on card 171's kernel as landed; `src/sims/self-sorting-cells/**` is not edited. If the kernel cannot meet this card, stop with a partial envelope and the evidence.
- Colour: the slug keeps `DEFAULT_COLOUR_OPTIONS` (viridis, not inverted, gamma and contrast 1), so `src/app/colormap.ts` is not edited: value 0 (a broken cell) is the darkest colour, and the three algotype levels (0.3, 0.65, 1.0) land on blue, green and yellow. `src/app/gallery.ts` is not edited (an unknown family becomes its own group).
- No default changes for the opening: it is the kernel's defaults (a pure bubble sort, no damage, value view); no `defaultParamOverridesFor` entry.
- Every other sim's behaviour, presets, defaults and thumbnail are unchanged; `public/thumbnails` ends with exactly one new file.
- British English; no en or em dash in anything this card writes. Repo-relative paths only.
- Do not edit the frozen block or `e2e/self-sorting-cells-174.config.ts`.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage. The run worktree is uncommitted (workers make no commits); judge it as it stands and never compare with `dev`, which may have moved.

1. Worker and verifier: `npm run verify` exits 0 with 0 failed tests. Judged on the exit code and the failure count only, never on totals. Baseline note: on `4a270fcf4` plus card 171's card and oracle, 2026-11-28, it exited 0 (539 tests, 443 pass, 0 fail, 96 skipped); on the run's base, card 171's kernel and tests will have landed. Without deliverable 2 this criterion fails in `paramGroups.test.cjs`.
2. Worker and verifier: `SORTING_174=1 npx playwright test -c e2e/self-sorting-cells-174.config.ts` passes 5 of 5 with no skips (its config starts its own server on port 5274, viewport 1440 by 900). Planning base `4a270fcf4` plus card 171's card-and-oracle commits, 2026-11-28 (card 171's kernel does not exist yet): 5 fail, at "catalogue entry" (c1), the kernel module import (c2) and the canvas never appearing for an unknown route (c3 to c5), the intended red. Once card 171 has landed, c2 fails instead at "the shipped presets" (no presets yet). Without the flag all 5 skip. Skips are not passes.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/174-self-sorting-cells-exhibit.md` exits 0. Planning base with this card committed, 2026-11-27: exit 0 (declared and actual digests match). `--verify-card` is used rather than `--worktree` alone because the latter exits 2 on a tree with no tracked change ("no relevant changed files"); it checks the named oracle's digest and then gates the worktree's changes.
4. Worker and verifier: `git status --porcelain public/thumbnails` prints exactly one line, `?? public/thumbnails/self-sorting-cells.png`. Planning base: prints nothing.
5. Verifier scope: `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list, apart from the `state` path the dispatch creates, only paths in Intended path claims (ignored output such as `test-results/` and `.test-build/` does not appear), and `git diff --quiet HEAD -- e2e/self-sorting-cells-174.contract.spec.ts e2e/self-sorting-cells-174.config.ts src/sims/self-sorting-cells` exits 0.
6. Verifier, look pack: every file named in deliverable 12 exists, plus the thumbnail; open each and judge it against the Visual goal, one sentence a group (presets, views, brush, sizes, thumbnail). Any named failure look in any frame is a FAIL. These frames are the only evidence for what the oracle does not automate, so judge each explicitly: presets chosen in the page (not by direct kernel import) look as the Visual goal says; "Two policies clump" shows runs mid-sort that break up by the end; value-view `end` frames are completed ramps (or, with damage, ramps with a few faults); the phone and wide openings show visible cells; and the thumbnail is part-sorted and is this sim.
7. Verifier, reading: the essay describes card 171's rules correctly (three policies, two broken kinds, the three measures), states the departures from the paper, has clickable Markdown links to the paper and the demo as in deliverable 11, and claims nothing the sim does not do; the About text cites the paper and names the demo in plain text, without links or markup, and its brush and view wording matches deliverable 4. One sentence of evidence each.
8. Worker, reported and not judged: the grid size `data-render-size` at 1440 by 900, 390 by 844 and 2560 by 1440; the iteration count at which each preset's look-pack `end` frame was taken; and the thumbnail step count chosen.

## Contract test

- **Test file:** e2e/self-sorting-cells-174.contract.spec.ts
- **Oracle command:** `SORTING_174=1 npx playwright test -c e2e/self-sorting-cells-174.config.ts` (all 5 skip without the flag)
- **Assertions digest:** sha256:95b381c754649f2ed5982b94e36ce97c22474872cc5c96e91a40c5561e6f8b0b
- **Oracle proof:** red on base as in criterion 2, re-run 2026-11-28 after the cold read; without the flag 5 of 5 skip. Positive side, bounded: in a throwaway worktree outside the repo (removed afterwards, nothing committed), card 171's reference kernel (with its live `view` and rate) as `kernel.ts` plus a minimal registration as this card describes (catalogue entry, the seven presets, `VIEW_PARAM_KEYS`, `GRID_SLUGS`, `computeScale` 0.075, thumbnail scale 0.16 without smoothing and 200 thumbnail steps, the snapshot key, `ALL_SLUGS`, a stub essay with the five sections and the two Markdown links, About text citing arXiv 2401.05375 in plain text, and the thumbnail painted by the in-page call in deliverable 9) passed 5 of 5 twice; on that tree `npm run verify` exited 0 with 0 failures (539 tests, so the frozen `GROUPING` literal and `paramGroups.test.cjs` agree), card 171's oracle passed 13 of 13 through `npm run build:test` with no override, and `git status --porcelain public/thumbnails` printed the one new file. Readings there, against the thresholds: `data-render-size` 108x64 (64 to 140 by 48 to 90); opening stage 54 colours (at least 30), 62 cell edges on the middle line (at least 30), 0.92 of neighbouring pixels identical (at least 0.7), 0.75 of pixels changed in 1.5 s (at least 0.05); value-view stroke at 35% height changed 0.032 of pixels (0.005 to 0.4), all inside its band (at least 0.95), 117 levels darker on average; after switching to the frozen view the stroke band was 89 levels brighter than the frame (at least 40), and switching back gave a frame identical to the one before (0 pixels changed, at most 0.001); frozen-view stroke at 65% height changed 0.032, all in band, 91 levels brighter; paused frames identical; views: algotype top three colours 1.0 of the stage (at least 0.9), the third 0.32 (at least 0.2), view pairs differ in 0.79 to 1.0 of pixels (at least 0.3); thumbnail 56 colours, 73 edges, 0.84 identical neighbours (at least 0.6). Preset readings (c2) are card 171's reference numbers in deliverable 5, measured on references written from card 171, not on the landed kernel, which the run itself checks. Mutants: dropping the slug from `GRID_SLUGS` fails c3 at 0.07 identical neighbours; a kernel that resets on every `init` (no live view) fails c4 at "damage survives a view switch" (-0.9 levels).

## Out of scope

Any change to `src/sims/self-sorting-cells/**` (card 171); the metrics chart and `src/app/types.ts` (card 170; nothing here depends on it or asserts it); built-in preset deep links (card 183; `?preset=` with a built-in id is not relied on); the capture script and GIFs (card 172); `docs/INTERFACE.md`; other sims' kernels, defaults, presets, colours and thumbnails; `src/app/colormap.ts`, `src/app/gallery.ts`, `FORMULAS_BY_SLUG`; the frozen files that pin the slug or thumbnail set and read red under their own flags (`src/app/openingDefaults.base.json`, `src/app/openingDefaults.contract.test.cjs`, `e2e/sandpile-definition.contract.spec.ts`, `src/app/sandpileOpening.contract.test.cjs`, `src/app/sandpilePalettes.contract.test.cjs` and their `.base*.json` fixtures); `HANDOFF.md`, `README.md`, `MODELS.md`; publishing of any kind (`publish:site`, the registry manifest, deploys, pushes to a public remote) and anything in promo-flow.

## Budget

- **Worker wall-clock:** 120 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** about 16M tokens an attempt (Fable worker and Astra verifier, about 3M for the verifier, cache-inclusive, from this repo's cost log); five attempts at most.

## Dispatch envelope

Write `state/envelopes/174-self-sorting-cells-exhibit.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes` and `worker_identity`. Return the exact commands and exits, the criterion 8 readings and the look-pack paths. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Workers make no commits. Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Family-specific notes

Both roles need a browser, and this card declares Requires GUI. Run browser checks headless by default (WebGL2 works headless on this machine through ANGLE Metal). Go headed only if a criterion cannot be met headless, and batch such checks into one launch. Start your own Vite server on the port this card names with `--strictPort`; never reuse or stop a server you did not start, and never use 5173 or 5174.

The operator's look server on port 5174 serves the primary checkout; leave it alone. The oracle's config starts its own server on 5274 from the run worktree; check `lsof -nP -iTCP:5274 -sTCP:LISTEN` first and stop only a server you started. Use 5274 for look-pack captures too, outside a Playwright run. Headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the Playwright config already passes them. The dev server serves modules with an HMR stamp in the URL, so a second `import()` of a kernel module by its plain path is a second instance. Do not edit a source file while a Playwright run is using the dev server: Vite reloads the page under the test. Thumbnail generation uses this card's port, 5274 (deliverable 9), never the script's default.

Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/<stage-id>/`); that is expected, is not a change to the tree, and both seats may do it.

The oracle drives the page the way a visitor would: the parameters panel opens minimised (card 167), so it presses Pause and sets selects by dispatching events on the hidden controls (`select[data-param-key=...]`); a parameter change calls the kernel's `init` again with the same seed and redraws even while paused (a view change keeps the run, card 171's live parameters). It hides everything on the page except the canvas before it screenshots or drags, so overlays such as the About panel or card 170's chart cannot enter a frame or catch the pointer; its strokes run at 35% and 65% of the height, so a vertically mirrored mapping fails, with one pointer event every 24 pixels, well inside one brush disc. It reads pixels from canvas screenshots, never from kernel state, except in c2, which imports the kernel module in the page and runs each preset at 100 by 16.
