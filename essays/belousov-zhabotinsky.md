---
title: Belousov–Zhabotinsky
family: Reaction–Diffusion
slug: belousov-zhabotinsky
subtitle: An excitable chemical medium rolls out spirals and target waves.
---

# Belousov–Zhabotinsky

## What it is

The page opens on a large spiral with three arms, in soft gold and pale teal.
The model did not make it. The starting picture is drawn from a formula, and
it is the same every time for a grid of the same size.

As soon as the chemistry runs, the arms start to break up. In under twenty
seconds almost nothing of the spiral is left. What replaces it is a restless
marbling of gold, teal and near white, which was still churning at the end of
three-minute tests. Times in this essay assume 60 frames a second, so a slower
machine takes longer.

The page is named after a real chemical reaction that swings back and forth
between colours. The model is not a recipe for it. It has three imaginary
chemicals, which this essay calls A, B and C. The page labels them activator,
inhibitor and catalyst.

## The rule

Every cell of the grid holds an amount of each chemical, between 0 and 1.
Where A and B meet, some A is turned into B. Where B and C meet, some B is
turned into C. Where C and A meet, some C is turned back into A. Each chemical
grows by using up the one before it, as in a game of rock-paper-scissors.

Two slower processes run underneath. Feed tops up A, and works faster the less
A there is. Damping removes B, and pulls C gently towards a level of 0.35.

Last comes diffusion, which is spreading. Each chemical leaks into the four
nearest cells, A fastest and C slowest. The edges are joined, so what leaves
one side enters the opposite one.

The subtitle calls this an excitable medium. Strictly, that means something
that rests until it is disturbed, fires, and then needs time to recover before
it can fire again. This model has no recovery timer, and at the opening
settings it does not rest. Even a field with the same mixture in every cell,
if it starts off balance, goes on cycling by itself.

## Why it's interesting

Boris Belousov found the reaction in about 1951 while looking for an inorganic
counterpart of the Krebs cycle. His cerium version swings between colourless
and yellow. The report was rejected twice, and a short account appeared in
1959 in a collection of radiation medicine papers. Anatol Zhabotinsky took the
reaction up in the early 1960s and replaced the citric acid with malonic acid.
Belousov died in 1970 and was awarded the Lenin Prize in 1980.

In a thin unstirred layer the reaction makes patterns in space as well. Rings
spread from pacemaker points, and spirals usually form where a wave front is
broken. Similar shapes turn up elsewhere: in 1992 Davidenko and colleagues
recorded spiral waves in isolated heart muscle.

This page shows a crowded relative of that picture. Its waves are too short
and too tangled for tidy rings. Scattered through them are small points around
which the mixture runs through A, B and C in turn. Tests found roughly fifty
to seventy of these in every 10,000 cells once the opening spiral had gone.
Meanwhile a typical cell runs through its cycle about every 44 steps, which is
less than a second.

## Parameters to try

Changing any of the chemistry settings redraws the opening spiral and starts
again. Each suggestion begins from the opening settings, which **Spiral
waves** brings back.

- Raise **Damping** to 0.06. The movement drains away, and in under a minute
  the whole field is one flat teal.
- Raise **Feed** to 0.08, its highest. The marbling becomes finer, and each
  cell cycles about every 30 steps instead of 44. Then lower **Feed** to 0:
  the pattern fades to an even colour in about a minute.
- Set **Diffusion activator**, **Diffusion inhibitor** and **Diffusion
  catalyst** to their highest values. The patches become more than half as
  wide again, while the pace of the cycle stays the same.
- Choose **Soft rings**. Despite the name, the result is still marbling. It has
  less feed and more damping than the opening settings, and the patches are
  larger, the contrast is lower and the cycle is slower.
- Press **Pause**, then press or drag on the picture to add A, with a little
  C. Then press **Play**. No ring runs out across the grid. Several seconds
  later the effect of the press has crept only a few cells beyond where you
  made it.

## Further reading

- A. N. Zaikin and A. M. Zhabotinsky, "Concentration wave propagation in
  two-dimensional liquid-phase self-oscillating system" (Nature, 1970), on
  waves spreading from pacemaker points. https://doi.org/10.1038/225535b0
- A. T. Winfree, "Spiral Waves of Chemical Activity" (Science, 1972), an early
  report of the spirals. https://doi.org/10.1126/science.175.4022.634
- A. M. Zhabotinsky, "Belousov-Zhabotinsky reaction" (Scholarpedia, 2007), a
  first-hand account of the history and mechanism.
  https://doi.org/10.4249/scholarpedia.1435
- I. R. Epstein and J. A. Pojman, *An Introduction to Nonlinear Chemical
  Dynamics* (Oxford University Press, 1998).
  https://doi.org/10.1093/oso/9780195096705.001.0001
