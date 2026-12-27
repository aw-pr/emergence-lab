---
title: Clifford & De Jong
family: Chaotic Systems
slug: clifford-dejong
subtitle: Two sin/cos rules scatter millions of points into gauzy attractors.
---

# Clifford & De Jong Attractors

## What it is

Two lines of arithmetic, repeated hundreds of thousands of times a second, that
paint like smoke.

The page opens almost black. Within a second a gauzy, folded figure has built up
in blue and rose, and it will not hold still. Every few seconds the points draw
in to a handful of dots, which trace thin lines as they move. Then the figure
opens out again while the older picture fades behind it.

Nothing is drawn with a brush. One point hops about the plane, and each cell of
the picture grows brighter whenever the point lands in it.

There are three versions of the arithmetic, called maps. The page opens on
Clifford's. De Jong's and Svensson's are under **Map**, and the gallery gives
each its own entry.

## The rule

Take a point, push it through a pair of formulas, and plot where it lands. Do it
again from the new point. The Clifford map is

```
x' = sin(a·y) + c·cos(a·x)
y' = sin(b·x) + d·cos(b·y)
```

De Jong's is

```
x' = sin(a·y) − cos(b·x)
y' = sin(c·x) − cos(d·y)
```

and Svensson's is

```
x' = d·sin(a·x) − sin(b·y)
y' = c·cos(a·x) + cos(b·y)
```

The four numbers a, b, c and d are the coefficients. Once you have chosen a map,
they decide the figure.

The Lorenz page has a moving point to follow. Here there is none, because
consecutive points land far apart. On **Clifford classic** with the drift off,
the average hop is about half the width of the figure. Watching one point tells
you nothing, and the picture exists only in the total.

The page adds something the formulas do not have. **Drift amount** opens at 0.5,
so each coefficient swings by up to 0.5 either side of the value on its slider.
Each keeps its own time, between about five and ten seconds a swing on a screen
that refreshes sixty times a second. The sliders set the middle of the swing.

## Why it cannot escape

Every sine and cosine lies between −1 and 1, so the next point always falls
inside a box. For De Jong the box runs from −2 to 2 both ways. For Clifford it is
±(1+|c|) by ±(1+|d|), and for Svensson ±(1+|d|) by ±(1+|c|). The page sizes its
frame from these limits, with room for the drift, and stretches it to fill the
window.

Staying in the box does not make a map chaotic. Some coefficients give a rich
figure, and others settle to a few points. Those collapses belong to the map. In
three minutes of the opening drift, the point was visiting fewer than fifty cells
about a third of the time.

## Colouring a histogram

A histogram is a chart of counts, and that is what this picture is. Each visit
adds a little brightness to a cell, up to a limit. The whole picture also fades
slightly every frame, losing half its brightness in about 2.3 seconds, so recent
visits count for most.

The hue comes from the latest visit. **Colour by** opens on speed, which means
how far the point hopped to get there. At first the scale runs from pale for the
shortest hops through blue to rose for long ones. **Colour cycle** then carries
the whole scale round once in about fifty seconds.

The angle setting colours each point by its direction from the centre. The cycle
setting ignores position, so all the newest points share one hue.

## Parameters to try

- Choose **De Jong classic** under **Kernel preset**, then set **Drift amount**
  to 0. Keep to that order, because the preset puts the drift back to 0.5. The
  shape now holds still and fills in, though its colours keep turning.
- Choose **Clifford classic**, set **Drift amount** to 0 and move **a**. From
  −1.4 to −1.39 most of the figure survives. At −1.2 only a scatter of small
  specks is left, and at 0 there are two dots.
- From **Clifford classic** with the drift at 0, switch **Map** to dejong. The
  same four numbers now give a single dot. Each map needs its own coefficients,
  which is what the presets supply.
- Raise **Points per frame** to 50000. The figure fills in sooner and shimmers
  less, at the cost of more work per frame.
- Lower **Fade** to 0.97 and the old shape loses half its brightness in about
  0.4 seconds, so less of it lingers behind the new one. The picture dims, so
  raise **Exposure** to make up for it.

## Provenance

The Clifford map is attributed to Clifford Pickover, who worked for many years at
IBM's Watson Research Center. It is also called the Pickover attractor. Peter de
Jong's map was published in July 1987, in A. K. Dewdney's "Computer Recreations"
column in Scientific American. The third map is Johnny Svensson's variant.

## Further reading

- P. Bourke, [Clifford Attractors](https://paulbourke.net/fractals/clifford/):
  gives the equations and attributes them to Clifford Pickover.
- P. Bourke, [Peter de Jong Attractors](https://paulbourke.net/fractals/peterdejong/):
  gives the De Jong and Svensson equations and the 1987 source.
