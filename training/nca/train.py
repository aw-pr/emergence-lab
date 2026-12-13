import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import subprocess
import tempfile
import time

import torch

from nca_model import ALPHA, GRID_SIZE, NeuralCellularAutomaton, load_target, seed_state


ROOT = Path(__file__).resolve().parents[2]
CODE_PATHS = ("training/nca/nca_model.py", "training/nca/train.py")
POOL_SIZE = 1024
BATCH_SIZE = 8
LEARNING_RATE = 2e-3
DECAY_STEP = 2000
REPORT_INTERVAL = 100


def atomic_write(path, mode, write):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode=mode, dir=path.parent, delete=False) as output:
        temporary_path = Path(output.name)
        try:
            write(output)
            output.close()
            os.replace(temporary_path, path)
        finally:
            temporary_path.unlink(missing_ok=True)


def sample_losses(batch, target):
    return (batch[:, :ALPHA + 1] - target).square().mean(dim=(1, 2, 3))


def damage(batch, u, v, generator):
    for sample in batch[-3:-1]:
        centre = torch.rand(2, generator=generator) - 0.5
        radius = torch.rand(1, generator=generator).item() * 0.3 + 0.1
        circle = (u - centre[0].item()).square() + (v - centre[1].item()).square()
        sample.masked_fill_(circle < radius ** 2, 0)

    theta = torch.rand(1, generator=generator).item() * math.tau
    offset = torch.rand(1, generator=generator).item() * 0.4 - 0.1
    half_plane = u * math.cos(theta) + v * math.sin(theta) > offset
    batch[-1].masked_fill_(half_plane, 0)


def train_step(model, optimiser, pool, seed, target, u, v, generator):
    indices = torch.randperm(POOL_SIZE, generator=generator)[:BATCH_SIZE].to(pool.device)
    batch = pool[indices]
    order = sample_losses(batch, target).argsort(descending=True)
    indices = indices[order]
    batch = batch[order]
    batch[0] = seed
    damage(batch, u, v, generator)

    optimiser.zero_grad()
    updates = torch.randint(64, 97, (1,), generator=generator).item()
    for _ in range(updates):
        batch = model(batch)
    loss = sample_losses(batch, target).mean()
    loss.backward()
    with torch.no_grad():
        for parameter in model.parameters():
            parameter.grad.div_(parameter.grad.norm() + 1e-8)
        optimiser.step()
        pool[indices] = batch.detach()
    return loss.item()


def mean_recent_loss(losses):
    recent = losses[-REPORT_INTERVAL:]
    return sum(recent) / len(recent) if recent else None


def main():
    started = time.monotonic()
    parser = argparse.ArgumentParser(description="Train or resume the growing neural cellular automaton")
    parser.add_argument("--target", type=Path, required=True)
    parser.add_argument("--seed", type=int, default=1)
    parser.add_argument("--steps", type=int, default=8000)
    parser.add_argument("--ckpt", type=Path, required=True)
    parser.add_argument("--max-seconds", type=float, default=420)
    args = parser.parse_args()
    if args.steps < 1 or not math.isfinite(args.max_seconds) or args.max_seconds <= 0:
        parser.error("--steps and --max-seconds must be positive")

    device = torch.device("mps" if torch.backends.mps.is_available() else "cpu")
    image_bytes = args.target.read_bytes()
    run = {
        "target": args.target.name,
        "target_sha256": hashlib.sha256(image_bytes).hexdigest(),
        "seed": args.seed,
        "steps": args.steps,
        "device": device.type,
        "torch_version": str(torch.__version__),
        "code_sha256": {
            path: hashlib.sha256((ROOT / path).read_bytes()).hexdigest() for path in CODE_PATHS
        },
    }
    checkpoint = None
    if args.ckpt.exists():
        checkpoint = torch.load(args.ckpt, map_location="cpu", weights_only=True)
        for key, value in run.items():
            if checkpoint["run"][key] != value:
                parser.error(f"Cannot resume {args.ckpt.name}: {key} differs from the checkpoint")
        run = checkpoint["run"]
    else:
        run["code_commit"] = subprocess.check_output(
            ["git", "rev-parse", "HEAD"], cwd=ROOT, text=True
        ).strip()

    torch.manual_seed(args.seed)
    generator = torch.Generator().manual_seed(args.seed)
    model = NeuralCellularAutomaton().to(device)
    optimiser = torch.optim.Adam(model.parameters(), lr=LEARNING_RATE)
    seed = seed_state(device)
    target = load_target(image_bytes, device)
    axis = torch.linspace(-1, 1, GRID_SIZE, device=device)
    v, u = torch.meshgrid(axis, axis, indexing="ij")

    if checkpoint is None:
        pool = seed.repeat(POOL_SIZE, 1, 1, 1)
        step, losses, train_seconds, report_seconds = 0, [], 0.0, 0.0
        status = "fresh run"
    else:
        model.load_state_dict(checkpoint["model"])
        optimiser.load_state_dict(checkpoint["optimiser"])
        pool = checkpoint["pool"].to(device)
        step = checkpoint["step"]
        losses = checkpoint["losses"]
        train_seconds = checkpoint["train_seconds"]
        report_seconds = checkpoint["report_seconds"]
        generator.set_state(checkpoint["sampling_rng"])
        torch.set_rng_state(checkpoint["cpu_rng"])
        if device.type == "mps":
            torch.mps.set_rng_state(checkpoint["mps_rng"])
        status = f"resumed at step {step}"
        del checkpoint

    def save():
        snapshot = {
            "run": run,
            "step": step,
            "losses": losses,
            "train_seconds": train_seconds,
            "report_seconds": report_seconds,
            "model": model.state_dict(),
            "optimiser": optimiser.state_dict(),
            "pool": pool,
            "sampling_rng": generator.get_state(),
            "cpu_rng": torch.get_rng_state(),
            "mps_rng": torch.mps.get_rng_state() if device.type == "mps" else None,
        }
        atomic_write(args.ckpt, "wb", lambda output: torch.save(snapshot, output))

    args.ckpt.parent.mkdir(parents=True, exist_ok=True)
    with args.ckpt.with_suffix(args.ckpt.suffix + ".log").open("a", encoding="utf-8") as log:
        def report(line):
            print(line, flush=True)
            print(line, file=log, flush=True)

        report(f"{status} seed={args.seed} device={device.type} torch_version={torch.__version__}")
        last_saved_step = None
        while step < args.steps and time.monotonic() - started < args.max_seconds:
            step_started = time.monotonic()
            learning_rate = LEARNING_RATE if step < DECAY_STEP else LEARNING_RATE * 0.1
            for group in optimiser.param_groups:
                group["lr"] = learning_rate
            loss = train_step(model, optimiser, pool, seed, target, u, v, generator)
            elapsed = time.monotonic() - step_started
            losses.append(loss)
            step += 1
            train_seconds += elapsed
            report_seconds += elapsed
            if step % REPORT_INTERVAL == 0:
                milliseconds = report_seconds * 1000 / REPORT_INTERVAL
                report(f"step {step} loss={loss:.9g} lr={learning_rate:.4g} ms/iteration={milliseconds:.2f}")
                report_seconds = 0.0
            if step % 500 == 0:
                save()
                last_saved_step = step

        if step != last_saved_step:
            save()
        report(json.dumps({
            "step": step,
            "train_seconds": train_seconds,
            "invocation_seconds": time.monotonic() - started,
            "mean_loss_last100": mean_recent_loss(losses),
        }, allow_nan=False))


if __name__ == "__main__":
    main()
