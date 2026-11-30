# Stage card 187-naming-game-group-sizes: Recorded naming-game runs at three more population sizes and one per model family

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Verifier change:** GPT-6.2 Sol to GPT-6.1 Sol on the operator's fleet decision of 30 November 2026.
- **Base branch:** dev
- **Run branch:** autometta/187-naming-game-group-sizes
- **Worker effort:** high
- **Verifier effort:** high
- **Requires network:** true
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Depends on:** 176-naming-game-harness
- **Dispatch:** serial
- **Pairing rationale:** the harness exists; this card is careful operation of it (six configurations, long checkpointed foreground runs, provenance) plus a regenerated data module, which the Opus coding tier does reliably without a frontier seat. The verifier is the cross-family Codex coding tier: the evidence is a deterministic test, JSON arithmetic, metadata reads and two short live calls to Ollama through Requires network; no look is judged.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-27; findings folded in.

## Surfacing concern

Card 176 (`docs/stages/176-naming-game-harness.md`) builds the naming-game harness and records three runs: `qwen3-4b-24` (homogeneous, 24 agents), `mixed-four-24` and `mixed-four-committed-32`. The follow-up paper by the same group, Flint, Aiello, Pastor-Satorras and Baronchelli, *Group size effects and collective misalignment in LLM multi-agent systems* (arXiv 2510.22422v1, read in full on 2026-11-27), shows that population size is not a neutral parameter:

- With W = 2 word pairs and homogeneous populations, the probability of converging on one particular ("strong") word grows with N until, above a threshold that depends on the model and the pair (from N = 2 to about N = 10^4), the outcome is deterministic.
- Small populations collapse to consensus within a few population rounds, driven by early fluctuations, so the outcome mirrors individual bias; intermediate sizes show heavy-tailed consensus times; large ones converge at a characteristic time, as a mean-field theory predicts.
- Interaction can amplify an individual bias, create one from neutral agents, or reverse it, and the direction differs between models (for {her, his}, Qwen and Phi populations converge on "her", GPT and Llama on "his").
- Its methods differ from a live run: policies are extracted from next-token logits for every memory state and then sampled, which is what makes N = 10^4 affordable; a population round is N interactions; a run converges when at least 98% of the past 3N interactions succeed.

This card adds live recordings with the same harness at three more population sizes (with card 176's 24 agents, four sizes on one model) and one homogeneous run for each installed model family card 176 did not already run alone, so the exhibit (card 181) can show the same game at different scales and with different models. One live run per configuration illustrates; it cannot estimate a convergence probability, a collective bias or a threshold size, and nothing here claims to reproduce 2510.22422.

Installed on 2026-11-27 (`ollama list`): `llama4:scout`, `gpt-oss:20b`, `gpt-oss:120b`, `gemma4:e4b`, `qwen3:1.7b`, `qwen3:4b`, `qwen3:32b`, plus models outside the four families the plan names (`qwen2.5`, `qwen3-coder`, embedding models and local aliases). Measured decision times with a model loaded: `qwen3:4b` and `gemma4:e4b` 0.3 s, `gpt-oss:20b` 1.2 s at a 64-token allowance (card 176 gives it 512 and `think: "low"`; not measured at that setting), `llama4:scout` 1.6 s; loads 4 to 13 s, 35 s for `llama4:scout`.

## Objective

Six more complete recordings in `tools/naming-game/recordings/`, each made by card 176's harness unchanged, with provenance, and the two generated replay modules rebuilt so every recording is in them.

## Inputs (read these in your own context)

- `docs/stages/176-naming-game-harness.md` (the game, scheduling, the CLI, the recording procedure, the harness digest rule)
- `tools/naming-game/recording.schema.json`
- `tools/naming-game/group-sizes.contract.test.mjs` (the frozen oracle)
- The README and the configs card 176 delivers under `tools/naming-game/` (read them on the run tree; they do not exist on the planning base)

Do not read anything else unless you need to; keep your context lean.

## Intended path claims

tools/naming-game/configs, tools/naming-game/recordings, tools/naming-game/README.md, src/sims/naming-game/recordings.generated.ts, src/sims/naming-game/recordingIndex.generated.ts

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. Six configs, `tools/naming-game/configs/<id>.json`, with the values in the run table (titles are yours, plain words, naming the model and the population).
2. Six complete recordings, `tools/naming-game/recordings/<id>.json`, made with `--provider ollama` by the harness exactly as card 176 delivered it.
3. `src/sims/naming-game/recordings.generated.ts` and `src/sims/naming-game/recordingIndex.generated.ts`, rebuilt by `node scripts/build-naming-game-recordings.mjs` after the last recording completes. Run it whether or not card 181 has landed. If 181 has landed, its kernel's `recording` options and its presets are built from these two modules, so the six runs appear in the exhibit with no other edit; say in the envelope whether it had landed.
4. `tools/naming-game/README.md`: the six runs added to its run table, with the model time each took and each run's model digest (and `qwen3-4b-24`'s beside the three new `qwen3:4b` runs, with a word on whether they match).

