/**
 * Hybrid sheet edges: continuation of a cycle of z -> z^2 + c to a nearby
 * parameter, and the lattice fields a sheet is cut against per fragment.
 * Pure: no DOM, no WebGL.
 */

export interface ContinuedCycle {
  re: number;
  im: number;
  /** |d f^p / dz| at the root: below 1 inside the component, above outside. */
  multiplier: number;
}

/**
 * Newton on f_c^p(z) - z from a neighbouring parameter's cycle point. The
 * attracting cycle continues analytically across its component's boundary
 * (it turns repelling), so this gives the sheet's own heights a few cells
 * past the data edge. It fails only near a root point, where the multiplier
 * is 1 and the derivative vanishes. The root it finds may belong to a cycle
 * of a proper divisor of the period; continueCycleBranch rejects that.
 */
export function continueCycle(
  period: number,
  seedRe: number,
  seedIm: number,
  cRe: number,
  cIm: number,
): ContinuedCycle | null {
  let zr = seedRe;
  let zi = seedIm;
  for (let iteration = 0; iteration < 24; iteration += 1) {
    let vr = zr;
    let vi = zi;
    let dr = 1;
    let di = 0;
    for (let step = 0; step < period; step += 1) {
      const nextDr = 2 * (vr * dr - vi * di);
      const nextDi = 2 * (vr * di + vi * dr);
      const nextVr = vr * vr - vi * vi + cRe;
      vi = 2 * vr * vi + cIm;
      vr = nextVr;
      dr = nextDr;
      di = nextDi;
    }
    if (!Number.isFinite(vr + vi + dr + di)) return null;
    const residual = Math.hypot(vr - zr, vi - zi);
    if (residual <= 1e-11) {
      return { re: zr, im: zi, multiplier: Math.hypot(dr, di) };
    }
    const denominatorRe = dr - 1;
    const denominatorIm = di;
    const denominatorSquared = denominatorRe * denominatorRe + denominatorIm * denominatorIm;
    if (denominatorSquared < 1e-12) return null;
    const numeratorRe = vr - zr;
    const numeratorIm = vi - zi;
    zr -= (numeratorRe * denominatorRe + numeratorIm * denominatorIm) / denominatorSquared;
    zi -= (numeratorIm * denominatorRe - numeratorRe * denominatorIm) / denominatorSquared;
    if (zr * zr + zi * zi > 16) return null;
  }
  return null;
}

/** True when the period-p root is really a cycle of a proper divisor of p. */
export function cycleHasLowerPeriod(
  period: number,
  zr: number,
  zi: number,
  cRe: number,
  cIm: number,
): boolean {
  let vr = zr;
  let vi = zi;
  for (let step = 1; step < period; step += 1) {
    const nextVr = vr * vr - vi * vi + cRe;
    vi = 2 * vr * vi + cIm;
    vr = nextVr;
    if (period % step !== 0) continue;
    if (Math.hypot(vr - zr, vi - zi) <= 1e-5) return true;
  }
  return false;
}

/** Further than this from its seed, a root is another branch of the cycle. */
export const CYCLE_BRANCH_JUMP_LIMIT = 0.25;

/**
 * The same branch of the same cycle at a nearby parameter, or null. A root
 * that jumped away from the seed, or that collapsed onto a cycle of a proper
 * divisor of the period (what Newton finds past a root point), is not it.
 */
export function continueCycleBranch(
  period: number,
  seedRe: number,
  seedIm: number,
  cRe: number,
  cIm: number,
): ContinuedCycle | null {
  const root = continueCycle(period, seedRe, seedIm, cRe, cIm);
  if (!root) return null;
  if (Math.hypot(root.re - seedRe, root.im - seedIm) > CYCLE_BRANCH_JUMP_LIMIT) return null;
  if (period > 1 && cycleHasLowerPeriod(period, root.re, root.im, cRe, cIm)) return null;
  return root;
}

