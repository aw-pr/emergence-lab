import { NCA_WEIGHT_SET_NAMES, ncaSeedCells, ncaWeights } from "./model.js";

interface ParamDescriptor {
  key: string;
  label: string;
  type: "number" | "boolean" | "enum";
  default: number | boolean | string;
  min?: number;
  max?: number;
  step?: number;
  options?: readonly string[];
  info?: string;
  group?: string;
  live?: boolean;
}

interface MetricDescriptor {
  key: string;
  label: string;
  range?: readonly [number, number];
  featured?: boolean;
}

type SimParams = Record<string, number | boolean | string>;

interface SimKernel {
  init(width: number, height: number, params: SimParams): void;
  step(dt: number): void;
  readState(): Float32Array;
  readonly channelCount: number;
  readonly channelRanges: readonly (readonly [number, number])[];
  readonly name: string;
  readonly channelLabels: readonly string[];
  readonly paramSchema: readonly ParamDescriptor[];
  destroy(): void;
  applyImpulse?(x: number, y: number, radius: number, strength: number): void;
  isComplete?(): boolean;
  readonly metricSchema?: readonly MetricDescriptor[];
  readMetrics?(out: Float32Array): void;
}

const CHANNELS = 16;
const ALPHA = 3;
const ALIVE_THRESHOLD = 0.1;
const PERCEPTION_SIZE = CHANNELS * 3;
const HIDDEN_SIZE = 128;

const EMPTY_STATE = new Float32Array(0);
const EMPTY_MASK = new Uint8Array(0);
const EMPTY_WORKSPACE = new Float64Array(0);

const DEFAULT_WEIGHTS = "planarian-regrowth";
const ORGANISMS = { default: 1, min: 1, max: 6 };
const FIRE_RATE = { default: 0.5, min: 0.1, max: 1 };

function boundedNumber(value: SimParams[string] | undefined, bounds: typeof FIRE_RATE): number {
  if (typeof value !== "number" || Number.isNaN(value)) return bounds.default;
  return Math.max(bounds.min, Math.min(bounds.max, value));
}

export class NeuralCellularAutomatonKernel implements SimKernel {
  readonly name = "Neural Cellular Automaton";
  readonly channelCount = 4;
  readonly channelLabels = ["Red", "Green", "Blue", "Alpha"];
  readonly channelRanges = [[0, 1], [0, 1], [0, 1], [0, 1]] as const;
  readonly paramSchema: readonly ParamDescriptor[] = [
    {
      key: "weights", label: "Organism", type: "enum", default: DEFAULT_WEIGHTS,
      options: NCA_WEIGHT_SET_NAMES,
      info: "Chooses the shape the cells grow into. Changing it restarts growth.",
    },
    {
      key: "organisms", label: "Organisms", type: "number", ...ORGANISMS, step: 1,
      info: "Sets how many organisms start growing across the grid. Changing it restarts growth.",
    },
    {
      key: "fireRate", label: "Fire rate", type: "number", ...FIRE_RATE, step: 0.05, live: true,
      info: "Sets the chance that each cell updates on a given step. The organism carries on growing when it changes.",
    },
  ];
  readonly metricSchema: readonly MetricDescriptor[] = [
    { key: "livingCells", label: "Living cells", featured: true },
  ];

  private width = 0;
  private height = 0;
  private weightName = DEFAULT_WEIGHTS;
  private weights: ReturnType<typeof ncaWeights> | null = null;
  private organisms = ORGANISMS.default;
  private fireRate = FIRE_RATE.default;
  private seed = 1;
  private rngState = 1;
  private livingCells = 0;

  private state = EMPTY_STATE;
  private next = EMPTY_STATE;
  private rgba = EMPTY_STATE;
  private aliveBefore = EMPTY_MASK;
  private aliveAfter = EMPTY_MASK;
  private canAffectSurvivor = EMPTY_MASK;
  private perception = EMPTY_WORKSPACE;
  private hidden = EMPTY_WORKSPACE;

