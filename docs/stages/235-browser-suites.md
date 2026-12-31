# Stage card 235-browser-suites: The browser suites of the hybrid and Fractal cards pass again, from one command

## Metadata

- **Authored:** 2026-12-28
- **Orchestrator:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Worker:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** high
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/235-browser-suites
- **Depends on:** 227-hybrid-resize
- **Dispatch:** serial
- **Requires GUI:** true
- **Worktree dependencies:** local-copy
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** The work is measuring today's picture carefully and carrying existing cases forward without weakening them. It has no design question and no interface, so a frontier worker would add cost and no accuracy: Opus 5.6 at high. Sol 6.1 runs the suites on the same Metal host and compares each replacement with the case it replaces, from the other family. The operator agreed both seats and high effort on 2026-12-28.
- **Open decisions:** none

## Surfacing concern

On 2026-12-28 every suite below was run in full on `6e447aca1`. Six are green (cards 210, 220, 221, 224, 226 and the cycling contract of card 98). The others hold 23 failing cases, and none of them points to a fault in the app:

- 14 were superseded by title in later cards (216, 219 and 226), and those cards say so, but no list a command can read does. Whoever runs a suite in full sees red.
- One in card 212's suite compares the left end of the opening with the plain cloud. Card 220 gave the hybrid picture its own fixed point density; the case read 0.8155 at `6b9ac2008`, before it, and 0.6847 at `9d8f219ec`, with it, against a floor of 0.75.
- Five in card 219's suite. Case 1 reads the sheet mesh by wrapping a module the page used to run; since card 226 a worker builds the mesh and the page sees none. Read with workers switched off, every measure of shape passes on both tiers (459 and 310 seams judged, none off its own cycle; 32 of 32 roots met; no downward or mixed normals; no duplicate triangle, overused edge or T-junction). Its counters, and cases 4, 7 and 8, hold the counts and frames from before card 220. Case 5 reads 1.1417 on the bulb rim against 1.14.
- Two in card 192's suite and one in card 198's. Card 195 raised the zoom ceiling from 1e8 to 1e30. Card 194 replaced the reduced-quality renders of a gesture with re-projected frames, so the count the case reads stays at 0 by design (`previewParams` in `src/app/renderer.ts`). Commit `6caaec39b` made Lit the default and updated card 198's desktop cases to select Flat first, but not the tablet one, which has compared Lit with Lit since.

The operator was shown this list on 2026-12-28 and approved it: retire the 14 and card 212's case; replace the other eight, using today's picture for the counts and image comparisons, with the bulb-rim limit at 1.15; leave the old test files unedited; one list naming the retired cases and one command that runs everything else.

## Objective

`node scripts/run-browser-suites.cjs` runs every browser suite of the hybrid and Fractal cards except the cases the operator retired, and exits 0 on `dev`. `node --test scripts/browser-suites-235.contract.cjs` shows that the list retires what was approved and nothing else, and with `SUITES_TEETH=1` that the replacement cases catch an app broken on purpose.

## Visual goal

None: no pixel of the app changes. This card repairs the tests that hold the picture.

## Inputs (read these in your own context)

- `scripts/browser-suites-235.contract.cjs`: the approved list, the names it expects and the faults the replacements must catch.
- `e2e/hybrid-roots-219.contract.spec.ts` and its config, whole: cases 1, 4, 5, 7 and 8 are carried forward from it.
- `e2e/fractal-hook-192.contract.spec.ts` (the two cases named in the contract), `e2e/fractal-lit-198.contract.spec.ts` (the tablet case, and the first case for how Flat is selected), their configs.
- `e2e/fractal-navigation-194.contract.spec.ts` only where it reads `frameLog()`; `src/app/fractalHook.ts`.
- `src/app/orbitSheetWorker.ts` and, in `src/app/orbitSheets.ts`, `SheetStage`, `SheetWorkerReply` and `sheetParentMesh`: the message that carries the mesh to the page.
- `e2e/inside-out-cycling.spec.ts`, the case that resets to defaults.
- The Regression sections of `docs/stages/216-hybrid-seams.md`, `docs/stages/219-hybrid-roots.md` and `docs/stages/226-hybrid-smooth-startup.md`, for which card superseded what.

Do not read anything else unless you need to; keep your context lean.

## Deliverables

All files listed here must be created or modified as needed. Paths are relative to repo root.

