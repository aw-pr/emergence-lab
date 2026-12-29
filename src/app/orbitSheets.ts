/**
 * The hybrid sheet build, with no renderer behind it: the coarse cell samples,
 * the component curves, the dilated cells, the mesh and its bulb sheets, and
 * afterwards the band and cloud sites the point pass re-uses. Every input is
 * a number and every output an array, so a background worker runs it and the
 * page runs the very same code when no worker can.
 */
import {
  ESCAPED,
  IM_MAX,
  IM_MIN,
  RE_MAX,
  RE_MIN,
  SAMPLE_CLIP,
  sampleAttractorCell,
  type AttractorCellMeasure,
} from "../sims/logistic-mandelbrot/model.ts";
import {
  buildOrbitSurface,
  locateOrbitSurfaceSeams,
  orbitChildSeamHeights,
  orbitContactRoot,
  pickOrbitTipSnaps,
  type OrbitTipSeam,
  isOrbitSurfaceCloudBandSample,
  orbitSurfaceCurveContains,
  orbitSurfaceCloudRefinementOffsets,
  orbitSurfaceDissolveCoverage,
  orbitSurfaceDrawsPeriod,
  orbitSurfaceLeavesPeriodToCloud,
  ORBIT_SURFACE_MAX_HEIGHT_JUMP,
  type OrbitSurfaceBoundaryPolyline,
  type OrbitSurfaceCurveProximity,
  type OrbitSurfaceBuildOptions,
  type OrbitSurfaceCells,
  type OrbitSurfaceMesh,
  type OrbitSurfaceRefinedCell,
  type OrbitSurfaceSample,
} from "./orbitSurface.ts";
import {
  buildOrbitSurfaceComponentCatalogue,
  classifyOrbitSurfaceComponent,
  writeOrbitSurfaceCycleSamples,
  type OrbitSurfaceComponentClassification,
} from "./orbitSurfaceComponents.ts";
import { traceOrbitSurfaceComponentCatalogue } from "./orbitSurfaceCurves.ts";
import {
  blurredMaskDistance,
  componentBoundaryDistance,
  continueCycle,
  continueCycleBranch,
} from "./hybridEdge.ts";
import {
  appendOrbitBulbSheets,
  outlinesOf,
  type OrbitBulbOutlines,
  type OrbitBulbSheet,
} from "./orbitBulbs.ts";
import { cycleHierarchy } from "./orbitHierarchy.ts";
import { type PacedSteps, chunked, runSteps } from "./pacedSteps.ts";

// Grid dimensions are rounded independently, so allow one percent around the
// preset ceilings when recovering the active quality tier from their product.
export const PERFORMANCE_CELL_CEILING = Math.ceil(384 * 384 * 1.01);
export const BALANCED_CELL_CEILING = Math.ceil(640 * 640 * 1.01);
export const HIGH_CELL_CEILING = Math.ceil(960 * 960 * 1.01);
export const ULTRA_CELL_CEILING = Math.ceil(1280 * 1280 * 1.01);
const SURFACE_GRID_SIZES = {
  performance: 192,
  balanced: 256,
  high: 384,
  ultra: 512,
  extreme: 768,
} as const;

/** Sub-cells per side when a tail cell is re-sampled; see the refinement notes in orbit3d.ts. */
export const REFINE_SUBDIVISION = 3;
const HYBRID_CLOUD_REFINEMENT_OFFSETS = orbitSurfaceCloudRefinementOffsets(
  REFINE_SUBDIVISION,
);
/** Cells the sheet mesh is widened past its data edge before the cut. */
const SHEET_EDGE_DILATION_CELLS = 2;
/** Gaussian blur, in cells, behind the sampled mask's outline distance. */
const SHEET_EDGE_MASK_SIGMA_CELLS = 0.85;
/** The outline distance field is clamped to this many cells either side. */
const SHEET_EDGE_FIELD_LIMIT_CELLS = 3;
/** A root found further than this from its seam belongs to another contact. */
const TIP_SEARCH_CELLS = 6;
/**
 * A quad within the band of the outline, or beside a seam, is subdivided
 * until its bilinear heights sit within the budget of the exact cycle at the
 * camera's distance clamp, up to the depth and the total leaf count.
 */
const SHEET_HEIGHT_REFINE_BAND_CELLS = 2.5;
const SHEET_HEIGHT_ERROR_PX = 0.5;
const SHEET_HEIGHT_REFINE_DEPTH = 3;
const SHEET_HEIGHT_LEAF_BUDGET = 120_000;
/**
 * Fractional sample points are keyed on a lattice of this many steps per
 * cell, fine enough for every refinement leaf corner and probe midpoint.
 */
const SURFACE_POINT_KEY_STEPS = 2 ** 14;
/** Sheet-side fade width. Unchanged from stage 52 so the sheets read as reviewed. */
export const ORBIT_SURFACE_DISSOLVE_BAND_CELLS = 8;
/**
 * Cloud-side band width. Wider than the sheet fade so the mist reaches further
 * out from every silhouette; both ramps still come from the one shared
 * coverage function, only the width differs.
 */
export const ORBIT_SURFACE_CLOUD_BAND_CELLS = 12;
export const ORBIT_SURFACE_BAND_CANDIDATE_SUBDIVISION = 7;
export const ORBIT_SURFACE_BAND_SAMPLES_PER_CELL = 16;
export const ORBIT_SURFACE_BAND_SAMPLE_SPAN_CELLS = 0.75;
export const ORBIT_SURFACE_ANALYTIC_CHORD_ERROR_C = 0.00075;
const ORBIT_SURFACE_ANALYTIC_TRIM_INFLUENCE_CELLS = 12;
/**
 * A curve-derived distance may replace the sampled distance field only when
 * the two agree to within this many cells. Where a traced polyline diverges
 * from the sampled sheet edge (a sparse trace closing an arc with a chord),
 * the curve distance is wrong by many cells and the sampled field must win,
 * or the dissolve band and the edge cloud band migrate to the bogus chord.
 */
const ORBIT_SURFACE_ANALYTIC_AGREEMENT_CELLS = 2;

/** Everything a sheet build depends on. Plain values, so it crosses to a worker. */
export interface SheetJob {
  inputWidth: number;
  inputHeight: number;
  sampleCount: number;
  warmupIterations: number;
  /** World height of one orbit unit, and device pixels per world unit at the camera's distance clamp. */
  orbitScale: number;
  pixelsPerWorld: number;
  /** Whether the small bulbs get sheets of their own, which only a live GPU build draws. */
  bulbSheets: boolean;
}

type CoarseArray = Float32Array | Float64Array | Int16Array | Uint8Array;

/** The coarse samples of rows index, index + count, and so on, each array row after row. */
export interface SheetRows {
  index: number;
  count: number;
  /** Bounded cells, cells the sampler found periodic, cells the sheet takes as periodic. */
  counts: Uint32Array;
  arrays: Record<string, CoarseArray>;
}

/** The cell arrays the point pass reads, as the sampler found them. */
export interface SheetFields {
  samples: Float32Array;
  sampleCentres: Float32Array;
  periods: Int16Array;
  classifiedPeriods: Int16Array;
  centres: Float32Array;
  boundaries: Float32Array;
  dissolves: Float32Array;
  escaped: Uint8Array;
  periodicDistances: Float32Array;
  edgeField: Float32Array | null;
}

