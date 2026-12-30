import { test, expect, type Browser, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

// Card 219's cases 1, 4, 5, 7 and 8, carried forward by card 235 with the counts, picture
// readings and frame hashes of the picture as card 235 found it. Every other limit is
// card 219's, and the reasons for them are in its test.
const run = process.env.ROOTS_235 === "1" ? test : test.skip;

const SLUG = "logistic-mandelbrot";
const DESKTOP: BrowserContextOptions = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const TABLET: BrowserContextOptions = { viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
type Tier = "desktop" | "tablet";
const TIERS: [Tier, BrowserContextOptions][] = [["desktop", DESKTOP], ["tablet", TABLET]];
const GRID: Record<Tier, number> = { desktop: 768, tablet: 512 };

// ---------------------------------------------------------------- mesh truth
// `parent` is the shared mesh, which the seams, roots, normals and topology are judged
// on; `whole` adds the bulb sheets the canvas also draws and counts.
type Mesh = { width: number; height: number; positions: Float32Array; periods: Float32Array; ranks: Float32Array; indices: Uint32Array; normals: Float32Array };
type SheetMeshes = { messages: number; parent: Mesh; whole: Mesh };

// Grid coordinates of the sheet: x maps Re c over [-2, 1], y maps Im c over
// [-1, 1] with the middle row on the real axis and the rows either side
// interpolating to it (the sheet's own row mapping, card 216).
const lin = (min: number, max: number, v: number, n: number) => min + ((v + 0.5) / n) * (max - min);
function cOfGrid(n: number, x: number, y: number): [number, number] {
  const mid = Math.floor(n / 2), o = y - mid;
  const im = o === 0 ? 0 : Math.abs(o) >= 1 ? lin(-1, 1, y, n) : Math.abs(o) * lin(-1, 1, mid + Math.sign(o), n);
  return [lin(-2, 1, x, n), im];
}
function gridOfC(n: number, re: number, im: number): [number, number] {
  const mid = Math.floor(n / 2);
  const linear = ((im + 1) / 2) * n - 0.5;
  const edge = lin(-1, 1, mid + 1, n);
  const y = im === 0 ? mid : Math.abs(linear - mid) >= 1 ? linear : mid + Math.sign(im) * Math.min(1, Math.abs(im) / edge);
  return [((re + 2) / 3) * n - 0.5, y];
}

// The test's own solver. periodicPoint: Newton on f^p(z) = z for
// f(z) = z^2 + c, returning z and the multiplier (f^p)'(z).
type Cycle = { re: number[]; minGap: number; multiplier: number };
function periodicPoint(p: number, zr: number, zi: number, cr: number, ci: number) {
  for (let it = 0; it < 100; it += 1) {
    let vr = zr, vi = zi, dr = 1, di = 0;
    for (let s = 0; s < p; s += 1) {
      const ndr = 2 * (vr * dr - vi * di), ndi = 2 * (vr * di + vi * dr);
      const nvr = vr * vr - vi * vi + cr;
      vi = 2 * vr * vi + ci; vr = nvr; dr = ndr; di = ndi;
    }
    const fr = vr - zr, fi = vi - zi;
    if (Math.hypot(fr, fi) < 1e-12) return { re: zr, im: zi, mr: dr, mi: di };
    const er = dr - 1, ei = di, den = er * er + ei * ei;
    if (den < 1e-30) return null;
    zr -= (fr * er + fi * ei) / den; zi -= (fi * er - fr * ei) / den;
    if (!Number.isFinite(zr + zi) || Math.hypot(zr, zi) > 10) return null;
  }
  return null;
}
function orbitOf(p: number, zr: number, zi: number, cr: number, ci: number) {
  const points: [number, number][] = [];
  for (let s = 0; s < p; s += 1) { points.push([zr, zi]); const n = zr * zr - zi * zi + cr; zi = 2 * zr * zi + ci; zr = n; }
  return points;
}
// Every cycle of exact period p at c, from a grid of seeds. A cycle of a
// divisor period traversed p / d times also solves f^p(z) = z; it is
// rejected because its points are not pairwise distinct.
function exactCycles(p: number, cr: number, ci: number): Cycle[] {
  const found: Cycle[] = [];
  for (let a = -2; a <= 2.001; a += 0.125) for (let b = -2; b <= 2.001; b += 0.125) {
    const z = periodicPoint(p, a, b, cr, ci);
    if (!z) continue;
    const points = orbitOf(p, z.re, z.im, cr, ci);
    let minGap = Infinity;
    for (let i = 0; i < p; i += 1) for (let j = i + 1; j < p; j += 1) minGap = Math.min(minGap, Math.hypot(points[i][0] - points[j][0], points[i][1] - points[j][1]));
    if (p > 1 && minGap < CYCLE_DISTINCT) continue;
    const re = points.map((q) => q[0]).sort((u, v) => u - v);
    if (found.some((f) => f.re.every((v, i) => Math.abs(v - re[i]) < 1e-6))) continue;
    found.push({ re, minGap, multiplier: Math.hypot(z.mr, z.mi) });
  }
  return found;
}
const CYCLE_DISTINCT = 1e-4;
// Root of the bulb that leaves a period-p component at internal angle m / k:
// f^p(z) = z and (f^p)'(z) = e^(2 pi i m / k), Newton in (z, c).
type Complex = [number, number];
const cmul = (a: Complex, b: Complex): Complex => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cdiv = (a: Complex, b: Complex): Complex => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const csub = (a: Complex, b: Complex): Complex => [a[0] - b[0], a[1] - b[1]];
function bulbRoot(p: number, m: number, k: number, c0: Complex, z0: Complex) {
  const w: Complex = [Math.cos((2 * Math.PI * m) / k), Math.sin((2 * Math.PI * m) / k)];
  let z = z0, c = c0;
  for (let it = 0; it < 100; it += 1) {
    let v = z, D: Complex = [1, 0], Dc: Complex = [0, 0], Dzz: Complex = [0, 0], Dzc: Complex = [0, 0];
    for (let s = 0; s < p; s += 1) {
      const two: Complex = [2 * v[0], 2 * v[1]];
      const nDzz: Complex = [2 * (cmul(D, D)[0] + cmul(v, Dzz)[0]), 2 * (cmul(D, D)[1] + cmul(v, Dzz)[1])];
      const nDzc: Complex = [2 * (cmul(Dc, D)[0] + cmul(v, Dzc)[0]), 2 * (cmul(Dc, D)[1] + cmul(v, Dzc)[1])];
      const nD = cmul(two, D), nDc: Complex = [cmul(two, Dc)[0] + 1, cmul(two, Dc)[1]];
      v = [v[0] * v[0] - v[1] * v[1] + c[0], 2 * v[0] * v[1] + c[1]];
      D = nD; Dc = nDc; Dzz = nDzz; Dzc = nDzc;
    }
    const F1 = csub(v, z), F2 = csub(D, w);
    if (Math.hypot(...F1) + Math.hypot(...F2) < 1e-13) return { c, z };
    const a: Complex = [D[0] - 1, D[1]];
    const det = csub(cmul(a, Dzc), cmul(Dc, Dzz));
    z = csub(z, cdiv(csub(cmul(Dzc, F1), cmul(Dc, F2)), det));
    c = csub(c, cdiv(csub(cmul(a, F2), cmul(Dzz, F1)), det));
    if (!Number.isFinite(z[0] + z[1] + c[0] + c[1])) return null;
  }
  return null;
}
// Parent cycle at c: the period-p cycle whose multiplier modulus is nearest 1.
function parentCycle(p: number, cr: number, ci: number) {
  let best: { re: number; im: number; mr: number; mi: number } | null = null;
  for (let a = -2; a <= 2.001; a += 0.125) for (let b = -2; b <= 2.001; b += 0.125) {
    const z = periodicPoint(p, a, b, cr, ci);
    if (z && (!best || Math.abs(Math.hypot(z.mr, z.mi) - 1) < Math.abs(Math.hypot(best.mr, best.mi) - 1))) best = z;
  }
  return best;
}

// Every root where a child sheet of period q meets its parent of period p on
// the hybrid mesh at both tiers: [p, q, m, Re c, Im c], the child leaving the
// parent's component at internal angle m / (q / p). Each is refined by
// bulbRoot in the test and must agree with the literal.
const ROOTS: [number, number, number, number, number][] = [
  [1, 2, 1, -0.75, 0],
  [1, 3, 1, -0.125, 0.649519], [1, 3, 2, -0.125, -0.649519],
  [1, 4, 1, 0.25, 0.5], [1, 4, 3, 0.25, -0.5],
  [1, 5, 1, 0.356763, 0.328582], [1, 5, 2, -0.481763, 0.531657], [1, 5, 3, -0.481763, -0.531657], [1, 5, 4, 0.356763, -0.328582],
  [1, 6, 1, 0.375, 0.216506], [1, 6, 5, 0.375, -0.216506],
  [1, 7, 1, 0.367375, 0.147184], [1, 7, 2, 0.113982, 0.595935], [1, 7, 3, -0.606357, 0.4124], [1, 7, 4, -0.606357, -0.4124], [1, 7, 5, 0.113982, -0.595935], [1, 7, 6, 0.367375, -0.147184],
  [1, 8, 1, 0.353553, 0.103553], [1, 8, 3, -0.353553, 0.603553], [1, 8, 5, -0.353553, -0.603553], [1, 8, 7, 0.353553, -0.103553],
  [2, 4, 1, -1.25, 0],
  [2, 6, 1, -1.125, 0.216506], [2, 6, 2, -1.125, -0.216506],
  [2, 8, 1, -1, 0.25], [2, 8, 3, -1, -0.25],
  [3, 6, 1, -1.768529, 0], [3, 6, 1, -0.115735, 0.837999], [3, 6, 1, -0.115735, -0.837999],
  [4, 8, 1, -1.368099, 0], [4, 8, 1, 0.316176, 0.557472], [4, 8, 1, 0.316176, -0.557472],
];
const ROOT_LITERAL_TOLERANCE = 2e-6;
// Solver checks against known values: the fixed point at c = 0, the 2-cycle
// at c = -1 ({0, -1}) and at c = -0.8, no 4-cycle at c = -1 that is the
// 2-cycle traversed twice, and the
// 1/3 root of the cardioid, c = e^(2 pi i / 3) / 2 - e^(4 pi i / 3) / 4.
const SOLVER_CHECKS = { fixedAtZero: [0], twoCycleAtMinusOne: [-1, 0], twoCycleAtMinusPoint8: [-0.723607, -0.276393], oneThirdRoot: [-0.125, Math.sqrt(3) * 3 / 8] as Complex };

// 1a: a seam position is a point of the mesh carried by sheets of two periods
// p and q, p dividing q. The child (q) must carry its own cycle there, the
// child's attracting cycle continued to the seam, not any q-cycle at that c
// (another q-cycle can lie close by). A start is a grid cell centre within
// START_REACH cells of the seam, nearest first, where an exact q-cycle has
// multiplier modulus below ATTRACTING: a quadratic map has at most one
// attracting cycle and it attracts the critical point 0, so 0 is iterated
// CRITICAL_ITERATIONS times and the result refined by Newton. That cycle is
// continued to the seam's c along the straight segment in CONTINUATION_STEPS
// uniform steps, Newton at each step from the previous point; a step that
// fails or moves the point by more than STEP_MOVE fails the start, and the
// next start is tried, up to MAX_STARTS. The child's heights, sorted, are
// matched in order to the sorted real parts of the continued cycle, and the
// worst height error is the reading; a seam with no continuation is off.
// Where a seam lands on a grid corner the child has two vertices per rank
// there; each set (in vertex order) is judged on its own. Positions within
// ROOT_EXCLUSION cells of a root of their periods are not judged (at the root
// the two cycles meet); every seam must lie within SEAM_REACH cells of a
// listed root.
const ROOT_EXCLUSION = 2;
const SEAM_REACH = 24;
const OWN_CYCLE_TOLERANCE = 0.02;
const MAX_SEAMS_OFF_OWN_CYCLE = 0;
const MIN_SEAMS_JUDGED: Record<Tier, number> = { desktop: 400, tablet: 300 };
const START_REACH = 8;
const ATTRACTING = 0.98;
const CRITICAL_ITERATIONS = 20000;
const CONTINUATION_STEPS = 512;
const STEP_MOVE = 0.05;
const MAX_STARTS = 3;
// Controls for the continuation, where a one-step Newton solve from the same
// seed lands on another cycle of the same period: [period, c from, seed z,
// c to, multiplier modulus on arrival]. One-step arrivals read 2.004 and 30.3.
const CONTINUATION_CHECKS: [number, Complex, Complex, Complex, number][] = [
  [3, [-1.7492225710302591, 0.002719925483688712], [-1.7494474975082406, 0.0047139579402067765], [-1.7522234137752093, -0.0059518120775464926], 0.66819],
  [6, [0.38285174687687606, 0.21659459983375923], [0.4786955583759909, 0.3840326760496172], [0.37485174687687606, 0.20659459983375922], 1.24612],
];
const CONTINUATION_MULTIPLIER_TOLERANCE = 1e-4;
// 1b: at each root of TIP_ROOTS a child vertex within TIP_RADIUS cells of the
// root carries, at every rank, a height within TIP_HEIGHT of the parent
// cycle's real parts at the root. Every listed root is judged.
const TIP_RADIUS = 0.05;
const TIP_HEIGHT = 0.005;
const TIP_ROOTS = ROOTS;
const TIP_ROOTS_JUDGED = 32;
// 1c and 1d.
const MAX_MIXED_NORMAL_TRIANGLES = 0;
const MAX_DOWN_NORMALS = 0;
const T_JUNCTION_ACROSS = 1e-6;
const T_JUNCTION_ALONG = 1e-6;

type Seam = { x: number; y: number; p: number; q: number; child: [number, number][][] };
function usedVertices(mesh: Mesh) {
  const used = new Uint8Array(mesh.positions.length / 3);
  for (const i of mesh.indices) used[i] = 1;
  return used;
}
function seamPositions(mesh: Mesh): Seam[] {
  const used = usedVertices(mesh), P = mesh.positions;
  const at = new Map<string, { x: number; y: number; byPeriod: Map<number, [number, number][][]> }>();
  for (let v = 0; v < used.length; v += 1) {
    if (!used[v]) continue;
    const x = P[v * 3], y = P[v * 3 + 1];
    const key = `${x.toFixed(4)},${y.toFixed(4)}`;
    let entry = at.get(key);
    if (!entry) at.set(key, (entry = { x, y, byPeriod: new Map() }));
    let layers = entry.byPeriod.get(mesh.periods[v]);
    if (!layers) entry.byPeriod.set(mesh.periods[v], (layers = []));
    const layer = layers.find((l) => !l.some(([rank]) => rank === mesh.ranks[v]));
    if (layer) layer.push([mesh.ranks[v], P[v * 3 + 2]]); else layers.push([[mesh.ranks[v], P[v * 3 + 2]]]);
  }
  const out: Seam[] = [];
  for (const entry of at.values()) {
    const periods = [...entry.byPeriod.keys()].sort((a, b) => a - b);
    for (const q of periods) for (const p of periods) if (p < q && q % p === 0) out.push({ x: entry.x, y: entry.y, p, q, child: entry.byPeriod.get(q)! });
  }
  return out;
}
// Sorted heights matched in order into the sorted cycle: the least worst error.
function orderedMatch(heights: number[], cycle: number[]) {
  const n = heights.length, q = cycle.length;
  if (n > q) return Infinity;
  let previous = new Array<number>(q + 1).fill(0);
  for (let i = 1; i <= n; i += 1) {
    const current = new Array<number>(q + 1).fill(Infinity);
    for (let j = i; j <= q; j += 1) current[j] = Math.min(current[j - 1], Math.max(previous[j - 1], Math.abs(heights[i - 1] - cycle[j - 1])));
    previous = current;
  }
  return previous[q];
}
const clipHeight = (v: number) => Math.max(-2, Math.min(2, v));
function attractingCycle(q: number, cr: number, ci: number) {
  let zr = 0, zi = 0;
  for (let k = 0; k < CRITICAL_ITERATIONS; k += 1) {
    const n = zr * zr - zi * zi + cr; zi = 2 * zr * zi + ci; zr = n;
    if (zr * zr + zi * zi > 16) return null;
  }
  const z = periodicPoint(q, zr, zi, cr, ci);
  if (!z || Math.hypot(z.mr, z.mi) >= ATTRACTING) return null;
  const points = orbitOf(q, z.re, z.im, cr, ci);
  for (let i = 0; i < q; i += 1) for (let j = i + 1; j < q; j += 1) if (Math.hypot(points[i][0] - points[j][0], points[i][1] - points[j][1]) < CYCLE_DISTINCT) return null;
  return z;
}
function continueCycle(q: number, z: { re: number; im: number; mr: number; mi: number }, from: Complex, to: Complex) {
  let last = z;
  for (let k = 1; k <= CONTINUATION_STEPS; k += 1) {
    const cr = from[0] + ((to[0] - from[0]) * k) / CONTINUATION_STEPS, ci = from[1] + ((to[1] - from[1]) * k) / CONTINUATION_STEPS;
    const next = periodicPoint(q, last.re, last.im, cr, ci);
    if (!next || Math.hypot(next.re - last.re, next.im - last.im) > STEP_MOVE) return null;
    last = next;
  }
  return last;
}
function ownCycle(width: number, q: number, x: number, y: number, to: Complex) {
  const cells: [number, number, number][] = [];
  for (let dy = -START_REACH - 1; dy <= START_REACH + 1; dy += 1) for (let dx = -START_REACH - 1; dx <= START_REACH + 1; dx += 1) {
    const cx = Math.round(x) + dx, cy = Math.round(y) + dy, d = Math.hypot(cx - x, cy - y);
    if (d <= START_REACH && cx >= 0 && cy >= 0 && cx < width && cy < width) cells.push([d, cx, cy]);
  }
  cells.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1]);
  let starts = 0;
  for (const [, cx, cy] of cells) {
    const from = cOfGrid(width, cx, cy);
    const z = attractingCycle(q, from[0], from[1]);
    if (!z) continue;
    starts += 1;
    const end = continueCycle(q, z, from, to);
    if (end) return { starts, start: [cx, cy], re: orbitOf(q, end.re, end.im, to[0], to[1]).map((v) => clipHeight(v[0])).sort((a, b) => a - b) };
    if (starts >= MAX_STARTS) break;
  }
  return { starts, start: null, re: null };
}
function seamTruth(mesh: Mesh, roots: { p: number; q: number; re: number; im: number }[]) {
  let judged = 0, off = 0, orphans = 0, nearRoot = 0, worstJudged = 0, secondStart = 0, thirdStart = 0, noContinuation = 0;
  const offSamples: unknown[] = [];
  const seams = seamPositions(mesh);
  for (const seam of seams) {
    let distance = Infinity;
    for (const r of roots) {
      if (r.p !== seam.p || r.q !== seam.q) continue;
      const [gx, gy] = gridOfC(mesh.width, r.re, r.im);
      distance = Math.min(distance, Math.hypot(seam.x - gx, seam.y - gy));
    }
    if (distance > SEAM_REACH) { orphans += 1; continue; }
    if (distance <= ROOT_EXCLUSION) { nearRoot += 1; continue; }
    judged += 1;
    const [cr, ci] = cOfGrid(mesh.width, seam.x, seam.y);
    const own = ownCycle(mesh.width, seam.q, seam.x, seam.y, [cr, ci]);
    if (own.starts === 2 && own.re) secondStart += 1;
    if (own.starts === 3 && own.re) thirdStart += 1;
    let error = Infinity;
    if (own.re) {
      error = 0;
      for (const layer of seam.child) error = Math.max(error, orderedMatch(layer.map(([, h]) => h).sort((a, b) => a - b), own.re));
    } else noContinuation += 1;
    worstJudged = Math.max(worstJudged, Number.isFinite(error) ? error : 99);
    if (!(error <= OWN_CYCLE_TOLERANCE)) {
      off += 1;
      if (offSamples.length < 6) offSamples.push({ p: seam.p, q: seam.q, c: [+cr.toFixed(6), +ci.toFixed(6)], cells: +distance.toFixed(2), start: own.start, error: Number.isFinite(error) ? +error.toFixed(4) : null,
        heights: seam.child.map((layer) => layer.map(([, h]) => +h.toFixed(4))), cycle: own.re?.map((v) => +v.toFixed(4)) ?? null });
    }
  }
  return { seams: seams.length, nearRoot, judged, off, orphans, worstJudged: +worstJudged.toFixed(5), secondStart, thirdStart, noContinuation, offSamples };
}
function tips(mesh: Mesh, roots: { p: number; q: number; re: number; im: number }[]) {
  const used = usedVertices(mesh), P = mesh.positions;
  return roots.map((r) => {
    const [gx, gy] = gridOfC(mesh.width, r.re, r.im);
    const parent = parentCycle(r.p, r.re, r.im);
    const parentRe = parent ? orbitOf(r.p, parent.re, parent.im, r.re, r.im).map((q) => clipHeight(q[0])) : [];
    const near = new Map<string, number[]>();
    let nearest = Infinity;
    // per rank: the smallest height gap within 1.5 cells (the spike's own reading, not judged)
    const rankGap = new Map<number, number>();
    for (let v = 0; v < used.length; v += 1) {
      if (!used[v] || mesh.periods[v] !== r.q) continue;
      const d = Math.hypot(P[v * 3] - gx, P[v * 3 + 1] - gy);
      nearest = Math.min(nearest, d);
      const gap = Math.min(...parentRe.map((h) => Math.abs(P[v * 3 + 2] - h)));
      if (d <= 1.5) rankGap.set(mesh.ranks[v], Math.min(rankGap.get(mesh.ranks[v]) ?? Infinity, gap));
      if (d > TIP_RADIUS) continue;
      const key = `${P[v * 3]},${P[v * 3 + 1]}`;
      near.set(key, [...(near.get(key) ?? []), gap]);
    }
    let gap = Infinity;
    for (const gaps of near.values()) gap = Math.min(gap, Math.max(...gaps));
    return { root: `${r.p}->${r.q} ${r.re.toFixed(4)}${r.im < 0 ? "" : "+"}${r.im.toFixed(4)}i`, parentFound: parent !== null, nearestCells: +nearest.toFixed(3), tipGap: Number.isFinite(gap) ? +gap.toFixed(5) : null, rankGapWithin15: +Math.max(...rankGap.values()).toFixed(4) };
  });
}
function normalSigns(mesh: Mesh) {
  const used = usedVertices(mesh), N = mesh.normals, I = mesh.indices;
  let down = 0, vertices = 0, mixed = 0;
  for (let v = 0; v < used.length; v += 1) if (used[v]) { vertices += 1; if (N[v * 3 + 2] < 0) down += 1; }
  for (let t = 0; t < I.length / 3; t += 1) {
    const s = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]].map((v) => Math.sign(N[v * 3 + 2]));
    if (s.includes(1) && s.includes(-1)) mixed += 1;
  }
  return { vertices, down, mixed };
}
// Duplicate triangles (same three vertices), edges used by more than two
// triangles, and T-junctions: a vertex of the same sheet (period and rank)
// lying inside an edge that only one triangle uses.
function topology(mesh: Pick<Mesh, "positions" | "periods" | "ranks" | "indices">) {
  const P = mesh.positions, I = mesh.indices, T = I.length / 3;
  const edges = new Map<number, number>(), triangles = new Set<string>();
  let duplicates = 0;
  for (let t = 0; t < T; t += 1) {
    const corners = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]];
    const key = [...corners].sort((a, b) => a - b).join(",");
    if (triangles.has(key)) duplicates += 1; else triangles.add(key);
    for (let k = 0; k < 3; k += 1) {
      const a = corners[k], b = corners[(k + 1) % 3];
      const e = a < b ? a * 4294967296 + b : b * 4294967296 + a;
      edges.set(e, (edges.get(e) ?? 0) + 1);
    }
  }
  const used = new Uint8Array(P.length / 3);
  for (const i of I) used[i] = 1;
  const sheet = (v: number) => mesh.periods[v] * 1000 + mesh.ranks[v];
  const cells = new Map<string, number[]>();
  for (let v = 0; v < used.length; v += 1) {
    if (!used[v]) continue;
    const key = `${sheet(v)}|${Math.floor(P[v * 3])}|${Math.floor(P[v * 3 + 1])}`;
    cells.set(key, [...(cells.get(key) ?? []), v]);
  }
  let overused = 0, open = 0, tJunctions = 0;
  for (const [e, uses] of edges) {
    if (uses > 2) overused += 1;
    if (uses !== 1) continue;
    open += 1;
    const a = Math.floor(e / 4294967296), b = e % 4294967296;
    const ax = P[a * 3], ay = P[a * 3 + 1], dx = P[b * 3] - ax, dy = P[b * 3 + 1] - ay;
    const length2 = dx * dx + dy * dy;
    if (length2 === 0) continue;
    let hit = false;
    for (let gx = Math.floor(Math.min(ax, ax + dx)); gx <= Math.floor(Math.max(ax, ax + dx)) && !hit; gx += 1) {
      for (let gy = Math.floor(Math.min(ay, ay + dy)); gy <= Math.floor(Math.max(ay, ay + dy)) && !hit; gy += 1) {
        for (const v of cells.get(`${sheet(a)}|${gx}|${gy}`) ?? []) {
          if (v === a || v === b) continue;
          const wx = P[v * 3] - ax, wy = P[v * 3 + 1] - ay;
          const along = (wx * dx + wy * dy) / length2, across = Math.abs(wx * dy - wy * dx) / Math.sqrt(length2);
          if (along > T_JUNCTION_ALONG && along < 1 - T_JUNCTION_ALONG && across < T_JUNCTION_ACROSS) { hit = true; break; }
        }
      }
    }
    if (hit) tJunctions += 1;
  }
  return { triangles: T, duplicates, overused, openEdges: open, tJunctions };
}
// Positive control for the topology reader: a unit square split in two
// whose diagonal a third triangle also uses (one edge used three times) and
// whose first triangle is repeated (one duplicate), and a triangle whose open
// bottom edge has a vertex of the same sheet at its middle, used by a
// triangle below it (one T-junction).
const CONTROL_MESH = {
  positions: new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 3, 0, 0, 5, 0, 0, 4, 1, 0, 4, 0, 0, 5, -1, 0, 3, -1, 0, 2, 0.5, 0]),
  periods: new Float32Array(11).fill(1),
  ranks: new Float32Array(11).fill(0),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3, 4, 5, 6, 7, 8, 9, 0, 2, 10, 0, 1, 2]),
};
const CONTROL_EXPECTED = { duplicates: 1, overused: 1, tJunctions: 1 };