1. `e2e/browser-suites.json`: `{ "suites": [...], "retired": [...] }`. A suite is `{ "id", "config", "env" }`, where `id` is the spec's file name without `.contract.spec.ts` or `.spec.ts`. The suites are the thirteen named in the contract's `KEPT`, the four in `ALSO` (`inside-out-cycling` is card 98's `inside-out-cycling.contract.spec.ts`) and the two new ones. A retired case is `{ "suite", "title", "by", "why" }`: its exact title without the describe block, the id of the card that retires it, and a sentence a reader can check.
2. `scripts/run-browser-suites.cjs`, no new dependency. It runs the suites one at a time, each through its own config, without the retired cases.
   - `--only id,id` runs some of them. `--suites FILE` reads another list. `--list` runs nothing and prints `{ id: [{ "project", "title" }] }`, every case that would run, as JSON on stdout.
   - `--json` prints only `{ "cases": [{ "suite", "project", "title", "status", "errors" }] }` on stdout after the run, with `status` one of `passed`, `failed`, `skipped` and `errors` the message of every failed assertion, in order. Without it, one line per suite with its passed and failed counts and its time, and the title of each failed case.
   - It exits 0 only if every case it planned ran and passed and none was skipped. A retired title that no suite has, a suite with nothing left to run and a config that fails to load each stop it with an error that names them.
   - Cases are left out by exact title, so a case whose name merely contains a retired one still runs.
3. `e2e/hybrid-roots-235.spec.ts` and its config (port 5435): five cases whose titles start `mesh:`, `picture:`, `outlines:`, `geometry switch:` and `frames:`, carried forward from card 219's cases 1, 4, 5, 7 and 8.
   - `mesh:` reads the mesh from the message the lead worker posts to the page, by wrapping `Worker` before the page loads, with workers on as a visitor has them. The seams, roots, normals and topology are judged on the shared mesh (`parentVertices`, `parentIndices`), as card 219 judged them; the topology of the whole mesh, bulb sheets included, is read too and its duplicates, overused edges and T-junctions are recorded in the envelope. `data-orbit3d-triangles` is compared with the whole mesh, since the canvas counts the bulb sheets. It fails if no mesh arrives.
   - Every limit and constant of the carried cases stays as it is, except the ones the operator approved: these are read from the picture on this card's base: the hybrid layout and drawn counters (`HYBRID_LAYOUT`, `HYBRID_DRAWN`), the four hybrid frame hashes (`HYBRID_OPENING_SHA`, `HYBRID_JUST_ABOVE_SHA`, `HYBRID_OPAQUE_OPENING_SHA`) and the picture case's reference readings per pose (mean, sparkle, tiles). `BULB6X_ROUGHNESS_CEILING` becomes 1.15. Every solver constant, coverage floor, error count, tolerance, ratio band, camera pose and cloud literal keeps its value.
   - `geometry switch:` waits at most 30 s after each switch for the build to settle, without failing on the wait, and then asserts the geometry the canvas reports, with card 219's message ("data-orbit3d-geometry after switching to cloud").
   - A counter and a picture reading are pinned after two cold loads agree on them. A frame hash is pinned after ten cold loads: the one read most often, which must be at least five of the ten; with none, return `partial`. The case passes on any of three loads, as card 219's does. The envelope lists every load's reading for every pinned value.
   - `picture:` and `frames:` read a pose only once the picture has stopped changing: they take a shot a second until three in a row are the same, for at most 20 s, and judge the last one. The first shot after a load can come before the picture has settled: on 2026-12-29 the tablet opening differed on 2 of 10 loads at the first shot and on none 3 s later, and one run of card 219's way of reading missed the tablet hash on all three loads. The comparison itself stays exact.
4. `e2e/fractal-235.spec.ts` and its config (port 5436): `setView clamp:` is card 192's clamp case with 1e30 as the ceiling, asked for with a zoom above it (1e40, where card 192 asked for 1e12), and no other change to what it asserts; `wheel gesture:` is card 192's gesture case, where "reduced-quality renders during the gesture" becomes at least three `reprojected` frames in `frameLog()` between the first notch and the settled frame, with a zoom that never falls, and every other assertion stays; `tablet Lit:` is card 198's tablet case with Flat selected first. Their messages hold "the zoom ceiling", "re-projected frames" and "Lit differs from Flat", so that a failure can be told from a crash.
5. `e2e/inside-out-cycling.spec.ts`: after a reset to defaults the geometry expected is `hybrid`, the default since `ef5604fb9`. Nothing else in the file changes.
6. `README.md`: two or three sentences where browser tests are described, naming the command, `--only`, and what the retired list is for. Say that it needs the GPU and takes about an hour.

## Constraints

- No file under `src/` changes, and no frozen test: the files named in the contract's `KEPT`, and the tests of cards 98, 226, 227 and 234, keep the bytes they have on this card's base.
- A replacement is no weaker than the case it replaces. Any limit, constant or assertion that differs from card 219's, 192's or 198's is one of those named in Deliverables 3 and 4.
- If a carried case fails on the base for a reason other than the ones in the Surfacing concern, that is a finding about the app: stop, keep the evidence, and return `partial`. Do not adjust the case.
- Browser suites run one at a time, in the foreground. Do not wait on a background job or use a sleep to wait for one. The whole run is longer than one tool call: run it in groups with `--only`. Never touch ports 5173, 5430 or 5442.
- Do not commit; the harness commits the candidate.

## Checks

- red: node --test scripts/browser-suites-235.contract.cjs
- green: npm run typecheck

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Sol runs `node --test scripts/browser-suites-235.contract.cjs`: 5 passed, 0 failed, 4 skipped.
2. Sol runs `SUITES_TEETH=1 node --test --test-name-pattern "teeth" scripts/browser-suites-235.contract.cjs` (the pattern must come before the file): 4 passed, 0 failed, 0 skipped. Each breaks a scratch copy of the tree in one stated way and requires the named replacement cases to fail on the assertion that reads the damage, by its message: period-3 sheets moved off their cycle (`mesh:`, `picture:`, `frames:`), outlines cut to whole cells (`outlines:`), a Geometry switch that builds nothing (`geometry switch:`, while `frames:` still passes), and the zoom ceiling, the wheel's moving frames and Lit each lost (the three Fractal cases). They may be run one at a time by name.
3. Sol runs `node scripts/run-browser-suites.cjs`, in groups with `--only` that together cover every suite: every case passes and none is skipped. `hybrid-smooth-226`, `hybrid-edge-211`, `hybrid-cull-212` and `eased-opening-225` time frames: before the group that holds them Sol starts nothing for five minutes and records `uptime` and two readings of `ioreg -r -c AGXDeviceUserClient -d 1` ten seconds apart. One repeat of a suite is allowed only with evidence that the first run was interrupted or that another process used a second or more of GPU time. One exception: `hybrid-startup-221`'s desktop case is known to miss its 0.80 ratio at times with no fault in the build (card 227's Regression section gives the readings). If "real geometry visible before cloud startup ends" is that suite's only failed assertion, Sol runs the suite again, up to twice more, and one run with every case passed meets this criterion for it. All readings go in the verdict.
   **Changed by the operator on 2026-12-30, after two verifications failed on timing alone:** `hybrid-light-210`, `hybrid-edge-211`, `hybrid-cull-212` and `hybrid-smooth-226` stay in the command and keep their limits, but a miss in a scheduled seat does not fail a card. They are judged on runs from a terminal, which the orchestrating chat makes. Suite 212 on this card's code, tablet at 6x, limit 7.5 ms: 8.4, 7.9 and 10.6 ms as a launchd job, 8.9 ms as an interactive launchd job, 5.2, 5.2 and 5.3 ms from a terminal. A miss from a terminal still counts.
