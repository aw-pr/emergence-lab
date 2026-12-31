# Stage card 225-mandelbrot-eased-opening: Logistic Mandelbrot's picture eases in instead of landing in steps

## Metadata

- **Authored:** 2026-12-25
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** high
- **Verifier effort:** medium
- **Base branch:** dev
- **Run branch:** autometta/225-mandelbrot-eased-opening
- **Path claims:** src/app/orbit3d.ts, src/app/renderer.ts, src/app/rendererBackend.ts, src/app/webglRenderer.ts, src/app/styles.css, src/sims/logistic-mandelbrot/kernel.test.cjs
- **Dispatch:** serial
- **Requires GUI:** true
- **Worktree dependencies:** local-copy
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** Shader, build-lifecycle and animation-clock work in a 5,000-line renderer, judged from rendered frames, so the worker is a frontier model at high effort. Sol 6.1 reruns the browser contract and the regressions on the same Metal host and reads the diff from the other family. The operator chose this pair on 2026-12-25.
- **Open decisions:** none

## Surfacing concern

The operator wrote on 2026-12-25: "on logistic madlebrot it takes oem time to load which is ine to an extent, we might have to speed it up later. But can we make the cloud appear slowly rather than render in cinks. We could buffer the oints and mae them grow rather tham appear."

Measured on this Mac the same day (headless Chromium Metal, 1440 by 900 at device pixel ratio 2, default settings on `8308c25ba`), the opening arrives in seven steps. The sheets land in one frame about 11.6 s after navigation. The page then freezes for about 4.9 s in the point pass and the whole cloud lands in the next frame. That one long frame also turns the camera by about 0.24 rad at once, moves the sweep and skips the Cascade reveal to its third layer. The remaining five layers then each land in one frame, about 2.4 s apart. Every later build (a setting that rebuilds the geometry) clears the picture and arrives in the same two steps.

His answers the same day, each to a question put with these options:

- Point arrival: "Sprinkle in". The finished cloud is held back and its points come up in random order over about three seconds, each fading up.
- Sheets: "Fade the sheets in too".
- Camera jump: "Yes, glide the camera". The camera, the sweep and the reveal do not catch up after the page has been busy.
- Layer steps: "Yes, same card". Each Cascade layer fades up instead of popping.
- Order and seats: "224 then 225"; "Fable worker, Sol verifier". Card 224 is queued ahead of this card on the same serial queue. This card does not depend on it: every frozen case here seeds saved settings, which card 224 leaves alone. Only one Regression command reads differently before card 224 lands, and Regression says how.

Card 221 told its worker not to hold the finished cloud back and not to delay a full build. The operator's words above ask for exactly this short, visible easing, so those two sentences of card 221 give way here and nowhere else. Card 221's frozen test keeps its bytes and stays green.

## Objective

On every build of the Logistic Mandelbrot hybrid picture the sheets brighten from nothing, the points thicken from nothing in random order, each Cascade layer fades up, and the camera, sweep and reveal never jump after a busy frame. The settled picture is the one shown today. `EASED_225=1 npx playwright test -c e2e/eased-opening-225.config.ts` shows it.

## Visual goal

The sheets brighten over about half a second while the spinner still turns. When the points are ready the spinner stops and the mist over the sheets thickens steadily for about three seconds; in the dense cloud the random order reads as the mist thickening, not as separate points. The camera keeps its slow turn through all of it. With the Cascade reveal on, the cloud starts on the first layer and each further layer swells in over the time the reveal gives it. Nothing lands in a single frame. A visitor who asks for reduced motion sees today's behaviour: everything lands at once.

## Inputs (read these in your own context)

