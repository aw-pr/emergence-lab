---
title: Boids
family: Swarm & Flocking
slug: boids
subtitle: Three steering urges turn scattered agents into a flock.
---

# Boids

## What it is

The page opens on five round flocks gathered near the middle of the screen. Each
dot is a boid, a simulated bird. The boids in a flock already share a rough
heading, aimed a little to one side of the centre.

They start packed closer than their rule likes, so the flocks swell and run into
one another within a couple of seconds. In tests at common desktop window sizes
the crowd took about ten to twenty seconds to fill the page. By then it has
sorted itself into broad patches in which neighbours fly much the same way.

Colour shows heading: pale lilac for boids flying right, dark purple for left,
with blue and rose in between. Boids flying against the average heading of the
whole crowd are dimmer. Nobody leads, and no boid is told where the patches
should be.

A desktop opens with 28,000 boids and a phone with 5,000. A tablet opens with
21,000, or 7,000 if its graphics card cannot do the work.

## The rule

At each step a boid looks at the others within **Visual radius**. That is 14
cells when the page opens, a cell being one square of the grid the page works
on. It then changes its velocity in three ways.

Alignment turns it part of the way towards the average velocity of those
neighbours. Cohesion nudges it towards their average position. Separation pushes
it away from every neighbour nearer than **Separation radius**, and the closer
the neighbour, the harder the push. A small random nudge is added, and speed is
capped at **Max speed**. The edges wrap round, so a boid leaving on the right
comes back on the left.

Some choices here differ from what you might expect. In Reynolds's original, a
boid's neighbourhood is set by a distance and an angle from its direction of
flight. Here only distance counts, so a boid also notices those behind it. In a
dense crowd it does not weigh up every neighbour either. It samples about 72 of
the boids in the area around it, picked afresh at each step, and uses the ones
that fall within range.

The opening settings also favour space over closeness. Separation radius is 27,
well beyond the 14 cells a boid can see, so every neighbour it notices pushes it
away. For a boid with a single neighbour that push is at least eighteen times as
strong as the pull of cohesion. That is why the first flocks spread out.

## Why it's interesting

Craig Reynolds made the model in 1986 and published it at SIGGRAPH in 1987. Each
of his simulated birds steers from what it perceives nearby. Modified versions
of the software were used for the bat swarms and penguin flocks in *Batman
Returns* (1992). Reynolds received an Academy Scientific and Technical Award in
1998.

Avoiding obstacles and seeking goals were extra behaviours, not products of the
three rules. This page has the first of them. On a desktop you can click to drop
a boulder or drag to lay a wall, and boids that come near will veer aside and
slide along it. There is no goal to seek.

Two results from biology are worth setting beside this page. Iain Couzin and
colleagues reported in 2002 that small changes in individual rules produce sharp
changes in the group. A field study of starlings, published in 2008, found that
each bird interacts with about six or seven neighbours, whatever their distance.
The boids here work the other way. Their range is fixed, so the number of
neighbours within it rises and falls with the crowding.

## Parameters to try

- Set **Initial flocks** to 0. The boids start evenly scattered with random
  headings, and within about five seconds most neighbours are flying in similar
  directions.
- Keep that setting and take **Alignment** down to 0 as well. Nothing now makes
  neighbours agree, and the page stays a mixture of headings.
- From the opening settings, set **Separation** to 0. The flocks no longer push
  outwards. Boids pile up almost on top of one another in narrow bands, and
  after ten seconds most of the page is still empty.
- From the opening settings, raise **Cohesion** to its top value of 0.05. Very
  little changes, because the push of separation still outweighs it.
- Choose **Tight flock** under **Kernel preset**. Boids see further and push
  only at close range, so they gather into one or a few dense clumps.
- On a desktop, set **Obstacle layout** to breakwaters, rocks or reef to put a
  ready-made set of obstacles in the way.

## Further reading

- C. W. Reynolds, [Flocks, herds and schools: A distributed behavioral
  model](https://doi.org/10.1145/37402.37406) (Computer Graphics, 1987): the
  original paper.
- C. Reynolds, [Boids: Background and Update](https://www.red3d.com/cwr/boids/):
  his own page on the model.
- I. D. Couzin and others, [Collective Memory and Spatial Sorting in Animal
  Groups](https://doi.org/10.1006/jtbi.2002.3065) (Journal of Theoretical
  Biology, 2002): how small changes in the rules change the group.
- M. Ballerini and others, [a field study of
  starlings](https://doi.org/10.1073/pnas.0711437105) (Proceedings of the
  National Academy of Sciences, 2008): the six or seven neighbours.
