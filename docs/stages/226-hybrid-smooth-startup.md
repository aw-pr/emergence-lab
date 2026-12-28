# Stage card 226-hybrid-smooth-startup: The Logistic Mandelbrot hybrid picture builds without freezing the page

## Metadata

- **Authored:** 2026-12-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** high
- **Verifier effort:** medium
- **Base branch:** dev
- **Run branch:** autometta/226-hybrid-smooth-startup
- **Path claims:** src/app/orbit3d.ts, src/app/orbitSampler.ts, src/app/orbitSurface.ts, src/app/orbitBulbs.ts, src/app/orbitHybridDetail.ts, src/app/orbitSheets.ts, src/app/orbitSheetWorker.ts, src/app/pacedSteps.ts, src/app/webglRenderer.ts, src/app/styles.css, src/sims/logistic-mandelbrot/kernel.test.cjs, tsconfig.test.json
- **Dispatch:** serial
- **Requires GUI:** true
- **Worktree dependencies:** local-copy
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** The worker lifts the sheet-building code, about 2,000 lines of closures inside a 5,000-line renderer, into a module a background worker can run, and must leave the settled picture byte-identical, so the worker is a frontier model at high effort. Sol 6.1 reruns the browser contract and the regressions on the same Metal host and reads the diff from the other family. The operator chose this pair on 2026-12-27 ("Fable, Sol").
- **Open decisions:** none

## Surfacing concern

Card 225 made the hybrid picture ease in and left the build itself alone ("we might have to speed it up later"). On 2026-12-27 the operator looked at the result and at three prototypes. Measured that day on this Mac in headless Chromium Metal at 1440 by 900 and device pixel ratio 2, `dev` shows the sheets about 5.7 s after navigation, then stops the page for about 5 s in the point pass (1.5 s on the tablet viewport, 5.9 s at 4K, 11 s in WebKit) before the points arrive.

His words that day:

- "a bit of load time is fine and prob inevitable but when th load starts it should be as smooth as poissible".
- "we should keep the spinner going until it is built on htbrid and cloud".
- He rejected a first prototype that was smooth but doubled the load time at 60 Hz, and twice called the combined prototype "better". In it, background workers build the sheets while the GPU samples the points, the point pass runs in short slices between frames, the sheets brighten with the work left, and the spinner turns until the build is complete.
- Asked how it should reach `dev`, he chose "Card 226"; asked whether the card should carry the further gains a review found, "Pacing fix only"; on seats, "Fable, Sol". He added "let me test before we deploy" and "when we have tested we will deploy to promoflow".

Those words approve new arrival timings. Card 225's two arrival cases ("arrival desktop" and "arrival tablet" in `e2e/eased-opening-225.contract.spec.ts`) froze three things this behaviour contradicts: the sheets reaching 90% of their light within 1.2 s of their first frame, the spinner hidden from 600 ms after the points' first frame, and the points reaching 90% within 4.5 s. This card supersedes those two cases by title, and those three assertions only. Card 225's test keeps its bytes, so its full suite is red by design once this card lands; its layers, motion and reduced-motion cases stay in force and are run by name in Regression. Every other assertion of the two arrival cases is carried forward into this card's test with its limit unchanged; Readiness review lists each and the three ways the new test measures them differently.

The prototype (`spike/smooth-20261227-combined`, `337da7007`) is not a reference to port. It reads a `?sheets=` switch, writes measuring hooks on the window, and has its worker run the renderer's own `rebuildHybrid` on a stand-in renderer. A review of it also found paths that stop the page or never finish; they are Deliverables 3 and 4.

## Objective

A hybrid build of Logistic Mandelbrot never stops the page: from the sheets' first frame to the settled picture frames keep coming, the sheets brighten with the work left, the points thicken, and the spinner turns until the picture is complete. The settled picture is the one shown today. `SMOOTH_226=1 npx playwright test -c e2e/hybrid-smooth-226.config.ts` shows it.

## Visual goal

