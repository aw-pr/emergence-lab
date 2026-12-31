import {
  IM_MAX,
  IM_MIN,
  MAX_DETECTABLE_PERIOD,
  PERIOD_DETECTION_SAMPLES,
  PERIOD_TOLERANCE,
  RE_MAX,
  RE_MIN,
  SAMPLE_CLIP,
  SPREAD_WINDOW_ITERATIONS,
  cellCoordinate,
  periodDetectionWindow,
} from "../sims/logistic-mandelbrot/model.ts";
import { SlotPacker, admissionOrder, distinctPointCount } from "./orbitPacking.ts";
import {
  type BuildPace,
  type PacedSteps,
  chunked,
  firstTilePacing,
  paceTile,
  runSteps,
  syncPace,
} from "./pacedSteps.ts";
import { boundaryDistanceSteps } from "./orbitSheets.ts";
export { boundaryDistanceField } from "./orbitSheets.ts";
import { raisedTierPointCap } from "./orbitPointBudgets.ts";
import {
  isRefineCandidate,
  refinePointWeight,
  splitLevelRows,
  subCellCentres,
} from "./orbitRefineLevels.ts";

const SAMPLE_BATCH_SIZE = 4;
const MAX_WARMUP_ITERATIONS = 20000;
const MAX_SAMPLE_COUNT = 96;
/** Texture width of a sampling tile; its height follows from the cells it holds. */
const TILE_WIDTH = 2048;
/** Most cells one tile holds when the caller cannot wait, and when it is paced. */
const SYNC_TILE_CELLS = 1 << 19;
const PACED_TILE_CELLS = 1 << 16;
/** Warmup iterations in a paced build's first and smallest tile, which bounds its GPU time. */
const PACED_LEAST_TILE_ITERATIONS = 1500 << 16;
/** A cell costs at least this many iterations of a tile's work, whatever its warmup. */
const PACED_LEAST_CELL_ITERATIONS = 1500;
/** Most warmup iterations a paced tile may need: cells that never settle run them all. */
const PACED_MOST_TILE_ITERATIONS = 1500 << 19;
const PACED_TILES_IN_FLIGHT = 2;
/** Cells one CPU step handles between two looks at the clock. */
const STEP_CELLS = 1 << 15;

const FULLSCREEN_VERTEX_SHADER = `#version 300 es
precision highp float;

void main() {
  vec2 position;
  if (gl_VertexID == 0) position = vec2(-1.0, -1.0);
  else if (gl_VertexID == 1) position = vec2(3.0, -1.0);
  else position = vec2(-1.0, 3.0);
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const DOUBLE_SINGLE_GLSL = `
vec2 dsAdd(vec2 a, vec2 b) {
  float s = a.x + b.x;
  float v = s - a.x;
  float t = ((b.x - v) + (a.x - (s - v))) + a.y + b.y;
  float hi = s + t;
  return vec2(hi, t - (hi - s));
}

vec2 dsSub(vec2 a, vec2 b) {
  return dsAdd(a, vec2(-b.x, -b.y));
}

vec2 dsMul(vec2 a, vec2 b) {
  const float split = 4097.0;
  float cona = a.x * split;
  float conb = b.x * split;
  float aHi = cona - (cona - a.x);
  float bHi = conb - (conb - b.x);
  float aLo = a.x - aHi;
  float bLo = b.x - bHi;
  float product = a.x * b.x;
  float error = ((aHi * bHi - product) + aHi * bLo + aLo * bHi) + aLo * bLo;
  error += a.x * b.y + a.y * b.x;
  float hi = product + error;
  return vec2(hi, error - (hi - product));
}

float dsValue(vec2 value) {
  return value.x + value.y;
}

void orbitStep(inout vec2 zr, inout vec2 zi, vec2 cr, vec2 ci) {
  vec2 nextR = dsAdd(dsSub(dsMul(zr, zr), dsMul(zi, zi)), cr);
  zi = dsAdd(dsAdd(dsMul(zr, zi), dsMul(zr, zi)), ci);
  zr = nextR;
}

bool orbitEscaped(vec2 zr, vec2 zi) {
  return dsValue(dsAdd(dsMul(zr, zr), dsMul(zi, zi))) > 4.0;
}
`;

const WARMUP_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D u_coords;
uniform int u_cellCount;
uniform int u_width;
uniform int u_warmupIterations;
layout(location = 0) out vec4 outState;

${DOUBLE_SINGLE_GLSL}

void main() {
  ivec2 pixel = ivec2(gl_FragCoord.xy);
  int index = pixel.y * u_width + pixel.x;
  if (index >= u_cellCount) {
    outState = vec4(3.0, 0.0, 0.0, 0.0);
    return;
  }
  vec4 coordinate = texelFetch(u_coords, pixel, 0);
  vec2 cr = coordinate.xy;
  vec2 ci = coordinate.zw;
  vec2 zr = vec2(0.0);
  vec2 zi = vec2(0.0);
  vec2 checkpointR = vec2(0.0);
  vec2 checkpointI = vec2(0.0);
  int revisitWindow = 8;
  int sinceCheckpoint = 0;
  bool escaped = false;

  for (int iteration = 0; iteration < u_warmupIterations; iteration += 1) {
    orbitStep(zr, zi, cr, ci);
    if (orbitEscaped(zr, zi)) {
      escaped = true;
      break;
    }
    vec2 deltaR = dsSub(zr, checkpointR);
    vec2 deltaI = dsSub(zi, checkpointI);
    float revisitDistance = dsValue(
      dsAdd(dsMul(deltaR, deltaR), dsMul(deltaI, deltaI))
    );
    if (revisitDistance < 1e-18) break;
    sinceCheckpoint += 1;
    if (sinceCheckpoint == revisitWindow) {
      checkpointR = zr;
      checkpointI = zi;
      sinceCheckpoint = 0;
      if (revisitWindow < 256) revisitWindow *= 2;
    }
  }
  outState = escaped ? vec4(3.0, 0.0, 0.0, 0.0) : vec4(zr, zi);
}
`;

const SAMPLE_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D u_coords;
uniform sampler2D u_state;
uniform int u_cellCount;
uniform int u_width;
uniform int u_sampleOffset;
uniform int u_sampleCount;
layout(location = 0) out vec4 outState;
layout(location = 1) out vec4 outSamples;

${DOUBLE_SINGLE_GLSL}

