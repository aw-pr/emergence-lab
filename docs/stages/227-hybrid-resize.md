# Stage card 227-hybrid-resize: Resizing the window keeps the Logistic Mandelbrot hybrid picture on screen

## Metadata

- **Authored:** 2026-12-29
- **Orchestrator:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Worker:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** high
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/227-hybrid-resize
- **Depends on:** 234-hybrid-cascade-sheets
- **Dispatch:** serial
- **Requires GUI:** true
- **Worktree dependencies:** local-copy
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 2
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** The change is a few lines in one file, so the worker is Opus 5.6 and not a frontier model. Sol 6.1 reruns the browser contract and the regressions on the same Metal host and reads the diff from the other family. On 2026-12-28 the operator agreed high effort for both seats.
- **Open decisions:** none

## Surfacing concern

The hybrid picture is built for the window's size. The build key in `src/app/webglRenderer.ts` holds the window's width and height, so after a resize the next parameter update that reaches `updateOrbit3dParams` throws the whole picture away and builds it again. Measured on 2026-12-28 (headless Chromium Metal, 1440 by 900 at device pixel ratio 2): a resize of a finished picture does nothing by itself; the next change of a model or sampling setting then rebuilds the picture, even Plotted iterations, which costs nothing without a resize; and a resize while the Cascade reveal plays, about the first 22 seconds after opening, rebuilds it at once, because the reveal raises Plotted iterations at every whole layer. The picture is then incomplete for about 5 to 6 seconds and the points take about 5 seconds more.

What the rebuild is for, measured the same day:

- The width is not used at all.
- The height sets one thing, `pixelsPerWorld`, the tolerance that decides how finely the sheet mesh follows its curve. The cell fields and the first sampling sites are the same at every height. The points on show follow the height only through the bulbs: at 2,600 device pixels and above the finer mesh leaves too few triangles for all forty small bulbs, some lose their sheets, and the points are cut to the ones that keep them. The sheets and points on show were built together, so keeping both keeps them in step.
- Old sheets against new ones, colours held still: at most 0.0006% of pixels differ by more than 16 levels at the opening view (five resizes, a tablet turned on its side included) and at most 0.0021% zoomed right in (three resizes). Side by side no difference could be seen.

The operator was offered this card (a resize never causes a build, the sheets stay as they are) and a larger one that builds new sheets in the background and swaps them in. On 2026-12-29 the operator chose this one: "okay small".

## Objective

Changing the size of the window, or turning a tablet, never causes the hybrid picture to be built again: not at the resize, not during the Cascade reveal, not at the next change of a setting that needs no build. `RESIZE_227=1 npx playwright test -c e2e/hybrid-resize-227.config.ts` shows it.

## Visual goal

The visitor drags the corner of the window and then moves a slider, and the sheets and the points stay where they are, in every frame. A failure looks like: the picture emptying, the spinner, the points raining in again, the camera moving.

Reference: there are no reference images. The frozen test compares the picture after a resize with the same page's picture built again at that size.

## Inputs (read these in your own context)

- `src/app/webglRenderer.ts`: `orbit3dBuildKey` and `updateOrbit3dParams`.
- `src/app/orbit3d.ts`: `rebuild` and `rebuildHybrid`, only to see what the viewport height is used for (read only).
- `e2e/hybrid-resize-227.contract.spec.ts` and `e2e/hybrid-resize-227.config.ts`.

Do not read anything else unless you need to; keep your context lean.

## Deliverables

All files listed here must be created or modified as needed. Paths are relative to repo root.

1. `src/app/webglRenderer.ts`: the hybrid picture's build key no longer holds the window's width or height, and `orbit3dBuildKey` no longer takes them. Every other entry of the key stays, and the line `hybrid ? "hybrid" : "cloud",` keeps its text: card 235's test plants a fault by editing it. Apart from those two arguments `updateOrbit3dParams` does not change: the comparison of the keys stays, the branch for an unchanged key still calls `setPlottedIterations`, and `rebuild` still gets the display size, so a build that is needed for another reason is made for the window as it then is.

## Constraints

- No background refresh of the sheets, no new attribute, no new state. The sheets keep the detail they were built with until something else causes a build.
- A first load, a rebuild after a setting change and the settled picture do not change.
- The plain cloud geometry, the real-slice view, the prebaked cloud and thumbnails do not change.
- Do not edit any other file, and none under `e2e/` or `docs/stages/`.
- Run each browser suite in the foreground, one at a time, on its own port. Do not wait on a background job or use a sleep to wait for one. Never touch ports 5173, 5430 or 5442.
- Do not commit; the harness commits the candidate.

## Checks

