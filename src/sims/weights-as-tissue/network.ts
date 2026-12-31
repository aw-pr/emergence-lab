export const SAMPLE_SIDE = 256;
export const PICTURE_SIDE = 64;
export const PICTURE_QUARTERS = 4;
const PHASE_SIDE = 8;
export const PHASE_COUNT = PHASE_SIDE * PHASE_SIDE;
const BATCH_SIZE = (SAMPLE_SIDE / PHASE_SIDE) ** 2;
const PICTURE_STRIDE = SAMPLE_SIDE / PICTURE_SIDE;
const PICTURE_OFFSET = PICTURE_STRIDE / 2;
const FREQUENCY_COUNT = 24;
const INPUT_COUNT = 2 * FREQUENCY_COUNT;
const HIDDEN_COUNT = 48;
const OUTPUT_COUNT = 3;
const BETA1 = 0.9;
const BETA2 = 0.999;
const EPSILON = 1e-8;

interface Layer {
  readonly rows: number;
  readonly cols: number;
  readonly weightOffset: number;
  readonly biasOffset: number;
  readonly initScale: number;
}

function denseLayer(rows: number, cols: number, weightOffset: number): Layer {
  return { rows, cols, weightOffset, biasOffset: weightOffset + rows * cols, initScale: Math.sqrt(2 / cols) };
}

const first = denseLayer(HIDDEN_COUNT, INPUT_COUNT, 0);
const second = denseLayer(HIDDEN_COUNT, HIDDEN_COUNT, first.biasOffset + first.rows);
const last = denseLayer(OUTPUT_COUNT, HIDDEN_COUNT, second.biasOffset + second.rows);

export const LAYERS = [first, second, last] as const;
export const PARAM_COUNT = last.biasOffset + last.rows;
export const WEIGHT_COUNT = PARAM_COUNT - first.rows - second.rows - last.rows;

export class SeededRandom {
  private state = 0;

  constructor(seed: number) {
    this.reset(seed);
  }

  reset(seed: number): void {
    this.state = seed >>> 0;
  }

  uniform(): number {
    // Mulberry32 permits every unsigned seed, including zero.
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let bits = this.state;
    bits = Math.imul(bits ^ (bits >>> 15), bits | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 0x100000000;
  }

  normal(): number {
    const radius = Math.sqrt(-2 * Math.log(1 - this.uniform()));
    return radius * Math.cos(2 * Math.PI * this.uniform());
  }
}

function createFrequencies(): Float64Array {
  const random = new SeededRandom(0x243f6a88);
  const frequencies = new Float64Array(INPUT_COUNT);
  for (let i = 0; i < frequencies.length; i += 1) {
    frequencies[i] = 7 * random.normal();
  }

  return frequencies;
}

export const FREQUENCIES = createFrequencies();
const PHASE_SAMPLES = Array.from({ length: PHASE_COUNT }, (_, phase) => {
  const samples = new Uint16Array(BATCH_SIZE);
  let next = 0;
  for (let y = Math.floor(phase / PHASE_SIDE); y < SAMPLE_SIDE; y += PHASE_SIDE) {
    for (let x = phase % PHASE_SIDE; x < SAMPLE_SIDE; x += PHASE_SIDE) {
      samples[next++] = y * SAMPLE_SIDE + x;
    }
  }
  return samples;
});

function createFourierFeatures(samples: Uint16Array): Float32Array {
  const features = new Float32Array(BATCH_SIZE * INPUT_COUNT);
  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i];
    const u = (sample % SAMPLE_SIDE + 0.5) / SAMPLE_SIDE;
    const v = (Math.floor(sample / SAMPLE_SIDE) + 0.5) / SAMPLE_SIDE;
    const offset = i * INPUT_COUNT;
    for (let k = 0; k < FREQUENCY_COUNT; k += 1) {
      const angle = 2 * Math.PI * (FREQUENCIES[2 * k] * u + FREQUENCIES[2 * k + 1] * v);
      features[offset + 2 * k] = Math.sin(angle);
      features[offset + 2 * k + 1] = Math.cos(angle);
    }
  }
  return features;
}

