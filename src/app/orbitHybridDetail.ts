/**
 * Fixed point detail for the hybrid cloud at the live eight-sample opening.
 *
 * Eight successive heights omit part of every cycle longer than eight, so a
 * leaf of period 9 to 32 drawn by points reads as a hollow ring. Once the
 * hybrid cloud is packed, this pass, all of it fixed at build time:
 *
 * 1. Rechecks the unresolved sites below the raised tier at
 *    HYBRID_DETAIL_SETTLE_ITERATIONS, dropping the ones that escape and the
 *    ones a sheet of their now-known period fully covers.
 * 2. Hides points of period above eight inside an accepted bulb outline,
 *    whose own sheet draws them.
 * 3. Resamples each site of period 9 to 32 with 32 samples at the precision
 *    it was first sampled with, moves sites of period up to 16 to an
 *    off-grid c when the period there still matches, and adds a child site
 *    beside some of them. A cycle up to period 16 keeps every phase, a
 *    longer one eight phases spread over the cycle. A site and its children
 *    share the site's original energy.
 * 4. Packs the result in the existing tiers. The rows past a site's own
 *    slot go into further slots, each at its reveal rank, so the reveal stays
 *    monotone and ends on every distinct row.
 *
 * A failed resample leaves its sites as they were. Pure: no DOM, no WebGL;
 * the sampler is passed in.
 */
import { SlotPacker, distinctPointCount } from "./orbitPacking.ts";
import { type BuildPace, type PacedSteps, chunked, runSteps, syncPace } from "./pacedSteps.ts";
import type { OrbitBulbOutlines } from "./orbitBulbs.ts";
import { ORBIT_SURFACE_SHEET_PERIOD_LIMIT } from "./orbitSurface.ts";

/** The only sample count the fixed layout is built for. */
export const HYBRID_DETAIL_SAMPLE_COUNT = 8;
/** Iterations that settle a site the opening sampler left unresolved. */
export const HYBRID_DETAIL_SETTLE_ITERATIONS = 20_000;
/** Longest cycle that keeps every phase. */
export const HYBRID_DETAIL_FULL_CYCLE_LIMIT = 16;
/** Longest cycle the pass resamples; also the samples it reads per site. */
export const HYBRID_DETAIL_PERIOD_LIMIT = 32;
/** Share of resampled sites that may add a child. */
const CHILD_SHARE = 0.23;
/** Chance a site of period up to 16 below the raised tier adds a child. */
const CHILD_CHANCE = 0.4;
/** Span divisor of the off-grid move for a raised-tier site. */
const RAISED_TIER_SPAN = 5;
/** Extra rows are coded below -1 in the entry map: -2 - job * stride - order. */
const ENTRY_ORDER_STRIDE = 32;

export interface HybridDetailCloud {
  positions: Float32Array;
  periods: Float32Array;
  centres: Float32Array;
  boundaries: Float32Array;
  weights: Float32Array;
  sampleIndices: Float32Array;
  rowsBySampleIndex: Uint32Array;
  sampleCount: number;
  slotCount: number;
  boundaryDetailBaseSlots: number;
  buildBytes: number;
}

export interface HybridDetailSample {
  cellCount: number;
  samples: Float32Array;
  sampleCentres: Float32Array;
  periods: ArrayLike<number>;
  escaped: ArrayLike<number>;
}

export interface HybridDetailSampler {
  sample(
    coordinates: Float64Array,
    warmupIterations: number,
    sampleCount: number,
  ): HybridDetailSample | null;
  /** The same sample taken in steps; a sampler without it is called whole. */
  sampleSteps?(
    coordinates: Float64Array,
    warmupIterations: number,
    sampleCount: number,
    pace: BuildPace,
  ): PacedSteps<HybridDetailSample | null>;
}

function* sampleWith(
  sampler: HybridDetailSampler,
  coordinates: Float64Array,
  warmupIterations: number,
  sampleCount: number,
  pace: BuildPace,
): PacedSteps<HybridDetailSample | null> {
  return sampler.sampleSteps
    ? yield* sampler.sampleSteps(coordinates, warmupIterations, sampleCount, pace)
    : sampler.sample(coordinates, warmupIterations, sampleCount);
}

