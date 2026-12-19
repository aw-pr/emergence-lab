# Stage card 214-picture-networks-display: Weights as Tissue and Network Merging draw their pictures at 256 points on the graphics card, with text and thumbnails true of it

## Metadata

- **Authored:** 2026-12-19
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.3 Astra <gpt-6-3-astra@local>
- **Base branch:** dev
- **Run branch:** autometta/214-picture-networks-display
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Depends on:** 213-picture-networks-256
- **Dispatch:** serial
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** The operator, on 2026-12-19: "we ahve load of astra and oai credits and loads of claude so you can use high thinking and high end models if it makes sense because of judgement." Opus 5.5 builds at high effort: the pass sits inside the 4,500 line renderer, must agree with a network defined in another module to the last sample and must fail quietly on every device that cannot run it, and an Opus seat at medium effort built the orchestrator's reference of exactly this in one go. Fable is not seated because its weekly window stood at 61% when this was written and the attending chat draws on it. Astra verifies because the judgement that matters is the look pack against the Visual goal: the operator held these sims back on sight, and a picture can pass every number and still look wrong.
- **Open decisions:** none
- **Cold read:** pending
- **Decided (orchestrator, 2026-12-19, for the operator to revisit):** (1) The picture is drawn by a pass in the page's renderer that reads the kernels' existing public members, so `SimKernel` gains no member and `docs/INTERFACE.md` stays v1.4.0. (2) The pass runs on every WebGL2 device, phones and tablets included. Nobody has measured it on a real one; that is the operator's look, and a tier switch is a follow-up if it stutters. (3) Where the pass is off (no WebGL2, `?simulationRenderer=cpu`, a shader that will not build) the page shows the kernel's own 64 by 64 block picture from card 213, with no other fallback. (4) The picture is drawn at the 256 by 256 points the network was taught, stretched smoothly, not at one sample a screen pixel: sharper than the drawing was taught is not truer. (5) Essays and About text are edited only where a sentence became false. (6) Frozen browser cases of cards 177, 179 and 203 that read a 64 cell picture off the screen are superseded by name and left unedited.

## Surfacing concern

The operator, on 2026-12-19: "we had started some visual models that we parked because they dont look very good. We need better images and more resolution can you investigate?" Shown `docs/plans/assets/2026-12-19-picture-sims-investigation-summary.png` and asked whether to card the changes, he replied the same day: "yes please card the chages use ultracode if you need and it increeases the chances of success."

Card 213 teaches the two networks the 256 by 256 drawings. On the tree it leaves, the page still shows each network as 64 by 64 hard blocks, because that is all the kernel can afford to draw on the CPU: a whole 256 point picture costs about 250 ms. No picture of 64 by 64 blocks can read below a mean squared error of 0.0078 against the butterfly drawing, however good the network behind it. The network itself is at 0.0055 to 0.0058 after 900 steps and 0.0042 to 0.0046 after 2,000.

Measured by the orchestrator on 2026-12-19 on a throwaway reference of this card (never committed), read off screenshots the way this card's contract reads them (`docs/plans/2026-12-19-picture-sims-resolution.md` has the table): the butterfly drawn on the graphics card at 256 points reads 0.0062 against the drawing at 866 training steps and 0.0044 at about 2,400; the block picture at the same moments reads 0.0110 and 0.0109. The frame interval was the same with the pass on and off, on a desktop viewport and on a phone viewport, in headless Chromium on the orchestrator's Mac.

## Objective

On a WebGL2 browser, each picture panel of `#/weights-as-tissue` and `#/network-merging` shows its network evaluated on the graphics card at the 256 by 256 points it was taught, drawn smoothly into the panel and refreshed whenever the weights change. Everywhere else the page shows the kernel's own block picture and says so on the canvas. The About text, both essays and both thumbnails are true of that, the browser contract passes, and the operator has a look pack of both sims on a desktop and a phone viewport.

## Visual goal

Open these before writing anything and again before judging: `art/targets/butterfly-256.png` and `art/targets/planarian-256.png` (the drawings), `docs/plans/assets/2026-12-19-picture-networks-reference-tissue-256.png` beside `docs/plans/assets/2026-12-19-picture-networks-reference-tissue-blocks.png` (the same moment on the reference with the pass on and off), `docs/plans/assets/2026-12-19-picture-networks-reference-merging-256.png` beside `docs/plans/assets/2026-12-19-picture-networks-reference-merging-blocks.png`, and the phone frames `docs/plans/assets/2026-12-19-picture-networks-reference-tissue-256-phone.png` and `docs/plans/assets/2026-12-19-picture-networks-reference-merging-256-phone.png`.

