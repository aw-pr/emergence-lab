from io import BytesIO

import numpy as np
import torch
from PIL import Image
from torch import nn
from torch.nn import functional as F


CHANNELS = 16
ALPHA = 3
GRID_SIZE = 64
TARGET_SIZE = 40
TARGET_OFFSET = (GRID_SIZE - TARGET_SIZE) // 2
HIDDEN = 128
FIRE_RATE = 0.5
ALIVE_THRESHOLD = 0.1
SOBEL_X = ((-1, 0, 1), (-2, 0, 2), (-1, 0, 1))


def sobel_x():
    return torch.tensor(SOBEL_X, dtype=torch.float32) / 8


def alive(state):
    # Max pooling's implicit padding gives the same mask as zero at this threshold.
    return F.max_pool2d(state[:, ALPHA:ALPHA + 1], 3, stride=1, padding=1) > ALIVE_THRESHOLD


class NeuralCellularAutomaton(nn.Module):
    def __init__(self):
        super().__init__()
        identity = torch.zeros(3, 3)
        identity[1, 1] = 1
        x_filter = sobel_x()
        kernels = torch.stack((identity, x_filter, x_filter.T)).unsqueeze(1)
        self.register_buffer("perception", kernels.repeat(CHANNELS, 1, 1, 1), persistent=False)
        self.w1 = nn.Conv2d(CHANNELS * 3, HIDDEN, 1)
        self.w2 = nn.Conv2d(HIDDEN, CHANNELS, 1, bias=False)
        nn.init.zeros_(self.w2.weight)

    def forward(self, state):
        alive_before = alive(state)
        perceived = F.conv2d(state, self.perception, padding=1, groups=CHANNELS)
        delta = self.w2(F.relu(self.w1(perceived)))
        fire = torch.rand(delta[:, :1].shape, device=state.device) < FIRE_RATE
        updated = state + delta * fire
        return updated * (alive_before & alive(updated))


def seed_state(device):
    state = torch.zeros(CHANNELS, GRID_SIZE, GRID_SIZE, device=device)
    state[ALPHA:, GRID_SIZE // 2, GRID_SIZE // 2] = 1
    return state


def load_target(image_bytes, device):
    with Image.open(BytesIO(image_bytes)) as image:
        if image.size != (TARGET_SIZE, TARGET_SIZE):
            raise ValueError(f"Target must be {TARGET_SIZE} by {TARGET_SIZE} pixels")
        pixels = np.array(image.convert("RGBA"), dtype=np.float32) / 255
    pixels[..., :ALPHA] *= pixels[..., ALPHA:ALPHA + 1]
    rgba = torch.from_numpy(pixels).permute(2, 0, 1)
    return F.pad(rgba, (TARGET_OFFSET,) * 4).to(device)
