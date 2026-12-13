import type { MetricDescriptor, ParamDescriptor, SimKernel, SimParams } from "./types.ts";

export const HISTORY_CAPACITY = 512;

/** Share of the plot height left clear above and below an autoscaled line. */
export const AUTOSCALE_PADDING = 0.05;

/**
 * The whole run since the last clear, in a bounded number of points. Raw
 * samples are numbered from 0; with stride s, point k is the mean of raw
 * samples k*s to k*s + s - 1 and sits at time k*s. When a sample would start
 * a point past the capacity, adjacent pairs merge and the stride doubles, so
 * the start of the run is never dropped.
 */
export class MetricsHistory {
  readonly capacity: number;
  private readonly metricCount: number;
  private readonly sums: Float64Array[];
  private readonly last: Float64Array;
  private points = 0;
  /** Raw samples received by the newest point. */
  private fill = 0;
  private accepted = 0;
  private samplesPerPoint = 1;

  constructor(metricCount: number, capacity = HISTORY_CAPACITY) {
    this.metricCount = Math.max(0, Math.floor(metricCount));
    const even = Math.max(2, Math.floor(capacity));
    this.capacity = even - (even % 2);
    this.sums = Array.from({ length: this.metricCount }, () => new Float64Array(this.capacity));
    this.last = new Float64Array(this.metricCount);
  }

  /** Raw samples accepted since the last clear. */
  get count(): number {
    return this.accepted;
  }

  /** Raw samples per point. */
  get stride(): number {
    return this.samplesPerPoint;
  }

  /** A sample with any non-finite value is discarded whole. */
  push(sample: ArrayLike<number>): void {
    for (let m = 0; m < this.metricCount; m += 1) {
      if (!Number.isFinite(sample[m])) return;
    }

    if (this.points === 0 || this.fill === this.samplesPerPoint) {
      if (this.points === this.capacity) this.mergePairs();
      for (const sums of this.sums) sums[this.points] = 0;
      this.points += 1;
      this.fill = 0;
    }

    const newest = this.points - 1;
    for (let m = 0; m < this.metricCount; m += 1) {
      this.sums[m][newest] += sample[m];
      this.last[m] = sample[m];
    }
    this.fill += 1;
    this.accepted += 1;
  }

  clear(): void {
    this.points = 0;
    this.fill = 0;
    this.accepted = 0;
    this.samplesPerPoint = 1;
  }

  /** The raw-sample number each point starts at. */
  times(): number[] {
    const times = new Array<number>(this.points);
    for (let k = 0; k < this.points; k += 1) times[k] = k * this.samplesPerPoint;
    return times;
  }

  /** Per metric, the mean of the raw samples each point has received. */
  values(): number[][] {
    const newest = this.points - 1;
    return this.sums.map((sums) => {
      const values = new Array<number>(this.points);
      for (let k = 0; k < this.points; k += 1) {
        values[k] = sums[k] / (k === newest ? this.fill : this.samplesPerPoint);
      }
      return values;
    });
  }

  /** The last accepted raw sample, or null after a clear. */
  latest(): number[] | null {
    return this.accepted === 0 ? null : Array.from(this.last);
  }

  /** Only ever called with every point full, so the sums of a pair add. */
  private mergePairs(): void {
    const merged = this.points / 2;
    for (const sums of this.sums) {
      for (let k = 0; k < merged; k += 1) sums[k] = sums[2 * k] + sums[2 * k + 1];
    }
    this.points = merged;
    this.samplesPerPoint *= 2;
  }
}

/**
 * Whether the chart's history survives a re-initialisation (INTERFACE.md
 * decision 9). `prev` and `next` are the full parameter sets of the previous
 * and the coming init(), the seed included.
 */
export function historyOnReinit(
  schema: readonly ParamDescriptor[],
  prev: SimParams,
  next: SimParams,
  gridChanged: boolean,
): "clear" | "keep" {
  if (gridChanged) return "clear";
  const live = new Set<string>();
  for (const descriptor of schema) {
    if (descriptor.live === true) live.add(descriptor.key);
  }
  if (live.size === 0) return "clear";
  for (const key of new Set([...Object.keys(prev), ...Object.keys(next)])) {
    if (prev[key] !== next[key] && !live.has(key)) return "clear";
  }
  return "keep";
}

export function chartOpening(
  schema: readonly MetricDescriptor[] | null | undefined,
): "none" | "collapsed" | "expanded" {
  if (!schema || schema.length === 0) return "none";
  return schema.some((descriptor) => descriptor.featured === true) ? "expanded" : "collapsed";
}

/**
 * The one rule for whether a kernel is charted and sampled: it has
 * readMetrics and a schema the chart can open on.
 */
export function sampledMetricSchema(
  kernel: Pick<SimKernel, "metricSchema" | "readMetrics">,
): readonly MetricDescriptor[] | null {
  if (typeof kernel.readMetrics !== "function") return null;
  const schema = kernel.metricSchema;
  return schema && chartOpening(schema) !== "none" ? schema : null;
}

/**
 * Maps a value to a height in the plot: 0 at the bottom, 1 at the top. A
 * fixed range puts its bounds on the plot edges and clamps what falls
 * outside. Without one the values in view span the plot less the padding,
 * and a series with no spread sits at mid-height.
 */
export function verticalScale(
  values: readonly number[],
  range?: readonly [number, number],
): (value: number) => number {
  if (range && Number.isFinite(range[0]) && Number.isFinite(range[1]) && range[1] > range[0]) {
    const [low, high] = range;
    return (value) => Math.min(1, Math.max(0, (value - low) / (high - low)));
  }

  let low = Infinity;
  let high = -Infinity;
  for (const value of values) {
    if (value < low) low = value;
    if (value > high) high = value;
  }
  if (!(high > low)) return () => 0.5;
  const span = 1 - 2 * AUTOSCALE_PADDING;
  return (value) => AUTOSCALE_PADDING + span * ((value - low) / (high - low));
}

/**
 * One line as x, y pairs in plot fractions, oldest point first: x runs from
 * time 0 at the left edge (0) to the newest point at the right edge (1), y
 * from the top of the plot (0) down to its bottom (1). A lone point sits at
 * the left edge; an empty history gives no points.
 */
export function linePoints(
  times: readonly number[],
  values: readonly number[],
  range?: readonly [number, number],
): number[] {
  const count = Math.min(times.length, values.length);
  const points = new Array<number>(count * 2);
  if (count === 0) return points;
  const series = values.length === count ? values : values.slice(0, count);
  const height = verticalScale(series, range);
  const newest = times[count - 1];
  for (let k = 0; k < count; k += 1) {
    points[2 * k] = newest > 0 ? times[k] / newest : 0;
    points[2 * k + 1] = 1 - height(series[k]);
  }
  return points;
}
