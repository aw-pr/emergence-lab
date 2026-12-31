# Picture sims: more resolution on the same network (2026-12-19)

The operator, on 2026-12-19: "we had started some visual models that we parked because they dont look very good. We need better images and more resolution can you investigate?" The orchestrator read that as the sims held back by `UNRELEASED_SLUGS`, the three that draw a picture above all, and said so. Shown the findings below and asked whether to card the two changes, he replied the same day: "yes please card the chages use ultracode if you need and it increeases the chances of success." Nothing is queued by that reply.

This note holds the measurements behind cards 213 and 214 (the two picture networks). Card 204 (the automaton) carries its own. The sheet he was sent is `docs/plans/assets/2026-12-19-picture-sims-investigation-summary.png`.

## What the investigation found

- Weights as Tissue and Network Merging already reproduce their 64 by 64 raster. The 64 hard cells are the limit, not the network and not the drawing.
- The same 4,851 parameter network, taught the 256 by 256 drawing 1,024 pixels a step and drawn at 256 points, lands at about half the error against the drawing, with a training pass of the same size. Wider networks (64 and 96 units) barely beat it at equal training time.
- A 256 point picture cannot be redrawn on the CPU each frame (about 250 ms), so the picture has to be drawn by a shader that evaluates the network. Where that is not available the page keeps a 64 by 64 block picture.
- The frequency scale of 7 the network uses today was the best tried at 256 points.

## The training scheme, measured (card 213)

Pixel `(x, y)` of the 256 drawing belongs to phase `(x mod 8) + 8 * (y mod 8)`; training step `n` fits phase `(37 * n) mod 64`, 1,024 pixels. Mean squared error over all 65,536 pixels of the drawing (196,608 premultiplied values), seeds 3, 4, 5, 7 and 11, orchestrator's harness (Float32 activations, Float64 gradient, the arithmetic of `network.ts`), 2026-12-19:

| Picture | 300 steps | 600 steps | 900 steps | 1,200 steps | 2,000 steps |
|---|---|---|---|---|---|
| Butterfly | 0.0089 to 0.0099 | 0.0065 to 0.0068 | 0.0055 to 0.0058 | 0.0050 to 0.0053 | 0.0042 to 0.0046 |
| Planarian | 0.0032 to 0.0057 | 0.0019 to 0.0028 | 0.0014 to 0.0021 | not read | 0.0011 to 0.0013 |
| AW mark | 0.0019 to 0.0022 | 0.0010 to 0.0013 | 0.0008 to 0.0011 | not read | 0.0004 to 0.0008 |

For comparison, a network taught the 64 by 64 raster and drawn as 64 blocks cannot go below about 0.0084 against the butterfly drawing, or 0.0078 if the blocks are smoothed, however long it trains.

Damage on the butterfly at step 600, same seeds: half of every matrix wiped reads 0.096 to 0.165 when struck and at most 0.0084 after 300 more steps; the 60 per cent opening lesion reads 0.143 to 0.193 and at most 0.0077 after 400 more steps. The planarian recovers to at most 0.0030 and 0.0027, the AW mark to 0.0012 and 0.0011.

Network Merging, 900 updates, seeds 3, 4, 5, 7, 11 and 13: parent A against the butterfly 0.0051 to 0.0059, parent B against the planarian 0.0014 to 0.0018; the midpoint blend against the average of the parents' pictures 0.0124 to 0.0143 for siblings and 0.0426 to 0.0631 for strangers, a ratio of 3.2 to 4.4.

A throwaway reference build of card 213 (never committed to this repository) reads the same on its own kernels: butterfly seed 3 at 0.00646 after 600 steps and 0.00562 after 900; 14.9 to 15.7 ms a `step()` call for Weights as Tissue and 32.7 to 34.9 ms for Network Merging while both parents train, on the 486 by 304 grid (Node v26.13.1, Apple M2 Max, best batch of fifteen, machine busy with other work), against 8.4 ms and 20.5 ms for today's code read back to back; 2.3 MB of typed arrays for both modules and about 1 MB a kernel beyond its grid. The call costs about 1.7 times today's because the kernel's 64 by 64 picture, which used to fall out of the training pass, now needs a pass of its own, a quarter of it a call.

## The display, measured (card 214)

A throwaway reference of card 214 evaluates each panel's network on the graphics card at the 256 by 256 training points, into an 8 bit texture drawn with linear filtering over the kernel's block picture. Read from screenshots the way the contract reads them, 41 seconds after load, against `art/targets/butterfly-256.png`:

| View | Display | Error against the drawing | Frame interval, median and 90th centile |
|---|---|---|---|
| Desktop, 1440 by 900, device scale 2 | graphics card, 256 points | 0.0044 | 16.7 and 25 ms |
| Desktop, forced CPU (`?simulationRenderer=cpu`) | kernel's 64 by 64 blocks | 0.0109 | 16.7 and 25 ms |
| Phone, 390 by 844 | graphics card, 256 points | 0.0046 | 16.7 and 24.9 ms |
| Phone, forced CPU | kernel's 64 by 64 blocks | 0.0110 | 16.7 and 17.6 ms |

The frame interval is the same with the pass on or off: training on the CPU sets it. That reading is headless Chromium on the orchestrator's Mac. Nobody has measured the pass on a real phone or tablet; that is a look item on card 214.

Frames from that reference: `docs/plans/assets/2026-12-19-picture-networks-reference-tissue-256.png` and `docs/plans/assets/2026-12-19-picture-networks-reference-tissue-blocks.png` (the same moment with the pass on and off), `docs/plans/assets/2026-12-19-picture-networks-reference-merging-256.png` and `docs/plans/assets/2026-12-19-picture-networks-reference-merging-blocks.png`, and the phone frames `docs/plans/assets/2026-12-19-picture-networks-reference-tissue-256-phone.png` and `docs/plans/assets/2026-12-19-picture-networks-reference-merging-256-phone.png`.

## Cards

| Card | What | Judged by |
|---|---|---|
| 213 | Both kernels learn the 256 drawings; the kernel's own picture, its layouts and its state keep their shape | Node |
| 214 | The page draws each picture at 256 points on the graphics card; text and thumbnails follow. Depends on 213 | Browser, then the operator's look |
| 204 | The automaton opens on the 64 cell butterfly as trained on 7 December | Browser, then the operator's look |

Between 213 and 214 the page shows a 64 by 64 point sampling of a network taught the finer drawing, which is a little rougher than today's picture. The look belongs after 214.

## Not done, and not proposed here

- More than 64 cells for the automaton is a training problem. A published route keeps the lattice coarse and adds a small coordinate decoder (Pajouheshgar et al., arXiv 2506.22899); it would be a new training pipeline.
- A wider network pays only if training moves to the graphics card.
