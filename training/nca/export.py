import argparse
import base64
import json
from pathlib import Path

import torch

from nca_model import (
    ALIVE_THRESHOLD, ALPHA, CHANNELS, FIRE_RATE, GRID_SIZE, HIDDEN, TARGET_OFFSET,
    TARGET_SIZE, sobel_x,
)
from train import BATCH_SIZE, LEARNING_RATE, POOL_SIZE, atomic_write, mean_recent_loss


def specification():
    x_filter = sobel_x()
    return {
        "channels": CHANNELS,
        "rgba_channels": list(range(ALPHA + 1)),
        "alpha_channel": ALPHA,
        "rgba_premultiplied": True,
        "train_grid": [GRID_SIZE, GRID_SIZE],
        "target_size": [TARGET_SIZE, TARGET_SIZE],
        "target_offset": [TARGET_OFFSET, TARGET_OFFSET],
        "boundary": "zero_padding",
        "perception": {
            "filters": ["identity", "sobel_x/8", "sobel_y/8"],
            "op": "cross_correlation_3x3_depthwise",
            "sobel_x_rows_dy_cols_dx": x_filter.tolist(),
            "sobel_y_rows_dy_cols_dx": x_filter.T.tolist(),
            "vector_order": "p[c*3+k], k: 0 identity, 1 sobel_x, 2 sobel_y",
            "size": CHANNELS * 3,
        },
        "network": {
            "w1": [HIDDEN, CHANNELS * 3],
            "b1": True,
            "activation": "relu",
            "w2": [CHANNELS, HIDDEN],
            "b2": False,
            "w2_init": "zeros",
            "orientation": "out x in, row-major",
            "residual": "state += w2 @ relu(w1 @ p + b1)",
        },
        "fire_rate": FIRE_RATE,
        "alive_threshold": ALIVE_THRESHOLD,
        "alive_rule": "max alpha over 3x3 neighbourhood > threshold; keep cells alive pre AND post update",
        "seed": "zeros; cell (x=32, y=32) channels 3..15 = 1.0",
        "loss": "mean over 64x64x4 of (state RGBA - padded premultiplied target)^2 after n steps, n uniform in [64,96]",
        "training": {
            "optimizer": "adam",
            "lr": LEARNING_RATE,
            "lr_schedule": "x0.1 from step 2000",
            "grad_norm": "g / (||g||_2 + 1e-8) per parameter tensor",
            "batch": BATCH_SIZE,
            "pool": POOL_SIZE,
            "pool_replace": "highest pre-rollout loss sample -> seed",
            "damage": (
                "In [-1,1] grid coords (u column, v row), zero circles in the second and third "
                "lowest pre-rollout loss samples: centre U[-0.5,0.5], radius U[0.1,0.4]. "
                "In the lowest-loss sample, zero the half-plane u*cos(theta) + v*sin(theta) > d "
                "with theta U[0,2*pi) and d U[-0.1,0.3]."
            ),
        },
    }


def encode(tensor):
    values = tensor.numpy().astype("<f4", copy=False)
    return {
        "shape": list(values.shape),
        "data_b64": base64.b64encode(values.tobytes(order="C")).decode("ascii"),
    }


def main():
    parser = argparse.ArgumentParser(description="Export weights from a completed NCA checkpoint")
    parser.add_argument("--ckpt", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    checkpoint = torch.load(args.ckpt, map_location="cpu", weights_only=True)
    run = checkpoint["run"]
    step = checkpoint["step"]
    if step < run["steps"]:
        parser.error(f"Cannot export {args.ckpt.name}: reached {step} of {run['steps']} steps")

    model = checkpoint["model"]
    export = {
        "spec": specification(),
        "provenance": {
            "source": "training/nca",
            "target": run["target"],
            "target_sha256": run["target_sha256"],
            "seed": run["seed"],
            "train_steps": step,
            "train_seconds": checkpoint["train_seconds"],
            "final_loss": mean_recent_loss(checkpoint["losses"]),
            "final_loss_definition": "mean batch loss over the last 100 training steps",
            "torch_version": run["torch_version"],
            "device": run["device"],
            "code_commit": run["code_commit"],
            "code_sha256": run["code_sha256"],
        },
        "layers": {
            "w1": encode(model["w1.weight"][:, :, 0, 0]),
            "b1": encode(model["w1.bias"]),
            "w2": encode(model["w2.weight"][:, :, 0, 0]),
        },
    }
    atomic_write(args.out, "w", lambda output: output.write(json.dumps(export, indent=2, allow_nan=False) + "\n"))


if __name__ == "__main__":
    main()