// Shared, batch-ordered features let training and picture redraws use the same arithmetic.
const PHASE_FEATURES = PHASE_SAMPLES.map(createFourierFeatures);

export function trainingPhase(step: number): number {
  return (37 * step) % PHASE_COUNT;
}

export function initParams(seed: number, params: Float32Array): void {
  const random = new SeededRandom(seed);
  for (const layer of LAYERS) {
    for (let i = layer.weightOffset; i < layer.biasOffset; i += 1) {
      params[i] = layer.initScale * random.normal();
    }
    params.fill(0, layer.biasOffset, layer.biasOffset + layer.rows);
  }
}

export function createWorkspace() {
  return {
    hidden1: new Float32Array(BATCH_SIZE * HIDDEN_COUNT),
    hidden2: new Float32Array(BATCH_SIZE * HIDDEN_COUNT),
    output: new Float32Array(BATCH_SIZE * OUTPUT_COUNT),
    gradient: new Float64Array(PARAM_COUNT),
    delta1: new Float64Array(HIDDEN_COUNT),
    delta2: new Float64Array(HIDDEN_COUNT),
    deltaOutput: new Float64Array(OUTPUT_COUNT),
  };
}

export function createOptimiserState() {
  return {
    firstMoment: new Float64Array(PARAM_COUNT),
    secondMoment: new Float64Array(PARAM_COUNT),
    steps: 0,
  };
}

export type Workspace = ReturnType<typeof createWorkspace>;
export type OptimiserState = ReturnType<typeof createOptimiserState>;

export function resetOptimiser(optimiser: OptimiserState): void {
  optimiser.firstMoment.fill(0);
  optimiser.secondMoment.fill(0);
  optimiser.steps = 0;
}

function forwardLayer(
  input: Float32Array,
  output: Float32Array,
  params: Float32Array,
  layer: Layer,
  sigmoid: boolean,
): void {
  const { rows, cols, weightOffset, biasOffset } = layer;
  for (let i = 0; i < BATCH_SIZE; i += 1) {
    const inputOffset = i * cols;
    const outputOffset = i * rows;
    for (let row = 0; row < rows; row += 1) {
      const weight = weightOffset + row * cols;
      let sum = params[biasOffset + row];
      for (let col = 0; col < cols; col += 1) {
        sum += params[weight + col] * input[inputOffset + col];
      }
      output[outputOffset + row] = sigmoid ? 1 / (1 + Math.exp(-sum)) : Math.max(0, sum);
    }
  }
}

function forwardBatch(
  params: Float32Array,
  workspace: Workspace,
  phase: number,
): Float32Array {
  forwardLayer(PHASE_FEATURES[phase], workspace.hidden1, params, first, false);
  forwardLayer(workspace.hidden1, workspace.hidden2, params, second, false);
  forwardLayer(workspace.hidden2, workspace.output, params, last, true);
  return workspace.output;
}

function redrawQuarter(params: Float32Array, workspace: Workspace, picture: Float32Array, quarter: number): void {
  const startX = quarter & 1;
  const startY = quarter >> 1;
  // Each picture quarter coincides with one phase of the training lattice.
  const phase = (startX * PICTURE_STRIDE + PICTURE_OFFSET) +
    PHASE_SIDE * (startY * PICTURE_STRIDE + PICTURE_OFFSET);
  const output = forwardBatch(params, workspace, phase);
  let src = 0;
  for (let y = startY; y < PICTURE_SIDE; y += 2) {
    for (let x = startX; x < PICTURE_SIDE; x += 2) {
      const dst = (y * PICTURE_SIDE + x) * OUTPUT_COUNT;
      for (let c = 0; c < OUTPUT_COUNT; c += 1) picture[dst + c] = output[src++];
    }
  }
}

export function redrawPicture(
  params: Float32Array,
  workspace: Workspace,
  picture: Float32Array,
  quarter?: number,
): void {
  if (quarter !== undefined) {
    redrawQuarter(params, workspace, picture, quarter);
  } else {
    for (let q = 0; q < PICTURE_QUARTERS; q += 1) redrawQuarter(params, workspace, picture, q);
  }
}

