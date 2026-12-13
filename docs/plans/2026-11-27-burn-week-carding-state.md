# Burn week carding state

**Status (2026-11-30):** The operator approved the new seats and order for all 30 pending cards. Cards 191 and 190 have landed. The queue is paused pending a separate start instruction after the Autometta queue finishes.

This file is the place to resume from. Replace the Status line; do not stack new ones. The first carding chat (Claude Fable 5.2, `promo-card-build-clf 27-11`, opened in promo-flow) ended at a provider cap at 02:51 on 2026-11-28 and the machine then rebooted, which destroyed its scratch folder: the lane worktrees, the uncommitted edits in them, three cold reads and every throwaway reference. A second chat, opened in this repo, rebuilt the lost drafts from the drafters' transcripts, committed them, and carries on from here. Its drafters cannot be continued by message from another chat; a fresh chat works from this file.

## Approved running order (2026-11-30)

| Positions | Stage numbers |
| --- | --- |
| 1–10 | 170, 188, 175, 180, 182, 199, 192, 194, 195, 193 |
| 11–20 | 198, 201, 196, 197, 171, 174, 173, 179, 177, 176 |
| 21–30 | 181, 178, 186, 200, 185, 183, 172, 187, 184, 189 |

The five stacked starts are 171 → 174, 173 → 179, 175 → 180, 176 → 181 and 196 → 197. Each child can start work during its head's verification. The head must land before the child is verified or landed. All other starts are serial. Card 182 waits for both the CPU kernel (175) and the exhibit (180). All five children of the fractal view hook share files with 192. The punctuation and documentation sweeps run last.

Twenty workers use GPT-6.2 Astra, seven use GPT-6.2 Sol and three use GPT-6.1 Sol (184, 187 and 189). Fifteen cards verify on Claude Fable 5.2 and fifteen on Claude Opus 5.5. Only the workers for 182, 194 and 195 use xhigh. All other seats use high. Each stage card records its pairing and rationale.

On this base, all 30 frozen suites reached their expected red state and all three batches received a Claude cold read. All 30 approved cards passed strict lint and the digest check. Their numbered criteria, frozen tests, recovery counters and allowances match the review base (`34446d98f`). Cards 170 and 171 resume at attempt 4 of 8. Card 170's approved plot and readings threshold is 520 px of stage height. The private readiness receipt is `state/uat/2026-11-30-reseat/readiness.json`.

One upcoming attempt per pending stage is estimated at 146M Codex and 109M Claude tokens including cache reads. Five average repair rounds would add about 42M tokens. The timing estimate is 15–21 active hours before provider waits or retries. Provider windows govern timing under the existing mandate.

## What the operator asked for and decided (2026-11-27)

- Card the new sims (the Levin arc, `docs/plans/2026-11-26-levin-emergence-week.md`), the promo-flow hookup, a small backfill, and the two other emergence-lab main-burn items in his fleet plan (`token-max-burn-week.md` in the token-maxing repo): Mandelbrot refinement and Boids on iPad and phone.
- The cards name the worker and verifier for each task. Fable 5.2 handles the trainable network, GPU runtime, exhibits and chart. Opus handles the specified kernels and tooling. Astra judges visual evidence and Sol checks deterministic evidence as each card requires.
- Artwork: the AW mark and an original glyph (`art/targets/`).
- The master burn-week runbook sets five total attempts, 80% session admission and one chat per repo with work.
- Mandelbrot: "The Mandelbrot set sim" only (the logistic-Mandelbrot zoom arc stays parked); wants deeper zoom, sharper detail, smooth navigation, Frax's lit look and, in his words, "Smooth zooming and reframing".
- The operator arms the fleet on Sunday evening, 29 November. The repo chat then queues in the serial order in `HANDOFF.md`. The master runbook owns the caps and the operator sets them.

## Cards

State key: DONE = on `dev`, cold-read folded in, lint and digest clean. DRAFTED = committed on its lane branch. WIP = files uncommitted in the lane worktree.

