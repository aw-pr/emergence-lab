/**
 * Independent sheets for the small bulbs the shared hybrid mesh leaves dotted.
 *
 * The shared mesh draws sheets up to its period ceiling; a bulb above it is
 * drawn by points, and eight successive heights of a cycle longer than eight
 * leave it a hollow ring. Each bulb listed in orbitBulbs.json is meshed on
 * its own here: a fan of spokes from the bulb's centre (multiplier 0) out to
 * its boundary (multiplier on the unit circle), each vertex a corrected cycle
 * point, one sheet per cycle branch. The spoke at angle 0 ends on the root
 * where the bulb meets its parent, solved on the parent's own cycle.
 *
 * A bulb is accepted whole or not at all: a failed solve, a folded face, a
 * branch that jumps between neighbouring vertices or a mesh past the triangle
 * ceiling rejects it, and a rejected bulb neither adds triangles nor hides
 * points. Pure: no DOM, no WebGL.
 */
import {
  correctOrbitSurfaceBoundaryPoint,
  type OrbitSurfaceComplex,
} from "./orbitSurfaceCurves.ts";
import { cycleHierarchy } from "./orbitHierarchy.ts";
import {
  ORBIT_SURFACE_TRIANGLE_LIMIT,
  surfaceNormals,
  type OrbitSurfaceMesh,
} from "./orbitSurface.ts";
import measuredBulbs from "./orbitBulbs.json" with { type: "json" };

export interface OrbitBulbSeed {
  /** The bulb's centre: the c whose cycle is superattracting. */
  re: number;
  im: number;
  period: number;
}

export const ORBIT_BULB_SEEDS: readonly OrbitBulbSeed[] = measuredBulbs;

/** Spokes around each bulb. */
export const ORBIT_BULB_SPOKES = 36;
/** Multiplier radii along a spoke, centre excluded, boundary last. */
const SPOKE_RADII = [0.2, 0.4, 0.6, 0.76, 0.87, 0.94, 0.98, 0.995, 0.9995, 1];
/** Spokes crowd towards angle 0, where the bulb narrows into its root. */
const ROOT_CROWDING = 0.91;
const SPOKE_TOLERANCE = 1e-10;
const SPOKE_CORRECTOR_ITERATIONS = 48;
const ROOT_TOLERANCE = 1e-11;
const ROOT_CORRECTOR_ITERATIONS = 36;
/** How far a parent cycle's multiplier may sit from its root before solving. */
const ROOT_MULTIPLIER_SLACK = 0.18;
/** A root further than this share of the centre-to-root distance is someone else's. */
const ROOT_MATCH_SHARE = 0.005;
/** Largest height step a cycle branch may take between joined vertices. */
export const ORBIT_BULB_MAX_HEIGHT_JUMP = 0.32;
/** Half width of the box a bulb's outline is tested within. */
const OUTLINE_REACH = 0.03;

interface BulbVertex {
  c: OrbitSurfaceComplex;
  cycle: OrbitSurfaceComplex;
  heights: number[];
  centres: Float64Array;
}

export interface OrbitBulbSheet {
  seed: OrbitBulbSeed;
  /** Centre first, then each spoke from the inside out. */
  vertices: BulbVertex[];
  /** Triangles of one branch, as vertex indices, counter-clockwise in c. */
  indices: number[];
  /** The boundary end of every spoke, in angle order. */
  outline: OrbitSurfaceComplex[];
  /** Faces whose winding in c is not counter-clockwise. */
  foldedFaces: number;
  /** Largest branch height step along a face edge. */
  maxHeightJump: number;
}

export type OrbitBulbRejection =
  | "unsolved"
  | "folded"
  | "height-jump"
  | "triangle-ceiling";

export interface OrbitBulbOutlines {
  /** Whether c lies inside an accepted outline of a sheet of this period. */
  contains(re: number, im: number, period: number): boolean;
}

