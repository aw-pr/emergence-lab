# Stage card 234-hybrid-cascade-sheets: The Logistic Mandelbrot hybrid picture keeps its smooth sheets at every sample count

## Metadata

- **Authored:** 2026-12-28
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.6 <claude-opus-5-6@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** medium
- **Verifier effort:** medium
- **Base branch:** dev
- **Run branch:** autometta/234-hybrid-cascade-sheets
- **Path claims:** src/app/orbit3d.ts, src/app/orbitSheets.ts, src/app/orbitSurface.ts, src/app/orbitBulbs.ts, src/app/orbitHybridDetail.ts, src/app/orbitSheetWorker.ts, src/sims/logistic-mandelbrot/kernel.test.cjs, tsconfig.test.json
- **Dispatch:** serial
- **Requires GUI:** true
- **Worktree dependencies:** local-copy
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 2
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** The change is about a hundred lines in a renderer whose eight-sample picture must not move by a byte, with a throwaway build already proving the approach, so the worker is Opus 5.6 at medium and not a frontier model. Sol 6.1 reruns the browser contract and the regressions on the same Metal host and reads the diff from the other family.
- **Open decisions:** none

## Surfacing concern

On 2026-12-28 the operator reported, with two screenshots from Chrome on this Mac: "there are some jagged edges on the mandlebrot set (logistic) on the pettles these may have apprared after we did the load timing". The petals are the sheets of the child bulbs standing on the main body; their outlines carried square notches the size of a lattice cell.

Measured that day in headless Chromium Metal at 1440 by 900 and device pixel ratio 2:

- The load-timing card (226) is not the cause: the build before it (`21c311bb3`) and `dev` draw the same notched frame under the operator's settings.
- The cause is the sample count. Card 224 made the simulation open on the Cascade preset, which plots 48 orbit samples; every hybrid card before it (210 to 221) was built, tested and accepted at 8. At the closest zoom on the petals the hybrid picture has 1,088,185 sheet triangles and smooth outlines at 8 samples, one notch at 12 (780,898 triangles), and several at 48, 64 and 96 (768,633).
- Two rules produce it. The shared mesh draws a sheet for every cycle "up to the sample count", so above 8 samples it tries cycles of 9 to 32: the small bulbs of those cycles take lattice cells from the petal they stand on and are too small to mesh, which leaves cell-shaped holes in the petal. And the sheets of the forty small bulbs (card 219) and the fixed point detail (card 220) are built only when the sample count is exactly 8.

Asked how far the fix should go, the operator chose "Full hybrid at 48": the Cascade opening gets the sheets of the accepted eight-sample picture, small bulbs included. Asked who cards it: "This chat cards it".

A throwaway build of that choice (not committed; Deliverables describes its diff) draws at 48 samples the same 1,088,185 triangles as at 8. In the flat diagnostic at the operator's view, 57 pixels of the eight-sample sheets are absent from its 48-sample frame and the largest patch of them is 2 pixels; on `dev` 101,683 are absent in patches of up to 21,258.

That choice changes the 48-sample picture, which card 226's contract froze by hash ("the settled frame is the one drawn before this card", in its two `light` cases, three runs with WebKit). Those words approve the change and cover that one assertion. The orchestrator amended card 226's test in the commit that carries this card: the hash literal and its expectation are removed and every other assertion of those cases keeps its bytes. Card 226 records the amendment with the old and new digests. No other test or card pins the old digest.

## Objective

At every sample count the hybrid picture of Logistic Mandelbrot draws the sheets of the accepted eight-sample picture: the bulbs up to a cycle of eight from the shared mesh, with smooth outlines, and the forty small bulbs as their own sheets. `CASCADE_234=1 npx playwright test -c e2e/hybrid-cascade-234.config.ts` shows it.

## Visual goal

A visitor opens the simulation, lets the Cascade reveal run, and zooms in on the petals that stand on the main body. Each petal's outline is one smooth curve down to its root, as it is at 8 samples today; no square bites, no missing corners. The small bulbs beside the roots are glassy sheets with their own smooth outlines, where today at 48 samples they are loose clouds of dots. The mist of points around everything is unchanged.

What a failure looks like: a notch is a square or stepped bite one lattice cell across in a petal's outline, with the background showing through it. What is present on both builds and is not a failure: the specks of the cloud around the sheets, the bright seam where two sheets overlap, and the thin hooks beside a root that card 219 accepted.

