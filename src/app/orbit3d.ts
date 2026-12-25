import {
  DEFAULT_SAMPLE_COUNT,
  DEFAULT_WARMUP_ITERATIONS,
  ESCAPED,
  IM_MAX,
  IM_MIN,
  RE_MAX,
  RE_MIN,
  SAMPLE_CLIP,
  cellCoordinate,
  sampleAttractorCell,
  type AttractorCellMeasure,
} from "../sims/logistic-mandelbrot/model.ts";
import { bakedFileFor } from "./bakedManifest.ts";
import {
  POINT_BUDGETS,
  gpuPointBudgetFor,
} from "./orbitPointBudgets.ts";
import { resolveOrbitRefinement } from "./orbitRefinement.ts";
export { REFINE_BUDGET_FRACTION } from "./orbitRefinement.ts";
import {
  OrbitSampler,
  boundaryDistanceField,
  buildGpuOrbitCloud,
  readRefineJobs,
  reservoirSlot,
  type OrbitCloudBuffers,
  type OrbitMetadataResult,
  type OrbitRefineJobReadout,
} from "./orbitSampler.ts";
import {
  isRefineCandidate,
  refinePointWeight,
  refinementRowBudget,
  splitLevelRows,
  subCellCentres,
} from "./orbitRefineLevels.ts";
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
  orbitSurfaceDiagnosticMode,
  ORBIT_SURFACE_MAX_HEIGHT_JUMP,
  type OrbitSurfaceDiagnosticMode,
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
import { INSIDE_OUT_GLSL } from "./orbitColour.ts";
import {
  blurredMaskDistance,
  componentBoundaryDistance,
  continueCycle,
  continueCycleBranch,
} from "./hybridEdge.ts";
import {
  appendOrbitBulbSheets,
  type OrbitBulbMeshResult,
} from "./orbitBulbs.ts";
import {
  HYBRID_DETAIL_SAMPLE_COUNT,
  ORBIT_CYCLE_SELECTOR_GLSL,
  applyHybridFixedDetail,
} from "./orbitHybridDetail.ts";
import {
  SlotPacker,
  admissionOrder,
  distinctPointCount,
  estimatePackedRowsPerCell,
} from "./orbitPacking.ts";
import { cycleHierarchy } from "./orbitHierarchy.ts";
import { deriveQuantizedCentres } from "./prebakedCentre.ts";

const POINT_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec3 a_position;
in float a_period;
in float a_centre;
in float a_boundary;
in float a_weight;
// Orbit sample index of the point within its cell (0..sampleCount-1). A
// packed live cloud stores each cell's distinct points once and submits every
// row, so Plotted iterations hides rows here; a row nothing occupies carries
// sampleCount and is never drawn. Stacked clouds (prebaked, hybrid fallback)
// bind a constant 0 and keep their draw-range prefix instead.
in float a_sampleIndex;
// May be fractional: the row the Cascade reveal is adding is lit by the
// fraction, so a layer swells in instead of landing.
uniform float u_visibleIterations;
// While a build's points are arriving: x is the share of points fully in, y
// the share that have begun. Both zero once the cloud is whole.
uniform vec2 u_arrival;
// 1 for a stacked cloud, whose period-q cell lands sampleCount/q coincident
// samples on each sheet dot; 0 for a packed cloud, where nothing stacks.
uniform float u_stackedEnergy;
uniform mat4 u_viewProjection;
uniform float u_pointSize;
uniform float u_cameraZoomOffset;
uniform int u_colourMode;
uniform sampler2D u_palette;
uniform float u_phase;
uniform float u_paletteReverse;
uniform float u_cycleBands;
uniform float u_sampleCount;
uniform float u_markerRe;
uniform float u_fanActive;
uniform float u_drawDensity;
uniform float u_cellCount;
uniform float u_boundaryDetailBaseCellCount;
uniform float u_boundaryDetailOpacity;
uniform float u_hybridMode;
uniform float u_edgeGlow;
uniform float u_zoomGrowth;
// 1 when the live hybrid cloud carries the fixed bulb detail: chaotic points
// keep their dissolve as energy only, and a cycle longer than its slot is
// kept or dropped by its c.
uniform float u_fixedDetailLayout;
// Prebaked clouds upload quantized attributes (u16 positions over the
// sampler domain, u8 periods) as normalized ints; these remap them back.
// Live builds upload raw floats and set offset 0 / scale 1.
uniform vec3 u_posOffset;
uniform vec3 u_posScale;
uniform float u_periodScale;
out vec3 v_colour;
out vec3 v_cycleHue;
out float v_fanGlow;
out float v_sliceGlow;
out float v_markerGlow;
out float v_selfGlow;
out float v_energy;
out float v_beamGain;
out float v_spread;
${INSIDE_OUT_GLSL}
${ORBIT_CYCLE_SELECTOR_GLSL}
// How much of its intensity a splat keeps while it grows with zoom. A flux
// exponent of 2.0 is exact conservation: a splat twice as wide is a quarter
// as bright per pixel, so the light the sheet emits is the same whatever the
// camera distance. The growth exponent itself is u_zoomGrowth * 0.5: the
// square-root growth card 92 settled on at 1, constant size at 0.
const float POINT_FLUX_EXPONENT = 2.0;

// A point's place in the arrival order, 0 to 1: an integer hash of its own
// index, so the order follows nothing in the picture.
float arrivalOrder(int index) {
  uint x = uint(index);
  x ^= x >> 16;
  x *= 0x7feb352du;
  x ^= x >> 15;
  x *= 0x846ca68bu;
  x ^= x >> 16;
  return float(x >> 8) / 16777216.0;
}

// Categorical hues for periods 1..7 drawn from the repo's ramp language
// (viridis teal/green, twilight blue/violet, plasma rose, amber, ice cyan);
// periods above seven reuse the wheel. Every hue is softened toward white in
// main() so additive stacking saturates gracefully instead of clipping.
vec3 periodHue(int p) {
  int index = (p - 1) % 7;
  if (index == 0) return vec3(0.129, 0.569, 0.549);
  if (index == 1) return vec3(0.255, 0.431, 0.686);
  if (index == 2) return vec3(0.800, 0.278, 0.471);
  if (index == 3) return vec3(0.933, 0.612, 0.094);
  if (index == 4) return vec3(0.165, 0.863, 0.863);
  if (index == 5) return vec3(0.369, 0.788, 0.384);
  return vec3(0.549, 0.314, 0.745);
}

