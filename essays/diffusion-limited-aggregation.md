---
title: Diffusion-Limited Aggregation
family: Aggregation & Growth
slug: diffusion-limited-aggregation
subtitle: Random walkers freeze on contact into branching dendrites.
---

# Diffusion-Limited Aggregation

## What it is

The page opens with four cells stuck together at the centre, no more than a
speck. Wandering particles, called walkers, arrive one after another and stick
to them, and a branching cluster grows outward. In tests, counting sixty
frames a second, it finished in about a second on a phone-sized grid and in up
to about seven on common desktop sizes. The page holds the finished cluster
for a second and a half, clears it and grows another. Each run uses fresh
random numbers, so the shapes differ.

Colour shows age. The newest cells are nearly white and older ones sink
through turquoise to dark blue. The very first are as dark as the background,
which is why the middle looks hollow. It is not.

The name describes the process. Diffusion is wandering at random, and
aggregation is sticking together.

## The rule

A walker starts at a random point on a ring just outside the cluster. It moves
one cell at a time: up, down, left or right. When it stands beside a stuck
cell it may stick too, with a chance set by **Stickiness**. The page opens at
0.45, so a little under half of these chances succeed. A walker that fails
moves on, and tries again whenever it is beside the cluster. It is dropped
after 256 steps, or sooner if it strays too far out. Only when one walker has
stuck or gone does the next set off. Nothing that has stuck moves again.

The cluster stops growing when its longest arm is about nine tenths of the way
from the centre to the nearest edge.

Three things here differ from the simplest version of the model. First, the
walk is not purely random: about 15 steps in 100 are nudged towards the
centre. Second, nothing blocks a walker that has touched the cluster without
sticking, and it can walk straight over the branches. Third, the ring is
always wider than the longest arm. In a large window, walkers released where
the cluster is short often run out of steps before they reach it. The longest
arms catch more and grow faster, so the finished cluster is often lopsided.

## Why it's interesting

Nobody tells the cluster to branch. A tip sticks out into the space the
walkers cross, so it tends to be hit first. A walker heading for a gap between
two branches will probably touch one of them before it gets far inside. Tips
grow and gaps starve, an effect called screening. In tests, almost none of the
last tenth of the cells to stick landed in the inner half of the cluster,
though more than half of that area was still empty.

Witten and Sander introduced the model in 1981 and found a power law in how
the density at one point of a cluster relates to the density at another. One
way to describe such a shape is its fractal dimension, which says how quickly
it gains cells as it widens. A line scores 1 and a filled disc scores 2.
Simulations that are not tied to a grid give about 1.71. Do not read that
figure into this page, with its square grid, its nudge and its partial
sticking.

Similar shapes have been measured in the laboratory. Zinc deposited by an
electric current gave 1.66, give or take 0.03. Colonies of the bacterium
Bacillus subtilis gave about 1.72. Their inner branches stopped growing
although there was open space around them, which the authors read as screening
by the outer ones. The pattern also turns up in mineral deposits, and where
one fluid is pushed into another between two plates. Lightning is a different
case. It belongs to a related model of electrical breakdown, published by
Niemeyer, Pietronero and Wiesmann in 1984.

## Parameters to try

Each suggestion starts from the opening settings. To get back to them, choose
Kernel default under **Kernel preset**. Moving any control named here starts
the cluster again.

- Compare **Branching** with **Dense coral**. In the first, every walker
  sticks at its first touch. In the second only about 15 touches in 100 hold,
  so walkers work their way further in. The branches come out thicker, and in
  tests the cluster typically held more than twice as many cells.
- Set **Stickiness** to 0. No touch ever holds, so nothing grows.
- Raise **Max walk steps** to 2,000. Nearly every walker now arrives, and on a
  large window the cluster comes out much fuller and more even. Then drop it
  to 40. Almost every walker gives up, and what grows is a thin, straggling
  arm or two.
- Raise **Walkers per step** to 256. The shape on screen starts again from the
  same random numbers and grows in the same order, only faster. The end can
  differ slightly, because the page checks whether to stop only between
  batches of walkers. In tests the two finished clusters differed by less than
  half of one per cent of their cells. **Reset** draws new numbers.
- Switch off **Colour by accretion age**. Every stuck cell turns the same
  near-white, and the branches in the middle come into view.

## Further reading

- Witten and Sander on the model and its power law (Physical Review Letters,
  1981). [Diffusion-Limited Aggregation, a Kinetic Critical
  Phenomenon](https://doi.org/10.1103/PhysRevLett.47.1400)
- Matsushita and others on zinc (Physical Review Letters, 1984). [Fractal
  Structures of Zinc Metal Leaves Grown by
  Electrodeposition](https://doi.org/10.1103/PhysRevLett.53.286)
- Fujikawa and Matsushita on bacterial colonies (Journal of the Physical
  Society of Japan, 1989). [Fractal Growth of Bacillus subtilis on Agar
  Plates](https://doi.org/10.1143/JPSJ.58.3875)
- Niemeyer, Pietronero and Wiesmann on electrical discharges (Physical Review
  Letters, 1984). [Their paper on dielectric
  breakdown](https://doi.org/10.1103/PhysRevLett.52.1033)