// ------------------------------------------------------------ cold-load counters
type Layout = { points: string; slots: string; visiblePoints: string; detailBaseSlots: string; detailPoints: string; mainBoundBytes: string; detailBoundBytes: string };
// Card 215's cloud literals.
const CLOUD_LAYOUT: Record<Tier, Layout> = {
  desktop: { points: "17447088", slots: "2180886", visiblePoints: "17389214", detailBaseSlots: "1045353", detailPoints: "9084264", mainBoundBytes: "267610368", detailBoundBytes: "290696448" },
  tablet: { points: "2537680", slots: "317210", visiblePoints: "2517500", detailBaseSlots: "81537", detailPoints: "1885384", mainBoundBytes: "20873472", detailBoundBytes: "60332288" },
};
// Hybrid layout and what hybrid draws, each read the same on two cold loads (card 235).
const HYBRID_LAYOUT: Record<Tier, Layout> = {
  desktop: { points: "8553376", slots: "1069172", visiblePoints: "8408892", detailBaseSlots: "495967", detailPoints: "4585640", mainBoundBytes: "126967552", detailBoundBytes: "146740480" },
  tablet: { points: "1319912", slots: "164989", visiblePoints: "1293315", detailBaseSlots: "12716", detailPoints: "1218184", mainBoundBytes: "3255296", detailBoundBytes: "38981888" },
};
type Drawn = { hybridDrawnPoints: string; triangles: string; hybridCloudPoints: string; bandPoints: string };
const HYBRID_DRAWN: Record<Tier, Drawn> = {
  desktop: { hybridDrawnPoints: "8408892", triangles: "1088185", hybridCloudPoints: "1789112", bandPoints: "306984" },
  tablet: { hybridDrawnPoints: "1293315", triangles: "850046", hybridCloudPoints: "294040", bandPoints: "130832" },
};
const BYTES_PER_POINT = 32;