Reference: `state/evidence-234/prep/` on this machine (untracked) holds the operator's view on `dev` and on the throwaway build, in the normal picture and in the flat diagnostic.

## Inputs (read these in your own context)

- `src/app/orbitSheets.ts`: the two places the sheet build compares a cycle with the sample count, and the block that builds the bulb sheets ("built together, only for live GPU sampling at eight samples").
- `src/app/orbitSurface.ts`: `orbitSurfaceSamplePeriod` and the cell loop of the mesh builder, which apply the same ceiling.
- `src/app/orbit3d.ts`: the `bulbSheets` field of the sheet job, `sheetBulbOutlines`, `fixedDetailLayout`, the two `cloudOptions(...)` calls, the branch that applies the fixed point detail or `withoutIdleDarkSlots`, the stacked fallback, and the surface shader's `u_ownOutlinePeriod`.
- `src/app/orbitBulbs.ts` (`appendOrbitBulbSheets`, `OrbitBulbOutlines.contains`) and `src/app/orbitHybridDetail.ts` (`HYBRID_DETAIL_SAMPLE_COUNT`, the guard that refuses any other count).
- `src/sims/logistic-mandelbrot/kernel.ts` for the sample count's range (8 to 96) and `src/app/presets.ts` for the presets that set it (Cascade and Full object 48, Bifurcation curtain 64).
- `e2e/hybrid-cascade-234.contract.spec.ts` and `e2e/hybrid-cascade-234.config.ts`.
- `docs/stages/219-hybrid-roots.md` and `docs/stages/220-hybrid-fixed-detail.md` for the eight-sample rules this card keeps.
- `docs/INTERFACE.md`, "Testing a pure `src/app` module".

Do not read anything else unless you need to; keep your context lean.

## Deliverables

All files listed here must be created or modified as needed. Paths are relative to repo root.

1. `src/app/orbitSheets.ts` and `src/app/orbitSurface.ts`: the shared mesh draws a sheet for cycles of one to eight at every sample count. Today the ceiling is the sample count. The kernel's least sample count is 8, so the eight-sample build is untouched. A cell whose cycle is longer than eight is cloud, as a cell of cycle nine is at 8 samples today, and no longer takes lattice cells from a sheet.
2. `src/app/orbit3d.ts`, with `src/app/orbitBulbs.ts`, `src/app/orbitHybridDetail.ts` and `src/app/orbitSheetWorker.ts` only as far as it needs:
   - The sheets of the forty small bulbs are built at every sample count, under the conditions that hold at 8 today (live GPU sampling and the raised detail tier), and are cut to their own outlines as at 8.
   - The fixed point detail of card 220 and its packed layout stay at exactly 8 samples. At 48 samples the cloud plots whole cycles and needs no filling.
   - At a sample count above 8, a point whose cycle is longer than eight and which lies inside the outline of a bulb that is drawn as a sheet is not drawn: the rule the fixed point detail's second step applies at 8 samples. Every other point is drawn as today. `data-orbit3d-hybrid-drawn-points` counts the points drawn after this rule.
   - The order in which the Cascade reveal shows a bulb's sheet stays as it is at 8 samples: every sheet, bulbs included, is whole by the eighth iteration at any sample count.
3. `src/sims/logistic-mandelbrot/kernel.test.cjs` (and `tsconfig.test.json` if a module joins its list): production-linked unit tests that the sheet rule accepts a cycle of eight and refuses a cycle of nine at 8, 9, 48 and 96 samples, and that the point rule of Deliverable 2 hides a point of cycle twelve inside an accepted outline and keeps a point of cycle twelve outside it and a point of cycle four inside it.

The throwaway build did this in 126 diff lines: a ceiling of eight at the four comparisons of Deliverable 1; the bulb-sheet condition widened from "exactly 8 samples" to "at least 8"; a second flag beside `fixedDetailLayout` for "bulb sheets are drawn", which now feeds `u_ownOutlinePeriod`, while `fixedDetailLayout` and both `cloudOptions(...)` calls stay tied to exactly 8; and a loop before `withoutIdleDarkSlots` that zeroes the weight of the points Deliverable 2 names and takes them off the drawn count. It is a description, not a reference to port, and it left the reveal ranks of the bulb sheets as they are at 8.

## Constraints

