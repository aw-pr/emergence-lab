---
title: Lenia
family: Cellular Automata
slug: lenia
subtitle: A continuous Game of Life where soft blobs condense and glide.
---

# Lenia

## What it is

The page opens on a crowd of soft, overlapping blobs that cover most of the
field. Much of it dies away within half a second. The patches that survive break
up into small bright outlines, and these spread until, about four seconds in,
they fill the whole field. They end up as short dashes and rings lying side by
side, a little like the ridges of a fingerprint.

Lenia is a relative of Conway's Game of Life. In Life a cell is either alive or
dead, and it counts its eight neighbours. In Lenia a cell holds an amount of
mass, any value from 0 to 1, and it senses a wider ring of cells around it. Dark
purple marks an empty cell and yellow a full one, with blue and green between.

The times here assume sixty steps a second, one for each refresh of the screen.
A slower machine runs the same steps over a longer time.

## The rule

Each step has two parts. First, every cell takes a weighted average of the mass
around it, out to the **Kernel radius**, which is eight cells when the page
opens. The weights form a ring: they are greatest halfway out and small both at
the centre and at the rim.

Second, the cell compares that average with a preferred value, the **Growth
centre (μ)**. If the two are close, the cell gains mass. If the surroundings are
too sparse or too crowded, it loses mass. The **Growth width (σ)** sets how
close is close enough. At the opening values of 0.15 and 0.017, an average
between about 0.13 and 0.17 makes a cell grow. The change is scaled by the
**Time step**, added to the cell, and held between 0 and 1. The edges of the
field wrap round.

One choice here changes what you see. The growth centre does not stay put.
**Growth drift (μ swing)** moves it up and down by 0.015, once every 750 steps,
which is twelve and a half seconds. When it is high, neighbouring dashes join
into longer strands. When it is low, the strands break up again. The bodies
change shape more than they travel: after a full cycle, the layout is still
largely the one that was there before.

You can add mass by dragging across the picture. It does not last. The new mass
makes the spot too crowded, and within about half a second it is back to roughly
the mass it had.

## Why it's interesting

Bert Wang-Chak Chan introduced Lenia in 2019. The name comes from the Latin
*lenis*, meaning smooth. His paper reports more than 400 species, sorted into 18
families, and many of them were found by interactive evolutionary search. The
catalogue varies the shape of the ring as well as the growth centre and width.
This page keeps one shape of ring throughout.

One species, a glider called *Orbium*, is listed with a growth centre of 0.15
and a growth width of 0.016. That is very near the opening settings here. Even
so, this page starts from a crowd of random blobs and not from a single
creature, and what forms is a packed field. The same numbers can lead to
different things from different starts.

Lenia was not the first smooth version of Life. Stephan Rafler described
SmoothLife in 2011. In 2020 Chan extended Lenia to higher dimensions and to
several kernels and channels, and reported patterns there that replicate
themselves. A kernel is the pattern of weights a cell uses to sense its
surroundings, and a channel is a separate layer of mass. This page uses one of
each.

## Parameters to try

A change to any of these starts a new field.

- Lower **Growth centre (μ)** to 0.12 and the field fills with small, separate
  rings and spots. Raise it to 0.2 and everything dies within five seconds.
- Lower **Growth width (σ)** to 0.012. The rule becomes so strict that the field
  empties within five seconds. Raise it to 0.04 and you get neat, separate rings
  that flicker much less.
- Choose **Still spots** under **Kernel preset**. It is the opening setup with
  **Growth drift (μ swing)** at 0. The number of bodies settles and stays about
  the same, though they still shimmer.
- Raise **Kernel radius** to 12 for fewer, larger bodies. Each cell then has
  more than twice as many others to sense, so the page may run slower.

## Further reading

- B. W.-C. Chan, [Lenia: Biology of Artificial
  Life](https://arxiv.org/abs/1812.05433) (Complex Systems, 2019): the system
  and its catalogue of species.
- B. W.-C. Chan, [Lenia and Expanded Universe](https://arxiv.org/abs/2005.03742)
  (ALIFE, 2020): more dimensions, kernels and channels.
- S. Rafler, [Generalization of Conway's "Game of Life" to a continuous domain -
  SmoothLife](https://arxiv.org/abs/1111.1567) (arXiv, 2011): an earlier
  continuous version of Life.
- [Chan's Lenia project page](https://chakazul.github.io/lenia.html): links to
  demonstrations and code.