// ------------------------------------------------------------------- pages
async function openSim(browser: Browser, options: BrowserContextOptions, values: Record<string, unknown>, query = "", before?: (page: Page) => Promise<void>) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  if (before) await before(page);
  await page.addInitScript(([slug, stored]) => {
    localStorage.setItem(`el:values:${slug}`, JSON.stringify(stored));
  }, [SLUG, { __format: 2, autoRotate: false, continuousSpin: false, cascadeReveal: false, cycleSpeed: 0, realAxisSweep: false, ...values }] as const);
  await page.goto(`/${query}#/${SLUG}`);
  const canvas = page.locator(".sim-view__canvas");
  await waitBuilt(page, String(values.geometryMode));
  expect(await canvas.getAttribute("data-orbit3d-geometry"), "data-orbit3d-geometry after a cold load").toBe(String(values.geometryMode));
  return { context, page, canvas, errors };
}

async function waitBuilt(page: Page, geometry: string) {
  await page.waitForFunction((g) => {
    const c = document.querySelector<HTMLCanvasElement>(".sim-view__canvas");
    return c?.dataset.simulationRenderer === "gpu-orbit3d" && c?.dataset.orbit3dBuild === "complete"
      && Number(c?.dataset.orbit3dPoints) > 0 && c?.dataset.orbit3dGeometry === g;
  }, geometry, { timeout: 480_000, polling: 250 });
}