4. Sol compares each of the eight replacements with the case it replaces, side by side, and reads `git diff --stat <dispatch-base>`, `git status --short` and every untracked deliverable (the candidate is not committed), and checks these named points and no others: only the eight files named in Deliverables changed; every constant and assertion that differs is one Deliverable 3 or 4 names; the mesh comes from the worker's message with workers on; the envelope gives, for each pinned count and hash, the loads it was read on and their values; each `why` in the list is true of the card it names. These points are the only manual cases. Anything further Sol finds goes in `additional_findings` as a proposed follow-up with its reproduction, and fails the stage only when it breaks a listed case or another criterion.

## Regression

Sol and the worker each run `npm run verify` (exit 0), as that one command and not as its parts run side by side. Criterion 3 is the regression run of the browser suites.

Suites left out, with reasons: the lab's other opt-in suites (cards 169 to 191, 194 to 197 and 199 to 223 outside the hybrid geometry) were not run on 2026-12-28 and are not known to be stale. Card 162's opening-defaults test drives no browser and was brought up to date on 2026-12-28. `NCA_BUTTERFLY=204 npx playwright test -c e2e/nca-butterfly-204.config.ts`, `src/sims/neural-cellular-automaton/butterfly-default.contract.test.cjs` and `scripts/check-contract-test-gate.sh` share only `README.md` with this card, which gains two or three sentences about browser tests.