/** The standard normal quantile (Acklam's rational approximation). */
export function normalQuantile(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const low = 0.02425;
  if (p <= 0) return Number.NEGATIVE_INFINITY;
  if (p >= 1) return Number.POSITIVE_INFINITY;
  if (p < low || p > 1 - low) {
    const q = Math.sqrt(-2 * Math.log(p < low ? p : 1 - p));
    const value = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    return p < low ? value : -value;
  }
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/**
 * Signed distance to a binary mask's outline in lattice cells, positive
 * inside, clamped to +-limit: sigma times the normal quantile of the mask
 * blurred by a Gaussian of sigma cells. It is exact for a straight edge and
 * its zero runs smoothly through the lattice staircase. Cells beyond the
 * border count as their nearest inside cell, so the window border is no edge.
 */
export function blurredMaskDistance(
  mask: Uint8Array,
  width: number,
  height: number,
  sigma: number,
  limit: number,
): Float32Array {
  const radius = Math.max(1, Math.ceil(sigma * 3));
  const weights = new Float32Array(radius * 2 + 1);
  let total = 0;
  for (let offset = -radius; offset <= radius; offset += 1) {
    weights[offset + radius] = Math.exp(-0.5 * offset * offset / (sigma * sigma));
    total += weights[offset + radius];
  }
  for (let index = 0; index < weights.length; index += 1) weights[index] /= total;
  const horizontal = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      for (let offset = -radius; offset <= radius; offset += 1) {
        const sx = Math.min(width - 1, Math.max(0, x + offset));
        if (mask[row + sx] !== 0) sum += weights[offset + radius];
      }
      horizontal[row + x] = sum;
    }
  }
  const distances = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      for (let offset = -radius; offset <= radius; offset += 1) {
        const sy = Math.min(height - 1, Math.max(0, y + offset));
        sum += horizontal[sy * width + x] * weights[offset + radius];
      }
      const share = Math.min(1 - 1e-6, Math.max(1e-6, sum));
      distances[y * width + x] = Math.max(-limit, Math.min(limit, sigma * normalQuantile(share)));
    }
  }
  return distances;
}

/**
 * Signed distance in lattice cells to the true boundary of each cell's
 * component, positive inside, clamped to +-limit. Where a cell carries a
 * continued cycle the boundary is where that cycle's multiplier reaches 1,
 * placed by the multiplier's own gradient; elsewhere, and deep inside the
 * union of sheets (a period meeting its multiple is no outline), the sampled
 * mask's distance stands.
 */
export function componentBoundaryDistance(
  maskDistance: Float32Array,
  cyclePeriod: Int16Array,
  cycleMultiplier: Float32Array,
  width: number,
  height: number,
  limit: number,
): Float32Array {
  const field = new Float32Array(width * height);
  const known = (index: number, period: number): boolean =>
    cyclePeriod[index] === period && Number.isFinite(cycleMultiplier[index]);
  for (let index = 0; index < field.length; index += 1) {
    const masked = maskDistance[index];
    const period = cyclePeriod[index];
    if (period <= 0 || !Number.isFinite(cycleMultiplier[index])) {
      field[index] = masked;
      continue;
    }
    const x = index % width;
    const y = (index - x) / width;
    const here = cycleMultiplier[index];
    const slope = (low: number, high: number, hasLow: boolean, hasHigh: boolean): number =>
      hasLow && hasHigh
        ? (cycleMultiplier[high] - cycleMultiplier[low]) / 2
        : hasHigh
          ? cycleMultiplier[high] - here
          : hasLow ? here - cycleMultiplier[low] : 0;
    const gx = slope(
      index - 1,
      index + 1,
      x > 0 && known(index - 1, period),
      x + 1 < width && known(index + 1, period),
    );
    const gy = slope(
      index - width,
      index + width,
      y > 0 && known(index - width, period),
      y + 1 < height && known(index + width, period),
    );
    const gradient = Math.hypot(gx, gy);
    const exact = gradient > 1e-5
      ? Math.max(-limit, Math.min(limit, (1 - here) / gradient))
      : here < 1 ? limit : -limit;
    const t = Math.min(1, Math.max(0, (masked - 1.25) / 0.75));
    const blend = t * t * (3 - 2 * t);
    field[index] = exact + (Math.max(exact, masked) - exact) * blend;
  }
  return field;
}