- The eight-sample hybrid picture does not change. It is judged three ways: this card's contract pins the triangle and point counts card 220 froze, card 220's contract compares its pixels at four poses, and criterion 3 has Sol confirm that at a sample count of 8 every changed comparison and condition takes the path it takes on the base.
- The plain cloud geometry does not change at any sample count. The contract pins its counts at 48 samples, card 219's case 6 compares it at 8, and criterion 3 has Sol confirm that nothing changed runs for it, or that what runs gives the result it gives on the base.
- Do not make the build slower than it needs to be: the bulb sheets are built where they are built today, in the sheet job the workers run. No frozen limit compares build times; the verifier records them.
- Do not change the kernel's parameter schema, the presets, saved settings, the storage format, the tier overrides, the density card 220 set, the About text, `src/app/webglRenderer.ts` or `src/app/orbitBulbs.json`. No new saved setting, no URL switch, no capture-only code path.
- Do not edit any file under `e2e/` or `docs/stages/`. The frozen contracts keep their bytes.
- No existing unit test is removed or loosened.
- Run each browser suite in the foreground, one at a time, on its own port. Do not wait on a background job or use a sleep to wait for one. Do not stop a server you did not start. Never touch ports 5173, 5430 or 5442.
- Do not commit; the harness commits the candidate.

## Checks

- red: CASCADE_234=1 npx playwright test -c e2e/hybrid-cascade-234.config.ts
- green: npm run typecheck
- green: sh -c '! grep -rnE "__light|__proto[^_]|__cloudAt|__tiles" src/app'

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Sol runs `CASCADE_234=1 npx playwright test -c e2e/hybrid-cascade-234.config.ts` (port 5434, headless Chromium Metal and Playwright WebKit): 7 passed, none skipped, exit 0. The seven runs are the whole of this criterion. Viewports: desktop 1440 by 900 at device pixel ratio 2, tablet 1366 by 1024 with touch. Sheets are read in the flat diagnostic (`?surfaceDiagnostic=flat`), where a pixel of luma 100 or more is sheet. "Draws the eight-sample sheets" means: at each named pose, of the pixels that are sheet in the same page's eight-sample frame, no connected patch of those that are not sheet in the other frame is larger than 100 pixels, and at every pose but the opening at most 3,000 of them are not sheet in the other frame. At the opening pose the cloud's own specks reach the sheet measure and differ from one sample count to the next, so only the patch rule is read there.
   - Sheets, Chromium desktop and tablet and WebKit desktop. The eight-sample picture is loaded first; in Chromium its triangles and drawn points are the figures card 220 froze (1,088,185 and 8,408,892 on desktop, 850,046 and 1,293,315 on tablet). The 48-sample picture then draws the eight-sample sheets at the opening pose, at the operator's view of the petals and at card 220's four poses on the small bulbs (tablet: the opening, the petals and one of the four), with at least as many triangles as the eight-sample picture and no page error. On Chromium desktop it draws between 11,000,000 and 11,650,000 points: `dev` draws 12,628,416, with the points under the forty bulbs among them, the throwaway build 11,328,351, and a build that hid every cycle longer than eight about 8,490,000.
   - Settings, Chromium desktop. At 9, 32, 64 and 96 samples, and at 48 samples with the reveal stopped at 8 iterations, the picture draws the eight-sample sheets at the opening pose, the petals and one small-bulb pose, with at least 1,088,185 triangles and no page error.
   - Opening, Chromium desktop. A first visit with no saved settings opens on 48 samples in hybrid geometry with at least 1,088,185 triangles; the reveal runs to 48 with the build still complete and the triangle count unchanged; no page error.
   - Cloud, Chromium desktop. The plain cloud at 48 samples reports the points and triangles `dev` reports today.
   - CPU sampler, Chromium desktop. With `?orbit3dSampler=cpu` the 48-sample picture draws the sheets of its own eight-sample picture at the opening pose and the petals, with at least as many triangles, and no page error.