export interface HybridFixedDetailInput<Cloud extends HybridDetailCloud> {
  /** The packed live cloud. Its rows are rewritten in place before packing. */
  cloud: Cloud;
  /** Exact sampled c per slot, NaN where the slot has none or was replaced. */
  siteCoordinates: Float64Array;
  sampler: HybridDetailSampler;
  outlines: OrbitBulbOutlines;
  /** Warmup of the base tier and of the tail refinement tiers. */
  warmupIterations: number;
  refineWarmup: number;
  /** Width and height in c of one cell of the sampler's grid. */
  cellWidth: number;
  cellHeight: number;
  /** Positive rows the cloud draws before this pass. */
  drawnPoints: number;
  /** Coarse sheet cell under a point. */
  coarseCellOf(point: number): number;
  /** Period of the sheet drawn over each coarse cell, dilation included. */
  sheetPeriods: ArrayLike<number> | null;
  /** How much of the drawn sheet stands over c; null when no sheet is drawn. */
  sheetCoverage: ((re: number, im: number, coarseCell: number) => number) | null;
}

export interface HybridFixedDetailStats {
  /** Whether each resample returned; a failed one leaves its sites alone. */
  recheckSampled: boolean;
  detailSampled: boolean;
  offGridSampled: boolean;
  rechecked: number;
  recheckEscaped: number;
  recheckCovered: number;
  /** Positive rows hidden inside accepted bulb outlines. */
  suppressed: number;
  sites: number;
  children: number;
  matched: number;
  childrenKept: number;
  moved: number;
  /** Rows added beyond the sites' own slots. */
  added: number;
}

export interface HybridFixedDetailResult<Cloud extends HybridDetailCloud> {
  cloud: Cloud;
  drawnPoints: number;
  stats: HybridFixedDetailStats;
}

export class HybridDetailLayoutError extends Error {}

/**
 * Hide the drawn points of a cycle too long for the shared mesh that lie
 * inside an accepted bulb outline, whose own sheet draws them. Returns how
 * many were hidden.
 */
export function* hideBulbSheetPointsSteps(
  cloud: Pick<HybridDetailCloud, "positions" | "periods" | "weights" | "sampleIndices" | "sampleCount">,
  outlines: OrbitBulbOutlines,
): PacedSteps<number> {
  const { positions, periods, weights, sampleIndices, sampleCount } = cloud;
  let hidden = 0;
  yield* chunked(weights.length, 1 << 17, (from, to) => {
    for (let point = from; point < to; point += 1) {
      if (periods[point] <= ORBIT_SURFACE_SHEET_PERIOD_LIMIT) continue;
      if (sampleIndices[point] >= sampleCount || !(weights[point] > 0)) continue;
      if (outlines.contains(positions[point * 3], positions[point * 3 + 1], periods[point])) {
        weights[point] = 0;
        hidden += 1;
      }
    }
  });
  return hidden;
}

/**
 * The rule of hideBulbSheetPointsSteps for one slot of a packed cloud. The
 * rows of a cell are one contiguous run sharing a c and a period, so the
 * outline is asked once a run.
 */
export function hideBulbSheetSlotPoints(
  cloud: Pick<HybridDetailCloud, "positions" | "periods" | "weights" | "sampleIndices" | "sampleCount" | "slotCount">,
  outlines: OrbitBulbOutlines,
  slot: number,
): void {
  const { positions, periods, weights, sampleIndices, sampleCount, slotCount } = cloud;
  let runRe = Number.NaN;
  let runIm = Number.NaN;
  let runPeriod = 0;
  let covered = false;
  for (let row = 0; row < sampleCount; row += 1) {
    const point = row * slotCount + slot;
    const period = periods[point];
    if (period <= ORBIT_SURFACE_SHEET_PERIOD_LIMIT) continue;
    if (sampleIndices[point] >= sampleCount || !(weights[point] > 0)) continue;
    const re = positions[point * 3];
    const im = positions[point * 3 + 1];
    if (re !== runRe || im !== runIm || period !== runPeriod) {
      runRe = re;
      runIm = im;
      runPeriod = period;
      covered = outlines.contains(re, im, period);
    }
    if (covered) weights[point] = 0;
  }
}