| Stage | What | Depends on | Worker / verifier | State | Branch |
|---|---|---|---|---|---|
| 170-metrics-chart | Live chart for the v1.4.0 metrics hook; Ising adopts it | none | Fable / Astra | DONE | `dev` |
| 171-self-sorting-cells-kernel | Sorting kernel after Zhang, Goldstein and Levin | none | Opus / Sol | DONE | `dev` |
| 172-capture-script | Slug and preset in, MP4 and GIF out | none | Opus / Sol | DONE | `dev` |
| 173-weights-as-tissue-kernel | Trainable network kernel | none | Fable / Sol | DONE | `dev` |
| 174-self-sorting-cells-exhibit | Registration, views, presets, essay | 171 | Fable / Astra | DONE | `dev` |
| 175-nca-cpu-kernel | NCA CPU kernel with the spike's weights | none | Opus / Sol | DONE | `dev` |
| 176-naming-game-harness | Harness on local Ollama models, recorded runs | none | Opus / Sol | DONE | `dev` |
| 177-weights-as-tissue-exhibit | Registration, targets, presets, essay | 173 | Fable / Astra | DONE | `dev` |
| 178-nca-training-pipeline | Reproducible PyTorch training and export | none | Opus / Sol | DONE | `dev` |
| 179-network-merging | Merging sim on 173's network module | 173 | Fable / Astra | DONE | `dev` |
| 180-nca-exhibit | Registration, wipe brush presets, essay | 175 | Fable / Astra | DONE | `dev` |
| 181-naming-game-exhibit | Replay sim | 176 | Fable / Astra | DONE | `dev` |
| 182-nca-gpu-runtime | WebGL2 NCA engine, CPU kernel as fallback | 175 | Fable / Astra | DONE | `dev` |
| 183-builtin-presets-deep-link | A built-in preset id resolves in the deep link | none | Opus / Sol | DONE | `dev` |
| 184-em-dash-sweep | No em dash in essays, catalogue or About text | none | Sonnet / Sol | DONE | `dev` |
| 185-boids-trail-fade-by-time | Trail fade follows elapsed time | none | Opus / Sol | DONE | `dev` |
| 186-nca-more-targets | AW mark weights and presets | 178, 180 | Opus / Astra | DONE | `dev` |
| 187-naming-game-group-sizes | More recorded runs | 176 | Opus / Sol | DONE | `dev` |
| 188-webgl-engine-registry | Three GPU field engines behind one table | none | Opus / Sol | DONE | `dev` |
| 189-lab-docs-currency | Docs name the registered sims | none | Sonnet / Sol | DONE | `dev` |
| 190-thumbnail-single-slug | `generate-thumbnails.mjs --only <slug>` | none | Opus / Sol | DONE | `dev` |
| 191-smoke-serves-its-own-tree | Smoke starts its own server, never another tree's | none | Opus / Sol | DONE | `dev` |
| 192-fractal-view-hook | Fractal viewers expose view, setter and settled signal to tests | none | Opus / Sol | DONE | `dev` |
| 193-fractal-sharper-detail | 16 samples a pixel, anti-aliased | 192 | Opus / Astra | DONE | `dev` |
| 194-fractal-smooth-navigation | Re-projected, eased gestures and tablet pinch | 192 | Fable / Astra | DONE | `dev` |
| 195-mandelbrot-deep-zoom | Zoom to 1e30 by perturbation | 192 | Fable / Sol | DONE | `dev` |
| 198-fractal-lit-colouring | A lit colour mode (Frax's look) | 192 | Fable / Astra | DONE | `dev` |
| 196-boids-gpu-tablet-phone | Boids GPU engine on tablet and phone tiers | none | Opus / Astra | DONE | `dev` |
| 197-boids-tablet-desktop-grid | Tablet opens with the desktop look | 196 | Opus / Astra | DONE | `dev` |
| 199-fractal-wheel-anchor | Wheel and Safari pinch zoom about the point under the pointer | none | Opus / Sol | DONE | `dev` |
| 200-nca-cut-trained-default | Opens on the cut-trained planarian only if it regrows measurably better | 186 | Opus / Sol | DONE | `dev` |
| 201-fractal-sticky-zoom | A zoom that keeps going by itself, steered by a drag | 192 | Opus / Astra | DONE | `dev` |
| promo-flow 84-pending-lab-cards | Lab cards written ahead of a release | none | Opus / Sol | DONE, on promo-flow `dev` at `8404282b`, pushed | promo-flow |

Another chat owns promo-flow cards 81 to 83 (see `.scratch/burn-week/spec.md` in the `promo-flow-burn-week` worktree).

## Where things are

- Lane worktrees: `../emergence-lab-carding/el-<lane>`, each on a `carding/<lane>` branch of this repo, and `../emergence-lab-carding/el-int` on `carding/integrated`. Drafters commit as they go, so a lane branch is never more than one step behind its worktree. Lane branches are local only (drafters rewrite them); `dev` is pushed after each integration.
- `state/carding-2026-11-27/` (private, not in git): `carding-brief.md` (the shared brief every drafter follows, rules 1 to 26, and where things moved on resuming), `lane-briefs/` (everything each lane's first drafter was told, in order), `recovered/ref-<lane>/` (each first drafter's shell history, probes and reports), `coldread/` (each Codex cold read and `run.sh`, the command that makes one), `integrate.sh` (squashes a lane's commits to one commit a card; `FOLLOWUP=1` lands a later fix to a card already integrated), `nca-spike/` (trained planarian weights, the reference forward pass, evaluation numbers), `ollama-spike/`.
- Shared pieces already on `dev`: vendored Autometta contract at `09bf4ae`, interface v1.4.0 text (`docs/INTERFACE.md`), `art/targets/`.

## How a card gets to DONE

1. Drafter commits the card, its frozen contract test and any fixture on its lane branch: red on base proven, positive proof bounded, `card-lint --strict` clean.
2. Cold read by the other family: `state/carding-2026-11-27/coldread/run.sh <name> <worktree> <card>...` (GPT-6.2 Sol, read-only). Every lane so far had real blockers found this way.
3. Drafter folds the findings in, re-freezes if the test changed, records `Cold read:` in Metadata.
4. `integrate.sh carding/<lane>` squashes to one commit a card on `carding/integrated`; lint and `scripts/check-contract-test-gate.sh --verify-card <card>` on that tree; `npm run verify` on the whole tree; fast-forward `dev`.

## Defects the cold reads keep finding (now rules in the brief)

- A criterion that expects a clean `git status` or compares with `dev`: the verifier sees an uncommitted tree.
- A total pinned from `npm run verify`: other cards add tests.
- A criterion that makes the verifier edit a tracked file or run a writing git command: it cannot.
- A scope line that forgets the `state` link every run worktree has.
- `--worktree` as the gate criterion: it exits 2 when only untracked files were added; use `--verify-card`.
- Telling a worker to run the full thumbnail generator: it does not finish in one command on this machine.

## Queue order

Superseded by the run sheet in `HANDOFF.md` (2026-11-28), which adds the Mandelbrot arc and the Boids cards and moves 184 after every essay.

## Decisions taken for the operator, each reversible

- Promo-flow 84: a pending lab card that goes live shows on `/labs` and in search but stays off `/topics` until filed, because the topic map's build checks cannot be satisfied ahead of a release.
- 170: the chart shows the whole run since the last reset in at most 512 points; a frame stepped by a GPU engine takes no sample.
- 172: captures show the canvas by default, with a `stage` region that includes the legend and chart.
- 171 and 174: the sim opens on a plain bubble sort; a chimeric opening is a preset.
- 176 and 181: a small scripted recording ships as a labelled synthetic preset, never the default; one committed-minority run at 25%.
- 188: Kuramoto, Gray-Scott and the sandpile go behind the table; Boids stays hand-wired.
- Interface v1.4.0 gained decision 9 (live parameters may survive `init`), so pausing training, moving the blend slider or switching a view does not restart a run. Existing kernels are unaffected.

## Next steps

1. The repo orchestrator queues from the run sheet in `HANDOFF.md` after the operator arms the fleet.
2. The operator has answered the open questions (recorded there); anything his look after the run re-opens goes back through its lane (`../emergence-lab-carding/el-<lane>`), a cold read and `integrate.sh` with `FOLLOWUP=1`.
3. Once the queue is loaded, remove the lane worktrees and the local `carding/*` branches.