The spinner turns from the first frame. The sheets appear dark and brighten steadily as the rest of the build proceeds, so their brightness reads as progress. The camera keeps its slow turn throughout and never hitches. When the build is ready the mist of points thickens over the sheets for about five seconds, and only when the last of it has arrived does the spinner stop. Nothing lands in one frame and the page never sits still under a spinner. A visitor who asks for reduced motion sees everything land at once, as today.

Reference: the operator's look was at the prototype in his own browser. There are no reference images; the frozen test measures light and frame gaps on the candidate's own picture.

## Inputs (read these in your own context)

- `src/app/orbit3d.ts`, class `Orbit3DPointCloud`: `rebuildHybrid`, `finaliseCloud`, `applyLiveCloud`, `PresentedFrameYield`, `sheetPresentation`, `finishBuild`, `cancelBuild`, `stats`, `draw` and `drawSurface`, and card 225's `orbit3dSheetFade` and point-share curve.
- `src/app/orbitSampler.ts` (`sampleSteps`, the tile loop and its readbacks), `src/app/orbitSurface.ts`, `src/app/orbitBulbs.ts`, `src/app/orbitHybridDetail.ts`.
- `src/app/webglRenderer.ts` where it writes `data-orbit3d-build` and `data-orbit3d-arrival`; `src/app/styles.css`, the `.sim-view__build-spinner` rules.
- `src/sims/logistic-mandelbrot/kernel.test.cjs`: card 221's `PresentedFrameYield` and `buildLifecycle` tests and card 225's three curve tests.
- `e2e/hybrid-smooth-226.contract.spec.ts` and `e2e/hybrid-smooth-226.config.ts`.
- `docs/INTERFACE.md`, "Testing a pure `src/app` module", and `tsconfig.test.json`.
- `vite.lib.config.ts`, `package.json` (`build:site`, `build:lib`) and `scripts/publish-site.sh`, for where the embed finds its worker.
- `git show 337da7007` for the prototype, as a description of the behaviour the operator approved. Do not port its switch, hooks, logging or stand-in renderer.
- `docs/stages/221-hybrid-startup.md` and `docs/stages/225-mandelbrot-eased-opening.md` for the lifecycle rules this card keeps.

Do not read anything else unless you need to; keep your context lean.

## Deliverables

All files listed here must be created or modified as needed. Paths are relative to repo root.

1. `src/app/orbitSheets.ts` (new) holds the sheet build as a pure module: no WebGL, no DOM, no renderer instance. The main thread and the worker both call it. `src/app/orbitSheetWorker.ts` (new) hosts it in a worker and transfers its large arrays. `src/app/orbitSurface.ts`, `src/app/orbitBulbs.ts` and `src/app/orbitHybridDetail.ts` change only as far as the module needs. The mesh and point data produced equal today's byte for byte.
2. `src/app/orbit3d.ts` builds without stopping the page.
   - Workers build the sheets while the GPU samples the points. The point pass and the upload run in slices between frames through `src/app/pacedSteps.ts` (new).
   - The sheets are drawn from their first frame and their light follows the share of the build's work done, never falling. The points arrive in random order by a hash of the point's own index, as card 225 set, over about 5 s.
   - The build reads `building` until the arrival has finished, and `data-orbit3d-arrival` keeps its meaning.
   - Under reduced motion, and when `finishBuild` drains a build for a one-shot render, sheets and points are at full strength on their first frame with no added wait.
   - No `?sheets=` switch, no window globals, no phase logging, no console warnings left from the prototype.
3. No path leaves a build at `building` for ever or raises a page error:
   - no `Worker` in the page, or a worker script that fails to load: the main thread builds the sheets;
   - a worker that sends nothing for 15 s at most, before or after the sheets: the same fallback, once;
   - a throw in a worker message handler or in a paced step: the build falls back or finishes and the pacing loop stops;
   - a lost WebGL context, a replaced build or a disposed renderer: workers are terminated, pending slices dropped, and a late result is ignored.
