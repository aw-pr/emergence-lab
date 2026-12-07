type ParamDescriptor = {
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
};

type MetricDescriptor = {
  key: string;
  label: string;
  range?: readonly [number, number];
  featured?: boolean;
};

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

const BUBBLE = 0;
const INSERTION = 1;
const SELECTION = 2;

const ACTIVE = 0;
const MOVABLE = 1;
const IMMOVABLE = 2;

const ALGOTYPE_OPTIONS = ["bubble", "insertion", "selection", "bubble-insertion", "bubble-selection", "insertion-selection", "all-three"] as const;
const ALGOTYPE_MIXES: readonly (readonly number[])[] = [
  [BUBBLE],
  [INSERTION],
  [SELECTION],
  [BUBBLE, INSERTION],
  [BUBBLE, SELECTION],
  [INSERTION, SELECTION],
  [BUBBLE, INSERTION, SELECTION],
];
const VALUE_OPTIONS = ["distinct", "repeated"] as const;
const FROZEN_KIND_OPTIONS = ["movable", "immovable"] as const;
const VIEW_OPTIONS = ["value", "algotype", "frozen"] as const;

const VIEW_VALUE = 0;
const VIEW_ALGOTYPE = 1;

const REPEATED_DISTINCT_VALUES = 10;
const ALGOTYPE_SHADES = [0.3, 0.65, 1.0] as const;

const DEFAULT_CELL_SIZE = 3;
const DEFAULT_FROZEN_SHARE = 0;
const DEFAULT_ACTIVATIONS = 0.25;