async function settle(page: Page, canvas: Locator) {
  let previous = "";
  for (let i = 0; i < 60; i += 1) {
    await page.waitForTimeout(400);
    const now = await canvas.evaluate((el) => `${el.dataset.orbit3dCameraDistance}|${el.dataset.orbit3dCameraAzimuth}|${el.dataset.orbit3dBoundaryDetailOpacity}`);
    if (now === previous) break;
    previous = now;
  }
  await page.waitForTimeout(1500);
}

// Keeps the sheets the lead worker posts to the page: `Worker` is wrapped before the page
// loads, and each worker gets a listener of its own that copies the mesh out of the message.
async function keepSheetMeshes(page: Page) {
  await page.addInitScript(() => {
    const kept: unknown[] = ((globalThis as any).__sheetMeshes = []);
    globalThis.Worker = class extends Worker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        this.addEventListener("message", ({ data }) => {
          const mesh = data?.kind === "sheets" ? data.stage.mesh : null;
          if (!mesh) return;
          const { width, height, bulbOutlines, parentVertices, parentIndices } = data.stage;
          const fields = Object.fromEntries(["positions", "periods", "ranks", "indices", "normals"].map((k) => [k, mesh[k].slice()]));
          // Without bulb sheets the whole mesh is the shared one, as in sheetParentMesh.
          kept.push({ width, height, fields, parentVertices: bulbOutlines ? parentVertices : mesh.periods.length, parentIndices: bulbOutlines ? parentIndices : mesh.indices.length });
        });
      }
    };
  });
}
async function readMeshes(page: Page): Promise<SheetMeshes | null> {
  const meta = await page.evaluate(() => {
    const kept = (globalThis as any).__sheetMeshes as { width: number; height: number; parentVertices: number; parentIndices: number }[];
    const last = kept.at(-1);
    return last ? { messages: kept.length, width: last.width, height: last.height, parentVertices: last.parentVertices, parentIndices: last.parentIndices } : null;
  });
  if (!meta) return null;
  const field = async (key: string) => {
    const bytes = Buffer.from(await page.evaluate((k) => {
      const a = (globalThis as any).__sheetMeshes.at(-1).fields[k] as ArrayBufferView;
      const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
      let s = "";
      for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, Array.from(u.subarray(i, i + 0x8000)));
      return btoa(s);
    }, key), "base64");
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  };
  const { messages, width, height, parentVertices, parentIndices } = meta;
  const whole: Mesh = {
    width, height,
    positions: new Float32Array(await field("positions")), periods: new Float32Array(await field("periods")),
    ranks: new Float32Array(await field("ranks")), indices: new Uint32Array(await field("indices")), normals: new Float32Array(await field("normals")),
  };
  const parent: Mesh = {
    width, height,
    positions: whole.positions.subarray(0, parentVertices * 3), periods: whole.periods.subarray(0, parentVertices),
    ranks: whole.ranks.subarray(0, parentVertices), indices: whole.indices.subarray(0, parentIndices), normals: whole.normals.subarray(0, parentVertices * 3),
  };
  return { messages, parent, whole };
}

const readLayout = (canvas: Locator) => canvas.evaluate((el) => ({
  points: el.dataset.orbit3dPoints, slots: el.dataset.orbit3dSlots, visiblePoints: el.dataset.orbit3dVisiblePoints,
  detailBaseSlots: el.dataset.orbit3dDetailBaseSlots, detailPoints: el.dataset.orbit3dDetailPoints,
  mainBoundBytes: el.dataset.orbit3dMainBoundBytes, detailBoundBytes: el.dataset.orbit3dDetailBoundBytes,
}));
const readDrawn = (canvas: Locator) => canvas.evaluate((el) => ({
  hybridDrawnPoints: el.dataset.orbit3dHybridDrawnPoints, triangles: el.dataset.orbit3dTriangles,
  hybridCloudPoints: el.dataset.orbit3dHybridCloudPoints, bandPoints: el.dataset.orbit3dBandPoints,
}));

async function reset(page: Page, canvas: Locator) {
  await canvas.evaluate((el) => {
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, clientX: r.left + 700, clientY: r.top + 450 }));
  });
  await settle(page, canvas);
}

async function wheelAt(page: Page, canvas: Locator, x: number | "centre", y: number | "centre", steps: number) {
  await canvas.evaluate((el, { x, y, steps }) => {
    const r = el.getBoundingClientRect();
    const cx = x === "centre" ? r.left + r.width / 2 : r.left + x, cy = y === "centre" ? r.top + r.height / 2 : r.top + y;
    for (let i = 0; i < steps; i += 1) {
      el.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, clientX: cx, clientY: cy, deltaY: -100 }));
    }
  }, { x, y, steps });
  await settle(page, canvas);
}

type Drag = { x: number; y: number; dx: number; dy: number };
async function drag(page: Page, canvas: Locator, d: Drag, shift: boolean) {
  const box = await canvas.boundingBox();
  expect(box, "canvas bounding box").not.toBeNull();
  if (shift) await page.keyboard.down("Shift");
  await page.mouse.move(box!.x + d.x, box!.y + d.y);
  await page.mouse.down();
  await page.mouse.move(box!.x + d.x + d.dx, box!.y + d.y + d.dy, { steps: 30 });
  await page.mouse.up();
  if (shift) await page.keyboard.up("Shift");
  await settle(page, canvas);
}

// Poses from above, as card 215 replays them: double-click reset, then
// pointer-centred wheel notches (deltaY -100) at an anchor in CSS pixels of the
// 1440 by 900 canvas; on the tablet the anchor is the same fraction.
const POSES = {
  opening: { anchor: null, steps: 0 },
  cusp6x: { anchor: { x: 540, y: 455 }, steps: 12 },
  cusp11x: { anchor: { x: 540, y: 455 }, steps: 16 },
  fork14x: { anchor: { x: 759, y: 512 }, steps: 20 },
  bulb6x: { anchor: { x: 839, y: 357 }, steps: 12 },
} as const;
type PoseId = keyof typeof POSES;
async function goTo(page: Page, canvas: Locator, id: PoseId) {
  const pose = POSES[id];
  await reset(page, canvas);
  if (pose.anchor && pose.steps > 0) {
    const r = await canvas.boundingBox();
    await wheelAt(page, canvas, (pose.anchor.x / 1440) * r!.width, (pose.anchor.y / 900) * r!.height, pose.steps);
  }
}

// Root poses, reached from the double-click reset by real input only, in CSS
// pixels of each tier's canvas: wheel notches at a point ("centre" is the
// canvas centre), orbit drags (dx turns the azimuth by -dx / width * 2 PI, dy
// the elevation by dy / height * PI) and Shift-drag pans. The ridge and
// root125 poses are card 216's (the c = -0.75 ridge and the c = -1.25 root
// from the cardioid side, closest zoom); tablet-root125 is card 216's
// desktop-root125 scaled to the tablet canvas, its second wheel at the same
// point of the plane. p3stem looks along +Im at the period-3 bulb hanging below
// the cardioid's 1/3 root, just under the sheets: pan, orbit, pan, wheel to the
// closest zoom, pan. Azimuth and distance are read back; elevation and the
// pans are not exposed, so every judged frame carries a landmark witness.
type Step = { wheel: { x: number | "centre"; y: number | "centre"; steps: number } } | { orbit: Drag } | { pan: Drag };
type RootPose = { steps: Step[]; azimuth: number; distance: string };
const ROOT_POSES: Record<string, RootPose> = {
  "desktop-ridge": {
    steps: [{ wheel: { x: 1240, y: 140, steps: 1 } }, { orbit: { x: 1100, y: 620, dx: 205, dy: -182 } }, { wheel: { x: 682.4, y: 577.9, steps: 20 } }, { pan: { x: 1100, y: 650, dx: 0, dy: -220 } }],
    azimuth: 1.5689921041936539, distance: "0.35",
  },
  "tablet-ridge": {
    steps: [{ wheel: { x: 1176.28, y: 159.29, steps: 1 } }, { orbit: { x: 1043, y: 705, dx: 194.5, dy: -207.1 } }, { wheel: { x: 650.8, y: 658.8, steps: 20 } }, { pan: { x: 1043, y: 740, dx: 0, dy: -250 } }],
    azimuth: 1.5688323925124654, distance: "0.35",
  },
  "desktop-root125": {
    steps: [{ wheel: { x: 1340, y: 240, steps: 2 } }, { orbit: { x: 1100, y: 620, dx: 205, dy: -182 } }, { wheel: { x: 604.2, y: 761.5, steps: 20 } }, { pan: { x: 1100, y: 700, dx: 0, dy: -250 } }],
    azimuth: 1.5689921041936539, distance: "0.35",
  },
  "tablet-root125": {
    steps: [{ wheel: { x: 1271.1, y: 273.1, steps: 2 } }, { orbit: { x: 1043, y: 705, dx: 194.5, dy: -207.1 } }, { wheel: { x: 580.1, y: 865.6, steps: 20 } }, { pan: { x: 1043, y: 796, dx: 0, dy: -284 } }],
    azimuth: 1.5688323925124654, distance: "0.35",
  },
  "desktop-p3stem": {
    steps: [{ pan: { x: 755, y: 246, dx: -69, dy: 408 } }, { orbit: { x: 798, y: 530, dx: -155, dy: -159 } }, { pan: { x: 602, y: 663, dx: 237, dy: -425 } }, { wheel: { x: "centre", y: "centre", steps: 24 } }, { pan: { x: 720, y: 550, dx: 0, dy: -200 } }],
    azimuth: 3.1397884309885526, distance: "0.35",
  },
};
const AZIMUTH_TOLERANCE = 1e-6;