4. With CPU sampling (`?orbit3dSampler=cpu`) or a hidden tab the build completes as it does today and does not repeat on the main thread scans the worker has already done.
5. Pacing in `src/app/orbitSampler.ts`: the GPU tile size shrinks only for lateness the tile itself caused, judged against a baseline that one slow frame cannot move, and a later call does not restart from the smallest tile.
6. `src/app/webglRenderer.ts` and `src/app/styles.css`: the spinner shows on every frame of a build and hides once the build is `complete`.
7. `src/sims/logistic-mandelbrot/kernel.test.cjs` and `tsconfig.test.json`: the four tests of card 225 named in Constraints are replaced by production-linked tests of the new sheet-light rule, the 5 s point share, the 2.4 s limit on the wait, full strength with no wait after `finishBuild`, the pacing rule of Deliverable 5 (one slow frame does not shrink the tile; sustained lateness does; recovery), and the paced runner stopping after a throw. A test also runs the pure sheet module twice on one input and compares the output; equality with today's picture rests on the frozen frame hash and card 220's contract, not on this test. New pure modules join the `include` list as `docs/INTERFACE.md` describes. Card 221's lifecycle tests stay and pass.

## Constraints

- The settled picture does not change: the same vertex data, counts, colours, exposure and camera as today once the arrival has finished. Cards 220, 221 and 224 stay green.
- Do not make the build slower to make it smoother. The points start once they are built and uploaded. The one wait allowed is card 225's, for sheets not yet at full light, and it ends at most 2.4 s after the sheets' first frame (card 225 said 0.7 s; the approved prototype uses 2.4 s with sheets that brighten with the work). No stand-in geometry, no progress animation that does not show real geometry.
- `complete` means the arrival has finished. Every existing browser suite waits for `data-orbit3d-build="complete"` and then reads pixels.
- The plain cloud geometry is outside this card: it may land as it does today. It still reports `complete` only on a settled picture.
- The worker must load in the standalone app and in the Promo Flow embed. `scripts/publish-site.sh` copies `dist/` to `/labs/app/` and `dist-lib/` to `/labs/lib/`; the library's worker request must resolve there. Do not edit that script, `vite.config.ts`, `vite.lib.config.ts` or `package.json` unless the frozen embed case cannot pass otherwise, and say so in the envelope if you do.
- Four unit tests in `src/sims/logistic-mandelbrot/kernel.test.cjs` may be replaced, and no others removed or loosened: "the sheets' light follows a smoothstep over 600 ms", "the share of points in is the fourth power of the time over 3 s", "a build's sheets and points ease in and it reports building until they are whole", and "the point pass waits for the sheets' fade, at most 0.7 s, and not for sheets never drawn" (its 0.7 s gives way to the 2.4 s above; its other assertions stay).
- Do not change the kernel's parameter schema, the presets, saved settings, the storage format, the tier overrides, the density card 220 set, or the About text. No new saved setting, no URL switch, no capture-only code path.
- Do not edit any file under `e2e/` or `docs/stages/`. The frozen contracts of earlier cards keep their bytes.
- Out of this card, for card 227: a staged sheet upload, keeping workers or sampler buffers alive between builds, parallel shader compile, reusing the cloud on resize, trimming allocations.
- Run each browser suite in the foreground, one at a time, on its own port. Do not wait on a background job or use a sleep to wait for one. Do not stop a server you did not start. Never touch ports 5173, 5430 or 5442.
- Do not commit; the harness commits the candidate.

## Checks