- `src/app/orbit3d.ts`, class `Orbit3DPointCloud`: `rebuildHybrid`, `finaliseCloud`, `applyLiveCloud`, `PresentedFrameYield` and `sheetPresentation`, `finishBuild`, `cancelBuild`, `get ready`, `stats`, `draw` and `drawSurface`, and the point and surface shaders with their `u_visibleIterations` culls.
- `src/app/renderer.ts`: `tick`, `prepareOrbit3dAnimations`, `advanceOrbit3dAnimations` and `advanceOrbit3dCamera`.
- `src/app/webglRenderer.ts` where it writes `canvas.dataset.orbit3dBuild`, and `src/app/rendererBackend.ts` for the calls the renderer makes on the backend.
- `src/app/styles.css`, the `.sim-view__build-spinner` rules.
- `src/sims/logistic-mandelbrot/kernel.test.cjs`, the `PresentedFrameYield` and `buildLifecycle` tests added by card 221.
- `e2e/eased-opening-225.contract.spec.ts` and `e2e/eased-opening-225.config.ts`.
- `docs/stages/221-hybrid-startup.md` for the lifecycle rules this card keeps.

Do not read anything else unless you need to; keep your context lean.

## Deliverables

All files listed here must be created or modified as needed. Paths are relative to repo root.

1. `src/app/orbit3d.ts` eases a hybrid build's arrival.
   - Sheets: from their first presented frame the sheets' light follows a smoothstep from zero to full over 600 ms. The point pass blocks the page for seconds, so it starts only once that fade has finished (about 0.65 s after the sheets' first frame); a fade still running when the pass starts would finish unseen. The wait goes through the existing `PresentedFrameYield` lifecycle: a replaced build, a lost context or a disposed renderer drops it, it runs once, and a synchronous drain does not spin on it.
   - Points: the finished cloud is uploaded as today and then revealed over 3 s. Each point has its own arrival moment, in an order fixed by a hash of the point's own index (not by layer, colour, depth or screen position), and fades up over a short ramp of its own. The share of points revealed at time t is (t / 3 s) to the fourth power: tone mapping saturates, and a share that rises in a straight line puts most of the light on screen in the first quarter second.
   - Layers: the shaders cull by layer with a fractional edge, so the layer the Cascade reveal is adding goes from nothing to full as the reveal position crosses it, on the points and on the sheets. The stacked layout of the CPU fallback draws a prefix of whole layers and may keep doing so.
   - State: the build reports `building` until the points have finished arriving. `ready` keeps its meaning (the cloud is uploaded), so the reveal and the sweep start with the points.
   - No easing at all when the visitor prefers reduced motion or when `finishBuild` drains the build for a one-shot render: sheets and points are at full strength on their first frame, with no added wait.
2. `src/app/renderer.ts` never advances the orbit camera, the sweep or the Cascade reveal by more than 0.1 s of motion for one frame, so a busy frame pauses them instead of making them catch up. It passes the reveal's fractional position to the backend. The panel's `plottedIterations` still shows whole layers, rising one at a time from 1.
3. `src/app/rendererBackend.ts` and `src/app/webglRenderer.ts` carry that fractional position to the point cloud. `data-orbit3d-build` reads `building` until the arrival has finished and `complete` only on the settled picture. The canvas also says when the points have started arriving, for the spinner.
4. `src/app/styles.css` hides the build spinner once the points have started arriving.
5. `src/sims/logistic-mandelbrot/kernel.test.cjs` gains production-linked tests of the pure parts: the sheet and point curves at their start, middle and end, full strength at once under reduced motion and after `finishBuild`, and the 0.1 s limit on one frame's motion. Card 221's lifecycle tests stay and pass.

## Constraints

