const SAMPLE_SIDE = 64;
const SAMPLE_COUNT = SAMPLE_SIDE * SAMPLE_SIDE;
export const PHASE_COUNT = 4;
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

function createFourierFeatures(): Float32Array {
  const random = new SeededRandom(0x243f6a88);
  const frequencies = new Float64Array(INPUT_COUNT);
  for (let i = 0; i < frequencies.length; i += 1) {
    frequencies[i] = 7 * random.normal();
  }

  const features = new Float32Array(SAMPLE_COUNT * INPUT_COUNT);
  for (let y = 0; y < SAMPLE_SIDE; y += 1) {
    const v = (y + 0.5) / SAMPLE_SIDE;
    for (let x = 0; x < SAMPLE_SIDE; x += 1) {
      const u = (x + 0.5) / SAMPLE_SIDE;
      const offset = (y * SAMPLE_SIDE + x) * INPUT_COUNT;
      for (let k = 0; k < FREQUENCY_COUNT; k += 1) {
        const angle = 2 * Math.PI * (frequencies[2 * k] * u + frequencies[2 * k + 1] * v);
        features[offset + 2 * k] = Math.sin(angle);
        features[offset + 2 * k + 1] = Math.cos(angle);
      }
    }
  }
  return features;
}

const FEATURES = createFourierFeatures();
const ALL_SAMPLES = Uint16Array.from({ length: SAMPLE_COUNT }, (_, sample) => sample);
const PHASE_SAMPLES = Array.from({ length: PHASE_COUNT }, (_, phase) => {
  const samples = new Uint16Array(SAMPLE_COUNT / PHASE_COUNT);
  let next = 0;
  for (let y = phase >> 1; y < SAMPLE_SIDE; y += 2) {
    for (let x = phase & 1; x < SAMPLE_SIDE; x += 2) {
      samples[next++] = y * SAMPLE_SIDE + x;
    }
  }
  return samples;
});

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
    hidden1: new Float32Array(SAMPLE_COUNT * HIDDEN_COUNT),
    hidden2: new Float32Array(SAMPLE_COUNT * HIDDEN_COUNT),
    output: new Float32Array(SAMPLE_COUNT * OUTPUT_COUNT),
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
  samples: Uint16Array,
): void {
  const { rows, cols, weightOffset, biasOffset } = layer;
  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i];
    const inputOffset = sample * cols;
    const outputOffset = sample * rows;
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

/** With a phase, leave the other pixels in the output untouched. */
export function forward(
  params: Float32Array,
  workspace: Workspace,
  phase?: number,
  output = workspace.output,
): Float32Array {
  const samples = phase === undefined ? ALL_SAMPLES : PHASE_SAMPLES[phase];
  forwardLayer(FEATURES, workspace.hidden1, params, first, false, samples);
  forwardLayer(workspace.hidden1, workspace.hidden2, params, second, false, samples);
  forwardLayer(workspace.hidden2, output, params, last, true, samples);
  return output;
}

export function copyOutputPhase(source: Float32Array, destination: Float32Array, phase: number): void {
  const samples = PHASE_SAMPLES[phase];
  for (let i = 0; i < samples.length; i += 1) {
    const offset = samples[i] * OUTPUT_COUNT;
    for (let channel = 0; channel < OUTPUT_COUNT; channel += 1) {
      destination[offset + channel] = source[offset + channel];
    }
  }
}

export function meanSquaredError(output: Float32Array, target: Float32Array): number {
  let squaredError = 0;
  for (let i = 0; i < output.length; i += 1) {
    const error = output[i] - target[i];
    squaredError += error * error;
  }
  return squaredError / output.length;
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
  picture = workspace.output,
): number {
  const samples = PHASE_SAMPLES[phase];
  const valueCount = samples.length * OUTPUT_COUNT;
  const output = forward(params, workspace, phase, picture);
  const { hidden1, hidden2, gradient, delta1, delta2, deltaOutput } = workspace;
  const lossDerivative = 2 / valueCount;
  let squaredError = 0;
  gradient.fill(0);
  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i];
    const hiddenOffset = sample * HIDDEN_COUNT;
    const outputOffset = sample * OUTPUT_COUNT;
    for (let channel = 0; channel < OUTPUT_COUNT; channel += 1) {
      const prediction = output[outputOffset + channel];
      const error = prediction - target[outputOffset + channel];
      squaredError += error * error;
      deltaOutput[channel] = error * lossDerivative * prediction * (1 - prediction);
    }
    accumulateLayerGradient(last, hidden2, hiddenOffset, deltaOutput, params, gradient, delta2);
    applyReluDerivative(delta2, hidden2, hiddenOffset);
    accumulateLayerGradient(second, hidden1, hiddenOffset, delta2, params, gradient, delta1);
    applyReluDerivative(delta1, hidden1, hiddenOffset);
    accumulateLayerGradient(first, FEATURES, sample * INPUT_COUNT, delta1, params, gradient);
  }
  updateAdam(params, gradient, optimiser, learningRate);
  return squaredError / valueCount;
}
