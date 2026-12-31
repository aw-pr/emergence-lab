---
title: "Neural Cellular Automaton"
slug: "neural-cellular-automaton"
family: "Morphogenesis"
subtitle: "A single cell grows into an orange butterfly with blue eyespots."
---

# Neural Cellular Automaton

## What it is

Watch the middle of the stage. A coloured bud spreads across the black squares
and widens into a butterfly: orange wings with purple rims either side of a
brown body, a blue eyespot on each of the four wings and two pale antennae at
the top. Once the butterfly has taken shape, watch it for a little longer. The
cells continue to update even though its outline stays the same, and over
thousands of updates its colours drift a little.

The target for this model was a 64 by 64 drawing of a butterfly. During offline
training, a network grew a pattern from a single seed cell and its colours were
compared with the drawing. The simulation opens on that butterfly. Its weights
and provenance record ship in
`src/sims/neural-cellular-automaton/weights/butterfly.json`. Every cell in the
opening butterfly uses those weights, including cells that grow back after a
wound. The Organism menu also offers two planarians, flatworms with two white
eyes drawn on a smaller grid, and the AW mark.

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

Drag a narrow band across the wings. The brush clears even the hidden
channels, so the erased cells have lost everything that distinguished an
eyespot from a wing. Yet surviving neighbours can start growth again, and the
band usually closes within a few hundred updates. During training the
butterfly practised with circular wounds and with half-plane cuts, each
of which cleared every cell on one side of a straight line. It has not been
through the simulation's cut test, and a cut through half of it does not
always grow back true.

The cut test was run on the two planarians in the Organism menu. Each
planarian grew for 100 updates, lost its lower half and had 300 updates to
recover. The original planarian, which saw only small circular wounds during
training, finished with a mean squared error above 0.0001 on 42 of 120 seeds,
with a median of 0.000027951808900130177. The planarian trained with cuts,
which practised with circles and half-plane cuts, finished above 0.0001 on 10
of 120 seeds, with a median of 0.000017078276918522375.

## Parameters to try

- **The butterfly** is the opening: one seed of the butterfly, with each cell
  having a one-in-two chance to fire on each step. Watch for the first update
  at which you can see the eyespots.
- **Grow from one cell** starts the planarian from one seed. Watch for the
  first update at which you can tell which end will carry the eyes.
- **Three at once** spaces three planarian seeds across the stage. Compare the
  eyes and tail of each animal once all three have grown.
- **A quarter of cells fire** gives each cell of the planarian fewer chances to
  update. The same shape emerges more slowly. You can also change the fire rate
  while a grown organism is on screen. Changing the organism count starts
  growth again.
- **Every cell at once** makes all the cells of the planarian take every update
  together. Watch the boundary after the usual growth period: it keeps
  spreading into a ragged blob. The timing of neighbouring updates matters even
  with identical weights.
- **The AW mark** grows the operator's blue initials using the same network
  design. Trained with small round wounds for fewer steps than the planarian,
  the mark closes a small round hole but does not regrow a cut through half its
  height.
- **Trained with cuts** grows the planarian that practised with larger cuts.
  Once its eyes appear, wipe away the lower half and watch where the eyes
  form again as the head grows back.

## Further reading

Mordvintsev, Randazzo, Niklasson and Levin describe the growth and damage
experiments in [Growing Neural Cellular Automata](https://distill.pub/2020/growing-ca)
(Distill, 2020).
