---
title: "2D Ising Model"
slug: "ising-model"
family: "Statistical Physics"
---

## What it is

The page is a grid of tiny magnets, called spins. Each one points either up, drawn in yellow, or down, drawn in dark blue. They start at random, so the first picture is speckle. Within a second neighbours begin to agree, and the speckle gathers into ragged patches. In tests the patches were still growing after half a minute, though more and more slowly, with stray flecks of the other colour inside them.

This is a simple model of a magnet. Each spin prefers to match the four spins beside it, and heat keeps knocking some of them out of line. No spin sees further than those four neighbours, yet patches many cells wide form.

## The rule

The page picks a cell at random and works out what flipping it would cost in energy. With no outside field, a spin that disagrees with most of its neighbours saves energy by flipping. A spin that agrees with most of them has to pay. If the flip costs nothing or saves energy, it happens. If it costs energy it may still happen, by chance, and the chance shrinks as the cost rises or the temperature falls.

At the opening settings, the rule gives a spin that matches all four neighbours a chance of about 3 in 100 of flipping when it is picked. If it matches three of the four, the chance is about 17 in 100. This way of accepting or refusing a move comes from a 1953 paper by Metropolis and others, who used it to study rigid discs.

Each frame makes about a third as many attempts as there are cells. The picks are independent, so some cells may be tried twice in a frame and others not at all. The grid wraps round, so a cell on the left edge is a neighbour of one on the right.

## Why it is interesting

The model has a phase transition, a sudden change in how the whole system behaves as one quantity crosses a particular value. On an endless square grid with no outside field, spins can hold a shared direction below a critical temperature of about 2.269. Above it, heat wins and neither direction keeps a lead. The exact figure is 2 divided by the natural logarithm of 1 plus the square root of 2, when coupling is 1, as it is here. The page opens at that figure, rounded.

What you see is a grid on its way to balance, which is why the opening picture keeps changing. The page also has a quirk. On a large window its random numbers are not quite random enough, and the grid behaves as if it were cooler than the setting says. In one test on a desktop-sized grid at 2.6, a board that started all up was still about 85 per cent up after ten seconds. With a different source of random numbers it was half and half.

Wilhelm Lenz proposed the model in 1920. Ernst Ising solved it in 1924 for spins in a single line, where there is no transition. Rudolf Peierls showed in 1936 that there is one in two dimensions or more, and in 1944 Lars Onsager solved the flat grid exactly for the case with no field. Ising learned only in 1949 how important the model had become.

## Parameters to try

Each suggestion starts from the opening settings. To get back to them, choose Kernel default under **Kernel preset**. Moving any control named here starts the run again.

- Set **Initial state** to up, then compare a **Temperature** of 2 with one of 3.5. At 2 the board stays almost all yellow. At 3.5 the lead is gone within about ten seconds.
- Compare **Cold quench** with **Hot noise**. Both start from random spins. The cold one gathers into clean patches, which grow. The hot one stays as speckle, though neighbours still match somewhat more often than chance would give.
- Choose **Positive field**, which adds a slight push towards up. Yellow gains ground steadily and in tests held over 80 per cent of the board after ten seconds. Then set **External field** to -0.02, and dark blue gains instead.
- Raise **Coupling** to 2. With no field, only the ratio of coupling to temperature counts, so this is the same as halving the temperature. The patches come out cleaner.
- Press or drag to turn a patch of spins up. Under **Hot noise** it dissolves in less than a second. With **Initial state** set to down and **Temperature** at 1.5 it lasts far longer, shrinking until only stray flecks are left. A wide patch can take a minute or more.

## Further reading

- Ising's published account of his thesis (Zeitschrift für Physik, 1925). [Beitrag zur Theorie des Ferromagnetismus](https://doi.org/10.1007/BF02980577)
- Onsager's exact solution without a field (Physical Review, 1944). [Crystal Statistics. I. A Two-Dimensional Model with an Order-Disorder Transition](https://doi.org/10.1103/PhysRev.65.117)
- Metropolis and others on the acceptance rule (Journal of Chemical Physics, 1953). [Equation of State Calculations by Fast Computing Machines](https://doi.org/10.1063/1.1699114)