**The run table.** Pool P10 `["F", "J", "K", "M", "Q", "R", "T", "W", "X", "Z"]`, memory 5, hold 6, no committed agents and no initial convention in every run, the same as card 176's `qwen3-4b-24`, and every run capped at the rounds shown. The three new `qwen3:4b` runs have the same 60-round cap as `qwen3-4b-24`, so the four-size series differs only in N and seed (the cold read found the first draft's 40-round caps for 48 and 96 agents contradicted that; they were equalised, at about 14 more minutes of model time).

| id | model and count | seed | maxRounds | model time at the cap (estimate) |
|---|---|---|---|---|
| `qwen3-4b-8` | `qwen3:4b` x 8 | 187001 | 60 | about 3 min |
| `qwen3-4b-48` | `qwen3:4b` x 48 | 187002 | 60 | about 15 min |
| `qwen3-4b-96` | `qwen3:4b` x 96 | 187003 | 60 | about 29 min |
| `llama4-scout-24` | `llama4:scout` x 24 | 187004 | 30 | about 20 min |
| `gpt-oss-20b-24` | `gpt-oss:20b` x 24 | 187005 | 30 | about 36 min at an assumed 3 s a decision |
| `gemma4-e4b-24` | `gemma4:e4b` x 24 | 187006 | 30 | about 4 min |

