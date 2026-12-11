import { NAMING_GAME_RECORDINGS } from "./recordingIndex.generated.js";
import { NAMING_GAME_REPLAYS } from "./recordings.generated.js";

type SimParams = Record<string, number | boolean | string>;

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

interface SimKernel {
  readonly name: string;
  readonly channelCount: number;
  readonly channelRanges: readonly (readonly [number, number])[];
  readonly channelLabels: readonly string[];
  readonly paramSchema: readonly ParamDescriptor[];
  readonly metricSchema?: readonly MetricDescriptor[];
  init(width: number, height: number, params: SimParams): void;
  step(dt: number): void;
  readState(): Float32Array;
  readMetrics?(out: Float32Array): void;
  isComplete?(): boolean;
  applyImpulse?(x: number, y: number, radius: number, strength: number): void;
  destroy(): void;
}

interface Block {
  x: number;
  y: number;
  w: number;
  h: number;
}

const DEFAULT_RECORDING = "mixed-four-24";
const DEFAULT_REPLAY = NAMING_GAME_REPLAYS.find(r => r.id === DEFAULT_RECORDING)!;
const NO_NAME = 0x545454;
const COMMITTED = 0xf4d470;
const FRAME = 0xffffff;

// Pool positions carry the same swatches throughout a replay.
const NAME_COLOURS = [
  0xed6155, 0x20c8bd, 0x8472ec, 0xf5c044, 0x367ee8,
  0x4bb571, 0xe44e9e, 0xad571e, 0xc79fe6, 0xa3ce4e,
];
const FAMILY_COLOURS = [0x4388d8, 0xe18848, 0x9c69dc, 0x39bd9a];
const FAMILIES = [...new Set(NAMING_GAME_REPLAYS.flatMap(r => r.families))];

// Extend the swatches for recordings with larger pools. The fixed RGB lattice
// gives every additional letter room around the existing colours and the frame.
function extendPalette(swatches: number[], reserved: number[]): void {
  const separated = (a: number, b: number) => [0, 8, 16].some(
    shift => Math.abs(((a >> shift) & 255) - ((b >> shift) & 255)) >= 54,
  );
  for (const red of [48, 112, 176, 240]) {
    for (const green of [48, 112, 176, 240]) {
      for (const blue of [48, 112, 176, 240]) {
        const rgb = (red << 16) | (green << 8) | blue;
        if ([...reserved, ...swatches].every(other => separated(rgb, other))) swatches.push(rgb);
      }
    }
  }
}

extendPalette(NAME_COLOURS, [NO_NAME, FRAME, 0x141414]);
extendPalette(FAMILY_COLOURS, [COMMITTED, FRAME, 0x141414]);

export class NamingGameKernel implements SimKernel {
  readonly name = "Naming Game";
  readonly channelCount = 3;
  readonly channelRanges = [[0, 1], [0, 1], [0, 1]] as const;
  readonly channelLabels = ["Red", "Green", "Blue"] as const;
  readonly paramSchema: readonly ParamDescriptor[] = [
    { key: "recording", label: "Recording", type: "enum", default: DEFAULT_RECORDING,
      options: NAMING_GAME_RECORDINGS.map(r => r.id), info: "Choose a recorded game to replay from the beginning." },
    { key: "colourBy", label: "Colour by", type: "enum", default: "name", options: ["name", "family"],
      info: "Show each agent's latest choice or its model family. Changing the view restarts the recording." },
    { key: "roundsPerSecond", label: "Rounds per second", type: "number", default: 1, min: 0.25, max: 8, step: 0.25,
      info: "Set how quickly pairs play. Changing the speed restarts the recording." },
  ];
  readonly metricSchema: readonly MetricDescriptor[] = [
    { key: "leadingShare", label: "Share on the leading name", range: [0, 1], featured: true },
    { key: "distinctNames", label: "Names in play" },
  ];

  private replay = DEFAULT_REPLAY;
  private speed = 1;
  private position = 0;
  private clockError = 0;
  private pair = -1;
  private familyView = false;
  private width = 0;
  private blocks: Block[] = [];
  private state = new Float32Array(0);
  private names = new Int32Array(0);
  private counts = new Int32Array(0);
  private familyColours: number[] = [];

  init(width: number, height: number, params: SimParams): void {
    const replay = NAMING_GAME_REPLAYS.find(r => r.id === params.recording) ?? DEFAULT_REPLAY;
    this.replay = replay;
    this.position = 0;
    this.clockError = 0;
    this.pair = -1;
    this.speed = typeof params.roundsPerSecond === "number" && Number.isFinite(params.roundsPerSecond)
      ? Math.max(0.25, Math.min(8, params.roundsPerSecond)) : 1;
    this.familyView = params.colourBy === "family";
    this.width = width;
    this.blocks = agentBlocks(width, height, replay.population);
    this.state = new Float32Array(width * height * 3).fill(0x14 / 255);
    this.names = new Int32Array(replay.population);
    this.counts = new Int32Array(replay.pool.length);
    this.familyColours = replay.families.map(f => FAMILY_COLOURS[FAMILIES.indexOf(f) % FAMILY_COLOURS.length]);

    const initial = replay.pool.indexOf(replay.initialConvention ?? "");
    const committed = replay.pool.indexOf(replay.committedName ?? "");
    for (let agent = 0; agent < replay.population; agent++) {
      const name = replay.agentFamily[agent] < 0 ? committed : initial;
      this.names[agent] = name;
      if (name >= 0) this.counts[name]++;
      this.paint(agent, false);
    }
    this.step(0);
  }