void main() {
  ivec2 pixel = ivec2(gl_FragCoord.xy);
  int index = pixel.y * u_width + pixel.x;
  vec4 packedState = texelFetch(u_state, pixel, 0);
  if (index >= u_cellCount || packedState.x > 2.0) {
    outState = vec4(3.0, 0.0, 0.0, 0.0);
    outSamples = vec4(0.0);
    return;
  }
  vec4 coordinate = texelFetch(u_coords, pixel, 0);
  vec2 cr = coordinate.xy;
  vec2 ci = coordinate.zw;
  vec2 zr = packedState.xy;
  vec2 zi = packedState.zw;
  vec4 samples = vec4(0.0);
  bool escaped = false;

  for (int lane = 0; lane < ${SAMPLE_BATCH_SIZE}; lane += 1) {
    if (u_sampleOffset + lane >= u_sampleCount || escaped) continue;
    orbitStep(zr, zi, cr, ci);
    if (orbitEscaped(zr, zi)) {
      escaped = true;
    } else {
      samples[lane] = clamp(dsValue(zr), -${SAMPLE_CLIP.toFixed(1)}, ${SAMPLE_CLIP.toFixed(1)});
    }
  }
  outState = escaped ? vec4(3.0, 0.0, 0.0, 0.0) : vec4(zr, zi);
  outSamples = samples;
}
`;

const ORBIT_SAMPLE_GLSL = `
float orbitSample(ivec2 pixel, int sampleIndex) {
  vec4 batch = texelFetch(
    u_samples,
    ivec3(pixel, sampleIndex / ${SAMPLE_BATCH_SIZE}),
    0
  );
  int lane = sampleIndex % ${SAMPLE_BATCH_SIZE};
  if (lane == 0) return batch.x;
  if (lane == 1) return batch.y;
  if (lane == 2) return batch.z;
  return batch.w;
}
`;

const HIERARCHY_ARITHMETIC_GLSL = `
vec2 dsDivideScalar(vec2 value, float divisor) {
  float quotient = value.x / divisor;
  vec2 remainder = dsSub(value, dsMul(vec2(quotient, 0.0), vec2(divisor, 0.0)));
  return dsAdd(vec2(quotient, 0.0), vec2(dsValue(remainder) / divisor, 0.0));
}
`;

const PERIOD_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;

uniform sampler2D u_coords;
uniform sampler2D u_state;
uniform sampler2DArray u_samples;
uniform int u_cellCount;
uniform int u_width;
uniform int u_sampleCount;
uniform int u_detectionCount;
uniform int u_spreadWindow;
uniform bool u_sampleCentres;
// x: period, or -1 for an escaped or out-of-range cell. y: cycle multiplier.
// z: centre height (mean Re(z)). w: RMS deviation about the centre.
layout(location = 0) out vec4 outMetadata;
layout(location = 1) out vec4 outHierarchy;
layout(location = 2) out vec4 outCentres0;
layout(location = 3) out vec4 outCentres1;

${DOUBLE_SINGLE_GLSL}
${HIERARCHY_ARITHMETIC_GLSL}

// Iterates past the plot window, computed here rather than stored in
// u_samples: the sample texture array is sized by the point budget, so
// widening the detection window through it would cost VRAM linearly. The
// tail runs from the post-sample state, so these are the same iterates the
// CPU oracle appends in model.ts sampleAttractorCell.
float tailSamples[${PERIOD_DETECTION_SAMPLES}];

${ORBIT_SAMPLE_GLSL}

float detectionSample(ivec2 pixel, int index) {
  if (index < u_sampleCount) return orbitSample(pixel, index);
  return tailSamples[index - u_sampleCount];
}

void main() {
  ivec2 pixel = ivec2(gl_FragCoord.xy);
  int index = pixel.y * u_width + pixel.x;
  vec4 packedState = texelFetch(u_state, pixel, 0);
  if (index >= u_cellCount || packedState.x > 2.0) {
    outMetadata = vec4(-1.0, 1.0, 0.0, 0.0);
    outHierarchy = vec4(0.0);
    outCentres0 = vec4(0.0);
    outCentres1 = vec4(0.0);
    return;
  }

  vec4 coordinate = texelFetch(u_coords, pixel, 0);
  vec2 cr = coordinate.xy;
  vec2 ci = coordinate.zw;

  // Extend the plot window to the detection window. An escaping tail is
  // unbounded and cannot carry an attracting cycle, so truncate there rather
  // than feeding clipped divergence into the comparisons — matching the CPU
  // oracle's truncation exactly.
  int detectionCount = u_sampleCount;
  {
    vec2 tailR = packedState.xy;
    vec2 tailI = packedState.zw;
    for (int tailIndex = 0; tailIndex < ${PERIOD_DETECTION_SAMPLES}; tailIndex += 1) {
      if (u_sampleCount + tailIndex >= u_detectionCount) break;
      orbitStep(tailR, tailI, cr, ci);
      if (orbitEscaped(tailR, tailI)) break;
      tailSamples[tailIndex] = clamp(
        dsValue(tailR),
        -${SAMPLE_CLIP.toFixed(1)},
        ${SAMPLE_CLIP.toFixed(1)}
      );
      detectionCount += 1;
    }
  }

  int period = 0;
  for (int q = 1; q <= ${MAX_DETECTABLE_PERIOD}; q += 1) {
    if (q >= detectionCount) break;
    bool matches = true;
    for (int lane = 0; lane < ${MAX_SAMPLE_COUNT}; lane += 1) {
      if (lane + q >= detectionCount) break;
      float delta =
        detectionSample(pixel, lane + q) - detectionSample(pixel, lane);
      if (delta > ${PERIOD_TOLERANCE} || delta < -${PERIOD_TOLERANCE}) {
        matches = false;
        break;
      }
    }
    if (matches) {
      period = q;
      break;
    }
  }

  // One walk from the post-sample state serves the multiplier (one cycle,
  // periodic cells only) and the centre and spread: exactly one cycle when a
  // period is known, else u_spreadWindow iterates. Welford's update keeps the
  // spread of a near-constant orbit from cancelling to float noise. The same
  // iterates the CPU oracle in model.ts measures.
  float interior = 1.0;
  float mean = 0.0;
  float squares = 0.0;
  float count = 0.0;
  {
    vec2 zr = packedState.xy;
    vec2 zi = packedState.zw;
    float multiplier = 1.0;
    int steps = period > 0 ? period : u_spreadWindow;
    for (int step = 0; step < ${SPREAD_WINDOW_ITERATIONS}; step += 1) {
      if (step >= steps) break;
      orbitStep(zr, zi, cr, ci);
      float x = dsValue(zr);
      if (period > 0) {
        multiplier *= 2.0 * length(vec2(x, dsValue(zi)));
      } else if (orbitEscaped(zr, zi)) {
        break;
      }
      count += 1.0;
      float delta = x - mean;
      mean += delta / count;
      squares += delta * (x - mean);
    }
    if (period > 0) interior = clamp(multiplier, 0.0, 1.0);
  }
  float spread = count > 0.0 ? sqrt(max(squares, 0.0) / count) : 0.0;
  outMetadata = vec4(float(period), interior, mean, spread);
  if (!u_sampleCentres) return;

  // Same divisor search and relative tie rule as cycleHierarchy. Double-single
  // sums keep the 1e-12 tie threshold meaningful even though outputs are float32.
  int multiplicity = 1;
  vec2 bestCost = vec2(1e30, 0.0);
  for (int s = 2; s <= ${MAX_DETECTABLE_PERIOD}; s += 1) {
    if (s > period) break;
    if (period % s != 0) continue;
    int stride = period / s;
    vec2 cost = vec2(0.0);
    for (int group = 0; group < ${MAX_DETECTABLE_PERIOD / 2}; group += 1) {
      if (group >= stride) break;
      vec2 sum = vec2(0.0);
      for (int j = 0; j < ${MAX_DETECTABLE_PERIOD}; j += 1) {
        if (j >= s) break;
        sum = dsAdd(sum, vec2(detectionSample(pixel, group + j * stride), 0.0));
      }
      vec2 parent = dsDivideScalar(sum, float(s));
      for (int j = 0; j < ${MAX_DETECTABLE_PERIOD}; j += 1) {
        if (j >= s) break;
        vec2 delta = dsSub(vec2(detectionSample(pixel, group + j * stride), 0.0), parent);
        cost = dsAdd(cost, dsMul(delta, delta));
      }
    }
    cost = dsDivideScalar(cost, float(period));
    float difference = dsValue(dsSub(cost, bestCost));
    if (difference <= 0.0 || abs(difference) <= 1e-12 * max(dsValue(cost), dsValue(bestCost))) {
      bestCost = cost;
      multiplicity = s;
    }
  }
  outHierarchy = vec4(float(multiplicity), 0.0, 0.0, 0.0);
  vec4 centres0 = vec4(mean);
  vec4 centres1 = vec4(mean);
  if (period > 0) {
    int stride = period / multiplicity;
    for (int i = 0; i < 8; i += 1) {
      if (i >= u_sampleCount) break;
      int group = i % stride;
      vec2 sum = vec2(0.0);
      for (int j = 0; j < ${MAX_DETECTABLE_PERIOD}; j += 1) {
        if (j >= multiplicity) break;
        sum = dsAdd(sum, vec2(detectionSample(pixel, group + j * stride), 0.0));
      }
      float parent = dsValue(dsDivideScalar(sum, float(multiplicity)));
      if (i < 4) centres0[i] = parent;
      else centres1[i - 4] = parent;
    }
  }
  outCentres0 = centres0;
  outCentres1 = centres1;
}
`;

const CENTRE_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;

uniform sampler2D u_coords;
uniform sampler2D u_state;
uniform sampler2DArray u_samples;
uniform sampler2D u_metadata;
uniform sampler2D u_hierarchy;
uniform int u_sampleCount;
uniform int u_sampleOffset;
layout(location = 0) out vec4 outCentres;

${DOUBLE_SINGLE_GLSL}
${HIERARCHY_ARITHMETIC_GLSL}
${ORBIT_SAMPLE_GLSL}