export interface SheetCurveBounds {
  curve: OrbitSurfaceBoundaryPolyline;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export type SheetBulbOutline = Pick<OrbitBulbSheet, "seed" | "outline">;

/** The sheets, ready to upload, and what the point pass needs beside them. */
export interface SheetStage {
  width: number;
  height: number;
  fields: SheetFields;
  /** The mesh to draw: the shared mesh, then any bulb sheets appended to it. */
  mesh: OrbitSurfaceMesh | null;
  /** How much of `mesh` is the shared mesh. */
  parentVertices: number;
  parentIndices: number;
  bulbOutlines: SheetBulbOutline[] | null;
  /** The period of the sheet drawn over each cell, dilation included. */
  meshPeriods: Int16Array | null;
  meshFailed: boolean;
  bandBaseCells: Int32Array;
  chaoticBaseCells: Int32Array;
  curveBounds: SheetCurveBounds[];
  boundedCells: number;
  samplerPeriodicCells: number;
  sheetPeriodicCells: number;
  refinedCells: number;
  refinedQuads: number;
  tracedComponents: number;
  fallbackComponents: number;
  /** Milliseconds the mesh took, for the build's timing figures; no two builds agree on it. */
  meshMs: number;
}

/** Chaotic sites found off the grid, each with its window of samples. */
export interface SheetSites {
  xy: Float64Array;
  interiors: Float64Array;
  samples: Float32Array;
  sampleCentres: Float32Array;
}

export interface SheetScans {
  band: SheetSites;
  cloud: SheetSites;
}

export type SheetWorkerRequest =
  | { kind: "start"; job: SheetJob; index: number; count: number }
  | { kind: "rows"; rows: SheetRows };

export type SheetWorkerReply =
  | { kind: "alive" }
  | { kind: "rows"; rows: SheetRows }
  | { kind: "sheets"; stage: SheetStage }
  | { kind: "scans"; scans: SheetScans };

export interface SheetSite {
  x: number;
  y: number;
  sample: OrbitSurfaceSample;
}

export interface SheetBuild {
  /** Sample coarse rows index, index + count, and so on, in place. */
  sampleRows(index: number, count: number, beat?: () => void): void;
  /** Those rows, copied out to hand to another build. */
  packRows(index: number, count: number): SheetRows;
  /** Take the rows other builds sampled; with them the coarse grid is whole. */
  adoptRows(rows: readonly SheetRows[]): void;
  /** Work for about `budgetMs`; the sheets once they are built, null before. */
  runSheets(budgetMs: number): SheetStage | null;
  /** After the sheets: the band and cloud sites once they are found, null before. */
  runScans(budgetMs: number): SheetScans | null;
}

export function surfaceGridSizeFor(cellCount: number): number {
  if (cellCount <= PERFORMANCE_CELL_CEILING) return SURFACE_GRID_SIZES.performance;
  if (cellCount <= BALANCED_CELL_CEILING) return SURFACE_GRID_SIZES.balanced;
  if (cellCount <= HIGH_CELL_CEILING) return SURFACE_GRID_SIZES.high;
  if (cellCount <= ULTRA_CELL_CEILING) return SURFACE_GRID_SIZES.ultra;
  return SURFACE_GRID_SIZES.extreme;
}

/**
 * Centre and RMS deviation of one exact cycle already written into `values`
 * at `offset`, for cells whose window the analytic classifier replaced.
 */
function measureCycleSpread(
  values: Float32Array,
  offset: number,
  period: number,
  measure: AttractorCellMeasure,
): void {
  let mean = 0;
  for (let step = 0; step < period; step += 1) mean += values[offset + step];
  mean /= Math.max(1, period);
  let squares = 0;
  for (let step = 0; step < period; step += 1) {
    const delta = values[offset + step] - mean;
    squares += delta * delta;
  }
  measure.centre = mean;
  measure.spread = Math.sqrt(squares / Math.max(1, period));
}

/**
 * Imaginary part of c at a fractional grid row. The middle row is sampled on
 * the real axis, so the rows either side interpolate to it, keeping the map
 * continuous and monotonic.
 */
function gridImaginary(gridY: number, gridHeight: number): number {
  const middle = Math.floor(gridHeight / 2);
  const offset = gridY - middle;
  if (offset === 0) return 0;
  if (Math.abs(offset) >= 1) return gridCoordinate(IM_MIN, IM_MAX, gridY, gridHeight);
  return Math.abs(offset)
    * gridCoordinate(IM_MIN, IM_MAX, middle + Math.sign(offset), gridHeight);
}

/**
 * Imaginary part of c at a fractional grid row for points, which are placed
 * and culled on the linear rows; only the sheet interpolates to the axis row.
 */
function pointImaginary(gridY: number, gridHeight: number): number {
  return gridY === Math.floor(gridHeight / 2)
    ? 0
    : gridCoordinate(IM_MIN, IM_MAX, gridY, gridHeight);
}

export function gridCoordinate(
  min: number,
  max: number,
  gridIndex: number,
  gridSize: number,
): number {
  return min + ((gridIndex + 0.5) / Math.max(1, gridSize)) * (max - min);
}

function interpolateCells(
  values: Float32Array,
  width: number,
  height: number,
  x: number,
  y: number,
): number {
  const left = Math.max(0, Math.min(width - 1, Math.floor(x)));
  const right = Math.max(0, Math.min(width - 1, Math.ceil(x)));
  const top = Math.max(0, Math.min(height - 1, Math.floor(y)));
  const bottom = Math.max(0, Math.min(height - 1, Math.ceil(y)));
  const tx = x - Math.floor(x);
  const ty = y - Math.floor(y);
  const topValue = values[top * width + left] * (1 - tx)
    + values[top * width + right] * tx;
  const bottomValue = values[bottom * width + left] * (1 - tx)
    + values[bottom * width + right] * tx;
  return topValue * (1 - ty) + bottomValue * ty;
}

/** Two-pass chamfer distance from each cell to the sampled escape boundary. */
export function boundaryDistanceField(
  escapeMask: Uint8Array,
  width: number,
  height: number,
): Float32Array {
  return runSteps(boundaryDistanceSteps(escapeMask, width, height));
}

export function* boundaryDistanceSteps(
  escapeMask: Uint8Array,
  width: number,
  height: number,
): PacedSteps<Float32Array> {
  const distances = new Float32Array(escapeMask.length);
  const far = 1e9;
  const diagonal = Math.SQRT2;
  yield* chunked(escapeMask.length, 1 << 18, (from, to) => {
    for (let index = from; index < to; index += 1) {
      distances[index] = escapeMask[index] === 1 ? 0 : far;
    }
  });
  yield* chunked(height, 16, (from, to) => {
    for (let y = from; y < to; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = y * width + x;
        let best = distances[index];
        if (x > 0) best = Math.min(best, distances[index - 1] + 1);
        if (y > 0) {
          best = Math.min(best, distances[index - width] + 1);
          if (x > 0) best = Math.min(best, distances[index - width - 1] + diagonal);
          if (x < width - 1) {
            best = Math.min(best, distances[index - width + 1] + diagonal);
          }
        }
        distances[index] = best;
      }
    }
  });
  yield* chunked(height, 16, (from, to) => { for (let y = height - 1 - from; y >= height - to; y -= 1) {
    for (let x = width - 1; x >= 0; x -= 1) {
      const index = y * width + x;
      let best = distances[index];
      if (x < width - 1) best = Math.min(best, distances[index + 1] + 1);
      if (y < height - 1) {
        best = Math.min(best, distances[index + width] + 1);
        if (x < width - 1) {
          best = Math.min(best, distances[index + width + 1] + diagonal);
        }
        if (x > 0) best = Math.min(best, distances[index + width - 1] + diagonal);
      }
      distances[index] = best;
    }
  } });
  return distances;
}