void main() {
  // Squared, here and for the arrival ramp: the tone map ends in a gamma, so
  // light on screen rises evenly when the energy rises as a square.
  float presence = clamp(u_visibleIterations - a_sampleIndex, 0.0, 1.0);
  presence *= presence;
  if (u_arrival.y > u_arrival.x) {
    float ramp = clamp(
      (u_arrival.y - arrivalOrder(gl_VertexID)) / (u_arrival.y - u_arrival.x),
      0.0,
      1.0
    );
    presence *= ramp * ramp;
  }
  if (presence <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  vec3 position = u_posOffset + a_position * u_posScale;
  float centre = u_posOffset.z + a_centre * u_posScale.z;
  float period = a_period * u_periodScale;
  vec3 world = vec3(
    (position.x + 0.5) * 0.78,
    position.z * 0.56,
    position.y * 0.85
  );
  // Mode 1 hides every periodic point; mode 2 hides only what the build
  // weighted to zero, each periodic point having kept one minus the coverage
  // of the sheet of its own period drawn over its c.
  if (u_hybridMode > 1.5 ? a_weight <= 0.0 : (u_hybridMode > 0.5 && period > 0.5)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  // Density culls whole slots: the layout is sample-major (u_cellCount slots
  // per row), so the slot index is the vertex id modulo the slot count, and
  // hashing it gives a spatially fair, frame-stable keep set. A stacked slot
  // is one cell, so every sample of a c-value goes together. A packed slot
  // holds several periodic cells, each with all of its distinct points in
  // the same slot, so culling per slot still keeps every kept cell's orbit
  // whole and drops whole cells, never single points of a cycle. The fixed
  // layout stores a cycle longer than a slot across several slots, all at
  // one c, so those rows are selected by their c instead.
  float cellId = mod(float(gl_VertexID), max(u_cellCount, 1.0));
  float cellSelector = u_fixedDetailLayout > 0.5 && period > u_sampleCount + 0.5
    ? orbitCycleSelector(a_position.xy)
    : fract(sin(cellId * 12.9898) * 43758.5453);
  float dissolveDensity = u_hybridMode > 0.5 && u_fixedDetailLayout < 0.5 && period < 0.5
    ? a_weight
    : 1.0;
  if (cellSelector > u_drawDensity * dissolveDensity) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  gl_Position = u_viewProjection * vec4(world, 1.0);

  float height = clamp((position.z + 2.0) * 0.25, 0.0, 1.0);
  v_selfGlow = 0.0;
  v_cycleHue = vec3(0.0);
  // In a stacked cloud a period-q cell lands sampleCount/q coincident samples
  // on each sheet dot, so additive stacking would brighten with the
  // sample-count setting. Scaling per-point energy by q/sampleCount keeps
  // each distinct sheet location at baseline brightness in every colour
  // mode; chaotic cells (no period) have distinct samples and keep full
  // energy. A packed cloud stores each distinct location once, so its points
  // carry full energy and the summed light per location is unchanged.
  float stackedEnergy = period > 0.5
    ? clamp(period / max(u_sampleCount, 1.0), 0.02, 1.0)
    : 1.0;
  v_energy = mix(1.0, stackedEnergy, u_stackedEnergy);
  v_beamGain = period > 0.5 ? 1.5 : 1.0;
  // Refined sub-cell points carry a fractional weight so the refinement pass
  // raises local resolution without raising local brightness.
  float boundaryDetailOpacity = cellId >= u_boundaryDetailBaseCellCount
    ? u_boundaryDetailOpacity
    : 1.0;
  v_energy *= a_weight * boundaryDetailOpacity * presence;
  if (u_colourMode == 0) {
    int p = int(period + 0.5);
    vec3 hue = p <= 0 ? vec3(0.44, 0.47, 0.53) : periodHue(p);
    v_colour = mix(hue, vec3(1.0), 0.2) * 1.1;
  } else if (u_colourMode == 1) {
    // Inside-out: the point's height distance from its column's centre
    // height, mirrored, so the shared signed phase carries each band out of
    // the centre upward and downward along the sheets. Reverse is already in
    // the phase sign, so it is not applied again here. Every bounded cell has
    // a centre, so the chaotic band is coloured like the sheets.
    vec3 hue = texture(
      u_palette,
      vec2(spreadPaletteCoordinate(position.z, centre, u_cycleBands, u_phase), 0.5)
    ).rgb;
    v_colour = mix(vec3(0.44, 0.47, 0.53), hue * 1.1, 0.85);
    v_cycleHue = hue;
  } else if (u_colourMode == 3) {
    // Periodic sheets carry a softer version of the cycling palette, while
    // the chaotic band and unresolved fringe keep the full colour and glow.
    float complexity = period > 0.5 ? 0.0 : 1.0;
    // The height offset sends each colour upward through the cloud as the
    // phase advances. It vanishes at z = 0, keeping the boundary phase aligned.
    float band = -a_boundary * u_cycleBands - position.z * u_cycleBands / 3.0;
    if (u_paletteReverse > 0.5) band = -band;
    vec3 hue = texture(u_palette, vec2(fract(band + u_phase), 0.5)).rgb;
    vec3 steady = vec3(0.44, 0.47, 0.53);
    vec3 cycling = hue * 1.1;
    v_colour = mix(mix(steady, cycling, 0.85), cycling, complexity);
    // The beam borrows the cycling palette colour even over the softer bulb
    // cells, so a sweep through cycle mode lights everything in cycle colours.
    v_cycleHue = hue;
    v_selfGlow = complexity * 1.25;
  } else {
    float offAxis = clamp(abs(position.y), 0.0, 1.0);
    vec3 low = vec3(0.08, 0.38, 0.92);
    vec3 high = vec3(1.0, 0.35, 0.12);
    v_colour = mix(low, high, height) * mix(1.35, 0.82, offAxis);
  }

  // Nascent glow for the outermost structure: a_boundary runs 0 at the
  // escape boundary to 1 deep inside the set, so the cube pulls the halo in
  // tight around the filaments and cascade tails while interior sheets stay
  // matte. Scaled by the user's edge-glow setting, resolved per frame.
  float edge = 1.0 - clamp(a_boundary, 0.0, 1.0);
  v_selfGlow += u_edgeGlow * edge * edge * edge;

  v_sliceGlow = 1.0 - smoothstep(0.0, 0.025, abs(position.y));

  // The real-axis tracer leaves a tapered wake through the complex c-plane.
  // Points farther behind the moving front spread farther from Im(c)=0,
  // revealing the off-axis continuation without generating new geometry.
  float age = position.x - u_markerRe;
  float behindFront = smoothstep(-0.02, 0.04, age);
  float wake = 1.0 - smoothstep(0.55, 1.8, age);
  float reach = min(1.48, 0.04 + max(age, 0.0) * 0.9);
  float lateral = 1.0 - smoothstep(max(0.0, reach - 0.16), reach, abs(position.y));
  float rim = 1.0 - smoothstep(0.035, 0.13, abs(abs(position.y) - reach));
  float front = (1.0 - smoothstep(0.015, 0.06, abs(age)))
    * (1.0 - smoothstep(0.03, 0.14, abs(position.y)));
  // Light every Im(c) depth at the active Re(c), forming a full orbit slice.
  v_markerGlow = u_fanActive
    * (1.0 - smoothstep(0.006, 0.025, abs(age)));
  float baseSize = u_pointSize
    * mix(1.0, 5.5, v_markerGlow)
    * mix(1.0, 1.25, min(v_selfGlow, 1.0));
  // clip.w is eye-space depth. Referencing the same pose at the opening
  // distance preserves every original splat when no zoom has been applied.
  float depthScale = 1.0 + u_cameraZoomOffset / max(gl_Position.w, 0.05);
  // Samples are denser than the pixel grid at the opening distance, so a
  // splat already overlaps its neighbours there. Growing it linearly with the
  // magnification holds that overlap ratio fixed, which is invisible while
  // the splat is a dot and reads as a blur kernel once the same ratio means
  // 32 px. Growing with a sub-linear exponent closes the gaps the
  // magnification opens while keeping the splat a small multiple of the
  // sample pitch; at u_zoomGrowth 0 the splat never grows and the lattice
  // shows instead.
  float unzoomedSize = clamp(baseSize, 1.8, 32.0);
  float sizedPoint = clamp(
    baseSize * pow(max(1.0, depthScale), u_zoomGrowth * 0.5),
    1.8,
    32.0
  );
  gl_PointSize = sizedPoint;
  // A splat is a fixed quantity of light. Under additive blending, holding
  // its peak intensity while its footprint grows multiplies what the sheet
  // emits by the footprint area, and that, not the sample pitch, is what
  // saturated the near face at the zoom clamp. Spreading the same flux over
  // the larger footprint fills the gaps out of light the splat already had.
  float footprintGain = max(1.0, sizedPoint / unzoomedSize);
  v_spread = pow(footprintGain, -POINT_FLUX_EXPONENT);
  v_fanGlow = u_fanActive
    * max(front, behindFront * wake * max(lateral * 0.3, rim * 0.8));
}
`;

/**
 * The light one point splat adds, summed over its sprite and measured in
 * sprite areas, for one radial term of POINT_FRAGMENT_SHADER (a term is
 * 1 - smoothstep(inner, outer, radius)). A sheet lit as the limit of a dense
 * cloud needs each term's total, where a point needs its profile.
 */
function splatIntegral(inner: number, outer: number): number {
  const steps = 4000;
  let sum = 0;
  for (let step = 0; step < steps; step += 1) {
    const radius = (step + 0.5) / steps * 0.5;
    const t = Math.min(1, Math.max(0, (radius - inner) / (outer - inner)));
    sum += (1 - t * t * (3 - 2 * t)) * radius;
  }
  return 2 * Math.PI * sum * (0.5 / steps);
}
const SPLAT_HAZE = splatIntegral(0.08, 0.5);
const SPLAT_CORE = splatIntegral(0.035, 0.25);
const SPLAT_SPARKLE = splatIntegral(0, 0.09);
// One point's total light per term of POINT_FRAGMENT_SHADER: its radial
// weights (pointLight's colour, haze tint and sparkle, selfLight, sliceLight)
// times the splat integrals above. The weights must follow that shader.
const SPLAT_LIGHT_COLOUR = (SPLAT_HAZE * 0.026 + SPLAT_CORE * 0.046).toFixed(7);
const SPLAT_LIGHT_HAZE = (SPLAT_HAZE * 0.008).toFixed(7);
const SPLAT_LIGHT_SPARKLE = (SPLAT_SPARKLE * 0.024).toFixed(7);
const SPLAT_LIGHT_SELF =
  (SPLAT_HAZE * 0.09 + SPLAT_CORE * 0.13 + SPLAT_SPARKLE * 0.09).toFixed(7);
const SPLAT_LIGHT_SLICE = (SPLAT_HAZE * 0.02 + SPLAT_CORE * 0.025).toFixed(7);

const SURFACE_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec3 a_position;
in vec3 a_normal;
in float a_period;
in float a_centre;
in float a_boundary;
in float a_rank;
uniform mat4 u_viewProjection;
uniform vec2 u_gridSize;
uniform int u_colourMode;
uniform sampler2D u_palette;
uniform float u_phase;
uniform float u_paletteReverse;
uniform float u_cycleBands;
// May be fractional, as in the point shader: the sheet rank the Cascade
// reveal is adding is lit by the fraction.
uniform float u_visibleIterations;
uniform float u_markerRe;
uniform float u_fanActive;
out vec3 v_world;
out vec3 v_normal;
out vec3 v_colour;
out vec3 v_cycleHue;
out float v_fanGlow;
out float v_markerGlow;
// The vertex's place on the sample lattice, where the outline field is read.
out vec2 v_grid;
// Height, centre height, boundary distance and Im(c), then the period: what
// the fragment stage needs to colour the sheet per fragment the way the point
// shader colours a point.
out vec4 v_sheet;
out float v_period;
// How much of its layer's energy the Cascade reveal has shown, 0 to 1. Flat,
// so a whole layer is exactly 1 on every fragment.
flat out float v_layer;
${INSIDE_OUT_GLSL}
vec3 periodHue(int p) {
  int index = (p - 1) % 7;
  if (index == 0) return vec3(0.129, 0.569, 0.549);
  if (index == 1) return vec3(0.255, 0.431, 0.686);
  if (index == 2) return vec3(0.800, 0.278, 0.471);
  if (index == 3) return vec3(0.933, 0.612, 0.094);
  if (index == 4) return vec3(0.165, 0.863, 0.863);
  if (index == 5) return vec3(0.369, 0.788, 0.384);
  return vec3(0.549, 0.314, 0.745);
}

void main() {
  v_layer = clamp(u_visibleIterations - a_rank, 0.0, 1.0);
  v_layer *= v_layer;
  if (v_layer <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    v_world = vec3(0.0);
    v_normal = vec3(0.0, 1.0, 0.0);
    v_colour = vec3(0.0);
    v_fanGlow = 0.0;
    v_markerGlow = 0.0;
    v_grid = vec2(0.0);
    v_sheet = vec4(0.0);
    v_period = 0.0;
    return;
  }

  float middleRow = floor(u_gridSize.y * 0.5);
  float axisOffset = a_position.y - middleRow;
  float cIm = -1.0 + ((a_position.y + 0.5) / max(u_gridSize.y, 1.0)) * 2.0;
  // Rows beside the real-axis row interpolate to it, as the sampler does.
  if (abs(axisOffset) < 1.0) {
    float neighbourRow = middleRow + (axisOffset < 0.0 ? -1.0 : 1.0);
    cIm = abs(axisOffset) < 0.001
      ? 0.0
      : abs(axisOffset) * (-1.0 + ((neighbourRow + 0.5) / max(u_gridSize.y, 1.0)) * 2.0);
  }
  vec2 c = vec2(
    -2.0 + ((a_position.x + 0.5) / max(u_gridSize.x, 1.0)) * 3.0,
    cIm
  );
  v_world = vec3((c.x + 0.5) * 0.78, a_position.z * 0.56, c.y * 0.85);
  v_sheet = vec4(a_position.z, a_centre, a_boundary, c.y);
  v_period = a_period;
  v_normal = normalize(vec3(
    a_normal.x * max(u_gridSize.x, 1.0) / (3.0 * 0.78),
    a_normal.z / 0.56,
    a_normal.y * max(u_gridSize.y, 1.0) / (2.0 * 0.85)
  ));
  gl_Position = u_viewProjection * vec4(v_world, 1.0);

  float height = clamp((a_position.z + 2.0) * 0.25, 0.0, 1.0);
  v_cycleHue = vec3(0.0);
  if (u_colourMode == 0) {
    v_colour = mix(periodHue(int(a_period + 0.5)), vec3(1.0), 0.2) * 1.1;
  } else if (u_colourMode == 1) {
    vec3 hue = texture(
      u_palette,
      vec2(spreadPaletteCoordinate(a_position.z, a_centre, u_cycleBands, u_phase), 0.5)
    ).rgb;
    v_colour = mix(vec3(0.44, 0.47, 0.53), hue * 1.1, 0.85);
    v_cycleHue = hue;
  } else if (u_colourMode == 3) {
    float band = -a_boundary * u_cycleBands - a_position.z * u_cycleBands / 3.0;
    if (u_paletteReverse > 0.5) band = -band;
    vec3 cycling = texture(u_palette, vec2(fract(band + u_phase), 0.5)).rgb;
    v_colour = mix(mix(vec3(0.44, 0.47, 0.53), cycling, 0.85), cycling, step(a_period, 0.5));
    v_cycleHue = cycling;
  } else {
    float offAxis = clamp(abs(c.y), 0.0, 1.0);
    v_colour = mix(vec3(0.08, 0.38, 0.92), vec3(1.0, 0.35, 0.12), height)
      * mix(1.35, 0.82, offAxis);
  }

  float age = c.x - u_markerRe;
  float behindFront = smoothstep(-0.02, 0.04, age);
  float wake = 1.0 - smoothstep(0.55, 1.8, age);
  float reach = min(1.48, 0.04 + max(age, 0.0) * 0.9);
  float lateral = 1.0 - smoothstep(max(0.0, reach - 0.16), reach, abs(c.y));
  float rim = 1.0 - smoothstep(0.035, 0.13, abs(abs(c.y) - reach));
  float front = (1.0 - smoothstep(0.015, 0.06, abs(age)))
    * (1.0 - smoothstep(0.03, 0.14, abs(c.y)));
  v_fanGlow = u_fanActive
    * max(front, behindFront * wake * max(lateral * 0.3, rim * 0.8));
  v_markerGlow = u_fanActive * (1.0 - smoothstep(0.006, 0.025, abs(age)));
  v_grid = a_position.xy;
}
`;

const SURFACE_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec3 u_cameraPosition;
uniform float u_opacity;
uniform int u_opaqueMode;
uniform int u_diagnosticMode;
uniform float u_cycleBeam;
in vec3 v_world;
in vec3 v_normal;
in vec3 v_colour;
in vec3 v_cycleHue;
in float v_fanGlow;
in float v_markerGlow;
in vec2 v_grid;
in vec4 v_sheet;
in float v_period;
flat in float v_layer;
out vec4 outColor;
// The share of the sheets' energy a build's opening fade still holds back;
// zero once they are whole.
uniform float u_arrivalDim;
uniform highp int u_colourMode;
uniform sampler2D u_palette;
uniform float u_phase;
uniform float u_paletteReverse;
uniform float u_cycleBands;
// Cloud points per unit of world c-plane area, times one pixel's solid angle,
// times a splat's area in pixels: the splats a pixel would collect from a
// face-on sheet at unit distance.
uniform float u_cloudLightScale;
uniform float u_openingDistance;
uniform float u_edgeGlow;
// The sheet's signed outline distance in lattice cells (positive inside), one
// texel per coarse cell.
uniform highp sampler2D u_edgeField;
uniform float u_edgeFeatherPx;
// Sheets above this period are bulbs meshed to their own outline, which the
// shared mesh's outline field does not describe.
uniform float u_ownOutlinePeriod;
${INSIDE_OUT_GLSL}

// The outline field through a cubic B-spline, so its zero is a smooth curve
// at any magnification: four bilinear taps weighted to the sixteen texels.
float edgeFieldAt(vec2 texel) {
  vec2 size = vec2(textureSize(u_edgeField, 0));
  vec2 p = texel - 0.5;
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 f2 = f * f;
  vec2 f3 = f2 * f;
  vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0;
  vec2 w1 = (3.0 * f3 - 6.0 * f2 + 4.0) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1;
  vec2 g1 = w2 + w3;
  vec2 h0 = (i - 0.5 + w1 / g0) / size;
  vec2 h1 = (i + 1.5 + w3 / g1) / size;
  return g0.y * (g0.x * texture(u_edgeField, vec2(h0.x, h0.y)).r
      + g1.x * texture(u_edgeField, vec2(h1.x, h0.y)).r)
    + g1.y * (g0.x * texture(u_edgeField, vec2(h0.x, h1.y)).r
      + g1.x * texture(u_edgeField, vec2(h1.x, h1.y)).r);
}

// The mesh reaches past the sheet's outline; the outline itself is cut here,
// feathered over a fixed width in pixels.
float edgeCutCoverage() {
  float field = edgeFieldAt(v_grid + 0.5);
  float cellsPerPixel = max(length(vec2(dFdx(field), dFdy(field))), 1e-6);
  float halfWidth = cellsPerPixel * u_edgeFeatherPx * 0.5;
  return smoothstep(-halfWidth, halfWidth, field);
}

// 1 is the strict area law, under which a sheet dims with the square of the
// approach and is nearly black at the zoom clamp; 0.5 dims with its square
// root.
const float SHEET_ZOOM_EXPONENT = 0.5;
const float SHEET_LIGHT_CEILING = 1.2;
const float SHEET_GRAZING_FLOOR = 0.08;

// v_colour of POINT_VERTEX_SHADER for every colour mode, evaluated per
// fragment wherever it varies within a sheet, so a band narrower than a mesh
// cell keeps the cloud's colours.
vec3 sheetColour() {
  float height = v_sheet.x;
  vec3 steady = vec3(0.44, 0.47, 0.53);
  // A period's hue is one colour over the whole sheet, so the vertex stage's
  // value is already the per-fragment one; a period read per fragment would
  // invent the periods between two vertices where sheets of different period
  // meet.
  if (u_colourMode == 0) return v_colour;
  if (u_colourMode == 1) {
    vec3 hue = texture(
      u_palette,
      vec2(spreadPaletteCoordinate(height, v_sheet.y, u_cycleBands, u_phase), 0.5)
    ).rgb;
    return mix(steady, hue * 1.1, 0.85);
  }
  if (u_colourMode == 3) {
    float complexity = v_period > 0.5 ? 0.0 : 1.0;
    float band = -v_sheet.z * u_cycleBands - height * u_cycleBands / 3.0;
    if (u_paletteReverse > 0.5) band = -band;
    vec3 cycling = texture(u_palette, vec2(fract(band + u_phase), 0.5)).rgb * 1.1;
    return mix(mix(steady, cycling, 0.85), cycling, complexity);
  }
  float offAxis = clamp(abs(v_sheet.w), 0.0, 1.0);
  return mix(
    vec3(0.08, 0.38, 0.92),
    vec3(1.0, 0.35, 0.12),
    clamp((height + 2.0) * 0.25, 0.0, 1.0)
  ) * mix(1.35, 0.82, offAxis);
}

// The sheet as the limit of an ever denser cloud: the light of one point
// splat, as POINT_FRAGMENT_SHADER adds it, times the points the cloud would
// put under this pixel. Seen from either side alike.
vec3 sheetLight(vec3 normal) {
  vec3 toEye = u_cameraPosition - v_world;
  float distanceToEye = length(toEye);
  float facing = max(
    abs(dot(normal, toEye / max(distanceToEye, 1e-4))),
    SHEET_GRAZING_FLOOR
  );
  // c-plane area under one pixel: distance squared over the facing ratio,
  // times the sheet's tilt against the c-plane.
  float opening = max(u_openingDistance, 1e-3);
  float distanceSquared = opening * opening
    * pow(distanceToEye / opening, 2.0 * SHEET_ZOOM_EXPONENT);
  float pointsPerPixel = u_cloudLightScale * distanceSquared * abs(normal.y) / facing;

  vec3 colour = sheetColour();
  vec3 ownTint = colour / max(max(colour.r, colour.g), max(colour.b, 0.05));
  vec3 perPoint = colour * ${SPLAT_LIGHT_COLOUR}
    + mix(vec3(0.72, 0.9, 1.0), ownTint * 0.86, u_cycleBeam) * ${SPLAT_LIGHT_HAZE}
    + mix(vec3(1.0), ownTint, u_cycleBeam) * ${SPLAT_LIGHT_SPARKLE};
  float edge = 1.0 - clamp(v_sheet.z, 0.0, 1.0);
  float selfGlow = u_edgeGlow * edge * edge * edge;
  // Self-glow also widens the splat, and a wider splat carries more light.
  float sizeGain = mix(1.0, 1.25, min(selfGlow, 1.0));
  perPoint = (perPoint + selfGlow * colour * ${SPLAT_LIGHT_SELF}) * sizeGain * sizeGain;
  float sliceGlow = 1.0 - smoothstep(0.0, 0.025, abs(v_sheet.w));
  perPoint += mix(colour, vec3(0.78, 0.94, 1.0), 0.45) * sliceGlow * ${SPLAT_LIGHT_SLICE};
  vec3 light = perPoint * pointsPerPixel;
  // The ceiling scales all three channels, so a grazing sheet keeps its hue.
  float peak = max(light.r, max(light.g, light.b));
  if (peak > SHEET_LIGHT_CEILING) light *= SHEET_LIGHT_CEILING / peak;
  return light;
}

void main() {
  vec3 normal = normalize(v_normal);
  float coverage = (v_period > u_ownOutlinePeriod ? 1.0 : edgeCutCoverage())
    * v_layer * (1.0 - u_arrivalDim);
  if (u_diagnosticMode == 1) {
    vec3 flatColour = vec3(0.42, 0.78, 0.94);
    outColor = vec4(flatColour * u_opacity, u_opacity) * coverage;
    return;
  }
  if (u_diagnosticMode == 2) {
    vec3 normalColour = normal * 0.5 + 0.5;
    outColor = vec4(normalColour * u_opacity, u_opacity) * coverage;
    return;
  }
  float cyclePeak = max(max(v_cycleHue.r, v_cycleHue.g), max(v_cycleHue.b, 0.2));
  vec3 beamColour = mix(
    mix(v_colour, vec3(0.48, 0.94, 1.0), 0.7),
    v_cycleHue * (0.65 / cyclePeak),
    u_cycleBeam
  );
  vec3 beam = beamColour
    * (v_fanGlow * 0.34 + v_markerGlow * 0.75);
  if (u_opaqueMode == 1) {
    float threshold = fract(52.9829189 * fract(dot(
      floor(gl_FragCoord.xy),
      vec2(0.06711056, 0.00583715)
    )));
    if (threshold > coverage) discard;
    vec3 viewDirection = normalize(u_cameraPosition - v_world);
    if (dot(normal, viewDirection) < 0.0) normal = -normal;
    vec3 keyDirection = normalize(vec3(-0.42, 0.7, 0.55));
    float key = max(0.0, dot(normal, keyDirection));
    float fill = 0.5 + 0.5 * max(0.0, dot(normal, vec3(0.35, 0.2, -0.91)));
    float fresnel = pow(1.0 - clamp(dot(normal, viewDirection), 0.0, 1.0), 2.6);
    vec3 rim = mix(vec3(0.16, 0.82, 1.0), vec3(1.0), fresnel) * fresnel;
    vec3 energy = v_colour * (0.2 + key * 0.48 + fill * 0.14) + rim * 0.52 + beam;
    outColor = vec4(energy, 1.0);
    return;
  }
  // Additive: the surface opacity setting is the glow's gain, one at its
  // default of 0.4.
  vec3 light = (sheetLight(normal) + beam) * (u_opacity / 0.4);
  outColor = vec4(light * coverage, coverage);
}
`;

const POINT_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec3 v_colour;
in vec3 v_cycleHue;
in float v_fanGlow;
in float v_sliceGlow;
in float v_markerGlow;
in float v_selfGlow;
in float v_energy;
in float v_beamGain;
// Reciprocal footprint area of a depth-grown splat, so its light spreads
// with its size instead of accumulating with it.
in float v_spread;
// 1.0 in cycle colour mode: the beam trades its fixed cyan for the cycling
// palette hue carried per point in v_cycleHue.
uniform float u_cycleBeam;
out vec4 outColor;

void main() {
  vec2 offset = gl_PointCoord - vec2(0.5);
  float radius = length(offset);
  float haze = 1.0 - smoothstep(0.08, 0.5, radius);
  float core = 1.0 - smoothstep(0.035, 0.25, radius);
  float sparkle = 1.0 - smoothstep(0.0, 0.09, radius);
  float cyclePeak = max(max(v_cycleHue.r, v_cycleHue.g), max(v_cycleHue.b, 0.2));
  vec3 cycleBeamHue = v_cycleHue * (0.65 / cyclePeak);
  vec3 fanColour = mix(
    mix(v_colour, vec3(0.45, 0.92, 1.0), 0.58),
    cycleBeamHue,
    u_cycleBeam
  );
  // In cycle mode the haze and sparkle highlights take the point's own hue
  // direction instead of cool white: with eight samples stacking per cell,
  // a white term a third the size of the colour term is enough to grey the
  // sheet before the palette can show.
  vec3 ownTint = v_colour / max(max(v_colour.r, v_colour.g), max(v_colour.b, 0.05));
  vec3 pointLight =
    v_colour * (haze * 0.026 + core * 0.046)
    + mix(vec3(0.72, 0.9, 1.0), ownTint * 0.86, u_cycleBeam) * haze * 0.008
    + mix(vec3(1.0), ownTint, u_cycleBeam) * sparkle * 0.024;
  float beamGain = mix(1.0, v_beamGain, u_cycleBeam);
  vec3 fanLight = fanColour * v_fanGlow * beamGain
    * (haze * 0.055 + core * 0.052);
  // Self-glow keeps the tint of the point's own palette colour so the cycling
  // bands stay legible; weights sit well below the marker light to avoid
  // blowing out the dense central mass under additive accumulation.
  vec3 selfLight = v_selfGlow * v_colour
    * (haze * 0.09 + core * 0.13 + sparkle * 0.09);
  vec3 sliceColour = mix(v_colour, vec3(0.78, 0.94, 1.0), 0.45);
  vec3 sliceLight = sliceColour * v_sliceGlow * (haze * 0.02 + core * 0.025);
  vec3 markerLight = v_markerGlow * beamGain
    * mix(1.0, 0.12, u_cycleBeam) * (
    mix(vec3(0.18, 0.82, 1.0), cycleBeamHue, u_cycleBeam) * haze * 0.7
    + mix(vec3(0.72, 0.96, 1.0), cycleBeamHue, u_cycleBeam)
      * core * 0.85
    + mix(vec3(1.0), cycleBeamHue, u_cycleBeam) * sparkle * 1.8
  );
  outColor = vec4(
    (pointLight + fanLight + sliceLight + markerLight + selfLight)
      * v_energy * v_spread,
    max(core, haze * 0.62)
  );
}
`;

const MARKER_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec3 a_position;
uniform mat4 u_viewProjection;
uniform float u_pointSize;

void main() {
  vec3 world = vec3(
    (a_position.x + 0.5) * 0.78,
    a_position.z * 0.56,
    a_position.y * 0.85
  );
  gl_Position = u_viewProjection * vec4(world, 1.0);
  gl_PointSize = u_pointSize;
}
`;

const MARKER_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec3 u_colour;
out vec4 outColor;

void main() {
  vec2 offset = gl_PointCoord - vec2(0.5);
  float radius = length(offset);
  float halo = 1.0 - smoothstep(0.22, 0.5, radius);
  float body = 1.0 - smoothstep(0.12, 0.31, radius);
  float core = 1.0 - smoothstep(0.0, 0.11, radius);
  vec3 colour =
    u_colour * (halo * 0.22 + body * 0.62) + vec3(1.0) * core * 1.35;
  outColor = vec4(colour, max(body, halo * 0.55));
}
`;

const GROUND_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec2 a_position;
uniform mat4 u_viewProjection;
uniform vec2 u_planeCentre;
uniform vec2 u_planeHalfSpan;
uniform float u_planeHeight;
out vec2 v_complex;

void main() {
  vec2 c = u_planeCentre + a_position * u_planeHalfSpan;
  v_complex = c;
  vec3 world = vec3((c.x + 0.5) * 0.78, u_planeHeight, c.y * 0.85);
  gl_Position = u_viewProjection * vec4(world, 1.0);
}
`;

// The plane writes into the shared HDR accumulation target before the additive
// point passes, so its colours are scaled well below the cloud's saturation
// point to keep the sheets legible above it.
const GROUND_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform sampler2D u_texture;
uniform sampler2D u_interiorDistance;
uniform sampler2D u_attraction;
uniform sampler2D u_palette;
// 0: escape colouring only; 1: Cycle's boundary-distance bands;
// 2: Inside-out's attraction contours. Selected by colour mode, not by the
// beam flag, so hue-retaining lighting cannot pick the distance mapping.
uniform int u_interiorField;
// 1 writes the pre-ink colour so a probe can read the palette lookup itself.
uniform int u_diagnosticMode;
uniform float u_paletteReverse;
uniform vec2 u_texCentre;
uniform vec2 u_texSpan;
uniform float u_markerRe;
uniform float u_fanActive;
uniform float u_cycleBeam;
uniform float u_phase;
uniform float u_cycleBands;
in vec2 v_complex;
out vec4 outColor;
${INSIDE_OUT_GLSL}
void main() {
  vec2 uv = (v_complex - u_texCentre) / u_texSpan + 0.5;
  vec4 groundSample = texture(u_texture, uv);
  vec3 colour = groundSample.rgb;
  float insideMask = 1.0 - smoothstep(0.05, 0.95, groundSample.a);
  if (u_interiorField == 1) {
    float band = -texture(u_interiorDistance, uv).r * u_cycleBands;
    if (u_paletteReverse > 0.5) band = -band;
    vec3 interiorColour = texture(u_palette, vec2(fract(band + u_phase), 0.5)).rgb;
    colour = mix(colour, interiorColour, insideMask);
  } else if (u_interiorField == 2) {
    // R centre height, G RMS deviation about it, B classification: 1
    // resolved, 0.5 bounded but unresolved, 0 escaped (which keeps the escape
    // colouring). Both bounded classes read fract(bands * spread - phase),
    // the spread coordinate with the spread as the height and 0 as centre.
    vec4 field = texture(u_attraction, uv);
    if (field.b > 0.25) {
      vec3 attractionColour = texture(
        u_palette,
        vec2(spreadPaletteCoordinate(field.g, 0.0, u_cycleBands, u_phase), 0.5)
      ).rgb;
      colour = mix(colour, attractionColour, insideMask);
    }
  }
  if (u_diagnosticMode == 1) {
    outColor = vec4(colour, 1.0);
    return;
  }
  float luma = dot(colour, vec3(0.2126, 0.7152, 0.0722));
  vec3 planeInk = pow(
    clamp(mix(vec3(luma), colour, mix(0.45, 0.9, u_cycleBeam)), vec3(0.0), vec3(1.0)),
    vec3(1.45)
  ) * 0.04;
  float age = v_complex.x - u_markerRe;
  // The beam through the cloud lights every Im(c) at the active Re(c); its
  // footprint here is just the matching full-width line, no trailing wake.
  float front = 1.0 - smoothstep(0.004, 0.018, abs(age));
  float fan = u_fanActive * front;
  // The interior of the plane is dark, so use the current palette hue there
  // rather than letting the beam disappear across the bulbs.
  vec3 phaseColour = texture(u_palette, vec2(u_phase, 0.5)).rgb;
  float interiorBlend = 1.0 - smoothstep(0.02, 0.1, luma);
  vec3 cycleTint = mix(colour, phaseColour, interiorBlend);
  float cyclePeak = max(max(cycleTint.r, cycleTint.g), max(cycleTint.b, 0.1));
  vec3 beamTint = mix(
    vec3(0.012, 0.052, 0.066),
    cycleTint * (0.07 / cyclePeak),
    u_cycleBeam
  );
  vec3 fanLine = beamTint * fan;
  outColor = vec4(planeInk + fanLine, 1.0);
}
`;

const TONEMAP_VERTEX_SHADER = `#version 300 es
in vec2 a_position;
out vec2 v_uv;

void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const TONEMAP_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform sampler2D u_accumulation;
uniform float u_exposure;
in vec2 v_uv;
out vec4 outColor;

// Hue-preserving tone map. The exponential curve runs on luminance only and
// the colour is scaled by the mapped/source ratio, so a bright additive stack
// keeps its hue instead of every channel racing to 1 and the sheet reading
// white. A channel still above 1 is pulled toward the same-luminance grey
// just far enough to reach the gamut edge, which keeps luminance exact and
// only desaturates where the display genuinely cannot show the colour.
void main() {
  vec3 hdr = texture(u_accumulation, v_uv).rgb * u_exposure;
  float lum = dot(hdr, vec3(0.2126, 0.7152, 0.0722));
  float mappedLum = 1.0 - exp(-lum);
  vec3 mapped = lum > 1e-6 ? hdr * (mappedLum / lum) : vec3(0.0);
  float peak = max(mapped.r, max(mapped.g, mapped.b));
  if (peak > 1.0) {
    float toGrey = (peak - 1.0) / max(peak - mappedLum, 1e-6);
    mapped = mix(mapped, vec3(mappedLum), clamp(toGrey, 0.0, 1.0));
  }
  mapped = pow(clamp(mapped, vec3(0.0), vec3(1.0)), vec3(1.0 / 2.2));
  vec3 background = vec3(0.002, 0.004, 0.012);
  outColor = vec4(background + mapped, 1.0);
}
`;

// Grid dimensions are rounded independently, so allow one percent around the
// preset ceilings when recovering the active quality tier from their product.
const PERFORMANCE_CELL_CEILING = Math.ceil(384 * 384 * 1.01);
const BALANCED_CELL_CEILING = Math.ceil(640 * 640 * 1.01);
const HIGH_CELL_CEILING = Math.ceil(960 * 960 * 1.01);
const ULTRA_CELL_CEILING = Math.ceil(1280 * 1280 * 1.01);
const SURFACE_GRID_SIZES = {
  performance: 192,
  balanced: 256,
  high: 384,
  ultra: 512,
  extreme: 768,
} as const;

const SURVIVING_CELL_ESTIMATE = 0.22;

// Every bulb's period-doubling cascade continues without bound toward its
// accumulation point, so the tails carry real structure at every scale that a
// uniform c-grid starves of samples. A slice of the point budget is therefore
// reserved for refinement: cells whose sample window shows a deep period (or
// none at all — chaotic within the window) are re-sampled on a finer sub-grid
// with a longer warmup, since convergence near the accumulation points is
// critically slow and under-warmed orbits smear between the true cascade
// branches. Sub-cells that are still tails are re-sampled once more at a
// second level (orbitRefineLevels.ts decides which, and what each level
// weighs).
const REFINE_SUBDIVISION = 3;
const HYBRID_CLOUD_REFINEMENT_OFFSETS = orbitSurfaceCloudRefinementOffsets(
  REFINE_SUBDIVISION,
);
const REFINE_WARMUP_MULTIPLIER = 4;
// Slightly above 1/subdivision² energy parity so the resolved tails read a
// touch brighter than the fuzz they replace without blowing out under
// additive accumulation.
const REFINE_POINT_WEIGHT = refinePointWeight(1);
// Refinement jobs per row of remaining budget, times sampleCount over the
// sub-cells per candidate: a job may escape, and a packed sub-cell fills
// fewer rows than a stacked one, so the candidate pool is oversampled.
const REFINE_CANDIDATE_OVERSAMPLE = 2;
// Seeds of the admission orders that keep refined sub-cells on the CPU path,
// one per level.
const CPU_REFINEMENT_ADMISSION_SEED = 0x103_02;
const CPU_LEVEL2_ADMISSION_SEED = 0x105_02;
const MAX_WARMUP = 2000;
const BOUNDARY_DETAIL_SUBDIVISION = 5;
const BOUNDARY_DETAIL_WARMUP = 20_000;
export const EXTREME_BOUNDARY_DETAIL_RING = 4;
// A 5x5 sub-grid contributes 25 samples per parent cell. Slightly above
// 1/25 energy parity keeps the finer structure legible without brightening
// smooth bulb interiors.
const BOUNDARY_DETAIL_POINT_WEIGHT = 0.05;

const BUILD_SLICE_MS = 8;
/** Cells the sheet mesh is widened past its data edge before the cut. */
const SHEET_EDGE_DILATION_CELLS = 2;
/** Width in device pixels of the feather across the cut outline. */
const SHEET_EDGE_FEATHER_PX = 2.5;
const SURFACE_EDGE_FIELD_TEXTURE_UNIT = 4;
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
/**
 * Energy carried by one added sub-cell site relative to the coarse site it
 * surrounds. Chosen from the harness sweep so total band energy stays within a
 * quarter of the stage-52 figure while the site count more than trebles: the
 * review asked for a denser mist, not a brighter band, so the extra budget is
 * spent on density rather than on brightness.
 */
export const ORBIT_SURFACE_BAND_SAMPLE_WEIGHT = 0.5;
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
const CAMERA_FIELD_OF_VIEW = Math.PI / 4.8;
const CAMERA_NEAR_PLANE = 0.05;
const CAMERA_FAR_PLANE = 20;
const CAMERA_MIN_DISTANCE = 0.35;
const CAMERA_PAN_LIMIT = 1.6;
const CAMERA_MAX_DISTANCE = 12;
// Reveal the finer tier before the eye enters the cloud's bounding sphere.
// A small exit hysteresis prevents threshold jitter from restarting the fade.
const BOUNDARY_DETAIL_SHOW_DISTANCE = 2.8;
const BOUNDARY_DETAIL_HIDE_DISTANCE = 2.85;
const BOUNDARY_DETAIL_FADE_MS = 300;
const MARKER_PLANE_ORBIT_VALUE = -2.08;
const DEFAULT_CAMERA_EYE = [2.9, 2.15, -3.6] as const;
const DEFAULT_MARKER_RE = -1;
const DEFAULT_MARKER_IM = 0;
const WORLD_RE_SCALE = 0.78;
const WORLD_ORBIT_SCALE = 0.56;
const WORLD_IM_SCALE = 0.85;

type OrbitParams = Record<string, number | boolean | string>;

/**
 * Prebaked point cloud (ELPC v1) written by scripts/bake-orbit3d.mjs.
 * Sample-major like the live build; positions quantized to u16 over the
 * sampler domain, scalar attributes to u8.
 */
interface PrebakedCloud {
  cellCount: number;
  sampleCount: number;
  /** Quantized u16 over the sampler domain; uploaded as normalized ints. */
  positions: Uint16Array;
  periods: Uint8Array;
  interiors: Uint8Array;
  boundaries: Uint8Array;
  weights: Uint8Array;
  /**
   * Parent centres derived from the samples at load (the bake carries none),
   * quantized like the z coordinate so the shader dequantizes both alike.
   */
  centres: Uint16Array;
}

function parsePrebaked(buffer: ArrayBuffer): PrebakedCloud | null {
  if (buffer.byteLength < 16) return null;
  const view = new DataView(buffer);
  if (
    view.getUint8(0) !== 0x45 ||
    view.getUint8(1) !== 0x4c ||
    view.getUint8(2) !== 0x50 ||
    view.getUint8(3) !== 0x43 ||
    view.getUint32(4, true) !== 1
  ) {
    return null;
  }
  const cellCount = view.getUint32(8, true);
  const sampleCount = view.getUint32(12, true);
  const count = cellCount * sampleCount;
  if (count === 0 || buffer.byteLength !== 16 + count * 10) return null;

  // Views into the fetched buffer, uploaded as-is: the shader dequantizes
  // via u_posOffset/u_posScale/u_periodScale, so a 32M-point cloud costs
  // ~10 bytes per point on the GPU instead of ~28.
  const positions = new Uint16Array(buffer, 16, count * 3);
  const periods = new Uint8Array(buffer, 16 + count * 6, count);
  return {
    cellCount,
    sampleCount,
    positions,
    periods,
    interiors: new Uint8Array(buffer, 16 + count * 7, count),
    boundaries: new Uint8Array(buffer, 16 + count * 8, count),
    weights: new Uint8Array(buffer, 16 + count * 9, count),
    centres: deriveQuantizedCentres(positions, periods, cellCount, sampleCount),
  };
}

const prebakedPromises = new Map<string, Promise<PrebakedCloud | null>>();

/**
 * Resolve one baked cloud, once per session per file, so switching back to a
 * bake already loaded this session costs nothing. Null when the file is
 * missing (a stale manifest entry) or malformed.
 */
function fetchPrebaked(file: string): Promise<PrebakedCloud | null> {
  let pending = prebakedPromises.get(file);
  if (!pending) {
    pending = fetch(`${import.meta.env.BASE_URL}baked/${file}`)
      .then((response) => (response.ok ? response.arrayBuffer() : null))
      .then((buffer) => (buffer ? parsePrebaked(buffer) : null))
      .catch(() => null);
    prebakedPromises.set(file, pending);
  }
  return pending;
}

/** The c-plane rectangle covered by the point cloud and the ground plane. */
export const GROUND_DOMAIN = {
  centre: [(RE_MIN + RE_MAX) / 2, (IM_MIN + IM_MAX) / 2] as const,
  span: [RE_MAX - RE_MIN, IM_MAX - IM_MIN] as const,
};

const ORBIT3D_BOUNDING_RADIUS = Math.hypot(
  Math.max(
    Math.abs((RE_MIN - GROUND_DOMAIN.centre[0]) * WORLD_RE_SCALE),
    Math.abs((RE_MAX - GROUND_DOMAIN.centre[0]) * WORLD_RE_SCALE),
  ),
  Math.max(SAMPLE_CLIP, Math.abs(MARKER_PLANE_ORBIT_VALUE)) * WORLD_ORBIT_SCALE,
  Math.max(Math.abs(IM_MIN), Math.abs(IM_MAX)) * WORLD_IM_SCALE,
);

/** Headless regression evidence for the orbit3d geometry and depth range. */
export const ORBIT3D_GEOMETRY_GUARD = {
  samplerDomain: [RE_MIN, RE_MAX, IM_MIN, IM_MAX] as const,
  planeDomain: [
    GROUND_DOMAIN.centre[0] - GROUND_DOMAIN.span[0] / 2,
    GROUND_DOMAIN.centre[0] + GROUND_DOMAIN.span[0] / 2,
    GROUND_DOMAIN.centre[1] - GROUND_DOMAIN.span[1] / 2,
    GROUND_DOMAIN.centre[1] + GROUND_DOMAIN.span[1] / 2,
  ] as const,
  boundingRadius: ORBIT3D_BOUNDING_RADIUS,
  cameraDistance: [CAMERA_MIN_DISTANCE, CAMERA_MAX_DISTANCE] as const,
  clipPlanes: [CAMERA_NEAR_PLANE, CAMERA_FAR_PLANE] as const,
};

assertOrbit3DGeometry();

export interface Orbit3DGroundPlane {
  texture: WebGLTexture;
  interiorDistanceTexture: WebGLTexture | null;
  /**
   * RGBA float field: R centre height, G RMS deviation, B classification
   * (see orbitColour.ts), A period.
   */
  attractionTexture: WebGLTexture | null;
  /** (re, im) at the texture's centre. */
  centre: readonly [number, number];
  /** (re, im) extent the texture covers edge to edge. */
  span: readonly [number, number];
}

export type Orbit3DCameraPose = "default" | "side";

export type Orbit3DColourMode = "period" | "inside-out" | "mono" | "cycle";

/** "palette" makes the ground write its pre-ink colour for probes and evidence. */
export type Orbit3DGroundDiagnosticMode = "off" | "palette";

export function orbit3dGroundDiagnosticMode(value: string | null): Orbit3DGroundDiagnosticMode {
  return value === "palette" ? "palette" : "off";
}

/**
 * Production shader sources, exported so a probe can link the real vertex
 * stage (where the palette lookup lives) against a pass-through fragment
 * stage and read the colour back before lighting.
 */
export const ORBIT3D_SHADER_SOURCES = {
  pointVertex: POINT_VERTEX_SHADER,
  surfaceVertex: SURFACE_VERTEX_SHADER,
  groundVertex: GROUND_VERTEX_SHADER,
  groundFragment: GROUND_FRAGMENT_SHADER,
} as const;

export type Orbit3DGeometryMode = "cloud" | "hybrid";

export type Orbit3DSurfaceDiagnosticMode = OrbitSurfaceDiagnosticMode;
export const orbit3dSurfaceDiagnosticMode = orbitSurfaceDiagnosticMode;

/** Default-camera projector shared by the live hybrid builder and pure harness. */
export function orbit3dDefaultSurfaceProjector(
  sampleWidth: number,
  sampleHeight: number,
  viewportWidth: number,
  viewportHeight: number,
): (gridX: number, gridY: number, height: number) => Orbit3DProjectedPoint {
  const matrix = cameraMatrix(
    Math.max(0.25, viewportWidth / Math.max(1, viewportHeight)),
    defaultCameraState(),
  );
  return (gridX, gridY, height) => {
    const cRe = gridCoordinate(RE_MIN, RE_MAX, gridX, sampleWidth);
    const cIm = gridY === Math.floor(sampleHeight / 2)
      ? 0
      : gridCoordinate(IM_MIN, IM_MAX, gridY, sampleHeight);
    const clip = transformPoint(matrix, [
      (cRe + 0.5) * WORLD_RE_SCALE,
      height * WORLD_ORBIT_SCALE,
      cIm * WORLD_IM_SCALE,
    ]);
    const reciprocalW = clip[3] > Number.EPSILON ? 1 / clip[3] : 0;
    return {
      x: (clip[0] * reciprocalW * 0.5 + 0.5) * Math.max(1, viewportWidth),
      y: (0.5 - clip[1] * reciprocalW * 0.5) * Math.max(1, viewportHeight),
    };
  };
}

const COLOUR_MODE_INDEX: Record<Orbit3DColourMode, number> = {
  period: 0,
  "inside-out": 1,
  mono: 2,
  cycle: 3,
};

export type Orbit3DPointLayout = "packed" | "stacked";

/** The six per-point attribute buffers one point VAO reads. */
interface PointBufferSet {
  positions: WebGLBuffer;
  periods: WebGLBuffer;
  centres: WebGLBuffer;
  boundaries: WebGLBuffer;
  weights: WebGLBuffer;
  sampleIndices: WebGLBuffer;
}

export interface Orbit3DStats {
  /** Points submitted to the draw. */
  pointCount: number;
  pointBudget: number;
  /** True until the build's sheets and points have finished arriving. */
  building: boolean;
  /** True from the cloud's first frame until its points have finished arriving. */
  pointsArriving: boolean;
  /** Cells of the candidate grid the live build sampled (sampleWidth times sampleHeight). */
  candidateCells: number;
  /** Candidate cells that did not escape. */
  boundedCandidates: number;
  /** Bounded cells stored in the base tier. */
  baseCells: number;
  /** Rows the base tier occupies. */
  baseRows: number;
  /** Slots of the sample-major layout, the lower tiers' block and the raised tier's together. */
  slotCount: number;
  /** Sub-cells stored across every refinement tier. */
  refinedSubCells: number;
  /** Rows those sub-cells occupy. */
  refinedRows: number;
  /** Rows the Tail refinement setting granted to levels 1 and 2 together. */
  refineRowBudget: number;
  refinedL1SubCells: number;
  refinedL1Rows: number;
  refinedL2SubCells: number;
  refinedL2Rows: number;
  /** Sub-cells of the raised boundary-detail tier (0 when it is inactive). */
  refinedDetailSubCells: number;
  /**
   * Slots below the raised tier: the lower tiers' block, which a packed
   * build draws on its own while the tier is hidden; the slot count when the
   * tier is inactive.
   */
  detailBaseSlots: number;
  /** Points not hidden by Plotted iterations, from the per-sample-index counts at upload. */
  visiblePoints: number;
  layout: Orbit3DPointLayout;
  /** Bytes of the CPU-side typed arrays the build allocated for the cloud. */
  buildBytes: number;
  /** Bytes of the GPU sampler's readback arrays the build held (0 on the CPU path). */
  samplerBytes: number;
  /** Bytes allocated to attribute buffers read by the main point draw. */
  mainBoundBytes: number;
  /** Bytes allocated to attribute buffers read by the raised-tier point draw. */
  detailBoundBytes: number;
  /** Points stored in the raised tier's separate attribute buffers. */
  detailPoints: number;
  /** Escape-edge ring used by the raised tier (0 when it is inactive). */
  detailRing: number;
  detailCoreCandidates: number;
  detailRingCandidates: number;
  detailCandidatesAdmitted: number;
  detailRingCells: readonly number[];
  detailRingBoundedCells: readonly number[];
  samplingPath: "gpu-sampled" | "cpu-sampled" | "cpu-sampled-gpu-failed" | "prebaked";
  boundaryDetail: "off" | "active" | "degraded";
  geometryMode: Orbit3DGeometryMode;
  triangleCount: number;
  refinedCellCount: number;
  refinedCellShare: number;
  buildMedianSliceMs: number;
  buildMaxSliceMs: number;
  finalisationMs: number;
  bandPointCount: number;
  hybridCloudPointCountBefore: number;
  hybridCloudPointCount: number;
  /** Hybrid point-pass points left with non-zero weight after the cull. */
  hybridDrawnPointCount: number;
  peakGeometryBytes: number;
  /** Share of bounded cells carrying a sheet period after classification. */
  sheetCoverageShare: number;
  /** The same share from the empirical sampler alone, for the before figure. */
  samplerCoverageShare: number;
  surfaceAvailable: boolean;
  surfaceFallback: string | null;
  curveTrimmedComponentCount: number;
  curveFallbackComponentCount: number;
}

interface SurfaceResources {
  program: WebGLProgram;
  vao: WebGLVertexArrayObject;
  positionBuffer: WebGLBuffer;
  normalBuffer: WebGLBuffer;
  periodBuffer: WebGLBuffer;
  centreBuffer: WebGLBuffer;
  boundaryBuffer: WebGLBuffer;
  rankBuffer: WebGLBuffer;
  indexBuffer: WebGLBuffer;
  edgeFieldTexture: WebGLTexture;
  viewProjectionUniform: WebGLUniformLocation;
  gridSizeUniform: WebGLUniformLocation;
  colourModeUniform: WebGLUniformLocation;
  paletteUniform: WebGLUniformLocation | null;
  phaseUniform: WebGLUniformLocation;
  paletteReverseUniform: WebGLUniformLocation;
  visibleIterationsUniform: WebGLUniformLocation;
  markerReUniform: WebGLUniformLocation;
  fanActiveUniform: WebGLUniformLocation;
  cycleBeamUniform: WebGLUniformLocation;
  cycleBandsUniform: WebGLUniformLocation;
  cameraPositionUniform: WebGLUniformLocation;
  opacityUniform: WebGLUniformLocation;
  opaqueModeUniform: WebGLUniformLocation;
  diagnosticModeUniform: WebGLUniformLocation;
  cloudLightScaleUniform: WebGLUniformLocation;
  openingDistanceUniform: WebGLUniformLocation;
  edgeGlowUniform: WebGLUniformLocation;
  edgeFieldUniform: WebGLUniformLocation;
  edgeFeatherUniform: WebGLUniformLocation;
  ownOutlinePeriodUniform: WebGLUniformLocation;
  arrivalDimUniform: WebGLUniformLocation;
}

export interface Orbit3DMarkerReadout {
  re: number;
  im: number;
  period: number;
}

export interface Orbit3DProjectedPoint {
  x: number;
  y: number;
}

interface OrbitCameraState {
  azimuth: number;
  elevation: number;
  distance: number;
  target: [number, number, number];
}

export interface FrameClock {
  request(callback: () => void): number;
  cancel(handle: number): void;
}

const ANIMATION_FRAME_CLOCK: FrameClock = {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => cancelAnimationFrame(handle),
};

export const ORBIT3D_SHEET_FADE_MS = 600;
// The point pass blocks the page for seconds, so it waits for the sheets'
// fade to be presented whole, and never longer than this.
export const ORBIT3D_POINT_PASS_MAX_WAIT_MS = 700;
export const ORBIT3D_POINT_ARRIVAL_MS = 3000;
export const ORBIT3D_POINT_RAMP_MS = 200;
export const ORBIT3D_MAX_FRAME_MOTION_SECONDS = 0.1;

/** The sheets' light on screen, 0 to 1, a time into their fade. */
export function orbit3dSheetFade(elapsedMs: number): number {
  const t = Math.min(1, Math.max(0, elapsedMs / ORBIT3D_SHEET_FADE_MS));
  return t * t * (3 - 2 * t);
}

/**
 * The energy that puts a share of a picture's light on screen: the tone map
 * ends in a 1/2.2 gamma, which this undoes.
 */
export function orbit3dEnergyForLight(light: number): number {
  return Math.min(1, Math.max(0, light)) ** 2.2;
}

/**
 * The point shader's arrival window a time into the sprinkle: the share of
 * points fully in, then the share that have begun. A point whose place in
 * the order is h begins one ramp before the first share reaches h and is
 * whole when it does. Tone mapping saturates, so a share rising in a
 * straight line would put most of the light on screen at once; the fourth
 * power holds it back.
 */
export function orbit3dPointArrival(elapsedMs: number): [number, number] {
  const elapsed = Math.max(0, elapsedMs);
  const whole = Math.min(1, elapsed / ORBIT3D_POINT_ARRIVAL_MS) ** 4;
  const begun = ((elapsed + ORBIT3D_POINT_RAMP_MS) / ORBIT3D_POINT_ARRIVAL_MS) ** 4;
  return [whole, begun];
}

/**
 * True while the point pass should wait for the sheets' fade: from their
 * first frame until two frames have drawn them whole, the first of which
 * has then been presented. Sheets no frame has drawn have no fade to wait
 * for.
 */
export function orbit3dPointPassHeld(
  sinceSheetsFirstFrameMs: number | null,
  wholeSheetFrames: number,
): boolean {
  return sinceSheetsFirstFrameMs !== null &&
    wholeSheetFrames < 2 &&
    sinceSheetsFirstFrameMs < ORBIT3D_POINT_PASS_MAX_WAIT_MS;
}

/**
 * The seconds of camera, sweep and reveal motion one frame may carry, so a
 * frame that follows a busy stretch pauses them instead of catching up.
 */
export function orbit3dFrameMotion(dt: number): number {
  return Math.min(ORBIT3D_MAX_FRAME_MOTION_SECONDS, Math.max(0, dt));
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

/**
 * Times an arrival from the frame after the one that first shows it. That
 * first frame pays for the new buffers, so it shows nothing yet and the
 * clock starts once it has been presented.
 */
export class ArrivalClock {
  private first: number | null = null;
  private start: number | null = null;

  get firstFrameAt(): number | null {
    return this.first;
  }

  reset(): void {
    this.first = null;
    this.start = null;
  }

  /** Milliseconds into the arrival for a frame drawn at `now`. */
  frame(now: number): number {
    if (this.first === null) {
      this.first = now;
      return 0;
    }
    if (this.start === null) this.start = now;
    return Math.max(0, now - this.start);
  }
}

/**
 * Holds one build continuation until two animation frames have passed, so
 * what the build has already uploaded is presented before the rest runs, and
 * then frame by frame for as long as its `hold` asks.
 * At most one continuation is pending; scheduling replaces it, and each runs
 * at most once, whether its frames arrive or it is drained. A continuation
 * whose generation is no longer current when its turn comes is dropped.
 */
export class PresentedFrameYield {
  private readonly isCurrent: (generation: number) => boolean;
  private readonly clock: FrameClock;
  private entry: { generation: number; run: () => void } | null = null;
  private handle: number | null = null;

  constructor(
    isCurrent: (generation: number) => boolean,
    clock: FrameClock = ANIMATION_FRAME_CLOCK,
  ) {
    this.isCurrent = isCurrent;
    this.clock = clock;
  }

  get pending(): boolean {
    return this.entry !== null;
  }

  schedule(generation: number, run: () => void, hold?: () => boolean): void {
    this.cancel();
    const entry = { generation, run };
    this.entry = entry;
    const wait = (frames: number): void => {
      this.handle = this.clock.request(() => {
        if (this.entry !== entry) return;
        if (frames > 1) {
          wait(frames - 1);
        } else if (hold?.() && this.isCurrent(generation)) {
          wait(1);
        } else {
          this.handle = null;
          this.take();
        }
      });
    };
    wait(2);
  }

  /** Run the pending continuation now; false when nothing was pending. */
  drain(): boolean {
    if (!this.entry) return false;
    this.take();
    return true;
  }

  cancel(): void {
    if (this.handle !== null) this.clock.cancel(this.handle);
    this.handle = null;
    this.entry = null;
  }

  private take(): void {
    const entry = this.entry;
    this.cancel();
    if (entry && this.isCurrent(entry.generation)) entry.run();
  }
}

export class Orbit3DPointCloud {
  readonly available: boolean;

  private readonly gl: WebGL2RenderingContext;
  private readonly orbitSampler: OrbitSampler | null;
  private readonly pointProgram: WebGLProgram;
  private readonly markerProgram: WebGLProgram;
  private readonly groundProgram: WebGLProgram;
  private readonly toneMapProgram: WebGLProgram;
  private readonly pointVao: WebGLVertexArrayObject;
  private readonly markerVao: WebGLVertexArrayObject;
  private readonly groundVao: WebGLVertexArrayObject;
  private readonly toneMapVao: WebGLVertexArrayObject;
  private readonly pointBuffer: WebGLBuffer;
  private readonly periodBuffer: WebGLBuffer;
  private readonly centreBuffer: WebGLBuffer;
  private readonly boundaryBuffer: WebGLBuffer;
  private readonly weightBuffer: WebGLBuffer;
  private readonly sampleIndexBuffer: WebGLBuffer;
  /**
   * The raised boundary-detail tier's own attribute buffers and VAO. Binding
   * more than about 415 MB of attribute buffers to one point draw roughly
   * doubles the GPU time per rasterised point on Apple GPUs under ANGLE
   * Metal (card 107: 34 ms against 65 ms for the same 8.36M points), so the
   * raised tier, which the opening pose never draws, is kept out of the
   * lower tiers' buffers and drawn from these only while the camera is
   * close enough to show it.
   */
  private readonly detailBuffers: PointBufferSet;
  private readonly detailVao: WebGLVertexArrayObject;
  private readonly markerBuffer: WebGLBuffer;
  private readonly quadBuffer: WebGLBuffer;
  private readonly viewProjectionUniform: WebGLUniformLocation;
  private readonly pointSizeUniform: WebGLUniformLocation;
  private readonly cameraZoomOffsetUniform: WebGLUniformLocation;
  private readonly colourModeUniform: WebGLUniformLocation;
  // Nullable: the point shader's dedicated cycle wheel means the palette
  // sampler may be optimised out as inactive; a null location is silently
  // ignored by uniform1i, which is exactly the behaviour wanted here.
  private readonly paletteUniform: WebGLUniformLocation | null;
  private readonly phaseUniform: WebGLUniformLocation;
  private readonly paletteReverseUniform: WebGLUniformLocation;
  private readonly sampleCountUniform: WebGLUniformLocation;
  private readonly visibleIterationsUniform: WebGLUniformLocation;
  private readonly arrivalUniform: WebGLUniformLocation;
  private readonly stackedEnergyUniform: WebGLUniformLocation;
  private readonly drawDensityUniform: WebGLUniformLocation;
  private readonly boundaryDetailBaseCellCountUniform: WebGLUniformLocation;
  private readonly boundaryDetailOpacityUniform: WebGLUniformLocation;
  private readonly hybridModeUniform: WebGLUniformLocation;
  private readonly fixedDetailLayoutUniform: WebGLUniformLocation;
  private readonly edgeGlowUniform: WebGLUniformLocation;
  private readonly posOffsetUniform: WebGLUniformLocation;
  private readonly posScaleUniform: WebGLUniformLocation;
  private readonly periodScaleUniform: WebGLUniformLocation;
  private readonly cellCountUniform: WebGLUniformLocation;
  private readonly markerReUniform: WebGLUniformLocation;
  private readonly fanActiveUniform: WebGLUniformLocation;
  private readonly cycleBeamUniform: WebGLUniformLocation;
  private readonly cycleBandsUniform: WebGLUniformLocation;
  private readonly zoomGrowthUniform: WebGLUniformLocation;
  private readonly markerViewProjectionUniform: WebGLUniformLocation;
  private readonly markerPointSizeUniform: WebGLUniformLocation;
  private readonly markerColourUniform: WebGLUniformLocation;
  private readonly groundViewProjectionUniform: WebGLUniformLocation;
  private readonly groundTexCentreUniform: WebGLUniformLocation;
  private readonly groundTexSpanUniform: WebGLUniformLocation;
  private readonly groundMarkerReUniform: WebGLUniformLocation;
  private readonly groundFanActiveUniform: WebGLUniformLocation;
  private readonly groundCycleBeamUniform: WebGLUniformLocation;
  private readonly groundPhaseUniform: WebGLUniformLocation;
  private readonly groundInteriorFieldUniform: WebGLUniformLocation;
  private readonly groundDiagnosticModeUniform: WebGLUniformLocation;
  private readonly groundPaletteReverseUniform: WebGLUniformLocation;
  private readonly groundCycleBandsUniform: WebGLUniformLocation;
  private readonly exposureUniform: WebGLUniformLocation;
  private readonly surface: SurfaceResources | null;
  private accumulationTexture: WebGLTexture | null = null;
  private accumulationFbo: WebGLFramebuffer | null = null;
  private accumulationDepth: WebGLRenderbuffer | null = null;
  private targetWidth = 0;
  private targetHeight = 0;
  private pointCount = 0;
  /** Points in the main buffers: the lower tiers' slots times sampleCount. */
  private fullPointCount = 0;
  /** Points in the raised tier's own buffers; 0 unless a packed build stored it apart. */
  private detailPointCount = 0;
  private pointBudget = 0;
  private sampleCount = DEFAULT_SAMPLE_COUNT;
  private visibleIterations = DEFAULT_SAMPLE_COUNT;
  // Packed: every row is submitted and Plotted iterations hides points in the
  // shader; the occupied rows per orbit sample index give the visible count.
  // Stacked: the draw submits a prefix of visibleIterations rows.
  private layout: Orbit3DPointLayout = "stacked";
  private rowsBySampleIndex: Uint32Array = new Uint32Array(0);
  private visiblePoints = 0;
  private candidateCells = 0;
  private boundedCandidates = 0;
  private baseCells = 0;
  private baseRows = 0;
  private refinedSubCells = 0;
  private refinedRows = 0;
  private refineRowBudget = 0;
  private refinedL1SubCells = 0;
  private refinedL1Rows = 0;
  private refinedL2SubCells = 0;
  private refinedL2Rows = 0;
  private refinedDetailSubCells = 0;
  private detailRing = 0;
  private detailCoreCandidates = 0;
  private detailRingCandidates = 0;
  private detailCandidatesAdmitted = 0;
  private detailRingCells: Uint32Array = new Uint32Array(6);
  private detailRingBoundedCells: Uint32Array = new Uint32Array(6);
  private refineJobRecords: OrbitCloudBuffers["refineJobs"] = { level1: null, level2: null };
  private buildBytes = 0;
  private samplerBytes = 0;
  private mainBoundBytes = 0;
  private detailBoundBytes = 0;
  // Diagnostic override (`?orbit3dSampler=cpu`): build on the CPU path even
  // though the GPU sampler is available. Inert unless set.
  private forceCpuSampling = false;
  // A prebaked cloud may carry a different orbit window than the live params,
  // so plotted-iteration requests (and the cascade reveal driving them) are
  // rescaled onto the baked window.
  private plottedScale = 1;
  private lastPlottedRequest = DEFAULT_SAMPLE_COUNT;
  private quantizedAttributes = false;
  private buildGeneration = 0;
  private buildTimer: number | null = null;
  private building = false;
  private buildFailed = false;
  private pendingSlice: ((budgetMs: number) => void) | null = null;
  // Holds the hybrid point pass back until the finished sheets have been
  // presented; a newer build, a lost context or destroy drops it.
  private readonly sheetPresentation = new PresentedFrameYield(
    (generation) => this.isCurrentBuild(generation),
  );
  // True from the start of a hybrid build until a frame has drawn its sheets
  // and points whole; never set for a visitor who prefers reduced motion.
  private easedArrival = false;
  private readonly sheetArrival = new ArrivalClock();
  private readonly pointArrival = new ArrivalClock();
  private wholeSheetFrames = 0;
  // The Cascade reveal's place among the layers; its fraction lights the
  // layer after the whole ones while it still belongs to their count.
  private revealPosition = 0;
  private samplingPath: Orbit3DStats["samplingPath"] = "cpu-sampled";
  private boundaryDetail: Orbit3DStats["boundaryDetail"] = "off";
  private boundaryDetailBaseCellCount = 0;
  private boundaryDetailTierVisible = false;
  private boundaryDetailFadeProgress = 0;
  private boundaryDetailFadeUpdatedAt: number | null = null;
  private camera = defaultCameraState();
  private manualCameraDistance = false;
  private marker: Orbit3DMarkerReadout = {
    re: DEFAULT_MARKER_RE,
    im: DEFAULT_MARKER_IM,
    period: 0,
  };
  private markerOrbitPointCount = 0;
  private geometryMode: Orbit3DGeometryMode = "cloud";
  private triangleCount = 0;
  private refinedCellCount = 0;
  private refinedCellShare = 0;
  private buildMedianSliceMs = 0;
  private buildMaxSliceMs = 0;
  private finalisationMs = 0;
  private bandPointCount = 0;
  private hybridCloudPointCountBefore = 0;
  private hybridCloudPointCount = 0;
  private hybridDrawnPointCount = 0;
  private peakGeometryBytes = 0;
  private sheetCoverageShare = 0;
  private samplerCoverageShare = 0;
  private surfaceGridWidth = 1;
  /** Cells of the cloud lattice the sheets stand in for; sets their glow. */
  private surfaceCloudCellCount = 0;
  private surfaceGridHeight = 1;
  private surfaceVisibleIterations = DEFAULT_SAMPLE_COUNT;
  private pointHybridCull = false;
  // True when the live hybrid cloud carries the coverage cull in its weights.
  private pointCoverageCull = false;
  // True when the hybrid build uploaded the bulb sheets and the fixed point
  // detail packed with them (orbitHybridDetail.ts).
  private fixedDetailLayout = false;
  // False from the start of a hybrid rebuild until the new mesh and its
  // outline field are both uploaded, so a dilated mesh is never drawn uncut.
  private edgeFieldReady = false;
  private surfaceFallback: string | null = null;
  private curveTrimmedComponentCount = 0;
  private curveFallbackComponentCount = 0;
  private surfaceResourceFailed = false;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.orbitSampler = OrbitSampler.create(gl);
    this.pointProgram = createProgram(gl, POINT_VERTEX_SHADER, POINT_FRAGMENT_SHADER);
    this.markerProgram = createProgram(gl, MARKER_VERTEX_SHADER, MARKER_FRAGMENT_SHADER);
    this.groundProgram = createProgram(gl, GROUND_VERTEX_SHADER, GROUND_FRAGMENT_SHADER);
    this.toneMapProgram = createProgram(
      gl,
      TONEMAP_VERTEX_SHADER,
      TONEMAP_FRAGMENT_SHADER,
    );
    this.pointBuffer = requireResource(gl.createBuffer(), "orbit3d point buffer");
    this.periodBuffer = requireResource(gl.createBuffer(), "orbit3d period buffer");
    this.centreBuffer = requireResource(gl.createBuffer(), "orbit3d centre buffer");
    this.boundaryBuffer = requireResource(gl.createBuffer(), "orbit3d boundary buffer");
    this.weightBuffer = requireResource(gl.createBuffer(), "orbit3d weight buffer");
    this.sampleIndexBuffer = requireResource(gl.createBuffer(), "orbit3d sample-index buffer");
    this.detailBuffers = {
      positions: requireResource(gl.createBuffer(), "orbit3d detail point buffer"),
      periods: requireResource(gl.createBuffer(), "orbit3d detail period buffer"),
      centres: requireResource(gl.createBuffer(), "orbit3d detail centre buffer"),
      boundaries: requireResource(gl.createBuffer(), "orbit3d detail boundary buffer"),
      weights: requireResource(gl.createBuffer(), "orbit3d detail weight buffer"),
      sampleIndices: requireResource(gl.createBuffer(), "orbit3d detail sample-index buffer"),
    };
    this.markerBuffer = requireResource(gl.createBuffer(), "orbit3d marker buffer");
    this.quadBuffer = requireResource(gl.createBuffer(), "orbit3d quad buffer");
    this.pointVao = requireResource(gl.createVertexArray(), "orbit3d point VAO");
    this.detailVao = requireResource(gl.createVertexArray(), "orbit3d detail point VAO");
    this.markerVao = requireResource(gl.createVertexArray(), "orbit3d marker VAO");
    this.groundVao = requireResource(gl.createVertexArray(), "orbit3d ground VAO");
    this.toneMapVao = requireResource(gl.createVertexArray(), "orbit3d tone-map VAO");

    this.configurePointAttributes("stacked-live");

    gl.bindVertexArray(this.markerVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.markerBuffer);
    const markerLocation = gl.getAttribLocation(this.markerProgram, "a_position");
    gl.enableVertexAttribArray(markerLocation);
    gl.vertexAttribPointer(markerLocation, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
    gl.bindVertexArray(this.toneMapVao);
    const quadLocation = gl.getAttribLocation(this.toneMapProgram, "a_position");
    gl.enableVertexAttribArray(quadLocation);
    gl.vertexAttribPointer(quadLocation, 2, gl.FLOAT, false, 0, 0);

    gl.bindVertexArray(this.groundVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    const groundLocation = gl.getAttribLocation(this.groundProgram, "a_position");
    gl.enableVertexAttribArray(groundLocation);
    gl.vertexAttribPointer(groundLocation, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.viewProjectionUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_viewProjection"),
      "orbit3d view-projection uniform",
    );
    this.pointSizeUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_pointSize"),
      "orbit3d point-size uniform",
    );
    this.cameraZoomOffsetUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_cameraZoomOffset"),
      "orbit3d camera zoom offset uniform",
    );
    this.colourModeUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_colourMode"),
      "orbit3d colour-mode uniform",
    );
    this.paletteUniform = gl.getUniformLocation(this.pointProgram, "u_palette");
    this.phaseUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_phase"),
      "orbit3d palette-phase uniform",
    );
    this.paletteReverseUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_paletteReverse"),
      "orbit3d palette-reverse uniform",
    );
    this.sampleCountUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_sampleCount"),
      "orbit3d sample-count uniform",
    );
    this.visibleIterationsUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_visibleIterations"),
      "orbit3d visible-iterations uniform",
    );
    this.arrivalUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_arrival"),
      "orbit3d arrival uniform",
    );
    this.stackedEnergyUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_stackedEnergy"),
      "orbit3d stacked-energy uniform",
    );
    this.drawDensityUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_drawDensity"),
      "orbit3d draw-density uniform",
    );
    this.cellCountUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_cellCount"),
      "orbit3d cell-count uniform",
    );
    this.boundaryDetailBaseCellCountUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_boundaryDetailBaseCellCount"),
      "orbit3d boundary-detail base-cell-count uniform",
    );
    this.boundaryDetailOpacityUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_boundaryDetailOpacity"),
      "orbit3d boundary-detail opacity uniform",
    );
    this.hybridModeUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_hybridMode"),
      "orbit3d hybrid-mode uniform",
    );
    this.fixedDetailLayoutUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_fixedDetailLayout"),
      "orbit3d fixed-detail-layout uniform",
    );
    this.edgeGlowUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_edgeGlow"),
      "orbit3d edge-glow uniform",
    );
    this.posOffsetUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_posOffset"),
      "orbit3d position-offset uniform",
    );
    this.posScaleUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_posScale"),
      "orbit3d position-scale uniform",
    );
    this.periodScaleUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_periodScale"),
      "orbit3d period-scale uniform",
    );
    this.markerReUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_markerRe"),
      "orbit3d marker-re uniform",
    );
    this.fanActiveUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_fanActive"),
      "orbit3d fan-active uniform",
    );
    this.cycleBeamUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_cycleBeam"),
      "orbit3d cycle-beam uniform",
    );
    this.cycleBandsUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_cycleBands"),
      "orbit3d cycle-bands uniform",
    );
    this.zoomGrowthUniform = requireResource(
      gl.getUniformLocation(this.pointProgram, "u_zoomGrowth"),
      "orbit3d zoom-growth uniform",
    );
    this.markerViewProjectionUniform = requireResource(
      gl.getUniformLocation(this.markerProgram, "u_viewProjection"),
      "orbit3d marker view-projection uniform",
    );
    this.markerPointSizeUniform = requireResource(
      gl.getUniformLocation(this.markerProgram, "u_pointSize"),
      "orbit3d marker point-size uniform",
    );
    this.markerColourUniform = requireResource(
      gl.getUniformLocation(this.markerProgram, "u_colour"),
      "orbit3d marker colour uniform",
    );
    this.groundViewProjectionUniform = requireResource(
      gl.getUniformLocation(this.groundProgram, "u_viewProjection"),
      "orbit3d ground view-projection uniform",
    );
    this.groundTexCentreUniform = requireResource(
      gl.getUniformLocation(this.groundProgram, "u_texCentre"),
      "orbit3d ground texture-centre uniform",
    );
    this.groundTexSpanUniform = requireResource(
      gl.getUniformLocation(this.groundProgram, "u_texSpan"),
      "orbit3d ground texture-span uniform",
    );
    this.groundMarkerReUniform = requireResource(
      gl.getUniformLocation(this.groundProgram, "u_markerRe"),
      "orbit3d ground marker-re uniform",
    );
    this.groundFanActiveUniform = requireResource(
      gl.getUniformLocation(this.groundProgram, "u_fanActive"),
      "orbit3d ground fan-active uniform",
    );
    this.groundCycleBeamUniform = requireResource(
      gl.getUniformLocation(this.groundProgram, "u_cycleBeam"),
      "orbit3d ground cycle-beam uniform",
    );
    this.groundPhaseUniform = requireResource(
      gl.getUniformLocation(this.groundProgram, "u_phase"),
      "orbit3d ground phase uniform",
    );
    this.groundInteriorFieldUniform = requireResource(
      gl.getUniformLocation(this.groundProgram, "u_interiorField"),
      "orbit3d ground interior-field uniform",
    );
    this.groundDiagnosticModeUniform = requireResource(
      gl.getUniformLocation(this.groundProgram, "u_diagnosticMode"),
      "orbit3d ground diagnostic-mode uniform",
    );
    this.groundPaletteReverseUniform = requireResource(
      gl.getUniformLocation(this.groundProgram, "u_paletteReverse"),
      "orbit3d ground palette-reverse uniform",
    );
    this.groundCycleBandsUniform = requireResource(
      gl.getUniformLocation(this.groundProgram, "u_cycleBands"),
      "orbit3d ground cycle-bands uniform",
    );
    this.exposureUniform = requireResource(
      gl.getUniformLocation(this.toneMapProgram, "u_exposure"),
      "orbit3d exposure uniform",
    );
    this.surface = createSurfaceResources(gl);
    gl.useProgram(this.groundProgram);
    gl.uniform1i(gl.getUniformLocation(this.groundProgram, "u_texture"), 0);
    gl.uniform1i(gl.getUniformLocation(this.groundProgram, "u_interiorDistance"), 1);
    gl.uniform1i(gl.getUniformLocation(this.groundProgram, "u_attraction"), 2);
    gl.uniform1i(gl.getUniformLocation(this.groundProgram, "u_palette"), 3);
    gl.uniform2f(
      gl.getUniformLocation(this.groundProgram, "u_planeCentre"),
      GROUND_DOMAIN.centre[0],
      GROUND_DOMAIN.centre[1],
    );
    gl.uniform2f(
      gl.getUniformLocation(this.groundProgram, "u_planeHalfSpan"),
      GROUND_DOMAIN.span[0] / 2,
      GROUND_DOMAIN.span[1] / 2,
    );
    gl.uniform1f(
      gl.getUniformLocation(this.groundProgram, "u_planeHeight"),
      MARKER_PLANE_ORBIT_VALUE * 0.56,
    );
    gl.useProgram(this.toneMapProgram);
    gl.uniform1i(gl.getUniformLocation(this.toneMapProgram, "u_accumulation"), 0);

    this.updateMarker(DEFAULT_MARKER_RE, DEFAULT_MARKER_IM);

    this.available = this.createAccumulationTarget(1, 1);
  }

  get stats(): Orbit3DStats {
    const surfaceAvailable =
      this.geometryMode === "hybrid" &&
      this.surface !== null &&
      this.accumulationDepth !== null &&
      !this.surfaceResourceFailed &&
      this.surfaceFallback === null;
    const slotCount = this.fullPointCount > 0 && this.sampleCount > 0
      ? Math.floor((this.fullPointCount + this.detailPointCount) / this.sampleCount)
      : 0;
    return {
      pointCount: this.pointCount,
      pointBudget: this.pointBudget,
      building: this.building || this.easedArrival,
      pointsArriving: this.easedArrival && !this.building && this.fullPointCount > 0,
      candidateCells: this.candidateCells,
      boundedCandidates: this.boundedCandidates,
      baseCells: this.baseCells,
      baseRows: this.baseRows,
      slotCount,
      refinedSubCells: this.refinedSubCells,
      refinedRows: this.refinedRows,
      refineRowBudget: this.refineRowBudget,
      refinedL1SubCells: this.refinedL1SubCells,
      refinedL1Rows: this.refinedL1Rows,
      refinedL2SubCells: this.refinedL2SubCells,
      refinedL2Rows: this.refinedL2Rows,
      refinedDetailSubCells: this.refinedDetailSubCells,
      detailBaseSlots: this.boundaryDetail === "active"
        ? Math.min(slotCount, this.boundaryDetailBaseCellCount)
        : slotCount,
      visiblePoints: this.visiblePoints,
      layout: this.layout,
      buildBytes: this.buildBytes,
      samplerBytes: this.samplerBytes,
      mainBoundBytes: this.mainBoundBytes,
      detailBoundBytes: this.detailBoundBytes,
      detailPoints: this.detailPointCount,
      detailRing: this.detailRing,
      detailCoreCandidates: this.detailCoreCandidates,
      detailRingCandidates: this.detailRingCandidates,
      detailCandidatesAdmitted: this.detailCandidatesAdmitted,
      detailRingCells: Array.from(this.detailRingCells),
      detailRingBoundedCells: Array.from(this.detailRingBoundedCells),
      samplingPath: this.samplingPath,
      boundaryDetail: this.boundaryDetail,
      geometryMode: this.geometryMode,
      triangleCount: this.triangleCount,
      refinedCellCount: this.refinedCellCount,
      refinedCellShare: this.refinedCellShare,
      buildMedianSliceMs: this.buildMedianSliceMs,
      buildMaxSliceMs: this.buildMaxSliceMs,
      finalisationMs: this.finalisationMs,
      bandPointCount: this.bandPointCount,
      hybridCloudPointCountBefore: this.hybridCloudPointCountBefore,
      hybridCloudPointCount: this.hybridCloudPointCount,
      hybridDrawnPointCount: this.hybridDrawnPointCount,
      peakGeometryBytes: this.peakGeometryBytes,
      sheetCoverageShare: this.sheetCoverageShare,
      samplerCoverageShare: this.samplerCoverageShare,
      surfaceAvailable,
      surfaceFallback: this.surfaceFallback,
      curveTrimmedComponentCount: this.curveTrimmedComponentCount,
      curveFallbackComponentCount: this.curveFallbackComponentCount,
    };
  }

  get markerReadout(): Orbit3DMarkerReadout {
    return { ...this.marker };
  }

  get cameraReadout(): Readonly<OrbitCameraState> {
    return { ...this.camera, target: [...this.camera.target] };
  }

  get boundaryDetailOpacity(): number {
    const progress = this.boundaryDetailFadeProgress;
    return this.boundaryDetail === "active"
      ? progress * progress * (3 - 2 * progress)
      : 0;
  }

  get ready(): boolean {
    return !this.building && this.fullPointCount > 0;
  }

  get failed(): boolean {
    return this.buildFailed;
  }

  orbit(deltaAzimuth: number, deltaElevation: number): void {
    this.camera.azimuth += deltaAzimuth;
    this.camera.elevation = Math.min(
      Math.PI / 2 - 0.08,
      Math.max(-(Math.PI / 2 - 0.08), this.camera.elevation + deltaElevation),
    );
  }

  /**
   * Slide the orbit target across the camera plane. Deltas are fractions of
   * the viewport height, so a full-height drag moves the target by one view
   * height regardless of zoom level.
   */
  pan(deltaRight: number, deltaUp: number): void {
    if (!Number.isFinite(deltaRight) || !Number.isFinite(deltaUp)) return;
    const eye = cameraEye(this.camera);
    const forward = normalise3([
      this.camera.target[0] - eye[0],
      this.camera.target[1] - eye[1],
      this.camera.target[2] - eye[2],
    ]);
    const right = normalise3(cross3(forward, [0, 1, 0]));
    const up = normalise3(cross3(right, forward));
    const viewHeight =
      2 * this.camera.distance * Math.tan(CAMERA_FIELD_OF_VIEW / 2);
    const dx = -deltaRight * viewHeight;
    const dy = deltaUp * viewHeight;
    for (let axis = 0; axis < 3; axis += 1) {
      this.camera.target[axis] = Math.min(
        CAMERA_PAN_LIMIT,
        Math.max(
          -CAMERA_PAN_LIMIT,
          this.camera.target[axis] + right[axis] * dx + up[axis] * dy,
        ),
      );
    }
  }

  syncCameraToSweep(progress: number, maxDelta: number): void {
    const start = defaultCameraState();
    const squareOn = sideCameraState();
    const phase = Math.min(1, Math.max(0, progress));
    const targetAzimuth = start.azimuth + (squareOn.azimuth - start.azimuth) * phase;
    const azimuthDelta = Math.atan2(
      Math.sin(targetAzimuth - this.camera.azimuth),
      Math.cos(targetAzimuth - this.camera.azimuth),
    );
    const targetElevation =
      start.elevation + (squareOn.elevation - start.elevation) * phase;
    const targetDistance =
      start.distance + (squareOn.distance - start.distance) * phase;
    this.camera.azimuth += Math.min(
      maxDelta,
      Math.max(-maxDelta, azimuthDelta),
    );
    this.camera.elevation += Math.min(
      maxDelta,
      Math.max(-maxDelta, targetElevation - this.camera.elevation),
    );
    if (!this.manualCameraDistance) {
      this.camera.distance += Math.min(
        maxDelta * 2,
        Math.max(-maxDelta * 2, targetDistance - this.camera.distance),
      );
    }
  }

  dolly(factor: number, viewportX = 0.5, viewportY = 0.5, aspect = 1): void {
    if (
      !Number.isFinite(factor) || factor <= 0 ||
      !Number.isFinite(viewportX) || !Number.isFinite(viewportY) ||
      !Number.isFinite(aspect) || aspect <= 0
    ) return;
    const distance = Math.min(
      CAMERA_MAX_DISTANCE,
      Math.max(CAMERA_MIN_DISTANCE, this.camera.distance * factor),
    );
    const approach = 1 - distance / this.camera.distance;
    // Translate eye and target along the pointer ray. Every point on that
    // ray keeps its projection (until passed); pan clips the translation
    // continuously at the target bounds, using the actual clamped dolly.
    this.pan(
      (0.5 - viewportX) * Math.max(0.25, aspect) * approach,
      (0.5 - viewportY) * approach,
    );
    this.camera.distance = distance;
    this.manualCameraDistance = true;
  }

  resetCamera(): void {
    this.camera = defaultCameraState();
    this.manualCameraDistance = false;
  }

  setCameraPose(pose: Orbit3DCameraPose): void {
    this.camera = pose === "side" ? sideCameraState() : defaultCameraState();
    this.manualCameraDistance = false;
  }

  projectMarker(width: number, height: number): Orbit3DProjectedPoint | null {
    const aspect = Math.max(0.25, width / Math.max(1, height));
    const matrix = cameraMatrix(aspect, this.camera);
    const world = markerWorldPosition(this.marker.re, this.marker.im);
    const clip = transformPoint(matrix, world);
    if (clip[3] <= 0) return null;
    return {
      x: clip[0] / clip[3] * 0.5 + 0.5,
      y: 0.5 - clip[1] / clip[3] * 0.5,
    };
  }

  setMarkerFromViewport(
    viewportX: number,
    viewportY: number,
    width: number,
    height: number,
  ): Orbit3DMarkerReadout | null {
    const aspect = Math.max(0.25, width / Math.max(1, height));
    const eye = cameraEye(this.camera);
    const forward = normalise3([
      this.camera.target[0] - eye[0],
      this.camera.target[1] - eye[1],
      this.camera.target[2] - eye[2],
    ]);
    const right = normalise3(cross3(forward, [0, 1, 0]));
    const cameraUp = normalise3(cross3(right, forward));
    const tangent = Math.tan(CAMERA_FIELD_OF_VIEW / 2);
    const ndcX = viewportX * 2 - 1;
    const ndcY = 1 - viewportY * 2;
    const ray = normalise3([
      forward[0] + right[0] * ndcX * tangent * aspect + cameraUp[0] * ndcY * tangent,
      forward[1] + right[1] * ndcX * tangent * aspect + cameraUp[1] * ndcY * tangent,
      forward[2] + right[2] * ndcX * tangent * aspect + cameraUp[2] * ndcY * tangent,
    ]);
    const planeY = MARKER_PLANE_ORBIT_VALUE * 0.56;
    if (Math.abs(ray[1]) < 1e-6) return null;
    const distance = (planeY - eye[1]) / ray[1];
    if (distance <= 0) return null;
    const worldX = eye[0] + ray[0] * distance;
    const worldZ = eye[2] + ray[2] * distance;
    const re = Math.min(RE_MAX, Math.max(RE_MIN, worldX / 0.78 - 0.5));
    const im = Math.min(IM_MAX, Math.max(IM_MIN, worldZ / 0.85));
    this.updateMarker(re, im);
    return this.markerReadout;
  }

  setMarker(re: number, im: number): Orbit3DMarkerReadout {
    this.updateMarker(
      Math.min(RE_MAX, Math.max(RE_MIN, re)),
      Math.min(IM_MAX, Math.max(IM_MIN, im)),
    );
    return this.markerReadout;
  }

  setPlottedIterations(value: number): void {
    this.surfaceVisibleIterations = boundedInteger(value, 1, 96, 1);
    this.lastPlottedRequest = value;
    this.visibleIterations = boundedInteger(
      Math.round(value * this.plottedScale),
      1,
      this.sampleCount,
      1,
    );
    this.refreshPointCount();
  }

  /** The Cascade reveal's position in layers, fraction included. */
  setRevealPosition(position: number): void {
    this.revealPosition = Number.isFinite(position) ? position : 0;
  }

  /** How far the reveal is into the layer after `wholeLayers`, 0 to 1. */
  private revealFraction(wholeLayers: number): number {
    const whole = Math.floor(this.revealPosition);
    return whole === wholeLayers ? this.revealPosition - whole : 0;
  }

  private beginArrival(): void {
    this.easedArrival = !prefersReducedMotion();
    this.sheetArrival.reset();
    this.pointArrival.reset();
    this.wholeSheetFrames = 0;
  }

  /** The sheets' light on screen in a frame drawn at `now`, 0 to 1. */
  private sheetFadeAt(now: number): number {
    if (!this.easedArrival) return 1;
    const fade = orbit3dSheetFade(this.sheetArrival.frame(now));
    if (fade >= 1) this.wholeSheetFrames += 1;
    return fade;
  }

  private pointPassHeld(now: number): boolean {
    const first = this.sheetArrival.firstFrameAt;
    return this.easedArrival &&
      orbit3dPointPassHeld(first === null ? null : now - first, this.wholeSheetFrames);
  }

  /** The point shader's arrival window in a frame drawn at `now`; zeros once the cloud is whole. */
  private pointArrivalAt(now: number): [number, number] {
    if (!this.easedArrival) return [0, 0];
    const window = orbit3dPointArrival(this.pointArrival.frame(now));
    return window[0] < 1 ? window : [0, 0];
  }

  /**
   * Point the VAO's attributes at one of three buffer layouts: the stacked
   * live float layout (hybrid fallback cloud), the prebaked normalized-integer
   * layout, or the packed live layout (float positions, periods, centres, boundaries,
   * weights and sample indices; a one-byte attribute has a one-byte stride,
   * which Metal cannot bind natively, so ANGLE would convert the buffer every
   * frame). The
   * shader's u_posOffset/u_posScale/u_periodScale uniforms complete the
   * dequantization in the prebaked case. Only the packed layout carries a
   * per-point sample index; the stacked layouts bind a constant 0 and keep
   * their draw-range prefix for Plotted iterations.
   */
  private configurePointAttributes(
    layout: "stacked-live" | "prebaked" | "packed",
  ): void {
    this.bindPointAttributes(this.pointVao, this.mainPointBuffers(), layout);
    this.quantizedAttributes = layout === "prebaked";
    this.layout = layout === "packed" ? "packed" : "stacked";
  }

  private mainPointBuffers(): PointBufferSet {
    return {
      positions: this.pointBuffer,
      periods: this.periodBuffer,
      centres: this.centreBuffer,
      boundaries: this.boundaryBuffer,
      weights: this.weightBuffer,
      sampleIndices: this.sampleIndexBuffer,
    };
  }

  private bindPointAttributes(
    vao: WebGLVertexArrayObject,
    buffers: PointBufferSet,
    layout: "stacked-live" | "prebaked" | "packed",
  ): void {
    const gl = this.gl;
    const quantized = layout === "prebaked";
    gl.bindVertexArray(vao);
    const attribute = (
      buffer: WebGLBuffer,
      name: string,
      size: number,
      type: number,
      normalized: boolean,
    ): void => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      const location = gl.getAttribLocation(this.pointProgram, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, type, normalized, 0, 0);
    };
    const scalarType = quantized ? gl.UNSIGNED_BYTE : gl.FLOAT;
    attribute(
      buffers.positions,
      "a_position",
      3,
      quantized ? gl.UNSIGNED_SHORT : gl.FLOAT,
      quantized,
    );
    attribute(buffers.periods, "a_period", 1, scalarType, quantized);
    // The centre shares the z coordinate's quantization, so the shader
    // dequantizes it with u_posOffset.z / u_posScale.z alongside a_position.
    attribute(
      buffers.centres,
      "a_centre",
      1,
      quantized ? gl.UNSIGNED_SHORT : gl.FLOAT,
      quantized,
    );
    attribute(buffers.boundaries, "a_boundary", 1, scalarType, quantized);
    attribute(buffers.weights, "a_weight", 1, scalarType, quantized);
    const sampleIndexLocation = gl.getAttribLocation(this.pointProgram, "a_sampleIndex");
    if (layout === "packed") {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers.sampleIndices);
      gl.enableVertexAttribArray(sampleIndexLocation);
      gl.vertexAttribPointer(sampleIndexLocation, 1, gl.FLOAT, false, 0, 0);
    } else {
      gl.disableVertexAttribArray(sampleIndexLocation);
      gl.vertexAttrib1f(sampleIndexLocation, 0);
    }
  }

  /** Force the CPU sampling path for live builds (diagnostic override). */
  setForceCpuSampling(force: boolean): void {
    this.forceCpuSampling = force;
  }

  /**
   * Read back the uploaded sample-index attribute of a packed cloud for the
   * first `count` points of each row (point index row * slotCount + slot),
   * straight from the GPU buffer. Empty for a stacked cloud.
   */
  readSampleIndices(count: number): Float32Array {
    if (this.layout !== "packed" || this.fullPointCount === 0) return new Float32Array(0);
    const gl = this.gl;
    const slotCount = Math.floor(this.fullPointCount / Math.max(1, this.sampleCount));
    const perRow = Math.max(0, Math.min(count, slotCount));
    const out = new Float32Array(perRow * this.sampleCount);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sampleIndexBuffer);
    for (let row = 0; row < this.sampleCount; row += 1) {
      gl.getBufferSubData(
        gl.ARRAY_BUFFER,
        row * slotCount * Float32Array.BYTES_PER_ELEMENT,
        out,
        row * perRow,
        perRow,
      );
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return out;
  }

  /**
   * The jobs a tail-refinement level sampled in the last live build, from
   * the arrays the builder sampled. Empty while building and for a prebaked
   * cloud.
   */
  readRefineJobs(level: 1 | 2, count: number): { total: number; jobs: OrbitRefineJobReadout[] } {
    if (this.building) return { total: 0, jobs: [] };
    return readRefineJobs(
      level === 1 ? this.refineJobRecords.level1 : this.refineJobRecords.level2,
      count,
    );
  }

  /** Uploaded live attributes only; no CPU copy survives the build. */
  readPoints(first: number, count: number): {
    positions: Float32Array; periods: Float32Array; centres: Float32Array;
    sampleIndices: Float32Array;
  } {
    const total = this.fullPointCount + this.detailPointCount;
    const start = Math.max(0, Math.min(total, Math.floor(first)));
    const length = this.quantizedAttributes || this.building ? 0
      : Math.max(0, Math.min(Math.floor(count), total - start));
    return {
      positions: this.readPointAttribute((buffers) => buffers.positions, start, length, 3),
      periods: this.readPointAttribute((buffers) => buffers.periods, start, length),
      centres: this.readPointAttribute((buffers) => buffers.centres, start, length),
      sampleIndices: this.layout === "packed"
        ? this.readPointAttribute((buffers) => buffers.sampleIndices, start, length)
        : new Float32Array(0),
    };
  }

  /**
   * Read one attribute over point indices that run through the lower tiers'
   * block and on into the raised tier's, when that is stored apart.
   */
  private readPointAttribute(
    pick: (buffers: PointBufferSet) => WebGLBuffer,
    start: number,
    length: number,
    components = 1,
  ): Float32Array {
    const out = new Float32Array(length * components);
    const mainCount = Math.max(0, Math.min(length, this.fullPointCount - start));
    if (mainCount > 0) {
      out.set(this.readFloatAttribute(pick(this.mainPointBuffers()), start, mainCount, components));
    }
    const detailCount = length - mainCount;
    if (detailCount > 0) {
      const detailFirst = Math.max(0, start - this.fullPointCount);
      out.set(
        this.readFloatAttribute(pick(this.detailBuffers), detailFirst, detailCount, components),
        mainCount * components,
      );
    }
    return out;
  }

  /** Sheet positions retain grid coordinates; width and height map them to c. */
  readSurface(): {
    positions: Float32Array; periods: Float32Array; centres: Float32Array;
    width: number; height: number;
  } {
    const gl = this.gl;
    const surface = this.surface;
    let count = 0;
    if (surface && !this.building && this.triangleCount > 0) {
      const previous = gl.getParameter(gl.ARRAY_BUFFER_BINDING) as WebGLBuffer | null;
      gl.bindBuffer(gl.ARRAY_BUFFER, surface.periodBuffer);
      count = Number(gl.getBufferParameter(gl.ARRAY_BUFFER, gl.BUFFER_SIZE)) / 4;
      gl.bindBuffer(gl.ARRAY_BUFFER, previous);
    }
    return {
      positions: surface ? this.readFloatAttribute(surface.positionBuffer, 0, count, 3) : new Float32Array(0),
      periods: surface ? this.readFloatAttribute(surface.periodBuffer, 0, count) : new Float32Array(0),
      centres: surface ? this.readFloatAttribute(surface.centreBuffer, 0, count) : new Float32Array(0),
      width: this.surfaceGridWidth,
      height: this.surfaceGridHeight,
    };
  }

  private readFloatAttribute(buffer: WebGLBuffer, first: number, count: number, components = 1): Float32Array {
    const out = new Float32Array(count * components);
    if (out.length === 0) return out;
    const gl = this.gl;
    const previous = gl.getParameter(gl.ARRAY_BUFFER_BINDING) as WebGLBuffer | null;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.getBufferSubData(gl.ARRAY_BUFFER, first * components * 4, out);
    gl.bindBuffer(gl.ARRAY_BUFFER, previous);
    return out;
  }

  private resetLayoutStats(): void {
    this.candidateCells = 0;
    this.boundedCandidates = 0;
    this.baseCells = 0;
    this.baseRows = 0;
    this.refinedSubCells = 0;
    this.refinedRows = 0;
    this.refineRowBudget = 0;
    this.refinedL1SubCells = 0;
    this.refinedL1Rows = 0;
    this.refinedL2SubCells = 0;
    this.refinedL2Rows = 0;
    this.refinedDetailSubCells = 0;
    this.detailRing = 0;
    this.detailCoreCandidates = 0;
    this.detailRingCandidates = 0;
    this.detailCandidatesAdmitted = 0;
    this.detailRingCells = new Uint32Array(6);
    this.detailRingBoundedCells = new Uint32Array(6);
    this.refineJobRecords = { level1: null, level2: null };
    this.buildBytes = 0;
    this.samplerBytes = 0;
    this.mainBoundBytes = 0;
    this.detailBoundBytes = 0;
    this.rowsBySampleIndex = new Uint32Array(0);
    this.visiblePoints = 0;
  }

  /** Swap in a prebaked cloud, replacing whatever the live build produced. */
  private applyPrebaked(cloud: PrebakedCloud, paramSampleCount: number): void {
    this.cancelBuild();
    const gl = this.gl;
    clearGlErrors(gl);
    const upload = (buffer: WebGLBuffer, data: Uint16Array | Uint8Array): void => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    };
    upload(this.pointBuffer, cloud.positions);
    upload(this.periodBuffer, cloud.periods);
    upload(this.centreBuffer, cloud.centres);
    upload(this.boundaryBuffer, cloud.boundaries);
    upload(this.weightBuffer, cloud.weights);
    requireNoGlError(gl, "prebaked orbit3d upload");
    this.configurePointAttributes("prebaked");
    this.releaseDetailBlock();
    this.resetLayoutStats();
    this.mainBoundBytes = cloud.positions.byteLength
      + cloud.periods.byteLength
      + cloud.centres.byteLength
      + cloud.boundaries.byteLength
      + cloud.weights.byteLength;
    this.samplingPath = "prebaked";
    this.boundaryDetail = "off";
    this.boundaryDetailBaseCellCount = 0;
    this.resetBoundaryDetailFade();
    this.buildFailed = false;
    this.sampleCount = cloud.sampleCount;
    this.plottedScale = cloud.sampleCount / Math.max(1, paramSampleCount);
    this.fullPointCount = cloud.cellCount * cloud.sampleCount;
    this.pointBudget = this.fullPointCount;
    this.visibleIterations = boundedInteger(
      Math.round(this.lastPlottedRequest * this.plottedScale),
      1,
      this.sampleCount,
      1,
    );
    this.refreshPointCount();
  }

  rebuild(
    width: number,
    height: number,
    params: OrbitParams,
    _viewportWidth = width,
    viewportHeight = height,
  ): void {
    this.cancelBuild();
    this.easedArrival = false;
    this.resetBoundaryDetailFade();
    this.manualCameraDistance = false;
    this.buildFailed = false;
    const generation = this.buildGeneration;
    const inputWidth = Math.max(1, Math.floor(width));
    const inputHeight = Math.max(1, Math.floor(height));
    const sampleCount = boundedInteger(
      params.sampleCount,
      8,
      96,
      DEFAULT_SAMPLE_COUNT,
    );
    const plottedIterations = Math.min(
      sampleCount,
      boundedInteger(params.plottedIterations, 1, 96, sampleCount),
    );
    const warmupIterations = boundedInteger(
      params.warmupIterations,
      16,
      2000,
      DEFAULT_WARMUP_ITERATIONS,
    );
    const realSliceOnly = params.realSliceOnly === true;
    this.plottedScale = 1;
    this.lastPlottedRequest = plottedIterations;
    this.geometryMode = params.geometryMode === "hybrid" ? "hybrid" : "cloud";
    this.triangleCount = 0;
    this.refinedCellCount = 0;
    this.refinedCellShare = 0;
    this.buildMedianSliceMs = 0;
    this.buildMaxSliceMs = 0;
    this.finalisationMs = 0;
    this.bandPointCount = 0;
    this.hybridCloudPointCountBefore = 0;
    this.hybridCloudPointCount = 0;
    this.peakGeometryBytes = 0;
    this.sheetCoverageShare = 0;
    this.samplerCoverageShare = 0;
    this.surfaceVisibleIterations = plottedIterations;
    this.pointHybridCull = false;
    this.pointCoverageCull = false;
    this.fixedDetailLayout = false;
    this.hybridDrawnPointCount = 0;
    this.surfaceFallback = null;
    this.curveTrimmedComponentCount = 0;
    this.curveFallbackComponentCount = 0;
    if (this.geometryMode === "hybrid") {
      if (realSliceOnly) {
        this.surfaceFallback = "real-slice-only";
      } else if (!this.surface || this.surfaceResourceFailed) {
        this.surfaceFallback = "surface-resources";
      } else if (!this.accumulationDepth) {
        this.surfaceFallback = "depth-target";
      } else {
        this.samplingPath = "cpu-sampled";
        this.boundaryDetail = "off";
        this.boundaryDetailBaseCellCount = 0;
        try {
          this.rebuildHybrid(
            inputWidth,
            inputHeight,
            sampleCount,
            plottedIterations,
            warmupIterations,
            generation,
            viewportHeight,
            params.tailRefinement,
            params.boundaryDetail,
          );
          return;
        } catch (error) {
          console.error(
            "logistic-mandelbrot: hybrid surface build failed; falling back to cloud",
            error,
          );
          this.surfaceResourceFailed = true;
          this.surfaceFallback = "surface-allocation";
          this.easedArrival = false;
        }
      }
    }
    // A baked cloud supersedes the live build for the full 2D view: the live
    // build still starts (and paints first, since the file is large), then the
    // baked buffers swap in when the fetch resolves. Sampling params are baked
    // into the file, so they only apply to a live build.
    const bakedFile = !realSliceOnly && typeof params.modelSource === "string"
      ? bakedFileFor(params.modelSource)
      : null;
    if (bakedFile) {
      void fetchPrebaked(bakedFile).then((cloud) => {
        if (cloud && generation === this.buildGeneration) {
          try {
            this.applyPrebaked(cloud, sampleCount);
          } catch (error) {
            console.error(
              "logistic-mandelbrot: prebaked cloud upload failed; rebuilding live",
              error,
            );
            this.rebuild(width, height, { ...params, modelSource: "live" });
          }
        }
      });
    }
    // Density no longer scales the build: the full budget is always built and
    // the slider culls cells in the vertex shader, so moving it is instant.
    const gpuSampler = this.forceCpuSampling ? null : this.orbitSampler;
    const cloudPlan = orbitCloudBuildPlan(
      inputWidth,
      inputHeight,
      sampleCount,
      warmupIterations,
      realSliceOnly,
      params.tailRefinement,
      params.boundaryDetail,
      bakedFile !== null,
      gpuSampler !== null,
    );
    let {
      pointBudget,
      maxSlots,
      refineActive,
      baseSlotCap,
      sampleWidth,
      sampleHeight,
      refineSubCells,
      refineRowBudget,
      refineCandidateCap,
      candidateCapFor,
      refineWarmup,
    } = cloudPlan;
    const {
      boundaryDetailRequested,
      boundaryDetailActive,
      gpuPointBudget,
      gpuMaxSlots,
      boundaryDetailRing,
      boundaryDetailCandidateCap,
    } = cloudPlan;

    this.pointCount = 0;
    this.fullPointCount = 0;
    this.releaseDetailBlock();
    this.resetLayoutStats();
    this.pointBudget = gpuPointBudget;
    this.sampleCount = sampleCount;
    this.visibleIterations = plottedIterations;
    this.building = true;
    this.boundaryDetail = boundaryDetailRequested
      ? boundaryDetailActive
        ? "active"
        : "degraded"
      : "off";
    this.boundaryDetailBaseCellCount = 0;

    if (gpuSampler) {
      try {
        const cloud = buildGpuOrbitCloud(gpuSampler, {
          sampleWidth,
          sampleHeight,
          sampleCount,
          warmupIterations,
          realSliceOnly,
          maxSlots: gpuMaxSlots,
          gpuPointBudget,
          baseSlotCap,
          refineActive,
          refineRowBudget,
          refineCandidateCap,
          refineCandidateCapFor: candidateCapFor,
          refineWarmup,
          refineSubdivision: REFINE_SUBDIVISION,
          boundaryDetailActive,
          boundaryDetailRing,
          boundaryDetailCandidateCap,
          boundaryDetailWarmup: BOUNDARY_DETAIL_WARMUP,
          boundaryDetailSubdivision: BOUNDARY_DETAIL_SUBDIVISION,
          boundaryDetailPointWeight: BOUNDARY_DETAIL_POINT_WEIGHT,
        });
        if (cloud) {
          this.applyLiveCloud(cloud, "GPU orbit3d upload");
          this.samplingPath = "gpu-sampled";
          this.building = false;
          return;
        }
      } catch (error) {
        console.error(
          "logistic-mandelbrot: GPU cloud build failed; falling back to CPU sampling",
          error,
        );
      }
    }

    // The diagnostic override reports the plain CPU path; an unavailable or
    // failed GPU sampler keeps reporting the failure.
    this.samplingPath = this.forceCpuSampling && this.orbitSampler
      ? "cpu-sampled"
      : "cpu-sampled-gpu-failed";
    if (gpuSampler) {
      ({
        pointBudget,
        maxSlots,
        refineActive,
        baseSlotCap,
        sampleWidth,
        sampleHeight,
        refineSubCells,
        refineRowBudget,
        refineCandidateCap,
        candidateCapFor,
        refineWarmup,
      } = orbitCloudBuildPlan(
        inputWidth,
        inputHeight,
        sampleCount,
        warmupIterations,
        realSliceOnly,
        params.tailRefinement,
        params.boundaryDetail,
        bakedFile !== null,
        false,
      ));
    }
    this.pointBudget = pointBudget;
    if (boundaryDetailRequested) this.boundaryDetail = "degraded";
    this.boundaryDetailBaseCellCount = 0;

    // Packed layout built in place: rows are sample-major over a build-time
    // stride of maxSlots slots and compacted to the final slot count at the
    // end. Every array is sized to the point budget or to the candidate grid,
    // never to candidates times sampleCount. Until the sweep ends, the
    // boundary array holds each occupied row's grid cell (exact in float32
    // below 2^24) so the escape-distance field can be applied per cell once
    // the whole grid is known; -1 marks a hidden row.
    const candidateCount = sampleWidth * sampleHeight;
    const capacity = maxSlots * sampleCount;
    const positions = new Float32Array(capacity * 3);
    const periods = new Float32Array(capacity);
    const centres = new Float32Array(capacity);
    const boundaries = new Float32Array(capacity).fill(-1);
    const weights = new Float32Array(capacity);
    const sampleIndices = new Float32Array(capacity).fill(sampleCount);
    const rowsBySampleIndex = new Uint32Array(sampleCount);
    const orbitSamples = new Float32Array(sampleCount);
    const escapeMask = new Uint8Array(candidateCount);
    const order = admissionOrder(candidateCount);
    const basePacker = new SlotPacker(sampleCount);
    const measure: AttractorCellMeasure = { interior: 1, centre: 0, spread: 0, sampleCentres: new Float32Array(sampleCount) };
    const refineCandidates = new Int32Array(refineActive ? refineCandidateCap : 0);
    // The (re, im) the sweep sampled for each level-1 candidate: level 1
    // subdivides from these, and the diagnostic hook reports them as parents.
    const refineCandidateCentres = new Float64Array(
      refineActive ? refineCandidateCap * 2 : 0,
    );
    const cellW = (RE_MAX - RE_MIN) / sampleWidth;
    const cellH = (IM_MAX - IM_MIN) / sampleHeight;
    const refineSlotCap = refineActive
      ? Math.floor(refineRowBudget / sampleCount)
      : 0;
    let cursor = 0;
    let boundedSeen = 0;
    let baseCells = 0;
    let admitting = true;
    let interestingSeen = 0;
    let baseSlots = 0;
    // Level 1: the tails tier, packed first within the refinement row budget.
    let refineJobs = -1;
    let refineCursor = 0;
    let refineOrder: Uint32Array = new Uint32Array(0);
    let refinePacker: SlotPacker | null = null;
    let refineSubCellsStored = 0;
    let refineAdmitting = true;
    let level1Coordinates = new Float64Array(0);
    let level1ParentIndices = new Int32Array(0);
    let level1Sampled = new Int32Array(0);
    let level1SampledCount = 0;
    let level1TailMask = new Uint8Array(0);
    let level1Slots = 0;
    // Level 2: the level-1 sub-cells that still sampled as tails, within
    // the rows level 1 left.
    let level2Jobs = -1;
    let level2Cursor = 0;
    let level2SlotCap = 0;
    let level2Order: Uint32Array = new Uint32Array(0);
    let level2Packer: SlotPacker | null = null;
    let level2SubCellsStored = 0;
    let level2Admitting = true;
    let level2Candidates = new Int32Array(0);
    let level2Coordinates = new Float64Array(0);
    let level2ParentIndices = new Int32Array(0);
    let level2Sampled = new Int32Array(0);
    let level2SampledCount = 0;

    const writeCell = (
      slot: number,
      row: number,
      rows: number,
      cRe: number,
      cIm: number,
      period: number,
      weight: number,
      cell: number,
    ): void => {
      for (let k = 0; k < rows; k += 1) {
        const point = (row + k) * maxSlots + slot;
        const offset = point * 3;
        positions[offset] = cRe;
        positions[offset + 1] = cIm;
        positions[offset + 2] = orbitSamples[k];
        periods[point] = period;
        centres[point] = measure.sampleCentres![k];
        boundaries[point] = cell;
        weights[point] = weight;
        sampleIndices[point] = k;
        rowsBySampleIndex[k] += 1;
      }
    };

    const runBuildSlice = (budgetMs: number): void => {
      if (generation !== this.buildGeneration) return;
      const stopAt = performance.now() + budgetMs;
      // The sweep visits the candidate grid in admission order, so the base
      // tier's kept set is a spatially uniform prefix when the row budget
      // binds and nothing is swapped out afterwards.
      while (cursor < candidateCount && performance.now() < stopAt) {
        const cell = order[cursor];
        cursor += 1;
        const x = cell % sampleWidth;
        const y = (cell - x) / sampleWidth;
        const cRe = cellCoordinate(RE_MIN, RE_MAX, x, sampleWidth);
        const cIm =
          realSliceOnly || y === Math.floor(sampleHeight / 2)
            ? 0
            : cellCoordinate(IM_MIN, IM_MAX, y, sampleHeight);
        const result = sampleAttractorCell(
          cRe,
          cIm,
          warmupIterations,
          sampleCount,
          orbitSamples,
          0,
          measure,
        );
        if (result === ESCAPED) {
          escapeMask[cell] = 1;
          continue;
        }
        boundedSeen += 1;
        if (admitting) {
          const rows = distinctPointCount(result, sampleCount);
          if (!basePacker.fitsOpenSlot(rows) && basePacker.slotCount >= baseSlotCap) {
            admitting = false;
          } else {
            const { slot, row } = basePacker.place(rows);
            writeCell(slot, row, rows, cRe, cIm, result, 1, cell);
            baseCells += 1;
          }
        }
        if (refineActive && isRefineCandidate(result, 1)) {
          const candidateSlot = reservoirSlot(
            interestingSeen,
            refineCandidateCap,
          );
          interestingSeen += 1;
          if (candidateSlot >= 0) {
            refineCandidates[candidateSlot] = cell;
            refineCandidateCentres[candidateSlot * 2] = cRe;
            refineCandidateCentres[candidateSlot * 2 + 1] = cIm;
          }
        }
      }

      if (cursor < candidateCount) {
        this.buildTimer = window.setTimeout(() => buildSlice(BUILD_SLICE_MS), 0);
        return;
      }

      if (refineJobs < 0) {
        // Level 1 gets the refinement row budget; its jobs are visited in a
        // uniform order and admitted until its slots are full.
        baseSlots = basePacker.slotCount;
        const candidateTotal = Math.min(interestingSeen, refineCandidateCap);
        refineJobs = refineActive && refineSlotCap > 0
          ? candidateTotal * refineSubCells
          : 0;
        refineOrder = admissionOrder(refineJobs, CPU_REFINEMENT_ADMISSION_SEED);
        refinePacker = new SlotPacker(sampleCount);
        level1Coordinates = new Float64Array(refineJobs * 2);
        level1ParentIndices = new Int32Array(refineJobs);
        level1Sampled = new Int32Array(refineJobs);
        level1TailMask = new Uint8Array(refineJobs);
        for (let candidate = 0; candidate * refineSubCells < refineJobs; candidate += 1) {
          const first = candidate * refineSubCells;
          level1Coordinates.set(
            subCellCentres(
              refineCandidateCentres[candidate * 2],
              refineCandidateCentres[candidate * 2 + 1],
              cellW,
              cellH,
              REFINE_SUBDIVISION,
            ),
            first * 2,
          );
          level1ParentIndices.fill(candidate, first, first + refineSubCells);
        }
      }
      while (
        refineAdmitting &&
        refineCursor < refineJobs &&
        performance.now() < stopAt
      ) {
        const job = refineOrder[refineCursor];
        refineCursor += 1;
        const parent = refineCandidates[level1ParentIndices[job]];
        const subRe = level1Coordinates[job * 2];
        const subIm = level1Coordinates[job * 2 + 1];
        const result = sampleAttractorCell(
          subRe,
          subIm,
          refineWarmup,
          sampleCount,
          orbitSamples,
          0,
          measure,
        );
        level1Sampled[level1SampledCount] = job;
        level1SampledCount += 1;
        if (result === ESCAPED) continue;
        if (isRefineCandidate(result, 2)) level1TailMask[job] = 1;
        const packer = refinePacker as SlotPacker;
        const rows = distinctPointCount(result, sampleCount);
        if (!packer.fitsOpenSlot(rows) && packer.slotCount >= refineSlotCap) {
          refineAdmitting = false;
          break;
        }
        const { slot, row } = packer.place(rows);
        writeCell(
          baseSlots + slot,
          row,
          rows,
          subRe,
          subIm,
          result,
          refinePointWeight(1),
          parent,
        );
        refineSubCellsStored += 1;
      }

      if (refineAdmitting && refineCursor < refineJobs) {
        this.buildTimer = window.setTimeout(() => buildSlice(BUILD_SLICE_MS), 0);
        return;
      }

      if (level2Jobs < 0) {
        // Level 2 takes the rows level 1 left, within the refinement slot
        // cap. Its candidates are the sampled level-1 jobs that are still
        // tails, reservoir-capped like level 1's; each is subdivided from
        // its own centre and size, and the jobs are visited in a uniform
        // order of their own.
        level1Slots = refinePacker?.slotCount ?? 0;
        const level2Rows = refineActive
          ? splitLevelRows(refineRowBudget, refinePacker?.rowCount ?? 0).level2
          : 0;
        level2SlotCap = Math.min(
          Math.floor(level2Rows / sampleCount),
          refineSlotCap - level1Slots,
        );
        const level2CandidateCap = level2SlotCap > 0
          ? candidateCapFor(level2Rows, refineSubCells)
          : 0;
        level2Candidates = new Int32Array(level2CandidateCap);
        let level2Seen = 0;
        for (let index = 0; index < level1SampledCount && level2CandidateCap > 0; index += 1) {
          const job = level1Sampled[index];
          if (level1TailMask[job] !== 1) continue;
          const candidateSlot = reservoirSlot(level2Seen, level2CandidateCap);
          level2Seen += 1;
          if (candidateSlot >= 0) level2Candidates[candidateSlot] = job;
        }
        const level2CandidateTotal = Math.min(level2Seen, level2CandidateCap);
        level2Jobs = level2CandidateTotal * refineSubCells;
        level2Coordinates = new Float64Array(level2Jobs * 2);
        level2ParentIndices = new Int32Array(level2Jobs);
        level2Sampled = new Int32Array(level2Jobs);
        for (let candidate = 0; candidate < level2CandidateTotal; candidate += 1) {
          const parentJob = level2Candidates[candidate];
          const first = candidate * refineSubCells;
          level2Coordinates.set(
            subCellCentres(
              level1Coordinates[parentJob * 2],
              level1Coordinates[parentJob * 2 + 1],
              cellW / REFINE_SUBDIVISION,
              cellH / REFINE_SUBDIVISION,
              REFINE_SUBDIVISION,
            ),
            first * 2,
          );
          level2ParentIndices.fill(parentJob, first, first + refineSubCells);
        }
        level2Order = admissionOrder(level2Jobs, CPU_LEVEL2_ADMISSION_SEED);
        level2Packer = new SlotPacker(sampleCount);
      }
      while (
        level2Admitting &&
        level2Cursor < level2Jobs &&
        performance.now() < stopAt
      ) {
        const job = level2Order[level2Cursor];
        level2Cursor += 1;
        const parent =
          refineCandidates[level1ParentIndices[level2ParentIndices[job]]];
        const subRe = level2Coordinates[job * 2];
        const subIm = level2Coordinates[job * 2 + 1];
        const result = sampleAttractorCell(
          subRe,
          subIm,
          refineWarmup,
          sampleCount,
          orbitSamples,
          0,
          measure,
        );
        level2Sampled[level2SampledCount] = job;
        level2SampledCount += 1;
        if (result === ESCAPED) continue;
        const packer = level2Packer as SlotPacker;
        const rows = distinctPointCount(result, sampleCount);
        if (!packer.fitsOpenSlot(rows) && packer.slotCount >= level2SlotCap) {
          level2Admitting = false;
          break;
        }
        const { slot, row } = packer.place(rows);
        writeCell(
          baseSlots + level1Slots + slot,
          row,
          rows,
          subRe,
          subIm,
          result,
          refinePointWeight(2),
          parent,
        );
        level2SubCellsStored += 1;
      }

      if (level2Admitting && level2Cursor < level2Jobs) {
        this.buildTimer = window.setTimeout(() => buildSlice(BUILD_SLICE_MS), 0);
        return;
      }
      const slotCount = baseSlots + level1Slots + (level2Packer?.slotCount ?? 0);
      // Distance to the escape boundary is only knowable once the whole grid
      // has been swept, so the per-point attribute replaces the grid cell
      // each occupied row recorded during the sweep.
      const cellScale = realSliceOnly
        ? (RE_MAX - RE_MIN) / sampleWidth
        : ((RE_MAX - RE_MIN) / sampleWidth + (IM_MAX - IM_MIN) / sampleHeight) / 2;
      const distances = boundaryDistanceField(escapeMask, sampleWidth, sampleHeight);
      for (let row = 0; row < sampleCount; row += 1) {
        for (let slot = 0; slot < slotCount; slot += 1) {
          const point = row * maxSlots + slot;
          const cell = boundaries[point];
          boundaries[point] = cell < 0
            ? 0
            : Math.min(1, distances[cell] * cellScale);
        }
      }
      for (let row = 1; row < sampleCount; row += 1) {
        const source = row * maxSlots;
        const target = row * slotCount;
        positions.copyWithin(target * 3, source * 3, (source + slotCount) * 3);
        periods.copyWithin(target, source, source + slotCount);
        centres.copyWithin(target, source, source + slotCount);
        boundaries.copyWithin(target, source, source + slotCount);
        weights.copyWithin(target, source, source + slotCount);
        sampleIndices.copyWithin(target, source, source + slotCount);
      }
      const completedPointCount = slotCount * sampleCount;
      this.applyLiveCloud(
        {
          positions: positions.subarray(0, completedPointCount * 3),
          periods: periods.subarray(0, completedPointCount),
          centres: centres.subarray(0, completedPointCount),
          boundaries: boundaries.subarray(0, completedPointCount),
          weights: weights.subarray(0, completedPointCount),
          sampleIndices: sampleIndices.subarray(0, completedPointCount),
          sampleCount,
          slotCount,
          boundaryDetailBaseSlots: 0,
          candidateCells: candidateCount,
          boundedCandidates: boundedSeen,
          baseCells,
          baseRows: basePacker.rowCount,
          refinedSubCells: refineSubCellsStored + level2SubCellsStored,
          refinedRows: (refinePacker?.rowCount ?? 0) + (level2Packer?.rowCount ?? 0),
          refineRowBudget: refineActive ? refineRowBudget : 0,
          refinedL1SubCells: refineSubCellsStored,
          refinedL1Rows: refinePacker?.rowCount ?? 0,
          refinedL2SubCells: level2SubCellsStored,
          refinedL2Rows: level2Packer?.rowCount ?? 0,
          refinedDetailSubCells: 0,
          detailRing: 0,
          detailCoreCandidates: 0,
          detailRingCandidates: 0,
          detailCandidatesAdmitted: 0,
          detailRingCells: new Uint32Array(6),
          detailRingBoundedCells: new Uint32Array(6),
          refineJobs: {
            level1: level1SampledCount === 0
              ? null
              : {
                  total: level1SampledCount,
                  sampled: level1Sampled,
                  coordinates: level1Coordinates,
                  parentIndices: level1ParentIndices,
                  parentCoordinates: refineCandidateCentres,
                  parentWidth: cellW,
                  parentHeight: cellH,
                },
            level2: level2SampledCount === 0
              ? null
              : {
                  total: level2SampledCount,
                  sampled: level2Sampled,
                  coordinates: level2Coordinates,
                  parentIndices: level2ParentIndices,
                  parentCoordinates: level1Coordinates,
                  parentWidth: cellW / REFINE_SUBDIVISION,
                  parentHeight: cellH / REFINE_SUBDIVISION,
                },
          },
          rowsBySampleIndex,
          buildBytes: positions.byteLength
            + periods.byteLength
            + centres.byteLength
            + boundaries.byteLength
            + weights.byteLength
            + sampleIndices.byteLength
            + escapeMask.byteLength
            + order.byteLength
            + distances.byteLength
            + refineCandidates.byteLength
            + refineCandidateCentres.byteLength
            + refineOrder.byteLength
            + level1Coordinates.byteLength
            + level1ParentIndices.byteLength
            + level1Sampled.byteLength
            + level1TailMask.byteLength
            + level2Candidates.byteLength
            + level2Coordinates.byteLength
            + level2ParentIndices.byteLength
            + level2Sampled.byteLength
            + level2Order.byteLength,
          samplerBytes: 0,
        },
        "CPU orbit3d upload",
      );
      this.buildTimer = null;
      this.building = false;
      this.pendingSlice = null;
    };

    const buildSlice = (budgetMs: number): void => {
      try {
        runBuildSlice(budgetMs);
      } catch (error) {
        if (generation !== this.buildGeneration) return;
        console.error(
          "logistic-mandelbrot: CPU cloud build failed; falling back to the 2D field",
          error,
        );
        this.pointCount = 0;
        this.fullPointCount = 0;
        this.releaseDetailBlock();
        this.buildTimer = null;
        this.building = false;
        this.buildFailed = true;
        this.pendingSlice = null;
      }
    };

    this.pendingSlice = buildSlice;
    buildSlice(BUILD_SLICE_MS);
  }

  private rebuildHybrid(
    inputWidth: number,
    inputHeight: number,
    sampleCount: number,
    plottedIterations: number,
    warmupIterations: number,
    generation: number,
    viewportHeight: number,
    tailRefinement: number | boolean | string | undefined,
    boundaryDetail: number | boolean | string | undefined,
  ): void {
    const gridSize = surfaceGridSizeFor(inputWidth * inputHeight);
    const sampleWidth = gridSize;
    const sampleHeight = gridSize;
    const cellCount = sampleWidth * sampleHeight;
    const coarseQuadCount = Math.max(0, (sampleWidth - 1) * (sampleHeight - 1));
    const pointBudget = Math.max(sampleCount, pointBudgetFor(inputWidth * inputHeight));
    const cloudPlan = orbitCloudBuildPlan(
      inputWidth,
      inputHeight,
      sampleCount,
      warmupIterations,
      false,
      tailRefinement,
      boundaryDetail,
      false,
      this.orbitSampler !== null,
    );
    const samples = new Float32Array(cellCount * sampleCount);
    const sampleCentres = new Float32Array(cellCount * sampleCount);
    const periods = new Int16Array(cellCount);
    const classifiedPeriods = new Int16Array(cellCount);
    const classifiedCycleRe = new Float64Array(cellCount);
    const classifiedCycleIm = new Float64Array(cellCount);
    const classifiedMultiplierAngles = new Float64Array(cellCount);
    const interiors = new Float32Array(cellCount);
    const centres = new Float32Array(cellCount);
    const boundaries = new Float32Array(cellCount);
    const dissolves = new Float32Array(cellCount).fill(1);
    const escaped = new Uint8Array(cellCount);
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
    const sliceDurations: number[] = [];
    const surfacePointWidth = (sampleWidth - 1) * SURFACE_POINT_KEY_STEPS + 1;
    let phase:
      | "coarse"
      | "cloud-curve-trace"
      | "dissolve"
      | "band-scan"
      | "cloud-scan"
      | "refinement-scan" = "coarse";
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

    this.pointCount = 0;
    this.fullPointCount = 0;
    this.releaseDetailBlock();
    this.pointBudget = pointBudget;
    this.sampleCount = sampleCount;
    this.visibleIterations = plottedIterations;
    this.surfaceVisibleIterations = plottedIterations;
    this.surfaceGridWidth = sampleWidth;
    this.surfaceGridHeight = sampleHeight;
    this.surfaceCloudCellCount = cloudPlan.sampleWidth * cloudPlan.sampleHeight;
    this.edgeFieldReady = false;
    this.building = true;
    this.beginArrival();

    const buildSlice = (budgetMs: number): void => {
      if (generation !== this.buildGeneration) return;
      this.buildTimer = null;
      const sliceStart = performance.now();
      const stopAt = sliceStart + budgetMs;
      while (true) {
        if (phase === "coarse") {
          if (cell >= cellCount) {
            componentRegions = prepareAnalyticCatalogue();
            phase = "cloud-curve-trace";
            continue;
          }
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
            if (result > 0) sheetPeriodicCellCount += 1;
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
            phase = "band-scan";
            continue;
          }
          prepareDissolveCell(dissolveCell);
          dissolveCell += 1;
        } else if (phase === "band-scan") {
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
                const sample = sampleSurfacePoint(x, y, pointImaginary);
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
            prepareEdgeDilation();
            phase = "refinement-scan";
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
              const sample = sampleSurfacePoint(x, y, pointImaginary);
              if (sample.period === 0 && !sample.escaped) {
                pointSampleKeys.add(key);
                cloudSamples.push({ x, y, sample });
              }
            }
          }
          cloudScan += 1;
        } else {
          if (refinementScan >= coarseQuadCount) {
            admitHeightRefinement();
            recordSlice(sliceStart, budgetMs);
            finaliseHybrid();
            return;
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
        }

        if (performance.now() >= stopAt) {
          recordSlice(sliceStart, budgetMs);
          this.buildTimer = window.setTimeout(() => buildSlice(BUILD_SLICE_MS), 0);
          return;
        }
      }
    };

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
        classification.period > 0 &&
        classification.period <= sampleCount &&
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
      this.curveTrimmedComponentCount = tracedComponents.length;
      this.curveFallbackComponentCount = fallbackComponents.length;
    };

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
        sheet[index] = period > 0 && period <= sampleCount ? 1 : 0;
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
        if (real.period > 0 && !real.escaped) sample = real;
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
      const pixelsPerWorld = Math.max(1, viewportHeight)
        / (2 * CAMERA_MIN_DISTANCE * Math.tan(CAMERA_FIELD_OF_VIEW / 2));
      const errorPx = error * WORLD_ORBIT_SCALE * pixelsPerWorld;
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

    const interpolateGrid = (values: Float32Array, x: number, y: number): number => {
      const left = Math.max(0, Math.min(sampleWidth - 1, Math.floor(x)));
      const right = Math.max(0, Math.min(sampleWidth - 1, Math.ceil(x)));
      const top = Math.max(0, Math.min(sampleHeight - 1, Math.floor(y)));
      const bottom = Math.max(0, Math.min(sampleHeight - 1, Math.ceil(y)));
      const tx = x - Math.floor(x);
      const ty = y - Math.floor(y);
      const topValue = values[top * sampleWidth + left] * (1 - tx)
        + values[top * sampleWidth + right] * tx;
      const bottomValue = values[bottom * sampleWidth + left] * (1 - tx)
        + values[bottom * sampleWidth + right] * tx;
      return topValue * (1 - ty) + bottomValue * ty;
    };

    const dissolveCoverage = (distance: number): number =>
      orbitSurfaceDissolveCoverage(distance, ORBIT_SURFACE_DISSOLVE_BAND_CELLS);

    const cloudBandCoverage = (distance: number): number =>
      orbitSurfaceDissolveCoverage(distance, ORBIT_SURFACE_CLOUD_BAND_CELLS);

    const recordSlice = (startedAt: number, budgetMs: number): void => {
      if (Number.isFinite(budgetMs)) {
        sliceDurations.push(performance.now() - startedAt);
      }
    };

    const finaliseHybrid = (): void => {
      const finalisationStart = performance.now();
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
        this.surfaceResourceFailed = true;
        this.surfaceFallback = "surface-allocation";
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
      // The bulb sheets and the fixed point detail are built together, only
      // for live GPU sampling at eight samples with the raised tier; every
      // other build keeps the shared mesh and the previous point layout.
      const liveSampler = this.forceCpuSampling ? null : this.orbitSampler;
      const parentMesh = mesh;
      let bulbSheets: OrbitBulbMeshResult | null = null;
      if (
        parentMesh &&
        edgeField &&
        liveSampler &&
        sampleCount === HYBRID_DETAIL_SAMPLE_COUNT &&
        cloudPlan.boundaryDetailActive
      ) {
        bulbSheets = appendOrbitBulbSheets(parentMesh, {
          width: sampleWidth,
          height: sampleHeight,
          reMin: RE_MIN,
          reMax: RE_MAX,
          imMin: IM_MIN,
          imMax: IM_MAX,
        });
        mesh = bulbSheets.mesh;
      }
      const surfaceReady = mesh && edgeField
        ? this.uploadSurfaceMesh(mesh) &&
          this.uploadEdgeField(edgeField, sampleWidth, sampleHeight)
        : false;
      if (!surfaceReady) bulbSheets = null;
      this.pointHybridCull = surfaceReady;
      // The bulb sheets carry their own outlines; while the points are still
      // building, the sheets are drawn as the fixed layout will draw them.
      this.fixedDetailLayout = bulbSheets !== null;
      this.triangleCount = surfaceReady && mesh ? mesh.indices.length / 3 : 0;
      this.refinedCellCount = refinedCells.length;
      this.refinedCellShare = coarseQuadCount > 0
        ? refinedCellIndices.size / coarseQuadCount
        : 0;
      this.sheetCoverageShare = boundedCellCount > 0
        ? sheetPeriodicCellCount / boundedCellCount
        : 0;
      this.samplerCoverageShare = boundedCellCount > 0
        ? samplerPeriodicCellCount / boundedCellCount
        : 0;
      const sheetStageMs = performance.now() - finalisationStart;

      const finaliseCloud = (): void => {
        const cloudStageStart = performance.now();
        // How much of the drawn sheet stands over a parameter c: zero on a
        // cell no mesh vertex touches, else the outline field that cuts the
        // sheet, read at c itself. A function of c alone, fixed at build time.
        let sheetCoverageAt: ((cRe: number, cIm: number, coarseCell: number) => number) | null = null;
        if (surfaceReady && parentMesh && edgeField) {
          const meshCells = new Uint8Array(cellCount);
          for (let offset = 0; offset < parentMesh.indices.length; offset += 1) {
            const vertex = parentMesh.indices[offset];
            const x = parentMesh.positions[vertex * 3];
            const y = parentMesh.positions[vertex * 3 + 1];
            if (!Number.isInteger(x) || !Number.isInteger(y)) continue;
            meshCells[y * sampleWidth + x] = 1;
          }
          const field = edgeField;
          sheetCoverageAt = (cRe, cIm, coarseCell) => {
            if (meshCells[coarseCell] === 0) return 0;
            const gx = Math.max(0, Math.min(sampleWidth - 1,
              (cRe - RE_MIN) / (RE_MAX - RE_MIN) * sampleWidth - 0.5));
            const gy = Math.max(0, Math.min(sampleHeight - 1,
              (cIm - IM_MIN) / (IM_MAX - IM_MIN) * sampleHeight - 0.5));
            const x0 = Math.floor(gx);
            const y0 = Math.floor(gy);
            const x1 = Math.min(sampleWidth - 1, x0 + 1);
            const y1 = Math.min(sampleHeight - 1, y0 + 1);
            const tx = gx - x0;
            const ty = gy - y0;
            const value =
              (field[y0 * sampleWidth + x0] * (1 - tx) + field[y0 * sampleWidth + x1] * tx) * (1 - ty)
              + (field[y1 * sampleWidth + x0] * (1 - tx) + field[y1 * sampleWidth + x1] * tx) * ty;
            return Math.min(1, Math.max(0, value * 2 + 0.5));
          };
        }

        const boundedCells = new Int32Array(cellCount);
        let boundedCount = 0;
        for (let index = 0; index < cellCount; index += 1) {
          if (escaped[index] === 0) {
            boundedCells[boundedCount] = index;
            boundedCount += 1;
          }
        }
        const pointSampleCount = boundedCount === 0
          ? sampleCount
          : Math.max(1, Math.min(sampleCount, Math.floor(pointBudget / boundedCount)));
        const pointSiteCount = boundedCount + bandSamples.length + cloudSamples.length;

        // The stacked cloud is written only when the live cloud is unavailable.
        const writeStackedCloud = (): {
          positions: Float32Array;
          periods: Float32Array;
          centres: Float32Array;
          boundaries: Float32Array;
          weights: Float32Array;
        } => {
          const fullPointCount = pointSiteCount * pointSampleCount;
          const positions = new Float32Array(fullPointCount * 3);
          const pointPeriods = new Float32Array(fullPointCount);
          const pointCentres = new Float32Array(fullPointCount);
          const pointBoundaries = new Float32Array(fullPointCount);
          const pointWeights = new Float32Array(fullPointCount).fill(1);
          for (let slot = 0; slot < boundedCount; slot += 1) {
            const sourceCell = boundedCells[slot];
            const x = sourceCell % sampleWidth;
            const y = (sourceCell - x) / sampleWidth;
            writePointSite(slot, x, y, {
              samples,
              sampleCentres,
              sampleOffset: sourceCell * sampleCount,
              period: periods[sourceCell],
              interior: centres[sourceCell],
              boundary: boundaries[sourceCell],
              escaped: false,
            }, periodicDistances[sourceCell], 1);
          }
          for (let index = 0; index < bandSamples.length; index += 1) {
            const band = bandSamples[index];
            writePointSite(
              boundedCount + index,
              band.x,
              band.y,
              band.sample,
              periodicDistanceAtGrid(band.x, band.y),
              ORBIT_SURFACE_BAND_SAMPLE_WEIGHT,
            );
          }
          for (let index = 0; index < cloudSamples.length; index += 1) {
            const cloud = cloudSamples[index];
            writePointSite(
              boundedCount + bandSamples.length + index,
              cloud.x,
              cloud.y,
              cloud.sample,
              periodicDistanceAtGrid(cloud.x, cloud.y),
              REFINE_POINT_WEIGHT,
            );
          }

          function writePointSite(
            slot: number,
            x: number,
            y: number,
            sampled: OrbitSurfaceSample,
            periodicDistance: number,
            siteWeight: number,
          ): void {
            const cRe = cellCoordinate(RE_MIN, RE_MAX, x, sampleWidth);
            const cIm = y === Math.floor(sampleHeight / 2)
              ? 0
              : cellCoordinate(IM_MIN, IM_MAX, y, sampleHeight);
            const sampleOffset = Math.max(0, Math.floor(sampled.sampleOffset ?? 0));
            for (let sample = 0; sample < pointSampleCount; sample += 1) {
              const point = sample * pointSiteCount + slot;
              const offset = point * 3;
              positions[offset] = cRe;
              positions[offset + 1] = cIm;
              positions[offset + 2] = sampled.samples[sampleOffset + sample];
              pointPeriods[point] = sampled.period;
              pointCentres[point] = sampled.sampleCentres?.[sampleOffset + sample] ?? sampled.interior;
              pointBoundaries[point] = sampled.boundary;
              if (sampled.period === 0) {
                pointWeights[point] = cloudBandCoverage(periodicDistance) * siteWeight;
              }
            }
          }
          return {
            positions,
            periods: pointPeriods,
            centres: pointCentres,
            boundaries: pointBoundaries,
            weights: pointWeights,
          };
        };

        let submittedPositions: Float32Array = new Float32Array(0);
        let submittedPeriods: Float32Array = new Float32Array(0);
        let submittedCentres: Float32Array = new Float32Array(0);
        let submittedBoundaries: Float32Array = new Float32Array(0);
        let submittedWeights: Float32Array = new Float32Array(0);
        let submittedSiteCount = pointSiteCount;
        let submittedSampleCount = pointSampleCount;
        let submittedPointBudget = pointBudget
          + (bandSamples.length + cloudSamples.length) * pointSampleCount;
        let submittedBoundaryDetailBaseCells = pointSiteCount;
        let submittedBoundaryDetailActive = false;
        let submittedBandPointCount =
          (bandBaseCellCount + bandSamples.length) * pointSampleCount;
        let submittedHybridCloudPointCount =
          (chaoticBaseCells.length + bandSamples.length + cloudSamples.length)
          * pointSampleCount;

        let submittedDrawnPointCount: number | null = null;

        let packedCloud: OrbitCloudBuffers | null = null;
        let fixedDetailPacked = false;
        if (liveSampler) {
          try {
            const liveCloud = buildGpuOrbitCloud(liveSampler, {
              sampleWidth: cloudPlan.sampleWidth,
              sampleHeight: cloudPlan.sampleHeight,
              sampleCount,
              warmupIterations,
              realSliceOnly: false,
              maxSlots: cloudPlan.gpuMaxSlots,
              gpuPointBudget: cloudPlan.gpuPointBudget,
              baseSlotCap: cloudPlan.baseSlotCap,
              refineActive: cloudPlan.refineActive,
              refineRowBudget: cloudPlan.refineRowBudget,
              refineCandidateCap: cloudPlan.refineCandidateCap,
              refineCandidateCapFor: cloudPlan.candidateCapFor,
              refineWarmup: cloudPlan.refineWarmup,
              refineSubdivision: REFINE_SUBDIVISION,
              boundaryDetailActive: cloudPlan.boundaryDetailActive,
              boundaryDetailRing: cloudPlan.boundaryDetailRing,
              boundaryDetailCandidateCap: cloudPlan.boundaryDetailCandidateCap,
              boundaryDetailWarmup: BOUNDARY_DETAIL_WARMUP,
              boundaryDetailSubdivision: BOUNDARY_DETAIL_SUBDIVISION,
              boundaryDetailPointWeight: BOUNDARY_DETAIL_POINT_WEIGHT,
              retainSiteCoordinates: bulbSheets !== null,
            });
            if (liveCloud) {
              // The exact site coordinates serve this build only.
              const { siteCoordinates, ...resolvedCloud } = liveCloud;
              const liveSlotCount = resolvedCloud.slotCount;
              const coarseCellOfPoint = (point: number): number => {
                const positionOffset = point * 3;
                const gridX = Math.max(
                  0,
                  Math.min(
                    sampleWidth - 1,
                    Math.floor(
                      ((resolvedCloud.positions[positionOffset] - RE_MIN) / (RE_MAX - RE_MIN))
                        * sampleWidth,
                    ),
                  ),
                );
                const gridY = Math.max(
                  0,
                  Math.min(
                    sampleHeight - 1,
                    Math.floor(
                      ((resolvedCloud.positions[positionOffset + 1] - IM_MIN) / (IM_MAX - IM_MIN))
                        * sampleHeight,
                    ),
                  ),
                );
                return gridY * sampleWidth + gridX;
              };
              // The coarse-period rewrite is per point, since a packed slot holds
              // several cells. A slot is replaceable only when every row it
              // holds is periodic on the coarse grid (the sheet draws them all);
              // a chaotic cell fills a slot alone, so chaotic sites are the
              // slots whose first row is a chaotic cell on a chaotic coarse cell.
              //
              // With a sheet drawn, a point gives way only to a sheet of its own
              // period: it keeps one minus that sheet's coverage at its c. A
              // point the sampler found no period for goes only where the exact
              // classifier accepted the cell (its orbit has converged onto the
              // sheet); elsewhere it is the slow-converging fringe and keeps
              // every dot. A slot is replaceable when every row is fully covered.
              const replaceableSlots: number[] = [];
              let chaoticSites = 0;
              const sheetCoverage = sheetCoverageAt;
              for (let slot = 0; slot < liveSlotCount; slot += 1) {
                let allPeriodic = true;
                let firstRowChaotic = false;
                for (let row = 0; row < sampleCount; row += 1) {
                  const point = row * liveSlotCount + slot;
                  if (resolvedCloud.sampleIndices[point] >= sampleCount) continue;
                  const coarseCell = coarseCellOfPoint(point);
                  const period = coarsePeriod(coarseCell);
                  if (sheetCoverage) {
                    const ownPeriod = resolvedCloud.periods[point];
                    const sheetPeriod = meshPeriods ? meshPeriods[coarseCell] : period;
                    const cullable = ownPeriod > 0
                      ? ownPeriod === sheetPeriod
                      : period > 0 && classifiedPeriods[coarseCell] === period;
                    const cover = cullable
                      ? sheetCoverage(
                          resolvedCloud.positions[point * 3],
                          resolvedCloud.positions[point * 3 + 1],
                          coarseCell,
                        )
                      : 0;
                    resolvedCloud.weights[point] *= 1 - cover;
                    if (!(cullable && cover >= 0.999)) {
                      allPeriodic = false;
                      if (row === 0 && ownPeriod <= 0 && period <= 0) firstRowChaotic = true;
                    }
                    continue;
                  }
                  if (period > 0) {
                    resolvedCloud.periods[point] = period;
                  } else {
                    allPeriodic = false;
                    if (row === 0 && resolvedCloud.periods[point] <= 0) firstRowChaotic = true;
                  }
                }
                if (allPeriodic) replaceableSlots.push(slot);
                else if (firstRowChaotic) chaoticSites += 1;
              }

              let replacedBandSites = 0;
              let replacedCloudSites = 0;
              let replacement = 0;
              for (const [samplesToInsert, siteWeight, isBand] of [
                [bandSamples, ORBIT_SURFACE_BAND_SAMPLE_WEIGHT, true],
                [cloudSamples, REFINE_POINT_WEIGHT, false],
              ] as const) {
                for (const item of samplesToInsert) {
                  const slot = replaceableSlots[replacement];
                  if (slot === undefined) break;
                  replacement += 1;
                  overwriteLiveCloudSlot(slot, item, siteWeight);
                  if (isBand) replacedBandSites += 1;
                  else replacedCloudSites += 1;
                }
              }

              let drawnPoints = 0;
              for (let point = 0; point < liveSlotCount * sampleCount; point += 1) {
                if (resolvedCloud.sampleIndices[point] >= sampleCount) continue;
                if (resolvedCloud.weights[point] > 0) drawnPoints += 1;
              }

              let uploadCloud: OrbitCloudBuffers;
              if (bulbSheets && siteCoordinates) {
                // A replaced slot now holds a band or cloud site, not the cell
                // the sampler placed there.
                for (let index = 0; index < replacement; index += 1) {
                  const slot = replaceableSlots[index];
                  siteCoordinates[slot * 2] = Number.NaN;
                  siteCoordinates[slot * 2 + 1] = Number.NaN;
                }
                // A broken layout throws past here into the stacked fallback,
                // which restores the shared mesh alone.
                const fixed = applyHybridFixedDetail({
                  cloud: resolvedCloud,
                  siteCoordinates,
                  sampler: liveSampler,
                  outlines: bulbSheets.outlines,
                  warmupIterations,
                  refineWarmup: cloudPlan.refineWarmup,
                  cellWidth: (RE_MAX - RE_MIN) / cloudPlan.sampleWidth,
                  cellHeight: (IM_MAX - IM_MIN) / cloudPlan.sampleHeight,
                  drawnPoints,
                  coarseCellOf: coarseCellOfPoint,
                  sheetPeriods: meshPeriods,
                  sheetCoverage,
                });
                uploadCloud = fixed.cloud;
                drawnPoints = fixed.drawnPoints;
                fixedDetailPacked = true;
              } else {
                uploadCloud = withoutIdleDarkSlots(replacement);
              }
              packedCloud = uploadCloud;
              this.pointCoverageCull = sheetCoverage !== null;
              submittedDrawnPointCount = drawnPoints;
              submittedPositions = uploadCloud.positions;
              submittedPeriods = uploadCloud.periods;
              submittedCentres = uploadCloud.centres;
              submittedBoundaries = uploadCloud.boundaries;
              submittedWeights = uploadCloud.weights;
              submittedSiteCount = uploadCloud.slotCount;
              submittedSampleCount = sampleCount;
              submittedPointBudget = cloudPlan.gpuPointBudget;
              submittedBoundaryDetailBaseCells = uploadCloud.boundaryDetailBaseSlots;
              submittedBoundaryDetailActive = cloudPlan.boundaryDetailActive;
              submittedBandPointCount =
                (bandBaseCellCount + replacedBandSites) * sampleCount;
              submittedHybridCloudPointCount = fixedDetailPacked
                ? chaoticRowsOf(uploadCloud)
                : (chaoticSites + replacedBandSites + replacedCloudSites)
                  * sampleCount;
              this.samplingPath = "gpu-sampled";

              // The fixed pass settles or drops sites the site count above
              // still treats as chaotic, so its layout counts its own rows.
              function chaoticRowsOf(cloud: OrbitCloudBuffers): number {
                let rows = 0;
                for (let point = 0; point < cloud.weights.length; point += 1) {
                  if (
                    cloud.periods[point] === 0 &&
                    cloud.weights[point] > 0 &&
                    cloud.sampleIndices[point] < sampleCount
                  ) rows += 1;
                }
                return rows;
              }

              // A replaced slot becomes one chaotic site: all sampleCount rows,
              // sample indices 0..sampleCount-1, whatever it held before.
              function overwriteLiveCloudSlot(
                slot: number,
                item: { x: number; y: number; sample: OrbitSurfaceSample },
                siteWeight: number,
              ): void {
                const cRe = cellCoordinate(RE_MIN, RE_MAX, item.x, sampleWidth);
                const cIm = item.y === Math.floor(sampleHeight / 2)
                  ? 0
                  : cellCoordinate(IM_MIN, IM_MAX, item.y, sampleHeight);
                const sampleOffset = Math.max(
                  0,
                  Math.floor(item.sample.sampleOffset ?? 0),
                );
                const coverage = cloudBandCoverage(
                  periodicDistanceAtGrid(item.x, item.y),
                );
                for (let sample = 0; sample < sampleCount; sample += 1) {
                  const point = sample * liveSlotCount + slot;
                  const positionOffset = point * 3;
                  resolvedCloud.positions[positionOffset] = cRe;
                  resolvedCloud.positions[positionOffset + 1] = cIm;
                  resolvedCloud.positions[positionOffset + 2] =
                    item.sample.samples[sampleOffset + sample];
                  resolvedCloud.periods[point] = 0;
                  resolvedCloud.centres[point] = item.sample.sampleCentres?.[sampleOffset + sample] ?? item.sample.interior;
                  resolvedCloud.boundaries[point] = item.sample.boundary;
                  resolvedCloud.weights[point] = coverage * siteWeight;
                  if (resolvedCloud.sampleIndices[point] >= sampleCount) {
                    resolvedCloud.rowsBySampleIndex[sample] += 1;
                  }
                  resolvedCloud.sampleIndices[point] = sample;
                }
              }

              // A replaceable slot the re-use left idle, with every row hidden
              // or at weight 0, draws nothing in any mode, so it is not
              // uploaded. Kept slots keep their order, so each tier stays one
              // contiguous range; the shader's density hash sees the new slot
              // numbers.
              function withoutIdleDarkSlots(firstIdle: number): OrbitCloudBuffers {
                const rows = sampleCount;
                const drop = new Uint8Array(liveSlotCount);
                let dropped = 0;
                for (let index = firstIdle; index < replaceableSlots.length; index += 1) {
                  const slot = replaceableSlots[index];
                  let lit = false;
                  for (let row = 0; row < rows && !lit; row += 1) {
                    const point = row * liveSlotCount + slot;
                    lit = resolvedCloud.sampleIndices[point] < rows
                      && resolvedCloud.weights[point] !== 0;
                  }
                  if (!lit) {
                    drop[slot] = 1;
                    dropped += 1;
                  }
                }
                if (dropped === 0) return resolvedCloud;

                const kept = liveSlotCount - dropped;
                const oldDetailBase = resolvedCloud.boundaryDetailBaseSlots;
                let keptBelowDetail = 0;
                for (let slot = 0; slot < oldDetailBase; slot += 1) {
                  if (!drop[slot]) keptBelowDetail += 1;
                }
                const positions = new Float32Array(kept * rows * 3);
                const periods = new Float32Array(kept * rows);
                const centres = new Float32Array(kept * rows);
                const boundaries = new Float32Array(kept * rows);
                const weights = new Float32Array(kept * rows);
                const sampleIndices = new Float32Array(kept * rows);
                const rowsBySampleIndex = new Uint32Array(rows);
                let to = 0;
                for (let row = 0; row < rows; row += 1) {
                  const rowStart = row * liveSlotCount;
                  for (let slot = 0; slot < liveSlotCount; slot += 1) {
                    if (drop[slot]) continue;
                    const from = rowStart + slot;
                    positions[to * 3] = resolvedCloud.positions[from * 3];
                    positions[to * 3 + 1] = resolvedCloud.positions[from * 3 + 1];
                    positions[to * 3 + 2] = resolvedCloud.positions[from * 3 + 2];
                    periods[to] = resolvedCloud.periods[from];
                    centres[to] = resolvedCloud.centres[from];
                    boundaries[to] = resolvedCloud.boundaries[from];
                    weights[to] = resolvedCloud.weights[from];
                    const sampleIndex = resolvedCloud.sampleIndices[from];
                    sampleIndices[to] = sampleIndex;
                    if (sampleIndex < rows) rowsBySampleIndex[sampleIndex] += 1;
                    to += 1;
                  }
                }
                return {
                  ...resolvedCloud,
                  positions,
                  periods,
                  centres,
                  boundaries,
                  weights,
                  sampleIndices,
                  rowsBySampleIndex,
                  slotCount: kept,
                  boundaryDetailBaseSlots: oldDetailBase > 0 ? keptBelowDetail : 0,
                };
              }
            }
          } catch (error) {
            console.warn(
              "logistic-mandelbrot: live cloud parity unavailable; using hybrid fallback",
              error,
            );
          }
        }

        const gl = this.gl;
        if (packedCloud) {
          this.applyLiveCloud(packedCloud, "hybrid orbit3d upload");
          this.fixedDetailLayout = fixedDetailPacked;
        } else {
          if (bulbSheets && parentMesh) {
            // The bulb sheets belong to the fixed layout; the stacked fallback
            // draws the shared mesh alone, as before.
            const restored = this.uploadSurfaceMesh(parentMesh);
            mesh = parentMesh;
            this.triangleCount = restored ? parentMesh.indices.length / 3 : 0;
            this.pointHybridCull = restored;
          }
          this.fixedDetailLayout = false;
          const stacked = writeStackedCloud();
          submittedPositions = stacked.positions;
          submittedPeriods = stacked.periods;
          submittedCentres = stacked.centres;
          submittedBoundaries = stacked.boundaries;
          submittedWeights = stacked.weights;
          // The fallback cloud stays stacked: sampleCount rows per site, a
          // constant sample index of 0 and the draw-range prefix for Plotted
          // iterations, exactly as before.
          gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuffer);
          gl.bufferData(gl.ARRAY_BUFFER, submittedPositions, gl.STATIC_DRAW);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.periodBuffer);
          gl.bufferData(gl.ARRAY_BUFFER, submittedPeriods, gl.STATIC_DRAW);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.centreBuffer);
          gl.bufferData(gl.ARRAY_BUFFER, submittedCentres, gl.STATIC_DRAW);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.boundaryBuffer);
          gl.bufferData(gl.ARRAY_BUFFER, submittedBoundaries, gl.STATIC_DRAW);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.weightBuffer);
          gl.bufferData(gl.ARRAY_BUFFER, submittedWeights, gl.STATIC_DRAW);
          this.configurePointAttributes("stacked-live");
          this.releaseDetailBlock();
          this.resetLayoutStats();
          this.fullPointCount = submittedSiteCount * submittedSampleCount;
          this.buildBytes = submittedPositions.byteLength
            + submittedPeriods.byteLength
            + submittedCentres.byteLength
            + submittedBoundaries.byteLength
            + submittedWeights.byteLength;
          this.mainBoundBytes = this.buildBytes;
        }
        this.bandPointCount = submittedBandPointCount;
        this.hybridCloudPointCountBefore =
          (chaoticBaseCells.length + bandSamples.length) * pointSampleCount;
        this.hybridCloudPointCount = submittedHybridCloudPointCount;
        if (submittedDrawnPointCount === null) {
          // The stacked fallback keeps today's cull: with a sheet drawn, every
          // periodic point is hidden.
          let drawnPoints = 0;
          for (let point = 0; point < submittedWeights.length; point += 1) {
            if (submittedWeights[point] <= 0) continue;
            if (this.pointHybridCull && submittedPeriods[point] > 0.5) continue;
            drawnPoints += 1;
          }
          submittedDrawnPointCount = drawnPoints;
        }
        this.hybridDrawnPointCount = submittedDrawnPointCount;
        this.pointBudget = submittedPointBudget;
        this.sampleCount = submittedSampleCount;
        this.visibleIterations = Math.min(plottedIterations, submittedSampleCount);
        this.boundaryDetailBaseCellCount = submittedBoundaryDetailBaseCells;
        this.boundaryDetail = submittedBoundaryDetailActive ? "active" : "off";
        this.refreshPointCount();

        const orderedSlices = [...sliceDurations].sort((left, right) => left - right);
        const middle = Math.floor(orderedSlices.length / 2);
        this.buildMedianSliceMs = orderedSlices.length === 0
          ? 0
          : orderedSlices.length % 2 === 0
            ? (orderedSlices[middle - 1] + orderedSlices[middle]) / 2
            : orderedSlices[middle];
        this.buildMaxSliceMs = orderedSlices.at(-1) ?? 0;
        this.finalisationMs = sheetStageMs + performance.now() - cloudStageStart;
        this.peakGeometryBytes = submittedPositions.byteLength
          + submittedPeriods.byteLength
          + submittedCentres.byteLength
          + submittedBoundaries.byteLength
          + submittedWeights.byteLength
          + (mesh ? orbitSurfaceMeshBytes(mesh) : 0);
        this.buildTimer = null;
        this.building = false;
        this.pendingSlice = null;
      };

      // With the sheets uploaded and a live sampler to build the points,
      // the sheets are presented, and their fade played out, before the
      // point pass runs. A hidden page presents nothing and runs no animation frames, so it
      // goes straight on.
      if (surfaceReady && liveSampler && document.visibilityState !== "hidden") {
        this.pendingSlice = null;
        this.buildTimer = null;
        this.sheetPresentation.schedule(
          generation,
          finaliseCloud,
          () => this.pointPassHeld(performance.now()),
        );
      } else {
        finaliseCloud();
      }
    };

    this.pendingSlice = buildSlice;
    buildSlice(BUILD_SLICE_MS);
  }

  /**
   * Upload a packed live cloud (either builder) and take its layout stats.
   * The builder lays every tier out in one sample-major block; the raised
   * boundary-detail tier's slots are split off into their own buffers here,
   * so the lower tiers' block is the cloud a detail-0 build would upload.
   */
  private applyLiveCloud(cloud: OrbitCloudBuffers, label: string): void {
    const gl = this.gl;
    clearGlErrors(gl);
    const detailSlots = cloud.boundaryDetailBaseSlots > 0
      ? cloud.slotCount - cloud.boundaryDetailBaseSlots
      : 0;
    const baseSlots = cloud.slotCount - detailSlots;
    this.mainBoundBytes = this.uploadPointBlock(
      this.mainPointBuffers(),
      cloud,
      0,
      baseSlots,
    );
    if (detailSlots > 0) {
      this.detailBoundBytes = this.uploadPointBlock(
        this.detailBuffers,
        cloud,
        baseSlots,
        detailSlots,
      );
      this.bindPointAttributes(this.detailVao, this.detailBuffers, "packed");
      this.detailPointCount = detailSlots * cloud.sampleCount;
    } else {
      this.releaseDetailBlock();
    }
    requireNoGlError(gl, label);
    this.configurePointAttributes("packed");
    this.fullPointCount = baseSlots * this.sampleCount;
    this.boundaryDetailBaseCellCount = cloud.boundaryDetailBaseSlots;
    this.candidateCells = cloud.candidateCells;
    this.boundedCandidates = cloud.boundedCandidates;
    this.baseCells = cloud.baseCells;
    this.baseRows = cloud.baseRows;
    this.refinedSubCells = cloud.refinedSubCells;
    this.refinedRows = cloud.refinedRows;
    this.refineRowBudget = cloud.refineRowBudget;
    this.refinedL1SubCells = cloud.refinedL1SubCells;
    this.refinedL1Rows = cloud.refinedL1Rows;
    this.refinedL2SubCells = cloud.refinedL2SubCells;
    this.refinedL2Rows = cloud.refinedL2Rows;
    this.refinedDetailSubCells = cloud.refinedDetailSubCells;
    this.detailRing = cloud.detailRing;
    this.detailCoreCandidates = cloud.detailCoreCandidates;
    this.detailRingCandidates = cloud.detailRingCandidates;
    this.detailCandidatesAdmitted = cloud.detailCandidatesAdmitted;
    this.detailRingCells = cloud.detailRingCells;
    this.detailRingBoundedCells = cloud.detailRingBoundedCells;
    this.refineJobRecords = cloud.refineJobs;
    this.rowsBySampleIndex = cloud.rowsBySampleIndex;
    this.buildBytes = cloud.buildBytes;
    this.samplerBytes = cloud.samplerBytes;
    this.refreshPointCount();
    this.buildTimer = null;
    this.pendingSlice = null;
  }

  /**
   * Upload slots [firstSlot, firstSlot + slots) of every sample row of a
   * packed cloud into `buffers`, as a sample-major block `slots` wide.
   */
  private uploadPointBlock(
    buffers: PointBufferSet,
    cloud: OrbitCloudBuffers,
    firstSlot: number,
    slots: number,
  ): number {
    const gl = this.gl;
    const rows = cloud.sampleCount;
    const whole = firstSlot === 0 && slots === cloud.slotCount;
    const bytesPerElement = Float32Array.BYTES_PER_ELEMENT;
    let allocatedBytes = 0;
    const upload = (buffer: WebGLBuffer, data: Float32Array, components: number): void => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      if (whole) {
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        allocatedBytes += data.byteLength;
        return;
      }
      const rowLength = slots * components;
      const byteLength = rows * rowLength * bytesPerElement;
      gl.bufferData(gl.ARRAY_BUFFER, byteLength, gl.STATIC_DRAW);
      allocatedBytes += byteLength;
      for (let row = 0; row < rows; row += 1) {
        const start = (row * cloud.slotCount + firstSlot) * components;
        gl.bufferSubData(
          gl.ARRAY_BUFFER,
          row * rowLength * bytesPerElement,
          data.subarray(start, start + rowLength),
        );
      }
    };
    upload(buffers.positions, cloud.positions, 3);
    upload(buffers.periods, cloud.periods, 1);
    upload(buffers.centres, cloud.centres, 1);
    upload(buffers.boundaries, cloud.boundaries, 1);
    upload(buffers.weights, cloud.weights, 1);
    upload(buffers.sampleIndices, cloud.sampleIndices, 1);
    return allocatedBytes;
  }

  /** Free the raised tier's buffer storage; nothing draws from it until the next detail build. */
  private releaseDetailBlock(): void {
    if (this.detailPointCount === 0 && this.detailBoundBytes === 0) return;
    const gl = this.gl;
    const empty = new Float32Array(0);
    for (const buffer of Object.values(this.detailBuffers)) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, empty, gl.STATIC_DRAW);
    }
    this.detailPointCount = 0;
    this.detailBoundBytes = 0;
  }

  /**
   * Run the remaining build slices to completion on the calling thread. Used
   * by one-shot render paths (thumbnails) that cannot wait for timer slices.
   */
  finishBuild(): void {
    // A one-shot render shows the build whole, with no fade and no wait.
    this.easedArrival = false;
    while (this.building) {
      if (this.buildTimer !== null) {
        window.clearTimeout(this.buildTimer);
        this.buildTimer = null;
      }
      if (this.sheetPresentation.drain()) continue;
      const slice = this.pendingSlice;
      if (!slice) return;
      slice(Number.POSITIVE_INFINITY);
    }
  }

  private isCurrentBuild(generation: number): boolean {
    return generation === this.buildGeneration && !this.gl.isContextLost();
  }

  cancelBuild(): void {
    this.buildGeneration += 1;
    this.sheetPresentation.cancel();
    if (this.buildTimer !== null) {
      window.clearTimeout(this.buildTimer);
      this.buildTimer = null;
    }
    this.building = false;
    this.pendingSlice = null;
  }

  private refreshPointCount(): void {
    if (this.fullPointCount === 0 || this.sampleCount <= 0) {
      this.pointCount = 0;
      this.visiblePoints = 0;
      return;
    }
    if (this.layout === "packed") {
      // Every row is submitted; the shader hides rows at or beyond the
      // visible iteration count, so the visible figure is a prefix sum of the
      // per-sample-index occupancy taken at upload.
      this.pointCount = this.fullPointCount + this.detailPointCount;
      let visible = 0;
      const upTo = Math.min(this.visibleIterations, this.rowsBySampleIndex.length);
      for (let sample = 0; sample < upTo; sample += 1) {
        visible += this.rowsBySampleIndex[sample];
      }
      this.visiblePoints = visible;
      return;
    }
    const cells = Math.floor(this.fullPointCount / this.sampleCount);
    this.pointCount = cells * this.visibleIterations;
    this.visiblePoints = this.pointCount;
  }

  private uploadSurfaceMesh(mesh: OrbitSurfaceMesh): boolean {
    const surface = this.surface;
    if (!surface || !this.accumulationDepth || this.surfaceResourceFailed) {
      this.surfaceFallback = !surface ? "surface-resources" : "depth-target";
      return false;
    }
    const gl = this.gl;
    clearGlErrors(gl);
    gl.bindVertexArray(surface.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, surface.positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, surface.normalBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, surface.periodBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.periods, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, surface.centreBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.interiors, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, surface.boundaryBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.boundaries, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, surface.rankBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.ranks, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, surface.indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    if (gl.getError() !== gl.NO_ERROR) {
      clearGlErrors(gl);
      this.surfaceResourceFailed = true;
      this.surfaceFallback = "surface-upload";
      return false;
    }
    this.surfaceFallback = null;
    return true;
  }

  private uploadEdgeField(field: Float32Array, width: number, height: number): boolean {
    const surface = this.surface;
    if (!surface) return false;
    const gl = this.gl;
    clearGlErrors(gl);
    gl.activeTexture(gl.TEXTURE0 + SURFACE_EDGE_FIELD_TEXTURE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, surface.edgeFieldTexture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, width, height, 0, gl.RED, gl.FLOAT, field);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.activeTexture(gl.TEXTURE0);
    if (gl.getError() !== gl.NO_ERROR) {
      clearGlErrors(gl);
      this.surfaceResourceFailed = true;
      this.surfaceFallback = "surface-upload";
      return false;
    }
    this.edgeFieldReady = true;
    return true;
  }


  /**
   * Runs the GPU orbit sampler over arbitrary c-coordinates for renderer-side
   * fields such as the ground's attraction texture; null on the CPU fallback.
   */
  sampleCells(
    coordinates: Float64Array,
    warmupIterations: number,
    sampleCount: number,
  ): OrbitMetadataResult | null {
    return this.orbitSampler?.sampleMetadata(coordinates, warmupIterations, sampleCount) ?? null;
  }

  draw(
    width: number,
    height: number,
    exposure = 1,
    ground: Orbit3DGroundPlane | null = null,
    colourMode: Orbit3DColourMode = "period",
    fanActive = false,
    palette: WebGLTexture | null = null,
    phase = 0,
    paletteReverse = false,
    drawDensity = 1,
    surfaceOpacity = 0.4,
    edgeGlow = 0,
    surfaceDiagnosticMode: Orbit3DSurfaceDiagnosticMode = "off",
    cycleBands = 1.5,
    zoomGrowth = 0,
    groundDiagnosticMode: Orbit3DGroundDiagnosticMode = "off",
  ): boolean {
    if (!this.available || !this.ensureAccumulationTarget(width, height)) return false;
    const gl = this.gl;
    const now = performance.now();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.accumulationFbo);
    gl.viewport(0, 0, this.targetWidth, this.targetHeight);
    gl.clearColor(0, 0, 0, 0);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const viewProjection = cameraMatrix(this.targetWidth / this.targetHeight, this.camera);
    // Both palette-driven modes light points in their own hue and lend the
    // beam that hue; which scalar the ground bands follow is chosen below by
    // mode, so this flag never selects a mapping.
    const cycleBeam = colourMode === "cycle" || colourMode === "inside-out" ? 1 : 0;
    const pointSize = Math.min(3, Math.max(1.8, width / 650));
    const pointEdgeGlow = Math.max(0, Math.min(2, edgeGlow));

    if (ground) {
      if (this.accumulationDepth) gl.enable(gl.DEPTH_TEST);
      else gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disable(gl.BLEND);
      gl.useProgram(this.groundProgram);
      gl.uniformMatrix4fv(this.groundViewProjectionUniform, false, viewProjection);
      gl.uniform2f(this.groundTexCentreUniform, ground.centre[0], ground.centre[1]);
      gl.uniform2f(this.groundTexSpanUniform, ground.span[0], ground.span[1]);
      gl.uniform1f(this.groundMarkerReUniform, this.marker.re);
      gl.uniform1f(this.groundFanActiveUniform, fanActive ? 1 : 0);
      gl.uniform1f(this.groundCycleBeamUniform, cycleBeam);
      gl.uniform1f(this.groundPhaseUniform, phase);
      gl.uniform1f(this.groundCycleBandsUniform, cycleBands);
      gl.uniform1i(
        this.groundInteriorFieldUniform,
        colourMode === "cycle" && ground.interiorDistanceTexture
          ? 1
          : colourMode === "inside-out" && ground.attractionTexture
            ? 2
            : 0,
      );
      gl.uniform1i(this.groundDiagnosticModeUniform, groundDiagnosticMode === "palette" ? 1 : 0);
      gl.uniform1f(this.groundPaletteReverseUniform, paletteReverse ? 1 : 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, ground.texture);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, ground.interiorDistanceTexture ?? ground.texture);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, ground.attractionTexture ?? ground.texture);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, palette);
      gl.bindVertexArray(this.groundVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    const surfaceDrawn = this.drawSurface(
      viewProjection,
      colourMode,
      palette,
      phase,
      paletteReverse,
      fanActive,
      surfaceOpacity,
      surfaceDiagnosticMode,
      cycleBands,
      pointSize,
      pointEdgeGlow,
      now,
    );
    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.pointProgram);
    gl.uniformMatrix4fv(
      this.viewProjectionUniform,
      false,
      viewProjection,
    );
    gl.uniform1f(this.pointSizeUniform, pointSize);
    gl.uniform1f(
      this.cameraZoomOffsetUniform,
      Math.max(0, defaultCameraState().distance - this.camera.distance),
    );
    gl.uniform1i(this.colourModeUniform, COLOUR_MODE_INDEX[colourMode] ?? 0);
    gl.uniform1i(this.paletteUniform, 3);
    gl.uniform1f(this.phaseUniform, phase);
    gl.uniform1f(this.cycleBandsUniform, cycleBands);
    gl.uniform1f(this.zoomGrowthUniform, Math.min(1, Math.max(0, zoomGrowth)));
    gl.uniform1f(this.paletteReverseUniform, paletteReverse ? 1 : 0);
    gl.uniform1f(this.sampleCountUniform, Math.max(1, this.sampleCount));
    const visibleIterations = Math.max(1, this.visibleIterations);
    gl.uniform1f(
      this.visibleIterationsUniform,
      Math.min(
        Math.max(1, this.sampleCount),
        visibleIterations + this.revealFraction(this.surfaceVisibleIterations),
      ),
    );
    const cloudShown = !this.building && this.fullPointCount > 0;
    const [arrivedShare, begunShare] = cloudShown ? this.pointArrivalAt(now) : [0, 0];
    gl.uniform2f(this.arrivalUniform, arrivedShare, begunShare);
    // The arrival is over on the frame that draws the sheets and the points
    // whole; a build that left no cloud has nothing more to show.
    if (
      this.easedArrival &&
      !this.building &&
      begunShare === 0 &&
      (surfaceDrawn === null || surfaceDrawn >= 1)
    ) {
      this.easedArrival = false;
    }
    gl.uniform1f(this.stackedEnergyUniform, this.layout === "stacked" ? 1 : 0);
    gl.uniform1f(
      this.drawDensityUniform,
      Math.min(1, Math.max(0.05, drawDensity)),
    );
    // Slots per row: cells in a stacked cloud, packed slots in a packed one.
    const fullCellCount = Math.max(
      1,
      Math.floor(this.fullPointCount / Math.max(1, this.sampleCount)),
    );
    gl.uniform1f(this.cellCountUniform, fullCellCount);
    const boundaryDetailActive = this.boundaryDetail === "active";
    // With the raised tier stored apart, no slot of the main VAO is raised.
    const detailStoredApart = this.detailPointCount > 0;
    const boundaryDetailBaseCellCount = boundaryDetailActive && !detailStoredApart
      ? Math.min(fullCellCount, this.boundaryDetailBaseCellCount)
      : fullCellCount;
    gl.uniform1f(
      this.boundaryDetailBaseCellCountUniform,
      boundaryDetailBaseCellCount,
    );
    const boundaryDetailOpacity = this.updateBoundaryDetailFade(
      performance.now(),
    );
    const boundaryDetailTierSubmitted = boundaryDetailActive &&
      (this.boundaryDetailTierVisible || this.boundaryDetailFadeProgress > 0);
    const boundaryDetailDrawCellCount = boundaryDetailTierSubmitted
      ? fullCellCount
      : boundaryDetailBaseCellCount;
    gl.uniform1f(
      this.boundaryDetailOpacityUniform,
      boundaryDetailOpacity,
    );
    gl.uniform1f(
      this.hybridModeUniform,
      surfaceDrawn !== null && this.pointHybridCull
        ? (this.pointCoverageCull ? 2 : 1)
        : 0,
    );
    gl.uniform1f(this.fixedDetailLayoutUniform, this.fixedDetailLayout ? 1 : 0);
    gl.uniform1f(this.edgeGlowUniform, pointEdgeGlow);
    if (this.quantizedAttributes) {
      gl.uniform3f(this.posOffsetUniform, RE_MIN, IM_MIN, -SAMPLE_CLIP);
      gl.uniform3f(
        this.posScaleUniform,
        RE_MAX - RE_MIN,
        IM_MAX - IM_MIN,
        SAMPLE_CLIP * 2,
      );
      gl.uniform1f(this.periodScaleUniform, 255);
    } else {
      gl.uniform3f(this.posOffsetUniform, 0, 0, 0);
      gl.uniform3f(this.posScaleUniform, 1, 1, 1);
      gl.uniform1f(this.periodScaleUniform, 1);
    }
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, palette);
    gl.uniform1f(this.markerReUniform, this.marker.re);
    gl.uniform1f(this.fanActiveUniform, fanActive ? 1 : 0);
    gl.uniform1f(this.cycleBeamUniform, cycleBeam);
    gl.bindVertexArray(this.pointVao);
    if (detailStoredApart) {
      // The lower tiers are one contiguous block, every row submitted; the
      // raised tier follows from its own buffers only while it is shown, so
      // the opening pose binds the lower tiers' bytes alone.
      gl.drawArrays(gl.POINTS, 0, this.fullPointCount);
      if (boundaryDetailTierSubmitted) {
        const detailCellCount = Math.max(
          1,
          Math.floor(this.detailPointCount / Math.max(1, this.sampleCount)),
        );
        gl.uniform1f(this.cellCountUniform, detailCellCount);
        gl.uniform1f(this.boundaryDetailBaseCellCountUniform, 0);
        gl.bindVertexArray(this.detailVao);
        gl.drawArrays(gl.POINTS, 0, this.detailPointCount);
      }
    } else if (boundaryDetailDrawCellCount < fullCellCount) {
      // Points are sample-major, so each submitted row owns one contiguous
      // prefix of lower-tier slots followed by the raised tier. When detail
      // is hidden, submit exactly that prefix per row and no raised vertices.
      // A packed cloud submits every row (pointCount is slots times samples)
      // and hides rows in the shader; a stacked cloud submits its visible
      // prefix of rows.
      for (let first = 0; first < this.pointCount; first += fullCellCount) {
        gl.drawArrays(gl.POINTS, first, boundaryDetailDrawCellCount);
      }
    } else {
      gl.drawArrays(gl.POINTS, 0, this.pointCount);
    }

    // Cycle mode reads as a self-lit field, so the roaming marker dot stays
    // hidden there unless the light beam is sweeping — then the dot is the
    // beam's anchor on the plane and belongs in view.
    if (colourMode !== "cycle" || fanActive) {
      gl.useProgram(this.markerProgram);
      gl.uniformMatrix4fv(this.markerViewProjectionUniform, false, viewProjection);
      gl.bindVertexArray(this.markerVao);
      gl.uniform1f(
        this.markerPointSizeUniform,
        Math.min(30, Math.max(20, width / 62)),
      );
      gl.uniform3f(this.markerColourUniform, 0.3, 0.12, 0.015);
      gl.drawArrays(gl.POINTS, this.markerOrbitPointCount, 1);
      gl.uniform1f(
        this.markerPointSizeUniform,
        Math.min(20, Math.max(13, width / 82)),
      );
      gl.uniform3f(this.markerColourUniform, 1, 0.72, 0.12);
      gl.drawArrays(gl.POINTS, this.markerOrbitPointCount, 1);
    }
    gl.disable(gl.BLEND);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0.002, 0.004, 0.012, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.toneMapProgram);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.accumulationTexture);
    gl.uniform1f(this.exposureUniform, Math.max(0.1, exposure));
    gl.bindVertexArray(this.toneMapVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    return true;
  }

  /** Draws the sheets and returns their arrival strength, or null when none were drawn. */
  private drawSurface(
    viewProjection: Float32Array,
    colourMode: Orbit3DColourMode,
    palette: WebGLTexture | null,
    phase: number,
    paletteReverse: boolean,
    fanActive: boolean,
    opacityValue: number,
    diagnosticMode: Orbit3DSurfaceDiagnosticMode,
    cycleBands: number,
    pointSize: number,
    edgeGlow: number,
    now: number,
  ): number | null {
    const surface = this.surface;
    if (
      this.geometryMode === "hybrid" &&
      !this.accumulationDepth &&
      this.surfaceFallback === null
    ) {
      this.surfaceFallback = "depth-target";
    }
    if (
      this.geometryMode !== "hybrid" ||
      this.surfaceFallback !== null ||
      this.surfaceResourceFailed ||
      !this.accumulationDepth ||
      !surface ||
      !this.edgeFieldReady ||
      this.triangleCount <= 0
    ) {
      return null;
    }
    const gl = this.gl;
    const opacity = Math.min(1, Math.max(0.1, opacityValue));
    clearGlErrors(gl);
    gl.enable(gl.DEPTH_TEST);
    if (opacity >= 1) {
      gl.disable(gl.BLEND);
      gl.depthMask(true);
    } else {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
    }
    gl.useProgram(surface.program);
    gl.uniformMatrix4fv(surface.viewProjectionUniform, false, viewProjection);
    gl.uniform2f(
      surface.gridSizeUniform,
      this.surfaceGridWidth,
      this.surfaceGridHeight,
    );
    gl.uniform1i(surface.colourModeUniform, COLOUR_MODE_INDEX[colourMode] ?? 0);
    gl.uniform1i(surface.paletteUniform, 3);
    gl.uniform1f(surface.phaseUniform, phase);
    gl.uniform1f(surface.cycleBandsUniform, cycleBands);
    gl.uniform1f(surface.paletteReverseUniform, paletteReverse ? 1 : 0);
    const surfaceVisibleIterations = Math.max(1, this.surfaceVisibleIterations);
    gl.uniform1f(
      surface.visibleIterationsUniform,
      surfaceVisibleIterations + this.revealFraction(this.surfaceVisibleIterations),
    );
    const fade = this.sheetFadeAt(now);
    gl.uniform1f(surface.arrivalDimUniform, 1 - orbit3dEnergyForLight(fade));
    gl.uniform1f(surface.markerReUniform, this.marker.re);
    gl.uniform1f(surface.fanActiveUniform, fanActive ? 1 : 0);
    gl.uniform1f(
      surface.cycleBeamUniform,
      colourMode === "cycle" || colourMode === "inside-out" ? 1 : 0,
    );
    const eye = cameraEye(this.camera);
    gl.uniform3f(surface.cameraPositionUniform, eye[0], eye[1], eye[2]);
    gl.uniform1f(surface.opacityUniform, opacity);
    gl.uniform1i(surface.opaqueModeUniform, opacity >= 1 ? 1 : 0);
    gl.uniform1i(
      surface.diagnosticModeUniform,
      diagnosticMode === "flat" ? 1 : diagnosticMode === "normals" ? 2 : 0,
    );
    const pixelAngle =
      2 * Math.tan(CAMERA_FIELD_OF_VIEW / 2) / Math.max(1, this.targetHeight);
    const cloudDensity = this.surfaceCloudCellCount /
      ((RE_MAX - RE_MIN) * (IM_MAX - IM_MIN) * WORLD_RE_SCALE * WORLD_IM_SCALE);
    gl.uniform1f(
      surface.cloudLightScaleUniform,
      cloudDensity * pixelAngle * pixelAngle * pointSize * pointSize,
    );
    gl.uniform1f(surface.openingDistanceUniform, defaultCameraState().distance);
    gl.uniform1f(surface.edgeGlowUniform, edgeGlow);
    gl.uniform1f(surface.edgeFeatherUniform, SHEET_EDGE_FEATHER_PX);
    gl.uniform1f(
      surface.ownOutlinePeriodUniform,
      this.fixedDetailLayout ? HYBRID_DETAIL_SAMPLE_COUNT + 0.5 : Number.MAX_VALUE,
    );
    gl.activeTexture(gl.TEXTURE0 + SURFACE_EDGE_FIELD_TEXTURE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, surface.edgeFieldTexture);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, palette);
    gl.bindVertexArray(surface.vao);
    gl.drawElements(gl.TRIANGLES, this.triangleCount * 3, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
    if (gl.getError() !== gl.NO_ERROR) {
      clearGlErrors(gl);
      this.surfaceResourceFailed = true;
      this.surfaceFallback = "surface-draw";
      this.triangleCount = 0;
      return null;
    }
    return fade;
  }

  private resetBoundaryDetailFade(): void {
    this.boundaryDetailTierVisible = false;
    this.boundaryDetailFadeProgress = 0;
    this.boundaryDetailFadeUpdatedAt = null;
  }

  private updateBoundaryDetailFade(now: number): number {
    if (this.boundaryDetail !== "active") {
      this.resetBoundaryDetailFade();
      return 1;
    }

    if (this.boundaryDetailTierVisible) {
      if (this.camera.distance >= BOUNDARY_DETAIL_HIDE_DISTANCE) {
        this.boundaryDetailTierVisible = false;
      }
    } else if (this.camera.distance <= BOUNDARY_DETAIL_SHOW_DISTANCE) {
      this.boundaryDetailTierVisible = true;
    }

    const previousUpdate = this.boundaryDetailFadeUpdatedAt;
    this.boundaryDetailFadeUpdatedAt = now;
    if (previousUpdate !== null) {
      const fadeStep = Math.max(0, now - previousUpdate) /
        BOUNDARY_DETAIL_FADE_MS;
      this.boundaryDetailFadeProgress = this.boundaryDetailTierVisible
        ? Math.min(1, this.boundaryDetailFadeProgress + fadeStep)
        : Math.max(0, this.boundaryDetailFadeProgress - fadeStep);
    }

    const progress = this.boundaryDetailFadeProgress;
    return progress * progress * (3 - 2 * progress);
  }

  destroy(): void {
    this.cancelBuild();
    this.orbitSampler?.destroy();
    this.releaseAccumulationTarget();
    const gl = this.gl;
    gl.deleteVertexArray(this.pointVao);
    gl.deleteVertexArray(this.markerVao);
    gl.deleteVertexArray(this.groundVao);
    gl.deleteVertexArray(this.toneMapVao);
    gl.deleteBuffer(this.pointBuffer);
    gl.deleteBuffer(this.periodBuffer);
    gl.deleteBuffer(this.centreBuffer);
    gl.deleteBuffer(this.boundaryBuffer);
    gl.deleteBuffer(this.weightBuffer);
    for (const buffer of Object.values(this.detailBuffers)) gl.deleteBuffer(buffer);
    gl.deleteVertexArray(this.detailVao);
    gl.deleteBuffer(this.markerBuffer);
    gl.deleteBuffer(this.quadBuffer);
    gl.deleteProgram(this.pointProgram);
    gl.deleteProgram(this.markerProgram);
    gl.deleteProgram(this.groundProgram);
    gl.deleteProgram(this.toneMapProgram);
    if (this.surface) releaseSurfaceResources(gl, this.surface);
  }

  private ensureAccumulationTarget(width: number, height: number): boolean {
    const targetWidth = Math.max(1, Math.floor(width));
    const targetHeight = Math.max(1, Math.floor(height));
    if (
      this.accumulationTexture &&
      this.targetWidth === targetWidth &&
      this.targetHeight === targetHeight
    ) {
      return true;
    }
    return this.createAccumulationTarget(targetWidth, targetHeight);
  }

  private createAccumulationTarget(width: number, height: number): boolean {
    this.releaseAccumulationTarget();
    const gl = this.gl;
    const texture = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!texture || !fbo) {
      if (texture) gl.deleteTexture(texture);
      if (fbo) gl.deleteFramebuffer(fbo);
      return false;
    }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA16F,
      width,
      height,
      0,
      gl.RGBA,
      gl.HALF_FLOAT,
      null,
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      texture,
      0,
    );
    let depth: WebGLRenderbuffer | null = gl.createRenderbuffer();
    if (depth) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height);
      gl.framebufferRenderbuffer(
        gl.FRAMEBUFFER,
        gl.DEPTH_ATTACHMENT,
        gl.RENDERBUFFER,
        depth,
      );
    }
    let status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE && depth) {
      gl.framebufferRenderbuffer(
        gl.FRAMEBUFFER,
        gl.DEPTH_ATTACHMENT,
        gl.RENDERBUFFER,
        null,
      );
      gl.deleteRenderbuffer(depth);
      depth = null;
      status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    }
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      gl.deleteFramebuffer(fbo);
      gl.deleteTexture(texture);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return false;
    }
    this.accumulationTexture = texture;
    this.accumulationFbo = fbo;
    this.accumulationDepth = depth;
    this.targetWidth = width;
    this.targetHeight = height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return true;
  }

  private releaseAccumulationTarget(): void {
    if (this.accumulationTexture) this.gl.deleteTexture(this.accumulationTexture);
    if (this.accumulationFbo) this.gl.deleteFramebuffer(this.accumulationFbo);
    if (this.accumulationDepth) this.gl.deleteRenderbuffer(this.accumulationDepth);
    this.accumulationTexture = null;
    this.accumulationFbo = null;
    this.accumulationDepth = null;
    this.targetWidth = 0;
    this.targetHeight = 0;
  }

  private updateMarker(re: number, im: number): void {
    const samples = new Float32Array(DEFAULT_SAMPLE_COUNT);
    const detected = sampleAttractorCell(
      re,
      im,
      DEFAULT_WARMUP_ITERATIONS,
      DEFAULT_SAMPLE_COUNT,
      samples,
      0,
    );
    const period = detected === ESCAPED ? 0 : detected;
    const highlighted = Math.min(period, DEFAULT_SAMPLE_COUNT);
    const positions = new Float32Array((highlighted + 1) * 3);
    for (let index = 0; index < highlighted; index += 1) {
      const offset = index * 3;
      positions[offset] = re;
      positions[offset + 1] = im;
      positions[offset + 2] = samples[index];
    }
    const markerOffset = highlighted * 3;
    positions[markerOffset] = re;
    positions[markerOffset + 1] = im;
    positions[markerOffset + 2] = MARKER_PLANE_ORBIT_VALUE;
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.markerBuffer);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, positions, this.gl.DYNAMIC_DRAW);
    this.markerOrbitPointCount = highlighted;
    this.marker = { re, im, period };
  }
}