function numberParam(params: SimParams, key: string, fallback: number): number {
  const value = params[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function enumIndex(params: SimParams, key: string, options: readonly string[]): number {
  const value = params[key];
  const index = typeof value === "string" ? options.indexOf(value) : -1;
  return index < 0 ? 0 : index;
}

/** Past this magnitude a double no longer resolves half a cell, so a press is ignored rather than misjudged. */
const BRUSH_LIMIT = 1e9;

// One shared zero-length view per type stands in before init and after destroy, so only init allocates buffers.
const EMPTY_INT32 = new Int32Array(0);
const EMPTY_UINT8 = new Uint8Array(0);
const EMPTY_FLOAT32 = new Float32Array(0);
const EMPTY_INT8 = new Int8Array(0);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function seedFrom(params: SimParams): number {
  return (Math.floor(numberParam(params, "seed", 1)) >>> 0) || 1;
}

export class SelfSortingCellsKernel implements SimKernel {
  readonly name = "Self-Sorting Cells";
  readonly channelCount = 1;
  readonly channelLabels = ["Cell"] as const;
  readonly channelRanges = [[0, 1]] as const;
  readonly paramSchema = [
    { key: "algotypes", label: "Algotypes", type: "enum", default: "bubble", options: ALGOTYPE_OPTIONS, group: "Cells", info: "Which sorting policy each cell follows: one policy for every cell, or an equal mix shuffled along each row. Changing it restarts the run." },
    { key: "values", label: "Values", type: "enum", default: "distinct", options: VALUE_OPTIONS, group: "Cells", info: "Distinct gives each row a shuffle of 1 to its width; repeated uses only the values 1 to 10, so each appears many times. Changing it restarts the run." },
    { key: "cellSize", label: "Cell size", type: "number", default: DEFAULT_CELL_SIZE, min: 1, max: 16, step: 1, group: "Cells", info: "Sets how many CSS pixels each cell spans, within the resolution preset's cell budget. Changing it restarts the run." },
    { key: "frozenShare", label: "Broken cells", type: "number", default: DEFAULT_FROZEN_SHARE, min: 0, max: 0.5, step: 0.01, group: "Damage", info: "The share of each row's cells that start broken and never act on their own. Changing it restarts the run." },
    { key: "frozenKind", label: "Broken cells can move", type: "enum", default: "movable", options: FROZEN_KIND_OPTIONS, group: "Damage", info: "Movable broken cells can still be pushed aside by working cells; immovable ones block every swap that touches them. This also sets what the brush breaks, and changing it restarts the run." },
    { key: "activationsPerCell", label: "Activations per frame", type: "number", default: DEFAULT_ACTIVATIONS, min: 0.05, max: 4, step: 0.05, live: true, info: "How many times, on average, each cell gets a turn to act every frame. Higher values sort faster; a change applies at once and keeps the run." },
    { key: "view", label: "View", type: "enum", default: "value", options: VIEW_OPTIONS, live: true, info: "Colour cells by their value, by their sorting policy, or by damage. A change applies at once and keeps the run." },
  ] as const satisfies readonly ParamDescriptor[];
  readonly metricSchema = [
    { key: "sortedness", label: "Sortedness", range: [0, 1], featured: true },
    { key: "aggregation", label: "Aggregation", range: [0, 1] },
    { key: "delayedGratification", label: "Delayed gratification" },
    { key: "frozenShare", label: "Broken cells", range: [0, 1] },
    { key: "swapsPerRow", label: "Swaps per row" },
  ] as const satisfies readonly MetricDescriptor[];

  private width = 0;
  private height = 0;
  private values = EMPTY_INT32;
  private algotypes = EMPTY_UINT8;
  private frozen = EMPTY_UINT8;
  private ideals = EMPTY_INT32;
  private state = EMPTY_FLOAT32;
  private shuffleScratch = EMPTY_INT32;

  private rowSorted = EMPTY_INT32;
  private rowFall = EMPTY_INT32;
  private rowRise = EMPTY_INT32;
  private rowLastDirection = EMPTY_INT8;

  private initialised = false;
  private algotypeChoice = 0;
  private valueChoice = 0;
  private cellSize = DEFAULT_CELL_SIZE;
  private frozenShare = DEFAULT_FROZEN_SHARE;
  private frozenKindChoice = 0;
  private seed = 1;
  private activationsPerCell = DEFAULT_ACTIVATIONS;
  private view = VIEW_VALUE;

  private rngState = 1;
  private activationCarry = 0;
  private complete = true;
  private totalSorted = 0;
  private totalSame = 0;
  private brokenCount = 0;
  private swapCount = 0;
  private closedEpisodeSum = 0;
  private closedEpisodeCount = 0;

  get cellValues(): Int32Array {
    return this.values;
  }

  get cellAlgotypes(): Uint8Array {
    return this.algotypes;
  }

  get cellFrozen(): Uint8Array {
    return this.frozen;
  }

  init(width: number, height: number, params: SimParams): void {
    const w = Math.max(0, Math.floor(Number.isFinite(width) ? width : 0));
    const h = Math.max(0, Math.floor(Number.isFinite(height) ? height : 0));
    const algotypeChoice = enumIndex(params, "algotypes", ALGOTYPE_OPTIONS);
    const valueChoice = enumIndex(params, "values", VALUE_OPTIONS);
    const cellSize = numberParam(params, "cellSize", DEFAULT_CELL_SIZE);
    const frozenShare = clamp(numberParam(params, "frozenShare", DEFAULT_FROZEN_SHARE), 0, 0.5);
    const frozenKindChoice = enumIndex(params, "frozenKind", FROZEN_KIND_OPTIONS);
    const seed = seedFrom(params);

    this.activationsPerCell = clamp(numberParam(params, "activationsPerCell", DEFAULT_ACTIVATIONS), 0.05, 4);
    this.view = enumIndex(params, "view", VIEW_OPTIONS);

    const liveOnly =
      this.initialised &&
      w === this.width &&
      h === this.height &&
      algotypeChoice === this.algotypeChoice &&
      valueChoice === this.valueChoice &&
      cellSize === this.cellSize &&
      frozenShare === this.frozenShare &&
      frozenKindChoice === this.frozenKindChoice &&
      seed === this.seed;
    if (liveOnly) {
      this.writeAllState();
      return;
    }

    this.width = w;
    this.height = h;
    this.algotypeChoice = algotypeChoice;
    this.valueChoice = valueChoice;
    this.cellSize = cellSize;
    this.frozenShare = frozenShare;
    this.frozenKindChoice = frozenKindChoice;
    this.seed = seed;
    this.initialised = true;
    this.rngState = seed;
    this.activationCarry = 0;
    this.swapCount = 0;
    this.closedEpisodeSum = 0;
    this.closedEpisodeCount = 0;

    const length = w * h;
    if (this.values.length !== length) {
      this.values = new Int32Array(length);
      this.algotypes = new Uint8Array(length);
      this.frozen = new Uint8Array(length);
      this.ideals = new Int32Array(length);
      this.state = new Float32Array(length);
    }
    if (this.rowSorted.length !== h) {
      this.rowSorted = new Int32Array(h);
      this.rowFall = new Int32Array(h);
      this.rowRise = new Int32Array(h);
      this.rowLastDirection = new Int8Array(h);
    }
    if (this.shuffleScratch.length !== w) this.shuffleScratch = new Int32Array(w);
    this.rowFall.fill(0);
    this.rowRise.fill(0);
    this.rowLastDirection.fill(0);
    this.ideals.fill(0);

    const mix = ALGOTYPE_MIXES[algotypeChoice];
    const repeated = valueChoice === 1;
    const brokenPerRow = Math.min(w, Math.round(frozenShare * w));
    const brokenKind = frozenKindChoice === 1 ? IMMOVABLE : MOVABLE;

    this.totalSorted = 0;
    this.totalSame = 0;
    for (let y = 0; y < h; y += 1) {
      const base = y * w;
      for (let i = 0; i < w; i += 1) {
        this.values[base + i] = repeated ? Math.floor((i * REPEATED_DISTINCT_VALUES) / w) + 1 : i + 1;
        this.algotypes[base + i] = mix[i % mix.length];
        this.frozen[base + i] = ACTIVE;
      }
      this.shuffleRow(this.values, base, w);
      this.shuffleRow(this.algotypes, base, w);

      const scratch = this.shuffleScratch;
      for (let i = 0; i < w; i += 1) scratch[i] = i;
      for (let n = 0; n < brokenPerRow; n += 1) {
        const pick = n + Math.floor(this.random() * (w - n));
        const column = scratch[pick];
        scratch[pick] = scratch[n];
        scratch[n] = column;
        this.frozen[base + column] = brokenKind;
      }

      let sorted = 0;
      for (let i = 1; i < w; i += 1) {
        if (this.values[base + i] >= this.values[base + i - 1]) sorted += 1;
        if (this.algotypes[base + i] === this.algotypes[base + i - 1]) this.totalSame += 1;
      }
      this.rowSorted[y] = sorted;
      this.totalSorted += sorted;
    }
    this.brokenCount = brokenPerRow * h;

    this.writeAllState();
    this.complete = this.computeComplete();
  }

  step(_dt: number): void {
    const w = this.width;
    if (w === 0 || this.height === 0) return;
    const target = w * this.activationsPerCell + this.activationCarry;
    const activations = Math.floor(target);
    this.activationCarry = target - activations;
    for (let y = 0; y < this.height; y += 1) {
      const base = y * w;
      for (let n = 0; n < activations; n += 1) {
        this.activate(y, base, Math.floor(this.random() * w));
      }
    }
    this.complete = this.computeComplete();
  }

  readState(): Float32Array {
    return this.state;
  }

  isComplete(): boolean {
    return this.complete;
  }

  readMetrics(out: Float32Array): void {
    const w = this.width;
    const h = this.height;
    if (w === 0 || h === 0) {
      out[0] = 0;
      out[1] = 0;
      out[2] = 0;
      out[3] = 0;
      out[4] = 0;
      return;
    }
    out[0] = (h + this.totalSorted) / (w * h);
    out[1] = w === 1 ? 1 : this.totalSame / ((w - 1) * h);

    let episodeSum = this.closedEpisodeSum;
    let episodeCount = this.closedEpisodeCount;
    for (let y = 0; y < h; y += 1) {
      const rise = this.rowRise[y];
      const fall = this.rowFall[y];
      if (rise > 0 && fall > 0) {
        episodeSum += (rise - fall) / fall;
        episodeCount += 1;
      }
    }
    out[2] = episodeCount > 0 ? episodeSum / episodeCount : 0;
    out[3] = this.brokenCount / (w * h);
    out[4] = this.swapCount / h;
  }

  applyImpulse(x: number, y: number, radius: number, strength: number): void {
    if (this.values.length === 0) return;
    if (!(strength > 0) || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const r = radius * clamp(strength, 0, 1);
    if (!(r >= 0)) return;
    if (Math.abs(x) > BRUSH_LIMIT || Math.abs(y) > BRUSH_LIMIT || r > BRUSH_LIMIT) return;
    const r2 = r * r;
    const minX = Math.max(0, Math.floor(x - r - 0.5));
    const maxX = Math.min(this.width - 1, Math.ceil(x + r));
    const minY = Math.max(0, Math.floor(y - r - 0.5));
    const maxY = Math.min(this.height - 1, Math.ceil(y + r));
    const kind = this.frozenKindChoice === 1 ? IMMOVABLE : MOVABLE;
    for (let py = minY; py <= maxY; py += 1) {
      for (let px = minX; px <= maxX; px += 1) {
        const index = py * this.width + px;
        if (this.frozen[index] !== ACTIVE) continue;
        const dx = px + 0.5 - x;
        const dy = py + 0.5 - y;
        if (dx * dx + dy * dy > r2) continue;
        this.frozen[index] = kind;
        this.brokenCount += 1;
        this.writeCell(index);
      }
    }
    this.complete = this.computeComplete();
  }

  destroy(): void {
    this.initialised = false;
    this.width = 0;
    this.height = 0;
    this.values = EMPTY_INT32;
    this.algotypes = EMPTY_UINT8;
    this.frozen = EMPTY_UINT8;
    this.ideals = EMPTY_INT32;
    this.state = EMPTY_FLOAT32;
    this.shuffleScratch = EMPTY_INT32;
    this.rowSorted = EMPTY_INT32;
    this.rowFall = EMPTY_INT32;
    this.rowRise = EMPTY_INT32;
    this.rowLastDirection = EMPTY_INT8;
    this.activationCarry = 0;
    this.complete = true;
    this.totalSorted = 0;
    this.totalSame = 0;
    this.brokenCount = 0;
    this.swapCount = 0;
    this.closedEpisodeSum = 0;
    this.closedEpisodeCount = 0;
  }

  private activate(y: number, base: number, p: number): void {
    const index = base + p;
    if (this.frozen[index] !== ACTIVE) return;
    const v = this.values[index];
    const w = this.width;
    const algotype = this.algotypes[index];

    if (algotype === BUBBLE) {
      if (this.random() < 0.5) {
        if (p > 0 && v < this.values[index - 1] && this.swapAllowed(index - 1, index)) {
          this.swap(y, base, p - 1, p);
        }
      } else if (p < w - 1 && v > this.values[index + 1] && this.swapAllowed(index, index + 1)) {
        this.swap(y, base, p, p + 1);
      }
      return;
    }

    if (algotype === INSERTION) {
      if (p > 0 && v < this.values[index - 1] && this.swapAllowed(index - 1, index) && this.leftRegionSorted(base, p)) {
        this.swap(y, base, p - 1, p);
      }
      return;
    }

    let g = this.ideals[index];
    if (g > p) {
      g = p;
      this.ideals[index] = g;
    }
    if (g === p) return;
    if (v < this.values[base + g] && this.swapAllowed(base + g, index)) {
      this.swap(y, base, g, p);
    } else {
      this.ideals[index] = g + 1;
    }
  }

  /** Whether the run of cells from just after the nearest broken cell left of `p` (or column 0) up to `p - 1` is non-decreasing. */
  private leftRegionSorted(base: number, p: number): boolean {
    for (let k = p - 1; k > 0; k -= 1) {
      if (this.frozen[base + k] !== ACTIVE || this.frozen[base + k - 1] !== ACTIVE) return true;
      if (this.values[base + k - 1] > this.values[base + k]) return false;
    }
    return true;
  }

  private swapAllowed(a: number, b: number): boolean {
    return this.frozen[a] !== IMMOVABLE && this.frozen[b] !== IMMOVABLE;
  }

  /** Exchanges every attribute of the cells at columns `i < j` of row `y` and keeps the per-row counters current. */
  private swap(y: number, base: number, i: number, j: number): void {
    const sortedBefore = this.sortedPairsAround(base, i, j);
    const sameBefore = this.samePairsAround(base, i, j);

    const a = base + i;
    const b = base + j;
    const value = this.values[a];
    this.values[a] = this.values[b];
    this.values[b] = value;
    const algotype = this.algotypes[a];
    this.algotypes[a] = this.algotypes[b];
    this.algotypes[b] = algotype;
    const frozen = this.frozen[a];
    this.frozen[a] = this.frozen[b];
    this.frozen[b] = frozen;
    const ideal = this.ideals[a];
    this.ideals[a] = this.ideals[b];
    this.ideals[b] = ideal;

    const sortedDelta = this.sortedPairsAround(base, i, j) - sortedBefore;
    this.totalSame += this.samePairsAround(base, i, j) - sameBefore;
    this.rowSorted[y] += sortedDelta;
    this.totalSorted += sortedDelta;
    this.swapCount += 1;
    if (sortedDelta !== 0) this.recordSortednessChange(y, sortedDelta);

    this.writeCell(a);
    this.writeCell(b);
  }

  /**
   * Delayed gratification episodes: a fall of `y` from the last peak, then a
   * rise of `x`, closes as `(x - y) / y` when the next fall begins.
   */
  private recordSortednessChange(y: number, delta: number): void {
    if (delta < 0) {
      if (this.rowLastDirection[y] > 0) {
        const rise = this.rowRise[y];
        const fall = this.rowFall[y];
        if (rise > 0 && fall > 0) {
          this.closedEpisodeSum += (rise - fall) / fall;
          this.closedEpisodeCount += 1;
        }
        this.rowFall[y] = -delta;
        this.rowRise[y] = 0;
      } else {
        this.rowFall[y] += -delta;
      }
      this.rowLastDirection[y] = -1;
    } else {
      if (this.rowFall[y] > 0) this.rowRise[y] += delta;
      this.rowLastDirection[y] = 1;
    }
  }

  /** Counts the non-decreasing adjacent pairs `(k - 1, k)` touched by a swap of columns `i < j`. */
  private sortedPairsAround(base: number, i: number, j: number): number {
    let count = this.sortedPair(base, i) + this.sortedPair(base, i + 1) + this.sortedPair(base, j + 1);
    if (j > i + 1) count += this.sortedPair(base, j);
    return count;
  }

  private sortedPair(base: number, k: number): number {
    if (k < 1 || k >= this.width) return 0;
    return this.values[base + k] >= this.values[base + k - 1] ? 1 : 0;
  }

  /** Counts the same-algotype adjacent pairs `(k - 1, k)` touched by a swap of columns `i < j`. */
  private samePairsAround(base: number, i: number, j: number): number {
    let count = this.samePair(base, i) + this.samePair(base, i + 1) + this.samePair(base, j + 1);
    if (j > i + 1) count += this.samePair(base, j);
    return count;
  }

  private samePair(base: number, k: number): number {
    if (k < 1 || k >= this.width) return 0;
    return this.algotypes[base + k] === this.algotypes[base + k - 1] ? 1 : 0;
  }

  /** True when no active cell in any row has a move available. */
  private computeComplete(): boolean {
    const w = this.width;
    for (let y = 0; y < this.height; y += 1) {
      const base = y * w;
      let leftRegionSorted = true;
      for (let p = 0; p < w; p += 1) {
        const index = base + p;
        if (p > 0) {
          if (this.frozen[index - 1] !== ACTIVE || p === 1 || this.frozen[index - 2] !== ACTIVE) leftRegionSorted = true;
          else leftRegionSorted = leftRegionSorted && this.values[index - 2] <= this.values[index - 1];
        }
        if (this.frozen[index] !== ACTIVE) continue;
        const v = this.values[index];
        const algotype = this.algotypes[index];
        if (algotype === BUBBLE) {
          if (p > 0 && v < this.values[index - 1] && this.swapAllowed(index - 1, index)) return false;
          if (p < w - 1 && v > this.values[index + 1] && this.swapAllowed(index, index + 1)) return false;
        } else if (algotype === INSERTION) {
          if (p > 0 && leftRegionSorted && v < this.values[index - 1] && this.swapAllowed(index - 1, index)) return false;
        } else if (this.ideals[index] < p) {
          return false;
        }
      }
    }
    return true;
  }

  private writeAllState(): void {
    for (let index = 0; index < this.state.length; index += 1) this.writeCell(index);
  }

  private writeCell(index: number): void {
    const frozen = this.frozen[index];
    if (this.view === VIEW_ALGOTYPE) {
      this.state[index] = frozen === ACTIVE ? ALGOTYPE_SHADES[this.algotypes[index]] : 0;
      return;
    }
    const valueMax = this.valueChoice === 1 ? REPEATED_DISTINCT_VALUES : this.width;
    const rank = (this.values[index] - 1) / Math.max(1, valueMax - 1);
    if (this.view === VIEW_VALUE) {
      this.state[index] = frozen === ACTIVE ? 0.2 + 0.8 * rank : 0;
      return;
    }
    this.state[index] = frozen === MOVABLE ? 0.75 : frozen === IMMOVABLE ? 1 : 0.1 + 0.3 * rank;
  }

  private shuffleRow(cells: Int32Array | Uint8Array, base: number, length: number): void {
    for (let i = length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.random() * (i + 1));
      const held = cells[base + i];
      cells[base + i] = cells[base + j];
      cells[base + j] = held;
    }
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
  try {
    const kernel = new SelfSortingCellsKernel();
    kernel.init(40, 6, { algotypes: "all-three", activationsPerCell: 1, seed: 7 });
    const before = Array.from(kernel.readState());
    const metrics = new Float32Array(5);
    kernel.readMetrics(metrics);
    const startSortedness = metrics[0];
    for (let s = 0; s < 400 && !kernel.isComplete(); s += 1) kernel.step(1 / 60);
    kernel.readMetrics(metrics);
    const after = kernel.readState();
    return (
      after.length === 240 &&
      after.some((value, index) => value !== before[index]) &&
      kernel.isComplete() &&
      metrics[0] > startSortedness &&
      metrics.every(Number.isFinite)
    );
  } catch {
    return false;
  }
}
