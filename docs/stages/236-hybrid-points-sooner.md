# Stage card 236-hybrid-points-sooner: The Logistic Mandelbrot points arrive as soon as they did before the small bulbs became sheets

## Metadata

- **Authored:** 2026-12-30
- **Orchestrator:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Worker:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** medium
- **Verifier effort:** medium
- **Base branch:** dev
- **Run branch:** autometta/236-hybrid-points-sooner
- **Path claims:** src/app/orbit3d.ts, src/app/orbitHybridDetail.ts, src/sims/logistic-mandelbrot/kernel.test.cjs
- **Dispatch:** serial
- **Requires GUI:** true
- **Worktree dependencies:** local-copy
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** About forty lines in one build step, with a throwaway build already proving the approach and a picture that must not move by a pixel, so the worker is Opus 5.6 at medium and not a frontier model. Sol 6.1 reruns the browser contract and reads the diff from the other family.
- **Open decisions:** none

## Surfacing concern

Card 234 draws forty small bulbs as sheets at every sample count, which the operator chose. The points those sheets cover are then hidden by a pass of its own, `hideBulbSheetPointsSteps`, which walks all 14,690,928 rows of the 48-sample cloud on the page's thread and asks 4,133,846 of them, one by one, whether their c lies in a bulb's outline. The points arrive later for it. On `dev` at `974d72822`, from a terminal on 2026-12-30, card 226's desktop light case read a fade ratio on the rebuild of 0.292 and 0.317 against its floor of 0.30, so that suite now fails at random. The operator approved a small fix on 2026-12-30 and asked for it that evening ("why dont you run all this now").

## Objective

At every sample count above 8 the points a bulb's sheet covers are hidden by asking about each cell once, in a pass the build already makes, and the picture is the same to the pixel.

## Visual goal

Nothing in the settled picture changes. A visitor sees the points begin to fade in a little sooner after the sheets, on the opening and after a setting change.

## Inputs (read these in your own context)

- `src/app/orbitHybridDetail.ts`: `hideBulbSheetPointsSteps` and its caller in the fixed detail pass.
- `src/app/orbit3d.ts`: in `pointPassSteps`, the block from "The coarse-period rewrite is per point" to `withoutIdleDarkSlots`: the loop over slots and rows, the replaced slots, the count of drawn points, and the call to `hideBulbSheetPointsSteps`.
- `src/app/orbitPacking.ts`, the header and `SlotPacker`: a cell occupies one contiguous run of rows in one slot, and a point's index is `row * slotCount + slot`.
- `src/app/orbitBulbs.ts`: `OrbitBulbOutlines.contains`.
- `src/sims/logistic-mandelbrot/kernel.test.cjs`: card 234's unit tests of the point rule.
- `e2e/hybrid-points-236.contract.spec.ts` and `e2e/hybrid-points-236.config.ts`.

Do not read anything else unless you need to; keep your context lean.

## Deliverables

All files listed here must be created or modified as needed. Paths are relative to repo root.

1. `src/app/orbitHybridDetail.ts` and `src/app/orbit3d.ts`: above 8 samples, the points a bulb's sheet covers are hidden while the build visits the cloud slot by slot, and the outline test is asked once for each run of rows that share a c and a period. The separate walk over every point no longer runs above 8 samples. The rule itself is card 234's, unchanged: a drawn point whose cycle is longer than eight and whose c lies in the outline of a bulb drawn as a sheet is not drawn, and `data-orbit3d-hybrid-drawn-points` counts the points left. Which slots are replaced by band and cloud sites does not change. The points left are counted once: nothing is taken off the drawn count a second time. The rule depends on bulb outlines being drawn; no build today has them without sheet coverage, so that pairing needs no case of its own.
2. At exactly 8 samples the fixed point detail hides its points as today, through `hideBulbSheetPointsSteps`.
3. `src/sims/logistic-mandelbrot/kernel.test.cjs`: a production-linked unit test on a small packed cloud in which one slot holds several cells, some inside an outline and some not, and one slot holds two neighbouring cells of different periods. The fixture also holds an idle row and a point whose weight is already zero. The new rule hides exactly the points `hideBulbSheetPointsSteps` hides, and the test asserts the exact number of outline lookups, one a cell.

The throwaway build did this in 33 added lines: a small function that remembers the last c and period it was asked about, called in the existing loop over slots and rows after a point's weight and the slot's replaceability are settled. It is a description, not a reference to port.

## Constraints

