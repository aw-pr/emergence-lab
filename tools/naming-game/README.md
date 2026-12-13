# Naming game

Local Ollama models play a partnership game. Each round pairs the population at random. An agent sees its own recent choices, its partners’ choices and the payoffs from those interactions. Models take turns in batches, with the order reversed on alternating rounds. The harness unloads other configured models before running a solo model of at least 40 GB.

## Run and resume

Use Node with global `fetch` and a running Ollama server. Check `ollama list` for the configured tags and `curl -s http://127.0.0.1:11434/api/ps` for resident models. Wait if another workload has a large model resident.

```sh
node tools/naming-game/run.mjs --provider ollama \
  --config tools/naming-game/configs/qwen3-4b-24.json \
  --out tools/naming-game/recordings/qwen3-4b-24.json --resume --max-seconds 300
```

Use `--max-seconds 240` for either mixed run. Repeat the same foreground command when it exits 3. The soft time limit is checked between rounds. The hard deadline defaults to 420 seconds and can discard an unfinished round. `--stop-after-rounds K` limits rounds per invocation. A resume checks the run inputs, provider, harness digest and installed model digests. It replays an interrupted round from its start and preserves a complete recording byte for byte. Without `--resume` an existing output is refused.

| Exit | Meaning |
| --- | --- |
| 0 | Complete |
| 1 | Run error, including a decision that exhausted its attempts |
| 2 | Invalid input, existing output without `--resume`, or missing model |
| 3 | Invocation paused with rounds still to play |
| 4 | Resume refused because the run inputs or digests changed |

For a deterministic local test, use `--provider stub` with `stub:<label>` model names in a separate config and write the output outside `recordings/`. Use `--ollama-url` to override the default Ollama address, `http://127.0.0.1:11434`.

## Run table

P10 is `F, J, K, M, Q, R, T, W, X, Z`. All configurations use a five-interaction memory and hold for up to six more rounds after convergence. The mixed population has six agents per model, in this order: `llama4:scout`, `gpt-oss:20b`, `gemma4:e4b`, `qwen3:32b`.

Model time is the measured `provenance.modelSeconds` for saved rounds, including their loads; it excludes work discarded when an invocation reaches its deadline. Digests are full Ollama model digests. The mixed recordings retain each model's digest in their provenance.

| Run | Model agents | Committed agents | Initial convention | Pool | Seed | Round cap | Model time (s) | Model digest |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | --- |
| `qwen3-4b-8` | 8 × `qwen3:4b` | None | None | P10 | 187001 | 60 | 166.853 | `359d7dd4bcdab3d86b87d73ac27966f4dbb9f5efdfcc75d34a8764a09474fae7` |
| `qwen3-4b-24` | 24 × `qwen3:4b` | None | None | P10 | 176001 | 60 | 613.487 | `359d7dd4bcdab3d86b87d73ac27966f4dbb9f5efdfcc75d34a8764a09474fae7` |
| `qwen3-4b-48` | 48 × `qwen3:4b` | None | None | P10 | 187002 | 60 | 1482.830 | `359d7dd4bcdab3d86b87d73ac27966f4dbb9f5efdfcc75d34a8764a09474fae7` |
| `qwen3-4b-96` | 96 × `qwen3:4b` | None | None | P10 | 187003 | 60 | 2852.887 | `359d7dd4bcdab3d86b87d73ac27966f4dbb9f5efdfcc75d34a8764a09474fae7` |
| `llama4-scout-24` | 24 × `llama4:scout` | None | None | P10 | 187004 | 30 | 1676.008 | `bf31604e25c25d964e250bcf28a82bfbdbe88af5f236257fabb27629bb24c7f3` |
| `gpt-oss-20b-24` | 24 × `gpt-oss:20b` | None | None | P10 | 187005 | 30 | 1144.138 | `9ba9cc2b4e02463b933096090530aef679d534dd91ecc9afadfb2dbfdc59f3c5` |
| `gemma4-e4b-24` | 24 × `gemma4:e4b` | None | None | P10 | 187006 | 30 | 329.579 | `c6eb396dbd5992bbe3f5cdb947e8bbc0ee413d7c17e2beaae69f5d569cf982eb` |
| `mixed-four-24` | 24 mixed | None | None | P10 | 176002 | 36 | 2439.252 | See recording provenance |
| `mixed-four-committed-32` | 24 mixed | 8 × `M` (25%) | `Q` | `Q, M` | 176003 | 24 | 1290.698 | See recording provenance |

The three new `qwen3:4b` runs use one build, and their full digests match card 176's `qwen3-4b-24` digest shown beside them. The four-size series shares P10, memory 5, hold 6, no committed agents, no initial convention and the 60-round cap; only population and seed differ in the game configuration.

These are single live recordings per configuration. They illustrate different populations and models; they do not estimate convergence probabilities, collective bias or a threshold size, and do not reproduce the follow-up paper's W = 2 experiments.

| New run | Rounds | Stop reason | Converged round (zero-based) | Convention | Model time (s) | Decisions needing more than one attempt |
| --- | ---: | --- | ---: | --- | ---: | ---: |
| `qwen3-4b-8` | 39 | `converged` | 32 | `X` | 166.853 | 0 |
| `qwen3-4b-48` | 60 | `round-cap` | None | None | 1482.830 | 0 |
| `qwen3-4b-96` | 60 | `round-cap` | None | None | 2852.887 | 0 |
| `llama4-scout-24` | 30 | `round-cap` | None | None | 1676.008 | 0 |
| `gpt-oss-20b-24` | 27 | `converged` | 20 | `Q` | 1144.138 | 0 |
| `gemma4-e4b-24` | 30 | `round-cap` | None | None | 329.579 | 0 |

Measured mean seconds per decision, excluding the batch-reported load time, are 0.528, 0.513 and 0.494 for the 8-, 48- and 96-agent Qwen runs; 2.275 for Llama4 Scout; 1.755 for GPT OSS 20B; and 0.452 for Gemma4 E4B. GPT OSS used the unchanged harness defaults of 512 tokens and `think: "low"`; the other models used 64 tokens and `think: false`. These means cover saved decisions only, including any retries, rather than a separate benchmark.

Two harness rounds equal one population round of N pairwise interactions. Each Qwen cap is 30 population rounds; each other new run's cap is 15 population rounds. The committed run follows one 25% minority for up to 12 population rounds. Estimating a tipping share would require runs at multiple shares.

## Replay and build

```sh
node tools/naming-game/replay.mjs --provider ollama \
  --recording tools/naming-game/recordings/qwen3-4b-24.json --round 0 --agent 0
node scripts/build-naming-game-recordings.mjs
node scripts/build-naming-game-recordings.mjs --check
```

Round and agent indices start at zero. Replay rebuilds the original prompt from the recording and uses the first attempt’s seed. The result includes the recorded name and the new name. A committed agent always replays its fixed name without a model call. The generator includes complete recordings and produces both a small index and the full replay data for the exhibit.

The recordings, configs and prompt are product material intended for the public mirror. They retain the game inputs, choices, timing and provenance. Model reasoning is discarded. The synthetic example is labelled in its title and metadata.
