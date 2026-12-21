import { test, expect, type Browser, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { decodePng, type DecodedImage } from "./harness/frame.ts";

// AUTOMETTA-CONTRACT-BEGIN card=docs/stages/219-hybrid-roots.md
const contract = process.env.HYBRID_219 === "1" ? test : test.skip;

const SLUG = "logistic-mandelbrot";
const DESKTOP: BrowserContextOptions = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const TABLET: BrowserContextOptions = { viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
type Tier = "desktop" | "tablet";
const TIERS: [Tier, BrowserContextOptions][] = [["desktop", DESKTOP], ["tablet", TABLET]];
const GRID: Record<Tier, number> = { desktop: 768, tablet: 512 };

// ---------------------------------------------------------------- mesh truth
// The sheet mesh is read by wrapping the served mesh builder: the module text
// is fetched, `export function buildOrbitSurface(` renamed, and a wrapper that
// keeps every mesh it returns exported in its place. Nothing on disk changes.
const HOOK_SITE = "export function buildOrbitSurface(";
type Mesh = { width: number; height: number; builds: number; positions: Float32Array; periods: Float32Array; ranks: Float32Array; indices: Uint32Array; normals: Float32Array };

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
// p and q, p dividing q. The child (q) must carry its own cycle there: its
// heights, sorted, are matched in order to the sorted real parts of an exact
// q-cycle at that c, and the worst height error is the reading. Where a seam
// lands on a grid corner the child has two vertices per rank there; each set
// (in vertex order) is judged on its own. Positions
// within ROOT_EXCLUSION cells of a root of their periods are not judged (at
// the root the two cycles meet); every seam must lie within SEAM_REACH cells
// of a listed root.
const ROOT_EXCLUSION = 2;
const SEAM_REACH = 24;
const OWN_CYCLE_TOLERANCE = 0.02;
const MAX_SEAMS_OFF_OWN_CYCLE = 0;
const MIN_SEAMS_JUDGED: Record<Tier, number> = { desktop: 400, tablet: 300 };
// 1b: at each root of TIP_ROOTS a child vertex within TIP_RADIUS cells of the
// root carries, at every rank, a height within TIP_HEIGHT of the parent
// cycle's real parts at the root.
const TIP_RADIUS = 0.05;
const TIP_HEIGHT = 0.005;
const TIP_ROOTS = ROOTS.filter(([p, q, , re, im]) => !(
  (p === 1 && q === 7 && Math.abs(re - 0.367375) < 1e-6) || (p === 1 && q === 8) || (p === 4 && q === 8 && re > 0) || im < 0));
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
function seamTruth(mesh: Mesh, roots: { p: number; q: number; re: number; im: number }[]) {
  let judged = 0, off = 0, orphans = 0, nearRoot = 0, worstJudged = 0;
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
    const cycles = exactCycles(seam.q, cr, ci);
    let error = 0;
    for (const layer of seam.child) {
      const heights = layer.map(([, h]) => h).sort((a, b) => a - b);
      let best = Infinity;
      for (const cycle of cycles) best = Math.min(best, orderedMatch(heights, cycle.re.map(clipHeight)));
      error = Math.max(error, best);
    }
    worstJudged = Math.max(worstJudged, Number.isFinite(error) ? error : 99);
    if (!(error <= OWN_CYCLE_TOLERANCE)) {
      off += 1;
      if (offSamples.length < 4) offSamples.push({ p: seam.p, q: seam.q, c: [+cr.toFixed(5), +ci.toFixed(5)], error: Number.isFinite(error) ? +error.toFixed(4) : null, cells: +distance.toFixed(2) });
    }
  }
  return { seams: seams.length, nearRoot, judged, off, orphans, worstJudged: +worstJudged.toFixed(5), offSamples };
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
// Card 215's cloud literals, unchanged by this card.
const CLOUD_LAYOUT: Record<Tier, Layout> = {
  desktop: { points: "17447088", slots: "2180886", visiblePoints: "17389214", detailBaseSlots: "1045353", detailPoints: "9084264", mainBoundBytes: "267610368", detailBoundBytes: "290696448" },
  tablet: { points: "2537680", slots: "317210", visiblePoints: "2517500", detailBaseSlots: "81537", detailPoints: "1885384", mainBoundBytes: "20873472", detailBoundBytes: "60332288" },
};
// Hybrid layout: card 215's literals, unchanged by this card.
const HYBRID_LAYOUT: Record<Tier, Layout> = {
  desktop: { points: "12007064", slots: "1500883", visiblePoints: "12003713", detailBaseSlots: "777716", detailPoints: "5785336", mainBoundBytes: "199095296", detailBoundBytes: "185130752" },
  tablet: { points: "1820896", slots: "227612", visiblePoints: "1813082", detailBaseSlots: "33258", detailPoints: "1554832", mainBoundBytes: "8514048", detailBoundBytes: "49754624" },
};
// What hybrid draws: card 215's literals except the triangle counts, which are
// the reference build's (216 pinned 788348 and 550209).
type Drawn = { hybridDrawnPoints: string; triangles: string; hybridCloudPoints: string; bandPoints: string };
const HYBRID_DRAWN: Record<Tier, Drawn> = {
  desktop: { hybridDrawnPoints: "11527863", triangles: "788588", hybridCloudPoints: "3978528", bandPoints: "306984" },
  tablet: { hybridDrawnPoints: "1609430", triangles: "550441", hybridCloudPoints: "397424", bandPoints: "130832" },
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

// Installs the mesh hook before the page loads. A missing hook site does not
// throw inside the route (which would only stall the build); the test reads
// `state.site` after the load instead.
async function hookMesh(page: Page, state: { site: boolean | null }) {
  await page.route(/\/src\/app\/orbitSurface\.ts(\?.*)?$/, async (route) => {
    const response = await route.fetch();
    let body = await response.text();
    state.site = body.includes(HOOK_SITE);
    if (!state.site) { await route.fulfill({ response, body }); return; }
    body = body.replace(HOOK_SITE, "function __contractBuildOrbitSurface(");
    body += `
export function buildOrbitSurface(cells, jump, options) {
  const mesh = __contractBuildOrbitSurface(cells, jump, options);
  (globalThis.__contractMeshes ??= []).push({ mesh, width: cells.width, height: cells.height });
  return mesh;
}
`;
    await route.fulfill({ response, body, headers: { ...response.headers(), "content-length": String(Buffer.byteLength(body)) } });
  });
}
async function readMesh(page: Page): Promise<Mesh | null> {
  const meta = await page.evaluate(() => {
    const list = (globalThis as unknown as { __contractMeshes?: { mesh: Record<string, ArrayBufferView>; width: number; height: number }[] }).__contractMeshes ?? [];
    if (list.length === 0) return null;
    const last = list[list.length - 1];
    const b64 = (a: ArrayBufferView) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, Array.from(u.subarray(i, i + 0x8000))); return btoa(s); };
    const fields: Record<string, string> = {};
    for (const k of ["positions", "periods", "ranks", "indices", "normals"]) fields[k] = b64(last.mesh[k]);
    (globalThis as unknown as { __contractFields: Record<string, string> }).__contractFields = fields;
    return { builds: list.length, width: last.width, height: last.height };
  });
  if (!meta) return null;
  const field = async (k: string) => {
    const bytes = Buffer.from(await page.evaluate((key) => (globalThis as unknown as { __contractFields: Record<string, string> }).__contractFields[key], k), "base64");
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  };
  return {
    ...meta,
    positions: new Float32Array(await field("positions")), periods: new Float32Array(await field("periods")),
    ranks: new Float32Array(await field("ranks")), indices: new Uint32Array(await field("indices")), normals: new Float32Array(await field("normals")),
  };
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

test.describe("219 hybrid roots", () => {
  contract("case 1: mesh truth at the roots, desktop and tablet: seams carry the child's own cycle, the child reaches the parent at each root, normals point up, the topology stays whole, and the cold-load counters", async ({ browser }) => {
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
    const control = topology(CONTROL_MESH);
    expect({ duplicates: control.duplicates, overused: control.overused, tJunctions: control.tJunctions }, "topology reader on the control mesh").toEqual(CONTROL_EXPECTED);

    const rows: Record<string, unknown>[] = [];
    for (const [tier, options] of TIERS) {
      const hook = { site: null as boolean | null };
      const session = await openSim(browser, options, { geometryMode: "hybrid" }, "", (page) => hookMesh(page, hook));
      await session.page.waitForTimeout(1500);
      const layout = (await readLayout(session.canvas)) as Layout;
      const drawn = (await readDrawn(session.canvas)) as Drawn;
      expect(hook.site, `${tier} mesh hook: the served mesh builder still has "${HOOK_SITE}"`).toBe(true);
      const mesh = await readMesh(session.page);
      expect(mesh, `${tier} mesh hook: at least one mesh captured`).not.toBeNull();
      expect(session.errors, `${tier} hybrid page errors`).toEqual([]);
      await session.context.close();
      expect([mesh!.width, mesh!.height], `${tier} mesh grid`).toEqual([GRID[tier], GRID[tier]]);
      const seams = seamTruth(mesh!, ROOTS.map(([p, q, , re, im]) => ({ p, q, re, im })));
      const tipRows = tips(mesh!, TIP_ROOTS.map(([p, q, , re, im]) => ({ p, q, re, im })));
      const normals = normalSigns(mesh!);
      const topo = topology(mesh!);
      const row = { tier, builds: mesh!.builds, seams, tips: tipRows, normals, topology: topo, layout, drawn };
      rows.push(row);
      console.log(JSON.stringify({ case: "mesh-row", ...row }));

      expect.soft(seams.orphans, `${tier} 1a: seam positions farther than ${SEAM_REACH} cells from every listed root of their periods`).toBe(0);
      expect.soft(seams.judged, `${tier} 1a: seam positions judged (more than ${ROOT_EXCLUSION} cells from their root)`).toBeGreaterThanOrEqual(MIN_SEAMS_JUDGED[tier]);
      expect.soft(seams.off, `${tier} 1a: seam positions where the child sheet's heights are more than ${OWN_CYCLE_TOLERANCE} from its own exact cycle`).toBeLessThanOrEqual(MAX_SEAMS_OFF_OWN_CYCLE);
      for (const t of tipRows) {
        expect.soft(t.parentFound, `${tier} 1b: parent cycle found at root ${t.root}`).toBe(true);
        expect.soft(t.tipGap !== null && t.tipGap <= TIP_HEIGHT, `${tier} 1b: at root ${t.root} a child vertex within ${TIP_RADIUS} cell carries the parent's heights within ${TIP_HEIGHT} (nearest child vertex ${t.nearestCells} cells, gap ${t.tipGap})`).toBe(true);
      }
      expect.soft(normals.mixed, `${tier} 1c: triangles whose vertex normals have mixed-sign vertical components`).toBeLessThanOrEqual(MAX_MIXED_NORMAL_TRIANGLES);
      expect.soft(normals.down, `${tier} 1c: vertex normals pointing down`).toBeLessThanOrEqual(MAX_DOWN_NORMALS);
      expect.soft(topo.duplicates, `${tier} 1d: duplicate triangles`).toBe(0);
      expect.soft(topo.overused, `${tier} 1d: edges used by more than two triangles`).toBe(0);
      expect.soft(topo.tJunctions, `${tier} 1d: T-junctions (a same-sheet vertex inside an open edge)`).toBe(0);
      expect.soft(Number(drawn.triangles), `${tier} 1d: data-orbit3d-triangles against the captured mesh`).toBe(topo.triangles);
      expect.soft(layout.points, `${tier} data-orbit3d-points`).toBe(HYBRID_LAYOUT[tier].points);
      expect.soft(layout, `${tier} hybrid layout counters`).toEqual(HYBRID_LAYOUT[tier]);
      expect.soft(drawn, `${tier} hybrid drawn points, triangles, cloud points and band points`).toEqual(HYBRID_DRAWN[tier]);
      expect.soft(Number(layout.mainBoundBytes) + Number(layout.detailBoundBytes), `${tier} main plus detail bound bytes against points times ${BYTES_PER_POINT}`).toBe(Number(layout.points) * BYTES_PER_POINT);
    }
    console.log(JSON.stringify({ case: "mesh", tiers: rows.length }));
    expect(rows.length, "tiers read").toBe(2);
  });
});
// AUTOMETTA-CONTRACT-END