- The settled picture does not change at any sample count, on any device tier. The contract pins the points drawn and two settled frames at 8, 32, 48 and 64 samples on a desktop and at 48 on a tablet.
- Whether a slot is replaceable, and whether it counts as a chaotic site, is decided as on the base, before a point is hidden.
- The plain cloud geometry, the CPU sampler and the stacked fallback run as on the base.
- The loop stays in slices of at most 1,024 slots, so a slice does not hold the page longer than today.
- Do not change the kernel's parameter schema, presets, saved settings, tiers, density, the sheets, the outlines or the workers. No new setting, URL switch or capture-only code path.
- Do not edit any file under `e2e/` or `docs/stages/`. No existing unit test is removed or loosened.
- Run each browser suite in the foreground, one at a time, on its own port. Do not stop a server you did not start. Never touch ports 5173, 5430 or 5442.
- Do not commit; the harness commits the candidate.

## Checks

- red: POINTS_236=1 npx playwright test -c e2e/hybrid-points-236.config.ts
- green: npm run typecheck
- green: sh -c '! grep -rnE "__light|__proto[^_]|__cloudAt|__tiles" src/app'

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Sol runs `POINTS_236=1 npx playwright test -c e2e/hybrid-points-236.config.ts` (port 5446, headless Chromium Metal): 2 passed, none skipped, exit 0. The two cases are the whole of this criterion.
   - Lookups, desktop 1440 by 900 at device pixel ratio 2, 48 samples: the first build, and the rebuild after the sample count is set to 40, each ask the outline test on the page's thread more than 1,000 and at most 600,000 times.
   - Picture, desktop at 48, 32, 64 and 8 samples and tablet 1366 by 1024 at 48: the points drawn and the settled frames at the opening pose and at the petals are the ones `dev` draws at `974d72822`.
2. Sol runs `npm run typecheck` and the Regression commands and reports each with its exit and its passed, failed and skipped counts.
3. The candidate is uncommitted. Sol reads `git diff --name-only HEAD -- . ':(exclude)state'`, `git status --short --untracked-files=all -- . ':(exclude)state'` and the diff against `HEAD`, and checks these named points and no others:
   - only claimed files changed;
   - above 8 samples no separate pass over every point hides the bulbs' points, and none was moved elsewhere on the page's thread;
   - at 8 samples `hideBulbSheetPointsSteps` is called as on the base, and the points are not hidden twice;
   - a slot's replaceability and its count as a chaotic site are settled before a point in it is hidden;
   - a cell is told from its neighbour in the slot by its c and its period, not by its slot alone, and nothing remembered from one build is used in the next;
   - the outline test is called at one place in the loop, once for a run of rows that share a c and a period;
   - the loop's slice is at most 1,024 slots;
   - the new unit test calls the production functions and compares the points hidden one by one, and no existing test was removed or loosened;
   - no setting, URL switch or capture-only path was added.

   These points are the only manual cases. Anything further Sol finds goes in `additional_findings` as a proposed follow-up and fails nothing.

The frame hashes are this host's. If a hash differs while every point count matches, Sol runs the picture case once on a clean checkout of the base commit on the same host before judging: a hash that differs there too is the host's and is reported, not held against the candidate.

No criterion here reads a time. The orchestrating chat runs card 226's light case from a terminal on the candidate against its base, in turn, and records it here; a scheduled seat's frame times mislead (card 235, criterion 3).

## Regression

Sol and the worker run `npm run verify` (exit 0; on `974d72822` the unit run reports 583 passed, 0 failed, 276 skipped; this card adds its own). Sol also runs, one at a time:

- `CASCADE_234=1 npx playwright test -c e2e/hybrid-cascade-234.config.ts` (port 5434): 7 passed. It is the suite of the rule this card moves.
- `HYBRID_220=1 npx playwright test -c e2e/hybrid-fixed-detail-220.config.ts` (port 5323): 2 passed. It compares the eight-sample picture's pixels.

Any other failure in these commands fails the stage.

Neighbour suites left out, with reasons. `SMOOTH_226=1 npx playwright test -c e2e/hybrid-smooth-226.config.ts` holds limits on times; the orchestrating chat runs it from a terminal. `HYBRID_221=1 npx playwright test -c e2e/hybrid-startup-221.config.ts` measures the eight-sample startup, whose path this card leaves alone. `EASED_225=1 npx playwright test -c e2e/eased-opening-225.config.ts` has been red by design since card 226. The other hybrid suites compare the eight-sample picture or the sheets, which this card's contract and the two suites above cover.

## Contract test

- **Test file:** e2e/hybrid-points-236.contract.spec.ts
- **Assertions digest:** sha256:42ead5acfa39127ef743e72350fbcfa3e5397bdb6cb5067e9ba432713de89553
- **Oracle command:** `POINTS_236=1 npx playwright test -c e2e/hybrid-points-236.config.ts`
- **Oracle proof:** On `dev`'s code (`974d72822`) the command exits 1 with 1 failed and 1 passed. The lookups case fails at "first build: outline lookups on the page's thread" (4,133,846 against 600,000) and at "rebuild: outline lookups on the page's thread" (4,841,733). The picture case passes: it freezes what must not change. See Readiness review for the positive control and the wrong build.

