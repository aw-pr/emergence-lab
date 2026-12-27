---
title: Elementary Cellular Automata
family: Cellular Automata
slug: elementary-cellular-automata
subtitle: A one-dimensional Wolfram rule grows row by row into complexity.
---

# Elementary Cellular Automata

## What it is

The page opens with a single white cell in the middle of a dark row. A new row
is worked out from it, then another from that one, and a ragged triangle rises
from the bottom of the screen, tip first.

The automaton itself is only one row of cells, each of them on or off. The
picture is its history. The newest row is at the bottom and the older rows move
up to make room. When the screen is full, the oldest row drops off the top each
time a new one arrives. If the browser has no WebGL 2, which lets a page draw
with the graphics card, the same picture appears upside down.

## The rule

A cell looks at three cells in the current row: its left neighbour, itself and
its right neighbour. Each is on or off, so there are eight possible groups of
three. A rule says, for each of the eight, whether the cell will be on or off in
the next row.

Eight answers of on or off can be combined in 256 ways, and the rule number,
from 0 to 255, says which combination is in use. Written in binary, the number
is the list of answers. The page opens with rule 30. It turns a cell on when
exactly one of the three cells is on, or when the cell and its right neighbour
are on and its left neighbour is off.

The row has no ends. Its left side joins its right, so it is really a ring. With
rule 30, the pattern that starts from one cell widens by one cell on each side
with every row. On a wide screen it takes a while, but in the end the pattern
meets itself round the back. From then on it is no longer the pattern that an
endless row would give.

## Why it's interesting

Only 88 of the 256 rules are truly different once mirror images and swapped
colours are set aside. That is a small enough collection to study whole, and
Stephen Wolfram published an early systematic study of these rules in 1983.

They behave in very different ways. Rule 90 started from one cell draws a
Sierpiński triangle, in which each triangle is made of smaller copies of itself.
Rule 30 started from the same cell ends up with about half of its cells on.
Small changes spread in it too. When we changed one cell in a random row of
1,440, more than 600 cells were different a thousand rows later. Mathematica
used rule 30 to produce random integers in versions before 6.0.

Rule 110 is different again. In 2004 Matthew Cook published a proof that it is
universal, as Wolfram had conjectured in 1985. That means it can be set up to
carry out any calculation that a computer can.

None of this involves chance. The same first row always gives the same picture.
A row with a fixed number of cells has a fixed number of possible states, so it
must repeat in the end. That can take a very long time: with rule 30 on a ring
of only 31 cells, we saw no repeat in 200,000 rows.

## Parameters to try

Moving **Rule**, **Seed mode** or **Steps per frame** starts the picture again.

- Use **Kernel preset** to compare **Rule 30 chaos**, **Rule 90 triangles** and
  **Rule 110 complexity**. All three start from one cell. The first two spread
  to both sides, while rule 110 grows only to the left.
- Choose **Rule 184 traffic**. Read each white cell as a car that moves one
  place to the right when the place ahead is empty. The row starts at random
  with about a fifth of its cells on. The queues clear within ten rows, and
  after that the cars all move together and draw slanting lines.
- Choose **Rule 90 triangles**, then set **Seed mode** to 1 for a random first
  row. The large triangles disappear, and over the first hundred rows about half
  the cells are on. What happens later depends on the width of the grid. At many
  widths the pattern carries on in the same way. On a grid exactly 1,024 cells
  across, every cell goes out at row 512, and the screen is left dark once the
  older rows have scrolled away. Mode 0 is the single cell, and mode 2 is a
  repeating stripe pattern.
- Leave **Seed mode** at 1 and move **Rule** to 0, 4 and 250. Rule 0 goes dark
  after the first row. Rule 4 settles at once into fixed vertical lines. Rule
  250 turns almost every cell on within twenty rows.
- Lower **Simulation speed** to 0.1 to add one row about every ten frames. This
  does not restart the picture. **Steps per frame** is a separate setting that
  multiplies the speed. At 32, with the opening **Simulation speed**, 48 rows
  arrive in an average frame.

## Further reading

- Wolfram, S., "Statistical mechanics of cellular automata" (Reviews of Modern
  Physics, 1983): an early systematic study of these rules.
  [Read the paper](https://doi.org/10.1103/RevModPhys.55.601)
- Wolfram, S., "Universality and complexity in cellular automata" (Physica D,
  1984): on classes of behaviour.
  [Read the paper](https://doi.org/10.1016/0167-2789%2884%2990245-8)
- Cook, M., "Universality in Elementary Cellular Automata" (Complex Systems,
  2004): the proof for rule 110.
  [Read the paper](https://doi.org/10.25088/complexsystems.15.1.1)
- Wolfram, S., *A New Kind of Science* (2002), page 317: says that Mathematica's
  integer generator used rule 30.
  [Read the page](https://www.wolframscience.com/nks/p317/)
