---
title: Mandelbrot
family: Escape-Time Fractals
slug: mandelbrot
subtitle: Iterating z² + c maps which points stay bounded forever.
---

# Mandelbrot

## What it is

The page opens on a black shape like a heart tipped on its side, with a round
disc fixed to its left and smaller discs budding all round its edge. This is the
whole Mandelbrot set.

Each point of the picture stands for one complex number. That is a number in two
parts: the first says how far across the point lies, the second how far up. For
every point the page runs the same short sum again and again and watches whether
the answers run away. Points whose answers stay within bounds for ever belong to
the set. The others are coloured by how long they took to run away.

The colours move, though the shape does not. They run from dark through purple,
red and orange to pale yellow, then drop back to dark. At the opening settings
one lap takes about five and a half seconds. Most of the area outside the shape
changes almost together, because its points escape within a dozen steps. The
colour varies fastest close to the edge, where points take longest.

When the page can draw with WebGL 2, its first choice, it also lights the picture
from the upper left, as if slower points stood higher. That relief is decoration
and adds nothing to the mathematics.

## The rule

Call the chosen point c. Start with z = 0 and repeat one step, written
z → z² + c: square z, then add c. Try c = -1. The answers go -1, 0, -1, 0 and so
on for ever, so -1 is in the set. Try c = 1 and they go 1, 2, 5, 26, so 1 is not.

Once z is more than 2 away from zero it is certain to run away, so the page stops
there and records the number of steps. It adds a small correction for how far
past 2 the last answer landed, which blends the colour of one count into the
next.

A computer cannot wait for ever. At the opening view the page allows each point
128 steps and draws whatever is left in black. That includes a few points that
would escape if they were given longer: raise the limit to 2,048 and about two in
every hundred black points go. At ordinary zooms the heart and the largest disc
are spared the work, because a short formula recognises any point inside them.

While **Adaptive detail** is ticked, the limit rises by 48 steps each time the
zoom doubles. Beyond a zoom of 100 million it climbs faster, to 12,000 at most.

The zoom goes up to 1 followed by thirty zeros if the graphics card supports it,
and otherwise stops at 100 million. A card that can go deeper changes method past
a zoom of 1,000. The page works out one sequence of answers, for the centre of
the view, to 160 decimal places. For every other point it follows only the small
difference from that one.

## Why it's interesting

Robert Brooks and Peter Matelski defined and drew this set in 1978. Mandelbrot
first visualised it on 1 March 1980, at IBM's Thomas J. Watson Research Center,
and at first conjectured that it was disconnected. The opening view looks that
way too, with dozens of black specks apart from the main body. Adrien Douady and
John Hubbard proved that the set is all one piece, and named it after Mandelbrot.
The specks that belong to it are joined to the rest by parts too thin for the
picture to show.

Some specks turn out to be small hearts with discs of their own. They are near
copies of the whole set, and no copy is exact.

The edge itself has dimension 2, which Shishikura proved in a paper of 1998.
Dimension here measures how thoroughly a shape fills the space around it. A plain
line scores 1 and the flat page scores 2, so on this measure the edge is as
intricate as anything drawn on a page can be. One question is still open: nobody
has proved whether the set is locally connected, which is known as the MLC
conjecture.

## Parameters to try

- Open **Kernel preset** and choose **Seahorse valley**, which looks into the
  narrow gap between the heart and the disc. Most of the view is black. Then
  choose **Spiral hub**, which goes in closer on the matching gap below. Here the
  walls are visibly broken up into curls.
- Find a small copy, starting from the opening view. Set **Center X** to about
  -1.755, leave **Center Y** at 0 and press the + button on the picture six
  times. A heart and disc about fifty times smaller than the opening pair now sit
  in the view. Scrolling and pinching zoom too. They are easier than the **Zoom**
  slider, where the smallest drag is an enormous jump.
- With **Spiral hub** chosen, untick **Adaptive detail** and take **Max
  iterations** down to 16. The whole view goes black, because nothing in it
  escapes so soon. Raise the number again and the gap reopens.
- Set **Cycle speed** to 0 to stop the colours, then drag **Palette phase** to
  turn them by hand. The black shape stays as it was.

## Further reading

- B. B. Mandelbrot, "Fractal aspects of the iteration of z→λz(1−z) for complex λ
  and z" (Annals of the New York Academy of Sciences, 1980), on a closely related
  family. https://doi.org/10.1111/j.1749-6632.1980.tb29690.x
- A. Douady and J. H. Hubbard, "On the dynamics of polynomial-like mappings"
  (Annales scientifiques de l'ENS, 1985), a foundational theory paper.
  https://doi.org/10.24033/asens.1491
- M. Shishikura, "The Hausdorff Dimension of the Boundary of the Mandelbrot Set
  and Julia Sets" (Annals of Mathematics, 1998). https://doi.org/10.2307/121009
- H.-O. Peitgen and P. H. Richter, *The Beauty of Fractals* (Springer, 1986), an
  illustrated survey. https://doi.org/10.1007/978-3-642-61717-1