// Returns the camera readout after the pose.
async function goToRoot(page: Page, canvas: Locator, key: string) {
  await reset(page, canvas);
  for (const step of ROOT_POSES[key].steps) {
    if ("wheel" in step) await wheelAt(page, canvas, step.wheel.x, step.wheel.y, step.wheel.steps);
    else if ("orbit" in step) await drag(page, canvas, step.orbit, false);
    else await drag(page, canvas, step.pan, true);
  }
  return canvas.evaluate((el) => ({ azimuth: el.dataset.orbit3dCameraAzimuth, distance: el.dataset.orbit3dCameraDistance }));
}

function lookDir(kind: string) {
  const dir = join(test.info().project.outputDir, "hybrid-235-frames", kind);
  mkdirSync(dir, { recursive: true });
  return dir;
}
async function shoot(canvas: Locator, file: string) {
  return decodePng(await canvas.screenshot({ path: file }));
}
const sha = (image: DecodedImage) => createHash("sha256").update(image.rgba).digest("hex");
// The first shot after a load can come before the picture has settled, so a shot is taken
// every second until SETTLED_SHOTS in a row are the same, for at most SETTLED_WITHIN_MS,
// and the last one is judged.
const SETTLED_SHOTS = 3;
const SETTLED_WITHIN_MS = 20_000;
async function shootSettled(page: Page, canvas: Locator, file: string) {
  const started = Date.now();
  let image = await shoot(canvas, file);
  let last = sha(image);
  for (let same = 1; same < SETTLED_SHOTS && Date.now() - started < SETTLED_WITHIN_MS;) {
    await page.waitForTimeout(1000);
    image = await shoot(canvas, file);
    const now = sha(image);
    same = now === last ? same + 1 : 1;
    last = now;
  }
  return image;
}
function expectPose(key: string, camera: { azimuth?: string; distance?: string }) {
  expect(Math.abs(Number(camera.azimuth) - ROOT_POSES[key].azimuth), `${key} data-orbit3d-camera-azimuth ${camera.azimuth} against ${ROOT_POSES[key].azimuth}`).toBeLessThanOrEqual(AZIMUTH_TOLERANCE);
  expect(camera.distance, `${key} data-orbit3d-camera-distance`).toBe(ROOT_POSES[key].distance);
}

// --------------------------------------------------------- picture: readings
// Whole-frame mean luma, the 6 by 6 tile mean lumas (row-major from the top left) and the
// sparkle share of each pose, read the same on two cold loads (card 235).
type Fingerprint = { mean: number; sparkle: number; tiles: number[] };
const LANDED_HYBRID: Record<string, Fingerprint> = {
  "desktop-opening": { mean: 9.4511, sparkle: 0.008736, tiles: [5.735, 1.144, 1.144, 1.265, 1.144, 1.78, 5.735, 1.144, 1.153, 3.679, 1.144, 1.144, 5.779, 1.144, 27.81, 40.952, 1.144, 1.144, 5.78, 1.144, 71.866, 64.751, 1.144, 1.144, 5.742, 3.339, 15.715, 23.329, 3.266, 1.144, 9.981, 3.285, 14.031, 8.102, 1.144, 1.144] },
  "desktop-cusp6x": { mean: 29.6726, sparkle: 0.011424, tiles: [6.138, 13.112, 18.975, 5.572, 10.603, 10.394, 5.741, 24.602, 55.826, 31.455, 42.867, 15.208, 5.779, 38.887, 86.82, 65.844, 59.335, 16.68, 5.78, 25.381, 30.789, 56.391, 96.2, 68.327, 5.742, 14.143, 46.366, 16.069, 22.389, 82.268, 9.981, 14.045, 14.998, 6.328, 13.124, 26.054] },
  "desktop-cusp11x": { mean: 37.465, sparkle: 0.008062, tiles: [17.993, 27.159, 41.722, 52.026, 32.715, 37.282, 39.247, 48.477, 61.183, 49.39, 43.534, 46.096, 19.408, 59.174, 78.007, 73.251, 52.128, 49.481, 11.131, 37.068, 23.986, 39.609, 73.352, 94.547, 10.04, 31.488, 26.109, 31.426, 23.411, 17.032, 15.082, 22.524, 23.214, 7.102, 12.945, 20.4] },
  "desktop-bulb6x": { mean: 16.7662, sparkle: 0.006346, tiles: [5.737, 1.148, 1.147, 1.144, 2.517, 2.058, 5.74, 1.162, 1.196, 4.14, 2.483, 1.276, 5.794, 2.542, 11.427, 28.157, 3.07, 1.149, 7.658, 7.84, 68.394, 50.064, 4.766, 1.144, 21.922, 26.9, 72.419, 71.57, 3.104, 1.144, 36.52, 37.856, 74.875, 30.654, 3.722, 1.144] },
  "tablet-opening": { mean: 9.504, sparkle: 0.010488, tiles: [5.987, 1.144, 1.144, 1.144, 1.213, 1.733, 5.987, 1.144, 1.149, 2.115, 1.722, 1.144, 6.028, 2.564, 24.784, 38.168, 1.392, 1.144, 6.036, 2.296, 67.875, 63.222, 1.18, 1.144, 5.987, 5.416, 16.473, 23.906, 6.006, 1.144, 9.633, 5.39, 14.878, 9.333, 1.322, 1.144] },
  "tablet-cusp6x": { mean: 34.0237, sparkle: 0.012187, tiles: [24.366, 9.991, 6.222, 16.156, 3.119, 1.78, 34.384, 36.383, 53.857, 38.83, 20.148, 5.077, 57.875, 73.086, 70.417, 54.11, 20.335, 16.389, 37.716, 23.817, 37.583, 76.636, 73.463, 29.145, 22.337, 31.643, 31.437, 24.882, 58.801, 90.083, 23.027, 19.151, 2.138, 5.96, 37.382, 57.057] },
};
const JUDGED: Record<Tier, PoseId[]> = { desktop: ["opening", "cusp6x", "cusp11x", "bulb6x"], tablet: ["opening", "cusp6x"] };
// Lit frames at the root poses for the look pack; only their poses are judged.
const LIT_ROOT_KEYS: Record<Tier, string[]> = { desktop: ["desktop-ridge", "desktop-root125", "desktop-p3stem"], tablet: ["tablet-ridge", "tablet-root125"] };
const MEAN_LUMA_RATIO = [0.985, 1.003];
const TILE_FLOOR_LUMA = 2.0;
const TILE_RATIO = [0.9, 1.04];
// Card 216's tile band, widened only at the three poses whose tiles cover a
// root the column stood on: with the column gone the background or the sheet
// behind it shows through. Each bound is the reference's reading with about
// 0.02 room, rounded outward to 0.01.
const TILE_RATIO_AT: Record<string, number[]> = {
  "desktop-cusp6x": [0.83, 1.07],
  "desktop-cusp11x": [0.9, 1.07],
  "tablet-cusp6x": [0.88, 1.12],
};
const SPARKLE_RATIO = [0.97, 1.04];
const SPARKLE_LIFT = 25;
function fingerprint(image: DecodedImage): Fingerprint {
  const { width: w, height: h } = image;
  const luma = new Float64Array(w * h);
  for (let p = 0; p < luma.length; p += 1) luma[p] = 0.2126 * image.rgba[p * 4] + 0.7152 * image.rgba[p * 4 + 1] + 0.0722 * image.rgba[p * 4 + 2];
  const sat = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) {
    let row = 0;
    for (let x = 0; x < w; x += 1) {
      row += luma[y * w + x];
      sat[(y + 1) * (w + 1) + x + 1] = sat[y * (w + 1) + x + 1] + row;
    }
  }
  const box = (x0: number, y0: number, x1: number, y1: number) =>
    sat[y1 * (w + 1) + x1] - sat[y0 * (w + 1) + x1] - sat[y1 * (w + 1) + x0] + sat[y0 * (w + 1) + x0];
  const tiles: number[] = [];
  for (let ty = 0; ty < 6; ty += 1) {
    for (let tx = 0; tx < 6; tx += 1) {
      const x0 = Math.floor((tx * w) / 6), x1 = Math.floor(((tx + 1) * w) / 6);
      const y0 = Math.floor((ty * h) / 6), y1 = Math.floor(((ty + 1) * h) / 6);
      tiles.push(box(x0, y0, x1, y1) / ((x1 - x0) * (y1 - y0)));
    }
  }
  let sparkles = 0;
  for (let y = 3; y < h - 3; y += 1) {
    for (let x = 3; x < w - 3; x += 1) {
      if (luma[y * w + x] - box(x - 3, y - 3, x + 4, y + 4) / 49 > SPARKLE_LIFT) sparkles += 1;
    }
  }
  return { mean: box(0, 0, w, h) / (w * h), sparkle: sparkles / ((w - 6) * (h - 6)), tiles };
}
function compare(key: string, image: DecodedImage) {
  const landed = LANDED_HYBRID[key];
  const now = fingerprint(image);
  const ratios = landed.tiles.map((t, k) => (t >= TILE_FLOOR_LUMA ? { k, r: now.tiles[k] / t } : null)).filter((r): r is { k: number; r: number } => r !== null);
  const low = ratios.reduce((a, b) => (b.r < a.r ? b : a)), high = ratios.reduce((a, b) => (b.r > a.r ? b : a));
  const reading = { mean: +now.mean.toFixed(4), sparkle: +now.sparkle.toFixed(6), tiles: now.tiles.map((t) => +t.toFixed(3)) };
  return { key, reading, meanRatio: now.mean / landed.mean, tileMin: low.r, tileMinAt: low.k, tileMax: high.r, tileMaxAt: high.k, tilesJudged: ratios.length, sparkleRatio: now.sparkle / landed.sparkle };
}

