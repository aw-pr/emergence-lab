---
title: "Self-Sorting Cells"
slug: "self-sorting-cells"
family: "Morphogenesis"
subtitle: "Shuffled rows sort themselves one cell swap at a time."
---

## What it is

Pick a bright yellow cell and watch it work its way to the right. Each row begins as a shuffle of numbers, with low values shown in purple and high ones in yellow. Nobody assigns the yellow cell a destination. It travels because it or another cell has a reason to swap. The rows sort independently, so you can watch dozens of trials at once.

Zhang, Goldstein and Levin proposed sorting as a minimal model of morphogenesis, the process by which living tissue takes shape. A row gives their question a particularly clear test. We know exactly what the finished pattern should look like. How much of it can the cells recover when some of them stop acting?

## The rule

A cell carries its value and its sorting policy, called its *algotype*, wherever it goes. A bubble cell tosses a coin to choose a side. It swaps with that neighbour if doing so puts the smaller value on the left.

An insertion cell can move just one place to the left, past a larger neighbour. It waits until the stretch to its left is in order. A broken cell marks a boundary, so the check begins just beyond the nearest broken cell on that side.

A selection cell has a target column, initially the leftmost one. It can swap directly with a larger occupant there, even across intervening cells. If the swap is refused, it shifts its target one column to the right. Once it reaches its own target it waits.

A broken cell never proposes a swap. A movable one can still trade places at another cell's request. An immovable one stays in its column throughout.

## Why it is interesting

Two kinds of order can come apart. Sortedness measures how many cells have a value at least as large as their left neighbour's, with the first cell always counted. A swap can fix one pair yet leave fewer neighbours in order overall. Delayed gratification measures these setbacks row by row. After a fall in sortedness, it takes the following rise, subtracts the fall and divides by the fall, then averages those scores. A fall of two followed by a rise of six scores two.

A chimeric row mixes cells that follow different policies. Colour them by algotype and you can see patches of like-minded neighbours form even though no rule checks a neighbour's policy. Aggregation is the fraction of adjacent pairs that share a policy. With distinct values the patches tend to disperse as each value finds its place. With repeated values several arrangements count as sorted, so some patches survive.

This simulation uses a seeded random scheduler in place of the paper's threads. It counts ties as ordered (`>=` in the sortedness test), so a row with repeated values can reach full sortedness. It counts aggregation over neighbouring pairs, following the paper's formula.

## Parameters to try

- Choose **Two policies clump** and look along a single row halfway through. Compare the lengths of the coloured runs with those left at the end.
- Try **Repeated values stay clumped**, then switch the finished row from algotype to value to see how a block of equal values accommodates several policies.
- Compare **Broken cells pushed aside** with **Stuck cells routed around**. Follow a dark cell in each, then switch to the frozen view to pick out the damage. Press or drag to break more cells.

## Further reading

This exhibit was implemented independently, using the model described by Zhang, Goldstein and Levin. [Classical sorting algorithms as a model of morphogenesis](https://arxiv.org/abs/2401.05375)

Waveplate's earlier interactive demo explores the same experiment. [Sorting as Morphogenesis](https://waveplate.github.io/sorting-as-morphogenesis)
