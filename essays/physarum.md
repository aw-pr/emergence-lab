---
title: Physarum
family: Stigmergy
slug: physarum
subtitle: Trail-following agents weave a slime-mould transport network.
---

# Physarum

## What it is

The page opens with 100,000 small agents scattered evenly over a black field,
each facing a random way. You do not see the agents themselves. You see the
trail they leave, which runs from purple through orange to pale yellow as it
gets stronger. Where there is little or none, the picture is black.

Within about a second the screen is covered in tangled threads. Then the threads
merge. After ten seconds the tangle has become a net with far fewer gaps in it,
and the gaps are larger. In tests the net was coarser again after twenty-five
seconds.

These times assume sixty steps a second, one for each refresh of the screen. A
slower machine takes longer to get there.

The agents stand in for *Physarum*, a slime mould that grows networks of its own.

## The rule

Every agent has a position and a heading. At each step it samples the trail at
three points: straight ahead, and to either side by the **Sensor angle (°)**.
All three lie at the **Sensor distance**, nine cells away when the page opens. A
cell is one square of the grid the page works on.

If the trail ahead is at least as strong as on both sides, the agent keeps its
course. If both sides beat the front, it turns left or right at random.
Otherwise it turns towards the stronger side. **Turn speed (°)** sets how far it
turns, 22.5 degrees at the opening settings. It then moves forward and adds a
little trail to the cell it lands on.

When every agent has moved, the trail is blurred: each cell takes the average of
itself and the eight cells around it. Then the whole field is multiplied by the
**Evaporation** setting. The name is misleading, because the number is the share
of trail that is kept. It opens at 0.9, so a tenth of the trail is lost at every
step, and a higher number means slower loss.

No agent senses another agent directly. The trail is all they share. The edges
wrap round, so an agent that leaves on one side comes back on the other.

You can join in. Drag across the picture to lay fresh trail, which the agents
sense just as they sense their own.

## Why it's interesting

Pierre-Paul Grassé coined the word *stigmergy* in 1959 to describe how termites
build their nests. It means coordination through marks left in a shared place:
one worker changes the surroundings, and the change guides the next. Here an
agent that follows a thread also strengthens it. A thread that attracts enough
agents is topped up as fast as it fades, and one that does not disappears.

In 2000 Toshiyuki Nakagaki and colleagues reported that the living organism
could solve a maze. In 2010 Atsushi Tero and colleagues found that the networks
it grows have efficiency, fault tolerance and cost comparable to those of the
Tokyo rail system. Fault tolerance here means that a network still works when a
link is broken. The result is about comparable performance, and does not mean
that the organism copied the map.

This page is simpler than either experiment. It has no food and no destinations,
so its net is not solving a problem. What it shows is how a connected network
can come out of local steering alone. Jeff Jones studied agents of this kind in
2010 and reported that changing the settings gives spots, labyrinths and
net-like patterns. The steering here follows the same idea, though it may differ
from his in detail.

## Parameters to try

Each of these changes clears the field and starts again. Give it about ten
seconds.

- Set **Sensor angle (°)** to 45. The net has more gaps and they are smaller.
- Set **Sensor distance** to 25. The agents react to trail further off, and the
  veins come out about twice as thick.
- Raise **Evaporation** to 0.97 and the trail lasts longer, so the veins are
  wider. Lower it to 0.7 and they are thinner and dimmer.
- Set **Agent count** to 10,000. There are too few agents to hold a full net
  together, and after ten seconds hardly any of the threads close into a loop.
- Choose **Restless threads** under **Kernel preset**. Its agents move 2.5 cells
  at a step but sense only 3 cells ahead. They make winding threads and small
  loops in place of the nearly straight veins of the opening net.

## Further reading

- J. Jones, [Characteristics of Pattern Formation and Evolution in
  Approximations of Physarum Transport
  Networks](https://doi.org/10.1162/artl.2010.16.2.16202) (Artificial Life,
  2010): networks from simple agents that follow a trail.
- A. Tero and others, [Rules for Biologically Inspired Adaptive Network
  Design](https://doi.org/10.1126/science.1177894) (Science, 2010): the
  comparison with the Tokyo rail system.
- T. Nakagaki, H. Yamada and Á. Tóth, [Maze-solving by an amoeboid
  organism](https://doi.org/10.1038/35035159) (Nature, 2000): the maze result.
