---
title: Weights as Tissue
family: Neural Networks
slug: weights-as-tissue
subtitle: A network learns to draw a butterfly. Brush away its weights and watch the drawing change.
---

# Weights as Tissue

Watch the flecks of colour settle into a monarch butterfly, cut from a
photograph and seen from above: orange wings divided by black veins, black
edges dotted with white along the margins and a dark body, all on black. Beside the picture are three panels of squares, one for each layer
of the network drawing it. Orange means a positive weight, blue a negative
one. The brighter the square, the stronger the connection.

## How a position becomes a colour

A few hundred lines of TypeScript train the network in this page. It learns a
picture of 256 by 256 pixels, 65,536 of them. Give it a position in that
picture and it returns three numbers for red, green and blue. It first turns
the position into a set of waves at different scales. These Fourier features
help it learn both a broad patch of colour and the sharp edge of a wing spot.
Every position goes through the same 4,851 weights and biases.

Each training step, one a frame at the default speed, works on 1,024 of those
pixels: every eighth pixel of every eighth row. The next step takes another of
the 64 interleaved sets, so every pixel comes round once in 64 steps. For the
pixels in hand the network compares its drawing with the target, squares the
difference in each colour channel and averages over those 3,072 values. Adam
uses the gradient of that error, together with a running history of previous
gradients, to adjust the weights and biases.

In a browser with WebGL2 the picture you see is the network itself, evaluated
on the graphics card at all 256 by 256 points and drawn smoothly into its
panel whenever the weights change. Without it the page shows a coarser picture
of 64 by 64 samples, a quarter of them redrawn each frame while the network
trains, which is why that picture shimmers with a fine checker of single
squares while it is still forming. The picture error on the chart compares
those 64 by 64 samples, 12,288 values, with the target at the same points, so
it is a sample of the whole error.

## Make a lesion

Turn off **Keep training** and drag through the weight panels. The zero brush
leaves black gaps. A stroke only a few squares wide can change colours across
both wings at once, because every pixel depends on the same network. The
noise brush disturbs the connections it touches by a random amount. Either
brush can catch a weight with its rim even when its centre is over the
picture. After each stroke the whole picture is drawn again from the damaged
weights.

Switch training back on. Each update still has the original target to learn
from, and as the error falls the wings, the spots and the body return. This is
what healing means here. Leave training off and the injury holds
indefinitely. The heavy damage preset lets the network learn the butterfly for
600 steps, then wipes 60% of its weights at once. Watch how much of the
drawing goes with them.

## Three pictures

The preset menu offers three pictures, and choosing one starts a new network.
The monarch and the elephant are each cut from a photograph: a monarch
butterfly seen from above, and a grey bull elephant walking towards the
camera, ears spread and trunk down. The AW mark is a monogram of hard,
straight edges. The page opens on the monarch, whose veins and white dots are
the finest detail of the three.

## Where the idea comes from

The idea for this exhibit comes from Michael Levin's work on how planarians
recover their anatomy after injury. Testing a network by removing connections has a
different history. LeCun, Denker and Solla studied which weights could be
removed with the smallest increase in error. Here you choose where to strike.

- Durant and colleagues (2017), [Long-Term, Stochastic Editing of Regenerative Anatomy via Targeting Endogenous Bioelectric Gradients](https://pubmed.ncbi.nlm.nih.gov/28538159/).
- LeCun, Denker and Solla (1990), [Optimal Brain Damage](https://proceedings.neurips.cc/paper/1989/hash/6c9882bbac1c7093bd25041881277658-Abstract.html).
- Tancik and colleagues (2020), [Fourier Features Let Networks Learn High Frequency Functions in Low Dimensional Domains](https://arxiv.org/abs/2006.10739).
