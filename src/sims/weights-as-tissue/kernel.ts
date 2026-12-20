import {
  LAYERS,
  PARAM_COUNT,
  PICTURE_QUARTERS,
  PICTURE_SIDE,
  WEIGHT_COUNT,
  SeededRandom,
  createOptimiserState,
  createWorkspace,
  initParams,
  pictureMeanSquaredError,
  redrawPicture,
  resetOptimiser,
  trainStep,
  trainingPhase,
} from "./network.js";
import { TARGET_IDS, targetRgb, type TargetId } from "./targets.js";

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
  readonly metricSchema?: readonly MetricDescriptor[];
  readMetrics?(out: Float32Array): void;
}

interface Rectangle {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface PicturePanel extends Rectangle {
  readonly scale: number;
}

interface WeightPanel {
  readonly layer: number;
  readonly rows: number;
  readonly cols: number;
  readonly offset: number;
  readonly x: number;
  readonly y: number;
  readonly cellWidth: number;
  readonly cellHeight: number;
}

interface Layout {
  readonly picture: PicturePanel;
  readonly weights: readonly WeightPanel[];
}

const CHANNELS = 3;
const PANEL_GAP = 6;
const LESION_STEP = 600;
const HEALING_STEPS = 200;
const DEFAULT_LEARNING_RATE = 0.005;
const EMPTY_LAYOUT: Layout = {
  picture: { x: 0, y: 0, width: 0, height: 0, scale: 1 },
  weights: [],
};

function weightPanel(layer: number, x: number, y: number, cellSize: number): WeightPanel {
  const { rows, cols, weightOffset } = LAYERS[layer];
  return { layer, rows, cols, offset: weightOffset, x, y, cellWidth: cellSize, cellHeight: cellSize };
}

function firstFreeRectangle(
  width: number,
  height: number,
  gridWidth: number,
  gridHeight: number,
  occupied: readonly Rectangle[],
): Rectangle | undefined {
  // A free rectangle can slide left and down until it meets an edge.
  const xs = [0, ...occupied.map((rect) => rect.x + rect.width)];
  const ys = [0, ...occupied.map((rect) => rect.y + rect.height)];
  for (const y of ys) {
    for (const x of xs) {
      if (x + width > gridWidth || y + height > gridHeight) continue;
      if (occupied.every((rect) =>
        x + width <= rect.x || x >= rect.x + rect.width ||
        y + height <= rect.y || y >= rect.y + rect.height
      )) {
        return { x, y, width, height };
      }
    }
  }
  return undefined;
}

function smallLayout(width: number, height: number): Layout {
  const picture = width >= PICTURE_SIDE && height >= PICTURE_SIDE
    ? { x: 0, y: height - PICTURE_SIDE, width: PICTURE_SIDE, height: PICTURE_SIDE, scale: 1 }
    : EMPTY_LAYOUT.picture;
  const occupied: Rectangle[] = picture.width > 0 ? [picture] : [];
  const weights: WeightPanel[] = [];
  for (let layer = 0; layer < LAYERS.length; layer += 1) {
    const { cols, rows } = LAYERS[layer];
    const rect = firstFreeRectangle(cols, rows, width, height, occupied);
    if (rect) {
      occupied.push(rect);
      weights.push(weightPanel(layer, rect.x, rect.y, 1));
    }
  }
  return { picture, weights };
}

function createLayout(width: number, height: number): Layout {
  const landscape = width >= height;
  const shorter = Math.min(width, height);
  if (shorter < 128 || Math.max(width, height) < 160) return smallLayout(width, height);

  const matrixSide = LAYERS[0].rows;
  const outputRows = LAYERS[2].rows;
  // Reserve room for at least one column of weights in landscape, or one
  // row of square matrices and the output matrix in portrait.
  const pictureLimit = landscape
    ? Math.min(height, width - matrixSide - PANEL_GAP)
    : Math.min(width, height - matrixSide - outputRows - 2 * PANEL_GAP);
  const scale = Math.floor(pictureLimit / PICTURE_SIDE);
  const pictureSize = PICTURE_SIDE * scale;
  const availableWidth = landscape ? width - pictureSize - PANEL_GAP : width;
  const availableHeight = landscape ? height : height - pictureSize - PANEL_GAP;

  const areaLimit = Math.floor(pictureSize / matrixSide);
  const across = Math.min(
    areaLimit,
    Math.floor((availableWidth - PANEL_GAP) / (2 * matrixSide)),
    Math.floor((availableHeight - PANEL_GAP) / (matrixSide + outputRows)),
  );
  const stacked = Math.min(
    areaLimit,
    Math.floor(availableWidth / matrixSide),
    Math.floor((availableHeight - 2 * PANEL_GAP) / (2 * matrixSide + outputRows)),
  );
  const sideBySide = across >= stacked;
  const cellSize = Math.max(across, stacked);
  const square = matrixSide * cellSize;
  const outputHeight = outputRows * cellSize;
  const bankWidth = sideBySide ? 2 * square + PANEL_GAP : square;
  const bankHeight = sideBySide
    ? square + PANEL_GAP + outputHeight
    : 2 * (square + PANEL_GAP) + outputHeight;

  const left = Math.floor((width - pictureSize - PANEL_GAP - bankWidth) / 2);
  const bottom = Math.floor((height - pictureSize - PANEL_GAP - bankHeight) / 2);
  const picture: PicturePanel = {
    x: landscape ? left : Math.floor((width - pictureSize) / 2),
    y: landscape ? Math.floor((height - pictureSize) / 2) : bottom + bankHeight + PANEL_GAP,
    width: pictureSize,
    height: pictureSize,
    scale,
  };
  const bankX = landscape ? picture.x + pictureSize + PANEL_GAP : Math.floor((width - bankWidth) / 2);
  const bankY = landscape ? Math.floor((height - bankHeight) / 2) : bottom;
  const topRow = bankY + bankHeight - square;
  const weights = [
    weightPanel(0, bankX, topRow, cellSize),
    sideBySide
      ? weightPanel(1, bankX + square + PANEL_GAP, topRow, cellSize)
      : weightPanel(1, bankX, topRow - square - PANEL_GAP, cellSize),
    weightPanel(2, bankX + Math.floor((bankWidth - square) / 2), bankY, cellSize),
  ];
  return { picture, weights };
}

function numberParam(value: SimParams[string] | undefined, fallback: number, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export class WeightsAsTissueKernel implements SimKernel {
  readonly name = "Weights as Tissue";
  readonly channelCount = CHANNELS;
  readonly channelLabels = ["Red", "Green", "Blue"] as const;
  readonly channelRanges = [[0, 1], [0, 1], [0, 1]] as const;

  readonly paramSchema = [
    {
      key: "target",
      label: "Target picture",
      type: "enum",
      default: "butterfly",
      options: TARGET_IDS,
      info: "Choose the picture the network learns to draw. Changing it starts a new network.",
      group: "Picture",
    },
    {
      key: "learningRate",
      label: "Learning rate",
      type: "number",
      default: DEFAULT_LEARNING_RATE,
      min: 0.0005,
      max: 0.02,
      step: 0.0005,
      live: true,
      info: "Set how far each training update can move the weights.",
      group: "Training",
    },
    {
      key: "stepsPerFrame",
      label: "Steps per frame",
      type: "number",
      default: 1,
      min: 1,
      max: 8,
      step: 1,
      live: true,
      info: "More updates per frame speed up learning and use more computation.",
      group: "Training",
    },
    {
      key: "damageMode",
      label: "Brush mode",
      type: "enum",
      default: "zero",
      options: ["zero", "noise"],
      live: true,
      info: "Choose whether the brush wipes the weights it touches or adds noise to them.",
      group: "Damage",
    },
    {
      key: "keepTraining",
      label: "Keep training",
      type: "boolean",
      default: true,
      live: true,
      info: "Pause or resume learning. You can still damage the weights while training is paused.",
      group: "Training",
    },
    {
      key: "openingLesion",
      label: "Opening lesion",
      type: "number",
      default: 0,
      min: 0,
      max: 0.9,
      step: 0.05,
      info: "Choose the share of weights wiped once after 600 training steps. Changing it starts a new network.",
      group: "Damage",
    },
  ] as const satisfies readonly ParamDescriptor[];

  readonly metricSchema = [
    { key: "loss", label: "Picture error", featured: true },
    { key: "healing", label: "Weights healing", range: [0, 1] },
  ] as const satisfies readonly MetricDescriptor[];

  readonly params = new Float32Array(PARAM_COUNT);
  private readonly workspace = createWorkspace();
  private readonly picture = new Float32Array(PICTURE_SIDE * PICTURE_SIDE * CHANNELS);
  private readonly optimiser = createOptimiserState();
  private readonly brushRandom = new SeededRandom(0);
  private readonly lesionRandom = new SeededRandom(0);
  private readonly lesionIndices = new Uint16Array(WEIGHT_COUNT);
  private readonly healingUntil = new Float64Array(PARAM_COUNT);

  private width = 0;
  private height = 0;
  private state = new Float32Array(0);
  private panels = EMPTY_LAYOUT;
  private initialised = false;
  private seed = 1;
  private targetId: TargetId = "butterfly";
  private target = targetRgb(this.targetId);
  private lesionSize = 0;
  private healingCount = 0;
  private pictureCalls = 0;
  private loss = 0;
  private learningRate = DEFAULT_LEARNING_RATE;
  private stepsPerFrame = 1;
  private addNoise = false;
  private keepTraining = true;

  get trainingSteps(): number {
    return this.optimiser.steps;
  }

  get layout(): Layout {
    return this.panels;
  }

  init(width: number, height: number, params: SimParams): void {
    this.learningRate = numberParam(params.learningRate, DEFAULT_LEARNING_RATE, 0.0005, 0.02);
    this.stepsPerFrame = Math.floor(numberParam(params.stepsPerFrame, 1, 1, 8));
    this.addNoise = params.damageMode === "noise";
    this.keepTraining = params.keepTraining !== false;

    const seed = numberParam(params.seed, 1, 0, 0xffffffff) >>> 0;
    const targetId = params.target === "planarian" || params.target === "aw-mark"
      ? params.target
      : "butterfly";
    const lesionSize = numberParam(params.openingLesion, 0, 0, 0.9);
    const gridChanged = width !== this.width || height !== this.height;
    if (this.initialised && !gridChanged &&
        seed === this.seed && targetId === this.targetId && lesionSize === this.lesionSize) return;

    if (!this.initialised || gridChanged) {
      this.width = width;
      this.height = height;
      this.state = new Float32Array(width * height * CHANNELS);
      this.panels = createLayout(width, height);
      for (const panel of this.panels.weights) {
        // The rim marks the extent of the matrix even when every weight is zero.
        const rim = Math.max(1, Math.min(2, Math.floor(panel.cellWidth / 2)));
        const left = Math.max(0, panel.x - rim);
        const bottom = Math.max(0, panel.y - rim);
        const right = Math.min(width, panel.x + panel.cols * panel.cellWidth + rim);
        const top = Math.min(height, panel.y + panel.rows * panel.cellHeight + rim);
        this.drawBlock(left, bottom, right - left, top - bottom, 0.22, 0.28, 0.32);
      }
    }
    this.initialised = true;
    this.seed = seed;
    this.targetId = targetId;
    this.target = targetRgb(targetId);
    this.lesionSize = lesionSize;

    initParams(seed, this.params);
    resetOptimiser(this.optimiser);
    this.brushRandom.reset(seed ^ 0x9e3779b9);
    this.lesionRandom.reset(seed ^ 0x85ebca6b);
    this.healingUntil.fill(0);
    this.healingCount = 0;
    this.pictureCalls = 0;
    this.refreshPicture();
  }

  step(_dt: number): void {
    if (!this.initialised || !this.keepTraining) return;
    for (let i = 0; i < this.stepsPerFrame; i += 1) {
      const phase = trainingPhase(this.trainingSteps);
      trainStep(this.params, this.target, this.workspace, this.optimiser, this.learningRate, phase);
      if (this.trainingSteps === LESION_STEP && this.lesionSize > 0) {
        this.applyOpeningLesion();
        this.refreshHealing();
        this.refreshPicture();
        return;
      }
    }
    this.refreshHealing();
    const quarter = this.pictureCalls % PICTURE_QUARTERS;
    this.pictureCalls += 1;
    this.refreshPicture(quarter);
  }

  readState(): Float32Array {
    return this.state;
  }

  readMetrics(out: Float32Array): void {
    out[0] = this.loss;
    out[1] = this.healingCount / WEIGHT_COUNT;
  }

  applyImpulse(x: number, y: number, radius: number, strength: number): void {
    const radiusSquared = radius * radius;
    let hit = false;
    const panels = this.panels.weights;
    for (let i = 0; i < panels.length; i += 1) {
      const panel = panels[i];
      const initScale = LAYERS[panel.layer].initScale;
      for (let row = 0; row < panel.rows; row += 1) {
        const bottom = panel.y + row * panel.cellHeight;
        const dy = Math.max(0, bottom - y, y - (bottom + panel.cellHeight));
        const dySquared = dy * dy;
        if (dySquared > radiusSquared) continue;
        for (let col = 0; col < panel.cols; col += 1) {
          const left = panel.x + col * panel.cellWidth;
          const dx = Math.max(0, left - x, x - (left + panel.cellWidth));
          if (dx * dx + dySquared > radiusSquared) continue;

          const index = panel.offset + row * panel.cols + col;
          if (this.addNoise) {
            this.params[index] += strength * initScale * this.brushRandom.normal();
          } else {
            this.params[index] *= 1 - strength;
          }
          this.markHealing(index);
          hit = true;
        }
      }
    }
    if (hit) this.refreshPicture();
  }

  destroy(): void {
    this.initialised = false;
    this.state = new Float32Array(0);
    this.panels = EMPTY_LAYOUT;
    this.loss = 0;
    this.healingCount = 0;
  }

  private markHealing(index: number): void {
    if (this.healingUntil[index] <= this.trainingSteps) this.healingCount += 1;
    this.healingUntil[index] = this.trainingSteps + HEALING_STEPS;
  }

  private refreshHealing(): void {
    if (this.healingCount === 0) return;
    let count = 0;
    const step = this.trainingSteps;
    for (let i = 0; i < this.healingUntil.length; i += 1) {
      if (this.healingUntil[i] > step) count += 1;
    }
    this.healingCount = count;
  }

  private applyOpeningLesion(): void {
    let next = 0;
    for (let layer = 0; layer < LAYERS.length; layer += 1) {
      const { weightOffset, biasOffset } = LAYERS[layer];
      for (let i = weightOffset; i < biasOffset; i += 1) {
        this.lesionIndices[next++] = i;
      }
    }
    // Partial Fisher-Yates sampling selects distinct matrix weights.
    const count = Math.round(this.lesionSize * WEIGHT_COUNT);
    for (let i = 0; i < count; i += 1) {
      const choice = i + Math.floor(this.lesionRandom.uniform() * (WEIGHT_COUNT - i));
      const index = this.lesionIndices[choice];
      this.lesionIndices[choice] = this.lesionIndices[i];
      this.params[index] = 0;
      this.markHealing(index);
    }
  }

  private refreshPicture(quarter?: number): void {
    redrawPicture(this.params, this.workspace, this.picture, quarter);
    this.loss = pictureMeanSquaredError(this.picture, this.target);
    this.drawPicture(quarter);
    this.drawWeights();
  }

  private drawPicture(quarter?: number): void {
    const picture = this.panels.picture;
    if (picture.width === 0) return;
    const output = this.picture;
    const startX = quarter === undefined ? 0 : quarter & 1;
    const startY = quarter === undefined ? 0 : quarter >> 1;
    const increment = quarter === undefined ? 1 : 2;
    for (let y = startY; y < PICTURE_SIDE; y += increment) {
      // WebGL places grid row zero at the bottom of the screen.
      const bottom = picture.y + (PICTURE_SIDE - 1 - y) * picture.scale;
      for (let x = startX; x < PICTURE_SIDE; x += increment) {
        const src = (y * PICTURE_SIDE + x) * CHANNELS;
        this.drawBlock(
          picture.x + x * picture.scale, bottom, picture.scale, picture.scale,
          output[src], output[src + 1], output[src + 2],
        );
      }
    }
  }

  private drawWeights(): void {
    const weights = this.panels.weights;
    for (let i = 0; i < weights.length; i += 1) {
      const panel = weights[i];
      const initScale = LAYERS[panel.layer].initScale;
      for (let row = 0; row < panel.rows; row += 1) {
        for (let col = 0; col < panel.cols; col += 1) {
          const weight = this.params[panel.offset + row * panel.cols + col];
          // A square-root scale makes small updates visible in a freshly brushed matrix.
          const brightness = Math.sqrt(Math.tanh(Math.abs(weight) / initScale));
          const negative = weight < 0;
          this.drawBlock(
            panel.x + col * panel.cellWidth, panel.y + row * panel.cellHeight,
            panel.cellWidth, panel.cellHeight,
            (negative ? 0.12 : 1) * brightness,
            (negative ? 0.66 : 0.45) * brightness,
            (negative ? 1 : 0.08) * brightness,
          );
        }
      }
    }
  }

  private drawBlock(x: number, y: number, width: number, height: number, r: number, g: number, b: number): void {
    const stride = this.width * CHANNELS;
    let rowStart = (y * this.width + x) * CHANNELS;
    for (let row = 0; row < height; row += 1) {
      const end = rowStart + width * CHANNELS;
      for (let cell = rowStart; cell < end; cell += CHANNELS) {
        this.state[cell] = r;
        this.state[cell + 1] = g;
        this.state[cell + 2] = b;
      }
      rowStart += stride;
    }
  }
}

export function selfTest(): boolean {
  const kernel = new WeightsAsTissueKernel();
  kernel.init(128, 96, { seed: 1 });
  const state = kernel.readState();
  const out = new Float32Array(2);
  kernel.readMetrics(out);
  const initialLoss = out[0];
  for (let i = 0; i < 4; i += 1) kernel.step(0);
  kernel.readMetrics(out);
  if (!(out[0] < initialLoss) || kernel.trainingSteps !== 4 || kernel.readState() !== state) return false;

  const panel = kernel.layout.weights[0];
  kernel.applyImpulse(panel.x + panel.cellWidth / 2, panel.y + panel.cellHeight / 2, 0, 1);
  kernel.readMetrics(out);
  return kernel.params[panel.offset] === 0 &&
    out[1] === Math.fround(1 / WEIGHT_COUNT) && kernel.trainingSteps === 4;
}
