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