  init(width: number, height: number, params: SimParams): void {
    const weightName = typeof params.weights === "string" && NCA_WEIGHT_SET_NAMES.includes(params.weights)
      ? params.weights
      : DEFAULT_WEIGHTS;
    const organisms = Math.round(boundedNumber(params.organisms, ORGANISMS));
    const seed = typeof params.seed === "number" ? (Math.floor(params.seed) >>> 0) || 1 : 1;
    const resize = !this.weights || width !== this.width || height !== this.height;

    this.fireRate = boundedNumber(params.fireRate, FIRE_RATE);
    if (!resize && weightName === this.weightName && organisms === this.organisms && seed === this.seed) {
      return;
    }

    if (resize) {
      const cells = width * height;
      this.state = new Float32Array(cells * CHANNELS);
      this.next = new Float32Array(cells * CHANNELS);
      this.rgba = new Float32Array(cells * this.channelCount);
      this.aliveBefore = new Uint8Array(cells);
      this.aliveAfter = new Uint8Array(cells);
      this.canAffectSurvivor = new Uint8Array(cells);
    } else {
      this.state.fill(0);
    }
    if (!this.weights) {
      this.perception = new Float64Array(PERCEPTION_SIZE);
      this.hidden = new Float64Array(HIDDEN_SIZE);
    }

    this.width = width;
    this.height = height;
    this.weightName = weightName;
    this.weights = ncaWeights(weightName);
    this.organisms = organisms;
    this.seed = seed;
    this.rngState = seed;

    const cells = ncaSeedCells(width, height, organisms);
    for (let i = 0; i < cells.length; i += 2) {
      const offset = (cells[i + 1] * width + cells[i]) * CHANNELS;
      this.state.fill(1, offset + ALPHA, offset + CHANNELS);
    }
    this.refreshReadouts();
  }