2. Sol runs the two green Checks and the Regression commands, and reports each command with its exit and its passed, failed and skipped counts.
3. The candidate is uncommitted. Sol reads `git diff --name-only HEAD -- . ':(exclude)state'`, `git status --short --untracked-files=all -- . ':(exclude)state'`, the diff against `HEAD` and each new file, and checks these named points and no others:
   - only claimed files changed, and no file under `e2e/` or `docs/stages/`;
   - the ceiling of eight is one named constant or rule, not a literal repeated at each comparison;
   - at a sample count of 8 every changed comparison and condition takes the path it takes on the base: the ceiling equals the sample count, the bulb sheets, the fixed point detail and its packed layout are on, and the hidden-point rule of Deliverable 2 is not applied a second time;
   - the fixed point detail and its packed layout are applied at exactly 8 samples and nowhere else;
   - every path that clears the fixed-detail state (a new build, the stacked fallback, a lost context) also clears the state that says bulb sheets are drawn;
   - the points hidden above 8 samples are those of Deliverable 2 and no others (no frozen case separates a point of cycle twelve just outside an outline from one just inside);
   - the bulb sheets' reveal ranks are computed as on the base;
   - the bulb sheets are built in the sheet job the workers run, as on the base, not on the main thread after it;
   - in plain cloud geometry nothing changed runs, or what runs gives the result it gives on the base;
   - no tier override, density or budget figure changed;
   - no existing unit test was removed or loosened, and the new unit tests call the production functions;
   - no setting, URL switch or capture-only path was added.

   Sol records in the verdict the candidate's navigation-to-`complete` time in milliseconds from the `working worker` control in card 226's Chromium desktop `silent worker` case. Use the `completeMs` value from the working control in the required SMOOTH_226 run and identify its source. This timing is required evidence and has no pass threshold. These points are the only manual cases. Anything further Sol finds goes in `additional_findings` as a proposed follow-up with its reproduction, and fails the stage only when it breaks a listed case or another criterion.

## Regression

Sol and the worker run `npm run verify` (exit 0; on `6e447aca1` the unit run reports 580 passed, 0 failed, 276 skipped; this card adds its own). Sol also runs, one at a time, each on a server its own config starts with reuse off:

- `HYBRID_220=1 npx playwright test -c e2e/hybrid-fixed-detail-220.config.ts` (port 5323): 2 passed. It compares the eight-sample picture's pixels.
- `HYBRID_221=1 npx playwright test -c e2e/hybrid-startup-221.config.ts` (port 5421): 2 passed.
- `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts --grep "case 6: cloud mode"` (port 5319): 1 passed.
- `EASED_225=1 npx playwright test -c e2e/eased-opening-225.config.ts --grep "layers:|motion:"` (port 5425): 3 passed. The full suite has been red by design since card 226.
- `OPENS_224=1 npx playwright test -c e2e/opens-cascade-224.config.ts` (port 5424): 12 passed.
- `SMOOTH_226=1 npx playwright test -c e2e/hybrid-smooth-226.config.ts` (port 5426): 14 passed, with the quiet-host steps card 226's criterion 1 gives. It times the 48-sample build this card adds sheets to.
- `npx playwright test -c e2e/smoke.config.ts -g "ogistic|kernel preset select|controls info popup"` (port 5291): 9 passed, or 8 passed and 1 failed. The one case allowed to fail is "logistic-Mandelbrot reports and completes the GPU cloud path" (expected `gpu-sampled`, received `cpu-sampled`): on the base it passed once and failed once on 2026-12-28, and it stays outside this card.

Any other failure in these commands fails the stage.

Neighbour suites left out, with reasons. The full `EASED_225=1 npx playwright test -c e2e/eased-opening-225.config.ts` has been red by design since card 226 superseded its two arrival cases; its other three cases are in the list above. `HYBRID_211=1 npx playwright test -c e2e/hybrid-edge-211.config.ts`, `HYBRID_216=1 npx playwright test -c e2e/hybrid-seams-216.config.ts` and the full `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts` each carry cases later cards superseded or that cards 219 and 220 turned red, so their full runs are red on the base; card 219's case 6 is in the list above, and card 220's contract and this card's compare the eight-sample picture. They were not rehearsed, which is a gap. `scripts/check-contract-test-gate.sh` is the gate script and is not changed.

## Contract test

- **Test file:** e2e/hybrid-cascade-234.contract.spec.ts
- **Assertions digest:** sha256:0266020abed5043422124387267027afee93198e5e63cffb94d8bea82decba4e
- **Oracle command:** `CASCADE_234=1 npx playwright test -c e2e/hybrid-cascade-234.config.ts`
- **Oracle proof:** On `dev`'s code (`6e447aca1`) the command exits 1 with 6 failed and 1 passed. The three sheets runs, the settings case, the opening case and the CPU sampler case fail first at "triangles, at least the eight-sample picture's" (768,633 against 1,088,185 on desktop; 532,612 against 850,046 on tablet; 768,633 against 788,593 with CPU sampling), and the sheets runs then at "largest patch of eight-sample sheet not drawn, px" (21,258 at the petals, 30,706, 85,072, 8,955 and 28,689 at card 220's four poses, against 100) and at "points drawn, without those under a bulb's sheet" (12,628,416 against 11,650,000). The cloud case passes: it freezes what must not change. See Readiness review for the positive control and the wrong builds.

