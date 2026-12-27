---
title: Burning Ship
family: Escape-Time Fractals
slug: burning-ship
subtitle: Absolute-value iteration forges a jagged flaming hull.
---

# Burning Ship

## What it is

The page opens close in on a small ship, moored to a thin level line, with
lattice masts rising from its hull. When the page can draw with WebGL 2, its
first choice, the ship hangs upside down and the masts point at the floor. The
page draws the second part of each number upwards, as a graph does. Many
published pictures are flipped so that the ship sits upright. The simpler drawing
this page falls back on also puts it upright.

This ship is a small one, far out along the line from a much bigger one. The
opening view is zoomed in 14 times to show it.

The colours run from navy through blue and turquoise to near white, then drop
back to navy. One lap takes a little under six seconds. With WebGL 2 the hull
stays dark throughout, and the rest is lit from the upper left as if slower points
stood higher. That light is decoration.

## The rule

Each point of the picture is a complex number c, which has two parts: how far
across it lies, called the real part, and how far up, called the imaginary part.
Start with z = 0. At each step drop any minus sign from the two parts of z,
square the result and add c. In symbols that is z → (|Re z| + i|Im z|)² + c,
where Re and Im pick out the two parts and the upright bars drop the sign.

If z gets more than 2 away from zero, the point has escaped. Its colour depends
on how many steps that took. Points still inside at the limit are drawn as hull.
The opening view allows 442 steps: the 260 on the slider and 182 more that
**Adaptive detail** adds for the zoom.

The Mandelbrot set comes from the same recipe without the dropped signs. On the
level line itself the imaginary part is zero throughout, and squaring removes the
sign of the real part anyway. So along that line the two fractals agree exactly.
The ship you open on sits just where the Mandelbrot set has one of its small
copies.

Dropping signs folds the plane into a quarter of itself. Four values of z that
are mirror images of one another all lead to the same next answer. It is tempting
to expect a mirrored picture, but c is added after the fold and keeps its own
sign. The Mandelbrot set is its own reflection in the level line. The Burning
Ship is not, and nearly all the fine detail in the opening view lies on the side
where the imaginary part is negative.

## Why it's interesting

M. Michelitsch and O. E. Rössler described this fractal in 1992. Their change to
the Mandelbrot step looks slight, yet it removes a property that step has. The
Mandelbrot step is analytic, which means that it can be differentiated as a
function of a complex number. There is a condition for that, called the
Cauchy-Riemann equations, and taking absolute values breaks it.

You might expect the repeating shapes to go as well. They do not go entirely,
because small ships recur along the fractal. In the opening view, tiny
hulls can sit on the line on either side of the main one, and larger ones come
into view as you move along it.

The zoom stops at 100 million. Well before that, the page hands the sums from the
graphics card to the processor, whose numbers carry more digits.

## Parameters to try

- Choose **Harbour view** from **Kernel preset** to step back to the big ship.
  **Mast detail** returns you to the opening view. **Ridge deep zoom** goes about
  five times closer to the small ship.
- Drag **Center X** slowly from -1.755 to about -1.62. The opening ship slides
  away to the left and a smaller one, also with masts, takes its place near the
  middle.
- At the opening view, untick **Adaptive detail** and take **Max iterations** down
  to 16. The hull grows to about five times its size and swallows the
  masts, because points there need more than 16 steps to escape. Raise the number
  again and the hull shrinks back.
- Raise **Colour cycle multiplier** from 0.5, its lowest setting, to 2. The
  colours go round four times as fast. Set **Cycle speed** to 0 to stop them.

## Further reading

- M. Michelitsch and O. E. Rössler, "The 'burning ship' and its quasi-Julia sets"
  (Computers & Graphics, 1992), the original description.
  https://doi.org/10.1016/0097-8493%2892%2990032-Q
- "Burning Ship fractal" (Wikipedia), for the formula and the point that the map
  is not analytic. https://en.wikipedia.org/wiki/Burning_Ship_fractal
- H.-O. Peitgen and P. H. Richter, *The Beauty of Fractals* (Springer, 1986),
  background on this family of fractals from before the ship was described.
  https://doi.org/10.1007/978-3-642-61717-1