// ------------------------------------------------------ outlines: rim roughness
// Card 211's measure, verbatim: edge rectangles in device pixels [x, y, w, h]
// judged on the flat diagnostic, each with its roughness ceiling. Card 211
// read bulb6x against 1.1 and card 219 against 1.14; it read 1.1417 on 2026-12-28 and
// the operator set 1.15.
const BULB6X_ROUGHNESS_CEILING = 1.15;
const EDGE_RECTS: [PoseId, string, [number, number, number, number], number][] = [
  ["cusp6x", "zigzag-seams", [650, 600, 700, 360], 1.24],
  ["cusp11x", "11x-view", [200, 300, 1200, 800], 1.16],
  ["fork14x", "upper-edge", [1050, 450, 500, 400], 1.12],
  ["bulb6x", "rim-zigzag", [820, 1000, 300, 300], BULB6X_ROUGHNESS_CEILING],
];
// Flat-diagnostic levels: background and point specks sit below 100; one sheet
// layer about 140, two about 185, three or more above 205.
const LEVELS = [100, 165, 205];
const SPECK_RADIUS = 1;
const SMOOTH_RADIUS = 4;
const ALL: PoseId[] = ["opening", "cusp6x", "cusp11x", "fork14x", "bulb6x"];
function lumaPlane(image: DecodedImage, [x0, y0, w, h]: [number, number, number, number]) {
  const plane = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = ((y0 + y) * image.width + x0 + x) * 4;
      plane[y * w + x] = 0.2126 * image.rgba[i] + 0.7152 * image.rgba[i + 1] + 0.0722 * image.rgba[i + 2];
    }
  }
  return plane;
}
function perimeter(mask: Uint8Array, w: number, h: number) {
  let edges = 0;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const v = mask[y * w + x];
      if (x + 1 < w && mask[y * w + x + 1] !== v) edges += 1;
      if (y + 1 < h && mask[(y + 1) * w + x] !== v) edges += 1;
    }
  }
  return edges;
}
function morph(mask: Uint8Array, w: number, h: number, r: number, erode: boolean) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let v = erode ? 1 : 0;
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          const m = mask[Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, x + dx))];
          if (erode && !m) v = 0;
          if (!erode && m) v = 1;
        }
      }
      out[y * w + x] = v;
    }
  }
  return out;
}
function boxMajority(mask: Uint8Array, w: number, h: number, r: number) {
  const integral = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      integral[(y + 1) * (w + 1) + x + 1] = mask[y * w + x] + integral[y * (w + 1) + x + 1] + integral[(y + 1) * (w + 1) + x] - integral[y * (w + 1) + x];
    }
  }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const a = Math.max(0, x - r), b = Math.max(0, y - r), c = Math.min(w, x + r + 1), d = Math.min(h, y + r + 1);
      const sum = integral[d * (w + 1) + c] - integral[b * (w + 1) + c] - integral[d * (w + 1) + a] + integral[b * (w + 1) + a];
      out[y * w + x] = sum / ((c - a) * (d - b)) > 0.5 ? 1 : 0;
    }
  }
  return out;
}
// Outline length of each level set (point specks removed) over its length after
// a box-majority smoothing: 1 for smooth outlines, higher where teeth add length.
function roughness(image: DecodedImage, rect: [number, number, number, number]) {
  const [, , w, h] = rect;
  const plane = lumaPlane(image, rect);
  let raw = 0;
  let smooth = 0;
  for (const level of LEVELS) {
    const mask = new Uint8Array(w * h);
    for (let k = 0; k < w * h; k += 1) mask[k] = plane[k] > level ? 1 : 0;
    const clean = morph(morph(mask, w, h, SPECK_RADIUS, true), w, h, SPECK_RADIUS, false);
    raw += perimeter(clean, w, h);
    smooth += perimeter(boxMajority(clean, w, h, SMOOTH_RADIUS), w, h);
  }
  expect(smooth, `roughness: smoothed outline length in [${rect.join(", ")}]`).toBeGreaterThan(500);
  return raw / smooth;
}

// ----------------------------------------------- geometry switch: and frames:
// Card 215's cloud literal for the opening.
const CLOUD_OPENING_SHA = "010e42edb5c9ce317d535bb7bfe3d7e77771f70c40805330873c1c7d0412d1db";
const ROUND_TRIP_PIXELS = 2000;
function differingPixels(a: DecodedImage, b: DecodedImage) {
  expect(b.width, "frame width").toBe(a.width);
  expect(b.height, "frame height").toBe(a.height);
  let count = 0;
  for (let i = 0; i < a.rgba.length; i += 4) {
    if (a.rgba[i] !== b.rgba[i] || a.rgba[i + 1] !== b.rgba[i + 1] || a.rgba[i + 2] !== b.rgba[i + 2]) count += 1;
  }
  return count;
}
async function setGeometry(page: Page, value: "cloud" | "hybrid") {
  return page.evaluate((v) => {
    const label = [...document.querySelectorAll("label")].find((l) => (l.textContent ?? "").trim().startsWith("Geometry"));
    const control = label?.querySelector<HTMLSelectElement | HTMLInputElement>("select, input");
    if (!control) return { ok: false, before: "", after: "" };
    const proto = control.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const before = control.value;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(control, v);
    control.dispatchEvent(new Event("input", { bubbles: true }));
    control.dispatchEvent(new Event("change", { bubbles: true }));
    return { ok: true, before, after: control.value };
  }, value);
}
// Waits for the build that follows a Geometry switch, but does not fail on the wait: what
// the canvas then reports is asserted, so a switch that builds nothing fails on that
// reading. A hybrid build can outlast this wait on a busy machine (36 to 38 s read on
// 2026-12-30), so card 219's wait for a finished build still follows the assertion.
const SWITCH_WITHIN_MS = 30_000;
async function waitSwitched(page: Page, geometry: string) {
  await page.waitForFunction((g) => {
    const c = document.querySelector<HTMLCanvasElement>(".sim-view__canvas");
    return c?.dataset.orbit3dBuild === "complete" && Number(c?.dataset.orbit3dPoints) > 0 && c?.dataset.orbit3dGeometry === g;
  }, geometry, { timeout: SWITCH_WITHIN_MS, polling: 250 }).catch((error: Error) => {
    if (error.name !== "TimeoutError") throw error;
  });
  expect(await page.locator(".sim-view__canvas").getAttribute("data-orbit3d-geometry"), `data-orbit3d-geometry after switching to ${geometry}`).toBe(geometry);
  await waitBuilt(page, geometry);
}
// sha256 of the decoded RGBA canvas screenshot: the hybrid opening on both tiers, card
// 217's grazing pose just above the plane and the opening with opaque sheets. Each is the
// hash read most often on ten cold loads (card 235). One passes when any of up to
// HYBRID_HASH_LOADS cold loads matches it.
const HYBRID_OPENING_SHA: Record<Tier, string> = {
  desktop: "59cb46ca75eabe9f8a39e83ccb5c191be47fbf1a088d015c862c06db885c9e22",
  tablet: "93293fa27b9c4731042cdece0a1cfcdc13429ebcc5b85479e6cde21f9fd28c01",
};
const HYBRID_JUST_ABOVE_SHA = "d71e71fcaeb29bd467f311e961d3389fc3c6672147113bb34dc6f17d22190114";
const HYBRID_OPAQUE_OPENING_SHA = "67467333b1c51ed88f2a8493107938a5ba8213f3c0bdcc0145fd23e8cdbe342d";
const HYBRID_HASH_LOADS = 3;
// Card 217's grazing pose: from the opening (elevation asin(2.15 / |eye|)) a
// vertical mouse drag at x = 1250 CSS px turns the elevation by dy / canvas
// CSS height * PI, to -0.15.
const OPENING_ELEVATION = Math.asin(2.15 / Math.hypot(2.9, 2.15, -3.6));
const JUST_ABOVE_ELEVATION = -0.15;
const TILT_DRAG_X = 1250;
async function tilt(page: Page, canvas: Locator, elevation: number) {
  await reset(page, canvas);
  const box = await canvas.boundingBox();
  expect(box, "canvas bounding box").not.toBeNull();
  const dy = ((elevation - OPENING_ELEVATION) / Math.PI) * box!.height;
  const x = box!.x + TILT_DRAG_X;
  const y0 = box!.y + box!.height / 2 - dy / 2;
  await page.mouse.move(x, y0);
  await page.mouse.down();
  await page.mouse.move(x, y0 + dy, { steps: 30 });
  await page.mouse.up();
  await settle(page, canvas);
}
type HashTarget = { key: string; literal: string; pose: (page: Page, canvas: Locator) => Promise<void> };
async function hashesOverLoads(browser: Browser, options: BrowserContextOptions, values: Record<string, unknown>, targets: HashTarget[]) {
  const reads: Record<string, string[]> = Object.fromEntries(targets.map((t) => [t.key, [] as string[]]));
  for (let load = 1; load <= HYBRID_HASH_LOADS; load += 1) {
    const pending = targets.filter((t) => !reads[t.key].includes(t.literal));
    if (pending.length === 0) break;
    const session = await openSim(browser, options, values);
    for (const target of pending) {
      await target.pose(session.page, session.canvas);
      reads[target.key].push(sha(await shootSettled(session.page, session.canvas, join(lookDir("hybrid"), `${target.key}-load${load}.png`))));
    }
    expect(session.errors, `hybrid page errors on load ${load}`).toEqual([]);
    await session.context.close();
  }
  return reads;
}

