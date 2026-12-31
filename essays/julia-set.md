---
title: Julia Set
family: Escape-Time Fractals
slug: julia-set
subtitle: A fixed seed c splits the plane into prisoner and escapee sets.
---

# Julia Set

## What it is

The page opens on a slanting chain of lacy wheels, two large ones in the middle
and smaller ones trailing off at each end. A tall, narrow phone screen shows only
the middle of it.

Every point of the picture is a starting number. The page puts each one through
the same step over and over, and asks whether the answers stay within bounds.
Starting points whose answers stay are called prisoners, and together they make
the filled Julia set. The edge of that set is the Julia set proper. All other
points are escapees, coloured by how quickly they leave.

One more number, the seed c, decides the whole picture. Like the starting points
it is a complex number, with a part that runs across and a part that runs up. The
page opens with c = -0.4 + 0.6i, where the i marks the upward part. The chain it
gives looks solid enough, but the picture is misleading. This Julia set is dust:
separate points, with no two joined.

The colours go round by themselves, from dark through purple, red and orange to
pale yellow, and one lap takes about five and a half seconds. When the page can
draw with WebGL 2, its first choice, prisoners stay black throughout. It also
lights the picture from the upper left, as if slower points stood higher, purely
as decoration. The simpler drawing it falls back on has no such light, and lets
the prisoners change colour with the rest.

## The rule

Take a starting number z, square it and add c, then do the same to the answer.
This is written z → z² + c. The Mandelbrot page uses the same step the other way
round: there every point is a different c and z always starts at 0. Here c is
fixed and every point is a different start.

Once z is more than 2 away from zero the page counts it as gone. That test is
sound as long as c itself is no more than 2 from zero, which fails only in the
extreme corners of the two seed sliders.

Points still inside when the count runs out are drawn as prisoners. The opening
view allows 205 steps, and a slow escapee can outlast them. So being drawn as a
prisoner here means "not gone yet", which is weaker than "never goes".

A number and its negative have the same square, so they share the same fate. That
is why a half turn about the point 0, which starts at the centre, leaves the
pattern of escape times unchanged, though not the light where the page draws it.

## Why it's interesting

Julia's founding memoir on the subject appeared in 1918. It ran to 199 pages and
won the French Academy's Grand Prix des Sciences Mathématiques when he was 25.
Fatou did parallel founding work, in a series of papers of which the first is
dated 1919. All this was largely forgotten until Mandelbrot cited it in the
1970s, which helped to bring it back.

The two kinds of picture are tied together. If c lies inside the Mandelbrot set,
its Julia set is connected, meaning all one piece. If c lies outside, the Julia
set is a scatter of points with no two joined, sometimes called Fatou dust. There
is nothing in between.

To find out which you have, start from 0 and watch. With the opening seed, 0
passes the limit of 2 at the 26th step, so this c is outside. Lower the upward
part by just 0.02 and, in a test, 0 was still inside after two million steps. The
two seeds are close neighbours on opposite sides of the Mandelbrot set's edge,
and their Julia sets are of opposite kinds.

## Parameters to try

- Lower **C imaginary** slowly from 0.6 to 0.58. The wheels close up into one
  solid shape.
- Now raise **C imaginary** to 0.65. The prisoners go and leave thin, jagged
  branches, because points near the set escape much sooner.
- Choose **Dendrite seed** from **Kernel preset**, then raise **Max iterations**
  to 1,000. Nearly all the prisoners disappear. They were slow escapees, and this
  seed gives dust as well. Do the same with **Douady rabbit** and the prisoners
  stay, since its seed is inside the Mandelbrot set.
- Set **C real** and **C imaginary** both to 0. With nothing added, each step
  only squares, and the prisoners form a plain round disc.
- Set **Cycle speed** to 0 to hold the colours still while you compare shapes.
  Both presets cycle faster than the opening view does.

## Further reading

- G. Julia, "Mémoire sur l'itération des fonctions rationnelles" (Journal de
  Mathématiques Pures et Appliquées, 1918), the founding memoir.
  https://www.numdam.org/item/JMPA_1918_8_1__47_0/
- P. Fatou, "Sur les équations fonctionnelles" (Bulletin de la Société
  Mathématique de France, 1919), the first of his series.
  https://doi.org/10.24033/bsmf.998
- H.-O. Peitgen and P. H. Richter, *The Beauty of Fractals* (Springer, 1986), an
  illustrated survey. https://doi.org/10.1007/978-3-642-61717-1
