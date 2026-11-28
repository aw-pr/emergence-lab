# Burn week carding state (run starts Monday 30 November 2026, 00:30)

**Status (2026-11-28, evening):** all 32 cards (170 to 201) are review-complete on `dev` at `3dc9cb8aa`: cold-read, re-frozen, lint and digest clean, `npm run verify` green on the integrated tree. 199 (wheel anchor), 200 (cut-trained default) and 201 (sticky zoom) were added from the operator's answers on 2026-11-28. Nothing is queued and no cap has been changed. The run sheet for the orchestrator, the decisions taken for the operator and his answers are in `HANDOFF.md`.

This file is the place to resume from. Replace the Status line; do not stack new ones. The first carding chat (Claude Fable 5.2, `promo-card-build-clf 27-11`, opened in promo-flow) ended at a provider cap at 02:51 on 2026-11-28 and the machine then rebooted, which destroyed its scratch folder: the lane worktrees, the uncommitted edits in them, three cold reads and every throwaway reference. A second chat, opened in this repo, rebuilt the lost drafts from the drafters' transcripts, committed them, and carries on from here. Its drafters cannot be continued by message from another chat; a fresh chat works from this file.

## What the operator asked for and decided (2026-11-27)

- Card the new sims (the Levin arc, `docs/plans/2026-11-26-levin-emergence-week.md`), the promo-flow hookup, a small backfill, and the two other emergence-lab main-burn items in his fleet plan (`token-max-burn-week.md` in the token-maxing repo): Mandelbrot refinement and Boids on iPad and phone.
- Seats: Opus 5.5 workers by default, Fable 5.2 on the hard few (trainable network, GPU runtimes, exhibits, the chart); Codex verifiers, Sol by default and Astra where a look is judged.
- Artwork: the AW mark and an original glyph (`art/targets/`).
- Run rules from his plan: five tries a card (`Recovery attempts: 5`), token limits off apart from no new card above 90% of the session, an orchestrator per repo.
- Mandelbrot: "The Mandelbrot set sim" only (the logistic-Mandelbrot zoom arc stays parked); wants deeper zoom, sharper detail, smooth navigation, Frax's lit look and, in his words, "Smooth zooming and reframing".
- Queueing: "Cards only". This chat does not queue and does not touch caps; the repo orchestrator does both.
- Earlier, for whoever sets caps: reset the stale counters, 600M daily cap, consecutive-failure cap 5. With five tries a card, a cap of 5 lets one card halt the repo by itself; recommend 10.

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

1. The repo orchestrator queues from the run sheet in `HANDOFF.md` after resetting the stale budget counters and setting the caps.
2. The operator has answered the open questions (recorded there); anything his look after the run re-opens goes back through its lane (`../emergence-lab-carding/el-<lane>`), a cold read and `integrate.sh` with `FOLLOWUP=1`.
3. Once the queue is loaded, remove the lane worktrees and the local `carding/*` branches.