- The settled picture does not change: the same vertex data, counts, colours, exposure and camera as today once the arrival has finished. Card 220's pixel contract stays green.
- The easing adds no more than 0.7 s before the point pass and 3 s of arrival after it. No other delay, no progress animation that does not show real geometry, no reduced-detail stand-in.
- `complete` means the build's arrival has finished: the sheets' fade and the points' sprinkle. Every existing browser suite waits for `data-orbit3d-build="complete"` and then reads pixels, so it must never be reported while either is still under way. The Cascade reveal is not part of the build. It is an animation that runs on after `complete`, as it does today, and its layers go on fading up then.
- The 0.1 s limit applies to the orbit3d animations only. Do not clamp the simulation clock of any other mode or simulation.
- When frames flow, the camera turns at its usual 0.05 rad/s, the sweep moves at `sweepSpeed` and the reveal takes `cascadeDuration`. Do not change the kernel's parameter schema, the presets, saved settings, the storage format, the tier overrides or the About text.
- The plain cloud geometry and the CPU-sampled fallback may ease in the same way or land as today. Either way they report `complete` only on a settled picture and raise no page error.
- Frames are not drawn while the simulation is paused today. That stays, and behaviour while paused is outside this card.
- No URL switch, no capture-only code path, no new saved setting.
- Do not edit any file under `e2e/` or `docs/stages/`. The frozen contracts of earlier cards keep their bytes.
- Run each browser suite in the foreground, one at a time, on its own port. Do not wait on a background job or use a sleep to wait for one. Do not stop a server you did not start.

## Checks

- red: EASED_225=1 npx playwright test -c e2e/eased-opening-225.config.ts
- green: npm run typecheck

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Sol runs `EASED_225=1 npx playwright test -c e2e/eased-opening-225.config.ts` on headless Chromium Metal: 5 passed, none skipped, exit 0. The five cases are the whole of this criterion. Each seeds saved settings, so it does not depend on the opening preset.
   - Arrival, desktop (1440 by 900) and tablet (1366 by 1024, touch), with nothing else moving in the picture. C1, sheets: their first frame adds at most 15% of the sheets' light, at most 65% is up after 150 ms, 90% is reached between 250 ms and 1.2 s, and the build reads `building` with the spinner showing until the points start. C2, points: their first frame adds at most 10% of the cloud's light, at most half is up after 750 ms, and 90% is reached between 1.5 s and 4.5 s. C3: every frame before the first `complete` reads `building`, `complete` is first reported with at least 98% of the cloud's light on screen, the picture then holds still, and the spinner is hidden from 600 ms after the points' first frame. C4, desktop only: `sampleCount` is changed from 48 to 32; in the frames after that change the picture clears, and the rebuild meets C1 to C3 again.
   - Layers, with the Cascade reveal on over 8 layers in 12 s. C5: the cloud's first frame is on layer 1 and layers are added one at a time. C6: once the arrival has finished, no frame adds more than a quarter of an average layer's light, and the finished reveal holds still. Layers added while the points are still arriving cannot be told apart from the arrival and are not measured.
   - Motion, with the camera turning and the sweep running. C7: no frame turns the camera by more than 0.02 rad; from the cloud's first frame no frame moves the sweep by more than 0.05 either way; after `complete` the camera turns at between 0.03 and 0.07 rad/s and the sweep has travelled.
   - Reduced motion. C8: the sheets' first frame and the cloud's first frame each carry at least 98% of their light, and `complete` follows within three frames.
   Sol's run decides this criterion; the worker's readings are evidence. Before the run Sol records `uptime`. The limits are on the candidate's own animation clock, so a busy host stretches frames but does not excuse a step. One repeat is allowed only with evidence that the first run was interrupted.
2. Sol runs `npm run typecheck` (exit 0) and the Regression commands, and reports each command with its exit and its passed, failed and skipped counts.
3. Sol reads `git diff --stat <dispatch-base> HEAD`, the diff and `git status --short`, and checks these named points and no others: only the six claimed files changed; the order in which points arrive comes from a hash of the point's own index (the browser cases cannot tell a random order from a uniform fade in a dense cloud, so this is read in the shader); the fractional layer edge is in both the point shader and the surface shader; reduced motion and `finishBuild` skip every fade and the added wait; the wait before the point pass is dropped by a replaced build, a lost context and a disposed renderer; the one-frame limit sits in the orbit3d animation path only; the uploaded vertex data is unchanged. Sol then runs three probes on a local Vite server in a fresh browser profile and records the outcome of each: (a) `#/logistic-mandelbrot` opened once, with one screenshot about a second after the points start and one after `complete`, saved as `state/evidence-225/arriving.png` and `state/evidence-225/settled.png`: the first shows the sheets under a thin cloud, the second the full picture; (b) `http://127.0.0.1:<port>/?orbit3dSampler=cpu#/logistic-mandelbrot` (the switch is read from the query before the hash) shows `data-orbit3d-sampler="cpu-sampled"` and reaches `complete` with a non-empty picture and no page error; (c) navigating to the gallery while the points are arriving and back again reaches `complete` with no page error. These points and probes are the only manual cases. Anything further Sol finds goes in `additional_findings` as a proposed follow-up with its reproduction, and fails the stage only when it breaks a listed case or another criterion.

