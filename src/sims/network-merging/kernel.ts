import {
  createOptimiserState, createWorkspace, initParams, pictureMeanSquaredError, redrawPicture,
  PARAM_COUNT, PICTURE_QUARTERS, PICTURE_SIDE, resetOptimiser, trainStep, trainingPhase,
} from "../weights-as-tissue/network.js";
import { targetRgb } from "../weights-as-tissue/targets.js";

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
  readonly channelLabels: readonly string[];
  readonly channelRanges: readonly (readonly [number, number])[];
  readonly paramSchema: readonly ParamDescriptor[];
  readonly metricSchema: readonly MetricDescriptor[];
  init(width: number, height: number, params: SimParams): void;
  step(dt: number): void;
  readState(): Float32Array;
  readMetrics(out: Float32Array): void;
  destroy(): void;
}

interface Panel {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly scale: number;
}

interface Layout {
  readonly a: Panel | null;
  readonly blend: Panel | null;
  readonly b: Panel | null;
}

const EMPTY: Layout = { a: null, blend: null, b: null };
const TARGET_A = targetRgb("butterfly");
const TARGET_B = targetRgb("planarian");
const MIXTURE = TARGET_A.map((value, i) => (value + TARGET_B[i]) / 2);
const FORK = 300;
const FINISH = 900;
const RATE = 0.005;
const PICTURE_VALUES = PICTURE_SIDE * PICTURE_SIDE * 3;

function placePanels(w: number, h: number): Layout {
  const short = Math.min(w, h);
  const long = Math.max(w, h);
  if (short < PICTURE_SIDE) return EMPTY;
  const three = long >= 200 && short >= 80;
  const scale = three
    ? Math.max(1, Math.min(Math.floor((long - 8) / (3 * PICTURE_SIDE)), Math.floor((short - 8) / PICTURE_SIDE)))
    : Math.floor(short / PICTURE_SIDE);
  const size = PICTURE_SIDE * scale;
  const x = Math.floor((w - size) / 2);
  const y = Math.floor((h - size) / 2);
  const panel = (x: number, y: number): Panel => ({ x, y, width: size, height: size, scale });
  const blend = panel(x, y);
  if (!three) return { a: null, blend, b: null };

  // Give the outer pictures breathing room, leaving a band below the blend.
  const gap = Math.max(4, Math.floor((long - 3 * size) / 4));
  const dx = w >= h ? size + gap : 0;
  const dy = w >= h ? 0 : size + gap;
  return { a: panel(x - dx, y + dy), blend, b: panel(x + dx, y - dy) };
}

function numberParam(value: SimParams[string], fallback: number, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(min, Math.min(max, value)) : fallback;
}

export class NetworkMergingKernel implements SimKernel {
  readonly name = "Network Merging";
  readonly channelCount = 3;
  readonly channelLabels = ["Red", "Green", "Blue"] as const;
  readonly channelRanges = [[0, 1], [0, 1], [0, 1]] as const;
  readonly paramSchema: readonly ParamDescriptor[] = [
    { key: "mode", label: "Parents", type: "enum", default: "siblings", options: ["siblings", "strangers"],
      group: "Training", info: "Siblings share their early training. Strangers start independently. Changing parents restarts training." },
    { key: "blend", label: "Blend", type: "number", default: 0.5, min: 0, max: 1, step: 0.01,
      live: true, group: "Blend", info: "Switch off the sweep to hold a blend. Zero gives the butterfly and one gives the planarian once learnt." },
    { key: "autoSweep", label: "Sweep", type: "boolean", default: true,
      live: true, group: "Blend", info: "Move the blend continuously between the two parents." },
    { key: "sweepSteps", label: "Steps per sweep", type: "number", default: 480, min: 120, max: 1800, step: 30,
      live: true, group: "Blend", info: "Simulation steps for one trip from A to B and back." },
    { key: "stepsPerFrame", label: "Training steps per frame", type: "number", default: 1, min: 1, max: 4, step: 1,
      live: true, group: "Training", info: "Take more training steps per frame to learn both pictures sooner. Training ends at step 900." },
  ];
  readonly metricSchema: readonly MetricDescriptor[] = [
    { key: "lossA", label: "Butterfly loss", featured: true },
    { key: "lossB", label: "Planarian loss" },
  ];

  readonly networks = {
    a: new Float32Array(PARAM_COUNT), b: new Float32Array(PARAM_COUNT), blend: new Float32Array(PARAM_COUNT),
  };
  private readonly work = createWorkspace();
  readonly pictures = {
    a: new Float32Array(PICTURE_VALUES), b: new Float32Array(PICTURE_VALUES), blend: new Float32Array(PICTURE_VALUES),
  };
  private readonly adamA = createOptimiserState();
  private readonly adamB = createOptimiserState();
  private width = 0;
  private height = 0;
  private seed = -1;
  private siblings = true;
  private sweep = true;
  private period = 480;
  private heldBlend = 0.5;
  private perFrame = 1;
  private calls = 0;
  private updates = 0;
  private fraction = 0;
  private panels = EMPTY;
  private state = new Float32Array(0);
  private lossA = 0;
  private lossB = 0;

  get alpha(): number { return this.fraction; }
  get trainingSteps(): number { return this.updates; }
  get layout(): Layout { return this.panels; }