/** A fixed hash of an integer into [0, 1). */
export function hybridDetailFraction(index: number): number {
  let value = Math.imul(index ^ (index >>> 16), 0x21f0aaad);
  value = Math.imul(value ^ (value >>> 15), 0x735a2d97);
  return ((value ^ (value >>> 15)) >>> 0) / 4294967296;
}

/** Phases a cycle of this period keeps: all of them up to 16, else eight. */
export function hybridDetailPhaseCount(period: number): number {
  return period <= HYBRID_DETAIL_FULL_CYCLE_LIMIT ? period : HYBRID_DETAIL_SAMPLE_COUNT;
}

/**
 * Cycle index of a site's order-th kept phase, starting from its own phase
 * offset and spread evenly over the cycle.
 */
export function hybridDetailPhase(offset: number, order: number, period: number): number {
  return (offset + Math.floor(order * period / hybridDetailPhaseCount(period))) % period;
}

/** Reveal rank of a site's order-th kept phase: 8 steps over all of them. */
export function hybridDetailRevealRank(order: number, period: number): number {
  return Math.floor(order * HYBRID_DETAIL_SAMPLE_COUNT / hybridDetailPhaseCount(period));
}

const selectorFloat = new Float32Array(2);
const selectorWords = new Uint32Array(selectorFloat.buffer);

/**
 * Density selector of a point keyed by its c rather than by its slot. A
 * cycle stored across several slots shares one c, so every density keeps or
 * drops it whole. Mirrors ORBIT_CYCLE_SELECTOR_GLSL bit for bit: the hash
 * runs on the float32 bits the vertex shader reads.
 */
export function orbitCycleSelector(re: number, im: number): number {
  selectorFloat[0] = re;
  selectorFloat[1] = im;
  let hash = (selectorWords[0] ^ Math.imul(selectorWords[1], 0x85ebca6b)) >>> 0;
  hash = (hash ^ (hash >>> 16)) >>> 0;
  hash = Math.imul(hash, 0x7feb352d) >>> 0;
  hash = (hash ^ (hash >>> 15)) >>> 0;
  hash = Math.imul(hash, 0x846ca68b) >>> 0;
  hash = (hash ^ (hash >>> 16)) >>> 0;
  return (hash >>> 8) / 16777216;
}

export const ORBIT_CYCLE_SELECTOR_GLSL = /* glsl */ `
float orbitCycleSelector(vec2 c) {
  uvec2 bits = floatBitsToUint(c);
  uint hash = bits.x ^ (bits.y * 0x85ebca6bu);
  hash ^= hash >> 16u;
  hash *= 0x7feb352du;
  hash ^= hash >> 15u;
  hash *= 0x846ca68bu;
  hash ^= hash >> 16u;
  return float(hash >> 8u) / 16777216.0;
}
`;

/**
 * Whether the shader keeps a point of the fixed layout at this density: a
 * row of a cycle longer than the slot is selected by its c, every other row
 * by its slot's selector, supplied by the caller.
 */
export function hybridDetailKeeps(
  re: number,
  im: number,
  period: number,
  density: number,
  slotSelector: number,
): boolean {
  const selector = period > HYBRID_DETAIL_SAMPLE_COUNT
    ? orbitCycleSelector(re, im)
    : slotSelector;
  return selector <= density;
}

interface DetailJobs {
  /** Slot of each job; children follow the original sites. */
  slots: Int32Array;
  /** c of each job, moved off-grid where the period matched. */
  input: Float64Array;
  /** For each child, its original site's job index. */
  parents: Int32Array;
  original: number;
  samples: Float32Array;
  sampleCentres: Float32Array;
  periods: Float32Array;
  escaped: Uint8Array;
}

/**
 * Apply the fixed detail to a packed live cloud and repack it. Throws
 * HybridDetailLayoutError if the repacked layout breaks an invariant; the
 * caller then takes its previous path.
 */
export function applyHybridFixedDetail<Cloud extends HybridDetailCloud>(
  input: HybridFixedDetailInput<Cloud>,
): HybridFixedDetailResult<Cloud> {
  return runSteps(applyHybridFixedDetailSteps(input, syncPace()));
}