export function createSheetBuild(job: SheetJob, resume: SheetStage | null = null): SheetBuild {
  const { sampleCount, warmupIterations } = job;
  const gridSize = surfaceGridSizeFor(job.inputWidth * job.inputHeight);
  const sampleWidth = gridSize;
  const sampleHeight = gridSize;
  const cellCount = sampleWidth * sampleHeight;
  const coarseQuadCount = Math.max(0, (sampleWidth - 1) * (sampleHeight - 1));
  // A build that only finds the sites takes its cells from the stage it resumes.
  const own = resume ? 0 : cellCount;
  let samples: Float32Array = new Float32Array(own * sampleCount);
  let sampleCentres: Float32Array = new Float32Array(own * sampleCount);
  let periods: Int16Array = new Int16Array(cellCount);
  const classifiedPeriods = new Int16Array(cellCount);
  const classifiedCycleRe = new Float64Array(cellCount);
  const classifiedCycleIm = new Float64Array(cellCount);
  const classifiedMultiplierAngles = new Float64Array(cellCount);
  const interiors = new Float32Array(cellCount);
  let centres: Float32Array = new Float32Array(cellCount);
  let boundaries: Float32Array = new Float32Array(cellCount);
  let dissolves: Float32Array = new Float32Array(cellCount).fill(1);
  let escaped: Uint8Array = new Uint8Array(cellCount);
  const measure: AttractorCellMeasure = { interior: 1, centre: 0, spread: 0, sampleCentres: new Float32Array(sampleCount) };
  const refinedCells: OrbitSurfaceRefinedCell[] = [];
  const refinedCellIndices = new Set<number>();
  const refinedLeavesByCell = new Map<number, OrbitSurfaceRefinedCell[]>();
  const adaptiveSamples = new Map<number, OrbitSurfaceSample>();
  const bandSamples: Array<{ x: number; y: number; sample: OrbitSurfaceSample }> = [];
  const cloudSamples: Array<{ x: number; y: number; sample: OrbitSurfaceSample }> = [];
  const bandBaseCells: number[] = [];
  const chaoticBaseCells: number[] = [];
  const pointSampleKeys = new Set<number>();
  const bandAcceptedCounts = new Uint8Array(cellCount);
  const surfacePointWidth = (sampleWidth - 1) * SURFACE_POINT_KEY_STEPS + 1;
  let cell = 0;
  let bandScan = 0;
  let cloudScan = 0;
  let refinementScan = 0;
  let dissolveCell = 0;
  let curveTraceRegion = 0;
  let bandBaseCellCount = 0;
  let periodicDistances: Float32Array = new Float32Array(cellCount);
  let chaosDistances: Float32Array = new Float32Array(cellCount);
  let boundedCellCount = 0;
  let samplerPeriodicCellCount = 0;
  let sheetPeriodicCellCount = 0;
  let lastSamplerPeriod = 0;
  let lastClassification: OrbitSurfaceComponentClassification | null = null;
  // The mesh is built from cell arrays dilated past the data edge, each
  // cell carrying one continued cycle whose phase is consistent across its
  // component. The sampled truth is kept aside and restored after the mesh,
  // so the point cloud is built from what the sampler found.
  const cyclePeriod = new Int16Array(cellCount);
  const cycleRe = new Float64Array(cellCount);
  const cycleIm = new Float64Array(cellCount);
  const cycleMu = new Float32Array(cellCount).fill(Number.NaN);
  const componentId = new Int32Array(cellCount);
  let edgeField: Float32Array | null = null;
  let trueState: {
    periods: Int16Array;
    escaped: Uint8Array;
    samples: Float32Array;
    sampleCentres: Float32Array;
    centres: Float32Array;
  } | null = null;
  // Traced component curves serve the cloud's boundary distances only; the
  // sheet cut never reads them.
  let boundaryCurves: OrbitSurfaceBoundaryPolyline[] = [];
  let boundaryCurveBounds: Array<{
    curve: OrbitSurfaceBoundaryPolyline;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  }> = [];
  let componentRegions: ReturnType<typeof buildOrbitSurfaceComponentCatalogue> = [];
  const tracedComponents: ReturnType<
    typeof traceOrbitSurfaceComponentCatalogue
  >["traced"] = [];
  const fallbackComponents: ReturnType<
    typeof traceOrbitSurfaceComponentCatalogue
  >["fallback"] = [];
  const edgeSamples = new Map<number, OrbitSurfaceSample>();
  const heightCandidates: Array<{ x: number; y: number; errorPx: number; depth: number }> = [];
  /**
   * The one place the hybrid build decides what period a parameter has.
   * The empirical window comes first, because it also produces the orbit
   * heights the sheet needs. Every bounded cell is then offered to the exact
   * component classifier, which answers where the window cannot: components
   * whose period does not fit the window at all, and components whose
   * multiplier leaves the warmup short of the cycle. An accepted
   * classification replaces the window with its exact cycle, so the sheet
   * sits on the true attractor rather than on a partly converged orbit.
   * Where the classifier declines, the empirical label stands, so coverage
   * can only grow.
   */
  const sampleClassifiedCell = (
    cRe: number,
    cIm: number,
    values: Float32Array,
    offset: number,
    measure: AttractorCellMeasure,
  ): number => {
    const result = sampleAttractorCell(
      cRe,
      cIm,
      warmupIterations,
      sampleCount,
      values,
      offset,
      measure,
    );
    lastSamplerPeriod = result === ESCAPED ? 0 : result;
    lastClassification = null;
    if (result === ESCAPED) return ESCAPED;
    const classification = classifyOrbitSurfaceComponent(cRe, cIm);
    if (
      orbitSurfaceDrawsPeriod(classification.period, sampleCount) &&
      writeOrbitSurfaceCycleSamples(
        classification,
        cRe,
        cIm,
        values,
        offset,
        sampleCount,
      )
    ) {
      lastClassification = classification;
      measure.interior = Math.max(0, Math.min(1, classification.multiplier));
      // The window now holds the exact cycle, so take the centre and spread
      // from it rather than from the sampler's partly converged orbit.
      measureCycleSpread(values, offset, classification.period, measure);
      const parents = cycleHierarchy(values.subarray(offset, offset + classification.period), classification.period).centres;
      for (let i = 0; i < sampleCount; i += 1) measure.sampleCentres![i] = parents[i % classification.period];
      return classification.period;
    }
    return result;
  };

  // The sampled orbit is the sole membership authority for the point
  // cloud. The sheet mesh is built from a dilated copy of the cells
  // (prepareEdgeDilation) and the sampled truth is restored once the mesh
  // exists, so what the mesh was given never changes a point's period.

  const prepareAnalyticCatalogue = () =>
    buildOrbitSurfaceComponentCatalogue(
      classifiedPeriods,
      sampleWidth,
      sampleHeight,
      (index) => {
        const period = classifiedPeriods[index];
        if (period <= 0) return null;
        const x = index % sampleWidth;
        const y = (index - x) / sampleWidth;
        return {
          period,
          c: {
            re: gridCoordinate(RE_MIN, RE_MAX, x, sampleWidth),
            im: y === Math.floor(sampleHeight / 2)
              ? 0
              : gridCoordinate(IM_MIN, IM_MAX, y, sampleHeight),
          },
          cycle: {
            re: classifiedCycleRe[index],
            im: classifiedCycleIm[index],
          },
          multiplier: interiors[index],
          multiplierAngle: classifiedMultiplierAngles[index],
        };
      },
    );

  const prepareAnalyticCurves = (): void => {
    boundaryCurves = tracedComponents.map((entry) => ({
      componentId: entry.componentId,
      period: entry.period,
      points: entry.curve.points.map((point) => ({
        x: (point.c.re - RE_MIN) / (RE_MAX - RE_MIN) * sampleWidth - 0.5,
        y: (point.c.im - IM_MIN) / (IM_MAX - IM_MIN) * sampleHeight - 0.5,
      })),
    }));
    boundaryCurveBounds = boundaryCurves.map((curve) => ({
      curve,
      minX: Math.min(...curve.points.map((point) => point.x)),
      maxX: Math.max(...curve.points.map((point) => point.x)),
      minY: Math.min(...curve.points.map((point) => point.y)),
      maxY: Math.max(...curve.points.map((point) => point.y)),
    }));
  };

  const cellParameter = (x: number, y: number): [number, number] => [
    gridCoordinate(RE_MIN, RE_MAX, x, sampleWidth),
    gridImaginary(y, sampleHeight),
  ];

  const cycleSampleValues = (
    period: number,
    zr: number,
    zi: number,
    cRe: number,
    cIm: number,
    values: Float32Array,
    centresOut: Float32Array,
    offset: number,
  ): boolean => {
    const written = writeOrbitSurfaceCycleSamples(
      {
        period,
        multiplier: 0,
        confidence: 1,
        multiplierAngle: 0,
        cycle: { re: zr, im: zi },
        residual: 0,
        escaped: false,
      },
      cRe,
      cIm,
      values,
      offset,
      sampleCount,
    );
    if (!written) return false;
    measureCycleSpread(values, offset, period, measure);
    const parents = cycleHierarchy(values.subarray(offset, offset + period), period).centres;
    for (let i = 0; i < sampleCount; i += 1) centresOut[offset + i] = parents[i % period];
    return true;
  };

  /**
   * Widen every sheet past its data edge. Cycles are continued by Newton
   * from classified cells, breadth first, onto unclassified sheet cells
   * (exact heights in place of a partly converged orbit) and onto non-sheet
   * cells within the dilation radius (the sheet's own analytic
   * continuation). The outline the fragment stage cuts at is the true
   * component boundary wherever a continued cycle's multiplier is known,
   * and the sampled mask's outline elsewhere.
   */
  const prepareEdgeDilation = (): void => {
    trueState = {
      periods: periods.slice(),
      escaped: escaped.slice(),
      samples: samples.slice(),
      sampleCentres: sampleCentres.slice(),
      centres: centres.slice(),
    };
    const sheet = new Uint8Array(cellCount);
    for (let index = 0; index < cellCount; index += 1) {
      const period = coarsePeriod(index);
      sheet[index] = orbitSurfaceDrawsPeriod(period, sampleCount) ? 1 : 0;
      // A cycle above the ceiling leaves the mesh's copy of the cells here, so
      // a sheet beside it may dilate over it.
      if (orbitSurfaceLeavesPeriodToCloud(period, sampleCount)) periods[index] = 0;
    }
    // Component ids: classified cells flood-filled by period, carried along
    // every continuation, so two sheets of one period never get bridged.
    let nextComponent = 1;
    const queue: number[] = [];
    for (let index = 0; index < cellCount; index += 1) {
      if (sheet[index] !== 0 && classifiedPeriods[index] === periods[index]) {
        cyclePeriod[index] = periods[index];
        cycleRe[index] = classifiedCycleRe[index];
        cycleIm[index] = classifiedCycleIm[index];
        cycleMu[index] = interiors[index];
        queue.push(index);
      }
    }
    // Each component is walked from one seed and every cell's root is the
    // continuation of its neighbour's, so sample k is the same branch of
    // the cycle across the whole component.
    const stack: number[] = [];
    const alignRoot = (from: number, to: number): void => {
      const period = cyclePeriod[to];
      const x = to % sampleWidth;
      const [cRe, cIm] = cellParameter(x, (to - x) / sampleWidth);
      const continued = continueCycleBranch(period, cycleRe[from], cycleIm[from], cRe, cIm);
      if (continued && continued.multiplier < 1) {
        cycleRe[to] = continued.re;
        cycleIm[to] = continued.im;
        return;
      }
      let zr = cycleRe[to];
      let zi = cycleIm[to];
      let bestRe = zr;
      let bestIm = zi;
      let best = Number.POSITIVE_INFINITY;
      for (let step = 0; step < period; step += 1) {
        const distance = Math.hypot(zr - cycleRe[from], zi - cycleIm[from]);
        if (distance < best) {
          best = distance;
          bestRe = zr;
          bestIm = zi;
        }
        const nextRe = zr * zr - zi * zi + cRe;
        zi = 2 * zr * zi + cIm;
        zr = nextRe;
      }
      cycleRe[to] = bestRe;
      cycleIm[to] = bestIm;
    };
    for (const seed of queue) {
      if (componentId[seed] !== 0) continue;
      componentId[seed] = nextComponent;
      stack.length = 0;
      stack.push(seed);
      for (let head = 0; head < stack.length; head += 1) {
        const cell = stack[head];
        const x = cell % sampleWidth;
        for (const next of [
          x > 0 ? cell - 1 : -1,
          x + 1 < sampleWidth ? cell + 1 : -1,
          cell - sampleWidth,
          cell + sampleWidth,
        ]) {
          if (next < 0 || next >= cellCount || componentId[next] !== 0) continue;
          if (cyclePeriod[next] !== cyclePeriod[cell]) continue;
          componentId[next] = nextComponent;
          alignRoot(cell, next);
          stack.push(next);
        }
      }
      nextComponent += 1;
    }
    for (const cell of queue) {
      const x = cell % sampleWidth;
      const [cRe, cIm] = cellParameter(x, (cell - x) / sampleWidth);
      if (cycleSampleValues(
        cyclePeriod[cell], cycleRe[cell], cycleIm[cell], cRe, cIm,
        samples, sampleCentres, cell * sampleCount,
      )) {
        centres[cell] = measure.centre;
      }
    }
    const reach = new Float32Array(cellCount);
    const adopt = (
      to: number,
      from: number,
      root: { re: number; im: number; multiplier: number },
      cRe: number,
      cIm: number,
    ): boolean => {
      const period = cyclePeriod[from];
      if (!cycleSampleValues(
        period, root.re, root.im, cRe, cIm,
        samples, sampleCentres, to * sampleCount,
      )) return false;
      centres[to] = measure.centre;
      periods[to] = period;
      escaped[to] = 0;
      cyclePeriod[to] = period;
      cycleRe[to] = root.re;
      cycleIm[to] = root.im;
      cycleMu[to] = root.multiplier;
      componentId[to] = componentId[from];
      return true;
    };
    const continueTo = (from: number, x: number, y: number) => {
      const period = cyclePeriod[from];
      const [cRe, cIm] = cellParameter(x, y);
      const root = continueCycleBranch(period, cycleRe[from], cycleIm[from], cRe, cIm);
      return root ? { root, cRe, cIm } : null;
    };
    // Pass 1, interior: wherever the continued cycle is attracting, the
    // cell is in that component whatever the finite sampler called it.
    for (let head = 0; head < queue.length; head += 1) {
      const from = queue[head];
      const fromX = from % sampleWidth;
      const fromY = (from - fromX) / sampleWidth;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const x = fromX + dx;
          const y = fromY + dy;
          if (x < 0 || y < 0 || x >= sampleWidth || y >= sampleHeight) continue;
          const to = y * sampleWidth + x;
          if (cyclePeriod[to] > 0) continue;
          const continued = continueTo(from, x, y);
          if (!continued || !(continued.root.multiplier < 0.99995)) continue;
          if (!adopt(to, from, continued.root, continued.cRe, continued.cIm)) continue;
          queue.push(to);
        }
      }
    }
    // Pass 2, dilation: the same cycles carried past their component's
    // edge (repelling there) onto non-sheet cells within the radius.
    for (let head = 0; head < queue.length; head += 1) {
      const from = queue[head];
      const fromX = from % sampleWidth;
      const fromY = (from - fromX) / sampleWidth;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const x = fromX + dx;
          const y = fromY + dy;
          if (x < 0 || y < 0 || x >= sampleWidth || y >= sampleHeight) continue;
          const to = y * sampleWidth + x;
          if (cyclePeriod[to] > 0 || sheet[to] !== 0) continue;
          const depth = reach[from] + (dx !== 0 && dy !== 0 ? Math.SQRT2 : 1);
          if (depth > SHEET_EDGE_DILATION_CELLS + 0.01) continue;
          const continued = continueTo(from, x, y);
          if (!continued) continue;
          if (!adopt(to, from, continued.root, continued.cRe, continued.cIm)) continue;
          reach[to] = depth;
          queue.push(to);
        }
      }
    }
    // A sampled-periodic cell no continued cycle reached has no branch
    // labels: it leaves the mesh. The saved cloud periods are not touched.
    for (let index = 0; index < cellCount; index += 1) {
      if (sheet[index] === 0 || cyclePeriod[index] > 0) continue;
      periods[index] = 0;
      sheet[index] = 0;
    }
    const maskField = blurredMaskDistance(
      sheet,
      sampleWidth,
      sampleHeight,
      SHEET_EDGE_MASK_SIGMA_CELLS,
      SHEET_EDGE_FIELD_LIMIT_CELLS,
    );
    edgeField = componentBoundaryDistance(
      maskField,
      cyclePeriod,
      cycleMu,
      sampleWidth,
      sampleHeight,
      SHEET_EDGE_FIELD_LIMIT_CELLS,
    );
  };

  const nearSeam = (x: number, y: number, period: number): boolean => {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= sampleWidth || ny >= sampleHeight) continue;
        const other = coarsePeriod(ny * sampleWidth + nx);
        if (other > 0 && other !== period) return true;
      }
    }
    return false;
  };

  const cycleSampleAt = (
    period: number,
    root: { re: number; im: number },
    x: number,
    y: number,
    cRe: number,
    cIm: number,
  ): OrbitSurfaceSample | null => {
    const values = new Float32Array(sampleCount);
    const parents = new Float32Array(sampleCount);
    if (!cycleSampleValues(period, root.re, root.im, cRe, cIm, values, parents, 0)) return null;
    return {
      samples: values,
      sampleCentres: parents,
      period,
      interior: measure.centre,
      boundary: boundaryAtGrid(x, y),
      dissolve: 1,
      escaped: false,
    };
  };

  /**
   * The mesh's sampler while the cells are dilated. A fractional
   * point takes the cycle that is attracting there, continued from its own
   * cell or a neighbour of another period, so labels agree with the exact
   * seam. Where none attracts (past the data edge) it carries its cell's
   * cycle on, which is the sheet's analytic continuation.
   */
  const sampleEdgePoint = (x: number, y: number): OrbitSurfaceSample => {
    if (Number.isInteger(x) && Number.isInteger(y)) {
      const prepared = lookupPreparedSample(x, y);
      if (prepared) return prepared;
    }
    const key = surfacePointId(x, y);
    const cached = edgeSamples.get(key);
    if (cached) return cached;
    const baseX = Math.max(0, Math.min(sampleWidth - 1, Math.round(x)));
    const baseY = Math.max(0, Math.min(sampleHeight - 1, Math.round(y)));
    const base = baseY * sampleWidth + baseX;
    const [cRe, cIm] = cellParameter(x, y);
    let sample: OrbitSurfaceSample | null = null;
    let carried: OrbitSurfaceSample | null = null;
    const tried: number[] = [];
    for (let ring = 0; ring < 9 && !sample; ring += 1) {
      const dx = ring === 0 ? 0 : [-1, 0, 1, -1, 1, -1, 0, 1][ring - 1];
      const dy = ring === 0 ? 0 : [-1, -1, -1, 0, 0, 1, 1, 1][ring - 1];
      const nx = baseX + dx;
      const ny = baseY + dy;
      if (nx < 0 || ny < 0 || nx >= sampleWidth || ny >= sampleHeight) continue;
      const cell = ny * sampleWidth + nx;
      const period = cyclePeriod[cell];
      if (period <= 0 || period !== periods[cell] || tried.includes(period)) continue;
      tried.push(period);
      const root = continueCycleBranch(period, cycleRe[cell], cycleIm[cell], cRe, cIm);
      if (!root) continue;
      if (root.multiplier < 1) sample = cycleSampleAt(period, root, x, y, cRe, cIm);
      else if (ring === 0) carried = cycleSampleAt(period, root, x, y, cRe, cIm);
    }
    if (!sample) sample = carried;
    if (!sample) {
      const real = sampleSurfacePoint(x, y);
      if (
        real.period > 0 &&
        !orbitSurfaceLeavesPeriodToCloud(real.period, sampleCount) &&
        !real.escaped
      ) sample = real;
      else if (coarsePeriod(base) > 0) {
        sample = lookupPreparedSample(baseX, baseY) ?? real;
      } else sample = real;
    }
    edgeSamples.set(key, sample);
    return sample;
  };

  /** The kp sheet's sampled heights at the outer end of a seam edge. */
  const outerSeamHeights = (
    point: { x: number; y: number },
    period: number,
  ): number[] | null => {
    if (Number.isInteger(point.x) && Number.isInteger(point.y)) {
      const cell = point.y * sampleWidth + point.x;
      if (periods[cell] !== period || escaped[cell] !== 0) return null;
      return Array.from({ length: period }, (_, k) => samples[cell * sampleCount + k]);
    }
    const sample = sampleEdgePoint(point.x, point.y);
    if (sample.period !== period || sample.escaped) return null;
    const offset = Math.max(0, Math.floor(sample.sampleOffset ?? 0));
    return Array.from({ length: period }, (_, k) => sample.samples[offset + k]);
  };
  /** Inverse of cellParameter, including the rows interpolated to the axis. */
  const gridOfParameter = (cRe: number, cIm: number): [number, number] => {
    const gx = ((cRe - RE_MIN) / (RE_MAX - RE_MIN)) * sampleWidth - 0.5;
    const middle = Math.floor(sampleHeight / 2);
    if (cIm === 0) return [gx, middle];
    const side = cIm > 0 ? 1 : -1;
    const fraction = cIm / gridImaginary(middle + side, sampleHeight);
    if (fraction < 1) return [gx, middle + side * fraction];
    return [gx, ((cIm - IM_MIN) / (IM_MAX - IM_MIN)) * sampleHeight - 0.5];
  };
  const seamCache = new Map<
    string,
    (OrbitTipSeam & { shift: number }) | null
  >();
  /**
   * A p to kp seam on one mesh edge. The seam is where the p-cycle's
   * multiplier reaches modulus 1, found by bisection on the continued
   * cycle. The p sheet takes the p-cycle's heights there; the kp sheet keeps
   * its own continued cycle, phased to its outer vertex, so it does not
   * stand a wall up to the parent across the edge. Only where that cycle
   * cannot be continued does it fall back to the p-cycle's heights.
   */
  const locateSeam = (
    first: { x: number; y: number; period: number },
    second: { x: number; y: number; period: number },
    period: number,
    rank: number,
  ): {
    x: number;
    y: number;
    height: number;
    tip?: boolean;
    from?: { x: number; y: number };
  } | null => {
    const low = Math.min(first.period, second.period);
    const high = Math.max(first.period, second.period);
    if (low <= 0 || high === low || high % low !== 0) {
      return null;
    }
    const inner = first.period === low ? first : second;
    const outer = first.period === low ? second : first;
    const key = `${inner.x},${inner.y}|${outer.x},${outer.y}`;
    let seam = seamCache.get(key);
    if (seam === undefined) {
      seam = null;
      const baseX = Math.max(0, Math.min(sampleWidth - 1, Math.round(inner.x)));
      const baseY = Math.max(0, Math.min(sampleHeight - 1, Math.round(inner.y)));
      let seed = -1;
      for (let ring = 0; ring < 9 && seed < 0; ring += 1) {
        const dx = ring === 0 ? 0 : [-1, 0, 1, -1, 1, -1, 0, 1][ring - 1];
        const dy = ring === 0 ? 0 : [-1, -1, -1, 0, 0, 1, 1, 1][ring - 1];
        const nx = baseX + dx;
        const ny = baseY + dy;
        if (nx < 0 || ny < 0 || nx >= sampleWidth || ny >= sampleHeight) continue;
        if (cyclePeriod[ny * sampleWidth + nx] === low) seed = ny * sampleWidth + nx;
      }
      if (seed >= 0) {
        const at = (t: number) => {
          const x = inner.x + (outer.x - inner.x) * t;
          const y = inner.y + (outer.y - inner.y) * t;
          const [cRe, cIm] = cellParameter(x, y);
          return { x, y, cRe, cIm };
        };
        const start = at(0);
        let inside = continueCycle(low, cycleRe[seed], cycleIm[seed], start.cRe, start.cIm);
        if (inside && inside.multiplier < 1.0005) {
          let lowT = 0;
          let highT = 1;
          for (let step = 0; step < 18; step += 1) {
            const middle = (lowT + highT) / 2;
            const point = at(middle);
            const root = continueCycle(low, inside.re, inside.im, point.cRe, point.cIm);
            if (root && root.multiplier < 1) {
              lowT = middle;
              inside = root;
            } else {
              highT = middle;
            }
          }
          const point = at(lowT);
          const heights: number[] = [];
          const pointsRe: number[] = [];
          const pointsIm: number[] = [];
          let zr = inside.re;
          let zi = inside.im;
          for (let step = 0; step < low; step += 1) {
            pointsRe.push(zr);
            pointsIm.push(zi);
            const nextRe = zr * zr - zi * zi + point.cRe;
            zi = 2 * zr * zi + point.cIm;
            zr = nextRe;
            heights.push(Math.max(-SAMPLE_CLIP, Math.min(SAMPLE_CLIP, zr)));
          }
          // Which branch of the low cycle the high cycle's root sits on.
          let shift = 0;
          const outerX = Math.max(0, Math.min(sampleWidth - 1, Math.round(outer.x)));
          const outerY = Math.max(0, Math.min(sampleHeight - 1, Math.round(outer.y)));
          let outerSeed = -1;
          for (let ring = 0; ring < 9 && outerSeed < 0; ring += 1) {
            const dx = ring === 0 ? 0 : [-1, 0, 1, -1, 1, -1, 0, 1][ring - 1];
            const dy = ring === 0 ? 0 : [-1, -1, -1, 0, 0, 1, 1, 1][ring - 1];
            const nx = outerX + dx;
            const ny = outerY + dy;
            if (nx < 0 || ny < 0 || nx >= sampleWidth || ny >= sampleHeight) continue;
            if (cyclePeriod[ny * sampleWidth + nx] === high) outerSeed = ny * sampleWidth + nx;
          }
          if (outerSeed >= 0) {
            let best = Number.POSITIVE_INFINITY;
            for (let phase = 0; phase < low; phase += 1) {
              const distance = Math.hypot(
                pointsRe[phase] - cycleRe[outerSeed],
                pointsIm[phase] - cycleIm[outerSeed],
              );
              if (distance < best) {
                best = distance;
                shift = phase;
              }
            }
            const [fromRe, fromIm] = cellParameter(
              outerSeed % sampleWidth,
              Math.floor(outerSeed / sampleWidth),
            );
            const own = orbitChildSeamHeights(
              high, cycleRe[outerSeed], cycleIm[outerSeed], fromRe, fromIm,
              point.cRe, point.cIm, outerSeamHeights(outer, high), SAMPLE_CLIP,
            );
            seam = { x: point.x, y: point.y, heights, shift, own };
            const root = orbitContactRoot(
              low, high / low, inside.re, inside.im, point.cRe, point.cIm, SAMPLE_CLIP,
            );
            if (root) {
              const [gx, gy] = gridOfParameter(root.cRe, root.cIm);
              const distance = Math.hypot(gx - point.x, gy - point.y);
              if (distance <= TIP_SEARCH_CELLS) {
                const rootIm = Math.abs(root.cIm) < 5e-6 ? 0 : root.cIm;
                const rootKey = `${root.cRe.toFixed(5)},${rootIm.toFixed(5)}|${low}|${high}`;
                const nx = root.normalRe / ((RE_MAX - RE_MIN) / sampleWidth);
                const ny = root.normalIm / ((IM_MAX - IM_MIN) / sampleHeight);
                const side = Math.sign(nx * (point.y - gy) - ny * (point.x - gx)) || 1;
                seam.tip = { rootKey, distance, side, gx, gy, heights: root.heights };
              }
            }
          }
        }
      }
      seamCache.set(key, seam);
    }
    if (!seam) {
      return null;
    }
    return {
      x: seam.x,
      y: seam.y,
      height: period === high && seam.own
        ? seam.own[rank]
        : seam.heights[(period === low ? rank : rank + seam.shift) % low],
      tip: seam.atTip,
      from: seam.from,
    };
  };

  const branchHeights = (sample: OrbitSurfaceSample, period: number): number[] => {
    const offset = Math.max(0, Math.floor(sample.sampleOffset ?? 0));
    const heights: number[] = [];
    for (let rank = 0; rank < period; rank += 1) heights.push(sample.samples[offset + rank]);
    return heights;
  };

  /**
   * A quad near the outline or a seam is refined when its
   * bilinear heights miss the exact cycle by more than the budget in device
   * pixels at the camera's distance clamp. One level of subdivision quarters
   * the error. A quad the seam itself crosses is left to the seam locator.
   */
  const considerHeightRefinement = (x: number, y: number): void => {
    if (!edgeField) return;
    const corners = [
      y * sampleWidth + x,
      y * sampleWidth + x + 1,
      (y + 1) * sampleWidth + x,
      (y + 1) * sampleWidth + x + 1,
    ];
    const period = coarsePeriod(corners[0]);
    let nearest = Number.POSITIVE_INFINITY;
    let innermost = Number.NEGATIVE_INFINITY;
    let mixed = false;
    for (const corner of corners) {
      if (cyclePeriod[corner] !== coarsePeriod(corner)) return;
      if (coarsePeriod(corner) !== period) mixed = true;
      nearest = Math.min(nearest, Math.abs(edgeField[corner]));
      innermost = Math.max(innermost, edgeField[corner]);
    }
    if (innermost < -1) return;
    if (mixed) return;
    const besideSeam =
      nearSeam(x, y, period) || nearSeam(x + 1, y, period) ||
      nearSeam(x, y + 1, period) || nearSeam(x + 1, y + 1, period);
    if (!besideSeam && nearest > SHEET_HEIGHT_REFINE_BAND_CELLS) return;
    const cornerHeights = [
      branchHeights(lookupPreparedSample(x, y)!, period),
      branchHeights(lookupPreparedSample(x + 1, y)!, period),
      branchHeights(lookupPreparedSample(x, y + 1)!, period),
      branchHeights(lookupPreparedSample(x + 1, y + 1)!, period),
    ];
    const probes: Array<[number, number, number[]]> = [
      [x + 0.5, y + 0.5, [0, 1, 2, 3]],
      [x + 0.5, y, [0, 1]],
      [x, y + 0.5, [0, 2]],
      [x + 1, y + 0.5, [1, 3]],
      [x + 0.5, y + 1, [2, 3]],
    ];
    let error = 0;
    for (const [px, py, from] of probes) {
      const sample = sampleEdgePoint(px, py);
      if (sample.period !== period) return;
      const exact = branchHeights(sample, period);
      for (let rank = 0; rank < period; rank += 1) {
        let mean = 0;
        for (const corner of from) mean += cornerHeights[corner][rank];
        error = Math.max(error, Math.abs(exact[rank] - mean / from.length));
      }
    }
    const errorPx = error * job.orbitScale * job.pixelsPerWorld;
    const budgetPx = SHEET_HEIGHT_ERROR_PX;
    if (!(errorPx > budgetPx)) return;
    const depth = Math.min(
      SHEET_HEIGHT_REFINE_DEPTH,
      Math.max(1, Math.ceil(Math.log(errorPx / budgetPx) / Math.log(4))),
    );
    heightCandidates.push({ x, y, errorPx, depth });
  };

  const admitHeightRefinement = (): void => {
    heightCandidates.sort((left, right) => right.errorPx - left.errorPx);
    let leafBudget = SHEET_HEIGHT_LEAF_BUDGET;
    for (const candidate of heightCandidates) {
      let depth = candidate.depth;
      while (depth > 0 && 4 ** depth > leafBudget) depth -= 1;
      if (depth <= 0) continue;
      const divisions = 2 ** depth;
      const size = 1 / divisions;
      const leaves: OrbitSurfaceRefinedCell[] = [];
      for (let subY = 0; subY < divisions; subY += 1) {
        for (let subX = 0; subX < divisions; subX += 1) {
          leaves.push({
            x: candidate.x + subX * size,
            y: candidate.y + subY * size,
            depth,
            size,
            coarseX: candidate.x,
            coarseY: candidate.y,
          });
        }
      }
      leafBudget -= leaves.length;
      const quad = candidate.y * (sampleWidth - 1) + candidate.x;
      refinedCells.push(...leaves);
      refinedCellIndices.add(quad);
      refinedLeavesByCell.set(quad, leaves);
    }
  };

  const coarsePeriod = (index: number): number =>
    escaped[index] === 0 && periods[index] > 0 ? periods[index] : 0;

  const lookupPreparedSample = (x: number, y: number): OrbitSurfaceSample | null => {
    if (
      Number.isInteger(x) &&
      Number.isInteger(y) &&
      x >= 0 &&
      x < sampleWidth &&
      y >= 0 &&
      y < sampleHeight
    ) {
      const index = y * sampleWidth + x;
      return {
        samples,
        sampleCentres,
        sampleOffset: index * sampleCount,
        period: periods[index],
        interior: centres[index],
        boundary: boundaries[index],
        dissolve: dissolves[index],
        escaped: escaped[index] !== 0,
      };
    }
    const key = surfacePointId(x, y);
    const adaptive = adaptiveSamples.get(key);
    if (adaptive) {
      return {
        ...adaptive,
        boundary: boundaryAtGrid(x, y),
        dissolve: dissolveAtGrid(x, y),
      };
    }
    return null;
  };

  const sampleSurfacePoint = (
    x: number,
    y: number,
    rowImaginary: (gridY: number, gridHeight: number) => number = gridImaginary,
  ): OrbitSurfaceSample => {
    const prepared = lookupPreparedSample(x, y);
    if (prepared) return prepared;
    const values = new Float32Array(sampleCount);
    measure.interior = 1;
    measure.centre = 0;
    const cRe = gridCoordinate(RE_MIN, RE_MAX, x, sampleWidth);
    const cIm = rowImaginary(y, sampleHeight);
    const result = sampleClassifiedCell(cRe, cIm, values, 0, measure);
    const sample: OrbitSurfaceSample = {
      samples: values,
      sampleCentres: measure.sampleCentres!.slice(),
      period: result === ESCAPED ? 0 : result,
      interior: result === ESCAPED ? 0 : measure.centre,
      boundary: boundaryAtGrid(x, y),
      dissolve: dissolveAtGrid(x, y),
      escaped: result === ESCAPED,
    };
    // The sheet reads this cache, so keep only samples taken at its own c.
    if (cIm === gridImaginary(y, sampleHeight)) {
      adaptiveSamples.set(surfacePointId(x, y), sample);
    }
    return sample;
  };

  const surfacePointId = (x: number, y: number): number =>
    Math.round(y * SURFACE_POINT_KEY_STEPS) * surfacePointWidth
    + Math.round(x * SURFACE_POINT_KEY_STEPS);

  const prepareDissolveDistanceFields = (): void => {
    const chaosMask = new Uint8Array(cellCount);
    const periodicMask = new Uint8Array(cellCount);
    for (let index = 0; index < cellCount; index += 1) {
      const period = coarsePeriod(index);
      chaosMask[index] = escaped[index] === 0 && period === 0 ? 1 : 0;
      periodicMask[index] = period > 0 ? 1 : 0;
    }
    chaosDistances = boundaryDistanceField(chaosMask, sampleWidth, sampleHeight);
    periodicDistances = boundaryDistanceField(periodicMask, sampleWidth, sampleHeight);
  };

  const prepareDissolveCell = (index: number): void => {
    const period = coarsePeriod(index);
    if (escaped[index] === 0 && period === 0) chaoticBaseCells.push(index);
    dissolves[index] = dissolveCoverage(chaosDistances[index]);
    if (isOrbitSurfaceCloudBandSample(
      period,
      escaped[index] !== 0,
      periodicDistances[index],
      ORBIT_SURFACE_CLOUD_BAND_CELLS,
    )) {
      bandBaseCellCount += 1;
      bandBaseCells.push(index);
    }
  };

  const boundaryAtGrid = (x: number, y: number): number =>
    interpolateGrid(boundaries, x, y);

  const dissolveAtGrid = (x: number, y: number): number =>
    interpolateGrid(dissolves, x, y);

  const interpolateGrid = (values: Float32Array, x: number, y: number): number =>
    interpolateCells(values, sampleWidth, sampleHeight, x, y);

  const dissolveCoverage = (distance: number): number =>
    orbitSurfaceDissolveCoverage(distance, ORBIT_SURFACE_DISSOLVE_BAND_CELLS);

  // The scans used to run before the sheets were meshed. They come after now,
  // so the sheets show sooner, and still find what they found then: the cells
  // as sampled, no boundary distance yet, and no sample the mesh took, since a
  // sheet point beside the real axis sits at another c than a cloud point.
  const sampleScanPoint = (x: number, y: number): OrbitSurfaceSample => {
    if (Number.isInteger(x) && Number.isInteger(y)) {
      const prepared = lookupPreparedSample(x, y);
      if (prepared) return { ...prepared, boundary: 0 };
    }
    const values = new Float32Array(sampleCount);
    measure.interior = 1;
    measure.centre = 0;
    const result = sampleClassifiedCell(
      gridCoordinate(RE_MIN, RE_MAX, x, sampleWidth),
      pointImaginary(y, sampleHeight),
      values,
      0,
      measure,
    );
    return {
      samples: values,
      sampleCentres: measure.sampleCentres!.slice(),
      period: result === ESCAPED ? 0 : result,
      interior: result === ESCAPED ? 0 : measure.centre,
      boundary: 0,
      dissolve: dissolveAtGrid(x, y),
      escaped: result === ESCAPED,
    };
  };

  const sampleCoarseCell = (): void => {
    const x = cell % sampleWidth;
    const y = (cell - x) / sampleWidth;
    measure.interior = 1;
    const result = sampleClassifiedCell(
      gridCoordinate(RE_MIN, RE_MAX, x, sampleWidth),
      y === Math.floor(sampleHeight / 2)
        ? 0
        : gridCoordinate(IM_MIN, IM_MAX, y, sampleHeight),
      samples,
      cell * sampleCount,
      measure,
    );
    if (result === ESCAPED) escaped[cell] = 1;
    else {
      boundedCellCount += 1;
      if (lastSamplerPeriod > 0) samplerPeriodicCellCount += 1;
      if (result > 0 && !orbitSurfaceLeavesPeriodToCloud(result, sampleCount)) {
        sheetPeriodicCellCount += 1;
      }
      periods[cell] = result;
      interiors[cell] = measure.interior;
      centres[cell] = measure.centre;
      sampleCentres.set(measure.sampleCentres!, cell * sampleCount);
      if (lastClassification) {
        classifiedPeriods[cell] = lastClassification.period;
        classifiedCycleRe[cell] = lastClassification.cycle.re;
        classifiedCycleIm[cell] = lastClassification.cycle.im;
        classifiedMultiplierAngles[cell] = lastClassification.multiplierAngle;
      }
    }
    cell += 1;
  };

  /** The per-cell arrays the coarse pass fills, with the values each cell has. */
  const coarseArrays = (): Record<string, [CoarseArray, number]> => ({
    samples: [samples, sampleCount],
    sampleCentres: [sampleCentres, sampleCount],
    periods: [periods, 1],
    escaped: [escaped, 1],
    interiors: [interiors, 1],
    centres: [centres, 1],
    classifiedPeriods: [classifiedPeriods, 1],
    classifiedCycleRe: [classifiedCycleRe, 1],
    classifiedCycleIm: [classifiedCycleIm, 1],
    classifiedMultiplierAngles: [classifiedMultiplierAngles, 1],
  });

  const sampleRows = (index: number, count: number, beat?: () => void): void => {
    for (let y = index; y < sampleHeight; y += count) {
      for (cell = y * sampleWidth; cell < (y + 1) * sampleWidth;) sampleCoarseCell();
      beat?.();
    }
  };

  const packRows = (index: number, count: number): SheetRows => {
    const rows = Math.max(0, Math.ceil((sampleHeight - index) / count));
    const arrays: Record<string, CoarseArray> = {};
    for (const [key, [array, stride]] of Object.entries(coarseArrays())) {
      const line = sampleWidth * stride;
      const packed = new (array.constructor as new (length: number) => CoarseArray)(rows * line);
      for (let row = 0; row < rows; row += 1) {
        const from = (index + row * count) * line;
        packed.set(array.subarray(from, from + line), row * line);
      }
      arrays[key] = packed;
    }
    return {
      index,
      count,
      counts: Uint32Array.of(boundedCellCount, samplerPeriodicCellCount, sheetPeriodicCellCount),
      arrays,
    };
  };

  const adoptRows = (parts: readonly SheetRows[]): void => {
    for (const part of parts) {
      boundedCellCount += part.counts[0];
      samplerPeriodicCellCount += part.counts[1];
      sheetPeriodicCellCount += part.counts[2];
      for (const [key, [array, stride]] of Object.entries(coarseArrays())) {
        const line = sampleWidth * stride;
        const packed = part.arrays[key];
        for (let row = 0; row * line < packed.length; row += 1) {
          array.set(packed.subarray(row * line, (row + 1) * line), (part.index + row * part.count) * line);
        }
      }
    }
    cell = cellCount;
  };

  const packSites = (sites: readonly SheetSite[]): SheetSites => {
    const packed: SheetSites = {
      xy: new Float64Array(sites.length * 2),
      interiors: new Float64Array(sites.length),
      samples: new Float32Array(sites.length * sampleCount),
      sampleCentres: new Float32Array(sites.length * sampleCount),
    };
    sites.forEach(({ x, y, sample }, index) => {
      const offset = Math.max(0, Math.floor(sample.sampleOffset ?? 0));
      packed.xy[index * 2] = x;
      packed.xy[index * 2 + 1] = y;
      packed.interiors[index] = sample.interior;
      packed.samples.set((sample.samples as Float32Array).subarray(offset, offset + sampleCount), index * sampleCount);
      packed.sampleCentres.set(
        (sample.sampleCentres as Float32Array).subarray(offset, offset + sampleCount),
        index * sampleCount,
      );
    });
    return packed;
  };

  const computeSheets = (): SheetStage => {
    const meshStart = performance.now();
    const cellScale =
      ((RE_MAX - RE_MIN) / sampleWidth + (IM_MAX - IM_MIN) / sampleHeight) / 2;
    const distances = boundaryDistanceField(
      trueState?.escaped ?? escaped,
      sampleWidth,
      sampleHeight,
    );
    for (let index = 0; index < cellCount; index += 1) {
      boundaries[index] = Math.min(1, distances[index] * cellScale);
    }

    let meshFailed = false;
    let mesh: OrbitSurfaceMesh | null = null;
    try {
      const surfaceCells: OrbitSurfaceCells = {
        width: sampleWidth,
        height: sampleHeight,
        sampleCount,
        samples,
        sampleCentres,
        periods,
        // The sheet shader reads sorted per-sample centres; interiors
        // remains the column-mean fallback for legacy surface callers.
        interiors: centres,
        boundaries,
        dissolves,
        escaped,
      };
      const surfaceOptions: OrbitSurfaceBuildOptions = {
        sampler: sampleEdgePoint,
        refinedCells,
        // The dilated cells carry no chaos to trim against: the outline
        // is cut per fragment from the edge field.
        skipChaosTrim: true,
        // Sample k is one branch of the cycle across a whole component
        // (prepareEdgeDilation), so the branches are meshed in the
        // cycle's own phase order, not by height.
        keepSampleOrder: true,
        seam: locateSeam,
        joinable: (a, b, c) => {
          const ia = componentId[a];
          const ib = componentId[b];
          const ic = componentId[c];
          return (ia === 0 || ib === 0 || ia === ib) &&
            (ia === 0 || ic === 0 || ia === ic) &&
            (ib === 0 || ic === 0 || ib === ic);
        },
      };
      // Every seam is located before any is moved, so the tip snaps see
      // each contact root's seams on both sides.
      locateOrbitSurfaceSeams(surfaceCells, ORBIT_SURFACE_MAX_HEIGHT_JUMP, surfaceOptions);
      pickOrbitTipSnaps([...seamCache.values()].filter((seam) => seam !== null));
      mesh = buildOrbitSurface(surfaceCells, ORBIT_SURFACE_MAX_HEIGHT_JUMP, surfaceOptions);
    } catch {
      meshFailed = true;
    }
    // The period of the sheet the mesh draws over each cell, dilation
    // included, kept for the cull before the sampled truth comes back.
    let meshPeriods: Int16Array | null = null;
    if (trueState) {
      meshPeriods = periods.slice();
      periods.set(trueState.periods);
      escaped.set(trueState.escaped);
      samples.set(trueState.samples);
      sampleCentres.set(trueState.sampleCentres);
      centres.set(trueState.centres);
    }
    // The bulb sheets are built only for live GPU sampling with the raised
    // tier; every other build keeps the shared mesh alone.
    const parentMesh = mesh;
    let bulbOutlines: SheetBulbOutline[] | null = null;
    if (parentMesh && edgeField && job.bulbSheets) {
      const bulbSheets = appendOrbitBulbSheets(parentMesh, {
        width: sampleWidth,
        height: sampleHeight,
        reMin: RE_MIN,
        reMax: RE_MAX,
        imMin: IM_MIN,
        imMax: IM_MAX,
      });
      mesh = bulbSheets.mesh;
      bulbOutlines = bulbSheets.acceptedOutlines;
    }
    return {
      width: sampleWidth,
      height: sampleHeight,
      fields: {
        samples,
        sampleCentres,
        periods,
        classifiedPeriods,
        centres,
        boundaries,
        dissolves,
        escaped,
        periodicDistances,
        edgeField,
      },
      mesh,
      parentVertices: parentMesh ? parentMesh.periods.length : 0,
      parentIndices: parentMesh ? parentMesh.indices.length : 0,
      bulbOutlines,
      meshPeriods,
      meshFailed,
      bandBaseCells: Int32Array.from(bandBaseCells),
      chaoticBaseCells: Int32Array.from(chaoticBaseCells),
      curveBounds: boundaryCurveBounds,
      boundedCells: boundedCellCount,
      samplerPeriodicCells: samplerPeriodicCellCount,
      sheetPeriodicCells: sheetPeriodicCellCount,
      refinedCells: refinedCells.length,
      refinedQuads: refinedCellIndices.size,
      tracedComponents: tracedComponents.length,
      fallbackComponents: fallbackComponents.length,
      meshMs: performance.now() - meshStart,
    };
  };

  type Phase =
    | "coarse"
    | "cloud-curve-trace"
    | "dissolve"
    | "refinement-scan"
    | "band-scan"
    | "cloud-scan"
    | "done";
  let phase: Phase = "coarse";
  let stage: SheetStage | null = null;
  let scans: SheetScans | null = null;
  if (resume) {
    ({ samples, sampleCentres, periods, centres, boundaries, dissolves, escaped } = resume.fields);
    for (const index of resume.bandBaseCells) bandBaseCells.push(index);
    for (const index of resume.chaoticBaseCells) chaoticBaseCells.push(index);
    stage = resume;
    phase = "band-scan";
  }

  /** True once the sheets, or with `toScans` the sites as well, are done. */
  const work = (budgetMs: number, toScans: boolean): boolean => {
    const timed = Number.isFinite(budgetMs);
    const stopAt = timed ? performance.now() + budgetMs : 0;
    while (true) {
      if (phase === "coarse") {
        if (cell >= cellCount) {
          componentRegions = prepareAnalyticCatalogue();
          phase = "cloud-curve-trace";
          continue;
        }
        sampleCoarseCell();
      } else if (phase === "cloud-curve-trace") {
        if (curveTraceRegion >= componentRegions.length) {
          prepareAnalyticCurves();
          prepareDissolveDistanceFields();
          phase = "dissolve";
          continue;
        }
        const traced = traceOrbitSurfaceComponentCatalogue(
          [componentRegions[curveTraceRegion]],
          ORBIT_SURFACE_ANALYTIC_CHORD_ERROR_C,
          128,
        );
        tracedComponents.push(...traced.traced);
        fallbackComponents.push(...traced.fallback);
        curveTraceRegion += 1;
      } else if (phase === "dissolve") {
        if (dissolveCell >= cellCount) {
          prepareEdgeDilation();
          phase = "refinement-scan";
          continue;
        }
        prepareDissolveCell(dissolveCell);
        dissolveCell += 1;
      } else if (phase === "refinement-scan") {
        if (refinementScan >= coarseQuadCount) {
          admitHeightRefinement();
          stage = computeSheets();
          phase = "band-scan";
          if (!toScans) return true;
          continue;
        }
        const x = refinementScan % (sampleWidth - 1);
        const y = (refinementScan - x) / (sampleWidth - 1);
        const topLeft = y * sampleWidth + x;
        if (
          coarsePeriod(topLeft) > 0 &&
          coarsePeriod(topLeft + 1) > 0 &&
          coarsePeriod(topLeft + sampleWidth) > 0 &&
          coarsePeriod(topLeft + sampleWidth + 1) > 0
        ) {
          considerHeightRefinement(x, y);
        }
        refinementScan += 1;
      } else if (phase === "band-scan") {
        if (!toScans) return true;
        const candidatesPerCell = ORBIT_SURFACE_BAND_CANDIDATE_SUBDIVISION ** 2;
        if (bandScan >= bandBaseCells.length * candidatesPerCell) {
          phase = "cloud-scan";
          continue;
        }
        const sourceCell = bandBaseCells[Math.floor(bandScan / candidatesPerCell)];
        const subCell = bandScan % candidatesPerCell;
        if (bandAcceptedCounts[sourceCell] < ORBIT_SURFACE_BAND_SAMPLES_PER_CELL) {
          const sourceX = sourceCell % sampleWidth;
          const sourceY = (sourceCell - sourceX) / sampleWidth;
          const subX = subCell % ORBIT_SURFACE_BAND_CANDIDATE_SUBDIVISION;
          const subY = (subCell - subX) / ORBIT_SURFACE_BAND_CANDIDATE_SUBDIVISION;
          const x = sourceX
            + (
              (subX + 0.5) / ORBIT_SURFACE_BAND_CANDIDATE_SUBDIVISION - 0.5
            ) * ORBIT_SURFACE_BAND_SAMPLE_SPAN_CELLS;
          const y = sourceY
            + (
              (subY + 0.5) / ORBIT_SURFACE_BAND_CANDIDATE_SUBDIVISION - 0.5
            ) * ORBIT_SURFACE_BAND_SAMPLE_SPAN_CELLS;
          if (
            (x !== sourceX || y !== sourceY) &&
            x >= 0 && x <= sampleWidth - 1 &&
            y >= 0 && y <= sampleHeight - 1
          ) {
            const key = surfacePointId(x, y);
            if (!pointSampleKeys.has(key)) {
              const sample = sampleScanPoint(x, y);
              if (sample.period === 0 && !sample.escaped) {
                pointSampleKeys.add(key);
                bandSamples.push({ x, y, sample });
                bandAcceptedCounts[sourceCell] += 1;
              }
            }
          }
        }
        bandScan += 1;
      } else if (phase === "cloud-scan") {
        if (cloudScan >= chaoticBaseCells.length * HYBRID_CLOUD_REFINEMENT_OFFSETS.length) {
          scans = { band: packSites(bandSamples), cloud: packSites(cloudSamples) };
          phase = "done";
          continue;
        }
        const sourceCell = chaoticBaseCells[
          Math.floor(cloudScan / HYBRID_CLOUD_REFINEMENT_OFFSETS.length)
        ];
        const offset = HYBRID_CLOUD_REFINEMENT_OFFSETS[
          cloudScan % HYBRID_CLOUD_REFINEMENT_OFFSETS.length
        ];
        const sourceX = sourceCell % sampleWidth;
        const sourceY = (sourceCell - sourceX) / sampleWidth;
        const x = sourceX + offset.x;
        const y = sourceY + offset.y;
        if (x >= 0 && x <= sampleWidth - 1 && y >= 0 && y <= sampleHeight - 1) {
          const key = surfacePointId(x, y);
          if (!pointSampleKeys.has(key)) {
            const sample = sampleScanPoint(x, y);
            if (sample.period === 0 && !sample.escaped) {
              pointSampleKeys.add(key);
              cloudSamples.push({ x, y, sample });
            }
          }
        }
        cloudScan += 1;
      } else {
        return true;
      }

      if (timed && performance.now() >= stopAt) return false;
    }
  };

  return {
    sampleRows,
    packRows,
    adoptRows,
    runSheets: (budgetMs) => (stage ?? (work(budgetMs, false) ? stage : null)),
    runScans: (budgetMs) => (scans ?? (work(budgetMs, true) ? scans : null)),
  };
}

