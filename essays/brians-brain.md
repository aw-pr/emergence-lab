---
title: Brian's Brain
family: Cellular Automata
slug: brians-brain
subtitle: A three-state automaton with refractory cells and travelling wavefronts.
---

# Brian's Brain

## What it is

The page opens on a dense scatter of white specks on black. One step later those
specks have all turned orange and new white ones have lit. Within a hundred
steps the crowd has thinned, and small white and orange shapes cross the screen.

Each speck is one cell of a square grid, and every cell is in one of three
states. An off cell is black, an on cell is white and a dying cell is orange.
The run starts with about 22% of the cells on, and none of them dying.

The scatter looks random, but it is worked out from each cell's position. On a
grid of the same size, **Reset** plays the same run again.

## The rule

Every cell has eight neighbours, counting the diagonals. An off cell with
exactly two on neighbours switches on. An on cell always becomes dying at the
next step, whatever is around it. A dying cell always becomes off. All the cells
change at the same moment.

Dying cells do not count as on neighbours, and nothing can be born in one. For
that step the cell is out of use.

The grid has no edge. Its left side joins its right and its top joins its
bottom, so a shape that leaves on one side comes back on the other.

This page stores the dying state as a shade between 0 for off and 1 for on, and
**Dying value** sets that shade. Anywhere between the two ends it changes only
the colour. At the ends the rule itself breaks. At 0 a dying cell and an off
cell are the same thing to the program, so nothing can be born and the screen
goes black. At 1 a dying cell is the same as an on cell, so cells that light up
never go out, and the picture soon freezes.

## Why it's interesting

The rule for births is the one in Seeds, a rule by Brian Silverman with only two
states. Brian's Brain adds the dying state, and that state gives a
shape a front and a back.

A simple example is four cells: two on cells side by side, with two dying cells
directly behind them. The off cells just ahead of the pair each touch two on
cells, so they light. The cells behind are dying, so they cannot. One step later
the same four-cell shape stands one cell further on, and it keeps going until it
meets something. Shapes that travel like this are called gliders, and most of
the patterns in Brian's Brain are gliders. There are oscillators too, which
repeat without travelling.

Conway's Game of Life has gliders as well. The clearer contrast is with Life's
still lifes, which are groups of live cells that never change. Brian's Brain
cannot have any. An on cell must start dying at the next step and a dying cell
must go off, so only an empty patch can stay as it is.

The three states also resemble an excitable medium. In such a medium each part
rests until something sets it off, responds, and then needs time to recover
before it can respond again. Off, on and dying match those three stages. J. M.
Greenberg and S. P. Hastings wrote about a related family of discrete models in
1978.

## Parameters to try

Moving **Birth count**, **Seed density** or **Dying value** starts the run again
from the beginning.

- Use **Kernel preset** to compare **Classic waves**, **Sparse spirals** and
  **Storm**. They start with about 22%, 12% and 36% of the cells on. By two
  hundred steps each has only two or three cells in every hundred on. The
  difference that lasts is the colour: the last two draw dying cells almost
  white.
- Set **Birth count** to 1. The grid stays crowded, with nearly a fifth of its
  cells on and about as many dying. Then set it to 3, and the whole grid goes
  dark within about ten steps.
- Lower **Seed density** to 0.01. The first steps nearly empty the grid, but the
  few shapes that survive set off others. Within a hundred steps the grid is at
  least as busy as the usual run is by then.
- Set **Dying value** to 0.1. The orange tails turn almost black, while the
  white cells do exactly what they did before. Then try 0 and 1 to see the rule
  break.
- Set **Grid quality** to Performance, which makes the cells larger in all but a
  very small window. Then lower **Simulation speed** to 0.1, which gives one
  step about every ten frames. That is slow enough to follow a single glider,
  white in front and orange behind.

## Further reading

- Rucker, R. and Walker, J., *CelLab* manual, rules chapter: documents the Brain
  rule and credits Brian Silverman.
  [Read the chapter](https://www.fourmilab.ch/cellab/manual/rules.html)
- "Brian's Brain" (Wikipedia): the rule, its attribution and its relation to
  Seeds. [Read the article](https://en.wikipedia.org/wiki/Brian%27s_Brain)
- Toffoli, T. and Margolus, N., *Cellular Automata Machines* (MIT Press, 1987):
  includes the same rule, according to the CelLab manual.
  [Find the book](https://doi.org/10.7551/mitpress/1763.001.0001)
- Greenberg, J. M. and Hastings, S. P. (1978), on discrete models of excitable
  media. [Read the paper](https://doi.org/10.1137/0134040)