## Out of scope

Sheets for cycles longer than eight other than the forty small bulbs. The hooks and needles beside roots that card 219 accepted. The fixed point detail at sample counts other than 8. The look of the cloud at 48 samples. Load time and the arrival (cards 226 and 227). The opening preset, density, deep zoom, the baked model. Other simulations and other fractal modes. Thumbnails, the gallery, About text. A release, a push to `main` or `publish`, publishing to Promo Flow: the operator looks first. The host, quota settings and the queue.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 100 minutes
- **Spend basis:** 12M tokens per attempt including cached reads, about 6M worker and 6M verifier. The comparable landed cards on this renderer are 224-mandelbrot-opens-cascade (4.4M in one attempt: worker 1.6M, verifier 2.8M) and 225-mandelbrot-eased-opening (16.8M in one attempt: worker 11.2M, verifier 5.7M; `autometta attempts show`). This card's throwaway build is 126 diff lines against 225's 96, in code the worker must read more of; Sol runs a seven-run contract and seven regression suites, one of them card 226's fourteen cases. The default three-times loop allowance applies. No metered top-ups.

## Dispatch envelope

Write `state/envelopes/234-hybrid-cascade-sheets.json` last with stage_id, status, worker_identity, deliverables and notes. Include each command with its exit and its passed, failed and skipped counts, and the figures the contract logs for each pose. Missing evidence cannot earn PASS. No push, release or publish by the worker.

## Family-specific notes

The GUI seat uses Chromium Metal and Playwright WebKit through the card's own server config on port 5434. Check `lsof -nP -iTCP:5434 -iTCP:5426 -iTCP:5425 -iTCP:5424 -iTCP:5421 -iTCP:5323 -iTCP:5319 -iTCP:5291 -sTCP:LISTEN` before a browser suite and do not stop a server that is already there. Never touch ports 5173, 5430 or 5442. The contract takes about five minutes on a quiet host. The worker runs the Checks and `npm run verify` and records the results; while iterating it may run single cases with `--grep`, and it runs the whole contract once before writing the envelope. Sol reruns the Checks, runs Regression and reads the diff. No operator criterion: the operator looks at the petals in his own browser (Chrome on this Mac) after landing and before any release.

## Readiness review

Prepared on 2026-12-28 on this Mac by the orchestrator, on a disposable copy of `dev` (`6e447aca1`) beside the carding lane. Headless Chromium Metal and Playwright WebKit; no time below is a limit.

How the contract measures. It seeds saved settings that hold the picture still, loads the eight-sample picture and then the other in the flat diagnostic, puts the renderer's camera at each pose through the handle card 220's test uses, waits until two screenshots in a row are the same bytes, and compares where the two frames show sheet. It also reads the counts the canvas already reports. The eight-sample reference is pinned to card 220's figures, so a build cannot pass by degrading it. Nothing in the test reads a hook the candidate must provide.

Red on the base: as Oracle proof records, 6 failed and 1 passed.

