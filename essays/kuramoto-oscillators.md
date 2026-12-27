---
title: Kuramoto Oscillators
family: Synchronisation
slug: kuramoto-oscillators
subtitle: Coupled phases cross a threshold and begin to move together.
---

# Kuramoto oscillators

## What it is

A crowd can begin in disorder and still find a shared rhythm. Here the crowd is a grid of oscillators. An oscillator is anything that goes round and round, like the hand of a clock, and its phase is how far round it has got. Each cell of the picture is one oscillator, and its colour is its phase: pale lilac, then blue, then rose, then back to pale with no seam.

The page opens with two pinwheels, points where all the colours meet. Going round one of them the colours run in one order, and round the other they run in reverse. They are called a vortex and an antivortex. At first the colours sweep smoothly between them. Within about ten seconds the sweep has broken into cloudy patches, but both pinwheels are still there after half a minute.

Those times are for a screen that refreshes sixty times a second. Drag across the picture and the oscillators under the pointer are set to phase zero, the pale end of the scale.

## The rule

Every oscillator has a natural frequency, the rate it would keep if left alone. The rates are drawn at random when a run starts and do not change during it. At each step an oscillator moves on by its natural rate plus a pull from the others, with a little noise added.

The pull depends on the sine of the difference in phase. It is zero when two oscillators agree and strongest when they are a quarter turn apart, and it draws them together the shorter way round. **Coupling** sets its strength.

The page opens in local mode, where each cell feels the average pull of its four nearest neighbours: left, right, above and below. The edges wrap round, so a cell on one side has neighbours on the other. In global mode, under **Coupling mode**, every cell is pulled towards the mean phase of the whole crowd. That pull is multiplied by r, a number from 0 to 1 that measures how closely the crowd agrees. The more it agrees, the harder it pulls, so agreement feeds itself.

One choice in this sim changes what you see. The natural frequencies are spread evenly either side of zero, up to the value of **Frequency spread**. Some oscillators run forwards and others backwards. A crowd that locks together therefore comes almost to rest, where you might expect it to flash through the colours in unison.

## Why it is interesting

Yoshiki Kuramoto published the model in 1975, building on Arthur Winfree's work of 1967. It is a simplified account of the kind of synchronisation seen in flashing fireflies and heart pacemaker cells.

When everyone is coupled to everyone and the crowd is infinitely large, agreement has an exact threshold. It is K = 2/(π·g(0)). Here K is the coupling and g(0) is the height, at its centre, of the probability density of the natural frequencies. The formula needs that density to be symmetric with a single peak. Above the threshold, oscillators whose natural frequency is smaller in size than K·r lock together, and the rest drift.

This sim's global mode is close to that model but not the same. Its crowd is finite, and its frequencies are spread evenly, so their density has no peak. Its turning point can still be found by trial. With the other settings of **Global threshold**, the crowd was still disordered after half a minute at a coupling of 0.6, and had locked by then at 0.8.

Four neighbours on a grid are a different matter. On a lattice with random frequencies, full phase synchronisation does not occur up to four dimensions, and a shared frequency needs more than two. This grid has two. The sharp threshold does not carry over to local mode, and what you see instead is local agreement: neighbours nearly in step while distant parts of the picture differ.

## Parameters to try

- Choose **Global threshold** under **Kernel preset**. Random speckle gathers into closely related shades within about ten seconds. Then lower **Coupling** to 0.6, which restarts the run, and the speckle stays.
- From the opening settings, set **Coupling** to 0. Every oscillator keeps its own rate, and the pinwheels dissolve into speckle in about three seconds.
- From the opening settings, set **Frequency spread** to 0.1 and the sweep of colour stays smooth. Set it to 2 and the pattern breaks into speckle within five seconds.
- Set **Initial pattern** to random. Neighbours soon begin to agree, and small patches grow into larger ones. Thousands of tiny pinwheels form on the way. Of those present after one second, about nineteen in twenty have gone by half a minute.
- Raise **Phase noise** to its top value of 0.4. The picture hardly changes, because each random kick is multiplied by the short time step.

## Further reading

- Y. Kuramoto, [Self-entrainment of a population of coupled non-linear oscillators](https://doi.org/10.1007/BFb0013365) (Lecture Notes in Physics, 1975): the original model.
- S. H. Strogatz, [From Kuramoto to Crawford](https://doi.org/10.1016/S0167-2789%2800%2900094-4) (Physica D, 2000): reviews the onset of synchronisation.
- J. A. Acebrón and others, [The Kuramoto model: A simple paradigm for synchronization phenomena](https://doi.org/10.1103/RevModPhys.77.137) (Reviews of Modern Physics, 2005): the broad review.
- H. Hong, H. Park and M. Y. Choi, [Collective synchronization in spatially extended systems of coupled oscillators with random frequencies](https://arxiv.org/abs/cond-mat/0408553) (Physical Review E, 2005): shows that coupling on a lattice behaves very differently from coupling everyone to everyone.