export function* applyHybridFixedDetailSteps<Cloud extends HybridDetailCloud>(
  input: HybridFixedDetailInput<Cloud>,
  pace: BuildPace,
): PacedSteps<HybridFixedDetailResult<Cloud>> {
  const { cloud, siteCoordinates: coordinates, sampler, outlines } = input;
  const sampleCount = cloud.sampleCount;
  if (sampleCount !== HYBRID_DETAIL_SAMPLE_COUNT) {
    throw new HybridDetailLayoutError(`fixed detail needs ${HYBRID_DETAIL_SAMPLE_COUNT} samples, got ${sampleCount}`);
  }
  const slotCount = cloud.slotCount;
  if (coordinates.length !== slotCount * 2) {
    throw new HybridDetailLayoutError("site coordinates do not match the cloud's slots");
  }
  const raisedBase = cloud.boundaryDetailBaseSlots;
  const { positions, periods, centres, weights, sampleIndices } = cloud;
  const stats: HybridFixedDetailStats = {
    recheckSampled: false,
    detailSampled: false,
    offGridSampled: false,
    rechecked: 0,
    recheckEscaped: 0,
    recheckCovered: 0,
    suppressed: 0,
    sites: 0,
    children: 0,
    matched: 0,
    childrenKept: 0,
    moved: 0,
    added: 0,
  };
  let drawnPoints = input.drawnPoints;
  const drawn = (point: number): boolean =>
    sampleIndices[point] < sampleCount && weights[point] > 0;
  const hide = (point: number): void => {
    if (drawn(point)) drawnPoints -= 1;
    weights[point] = 0;
  };

  // 1. Settle the unresolved sites below the raised tier.
  const settled = new Uint8Array(slotCount);
  let recheckCount = 0;
  const recheckSlots = new Int32Array(raisedBase);
  for (let slot = 0; slot < raisedBase; slot += 1) {
    if ((slot & 0x1fff) === 0x1fff) yield "chunk";
    if (periods[slot] !== 0 || !Number.isFinite(coordinates[slot * 2])) continue;
    let lit = false;
    for (let row = 0; row < sampleCount && !lit; row += 1) lit = drawn(row * slotCount + slot);
    if (!lit) continue;
    recheckSlots[recheckCount] = slot;
    recheckCount += 1;
  }
  if (recheckCount > 0) {
    const targets = new Float64Array(recheckCount * 2);
    for (let site = 0; site < recheckCount; site += 1) {
      if ((site & 0x1fff) === 0x1fff) yield "chunk";
      const slot = recheckSlots[site];
      targets[site * 2] = coordinates[slot * 2];
      targets[site * 2 + 1] = coordinates[slot * 2 + 1];
    }
    const settledSample = yield* sampleWith(sampler, targets, HYBRID_DETAIL_SETTLE_ITERATIONS, sampleCount, pace);
    if (settledSample) {
      stats.recheckSampled = true;
      for (let site = 0; site < recheckCount; site += 1) {
        if ((site & 0x1fff) === 0x1fff) yield "chunk";
        const slot = recheckSlots[site];
        settled[slot] = 1;
        stats.rechecked += 1;
        const period = settledSample.periods[site];
        const escaped = settledSample.escaped[site] !== 0;
        if (!escaped && !period) continue;
        const coarse = input.coarseCellOf(slot);
        const cover = period > 0 && input.sheetPeriods && input.sheetPeriods[coarse] === period && input.sheetCoverage
          ? input.sheetCoverage(targets[site * 2], targets[site * 2 + 1], coarse)
          : 0;
        if (escaped) stats.recheckEscaped += 1;
        else if (cover === 1) stats.recheckCovered += 1;
        const off = escaped || cover === 1;
        for (let row = 0; row < sampleCount; row += 1) {
          const point = slot + slotCount * row;
          if (off || row >= period) {
            hide(point);
            continue;
          }
          const sample = site + row * settledSample.cellCount;
          positions[point * 3 + 2] = settledSample.samples[sample];
          centres[point] = settledSample.sampleCentres[sample];
          periods[point] = period;
          weights[point] *= 1 - cover;
        }
      }
    }
  }

  // 2. An accepted bulb's own sheet draws its points.
  stats.suppressed = yield* hideBulbSheetPointsSteps(cloud, outlines);
  drawnPoints -= stats.suppressed;

  // 3. Resample the long cycles.
  const jobs = yield* detailJobs(input, settled, pace);
  yield "chunk";
  stats.sites = jobs?.original ?? 0;
  stats.children = jobs ? jobs.slots.length - jobs.original : 0;
  const bySlot = new Int32Array(slotCount).fill(-1);
  const phases = new Uint8Array(jobs?.slots.length ?? 0);
  const extraCounts = new Uint8Array(jobs?.slots.length ?? 0);
  if (jobs) {
    stats.detailSampled = true;
    stats.offGridSampled = yield* moveOffGrid(input, jobs, stats, pace);
    const { slots, input: sites, original } = jobs;
    const jobCount = slots.length;
    const childCount = new Uint8Array(original);
    for (let job = 0; job < jobCount; job += 1) {
      if ((job & 0x1fff) === 0x1fff) yield "chunk";
      const slot = slots[job];
      const period = periods[slot];
      const child = job >= original;
      if (jobs.escaped[job] || jobs.periods[job] !== period) continue;
      if (child && (bySlot[slot] < 0 || outlines.contains(sites[job * 2], sites[job * 2 + 1], period))) continue;
      const take = hybridDetailPhaseCount(period);
      if (child) {
        childCount[jobs.parents[job - original]] += 1;
        stats.childrenKept += 1;
      } else {
        bySlot[slot] = job;
        stats.matched += 1;
      }
      phases[job] = Math.floor(hybridDetailFraction(slot * 13 + (child ? 41 : 29)) * period);
      extraCounts[job] = take - (child ? 0 : sampleCount);
      stats.added += extraCounts[job];
    }
    for (let job = 0; job < original; job += 1) {
      if ((job & 0x1fff) === 0x1fff) yield "chunk";
      const slot = slots[job];
      if (bySlot[slot] !== job) continue;
      const period = periods[slot];
      const take = hybridDetailPhaseCount(period);
      const share = sampleCount / take / (childCount[job] + 1);
      for (let order = 0; order < sampleCount; order += 1) {
        const point = slot + slotCount * order;
        const sample = job + hybridDetailPhase(phases[job], order, period) * jobCount;
        positions[point * 3] = sites[job * 2];
        positions[point * 3 + 1] = sites[job * 2 + 1];
        positions[point * 3 + 2] = jobs.samples[sample];
        centres[point] = jobs.sampleCentres[sample];
        weights[point] *= share;
        sampleIndices[point] = hybridDetailRevealRank(order, period);
      }
    }
    drawnPoints += stats.added;
  }

  yield "chunk";
  const packed = yield* packHybridDetail(cloud, jobs, bySlot, phases, extraCounts, drawnPoints);
  return { cloud: packed, drawnPoints, stats };
}

