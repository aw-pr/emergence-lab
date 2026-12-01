---
title: "Neural Cellular Automaton"
slug: "neural-cellular-automaton"
family: "Morphogenesis"
subtitle: "A single cell grows into a flatworm with two white eyes."
---

# Neural Cellular Automaton

## What it is

Watch the middle of the stage. A coloured bud spreads across the black squares.
One end tapers into a blue tail, the other widens, and two white eyes appear.
Once the flatworm has taken shape, watch its outline for a little longer. The
cells continue to update even though the animal stays much the same size.

The target for this model was a drawing of a planarian. During offline training,
a network grew a pattern from a single seed cell and its colours were compared
with the drawing. The resulting weights and their provenance record ship in
`src/sims/neural-cellular-automaton/weights/planarian.json`. Every cell in the
exhibit uses those weights, including cells that grow back after a wound.

## The rule

Each square holds sixteen numbers. Four describe its red, green, blue and
opacity, and the other twelve carry information a neighbour can sense even
when two squares look exactly alike. An identity filter reads each number at
the cell itself. Two Sobel filters measure how that number changes from side to
side and from top to bottom across the surrounding three by three patch.

These forty-eight readings go into a small neural network shared by all the
cells. It gives back sixteen adjustments. At the usual fire rate each cell
has an independent one-in-two chance of adding its adjustments on this step.
A square can keep its state only if it or one of its eight neighbours has
opacity above 0.1 both before and after the update. Elsewhere all sixteen
numbers are cleared. This lets a coloured edge advance a cell at a time into
the empty space beside it.

## Why it is interesting

Drag a narrow band across the body. The brush clears even the hidden channels,
so the erased cells have lost everything that distinguished an eye from a tail.
Yet surviving neighbours can start growth again, and the band usually closes
within seconds. A small round wound heals too. Try a cut through half the body
and the new outline can be slightly wrong. Training only made holes with small
circles, so a long cut leaves the cells with a different repair problem.

## Parameters to try

- **Grow from one cell** starts with one seed. Watch for the first update at
  which you can tell which end will carry the eyes.
- **Three at once** spaces three seeds across the stage. Compare the eyes and
  tail of each animal once all three have grown.
- **A quarter of cells fire** gives each cell fewer chances to update. The same
  shape emerges more slowly. You can also change the fire rate while a grown
  organism is on screen. Changing the organism count starts growth again.
- **Every cell at once** makes all the cells take every update together. Watch
  the boundary after the usual growth period: it keeps spreading into a ragged
  blob. The timing of neighbouring updates matters even with identical weights.

## Further reading

Mordvintsev, Randazzo, Niklasson and Levin describe the growth and damage
experiments in [Growing Neural Cellular Automata](https://distill.pub/2020/growing-ca)
(Distill, 2020).
