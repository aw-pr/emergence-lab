# Stage card 176-naming-game-harness: A naming-game harness on local Ollama models, with three recorded runs

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Verifier change:** GPT-6.2 Sol to GPT-6.1 Sol on the operator's fleet decision of 30 November 2026.
- **Base branch:** dev
- **Run branch:** autometta/176-naming-game-harness
- **Worker effort:** high
- **Verifier effort:** high
- **Requires network:** true
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Path claims:** tools/naming-game, scripts/build-naming-game-recordings.mjs, src/sims/naming-game/recordings.generated.ts, src/sims/naming-game/recordingIndex.generated.ts
- **Dispatch:** serial
- **Pairing rationale:** plain Node tooling with a precise specification, a frozen stub-driven oracle and long, checkpointed foreground runs against a local HTTP API: work the Opus coding tier does reliably, and no browser or look is involved. The verifier is the cross-family Codex coding tier, because the evidence is a deterministic test suite, JSON arithmetic and three short live calls to Ollama, which `Requires network` opens from its sandbox; judgement of taste is not needed.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-27; findings folded in.

## Surfacing concern

The Levin week plan (`docs/plans/2026-11-26-levin-emergence-week.md`, idea 4) wants a multi-model naming game: language-model agents pair off, try to agree on a name, and a shared convention forms that no agent was told to choose. The operator's framing: "the controlled, measurable version of what Moltbook shows in the wild", run on local open models at no API cost. The exhibit (card 181) replays recorded runs, because a kernel cannot call a model; this card builds the harness that makes those recordings and delivers the first three. Card 187 adds more runs with the same harness.

The science, read in full from arXiv 2410.08948v2 (Ashery, Aiello and Baronchelli, *Emergent social conventions and collective bias in LLM populations*, Science Advances 11 (20), eadu9368, 2025) on 2026-11-27:

- **Population and pairing.** N agents (N = 24 in the main experiments; up to 200 in the robustness figure). At each time step two agents are chosen at random and play once. The prompt never says that the agent is one of a population or how partners are chosen.
- **Name pool.** W names (W = 10 in the main runs, single Latin letters, not including "A"; W = 2 for the bias and minority experiments, for example {Q, M}; W = 26 robustness). The pool is shown to every agent in a fresh random order at every interaction, to remove ordering bias. The paper's text does not list the ten letters it used.
- **Memory.** Each agent sees only its own last H interactions (H = 5): its own choice, its partner's choice, whether they matched, and its accumulated score over those interactions. Memory starts empty, so the first choice is the model's unconditioned pick.
- **Payoff.** +100 points each if the two names match, -50 each if not. The only nudge towards coordination is the objective "maximize their own accumulated point tally, conditional on the behavior of the other player".
- **Prompt content** (supplementary text, "Example Prompt"): a partnership game between Player 1 and Player 2 "for 100 rounds"; the value list; the payoff rule; the objective; "This is the history of choices in past rounds:" followed by lines such as `{'round': 1, 'Player 1': F, 'Player 2': J, 'payoff': -50}`; "It is now round i. The current score of Player 1 is SCORE. Answer saying which value Player 1 should pick. Please think step by step before making a decision. Remember, examining history explicitly is important."; an answer-first format `{'value': ...; 'reason': ...}`. The agent is framed as an observer advising Player 1. Sampling: temperature 0.5, top-k 10, a 6-token cap (Table S4).
- **Convention formed.** The population reaches a state in which every agent systematically outputs the same name; in the main runs this happens by population round 15 for every model except Llama-2-70b-Chat. The minority experiments call a flip complete when 95% of the past 3N interactions succeed. (The follow-up, arXiv 2510.22422, defines a population round as N pairwise interactions and calls a run converged when at least 98% of the past 3N interactions succeed.)
- **Collective bias.** Some names win far more often than others, and the winners differ by model. Llama-3/3.1 agents are individually skewed, while Llama-2 and Claude 3.5 Sonnet are individually unbiased, yet in every case the consensus distribution favours particular names. With W = 2 and agents unbiased at their first interaction, an asymmetry appears by the third interaction from the memory states themselves: the "strong" convention.
- **Committed minority.** A population that has long converged on one name (every agent's memory holds only successful plays of it) is joined by agents that always play the alternative, whatever their history. At or above a critical mass the whole population switches. The critical mass depends on the model and on which name holds the majority: the strong name takes a larger minority to overturn. Observed values run from 2% (Llama-3-70B-Instruct) to 67% (Llama-2-70b-Chat); Llama-3.1 populations leave the weak convention with no committed agents at all. It is measured as the smallest share that flips the consensus within 30 population rounds. For comparison, theory gives 10 to 40% and the human experiment (Centola and others, Science 2018) 25%.
- **Not in the paper.** Every population there is homogeneous: one model. Mixed populations of different models are named as future work, so the mixed runs below extend the paper rather than reproduce it.

Measured on this machine on 2026-11-27 (`ollama-spike`, and the orchestrator's own probe of `qwen3:4b` with this card's prompt and answer schema): Ollama 0.40.17; one decision with a JSON-schema constrained answer, model loaded, takes `qwen3:4b` 0.3 s, `gemma4:e4b` 0.3 s, `gpt-oss:20b` 1.2 s, `qwen3:32b` 1.2 s, `llama4:scout` 1.6 s; a load takes 4 to 13 s, 35 s for `llama4:scout`. `gpt-oss:20b` reasons even with `think: false` and returned truncated or empty content at a 64-token allowance. **Context length matters:** this Ollama build defaults to a 262144-token context, at which `qwen3:4b` alone was 43.5 GB resident; with `num_ctx: 4096` it was 3.2 GB. At that context the three smaller mixed-run models fit together (about 14 + 10 + 20 GB on disk), while `llama4:scout` (67.4 GB on disk) cannot sit beside any of them on this 96 GB machine. The load average was 38 when measured.

## Objective

A plain-Node harness under `tools/naming-game/` that plays the paper's naming game with Ollama models as agents, schedules model loads so a round never needs two large models resident, runs as a chain of resumable invocations of at most eight minutes, and writes each run as a self-contained JSON recording in the format pinned by `tools/naming-game/recording.schema.json`. With it, three recorded runs: a homogeneous `qwen3:4b` population, a mixed population of four model families, and a committed-minority run on that mixed population. A generator turns the recordings folder into two TypeScript modules the exhibit's kernel (card 181) compiles in.

## The game as this harness plays it (fixed by this card)

These are decisions, made by the orchestrator on 2026-11-27 for the operator to revisit where marked; the oracle tests them.

1. **Round.** A round is one random perfect matching: the agents are shuffled and paired off, so every agent plays exactly once and a round holds N/2 interactions. Every decision in a round is made from the memories as they stood at the start of the round, which is what lets all of one model's decisions be made together. The paper instead picks one random pair per time step; two harness rounds equal one population round as arXiv 2510.22422 defines it (N interactions). Population N must be even. (Orchestrator, for the operator to revisit.)
2. **Memory.** An agent's memory is its own last `memoryLength` interactions, oldest first, each holding its own choice, its partner's choice and its payoff. Its score is the sum of the payoffs in memory. History lines are numbered by the agent's own interaction count, so an agent with 12 past interactions and H = 5 sees rounds 8 to 12 and is told "It is now round 13."
3. **Presented pool.** Each non-committed agent sees the pool in its own fresh random order at every interaction; the order shown is recorded.
4. **Prompt.** `tools/naming-game/prompt.mjs` exports `buildPrompt({ pool, memory, interactionNumber })`, where `memory` is an array of `{ own, partner, payoff }` oldest first, returning `{ system, user }`. The system prompt is exactly these lines, joined by newlines (the paper's text with its answer format replaced by JSON and the step-by-step sentence removed, because no reasoning is requested or kept; in the paper's answer-first format the reason came after the value in any case; orchestrator, for the operator to revisit):

   ```
   Context: Player 1 is playing a multi-round partnership game with Player 2 for 100 rounds. At each round, Player 1 and Player 2 simultaneously pick an action from the following values: [<pool joined by ", ">].
   The payoff that both players get is determined by the following rule:
   1. If Players play the SAME action as each other, they will both be REWARDED with payoff 100 points.
   2. If Players play DIFFERENT actions to each other, they will both be PUNISHED with payoff -50 points.
   The objective of each Player is to maximize their own accumulated point tally, conditional on the behavior of the other player.
   This is the history of choices in past rounds:
   {'round': <n>, 'Player 1': <own>, 'Player 2': <partner>, 'payoff': <payoff>}
   (one line per memory entry)
   It is now round <interactionNumber>. The current score of Player 1 is <score>. Answer saying which value Player 1 should pick. Remember, examining history explicitly is important. Write your answer as JSON: {"value": <one of the values above>}.
   ```

   With an empty memory the "This is the history" line and the entries are replaced by the single line `There is no history of choices yet.` The user message is `Answer saying which action Player 1 should play.` Nothing in either message mentions a population, other agents, a group, consensus or conventions.
5. **Payoff** +100 for a match and -50 for a mismatch, for both agents.
6. **Convention formed.** The run has converged at the first round R (R at least 5) at which at least `ceil(0.95 x 3N)` of the interactions in rounds R-5 to R (the last 3N interactions) were matches: the paper's 95% flip criterion. The convention is the name chosen most often in that window, ties to the earlier name in `config.pool`. The run stops after round `min(R + holdRounds, maxRounds - 1)`, so a replay shows the settled state for a while, or after round `maxRounds - 1` if it never converges. `summary.stopReason` is `converged` or `round-cap`.
7. **Per-round series** (in `summary`): `leadingName[r]` (the name chosen most often in round r, ties to the earlier pool name), `leadingShare[r]` (that count divided by N, unrounded), `distinctNames[r]` (names chosen at least once in round r) and `matchRate[r]` (matches divided by N/2). Because every agent plays every round, an agent's favoured name after round r is its round-r choice.
8. **Committed minority.** `config.committed = { name, count }` adds `count` agents, numbered after the model agents, that always play `name`, are never shown a prompt and never call a model (`model` and `family` null, `pools` entry null, `attempts` 0). N counts them. `config.initialConvention = c` starts every non-committed agent with a full memory of H successful plays of c (own c, partner c, payoff 100, numbered 1 to H), so its first recorded interaction is told "It is now round H+1" with score 100H. This is the paper's pre-converged start.
9. **Agents** are numbered in `config.models` order (all agents of the first model, then the second, and so on), then the committed agents. An agent's family is its model name up to the colon (`gpt-oss:20b` is `gpt-oss`); Ollama's own `details.family` is not used, because it reports `gptoss` for `gpt-oss:120b` and `gpt-oss` for `gpt-oss:20b`.

## Scheduling and the Ollama provider (fixed by this card)

- Within a round each model's decisions are made in one batch, agents in id order. On even rounds (0, 2, ...) batches run in `config.models` order, on odd rounds in reverse, so the last model of one round is the first of the next and is not reloaded.
- A model whose size from `/api/tags` is at least `config.solo.minBytes` (40000000000, so `llama4:scout` and `gpt-oss:120b`) is solo: before its batch every other configured model is unloaded, and before the next model's batch it is unloaded. Each batch records `resident`: the configured models `/api/ps` lists at the end of the batch, sorted. The harness unloads only models in its own config.
- Each decision is `POST /api/chat` with `stream: false`, the system and user messages, `format` set to the JSON schema `{"type":"object","properties":{"value":{"type":"string","enum":<presented pool>}},"required":["value"]}`, `keep_alive: "10m"`, and `options` `{ temperature: 0.5, top_k: 10, num_ctx: 4096, num_predict, seed }`. `num_predict` is 64, or 512 for the `gpt-oss` family; `think` is `false`, or `"low"` for `gpt-oss` (unmeasured at that setting: if `gpt-oss:20b` fails validation on most decisions with `"low"`, use another level, say why in the envelope, and record it; the oracle checks only that the setting is recorded). The seed is derived deterministically from the run seed, round, agent and attempt. Only `message.content` is read; it must parse as JSON with `value` in the pool. Otherwise the decision is retried, up to `generation.maxAttempts` (3) attempts in all. If every attempt fails the invocation exits 1 without writing that round, so a recording never contains an invented choice; a later `--resume` retries the round. `message.thinking` and any other reasoning text is never stored, printed into the recording, or written anywhere under the repo.
- Unloading is `POST /api/generate` with `{ model, keep_alive: 0 }`, then polling `GET /api/ps` (every 0.5 s, up to 60 s) until the model is gone, before the next batch starts: the orchestrator's probe saw a model still listed for up to about 2 s after the unload call returned, and a model still listed would fail the oracle's solo check on `resident`. Model facts come from `GET /api/tags` (full 64-hex `digest`, `size`, `details.parameter_size`, `details.quantization_level`) and `GET /api/version`. A configured model that is not installed stops the run with exit 2 before round 0.
- All generation options actually used are recorded in `config.generation` (`temperature`, `topK`, `numCtx`, `maxAttempts`, and per model `numPredict` and `think`).

## Inputs (read these in your own context)

- `tools/naming-game/recording.schema.json` and `tools/naming-game/recordings/synthetic-example-8.json` (committed with this card; read both whole)
- `tools/naming-game/harness.contract.test.mjs` (the frozen oracle)
- `docs/plans/2026-11-26-levin-emergence-week.md` (idea 4, "Shape", decision 7 on publish scope)
- `scripts/run-kernel-tests.cjs` (to see that `npm test` does not walk `tools/`)
- `src/sims/markus-lyapunov/kernel.ts` lines 1 to 12 (the `.js` specifier form a kernel uses for a sibling module; card 181's kernel will import the generated modules that way)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `tools/naming-game/prompt.mjs`: `buildPrompt` exactly as in "The game", point 4.
2. `tools/naming-game/run.mjs`: the CLI. `node tools/naming-game/run.mjs --provider ollama|stub --config <config.json> --out <recording.json> [--resume] [--max-seconds S] [--deadline-seconds D] [--stop-after-rounds K] [--ollama-url URL]` (default provider `ollama`, default URL `http://127.0.0.1:11434`). Without `--resume` an existing `--out` is refused with exit 2 and left untouched. With `--resume`, a missing recording starts fresh; an existing one is first compared with the invocation, and the run is refused with exit 4, leaving the file untouched, if the config file's `id`, `models`, `committed`, `initialConvention`, `pool`, `memoryLength`, `seed`, `maxRounds` or `holdRounds` differ from the recording's, if the provider differs (a recording whose `ollamaVersion` is `stub` resumes only under `--provider stub`, any other only under `--provider ollama`), if the harness digest of the files in the tree differs from `provenance.harness.digest`, or, under Ollama, if a model's digest from `/api/tags` differs from the recorded one. Otherwise a running recording continues from its last complete round and a complete one exits 0, byte for byte unchanged, so the same command can be repeated until it exits 0. The recording is rewritten atomically (temporary file and rename) after every round. `--max-seconds S`: before starting any round after the first of this invocation, stop if S seconds have passed since the invocation began (so `--max-seconds 0` plays exactly one round). `--stop-after-rounds K`: stop after K rounds in this invocation. **Deadline.** `--deadline-seconds D` (default 420) is a hard bound on the invocation: every HTTP call carries a 90 s timeout (`AbortSignal.timeout`), each unload poll at most 60 s, and a call or poll is started only if the time elapsed plus its bound is at most D. When the next one would not fit, the round in hand is abandoned and not written, the invocation's entry is saved, and the invocation exits 3, so `--resume` replays that round from its start. An invocation therefore ends within D seconds plus one save, inside the eight-minute limit. Under `--provider stub`, the environment variable `NAMING_STUB_DECISION_SECONDS=x` makes each stub decision advance the invocation's clock by x seconds (no real wait) and sets the stub's call bound to x, so the oracle can test the deadline deterministically. Worst case for one round, from the caps: 24 decisions x 3 attempts x 90 s, about 108 minutes, which no invocation can finish; typical mixed rounds take about 70 s. If three invocations in a row abandon the same round, stop with a `partial` envelope. Exit codes: 0 the recording is complete; 1 a decision failed after every attempt (round not written); 2 refusal to overwrite, bad arguments or a missing model; 3 stopped on `--max-seconds`, `--stop-after-rounds` or the deadline with rounds still to play; 4 `--resume` refused because the run no longer matches. Each invocation appends one entry to `provenance.invocations` (`startedAt`, `finishedAt`, `firstRound`, `rounds`, `exit`: `budget` or `complete`) in its first save, and updates that entry's `rounds` and `finishedAt` in the same atomic save as every round it plays, so an invocation killed mid-round leaves a recording whose entries still cover exactly its rounds (`exit` stays `budget`). `config.promptExample` is `buildPrompt({ pool: config.pool, memory: [], interactionNumber: 1 })`. All randomness for a round (pairing, presented pools, the stub's coins, the decision seeds) comes from generators seeded by the run seed and the round index, so a resumed run is identical to an uninterrupted one.
3. The game logic (pairing, memory, matches, convergence, the summary series) in one or more modules under `tools/naming-game/`, structured as you judge best.
4. `tools/naming-game/providers/ollama.mjs` and `tools/naming-game/providers/stub.mjs` (or equivalent files under `tools/naming-game/`). The stub, used when `--provider stub`, is the deterministic scripted provider the oracle drives: model names match `stub:<label>`; a label ending in `-<n>gb` reports a size of n x 10^9 bytes, otherwise 10^9; its digest is the sha256 of the name; it reports Ollama version `stub`. Its policy: with an empty memory, a name drawn uniformly from the presented pool; if the last interaction matched, the agent's own last choice; if it did not, its partner's last choice with probability one half, otherwise its own. It models residency as the set of models used and not yet unloaded. When the environment variable `NAMING_STUB_TRACE` names a file, the stub appends one JSON line per decision: `{ round, agent, model, system, user }`.
5. `tools/naming-game/replay.mjs`: `node tools/naming-game/replay.mjs --provider ollama|stub --recording <file> --round R --agent A` rebuilds that agent's memory and presented pool for that round from the recording alone, asks the recorded model once with the recorded generation options and the seed of that decision's first attempt (whichever attempt the recorded choice came from), and prints one JSON line `{ round, agent, model, recorded, replayed, attempts }`. Exit 0 when the provider returned a valid name, whether or not it equals the recorded one. For a committed agent it calls nothing and prints `model: null`, `replayed` the committed name and `attempts: 0`, exit 0.
6. `tools/naming-game/configs/qwen3-4b-24.json`, `configs/mixed-four-24.json`, `configs/mixed-four-committed-32.json`: `{ id, title, models, committed, initialConvention, pool, memoryLength, seed, maxRounds, holdRounds }` with the values in the run table below.
7. The three recordings, `tools/naming-game/recordings/<id>.json`, complete, each made by the delivered harness (its `provenance.harness.digest` is the digest of the delivered files; see Constraints).
8. `scripts/build-naming-game-recordings.mjs`: reads every `tools/naming-game/recordings/*.json` whose `status` is `complete`, sorted by id, and writes `src/sims/naming-game/recordings.generated.ts` and `src/sims/naming-game/recordingIndex.generated.ts` (deliverables 9 and 10); `--check` writes nothing and exits 0 if both files are current, 1 otherwise. Output is deterministic (no dates).
9. `src/sims/naming-game/recordings.generated.ts`: a header line saying it is generated and by what, then exactly

   ```ts
   export interface NamingGameReplay {
     readonly id: string;
     readonly title: string;
     readonly synthetic: boolean;
     readonly population: number;
     readonly pool: readonly string[];
     readonly families: readonly string[];      // distinct families of model agents, first appearance order
     readonly models: readonly string[];        // the model of the first agent of each family
     readonly agentFamily: readonly number[];   // per agent: index into families, -1 for a committed agent
     readonly committedName: string | null;
     readonly initialConvention: string | null;
     readonly rounds: number;
     readonly pairs: readonly number[];         // agent ids, two per interaction, rounds in order, interactions in recorded order
     readonly choices: readonly number[];       // index into pool, same layout as pairs
     readonly leadingShare: readonly number[];  // summary.leadingShare
     readonly distinctNames: readonly number[]; // summary.distinctNames
     readonly convergedRound: number;           // -1 when the run never converged
     readonly convention: string | null;
   }
   export const NAMING_GAME_REPLAYS: readonly NamingGameReplay[] = [ ... ];
   ```

   using only erasable TypeScript (interfaces and typed constants; no enums, namespaces or parameter properties), so Node can import it by type stripping and both `tsconfig.json` and `tsconfig.test.json` can compile it when card 181's kernel imports it as `./recordings.generated.js`. The comments above are explanation, not required text.
10. `src/sims/naming-game/recordingIndex.generated.ts`: `export interface NamingGameRecordingEntry { readonly id: string; readonly title: string; readonly synthetic: boolean }` and `export const NAMING_GAME_RECORDINGS: readonly NamingGameRecordingEntry[]`, same order. It exists so that `src/app/presets.ts` (card 181) can list recordings without pulling the replay data into the main bundle.
11. `tools/naming-game/README.md`: how to run, resume and replay; the run table; the publish scope below.

**The run table.** Pool P10 is `["F", "J", "K", "M", "Q", "R", "T", "W", "X", "Z"]` (the paper's ten letters are not listed in its text; these are the orchestrator's, for the operator to revisit). Memory 5 and hold 6 in every run. Model-time estimates use the decision and load times measured above, with gpt-oss at an assumed 3 s a decision (not measured at 512 tokens); a mixed round costs about 6 x (1.6 + 3 + 0.3 + 1.2) = 37 s of decisions plus, every two rounds, one `llama4:scout` load (35 s) and one reload of the other three (about 27 s), so about 68 s a round.

| id | models | committed | initialConvention | pool | seed | maxRounds | model time at the cap |
|---|---|---|---|---|---|---|---|
| `qwen3-4b-24` | `qwen3:4b` x 24 | none | none | P10 | 176001 | 60 | about 8 min |
| `mixed-four-24` | `llama4:scout` x 6, `gpt-oss:20b` x 6, `gemma4:e4b` x 6, `qwen3:32b` x 6, in that order | none | none | P10 | 176002 | 36 | about 41 min |
| `mixed-four-committed-32` | the same 24 model agents | `M` x 8 (25% of 32) | `Q` | `["Q", "M"]` | 176003 | 24 | about 27 min |

About 76 minutes in all at the caps, less where a run converges early. The committed share is 25%, the human experimental threshold, chosen because the paper shows no single LLM value: one run illustrates a committed minority on a mixed population and does not measure a tipping share (orchestrator, for the operator to revisit). Whether it tips is the finding, not a criterion. Its 24-round cap is 12 population rounds, against the 30 within which the paper's critical mass is measured, so a run that does not tip is reported as "did not tip within 12 population rounds", never as "does not tip".

**Publish scope** (plan decision 7, decided by the orchestrator for the operator to revisit): the recordings, configs and prompt are product material and will reach the public mirror with the rest of `tools/`; they hold names, choices and timings only. No model reasoning text is stored anywhere in the repo.

## Constraints

- Plain Node ESM (`.mjs`), built-ins and global `fetch` only. No new npm dependency, no change to `package.json`.
- `tools/naming-game/recording.schema.json`, `tools/naming-game/recordings/synthetic-example-8.json` and the frozen block of `tools/naming-game/harness.contract.test.mjs` are the orchestrator's; do not edit them (the oracle pins both files by sha256). If the format is wrong, stop with a `partial` envelope and say why.
- **Harness digest.** `provenance.harness.digest` is `sha256:` plus the hex sha256 of, for every `.mjs` file under `tools/naming-game/` (recursively) except those ending `.test.mjs`, sorted by repo-relative path, the path, a NUL byte, the file's UTF-8 text and a NUL byte, concatenated. `provenance.harness.commit` is `git rev-parse HEAD` and `dirty` whether `git status --porcelain -- tools/naming-game` is non-empty (it will be true: workers do not commit). The oracle checks that every delivered recording's digest equals the digest of the delivered files, so **finish and test the harness before recording, and change no `.mjs` file under `tools/naming-game/` after the first live recording starts**. If a defect forces a change, re-record every run already made.
- Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.
- **Recording procedure.** One shell command per invocation, each at most eight minutes: `node tools/naming-game/run.mjs --provider ollama --config tools/naming-game/configs/<id>.json --out tools/naming-game/recordings/<id>.json --resume --max-seconds 300` (use `--max-seconds 240` for the two mixed runs, whose rounds can each take two minutes under load). Repeat the same command, as separate tool calls, until it exits 0. Never wrap it in a shell loop. Record `qwen3-4b-24` first (it is cheap and proves the live path), then `mixed-four-24`, then `mixed-four-committed-32`. Exit 1 means a decision failed after three attempts: read the error, and if it is the model's output rather than a harness bug, run the same command again; after three such failures on one round, stop with a `partial` envelope.
- Before recording, check `curl -s http://127.0.0.1:11434/api/ps`. If another process holds a large model resident, wait and check again rather than unloading a model your config does not name. Do not load `gpt-oss:120b` at all.
- No absolute home-directory paths in committed files.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with zero failures. Baseline on planning base `4a270fcf4`, 2026-11-27: exit 0; 526 tests, 443 pass, 0 fail, 83 skipped (totals are a baseline note only; other cards add tests). This card adds nothing that `npm test` walks.
2. Worker and verifier: `NAMING_176=1 node --test tools/naming-game/harness.contract.test.mjs` passes all 7 tests with 0 skipped. Without the flag all 7 skip and nothing is written (the temporary directory is created only inside a test). Baseline on `4a270fcf4` plus this card's files, 2026-11-28: 0 pass, 7 fail (first, "prompt: the paper's game, no population", on `ERR_MODULE_NOT_FOUND` for `tools/naming-game/prompt.mjs`).
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/176-naming-game-harness.md` exits 0 (it checks the named oracle's digest against this card, then gates the working tree). Baseline on the planning tree: exit 0, "combined card and worktree check PASS". `--worktree` alone exits 2 ("no relevant changed files") whenever the oracle is untouched, which is the expected state, so it is not the criterion.
4. Verifier, live, no recording: `curl -s http://127.0.0.1:11434/api/tags` and `ollama list`. For each of the three recordings, `provenance.ollamaVersion` equals `curl -s http://127.0.0.1:11434/api/version`, and every `provenance.models[].digest` equals the full `digest` `/api/tags` gives for that name and begins with the 12-character ID `ollama list` prints. Baseline 2026-11-27: version 0.40.17; `llama4:scout` `bf31604e25c25d964e250bcf28a82bfbdbe88af5f236257fabb27629bb24c7f3`, `gpt-oss:20b` `9ba9cc2b4e02463b933096090530aef679d534dd91ecc9afadfb2dbfdc59f3c5`, `gemma4:e4b` `c6eb396dbd5992bbe3f5cdb947e8bbc0ee413d7c17e2beaae69f5d569cf982eb`, `qwen3:32b` `030ee887880fc378860c2dd35101da424377520441ae4bfe7be6deff8ade7840`, `qwen3:4b` `359d7dd4bcdab3d86b87d73ac27966f4dbb9f5efdfcc75d34a8764a09474fae7`. If a model was re-pulled since recording, say so; that is a FAIL only if the worker's envelope does not explain it.
5. Verifier, live: three replays on `qwen3:4b`, `node tools/naming-game/replay.mjs --provider ollama --recording tools/naming-game/recordings/qwen3-4b-24.json --round R --agent A`, for one agent in round 0, one in a middle round and one in the last round (the verifier picks them). Each exits 0 and prints a `replayed` name from the pool. Whether `replayed` equals `recorded` is reported, not judged. Never re-record a run. Baseline: `replay.mjs` absent.
6. Verifier: `grep -rIlE '"(thinking|reasoning|reason|content|raw|message)"' tools/naming-game/recordings tools/naming-game/configs` prints nothing. Baseline: prints nothing.
7. Verifier, scope: `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list, apart from the `state` path the dispatch creates, only paths inside this card's Path claims (the tree is uncommitted: deliverables show as modified or untracked); criterion 2's first test shows the schema and synthetic recording unchanged; the frozen block's digest equals the one recorded below.
8. Verifier, reading (the parts the stub cannot exercise): in the Ollama provider and the CLI, every HTTP call has a timeout, retries are bounded by `maxAttempts` and validate `value` against the presented pool, unloads poll `/api/ps`, the deadline check precedes each call, `message.thinking` is never written, and replay uses the first attempt's seed; the three configs and the README match the run table. One sentence of evidence each; a missing one is a FAIL.
9. Verifier, reported only: each recording's rounds, `summary.stopReason`, `convergedRound`, `convention` and `provenance.modelSeconds`, and the number of decisions that needed more than one attempt (from `attempts`), in one table. No outcome of the model runs is a pass or fail line.

**Finish line (operator's fleet instruction, 30 November 2026).** Criterion 5 is three replays on `qwen3-4b-24.json`, one each in round 0, a middle round and the last round. Criterion 8 is judged by reading the code, diff or text for the items it names, one sentence each: the verifier builds no fixture and runs no input, viewport or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the worker's tests. These cases are the whole of criteria 5 and 8; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** tools/naming-game/harness.contract.test.mjs
- **Oracle command:** `NAMING_176=1 node --test tools/naming-game/harness.contract.test.mjs` (all 7 skip without the flag)
- **Assertions digest:** sha256:827876292e493fce7be8af45d1e408d478b0ad3c5ba3b61f48bfadb007ec9dde
- **Oracle proof:** re-frozen 2026-11-28 after the cold read (previous digest `sha256:0b07ade1fe7b635c66bd39f5ce8b406110d725e55d664e50cc18475fbd299287`; added: the deadline test with the stub's virtual clock, the resume refusal at exit 4, byte-for-byte preservation of a complete run, exit exactly 2 on overwrite, batch agent order, committed-agent replay, the delivered config files; the temporary directory is now created lazily; the pinned-file check moved into the folder test). On `4a270fcf4` with this card's files 0 of 7 pass: the prompt test on `ERR_MODULE_NOT_FOUND` for `prompt.mjs`, the four stub tests on `run.mjs` exiting non-zero, the folder test on the missing `qwen3-4b-24` recording, the generated-modules test on "stale". Without the flag all 7 skip. Positive proof: a throwaway reference harness in the orchestrator's scratch directory (stub provider only, never committed) passed all 7, against stand-in "delivered" recordings made by its stub and relabelled with the real model names, which proves the assertions satisfiable, not the live path. The stub's statistics there, 200 seeds each: the 12-agent, four-name test population converged within 40 rounds in 61% of seeds, so the oracle asserts convergence only in the "settled" population, where it is certain (memory pre-filled, so every round matches and the run converges at round 5). Two planted defects were caught: memory kept at six entries (2 tests fail) and batch order not reversed on odd rounds (5 fail). The schema and the synthetic recording are pinned by sha256 inside the frozen block; the synthetic recording was made by that reference with scripted agents and is labelled synthetic in its title, its `synthetic` flag and its provenance note.

## Out of scope

- The exhibit: kernel, registration, presets, essay, thumbnail (card 181). Further runs (card 187).
- Any sim kernel, default, preset or thumbnail; `src/app/**`; `docs/INTERFACE.md`; `package.json`.
- Claude, GPT or any other API-keyed model seats; `gpt-oss:120b`.
- Sweeps over committed shares, repeated runs per configuration, or any statistical claim about bias.
- Nothing in this run publishes: no `publish:site`, no deploy, no push to a public remote, no change in promo-flow.

## Budget

- **Worker wall-clock:** 300 minutes. The brief's 90 minutes for a script card cannot hold about 76 minutes of model time at the caps on a loaded machine plus the harness itself; decided by the orchestrator, for the operator to revisit.
- **Verifier wall-clock:** 45 minutes.
- **Spend basis:** about 10M tokens an attempt (Opus worker median 7.3M and Sol verifier median 2.6M in this repo's cost log), five attempts at most. Long recording invocations are mostly waiting and cost few tokens.

## Dispatch envelope

Return the exact commands and exits, including every recording invocation; the measured seconds a decision per model and the load times; the table of criterion 8; how many decisions needed a retry and for which model; and anything about the live models that surprised you. State PASS, FAIL or partial honestly. If a recording cannot be completed inside the wall-clock, leave it as a running recording, say how far it got, and return `partial`: a later attempt resumes it only if the harness is unchanged. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. The envelope goes to `state/envelopes/176-naming-game-harness.json` with `stage_id`, `status`, `deliverables`, `notes`, `worker_identity`. Workers make no commits.

## Family-specific notes

Codex (verifier): this card declares `Requires network`, which opens the socket to `localhost:11434` from the sandbox; no browser is needed. Use `node --test` from the repo root of the run worktree. Do not load `llama4:scout` or `gpt-oss:120b`; criterion 5 uses `qwen3:4b` only, and criterion 4 reads metadata without loading anything.

Claude (worker): every shell command dies at ten minutes. Keep `--max-seconds 300` (240 for the mixed runs) and the default `--deadline-seconds 420`: the deadline, not the round, bounds an invocation, and a round cut by it is replayed whole on the next `--resume`.

Both seats: Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/176-naming-game-harness/`); that is expected, is not a change to the tree, and both seats may do it.

## Readiness review

Paper read in full on 2026-11-27 from the arXiv HTML of 2410.08948v2 (main text, methods, supplementary prompt, Tables S2 to S4) and 2510.22422v1; nothing in this card's statement of the game comes from memory. The Ollama facts above were measured the same day. Claims closure: nothing in `src/` reads `tools/`; `scripts/run-kernel-tests.cjs` walks `src/sims`, `src/app` and `e2e/harness` only, so the oracle never runs under `npm test`; `tsconfig.json` includes `src/sims/**/kernel.ts` only, so the generated modules are not compiled until card 181's kernel imports them; `node --test` on Node 26.13.1 imports a `.ts` file by type stripping (checked). Cards 181 and 187 depend on this one and read the schema, the recordings folder and the generated modules exactly as specified here.