- red: RESIZE_227=1 npx playwright test -c e2e/hybrid-resize-227.config.ts
- green: npm run typecheck

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Sol runs `RESIZE_227=1 npx playwright test -c e2e/hybrid-resize-227.config.ts` (port 5427, headless Chromium Metal and Playwright WebKit): 6 passed, none skipped, exit 0. The five cases, one of them also in WebKit, are the whole of this criterion. "Kept" means that in every frame presented the sheets and the points were both drawn, the build read `complete` and the spinner was hidden, that no worker started and that under 1 MB was uploaded.
   - window: 1440 by 900 to 1300 by 900, to 1300 by 760 and back, with Plotted iterations changed twice after each. Kept, the camera where it was, the sheets and points on show the same ones; back at the first size the very frame of before, and fewer plotted iterations still change it; at 1300 by 760 no part of a 48 by 32 grid differs by more than one level in red, green or blue from the picture built again at that size, whose sheets are not the ones that were kept.
   - turn: a tablet from 1366 by 1024 to 1024 by 1366, with the same setting changes. Kept, and as close to the picture built again.
   - reveal: a resize while the Cascade reveal plays. Kept, and the reveal goes on.
   - opening: a resize between the sheets' first frame and the points' does not take the sheets or the points away again, and a setting changed after it builds nothing.
   - setting: a sample count changed after a resize still clears the picture and builds it, with the sheets of a page opened at the new size.
2. Sol runs the green Check and the Regression commands, and reports each command with its exit and its passed, failed and skipped counts.
3. Sol reads the diff against the dispatch base and `git status --short` (the candidate is not committed), and checks these named points and no others: only `src/app/webglRenderer.ts` changed; the key's other entries, the comparison of the keys and the branch for an unchanged key are as on the base; `rebuild` still receives the display width and height. These points are the only manual cases. Anything further Sol finds goes in `additional_findings` as a proposed follow-up with its reproduction, and fails the stage only when it breaks a listed case or another criterion.

## Regression

Sol and the worker run `npm run verify` (exit 0). Sol also runs, one at a time, each on a server its own config starts with reuse off:

- `SMOOTH_226=1 npx playwright test -c e2e/hybrid-smooth-226.config.ts` (port 5426): 14 passed. Its frame timings need a quiet host: Sol starts nothing for five minutes first, and records `uptime` and two readings of `ioreg -r -c AGXDeviceUserClient -d 1` ten seconds apart.
- `HYBRID_220=1 npx playwright test -c e2e/hybrid-fixed-detail-220.config.ts` (port 5323): 2 passed.
- `HYBRID_221=1 npx playwright test -c e2e/hybrid-startup-221.config.ts` (port 5421): 2 passed. Its desktop case compares two times against a ratio of 0.80 and is known to miss it at times with no fault in the build: on 2026-12-29 `dev` itself read 0.80001 once in seventeen runs, and card 234's candidate read 0.835 and 0.844 in two verifications and passed the third on the same code, and 21 of 21 runs outside them. If that one assertion ("real geometry visible before cloud startup ends") is the only failure, Sol runs the command again, up to twice more; one run with 2 passed meets this line. All readings go in the verdict. This card does not touch a page's first load.
- `CASCADE_234=1 npx playwright test -c e2e/hybrid-cascade-234.config.ts` (port 5434): 7 passed.
- `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts --grep "case 6: cloud mode"` (port 5319): 1 passed.

Any other failure in these commands fails the stage.

Neighbour suites left out, with reasons. `EASED_225=1 npx playwright test -c e2e/eased-opening-225.config.ts`, `HYBRID_212=1 npx playwright test -c e2e/hybrid-cull-212.config.ts` and the full `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts`, like cards 211, 215, 216 and 217's, are red on the base; card 235 restores them and runs them on this card's result. `PICTURE_DISPLAY=214 npx playwright test -c e2e/picture-display-214.config.ts` and `SORTING_206=1 npx playwright test -c e2e/self-sorting-gpu-206.config.ts` share only `src/app/webglRenderer.ts` with this card, whose change there is confined to the orbit3d build key. Card 224's opening contract does not resize the window or read the build key. `sh -c '! grep -rnE "__light|__proto[^_]|__cloudAt|__tiles" src/app'` guards card 226's prototype hooks, which this card has no reason to touch. `scripts/check-contract-test-gate.sh` is the gate script and is not changed.

## Contract test

- **Test file:** e2e/hybrid-resize-227.contract.spec.ts
- **Assertions digest:** sha256:b75012dfb7db52ed83cead93a844349c1ff3bd1b7820488c6266f8f45fdd3562
- **Oracle command:** `RESIZE_227=1 npx playwright test -c e2e/hybrid-resize-227.config.ts`
- **Oracle proof:** On `dev` with card 234 (`b018a5e5e`, 2026-12-29) the command exits 1 with 5 failed and 1 passed. The window case (Chromium and WebKit), the turn, the reveal and the opening each fail at "frames without the sheets or without the points" (755, 386, 362, 308 and 686 frames, up to 6.4 s); the setting case passes, as it guards what must not change. With the build key's two entries removed: 6 passed in 2.0 minutes.

## Out of scope