/**
 * Sites of period 9 to 32 with their 32-sample resample, plus the child
 * sites; null when there are none or a resample failed.
 */
function* detailJobs<Cloud extends HybridDetailCloud>(
  input: HybridFixedDetailInput<Cloud>,
  settled: Uint8Array,
  pace: BuildPace,
): PacedSteps<DetailJobs | null> {
  const { cloud, siteCoordinates: coordinates } = input;
  const { periods, weights, positions } = cloud;
  const slotCount = cloud.slotCount;
  const raisedBase = cloud.boundaryDetailBaseSlots;
  const sampleCount = cloud.sampleCount;
  let original = 0;
  for (let slot = 0; slot < slotCount; slot += 1) {
    if ((slot & 0xffff) === 0xffff) yield "chunk";
    if (isDetailSite(slot)) original += 1;
  }
  if (original === 0) return null;
  const childCap = Math.floor(CHILD_SHARE * original);
  const slots = new Int32Array(original + childCap);
  const sites = new Float64Array((original + childCap) * 2);
  const parents = new Int32Array(childCap);
  let jobCount = 0;
  for (let slot = 0; slot < slotCount; slot += 1) {
    if ((slot & 0x3fff) === 0x3fff) yield "chunk";
    if (!isDetailSite(slot)) continue;
    slots[jobCount] = slot;
    sites[jobCount * 2] = coordinates[slot * 2];
    sites[jobCount * 2 + 1] = coordinates[slot * 2 + 1];
    jobCount += 1;
  }
  for (let job = 0; job < original && jobCount - original < childCap; job += 1) {
    if ((job & 0x1fff) === 0x1fff) yield "chunk";
    const slot = slots[job];
    if (
      slot >= raisedBase ||
      periods[slot] > HYBRID_DETAIL_FULL_CYCLE_LIMIT ||
      hybridDetailFraction(slot * 3 + 13) > CHILD_CHANCE
    ) continue;
    const span = siteSpan(weights[slot]);
    const re = coordinates[slot * 2] + (hybridDetailFraction(slot * 3 + 7) - 0.5) * input.cellWidth / span;
    const im = coordinates[slot * 2 + 1] + (hybridDetailFraction(slot * 3 + 8) - 0.5) * input.cellHeight / span;
    if (Math.fround(re) === positions[slot * 3] && Math.fround(im) === positions[slot * 3 + 1]) continue;
    parents[jobCount - original] = job;
    slots[jobCount] = slot;
    sites[jobCount * 2] = re;
    sites[jobCount * 2 + 1] = im;
    jobCount += 1;
  }

  // Each site is resampled at the precision it was first sampled with; a
  // settled site, a raised-tier site and a child at the settling count.
  const limit = HYBRID_DETAIL_PERIOD_LIMIT;
  const groups = new Map<number, number[]>();
  for (let job = 0; job < jobCount; job += 1) {
    if ((job & 0x1fff) === 0x1fff) yield "chunk";
    const slot = slots[job];
    const iterations = job >= original || slot >= raisedBase || settled[slot]
      ? HYBRID_DETAIL_SETTLE_ITERATIONS
      : weights[slot] === 1
        ? input.warmupIterations
        : input.refineWarmup;
    const group = groups.get(iterations);
    if (group) group.push(job);
    else groups.set(iterations, [job]);
  }
  const jobs: DetailJobs = {
    slots: slots.subarray(0, jobCount),
    input: sites.subarray(0, jobCount * 2),
    parents: parents.subarray(0, jobCount - original),
    original,
    samples: new Float32Array(limit * jobCount),
    sampleCentres: new Float32Array(limit * jobCount),
    periods: new Float32Array(jobCount),
    escaped: new Uint8Array(jobCount),
  };
  for (const [iterations, list] of groups) {
    const targets = new Float64Array(list.length * 2);
    for (let index = 0; index < list.length; index += 1) {
      if ((index & 0x1fff) === 0x1fff) yield "chunk";
      targets[index * 2] = sites[list[index] * 2];
      targets[index * 2 + 1] = sites[list[index] * 2 + 1];
    }
    const block = yield* sampleWith(input.sampler, targets, iterations, limit, pace);
    if (!block) return null;
    for (let index = 0; index < list.length; index += 1) {
      if ((index & 0x1fff) === 0x1fff) yield "chunk";
      jobs.periods[list[index]] = block.periods[index];
      jobs.escaped[list[index]] = block.escaped[index] ? 1 : 0;
    }
    for (let sample = 0; sample < limit; sample += 1) {
      for (let index = 0; index < list.length; index += 1) {
        const to = list[index] + sample * jobCount;
        const from = index + sample * block.cellCount;
        jobs.samples[to] = block.samples[from];
        jobs.sampleCentres[to] = block.sampleCentres[from];
      }
      yield "chunk";
    }
  }
  return jobs;

  function isDetailSite(slot: number): boolean {
    const period = periods[slot];
    return period > sampleCount &&
      period <= HYBRID_DETAIL_PERIOD_LIMIT &&
      weights[slot] > 0 &&
      Number.isFinite(coordinates[slot * 2]);
  }
}