## Out of scope

The rest of card 226's timing. The sheets, their outlines and where they are built. The cost of the fixed point detail at 8 samples. Staged upload, worker reuse and the other load gains left out of card 227. Other geometry modes, simulations and fractal modes. A release or a push: the operator decides. The host, quota settings and the queue.

## Budget

- **Worker wall-clock:** 45 minutes
- **Verifier wall-clock:** 60 minutes
- **Spend basis:** 5M tokens per attempt including cached reads, about 2M worker and 3M verifier. The nearest landed card on this renderer by size is 224-mandelbrot-opens-cascade (4.4M in one attempt: worker 1.6M, verifier 2.8M). The default three-times loop allowance applies. No metered top-ups.

## Dispatch envelope

Run the Checks with `scripts/run-checks.sh --out FILE CARD` where that script is available and repeat the same call while it exits 3; keep FILE out of the deliverables. Write `state/envelopes/236-hybrid-points-sooner.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command with its exit and its passed, failed and skipped counts, and the lookup counts the contract logs. Missing evidence cannot earn PASS. No push, release or publish by the worker.

## Family-specific notes

The contract takes two to three minutes on a quiet host and starts its own server on port 5446. Check `lsof -nP -iTCP:5446 -iTCP:5434 -iTCP:5323 -sTCP:LISTEN` before a browser suite and do not stop a server that is already there.

## Readiness review

Prepared on 2026-12-30 on this Mac by the orchestrator, on two disposable copies of `dev` (`974d72822`) beside the repo. Headless Chromium Metal.

How the contract measures. It counts calls of the production outline test on the page's thread, by wrapping the module the dev server sends to the test page; the worker threads are not counted. It reads the points drawn from the canvas's own report and hashes a frame once two screenshots in a row are the same bytes. The ten frame hashes are this host's and read the same in every run: four on the base, one on the control.

Red on the base: as Oracle proof records. Positive control, the throwaway build on the final test file: 2 passed in 2.6 minutes; 281,323 lookups on the first build and 330,964 on the rebuild; all five point counts and ten hashes equal the base's. `npm run verify` on the control: exit 0, 583 passed, 0 failed.

Wrong build of the control: a cell told from its neighbour by its period alone. Every count and frame above 8 samples moves (11,364,550 points at 48 samples against 11,328,351), so the picture case fails at "points drawn", "the opening frame" and "the petals frame"; its lookups case passes.

Timing, from a terminal, base and control in turn (card 226's desktop light case at 48 samples; fade ratio floor 0.30):

| | Base | Control |
| --- | --- | --- |
| First build, points start | 5,840 and 6,231 ms | 5,382 and 5,446 ms |
| Rebuild, points start | 7,254 and 6,473 ms | 5,763 and 5,393 ms |
| Rebuild, fade ratio | 0.292 (fails) and 0.317 | 0.360 and 0.383 |

On the opening itself the points follow the sheets by 2.5 to 2.6 s on the base and 2.3 to 2.4 s on the control; before card 234 it was 2.1 to 2.2 s.

Gaps. The lookups case would pass a build that walks every point without calling the outline test, or that moves the walk elsewhere on the page's thread; criterion 3 has Sol read for both. No case covers a phone.

Regression rehearsal on the control: `HYBRID_220=1 npx playwright test -c e2e/hybrid-fixed-detail-220.config.ts` 2 passed; `CASCADE_234=1 npx playwright test -c e2e/hybrid-cascade-234.config.ts` 7 passed in 4.4 minutes.

Cold read: GPT-6.1 Sol at medium, read-only, before the commit. No blocker. Folded in: one call site and nothing kept between builds (criterion 3), the exact lookup count and the idle and zero-weight rows in the unit test, the drawn count taken once, the pairing of outlines without sheet coverage, and what to do if a frame hash differs on the host. Not taken: a picture check of the rebuild at 40 samples; criterion 3 reads for what it would catch.

## Recovery log

2026-12-30, landed at `1f65b1677` on the first attempt (worker about 5 minutes, verifier about 12). Timing by the orchestrating chat from a terminal, landed code against `974d72822`, in turn, card 226's desktop light case:

| | Before | Landed |
| --- | --- | --- |
| First build, points start | 6,086 and 6,140 ms | 5,376 and 5,128 ms |
| Rebuild, points start | 6,725 and 6,916 ms | 5,969 and 6,114 ms |
| Rebuild, fade ratio (floor 0.30) | 0.308 and 0.304 | 0.353 and 0.348 |

The whole of `SMOOTH_226=1 npx playwright test -c e2e/hybrid-smooth-226.config.ts` on the landed code: 14 passed in 5.5 minutes. Before card 234 the rebuild's ratio read 0.39 to 0.41, so about half of the lost margin is back; the rest is not located.
