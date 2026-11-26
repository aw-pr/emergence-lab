# Levin emergence demo: week plan sketch (w/c 2026-11-30)

**Status: approved by the operator on 2026-11-26 for the week of 30 Nov. The
card list below is a proposal: run design may re-cut it, and the contract-fit
notes have not yet been checked against the renderer.**

## The idea, from the operator's claude.ai chat (pasted 2026-11-26)

Put emergence demos inspired by Michael Levin on the operator's site, plus
"something about models and weights or multi models". The chat named five:

1. **Self-sorting arrays** (first build): sorting from each cell's point of
   view, no central controller. Arrays route around broken cells, mixed
   populations clump by algorithm, and the sort sometimes gets worse before it
   gets better.
2. **Neural cellular automata**: every cell runs the same tiny network, the
   shape grows, and it regrows when wiped.
3. **Weights as tissue**: "Train a small network in the browser, let visitors
   damage its weights with a brush, then watch it recover with more training."
4. **Multi-model naming game**: LLM agents ("Llama or others") pair off and
   converge on one word; groups develop biases no single model had; "the
   controlled, measurable version of what Moltbook shows in the wild".
5. **Model merging**: "Blend two fine-tuned models' weights ... harder to show
   live, but you could chart it."

Substack cannot run custom code inside a post, so each post carries a GIF
preview and links to a live page: `anthonywest.co.uk/labs/run#/<slug>`
(promotionem.uk is the same deployment with host-aware branding).

Sources (checked 2026-11-26):