- red: SMOOTH_226=1 npx playwright test -c e2e/hybrid-smooth-226.config.ts
- green: npm run typecheck
- green: sh -c '! grep -rnE "__light|__proto[^_]|__cloudAt|__tiles" src/app'

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Sol runs `SMOOTH_226=1 npx playwright test -c e2e/hybrid-smooth-226.config.ts` (port 5426, headless Chromium Metal and Playwright WebKit): 14 passed, none skipped, exit 0. The fourteen cases are the whole of this criterion. Each seeds saved settings. Viewports: desktop 1440 by 900 at device pixel ratio 2, tablet 1366 by 1024 with touch, 4K 3840 by 2000.
   - Frames, Chromium desktop, tablet and 4K. From the sheets' first frame to the first `complete`: no gap between presented frames longer than 600 ms on any load; at most one gap longer than 200 ms on at least one of two loads; the build reads `building` from before the sheets show; the spinner is visible on every frame before `complete` and hidden from 600 ms after it; no page error. On desktop `sampleCount` is then changed from 48 to 32: the picture clears and the rebuild meets the same limits.
   - Frames, WebKit desktop and tablet. Tablet as Chromium. Desktop, first build and rebuild: no gap longer than 2,000 ms on any load, and the 600 ms and 200 ms rules both hold on at least one of two loads.
   - Light, Chromium desktop and tablet and WebKit tablet, each with and without reduced motion. Without it: the sheets' first frame carries at most 15% of their light and at most 65% after 150 ms; 90% comes no sooner than 250 ms; at least 75% is up when the points start; reaching 75% takes at least 0.3 of the wait between the sheets' first frame and the points' first frame; the sheets' light never falls by more than 2%. The points' clock starts at the first frame whose point light passes 0.1% of the cloud's (the build may draw the uploaded cloud dark for a few frames first). That frame adds at most 10% of the cloud's light, at most half is up after 750 ms, 90% is reached between 1.5 s and 6.5 s, and their light never falls by more than 2%. `complete` first appears with at least 98% of the cloud's light, the picture then holds still, and it carries the light it has without easing to within 1%. With reduced motion: sheets and cloud each land with at least 98% of their light in their first frame and `complete` follows within three frames. The settled frame's hash is the one `dev` draws today (desktop and tablet; a match on any of the loads the case takes).
   - Neighbour, Chromium desktop: with a second page already showing Logistic Mandelbrot at `complete` in another context of the same browser, the frames limits hold and the other page goes on drawing.
   - Worker unavailable, Chromium desktop, three cases: `Worker` removed from the page; the worker script's request aborted; the worker script replaced by one that never answers. Each reaches `complete` with a picture covering the frame, raises no page error and keeps the spinner until `complete`. The silent case completes within 3 times the time the same page took with a working worker, measured in the same case.
   - CPU sampler, Chromium desktop: `?orbit3dSampler=cpu` reaches `complete` with a picture covering the frame and no page error.
   - Embed, Chromium: the case runs `npm run publish:site` with `PROMO_FLOW_DIR` set to a directory under `test-results/`, serves that layout and mounts the web component from `/labs/lib/emergence-lab.js`: no script request fails, at least one worker starts and at least one worker message arrives.
   Sol's run decides this criterion; the worker's readings are evidence. Before the run Sol starts nothing for five minutes, records `uptime`, and takes `ioreg -r -c AGXDeviceUserClient -d 1` twice ten seconds apart, naming any process other than the window server that gained a second or more of GPU time. One repeat of the suite is allowed only with evidence that the first run was interrupted or that such a process was running.
2. Sol runs the two green Checks and the Regression commands, and reports each command with its exit and its passed, failed and skipped counts.
3. Sol reads `git diff --stat <dispatch-base> HEAD`, the diff and `git status --short`, and checks these named points and no others: only claimed files changed; the sheet build is a module with no WebGL, DOM or renderer instance, called by both the worker and the main-thread fallback, and no stand-in renderer remains; no `sheets` query switch, window global or phase logging from the prototype remains; a worker that dies or goes silent after the sheets have shown is handled as one that goes silent before them (no frozen case covers this); a lost context, a replaced build and a disposed renderer each terminate the workers and drop pending slices; with CPU sampling or a hidden tab the main thread does not repeat scans the worker has done; the tile size rule matches Deliverable 5 and its unit tests exercise the production function; only the four named unit tests were replaced; the silence timeout is a literal of 15 s or less; a throw in a worker message handler or a paced step ends in a fallback or a finished build with the pacing loop stopped; `finishBuild` drains a build with no added wait; no wait or hold precedes the points other than the one Constraints allows; the order in which points arrive still comes from a hash of the point's own index; no build file or script was edited, or the envelope says why. Sol records in the verdict, as evidence and not as a limit, the time from the sheets' first frame to `complete` that the neighbour case logs beside the time the desktop frames case logs, and the time from navigation to `complete` the desktop frames case logs (about 15.8 s on the prototype and 14.3 s on `dev` on this host, of which the longer arrival is 2 s). No frozen limit compares the build's length with the base. These points are the only manual cases. Anything further Sol finds goes in `additional_findings` as a proposed follow-up with its reproduction, and fails the stage only when it breaks a listed case or another criterion.