Positive control: the throwaway build, on the final test file: 7 passed in 4.6 minutes. Three earlier runs of the whole file, on versions that differed only in the limits and the reveal row, gave the same readings for every pose they share. Largest patch of missing sheet at any pose: 4 pixels at 48 samples on desktop and tablet, 24 at 9 samples and 25 at 8 of 48 iterations (both at the opening pose), 13 at 96. Most pixels missing at a close pose: 314 (8 of 48 iterations, one of card 220's poses). At the opening pose the count ran from 62 to 4,833 on this passing build, which is why it is not judged there. Desktop at 48 samples: 1,088,185 triangles and 11,328,351 points drawn, in Chromium and in WebKit. Tablet: 850,046 triangles.

Wrong builds of the control, each failing the case that guards it at the named assertion:

| Wrong build | First failing assertion |
| --- | --- |
| Points under the bulb sheets still drawn | "points drawn, without those under a bulb's sheet" (12,620,219 against 11,650,000) |
| Every point of a cycle longer than eight hidden | "points drawn, with every cycle outside the bulbs" (8,486,373 against 11,000,000) |
| A ceiling of seven, which moves the eight-sample picture | "8 samples: triangles, unchanged" (969,810) |
| Bulb sheets revealed over the whole sample count | "8 of 48 iterations petals: largest patch of eight-sample sheet not drawn, px" (14,252) |
| Bulb sheets not built above 8 samples (the ceiling alone) | triangles 792,243 against 1,088,185, read outside the contract |

The fourth row ran on the final file but for the opening-pose rule, the first two before the reveal row moved from 16 to 8 iterations, the third before the limits took their final values (100 and 3,000 pixels, and the point band); none of those edits touches the assertion its row names.

Regression rehearsal, each command on the base and on the control:

| Command | Base | Control |
| --- | --- | --- |
| `npm run typecheck` | exit 0 | exit 0 |
| `npm test` | 580 passed, 0 failed, 276 skipped | 580 passed, 0 failed, 276 skipped |
| `HYBRID_221=1 npx playwright test -c e2e/hybrid-startup-221.config.ts` | 2 passed | 2 passed |
| `HYBRID_220=1 npx playwright test -c e2e/hybrid-fixed-detail-220.config.ts` | 2 passed | 2 passed |
| `HYBRID_219=1 npx playwright test -c e2e/hybrid-roots-219.config.ts --grep "case 6: cloud mode"` | 1 passed | 1 passed |
| `EASED_225=1 npx playwright test -c e2e/eased-opening-225.config.ts` | 3 passed, 2 failed (the same two) | 3 passed, 2 failed (both arrival cases, at "the sheets are up within 1.2 s") |
| `OPENS_224=1 npx playwright test -c e2e/opens-cascade-224.config.ts` | 12 passed | 12 passed |
| `SMOOTH_226=1 npx playwright test -c e2e/hybrid-smooth-226.config.ts` | 14 passed on the amended file | before the amendment 11 passed, 3 failed (the three light runs, at the settled-frame hash only); the three light runs on the amended file: 3 passed |
| `npx playwright test -c e2e/smoke.config.ts -g "ogistic\|kernel preset select\|controls info popup"` | 9 passed once; 8 passed, 1 failed once | 8 passed, 1 failed, three times; the case named in Regression each time |

Card 226's hash, assertion by assertion. Moves: "the settled frame is the one drawn before this card" in the two `light` cases is removed (old expectation: the hashes of the case's loads contain `68dfe2c8` on desktop, `b77d3b53` on tablet; new: none). Carried forward with their bytes: every other assertion of those cases and of the other eleven. On the control the desktop loads hashed `a946c198` twice; the tablet loads hashed `4ce9b728` and `f39c4c37` in Chromium and `f39c4c37` twice in WebKit, and `f39c4c37` on all three loads of the amended run, so the control's tablet frame was not the same bytes on every load and no new hash is frozen in its place.

Findings that shaped the card. The kernel's least sample count is 8, so "up to eight" changes nothing at 8 and there is no count below it to cover. `dev` at 48 samples draws almost no sheet the eight-sample picture lacks (145 pixels at the operator's view), so taking the eight-sample sheets loses nothing visible. The first throwaway build hid the bulbs' points and left `data-orbit3d-hybrid-drawn-points` stale; Deliverable 2 names the count because the contract reads it.

Gaps. One throwaway build stands for every passing design; a build that meshes cycles above eight correctly would also have to draw at least the eight-sample sheets, which the contract allows. The point band is 3% either side of that one build's figure. The cloud case has no wrong build of its own: it is an equality on two figures `dev` reports. Nothing frozen compares the look of the points around a bulb at 48 samples with the eight-sample picture, and no case covers a phone-tier viewport, the stacked fallback or a lost context; the last two are read in the diff. A part-way reveal is frozen at 8 of 48 iterations only; the order within the first eight is read in the diff. Build time at 48 samples is not limited; card 226's frames cases passed on the control. The petals were looked at in headless Chromium and WebKit, not in the operator's own Chrome window.

