---
title: Weights as Tissue
family: Neural Networks
slug: weights-as-tissue
subtitle: A network learns to draw a flatworm. Brush away its weights and watch the drawing change.
---

# Weights as Tissue

The two pale eyes are often easier to pick out than the outline. Watch the
flecks of colour around them settle into a blue flatworm with a streak of
orange down its body. Beside the picture are three panels of squares, one for
each layer of the network drawing it. Orange means a positive weight, blue a
negative one. The brighter the square, the stronger the connection.

## How a position becomes a colour

A few hundred lines of TypeScript train the network in this page. Give it a
position in the 40 by 40 picture and it returns three numbers for red, green
and blue. It first turns the position into a set of waves at different scales.
These Fourier features help it learn both a broad patch of colour and the
sharp edge of an eye. Every position goes through the same 2,211 weights and
biases.

Once per frame the network compares its drawing with the target. It squares
the difference in each colour channel and averages over the picture. Adam
uses the gradient of that error, together with a running history of previous
gradients, to adjust the weights and biases for the next drawing.

## Make a lesion

Turn off **Keep training** and drag through the weight panels. The zero brush
leaves black gaps. A stroke only a few squares wide can change colours across
the animal, because every pixel depends on the same network. The noise brush
disturbs the connections it touches by a random amount. Either brush can catch
a weight with its rim even when its centre is over the picture.

Switch training back on. Each update still has the original target to learn
from, and as the error falls the eyes and outline return. This is what
healing means here. Leave training off and the injury holds indefinitely.
The heavy damage preset lets the network learn for 600 steps, then wipes
60% of its weights at once. Watch how much of the drawing goes with them.

## Where the idea comes from

The choice of animal comes from Michael Levin's work on how planarians recover
their anatomy after injury. Testing a network by removing connections has a
different history. LeCun, Denker and Solla studied which weights could be
removed with the smallest increase in error. Here you choose where to strike.

- Durant and colleagues (2017), [Long-Term, Stochastic Editing of Regenerative Anatomy via Targeting Endogenous Bioelectric Gradients](https://pubmed.ncbi.nlm.nih.gov/28538159/).
- LeCun, Denker and Solla (1990), [Optimal Brain Damage](https://proceedings.neurips.cc/paper/1989/hash/6c9882bbac1c7093bd25041881277658-Abstract.html).
- Tancik and colleagues (2020), [Fourier Features Let Networks Learn High Frequency Functions in Low Dimensional Domains](https://arxiv.org/abs/2006.10739).