function pointBudgetFor(cellCount: number): number {
  if (cellCount <= PERFORMANCE_CELL_CEILING) return POINT_BUDGETS.performance;
  if (cellCount <= BALANCED_CELL_CEILING) return POINT_BUDGETS.balanced;
  if (cellCount <= HIGH_CELL_CEILING) return POINT_BUDGETS.high;
  if (cellCount <= ULTRA_CELL_CEILING) return POINT_BUDGETS.ultra;
  return POINT_BUDGETS.extreme;
}

function orbitCloudBuildPlan(
  inputWidth: number,
  inputHeight: number,
  sampleCount: number,
  warmupIterations: number,
  realSliceOnly: boolean,
  tailRefinement: number | boolean | string | undefined,
  boundaryDetail: number | boolean | string | undefined,
  bakedRequested: boolean,
  gpuSamplerAvailable: boolean,
) {
  const pointBudget = Math.max(
    sampleCount,
    pointBudgetFor(inputWidth * inputHeight),
  );
  const maxSlots = Math.max(1, Math.floor(pointBudget / sampleCount));
  const refineFraction = resolveOrbitRefinement(
    tailRefinement,
    gpuSamplerAvailable,
    realSliceOnly,
  );
  const refineActive = !realSliceOnly && refineFraction > 0;
  // The base tier's share of the budget is a cap on the rows it may fill, not
  // a grid it must fill: packed cells cost about 1.6 rows each at 8 samples,
  // so the candidate grid is sized from that estimate and the surviving-cell
  // share, and reaches the whole resolution pool at every preset. The rows
  // the base tier leaves, planned here and measured after the sweep, go to
  // the refinement tiers.
  const baseRowBudget = refineActive
    ? Math.max(sampleCount, Math.floor(pointBudget * (1 - refineFraction)))
    : pointBudget;
  const baseSlotCap = Math.max(1, Math.floor(baseRowBudget / sampleCount));
  const rowsPerCell = estimatePackedRowsPerCell(sampleCount);
  const desiredCells = Math.ceil(
    baseRowBudget / (rowsPerCell * SURVIVING_CELL_ESTIMATE),
  );
  const candidateCells = Math.min(inputWidth * inputHeight, desiredCells);
  const aspect = inputWidth / inputHeight;
  const sampleWidth = realSliceOnly
    ? maxSlots
    : Math.max(1, Math.min(inputWidth, Math.round(Math.sqrt(candidateCells * aspect))));
  const sampleHeight = realSliceOnly
    ? 1
    : Math.max(1, Math.min(inputHeight, Math.ceil(candidateCells / sampleWidth)));
  const expectedBaseRows = Math.min(
    baseRowBudget,
    Math.ceil(sampleWidth * sampleHeight * SURVIVING_CELL_ESTIMATE * rowsPerCell),
  );
  const refineSubCells = REFINE_SUBDIVISION * REFINE_SUBDIVISION;
  // Candidate caps follow the rows a tier may spend: each candidate yields
  // subCells jobs, and the oversampling factor covers the jobs that escape
  // or pack into fewer rows than a full slot.
  const candidateCapFor = (remainderRows: number, subCells: number): number =>
    Math.max(
      64,
      Math.ceil(
        (remainderRows * REFINE_CANDIDATE_OVERSAMPLE) / (subCells * sampleCount),
      ),
    );
  // The slider grants the tail levels a share of the point budget outright:
  // level 1 is capped there and level 2 takes what level 1 leaves (its cap
  // is derived at build time from those rows). Rows neither the base tier
  // nor the levels spend stay unused; the budget is a ceiling, not a target.
  const refineRowBudget = refineActive
    ? refinementRowBudget(pointBudget, refineFraction)
    : 0;
  const refineCandidateCap = refineActive
    ? candidateCapFor(refineRowBudget, refineSubCells)
    : 0;
  const refineWarmup = Math.min(
    MAX_WARMUP,
    warmupIterations * REFINE_WARMUP_MULTIPLIER,
  );
  const boundaryDetailLevel =
    typeof boundaryDetail === "number" && Number.isFinite(boundaryDetail)
      ? Math.max(0, Math.min(1, boundaryDetail))
      : 0;
  const boundaryDetailRequested =
    !bakedRequested && !realSliceOnly && boundaryDetailLevel > 0;
  const boundaryDetailActive = boundaryDetailRequested && gpuSamplerAvailable;
  const boundaryDetailRing = boundaryDetailActive
    ? pointBudget === POINT_BUDGETS.extreme
      ? EXTREME_BOUNDARY_DETAIL_RING
      : 1
    : 0;
  const gpuPointBudget = boundaryDetailActive
    ? gpuPointBudgetFor(pointBudget, boundaryDetailLevel)
    : pointBudget;
  const gpuMaxSlots = Math.max(1, Math.floor(gpuPointBudget / sampleCount));
  // The raised tier keeps its candidate pool: the rows the base tier was
  // planned to leave under the raised budget, over its 5 by 5 sub-cells.
  const boundaryDetailCandidateCap = boundaryDetailActive
    ? candidateCapFor(
        gpuPointBudget - expectedBaseRows,
        BOUNDARY_DETAIL_SUBDIVISION * BOUNDARY_DETAIL_SUBDIVISION,
      )
    : 0;
  return {
    pointBudget,
    maxSlots,
    refineActive,
    refineFraction,
    baseRowBudget,
    baseSlotCap,
    sampleWidth,
    sampleHeight,
    refineSubCells,
    refineRowBudget,
    refineCandidateCap,
    candidateCapFor,
    refineWarmup,
    boundaryDetailRequested,
    boundaryDetailActive,
    gpuPointBudget,
    gpuMaxSlots,
    boundaryDetailRing,
    boundaryDetailCandidateCap,
  };
}