Cold read: GPT-6.1 Sol at medium, read-only, on the lane before the commit. One blocker and five gaps, all folded in. Criterion 3 read a committed diff where the candidate is uncommitted; it now reads the working tree against `HEAD`, the status and each new file. "The same vertex data and pixels" at 8 samples and "the plain cloud at any count" had no evidence behind their full wording; each constraint now names the three checks that judge it, one of them a named point of criterion 3. The reveal rule ("whole no later than its cycle length") was frozen only at 16 iterations; it is now "as at 8 samples, whole by the eighth iteration", frozen at 8 of 48, which moved the digest. Criterion 3 gained named points for where the bulb sheets are built, tiers and density, and existing unit tests. The reader confirmed that the Deliverables fit the Path claims, that the amendment to card 226's test is the three lines named, and found no existing assertion that requires sheets above a cycle of eight. Its fifth gap was the rehearsal rows then pending, now filled. The opening-pose rule changed after the read and was not read again.

Preparation receipt: strict lint OK; base red, positive control, the wrong builds above, regression rehearsal, claims closure and one cross-family cold read ran as described, with the gaps named. `autometta card-test` on `0566b2f5c` passed every row but one: the red Check is red on the host (exit 1), both green Checks are green on the host and in the sandbox, and the sandboxed seat could not start the browser server for the red Check, a gap of that seat and the reason the card declares `Requires GUI`. It runs again on the commit that carries this receipt and on the admission base. Headroom on 2026-12-28: 16.6M of the window spent, no shortfall for the card, the batch or the retry allowance, and 7 work ticks forecast of 1,985 remaining. Preparation from the start of authoring to this receipt used about 24.7M tokens including cached reads (about 14.85 USD estimated): 23.5M in the authoring chat, which includes finding the cause, and 1.2M in the cold read. That is about twice the 12M estimated for one attempt. Logs for every figure in this section, the throwaway build's diff and the frames are under `state/evidence-234/prep/` on this machine (untracked).

PROPOSED-AMENDMENT

Criterion: 3
Reads now: Sol records in the verdict, as evidence and not as a limit, the time from navigation to `complete` that card 226's desktop frames case logs on the candidate.
Proposed reading: Sol records in the verdict the candidate's navigation-to-`complete` time in milliseconds from the `working worker` control in card 226's Chromium desktop `silent worker` case. Use the `completeMs` value from the working control in the required SMOOTH_226 run and identify its source. This timing is required evidence and has no pass threshold.
Reason: Finding 5 concerns only the timing sentence in acceptance criterion 3. Card 226's desktop frames summary omits the navigation timestamp needed to recover the full duration. Its working-worker control reports that duration for the same 48-sample desktop settings in a separate, instrumented Chromium load. Changing the named evidence source requires operator approval. The startup and eight-sample failures remain open.
Ruling: state/uat/234-hybrid-cascade-sheets/referee/1/ruling.json

## Referee ruling

Round 1 (amend).
Criteria: 3, 5
Reason: Finding 5 concerns only the timing sentence in acceptance criterion 3. Card 226's desktop frames summary omits the navigation timestamp needed to recover the full duration. Its working-worker control reports that duration for the same 48-sample desktop settings in a separate, instrumented Chromium load. Changing the named evidence source requires operator approval. The startup and eight-sample failures remain open.
Previous digest: sha256:0266020abed5043422124387267027afee93198e5e63cffb94d8bea82decba4e
Current digest: sha256:0266020abed5043422124387267027afee93198e5e63cffb94d8bea82decba4e
Ruling: state/uat/234-hybrid-cascade-sheets/referee/1/ruling.json
Criterion: 3
Reads now: Sol records in the verdict, as evidence and not as a limit, the time from navigation to `complete` that card 226's desktop frames case logs on the candidate.
Reads after: Sol records in the verdict the candidate's navigation-to-`complete` time in milliseconds from the `working worker` control in card 226's Chromium desktop `silent worker` case. Use the `completeMs` value from the working control in the required SMOOTH_226 run and identify its source. This timing is required evidence and has no pass threshold.
Approved by the operator: 2026-12-29T20:12:44Z
Recorded by: Phat Controller <phat-controller@local>
Operator's words: Operator approved in the emergence-lab orchestration chat, 2026-12-29 20:12 UTC. Asked: 'Card 234: do you approve taking the load time from the working worker case, for information only and with no pass limit? I recommend yes.' Answer: '1 yes'.
Ruling SHA-256: 74290bb9cde4de06c0bc8cfd6d05c009ecfb9fa16e770df64ff9a5a8a3ae6a08

## Re-brief, attempt 2: one defect, repair the preserved work

Start from the preserved work, not from the base. In the run worktree, before anything else:

