# Growing neural cellular automaton

This offline PyTorch pipeline trains the lab's growing neural cellular
automaton on a 40 by 40 RGBA target. It teaches the model to regrow after
circle and half-plane cuts, and exports weights and provenance as JSON.

From the repository root:

```sh
python3 -m venv training/nca/.venv
training/nca/.venv/bin/pip install -r training/nca/requirements.txt
training/nca/.venv/bin/python training/nca/train.py --target art/targets/planarian-40.png --seed 1 --steps 8000 --ckpt state/uat/178-nca-training-pipeline/planarian-seed1.pt --max-seconds 420
training/nca/.venv/bin/python training/nca/export.py --ckpt state/uat/178-nca-training-pipeline/planarian-seed1.pt --out training/nca/exports/planarian.json
```

Repeat the training command after each timed stop until the log shows step
8000, then run the export command. The checkpoint and its `.pt.log` live
under the ignored `state/uat/178-nca-training-pipeline/` directory. Finish
editing the model and trainer before starting a run, since their hashes
must match to resume. The trainer selects MPS when available and CPU
otherwise. MPS runs with the same seed can produce different weight values.

For another target such as `art/targets/aw-mark-40.png`, change `--target`
and choose a fresh `--ckpt` path. Use that checkpoint with
`--out training/nca/exports/aw-mark.json` to export.

To bring an export into the lab, copy it to
`src/sims/neural-cellular-automaton/weights/<name>.json` and run
`node scripts/nca-weights-module.mjs`. Stage 186 imports this planarian
export as `planarian-regrowth`.

## The 64 cell butterfly

`training/nca/exports/butterfly-64.json` (47,624 bytes, sha256
`f7f4c841af802a753cf7061bb6eaedfbe06972c99574584756cec84bd5efbed7`) grows
the 64 by 64 butterfly in `art/targets/butterfly-64.png`. It was trained
during a carding spike from seed 1 for 20,000 steps on a 104 by 104 grid,
in three sittings between 5 and 7 December 2026, with torch 2.15.0 on mps.
Its final loss, the mean batch loss over the last 100 steps, is 0.0037954.
The export is mirrored top to bottom for WebGL2, as its `display` field
says. Stage 204 installs it byte for byte as `butterfly`.

This pipeline did not make it, and the repository cannot reproduce it:

- It came from a sized variant of `train.py` that patched the grid and
  target sizes and scaled the rollout length with the target. That trainer
  is not in the repository.
- That variant kept the model, loss, pool, optimiser and damage step of
  `train.py` and called its `damage` unchanged, so in every batch two
  samples took a circular wound and one a half-plane cut. The orchestrator
  read this in the variant's source on 2026-12-19.
- Its provenance carries no code commit and no code hash, unlike the
  planarian export above.
- Its `spec` block was copied from the planarian export, and only the grid,
  target size and target offset were updated. So `spec.seed` still names
  cell (32, 32), where the run seeded the centre of its 104 cell grid at
  (52, 52). `spec.loss` still says the loss is a mean over 64 by 64 by 4
  values after 64 to 96 updates, where the run took the mean over the whole
  grid after 102 to 154 updates. `spec.training.lr_schedule` still says the
  rate drops at step 2,000, where the run's log shows it dropping at step
  4,000.
- Its `provenance.source` reads "carding spike 2026-12-05", the day the
  run started, not the day it finished.
