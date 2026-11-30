# Stage card 177-weights-as-tissue-exhibit: Weights as tissue opens in the lab, learns its picture, breaks under the brush and heals

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Verifier:** GPT-6.2 Astra <gpt-6-2-astra@local>
- **Verifier comparison:** Verifier set by the operator's comparison of 30 November 2026 (P-20261130-4abc), arm astra
- **Base branch:** dev
- **Run branch:** autometta/177-weights-as-tissue-exhibit
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Depends on:** 173-weights-as-tissue-kernel
- **Dispatch:** serial
- **Pairing rationale:** Fable as worker because this is UI and presentation work with taste in it: how the picture and the weight panels share the screen, which colours make a weight legible, presets that tell a story, an essay and an About text in the operator's register. Astra as verifier because the stage leaves a look to judge: the verifier opens the look pack and fails the stage if a frame shows a named failure look even when every number passes, and it drives a real browser for the frozen Playwright contract.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-28; findings folded in.
- **Decided (orchestrator, 2026-11-27, for the operator to revisit):** (1) Family `Neural Networks`, shared with `network-merging` (stage 179), a new gallery group. (2) The opening shows the planarian learnt live from a random network, one training step a frame; the AW mark and a heavy-damage start are presets. (3) Colour is direct RGB at gamma 1 and contrast 1, so the screen shows the artwork's own colours. (4) The sim uses the crisp `grid` render mode, not the smoothed `field` default. (5) The kernel's decisions recorded on card 173 stand: its learning rate, steps per frame, brush mode and training switch are live parameters under `docs/INTERFACE.md` v1.4.0 decision 9 (`live: true` on their descriptors, so the picture and the chart survive a change), the renderer owns the seed, and the brush never edits the picture's pixels. Card 173's footprint rule governs: a disc that touches a weight block damages that weight wherever the disc is centred, so a stroke over the edge of the picture next to a weight panel can still nick the nearest weights, and a disc that touches no weight block changes nothing. (6) Known and out of scope: on a phone the Parameters drawer shortens the canvas, so a change made with the drawer open re-derives the grid, and under decision 9 a grid change is a full reset; this card does not change the renderer, and its phone test changes no control.

## Surfacing concern

Stage 173 delivers the `weights-as-tissue` kernel (`src/sims/weights-as-tissue/`): a small coordinate network that learns a 40 by 40 picture inside `step()`, a composite grid of the picture beside its three weight matrices, a brush that zeroes or perturbs weights, and the v1.4.0 metrics hook (`loss`, featured, and `healing`). It is not registered, so nobody can see it. The operator's idea, 2026-11-26: "Train a small network in the browser, let visitors damage its weights with a brush, then watch it recover with more training."

Facts from the planning base that shape this card. An unknown slug gets the `field` render mode, which samples the grid bilinearly (`src/app/renderModes.ts`, `shouldSmoothSample` in `src/app/webglRenderer.ts`) and smears block-drawn panels; a three-channel sim with no colour case gets `rgb` at contrast 1.12 (`defaultColourOptionsFor`, `src/app/colormap.ts`), which shifts the artwork's colours. On WebGL2 grid row 0 is the bottom of the screen (`pointerToCell` in `src/app/renderer.ts` flips y for `webgl2` only); card 173 asked its worker to draw the picture upright there but its oracle accepts either orientation, so this card's browser contract is where orientation is checked. A new catalogue entry fails `npm test` until `docs/audits/2026-09-12-param-groups-before.json` gains its key (`src/app/paramGroups.test.cjs`). The full thumbnail generator does not finish inside one shell command on this machine under load and deletes every thumbnail before it starts.

Measured by the orchestrator on 2026-11-27 with a throwaway reference of card 173's kernel at a 486 by 304 grid (brush radius 9 cells, the renderer's 3% of the shorter side), six seeds: the loss fell to 0.004 in 99 to 139 training steps; strokes along every second matrix row among the first half of each weight panel's rows, rows 0 up to half the row count (the pattern this card's contract draws; weight row `r` sits at grid rows `y + r * cellHeight`, and on WebGL2 grid row 0 is the bottom of the screen, so these are the lower half of each panel on screen) raised it to 0.19 to 0.20 and marked 58% of the weights healing; training brought it back to 0.004 in 119 to 148 steps. Of the weight blocks, 86% had a channel at or above 0.2 and they took 61 or 62 distinct colours at a 1/20 quantisation. The artwork read upside down scores 0.051 (planarian) and 0.074 (AW mark) against the upright artwork.

## Objective