## Regression

Sol and the worker run `npm run verify` (exit 0; on `bbe495e19` the unit run reports 574 passed, 0 failed, 186 skipped; this card replaces three of those tests and adds its own). Sol also runs, one at a time, each on a server its own config starts with reuse off:

- `HYBRID_221=1 npx playwright test -c e2e/hybrid-startup-221.config.ts` (port 5421): 2 passed.
- `HYBRID_220=1 npx playwright test -c e2e/hybrid-fixed-detail-220.config.ts` (port 5323): 2 passed. It compares the settled picture's pixels.
- `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts --grep "case 6: cloud mode"` (port 5319): 1 passed.
- `EASED_225=1 npx playwright test -c e2e/eased-opening-225.config.ts --grep "layers:|motion:"` (port 5425): 3 passed, the layers, motion and reduced-motion cases. The full suite is red by design from this card on: its two arrival cases are superseded here.
- `OPENS_224=1 npx playwright test -c e2e/opens-cascade-224.config.ts` (port 5424): 12 passed.
- `npx playwright test -c e2e/smoke.config.ts -g "ogistic|kernel preset select|controls info popup"` (port 5291): 8 passed and 1 failed, the same as the base. The one failure, "logistic-Mandelbrot reports and completes the GPU cloud path" (expected `gpu-sampled`, received `cpu-sampled`), is red on the base and stays outside this card.

Any other failure in these commands fails the stage.

Neighbour suites left out, with reasons. `HYBRID_211=1 npx playwright test -c e2e/hybrid-edge-211.config.ts`, `HYBRID_212=1 npx playwright test -c e2e/hybrid-cull-212.config.ts`, `HYBRID_216=1 npx playwright test -c e2e/hybrid-seams-216.config.ts` and the full `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts` each carry cases later cards superseded or that cards 219 and 220 turned red, so their full runs are red on the base; card 219's case 6 is in the list above and card 220's contract compares the settled pixels. `PICTURE_DISPLAY=214 npx playwright test -c e2e/picture-display-214.config.ts` and `SORTING_206=1 npx playwright test -c e2e/self-sorting-gpu-206.config.ts` share only `src/app/webglRenderer.ts` with this card, whose change there is confined to the orbit3d build state; they were not rehearsed, which is a gap. `scripts/check-contract-test-gate.sh` is the gate script and is not changed.

## Contract test

- **Test file:** e2e/hybrid-smooth-226.contract.spec.ts
- **Assertions digest:** sha256:ad86c44b174186c8ed83dc09b6c22d622d2ac82a45358c4068b7c6b88c7db45d
- **Oracle command:** `SMOOTH_226=1 npx playwright test -c e2e/hybrid-smooth-226.config.ts`
- **Oracle proof:** On a fresh copy of `dev`'s code (`d70bae237`; `bbe495e19` differs only in `HANDOFF.md`) the command exits 1 with 13 failed and 1 passed. The frames cases fail at "longest gap between frames, ms": 5,324 on desktop, 1,512 on tablet, 5,205 at 4K, 8,860 beside a neighbour, 10,591 and 3,457 in WebKit. The light cases fail at "the sheets brighten with the wait for the points" (0.067 desktop, 0.166 tablet, 0.090 WebKit tablet, against 0.3). The three worker cases fail at "frames without the spinner before complete" (316, 315, 312). The embed case fails at "workers started by the embedded lab" (0). The CPU sampler case passes: it freezes what must not change. See Readiness review for the positive and negative controls.

## Amendment (2026-12-28, operator-approved)

Card 234-hybrid-cascade-sheets changes the 48-sample hybrid picture: on 2026-12-28 the operator reported notched petal outlines at the Cascade opening and, asked how far the fix should go, chose "Full hybrid at 48". This card's two `light` cases (three runs with WebKit) froze that picture by hash: "the settled frame is the one drawn before this card", against `68dfe2c8` on desktop and `b77d3b53` on tablet. The operator's choice contradicts that one assertion and no other.