## Contract test

- **Test file:** scripts/browser-suites-235.contract.cjs
- **Assertions digest:** sha256:a27ee1fa06b81b0645d8db4d12f7beea082c8185cf5bf704e0baa2e4ec6ccf92
- **Oracle command:** `node --test scripts/browser-suites-235.contract.cjs`
- **Oracle proof:** On `dev`'s code (`6e447aca1`) the default run exits 1: the kept files' bytes pass; the list, the runner, the stale entry and the cycling expectation fail; the four fault tests skip. On a throwaway list, runner and replacement cases (2026-12-28) the default run gives 5 passed and 4 skipped, and three wrong lists or runners (a case retired without approval, an approved case left out, a stale entry let through) each fail by name. The replacement cases on `dev`'s code: the three Fractal cases pass in 7 s; of the five sheet cases, which take about nine minutes, every check of the sheets' shape and outline passes and only the stored counts, picture readings and hashes of the older picture fail, with each frame hash the same on three loads of three. The four fault tests on that build: the Fractal, outline and period-3 faults are caught by the named assertions. The Geometry fault is not caught on `6e447aca1`, because the build key there also holds the window's size for hybrid alone; with those two entries out of the key, as card 227 leaves it, it is caught at "data-orbit3d-geometry after switching to cloud". This card therefore needs card 227 landed. Repeated on 2026-12-30 on `73ddba9f0`, with card 227 landed and the picture readings pinned: the default run is the same on both sides; the five sheet cases pass in 7 minutes; the four fault tests pass, each named case failing on its named assertion and `frames:` passing under the Geometry fault (606 s, 606 s, 410 s and 8 s). The fault tests' time limit was then doubled, to 1,700 s for the run and 1,800 s for the test, because a queued seat can be slower; nothing else in the frozen block changed.

## Out of scope

Any change to the app. Editing, moving or deleting an earlier card's test. A scheduled or automatic run of the suites. A release, a push to `main` or `publish`, publishing to Promo Flow. The host, quota settings and the queue.

## Budget

- **Worker wall-clock:** 180 minutes
- **Verifier wall-clock:** 150 minutes
- **Spend basis:** 16M tokens per attempt including cached reads, about 10M worker and 6M verifier. There is no landed card of the same kind; the nearest is 220-hybrid-fixed-detail, whose verifier ran a comparable set of suites for 5.8M and whose Opus worker spent 16.9M on a renderer change, against test files only here. The default three-times loop allowance applies. No metered top-ups.

## Dispatch envelope

Run the card's Checks with `scripts/run-checks.sh --out FILE CARD`, repeating the same call while it exits 3; the worker's FILE goes in its temporary directory and the verifier's in its evidence directory. Write `state/envelopes/235-browser-suites.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command with its exit and its passed, failed and skipped counts, the readings behind every pinned value, and the whole mesh's topology counts. Missing evidence cannot earn PASS. No push, release or publish by the worker.

## Family-specific notes

The GUI seat uses headless Chromium Metal and Playwright WebKit, each suite on its own config's port. Cards 212, 215 and 217 share port 5312, so suites never overlap. Check with `lsof -nP -iTCP -sTCP:LISTEN` that a suite's port is free and do not stop a server you did not start. The GPU is free for this card at any hour, 22:00 to 08:00 UTC included: on the evening of 2026-12-29 the operator put the lab's cards ahead of the Viewer's nightly batch, and the Viewer's own chat confirmed at about 21:40 UTC that it starts nothing until the lab's chat tells it the lab has finished. Handover notes in other repositories that still name 22:00 are older than that. Look for another browser suite in flight, not at the clock.

## Readiness review

Prepared on 2026-12-28 to 30 on this Mac by the orchestrator, with a throwaway list, runner and replacement cases on a copy of `dev` beside the carding lane. Headless Chromium Metal and Playwright WebKit.

