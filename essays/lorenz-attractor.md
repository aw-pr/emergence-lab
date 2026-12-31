---
title: Lorenz Attractor
family: Chaotic Systems
slug: lorenz-attractor
subtitle: A three-variable flow traces the butterfly strange attractor.
---

# Lorenz Attractor

## What it is

The page opens on two rings of thread, side by side, like the wings of a
butterfly. One moving point draws them both. It circles one wing, crosses over,
circles the other and crosses back. Sometimes it goes round once before
crossing and sometimes several times.

The pale lilac trail you see first was drawn before the page appeared. Fresh
trail runs through blue and rose and back to pale about every twelve and a half
seconds. Older trail keeps its colour as it fades, and loses half its
brightness in about five seconds. These times are for a screen that refreshes
sixty times a second. The sim advances once per refresh, so a faster screen
runs it faster.

An attractor is a shape that a moving point is drawn towards and then stays on.
This page holds five of them and opens on Lorenz's.

## The rule

The point has three numbers, x, y and z. The rule says how fast each one is
changing at any moment:

```
rate of x = sigma × (y − x)
rate of y = x × (rho − z) − y
rate of z = x × y − beta × z
```

Sigma, rho and beta are constants. The page opens at 14, 41.6 and 8/3. The
**Classic butterfly** preset uses 10, 28 and 8/3.

The computer follows the motion in short steps, nine to each screen refresh.
Nothing in the rule is random. The picture is a flat view: x runs across it, z
runs along its height, and y shows as brightness. At the opening settings the
widest loops run a little way off the edge.

In the middle of each wing is a resting point, where all three rates are zero.
Whether the point can settle there depends mostly on rho. With sigma at 10 and
beta at 8/3, the two resting points lose their hold when rho passes about 24.74.
With sigma at 14 the figure is about 26.65. Neither number is the exact start of
chaos. In this sim, with sigma at 14, the point settles when rho is 25 and is
still wandering after five minutes when rho is 26.

## Why it's interesting

Chaos here means that tiny differences grow quickly. Start two points one
millionth apart on this butterfly, and the gap usually grows to a good part of a
wing in four to six and a half seconds. Measuring the start ten times more
finely buys less than one extra second on average, though now and then it buys
two or more. The rule leaves nothing to chance, yet a long forecast still fails.

Edward Lorenz's well-known rounding incident happened in 1961, with a
twelve-variable weather model on a Royal McBee LGP-30 computer. The three
equations on this page came afterwards, in a paper of 1963. Ellen Fetter ran
the numerical simulations and drew the figures for it, and Margaret Hamilton
helped with the early computations.

The butterfly in Brazil and the tornado in Texas come from the title of a talk
Lorenz gave in 1972. Philip Merilees supplied that title. Lorenz's earlier image
was a seagull.

David Ruelle and Floris Takens coined the phrase "strange attractor" in 1971.
The path that the equations describe never crosses itself, because the rule
allows only one way onward from any point. The crossings you see come from
flattening three dimensions into two. The attractor's dimension is estimated at
about 2.06, a little more than a surface. A proof that it really is a strange
attractor came in 2002, from W. Tucker.

## Parameters to try

- Set **Rho (Lorenz)** to 15. The point has already spiralled into one resting
  point when the picture appears, and the spiral fades to little more than a dot
  in about twenty seconds. At 28 the point goes back and forth between the wings
  again.
- Set **Rho (Lorenz)** to 41.7 instead of 41.6. The point is somewhere else from
  the first frame, because the difference has grown during the run-up, but the
  butterfly looks much the same. Pressing **Reset** replays the same path
  exactly.
- Lower **Simulation speed** to 0.1 to follow a single crossing. A loop takes
  about two seconds instead of a fifth of one. The fading and the colours slow
  down with it.
- Raise **Colour cycle** to 1. The trail now runs through the whole palette each
  second, so successive loops come out in different colours.
- Switch off **Colour by height**. In spite of its name it changes brightness
  and leaves the hue alone. With it off, every stretch of trail is laid down
  equally bright.
- Change **Attractor** to see Rössler's, Thomas's, Aizawa's or Halvorsen's
  system. All four are chaotic as set here. The three controls named after Greek
  letters act on Lorenz alone.

## Further reading

- E. N. Lorenz, [Deterministic Nonperiodic Flow](https://doi.org/10.1175/1520-0469%281963%29020%3C0130:DNF%3E2.0.CO;2)
  (Journal of the Atmospheric Sciences, 1963): the original system.
- C. Sparrow, [The Lorenz Equations: Bifurcations, Chaos, and Strange Attractors](https://doi.org/10.1007/978-1-4612-5767-7)
  (Springer, 1982): a book-length analysis.
- W. Tucker, [A Rigorous ODE Solver and Smale's 14th Problem](https://doi.org/10.1007/s002080010018)
  (Foundations of Computational Mathematics, 2002): the proof.
- O. E. Rössler, [An equation for continuous chaos](https://doi.org/10.1016/0375-9601%2876%2990101-8)
  (Physics Letters A, 1976): the Rössler system.
- R. Thomas, [Deterministic chaos seen in terms of feedback circuits](https://doi.org/10.1142/S0218127499001383)
  (International Journal of Bifurcation and Chaos, 1999): the Thomas system.