  step(_dt: number): void {
    const weights = this.weights;
    if (!weights) return;
    const { width, height, state, next, aliveBefore, aliveAfter, canAffectSurvivor } = this;

    this.markAlive(state, aliveBefore);
    canAffectSurvivor.fill(0);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (aliveBefore[y * width + x]) this.markNeighbourhood(canAffectSurvivor, x, y);
      }
    }

    next.set(state);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const fires = this.random() < this.fireRate;
        // An update can matter through the alive-after test of any alive-before neighbour.
        if (fires && canAffectSurvivor[y * width + x]) this.updateCell(x, y, weights);
      }
    }

    this.markAlive(next, aliveAfter);
    for (let cell = 0; cell < aliveBefore.length; cell += 1) {
      if (!aliveBefore[cell] || !aliveAfter[cell]) {
        next.fill(0, cell * CHANNELS, (cell + 1) * CHANNELS);
      }
    }
    // Copy back after masking so both public buffer references stay stable.
    state.set(next);
    this.refreshReadouts();
  }

  readState(): Float32Array {
    return this.rgba;
  }

  readFullState(): Float32Array {
    return this.state;
  }

  loadFullState(src: Float32Array): void {
    if (src.length !== this.state.length) throw new RangeError("Full state length must match the grid.");
    this.state.set(src);
    this.refreshReadouts();
  }

  readMetrics(out: Float32Array): void {
    out[0] = this.livingCells;
  }

  applyImpulse(x: number, y: number, radius: number, strength: number): void {
    const r = radius * Math.max(0, Math.min(1, strength));
    if (!(r > 0)) return;

    const left = Math.max(0, Math.floor(x - r - 0.5));
    const right = Math.min(this.width - 1, Math.ceil(x + r - 0.5));
    const top = Math.max(0, Math.floor(y - r - 0.5));
    const bottom = Math.min(this.height - 1, Math.ceil(y + r - 0.5));
    const radiusSquared = r * r;
    for (let row = top; row <= bottom; row += 1) {
      const dy = row + 0.5 - y;
      for (let column = left; column <= right; column += 1) {
        const dx = column + 0.5 - x;
        if (dx * dx + dy * dy <= radiusSquared) {
          const offset = (row * this.width + column) * CHANNELS;
          this.state.fill(0, offset, offset + CHANNELS);
        }
      }
    }
    this.refreshReadouts();
  }

  destroy(): void {
    this.width = 0;
    this.height = 0;
    this.weights = null;
    this.state = EMPTY_STATE;
    this.next = EMPTY_STATE;
    this.rgba = EMPTY_STATE;
    this.aliveBefore = EMPTY_MASK;
    this.aliveAfter = EMPTY_MASK;
    this.canAffectSurvivor = EMPTY_MASK;
    this.perception = EMPTY_WORKSPACE;
    this.hidden = EMPTY_WORKSPACE;
    this.livingCells = 0;
  }

  private markNeighbourhood(mask: Uint8Array, x: number, y: number): void {
    const left = Math.max(0, x - 1);
    const right = Math.min(this.width, x + 2);
    const top = Math.max(0, y - 1);
    const bottom = Math.min(this.height, y + 2);
    for (let row = top; row < bottom; row += 1) {
      const offset = row * this.width;
      mask.fill(1, offset + left, offset + right);
    }
  }

  private markAlive(state: Float32Array, mask: Uint8Array): void {
    mask.fill(0);
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        if (state[(y * this.width + x) * CHANNELS + ALPHA] > ALIVE_THRESHOLD) {
          this.markNeighbourhood(mask, x, y);
        }
      }
    }
  }

  private updateCell(x: number, y: number, weights: NonNullable<typeof this.weights>): void {
    const { width, height, state, next, perception, hidden } = this;
    const base = (y * width + x) * CHANNELS;
    const stride = width * CHANNELS;
    const hasLeft = x > 0;
    const hasRight = x + 1 < width;
    const hasAbove = y > 0;
    const hasBelow = y + 1 < height;

    for (let c = 0; c < CHANNELS; c += 1) {
      const centre = base + c;
      const topLeft = hasAbove && hasLeft ? state[centre - stride - CHANNELS] : 0;
      const top = hasAbove ? state[centre - stride] : 0;
      const topRight = hasAbove && hasRight ? state[centre - stride + CHANNELS] : 0;
      const left = hasLeft ? state[centre - CHANNELS] : 0;
      const right = hasRight ? state[centre + CHANNELS] : 0;
      const bottomLeft = hasBelow && hasLeft ? state[centre + stride - CHANNELS] : 0;
      const bottom = hasBelow ? state[centre + stride] : 0;
      const bottomRight = hasBelow && hasRight ? state[centre + stride + CHANNELS] : 0;
      perception[c * 3] = state[centre];
      perception[c * 3 + 1] = (topRight - topLeft + 2 * (right - left) + bottomRight - bottomLeft) / 8;
      perception[c * 3 + 2] = (bottomLeft - topLeft + 2 * (bottom - top) + bottomRight - topRight) / 8;
    }

    const { w1, b1, w2 } = weights;
    for (let j = 0; j < HIDDEN_SIZE; j += 1) {
      const offset = j * PERCEPTION_SIZE;
      let sum = b1[j];
      for (let i = 0; i < PERCEPTION_SIZE; i += 1) sum += w1[offset + i] * perception[i];
      hidden[j] = sum > 0 ? sum : 0;
    }
    for (let c = 0; c < CHANNELS; c += 1) {
      const offset = c * HIDDEN_SIZE;
      let delta = 0;
      for (let j = 0; j < HIDDEN_SIZE; j += 1) delta += w2[offset + j] * hidden[j];
      next[base + c] = state[base + c] + delta;
    }
  }

  private refreshReadouts(): void {
    const { state, rgba } = this;
    let living = 0;
    for (let offset = 0, pixel = 0; offset < state.length; offset += CHANNELS, pixel += 4) {
      rgba[pixel] = state[offset];
      rgba[pixel + 1] = state[offset + 1];
      rgba[pixel + 2] = state[offset + 2];
      const alpha = state[offset + ALPHA];
      rgba[pixel + 3] = alpha;
      if (alpha > ALIVE_THRESHOLD) living += 1;
    }
    this.livingCells = living;
  }

  private random(): number {
    let x = this.rngState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0;
    return this.rngState / 0x100000000;
  }
}

export function selfTest(): boolean {
  const kernel = new NeuralCellularAutomatonKernel();
  kernel.init(3, 3, { fireRate: 1 });
  const before = kernel.readState()[4 * 4 + ALPHA];
  kernel.step(0);
  const state = kernel.readState();
  return before === 1 && state.every(Number.isFinite) && state[4 * 4 + ALPHA] !== before;
}