New sheets for the new height without a build. Two faults that exist today and that no build key mends: a lost graphics context, and a window grown so large that the graphics card refuses a depth buffer, which hides the sheets. On the base the next setting change after such a resize rebuilds the picture as points alone; after this card it takes a setting that needs a build, or a reload. Neither has been seen on this project's machines. The first load's sheet build and the load gains card 226 left. The camera's framing at different window shapes. The compute grid, which follows the window's shape at load and which a resize keeps. Other simulations. A release, a push to `main` or `publish`, publishing to Promo Flow. The host, quota settings and the queue.

## Budget

- **Worker wall-clock:** 45 minutes
- **Verifier wall-clock:** 60 minutes
- **Spend basis:** 10M tokens per attempt including cached reads, about 1.5M worker and 8.5M verifier, from 234-hybrid-cascade-sheets, the comparable landed card, with the same pair on the same renderer and a longer regression list (worker 1.3M on attempt 1 and 0.7M on attempt 2, verifier 6.7M to 8.4M a round). The default three-times loop allowance applies. No metered top-ups.

## Dispatch envelope

Run the card's Checks with `scripts/run-checks.sh --out FILE CARD`, repeating the same call while it exits 3; the worker's FILE goes in its temporary directory and the verifier's in its evidence directory. Write `state/envelopes/227-hybrid-resize.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command with its exit and its passed, failed and skipped counts, and the numbers the contract logs for each case. Missing evidence cannot earn PASS. No push, release or publish by the worker.

## Family-specific notes

The GUI seat uses Chromium Metal and Playwright WebKit through the card's own server config on port 5427. Check `lsof -nP -iTCP:5427 -iTCP:5426 -iTCP:5421 -iTCP:5323 -iTCP:5319 -sTCP:LISTEN` before a browser suite and do not stop a server that is already there. The GPU is free for this card at any hour, 22:00 to 08:00 UTC included: on the evening of 2026-12-29 the operator put the lab's cards ahead of the Viewer's nightly batch, and the Viewer's own chat confirmed at about 21:40 UTC that it starts nothing until the lab's chat tells it the lab has finished. Handover notes in other repositories that still name 22:00 are older than that. Look for another browser suite in flight, not at the clock.

## Readiness review

Prepared on 2026-12-29 on this Mac by the orchestrator, on throwaway copies of `dev` at `b018a5e5e` beside the carding lane. Headless Chromium Metal and Playwright WebKit.

Red on the base and positive control: as Oracle proof records. On the control every case kept its picture with no worker started and nothing uploaded. The picture kept after 900 to 760 pixels high differs from one built again at that size by at most 0.014 of a level over the 48 by 32 grid in both engines, and the tablet's after its turn by at most 0.29; the limit is 1.

Wrong builds of the control, each failing the case that guards it at the named assertion:

| Wrong build | First failing assertion |
| --- | --- |
| The unchanged-key branch no longer calls `setPlottedIterations` | window: "fewer plotted iterations change the picture" |
| The sample count dropped from the key as well | setting: the build never reads "building" |
| The height left in the key, the width removed | window: "to 1300x760: frames without the sheets or without the points" (696) |

Regression suites were not rehearsed on the control: none of them changes the window's size, which is the only thing that made the two removed entries matter. Card 234's verification ran the same suites on this base on the same day.

Cold read: GPT-6.1 Sol at high, read-only, on the lane before the final commit. Three blockers. Two are folded in: criterion 3 names the comparison of the keys and the unchanged-key branch, and the window case proves the slider still acts; the opening case proves its resize lands between the sheets and the points. The third, a depth buffer refused after a resize, is real, exists on the base in another form and has not been seen here; it is named in Out of scope, because rebuilding on that state would rebuild at every setting where the refusal lasts. Of the minor points, colours are compared per channel, the return to the first size asks for the same frame, the reveal is slower and polled, and the Surfacing concern's wording is narrower.

Gaps. The grid entry of the key has no case of its own; criterion 3 reads it. No phone-size viewport is covered. The kept sheets' look was measured, not looked at by the operator.

Preparation receipt: strict lint OK; base red, positive control, three wrong builds and one cross-family cold read as above.

## Re-brief, attempt 2: run the browser contract on the preserved work

Attempt 1 made the change and proved everything but the browser contract, which it left alone because this card then said the GPU was another project's after 22:00 UTC. That line was wrong for tonight and is corrected above. In the run worktree, before anything else:

`git restore --source=6b8efcf7c02f93a164cd6de690ca4e1e8ae53036 -- src/app/webglRenderer.ts`

Read the diff against this card, change it only if it does not meet the card, leave it uncommitted, and run both Checks and `npm run verify`.

## Recovery log

- Attempt 1, dispatched 2026-12-29T22:01:19Z from `af1178d6e`, returned `partial`: the code complete, the browser contract not run, for the reason above. The verifier read the same line and was stopped at 22:05 UTC before a verdict. Work preserved at `wip/227-hybrid-resize-attempt-1`, `6b8efcf7c`; envelope and logs under `state/uat/227-hybrid-resize/attempt-1/`. Next attempt is 2.
