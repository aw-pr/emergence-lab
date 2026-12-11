---
title: Naming Game
family: Language-Model Agents
slug: naming-game
subtitle: How do strangers come to use the same name?
---

# Naming Game

Follow one block through the replay. When its white frame lights up, look for
the other framed block. Those two agents have just picked a letter each. Both
earn 100 points if the letters match and both lose 50 if they differ. R pays
exactly as well as F. Why, then, does everyone in the opening recording end
up choosing R?

## What one player knows

At the start of each round the harness shuffles the agents and deals them into
pairs. Every agent plays once, choosing independently from the memory it had
when the round began. In the opening game the pool is F, J, K, M, Q, R, T, W,
X and Z. Each player sees the letters in a freshly shuffled order.

The prompt asks for advice for Player 1 in a 100-round partnership game. It
gives the available letters, the payoff rule and the aim of maximising Player
1's own score. It shows the player's last five meetings, with both choices and
the payoff in each, or says that the history is empty. It gives the next play
number and the sum of the payoffs still in memory. The model replies with one
letter in JSON. It never sees the grid you see.

## How a convention forms

Ashery, Aiello and Baronchelli paired agents at random, one meeting at a time.
In their experiments a convention formed when everyone consistently chose the
same name. Some letters won far more often than others across repeated runs,
even for models whose first choices showed no preference. With just two
letters, the pattern of remembered wins and losses could favour one by the
third meeting. Which name became the stronger convention depended on the model.

Here a round of 24 agents contains 12 meetings. Two such rounds make one
population round, or 24 meetings. To mark convergence, the harness borrows the
paper's test for a change of convention. It checks the last six complete
rounds. For a population of N agents, that window contains 3N meetings.
At least 95% of those meetings must be matches. The most frequently chosen
letter in that window names the convention, with pool order breaking a tie. The leading
share on the chart measures the fraction of all agents that currently
favour the most popular letter. A unanimous frame can appear before
agreement has lasted long enough to pass the test.

## What the recordings show

Every population in the paper used a single model. The mixed populations are
this lab's extension. We ran the open models locally with Ollama, without an
external API. The 24-agent Qwen run used `qwen3:4b` and settled on M. The
opening run gave six agents each to `llama4:scout`, `gpt-oss:20b`, `gemma4:e4b`
and `qwen3:32b`. All ten letters appeared in its first round. By its last
round all 24 agents chose R.

What if some players refuse to change? In the paper, agents committed to an
alternative entered a population with an established convention. The smallest
share needed to overturn it depended on the model and on which name was
established. The authors allowed 30 population rounds for most models. For
Llama-3-70B-Instruct they matched the observation window across the two names.
Measured thresholds ranged from 2% to 67%. The stronger convention was harder
to dislodge.

In our 32-agent recording, 24 model agents start with five remembered
successes on Q. The other eight always choose M. The population tipped.
By the end of the 24 recorded rounds, all 32 chose M. This gives one outcome
for a quarter committed. Measuring a threshold would take runs at other shares.

## Reading the grid

Each block stays with one agent. In **name** view its colour follows its latest
choice. Grey means it has yet to choose and has no starting convention. In
**family** view agents keep their model family's colour, and committed agents
have a colour of their own. The moving white frames mark the same meetings in
both views. **Names in play** counts distinct letters currently favoured.

Choose a recording with **Kernel preset**. The **synthetic example** uses
eight scripted agents. Changing the recording, colour view or rounds per
second starts the replay again. Slow it to follow individual meetings. Turn
off **Auto-cycle runs** to keep the last choices on screen.

## Further reading

Ariel Flint Ashery, Luca Maria Aiello and Andrea Baronchelli, *Emergent social
conventions and collective bias in LLM populations*.
[Science Advances 11 (20), eadu9368 (2025)](https://doi.org/10.1126/sciadv.adu9368).
[arXiv 2410.08948](https://arxiv.org/abs/2410.08948).