export interface OrbitBulbMeshResult {
  /** The parent mesh with every accepted bulb appended. */
  mesh: OrbitSurfaceMesh;
  outlines: OrbitBulbOutlines;
  accepted: OrbitBulbSeed[];
  /** Each accepted outline, in the form outlinesOf takes. */
  acceptedOutlines: Pick<OrbitBulbSheet, "seed" | "outline">[];
  rejected: Array<{ seed: OrbitBulbSeed; reason: OrbitBulbRejection }>;
  /** Triangles the accepted bulbs added. */
  triangles: number;
}

/** Where the mesh's grid coordinates sit on the c-plane. */
export interface OrbitBulbGrid {
  width: number;
  height: number;
  reMin: number;
  reMax: number;
  imMin: number;
  imMax: number;
}

function cycleHeights(point: { c: OrbitSurfaceComplex; cycle: OrbitSurfaceComplex }, period: number): number[] {
  let x = point.cycle.re;
  let y = point.cycle.im;
  const heights: number[] = [];
  for (let k = 0; k < period; k += 1) {
    heights.push(x);
    [x, y] = [x * x - y * y + point.c.re, 2 * x * y + point.c.im];
  }
  return heights;
}

/**
 * The root where the bulb meets its parent: from the cycle just inside the
 * boundary, average each group of points that merge into a parent cycle of
 * period p dividing q, read the parent multiplier's rotation number and
 * correct the parent cycle onto the matching root of unity.
 */
function parentRoot(
  near: { c: OrbitSurfaceComplex; cycle: OrbitSurfaceComplex },
  period: number,
  seed: OrbitBulbSeed,
): { c: OrbitSurfaceComplex; cycle: OrbitSurfaceComplex } {
  const cycle: OrbitSurfaceComplex[] = [];
  let x = near.cycle.re;
  let y = near.cycle.im;
  for (let k = 0; k < period; k += 1) {
    cycle.push({ re: x, im: y });
    [x, y] = [x * x - y * y + near.c.re, 2 * x * y + near.c.im];
  }
  const distance = Math.hypot(seed.re - near.c.re, seed.im - near.c.im);
  for (let parentPeriod = 1; parentPeriod < period; parentPeriod += 1) {
    if (period % parentPeriod !== 0) continue;
    const multiplicity = period / parentPeriod;
    const guess = { re: 0, im: 0 };
    for (let k = 0; k < period; k += parentPeriod) {
      guess.re += cycle[k].re / multiplicity;
      guess.im += cycle[k].im / multiplicity;
    }
    let a = 1;
    let b = 0;
    x = guess.re;
    y = guess.im;
    for (let k = 0; k < parentPeriod; k += 1) {
      [a, b] = [2 * (a * x - b * y), 2 * (b * x + a * y)];
      [x, y] = [x * x - y * y + near.c.re, 2 * x * y + near.c.im];
    }
    const turns = Math.round(Math.atan2(b, a) * multiplicity / (2 * Math.PI));
    if (!turns) continue;
    const angle = 2 * Math.PI * turns / multiplicity;
    if (Math.hypot(a - Math.cos(angle), b - Math.sin(angle)) > ROOT_MULTIPLIER_SLACK) continue;
    let root;
    try {
      root = correctOrbitSurfaceBoundaryPoint(
        parentPeriod,
        angle,
        guess,
        near.c,
        ROOT_TOLERANCE,
        ROOT_CORRECTOR_ITERATIONS,
        1,
      );
    } catch {
      continue;
    }
    const error = Math.hypot(root.c.re - near.c.re, root.c.im - near.c.im);
    if (error > distance * ROOT_MATCH_SHARE) continue;
    return root;
  }
  throw new Error(`no parent root for the period ${period} bulb at ${seed.re}, ${seed.im}`);
}

function finiteVertex(vertex: BulbVertex): boolean {
  if (!Number.isFinite(vertex.c.re) || !Number.isFinite(vertex.c.im)) return false;
  for (const height of vertex.heights) if (!Number.isFinite(height)) return false;
  for (const centre of vertex.centres) if (!Number.isFinite(centre)) return false;
  return true;
}

/**
 * One bulb's fan of spokes and its single-branch triangles. Throws when a
 * corrector or the root solve fails.
 */
