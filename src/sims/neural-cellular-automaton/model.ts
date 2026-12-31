import { NCA_WEIGHT_SETS } from "./weights.js";

export const NCA_DEFAULT_WEIGHTS = "butterfly";

type NcaWeights = { w1: Float32Array; b1: Float32Array; w2: Float32Array };

export const NCA_WEIGHT_SET_NAMES: readonly string[] = Object.freeze(
  NCA_WEIGHT_SETS.map(({ name }) => name),
);

const decodedWeights = new Map<string, NcaWeights>();

function decodeFloats(encoded: string): Float32Array {
  const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const floats = new Float32Array(bytes.length / Float32Array.BYTES_PER_ELEMENT);
  for (let i = 0; i < floats.length; i += 1) {
    floats[i] = view.getFloat32(i * Float32Array.BYTES_PER_ELEMENT, true);
  }
  return floats;
}

/** The decoded arrays are shared across runs. Treat them as read-only. */
export function ncaWeights(name: string): NcaWeights {
  const cached = decodedWeights.get(name);
  if (cached) return cached;

  const set = NCA_WEIGHT_SETS.find((entry) => entry.name === name);
  if (!set) throw new Error(`Unknown NCA weight set: ${name}`);
  const { w1, b1, w2 } = set.layers;
  const weights = {
    w1: decodeFloats(w1.data_b64),
    b1: decodeFloats(b1.data_b64),
    w2: decodeFloats(w2.data_b64),
  };
  decodedWeights.set(name, weights);
  return weights;
}

export function ncaSeedCells(width: number, height: number, organisms: number): number[] {
  const cells: number[] = [];
  const y = Math.floor(height / 2);
  for (let i = 0; i < organisms; i += 1) {
    const x = Math.floor(((2 * i + 1) * width) / (2 * organisms));
    cells.push(x, y);
  }
  return cells;
}