function orbitSurfaceMeshBytes(mesh: OrbitSurfaceMesh): number {
  return mesh.positions.byteLength
    + mesh.normals.byteLength
    + mesh.periods.byteLength
    + mesh.interiors.byteLength
    + mesh.boundaries.byteLength
    + mesh.ranks.byteLength
    + mesh.edgeFades.byteLength
    + mesh.dissolves.byteLength
    + mesh.indices.byteLength;
}

function surfaceGridSizeFor(cellCount: number): number {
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

function gridCoordinate(
  min: number,
  max: number,
  gridIndex: number,
  gridSize: number,
): number {
  return min + ((gridIndex + 0.5) / Math.max(1, gridSize)) * (max - min);
}

function createSurfaceResources(
  gl: WebGL2RenderingContext,
): SurfaceResources | null {
  let program: WebGLProgram | null = null;
  let vao: WebGLVertexArrayObject | null = null;
  let positionBuffer: WebGLBuffer | null = null;
  let normalBuffer: WebGLBuffer | null = null;
  let periodBuffer: WebGLBuffer | null = null;
  let centreBuffer: WebGLBuffer | null = null;
  let boundaryBuffer: WebGLBuffer | null = null;
  let rankBuffer: WebGLBuffer | null = null;
  let indexBuffer: WebGLBuffer | null = null;
  let edgeFieldTexture: WebGLTexture | null = null;
  try {
    program = createProgram(gl, SURFACE_VERTEX_SHADER, SURFACE_FRAGMENT_SHADER);
    vao = requireResource(gl.createVertexArray(), "orbit3d surface VAO");
    positionBuffer = requireResource(
      gl.createBuffer(),
      "orbit3d surface position buffer",
    );
    normalBuffer = requireResource(
      gl.createBuffer(),
      "orbit3d surface normal buffer",
    );
    periodBuffer = requireResource(gl.createBuffer(), "orbit3d surface period buffer");
    centreBuffer = requireResource(
      gl.createBuffer(),
      "orbit3d surface centre buffer",
    );
    boundaryBuffer = requireResource(
      gl.createBuffer(),
      "orbit3d surface boundary buffer",
    );
    rankBuffer = requireResource(gl.createBuffer(), "orbit3d surface rank buffer");
    indexBuffer = requireResource(gl.createBuffer(), "orbit3d surface index buffer");
    edgeFieldTexture = requireResource(
      gl.createTexture(),
      "orbit3d surface edge-field texture",
    );

    gl.bindVertexArray(vao);
    bindSurfaceAttribute("a_position", positionBuffer, 3);
    bindSurfaceAttribute("a_normal", normalBuffer, 3);
    bindSurfaceAttribute("a_period", periodBuffer, 1);
    bindSurfaceAttribute("a_centre", centreBuffer, 1);
    bindSurfaceAttribute("a_boundary", boundaryBuffer, 1);
    bindSurfaceAttribute("a_rank", rankBuffer, 1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bindVertexArray(null);

    const uniform = (name: string): WebGLUniformLocation =>
      requireResource(
        gl.getUniformLocation(program as WebGLProgram, name),
        `orbit3d surface ${name} uniform`,
      );
    const resources: SurfaceResources = {
      program,
      vao,
      positionBuffer,
      normalBuffer,
      periodBuffer,
      centreBuffer,
      boundaryBuffer,
      rankBuffer,
      indexBuffer,
      edgeFieldTexture,
      viewProjectionUniform: uniform("u_viewProjection"),
      gridSizeUniform: uniform("u_gridSize"),
      colourModeUniform: uniform("u_colourMode"),
      paletteUniform: uniform("u_palette"),
      phaseUniform: uniform("u_phase"),
      paletteReverseUniform: uniform("u_paletteReverse"),
      visibleIterationsUniform: uniform("u_visibleIterations"),
      markerReUniform: uniform("u_markerRe"),
      fanActiveUniform: uniform("u_fanActive"),
      cycleBeamUniform: uniform("u_cycleBeam"),
      cycleBandsUniform: uniform("u_cycleBands"),
      cameraPositionUniform: uniform("u_cameraPosition"),
      opacityUniform: uniform("u_opacity"),
      opaqueModeUniform: uniform("u_opaqueMode"),
      diagnosticModeUniform: uniform("u_diagnosticMode"),
      cloudLightScaleUniform: uniform("u_cloudLightScale"),
      openingDistanceUniform: uniform("u_openingDistance"),
      edgeGlowUniform: uniform("u_edgeGlow"),
      edgeFieldUniform: uniform("u_edgeField"),
      edgeFeatherUniform: uniform("u_edgeFeatherPx"),
      ownOutlinePeriodUniform: uniform("u_ownOutlinePeriod"),
      arrivalDimUniform: uniform("u_arrivalDim"),
    };
    gl.useProgram(program);
    gl.uniform1i(resources.paletteUniform, 3);
    gl.uniform1i(resources.edgeFieldUniform, SURFACE_EDGE_FIELD_TEXTURE_UNIT);
    return resources;
  } catch {
    if (vao) gl.deleteVertexArray(vao);
    if (positionBuffer) gl.deleteBuffer(positionBuffer);
    if (normalBuffer) gl.deleteBuffer(normalBuffer);
    if (periodBuffer) gl.deleteBuffer(periodBuffer);
    if (centreBuffer) gl.deleteBuffer(centreBuffer);
    if (boundaryBuffer) gl.deleteBuffer(boundaryBuffer);
    if (rankBuffer) gl.deleteBuffer(rankBuffer);
    if (indexBuffer) gl.deleteBuffer(indexBuffer);
    if (edgeFieldTexture) gl.deleteTexture(edgeFieldTexture);
    if (program) gl.deleteProgram(program);
    gl.bindVertexArray(null);
    clearGlErrors(gl);
    return null;
  }

  function bindSurfaceAttribute(
    name: string,
    buffer: WebGLBuffer,
    size: number,
  ): void {
    const location = gl.getAttribLocation(program as WebGLProgram, name);
    if (location < 0) throw new Error(`Unable to locate orbit3d surface ${name}.`);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
  }
}

function releaseSurfaceResources(
  gl: WebGL2RenderingContext,
  surface: SurfaceResources,
): void {
  gl.deleteVertexArray(surface.vao);
  gl.deleteBuffer(surface.positionBuffer);
  gl.deleteBuffer(surface.normalBuffer);
  gl.deleteBuffer(surface.periodBuffer);
  gl.deleteBuffer(surface.centreBuffer);
  gl.deleteBuffer(surface.boundaryBuffer);
  gl.deleteBuffer(surface.rankBuffer);
  gl.deleteBuffer(surface.indexBuffer);
  gl.deleteTexture(surface.edgeFieldTexture);
  gl.deleteProgram(surface.program);
}


function boundedInteger(
  value: number | boolean | string | undefined,
  min: number,
  max: number,
  fallback: number,
): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(min, Math.min(max, Math.round(value)))
    : fallback;
}

function assertOrbit3DGeometry(): void {
  const guard = ORBIT3D_GEOMETRY_GUARD;
  if (guard.planeDomain.some((value, index) => value !== guard.samplerDomain[index])) {
    throw new Error("orbit3d ground plane must match the sampler c-domain");
  }
  // The pipeline draws without a depth buffer, so the camera is allowed
  // inside the object's bounding sphere at close zoom (geometry nearer than
  // the near plane just clips). The near plane must stay short of the
  // closest dolly distance, and the far plane must contain the whole object
  // at the farthest.
  if (
    CAMERA_MIN_DISTANCE <= CAMERA_NEAR_PLANE ||
    CAMERA_MAX_DISTANCE +
        CAMERA_PAN_LIMIT * Math.sqrt(3) +
        guard.boundingRadius >=
      CAMERA_FAR_PLANE
  ) {
    throw new Error("orbit3d camera limits must fit inside the depth clip planes");
  }
}

function defaultCameraState(): OrbitCameraState {
  const distance = Math.hypot(...DEFAULT_CAMERA_EYE);
  return {
    azimuth: Math.atan2(DEFAULT_CAMERA_EYE[0], DEFAULT_CAMERA_EYE[2]),
    elevation: Math.asin(DEFAULT_CAMERA_EYE[1] / distance),
    distance,
    target: [0, 0, 0],
  };
}

/** Looking along -z at the re/orbit plane, with the large bifurcation on the right. */
function sideCameraState(): OrbitCameraState {
  return {
    azimuth: Math.PI,
    elevation: 0.14,
    distance: 3.7,
    target: [0, 0, 0],
  };
}

function cameraEye(camera: OrbitCameraState): [number, number, number] {
  const horizontal = Math.cos(camera.elevation) * camera.distance;
  return [
    camera.target[0] + Math.sin(camera.azimuth) * horizontal,
    camera.target[1] + Math.sin(camera.elevation) * camera.distance,
    camera.target[2] + Math.cos(camera.azimuth) * horizontal,
  ];
}

function cameraMatrix(aspect: number, camera: OrbitCameraState): Float32Array {
  const projection = perspectiveMatrix(
    CAMERA_FIELD_OF_VIEW,
    Math.max(0.25, aspect),
    CAMERA_NEAR_PLANE,
    CAMERA_FAR_PLANE,
  );
  const view = lookAtMatrix(cameraEye(camera), camera.target, [0, 1, 0]);
  return multiplyMatrices(projection, view);
}

function markerWorldPosition(re: number, im: number): [number, number, number] {
  return [
    (re - GROUND_DOMAIN.centre[0]) * WORLD_RE_SCALE,
    MARKER_PLANE_ORBIT_VALUE * WORLD_ORBIT_SCALE,
    im * WORLD_IM_SCALE,
  ];
}

function transformPoint(
  matrix: Float32Array,
  point: readonly [number, number, number],
): [number, number, number, number] {
  const [x, y, z] = point;
  return [
    matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
    matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
    matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14],
    matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15],
  ];
}