Red on the base, positive control and fault tests: as Oracle proof records. Rehearsed through the throwaway runner on `73ddba9f0`, with the approved cases left out, passed cases in brackets and none failed or skipped: `fractal-hook-192` (9), `fractal-lit-198` (6), `inside-out-cycling` (4), `fractal-235` (3), `hybrid-roots-235` (5), `hybrid-edge-211` (5), `hybrid-cull-212` (5), `eased-opening-225` (3), `hybrid-light-210` (6), `hybrid-drop-215` (2), `hybrid-seams-216` (1), `hybrid-under-217` (4), `hybrid-roots-219` (3), `opens-cascade-224` (12). The five not repeated here (cards 220, 221, 226, 227 and 234) passed in card 227's verification on the same code, run directly and not through the runner.

What the rehearsal changed: `picture:` and `frames:` wait for a picture that has stopped changing (Deliverable 3). Before that, `frames:` failed once on the tablet opening, on three loads of three, and passed on the next run.

Cold read: GPT-6.1 Sol at high, read-only, on 2026-12-28. Five blockers, all folded in: the filter before the file name, the bounded wait after a Geometry switch, a zoom asked for above the ceiling, the runner's cases compared with Playwright's own list, and each fault caught on its named reading and not on a crash. Its minor points on which constants may be pinned, which hash is chosen, the triangle count and the uncommitted diff are folded in too. The settled-picture rule and the longer time limit came after it and were not read by a second family.

Gaps. The pinned values above are the orchestrator's and are not on the card; the worker reads its own. `hybrid-startup-221` can miss its ratio with no fault in the build; criterion 3 says what to do.

Preparation receipt: strict lint OK; base red, positive control, four fault tests and one cross-family cold read as above.

## Recovery log

- Fixer round 1, dispatched 2026-12-30T07:08:08Z on base 18881085885faf12cde7c61a12012e1e90100e06. Fixed from 1551886cd4432b80fcd5fbf351e76626b7a209dc (wip/235-browser-suites-attempt-1) in 33f2a71a431e0bed43bf843339ce93d6e96f1b32. A GPU suite started before the previous one had ended, so its result is not isolated evidence., A waiting limit in a replacement case or its config differs from the case it was carried from, without Deliverable 3 or 4 naming it., The same as criterion 4: a carried limit that differs from its source without approval.. Evidence in state/uat/235-browser-suites/fix/1/evidence.md.

## Recovery log

- Fixer round 2, dispatched 2026-12-30T10:12:08Z on base 18881085885faf12cde7c61a12012e1e90100e06. Fixed from 33f2a71a431e0bed43bf843339ce93d6e96f1b32 (wip/235-browser-suites-attempt-2) in 6ad887d5b8c0a19b86570ff99100a7f89ab7097e. Setup shared between cases from different source cards carries one source's assertion into a case whose source lacks it., not reproduced. Evidence in state/uat/235-browser-suites/fix/2/evidence.md.

- 2026-12-30T19:52:28Z: operator waived criteria 3,5,6,7,8 and accepted candidate `6ad887d5b8c0a19b86570ff99100a7f89ab7097e`. Note: Operator, 2026-12-30: at 17:56Z 'yes change card 235 that way and send me the link' (land on the cases that do not depend on how the check is started; the four timing suites run from a terminal and do not block a card in a scheduled seat), and at about 19:20Z 'yes' to landing with suite 226's miss recorded. Terminal runs on the candidate: 210 6/6, 211 5/5, 212 5/5, 226 13/14 (rebuild ratio 0.278 against 0.3). That miss is a real slowdown from card 234, which gets its own card. Other 95 cases passed in the scheduled check.
- 2026-12-30, terminal runs behind that acceptance: `hybrid-light-210` 6 passed, `hybrid-edge-211` 5, `hybrid-cull-212` 5, `hybrid-smooth-226` 13 passed and 1 failed ("the sheets brighten with the wait for the points", desktop rebuild, 0.278 against 0.3). That failure is a slowdown in the app from card 234 (`b018a5e5e`). The same case in turn, three runs each: before it, points 4.6 to 5.0 s after the sheets on a first build and 4.9 to 5.6 s on a rebuild; on this card's code 5.9 to 6.0 s and 6.5 to 6.9 s, with a rebuild ratio of 0.304 to 0.319. Card 234 alone reads the same as this card's code. The operator first asked for card 234 not to be released before a fix. Measured afterwards on the opening itself the delay is about 0.5 s, and the operator lifted that hold the same evening; the fix is a small, low-priority card 236.