- Zhang, Goldstein and Levin, *Classical sorting algorithms as a model of
  morphogenesis*, [arXiv 2401.05375](https://arxiv.org/abs/2401.05375).
- Mordvintsev, Randazzo, Niklasson and Levin, *Growing Neural Cellular
  Automata*, [Distill 2020](https://distill.pub/2020/growing-ca).
- Ashery, Aiello and Baronchelli, *Emergent social conventions and collective
  bias in LLM populations*, Science Advances 2025
  ([arXiv 2410.08948](https://arxiv.org/abs/2410.08948)).

## Shape: two engines, one harness

- **An in-browser trainable network** serves ideas 3 and 5. A small
  coordinate network learns to draw an image. The kernel lays out the output
  image and the weight matrices side by side in one grid, so the existing
  pointer brush (`applyImpulse`) damages weights directly and training carries
  on live. Merging takes two networks trained from one parent and blends their
  weights with a slider. Training is TypeScript, so no Python is needed.
- **A neural cellular automaton** serves idea 2. Its weights are trained
  offline on the Mac's GPU and shipped with provenance; the runtime is a
  WebGL2 kernel.
- **The naming game** runs offline on local open models through Ollama, then
  publishes a replay: a mixed population from four families (Llama 4,
  gpt-oss, Gemma 4, Qwen 3) at no API cost. The largest models cannot be loaded
  together, so the harness schedules them. Claude or GPT seats can be added on
  API keys if wanted.

| # | Demo | What the visitor does | Live or replay | Cards |
|---|---|---|---|---|
| 1 | **Self-sorting cells** | Watch rows sort themselves; freeze cells with the pointer; mix two policies and watch them clump | Live | S1, S2 |
| 3 | **Weights as tissue** | Watch a network learn to draw; brush away weights; watch the picture break and heal as training continues | Live | W1, W2 |
| 5 | **Merging** | Slide between two sibling networks and watch the picture morph, with a chart of each parent's loss along the path; unrelated parents blend badly | Live, charted | M1 |
| 2 | **Growing NCA** | Watch a shape grow from one cell; wipe part and watch it regrow | Live (shipped weights) | N1, N2, N3 |
| 4 | **Naming game** | Watch a mixed population of open models agree on a word; a committed minority tips it | Replay | L1, L2 |

Claude's reading, not the chat's: idea 5 merges small image networks, so it
can run live. Merging two fine-tuned LLMs, as the chat literally says, is a
far larger offline project; it is a stretch goal if the week has room.

### Cards

| Card | What it delivers | Visual (needs a look) |
|---|---|---|
| S1 | Sorting kernel: cell-view policies, frozen cells, mixed-policy arrays, measures in tests | no |
| S2 | Sorting presentation: views (value, policy, frozen), presets, essay | yes |
| P1 | Capture script: preset and deep link in, short GIF or MP4 out | no |
| I1 | Interface v1.4.0: an optional metrics hook so the lab can draw a small live chart (write-up, bump and commit first) | no |
| W1 | Trainable-network kernel: live training, weight brush, composite grid; tests show loss falls, damage raises it, training recovers it | no |
| W2 | Weights-as-tissue presentation: target images, presets, loss chart, essay | yes |
| M1 | Merge exhibit on W1's engine: shared-parent and unrelated pairs, blend slider, loss-along-path chart | yes |
| N1 | NCA training pipeline: train, export weights with provenance (seed, target hash, code commit) | no |
| N2 | NCA WebGL2 runtime with a CPU reference kernel for parity and fallback | yes |
| N3 | NCA exhibit: wipe brush, presets, essay | yes |
| L1 | Naming-game harness on Ollama, recorded runs, committed-minority run | no |
| L2 | Naming-game replay exhibit | yes |

12 cards.

### Fit with the kernel contract (v1.3.0)

- **Self-sorting fits unchanged.** Each grid row is an independent array. The
  channels are value, policy and frozen flag. `applyImpulse` freezes cells and
  `isComplete` triggers a reseed once every row is sorted.
- **Weights as tissue fits unchanged** with the composite grid. The kernel
  trains inside `step()`, which the contract allows.
- **Charts do not fit.** Three demos want one: sortedness over time (the
  paper's "worse before better"), loss over time, and loss along the merge
  path. That is the case for I1, done once and early.
- **NCA fits.** It is GPU-resident like `grayScottGpu.ts`, `sandpileGpu.ts` and
  `boidsGpu.ts`.

## Publishing workstream

- P1 serves every post.
- An essay per new sim (the lab's About pages), citing the paper.
- Substack drafts in the operator's voice, one per release.
- A lab release after each operator look, through the existing labs-only
  promo-flow path. Check first: four `/labs/run` e2e tests fail on promo-flow
  dev and `/labs/app/baked/index.json` returns 404 live (promo-flow
  `HANDOFF.md`).

## Day map

The operator's looks are the bottleneck, not tokens: one look per day. Only
the NCA waits on offline training, so it moves to later in the week.

| Day | Daytime (cards, then look) | Overnight |
|---|---|---|
| Fri 27 – Sun 29 (carding) | Decisions below; two spikes (PyTorch on the Mac GPU with one small NCA timed; one local model playing a few naming-game rounds); card and oracle S1, S2, P1, I1, W1, then the rest | none |
| Mon 30 | S1, S2; **look** | P1, I1 |
| Tue 1 | W1, W2; **look**; release sorting, post 1 | N1 |
| Wed 2 | M1; **look** | L1 (Ollama runs) |
| Thu 3 | N2, N3; **look** | none |
| Fri 4 | L2; **look** | Spare: emergence-viewer parity cards |
| Sat 5 – Sun 6 | Release the rest; essays, GIFs, posts 2–5; open the public-mirror PR (stop at the open PR); buffer, or the LLM-merging stretch | none |

## Decisions for the operator

1. **Which post?** The chat mentions adding the demo to "my post": an existing
   Substack post, or new posts, one per demo?
2. **Merging:** small image networks, live (recommended), or fine-tuned LLMs
   offline?
3. **Naming game seats:** local Ollama models only (recommended, no spend), or
   add Claude or GPT on API keys with a spend cap?
4. **Direction:** the repo is in the hone phase; adding sims needs the
   `CLAUDE.md` direction changed first.
5. **Targets:** which images the networks learn and the NCA grows. Original
   artwork (the Promotionem mark, a lab glyph) avoids third-party licences.
6. **NCA training home:** a folder inside emergence-lab (recommended: the day
   map is serial, so a sibling repo's extra Autometta setup buys no
   parallelism), or a sibling Python repo.
7. **Publish scope:** which new material stays private-tier (training logs,
   recorded naming-game transcripts) and which ships to the public mirror.

## Risks

- **Prior art:** a sorting-as-morphogenesis demo already exists
  (waveplate.github.io). Write the kernel from the paper and link to that demo;
  copy no code.
- **GPU contention:** NCA training and Ollama runs share the Mac's GPU with any
  verifier that times frames. Card 165's settle times degraded under load, so
  keep them apart.
- **Unmeasured:** NCA training time, and in-browser training speed on a phone.
  The spike and W1 report them.
