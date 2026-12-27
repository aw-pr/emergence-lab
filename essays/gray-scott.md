---
title: Gray-Scott
family: Reaction–Diffusion
slug: gray-scott
subtitle: Two chemicals diffuse and react into Turing spots and stripes.
---

# Gray-Scott

## What it is

The page opens on a dark field with a cluster of small blue discs, one in the
centre and the others in rings around it. A large grid gets more of them: a
phone may show 7 and a wide desktop window 64.

Each disc opens into a ring and spreads. The rings run into one another and
join, and later the fronts break into pieces. In tests lasting three minutes
the broken fronts were still moving at the end. These are the settings of the
**Waves** preset. The spots and stripes promised under the title are a menu
choice away.

## The rule

Two chemicals, U and V, share the grid. U starts everywhere at full strength.
V starts only in the discs, where half the U has been taken out.

When they meet, one U and two V make three V. So V makes more of itself by
using up U, and it can only do so where some V already is. The dark parts of
the picture are untouched U. The blue brightens where V is strong and U has
been used up.

With nothing else going on, the U would only ever be used up. So fresh U is
supplied everywhere, fastest where most of it is missing. This is the feed. V
is taken away at a rate that adds the feed and a second number, the kill.

Both chemicals also diffuse, which means they spread into neighbouring cells.
U spreads about twice as fast as V at the opening settings. The grid wraps
round, so the left edge meets the right and the top meets the bottom.

The step is repeated 150 times a second on a screen drawing 60 frames a
second. Times in this essay assume such a screen.

## Why it's interesting

In 1952 A. M. Turing proposed that reaction and diffusion together could make
the patterns of living things. Gray-Scott belongs to the line of work he
began, with one difference. Turing's patterns grow out of tiny disturbances in
an even mixture. The ones here need a large disturbance. A field of U with no
V in it stays as it is for ever, which is why the page has to plant its discs.

P. Gray and S. K. Scott published the chemistry behind the model in 1983. In
1993 J. E. Pearson showed how many patterns it holds, dividing spots included.
A year later Lee, McCormick, Pearson and Swinney saw spots copy themselves in
a real experiment.

Living skin has given evidence too. In 1995 Kondo and Asai reported a
reaction-diffusion wave on the skin of an angelfish. In 2006 Sick and
colleagues tied the spacing of hair follicles to a mechanism of this kind.

The presets named below share the same two diffusion settings. They differ
from the opening only in feed, kill and speed, and changing the feed and the
kill is enough to turn waves into spots or a maze.

## Parameters to try

Each change to these settings plants the discs again and starts afresh.

- From the opening settings, raise **Kill rate** to 0.06. V is gone within
  about two seconds and the field stays dark. Then lower **Kill rate** to
  0.042: V spreads until it fills the grid, and everything settles to one even
  blue.
- Choose **Spots**. The rings break into beads, and the beads multiply into
  hundreds of separate spots.
- Choose **Mitosis**. The planted discs settle into dots within two seconds
  and then nothing moves at all. Now press once on a dark area to add some V.
  Within about five seconds the patch you made has broken into several spots,
  and the number of spots goes on growing.
- Compare **Coral** with **Worms**. Their feed and kill rates differ by no
  more than 0.001, yet step for step Coral covers the grid much faster.
- Choose **Maze** and let its bands fill the grid. Then lower **Diffusion V**
  to 0.07. The new maze has narrower bands, packed closer together.

## Further reading

- A. M. Turing, "The chemical basis of morphogenesis" (Philosophical
  Transactions of the Royal Society B, 1952).
  https://doi.org/10.1098/rstb.1952.0012
- J. E. Pearson, "Complex Patterns in a Simple System" (Science, 1993), on the
  variety of patterns in this model.
  https://doi.org/10.1126/science.261.5118.189
- P. Gray and S. K. Scott, "Autocatalytic reactions in the isothermal,
  continuous stirred tank reactor" (Chemical Engineering Science, 1983), the
  chemistry behind it. https://doi.org/10.1016/0009-2509%2883%2980132-8
- K. Sims, "Reaction-Diffusion Tutorial", a visual explanation with a map of
  feed and kill. https://www.karlsims.com/rd.html
