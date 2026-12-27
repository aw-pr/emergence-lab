---
title: Cyclic Cellular Automaton
family: Cellular Automata
slug: cyclic-ca
subtitle: Rock-paper-scissors states chase each other into spiral waves.
---

# Cyclic Cellular Automaton

## What it is

The page opens on coloured static. Every cell of a square grid has been given
one of 23 states at random, and each state is drawn as a step on a loop of
colour: pale, blue, near black, dusky red and back to pale.

The static flickers for a moment and then almost stops. Patches of flat colour
appear and spread through it, and square spirals start to turn among them.
Usually within about eight seconds the spirals have taken the whole picture.
From then on every cell changes at every step. Times in this essay assume a
screen drawing 60 frames a second.

## The rule

The states form a ring. State 0 is followed by state 1, state 1 by state 2,
and so on up to state 22, which is followed by state 0 again. At each step a
cell looks at its eight neighbours, diagonals included. If at least one of
them holds the state that comes next after its own, the cell moves on to that
state. Otherwise it stays as it is. All the cells decide at the same moment.

It is rock-paper-scissors with 23 hands, where each hand is beaten by exactly
one other. The number of neighbours needed is called the threshold, and it
opens at 1.

The grid wraps round, so a wave that leaves one side comes back on the
opposite one. Chance is used only for the starting pattern. **Reset** deals a
new one.

## Why it's interesting

David Griffeath introduced this automaton. A 1991 paper by Fisch, Gravner and
Griffeath describes its phases, which come in this order: debris, droplets,
defects and demons. You can watch for them here.

On the very first step about three cells in ten move on, because a random
neighbour happens to hold the right state. Twenty steps later only about one
in forty is changing. The rest are stuck beside neighbours that cannot move
them. That is the debris. The droplets are the patches that keep going and
grow into it.

A defect is a loop of cells that holds every state in turn. Take the tightest
such loop, with one cell for each state. Every cell on it has its next state
right beside it, so the whole loop moves on together, and at the next step the
same is true again. It can never run down.

A demon is the efficient spiral centre that such a loop can drive. Demons take
over from the less efficient spirals. At the end every cell in the grid is
moving on at every step, so the picture repeats exactly every 23 steps, for as
long as you leave it running. Many of the bands around a demon are 23 cells
across, one cell for each state.

Nothing in the rule mentions a spiral, and no cell can see further than its
neighbours. The authors wrote of their "great surprise" that a random start
settles into large spirals.

## Parameters to try

Changing any rule setting, or choosing a preset, starts a new run.

- Choose **Demons**, which lowers **States** to 14. The spirals are smaller
  and more crowded, and they fill the grid in about a second and a half. Then
  take **States** down to 8: the grid fills in under half a second with a fine
  tangle.
- Go back to **Square scrolls**, which has the opening settings, and raise
  **Threshold** to 2. The picture freezes in under half a second and stays as
  static, because no cell is left with two neighbours in the state it needs.
- Choose **Turbulence**, which pairs a **Threshold** of 2 with only 8 states.
  Now there are enough matches to keep going. Broad flat patches form, with
  movement along their edges. After five seconds about one cell in ten is
  changing at each step. On a small grid it can later stop altogether.
- Choose **Crystal lattice**. It has 12 states and sets **Neighbourhood** to
  the four nearest cells, without the diagonals. A wave now needs two steps to
  reach a diagonal neighbour, so the spirals come out as diamonds.
- Lower **Simulation speed** to 0.25. The grid takes one step every four
  frames, which is slow enough to follow a single spiral centre. This one does
  not restart the run.

## Further reading

- R. Fisch, J. Gravner and D. Griffeath, "Cyclic Cellular Automata in Two
  Dimensions" (1991), describes the phases.
  https://doi.org/10.1007/978-1-4612-0451-0_8
- R. Fisch, "Cyclic cellular automata and related processes" (Physica D,
  1990). https://doi.org/10.1016/0167-2789%2890%2990170-T
- R. Fisch, J. Gravner and D. Griffeath, "Threshold-range scaling of excitable
  cellular automata" (Statistics and Computing, 1991), looks at how the
  threshold and the reach of the neighbourhood change the behaviour.
  https://doi.org/10.1007/BF01890834