/** The shared mesh alone: the front of the drawn mesh, before any bulb sheets. */
export function sheetParentMesh(stage: SheetStage): OrbitSurfaceMesh | null {
  const { mesh, parentVertices, parentIndices } = stage;
  if (!mesh || !stage.bulbOutlines) return mesh;
  return {
    positions: mesh.positions.subarray(0, parentVertices * 3),
    normals: mesh.normals.subarray(0, parentVertices * 3),
    periods: mesh.periods.subarray(0, parentVertices),
    interiors: mesh.interiors.subarray(0, parentVertices),
    boundaries: mesh.boundaries.subarray(0, parentVertices),
    ranks: mesh.ranks.subarray(0, parentVertices),
    edgeFades: mesh.edgeFades.subarray(0, parentVertices),
    dissolves: mesh.dissolves.subarray(0, parentVertices),
    indices: mesh.indices.subarray(0, parentIndices),
  };
}

/** The membership test of the stage's bulb sheets; null when it has none. */
export function sheetBulbOutlines(stage: SheetStage): OrbitBulbOutlines | null {
  return stage.bulbOutlines ? outlinesOf(stage.bulbOutlines) : null;
}

/** The sites of a scan as the point pass reads them, each a view of the packed windows. */
export function unpackSheetSites(sites: SheetSites, sampleCount: number): SheetSite[] {
  return Array.from(sites.interiors, (interior, index) => ({
    x: sites.xy[index * 2],
    y: sites.xy[index * 2 + 1],
    sample: {
      samples: sites.samples,
      sampleCentres: sites.sampleCentres,
      sampleOffset: index * sampleCount,
      period: 0,
      interior,
      boundary: 0,
      dissolve: 1,
      escaped: false,
    },
  }));
}