function perspectiveMatrix(
  fieldOfView: number,
  aspect: number,
  near: number,
  far: number,
): Float32Array {
  const f = 1 / Math.tan(fieldOfView / 2);
  const range = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * range, -1,
    0, 0, 2 * far * near * range, 0,
  ]);
}

function lookAtMatrix(
  eye: readonly [number, number, number],
  centre: readonly [number, number, number],
  up: readonly [number, number, number],
): Float32Array {
  const z = normalise3([
    eye[0] - centre[0],
    eye[1] - centre[1],
    eye[2] - centre[2],
  ]);
  const x = normalise3(cross3(up, z));
  const y = cross3(z, x);
  return new Float32Array([
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -dot3(x, eye), -dot3(y, eye), -dot3(z, eye), 1,
  ]);
}

function multiplyMatrices(left: Float32Array, right: Float32Array): Float32Array {
  const out = new Float32Array(16);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      let value = 0;
      for (let index = 0; index < 4; index += 1) {
        value += left[index * 4 + row] * right[column * 4 + index];
      }
      out[column * 4 + row] = value;
    }
  }
  return out;
}

function normalise3(value: readonly [number, number, number]): [number, number, number] {
  const length = Math.hypot(value[0], value[1], value[2]) || 1;
  return [value[0] / length, value[1] / length, value[2] / length];
}

