# Stage card 178-nca-training-pipeline: a reproducible PyTorch pipeline retrains the planarian weights and exports them with provenance

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Verifier change:** GPT-6.2 Sol to GPT-6.1 Sol on the operator's fleet decision of 30 November 2026.
- **Base branch:** dev
- **Run branch:** autometta/178-nca-training-pipeline
- **Requires GUI:** true
- **Requires network:** true
- **Worker effort:** high
- **Verifier effort:** high
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Path claims:** training/nca, .gitignore
- **Dispatch:** serial
- **Pairing rationale:** a Python training pipeline ported from a working spike, run as resumable chunks on the Mac GPU, where the hard part is discipline (checkpoints, provenance, staying inside every shell command's ten minutes) rather than judgement; Opus suits that and holds a long session together. Sol verifies across families without training anything: the acceptance is a frozen Node oracle over the exported file plus a reading of the pipeline and its log against this card, with no look to judge.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-28; findings folded in.

## Surfacing concern

The growing neural cellular automaton (Mordvintsev, Randazzo, Niklasson and Levin, *Growing Neural Cellular Automata*, Distill 2020, https://distill.pub/2020/growing-ca) runs in the lab on weights trained offline. Card 175 committed starting weights from a carding spike (`src/sims/neural-cellular-automaton/weights/planarian.json`, provenance "carding spike 2026-11-27"), trained by throwaway scripts outside the repo. The plan (`docs/plans/2026-11-26-levin-emergence-week.md`, card N1, operator decision 6) wants the training in a folder of this repo, reproducible, with provenance: seed, target hash and the code that produced the weights.

What the spike measured (2026-11-27, Apple M2 Max, machine loaded):

- Training 8,000 steps took 26 minutes of loop time through PyTorch MPS (about 5 iterations a second; about 0.9 on the CPU), so a full training is five or six resumable invocations of seven minutes. The system `python3` has no PyTorch; a venv with `pip install torch numpy pillow` worked (torch 2.15.0).
- With the spike's weights, the oracle's reference on a 64 by 64 grid (re-run 2026-11-28 under the exact rule, with identical results): MSE at update 96 at most 1.62e-4 over seeds 1 to 5; at updates 300 and 500 at most 1.74e-5. Regeneration after zeroing the lower half at update 100: median 2.4e-5 at update 400 over seeds 1 to 20, but 6 of 20 seeds stay above 1e-4 and the worst is 3.6e-3, settling into a stable wrong shape (eye detail, a small spur). The spike damaged training samples with small circles only, so a half-grid cut was outside what it learned.

That last finding is the one deliberate change to training here: damage includes half-plane cuts at a random angle as well as circles. Better regrowth from a half cut is aimed for and reported, not promised. Acceptance uses only thresholds the spike's weights already meet.

**Which file this card writes (settled 2026-11-28 with card 175).** This card writes only under `training/` and `.gitignore`. Its export is `training/nca/exports/planarian.json`, a committed artefact of the pipeline. It does not replace the lab's `src/sims/neural-cellular-automaton/weights/planarian.json` (card 175's frozen checks were measured on that file and assume it) and does not touch the generated `weights.ts` or anything else under `src/`. Card 186, which depends on this card, brings the export into the lab as a second weight set, "planarian-regrowth", with its own preset. So this card does not depend on card 175, runs the same whether or not 175 has landed, and cannot change what 175's oracle reads.

## Objective

`training/nca/` holds a model, a resumable trainer, an exporter, pinned requirements, a short README and the exported weights `training/nca/exports/planarian.json`, made by a full training run on the planarian out of foreground invocations that each stop themselves within seven minutes and resume from a checkpoint. The export carries real provenance and passes the frozen Node oracle, which the verifier runs without training anything.

## The pipeline (the contract)

The model and training follow the spike, pinned below, except for the damage. The `spec` block in `src/sims/neural-cellular-automaton/weights/planarian.json` is the specification to reproduce, field by field, and card 175's card ("The model") states the forward pass the lab runs.

- **Model.** 16 channels, RGB premultiplied by alpha in 0 to 2, alpha in 3. Perception by depthwise 3 by 3 cross-correlation with zero padding: identity, Sobel-x `[[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]] / 8` (rows `dy`, columns `dx`) and its transpose, ordered `p[c * 3 + k]`. `w1` a 1x1 convolution 48 to 128 with bias, at PyTorch's default `Conv2d` initialisation; ReLU; `w2` a 1x1 convolution 128 to 16 without bias, initialised to zeros. `delta` is computed for every cell and multiplied by a fire mask `torch.rand(...) < 0.5` drawn per cell on the training device; the state becomes `x + delta`; then cells not alive both before and after (alive: the 3 by 3 max-pooled alpha exceeds 0.1, zero padding) are zeroed in all channels. This is exactly the spike's `forward`.
- **Target and seed.** Grid 64 by 64; the 40 by 40 target loaded with Pillow as RGBA, divided by 255, RGB multiplied by alpha, placed at (12, 12). Seed: one cell at (32, 32) with channels 3 to 15 at 1.0.
- **Training.** A pool of 1,024 states, every one the seed at the start. Each step: `idx = torch.randperm(1024, generator=gen)[:8]`; the batch is sorted by its pre-rollout loss, highest first; the highest-loss sample is replaced by the seed; the three lowest-loss samples are damaged (below); the rollout length is `torch.randint(64, 97, (1,), generator=gen)` updates (64 to 96 inclusive); the loss is the mean over the batch of each sample's mean squared error over its 4 by 64 by 64 RGBA values; Adam with PyTorch's defaults (betas 0.9 and 0.999, eps 1e-8, no weight decay) at learning rate 2e-3, multiplied by 0.1 once 2,000 steps have completed; each parameter's gradient divided by its L2 norm plus 1e-8 before the optimiser step; the batch's final states written back into the pool at their indices; 8,000 steps.
- **Damage, the one change.** Coordinates are the spike's: `torch.linspace(-1, 1, 64)` along each axis, `u` the column coordinate and `v` the row coordinate. The second and third lowest-loss samples each get the spike's circle: centre `torch.rand(2, generator=gen) - 0.5`, radius `torch.rand(1, generator=gen) * 0.3 + 0.1`, every cell strictly inside zeroed in all 16 channels. The lowest-loss sample gets a half-plane cut: an angle `theta` uniform in [0, 2 pi) and an offset `d` uniform in [-0.1, 0.3], both from `gen`, and every cell with `u cos(theta) + v sin(theta) > d` zeroed in all 16 channels. The exported `spec.training.damage` string says this and contains the word `half-plane`.
- **Randomness.** `torch.manual_seed(seed)` is called before the model is built (so `w1`'s initialisation and the fire masks follow the seed; the spike seeded after building the model, so its `w1` was unseeded, a reproducibility fix and not a training change), and `gen = torch.Generator().manual_seed(seed)` drives sampling, damage and rollout lengths.

**What "reproducible" means here, precisely.** Pinned and checked: the code (its sha256 is in the provenance and the oracle recomputes it), the seed, the target hash, the base commit, the torch version, the procedure above (the verifier reads the code for it) and the acceptance thresholds. Not pinned: the bits of the weights. PyTorch's MPS kernels are not bitwise deterministic, so two runs with the same seed give different weights, and a run interrupted and resumed restores the model, optimiser, pool, step, loss history and the three generator states (`gen`, the CPU and the MPS generators) yet need not match an uninterrupted run bit for bit. Two runs of this code with the same seed are expected to pass the same oracle; that is the reproducibility claimed.

Commands (repo root; Python only through the venv):

```
python3 -m venv training/nca/.venv
training/nca/.venv/bin/pip install -r training/nca/requirements.txt
training/nca/.venv/bin/python training/nca/train.py --target art/targets/planarian-40.png --seed 1 --steps 8000 --ckpt state/uat/178-nca-training-pipeline/planarian-seed1.pt --max-seconds 420
training/nca/.venv/bin/python training/nca/export.py --ckpt state/uat/178-nca-training-pipeline/planarian-seed1.pt --out training/nca/exports/planarian.json
```

- `train.py` resumes from `--ckpt` when it exists and stops itself once `--max-seconds` of wall time have passed (checking between iterations, so one invocation may run a few seconds past it while it finishes an iteration and saves), saving the checkpoint atomically (write a temporary file, then rename) every 500 steps and on stopping. It picks `mps` when available, else `cpu`.
- **The log**, `<ckpt>.log` beside the checkpoint, appended to by every invocation: a first line saying `fresh run` or `resumed at step <n>`; one line per 100 steps with the step, the loss, the learning rate and the milliseconds per iteration; and a last line, a JSON object with `step`, `train_seconds`, `invocation_seconds` and `mean_loss_last100` (the mean batch loss over the last 100 steps of the history).
- At the start of a fresh run `train.py` records in the checkpoint `git rev-parse HEAD` and the sha256 of the bytes of `training/nca/nca_model.py` and `training/nca/train.py`. On resume it refuses (exit 2, saying why) when either file's hash has changed: finish editing those two files before the run whose weights you export. `export.py` and the README may change afterwards.
- Checkpoints and logs live under `state/uat/178-nca-training-pipeline/`, which is git-ignored and survives the run worktree: every attempt of this card and every verifier dispatch sees the same folder, so a later attempt resumes instead of retraining. They are never committed and never copied under `training/`.
- `export.py` writes the file at `--out` atomically, creating its folder if missing, in the format the spike used: `{"spec": ..., "provenance": ..., "layers": {"w1": {"shape": [128, 48], "data_b64": ...}, "b1": {"shape": [128], ...}, "w2": {"shape": [16, 128], ...}}}`, base64 of little-endian float32, `w1` and `w2` out by in, row-major. `spec` carries the spike's fields with `training.damage` updated. `provenance` has exactly these keys: `source` "training/nca"; `target` "planarian-40.png"; `target_sha256`; `seed`; `train_steps` (8000); `train_seconds`; `final_loss` (the mean batch loss over the last 100 training steps, the log's last `mean_loss_last100`); `final_loss_definition`; `torch_version`; `device`; `code_commit` (the recorded `HEAD`, 40 hex characters); `code_sha256` (an object mapping `training/nca/nca_model.py` and `training/nca/train.py` to the recorded hashes). It refuses to export a checkpoint that has not reached `--steps`.

Since workers make no commits, `code_commit` is the base the training ran on, and `code_sha256` is what ties the weights to the uncommitted code: the oracle recomputes both hashes from the tree.

## Inputs (read these in your own context)

- `src/sims/neural-cellular-automaton/weights/planarian.json`: the `spec` and `provenance` blocks only (the layers are base64)
- `art/targets/README.md` (the target hashes)
- `docs/stages/175-nca-cpu-kernel.md`, section "The model (the contract)"
- `src/sims/neural-cellular-automaton/planarian-weights.contract.test.cjs` (the frozen oracle; read it, never edit it)
- `.gitignore`

Do not read anything else unless you need to; keep your context lean. The spike's scripts are not in the repo; this card is the specification.

## Deliverables

1. `training/nca/nca_model.py`: the model, perception, seed, alive mask, target loading (Pillow, premultiplied) and padding, as in "The pipeline".
2. `training/nca/train.py`: the resumable trainer and its log, as in "The pipeline".
3. `training/nca/export.py`: the exporter, as in "The pipeline".
4. `training/nca/requirements.txt`: every line pinned with `==`; `torch==2.15.0` (the spike's version), and `numpy` and `pillow` at the exact versions you installed (write them from `pip freeze`).
5. `training/nca/README.md`: a short page (British English, no en or em dash, repo-relative paths): what the folder is, the four commands above, how to resume, where checkpoints and logs live, how to train another target (for example `art/targets/aw-mark-40.png` with `--out training/nca/exports/aw-mark.json`), and how an export reaches the lab: copied to `src/sims/neural-cellular-automaton/weights/<name>.json`, then `node scripts/nca-weights-module.mjs` (card 186 does this for this card's export).
6. `.gitignore`: add `training/nca/.venv/` and `training/nca/__pycache__/`. Nothing else changes.
7. `training/nca/exports/planarian.json`: the exported file from a full 8,000-step run. If a run misses the oracle's thresholds, you may train again with another `--seed` (new checkpoint file) within the wall-clock and export that one; record every seed tried and its readings.
8. Evidence for the verifier under `state/uat/178-nca-training-pipeline/` (git-ignored, not a tree change): the checkpoint and its log for the exported seed, and `oracle.txt`, the full output of criterion 2's command on the exported file, whose `ℹ seed` and `ℹ update 400` lines carry the per-seed readings.

## Constraints

- This card does not depend on card 175 and touches nothing under `src/`: not the lab's weights, not `weights.ts`, not the kernel or the generator script (the oracle checks `git diff --quiet HEAD -- src`).
- The model, perception, alive rule, seed, fire rate, network sizes, optimiser, schedule, pool, batch, rollout lengths and step count are the spike's, as pinned above. The damage is the only training change. Do not tune anything to pass the oracle; another seed is the only retry.
- Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action. Every `train.py` invocation uses `--max-seconds 420` or less and is its own shell command, so none runs past eight minutes; repeat it until the log says the run reached 8,000 steps.
- If MPS is unavailable or a step costs more than 0.5 s on average over the first 100 steps of a fresh run, the run cannot finish inside the wall-clock: stop with a `partial` envelope and the measurements rather than training on the CPU (the oracle requires `device` "mps").
- No checkpoint, log, venv or cache file is committed or left outside `state/uat/178-nca-training-pipeline/` and the ignored paths.
- British English; no en or em dash in any new file. Repo-relative paths only; no absolute home-directory path in any file, the exported JSON included (`target` is the file name only).
- Do not edit the frozen block in the oracle.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage. The run worktree is uncommitted (workers make no commits); judge it as it stands and never compare with `dev`, which may have moved. The verifier never trains, never imports PyTorch and needs no venv; the gate script in criterion 3 runs the system `python3` for its own bookkeeping, which is expected.

1. Worker and verifier: `npm run verify` exits 0 with 0 failed tests. Judged on the exit code and the failure count only, never on totals. Baseline note: on this lane's tip `8f58c2eed` (the cards and frozen oracles of 175, 178 and 180, none of their implementations), 2026-11-28, it exited 0 (538 tests, 443 pass, 0 fail, 95 skipped; this oracle's 4 skip without the flag).
2. Worker and verifier: `NCA_178=1 node --test src/sims/neural-cellular-automaton/planarian-weights.contract.test.cjs` reports 4 pass, 0 fail, 0 skipped (about 35 s; it runs the reference forward pass in Node on the exported file). Planning base `8f58c2eed` with the re-frozen oracle, 2026-11-28: 4 fail, the intended red: c1, c3 and c4 at reading `training/nca/exports/planarian.json` (ENOENT), c2 at `training/nca/nca_model.py`. Skips are not passes.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/178-nca-training-pipeline.md` exits 0. Planning base with this card committed, 2026-11-28: exit 0.
4. Worker and verifier: `git diff --quiet HEAD -- src` exits 0 (nothing under `src/` changed; the oracle's c2 checks the same). Planning base: exit 0.
5. Verifier, provenance and log: read `provenance` in the export and the log beside the checkpoint under `state/uat/178-nca-training-pipeline/`: the log shows a run from `fresh run` through `resumed at step` lines to 8,000 steps under the recorded seed; its last JSON line's `mean_loss_last100` equals `final_loss` to four significant figures; `device` and `torch_version` match what the log and the requirements say. One sentence each. The seconds each invocation took are a reported measurement (criterion 9), not a pass or fail line.
6. Verifier, reading: one sentence each, with line numbers, that `nca_model.py` and `train.py` implement "The pipeline" as written (perception order and both Sobel kernels, zero padding, the network shapes and zero-initialised `w2`, `delta` for every cell masked by the fire draw, the alive rule, the seeding order, pool and batch handling, optimiser and its defaults, schedule, gradient normalisation, rollout lengths, the two circles and the half-plane cut with their ranges and coordinates); that `train.py` resumes with every generator state, stops at `--max-seconds`, saves atomically, writes the log as specified and refuses a resume after a code change; and that `export.py` writes exactly the provenance keys listed. This reading is the only guard against an export that was not made by this code (the oracle cannot tell relabelled weights from trained ones).
7. Verifier: `perl -CSD -ne 'print "$ARGV:$.\n" if /[\x{2013}\x{2014}]/' training/nca/*.py training/nca/README.md training/nca/requirements.txt` prints nothing, and `grep -rnE 'U[s]ers/[A-Za-z]|h[o]me/[a-z]' training/nca/*.py training/nca/README.md training/nca/exports/planarian.json` prints nothing (no home-directory path). Planning base: the folder does not exist.
8. Verifier scope: `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list, apart from the `state` path the dispatch creates, only paths inside Path claims, with no `.pt`, `.log`, venv or `__pycache__` file among them, and `git diff --quiet HEAD -- src/sims/neural-cellular-automaton/planarian-weights.contract.test.cjs` exits 0.
9. Worker, reported and not judged: seconds and iterations per invocation; total loop time; the seed or seeds tried; and the oracle's readings for the exported file from `oracle.txt` (update 96, 300 and 500 MSE per seed; the update 400 MSE for each of seeds 1 to 20 after the cut, its median, and how many seeds stay above 1e-4) beside the spike's (median 2.4e-5, 6 of 20 above 1e-4, worst 3.6e-3). Did the half-plane damage help? Say so plainly either way.

**Finish line (operator's fleet instruction, 30 November 2026).** Criteria 5 and 6 are each judged by reading the code, diff or text for the items it names, one sentence each: the verifier builds no fixture and runs no input, viewport or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the worker's tests. These cases are the whole of criteria 5 and 6; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** src/sims/neural-cellular-automaton/planarian-weights.contract.test.cjs
- **Oracle command:** `NCA_178=1 node --test src/sims/neural-cellular-automaton/planarian-weights.contract.test.cjs` (all 4 skip without the flag; `NCA_178_WEIGHTS=<path>` points it at another weights file)
- **Assertions digest:** sha256:50a7135709c25c4f6ffa239d4c2cd71292583eb46031490e5faf17ec8a1b31c7
- **Oracle proof:** re-frozen 2026-11-28 for the cold read (previous digest `sha256:962ff023a440a567f6e993204357a9461be51d622f89570ebf6b91c1dade97c5`). What changed: the export moved to `training/nca/exports/planarian.json`; the reference no longer skips every cell that is not alive before (not the trained rule) but only cells with no alive-before cell in their 3 by 3, which is output-identical to updating every cell (checked on 4,500 random small states and on grown, wiped and synchronous runs with card 175's reference); c1 now requires exactly the card's provenance keys, 8,000 steps, `device` "mps", the `torch_version` that `requirements.txt` pins and the layer lengths; c2 checks the cache ignore, no checkpoint or log in the tree, the export present and `src/` untouched, and no longer runs the generator; c3 and c4 print their readings as test diagnostics. On `8f58c2eed` with the flag: 4 of 4 fail as recorded under criterion 2; without it 4 of 4 skip. Positive side, run on the block as committed: in a throwaway git repository outside this one (nothing committed here) holding the target, the spike's three Python files under `training/nca/`, a pinned requirements file, a README, a `.gitignore` with both lines, the oracle at its path, and, untracked, the spike's weights at `training/nca/exports/planarian.json` relabelled with `source` "training/nca", that repository's `HEAD` as `code_commit`, the two recomputed file hashes and a damage string naming the half-plane cut, the oracle passed 4 of 4 in 35 s. Its readings are the spike's exactly (update 96 MSE 8.4e-5 to 1.62e-4 on seeds 1 to 5, updates 300 and 500 at most 1.74e-5; at update 400 after the cut, worst 3.6e-3, median 2.4e-5), so the exact skip changed none of them. Mutant: the same file with `device` "cpu" fails c1. The reference matched PyTorch to 3.1e-6 after 32 updates at fire rate 1 in the spike, and the same rule matched PyTorch on the Mac GPU to 2.2e-6 on 2026-11-28 (card 175's proof).

## Out of scope

The kernel, the lab's weights (`src/sims/neural-cellular-automaton/weights/**`), the generated `weights.ts`, the generator script and their tests (cards 175 and 186); registration, presets and the exhibit (cards 180 and 186); the GPU engine (card 182); bringing this export or any other set into the lab (card 186); changing the architecture, channel count, fire rate or grid; publishing the training logs; `docs/INTERFACE.md`; other sims' kernels, defaults, presets and thumbnails; the frozen opening-defaults and sandpile files (`src/app/openingDefaults.base.json`, `src/app/openingDefaults.contract.test.cjs`, `e2e/sandpile-definition.contract.spec.ts`, `src/app/sandpileOpening.contract.test.cjs`, `src/app/sandpilePalettes.contract.test.cjs` and their `.base*.json` fixtures); publishing of any kind (`publish:site`, the publish scripts, deploys, pushes to a public remote) and anything in promo-flow.

## Budget

- **Worker wall-clock:** 150 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** about 10M tokens an attempt (Opus worker median 7.3M, largest 14.1M, and Sol verifier median 2.6M, cache-inclusive, from this repo's cost log); five attempts at most. A later attempt resumes the checkpoint under `state/uat/178-nca-training-pipeline/` unless the training code changed.

## Dispatch envelope

Write `state/envelopes/178-nca-training-pipeline.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes` and `worker_identity`. Return the exact commands and exits (every `train.py` invocation with its seconds and the step it reached), the installed versions, the checkpoint, log and `oracle.txt` paths, and the criterion 9 readings. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the checkpoint and the work rather than guessing. Workers make no commits. Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Family-specific notes

Claude Code (worker): `pip install` needs the network and MPS needs the host GPU; both worked for the spike on this machine. The machine is shared and loaded (other training jobs, local models, browsers): measure, do not assume, the iteration rate. Codex (verifier): needs no venv, no PyTorch, no network and no browser; it runs Node, git reads (`git merge-base --is-ancestor`, `git check-ignore`, `git ls-files` and `git diff --quiet` inside the oracle only read) and the gate script, which uses the system `python3`. Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/178-nca-training-pipeline/`); that is expected, is not a change to the tree, and both seats may do it.