`#/weights-as-tissue` opens in the lab with the planarian learnt live, the weights legible beside it, and a brush that visibly breaks the picture, which then heals as training continues. The sim has a catalogue entry, About text, presets, colour and render-mode defaults, an essay, a thumbnail and a place in the smoke list, and a look pack for the operator.

## Visual goal

- Target: a dark stage with one large picture panel (left on a landscape screen, top on a portrait one) and three weight panels beside or beneath it, each weight a crisp square block, positive and negative weights in two clearly different hues and zero weights black, each panel framed or set on a slightly lighter ground so that zeroed weights read as holes in the panel rather than as missing panel (the orchestrator's reference had no frame, and its damaged panels looked cut short). In the first seconds the picture is coloured static that resolves within a few seconds into the planarian, upright and in its own blues and orange. Dragging across a weight panel punches visible black stripes into it and the picture collapses into a wrong-coloured blur or flat field; with training on, it sharpens back into the planarian over a few seconds while the stripes fill back in. The AW mark preset draws the AW mark upright.
- Failure looks (any one is a FAIL even when every number passes): a grey, black or blank picture panel in any frame but `03-damaged.png` and the strike in `07-heavy-damage.png`, where a flat or wrong picture is the point; damaged weights that cannot be told from the background; a picture upside down or mirrored; weights drawn as an unreadable smear (blurred blocks, one flat colour, or noise with no visible block structure); weight panels so small or so large that the picture is not the dominant panel; a picture that never recovers after the brush; a layout that clips or overlaps a panel on a portrait phone; the parameters panel or lab chrome covering the picture at the opening.

## Inputs (read these in your own context)

- `docs/plans/2026-11-26-levin-emergence-week.md` (card W2) and `art/targets/README.md`
- `docs/stages/173-weights-as-tissue-kernel.md` (the kernel's surface, layout, brush, parameters and decisions), then the kernel, network and targets modules it landed under the weights-as-tissue folder in `src/sims/`
- `src/app/registry.ts`, `src/app/about.ts`, `src/app/presets.ts`, `src/app/colormap.ts` (`defaultColourOptionsFor`), `src/app/renderModes.ts`, `src/app/qualityProfiles.ts`
- `scripts/param-groups-snapshot.cjs` and `src/app/paramGroups.test.cjs`
- `scripts/generate-thumbnails.mjs` and `src/app/thumbnail.ts`
- `essays/lenia.md` (essay frontmatter and register)
- `e2e/weights-as-tissue-177.contract.spec.ts` and `e2e/weights-as-tissue-177.config.ts` (the frozen oracle and its config)

Do not read anything else unless you need to; keep your context lean.

## Intended path claims

src/app/registry.ts, src/app/about.ts, src/app/presets.ts, src/app/colormap.ts, src/app/renderModes.ts, src/app/qualityProfiles.ts, src/app/gallery.ts, docs/audits/2026-09-12-param-groups-before.json, e2e/smoke.spec.ts, essays/weights-as-tissue.md, public/thumbnails/weights-as-tissue.png, scripts/generate-thumbnails.mjs, src/sims/weights-as-tissue/kernel.ts

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `src/app/registry.ts`: a `CATALOGUE` entry for slug `weights-as-tissue`, name `Weights as Tissue`, family `Neural Networks`, a one-line subtitle and a description in British English with no em or en dashes, loader `import("../sims/weights-as-tissue/kernel.ts")` in the same form as the other entries.
2. `docs/audits/2026-09-12-param-groups-before.json`: the new key, exactly what `scripts/param-groups-snapshot.cjs` produces for this slug; no other key changes.
3. `src/app/about.ts`: an `ABOUT["weights-as-tissue"]` entry with `history` (the lesion and regeneration framing, after Michael Levin's work on regeneration, and the idea of damaging a trained network's weights, for example LeCun, Denker and Solla's 1990 "Optimal Brain Damage"), `maths` (a coordinate network with Fourier features, after Tancik and others, 2020, mean squared error and gradient descent with Adam, in words) and `interaction` (what the brush does to the weights, and that it never repaints the picture: the picture changes only because the damaged network now draws it differently; a stroke that strays from a weight panel onto the picture still damages any weight its disc touches, as card 173 says).
4. `src/app/presets.ts`: a `"weights-as-tissue"` list with at least `planarian` (the opening), `aw-mark` (target `aw-mark`) and `heavy-damage` (`openingLesion` 0.6: the picture is learnt, then 60% of the weights are struck at 600 training steps and it heals), each with a plain label.
5. `src/app/colormap.ts`: a `defaultColourOptionsFor` case for `weights-as-tissue` returning `rgb`, gamma 1, contrast 1.
6. `src/app/renderModes.ts`: `weights-as-tissue` in `GRID_SLUGS`, so blocks stay crisp.
7. `src/app/qualityProfiles.ts`, only if measurement says so: a default grid preset for this slug. At the `balanced` default a 1440 by 900 window gives a grid of about 830 by 500 cells; the kernel's composite costs grow with the grid, while the training cost does not. Report the grid and the per-frame cost you saw either way.
8. `e2e/smoke.spec.ts`: `"weights-as-tissue",` added to `ALL_SLUGS`. Do not use the shared smoke suite as acceptance (it reuses whatever serves port 5173).
9. `essays/weights-as-tissue.md`: frontmatter `title`, `family: Neural Networks`, `slug: weights-as-tissue`, `subtitle`; then what the visitor sees, what the network is (a few hundred lines of TypeScript training in the page, about 2200 parameters), what the brush does, what healing means and what it does not mean (the network relearns; nothing grows back by itself), and the sources above with links. British English, no em or en dashes.
10. `public/thumbnails/weights-as-tissue.png`, 640 by 400, showing the learnt picture and its weights. Generate only this sim's thumbnail. If `scripts/generate-thumbnails.mjs` accepts `--only <slug>` and `--port <n>` (stage 190 adds them; it is queued ahead of this card), run `node scripts/generate-thumbnails.mjs --only weights-as-tissue --port 5277`. If it does not accept them, do not run the full generator: copy the script to a temporary file outside the repo, restrict its slug list to this sim, its server to port 5277 and its output to a temporary folder, run that, and copy the one PNG into `public/thumbnails/`. Either way no other file under `public/thumbnails/` may change. A copy outside the repo derives its root from its own location and cannot resolve Playwright by name, so point its root at the run worktree and import Playwright from the worktree's `node_modules` (for example through `createRequire` on the worktree's `package.json`).
11. `scripts/generate-thumbnails.mjs`: a `STEPS_BY_SLUG` entry for `weights-as-tissue` large enough that the thumbnail shows the learnt picture (about 400 steps); nothing else in the script changes in this card.
12. `src/app/gallery.ts`, only if the new family needs a `FAMILY_PRIORITY` place to sit sensibly in the gallery; say what you chose.
13. `src/sims/weights-as-tissue/kernel.ts`, only if the browser contract or the look pack shows a need: the smallest change to the picture's row order, the layout, the weight colour mapping (within card 173's colour rule: zero black, two hues, brightness growing with magnitude) or a panel frame, plus label or `info` wording. Nothing else in card 173's surface, parameters or behaviour changes.
14. The look pack: the frozen contract writes `01-opening.png`, `02-learnt.png`, `03-damaged.png`, `04-recovered.png`, `05-aw-mark.png` and `06-portrait.png` into `state/uat/177-weights-as-tissue-exhibit/look/` (`01-opening.png` is the whole page as a visitor sees it; the others show the canvas alone, everything else hidden); add `07-heavy-damage.png` (the `heavy-damage` preset within a few seconds of the strike) and `08-thumbnail.png` (a copy of the thumbnail) to the same folder.

## Constraints

- Other sims' catalogue entries, About texts, presets, colours, render modes, quality profiles, thumbnails and snapshot keys are unchanged.
- No change to card 173's kernel behaviour, network module or targets module beyond Deliverable 13.
- No new dependency. No absolute home-directory paths in committed files. British English; no em or en dashes in any text this card adds.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage. The tree is uncommitted (workers make no commits).

1. Worker and verifier: `npm run verify` exits 0 with zero failing tests. Judge the exit code and the fail count only; totals change as other cards land. Baseline note, planning base `4a270fcf4` plus this card's oracle, 2026-11-27: `npm run verify` exit 0; `npm test` 537 tests, 443 pass, 0 fail, 94 skipped; build clean; re-run 2026-11-28 on `676d0cc2a` with the re-frozen oracle, the same. Frozen contracts of other cards that pin the slug set or the thumbnail set (`src/app/openingDefaults.contract.test.cjs`, the sandpile opening and palette contracts, `e2e/sandpile-definition.contract.spec.ts`) read red only under their own flags; they are not run here.
2. Worker and verifier: `TISSUE_EXHIBIT=177 npx playwright test -c e2e/weights-as-tissue-177.config.ts` passes all 5 tests with no skips (its own Vite server on port 5277). Planning base (`676d0cc2a`, re-run 2026-11-28 on the re-frozen file): all 5 fail, the intended red: c1 first at the registry check (the `import("../sims/weights-as-tissue/kernel.ts")` loader is absent from `src/app/registry.ts`), c2 to c5 at `open` (no `.sim-view__canvas` for an unknown route, after the 30 s expect timeout).
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/177-weights-as-tissue-exhibit.md` exits 0. Planning base: exits 0 (declared and recomputed digests match).
4. Verifier: `git status --porcelain public/thumbnails` prints exactly one line, `?? public/thumbnails/weights-as-tissue.png`. Planning base: prints nothing (red: no thumbnail yet).
5. Verifier, look pack: open every PNG in `state/uat/177-weights-as-tissue-exhibit/look/` and judge it against the Visual goal; a frame showing a named failure look is a FAIL whatever criterion 2 says. One sentence of evidence per image. The About popover open over the right of the stage in `01-opening.png` is the lab's desktop default, not a failure look.
6. Verifier, scope: apart from the `state` path the dispatch creates, `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list only paths in Intended path claims (ignored paths such as `.test-build/` do not appear), and `src/sims/weights-as-tissue/kernel.ts`, if listed, changes only row order, layout, weight colours, panel frames, labels or `info` text (one sentence of evidence).
7. Verifier: the essay and About text cite real sources with working links or full references, and read in British English without em or en dashes (`grep -n` for the two dash characters over the new essay and the new `about.ts` and `registry.ts` lines finds nothing).
8. Verifier, reading, for what the oracle does not automate (one sentence of evidence each): `01-opening.png` shows coloured static or a picture still forming, not a blank panel; weight blocks are crisp squares edge to edge, not only at their centres, which is all the oracle samples (`02-learnt.png`); the `planarian` preset opens the default picture, and the `aw-mark` and `heavy-damage` presets work from the page's preset menu (the oracle reads their payloads and sets the `target` control directly); the About `interaction` text says what Deliverable 3 says about the brush and the picture; in `04-recovered.png` the stripes `03-damaged.png` shows have filled back in; `07-heavy-damage.png` shows the strike on a learnt picture; `08-thumbnail.png` is this sim with a learnt picture, not static; the subtitle, description and essay match Deliverables 1 and 9.

**Finish line (operator's fleet instruction, 30 November 2026).** Criteria 5 and 8 are each judged on the PNGs in `state/uat/177-weights-as-tissue-exhibit/look/` and by reading the named text: the verifier captures no further viewport, preset or state. Criterion 7 is the essay and the new About and registry lines. These cases are the whole of criteria 5, 7 and 8; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** e2e/weights-as-tissue-177.contract.spec.ts
- **Oracle command:** `TISSUE_EXHIBIT=177 npx playwright test -c e2e/weights-as-tissue-177.config.ts` (all 5 skip without the flag)
- **Assertions digest:** sha256:6bb33b521c4a1c9587cf73c73ffbb4338d4ec97c7d08f31c6bcb956ed91038b5
- **Oracle proof:** re-frozen on 2026-11-28 after the cold read (previous digest `sha256:9e0df92e09bd668bd63d444818154ddb135248bb5262ea9e15ad6cfca6830608`, never queued). Red on base as under criterion 2, on `676d0cc2a`; without the flag all 5 skip. Positive side, bounded, run on the block as committed: in a throwaway worktree outside the repo cut from `676d0cc2a` (removed afterwards, nothing committed), a rebuild of the first drafter's card 173 reference (its original source, recovered from the shell history, plus the four `live: true` flags; not re-run against card 173's oracle on 2026-11-28) ported to the browser, plus a minimal registration (catalogue entry `Weights as Tissue` in `Neural Networks`, About with all three fields, the three presets with `aw-mark` setting `target` and `heavy-damage` setting `openingLesion` 0.6, `rgb` at gamma 1 and contrast 1, `GRID_SLUGS`, the smoke slug, a stub essay and thumbnail, the snapshot key) passed criterion 2 exactly as written: 5 of 5 in 21 s (c1 0.1 s, c2 2.2 s, c3 9.2 s, c4 6.7 s, c5 1.5 s). That run proves the controls work with the page hidden: Pause and Play by a dispatched click (the iteration counter held while paused), the hidden `keepTraining` checkbox by `change` (no weight block moved in the second after it, which a running trainer would fail) and the hidden `target` select (the AW mark was learnt). It also proves the drag reaches the canvas with everything else hidden. The full-page `01-opening.png` showed the About popover open over the top of the right-hand weight panel, the overlap the cold read predicted; `03-damaged.png` showed the stripes in the lower half of each panel on screen and a flat grey picture. Thresholds come from card 173's kernel reference (Surfacing concern): learnt 0.01 against a kernel loss under 0.004 within 140 steps; broken 0.03 against 0.19 to 0.20 after the stroke pattern; upright when the flipped error exceeds three times the upright error (the flipped artwork alone scores 0.051 and 0.074); weight legibility at 25 distinct colours and 20% bright against 61 to 62 and 86%. Added after the cold read, each satisfied by that run: name, family, About fields, the two preset payloads, colour and render mode read through the page's own modules (c1); with training off, a second frame identical to the first in every weight block and in the picture (c4); on the phone, no two panels overlap, the picture is at least as large as each weight panel and sits above them on screen (c5). Not added, and why: exact param-groups snapshot values (`src/app/paramGroups.test.cjs` deep-equals them under criterion 1); an assertion on the opening frame's state, the stripes refilling, the heavy-damage strike and the thumbnail's content (each would be a new unmeasured threshold; criterion 8 reads them from the look pack). Removed: the floating-panel dance (open the controls, act, close them, move the pointer off) the previous version needed, since nothing but the canvas is painted or hit.

## Out of scope

The metrics chart and `src/app/types.ts` (stage 170, which may or may not have landed when this card runs: nothing here depends on it or asserts its presence or absence); built-in preset deep links (stage 183); `generate-thumbnails.mjs` options (stage 190); the `network-merging` sim (stage 179); `docs/INTERFACE.md`; renderer changes, including the canvas-2D orientation; other sims' kernels, defaults, presets and thumbnails; the frozen opening-defaults and sandpile contract files and their `.base*.json` fixtures (`src/app/openingDefaults.base.json`, `src/app/openingDefaults.contract.test.cjs`, `e2e/sandpile-definition.contract.spec.ts`, `src/app/sandpileOpening.contract.test.cjs`, `src/app/sandpilePalettes.contract.test.cjs`); anything in promo-flow; `publish:site`, deploys and pushes to a public remote.

## Budget

- **Worker wall-clock:** 120 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** about 16M tokens an attempt (a Fable worker and Astra verifier card in this repo's cost log), five attempts at most.

## Dispatch envelope

Write `state/envelopes/177-weights-as-tissue-exhibit.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes`, `worker_identity`. Return the exact commands and exits, the oracle's per-test results with how long each poll took to settle (a reported measurement, never a criterion), the grid the page chose at 1440 by 900 and at 390 by 844, the kernel's milliseconds a frame at that grid if you measured it, whether the picture needed flipping, how the thumbnail was made, and the look-pack paths. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action. Workers make no commits.

## Family-specific notes

Both roles need a browser, and this card declares Requires GUI. The operator's look server on port 5174 serves the primary checkout; leave it alone. The oracle's config starts its own server on 5277 from the run worktree; check `lsof -nP -iTCP:5277 -sTCP:LISTEN` first and stop only a server you started. Headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the Playwright config already passes them. The dev server serves modules with an HMR stamp in the URL, so a second `import()` of a kernel module by its plain path is a second instance (the oracle relies on this: it builds its own instance only to read the layout). Do not edit a source file while a Playwright run is using the dev server: Vite reloads the page under the test.

The oracle hides everything on the page except the sim canvas before any pixel or pointer check (`body * { visibility: hidden !important; } .sim-view__canvas { visibility: visible !important; }`, as card 174's oracle does), because on desktop the About popover opens by itself and stays over the right of the stage, and stage 170's chart opens over the stage when a kernel has a `featured` metric; either could sit under a drag or inside a screenshot. It keeps one full-page frame, `01-opening.png`, taken before the style goes in. With the page hidden it drives the controls by events, not clicks: Pause and Play by a dispatched `click` on the `.controls` button, `keepTraining` and `target` by setting the value and dispatching `change` on the `[data-param-key]` control. The page must therefore keep those controls in the DOM, as it does today.

Run browser checks headless by default (WebGL2 works headless on this machine through ANGLE Metal). Go headed only if a criterion cannot be met headless, and batch such checks into one launch. Start your own Vite server on the port this card names with `--strictPort`; never reuse or stop a server you did not start, and never use 5173 or 5174.

The machine is shared with model training and other runs, so the page may step slowly. The oracle waits for pictures, never for frame rates, with polls of up to 150 s; a slow page is not a failure and is never a reason to change a threshold.

Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/177-weights-as-tissue-exhibit/`); that is expected, is not a change to the tree, and both seats may do it.