function cross3(
  left: readonly [number, number, number],
  right: readonly [number, number, number],
): [number, number, number] {
  return [
    left[1] * right[2] - left[2] * right[1],
    left[2] * right[0] - left[0] * right[2],
    left[0] * right[1] - left[1] * right[0],
  ];
}

function dot3(
  left: readonly [number, number, number],
  right: readonly [number, number, number],
): number {
  return left[0] * right[0] + left[1] * right[1] + left[2] * right[2];
}

function createProgram(
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
): WebGLProgram {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = requireResource(gl.createProgram(), "orbit3d shader program");
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) ?? "unknown link error";
    gl.deleteProgram(program);
    throw new Error(`Unable to link orbit3d shader program: ${info}`);
  }
  return program;
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader {
  const shader = requireResource(gl.createShader(type), "orbit3d shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) ?? "unknown compile error";
    gl.deleteShader(shader);
    throw new Error(`Unable to compile orbit3d shader: ${info}`);
  }
  return shader;
}

function requireResource<T>(resource: T | null, label: string): T {
  if (resource === null) throw new Error(`Unable to create ${label}.`);
  return resource;
}

function clearGlErrors(gl: WebGL2RenderingContext): void {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    if (gl.getError() === gl.NO_ERROR) return;
  }
}

function requireNoGlError(gl: WebGL2RenderingContext, label: string): void {
  const error = gl.getError();
  if (error !== gl.NO_ERROR) {
    throw new Error(`${label} failed (WebGL error ${error})`);
  }
}