The orchestrator removed three lines from `e2e/hybrid-smooth-226.contract.spec.ts` in the commit that carries card 234: the `FRAMES` literal, its comment and the expectation that the settled hashes contain it. The cases still log the hashes. Every other assertion keeps its bytes. In criterion 1, the sentence "The settled frame's hash is the one `dev` draws today" no longer applies; the picture is now held by card 220's contract at 8 samples and card 234's at every other count.

Digest before: `sha256:51547a1d9983bbb19ad37958cd957c53c13cda9e44fbc6dadd396074511eefd3`. Digest after: `sha256:ad86c44b174186c8ed83dc09b6c22d622d2ac82a45358c4068b7c6b88c7db45d`. No other test or card pinned the old digest. One guard goes with the hash: the wrong build "sheets 3% dimmer under reduced motion" in Readiness review failed only there.

## Out of scope

The further load gains listed in Constraints, which are card 227 after the operator's test. The same arrival for the plain cloud geometry, a small card after this one. The opening preset, the settled picture, density, deep zoom. Behaviour while the simulation is paused. Other simulations and other fractal modes. Thumbnails, the gallery, About text. A release, a push to `main` or `publish`, publishing to Promo Flow: the operator tests first. The host, quota settings and the queue.

## Budget

- **Worker wall-clock:** 150 minutes
- **Verifier wall-clock:** 120 minutes
- **Spend basis:** 28M tokens per attempt including cached reads, about 20M worker and 8M verifier. The comparable landed card is 225-mandelbrot-eased-opening, the same pair on the same renderer: 16.8M in one attempt (worker 11.2M, verifier 5.7M; `autometta attempts show`). This card's stand-in is 3,138 diff lines against 225's 96, it adds three modules, and Sol runs a 14-case contract of about six minutes plus seven regression suites, so the worker is taken at about 1.8 times and the verifier at about 1.4 times. The default three-times loop allowance applies. No metered top-ups.

## Dispatch envelope

