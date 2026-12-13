// 160 decimal places cover every float32 offset exactly, with ample room for
// sub-cell pans at the maximum zoom. Only the reference orbit uses BigInt in a loop.
const PLACES = 160;
const UNIT = 10n ** BigInt(PLACES);
export const decimalPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

export function fixed(value: string | number): bigint {
  const s = String(value);
  if (!decimalPattern.test(s) || !Number.isFinite(Number(s))) throw new RangeError("Invalid finite decimal");
  const [mantissa, exponent] = s.replace(/^[+-]/, "").toLowerCase().split("e");
  const [whole, fraction = ""] = mantissa.split(".");
  const digits = whole + fraction;
  const end = whole.length + Number(exponent ?? 0) + PLACES;
  if (end <= 0 || Number(s) === 0) return 0n;
  const n = BigInt(digits.slice(0, end)) * 10n ** BigInt(Math.max(0, end - digits.length));
  return s.startsWith("-") ? -n : n;
}

export function decimal(value: bigint): string {
  const digits = (value < 0n ? -value : value).toString().padStart(PLACES + 1, "0");
  const tail = digits.slice(-PLACES).replace(/0+$/, "");
  return (value < 0n ? "-" : "") + digits.slice(0, -PLACES) + (tail ? "." + tail : "");
}

/** The exact binary value, including the low bits omitted by Number.toString(). */
export function binaryDecimal(value: number): string {
  if (value === 0 || Number.isSafeInteger(value)) return String(value);
  const bits = new DataView(new ArrayBuffer(8));
  bits.setFloat64(0, Math.abs(value));
  const raw = bits.getBigUint64(0);
  const biased = Number(raw >> 52n);
  const mantissa = (raw & ((1n << 52n) - 1n)) + (biased ? 1n << 52n : 0n);
  const power = Math.max(1, biased) - 1023 - 52;
  const sign = value < 0 ? "-" : "";
  return power >= 0 ? sign + (mantissa << BigInt(power)).toString()
    : sign + (mantissa * 5n ** BigInt(-power)).toString() + "e" + power;
}

type Params = Record<string, number | string | boolean>;
export type CentreKey = "centerX" | "centerY";
export const exactKey = (key: CentreKey) => key === "centerX" ? "exactCenterX" : "exactCenterY";

export function centreDecimal(params: Params, key: CentreKey): string {
  const exact = params[exactKey(key)];
  const value = params[key] ?? (key === "centerX" ? -0.5 : 0);
  return typeof exact === "string" && decimalPattern.test(exact) && Number(exact) === value
    ? exact : String(value);
}

export function setCentre(params: Params, key: CentreKey, value: bigint, min: number, max: number): void {
  const lower = fixed(min), upper = fixed(max);
  const exact = decimal(value < lower ? lower : value > upper ? upper : value);
  params[exactKey(key)] = exact;
  params[key] = Number(exact);
}

export function referenceOrbit(re: bigint, im: bigint, limit: number): Float32Array {
  // RG hold Z; B holds |Z|² - 4 before conversion to float. A reference
  // exactly on the bailout circle needs the sign of a sub-ulp perturbation.
  const orbit = new Float32Array(4 * (limit + 1));
  orbit[2] = -4;
  let x = 0n, y = 0n;
  let xx = 0n, yy = 0n;
  for (let n = 1; n <= limit; n++) {
    const nextX = (xx - yy) / UNIT + re;
    y = (2n * x * y) / UNIT + im;
    x = nextX;
    xx = x * x;
    yy = y * y;
    const distance = xx + yy - 4n * UNIT * UNIT;
    orbit[4 * n] = Number(x) / Number(UNIT);
    orbit[4 * n + 1] = Number(y) / Number(UNIT);
    orbit[4 * n + 2] = Number(distance / UNIT) / Number(UNIT);
    if (distance > 0n) return orbit.subarray(0, 4 * (n + 1));
  }
  return orbit;
}