  init(width: number, height: number, params: SimParams): void {
    const seed = typeof params.seed === "number" ? params.seed >>> 0 : 1;
    const siblings = params.mode !== "strangers";
    this.sweep = params.autoSweep !== false;
    this.heldBlend = numberParam(params.blend, 0.5, 0, 1);
    this.period = Math.round(numberParam(params.sweepSteps, 480, 120, 1800));
    this.perFrame = Math.round(numberParam(params.stepsPerFrame, 1, 1, 4));
    if (this.seed !== seed || this.siblings !== siblings || this.width !== width || this.height !== height) {
      this.seed = seed;
      this.siblings = siblings;
      this.width = width;
      this.height = height;
      this.panels = placePanels(width, height);
      this.state = new Float32Array(width * height * 3);
      this.calls = 0;
      this.updates = 0;
      initParams(seed, this.networks.a);
      if (siblings) this.networks.b.set(this.networks.a);
      else initParams((seed ^ 0x9e3779b9) >>> 0, this.networks.b);
      resetOptimiser(this.adamA);
      resetOptimiser(this.adamB);
      this.renderParents();
    }
    this.renderBlend();
  }

  step(_dt: number): void {
    const end = Math.min(this.updates + this.perFrame, FINISH);
    const finishedThisCall = this.updates < FINISH && end === FINISH;
    const trainedThisCall = this.updates < end;
    while (this.updates < end) {
      const phase = trainingPhase(this.updates);
      if (this.siblings && this.updates < FORK) {
        trainStep(this.networks.a, MIXTURE, this.work, this.adamA, RATE, phase);
        this.networks.b.set(this.networks.a);
        if (this.updates + 1 === FORK) {
          this.adamB.firstMoment.set(this.adamA.firstMoment);
          this.adamB.secondMoment.set(this.adamA.secondMoment);
          this.adamB.steps = this.adamA.steps;
        }
      } else {
        trainStep(this.networks.a, TARGET_A, this.work, this.adamA, RATE, phase);
        trainStep(this.networks.b, TARGET_B, this.work, this.adamB, RATE, phase);
      }
      this.updates++;
    }
    const quarter = finishedThisCall ? undefined : this.calls % PICTURE_QUARTERS;
    this.calls++;
    if (trainedThisCall) this.renderParents(quarter);
    this.renderBlend(quarter);
  }

  private renderParents(quarter?: number): void {
    const { a, b } = this.pictures;
    redrawPicture(this.networks.a, this.work, a, quarter);
    redrawPicture(this.networks.b, this.work, b, quarter);
    this.drawPicture(this.panels.a, a, quarter);
    this.drawPicture(this.panels.b, b, quarter);
  }

  private renderBlend(quarter?: number): void {
    const alpha = this.sweep ? 1 - Math.abs(1 - 2 * ((this.calls % this.period) / this.period)) : this.heldBlend;
    this.fraction = alpha;
    const { a, b, blend } = this.networks;
    if (alpha === 0) blend.set(a);
    else if (alpha === 1) blend.set(b);
    else for (let i = 0; i < blend.length; i++) blend[i] = (1 - alpha) * a[i] + alpha * b[i];
    const picture = this.pictures.blend;
    redrawPicture(blend, this.work, picture, quarter);
    this.lossA = pictureMeanSquaredError(picture, TARGET_A);
    this.lossB = pictureMeanSquaredError(picture, TARGET_B);
    const panel = this.panels.blend;
    this.drawPicture(panel, picture, quarter);
    if (panel && panel.y >= 3) {
      const row = ((panel.y - 3) * this.width + panel.x) * 3;
      const end = row + panel.width * 3;
      this.state.fill(0.16, row, end);
      const thumb = row + Math.round(alpha * (panel.width - 2)) * 3;
      this.state.fill(0.85, thumb, thumb + 6);
    }
  }

  private drawPicture(panel: Panel | null, picture: Float32Array, quarter?: number): void {
    if (!panel) return;
    const stride = this.width * 3;
    const startX = quarter === undefined ? 0 : quarter & 1;
    const startY = quarter === undefined ? 0 : quarter >> 1;
    const increment = quarter === undefined ? 1 : 2;
    for (let py = startY; py < PICTURE_SIDE; py += increment) {
      const row = (panel.y + (PICTURE_SIDE - 1 - py) * panel.scale) * stride + panel.x * 3;
      for (let dy = 0; dy < panel.scale; dy++) {
        const line = row + dy * stride;
        for (let px = startX; px < PICTURE_SIDE; px += increment) {
          const src = (py * PICTURE_SIDE + px) * 3;
          let dest = line + px * panel.scale * 3;
          for (let dx = 0; dx < panel.scale; dx++) {
            this.state[dest++] = picture[src];
            this.state[dest++] = picture[src + 1];
            this.state[dest++] = picture[src + 2];
          }
        }
      }
    }
  }

  readState(): Float32Array { return this.state; }

  readMetrics(out: Float32Array): void {
    out[0] = this.lossA;
    out[1] = this.lossB;
  }

  destroy(): void {
    this.state = new Float32Array(0);
    this.panels = EMPTY;
    this.seed = -1;
  }
}

export function selfTest(): boolean {
  const kernel = new NetworkMergingKernel();
  kernel.init(128, 56, { seed: 1, mode: "strangers", autoSweep: false, blend: 1 });
  kernel.step(1 / 60);
  const metrics = new Float32Array(2);
  kernel.readMetrics(metrics);
  return kernel.trainingSteps === 1 && metrics.every(Number.isFinite)
    && kernel.networks.blend.every((v, i) => Object.is(v, kernel.networks.b[i]));
}