function siteSpan(weight: number): number {
  return weight > 0.5 ? 1 : weight > 0.1 ? 3 : 9;
}

/**
 * Move each off-axis site of period up to 16 to a fixed offset inside its
 * cell when the cycle there has the same period and no bulb sheet draws it.
 * Returns false when the resample failed and nothing moved.
 */
function* moveOffGrid<Cloud extends HybridDetailCloud>(
  input: HybridFixedDetailInput<Cloud>,
  jobs: DetailJobs,
  stats: HybridFixedDetailStats,
  pace: BuildPace,
): PacedSteps<boolean> {
  const { periods, weights } = input.cloud;
  const raisedBase = input.cloud.boundaryDetailBaseSlots;
  const jobCount = jobs.slots.length;
  let count = 0;
  for (let job = 0; job < jobs.original; job += 1) {
    if (isMovable(job)) count += 1;
  }
  if (count === 0) return true;
  const moved = new Int32Array(count);
  const offsets = new Float64Array(count * 2);
  let index = 0;
  for (let job = 0; job < jobs.original; job += 1) {
    if ((job & 0x3fff) === 0x3fff) yield "chunk";
    if (!isMovable(job)) continue;
    const slot = jobs.slots[job];
    const span = slot >= raisedBase ? RAISED_TIER_SPAN : siteSpan(weights[slot]);
    offsets[index * 2] = jobs.input[job * 2] + (hybridDetailFraction(slot * 19 + 17) - 0.5) * input.cellWidth / span;
    offsets[index * 2 + 1] = jobs.input[job * 2 + 1] + (hybridDetailFraction(slot * 19 + 18) - 0.5) * input.cellHeight / span;
    moved[index] = job;
    index += 1;
  }
  const fresher = yield* sampleWith(
    input.sampler,
    offsets,
    HYBRID_DETAIL_SETTLE_ITERATIONS,
    HYBRID_DETAIL_FULL_CYCLE_LIMIT,
    pace,
  );
  if (!fresher) return false;
  for (let site = 0; site < count; site += 1) {
    if ((site & 0x1fff) === 0x1fff) yield "chunk";
    const job = moved[site];
    const period = periods[jobs.slots[job]];
    const re = offsets[site * 2];
    const im = offsets[site * 2 + 1];
    if (fresher.escaped[site] || fresher.periods[site] !== period || input.outlines.contains(re, im, period)) continue;
    jobs.input[job * 2] = re;
    jobs.input[job * 2 + 1] = im;
    for (let sample = 0; sample < period; sample += 1) {
      jobs.samples[job + sample * jobCount] = fresher.samples[site + sample * fresher.cellCount];
      jobs.sampleCentres[job + sample * jobCount] = fresher.sampleCentres[site + sample * fresher.cellCount];
    }
    stats.moved += 1;
  }
  return true;

  function isMovable(job: number): boolean {
    return periods[jobs.slots[job]] <= HYBRID_DETAIL_FULL_CYCLE_LIMIT && jobs.input[job * 2 + 1] !== 0;
  }
}