test.describe("235 hybrid roots", () => {
  run("mesh: truth at the roots, desktop and tablet: seams carry the child's own cycle, the child reaches the parent at each root, normals point up, the topology stays whole, and the cold-load counters", async ({ browser }) => {
    // The solver against known values, then every listed root refined by it.
    const fixed = exactCycles(1, 0, 0).map((c) => c.re[0]);
    expect(fixed.some((v) => Math.abs(v - SOLVER_CHECKS.fixedAtZero[0]) < 1e-9), `solver: fixed point 0 at c = 0, found ${JSON.stringify(fixed)}`).toBe(true);
    const two = exactCycles(2, -1, 0);
    expect(two.length, "solver: one 2-cycle at c = -1").toBe(1);
    expect(two[0].re.map((v) => +v.toFixed(9)), "solver: the 2-cycle at c = -1 is {-1, 0}").toEqual(SOLVER_CHECKS.twoCycleAtMinusOne);
    const fours = exactCycles(4, -1, 0);
    expect(fours.length, "solver: period-4 cycles at c = -1").toBeGreaterThan(0);
    expect(fours.filter((c) => Math.abs(c.re[0] + 1) < 1e-3 && Math.abs(c.re[1] + 1) < 1e-3 && Math.abs(c.re[2]) < 1e-3 && Math.abs(c.re[3]) < 1e-3).length,
      "solver: the 2-cycle {-1, 0} traversed twice is not taken for a 4-cycle at c = -1").toBe(0);
    const nearRoot = exactCycles(2, -0.8, 0);
    expect(nearRoot.map((c) => c.re.map((v) => +v.toFixed(6))), "solver: the 2-cycle at c = -0.8 is {(-1 - sqrt 0.2) / 2, (-1 + sqrt 0.2) / 2}").toEqual([SOLVER_CHECKS.twoCycleAtMinusPoint8]);
    const third = bulbRoot(1, 1, 3, [-0.1, 0.6], [0, 0.4]);
    expect(third !== null && Math.hypot(third.c[0] - SOLVER_CHECKS.oneThirdRoot[0], third.c[1] - SOLVER_CHECKS.oneThirdRoot[1]) < 1e-9, `solver: the 1/3 root of the cardioid, found ${JSON.stringify(third?.c)}`).toBe(true);
    const roots = ROOTS.map(([p, q, m, re, im]) => {
      const parent = parentCycle(p, re, im);
      const refined = parent ? bulbRoot(p, m, q / p, [re, im], [parent.re, parent.im]) : null;
      return { p, q, m, re, im, refined: refined ? refined.c : null };
    });
    for (const r of roots) {
      expect(r.refined !== null && Math.hypot(r.refined[0] - r.re, r.refined[1] - r.im) <= ROOT_LITERAL_TOLERANCE,
        `root ${r.p}->${r.q} m=${r.m} literal (${r.re}, ${r.im}) refined to ${JSON.stringify(r.refined)}`).toBe(true);
    }
    const continued = CONTINUATION_CHECKS.map(([q, from, seed, to, multiplier]) => {
      const start = periodicPoint(q, seed[0], seed[1], from[0], from[1]);
      const end = start ? continueCycle(q, start, from, to) : null;
      return { q, multiplier, arrived: end ? Math.hypot(end.mr, end.mi) : null };
    });
    for (const c of continued) {
      expect(c.arrived !== null && Math.abs(c.arrived - c.multiplier) <= CONTINUATION_MULTIPLIER_TOLERANCE,
        `solver: period-${c.q} continuation arrives on the cycle with multiplier modulus ${c.multiplier}, read ${c.arrived}`).toBe(true);
    }
    expect(TIP_ROOTS.length, "1b: roots judged").toBe(TIP_ROOTS_JUDGED);
    const control = topology(CONTROL_MESH);
    expect({ duplicates: control.duplicates, overused: control.overused, tJunctions: control.tJunctions }, "topology reader on the control mesh").toEqual(CONTROL_EXPECTED);

    const rows: Record<string, unknown>[] = [];
    for (const [tier, options] of TIERS) {
      const session = await openSim(browser, options, { geometryMode: "hybrid" }, "", keepSheetMeshes);
      await session.page.waitForTimeout(1500);
      const layout = (await readLayout(session.canvas)) as Layout;
      const drawn = (await readDrawn(session.canvas)) as Drawn;
      const meshes = await readMeshes(session.page);
      expect(meshes, `${tier} sheet worker: at least one mesh posted to the page`).not.toBeNull();
      const { messages, parent: mesh, whole } = meshes!;
      expect(session.errors, `${tier} hybrid page errors`).toEqual([]);
      await session.context.close();
      expect([mesh.width, mesh.height], `${tier} mesh grid`).toEqual([GRID[tier], GRID[tier]]);
      const seams = seamTruth(mesh, ROOTS.map(([p, q, , re, im]) => ({ p, q, re, im })));
      const tipRows = tips(mesh, TIP_ROOTS.map(([p, q, , re, im]) => ({ p, q, re, im })));
      const normals = normalSigns(mesh);
      const topo = topology(mesh);
      const wholeTopology = topology(whole);
      const row = { tier, messages, seams, tips: tipRows, normals, topology: topo, wholeTopology, layout, drawn };
      rows.push(row);
      console.log(JSON.stringify({ case: "mesh-row", ...row }));

      expect.soft(seams.orphans, `${tier} 1a: seam positions farther than ${SEAM_REACH} cells from every listed root of their periods`).toBe(0);
      expect.soft(seams.judged, `${tier} 1a: seam positions judged (more than ${ROOT_EXCLUSION} cells from their root)`).toBeGreaterThanOrEqual(MIN_SEAMS_JUDGED[tier]);
      expect.soft(seams.off, `${tier} 1a: seam positions where the child sheet's heights are more than ${OWN_CYCLE_TOLERANCE} from its own continued cycle`).toBeLessThanOrEqual(MAX_SEAMS_OFF_OWN_CYCLE);
      for (const t of tipRows) {
        expect.soft(t.parentFound, `${tier} 1b: parent cycle found at root ${t.root}`).toBe(true);
        expect.soft(t.tipGap !== null && t.tipGap <= TIP_HEIGHT, `${tier} 1b: at root ${t.root} a child vertex within ${TIP_RADIUS} cell carries the parent's heights within ${TIP_HEIGHT} (nearest child vertex ${t.nearestCells} cells, gap ${t.tipGap})`).toBe(true);
      }
      expect.soft(normals.mixed, `${tier} 1c: triangles whose vertex normals have mixed-sign vertical components`).toBeLessThanOrEqual(MAX_MIXED_NORMAL_TRIANGLES);
      expect.soft(normals.down, `${tier} 1c: vertex normals pointing down`).toBeLessThanOrEqual(MAX_DOWN_NORMALS);
      expect.soft(topo.duplicates, `${tier} 1d: duplicate triangles`).toBe(0);
      expect.soft(topo.overused, `${tier} 1d: edges used by more than two triangles`).toBe(0);
      expect.soft(topo.tJunctions, `${tier} 1d: T-junctions (a same-sheet vertex inside an open edge)`).toBe(0);
      expect.soft(Number(drawn.triangles), `${tier} 1d: data-orbit3d-triangles against the whole mesh`).toBe(wholeTopology.triangles);
      expect.soft(layout.points, `${tier} data-orbit3d-points`).toBe(HYBRID_LAYOUT[tier].points);
      expect.soft(layout, `${tier} hybrid layout counters`).toEqual(HYBRID_LAYOUT[tier]);
      expect.soft(drawn, `${tier} hybrid drawn points, triangles, cloud points and band points`).toEqual(HYBRID_DRAWN[tier]);
      expect.soft(Number(layout.mainBoundBytes) + Number(layout.detailBoundBytes), `${tier} main plus detail bound bytes against points times ${BYTES_PER_POINT}`).toBe(Number(layout.points) * BYTES_PER_POINT);
    }
    console.log(JSON.stringify({ case: "mesh", tiers: rows.length }));
    expect(rows.length, "tiers read").toBe(2);
  });

  run("picture: the hybrid picture elsewhere stays within the stated tolerance of landed hybrid", async ({ browser }) => {
    const pictures: ReturnType<typeof compare>[] = [];
    const litRoots: { key: string; camera: { azimuth?: string; distance?: string } }[] = [];
    for (const [tier, options] of TIERS) {
      const session = await openSim(browser, options, { geometryMode: "hybrid" });
      for (const id of JUDGED[tier]) {
        await goTo(session.page, session.canvas, id);
        pictures.push(compare(`${tier}-${id}`, await shootSettled(session.page, session.canvas, join(lookDir("hybrid"), `${tier}-${id}.png`))));
      }
      for (const key of LIT_ROOT_KEYS[tier]) {
        const camera = await goToRoot(session.page, session.canvas, key);
        await shootSettled(session.page, session.canvas, join(lookDir("hybrid"), `${key}.png`));
        litRoots.push({ key, camera });
      }
      expect(session.errors, `${tier} hybrid page errors`).toEqual([]);
      await session.context.close();
    }
    console.log(JSON.stringify({ case: "picture", pictures, litRoots }));
    expect(litRoots.length, "lit root frames").toBe(LIT_ROOT_KEYS.desktop.length + LIT_ROOT_KEYS.tablet.length);
    for (const { key, camera } of litRoots) expectPose(key, camera);
    expect(pictures.length, "judged poses").toBe(JUDGED.desktop.length + JUDGED.tablet.length);
    for (const row of pictures) {
      expect.soft(row.tilesJudged, `${row.key} tiles at or above the luma floor`).toBeGreaterThan(0);
      expect.soft(row.meanRatio, `${row.key} mean luma ratio to landed hybrid`).toBeGreaterThanOrEqual(MEAN_LUMA_RATIO[0]);
      expect.soft(row.meanRatio, `${row.key} mean luma ratio to landed hybrid`).toBeLessThanOrEqual(MEAN_LUMA_RATIO[1]);
      const band = TILE_RATIO_AT[row.key] ?? TILE_RATIO;
      expect.soft(row.tileMin, `${row.key} lowest tile luma ratio to landed hybrid (tile ${row.tileMinAt})`).toBeGreaterThanOrEqual(band[0]);
      expect.soft(row.tileMax, `${row.key} highest tile luma ratio to landed hybrid (tile ${row.tileMaxAt})`).toBeLessThanOrEqual(band[1]);
      expect.soft(row.sparkleRatio, `${row.key} sparkle share ratio to landed hybrid`).toBeGreaterThanOrEqual(SPARKLE_RATIO[0]);
      expect.soft(row.sparkleRatio, `${row.key} sparkle share ratio to landed hybrid`).toBeLessThanOrEqual(SPARKLE_RATIO[1]);
    }
  });

  run("outlines: sheet outlines in the flat diagnostic are smooth at the cusp end 6x and 11x, the fork and the bulb rim (card 211's measure)", async ({ browser }) => {
    const dir = lookDir("rough");
    const session = await openSim(browser, DESKTOP, { geometryMode: "hybrid" }, "?surfaceDiagnostic=flat");
    const frames = {} as Record<PoseId, DecodedImage>;
    for (const id of ALL) {
      await goTo(session.page, session.canvas, id);
      frames[id] = decodePng(await session.canvas.screenshot({ path: join(dir, `${id}.png`) }));
      expect(frames[id].width, `${id} flat frame width`).toBe(2880);
      expect(frames[id].height, `${id} flat frame height`).toBe(1800);
    }
    expect(session.errors, "desktop flat page errors").toEqual([]);
    await session.context.close();
    const rows = EDGE_RECTS.map(([pose, name, rect, ceiling]) => ({ pose, name, ceiling, roughness: roughness(frames[pose], rect) }));
    console.log(JSON.stringify({ case: "edge-roughness", rows }));
    expect(rows.length, "edge rectangles judged").toBe(4);
    for (const row of rows) expect.soft(row.roughness, `${row.pose} ${row.name} roughness`).toBeLessThanOrEqual(row.ceiling);
  });

  run("geometry switch: switching Geometry in the panel without a reload rebuilds hybrid as a cold load does", async ({ browser }) => {
    const dir = lookDir("hybrid");
    const session = await openSim(browser, DESKTOP, { geometryMode: "hybrid" });
    await goTo(session.page, session.canvas, "opening");
    const coldHybrid = await shoot(session.canvas, join(dir, "desktop-opening-before-switch.png"));
    const toCloud = await setGeometry(session.page, "cloud");
    await waitSwitched(session.page, "cloud");
    await session.page.waitForTimeout(1500);
    const cloudGeometry = await session.canvas.getAttribute("data-orbit3d-geometry");
    const cloudLayout = (await readLayout(session.canvas)) as Layout;
    const cloudHybridOnly = await session.canvas.evaluate((el) => ({
      hybridDrawnPoints: el.dataset.orbit3dHybridDrawnPoints ?? null, bandPoints: el.dataset.orbit3dBandPoints ?? null,
      hybridCloudPoints: el.dataset.orbit3dHybridCloudPoints ?? null, hybridCloudPointsBefore: el.dataset.orbit3dHybridCloudPointsBefore ?? null,
    }));
    await goTo(session.page, session.canvas, "opening");
    const cloudFrame = await shoot(session.canvas, join(lookDir("cloud"), "desktop-opening-after-switch.png"));
    const toHybrid = await setGeometry(session.page, "hybrid");
    await waitSwitched(session.page, "hybrid");
    await session.page.waitForTimeout(1500);
    const hybridLayout = (await readLayout(session.canvas)) as Layout;
    const hybridDrawn = (await readDrawn(session.canvas)) as Drawn;
    await goTo(session.page, session.canvas, "opening");
    const backFrame = await shoot(session.canvas, join(dir, "desktop-opening-after-round-trip.png"));
    const roundTripPixels = differingPixels(coldHybrid, backFrame);
    console.log(JSON.stringify({ case: "geometry-switch", toCloud, toHybrid, cloudGeometry, cloudLayout, cloudHybridOnly, cloudFrame: sha(cloudFrame), hybridLayout, hybridDrawn, roundTripPixels }));
    expect(toCloud.ok && toCloud.after === "cloud", "the Geometry control took the value cloud").toBe(true);
    expect(cloudGeometry, "data-orbit3d-geometry after switching to cloud").toBe("cloud");
    expect(cloudLayout, "cloud layout counters after switching to cloud").toEqual(CLOUD_LAYOUT.desktop);
    expect(cloudHybridOnly, "hybrid-only attributes (drawn points, band points, hybrid cloud points before and after) in cloud mode")
      .toEqual({ hybridDrawnPoints: null, bandPoints: null, hybridCloudPoints: null, hybridCloudPointsBefore: null });
    expect(sha(cloudFrame), "cloud opening frame sha256 after switching to cloud").toBe(CLOUD_OPENING_SHA);
    expect(toHybrid.ok && toHybrid.after === "hybrid", "the Geometry control took the value hybrid").toBe(true);
    expect.soft(hybridLayout.points, "data-orbit3d-points after switching back to hybrid").toBe(HYBRID_LAYOUT.desktop.points);
    expect.soft(hybridLayout, "hybrid layout counters after switching back to hybrid").toEqual(HYBRID_LAYOUT.desktop);
    expect.soft(hybridDrawn, "hybrid drawn counters after switching back to hybrid").toEqual(HYBRID_DRAWN.desktop);
    expect.soft(roundTripPixels, "opening pixels that differ after a hybrid to cloud to hybrid round trip").toBeLessThanOrEqual(ROUND_TRIP_PIXELS);
    expect(session.errors, "page errors").toEqual([]);
    await session.context.close();
  });

  run("frames: the hybrid opening on both tiers and, from card 217, the grazing pose just above the plane and the opaque-sheet opening, each matched on any of up to three cold loads", async ({ browser }) => {
    const desktop = await hashesOverLoads(browser, DESKTOP, { geometryMode: "hybrid" }, [
      { key: "desktop-opening", literal: HYBRID_OPENING_SHA.desktop, pose: async (page, canvas) => goTo(page, canvas, "opening") },
    ]);
    const tablet = await hashesOverLoads(browser, TABLET, { geometryMode: "hybrid" }, [
      { key: "tablet-opening", literal: HYBRID_OPENING_SHA.tablet, pose: async (page, canvas) => goTo(page, canvas, "opening") },
    ]);
    const grazing = await hashesOverLoads(browser, DESKTOP, { geometryMode: "hybrid" }, [
      { key: "desktop-justAbove", literal: HYBRID_JUST_ABOVE_SHA, pose: async (page, canvas) => tilt(page, canvas, JUST_ABOVE_ELEVATION) },
    ]);
    const opaque = await hashesOverLoads(browser, DESKTOP, { geometryMode: "hybrid", surfaceOpacity: 1 }, [
      { key: "desktop-opening-opaque", literal: HYBRID_OPAQUE_OPENING_SHA, pose: async (page, canvas) => goTo(page, canvas, "opening") },
    ]);
    const reads = { ...desktop, ...tablet, ...grazing, ...opaque };
    console.log(JSON.stringify({ case: "frames-over-loads", reads }));
    for (const [key, literal] of [["desktop-opening", HYBRID_OPENING_SHA.desktop], ["tablet-opening", HYBRID_OPENING_SHA.tablet], ["desktop-justAbove", HYBRID_JUST_ABOVE_SHA], ["desktop-opening-opaque", HYBRID_OPAQUE_OPENING_SHA]]) {
      expect(reads[key].length, `${key} cold loads read`).toBeGreaterThan(0);
      expect(reads[key].length, `${key} cold loads read`).toBeLessThanOrEqual(HYBRID_HASH_LOADS);
      expect.soft(reads[key], `${key} frame sha256 on any of up to ${HYBRID_HASH_LOADS} cold loads`).toContain(literal);
    }
  });
});