About 107 minutes in all at the caps, less where a run converges early; a homogeneous run loads its model once. The `qwen3` family's homogeneous run is card 176's `qwen3-4b-24` (`qwen3:4b`, the smaller of the family's members that fit the series; `qwen3:1.7b` is not run). Families outside the plan's four, and `gpt-oss:120b`, are not run. Decided by the orchestrator on 2026-11-27, for the operator to revisit. The sizes series stays at W = 10 rather than the paper's W = 2 so that it lines up with card 176's runs and the exhibit; the 60-round caps are 30 population rounds in 2510.22422's sense (two harness rounds are N interactions). **Model builds.** The three new `qwen3:4b` runs must share one build (one digest), which the oracle checks. They need not share card 176's build: Ollama models can be updated between the two cards. Record `qwen3-4b-24`'s digest beside theirs in the README's run table and in the envelope, and say whether they match; a mismatch is reported, not a failure, and `qwen3-4b-24` is never edited.

## Constraints

- Do not edit any `.mjs` file under `tools/naming-game/`, `tools/naming-game/recording.schema.json`, `scripts/build-naming-game-recordings.mjs`, or any recording card 176 delivered (`synthetic-example-8`, `qwen3-4b-24`, `mixed-four-24`, `mixed-four-committed-32`). The oracle checks that every recording's harness digest equals the digest of the harness files in the tree, so a harness change would invalidate card 176's recordings. If the harness has a defect that stops a run, stop with a `partial` envelope and describe it; do not fix it here.
- Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.
- **Recording procedure** (card 176's): one shell command per invocation, `node tools/naming-game/run.mjs --provider ollama --config tools/naming-game/configs/<id>.json --out tools/naming-game/recordings/<id>.json --resume --max-seconds 300`, repeated as separate tool calls until it exits 0, never wrapped in a shell loop. Exit 3 means "run it again"; exit 1 means a decision failed three times (run it again; after three such failures on one round, stop with `partial`); exit 2 is a refusal or a missing model; exit 4 means `--resume` refused because the config, provider, harness or a model digest no longer matches the recording, so stop and report rather than deleting the recording. Suggested order: `gemma4-e4b-24`, `qwen3-4b-8`, `qwen3-4b-48`, `qwen3-4b-96`, `llama4-scout-24`, `gpt-oss-20b-24`, cheapest first.
- Check `curl -s http://127.0.0.1:11434/api/ps` before each run; do not unload a model your config does not name, and never load `gpt-oss:120b`.
- No new npm dependency, no `package.json` change, no absolute home-directory paths.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with zero failures. Baseline on planning base `4a270fcf4`, 2026-11-27: exit 0; 526 tests, 443 pass, 0 fail, 83 skipped (a baseline note only; other cards add tests).
2. Worker and verifier: `NAMING_187=1 node --test tools/naming-game/group-sizes.contract.test.mjs` passes all 4 tests with 0 skipped. Without the flag all 4 skip. Baseline on `4a270fcf4` plus this card's oracle: 1 pass (schema pinned), 3 fail (folder test at "qwen3-4b-24 kept", new-runs test at "qwen3-4b-8 delivered", generated test at "stale"); once card 176 has landed, the folder test passes and the other two still fail.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/187-naming-game-group-sizes.md` exits 0 ("combined card and worktree check PASS"). `--worktree` alone exits 2 when the oracle is untouched, as it should be.
4. Verifier, live, no recording: for each of the six new recordings, `provenance.ollamaVersion` equals `curl -s http://127.0.0.1:11434/api/version`, and every `provenance.models[].digest` equals the full `digest` from `curl -s http://127.0.0.1:11434/api/tags` for that name and begins with the 12-character ID `ollama list` prints. Baseline 2026-11-27: version 0.40.17; full digests are listed in card 176's criterion 4.
5. Verifier, live: two replays, `node tools/naming-game/replay.mjs --provider ollama --recording tools/naming-game/recordings/qwen3-4b-8.json --round R --agent A` and the same on `gemma4-e4b-24.json`, at a round the verifier picks. Each exits 0 and prints a `replayed` name from the pool; whether it equals `recorded` is reported, not judged. Never load `llama4:scout` or `gpt-oss:120b`, and never re-record a run.
6. Verifier: `grep -rIlE '"(thinking|reasoning|reason|content|raw|message)"' tools/naming-game/recordings tools/naming-game/configs` prints nothing.
7. Verifier, scope: `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list, apart from the `state` path the dispatch creates, only paths in this card's Intended path claims (the tree is uncommitted: deliverables show as modified or untracked); `git diff --stat HEAD -- tools/naming-game` names no `.mjs` file and none of card 176's four recordings. The frozen block's digest equals the one below.
8. Verifier, reading: the six configs and the README match the run table, and the README records `qwen3-4b-24`'s digest beside the new `qwen3:4b` runs and says whether they match. Card 176's four recordings are tracked by the time this card runs, so criterion 7's `git diff --stat HEAD` would show any change to them. One sentence of evidence each.
9. Verifier, reported only: one table of the six runs with rounds, `summary.stopReason`, `convergedRound`, `convention`, `provenance.modelSeconds` and the number of decisions that needed more than one attempt. No outcome of the model runs is a pass or fail line.

**Finish line (operator's fleet instruction, 30 November 2026).** Criterion 5 is the two replays it names, one round each. Criterion 8 is judged by reading the code, diff or text for the items it names, one sentence each: the verifier builds no fixture and runs no input, viewport or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the worker's tests. These cases are the whole of criteria 5 and 8; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** tools/naming-game/group-sizes.contract.test.mjs
- **Oracle command:** `NAMING_187=1 node --test tools/naming-game/group-sizes.contract.test.mjs` (all 4 skip without the flag)
- **Assertions digest:** sha256:34f26cc4702ad19f4c362e25206dd65749958b4f322a262062f0d55d0ec168be
- **Oracle proof:** re-frozen 2026-11-28 after the cold read (previous digest `sha256:3e725ec2ec353ba2d7e70a9a8b4c7292b800cd02476661cb9aa06d1c898361b6`; changed: 60-round caps for 48 and 96 agents, the same-build check limited to this card's three `qwen3:4b` runs, the six config files checked against the table, the generated modules compared field by field as card 176's oracle does, and the record checks brought in line with 176's re-frozen ones). On `4a270fcf4` plus this card's oracle, 1 of 4 passes and 3 fail as criterion 2 records (fresh run 2026-11-28); without the flag all 4 skip. Positive proof: the orchestrator's throwaway reference harness (the same one that proved card 176's oracle, never committed) recorded stand-ins for all ten recordings with its stub provider, relabelled with the real model names, and the oracle passed 4 of 4 against them. That proves the assertions satisfiable, not the live runs. The schema check, record checks and harness digest rule are the same as card 176's oracle, copied into this frozen block.

## Out of scope

- Any change to the harness, the schema, the generator or card 176's recordings; the exhibit's code, presets list, essay or thumbnail (card 181).
- `gpt-oss:120b`, `qwen3:1.7b`, `qwen3:32b` alone, `qwen2.5` and `qwen3-coder`; Claude or GPT seats.
- Repeated runs, W = 2 word pairs, logit-extracted policies, mean-field analysis or any statistical claim about size effects.
- Other sims; `docs/INTERFACE.md`; anything in promo-flow. Nothing in this run publishes: no `publish:site`, no deploy, no push to a public remote.

## Budget

- **Worker wall-clock:** 240 minutes. The brief's 90 minutes for a script card cannot hold about 107 minutes of model time at the caps on a loaded machine; decided by the orchestrator, for the operator to revisit.
- **Verifier wall-clock:** 45 minutes.
- **Spend basis:** about 10M tokens an attempt (Opus worker median 7.3M and Sol verifier median 2.6M in this repo's cost log), five attempts at most. Recording invocations are mostly waiting.

## Dispatch envelope

Return the exact commands and exits, including every recording invocation; the measured seconds a decision for each model, in particular `gpt-oss:20b` at 512 tokens; the table of criterion 8; whether card 181 had landed; and anything about the runs that surprised you. State PASS, FAIL or partial honestly. If a run cannot complete inside the wall-clock, leave it as a running recording, say how far it got and return `partial`. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. The envelope goes to `state/envelopes/187-naming-game-group-sizes.json` with `stage_id`, `status`, `deliverables`, `notes`, `worker_identity`. Workers make no commits.

## Family-specific notes

Codex (verifier): this card declares `Requires network`, which opens the socket to `localhost:11434`; no browser is needed and no tracked file needs editing. Criterion 5 loads only `qwen3:4b` and `gemma4:e4b`.

Claude (worker): every shell command dies at ten minutes. Keep `--max-seconds 300` and card 176's default `--deadline-seconds 420`: the deadline bounds an invocation, and a round it cuts is replayed whole on the next `--resume`. A 96-agent `qwen3:4b` round is about 30 s.

Both seats: Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/187-naming-game-group-sizes/`); that is expected, is not a change to the tree, and both seats may do it.

## Readiness review

2510.22422v1 read in full on 2026-11-27 (methods, model definition, prompting, results); 2410.08948v2 likewise for card 176. Claims closure: the generated modules are read by card 181's kernel and `src/app/presets.ts` if 181 has landed, and by nothing else; `npm run verify` compiles them only through 181's kernel and presets, and the generator emits the same erasable TypeScript whatever the recordings hold. Card 187 does not depend on 181 and asserts nothing about the exhibit.