const buffersOf = (arrays: Iterable<ArrayBufferView | null>): ArrayBuffer[] => {
  const buffers = new Set<ArrayBuffer>();
  for (const array of arrays) if (array) buffers.add(array.buffer as ArrayBuffer);
  return [...buffers];
};

/**
 * A stage to post to another thread, with the buffers to hand over. The
 * arrays the scans still read are sent as copies, so the build can go on.
 */
export function sheetStageMessage(stage: SheetStage): { stage: SheetStage; transfer: ArrayBuffer[] } {
  const { samples, sampleCentres, periods, centres, boundaries, dissolves, escaped } = stage.fields;
  const fields: SheetFields = {
    ...stage.fields,
    samples: samples.slice(),
    sampleCentres: sampleCentres.slice(),
    periods: periods.slice(),
    centres: centres.slice(),
    boundaries: boundaries.slice(),
    dissolves: dissolves.slice(),
    escaped: escaped.slice(),
  };
  return {
    stage: { ...stage, fields },
    transfer: buffersOf([
      ...Object.values(fields),
      ...Object.values(stage.mesh ?? {}),
      stage.meshPeriods,
      stage.bandBaseCells,
      stage.chaoticBaseCells,
    ]),
  };
}

export const sheetRowsTransfer = (rows: SheetRows): ArrayBuffer[] =>
  buffersOf([rows.counts, ...Object.values(rows.arrays)]);