Write `state/envelopes/226-hybrid-smooth-startup.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command with its exit and its passed, failed and skipped counts, the numbers the contract logs for each case, and whether any build file was edited for the embed. Missing evidence cannot earn PASS. No push, release or publish by the worker.

## Family-specific notes

The GUI seat uses Chromium Metal and Playwright WebKit through the card's own server config on port 5426; the embed case also starts a short-lived static server of its own and runs `npm run publish:site` into `test-results/`. Check `lsof -nP -iTCP:5426 -iTCP:5425 -iTCP:5424 -iTCP:5421 -iTCP:5323 -iTCP:5319 -iTCP:5291 -sTCP:LISTEN` before a browser suite and do not stop a server that is already there. Never touch ports 5173, 5430 or 5442. The contract takes about six minutes on a quiet host. The worker runs the Checks and `npm run verify` and records the results; while iterating it may run single cases with `--grep`, and it runs the whole contract once before writing the envelope. Sol reruns the Checks, runs Regression and reads the diff. No operator criterion: the operator tests the opening in his own browser (Safari, 4K, 60 Hz) after landing and before any release.

## Readiness review

Prepared on 2026-12-27 on this Mac by a Claude Opus 5.6 oracle author under this orchestrator, on disposable copies beside the carding lane. The host carried a backup and indexing throughout (load averages 10 to 15), so no time below is a reference; GPU readings before each timed suite showed no process other than the window server gaining a second, except where named.

How the contract measures. It wraps the canvas's draw calls and times every presented frame, reads the framebuffer for light as card 225's test does, and reads `data-orbit3d-build` and the spinner's computed visibility on each frame. Light cases draw the points on alternate frames so sheet and point light are read apart, and shares are taken against the same page's reduced-motion picture. Nothing in the test reads a hook the candidate must provide.

Red on the base: as Oracle proof records, 13 failed and 1 passed.

Positive control: the untouched prototype (`337da7007`) plus one patch of a few lines, a 15 s silence timeout that calls its existing fallback, in a disposable copy and never committed. The whole contract under `taskpolicy -c utility` after five quiet minutes: 13 passed, 1 failed (WebKit desktop, a 1,172 ms gap, under the rule as it then stood). Readings on the passing cases: longest gap 36 ms desktop (rebuild 91 ms), 20 ms tablet, 31 ms at 4K, 113 ms beside a neighbour, 48 and 40 ms in WebKit; four workers started and two messages in the embed; the silent worker at 1.7 times a working load. After the WebKit desktop rule was changed to its present form that case passed ten runs in ten (worst gap 109 ms; no run needed its second load). The other thirteen cases were not rerun on the final file; the diff between the two digests touches the WebKit desktop rule and the shared helper's message only.

Repeated loads of the untouched prototype. Chromium desktop, ten loads: first build worst gap 28 to 37 ms; rebuild 58 to 61 ms in nine and 507 ms in one, which also had six gaps over 200 ms and passed on its second load. Chromium tablet, ten loads: 12 to 17 ms in nine, 122 ms in one. WebKit desktop: two stalls in the first fifteen runs (1,172 and 718 ms), none in the ten after. The cause of these occasional stalls is unknown; the 600 ms limit sits 93 ms above the worst Chromium reading, and the one-of-two-loads rules exist because of them. Share of the wait taken to reach 75% light, five loads each: Chromium desktop 0.548 to 0.592 (rebuild 0.468 to 0.614), Chromium tablet 0.717 to 0.737, WebKit tablet 0.856 to 0.876; the base reads 0.049 to 0.166. Sheets' light when the points start: at least 95% on desktop, 86 to 88% on Chromium tablet, 80 to 82% on WebKit tablet, against a limit of 75%.

Negative controls: wrong builds of the control, each failing the case that guards it at the named assertion.

| Wrong build | First failing assertion |
| --- | --- |
| Synchronous point pass: always, on the rebuild only, beside a neighbour only | "longest gap between frames, ms" (731, 2,610, 4,115) |
| Synchronous point pass, WebKit desktop | the same, 4,758 against 2,000 |
| 300 ms work slices | "a load with at most one gap longer than 200 ms" |
| Spinner hidden when the points start | "frames without the spinner before complete" |
| Spinner never hidden | "no spinner over the finished picture" |
| Sheets land whole | "the sheets' first frame is faint" |
| Sheets dip | "the sheets never dim while they build" |
| Fixed 0.6 s sheet fade | "the sheets brighten with the wait for the points" (0.060 desktop; 0.247 and 0.273 tablet) |
| Cloud lands whole; in 1.5 s; in 9 s | "the cloud's first frame adds little"; "the cloud is under half way after 750 ms"; "the cloud is in within 6.5 s" |
| `complete` at 80% | "complete only once the picture has settled" |
| Reduced motion ignored | "the sheets land whole" |
| Sheets 3% dimmer under reduced motion | the settled frame hash |
| No `Worker` hangs; blocked worker hangs | never reaches `complete` |
| 45 s silence timeout | ratio 5.6 against 3 |
| CPU sampling draws nothing | "the share of the frame the picture covers" |
| Library worker renamed | "scripts the host does not have" |

Card 225's two arrival cases, assertion by assertion. Moves: sheets at 90% within 1.2 s, now at least 75% up when the points start and tied to the wait; points at 90% within 4.5 s, now 6.5 s; spinner hidden from 600 ms after the points' first frame, now visible until `complete` and hidden from 600 ms after it. Carried forward with their limits unchanged: no frame draws sheets or cloud before the build; sheets are drawn before the cloud; every frame is measured; the sheets and the cloud each add light; the spinner shows before the points; sheets' first frame at most 15%, at most 65% at 150 ms, 90% no sooner than 250 ms; points' first frame at most 10%, at most half at 750 ms, 90% no sooner than 1.5 s; `building` on every frame before `complete`; `complete` with at least 98% of the cloud's light; the picture then holds still; the rebuild clears the picture; no page error. Three things are measured differently from card 225's test, by design: the points' clock starts when their light passes 0.1% and not at the first point draw, because the new build draws the cloud dark while it uploads; shares are taken against the same page's reduced-motion picture and not the build's own plateau, because sheets that brighten with the work have no plateau before the points; and frames before the first `building` are set aside before the every-frame checks. No other test or card pins card 225's digest, so there is no `owners` case.

Regression rehearsal, each command on the base and on the control:

| Command | Base | Control |
| --- | --- | --- |
| `npm run typecheck` | exit 0 | exit 0 |
| `npm test` | 574 passed, 0 failed, 186 skipped | 571 passed, 3 failed (three of the four tests Constraints names; the fourth passes on the control), 186 skipped |
| `HYBRID_221=1 npx playwright test -c e2e/hybrid-startup-221.config.ts` | 2 passed | 2 passed |
| `HYBRID_220=1 npx playwright test -c e2e/hybrid-fixed-detail-220.config.ts` | 2 passed | 2 passed |
| `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts --grep "case 6: cloud mode"` | 1 passed | 1 passed |
| `EASED_225=1 npx playwright test -c e2e/eased-opening-225.config.ts` | 5 passed | 3 passed, 2 failed (both arrival cases, at "the sheets are up within 1.2 s") |
| the same with `--grep "layers:\|motion:"` | 3 passed | 3 passed |
| `OPENS_224=1 npx playwright test -c e2e/opens-cascade-224.config.ts` | 12 passed | 12 passed |
| `npx playwright test -c e2e/smoke.config.ts -g "ogistic\|kernel preset select\|controls info popup"` | 8 passed, 1 failed | the same case fails the same way |

The control in this rehearsal also carried a wait that held the points until the sheets reached 90%; that wait was dropped from the contract afterwards and the rehearsal was not repeated without it.

Findings that shaped the card. An earlier review expected the embed to miss its worker; it does not: the app and library builds emit a byte-identical worker file and the publish script lays both out, so the embed case passes on the control and stays as a guard. The settled frame was byte-identical to `dev` on every hashed load, on base, control and WebKit.

Gaps. The cause of the occasional stalls is unknown, and the worker's build may meet them. The second-load path of the WebKit desktop rule has not been exercised. A repeated stall of 600 ms to 2 s in WebKit desktop fails only if it happens on both loads. On the tablet a fixed sheet fade somewhat longer than 0.6 s would pass the brightening rule; the desktop case still catches it. A worker dying after the sheets have shown has no frozen case and is read in the diff. Nothing limits how long a build takes beside a busy neighbour (11 to 16.5 s from sheets to `complete` on the prototype against about 7.8 s alone); Sol records it. The pacing rule of Deliverable 5 is judged by its unit tests and the diff, not by a browser case. The neighbour case's ten runs were on one stand-in. Five carried-forward assertions have no wrong build of their own ("takes at least 1.5 s", "at least 250 ms", "65% at 150 ms", "holds still", "the light it has without easing"). The settled frame hash can move with a browser or macOS update. No phone-tier case is frozen and no real phone, iPad or 60 Hz display was measured; that is the operator's test after landing.

Cold read: GPT-6.1 Sol at medium, read-only, on the lane at `5b2f43773`. No blockers; six gaps, all folded in without moving the digest. The points' clock, the normalisation and the trimmed frames are now named as differences from card 225's test, and the carried-forward list is complete. Criterion 3 gained named points for the silence timeout, throws, `finishBuild` and added waits, and the unit test of the sheet module no longer stands for equality with the base. The reader asked what proves the build is not slower: nothing frozen does; Sol records the times and the operator judges it in his test. The reader found a fourth unit test of card 225 (the 0.7 s wait) that the approved behaviour contradicts; Constraints now names it and states the wait allowed.

Preparation receipt: strict lint OK; base red, positive control, the wrong builds above, regression rehearsal, claims closure and one cross-family cold read ran as described, with the gaps named. Authoring was Claude Fable 5.2 with a Claude Opus 5.6 oracle author and a Claude Opus 5.6 review of the prototype. `autometta card-test` runs on the commit that carries this card and again on the admission base; the harness keeps each receipt. Logs for every figure in this section, the control patch and the wrong builds are under `state/evidence-226/prep/oracle/` on this machine (untracked).