`git restore --source=4f5b0b74adf3bfe3884500fa0e417637bee14deb -- src/app/orbit3d.ts src/app/orbitHybridDetail.ts src/app/orbitSheets.ts src/app/orbitSurface.ts src/sims/logistic-mandelbrot/kernel.test.cjs`

That is the whole of attempt 1 (`wip/234-hybrid-cascade-sheets-attempt-1`). It passed this card's contract, card 220's contract, `npm run verify` and every regression but one timing reading. Make only the repair below, on top of it, and leave the result uncommitted.

The preserved candidate is right above 8 samples. At exactly 8 samples three conditions no longer take the path they take on the base (4913c9c64), which acceptance criterion 3 requires. The sampler can report a cycle longer than the sample window: at 8 samples, 1500 warm-up, a 768-square grid, cell x=501 y=5 (c = -0.041015625, -0.9856770833333334) reads period 10 while its analytic class is 0. The base accepts such a cell with `> 0`; the candidate refuses it with `orbitSurfaceDrawsPeriod`.

All three are in `src/app/orbitSheets.ts`:

1. The dilation copy (about line 629): `if (sheet[index] === 0) periods[index] = 0;` clears a period the base keeps.
2. The edge sampler (about line 886): `orbitSurfaceDrawsPeriod(real.period, sampleCount) && !real.escaped` where the base has `real.period > 0 && !real.escaped`. The verifier did not name this one; it has the same fault.
3. The sheet counter (about line 1327): `orbitSurfaceDrawsPeriod(result, sampleCount)` where the base has `result > 0`.

### What to do

- Make each of the three identical to the base when the sample count is 8, and leave each exactly as the candidate has it when the sample count is above 8. One named rule in `src/app/orbitSurface.ts`, beside `orbitSurfaceDrawsPeriod` and using `ORBIT_SURFACE_SHEET_PERIOD_LIMIT`, that says "this cycle is left to the cloud because of the ceiling" (true only when `sampleCount > ORBIT_SURFACE_SHEET_PERIOD_LIMIT` and the mesh does not draw the period) serves all three. No literal 8.
- Then read the whole diff against the base once more for any other condition that differs at 8 samples. The comparisons that had `period <= sampleCount` on the base are equivalent and stay.
- Add a unit test in `src/sims/logistic-mandelbrot/kernel.test.cjs` calling the production rule: at 8 samples it is false for periods 0, 8, 9 and 10; at 9, 48 and 96 samples it is true for 9 and 10 and false for 8. Remove or loosen no existing test.
- Change nothing else. No file under `e2e/` or `docs/stages/`.

### The startup failure needs no code change

The 221 desktop ratio of 0.835 did not repeat. Base and this candidate, alternating, four runs each: normal priority 0.68 to 0.69 on the base and 0.65 to 0.66 on the candidate; utility priority 0.72 to 0.77 and 0.47 to 0.70. The limit is 0.80 and stays. Do not tune for it. The timing-source finding (criterion 5) was settled by an approved amendment on the card.

### Run, one at a time in the foreground

- `npm run typecheck`
- `npm run verify`
- `HYBRID_220=1 npx playwright test -c e2e/hybrid-fixed-detail-220.config.ts`: 2 passed, and the 8-sample figures stay 1088185 triangles and 8408892 points on desktop, 850046 and 1293315 on the tablet
- `CASCADE_234=1 npx playwright test -c e2e/hybrid-cascade-234.config.ts`: 7 passed

The verifier runs the remaining regressions. Do not start a browser suite after 21:20 UTC.

## Recovery log

- Attempt 1, dispatched 2026-12-29T08:01:49Z from `4913c9c64`, failed criteria 2 and 4 (card 221's desktop startup ratio read 0.835 against 0.80), criterion 3 (three conditions differ from the base at 8 samples) and evidence item 5 (the named test does not print the load time asked for). Work preserved at `wip/234-hybrid-cascade-sheets-attempt-1`, `4f5b0b74a`; verdict, envelope and logs under `state/uat/234-hybrid-cascade-sheets/attempt-1/`.
- Item 5 was settled by the referee's round 1 amendment, approved by the operator on 2026-12-29 at 20:12 UTC. Criterion 3 above carries the approved sentence in place of the old one.
- The startup ratio did not repeat in 16 alternating desktop readings; readings in `state/carding-20261228-daytime/startup221/`. The limit and the regression are unchanged.
- Next attempt is 2: a worker repair of the preserved work, then one full verification.