  step(dt: number): void {
    if (!this.state.length || this.isComplete()) return;
    // Carry sub-frame rounding error so equal elapsed times reach the same
    // interaction boundary at different frame rates.
    const increment = dt * this.speed - this.clockError;
    const nextPosition = this.position + increment;
    this.clockError = (nextPosition - this.position) - increment;
    this.position = Math.min(this.replay.rounds + 2, nextPosition);
    const pairsPerRound = this.replay.population / 2;
    const end = this.replay.pairs.length / 2;
    // Compare with the recorded boundary in rounds. This also makes round
    // zero's first pair visible at init, before the renderer starts its clock.
    let target = this.pair;
    while (target < end) {
      const next = target + 1;
      const boundary = Math.floor(next / pairsPerRound) + (next % pairsPerRound) / pairsPerRound;
      if (this.position < boundary) break;
      target = next;
    }
    if (target === this.pair) return;
    const { pairs, choices } = this.replay;
    if (this.pair >= 0) {
      this.paint(pairs[this.pair * 2], false);
      this.paint(pairs[this.pair * 2 + 1], false);
    }
    for (let pair = this.pair + 1; pair <= target && pair < end; pair++) {
      for (let i = pair * 2; i < pair * 2 + 2; i++) {
        const agent = pairs[i];
        const previous = this.names[agent];
        if (previous >= 0) this.counts[previous]--;
        this.names[agent] = choices[i];
        this.counts[choices[i]]++;
        this.paint(agent, pair === target);
      }
    }
    this.pair = target;
  }

  private paint(agent: number, lit: boolean): void {
    const family = this.replay.agentFamily[agent];
    const name = this.names[agent];
    const rgb = this.familyView
      ? (family < 0 ? COMMITTED : this.familyColours[family])
      : (name < 0 ? NO_NAME : NAME_COLOURS[name % NAME_COLOURS.length]);
    const r = (rgb >> 16) / 255, g = ((rgb >> 8) & 255) / 255, b = (rgb & 255) / 255;
    const { x, y, w, h } = this.blocks[agent];
    const ring = lit ? Math.max(1, Math.round(w * 0.035)) : 0;
    for (let dy = 0; dy < h; dy++) {
      let i = ((y + dy) * this.width + x) * 3;
      for (let dx = 0; dx < w; dx++) {
        const edge = dx < ring || dy < ring || dx >= w - ring || dy >= h - ring;
        this.state[i++] = edge ? 1 : r;
        this.state[i++] = edge ? 1 : g;
        this.state[i++] = edge ? 1 : b;
      }
    }
  }

  readState(): Float32Array { return this.state; }

  readMetrics(out: Float32Array): void {
    let largest = 0, distinct = 0;
    for (let i = 0; i < this.counts.length; i++) {
      largest = Math.max(largest, this.counts[i]);
      if (this.counts[i] > 0) distinct++;
    }
    out[0] = largest / this.replay.population;
    out[1] = distinct;
  }

  isComplete(): boolean { return this.position >= this.replay.rounds + 2; }

  destroy(): void {
    this.state = new Float32Array(0);
    this.names = new Int32Array(0);
    this.counts = new Int32Array(0);
    this.blocks = [];
    this.familyColours = [];
  }
}

export function agentBlocks(width: number, height: number, population: number): Block[] {
  let columns = 1, pitch = 0;
  for (let n = 1; n <= population; n++) {
    const candidate = Math.min(width / n, height / Math.ceil(population / n));
    if (candidate > pitch) {
      columns = n;
      pitch = candidate;
    }
  }
  const rows = Math.ceil(population / columns);
  const side = Math.max(0, Math.floor(pitch) - Math.max(1, Math.round(pitch * 0.08)));
  return Array.from({ length: population }, (_, i) => {
    const row = Math.floor(i / columns);
    const rowLength = Math.min(columns, population - row * columns);
    return {
      x: Math.floor((width - rowLength * pitch) / 2 + (i % columns + 0.5) * pitch - side / 2),
      y: Math.floor((height - rows * pitch) / 2 + (row + 0.5) * pitch - side / 2),
      w: side, h: side,
    };
  });
}

export function selfTest(): boolean {
  const kernel = new NamingGameKernel();
  kernel.init(160, 100, {});
  const state = kernel.readState();
  const out = new Float32Array(2);
  kernel.step(0.25);
  kernel.readMetrics(out);
  const ok = state === kernel.readState() && state.length === 160 * 100 * 3
    && out[0] > 0 && out[0] <= 1 && out[1] >= 1;
  kernel.destroy();
  return ok;
}
