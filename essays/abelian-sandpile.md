---
title: Abelian Sandpile
family: Self-Organised Criticality
slug: abelian-sandpile
subtitle: Toppling grains relax a critical pile into fractal terraces.
---

# Abelian Sandpile

## What it is

The page opens with every grain of sand stacked on one cell, in the middle of
a grid. The stack is far too tall to stand. It collapses, and a patterned disc
spreads out from the middle until it fills about 85 per cent of the shorter
side of the picture. Then it stops. No more grains arrive unless you add them,
so what you watch is a heap relaxing into a shape it can hold. The heap is
sized to the grid, so a finer grid starts with more grains and takes longer to
settle.

Colour shows how many grains a cell holds: blue for none, light blue for one,
yellow for two and maroon for three. The plain blue around the disc is bare
ground. While the heap is still falling many cells hold more than three, and
they take the colour of the remainder after dividing by four.

## The rule

A cell with four or more grains is unstable, so it topples. It gives one grain
to each of the four cells beside it, and has four fewer itself. A neighbour
that now holds four or more topples in turn. One topple can start a chain,
called an avalanche, which ends when every cell is back to three or fewer.

The page takes two short cuts. A tall cell topples many times at once, handing
each neighbour a quarter of its grains, rounded down. Where the graphics card
can do the work, it topples every unstable cell at the same moment. Otherwise
the processor takes them one at a time from a queue. Neither short cut changes
the settled pattern, because under the standard rule the order of toppling
makes no difference. Nor does the order in which a given set of grains is
added. That is why the model is called abelian, a mathematician's word for
steps that can be done in any order. Where the grains are added does matter.

The grid has open edges: a grain pushed over the side is gone. The opening
heap is sized to settle before it gets that far.

**Topple threshold** goes beyond the standard rule. Above four, a toppling
cell still gives equal shares to its four neighbours and keeps what is left
over. Below four, a cell waits until it has a whole grain for each neighbour,
so at three it topples only once it holds six. Away from four, order can
matter. At five, 20 grains dropped together on one cell of an empty grid leave
a different pattern from 20 dropped five at a time.

## Why it's interesting

In 1987 Bak, Tang and Wiesenfeld wrote about systems that evolve to a critical
state on their own, which they called self-organised criticality. For a
sandpile, critical means that the next grain may do nothing, or may set the
whole pile moving. Dhar gave an exact account of that state in 1990.

You can see the range here. In one test a stack of 100,000 grains was left to
settle, then 3,600 more were added at the centre, one by one. About three in
four toppled nothing. Most of the others moved fewer than ten cells, yet more
than a dozen toppled over half as many cells as the disc contains. Sandpile
avalanches spread over a very wide range of sizes, with no typical one.

Real sand is less obliging. Experiments by Jaeger, Liu and Nagel in 1989 found
no power-law avalanches, a power law being the pattern in which larger events
grow rarer in a steady proportion. In 2003 Beggs and Plenz did find power-law
"neuronal avalanches" in slices of rat cortex.

The settled pattern is a subject of its own. It is a fractal, a shape with
detail at many scales, and mathematicians have studied how a single large
stack comes to leave it.

## Parameters to try

Each suggestion starts from the opening settings. To get back to them, choose
Kernel default under **Kernel preset**.

- Let the disc settle, then press on it to pour on more grains. In tests one
  press changed the colours of cells all the way across the disc, while a
  press on bare ground barely spread beyond the spot. **Reset** brings back
  the opening heap.
- Choose **Classic critical** and wait for its disc to settle. It adds one
  grain to the centre on every step, so you can watch for the rare grain that
  recolours thousands of cells.
- Raise **Topple threshold** to eight. The same number of grains now packs
  into a smaller disc, about 60 per cent of the shorter side.
- Switch off **Fit pile to screen**, set **Initial pile** to zero and **Grains
  per step** to 100. The disc now grows from nothing, and widens more and more
  slowly.
- Drag **Topples per step** down to its lowest value to slow the collapse. The
  graphics card then topples each unstable cell once a step. The processor
  topples just one cell a step, which is slower still.

## Further reading

- Bak, Tang and Wiesenfeld on systems that evolve to a critical state
  (Physical Review Letters, 1987). [Self-organized criticality: An explanation
  of the 1/f noise](https://doi.org/10.1103/PhysRevLett.59.381)
- Dhar's exact account of the critical state (Physical Review Letters, 1990).
  [Self-organized critical state of sandpile automaton
  models](https://doi.org/10.1103/PhysRevLett.64.1613)
- Levine, Pegden and Smart on the fractal pattern a large single stack leaves
  (Geometric and Functional Analysis, 2016). [Apollonian structure in the
  Abelian sandpile](https://arxiv.org/abs/1208.4839)