export function buildOrbitBulbSheet(
  seed: OrbitBulbSeed,
  spokes = ORBIT_BULB_SPOKES,
): OrbitBulbSheet {
  const period = seed.period;
  if (!Number.isInteger(period) || period < 2) {
    throw new RangeError("a bulb needs an integer period of at least 2");
  }
  const centre = { c: { re: seed.re, im: seed.im }, cycle: { re: 0, im: 0 } };
  const solved: Array<{ c: OrbitSurfaceComplex; cycle: OrbitSurfaceComplex }> = [centre];
  const outline: OrbitSurfaceComplex[] = [];
  const last = SPOKE_RADII.length - 1;
  for (let spoke = 0; spoke < spokes; spoke += 1) {
    let angle = (spoke <= spokes / 2 ? spoke : spoke - spokes) * 2 * Math.PI / spokes;
    angle -= ROOT_CROWDING * Math.sin(angle);
    let point = centre;
    for (let step = 0; step <= last; step += 1) {
      point = spoke === 0 && step === last
        ? parentRoot(point, period, seed)
        : correctOrbitSurfaceBoundaryPoint(
            period,
            angle,
            point.cycle,
            point.c,
            SPOKE_TOLERANCE,
            SPOKE_CORRECTOR_ITERATIONS,
            SPOKE_RADII[step],
          );
      if (!Number.isFinite(point.c.re)) throw new Error("bulb spoke left the plane");
      solved.push(point);
    }
    outline.push(point.c);
  }

  const vertices: BulbVertex[] = solved.map((point) => {
    const heights = cycleHeights(point, period);
    return {
      c: point.c,
      cycle: point.cycle,
      heights,
      centres: cycleHierarchy(heights, period).centres,
    };
  });

  const indices: number[] = [];
  let foldedFaces = 0;
  const face = (a: number, b: number, c: number): void => {
    const p = vertices[a].c;
    const q = vertices[b].c;
    const r = vertices[c].c;
    if ((q.re - p.re) * (r.im - p.im) - (r.re - p.re) * (q.im - p.im) <= 0) foldedFaces += 1;
    indices.push(a, b, c);
  };
  const ring = SPOKE_RADII.length;
  for (let spoke = 0; spoke < spokes; spoke += 1) {
    const a = 1 + spoke * ring;
    const b = 1 + ((spoke + 1) % spokes) * ring;
    face(0, a, b);
    for (let step = 1; step < ring; step += 1) {
      face(a + step - 1, a + step, b + step);
      face(a + step - 1, b + step, b + step - 1);
    }
  }

  let maxHeightJump = 0;
  for (let index = 0; index < indices.length; index += 1) {
    const next = index % 3 === 2 ? index - 2 : index + 1;
    const from = vertices[indices[index]].heights;
    const to = vertices[indices[next]].heights;
    for (let k = 0; k < period; k += 1) {
      maxHeightJump = Math.max(maxHeightJump, Math.abs(from[k] - to[k]));
    }
  }
  if (!vertices.every(finiteVertex)) maxHeightJump = Number.POSITIVE_INFINITY;
  return { seed, vertices, indices, outline, foldedFaces, maxHeightJump };
}

function joined<T extends Float32Array | Uint32Array>(
  head: T,
  tail: ArrayLike<number>,
  make: (length: number) => T,
): T {
  const out = make(head.length + tail.length);
  out.set(head);
  out.set(tail, head.length);
  return out;
}

/**
 * Even-odd test against each accepted outline of the period, after a cheap
 * box test around the bulb's centre.
 */
export function outlinesOf(sheets: readonly Pick<OrbitBulbSheet, "seed" | "outline">[]): OrbitBulbOutlines {
  const byPeriod = new Map<number, Pick<OrbitBulbSheet, "seed" | "outline">[]>();
  for (const sheet of sheets) {
    const list = byPeriod.get(sheet.seed.period) ?? [];
    list.push(sheet);
    byPeriod.set(sheet.seed.period, list);
  }
  return {
    contains(re: number, im: number, period: number): boolean {
      const candidates = byPeriod.get(period);
      if (!candidates) return false;
      for (const sheet of candidates) {
        if (
          Math.abs(re - sheet.seed.re) > OUTLINE_REACH ||
          Math.abs(im - sheet.seed.im) > OUTLINE_REACH
        ) continue;
        let inside = false;
        const outline = sheet.outline;
        for (let i = 0, j = outline.length - 1; i < outline.length; j = i, i += 1) {
          const a = outline[i];
          const b = outline[j];
          if (
            (a.im > im) !== (b.im > im) &&
            re < (b.re - a.re) * (im - a.im) / (b.im - a.im) + a.re
          ) inside = !inside;
        }
        if (inside) return true;
      }
      return false;
    },
  };
}

