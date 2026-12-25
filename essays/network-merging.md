---
title: Network Merging
family: Neural Networks
slug: network-merging
subtitle: Can you turn a butterfly into an elephant by averaging two networks?
---

# Network Merging

Watch the wings of the butterfly. Once the outer pictures have sharpened,
turn off Sweep and move Blend slowly from zero to one. In the middle panel the
orange of the wings fades as the grey of the elephant comes through. Halfway
along, you can still pick out both subjects laid over each other. The small marker
beneath the picture tells you how far you have travelled.

## Where the middle picture comes from

Each network learns to answer one question for each of the 65,536 pixels of a
256 by 256 picture. What colour belongs here? Both pictures are cut from
photographs: A learns a monarch butterfly seen from above and B learns a grey
bull elephant walking towards the camera, both on black. To draw the middle panel, a third network takes a fraction of
each corresponding weight and bias from A and B. At a blend of 0.5 it uses
their arithmetic mean. It then predicts the colours for itself. In a browser
with WebGL2 all three pictures are drawn on the graphics card, each network
evaluated at all 256 by 256 points whenever its weights change. Without it the
page shows coarser pictures of 64 by 64 samples, redrawing a quarter of them
each frame.

With the **Siblings** preset, the first 300 training steps teach one network
the average of the two pictures. That faint double image appears in all three
panels. Two copies then practise separately for 600 steps, one on each
picture. Enough of their early learning survives that you can still pick out
both subjects halfway along the sweep.

Choose **Strangers** and let the two ends sharpen again. Both networks get 900
steps to learn their pictures, each from its own random starting weights. The
middle now tends towards a muddy patch, a square of speckled colour with
neither subject in it. A hidden neuron in A can learn a wing spot while the
neuron in the same position in B learns an unrelated feature.
In fact, you can reorder a layer and reorder the connections that leave it
without changing a single output pixel. The drawing survives that rearrangement,
but averaging corresponding weights depends on the order.

## Reading the losses

Each curve follows the middle picture through time. For one curve the reference
is the original monarch, for the other it is the original elephant. Each
value is the average squared difference across 12,288 red, green and blue
values, read at 64 by 64 sample points of the 256 by 256 pictures, with
transparent pixels composited over black, so it is a sample of the whole
error. A low value means a close match.
Once training ends, the parents stay fixed, so each rise and fall during a
sweep comes from the choice of blend alone.

## What carries over

Shared ancestry is one reason to try merging fine-tuned language models.
Here you can inspect the effect at every pixel. Whether a language model keeps
a skill after merging calls for a separate evaluation on that task. These two
small image networks measure colour error and give no estimate of language
performance.

Frankle and colleagues tested when two training runs could be joined by a
straight path in weight space with little loss of accuracy.
[Linear Mode Connectivity and the Lottery Ticket Hypothesis (2020)](https://proceedings.mlr.press/v119/frankle20a.html)

Wortsman and colleagues found that averaging several fine-tuned models could
improve accuracy while keeping the cost of running one model.
[Model soups (2022)](https://proceedings.mlr.press/v162/wortsman22a.html)

Ainsworth, Hayase and Srinivasa showed how matching hidden units before
averaging could bring independently trained networks into alignment.
[Git Re-Basin (2022)](https://arxiv.org/abs/2209.04836)