export function pictureMeanSquaredError(picture: Float32Array, target: Float32Array): number {
  let squaredError = 0;
  let src = 0;
  for (let y = PICTURE_OFFSET; y < SAMPLE_SIDE; y += PICTURE_STRIDE) {
    for (let x = PICTURE_OFFSET; x < SAMPLE_SIDE; x += PICTURE_STRIDE) {
      const dst = (y * SAMPLE_SIDE + x) * OUTPUT_COUNT;
      for (let c = 0; c < OUTPUT_COUNT; c += 1) {
        const error = picture[src++] - target[dst + c];
        squaredError += error * error;
      }
    }
  }
  return squaredError / picture.length;
}

function accumulateLayerGradient(
  layer: Layer,
  input: Float32Array,
  inputOffset: number,
  delta: Float64Array,
  params: Float32Array,
  gradient: Float64Array,
  previousDelta?: Float64Array,
): void {
  const { rows, cols, weightOffset, biasOffset } = layer;
  previousDelta?.fill(0);
  for (let row = 0; row < rows; row += 1) {
    const change = delta[row];
    if (change === 0) continue;
    const weight = weightOffset + row * cols;
    gradient[biasOffset + row] += change;
    for (let col = 0; col < cols; col += 1) {
      gradient[weight + col] += change * input[inputOffset + col];
    }
    if (previousDelta) {
      for (let col = 0; col < cols; col += 1) {
        previousDelta[col] += change * params[weight + col];
      }
    }
  }
}

function applyReluDerivative(delta: Float64Array, activation: Float32Array, offset: number): void {
  for (let i = 0; i < delta.length; i += 1) {
    if (activation[offset + i] === 0) delta[i] = 0;
  }
}

function updateAdam(
  params: Float32Array,
  gradient: Float64Array,
  optimiser: OptimiserState,
  learningRate: number,
): void {
  optimiser.steps += 1;
  const bias1 = 1 - BETA1 ** optimiser.steps;
  const bias2 = 1 - BETA2 ** optimiser.steps;
  const { firstMoment, secondMoment } = optimiser;
  for (let i = 0; i < PARAM_COUNT; i += 1) {
    const g = gradient[i];
    const m = BETA1 * firstMoment[i] + (1 - BETA1) * g;
    const v = BETA2 * secondMoment[i] + (1 - BETA2) * g * g;
    firstMoment[i] = m;
    secondMoment[i] = v;
    params[i] -= learningRate * (m / bias1) / (Math.sqrt(v / bias2) + EPSILON);
  }
}

/** Update the parameters from one phase and return its pre-update loss. */
export function trainStep(
  params: Float32Array,
  target: Float32Array,
  workspace: Workspace,
  optimiser: OptimiserState,
  learningRate: number,
  phase: number,
): number {
  const samples = PHASE_SAMPLES[phase];
  const valueCount = samples.length * OUTPUT_COUNT;
  const output = forwardBatch(params, workspace, phase);
  const features = PHASE_FEATURES[phase];
  const { hidden1, hidden2, gradient, delta1, delta2, deltaOutput } = workspace;
  const lossDerivative = 2 / valueCount;
  let squaredError = 0;
  gradient.fill(0);
  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i];
    const hiddenOffset = i * HIDDEN_COUNT;
    const outputOffset = i * OUTPUT_COUNT;
    const targetOffset = sample * OUTPUT_COUNT;
    for (let channel = 0; channel < OUTPUT_COUNT; channel += 1) {
      const prediction = output[outputOffset + channel];
      const error = prediction - target[targetOffset + channel];
      squaredError += error * error;
      deltaOutput[channel] = error * lossDerivative * prediction * (1 - prediction);
    }
    accumulateLayerGradient(last, hidden2, hiddenOffset, deltaOutput, params, gradient, delta2);
    applyReluDerivative(delta2, hidden2, hiddenOffset);
    accumulateLayerGradient(second, hidden1, hiddenOffset, delta2, params, gradient, delta1);
    applyReluDerivative(delta1, hidden1, hiddenOffset);
    accumulateLayerGradient(first, features, i * INPUT_COUNT, delta1, params, gradient);
  }
  updateAdam(params, gradient, optimiser, learningRate);
  return squaredError / valueCount;
}