## Regression

Sol and the worker run `npm run verify` (exit 0; on `8308c25ba` the unit run reports 564 passed, 0 failed, 186 skipped, and this card's new tests add to the passes). Sol also runs, one at a time, each on a server its own config starts with reuse off:

- `HYBRID_221=1 npx playwright test -c e2e/hybrid-startup-221.config.ts` (port 5421): 2 passed. The sheets must still be on screen within 80% (desktop) and 90% (tablet) of the time to the first cloud draw; the wait this card adds lengthens that time by about half a second.
- `HYBRID_220=1 npx playwright test -c e2e/hybrid-fixed-detail-220.config.ts` (port 5323): 2 passed. It compares the settled picture's pixels, so it shows that `complete` is reported only when nothing is still arriving.
- `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts --grep "case 6: cloud mode"` (port 5319): 1 passed.
- `npx playwright test -c e2e/smoke.config.ts -g "ogistic|kernel preset select|controls info popup"` (port 5291): 8 passed and 1 failed, the same as the base. The one failure, "logistic-Mandelbrot reports and completes the GPU cloud path" (expected `gpu-sampled`, received `cpu-sampled`), is red on the base and stays outside this card.
- `OPENS_224=1 npx playwright test -c e2e/opens-cascade-224.config.ts` (port 5424): 12 passed where card 224 has landed on the dispatch base. Sol checks `git log --oneline -5` for it. On a base without card 224 the command fails 7 of 12 as it does today, and Sol reports that reading instead: it is not this card's failure.

Any other failure in these commands fails the stage.

## Contract test

- **Test file:** e2e/eased-opening-225.contract.spec.ts
- **Assertions digest:** sha256:8a14b20428b60a7c73d0cca17c79dbaae80eb9b0dd92714723705d06e28d5ac7
- **Oracle command:** `EASED_225=1 npx playwright test -c e2e/eased-opening-225.config.ts`
- **Oracle proof:** On a copy of `8308c25ba` the command exits 1 with 4 failed and 1 passed. Both arrival cases fail at "the sheets' first frame is faint" (on desktop 19,450,182 of light in the first frame against a limit of 2,917,527), the layers case at "the cloud arrives on the first layer" (received 3) and the motion case at "largest camera turn in one frame" (0.263 rad against 0.02). The reduced-motion case passes: it freezes what must not change. See Readiness review for the positive and negative controls.

## Out of scope

Making the build faster: the operator set that aside ("we might have to speed it up later"). Moving the point pass off the main thread. The opening preset, which is card 224. Behaviour while the simulation is paused. Other simulations and other fractal modes. Thumbnails, the gallery, About text, Promo Flow and its lab cards. Republishing the lab to the site, a release, a push to `main` or `publish`. The host, quota settings and the queue.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 90 minutes
- **Spend basis:** 16M tokens per attempt including cached reads, about 11M worker and 5M verifier. The comparable landed card is 221-hybrid-startup, which changed the same build lifecycle in the same file and was judged by one browser contract: it measured 13.3M in one attempt (worker 10.9M, verifier 2.3M; `autometta attempts show`). This card touches five source files against 221's one, its stand-in is 96 changed lines, and Sol runs six regression suites and three probes against 221's three. The default three-times loop allowance applies. No metered top-ups.

## Dispatch envelope

Write `state/envelopes/225-mandelbrot-eased-opening.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command with its exit and its passed, failed and skipped counts, and the numbers the contract logs for each case. Missing evidence cannot earn PASS. Commit the code before the envelope. No push, release or publish by the worker.

## Family-specific notes

The GUI seat uses Chromium Metal through the card's own server config on port 5425. Check `lsof -nP -iTCP:5425 -iTCP:5424 -iTCP:5421 -iTCP:5323 -iTCP:5319 -iTCP:5291 -sTCP:LISTEN` before a browser suite and do not stop a server that is already there. Never touch port 5173. The worker runs the Checks and `npm run verify` and records the results. Sol reruns them, runs Regression, reads the diff and runs the three probes. No operator criterion: the operator looks at the opening in his own browser after landing.

## Readiness review

Prepared on 2026-12-25 on this Mac, headless Chromium Metal, on disposable copies of `8308c25ba`. The host was busy throughout (load averages 19 to 28 from system indexing, a backup and another repository's stage), so no time below is a reference.

How the contract measures. It wraps the canvas's draw calls and, for every frame presented, reads the whole framebuffer and sums the light added since the last frame that drew neither sheets nor cloud. The sheets' plateau and the cloud's gain are taken from the build itself, so every limit is a share of the candidate's own picture and none is a pixel count from this Mac. With the saved settings each case seeds, nothing else in the picture moves.

Red on the base: `EASED_225=1 npx playwright test -c e2e/eased-opening-225.config.ts` exits 1 with 4 failed and 1 passed, as Oracle proof records. The base shows the whole of the sheets' light in their first frame, the whole of the cloud's in its first frame, the cloud's first frame on layer 3, a camera turn of 0.265 rad and a sweep move of 0.635 in one frame.

Positive control: a stand-in of 96 changed lines across `orbit3d.ts`, `renderer.ts`, `webglRenderer.ts` and `styles.css`, in a disposable copy and never committed, passes all 5 cases (exit 0). Its readings: sheets at 0% in their first frame, 53% to 56% after 150 ms and 90% at 368 to 372 ms; cloud at 0% in its first frame, 13% to 15% after 750 ms, 90% at 1.90 s (desktop) and 2.35 s (tablet), `complete` at 3.0 s with all of the light; the rebuild the same; layers starting on 1 with six added after `complete` and no frame adding more than 6.5% of a layer; camera 0.005 rad and sweep 0.012 at most in a frame, 0.050 rad/s afterwards; under reduced motion both parts whole in their first frame and `complete` on the next. The limits sit well clear of those readings except the 150 ms one (65% against 53% to 56%), which was loosened once from 60%. The stand-in is not a reference to port: it passes the reveal position through a window global, has no unit tests and carries build flags for the controls below.

Negative controls: seven wrong builds of the stand-in, each fails the case that guards it at the named assertion.

| Wrong build | Case | First failing assertion |
| --- | --- | --- |
| Sheets land in one frame | arrival desktop | "the sheets' first frame is faint" |
| Cloud lands in one frame | arrival desktop | "the cloud's first frame adds little" |
| `complete` reported when the points start | arrival desktop | "complete only once the picture has settled" |
| Spinner kept until `complete` | arrival desktop | "no spinner over the arriving points" |
| Layers land in one frame | layers | "no layer lands in one frame" |
| No limit on one frame's motion | layers, motion | "the cloud arrives on the first layer"; "largest camera turn in one frame" |
| Reduced motion ignored | reduced motion | "the sheets land whole" |

The third, fifth and sixth were run again after the cold read changed their cases. Two assertions added by the cold read have no wrong build of their own: "building on every frame before that" and the rebuild's anchor to the setting change.

Regression rehearsal, each command on the base and on the stand-in:

| Command | Base | Stand-in |
| --- | --- | --- |
| `npm run typecheck` | exit 0 | exit 0 |
| `npm test` | 564 passed, 0 failed, 186 skipped | the same |
| `HYBRID_221=1 npx playwright test -c e2e/hybrid-startup-221.config.ts` | 2 passed | 2 passed |
| `HYBRID_220=1 npx playwright test -c e2e/hybrid-fixed-detail-220.config.ts` | 2 passed | 2 passed |
| `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts --grep "case 6: cloud mode"` | 1 passed | 1 passed |
| `npx playwright test -c e2e/smoke.config.ts -g "ogistic\|kernel preset select\|controls info popup"` | 8 passed, 1 failed | the same case fails the same way |
| `SORTING_206=1 npx playwright test -c e2e/self-sorting-gpu-206.config.ts` | not run | 10 passed |
| `HYBRID_212=1 npx playwright test -c e2e/hybrid-cull-212.config.ts` | 4 passed, 2 failed | 5 passed, 1 failed |
| `HYBRID_216=1 npx playwright test -c e2e/hybrid-seams-216.config.ts` | 1 passed, 5 failed | the same five cases fail |
| `HYBRID_217=1 npx playwright test -c e2e/hybrid-under-217.config.ts` | 4 passed, 3 failed | the same three cases fail |

Card 221's ratio holds with the added wait: on the stand-in the sheets are on screen at 5.9 s against a first cloud draw at 11.5 s on desktop (0.51 against a limit of 0.80) and at 3.7 s against 5.4 s on the tablet viewport (0.69 against 0.90). On the base the desktop figures were 5.9 s and 10.9 s.

With card 224. Both stand-ins in one copy, with the Cascade preset in inside-out colour as card 224 now leaves it: `OPENS_224=1 ...` 12 passed, this contract 5 passed, `HYBRID_221=1 ...` 2 passed.

Neighbour checks left out of Checks and Regression, with reasons. `HYBRID_212`, `HYBRID_216` and `HYBRID_217` are already red on the base and stay out of both lists: they pin point counts, layout counters and frame hashes from before cards 219 and 220 changed the geometry. On the stand-in the same cases fail as on the base (212's left-end pixel match; 216's five; 217's two frame hashes and its counters). The base's second 212 failure was a frame-time bound missed on the busy host. `SORTING_174`, `SORTING_205` and the self-sorting kernel contract share only `src/app/renderer.ts` with this card, whose change there sits inside the orbit3d animation step; they were not rehearsed, and `SORTING_206`, which exercises the same renderer and backend, passed. `PICTURE_DISPLAY=214` draws the picture networks, which never enter the orbit3d path; its run on the stand-in was stopped after its first case failed on a picture comparison and it was not rehearsed further. Both are gaps.

Gaps. The random order of the points is read in the shader, not measured. Layers added while the points are still arriving are not measured. The CPU-sampled path and the plain cloud are covered by Sol's probe and by the 219 case only. Behaviour while paused is outside the card. The Safari and physical-device look is the operator's own, after landing. No phone-tier case is frozen.

Cold read: GPT-6.1 Sol at medium, read-only, on `8308c25ba` with the card and test present but uncommitted. One blocker and five gaps, all folded in. The blocker: the card forbade `complete` while anything was fading, yet the layers case needs layers added after `complete`; `complete` now means the build's arrival only, and the Cascade reveal runs on after it. The gaps: an earlier false `complete` could escape (now every frame before the first `complete` must read `building`); a layer could pop on a frame other than the one that raises the count (now every frame after the arrival is measured); the rebuild was not tied to the setting change (now only frames after the change count); the sweep was checked one way only (now either way, from the cloud's first frame); the CPU probe's URL was unstated (now given). The reader also asked how "224 then 225" is enforced; the card now says it is queue order, not a dependency. The digest moved from `sha256:23ce98dd6bedb67f7d312121aa36d6669515b4e959a7388964ba3cbe2c336258` to the one recorded above.

Preparation receipt: strict lint OK; base red, positive control, seven negative controls, regression rehearsal, claims closure and one cross-family cold read ran as described above. `autometta card-test` runs on the commit that adds this card and again once card 224 has landed; the harness keeps each receipt. Logs for every figure in this section, the stand-in diff and the cold read are under `state/evidence-225/prep/` on this machine (untracked).