void main() {
  ivec2 pixel = ivec2(gl_FragCoord.xy);
  vec4 metadata = texelFetch(u_metadata, pixel, 0);
  outCentres = vec4(0.0);
  if (metadata.x < 0.0) return;
  int period = int(metadata.x);
  if (period == 0) {
    outCentres = vec4(metadata.z);
    return;
  }
  float heights[${MAX_DETECTABLE_PERIOD}];
  for (int i = 0; i < ${MAX_DETECTABLE_PERIOD}; i += 1) {
    if (i >= min(period, u_sampleCount)) break;
    heights[i] = orbitSample(pixel, i);
  }
  // The metadata search used the entire detection window. Recreate only the
  // unplotted part of its first cycle, never another warmup or spread walk.
  if (period > u_sampleCount) {
    vec4 state = texelFetch(u_state, pixel, 0);
    vec4 coordinate = texelFetch(u_coords, pixel, 0);
    vec2 zr = state.xy;
    vec2 zi = state.zw;
    for (int i = 0; i < ${MAX_DETECTABLE_PERIOD}; i += 1) {
      if (u_sampleCount + i >= period) break;
      orbitStep(zr, zi, coordinate.xy, coordinate.zw);
      heights[u_sampleCount + i] = clamp(dsValue(zr), -${SAMPLE_CLIP.toFixed(1)}, ${SAMPLE_CLIP.toFixed(1)});
    }
  }
  int multiplicity = int(texelFetch(u_hierarchy, pixel, 0).x);
  int stride = period / multiplicity;
  vec4 centres = vec4(0.0);
  for (int lane = 0; lane < ${SAMPLE_BATCH_SIZE}; lane += 1) {
    int sampleIndex = u_sampleOffset + lane;
    if (sampleIndex >= u_sampleCount) break;
    int group = sampleIndex % stride;
    vec2 sum = vec2(0.0);
    for (int j = 0; j < ${MAX_DETECTABLE_PERIOD}; j += 1) {
      if (j >= multiplicity) break;
      sum = dsAdd(sum, vec2(heights[group + j * stride], 0.0));
    }
    centres[lane] = dsValue(dsDivideScalar(sum, float(multiplicity)));
  }
  outCentres = centres;
}
`;

/**
 * A live cloud in the packed layout: `sampleCount` rows by `slotCount` slots,
 * point index `row * slotCount + slot`. A cell occupies
 * `distinctPointCount(period, sampleCount)` consecutive rows of one slot, in
 * orbit-sample order; periodic cells share slots; a cell without a detected
 * period fills a slot alone. Rows nothing occupies carry `sampleIndex ===
 * sampleCount` and are hidden by the point shader, never drawn.
 */
export interface OrbitCloudBuffers {
  positions: Float32Array;
  /**
   * Detected period per point (0 = none). Float32, like the sample index: a
   * 1-byte attribute has a 1-byte stride, which Metal cannot bind natively,
   * so ANGLE converts the whole buffer every frame (measured at 2.5 times the
   * render time at 5.5M points).
   */
  periods: Float32Array;
  /** Parent cycle centre of each point. */
  centres: Float32Array;
  boundaries: Float32Array;
  weights: Float32Array;
  /** Orbit sample index of the point within its cell; `sampleCount` on a hidden row. */
  sampleIndices: Float32Array;
  sampleCount: number;
  /** Slots in the layout; the draw submits `slotCount * sampleCount` points. */
  slotCount: number;
  /** Slots of the tiers below the raised boundary-detail tier (0 when detail is off). */
  boundaryDetailBaseSlots: number;
  /** Cells of the candidate grid (sampleWidth times sampleHeight). */
  candidateCells: number;
  /** Candidate cells that did not escape. */
  boundedCandidates: number;
  /** Bounded cells admitted into the base tier. */
  baseCells: number;
  /** Rows the base tier occupies. */
  baseRows: number;
  /** Sub-cells stored across the refinement tiers. */
  refinedSubCells: number;
  /** Rows the refinement tiers occupy. */
  refinedRows: number;
  /** Rows the Tail refinement setting granted to levels 1 and 2 together. */
  refineRowBudget: number;
  refinedL1SubCells: number;
  refinedL1Rows: number;
  refinedL2SubCells: number;
  refinedL2Rows: number;
  /** Sub-cells of the raised boundary-detail tier (0 when it is inactive). */
  refinedDetailSubCells: number;
  /** Escape-edge ring used by the raised tier (0 when it is inactive). */
  detailRing: number;
  /** Tail and ring-1 candidates seen before the raised-tier candidate cap. */
  detailCoreCandidates: number;
  /** Eligible ring-2-to-R candidates seen before the raised-tier candidate cap. */
  detailRingCandidates: number;
  /** Candidates admitted to raised-tier subdivision. */
  detailCandidatesAdmitted: number;
  /** Cells in escape-edge rings 1 to 6 (later entries may be zero off extreme). */
  detailRingCells: Uint32Array;
  /** Bounded cells in escape-edge rings 1 to 6. */
  detailRingBoundedCells: Uint32Array;
  /** The jobs each tail level sampled, read back by the diagnostic hook. */
  refineJobs: {
    level1: OrbitRefineJobRecord | null;
    level2: OrbitRefineJobRecord | null;
  };
  /** Occupied rows per orbit sample index, for the visible-point count. */
  rowsBySampleIndex: Uint32Array;
  /** Bytes of the cloud's own CPU-side arrays (attributes and layout tables). */
  buildBytes: number;
  /** Bytes of the sampler readback arrays the build held. */
  samplerBytes: number;
  /**
   * Exact sampled c (re, im) per slot, present only when the build asked to
   * retain it: written for a slot holding one cell whose cycle is longer
   * than its slot, or an unresolved cell below the raised tier; NaN
   * elsewhere. A packed slot holds several cells and has no single c.
   */
  siteCoordinates?: Float64Array;
}

export interface GpuOrbitCloudOptions {
  sampleWidth: number;
  sampleHeight: number;
  sampleCount: number;
  warmupIterations: number;
  realSliceOnly: boolean;
  /** Slots the whole cloud may occupy (the raised budget when detail is active). */
  maxSlots: number;
  /** Total point budget after applying the boundary-detail level. */
  gpuPointBudget: number;
  /** Slots the base tier may occupy: the planner's base row budget over sampleCount. */
  baseSlotCap: number;
  /** Tail refinement, levels 1 and 2: the detail-0 refinement. */
  refineActive: boolean;
  /** Rows both levels may occupy together, from the detail-0 point budget. */
  refineRowBudget: number;
  /** Level-1 candidate cap, derived from the row budget. */
  refineCandidateCap: number;
  /** Level-2 candidate cap, derived from the rows level 1 leaves. */
  refineCandidateCapFor: (rows: number, subCells: number) => number;
  refineWarmup: number;
  refineSubdivision: number;
  /** The raised boundary-detail tier, stored after level 2. */
  boundaryDetailActive: boolean;
  boundaryDetailRing: number;
  boundaryDetailCandidateCap: number;
  boundaryDetailWarmup: number;
  boundaryDetailSubdivision: number;
  boundaryDetailPointWeight: number;
  /** Return `siteCoordinates` for a caller that resamples those sites. */
  retainSiteCoordinates?: boolean;
}

/**
 * The jobs one tail-refinement level sampled, kept so a diagnostic can read
 * the geometry the builder actually used. Job `sampled[i]` (or `i` when
 * `sampled` is null) has centre `coordinates[2 * job]` and parent
 * `parentIndices[job]`, whose centre is `parentCoordinates[2 * parent]`.
 */
export interface OrbitRefineJobRecord {
  /** Jobs this level sampled. */
  total: number;
  /** Sampled job indices in sampling order; null when every job 0..total-1 was sampled in order. */
  sampled: Int32Array | null;
  coordinates: Float64Array;
  parentIndices: Int32Array;
  parentCoordinates: Float64Array;
  parentWidth: number;
  parentHeight: number;
}

export interface OrbitRefineJobReadout {
  re: number;
  im: number;
  parentRe: number;
  parentIm: number;
  parentWidth: number;
  parentHeight: number;
}

/** The first `count` jobs of a level's record, as the diagnostic hook reports them. */
export function readRefineJobs(
  record: OrbitRefineJobRecord | null,
  count: number,
): { total: number; jobs: OrbitRefineJobReadout[] } {
  if (!record) return { total: 0, jobs: [] };
  const jobs: OrbitRefineJobReadout[] = [];
  const limit = Math.max(0, Math.min(Math.floor(count), record.total));
  for (let index = 0; index < limit; index += 1) {
    const job = record.sampled === null ? index : record.sampled[index];
    const parent = record.parentIndices[job];
    jobs.push({
      re: record.coordinates[job * 2],
      im: record.coordinates[job * 2 + 1],
      parentRe: record.parentCoordinates[parent * 2],
      parentIm: record.parentCoordinates[parent * 2 + 1],
      parentWidth: record.parentWidth,
      parentHeight: record.parentHeight,
    });
  }
  return { total: record.total, jobs };
}

export interface OrbitSampleResult {
  cellCount: number;
  sampleCount: number;
  coordinates: Float64Array;
  samples: Float32Array;
  /** Parent centres, sample-major like samples, including unplotted cycle parents. */
  sampleCentres: Float32Array;
  periods: Float32Array;
  interiors: Float32Array;
  /** Mean Re(z) per cell: one exact cycle, or SPREAD_WINDOW_ITERATIONS iterates. */
  centres: Float32Array;
  /** RMS deviation of Re(z) about `centres` per cell. */
  spreads: Float32Array;
  escaped: Uint8Array;
  /** Set for the cloud builder only, in place of the two sample arrays. */
  compact?: CompactSamples;
}

/**
 * The samples of the bounded cells alone, each cell's in a row, one block per
 * tile. Many small blocks instead of two arrays of hundreds of megabytes,
 * whose allocation makes the collector stop the page.
 */
interface CompactSamples {
  blocks: { samples: Float32Array; centres: Float32Array }[];
  /** Per cell: its block, and its place among that block's cells. */
  blockOf: Uint16Array;
  placeOf: Int32Array;
}

export type OrbitMetadataResult = Omit<OrbitSampleResult, "samples" | "sampleCentres">;

interface SampleTargets {
  checked?: boolean;
  width: number;
  height: number;
  pixelCount: number;
  batchCount: number;
  coordinateTexture: WebGLTexture;
  stateTextures: [WebGLTexture, WebGLTexture];
  sampleTexture: WebGLTexture;
  metadataTexture: WebGLTexture;
  hierarchyTexture: WebGLTexture | null;
  centreTexture: WebGLTexture | null;
  framebuffer: WebGLFramebuffer;
}

interface TileReadback {
  /**
   * One per result layer: Chromium keeps a fenced copy of a pixel buffer for
   * a single read, and stalls on the next. Null for a tile read straight from
   * its target.
   */
  buffers: WebGLBuffer[] | null;
  fence: WebGLSync | null;
  first: number;
  cells: number;
  /** When it was submitted, and the frames presented by then. */
  submittedAt: number;
  framesBefore: number;
}

export class OrbitSampler {
  private readonly gl: WebGL2RenderingContext;
  private readonly warmupProgram: WebGLProgram;
  private readonly sampleProgram: WebGLProgram;
  private readonly periodProgram: WebGLProgram;
  private readonly centreProgram: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;

  static create(gl: WebGL2RenderingContext): OrbitSampler | null {
    if (!gl.getExtension("EXT_color_buffer_float")) {
      console.error(
        "logistic-mandelbrot: GPU orbit sampler unavailable (EXT_color_buffer_float missing); falling back to CPU sampling",
      );
      return null;
    }
    try {
      return new OrbitSampler(gl);
    } catch (error) {
      console.error(
        "logistic-mandelbrot: GPU orbit sampler setup failed; falling back to CPU sampling",
        error,
      );
      return null;
    }
  }

  private constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.warmupProgram = createProgram(gl, FULLSCREEN_VERTEX_SHADER, WARMUP_FRAGMENT_SHADER);
    this.sampleProgram = createProgram(gl, FULLSCREEN_VERTEX_SHADER, SAMPLE_FRAGMENT_SHADER);
    this.periodProgram = createProgram(gl, FULLSCREEN_VERTEX_SHADER, PERIOD_FRAGMENT_SHADER);
    this.centreProgram = createProgram(gl, FULLSCREEN_VERTEX_SHADER, CENTRE_FRAGMENT_SHADER);
    this.vao = requireResource(gl.createVertexArray(), "orbit sampler VAO");
  }

  sample(coordinates: Float64Array, warmupIterations: number, sampleCount: number): OrbitSampleResult | null {
    return this.sampleInternal(coordinates, warmupIterations, sampleCount, false);
  }

  /** The ground needs the column measures, without any per-point readback. */
  sampleMetadata(coordinates: Float64Array, warmupIterations: number, sampleCount: number): OrbitMetadataResult | null {
    return this.sampleInternal(coordinates, warmupIterations, sampleCount, true);
  }

  private sampleInternal(
    coordinates: Float64Array,
    warmupIterations: number,
    sampleCount: number,
    metadataOnly: boolean,
  ): OrbitSampleResult | null {
    return runSteps(this.sampleSteps(coordinates, warmupIterations, sampleCount, syncPace(), metadataOnly));
  }

  /**
   * Sample in tiles: each tile runs the whole pipeline on a small target and
   * is read back through a pixel buffer behind a fence. A paced caller submits
   * at most one tile per frame, sized so its GPU work fits beside the picture.
   */
  *sampleSteps(
    coordinates: Float64Array,
    warmupIterations: number,
    sampleCount: number,
    pace: BuildPace,
    metadataOnly = false,
    compact = false,
  ): PacedSteps<OrbitSampleResult | null> {
    if (
      coordinates.length === 0 ||
      coordinates.length % 2 !== 0 ||
      sampleCount < 1 ||
      sampleCount > MAX_SAMPLE_COUNT
    ) {
      return null;
    }
    const gl = this.gl;
    const cellCount = coordinates.length / 2;
    const warmup = Math.max(0, Math.min(MAX_WARMUP_ITERATIONS, Math.round(warmupIterations)));
    const readbacks: TileReadback[] = [];
    const buffers: WebGLBuffer[] = [];
    const free: WebGLBuffer[][] = [];
    let targets: SampleTargets | null = null;
    try {
      const capacity = Math.min(cellCount, pace.sync ? SYNC_TILE_CELLS : pace.eager ? 1 << 17 : Math.min(
        PACED_TILE_CELLS,
        Math.ceil(PACED_MOST_TILE_ITERATIONS / Math.max(1, warmup)),
      ));
      for (let attempt = 0; attempt < 8; attempt += 1) {
        if (gl.getError() === gl.NO_ERROR) break;
      }
      targets = this.createTargets(capacity, sampleCount, metadataOnly);
      const layers = 1 + (metadataOnly ? 0 : targets.batchCount * 2);
      yield "frame";
      const result: OrbitSampleResult = {
        cellCount,
        sampleCount,
        coordinates,
        samples: new Float32Array(metadataOnly || compact ? 0 : cellCount * sampleCount),
        sampleCentres: new Float32Array(metadataOnly || compact ? 0 : cellCount * sampleCount),
        periods: new Float32Array(cellCount),
        interiors: new Float32Array(cellCount),
        centres: new Float32Array(cellCount),
        spreads: new Float32Array(cellCount),
        escaped: new Uint8Array(cellCount),
        ...(compact
          ? { compact: { blocks: [], blockOf: new Uint16Array(cellCount), placeOf: new Int32Array(cellCount) } }
          : {}),
      };
      const scratch = new Float32Array(targets.pixelCount * 4);
      const bounded = new Int32Array(capacity);
      // A tile's GPU time follows its cells times their warmup. The size a
      // paced build has settled on is kept in that measure on the pace, so the
      // next call, whatever its warmup, starts from it and not from the least.
      const cellWork = Math.max(PACED_LEAST_CELL_ITERATIONS, warmup);
      const cellsFor = (work: number): number =>
        Math.min(capacity, PACED_TILE_CELLS, Math.max(1024, Math.ceil(work / cellWork)));
      const pacing = pace.tile ??= firstTilePacing(PACED_LEAST_TILE_ITERATIONS);
      let wasEager = pace.eager;
      let next = 0;
      while (next < cellCount || readbacks.length > 0) {
        const oldest = readbacks[0];
        if (oldest && (pace.sync || this.tileReady(oldest))) {
          if (wasEager && !pace.eager) {
            // The picture is on show from here: back to the smallest tile.
            wasEager = false;
            pacing.work = PACED_LEAST_TILE_ITERATIONS;
          }
          if (!pace.sync && !wasEager && pace.frames) {
            paceTile(pacing, {
              work: oldest.cells * cellWork,
              flightMs: performance.now() - oldest.submittedAt,
              worstFrameMs: pace.frames.worstSince(oldest.framesBefore),
              baselineMs: pace.frames.baselineMs,
            }, PACED_LEAST_TILE_ITERATIONS, PACED_MOST_TILE_ITERATIONS);
          }
          yield* this.unpackTile(oldest, targets, result, scratch, bounded, pace);
          if (oldest.buffers) free.push(oldest.buffers);
          readbacks.shift();
        }
        if (next < cellCount && readbacks.length < (pace.sync ? 1 : PACED_TILES_IN_FLIGHT)) {
          const cells = Math.min(
            pace.sync || pace.eager ? capacity : cellsFor(pacing.work),
            cellCount - next,
          );
          let tileBuffers = pace.sync ? null : free.pop() ?? null;
          if (!tileBuffers && !pace.sync) {
            tileBuffers = [];
            for (let layer = 0; layer < layers; layer += 1) {
              const buffer = requireResource(gl.createBuffer(), "orbit readback buffer");
              buffers.push(buffer);
              tileBuffers.push(buffer);
              gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
              gl.bufferData(gl.PIXEL_PACK_BUFFER, targets.pixelCount * 16, gl.STREAM_READ);
            }
            gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
            yield "frame";
          }
          const readback: TileReadback = {
            buffers: tileBuffers,
            fence: null,
            first: next,
            cells,
            submittedAt: performance.now(),
            framesBefore: pace.frames?.count ?? 0,
          };
          readbacks.push(readback);
          this.submitTile(targets, readback, coordinates, warmup, sampleCount);
          next += cells;
          if (warmup >= 10_000 && cellCount > 50_000) pace.progress = next / cellCount;
          // Both checks wait for the GPU process, so they run for the first
          // tile, which proves the targets, and the last, which collects any
          // later error.
          if ((pace.sync || !targets.checked || next >= cellCount) && gl.getError() !== gl.NO_ERROR) return null;
          targets.checked = true;
        }
        yield "frame";
      }
      return result;
    } catch (error) {
      console.error(
        "logistic-mandelbrot: GPU orbit sampling failed mid-run; falling back to CPU sampling",
        error,
      );
      return null;
    } finally {
      for (const readback of readbacks) gl.deleteSync(readback.fence);
      for (const buffer of buffers) gl.deleteBuffer(buffer);
      if (targets) this.releaseTargets(targets);
      this.unbind();
    }
  }

  private unbind(): void {
    const gl = this.gl;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);
    gl.useProgram(null);
    gl.activeTexture(gl.TEXTURE0);
  }

  private tileReady(readback: TileReadback): boolean {
    const gl = this.gl;
    if (!readback.fence) return true;
    const status = gl.clientWaitSync(readback.fence, 0, 0);
    if (status === gl.WAIT_FAILED) throw new Error("orbit readback fence failed");
    return status !== gl.TIMEOUT_EXPIRED;
  }

  /** Draw one tile and queue its readback, leaving nothing bound. */
  private submitTile(
    targets: SampleTargets,
    readback: TileReadback,
    coordinates: Float64Array,
    warmupIterations: number,
    sampleCount: number,
  ): void {
    const gl = this.gl;
    const { first, cells } = readback;
    const height = Math.ceil(cells / targets.width);
    const packed = new Float32Array(targets.width * height * 4);
    for (let cell = 0; cell < cells; cell += 1) {
      const re = coordinates[(first + cell) * 2];
      const im = coordinates[(first + cell) * 2 + 1];
      const reHigh = Math.fround(re);
      const imHigh = Math.fround(im);
      const offset = cell * 4;
      packed[offset] = reHigh;
      packed[offset + 1] = Math.fround(re - reHigh);
      packed[offset + 2] = imHigh;
      packed[offset + 3] = Math.fround(im - imHigh);
    }
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, targets.coordinateTexture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, targets.width, height, gl.RGBA, gl.FLOAT, packed);
    this.runSampler(targets, height, cells, warmupIterations, sampleCount);

    if (readback.buffers) {
      for (let layer = 0; layer < readback.buffers.length; layer += 1) {
        this.attachResultLayer(targets, layer);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, readback.buffers[layer]);
        gl.readPixels(0, 0, targets.width, height, gl.RGBA, gl.FLOAT, 0);
      }
      readback.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    }
    this.unbind();
  }

  /** Make one result layer readable: 0 is the metadata, then the samples, then the centres. */
  private attachResultLayer(targets: SampleTargets, layer: number): void {
    const gl = this.gl;
    if (layer === 0) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, targets.metadataTexture, 0);
    } else {
      const sampled = layer <= targets.batchCount;
      gl.framebufferTextureLayer(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        sampled ? targets.sampleTexture : targets.centreTexture,
        0,
        sampled ? layer - 1 : layer - 1 - targets.batchCount,
      );
    }
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
  }

  private *unpackTile(
    readback: TileReadback,
    targets: SampleTargets,
    result: OrbitSampleResult,
    scratch: Float32Array,
    bounded: Int32Array,
    pace: BuildPace,
  ): PacedSteps {
    const gl = this.gl;
    const { first, cells } = readback;
    const { cellCount, sampleCount, periods, interiors, centres, spreads, escaped } = result;
    const read = (layer: number): void => {
      if (!readback.buffers) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, targets.framebuffer);
        this.attachResultLayer(targets, layer);
        gl.readPixels(0, 0, targets.width, Math.ceil(cells / targets.width), gl.RGBA, gl.FLOAT, scratch);
        return;
      }
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, readback.buffers[layer]);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, scratch, 0, cells * 4);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    };
    read(0);
    gl.deleteSync(readback.fence);
    readback.fence = null;
    let boundedCount = 0;
    for (let local = 0; local < cells; local += 1) {
      const cell = first + local;
      // The escape flag shares the period channel as a negative sentinel so
      // z and w are free for the centre and spread; escaped cells read
      // period 0, and samples and centres of 0, as allocated.
      const period = scratch[local * 4];
      if (period < 0) {
        escaped[cell] = 1;
        interiors[cell] = 1;
        continue;
      }
      periods[cell] = period;
      interiors[cell] = scratch[local * 4 + 1];
      centres[cell] = scratch[local * 4 + 2];
      spreads[cell] = scratch[local * 4 + 3];
      bounded[boundedCount] = local;
      boundedCount += 1;
    }
    if (boundedCount === 0 || !targets.centreTexture) return;
    const { compact } = result;
    let outputs = [result.samples, result.sampleCentres];
    if (compact) {
      const block = {
        samples: new Float32Array(boundedCount * sampleCount),
        centres: new Float32Array(boundedCount * sampleCount),
      };
      for (let index = 0; index < boundedCount; index += 1) {
        compact.blockOf[first + bounded[index]] = compact.blocks.length;
        compact.placeOf[first + bounded[index]] = index;
      }
      compact.blocks.push(block);
      outputs = [block.samples, block.centres];
    }
    if (!pace.sync) yield "chunk";
    let layer = 1;
    for (const output of outputs) {
      for (let batch = 0; batch < targets.batchCount; batch += 1) {
        read(layer);
        layer += 1;
        for (let lane = 0; lane < SAMPLE_BATCH_SIZE; lane += 1) {
          const sample = batch * SAMPLE_BATCH_SIZE + lane;
          if (sample >= sampleCount) break;
          if (compact) {
            for (let index = 0; index < boundedCount; index += 1) {
              output[index * sampleCount + sample] = scratch[bounded[index] * SAMPLE_BATCH_SIZE + lane];
            }
            continue;
          }
          const offset = sample * cellCount + first;
          for (let index = 0; index < boundedCount; index += 1) {
            const local = bounded[index];
            output[offset + local] = scratch[local * SAMPLE_BATCH_SIZE + lane];
          }
        }
        if (!pace.sync) yield "chunk";
      }
    }
  }

  destroy(): void {
    const gl = this.gl;
    gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.warmupProgram);
    gl.deleteProgram(this.sampleProgram);
    gl.deleteProgram(this.periodProgram);
    gl.deleteProgram(this.centreProgram);
  }

  private createTargets(cells: number, sampleCount: number, metadataOnly: boolean): SampleTargets {
    const gl = this.gl;
    const maxSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE));
    const width = Math.min(maxSize, TILE_WIDTH, cells);
    const height = Math.ceil(cells / width);
    const pixelCount = width * height;
    const batchCount = Math.ceil(sampleCount / SAMPLE_BATCH_SIZE);
    const maxLayers = Number(gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS));
    if (height > maxSize || batchCount > maxLayers) {
      throw new Error("orbit sampler target exceeds WebGL2 texture limits");
    }

    const coordinateTexture = createTexture2D(gl, width, height, null);
    const stateTextures: [WebGLTexture, WebGLTexture] = [
      createTexture2D(gl, width, height, null),
      createTexture2D(gl, width, height, null),
    ];
    const metadataTexture = createTexture2D(gl, width, height, null);
    const hierarchyTexture = metadataOnly ? null : createTexture2D(gl, width, height, null);
    const centreTexture = metadataOnly ? null : requireResource(gl.createTexture(), "orbit centre array texture");
    if (centreTexture) {
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, centreTexture);
      setNearestTextureParameters(gl, gl.TEXTURE_2D_ARRAY);
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA32F, width, height, Math.max(2, batchCount), 0, gl.RGBA, gl.FLOAT, null);
    }
    const sampleTexture = requireResource(gl.createTexture(), "orbit sample array texture");
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, sampleTexture);
    setNearestTextureParameters(gl, gl.TEXTURE_2D_ARRAY);
    gl.texImage3D(
      gl.TEXTURE_2D_ARRAY,
      0,
      gl.RGBA32F,
      width,
      height,
      batchCount,
      0,
      gl.RGBA,
      gl.FLOAT,
      null,
    );
    const framebuffer = requireResource(gl.createFramebuffer(), "orbit sampler framebuffer");
    return {
      width,
      height,
      pixelCount,
      batchCount,
      coordinateTexture,
      stateTextures,
      sampleTexture,
      metadataTexture,
      hierarchyTexture,
      centreTexture,
      framebuffer,
    };
  }

  private runSampler(
    targets: SampleTargets,
    height: number,
    cellCount: number,
    warmupIterations: number,
    sampleCount: number,
  ): 0 | 1 {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets.framebuffer);
    gl.viewport(0, 0, targets.width, height);

    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      targets.stateTextures[0],
      0,
    );
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    if (targets.checked !== true) requireCompleteFramebuffer(gl);
    gl.useProgram(this.warmupProgram);
    bindTexture(gl, this.warmupProgram, "u_coords", targets.coordinateTexture, 0);
    gl.uniform1i(gl.getUniformLocation(this.warmupProgram, "u_cellCount"), cellCount);
    gl.uniform1i(gl.getUniformLocation(this.warmupProgram, "u_width"), targets.width);
    gl.uniform1i(
      gl.getUniformLocation(this.warmupProgram, "u_warmupIterations"),
      warmupIterations,
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    let source: 0 | 1 = 0;
    for (let batch = 0; batch < targets.batchCount; batch += 1) {
      const destination: 0 | 1 = source === 0 ? 1 : 0;
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        targets.stateTextures[destination],
        0,
      );
      gl.framebufferTextureLayer(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT1,
        targets.sampleTexture,
        0,
        batch,
      );
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      if (targets.checked !== true) requireCompleteFramebuffer(gl);
      gl.useProgram(this.sampleProgram);
      bindTexture(gl, this.sampleProgram, "u_coords", targets.coordinateTexture, 0);
      bindTexture(gl, this.sampleProgram, "u_state", targets.stateTextures[source], 1);
      gl.uniform1i(gl.getUniformLocation(this.sampleProgram, "u_cellCount"), cellCount);
      gl.uniform1i(gl.getUniformLocation(this.sampleProgram, "u_width"), targets.width);
      gl.uniform1i(
        gl.getUniformLocation(this.sampleProgram, "u_sampleOffset"),
        batch * SAMPLE_BATCH_SIZE,
      );
      gl.uniform1i(gl.getUniformLocation(this.sampleProgram, "u_sampleCount"), sampleCount);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      source = destination;
    }

    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      targets.metadataTexture,
      0,
    );
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT1,
      gl.TEXTURE_2D,
      targets.hierarchyTexture,
      0,
    );
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT2, targets.centreTexture, 0, 0);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT3, targets.centreTexture, 0, 1);
    gl.drawBuffers(targets.centreTexture
      ? [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2, gl.COLOR_ATTACHMENT3]
      : [gl.COLOR_ATTACHMENT0]);
    if (targets.checked !== true) requireCompleteFramebuffer(gl);
    gl.useProgram(this.periodProgram);
    bindTexture(gl, this.periodProgram, "u_coords", targets.coordinateTexture, 0);
    bindTexture(gl, this.periodProgram, "u_state", targets.stateTextures[source], 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, targets.sampleTexture);
    gl.uniform1i(gl.getUniformLocation(this.periodProgram, "u_samples"), 2);
    gl.uniform1i(gl.getUniformLocation(this.periodProgram, "u_cellCount"), cellCount);
    gl.uniform1i(gl.getUniformLocation(this.periodProgram, "u_width"), targets.width);
    gl.uniform1i(gl.getUniformLocation(this.periodProgram, "u_sampleCount"), sampleCount);
    gl.uniform1i(gl.getUniformLocation(this.periodProgram, "u_sampleCentres"), targets.centreTexture ? 1 : 0);
    gl.uniform1i(
      gl.getUniformLocation(this.periodProgram, "u_detectionCount"),
      periodDetectionWindow(sampleCount),
    );
    gl.uniform1i(
      gl.getUniformLocation(this.periodProgram, "u_spreadWindow"),
      SPREAD_WINDOW_ITERATIONS,
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (!targets.centreTexture || !targets.hierarchyTexture) return source;
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, null, 0);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT2, null, 0, 0);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT3, null, 0, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    gl.useProgram(this.centreProgram);
    bindTexture(gl, this.centreProgram, "u_coords", targets.coordinateTexture, 0);
    bindTexture(gl, this.centreProgram, "u_state", targets.stateTextures[source], 1);
    gl.uniform1i(gl.getUniformLocation(this.centreProgram, "u_samples"), 2);
    bindTexture(gl, this.centreProgram, "u_metadata", targets.metadataTexture, 3);
    bindTexture(gl, this.centreProgram, "u_hierarchy", targets.hierarchyTexture, 4);
    gl.uniform1i(gl.getUniformLocation(this.centreProgram, "u_sampleCount"), sampleCount);
    for (let batch = 2; batch < targets.batchCount; batch += 1) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, targets.centreTexture, 0, batch);
      gl.uniform1i(gl.getUniformLocation(this.centreProgram, "u_sampleOffset"), batch * SAMPLE_BATCH_SIZE);
      if (targets.checked !== true) requireCompleteFramebuffer(gl);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    return source;
  }

  private releaseTargets(targets: SampleTargets): void {
    const gl = this.gl;
    gl.deleteFramebuffer(targets.framebuffer);
    gl.deleteTexture(targets.coordinateTexture);
    gl.deleteTexture(targets.stateTextures[0]);
    gl.deleteTexture(targets.stateTextures[1]);
    gl.deleteTexture(targets.sampleTexture);
    gl.deleteTexture(targets.metadataTexture);
    gl.deleteTexture(targets.hierarchyTexture);
    gl.deleteTexture(targets.centreTexture);
  }
}

/**
 * Largest job count handed to one `OrbitSampler.sample` call. The sampler
 * allocates six RGBA32F pixels per job, so a refinement tier larger than
 * this is sampled in batches rather than dropped.
 */
export const MAX_SAMPLE_JOBS_PER_CALL = 1 << 22;

/** Seed of the admission order that decides which refined sub-cells are kept. */
const REFINEMENT_ADMISSION_SEED = 0x103_01;

/** Seed of the admission order that decides which level-2 sub-cells are kept. */
const LEVEL2_ADMISSION_SEED = 0x105_01;

/** Seed of the admission order that decides which base cells are kept when the base slot cap binds. */
const BASE_ADMISSION_SEED = 0x103;

interface SampleBatch {
  first: number;
  sample: OrbitSampleResult;
}

/**
 * A tier's packed cells: for each stored item (a candidate cell or a
 * refinement job) its index, slot and first row. Items pack in index order,
 * which keeps neighbouring cells in neighbouring slots and needs no
 * permutation; only when the slot cap binds is the tier repacked in
 * `admissionOrder` and cut there, so the kept set is a spatially uniform
 * prefix rather than a row-major truncation.
 */
interface PackedTier {
  packer: SlotPacker;
  items: Int32Array;
  slots: Int32Array;
  rows: Uint8Array;
  stored: number;
  /** Bytes of the tier's tables, including the admission order when it was needed. */
  bytes: number;
}

function* packItems(
  rowsPerItem: Uint8Array,
  storable: number,
  slotCap: number,
  sampleCount: number,
  seed: number,
): PacedSteps<PackedTier> {
  const items = new Int32Array(storable);
  const slots = new Int32Array(storable);
  const rows = new Uint8Array(storable);
  const tableBytes = items.byteLength + slots.byteLength + rows.byteLength;
  const admit = function* (order: Uint32Array | null): PacedSteps<PackedTier | null> {
    const packer = new SlotPacker(sampleCount);
    let stored = 0;
    for (let index = 0; index < rowsPerItem.length; index += 1) {
      const item = order === null ? index : order[index];
      if ((index & 0xffff) === 0xffff) yield "chunk";
      const itemRows = rowsPerItem[item];
      if (itemRows === 0) continue;
      if (packer.slotCount >= slotCap && !packer.fitsOpenSlot(itemRows)) {
        if (order === null) return null;
        break;
      }
      const placed = packer.placePacked(itemRows);
      items[stored] = item;
      slots[stored] = (placed / sampleCount) | 0;
      rows[stored] = placed % sampleCount;
      stored += 1;
    }
    return {
      packer,
      items,
      slots,
      rows,
      stored,
      bytes: tableBytes + (order === null ? 0 : order.byteLength),
    };
  };
  return (yield* admit(null)) ?? ((yield* admit(admissionOrder(rowsPerItem.length, seed))) as PackedTier);
}

function emptyPackedTier(sampleCount: number): PackedTier {
  return {
    packer: new SlotPacker(sampleCount),
    items: new Int32Array(0),
    slots: new Int32Array(0),
    rows: new Uint8Array(0),
    stored: 0,
    bytes: 0,
  };
}

interface RefinementTier {
  packed: PackedTier;
  /** Jobs sampled: candidates times sub-cells. */
  jobs: number;
  /** Interleaved (re, im) of every job, the array the sampler was given. */
  coordinates: Float64Array;
  /** Rows per job: 0 for an escaped sub-cell, else its distinct points. */
  rowsPerJob: Uint8Array;
  /** Sampled batches covering the jobs in order, with their first job index. */
  batches: SampleBatch[];
  /** Base cell of each job, for the boundary distance. */
  parents: Int32Array;
  /** Index of each job's parent in the level it was subdivided from. */
  parentIndices: Int32Array;
  /** Whether each bounded job sampled as a level-2 tail; null when no level follows. */
  nextLevelMask: Uint8Array | null;
  subCells: number;
  rows: number;
  samplerBytes: number;
  layoutBytes: number;
}

function emptyTier(sampleCount: number): RefinementTier {
  return {
    packed: emptyPackedTier(sampleCount),
    jobs: 0,
    coordinates: new Float64Array(0),
    rowsPerJob: new Uint8Array(0),
    batches: [],
    parents: new Int32Array(0),
    parentIndices: new Int32Array(0),
    nextLevelMask: null,
    subCells: 0,
    rows: 0,
    samplerBytes: 0,
    layoutBytes: 0,
  };
}

function sampleResultBytes(result: OrbitSampleResult): number {
  return result.coordinates.byteLength
    + result.samples.byteLength
    + result.sampleCentres.byteLength
    + result.periods.byteLength
    + result.interiors.byteLength
    + result.centres.byteLength
    + result.spreads.byteLength
    + result.escaped.byteLength
    + (result.compact
      ? result.compact.blockOf.byteLength + result.compact.placeOf.byteLength
        + result.compact.blocks.reduce((sum, block) => sum + block.samples.byteLength * 2, 0)
      : 0);
}

export function buildGpuOrbitCloud(
  sampler: OrbitSampler,
  options: GpuOrbitCloudOptions,
): OrbitCloudBuffers | null {
  return runSteps(buildGpuOrbitCloudSteps(sampler, options, syncPace()));
}

export function* buildGpuOrbitCloudSteps(
  sampler: OrbitSampler,
  options: GpuOrbitCloudOptions,
  pace: BuildPace,
): PacedSteps<OrbitCloudBuffers | null> {
  const {
    sampleWidth,
    sampleHeight,
    sampleCount,
    warmupIterations,
    realSliceOnly,
    maxSlots,
    gpuPointBudget,
    baseSlotCap,
    refineActive,
    refineRowBudget,
    refineCandidateCap,
    refineCandidateCapFor,
    refineWarmup,
    refineSubdivision,
    boundaryDetailActive,
    boundaryDetailRing,
    boundaryDetailCandidateCap,
    boundaryDetailWarmup,
    boundaryDetailSubdivision,
    boundaryDetailPointWeight,
    retainSiteCoordinates = false,
  } = options;
  const baseCellCount = sampleWidth * sampleHeight;
  const baseCoordinates = new Float64Array(baseCellCount * 2);
  yield* chunked(baseCellCount, STEP_CELLS, (from, to) => {
    for (let cell = from; cell < to; cell += 1) {
      const x = cell % sampleWidth;
      const y = (cell - x) / sampleWidth;
      baseCoordinates[cell * 2] = cellCoordinate(RE_MIN, RE_MAX, x, sampleWidth);
      baseCoordinates[cell * 2 + 1] =
        realSliceOnly || y === Math.floor(sampleHeight / 2)
          ? 0
          : cellCoordinate(IM_MIN, IM_MAX, y, sampleHeight);
    }
  });
  const base = yield* sampleInBatches(sampler, baseCoordinates, warmupIterations, sampleCount, pace);
  if (!base) return null;
  let samplerBytes = base.reduce((sum, batch) => sum + sampleResultBytes(batch.sample), 0);

  // Every candidate's rows: 0 for an escaped cell, else its distinct points.
  // Read once per cell here, so the admission, candidate and write passes
  // index byte arrays instead of resolving a sample batch per point.
  const escapeMask = new Uint8Array(baseCellCount);
  const tailMask = new Uint8Array(baseCellCount);
  const baseRowsPerCell = new Uint8Array(baseCellCount);
  let boundedCandidates = 0;
  for (const { first, sample } of base) {
    yield* chunked(sample.cellCount, STEP_CELLS, (from, to) => {
      for (let local = from; local < to; local += 1) {
        const cell = first + local;
        if (sample.escaped[local] === 1) {
          escapeMask[cell] = 1;
          continue;
        }
        boundedCandidates += 1;
        const period = sample.periods[local];
        baseRowsPerCell[cell] = distinctPointCount(period, sampleCount);
        if (isRefineCandidate(period, 1)) tailMask[cell] = 1;
      }
    });
  }

  // The base tier keeps every bounded cell when its slot cap allows, packed
  // in grid order; when the cap binds, cells are admitted in `admissionOrder`
  // until it does, and nothing is swapped out afterwards.
  const baseTier = yield* packItems(
    baseRowsPerCell,
    boundedCandidates,
    baseSlotCap,
    sampleCount,
    BASE_ADMISSION_SEED,
  );
  const baseSlots = baseTier.packer.slotCount;

  // Refinement candidates: cascade tails (deep or undetected period) for
  // level 1 and, with boundary detail, tails plus both sides of the escape
  // edge for the raised tier. The core keeps its existing reservoir order;
  // outer rings may only use slots left by that core.
  const tailCandidates = new Int32Array(refineActive ? refineCandidateCap : 0);
  const detailCandidates = new Int32Array(
    boundaryDetailActive ? boundaryDetailCandidateCap : 0,
  );
  const effectiveDetailRing = boundaryDetailActive
    ? Math.max(1, Math.min(6, Math.floor(boundaryDetailRing)))
    : 0;
  const widenedDetailRing = effectiveDetailRing > 1;
  const boundaryRings = widenedDetailRing
    ? yield* escapeBoundaryRingsSteps(escapeMask, sampleWidth, sampleHeight, 6)
    : new Uint8Array(0);
  const detailRingCells = new Uint32Array(widenedDetailRing ? 6 : 0);
  const detailRingBoundedCells = new Uint32Array(widenedDetailRing ? 6 : 0);
  yield* chunked(boundaryRings.length, STEP_CELLS, (from, to) => {
    for (let cell = from; cell < to; cell += 1) {
      const ring = boundaryRings[cell];
      if (ring === 0 || ring > 6) continue;
      detailRingCells[ring - 1] += 1;
      if (escapeMask[cell] === 0) detailRingBoundedCells[ring - 1] += 1;
    }
  });
  let tailSeen = 0;
  let detailCoreSeen = 0;
  yield* chunked(baseCellCount, STEP_CELLS, (from, to) => {
    for (let cell = from; cell < to; cell += 1) {
      const escaped = escapeMask[cell] === 1;
      const boundaryBand = boundaryDetailActive && (
        widenedDetailRing
          ? boundaryRings[cell] === 1
          : isEscapeEdgeCell(escapeMask, sampleWidth, sampleHeight, cell)
      );
      if (escaped && !boundaryBand) continue;
      const tailCandidate = !escaped && tailMask[cell] === 1;
      if (refineActive && tailCandidate) {
        const candidateSlot = reservoirSlot(tailSeen, refineCandidateCap);
        tailSeen += 1;
        if (candidateSlot >= 0) tailCandidates[candidateSlot] = cell;
      }
      if (boundaryDetailActive && (tailCandidate || boundaryBand)) {
        const candidateSlot = reservoirSlot(detailCoreSeen, boundaryDetailCandidateCap);
        detailCoreSeen += 1;
        if (candidateSlot >= 0) detailCandidates[candidateSlot] = cell;
      }
    }
  });
  let detailCandidatesAdmitted = Math.min(
    detailCoreSeen,
    boundaryDetailCandidateCap,
  );
  let detailRingSeen = 0;
  for (let ring = 2; ring <= effectiveDetailRing; ring += 1) {
    const firstSlot = detailCandidatesAdmitted;
    const ringCapacity = boundaryDetailCandidateCap - firstSlot;
    let ringSeen = 0;
    yield* chunked(baseCellCount, STEP_CELLS, (from, to) => {
      for (let cell = from; cell < to; cell += 1) {
        if (boundaryRings[cell] !== ring) continue;
        if (escapeMask[cell] === 0 && tailMask[cell] === 1) continue;
        if (ringCapacity > 0) {
          const candidateSlot = reservoirSlot(ringSeen, ringCapacity);
          if (candidateSlot >= 0) {
            detailCandidates[firstSlot + candidateSlot] = cell;
          }
        }
        ringSeen += 1;
      }
    });
    detailRingSeen += ringSeen;
    detailCandidatesAdmitted += Math.min(ringSeen, ringCapacity);
  }

  const cellWidth = (RE_MAX - RE_MIN) / sampleWidth;
  const cellHeight = (IM_MAX - IM_MIN) / sampleHeight;
  // Subdivide each candidate of a parent level from its own centre and size,
  // sample the sub-cells and pack the survivors. Level 1 and the raised tier
  // subdivide base cells; level 2 subdivides level-1 jobs, so `parentCells`
  // maps a parent back to the base cell its boundary distance comes from.
  const refineTier = function* (
    parentCoordinates: Float64Array,
    parentCells: Int32Array | null,
    candidates: Int32Array,
    candidatesSeen: number,
    capacitySlots: number,
    warmup: number,
    subdivision: number,
    parentWidth: number,
    parentHeight: number,
    seed: number,
    nextLevel: boolean,
  ): PacedSteps<RefinementTier | null> {
    const candidateCount = Math.min(candidatesSeen, candidates.length);
    const subCells = subdivision * subdivision;
    const jobs = candidateCount * subCells;
    if (jobs === 0 || capacitySlots <= 0) return emptyTier(sampleCount);
    const parents = new Int32Array(jobs);
    const parentIndices = parentCells === null ? parents : new Int32Array(jobs);
    const coordinates = new Float64Array(jobs * 2);
    yield* chunked(candidateCount, 2048, (from, to) => {
      for (let candidate = from; candidate < to; candidate += 1) {
        const parent = candidates[candidate];
        const first = candidate * subCells;
        coordinates.set(
          subCellCentres(
            parentCoordinates[parent * 2],
            parentCoordinates[parent * 2 + 1],
            parentWidth,
            parentHeight,
            subdivision,
          ),
          first * 2,
        );
        parents.fill(parentCells === null ? parent : parentCells[parent], first, first + subCells);
        if (parentCells !== null) parentIndices.fill(parent, first, first + subCells);
      }
    });
    const batches = yield* sampleInBatches(sampler, coordinates, warmup, sampleCount, pace);
    if (!batches) return null;
    const rowsPerJob = new Uint8Array(jobs);
    const nextLevelMask = nextLevel ? new Uint8Array(jobs) : null;
    let storable = 0;
    for (const { first, sample } of batches) {
      yield* chunked(sample.cellCount, STEP_CELLS, (from, to) => {
        for (let local = from; local < to; local += 1) {
          if (sample.escaped[local] === 1) continue;
          const period = sample.periods[local];
          rowsPerJob[first + local] = distinctPointCount(period, sampleCount);
          if (nextLevelMask && isRefineCandidate(period, 2)) nextLevelMask[first + local] = 1;
          storable += 1;
        }
      });
    }
    // Surviving sub-cells pack in job order; a tier that cannot hold them
    // all is repacked in a uniform order over the jobs and thins evenly.
    const packed = yield* packItems(
      rowsPerJob,
      storable,
      capacitySlots,
      sampleCount,
      seed,
    );
    return {
      packed,
      jobs,
      coordinates,
      rowsPerJob,
      batches,
      parents,
      parentIndices,
      nextLevelMask,
      subCells: packed.stored,
      rows: packed.packer.rowCount,
      samplerBytes: batches.reduce((sum, batch) => sum + sampleResultBytes(batch.sample), 0),
      layoutBytes: packed.bytes
        + rowsPerJob.byteLength
        + parents.byteLength
        + (parentIndices === parents ? 0 : parentIndices.byteLength)
        + (nextLevelMask?.byteLength ?? 0),
    };
  };

  // Level 1: the tails tier, packed first within the refinement row budget.
  // Level 2: the level-1 sub-cells that still sampled as tails, within the
  // rows level 1 left. Both sit in front of the raised tier so a fully
  // gated draw submits the genuine detail-0 cloud.
  const refineSlotCap = refineActive ? Math.floor(refineRowBudget / sampleCount) : 0;
  let level1 = emptyTier(sampleCount);
  if (refineActive) {
    const built = yield* refineTier(
      baseCoordinates,
      null,
      tailCandidates,
      tailSeen,
      refineSlotCap,
      refineWarmup,
      refineSubdivision,
      cellWidth,
      cellHeight,
      REFINEMENT_ADMISSION_SEED,
      true,
    );
    if (!built) return null;
    level1 = built;
  }
  const level1Slots = level1.packed.packer.slotCount;
  let level2 = emptyTier(sampleCount);
  let level2Candidates = new Int32Array(0);
  if (refineActive && level1.jobs > 0 && level1.nextLevelMask) {
    const level2Rows = splitLevelRows(refineRowBudget, level1.rows).level2;
    const level2SlotCap = Math.min(
      Math.floor(level2Rows / sampleCount),
      refineSlotCap - level1Slots,
    );
    const level2SubCells = refineSubdivision * refineSubdivision;
    const level2CandidateCap = level2SlotCap > 0
      ? refineCandidateCapFor(level2Rows, level2SubCells)
      : 0;
    level2Candidates = new Int32Array(level2CandidateCap);
    let level2Seen = 0;
    const nextLevelMask = level1.nextLevelMask;
    yield* chunked(level2CandidateCap > 0 ? level1.jobs : 0, STEP_CELLS, (from, to) => {
      for (let job = from; job < to; job += 1) {
        if (nextLevelMask[job] !== 1) continue;
        const candidateSlot = reservoirSlot(level2Seen, level2CandidateCap);
        level2Seen += 1;
        if (candidateSlot >= 0) level2Candidates[candidateSlot] = job;
      }
    });
    const built = yield* refineTier(
      level1.coordinates,
      level1.parents,
      level2Candidates,
      level2Seen,
      level2SlotCap,
      refineWarmup,
      refineSubdivision,
      cellWidth / refineSubdivision,
      cellHeight / refineSubdivision,
      LEVEL2_ADMISSION_SEED,
      false,
    );
    if (!built) return null;
    level2 = built;
  }
  const level2Slots = level2.packed.packer.slotCount;
  const boundaryDetailBaseSlots = baseSlots + level1Slots + level2Slots;
  let detail = emptyTier(sampleCount);
  if (boundaryDetailActive) {
    const lowerTierPoints = boundaryDetailBaseSlots * sampleCount;
    const detailSlotCap = Math.floor(
      raisedTierPointCap(gpuPointBudget, lowerTierPoints) / sampleCount,
    );
    const built = yield* refineTier(
      baseCoordinates,
      null,
      detailCandidates,
      detailCandidatesAdmitted,
      Math.min(
        Math.max(0, maxSlots - boundaryDetailBaseSlots),
        detailSlotCap,
      ),
      boundaryDetailWarmup,
      boundaryDetailSubdivision,
      cellWidth,
      cellHeight,
      REFINEMENT_ADMISSION_SEED,
      false,
    );
    if (!built) return null;
    detail = built;
  }
  samplerBytes += level1.samplerBytes + level2.samplerBytes + detail.samplerBytes;

  const slotCount = boundaryDetailBaseSlots + detail.packed.packer.slotCount;
  const pointCount = slotCount * sampleCount;
  const positions = new Float32Array(pointCount * 3);
  const periods = new Float32Array(pointCount);
  const centres = new Float32Array(pointCount);
  const boundaries = new Float32Array(pointCount);
  const weights = new Float32Array(pointCount);
  yield "chunk";
  const sampleIndices = new Float32Array(pointCount);
  yield* chunked(pointCount, 1 << 20, (from, to) => sampleIndices.fill(sampleCount, from, to));
  const rowsBySampleIndex = new Uint32Array(sampleCount);
  const cellScale = realSliceOnly
    ? (RE_MAX - RE_MIN) / sampleWidth
    : ((RE_MAX - RE_MIN) / sampleWidth + (IM_MAX - IM_MIN) / sampleHeight) / 2;
  const distances = yield* boundaryDistanceSteps(escapeMask, sampleWidth, sampleHeight);

  // Each stored cell writes its distinct points down its slot: rows
  // firstRow..firstRow+rows-1 carry orbit samples 0..rows-1 in order.
  const siteCoordinates = retainSiteCoordinates
    ? new Float64Array(slotCount * 2).fill(Number.NaN)
    : null;
  const writeTier = function* (
    tier: PackedTier,
    rowsPerItem: Uint8Array,
    slotOffset: number,
    batches: SampleBatch[],
    parents: Int32Array | null,
    weight: number,
  ): PacedSteps {
    const batchOf = batchIndexLookup(batches);
    yield* chunked(tier.stored, 4096, (from, to) => {
      for (let stored = from; stored < to; stored += 1) {
        const item = tier.items[stored];
        const batch = batches[batchOf(item)];
        const sample = batch.sample;
        const local = item - batch.first;
        const slot = slotOffset + tier.slots[stored];
        const firstRow = tier.rows[stored];
        const rows = rowsPerItem[item];
        const re = sample.coordinates[local * 2];
        const im = sample.coordinates[local * 2 + 1];
        const period = sample.periods[local];
        if (
          siteCoordinates &&
          (period > sampleCount || (period === 0 && slot < boundaryDetailBaseSlots))
        ) {
          siteCoordinates[slot * 2] = re;
          siteCoordinates[slot * 2 + 1] = im;
        }
        const boundary = Math.min(
          1,
          distances[parents === null ? item : parents[item]] * cellScale,
        );
        const compact = sample.compact as CompactSamples;
        const block = compact.blocks[compact.blockOf[local]];
        const place = compact.placeOf[local] * sampleCount;
        for (let k = 0; k < rows; k += 1) {
          const point = (firstRow + k) * slotCount + slot;
          const position = point * 3;
          positions[position] = re;
          positions[position + 1] = im;
          positions[position + 2] = block.samples[place + k];
          periods[point] = period;
          centres[point] = block.centres[place + k];
          boundaries[point] = boundary;
          weights[point] = weight;
          sampleIndices[point] = k;
          rowsBySampleIndex[k] += 1;
        }
      }
    });
  };
  yield* writeTier(baseTier, baseRowsPerCell, 0, base, null, 1);
  yield* writeTier(
    level1.packed,
    level1.rowsPerJob,
    baseSlots,
    level1.batches,
    level1.parents,
    refinePointWeight(1),
  );
  yield* writeTier(
    level2.packed,
    level2.rowsPerJob,
    baseSlots + level1Slots,
    level2.batches,
    level2.parents,
    refinePointWeight(2),
  );
  yield* writeTier(
    detail.packed,
    detail.rowsPerJob,
    boundaryDetailBaseSlots,
    detail.batches,
    detail.parents,
    boundaryDetailPointWeight,
  );

  const buildBytes = positions.byteLength
    + periods.byteLength
    + centres.byteLength
    + boundaries.byteLength
    + weights.byteLength
    + sampleIndices.byteLength
    + escapeMask.byteLength
    + tailMask.byteLength
    + baseRowsPerCell.byteLength
    + baseTier.bytes
    + distances.byteLength
    + tailCandidates.byteLength
    + detailCandidates.byteLength
    + boundaryRings.byteLength
    + detailRingCells.byteLength
    + detailRingBoundedCells.byteLength
    + level1.layoutBytes
    + level2Candidates.byteLength
    + level2.layoutBytes
    + detail.layoutBytes
    + (siteCoordinates?.byteLength ?? 0);
  const jobRecord = (
    tier: RefinementTier,
    parentCoordinates: Float64Array,
    parentWidth: number,
    parentHeight: number,
  ): OrbitRefineJobRecord | null =>
    tier.jobs === 0
      ? null
      : {
          total: tier.jobs,
          sampled: null,
          coordinates: tier.coordinates,
          parentIndices: tier.parentIndices,
          parentCoordinates,
          parentWidth,
          parentHeight,
        };
  return {
    positions,
    periods,
    centres,
    boundaries,
    weights,
    sampleIndices,
    sampleCount,
    slotCount,
    boundaryDetailBaseSlots: boundaryDetailActive ? boundaryDetailBaseSlots : 0,
    candidateCells: baseCellCount,
    boundedCandidates,
    baseCells: baseTier.stored,
    baseRows: baseTier.packer.rowCount,
    refinedSubCells: level1.subCells + level2.subCells + detail.subCells,
    refinedRows: level1.rows + level2.rows + detail.rows,
    refineRowBudget: refineActive ? refineRowBudget : 0,
    refinedL1SubCells: level1.subCells,
    refinedL1Rows: level1.rows,
    refinedL2SubCells: level2.subCells,
    refinedL2Rows: level2.rows,
    refinedDetailSubCells: detail.subCells,
    detailRing: effectiveDetailRing,
    detailCoreCandidates: detailCoreSeen,
    detailRingCandidates: detailRingSeen,
    detailCandidatesAdmitted,
    detailRingCells,
    detailRingBoundedCells,
    refineJobs: {
      level1: jobRecord(level1, baseCoordinates, cellWidth, cellHeight),
      level2: jobRecord(
        level2,
        level1.coordinates,
        cellWidth / refineSubdivision,
        cellHeight / refineSubdivision,
      ),
    },
    rowsBySampleIndex,
    buildBytes,
    samplerBytes,
    ...(siteCoordinates ? { siteCoordinates } : {}),
  };
}

/**
 * Chebyshev distance to the nearest cell with the other escape state, capped
 * at `maxRing`. Ring 1 is exactly `isEscapeEdgeCell` on both sides.
 */
export function escapeBoundaryRings(
  escapeMask: Uint8Array,
  width: number,
  height: number,
  maxRing: number,
): Uint8Array {
  return runSteps(escapeBoundaryRingsSteps(escapeMask, width, height, maxRing));
}

function* escapeBoundaryRingsSteps(
  escapeMask: Uint8Array,
  width: number,
  height: number,
  maxRing: number,
): PacedSteps<Uint8Array> {
  const ringLimit = Math.max(0, Math.min(254, Math.floor(maxRing)));
  const rings = new Uint8Array(escapeMask.length);
  if (ringLimit === 0) return rings;
  const far = ringLimit + 1;
  rings.fill(far);
  yield* chunked(escapeMask.length, STEP_CELLS, (from, to) => {
    for (let cell = from; cell < to; cell += 1) {
      if (isEscapeEdgeCell(escapeMask, width, height, cell)) rings[cell] = 1;
    }
  });
  const relax = (cell: number, neighbour: number, best: number): number =>
    escapeMask[cell] === escapeMask[neighbour]
      ? Math.min(best, rings[neighbour] + 1)
      : best;
  yield* chunked(height, 16, (from, to) => {
    for (let y = from; y < to; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const cell = y * width + x;
        let best = rings[cell];
        if (x > 0) best = relax(cell, cell - 1, best);
        if (y > 0) {
          best = relax(cell, cell - width, best);
          if (x > 0) best = relax(cell, cell - width - 1, best);
          if (x + 1 < width) best = relax(cell, cell - width + 1, best);
        }
        rings[cell] = Math.min(best, far);
      }
    }
  });
  yield* chunked(height, 16, (from, to) => { for (let y = height - 1 - from; y >= height - to; y -= 1) {
    for (let x = width - 1; x >= 0; x -= 1) {
      const cell = y * width + x;
      let best = rings[cell];
      if (x + 1 < width) best = relax(cell, cell + 1, best);
      if (y + 1 < height) {
        best = relax(cell, cell + width, best);
        if (x > 0) best = relax(cell, cell + width - 1, best);
        if (x + 1 < width) best = relax(cell, cell + width + 1, best);
      }
      rings[cell] = Math.min(best, far);
    }
  } });
  for (let cell = 0; cell < rings.length; cell += 1) {
    if (rings[cell] > ringLimit) rings[cell] = 0;
  }
  return rings;
}

/**
 * Sample `coordinates` in calls of at most MAX_SAMPLE_JOBS_PER_CALL jobs.
 * Null when any call fails; a failed batch is never dropped silently.
 */
function* sampleInBatches(
  sampler: OrbitSampler,
  coordinates: Float64Array,
  warmupIterations: number,
  sampleCount: number,
  pace: BuildPace,
): PacedSteps<SampleBatch[] | null> {
  const jobs = coordinates.length / 2;
  const batches: SampleBatch[] = [];
  for (let first = 0; first < jobs; first += MAX_SAMPLE_JOBS_PER_CALL) {
    const count = Math.min(MAX_SAMPLE_JOBS_PER_CALL, jobs - first);
    const slice = first === 0 && count === jobs
      ? coordinates
      : coordinates.subarray(first * 2, (first + count) * 2);
    const sample = yield* sampler.sampleSteps(slice, warmupIterations, sampleCount, pace, false, true);
    if (!sample) return null;
    batches.push({ first, sample });
  }
  return batches;
}

/** Resolve a global job index to the index of its batch in `batches`. */
function batchIndexLookup(batches: SampleBatch[]): (job: number) => number {
  if (batches.length === 1) return () => 0;
  return (job) => {
    let low = 0;
    let high = batches.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (batches[middle].first <= job) low = middle;
      else high = middle - 1;
    }
    return low;
  };
}

/** True on either sampled side of an escaped/non-escaped cell boundary. */
function isEscapeEdgeCell(
  escapeMask: Uint8Array,
  width: number,
  height: number,
  index: number,
): boolean {
  const x = index % width;
  const y = (index - x) / width;
  const escaped = escapeMask[index];
  for (let dy = -1; dy <= 1; dy += 1) {
    const ny = y + dy;
    if (ny < 0 || ny >= height) continue;
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      if (nx < 0 || nx >= width) continue;
      if (escapeMask[ny * width + nx] !== escaped) return true;
    }
  }
  return false;
}

/** Deterministic reservoir sampling keeps a full-domain point budget. */
export function reservoirSlot(itemIndex: number, capacity: number): number {
  if (itemIndex < capacity) return itemIndex;
  let hash = (itemIndex + 0x9e3779b9) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x21f0aaad);
  hash = Math.imul(hash ^ (hash >>> 15), 0x735a2d97);
  hash = (hash ^ (hash >>> 15)) >>> 0;
  const candidate = Math.floor(hash / 0x1_0000_0000 * (itemIndex + 1));
  return candidate < capacity ? candidate : -1;
}

function createProgram(
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
): WebGLProgram {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = requireResource(gl.createProgram(), "orbit sampler program");
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program) ?? "unknown link error";
    gl.deleteProgram(program);
    throw new Error(`Orbit sampler program link failed: ${message}`);
  }
  return program;
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader {
  const shader = requireResource(gl.createShader(type), "orbit sampler shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) ?? "unknown compile error";
    gl.deleteShader(shader);
    throw new Error(`Orbit sampler shader compile failed: ${message}`);
  }
  return shader;
}

function createTexture2D(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  data: Float32Array | null,
): WebGLTexture {
  const texture = requireResource(gl.createTexture(), "orbit sampler texture");
  gl.bindTexture(gl.TEXTURE_2D, texture);
  setNearestTextureParameters(gl, gl.TEXTURE_2D);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA32F,
    width,
    height,
    0,
    gl.RGBA,
    gl.FLOAT,
    data,
  );
  return texture;
}

function setNearestTextureParameters(gl: WebGL2RenderingContext, target: number): void {
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

function bindTexture(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  name: string,
  texture: WebGLTexture,
  unit: number,
): void {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.uniform1i(gl.getUniformLocation(program, name), unit);
}

function requireCompleteFramebuffer(gl: WebGL2RenderingContext): void {
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error("orbit sampler framebuffer is incomplete");
  }
}

function requireResource<T>(resource: T | null, label: string): T {
  if (resource === null) throw new Error(`Unable to create ${label}`);
  return resource;
}