/**
 * Append one validated sheet per bulb to the parent mesh. Every cycle branch
 * k of a bulb is its own sheet over the same triangles, revealed at rank
 * floor(k * 8 / period) like the cloud's packed rows. Parent triangles are
 * kept as they are, and the whole mesh stays within the triangle ceiling.
 */
export function appendOrbitBulbSheets(
  parent: OrbitSurfaceMesh,
  grid: OrbitBulbGrid,
  seeds: readonly OrbitBulbSeed[] = ORBIT_BULB_SEEDS,
): OrbitBulbMeshResult {
  const positions: number[] = [];
  const indices: number[] = [];
  const interiors: number[] = [];
  const ranks: number[] = [];
  const periods: number[] = [];
  const accepted: OrbitBulbSheet[] = [];
  const rejected: OrbitBulbMeshResult["rejected"] = [];
  const parentTriangles = parent.indices.length / 3;
  let triangles = 0;
  for (const seed of seeds) {
    let sheet: OrbitBulbSheet;
    try {
      sheet = buildOrbitBulbSheet(seed);
    } catch {
      rejected.push({ seed, reason: "unsolved" });
      continue;
    }
    const period = seed.period;
    const added = period * sheet.indices.length / 3;
    const reason: OrbitBulbRejection | null = sheet.foldedFaces > 0
      ? "folded"
      : !(sheet.maxHeightJump <= ORBIT_BULB_MAX_HEIGHT_JUMP)
        ? "height-jump"
        : parentTriangles + triangles + added > ORBIT_SURFACE_TRIANGLE_LIMIT
          ? "triangle-ceiling"
          : null;
    if (reason) {
      rejected.push({ seed, reason });
      continue;
    }
    const first = periods.length;
    for (const vertex of sheet.vertices) {
      const x = (vertex.c.re - grid.reMin) / (grid.reMax - grid.reMin) * grid.width - 0.5;
      const y = (vertex.c.im - grid.imMin) / (grid.imMax - grid.imMin) * grid.height - 0.5;
      for (let k = 0; k < period; k += 1) {
        positions.push(x, y, vertex.heights[k]);
        interiors.push(vertex.centres[k]);
        periods.push(period);
        ranks.push(Math.floor(k * 8 / period));
      }
    }
    for (let k = 0; k < period; k += 1) {
      for (const vertex of sheet.indices) indices.push(first + vertex * period + k);
    }
    accepted.push(sheet);
    triangles += added;
  }

  const normals = surfaceNormals(positions, indices, true);
  const offset = parent.periods.length;
  for (let index = 0; index < indices.length; index += 1) indices[index] += offset;
  const vertexCount = periods.length;
  const floats = (length: number): Float32Array => new Float32Array(length);
  const mesh: OrbitSurfaceMesh = {
    positions: joined(parent.positions, positions, floats),
    normals: joined(parent.normals, normals, floats),
    periods: joined(parent.periods, periods, floats),
    interiors: joined(parent.interiors, interiors, floats),
    boundaries: joined(parent.boundaries, new Float32Array(vertexCount), floats),
    ranks: joined(parent.ranks, ranks, floats),
    edgeFades: joined(parent.edgeFades, new Float32Array(vertexCount).fill(1), floats),
    dissolves: joined(parent.dissolves, new Float32Array(vertexCount).fill(1), floats),
    indices: joined(parent.indices, indices, (length) => new Uint32Array(length)),
  };
  return {
    mesh,
    outlines: outlinesOf(accepted),
    accepted: accepted.map((sheet) => sheet.seed),
    acceptedOutlines: accepted.map(({ seed, outline }) => ({ seed, outline })),
    rejected,
    triangles,
  };
}