Target: the butterfly reads as a drawing, not a mosaic. Wing edges curve without stair steps, the eye spots are round with their rings, the pale dots along the wing margins are separate, and the antennae are thin unbroken lines. The weight panels beside it are the hard blocks they are today. In Network Merging all three panels are drawn that way, the sibling midpoint is the two pictures laid over each other and the stranger midpoint is still a wreck.

Failure looks (any one is a FAIL even when every number passes):

- A picture panel on WebGL2 that shows 64 cell blocks, stair-stepped edges, or blocks showing through a smooth picture.
- A picture upside down, mirrored, shifted off its rectangle, or with a rim of the block picture showing along an edge.
- A picture that lags its weights: after the heavy-damage strike the picture stays whole while the weight panels show the damage, or it flickers between the block picture and the smooth one.
- Weight panels blurred, dimmed or covered.
- Banding or posterised colour that the reference frames do not show.
- A thumbnail that shows blocks, or a picture that is not the one the page opens on.
- A forced-CPU page that shows anything but the block picture.

## Inputs (read these in your own context)

- `docs/INTERFACE.md` (v1.4.0; this card does not change the interface)
- `docs/plans/2026-12-19-picture-sims-resolution.md` and the reference frames the Visual goal names
- `docs/stages/213-picture-networks-256.md` (what the kernels do once it lands, and what they keep public)
- `src/app/webglRenderer.ts` (the grid draw, `containRect`, `forceCpuSimulation`, the `data-simulation-renderer` attribute, and how Boids is wired by hand through `hasBoidsKernelAccess`)
- `src/app/boidsGpu.ts` (the model for a duck-typed guard on a kernel's public members)
- `src/app/thumbnail.ts` and `scripts/generate-thumbnails.mjs`
- `src/sims/weights-as-tissue/network.ts`, `src/sims/weights-as-tissue/kernel.ts`, `src/sims/network-merging/kernel.ts` (read only)
- `src/app/about.ts`, `essays/weights-as-tissue.md`, `essays/network-merging.md`
- `e2e/picture-display-214.contract.spec.ts` and `e2e/picture-display-214.config.ts` (this card's frozen oracle and its configuration)
- `src/sims/weights-as-tissue/pictureNetworks256.contract.test.cjs` (card 213's oracle, a regression here)
- `docs/stages/203-picture-exhibits-butterfly.md` (the wording rules the essays and About text already follow)

Do not read anything else unless you need to; keep your context lean.

## Intended path claims

`src/app/pictureNetworkGpu.ts` (new), `src/app/webglRenderer.ts`, `src/app/about.ts`, `essays/weights-as-tissue.md`, `essays/network-merging.md`, `public/thumbnails/weights-as-tissue.png`, `public/thumbnails/network-merging.png`. A change to `src/app/thumbnail.ts` is allowed only if the thumbnails cannot otherwise show the picture the page shows; say why in the envelope.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `src/app/pictureNetworkGpu.ts` (new): a guard that recognises the two kernels by members they already expose (Weights as Tissue: `params` of 4,851 values and `layout.picture`; Network Merging: `networks.a`, `networks.b`, `networks.blend` and `layout.a`, `layout.blend`, `layout.b`) and returns the panels to draw with their parameters; and the pass of the Constraints.
2. `src/app/webglRenderer.ts`: after the ordinary grid draw, in `grid` mode, for a kernel the guard recognises, draw the panels with the pass; set the canvas attributes of the Constraints; release the pass's objects on `destroy`.
3. `src/app/about.ts`, `essays/weights-as-tissue.md`, `essays/network-merging.md`: every statement about what the networks learn, what a training step fits, how the picture is drawn and what the error on the chart measures is true of the Facts below. Change only sentences that are now false or misleading, in the voice the text already has.
4. `public/thumbnails/weights-as-tissue.png` and `public/thumbnails/network-merging.png`: regenerated with `node scripts/generate-thumbnails.mjs --only weights-as-tissue,network-merging --port <a free port, never 5173 or 5174>`, showing the pictures as the page draws them. On the reference the thumbnail path drew them with no code change, and two runs gave identical bytes. The script launches Chromium with no graphics flags. The reference added `--use-angle=metal --enable-gpu` without touching the script, by preloading a small module with `node --import` that wraps `chromium.launch`; whether the pass also draws in a flagless launch was not tried. Try the script as it is first, and say in the envelope which way the thumbnails were made. Prefer not to edit the script; if it must change so that Chromium gets the flags, it joins the intended paths and card 190's frozen oracle (`scripts/generate-thumbnails.contract.test.cjs`) must still pass under its own flag.
5. The look pack: the contract writes its frames under `state/uat/214-picture-networks-display/look/` (git-excluded). The worker runs the contract and lists the frames in its envelope.

The frozen oracle is already committed. Do not edit anything between its markers.

## Constraints

**No interface change.** `docs/INTERFACE.md` and everything under `src/sims` are untouched. The guard reads public members only. The pass is wired by hand as Boids is, not registered in `GPU_FIELD_ENGINES`: a field engine takes stepping away from the CPU kernel, and here the kernel keeps training.

**The pass.** For each panel: when its 4,851 parameters differ from the last ones drawn, evaluate the network at the 256 by 256 training points, `(u, v) = ((x + 0.5) / 256, (y + 0.5) / 256)` for `x` and `y` from 0 to 255 counted from the picture's top-left corner, into a 256 by 256 texture; then draw that texture into the panel's rectangle with linear filtering, clamped at the edges, over the grid already drawn. The frequencies and the layer layout come from `FREQUENCIES` and `LAYERS` in `src/sims/weights-as-tissue/network.ts` by import, never as a second copy of the numbers. The arithmetic is the network's: 48 sine and cosine inputs, two layers of 48 rectified linear units, a sigmoid output of red, green and blue. A panel whose parameters have not changed is not evaluated again.

**Placement.** The panel rectangles are the kernel's `layout`, in grid cells with grid row 0 at the bottom of the screen, mapped through the same contain rectangle the grid uses. The picture's top row is at the top of the panel. Nothing outside those rectangles changes: the weight panels stay hard blocks.

**What the canvas says.** On every frame in which the panels were drawn by the pass the canvas carries `data-simulation-renderer="gpu-picture"` and `data-picture-samples="256"`. On a frame in which the kernel is one the guard recognises and the pass did not draw, it carries `data-simulation-renderer="cpu-kernel"` and no `data-picture-samples`. Other sims are untouched by both attributes' rules.

**Falling back.** With `?simulationRenderer=cpu`, on the Canvas 2D backend, when the shader will not compile or link, when a texture format it needs is missing, or after any error inside the pass, the page shows the kernel's block picture and raises no page error and no console error.

**Cost.** The pass must not slow training. The contract compares the training steps Network Merging completes in six seconds with the pass on and off, three times each, and asks for at least 0.6 of the forced-CPU count; the reference read the same count both ways.

**Facts the text must be true of.** The network is unchanged: 48 units wide, 4,851 parameters of which 4,752 are matrix weights. It learns a drawing of 256 by 256 pixels, 65,536 of them. Each training step fits 1,024 pixels, one of 64 interleaved sets, so every pixel comes round once in 64 steps. On a WebGL2 browser the picture on screen is the network itself evaluated on the graphics card at 256 by 256 points, drawn smoothly and refreshed when the weights change. Without it the page shows a coarser picture of 64 by 64 samples, a quarter of them redrawn each step. The picture error on the chart, and the two losses in Network Merging, compare those 64 by 64 samples (12,288 values) with the drawing at the same points, so they are a sample of the error. The fork at 300 steps, the finish at 900, the lesion and the brush are unchanged.

**Text.** British English; no em or en dashes in code comments, labels, About text or essays. No mention of cards, tests or dates in what a visitor reads. No absolute home-directory paths in committed files. Each essay's `subtitle` stays equal to the catalogue's.

**Browsers.** Headless Chromium needs `--use-angle=metal --enable-gpu`; `playwright.config.ts` adds them. The contract starts its own server on port 5314. Never use ports 5173 or 5174, which are the operator's.

## Checks

- green: npm run verify
- red: PICTURE_DISPLAY=214 npx playwright test -c e2e/picture-display-214.config.ts
- green: scripts/check-contract-test-gate.sh --verify-card docs/stages/214-picture-networks-display.md

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage. The worker runs the same commands and reports its readings; the verifier's own run is the judgement.

1. Verifier: `npm run verify` exits 0 with zero failing tests. Judge the exit code and the fail count only.
2. Verifier: `PICTURE_DISPLAY=214 npx playwright test -c e2e/picture-display-214.config.ts` passes all 8 tests with no skips (about four minutes on the orchestrator's reference). d6 is the one host-timed case. If d6 is the only failure, the verifier re-runs it alone once with `-g "214 d6"`, reports both readings, and judges the second. The other cases wait by step count with a patience of 240 seconds inside a 480 second test; a case that fails only because such a wait ran out on a busy host is re-run alone once, and the second run decides. Baseline, the tree card 213 leaves: red; see Contract test.
3. Verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/214-picture-networks-display.md` exits 0.
4. Verifier: `npm run build:test && NETWORKS_213=1 node --test src/sims/weights-as-tissue/pictureNetworks256.contract.test.cjs` still passes all 13 tests (about five minutes; its k12 is host-timed and is re-run alone once if it is the only failure).
5. Verifier: the older browser contracts this card leaves in force still pass, one at a time: `TISSUE_EXHIBIT=177 npx playwright test -c e2e/weights-as-tissue-177.config.ts` (5 pass), `MERGING_EXHIBIT=179 npx playwright test -c e2e/network-merging-179.config.ts --grep-invert "179 k3"` (5 pass) and `PICTURE_EXHIBITS=203 npx playwright test -c e2e/picture-exhibits-203.config.ts --grep-invert "203 x1"` (5 pass). Each starts its own server on its own port; run them one after another, never at once. These older files wait 150 seconds for their step counts. A case that fails only because such a wait ran out is re-run alone once, with nothing else running, and the second run decides; any other failure stands.
6. Verifier, look: open the Visual goal's files, then every frame under `state/uat/214-picture-networks-display/look/` from the verifier's own run of criterion 2 (`tissue/`, `merging/`, `phone/`, `thumbnails/`). Write one line a frame saying what it shows, and one line for each failure look saying whether any frame shows it. Any failure look in any frame is a FAIL, whatever the numbers say. Put the frames on one contact sheet at `state/uat/214-picture-networks-display/look/contact-sheet.png` for the operator.
7. Verifier, code read, one sentence each: (a) `docs/INTERFACE.md` and `src/sims` are unchanged and the guard reads only members the kernels already expose; (b) the pass is not in `GPU_FIELD_ENGINES` and the kernels still step on the CPU; (c) the shader's frequencies and layer offsets come from `FREQUENCIES` and `LAYERS` by import; (d) a panel is evaluated again only when its parameters changed; (e) each fallback of the Constraints ends in the block picture with `cpu-kernel` on the canvas and no error raised.
8. Verifier, scope: the tree is uncommitted (workers make no commits), so judge it with `git status --porcelain --untracked-files=all` and `git diff --stat HEAD`: apart from the `state` path the dispatch creates, they list only the paths under Intended path claims. Where the candidate is a preserved commit, `git diff --name-only <dispatch base> <candidate>` lists only those instead.

**Finish line.** Criterion 7 is judged by reading the code for the five items it names. The verifier builds no fixture and drives no scenario of its own beyond the commands this card names and the look of criterion 6. Anything further it finds goes in `additional_findings` as a proposed follow-up with its reproduction, and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** e2e/picture-display-214.contract.spec.ts
- **Oracle command:** `PICTURE_DISPLAY=214 npx playwright test -c e2e/picture-display-214.config.ts` (all 8 skip without the flag; the configuration starts its own server on port 5314)
- **Assertions digest:** sha256:e56352db2275c82d11d78eb88f232ad851bd6f67de0924b5b2c16018380dcfb4
- **Oracle proof:** on the commit that carries this card, with `PICTURE_DISPLAY=214`, all 8 fail: d1 to d6 at the first read of `data-simulation-renderer`, which the page does not set for these two sims today (expected a value, received an empty string); d7 on "256 by 256" missing from the Weights as Tissue About text; d8 on the Weights as Tissue thumbnail still being the block picture's file. On a throwaway tree that carries only card 213's reference the same 8 fail the same way, so this card's oracle is red on the tree it will start from. On the full reference (never committed) all 8 pass, in three runs of 3.6 to 3.7 minutes each, the last on the frozen block as committed. Without the flag all 8 skip.
- **Readings behind the bounds (reference build, 2026-12-19):** d1: the butterfly on screen crosses 0.0068 at about 840 training steps and reads 0.0062 at 866; 0.20 of its 4 by 4 sample blocks are flat, the black ground (at most 0.75); every sharp edge between neighbouring samples shows a colour in between (a share of 1, at least 0.6; a picture scaled up by repeating samples reads 0); moving the drawing one sample in any direction raises the error from 0.0064 to 0.0078 or more. d2: the block picture reads 0.0110 at 1,299 steps (between 0.0085 and 0.02) and every block is flat. d3: 0.085 when struck (at least 0.03), back under 0.0068 at step 1,166. d4: siblings, parent A 0.0059 (at most 0.0068), parent B 0.0016 (0.0027), midpoint 0.0124 (0.022); strangers 0.0054, 0.0017 and 0.0440 (at least 0.027 and 1.8 times the sibling); the slider's ends 0.00004 and 0.00002 from the parent's panel (0.0003), against 0.06 and 0.04 at the midpoint; at most 0.24 of any panel's blocks flat (0.85). d5: on the phone viewport parent A 0.0057 and parent B 0.0015. d6: 218, 240 and 235 steps in six seconds with the pass, 237, 235 and 240 without. d8: 0.27 and 0.01 of lit thumbnail pixels repeat their neighbour (at most 0.45); the block thumbnails read 0.77 and 0.67.

## Frozen tests this card supersedes (read, do not edit, do not run as acceptance)

The files stay exactly as they are and these cases are never run as acceptance. Run under their own flags on the full throwaway reference of this card on 2026-12-19 they failed as listed, and every other case in the three browser contracts passed there.

- `e2e/picture-exhibits-203.contract.spec.ts` (card 203, `PICTURE_EXHIBITS=203`): x1, which asks the Network Merging essay to say "4,096" positions. The networks now learn 65,536 pixels, and d7 of this card pins the new wording.
- `e2e/network-merging-179.contract.spec.ts` (card 179, `MERGING_EXHIBIT=179`): k3, already superseded by card 213 (`lossA` against the 64 cell butterfly).
- The Node cases card 213 supersedes stay superseded: 173 c2, c4, c5, c7 and 202 n3, n4, n7, n12.

Still in force and run as criterion 5: all five cases of card 177, the other five of card 179 and the other five of card 203. They read each picture off the screen at 64 by 64 points against the 64 cell artwork, with a bound of 0.01, and the 256 point picture meets it.

## For the operator's look

After the verifier passes, and before anything else is queued on these sims: the contact sheet of criterion 6, then the live page on the desktop, the iPad and a phone. What nobody has measured: the pass on a real phone or tablet (it evaluates 65,536 points of a 4,851 parameter network for each panel whose weights changed, every frame while training); and a frame of training in Node costs about 1.7 times today's since card 213. If either shows as stutter, the follow-ups are a tier switch for the pass and feature tables in the kernel.

## Out of scope

Anything under `src/sims`, `art` or `training`; `docs/INTERFACE.md`; `GPU_FIELD_ENGINES`; training on the graphics card; a wider network; presets, catalogue entries and `README.md` (none of them states a size); the Canvas 2D backend beyond falling back to it; the neural cellular automaton (card 204); every older frozen test.

## Budget

- **Worker wall-clock:** 180 minutes
- **Verifier wall-clock:** 90 minutes
- **Spend basis:** 7M per attempt. One attempt is estimated at 4.5M worker and 2.5M verifier tokens including cached reads: the renderer is 4,500 lines and both seats drive a browser. This repo's recent medians are 2.7M and 1.7M, and the 95th centiles 11.8M and 5.9M.

## Dispatch envelope

Write `state/envelopes/214-picture-networks-display.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes`, `worker_identity`. Return the exact commands and exits; the contract's per-test results; the on-screen error it read for the butterfly with the pass on and off; the step counts d6 read; every sentence changed in the About text and the essays, before and after; the sha256 of both thumbnails; the list of look frames; and how the pass behaves with the page's glow and trail settings on. State PASS, FAIL or partial honestly.

## Family-specific notes

Both seats need a browser and this card declares Requires GUI. A Codex seat reaches the headless graphics browser only because of that line; without the two Chromium flags WebGL2 sims crash headless. Running the commands writes git-ignored output (`.test-build/`, `dist/`, `test-results/`, `state/uat/`); that is expected and is not a change to the tree.
