type SimParams = Record<string, number | boolean | string>;

export const BUBBLE = 0;
export const INSERTION = 1;
export const SELECTION = 2;

export const ACTIVE = 0;
export const MOVABLE = 1;
export const IMMOVABLE = 2;

export const ALGOTYPE_OPTIONS = ["bubble", "insertion", "selection", "bubble-insertion", "bubble-selection", "insertion-selection", "all-three"] as const;
const ALGOTYPE_MIXES: readonly (readonly number[])[] = [
  [BUBBLE],
  [INSERTION],
  [SELECTION],
  [BUBBLE, INSERTION],
  [BUBBLE, SELECTION],
  [INSERTION, SELECTION],
  [BUBBLE, INSERTION, SELECTION],
];
export const VALUE_OPTIONS = ["distinct", "repeated"] as const;
export const FROZEN_KIND_OPTIONS = ["movable", "immovable"] as const;
export const REPEATED_DISTINCT_VALUES = 10;

export function numberParam(params: SimParams, key: string, fallback: number): number {
  const value = params[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function enumIndex(params: SimParams, key: string, options: readonly string[]): number {
  const value = params[key];
  const index = typeof value === "string" ? options.indexOf(value) : -1;
  return index < 0 ? 0 : index;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function seedFrom(params: SimParams): number {
  return (Math.floor(numberParam(params, "seed", 1)) >>> 0) || 1;
}

export function nextRandomState(state: number): number {
  let x = state;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return x >>> 0;
}

/** Both engines start with the same tuples. Return the stream position for serial activation. */
export function seedRows(
  w: number, h: number, seed: number, algotypeChoice: number, valueChoice: number,
  frozenShare: number, frozenKindChoice: number, values: Int32Array,
  algotypes: Uint8Array, frozen: Uint8Array, scratch: Int32Array,
): number {
  function random(): number {
    seed = nextRandomState(seed);
    return seed / 0x100000000;
  }

  function shuffleRow(cells: Int32Array | Uint8Array, base: number, length: number): void {
    for (let i = length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const held = cells[base + i];
      cells[base + i] = cells[base + j];
      cells[base + j] = held;
    }
  }

  const mix = ALGOTYPE_MIXES[algotypeChoice];
  const repeated = valueChoice === 1;
  const brokenPerRow = Math.min(w, Math.round(frozenShare * w));
  const brokenKind = frozenKindChoice === 1 ? IMMOVABLE : MOVABLE;

  for (let y = 0; y < h; y += 1) {
    const base = y * w;
    for (let i = 0; i < w; i += 1) {
      values[base + i] = repeated ? Math.floor((i * REPEATED_DISTINCT_VALUES) / w) + 1 : i + 1;
      algotypes[base + i] = mix[i % mix.length];
      frozen[base + i] = ACTIVE;
    }
    shuffleRow(values, base, w);
    shuffleRow(algotypes, base, w);

    for (let i = 0; i < w; i += 1) scratch[i] = i;
    for (let n = 0; n < brokenPerRow; n += 1) {
      const pick = n + Math.floor(random() * (w - n));
      const column = scratch[pick];
      scratch[pick] = scratch[n];
      scratch[n] = column;
      frozen[base + column] = brokenKind;
    }
  }
  return seed;
}