/**
 * Repack every positive row into the cloud's tiers. A cell keeps its run of
 * rows in one slot; a resampled site keeps its own slot for its first eight
 * phases and places the rest, and every child, in runs of at most eight
 * elsewhere in its tier. Counters come from the packed arrays.
 */
function* packHybridDetail<Cloud extends HybridDetailCloud>(
  cloud: Cloud,
  jobs: DetailJobs | null,
  bySlot: Int32Array,
  phases: Uint8Array,
  extraCounts: Uint8Array,
  drawnPoints: number,
): PacedSteps<Cloud> {
  const sampleCount = cloud.sampleCount;
  const slotCount = cloud.slotCount;
  const { positions, periods, centres, boundaries, weights, sampleIndices } = cloud;
  const raisedBase = cloud.boundaryDetailBaseSlots || slotCount;
  const jobCount = jobs?.slots.length ?? 0;
  const entries = new Int32Array(slotCount * sampleCount).fill(-1);
  let kept = 0;
  let detailBase = 0;
  let total = 0;
  for (const [start, end] of [[0, raisedBase], [raisedBase, slotCount]]) {
    const packer = new SlotPacker(sampleCount);
    for (let slot = start; slot < end; slot += 1) {
      if ((slot & 0x3fff) === 0x3fff) yield "chunk";
      const resampled = bySlot[slot] >= 0;
      for (let first = slot; first < entries.length; first += slotCount) {
        // A resampled site's rows share reveal ranks; its run starts at row 0.
        if ((resampled && first !== slot) || sampleIndices[first] !== 0 || weights[first] <= 0) continue;
        const length = resampled ? sampleCount : distinctPointCount(periods[first], sampleCount);
        const at = packer.placePacked(length) + kept * sampleCount;
        for (let row = 0; row < length; row += 1) {
          const point = first + row * slotCount;
          if (
            (!resampled && sampleIndices[point] !== row) ||
            weights[point] <= 0 ||
            entries[at + row] !== -1
          ) {
            throw new HybridDetailLayoutError(`row ${point} does not continue its cell's run`);
          }
          entries[at + row] = point;
          total += 1;
        }
      }
    }
    for (let job = 0; job < jobCount && jobs; job += 1) {
      if ((job & 0x1fff) === 0x1fff) yield "chunk";
      const slot = jobs.slots[job];
      if (slot < start || slot >= end) continue;
      for (let order = 0; order < extraCounts[job]; order += sampleCount) {
        const count = Math.min(sampleCount, extraCounts[job] - order);
        const at = packer.placePacked(count) + kept * sampleCount;
        if (at + count > entries.length) {
          throw new HybridDetailLayoutError("extra rows exceed the cloud's slots");
        }
        for (let step = 0; step < count; step += 1) {
          entries[at + step] = -2 - job * ENTRY_ORDER_STRIDE - order - step;
          total += 1;
        }
      }
    }
    if (start === 0) detailBase = packer.slotCount;
    kept += packer.slotCount;
  }
  if (total !== drawnPoints) {
    throw new HybridDetailLayoutError(`packed ${total} rows for ${drawnPoints} drawn points`);
  }

  const count = kept * sampleCount;
  const out = {
    positions: new Float32Array(count * 3),
    periods: new Float32Array(count),
    centres: new Float32Array(count),
    boundaries: new Float32Array(count),
    weights: new Float32Array(count),
    sampleIndices: new Float32Array(count).fill(sampleCount),
    rowsBySampleIndex: new Uint32Array(sampleCount),
  };
  for (let row = 0; row < sampleCount; row += 1) {
    yield* chunked(kept, 1 << 15, (from, to) => {
      for (let slot = from; slot < to; slot += 1) {
        const code = entries[slot * sampleCount + row];
        if (code === -1) continue;
        const job = code >= 0 ? -1 : Math.floor((-2 - code) / ENTRY_ORDER_STRIDE);
        const from = code >= 0 ? code : jobs?.slots[job];
        if (from === undefined) throw new HybridDetailLayoutError("extra row without a site");
        const to = row * kept + slot;
        out.positions[to * 3] = positions[from * 3];
        out.positions[to * 3 + 1] = positions[from * 3 + 1];
        out.positions[to * 3 + 2] = positions[from * 3 + 2];
        out.periods[to] = periods[from];
        out.weights[to] = weights[from];
        out.boundaries[to] = boundaries[from];
        out.centres[to] = centres[from];
        out.sampleIndices[to] = sampleIndices[from];
        if (code < 0 && jobs) {
          const child = job >= jobs.original;
          const order = (-2 - code) % ENTRY_ORDER_STRIDE + (child ? 0 : sampleCount);
          const period = out.periods[to];
          const sample = job + hybridDetailPhase(phases[job], order, period) * jobCount;
          out.positions[to * 3] = jobs.input[job * 2];
          out.positions[to * 3 + 1] = jobs.input[job * 2 + 1];
          out.positions[to * 3 + 2] = jobs.samples[sample];
          out.centres[to] = jobs.sampleCentres[sample];
          out.sampleIndices[to] = hybridDetailRevealRank(order, period);
        }
        out.rowsBySampleIndex[out.sampleIndices[to]] += 1;
      }
    });
  }
  const outBytes = Object.values(out).reduce((sum, array) => sum + array.byteLength, 0);
  return {
    ...cloud,
    ...out,
    slotCount: kept,
    boundaryDetailBaseSlots: cloud.boundaryDetailBaseSlots ? detailBase : 0,
    buildBytes: cloud.buildBytes + outBytes + entries.byteLength,
  };
}