export const sheetScansTransfer = (scans: SheetScans): ArrayBuffer[] =>
  buffersOf([...Object.values(scans.band), ...Object.values(scans.cloud)]);

/** What the point pass asks of the cells once the sheets are built. */
export function sheetReader(stage: SheetStage): {
  coarsePeriod(index: number): number;
  periodicDistanceAtGrid(x: number, y: number): number;
} {
  const { width: sampleWidth, height: sampleHeight, curveBounds: boundaryCurveBounds } = stage;
  const { periods, escaped, periodicDistances } = stage.fields;
  const interpolateGrid = (values: Float32Array, x: number, y: number): number =>
    interpolateCells(values, sampleWidth, sampleHeight, x, y);

  const coarsePeriod = (index: number): number =>
    escaped[index] === 0 && periods[index] > 0 ? periods[index] : 0;

  const nearestBoundaryAt = (
    x: number,
    y: number,
    period?: number,
    maximumDistance = Number.POSITIVE_INFINITY,
  ): OrbitSurfaceCurveProximity | null => {
    let nearest: OrbitSurfaceCurveProximity | null = null;
    let limit = maximumDistance;
    for (const entry of boundaryCurveBounds) {
      if (period !== undefined && entry.curve.period !== period) continue;
      const dx = x < entry.minX
        ? entry.minX - x
        : x > entry.maxX ? x - entry.maxX : 0;
      const dy = y < entry.minY
        ? entry.minY - y
        : y > entry.maxY ? y - entry.maxY : 0;
      if (Math.hypot(dx, dy) > limit) continue;
      const candidate = nearestOrbitBoundaryOnCurve(entry.curve, x, y);
      if (candidate.distance <= limit) {
        nearest = candidate;
        limit = candidate.distance;
      }
    }
    return nearest;
  };

  const nearestOrbitBoundaryOnCurve = (
    curve: OrbitSurfaceBoundaryPolyline,
    x: number,
    y: number,
  ): OrbitSurfaceCurveProximity => {
    let distance = Number.POSITIVE_INFINITY;
    for (let index = 1; index < curve.points.length; index += 1) {
      const first = curve.points[index - 1];
      const second = curve.points[index];
      const dx = second.x - first.x;
      const dy = second.y - first.y;
      const lengthSquared = dx * dx + dy * dy;
      const amount = lengthSquared <= Number.EPSILON
        ? 0
        : Math.max(0, Math.min(1,
            ((x - first.x) * dx + (y - first.y) * dy) / lengthSquared));
      distance = Math.min(distance, Math.hypot(
        x - (first.x + amount * dx),
        y - (first.y + amount * dy),
      ));
    }
    return {
      componentId: curve.componentId,
      period: curve.period,
      distance,
      inside: orbitSurfaceCurveContains(curve, x, y),
    };
  };

  const periodicDistanceAtGrid = (x: number, y: number): number => {
    const sampled = interpolateGrid(periodicDistances, x, y);
    const curve = nearestBoundaryAt(
      x,
      y,
      undefined,
      ORBIT_SURFACE_ANALYTIC_TRIM_INFLUENCE_CELLS,
    );
    if (
      curve &&
      Math.abs(curve.distance - sampled) <=
        ORBIT_SURFACE_ANALYTIC_AGREEMENT_CELLS
    ) {
      return curve.distance;
    }
    return sampled;
  };

  return { coarsePeriod, periodicDistanceAtGrid };
}

