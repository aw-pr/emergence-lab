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

P10 is `F, J, K, M, Q, R, T, W, X, Z`. All three configurations use a five-interaction memory and hold for up to six more rounds after convergence. The mixed population has six agents per model, in this order: `llama4:scout`, `gpt-oss:20b`, `gemma4:e4b`, `qwen3:32b`.

| Run | Model agents | Committed agents | Initial convention | Pool | Seed | Round cap | Estimated model time at cap |
| --- | --- | --- | --- | --- | ---: | ---: | ---: |
| `qwen3-4b-24` | 24 × `qwen3:4b` | None | None | P10 | 176001 | 60 | 8 min |
| `mixed-four-24` | 24 mixed | None | None | P10 | 176002 | 36 | 41 min |
| `mixed-four-committed-32` | 24 mixed | 8 × `M` (25%) | `Q` | `Q, M` | 176003 | 24 | 27 min |

Two harness rounds equal one population round of N pairwise interactions. The committed run follows one 25% minority for up to 12 population rounds. Estimating a tipping share would require runs at multiple shares.

## Replay and build

```sh
node tools/naming-game/replay.mjs --provider ollama \
  --recording tools/naming-game/recordings/qwen3-4b-24.json --round 0 --agent 0
node scripts/build-naming-game-recordings.mjs
node scripts/build-naming-game-recordings.mjs --check
```

Round and agent indices start at zero. Replay rebuilds the original prompt from the recording and uses the first attempt’s seed. The result includes the recorded name and the new name. A committed agent always replays its fixed name without a model call. The generator includes complete recordings and produces both a small index and the full replay data for the exhibit.

The recordings, configs and prompt are product material intended for the public mirror. They retain the game inputs, choices, timing and provenance. Model reasoning is discarded. The synthetic example is labelled in its title and metadata.
