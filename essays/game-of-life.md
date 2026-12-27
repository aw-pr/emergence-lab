---
title: Game of Life
family: Cellular Automata
slug: game-of-life
subtitle: Birth and survival rules on a grid breed gliders and still lifes.
---

# Game of Life

## What it is

The page opens on a field of pale specks against near-black. Each speck is one
cell of a square grid, and every cell is either alive or dead. A little over a
quarter of them start alive, scattered with no visible pattern. The whole grid
is then updated in steps called generations.

The crowd thins quickly. Within a hundred generations only about a tenth of the
cells are alive.

The scatter looks random, but it is worked out from each cell's position. On a
grid of the same size, **Reset** plays the same run again.

## The rule

Every cell has eight neighbours, counting the diagonals. A dead cell with
exactly three live neighbours is born. A live cell with two or three live
neighbours survives. Any other live cell dies, from loneliness or overcrowding.
All the cells change at the same moment.

The grid has no edge. Its left side joins its right and its top joins its
bottom, so a shape that leaves on one side comes back on the other.

This page also adds something that is not in Conway's rule. As the run goes on,
**Spark rate** drops small random clusters of live cells onto the grid. It opens
at 0.1, which gives about one cluster in each generation for every 60,000 cells.
Without the sparks, the grid slowly runs down until almost nothing on it is
changing. With them it stays busy.

**Age shading** is on when the page opens. A cell brightens slightly over its
first 80 generations, and one that has just died leaves a faint trail. This
changes only the picture. Births and deaths are the same with it off.

## Why it's interesting

The rule says nothing about movement, yet some shapes move. The glider is made
of five live cells. After four generations the same shape has appeared one cell
across and one cell down, and it carries on in that direction. No cell has gone
anywhere. Cells have only switched on and off, and the thing that travels is the
pattern. Richard Guy found the glider in 1969, while the group was following
another pattern called the R-pentomino.

John Conway chose the rules after long experiment, so that the behaviour would
be hard to predict. He wanted no simple proof that a pattern could grow without
limit, although some patterns should seem to. He also wanted simple starts that
would keep changing for a long time.

Martin Gardner introduced Life to the public in Scientific American in October
1970. Conway offered $50 for a proof or disproof, by the end of that year, that
no pattern grows without limit. Bill Gosper's team at MIT won it in November
with the glider gun, a pattern that sends out one glider after another.

Life can also emulate a universal computer: a machine that can carry out any
calculation that any computer can. It follows that no general method can decide
whether a given pattern will ever appear.

Growth without limit needs a grid without limits. The grid on this page has a
fixed number of cells, so here growth always runs out of room.

## Parameters to try

Moving a rule or seeding slider starts the run again from the beginning.

- Set **Spark rate** to 0 to see Conway's rule alone. Activity dies away over
  several thousand generations, and most of what remains either sits still or
  flips between two forms. Choosing any **Kernel preset** puts the sparks back
  to 0.1.
- Choose **Maze-like** from **Kernel preset**. Live cells now survive with
  anything from one to five live neighbours. Corridors spread until more than
  half the cells are alive, and then almost nothing changes.
- Raise **Birth max** to 4, so that a dead cell can be born with three or four
  live neighbours. The grid no longer calms down. About a third of the cells are
  alive at any time, and they keep changing.
- Set **Seed density** and **Spark rate** to 0 for an empty grid. Press
  **Pause**, drag across the grid to draw a thick line, then press **Play**. The
  middle of the line is overcrowded and dies in the next generation. Anything
  that lives on comes from its rim.
- Set **Grid quality** to Performance, which makes the cells larger in all but a
  very small window. Then lower **Simulation speed** to 0.1, which gives one
  generation about every ten frames. With Inferno chosen from **Palette**, new
  cells are red, old ones are pale yellow and the trails are purple.

## Further reading

- Gardner, M., "Mathematical Games: The fantastic combinations of John Conway's
  new solitaire game 'life'" (Scientific American, October 1970): the column
  that introduced Life to the public.
  [Read the column](https://doi.org/10.1038/scientificamerican1070-120)
- Berlekamp, E., Conway, J. and Guy, R., *Winning Ways for Your Mathematical
  Plays*, volume 4 (A K Peters, 2004 edition).
  [Find the book](https://doi.org/10.1201/9780429487309)
- Rendell, P., "Turing Universality of the Game of Life" (in Collision-Based
  Computing, Springer, 2002): on building a universal computer in Life.
  [Read the chapter](https://doi.org/10.1007/978-1-4471-0129-1_18)
