import {
  buildMapper,
  channelMappingFor,
  isCyclic,
  type ColourMapOptions,
  type ColourPreset,
} from "./colormap.ts";
import {
  containRect,
  type DisplayOptions,
  type FractalNavigationFrame,
  type RenderMode,
  type RendererBackend,
  type RendererBackendFrame,
  type Orbit3DMarkerSnapshot,
} from "./rendererBackend.ts";
import { trailFadeFor } from "./trailFade.ts";
import { DeepMandelbrot, DIRECT_ZOOM_LIMIT, deepPoint, mandelbrotIterationLimit, PACK_ESCAPE_GLSL, type EscapeFrame } from "./fractalDeep.ts";
import { FractalSampleLayers, jitterDeepCentre, sampleOffset } from "./fractalRefine.ts";
import { binaryDecimal, centreDecimal, decimal, fixed } from "./highPrecision.ts";
import { complexAtPoint } from "./fractalView.ts";
import type { SimKernel, SimParams } from "./types.ts";
import {
  createGpuGrayScott,
  type GrayScottDiagnosticCanvas,
} from "./grayScottGpu.ts";
import {
  createGpuSandpile,
  type SandpileDiagnosticCanvas,
} from "./sandpileGpu.ts";
import { createGpuNca, type NcaDiagnosticCanvas } from "./ncaGpu.ts";
import {
  boidsGpuEligible,
  createGpuBoids,
  hasBoidsKernelAccess,
  type BoidsGpuDiagnosticCanvas,
  type GpuBoidsSimulation,
} from "./boidsGpu.ts";
import { createSelfSortingGpu, type SelfSortingGpu } from "./selfSortingGpu.ts";
import {
  PICTURE_SAMPLES,
  PictureNetworkPass,
  pictureNetworkPanels,
  type PictureNetworkPanel,
} from "./pictureNetworkGpu.ts";
import { detectDeviceTier, fractalSamplesPerPixel } from "./qualityProfiles.ts";
import {
  createProgram,
  createQuadVao,
  mustCreate,
} from "./webglHelpers.ts";
import {
  GROUND_DOMAIN,
  ORBIT_SURFACE_CLOUD_BAND_CELLS,
  ORBIT_SURFACE_DISSOLVE_BAND_CELLS,
  Orbit3DPointCloud,
  orbit3dGroundDiagnosticMode,
  orbit3dSurfaceDiagnosticMode,
  type Orbit3DColourMode,
  type Orbit3DGroundDiagnosticMode,
  type Orbit3DGroundPlane,
  type Orbit3DSurfaceDiagnosticMode,
} from "./orbit3d.ts";
import { boundaryDistanceField } from "./orbitSampler.ts";
import { classifyAttraction } from "./orbitColour.ts";
import {
  DEFAULT_SAMPLE_COUNT,
  DEFAULT_WARMUP_ITERATIONS,
  ESCAPED,
  cellCoordinate,
  sampleAttractorCell,
  type AttractorCellMeasure,
} from "../sims/logistic-mandelbrot/model.ts";
import {
  createKuramotoInitialFields,
  KURAMOTO_TAU,
  type KuramotoPattern,
} from "../sims/kuramoto-oscillators/model.ts";

const VERTEX_SHADER = `#version 300 es
in vec2 a_position;
out vec2 v_uv;

void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D u_state;
uniform vec2 u_sourceSize;
uniform int u_channelCount;
uniform vec2 u_ranges[4];
uniform int u_preset;
uniform bool u_invert;
uniform float u_gamma;
uniform float u_contrast;
uniform bool u_paletteCycleReverse;
uniform bool u_paletteCyclic;
uniform int u_steps;
uniform bool u_heightMapping;
uniform bool u_avalancheGlow;
uniform bool u_smoothSampling;
uniform bool u_circularPhase;
uniform float u_palettePhase;
uniform bool u_boidsGlyph;
uniform float u_boidsGlyphRadius;
uniform vec2 u_boidsMeanDir;
uniform bool u_particleGlyph;
uniform float u_particleGlyphRadius;
uniform bool u_trailMode;
uniform bool u_streamerMode;
uniform float u_streamerWidth;
uniform bool u_pictureOverlay;
uniform sampler2D u_picture;
uniform vec4 u_picturePanel;

in vec2 v_uv;
out vec4 outColor;

const float TAU = 6.283185307179586;

/** Particle-mode sphere lighting: key light from the upper left, toward the eye. */
const vec3 PARTICLE_LIGHT = normalize(vec3(-0.42, 0.46, 0.78));
/** Fraction of a particle's colour that survives on its unlit side. */
const float PARTICLE_AMBIENT = 0.3;
/** Disc fraction over which the rim fades out, antialiasing the silhouette. */
const float PARTICLE_RIM = 0.86;

float clamp01(float value) {
  return clamp(value, 0.0, 1.0);
}

float normalise(float value, vec2 range) {
  if (range.y == range.x) return 0.0;
  return clamp01((value - range.x) / (range.y - range.x));
}

float adjust(float value) {
  float gamma = clamp(u_gamma, 0.1, 4.0);
  float contrast = clamp(u_contrast, 0.0, 4.0);
  float inverted = u_invert ? 1.0 - value : value;
  float corrected = pow(clamp01(inverted), 1.0 / gamma);
  return clamp01((corrected - 0.5) * contrast + 0.5);
}

vec3 mixRgb(vec3 left, vec3 right, float t) {
  return mix(left, right, clamp01(t));
}

vec3 rampColour(int preset, float t) {
  float x = clamp01(t);

  if (preset == 1) {
    if (x <= 0.25) return mixRgb(vec3(13.0, 8.0, 135.0), vec3(126.0, 3.0, 168.0), x / 0.25) / 255.0;
    if (x <= 0.5) return mixRgb(vec3(126.0, 3.0, 168.0), vec3(204.0, 71.0, 120.0), (x - 0.25) / 0.25) / 255.0;
    if (x <= 0.75) return mixRgb(vec3(204.0, 71.0, 120.0), vec3(248.0, 149.0, 64.0), (x - 0.5) / 0.25) / 255.0;
    return mixRgb(vec3(248.0, 149.0, 64.0), vec3(240.0, 249.0, 33.0), (x - 0.75) / 0.25) / 255.0;
  }

  if (preset == 2) {
    if (x <= 0.25) return mixRgb(vec3(0.0, 0.0, 4.0), vec3(87.0, 15.0, 109.0), x / 0.25) / 255.0;
    if (x <= 0.5) return mixRgb(vec3(87.0, 15.0, 109.0), vec3(187.0, 55.0, 84.0), (x - 0.25) / 0.25) / 255.0;
    if (x <= 0.75) return mixRgb(vec3(187.0, 55.0, 84.0), vec3(249.0, 142.0, 8.0), (x - 0.5) / 0.25) / 255.0;
    return mixRgb(vec3(249.0, 142.0, 8.0), vec3(252.0, 255.0, 164.0), (x - 0.75) / 0.25) / 255.0;
  }

  if (preset == 3) {
    if (x <= 0.35) return mixRgb(vec3(2.0, 6.0, 23.0), vec3(20.0, 84.0, 150.0), x / 0.35) / 255.0;
    if (x <= 0.7) return mixRgb(vec3(20.0, 84.0, 150.0), vec3(42.0, 220.0, 220.0), (x - 0.35) / 0.35) / 255.0;
    return mixRgb(vec3(42.0, 220.0, 220.0), vec3(245.0, 255.0, 255.0), (x - 0.7) / 0.3) / 255.0;
  }

  if (preset == 4) {
    if (x <= 0.28) return mixRgb(vec3(18.0, 10.0, 4.0), vec3(92.0, 35.0, 8.0), x / 0.28) / 255.0;
    if (x <= 0.62) return mixRgb(vec3(92.0, 35.0, 8.0), vec3(238.0, 156.0, 24.0), (x - 0.28) / 0.34) / 255.0;
    return mixRgb(vec3(238.0, 156.0, 24.0), vec3(255.0, 246.0, 184.0), (x - 0.62) / 0.38) / 255.0;
  }

  if (preset == 5) {
    if (x <= 0.45) return mixRgb(vec3(3.0, 7.0, 18.0), vec3(20.0, 26.0, 38.0), x / 0.45) / 255.0;
    if (x <= 0.55) return mixRgb(vec3(20.0, 26.0, 38.0), vec3(236.0, 248.0, 255.0), (x - 0.45) / 0.1) / 255.0;
    return mixRgb(vec3(236.0, 248.0, 255.0), vec3(255.0, 255.0, 255.0), (x - 0.55) / 0.45) / 255.0;
  }

  if (preset == 8) {
    if (x <= 0.5) return mixRgb(vec3(0.0, 0.0, 0.0), vec3(255.0, 136.0, 0.0), x / 0.5) / 255.0;
    return mixRgb(vec3(255.0, 136.0, 0.0), vec3(255.0, 255.0, 255.0), (x - 0.5) / 0.5) / 255.0;
  }

  if (preset == 9) {
    if (x <= 0.25) return mixRgb(vec3(0.0, 0.0, 4.0), vec3(80.0, 18.0, 123.0), x / 0.25) / 255.0;
    if (x <= 0.5) return mixRgb(vec3(80.0, 18.0, 123.0), vec3(182.0, 54.0, 121.0), (x - 0.25) / 0.25) / 255.0;
    if (x <= 0.75) return mixRgb(vec3(182.0, 54.0, 121.0), vec3(251.0, 136.0, 97.0), (x - 0.5) / 0.25) / 255.0;
    return mixRgb(vec3(251.0, 136.0, 97.0), vec3(252.0, 253.0, 191.0), (x - 0.75) / 0.25) / 255.0;
  }

  if (preset == 18) {
    if (x <= 0.18) return mixRgb(vec3(40.0, 16.0, 60.0), vec3(104.0, 28.0, 128.0), smoothstep(0.0, 0.18, x)) / 255.0;
    if (x <= 0.36) return mixRgb(vec3(104.0, 28.0, 128.0), vec3(190.0, 58.0, 111.0), smoothstep(0.18, 0.36, x)) / 255.0;
    if (x <= 0.52) return mixRgb(vec3(190.0, 58.0, 111.0), vec3(247.0, 139.0, 96.0), smoothstep(0.36, 0.52, x)) / 255.0;
    if (x <= 0.64) return mixRgb(vec3(247.0, 139.0, 96.0), vec3(252.0, 235.0, 183.0), smoothstep(0.52, 0.64, x)) / 255.0;
    if (x <= 0.8) return mixRgb(vec3(252.0, 235.0, 183.0), vec3(184.0, 78.0, 114.0), smoothstep(0.64, 0.8, x)) / 255.0;
    return mixRgb(vec3(184.0, 78.0, 114.0), vec3(40.0, 16.0, 60.0), smoothstep(0.8, 1.0, x)) / 255.0;
  }

  if (preset == 10) {
    if (x <= 0.14) return mixRgb(vec3(48.0, 18.0, 59.0), vec3(50.0, 100.0, 220.0), x / 0.14) / 255.0;
    if (x <= 0.29) return mixRgb(vec3(50.0, 100.0, 220.0), vec3(30.0, 175.0, 235.0), (x - 0.14) / 0.15) / 255.0;
    if (x <= 0.43) return mixRgb(vec3(30.0, 175.0, 235.0), vec3(40.0, 220.0, 160.0), (x - 0.29) / 0.14) / 255.0;
    if (x <= 0.57) return mixRgb(vec3(40.0, 220.0, 160.0), vec3(140.0, 230.0, 70.0), (x - 0.43) / 0.14) / 255.0;
    if (x <= 0.71) return mixRgb(vec3(140.0, 230.0, 70.0), vec3(240.0, 200.0, 50.0), (x - 0.57) / 0.14) / 255.0;
    if (x <= 0.86) return mixRgb(vec3(240.0, 200.0, 50.0), vec3(240.0, 110.0, 40.0), (x - 0.71) / 0.15) / 255.0;
    return mixRgb(vec3(240.0, 110.0, 40.0), vec3(140.0, 20.0, 20.0), (x - 0.86) / 0.14) / 255.0;
  }

  if (preset == 11) {
    if (x <= 0.25) return mixRgb(vec3(226.0, 217.0, 226.0), vec3(65.0, 110.0, 175.0), x / 0.25) / 255.0;
    if (x <= 0.5) return mixRgb(vec3(65.0, 110.0, 175.0), vec3(30.0, 20.0, 55.0), (x - 0.25) / 0.25) / 255.0;
    if (x <= 0.75) return mixRgb(vec3(30.0, 20.0, 55.0), vec3(150.0, 70.0, 90.0), (x - 0.5) / 0.25) / 255.0;
    return mixRgb(vec3(150.0, 70.0, 90.0), vec3(226.0, 217.0, 226.0), (x - 0.75) / 0.25) / 255.0;
  }

  if (preset == 12) {
    if (x <= 0.33) return mixRgb(vec3(226.0, 217.0, 226.0), vec3(65.0, 108.0, 172.0), x / 0.33) / 255.0;
    if (x <= 0.66) return mixRgb(vec3(65.0, 108.0, 172.0), vec3(176.0, 82.0, 112.0), (x - 0.33) / 0.33) / 255.0;
    return mixRgb(vec3(176.0, 82.0, 112.0), vec3(226.0, 217.0, 226.0), (x - 0.66) / 0.34) / 255.0;
  }

  if (preset == 19) {
    if (x <= 1.0 / 3.0) return mixRgb(vec3(6.0, 64.0, 251.0), vec3(90.0, 180.0, 255.0), x * 3.0) / 255.0;
    if (x <= 2.0 / 3.0) return mixRgb(vec3(90.0, 180.0, 255.0), vec3(252.0, 195.0, 1.0), (x - 1.0 / 3.0) * 3.0) / 255.0;
    return mixRgb(vec3(252.0, 195.0, 1.0), vec3(124.0, 0.0, 0.0), (x - 2.0 / 3.0) * 3.0) / 255.0;
  }

  if (preset == 20) {
    if (x <= 1.0 / 3.0) return mixRgb(vec3(255.0, 255.0, 255.0), vec3(140.0, 138.0, 46.0), x * 3.0) / 255.0;
    if (x <= 2.0 / 3.0) return mixRgb(vec3(140.0, 138.0, 46.0), vec3(142.0, 79.0, 160.0), (x - 1.0 / 3.0) * 3.0) / 255.0;
    return mixRgb(vec3(142.0, 79.0, 160.0), vec3(254.0, 213.0, 1.0), (x - 2.0 / 3.0) * 3.0) / 255.0;
  }

  if (preset == 15) {
    if (x <= 0.25) return mixRgb(vec3(6.0, 2.0, 6.0), vec3(87.0, 2.0, 49.0), x / 0.25) / 255.0;
    if (x <= 0.5) return mixRgb(vec3(87.0, 2.0, 49.0), vec3(168.0, 53.0, 62.0), (x - 0.25) / 0.25) / 255.0;
    if (x <= 0.75) return mixRgb(vec3(168.0, 53.0, 62.0), vec3(223.0, 131.0, 88.0), (x - 0.5) / 0.25) / 255.0;
    return mixRgb(vec3(223.0, 131.0, 88.0), vec3(255.0, 235.0, 210.0), (x - 0.75) / 0.25) / 255.0;
  }

  if (preset == 16) {
    if (x <= 0.25) return mixRgb(vec3(7.0, 2.0, 3.0), vec3(72.0, 15.0, 80.0), x / 0.25) / 255.0;
    if (x <= 0.5) return mixRgb(vec3(72.0, 15.0, 80.0), vec3(93.0, 82.0, 180.0), (x - 0.25) / 0.25) / 255.0;
    if (x <= 0.75) return mixRgb(vec3(93.0, 82.0, 180.0), vec3(87.0, 164.0, 233.0), (x - 0.5) / 0.25) / 255.0;
    return mixRgb(vec3(87.0, 164.0, 233.0), vec3(209.0, 246.0, 253.0), (x - 0.75) / 0.25) / 255.0;
  }

  if (preset == 17) {
    if (x <= 0.25) return mixRgb(vec3(0.0, 4.0, 6.0), vec3(0.0, 63.0, 39.0), x / 0.25) / 255.0;
    if (x <= 0.5) return mixRgb(vec3(0.0, 63.0, 39.0), vec3(57.0, 117.0, 0.0), (x - 0.25) / 0.25) / 255.0;
    if (x <= 0.75) return mixRgb(vec3(57.0, 117.0, 0.0), vec3(180.0, 158.0, 48.0), (x - 0.5) / 0.25) / 255.0;
    return mixRgb(vec3(180.0, 158.0, 48.0), vec3(245.0, 194.0, 153.0), (x - 0.75) / 0.25) / 255.0;
  }

  if (x <= 0.28) return mixRgb(vec3(68.0, 1.0, 84.0), vec3(59.0, 82.0, 139.0), x / 0.28) / 255.0;
  if (x <= 0.55) return mixRgb(vec3(59.0, 82.0, 139.0), vec3(33.0, 145.0, 140.0), (x - 0.28) / 0.27) / 255.0;
  if (x <= 0.78) return mixRgb(vec3(33.0, 145.0, 140.0), vec3(94.0, 201.0, 98.0), (x - 0.55) / 0.23) / 255.0;
  return mixRgb(vec3(94.0, 201.0, 98.0), vec3(253.0, 231.0, 37.0), (x - 0.78) / 0.22) / 255.0;
}

vec4 readChannels(ivec2 coord) {
  return texelFetch(u_state, coord, 0);
}

vec4 sampleChannels(vec2 uv) {
  vec2 source = uv * u_sourceSize - 0.5;
  vec2 base = floor(source);
  vec2 f = fract(source);
  ivec2 c00 = ivec2(clamp(base, vec2(0.0), u_sourceSize - vec2(1.0)));
  ivec2 c10 = ivec2(clamp(base + vec2(1.0, 0.0), vec2(0.0), u_sourceSize - vec2(1.0)));
  ivec2 c01 = ivec2(clamp(base + vec2(0.0, 1.0), vec2(0.0), u_sourceSize - vec2(1.0)));
  ivec2 c11 = ivec2(clamp(base + vec2(1.0), vec2(0.0), u_sourceSize - vec2(1.0)));

  vec4 raw00 = readChannels(c00);
  vec4 raw10 = readChannels(c10);
  vec4 raw01 = readChannels(c01);
  vec4 raw11 = readChannels(c11);
  if (u_circularPhase) {
    vec2 phase00 = vec2(cos(raw00.r * TAU), sin(raw00.r * TAU));
    vec2 phase10 = vec2(cos(raw10.r * TAU), sin(raw10.r * TAU));
    vec2 phase01 = vec2(cos(raw01.r * TAU), sin(raw01.r * TAU));
    vec2 phase11 = vec2(cos(raw11.r * TAU), sin(raw11.r * TAU));
    vec2 topPhase = mix(phase00, phase10, f.x);
    vec2 bottomPhase = mix(phase01, phase11, f.x);
    vec2 phase = mix(topPhase, bottomPhase, f.y);
    return vec4(fract(atan(phase.y, phase.x) / TAU + 1.0), 0.0, 0.0, 0.0);
  }

  vec4 top = mix(raw00, raw10, f.x);
  vec4 bottom = mix(raw01, raw11, f.x);
  return mix(top, bottom, f.y);
}

vec4 sampleSandpileChannels(vec2 uv) {
  vec2 texel = 1.6 / u_sourceSize;
  return (
    sampleChannels(uv) * 4.0 +
    sampleChannels(uv + vec2(texel.x, 0.0)) * 2.0 +
    sampleChannels(uv - vec2(texel.x, 0.0)) * 2.0 +
    sampleChannels(uv + vec2(0.0, texel.y)) * 2.0 +
    sampleChannels(uv - vec2(0.0, texel.y)) * 2.0 +
    sampleChannels(uv + texel) +
    sampleChannels(uv - texel) +
    sampleChannels(uv + vec2(texel.x, -texel.y)) +
    sampleChannels(uv + vec2(-texel.x, texel.y))
  ) / 16.0;
}

float signalAt(vec4 raw) {
  float signal = 0.0;
  if (u_channelCount >= 1) signal = max(signal, normalise(raw.r, u_ranges[0]));
  if (u_channelCount >= 2) signal = max(signal, normalise(raw.g, u_ranges[1]));
  if (u_channelCount >= 3) signal = max(signal, normalise(raw.b, u_ranges[2]));
  if (u_channelCount >= 4) signal = max(signal, normalise(raw.a, u_ranges[3]));
  return clamp01(signal);
}

float streamerSignal(vec2 uv) {
  return normalise(sampleChannels(uv).r, u_ranges[0]);
}

float quantise(float t) {
  if (u_steps <= 0) return t;
  if (u_steps == 1) return 0.0;
  float n = float(u_steps);
  return clamp01(floor(clamp01(t) * n) / (n - 1.0));
}

vec3 singleChannelColour(float t) {
  float base = quantise(clamp01(t));
  float shifted;
  if (u_palettePhase == 0.0) {
    shifted = base;
  } else if (u_paletteCyclic) {
    // Cyclic ramp (matching endpoints): a modular phase offset tiles with no
    // seam, so the whole field can rotate through the palette continuously.
    shifted = fract(base + u_palettePhase);
  } else if (base <= 0.001 || base >= 0.999) {
    // Non-cyclic ramp: pin the extremes so the hard seam at the wrap point
    // stays parked in the background instead of sweeping across the image.
    shifted = base;
  } else {
    shifted = fract(base + u_palettePhase);
  }
  float value = adjust(shifted);
  int preset = (u_preset == 6 || u_preset == 7) ? 0 : u_preset;
  return rampColour(preset, value);
}

vec3 twoChannelColour(float c0, float c1) {
  // Cyclic presets carry a hue channel: c1 picks the
  // colour, c0 only says how brightly it burns. Fading towards black keeps an
  // empty cell black — mirrors the isCyclic branch in colormap.ts, which the
  // canvas renderer already honours.
  if (u_paletteCyclic) {
    vec3 hue = rampColour(u_preset, fract(c1));
    return hue * adjust(c0);
  }
  if (u_preset == 14) {
    if (c0 > 0.0) return rampColour(4, adjust(c0));
    if (c1 > 0.0) return rampColour(3, adjust(c1));
    // Both-zero = outside the map's [0,4]^2 domain — mirrors colormap.ts.
    return vec3(2.0, 6.0, 23.0) / 255.0;
  }
  if (u_preset == 13) {
    vec3 base = rampColour(4, adjust(c0));
    float density = smoothstep(0.0, 0.7, c0);
    vec3 stable = mixRgb(vec3(8.0, 4.0, 2.0) / 255.0, base, density);
    vec3 heat = mixRgb(
      vec3(255.0, 92.0, 12.0) / 255.0,
      vec3(255.0, 246.0, 184.0) / 255.0,
      c1
    );
    return mixRgb(stable, heat, smoothstep(0.05, 0.85, c1) * 0.55);
  }
  if (u_preset != 6) {
    float composite = clamp01(c1 * 0.72 + (1.0 - c0) * 0.28);
    return singleChannelColour(composite);
  }

  vec3 cool = rampColour(3, adjust(1.0 - c0));
  vec3 warm = rampColour(4, adjust(c1));
  float energy = clamp01(c1 * 0.85 + (1.0 - c0) * 0.2);
  return mixRgb(cool, warm, energy);
}

// Height mapping, mirroring heightColour in colormap.ts (the authority): the
// heat weight starts at activity 0, as the CPU's does.
vec3 overlayAvalancheGlow(vec3 colour, float c1) {
  vec3 heat = mixRgb(
    vec3(255.0, 92.0, 12.0) / 255.0,
    vec3(255.0, 246.0, 184.0) / 255.0,
    c1
  );
  return mixRgb(colour, heat, smoothstep(0.0, 0.85, c1) * 0.55);
}

vec3 heightColour(float c0, float c1) {
  vec3 stable;
  if (u_preset == 13) {
    vec3 base = rampColour(4, adjust(c0));
    stable = mixRgb(vec3(8.0, 4.0, 2.0) / 255.0, base, smoothstep(0.0, 0.7, c0));
  } else {
    stable = singleChannelColour(u_paletteCycleReverse ? 1.0 - c0 : c0);
  }
  return u_avalancheGlow ? overlayAvalancheGlow(stable, c1) : stable;
}

vec3 threeChannelChemical(float a, float b, float c) {
  vec3 cool = rampColour(3, adjust(1.0 - a));
  vec3 warm = rampColour(4, adjust(a));
  float energy = clamp01(a * 0.85 + (1.0 - b) * 0.2);
  vec3 base = mixRgb(cool, warm, energy);
  float highlight = adjust(c);
  return mixRgb(base, vec3(1.0), clamp01(highlight * 0.55));
}

vec3 colourFromRaw(vec4 raw) {
  if (u_channelCount <= 0) return vec3(0.0);

  if (u_channelCount == 1) {
    float t = normalise(raw.r, u_ranges[0]);
    if (u_paletteCycleReverse) t = 1.0 - t;
    return singleChannelColour(t);
  }

  if (u_channelCount == 2) {
    float c0 = normalise(raw.r, u_ranges[0]);
    float c1 = normalise(raw.g, u_ranges[1]);
    if (u_heightMapping) return heightColour(c0, c1);
    return twoChannelColour(c0, c1);
  }

  float c0 = normalise(raw.r, u_ranges[0]);
  float c1 = normalise(raw.g, u_ranges[1]);
  float c2 = normalise(raw.b, u_ranges[2]);
  if (u_preset == 6) {
    return threeChannelChemical(c0, c1, c2);
  }
  if (u_preset != 7) {
    return singleChannelColour((c0 + c1 + c2) / 3.0);
  }

  return vec3(adjust(c0), adjust(c1), adjust(c2));
}

vec3 colourAt(ivec2 coord) {
  return colourFromRaw(readChannels(coord));
}

float boidAlignmentGrey(vec2 velocity) {
  float magnitude = length(velocity);
  float alignment =
    magnitude <= 0.0001 ? 0.0 : dot(velocity / magnitude, u_boidsMeanDir);
  float t = (1.0 - alignment) * 0.5; // 0 = aligned with flock, 1 = opposed
  return (1.0 - t) * 0.95;           // bright (aligned) .. dark (opposed)
}

vec3 boidPaletteColour(vec2 velocity) {
  float magnitude = length(velocity);
  float direction = magnitude <= 0.0001
    ? 0.5
    : fract(atan(velocity.y, velocity.x) / TAU + 1.0);
  if (u_paletteCycleReverse) direction = 1.0 - direction;
  float brightness = 0.35 + boidAlignmentGrey(velocity) * 0.65;
  return singleChannelColour(direction) * brightness;
}

void main() {
  ivec2 size = ivec2(u_sourceSize);
  ivec2 coord = ivec2(clamp(floor(v_uv * u_sourceSize), vec2(0.0), u_sourceSize - vec2(1.0)));

  if (u_pictureOverlay) {
    // A picture network's samples, filtered smoothly over its panel's cells
    // and coloured as the grid colours a cell. The picture's top row is
    // texel row 0 and sits at the top of the panel.
    vec2 position = v_uv * u_sourceSize;
    vec2 cell = vec2(coord);
    if (any(lessThan(cell, u_picturePanel.xy)) || any(greaterThanEqual(cell, u_picturePanel.xy + u_picturePanel.zw))) discard;
    vec2 local = (position - u_picturePanel.xy) / u_picturePanel.zw;
    outColor = vec4(colourFromRaw(texture(u_picture, vec2(local.x, 1.0 - local.y))), 1.0);
    return;
  }

  if (u_boidsGlyph) {
    vec3 bg = vec3(5.0, 8.0, 18.0) / 255.0;
    float halo = min(u_boidsGlyphRadius, 10.0);
    float core = u_boidsGlyphRadius * 0.2;
    int radius = int(ceil(halo + 1.0));
    vec2 fragPos = v_uv * u_sourceSize - vec2(0.5);
    vec3 colourWeighted = vec3(0.0);
    float weightSum = 0.0;
    float coverage = 0.0;
    for (int y = -10; y <= 10; y += 1) {
      for (int x = -10; x <= 10; x += 1) {
        if (abs(x) > radius || abs(y) > radius) continue;
        ivec2 sampleCoord = clamp(coord + ivec2(x, y), ivec2(0), size - ivec2(1));
        vec4 raw = readChannels(sampleCoord);
        if (raw.r <= 0.02) continue;

        vec2 local = fragPos - vec2(sampleCoord);
        float falloff = 1.0 - smoothstep(core, halo, length(local));
        if (falloff <= 0.0) continue;
        colourWeighted += boidPaletteColour(raw.ba) * falloff;
        weightSum += falloff;
        coverage = max(coverage, falloff);
      }
    }

    vec3 dotColour = weightSum > 0.0 ? colourWeighted / weightSum : bg;
    float glyphMix = min(coverage * 0.92, 1.0);
    if (u_trailMode) {
      // Trail accumulation: emit only the glyph with coverage alpha so the
      // faded previous frame shows through everywhere else.
      outColor = vec4(dotColour, glyphMix);
    } else {
      outColor = vec4(mix(bg, dotColour, glyphMix), 1.0);
    }
    return;
  }

  if (u_particleGlyph) {
    // Black, not the boids navy: the native viewer floats these grains in
    // plain space, and any background tint mutes the species colours.
    vec3 bg = vec3(0.0);
    float glyphRadius = clamp(u_particleGlyphRadius, 0.5, 8.0);
    // Bound the search by the actual radius rather than sweeping a fixed window
    // and discarding: at the default radius of 2 that is 25 taps per fragment
    // instead of 289, and this shader runs over every pixel of the display.
    int radius = int(ceil(glyphRadius));
    vec2 fragPos = v_uv * u_sourceSize - vec2(0.5);
    vec3 lit = vec3(0.0);
    float specular = 0.0;
    float coverage = 0.0;
    float nearestZ = -1.0;

    for (int y = -radius; y <= radius; y += 1) {
      for (int x = -radius; x <= radius; x += 1) {
        ivec2 sampleCoord = clamp(coord + ivec2(x, y), ivec2(0), size - ivec2(1));
        vec4 raw = readChannels(sampleCoord);
        if (signalAt(raw) <= 0.02) continue;

        vec2 local = fragPos - vec2(sampleCoord);
        float d = length(local) / glyphRadius;
        if (d >= 1.0) continue;
        float alpha = 1.0 - smoothstep(PARTICLE_RIM, 1.0, d);
        if (alpha <= 0.0) continue;

        // Treat each particle as a sphere lit from the upper left: the height
        // of its surface above the screen plane is sqrt(1 - d^2), which gives
        // both the shading normal and a depth to resolve overlaps by.
        float z = sqrt(max(0.0, 1.0 - d * d));
        if (z > nearestZ) {
          nearestZ = z;
          vec3 normal = vec3(local / glyphRadius, z);
          float lambert = clamp(dot(normal, PARTICLE_LIGHT), 0.0, 1.0);
          lit = colourFromRaw(raw) * (PARTICLE_AMBIENT + (1.0 - PARTICLE_AMBIENT) * lambert);
          specular = pow(lambert, 26.0) * 0.5;
        }
        coverage = max(coverage, alpha);
      }
    }

    // Nearest surface wins the pixel rather than the contributions summing:
    // these are opaque bodies, so overlapping particles should occlude each
    // other. Summing also washes dense clusters out to white, and species hue
    // is the whole signal in this model.
    vec3 dotColour = lit + vec3(specular);
    if (u_trailMode) {
      outColor = vec4(dotColour, coverage);
    } else {
      outColor = vec4(mix(bg, dotColour, coverage), 1.0);
    }
    return;
  }

  if (u_streamerMode) {
    vec2 texel = 1.0 / u_sourceSize;
    float radius = clamp(u_streamerWidth, 0.75, 4.0);
    vec2 nearX = vec2(texel.x * radius, 0.0);
    vec2 nearY = vec2(0.0, texel.y * radius);
    vec2 diagonal = vec2(texel.x, texel.y) * radius * 0.72;
    float centre = streamerSignal(v_uv);
    float cardinalAverage = (
      streamerSignal(v_uv + nearX) +
      streamerSignal(v_uv - nearX) +
      streamerSignal(v_uv + nearY) +
      streamerSignal(v_uv - nearY)
    ) * 0.25;
    float diagonalAverage = (
      streamerSignal(v_uv + diagonal) +
      streamerSignal(v_uv - diagonal) +
      streamerSignal(v_uv + vec2(diagonal.x, -diagonal.y)) +
      streamerSignal(v_uv + vec2(-diagonal.x, diagonal.y))
    ) * 0.25;
    float innerSignal = centre * 0.46 + cardinalAverage * 0.34 + diagonalAverage * 0.2;
    vec2 farX = nearX * 2.1;
    vec2 farY = nearY * 2.1;
    float farAverage = (
      streamerSignal(v_uv + farX) +
      streamerSignal(v_uv - farX) +
      streamerSignal(v_uv + farY) +
      streamerSignal(v_uv - farY)
    ) * 0.25;

    float bodySignal = clamp01(innerSignal * 0.88 + farAverage * 0.12);
    float body = smoothstep(0.012, 0.3, bodySignal);
    float veil = smoothstep(0.004, 0.13, farAverage * 0.65 + bodySignal * 0.35);
    float hotCore = smoothstep(0.48, 0.88, bodySignal);
    float paletteValue = min(0.76, bodySignal * 0.9);
    vec3 silk = colourFromRaw(vec4(paletteValue, 0.0, 0.0, 0.0));
    vec3 violetVeil = vec3(48.0, 8.0, 92.0) / 255.0;
    vec3 ember = vec3(255.0, 178.0, 72.0) / 255.0;
    vec3 colour = violetVeil * veil * 0.65;
    colour = mix(colour, silk, body * 0.94);
    colour += ember * hotCore * 0.22;
    outColor = vec4(colour, 1.0);
    return;
  }

  vec4 raw = u_smoothSampling
    ? (u_preset == 13 ? sampleSandpileChannels(v_uv) : sampleChannels(v_uv))
    : readChannels(coord);
  float alpha = u_trailMode ? (signalAt(raw) > 0.02 ? 1.0 : 0.0) : 1.0;
  outColor = vec4(colourFromRaw(raw), alpha);
}
`;

const FRACTAL_COLOUR_GLSL = `
uniform sampler2D u_palette;
uniform float u_modelPhase;
uniform float u_palettePhase;
uniform bool u_paletteReverse;
uniform bool u_paletteCyclic;

vec3 fractalColour(float value) {
  if (value > 0.001) value = fract(value + u_modelPhase);
  if (u_paletteReverse) value = 1.0 - value;
  float shifted = value;
  if (u_palettePhase != 0.0) {
    if (u_paletteCyclic) shifted = fract(value + u_palettePhase);
    else if (value > 0.001 && value < 0.999) shifted = fract(value + u_palettePhase);
  }
  return texture(u_palette, vec2(clamp(shifted, 0.0, 1.0), 0.5)).rgb;
}
`;

const fractalEscapeGlsl = (recordCount: boolean) => `const int MAX_ITERATIONS = 4096;

bool mandelbrotMainBody(vec2 c) {
  float x = c.x - 0.25;
  float q = x * x + c.y * c.y;
  if (q * (q + x) <= 0.25 * c.y * c.y) return true;
  vec2 bulb = c - vec2(-1.0, 0.0);
  return dot(bulb, bulb) <= 0.0625;
}

vec2 complexCoordinate() {
  vec2 pixel = v_uv * u_resolution - vec2(0.5)${recordCount ? " + u_offset" : ""};
  vec2 centrePixel = (u_resolution - vec2(1.0)) * 0.5;
  if (u_kind == 0) {
    float scale = 3.0 / (min(u_resolution.x, u_resolution.y) * u_zoom);
    return u_center + (pixel - centrePixel) * scale;
  }
  if (u_kind == 1) {
    float viewHeight = 3.0 / u_zoom;
    float viewWidth = viewHeight * (u_resolution.x / u_resolution.y);
    vec2 divisor = max(u_resolution - vec2(1.0), vec2(1.0));
    return u_center - vec2(viewWidth, viewHeight) * 0.5 +
      pixel / divisor * vec2(viewWidth, viewHeight);
  }
  float viewWidth = 3.4 / u_zoom;
  float viewHeight = viewWidth * (u_resolution.y / u_resolution.x);
  vec2 divisor = max(u_resolution - vec2(1.0), vec2(1.0));
  return u_center + (pixel / divisor - vec2(0.5)) * vec2(viewWidth, viewHeight);
}

vec2 escapeValue(vec2 point${recordCount ? ", out int escapedAt" : ""}) {
  if (u_kind == 0 && mandelbrotMainBody(point)) return vec2(0.0);

  vec2 z = u_kind == 1 ? point : vec2(0.0);
  float magnitudeSquared = dot(z, z);
  ${recordCount ? "" : "int "}escapedAt = -1;
  for (int iteration = 0; iteration < MAX_ITERATIONS; iteration += 1) {
    if (iteration >= u_maxIterations) break;
    if (u_kind != 2 && magnitudeSquared > 4.0) {
      escapedAt = iteration;
      break;
    }

    vec2 source = u_kind == 2 ? abs(z) : z;
    vec2 constant = u_kind == 1 ? u_juliaC : point;
    z = vec2(
      source.x * source.x - source.y * source.y,
      2.0 * source.x * source.y
    ) + constant;
    magnitudeSquared = dot(z, z);
    if (u_kind == 2 && magnitudeSquared > 4.0) {
      escapedAt = iteration;
      break;
    }
  }

  if (escapedAt < 0) return vec2(0.0);
  float magnitude = sqrt(max(magnitudeSquared, 4.000001));
  float smoothValue = float(escapedAt) + 1.0 - log2(max(log2(magnitude), 0.000001));
  return vec2(clamp(smoothValue / float(max(u_maxIterations, 1)), 0.0, 1.0), 1.0);
}`;

const FRACTAL_FIELD_SHADER = `#version 300 es
precision highp float;
precision highp int;
uniform int u_kind;
uniform vec2 u_offset;
uniform vec4 u_covered;
uniform vec2 u_resolution;
uniform vec2 u_center;
uniform float u_zoom;
uniform vec2 u_juliaC;
uniform int u_maxIterations;
in vec2 v_uv;
layout(location=0) out vec4 field;
layout(location=1) out highp uvec2 sampledPoint;
${fractalEscapeGlsl(true)}
${PACK_ESCAPE_GLSL}
void main() {
  if (all(greaterThan(v_uv, u_covered.xy)) && all(lessThan(v_uv, u_covered.zw))) discard;
  vec2 p = complexCoordinate();
  int n;
  vec2 result = escapeValue(p, n);
  field = packEscape(result.x, result.y == 0.0 ? 0 : n);
  sampledPoint = floatBitsToUint(p);
}
`;

const FRACTAL_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;

uniform int u_kind;
uniform vec2 u_resolution;
uniform vec2 u_center;
uniform float u_zoom;
uniform int u_maxIterations;
uniform vec2 u_juliaC;
${FRACTAL_COLOUR_GLSL}
uniform bool u_escapeMaskOutput;
uniform bool u_writeField;
uniform vec4 u_covered;

in vec2 v_uv;
out vec4 outColor;

${fractalEscapeGlsl(false)}

void main() {
  if (u_writeField) {
    // Leave two fill texels around the overlap for filtering at the join.
    if (all(greaterThan(v_uv, u_covered.xy)) && all(lessThan(v_uv, u_covered.zw))) discard;
    float value = floor(escapeValue(complexCoordinate()).x * 65535.0 + 0.5);
    outColor = vec4(floor(value / 256.0), mod(value, 256.0), 0.0, 255.0) / 255.0;
    return;
  }
  vec2 escape = escapeValue(complexCoordinate());
  outColor = vec4(fractalColour(escape.x), u_escapeMaskOutput ? escape.y : 1.0);
}
`;

// Each relief texel covers a 2x2 footprint of the sampled field. Keep the
// mean exterior height and its coverage separate so the set is never a cliff.
const FRACTAL_HEIGHT_SHADER = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D u_field;
uniform highp sampler2DArray u_layers;
uniform int u_count;
uniform float u_iterations;
out vec4 result;

void main() {
  ivec2 origin = 2 * ivec2(gl_FragCoord.xy);
  ivec2 last = textureSize(u_field, 0) - 1;
  float height = 0.0, coverage = 0.0, odd = 0.0;
  for (int y = 0; y < 2; ++y) {
    for (int x = 0; x < 2; ++x) {
      ivec2 p = min(origin + ivec2(x,y), last);
      // Refined layers contain only the smooth value; the centred field
      // retains the escape iteration for this pixel.
      vec4 centre = texelFetch(u_field, p, 0);
      float parity = mod(round(centre.a * 255.0), 2.0);
      for (int i = 0; i < u_count; ++i) {
        vec2 rg = u_count == 1 ? centre.rg : texelFetch(u_layers, ivec3(p,i), 0).rg;
        float value = dot(rg, vec2(256,1)) / 257.0;
        if (value > 0.0) {
          height += log(1.0 + value * u_iterations);
          odd += parity;
          coverage += 1.0;
        }
      }
    }
  }
  float encoded = round(65535.0 * height / (max(coverage, 1.0) * log(1.0 + u_iterations)));
  result = vec4(floor(encoded / 256.0) / 255.0, mod(encoded, 256.0) / 255.0,
                coverage / (4.0 * float(u_count)), odd / max(coverage, 1.0));
}
`;

// Differentiate a coverage-normalised Gaussian. Subtracting the weighted
// mean cancels the derivative of the mask, including at a fully black edge.
const FRACTAL_SLOPE_SHADER = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D u_height;
uniform float u_iterations;
out vec4 result;

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), last = textureSize(u_height, 0) - 1;
  const float variance = 1.65;
  float weight = 0.0, height = 0.0;
  vec2 offset = vec2(0.0), moment = vec2(0.0), oddOffset = vec2(0.0);
  float odd = 0.0, oddSquared = 0.0, oddHeight = 0.0;
  for (int y = -4; y <= 4; ++y) {
    for (int x = -4; x <= 4; ++x) {
      vec2 d = vec2(x,y);
      vec4 sampleHeight = texelFetch(u_height, clamp(p + ivec2(x,y), ivec2(0), last), 0);
      float w = exp(-dot(d,d) / (2.0 * variance)) * sampleHeight.b;
      float h = dot(sampleHeight.rg, vec2(256,1)) / 257.0;
      weight += w;
      height += w * h;
      offset += w * d;
      moment += w * h * d;
      float phase = sampleHeight.a;
      odd += w * phase;
      oddSquared += w * phase * phase;
      oddHeight += w * phase * h;
      oddOffset += w * phase * d;
    }
  }
  weight = max(weight, 0.001);
  float meanHeight = height / weight, meanOdd = odd / weight;
  vec2 gradient = (moment - offset * meanHeight) / (weight * variance);
  vec2 phaseGradient = (oddOffset - offset * meanOdd) / (weight * variance);
  // At bailout radius two even the smooth count has a small discontinuity
  // when the escape iteration changes. Fit its local odd/even offset after
  // removing the linear trend, so a shallow plain keeps its actual slope.
  float phaseVariance = oddSquared / weight - meanOdd * meanOdd - variance * dot(phaseGradient, phaseGradient);
  float phaseHeight = oddHeight / weight - meanOdd * meanHeight - variance * dot(phaseGradient, gradient);
  float logLimit = log(1.0 + u_iterations);
  float maxJump = 1.0 / (logLimit * exp(meanHeight * logLimit));
  float jump = clamp(phaseHeight / max(phaseVariance, 0.001), -maxJump, maxJump);
  vec2 slope = (gradient - jump * phaseGradient) * (0.5 * logLimit);
  vec2 encoded = round(32768.0 + 32767.0 * clamp(slope, -1.0, 1.0));
  result = vec4(floor(encoded.x / 256.0), mod(encoded.x, 256.0),
                floor(encoded.y / 256.0), mod(encoded.y, 256.0)) / 255.0;
}
`;

const FRACTAL_PRESENT_SHADER = `#version 300 es
precision highp float;
precision highp int;

${FRACTAL_COLOUR_GLSL}
uniform highp sampler2D u_field;
uniform highp sampler2D u_fill;
uniform highp sampler2DArray u_layers;
uniform int u_sampleCount;
uniform vec4 u_transform;
uniform float u_iterationRatio;
uniform bool u_hasFill;
uniform bool u_nativeGrid;
uniform bool u_lit;
uniform vec3 u_light;
uniform vec3 u_material; // relief, gloss, texture
uniform highp sampler2D u_slope;
uniform highp sampler2D u_fillSlope;
uniform vec4 u_grainDomain; // plane span and centre, in grain cells
in vec2 v_uv;
out vec4 outColor;

vec3 escapeColour(vec2 rg, float iterationRatio) {
  float value = dot(rg, vec2(256.0, 1.0)) / 257.0 * iterationRatio;
  return fractalColour(value > 1.0 ? 0.0 : value);
}

float grain;

float grainHash(vec2 cell) {
  uvec2 p = uvec2(mod(cell, 1024.0));
  uint h = (p.x * 1597334677u) ^ (p.y * 3812015801u);
  h = (h ^ (h >> 16u)) * 2246822519u;
  return float(h ^ (h >> 13u)) / 4294967296.0;
}

float surfaceGrain() {
  vec2 p = (v_uv - 0.5) * u_grainDomain.xy + u_grainDomain.zw;
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float noise = mix(mix(grainHash(cell), grainHash(cell + vec2(1,0)), f.x),
                    mix(grainHash(cell + vec2(0,1)), grainHash(cell + 1.0), f.x), f.y);
  // A zoom out may temporarily minify the old grain until a new field settles.
  vec2 footprint = fwidth(p);
  return mix(noise, 0.5, smoothstep(0.25, 0.5, max(footprint.x, footprint.y)));
}

vec3 litColour(highp sampler2D field, highp sampler2D slopes, ivec2 pixel, float ratio, int count) {
  float coverage = 0.0;
  vec3 albedo = vec3(0.0);
  for (int i = 0; i < count; ++i) {
    vec2 rg = count == 1 ? texelFetch(field, pixel, 0).rg : texelFetch(u_layers, ivec3(pixel, i), 0).rg;
    float value = dot(rg, vec2(256.0, 1.0)) * (ratio / 257.0);
    if (value > 0.0 && value <= 1.0) {
      albedo += fractalColour(value);
      coverage += 1.0;
    }
  }
  vec3 inside = fractalColour(0.0);
  if (coverage == 0.0) return inside;
  albedo /= coverage;
  vec2 uv = (vec2(pixel) + 0.5) / (2.0 * vec2(textureSize(slopes, 0)));
  vec4 packedSlope = texture(slopes, uv);
  vec2 encoded = vec2(dot(packedSlope.rg, vec2(256,1)), dot(packedSlope.ba, vec2(256,1)));
  vec2 slope = (encoded * 255.0 - 32768.0) / 32767.0;
  vec3 normal = normalize(vec3(-10.0 * u_material.x * slope, 1.0));
  float diffuse = max(0.0, dot(normal, u_light));
  vec3 halfway = normalize(u_light + vec3(0,0,1));
  float specular = pow(max(0.0, dot(normal, halfway)), 24.0) * u_material.y;
  // The ice and inferno ramps start near black. Tint the diffuse light with
  // the local palette hue while retaining a white contribution on dark stops.
  float value = max(albedo.r, max(albedo.g, albedo.b));
  vec3 tint = (albedo + 0.012) / (value + 0.012);
  vec3 body = albedo * (0.72 + 0.42 * diffuse)
            + (0.07 + 0.18 * tint + 0.32 * sqrt(albedo)) * diffuse;
  body *= 1.0 - 0.30 * u_material.z * grain;
  float peak = max(body.r, max(body.g, body.b));
  body /= 1.0 + max(0.0, peak - 0.88);
  vec3 enamel = body + (1.0 - body) * 0.74 * specular;
  return mix(inside, enamel, coverage / float(count));
}

vec3 sampleColour(highp sampler2D field, highp sampler2D slopes, ivec2 pixel, float ratio, int count) {
  pixel = clamp(pixel, ivec2(0), textureSize(field, 0) - 1);
  if (u_lit) return litColour(field, slopes, pixel, ratio, count);
  if (count == 1) return escapeColour(texelFetch(field, pixel, 0).rg, ratio);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < count; ++i) {
    sum += escapeColour(texelFetch(u_layers, ivec3(pixel, i), 0).rg, ratio);
  }
  return sum / float(count);
}

// Interpolate colours, so magnifying an exterior/interior boundary cannot
// introduce palette colours that were never present in the source frame.
vec3 filteredColour(highp sampler2D field, highp sampler2D slopes, vec2 uv, float ratio, int count) {
  vec2 pixel = uv * vec2(textureSize(field, 0)) - 0.5;
  ivec2 p = ivec2(floor(pixel));
  vec2 f = fract(pixel);
  return mix(mix(sampleColour(field, slopes, p, ratio, count), sampleColour(field, slopes, p + ivec2(1,0), ratio, count), f.x),
             mix(sampleColour(field, slopes, p + ivec2(0,1), ratio, count), sampleColour(field, slopes, p + 1, ratio, count), f.x), f.y);
}

void main() {
  if (u_lit) grain = surfaceGrain();
  vec2 uv = (v_uv - 0.5) * u_transform.xy + 0.5 + u_transform.zw;
  if (u_nativeGrid) {
    outColor = vec4(sampleColour(u_field, u_slope, ivec2(v_uv * vec2(textureSize(u_field, 0))), 1.0, u_sampleCount), 1.0);
    return;
  }
  if (!u_hasFill) {
    outColor = vec4(filteredColour(u_field, u_slope, uv, u_iterationRatio, u_sampleCount), 1.0);
    return;
  }
  vec2 edge = min(uv, 1.0 - uv) / fwidth(uv);
  float weight = smoothstep(0.0, 2.0, min(edge.x, edge.y));
  vec3 colour = vec3(0.0);
  if (weight < 1.0) colour = filteredColour(u_fill, u_fillSlope, v_uv, 1.0, 1);
  if (weight > 0.0) colour = mix(colour, filteredColour(u_field, u_slope, uv, u_iterationRatio, u_sampleCount), weight);
  outColor = vec4(colour, 1.0);
}
`;

const KURAMOTO_UPDATE_SHADER = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D u_phase;
uniform sampler2D u_frequency;
uniform ivec2 u_size;
uniform float u_coupling;
uniform float u_timestep;
uniform float u_noise;
uniform float u_iteration;
uniform bool u_globalCoupling;
uniform sampler2D u_order;
uniform float u_oscillatorCount;
uniform vec2 u_impulseCenter;
uniform float u_impulseRadius;
uniform float u_impulseStrength;

layout(location = 0) out float outPhase;

const float TAU = 6.283185307179586;

ivec2 wrapped(ivec2 coord) {
  return ivec2(
    (coord.x + u_size.x) % u_size.x,
    (coord.y + u_size.y) % u_size.y
  );
}

float phaseAt(ivec2 coord) {
  return texelFetch(u_phase, wrapped(coord), 0).r;
}

float randomAt(ivec2 coord) {
  vec3 value = fract(
    vec3(float(coord.x), float(coord.y), u_iteration) *
    vec3(0.1031, 0.1030, 0.0973)
  );
  value += dot(value, value.yxz + 33.33);
  return fract((value.x + value.y) * value.z);
}

void main() {
  ivec2 coord = ivec2(gl_FragCoord.xy);
  float phase = phaseAt(coord);
  float coupling;
  if (u_globalCoupling) {
    vec2 meanVector = texelFetch(u_order, ivec2(0), 0).rg /
      max(u_oscillatorCount, 1.0);
    float order = length(meanVector);
    float meanPhase = atan(meanVector.y, meanVector.x);
    coupling = u_coupling * order * sin(meanPhase - TAU * phase);
  } else {
    coupling = (u_coupling * 0.25) * (
      sin(TAU * (phaseAt(coord + ivec2(-1, 0)) - phase)) +
      sin(TAU * (phaseAt(coord + ivec2(1, 0)) - phase)) +
      sin(TAU * (phaseAt(coord + ivec2(0, -1)) - phase)) +
      sin(TAU * (phaseAt(coord + ivec2(0, 1)) - phase))
    );
  }
  float frequency = texelFetch(u_frequency, coord, 0).r;
  float jitter = u_noise * (randomAt(coord) * 2.0 - 1.0);
  float nextPhase = fract(
    phase + u_timestep * (frequency + coupling + jitter) / TAU + 1.0
  );

  if (u_impulseStrength > 0.0) {
    float distanceToBrush = distance(vec2(coord) + 0.5, u_impulseCenter);
    if (distanceToBrush <= u_impulseRadius) {
      nextPhase = fract(nextPhase * (1.0 - u_impulseStrength));
    }
  }
  outPhase = nextPhase;
}
`;

const KURAMOTO_REDUCTION_SHADER = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D u_source;
uniform ivec2 u_sourceSize;
uniform bool u_phaseInput;

layout(location = 0) out vec2 outOrder;

const float TAU = 6.283185307179586;

void main() {
  ivec2 origin = ivec2(gl_FragCoord.xy) * 2;
  vec2 sum = vec2(0.0);
  for (int y = 0; y < 2; y += 1) {
    for (int x = 0; x < 2; x += 1) {
      ivec2 coord = origin + ivec2(x, y);
      if (coord.x >= u_sourceSize.x || coord.y >= u_sourceSize.y) continue;
      vec2 value = texelFetch(u_source, coord, 0).rg;
      if (u_phaseInput) {
        float angle = value.r * TAU;
        value = vec2(cos(angle), sin(angle));
      }
      sum += value;
    }
  }
  outOrder = sum;
}
`;

// Fade previous accumulation toward the background (u_mix < 1) or copy a
// texture verbatim (u_mix == 1). Shared by the trail fade and present passes.
const POST_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform sampler2D u_tex;
uniform float u_mix;
uniform vec3 u_bg;

in vec2 v_uv;
out vec4 outColor;

void main() {
  vec3 colour = texture(u_tex, v_uv).rgb;
  outColor = vec4(mix(u_bg, colour, u_mix), 1.0);
}
`;

// Bloom pass 1: keep only pixels brighter than the threshold (soft knee).
const BLOOM_EXTRACT_SHADER = `#version 300 es
precision highp float;

uniform sampler2D u_tex;
uniform float u_threshold;

in vec2 v_uv;
out vec4 outColor;

void main() {
  vec3 colour = texture(u_tex, v_uv).rgb;
  float luma = dot(colour, vec3(0.299, 0.587, 0.114));
  float weight = smoothstep(u_threshold, u_threshold + 0.25, luma);
  outColor = vec4(colour * weight, 1.0);
}
`;

// Bloom pass 2: separable 9-tap gaussian, run horizontally then vertically.
const BLOOM_BLUR_SHADER = `#version 300 es
precision highp float;

uniform sampler2D u_tex;
uniform vec2 u_direction;

in vec2 v_uv;
out vec4 outColor;

void main() {
  float weights[5] = float[](0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);
  vec3 sum = texture(u_tex, v_uv).rgb * weights[0];
  for (int i = 1; i < 5; i += 1) {
    vec2 offset = u_direction * float(i);
    sum += texture(u_tex, v_uv + offset).rgb * weights[i];
    sum += texture(u_tex, v_uv - offset).rgb * weights[i];
  }
  outColor = vec4(sum, 1.0);
}
`;

// Bloom pass 3: additive composite of the scene and the blurred bright pass.
const BLOOM_COMPOSITE_SHADER = `#version 300 es
precision highp float;

uniform sampler2D u_scene;
uniform sampler2D u_bloom;
uniform float u_intensity;

in vec2 v_uv;
out vec4 outColor;

void main() {
  vec3 scene = texture(u_scene, v_uv).rgb;
  vec3 bloom = texture(u_bloom, v_uv).rgb;
  outColor = vec4(scene + bloom * u_intensity, 1.0);
}
`;

interface TextureFormat {
  internalFormat: number;
  format: number;
  channels: 1 | 2 | 4;
  packed: boolean;
}

interface UniformLocations {
  sourceSize: WebGLUniformLocation;
  channelCount: WebGLUniformLocation;
  ranges: WebGLUniformLocation;
  preset: WebGLUniformLocation;
  invert: WebGLUniformLocation;
  gamma: WebGLUniformLocation;
  contrast: WebGLUniformLocation;
  paletteCycleReverse: WebGLUniformLocation;
  paletteCyclic: WebGLUniformLocation;
  steps: WebGLUniformLocation;
  heightMapping: WebGLUniformLocation;
  avalancheGlow: WebGLUniformLocation;
  smoothSampling: WebGLUniformLocation;
  circularPhase: WebGLUniformLocation;
  palettePhase: WebGLUniformLocation;
  boidsGlyph: WebGLUniformLocation;
  boidsGlyphRadius: WebGLUniformLocation;
  boidsMeanDir: WebGLUniformLocation;
  particleGlyph: WebGLUniformLocation;
  particleGlyphRadius: WebGLUniformLocation;
  trailMode: WebGLUniformLocation;
  streamerMode: WebGLUniformLocation;
  streamerWidth: WebGLUniformLocation;
}

interface PictureOverlayUniforms {
  overlay: WebGLUniformLocation;
  picture: WebGLUniformLocation;
  panel: WebGLUniformLocation;
}

interface PostUniformLocations {
  tex: WebGLUniformLocation;
  mix: WebGLUniformLocation;
  bg: WebGLUniformLocation;
}

interface FractalField {
  slopes?: FractalField;
  slopeSamples?: number;
  points?: WebGLTexture;
  texture: WebGLTexture;
  fbo: WebGLFramebuffer;
  width: number;
  height: number;
}

interface FractalProjection {
  exactX?: bigint;
  exactY?: bigint;
  centerX: number;
  centerY: number;
  spanX: number;
  spanY: number;
  iterations: number;
}

interface FractalUniformLocations {
  writeField: WebGLUniformLocation;
  covered: WebGLUniformLocation;
  kind: WebGLUniformLocation;
  resolution: WebGLUniformLocation;
  center: WebGLUniformLocation;
  zoom: WebGLUniformLocation;
  maxIterations: WebGLUniformLocation;
  juliaC: WebGLUniformLocation;
  modelPhase: WebGLUniformLocation;
  palettePhase: WebGLUniformLocation;
  paletteReverse: WebGLUniformLocation;
  paletteCyclic: WebGLUniformLocation;
  escapeMaskOutput: WebGLUniformLocation;
}

interface GpuFieldEngine {
  readonly ready: boolean;
  readonly failed: boolean;
  initialise(width: number, height: number, params: SimParams): boolean;
  advance(steps: number, params: SimParams): boolean;
  applyImpulse(x: number, y: number, radius: number, strength: number): boolean;
  bindForPresentation(): boolean;
  releaseState(): void;
  destroy(): void;
}

class GpuKuramotoSimulation implements GpuFieldEngine {
  readonly failed = false;
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly reductionProgram: WebGLProgram;
  private readonly reductionVao: WebGLVertexArrayObject;
  private readonly phaseSampler: WebGLUniformLocation;
  private readonly frequencySampler: WebGLUniformLocation;
  private readonly sizeUniform: WebGLUniformLocation;
  private readonly couplingUniform: WebGLUniformLocation;
  private readonly timestepUniform: WebGLUniformLocation;
  private readonly noiseUniform: WebGLUniformLocation;
  private readonly iterationUniform: WebGLUniformLocation;
  private readonly globalCouplingUniform: WebGLUniformLocation;
  private readonly orderSampler: WebGLUniformLocation;
  private readonly oscillatorCountUniform: WebGLUniformLocation;
  private readonly impulseCenterUniform: WebGLUniformLocation;
  private readonly impulseRadiusUniform: WebGLUniformLocation;
  private readonly impulseStrengthUniform: WebGLUniformLocation;
  private readonly reductionSourceSampler: WebGLUniformLocation;
  private readonly reductionSourceSizeUniform: WebGLUniformLocation;
  private readonly reductionPhaseInputUniform: WebGLUniformLocation;
  private phaseTextures: [WebGLTexture, WebGLTexture] | null = null;
  private phaseFbos: [WebGLFramebuffer, WebGLFramebuffer] | null = null;
  private frequencyTexture: WebGLTexture | null = null;
  private reductionTargets: Array<{
    texture: WebGLTexture;
    fbo: WebGLFramebuffer;
    width: number;
    height: number;
  }> = [];
  private width = 0;
  private height = 0;
  private activeIndex = 0;
  private iteration = 0;

  constructor(
    gl: WebGL2RenderingContext,
    quadBuffer: WebGLBuffer,
  ) {
    this.gl = gl;
    this.program = createProgram(gl, VERTEX_SHADER, KURAMOTO_UPDATE_SHADER);
    this.vao = createQuadVao(gl, this.program, quadBuffer);
    this.reductionProgram = createProgram(gl, VERTEX_SHADER, KURAMOTO_REDUCTION_SHADER);
    this.reductionVao = createQuadVao(gl, this.reductionProgram, quadBuffer);
    const uniform = (name: string): WebGLUniformLocation =>
      mustCreate(gl.getUniformLocation(this.program, name), `${name} uniform`);
    this.phaseSampler = uniform("u_phase");
    this.frequencySampler = uniform("u_frequency");
    this.sizeUniform = uniform("u_size");
    this.couplingUniform = uniform("u_coupling");
    this.timestepUniform = uniform("u_timestep");
    this.noiseUniform = uniform("u_noise");
    this.iterationUniform = uniform("u_iteration");
    this.globalCouplingUniform = uniform("u_globalCoupling");
    this.orderSampler = uniform("u_order");
    this.oscillatorCountUniform = uniform("u_oscillatorCount");
    this.impulseCenterUniform = uniform("u_impulseCenter");
    this.impulseRadiusUniform = uniform("u_impulseRadius");
    this.impulseStrengthUniform = uniform("u_impulseStrength");
    gl.useProgram(this.program);
    gl.uniform1i(this.phaseSampler, 4);
    gl.uniform1i(this.frequencySampler, 5);
    gl.uniform1i(this.orderSampler, 6);

    const reductionUniform = (name: string): WebGLUniformLocation =>
      mustCreate(
        gl.getUniformLocation(this.reductionProgram, name),
        `${name} reduction uniform`,
      );
    this.reductionSourceSampler = reductionUniform("u_source");
    this.reductionSourceSizeUniform = reductionUniform("u_sourceSize");
    this.reductionPhaseInputUniform = reductionUniform("u_phaseInput");
    gl.useProgram(this.reductionProgram);
    gl.uniform1i(this.reductionSourceSampler, 6);
  }

  get ready(): boolean {
    return this.phaseTextures !== null && this.phaseFbos !== null;
  }

  initialise(
    width: number,
    height: number,
    params: Record<string, number | boolean | string>,
  ): boolean {
    this.releaseState();
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    const pattern: KuramotoPattern =
      params.initialPattern === "waves" || params.initialPattern === "random"
        ? params.initialPattern
        : "vortices";
    const initial = createKuramotoInitialFields(this.width, this.height, {
      frequencySpread: Math.max(
        0,
        Math.min(2, numericParam(params, "frequencySpread", 0.45)),
      ),
      initialPattern: pattern,
      seed: numericParam(params, "seed", 1),
    });
    for (let index = 0; index < initial.phases.length; index += 1) {
      initial.phases[index] /= KURAMOTO_TAU;
    }

    const phaseA = this.createFloatTexture(initial.phases);
    const phaseB = this.createFloatTexture(null);
    const fboA = this.createFramebuffer(phaseA);
    const fboB = this.createFramebuffer(phaseB);
    this.frequencyTexture = this.createFloatTexture(initial.frequencies);
    this.phaseTextures = [phaseA, phaseB];
    this.phaseFbos = [fboA, fboB];
    this.createReductionTargets();
    this.activeIndex = 0;
    this.iteration = 0;
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
    return true;
  }

  advance(
    steps: number,
    params: Record<string, number | boolean | string>,
  ): boolean {
    if (!this.ready || !this.frequencyTexture) return false;
    const count = Math.max(0, Math.floor(steps));
    const globalCoupling = params.couplingMode === "global";
    for (let index = 0; index < count; index += 1) {
      const orderTexture = globalCoupling ? this.reduceGlobalOrder() : null;
      this.runPass(
        Math.max(0, Math.min(6, numericParam(params, "coupling", 1.8))),
        Math.max(0.005, Math.min(0.15, numericParam(params, "timestep", 0.045))),
        Math.max(0, Math.min(0.4, numericParam(params, "noise", 0.015))),
        orderTexture,
        null,
      );
      this.iteration += 1;
    }
    return true;
  }

  applyImpulse(
    x: number,
    y: number,
    radius: number,
    strength: number,
  ): boolean {
    if (!this.ready || !this.frequencyTexture) return false;
    this.runPass(
      0,
      0,
      0,
      null,
      {
        x,
        y,
        radius: Math.max(0, radius),
        strength: Math.max(0, Math.min(1, strength)),
      },
    );
    return true;
  }

  bindForPresentation(): boolean {
    if (!this.phaseTextures) return false;
    this.gl.activeTexture(this.gl.TEXTURE0);
    this.gl.bindTexture(
      this.gl.TEXTURE_2D,
      this.phaseTextures[this.activeIndex],
    );
    return true;
  }

  releaseState(): void {
    const gl = this.gl;
    if (this.phaseTextures) {
      gl.deleteTexture(this.phaseTextures[0]);
      gl.deleteTexture(this.phaseTextures[1]);
      this.phaseTextures = null;
    }
    if (this.phaseFbos) {
      gl.deleteFramebuffer(this.phaseFbos[0]);
      gl.deleteFramebuffer(this.phaseFbos[1]);
      this.phaseFbos = null;
    }
    if (this.frequencyTexture) {
      gl.deleteTexture(this.frequencyTexture);
      this.frequencyTexture = null;
    }
    for (const target of this.reductionTargets) {
      gl.deleteFramebuffer(target.fbo);
      gl.deleteTexture(target.texture);
    }
    this.reductionTargets = [];
    this.width = 0;
    this.height = 0;
  }

  destroy(): void {
    this.releaseState();
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteVertexArray(this.reductionVao);
    this.gl.deleteProgram(this.program);
    this.gl.deleteProgram(this.reductionProgram);
  }

  private runPass(
    coupling: number,
    timestep: number,
    noise: number,
    orderTexture: WebGLTexture | null,
    impulse: { x: number; y: number; radius: number; strength: number } | null,
  ): void {
    const textures = this.phaseTextures;
    const fbos = this.phaseFbos;
    const frequency = this.frequencyTexture;
    if (!textures || !fbos || !frequency) return;
    const target = 1 - this.activeIndex;
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbos[target]);
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, textures[this.activeIndex]);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, frequency);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, orderTexture);
    gl.uniform2i(this.sizeUniform, this.width, this.height);
    gl.uniform1f(this.couplingUniform, coupling);
    gl.uniform1f(this.timestepUniform, timestep);
    gl.uniform1f(this.noiseUniform, noise);
    gl.uniform1f(this.iterationUniform, this.iteration);
    gl.uniform1i(this.globalCouplingUniform, orderTexture ? 1 : 0);
    gl.uniform1f(this.oscillatorCountUniform, this.width * this.height);
    gl.uniform2f(
      this.impulseCenterUniform,
      impulse?.x ?? 0,
      impulse?.y ?? 0,
    );
    gl.uniform1f(this.impulseRadiusUniform, impulse?.radius ?? 0);
    gl.uniform1f(this.impulseStrengthUniform, impulse?.strength ?? 0);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.activeIndex = target;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private createReductionTargets(): void {
    let width = Math.max(1, Math.ceil(this.width / 2));
    let height = Math.max(1, Math.ceil(this.height / 2));
    while (true) {
      const texture = this.createOrderTexture(width, height);
      const fbo = this.createFramebuffer(texture);
      this.reductionTargets.push({ texture, fbo, width, height });
      if (width === 1 && height === 1) break;
      width = Math.max(1, Math.ceil(width / 2));
      height = Math.max(1, Math.ceil(height / 2));
    }
  }

  private reduceGlobalOrder(): WebGLTexture | null {
    if (!this.phaseTextures || this.reductionTargets.length === 0) return null;
    const gl = this.gl;
    let source = this.phaseTextures[this.activeIndex];
    let sourceWidth = this.width;
    let sourceHeight = this.height;
    let phaseInput = true;
    gl.useProgram(this.reductionProgram);
    gl.bindVertexArray(this.reductionVao);
    for (const target of this.reductionTargets) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
      gl.viewport(0, 0, target.width, target.height);
      gl.activeTexture(gl.TEXTURE6);
      gl.bindTexture(gl.TEXTURE_2D, source);
      gl.uniform2i(this.reductionSourceSizeUniform, sourceWidth, sourceHeight);
      gl.uniform1i(this.reductionPhaseInputUniform, phaseInput ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      source = target.texture;
      sourceWidth = target.width;
      sourceHeight = target.height;
      phaseInput = false;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return source;
  }

  private createFloatTexture(data: Float32Array | null): WebGLTexture {
    const gl = this.gl;
    const texture = mustCreate(gl.createTexture(), "Kuramoto float texture");
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.R32F,
      this.width,
      this.height,
      0,
      gl.RED,
      gl.FLOAT,
      data,
    );
    return texture;
  }

  private createOrderTexture(width: number, height: number): WebGLTexture {
    const gl = this.gl;
    const texture = mustCreate(gl.createTexture(), "Kuramoto order texture");
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RG32F,
      width,
      height,
      0,
      gl.RG,
      gl.FLOAT,
      null,
    );
    return texture;
  }

  private createFramebuffer(texture: WebGLTexture): WebGLFramebuffer {
    const gl = this.gl;
    const fbo = mustCreate(gl.createFramebuffer(), "Kuramoto framebuffer");
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      texture,
      0,
    );
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      gl.deleteFramebuffer(fbo);
      throw new Error("WebGL2 Kuramoto framebuffer is incomplete.");
    }
    return fbo;
  }
}

interface RegisteredFieldEngine {
  engine: GpuFieldEngine | null;
  matchesState(kernel: SimKernel): boolean;
  claims(mode: RenderMode, kernel: SimKernel): boolean;
  attachDiagnostics(): void;
  release(): void;
}

function fieldEngine<T extends GpuFieldEngine>(definition: {
  create(gl: WebGL2RenderingContext, quadBuffer: WebGLBuffer): T | null;
  mode: RenderMode;
  matchesState(kernel: SimKernel): boolean;
  canStep?(kernel: SimKernel): boolean;
  attach?(canvas: HTMLCanvasElement, engine: T): void;
  detach?(canvas: HTMLCanvasElement): void;
}) {
  return (gl: WebGL2RenderingContext, quadBuffer: WebGLBuffer, floatTargets: boolean): RegisteredFieldEngine => {
    const engine = floatTargets ? definition.create(gl, quadBuffer) : null;
    const canvas = gl.canvas as HTMLCanvasElement;
    return {
      engine,
      matchesState: definition.matchesState,
      claims: (mode, kernel) =>
        engine !== null && !engine.failed && mode === definition.mode &&
        definition.matchesState(kernel) && (definition.canStep?.(kernel) ?? true),
      attachDiagnostics() {
        if (engine) definition.attach?.(canvas, engine);
      },
      release() {
        engine?.releaseState();
        definition.detach?.(canvas);
      },
    };
  };
}

const GPU_FIELD_ENGINES = [
  fieldEngine({
    create: (gl, quadBuffer) => new GpuKuramotoSimulation(gl, quadBuffer),
    mode: "field",
    matchesState: isKuramotoState,
  }),
  fieldEngine({
    create: (gl, quadBuffer) => createGpuGrayScott(gl, quadBuffer),
    mode: "field",
    matchesState: isGrayScottState,
    attach(canvas: GrayScottDiagnosticCanvas, engine) {
      canvas.grayScottReadState = (x, y, width, height) => engine.readState(x, y, width, height);
      canvas.grayScottPassCount = () => engine.passCount;
    },
    detach(canvas: GrayScottDiagnosticCanvas) {
      delete canvas.grayScottReadState;
      delete canvas.grayScottPassCount;
    },
  }),
  fieldEngine({
    create: (gl, quadBuffer) => createGpuSandpile(gl, quadBuffer),
    mode: "grid",
    matchesState: isSandpileState,
    canStep: hasSandpileSteppingParams,
    attach(canvas: SandpileDiagnosticCanvas, engine) {
      canvas.sandpileReadGrains = () => engine.readGrains();
      canvas.sandpileReadState = () => engine.readState();
      canvas.sandpileRoundCount = () => engine.roundCount;
    },
    detach(canvas: SandpileDiagnosticCanvas) {
      delete canvas.sandpileReadGrains;
      delete canvas.sandpileReadState;
      delete canvas.sandpileRoundCount;
    },
  }),
  fieldEngine({
    create: (gl, quadBuffer) => createGpuNca(gl, quadBuffer),
    mode: "grid",
    matchesState: isNcaState,
    attach(canvas: NcaDiagnosticCanvas, engine) {
      canvas.ncaReadState = () => engine.readState();
      canvas.ncaUpdateCount = () => engine.updateCount;
    },
    detach(canvas: NcaDiagnosticCanvas) {
      delete canvas.ncaReadState;
      delete canvas.ncaUpdateCount;
    },
  }),
];

/**
 * Backing store for the orbit3d ground plane: the Mandelbrot set rendered once
 * per palette via the shared fractal program, spanning the sampled c-domain.
 */
const ORBIT3D_GROUND_TEXTURE_WIDTH = 1024;
const ORBIT3D_GROUND_ITERATIONS = 160;

/**
 * Inside-out's ground field: each column's centre height, RMS spread and
 * classification at every ground texel, sampled once through the same orbit
 * sampler as the cloud. The CPU fallback (no GPU sampler) runs synchronously,
 * so it takes a coarser grid to keep that one-off build short.
 */
const ORBIT3D_ATTRACTION_FIELD_WIDTH = ORBIT3D_GROUND_TEXTURE_WIDTH;
const ORBIT3D_ATTRACTION_FIELD_CPU_WIDTH = 256;
/** Texel layout of Orbit3DAttractionField.data and its RGBA32F texture. */
export const ATTRACTION_FIELD_CHANNELS = 4;

export interface Orbit3DAttractionField {
  width: number;
  height: number;
  /** (re, im) at the field's centre. */
  centre: readonly [number, number];
  /** (re, im) extent the field covers edge to edge; texel (x, y) is centred at
   * centre + ((x + 0.5) / width - 0.5) * span, row 0 at imMin. */
  span: readonly [number, number];
  /**
   * Interleaved (centre, spread, classification, period) per texel, row-major
   * from imMin: the column's mean height, its RMS deviation about that mean,
   * the orbitColour.ts classification and the detected period (0 if none).
   */
  data: Float32Array;
  source: "gpu" | "cpu";
  /** Sampling inputs the field was built from. */
  warmupIterations: number;
  sampleCount: number;
  buildMs: number;
}

/** Canvas expando the renderer keeps current for diagnostics and tests. */
export interface Orbit3DDiagnosticCanvas extends HTMLCanvasElement {
  orbit3dAttractionField?: Orbit3DAttractionField | null;
  /**
   * Read back the packed cloud's uploaded sample-index attribute for the
   * first `count` slots of every row, straight from the GPU buffer
   * (Orbit3DPointCloud.readSampleIndices). Empty for a stacked cloud.
   */
  orbit3dReadSampleIndices?: (count: number) => Float32Array;
  /**
   * Read back the jobs a tail-refinement level sampled in the last live
   * build: how many, and for the first `count` each job's centre and its
   * parent's centre and size, from the arrays the builder sampled
   * (Orbit3DPointCloud.readRefineJobs). Empty for a prebaked cloud.
   */
  orbit3dReadRefineJobs?: (level: 1 | 2, count: number) => ReturnType<Orbit3DPointCloud["readRefineJobs"]>;
  orbit3dReadPoints?: (first: number, count: number) => ReturnType<Orbit3DPointCloud["readPoints"]>;
  orbit3dReadSurface?: () => ReturnType<Orbit3DPointCloud["readSurface"]>;
}

export class WebGLRendererBackend implements RendererBackend {
  readonly kind = "webgl2" as const;
  readonly maxTextureSize: number;

  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly fractalProgram: WebGLProgram;
  private fractalPresenter: {
    program: WebGLProgram;
    vao: WebGLVertexArrayObject;
    transform: WebGLUniformLocation;
    iterationRatio: WebGLUniformLocation;
    hasFill: WebGLUniformLocation;
    nativeGrid: WebGLUniformLocation;
    lit: WebGLUniformLocation;
    light: WebGLUniformLocation;
    material: WebGLUniformLocation;
    grainDomain: WebGLUniformLocation;
    sampleCount: WebGLUniformLocation;
    phase: WebGLUniformLocation;
    modelPhase: WebGLUniformLocation;
    reverse: WebGLUniformLocation;
    cyclic: WebGLUniformLocation;
  } | null = null;
  readonly supportsDeepMandelbrot: boolean;
  private deepMandelbrot: DeepMandelbrot | null = null;
  private directField: ReturnType<WebGLRendererBackend["createDirectFieldProgram"]> | null = null;
  private sampledDeepPoint: EscapeFrame["point"] | null = null;
  private deepFence: WebGLSync | null = null;
  private savedField: FractalField | null = null;
  private sampleLayers: FractalSampleLayers | null = null;
  private reliefHeight: FractalField | null = null;
  private reliefPrograms: ReturnType<WebGLRendererBackend["createReliefPrograms"]> | null = null;
  private sampleKey = "";
  private sampleCount = 0;
  private sampleTarget = 0;
  private savedProjection: FractalProjection | null = null;
  private fillField: FractalField | null = null;
  private useFill = false;
  private readonly fieldEngines: RegisteredFieldEngine[];
  private sorting: SelfSortingGpu | null = null;
  private sortingEnabled: boolean;
  private readonly forceCpuSimulation = simulationRendererOverrideFromUrl() === "cpu";
  /**
   * Boids can step on the GPU on every tier with float render targets,
   * unless `?simulationRenderer=cpu` is present or the backend was built with
   * `boidsOnCpu`.
   */
  private readonly boids: GpuBoidsSimulation | null;
  private boidsKernel: SimKernel | null = null;
  private boidsHeld = false;
  private readonly orbit3d: Orbit3DPointCloud | null;
  /**
   * Draws the picture networks of Weights as Tissue and Network Merging at
   * their 256 by 256 training points while the kernels keep training on the
   * CPU. Built on the first draw that needs it; off for good after a failure.
   */
  private pictureNetwork: PictureNetworkPass | null = null;
  private pictureNetworkFailed = false;
  private pictureOverlayUniforms: PictureOverlayUniforms | null = null;
  private orbit3dBuildKey = "";
  private orbit3dGroundTexture: WebGLTexture | null = null;
  private orbit3dGroundFbo: WebGLFramebuffer | null = null;
  private orbit3dInteriorDistanceTexture: WebGLTexture | null = null;
  private orbit3dInteriorDistanceAttempted = false;
  private orbit3dGroundKey = "";
  private orbit3dAttractionTexture: WebGLTexture | null = null;
  private orbit3dAttractionField: Orbit3DAttractionField | null = null;
  private orbit3dAttractionKey = "";
  private orbit3dAttractionBuilds = 0;
  private readonly texture: WebGLTexture;
  private readonly fractalPaletteTexture: WebGLTexture;
  private readonly fractalPaletteData = new Uint8Array(256 * 4);
  private fractalPaletteKey = "";
  private readonly quadBuffer: WebGLBuffer;
  private readonly vao: WebGLVertexArrayObject;
  private readonly fractalVao: WebGLVertexArrayObject;
  private readonly postProgram: WebGLProgram;
  private readonly postVao: WebGLVertexArrayObject;
  private readonly extractProgram: WebGLProgram;
  private readonly extractVao: WebGLVertexArrayObject;
  private readonly blurProgram: WebGLProgram;
  private readonly blurVao: WebGLVertexArrayObject;
  private readonly compositeProgram: WebGLProgram;
  private readonly compositeVao: WebGLVertexArrayObject;
  private readonly extractThreshold: WebGLUniformLocation;
  private readonly blurDirection: WebGLUniformLocation;
  private readonly compositeIntensity: WebGLUniformLocation;
  private readonly uniforms: UniformLocations;
  private readonly fractalUniforms: FractalUniformLocations;
  private readonly postUniforms: PostUniformLocations;
  private textureFormat: TextureFormat | null = null;
  private uploadBuffer: Float32Array | null = null;
  private textureWidth = 0;
  private textureHeight = 0;
  private gridWidth = 1;
  private gridHeight = 1;
  private displayWidth = 1;
  private displayHeight = 1;
  private trailTextures: [WebGLTexture, WebGLTexture] | null = null;
  private trailFbos: [WebGLFramebuffer, WebGLFramebuffer] | null = null;
  private trailWidth = 0;
  private trailHeight = 0;
  private trailIndex = 0;
  private sceneTexture: WebGLTexture | null = null;
  private sceneFbo: WebGLFramebuffer | null = null;
  private sceneWidth = 0;
  private sceneHeight = 0;
  private bloomTextures: [WebGLTexture, WebGLTexture] | null = null;
  private bloomFbos: [WebGLFramebuffer, WebGLFramebuffer] | null = null;
  private bloomWidth = 0;
  private bloomHeight = 0;

  constructor(canvas: HTMLCanvasElement, options: WebGLRendererOptions = {}) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      throw new Error("WebGL2 context is not available in this browser.");
    }

    this.gl = gl;
    this.maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096;
    this.program = createProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER);
    this.fractalProgram = createProgram(gl, VERTEX_SHADER, FRACTAL_FRAGMENT_SHADER);
    this.postProgram = createProgram(gl, VERTEX_SHADER, POST_FRAGMENT_SHADER);
    this.texture = mustCreate(gl.createTexture(), "texture");
    this.fractalPaletteTexture = mustCreate(
      gl.createTexture(),
      "fractal palette texture",
    );
    this.quadBuffer = mustCreate(gl.createBuffer(), "quad buffer");
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const floatTargets = gl.getExtension("EXT_color_buffer_float");
    this.supportsDeepMandelbrot = !!floatTargets;
    this.sortingEnabled = !!floatTargets && !!options.selfSortingGpu;
    this.fieldEngines = GPU_FIELD_ENGINES.map(build => build(gl, this.quadBuffer, !!floatTargets));
    this.boids =
      floatTargets && !this.forceCpuSimulation && !options.boidsOnCpu
        ? createGpuBoids(gl, this.quadBuffer)
        : null;
    this.orbit3d = floatTargets ? createOrbit3DPointCloud(gl) : null;
    this.orbit3d?.setForceCpuSampling(orbit3dSamplerOverrideFromUrl() === "cpu");
    this.extractProgram = createProgram(gl, VERTEX_SHADER, BLOOM_EXTRACT_SHADER);
    this.blurProgram = createProgram(gl, VERTEX_SHADER, BLOOM_BLUR_SHADER);
    this.compositeProgram = createProgram(gl, VERTEX_SHADER, BLOOM_COMPOSITE_SHADER);
    this.vao = this.createQuadVao(this.program);
    this.fractalVao = this.createQuadVao(this.fractalProgram);
    this.postVao = this.createQuadVao(this.postProgram);
    this.extractVao = this.createQuadVao(this.extractProgram);
    this.blurVao = this.createQuadVao(this.blurProgram);
    this.compositeVao = this.createQuadVao(this.compositeProgram);
    this.uniforms = this.getUniformLocations();
    this.fractalUniforms = this.getFractalUniformLocations();
    this.postUniforms = this.getPostUniformLocations();
    this.extractThreshold = mustCreate(
      gl.getUniformLocation(this.extractProgram, "u_threshold"),
      "u_threshold uniform",
    );
    this.blurDirection = mustCreate(
      gl.getUniformLocation(this.blurProgram, "u_direction"),
      "u_direction uniform",
    );
    this.compositeIntensity = mustCreate(
      gl.getUniformLocation(this.compositeProgram, "u_intensity"),
      "u_intensity uniform",
    );

    // Sampler bindings are fixed: unit 0 = sim state, 1 = scene, 2 = bloom.
    gl.useProgram(this.extractProgram);
    gl.uniform1i(gl.getUniformLocation(this.extractProgram, "u_tex"), 1);
    gl.useProgram(this.blurProgram);
    gl.uniform1i(gl.getUniformLocation(this.blurProgram, "u_tex"), 1);
    gl.useProgram(this.compositeProgram);
    gl.uniform1i(gl.getUniformLocation(this.compositeProgram, "u_scene"), 1);
    gl.uniform1i(gl.getUniformLocation(this.compositeProgram, "u_bloom"), 2);

    gl.useProgram(this.program);
    gl.uniform1i(gl.getUniformLocation(this.program, "u_state"), 0);
    gl.useProgram(this.fractalProgram);
    gl.uniform1i(gl.getUniformLocation(this.fractalProgram, "u_palette"), 3);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.fractalPaletteTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      256,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      this.fractalPaletteData,
    );
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.clearColor(0, 0, 0, 1);
  }

  resizeDisplay(displayWidth: number, displayHeight: number): void {
    this.displayWidth = Math.max(1, Math.floor(displayWidth));
    this.displayHeight = Math.max(1, Math.floor(displayHeight));
  }

  supportsFractalReprojection(kernel: SimKernel): boolean {
    return fractalKind(kernel) >= 0;
  }

  supportsDirectRendering(
    mode: RenderMode,
    kernel: SimKernel,
    params: Record<string, number | boolean | string>,
  ): boolean {
    if (this.sorting && kernel.name === "Self-Sorting Cells") return true;
    if (this.supportsOrbit3d(mode, kernel)) return true;
    if (this.claimingFieldEngine(mode, kernel)) return true;
    if (this.boidsStepping(mode, kernel)) return true;
    if (mode !== "fractal" || fractalKind(kernel) < 0) return false;
    if (this.supportsDeepMandelbrot && fractalKind(kernel) === 0) return true;
    // WebGL2 highp fragment arithmetic is normally 32-bit. Beyond this point
    // adjacent complex coordinates collapse together, so retain the CPU
    // double-precision kernel for very deep views.
    const zoom = numericParam(params, "zoom", 1);
    const pixelSpan = 3 / (Math.max(1, Math.min(this.displayWidth, this.displayHeight)) * zoom);
    return pixelSpan >= 1e-7;
  }

  setGrid(
    gridWidth: number,
    gridHeight: number,
    kernel: SimKernel,
    mode: RenderMode = "grid",
    params: Record<string, number | boolean | string> = {},
  ): void {
    this.gridWidth = Math.max(1, Math.floor(gridWidth));
    this.gridHeight = Math.max(1, Math.floor(gridHeight));
    // The kernel is re-initialised next; the flock is taken over again from
    // its fresh seed when it is first drawn.
    this.releaseBoids();
    this.sorting?.destroy();
    this.sorting = null;
    delete (this.gl.canvas as HTMLCanvasElement).dataset.pictureSamples;
    const orbit3d = this.supportsOrbit3d(mode, kernel);
    if (!orbit3d) this.orbit3d?.cancelBuild();
    const claimant = orbit3d ? undefined : this.claimingFieldEngine(mode, kernel);
    for (const field of this.fieldEngines) {
      if (field !== claimant) field.release();
    }
    if (this.sortingEnabled && kernel.name === "Self-Sorting Cells") {
      try {
        this.sorting = createSelfSortingGpu(this.gl, this.gridWidth, this.gridHeight, params);
      } catch (error) {
        console.warn("Self-Sorting Cells GPU unavailable, using CPU", error);
      }
      if (this.sorting) return;
      this.sortingEnabled = false;
    }
    if (orbit3d) {
      this.updateOrbit3dParams(params);
      return;
    }
    if (claimant) {
      if (claimant.engine?.initialise(this.gridWidth, this.gridHeight, params)) {
        claimant.attachDiagnostics();
        return;
      }
      claimant.release();
    }
    if (this.supportsDirectRendering(mode, kernel, params)) return;
    this.configureTexture(kernel.channelCount);
  }

  updateDirectLive(params: SimParams): boolean {
    if (!this.sorting) return false;
    this.sorting.setLive(params.view, numericParam(params, "activationsPerCell", 0.25));
    return true;
  }

  readDirectMetrics(out: Float32Array): boolean {
    if (!this.sorting) return false;
    this.sorting.readMetrics(out);
    return true;
  }

  directComplete(): boolean | undefined {
    return this.sorting?.isComplete();
  }

  advanceDirect(
    steps: number,
    params: Record<string, number | boolean | string>,
    dt?: number,
  ): boolean {
    if (this.sorting) {
      this.sorting.advance(steps);
      return true;
    }
    if (this.boids?.ready && this.boidsKernel) {
      this.syncBoids(this.boidsKernel, "particle", params);
      if (!this.boids.ready) return false;
      if (this.boidsHeld) return true;
      return this.boids.step(dt ?? 0);
    }
    return this.readyFieldEngine()?.advance(steps, params) ?? false;
  }

  applyDirectImpulse(
    x: number,
    y: number,
    radius: number,
    strength: number,
  ): boolean {
    if (this.sorting) {
      this.sorting.applyImpulse(x, y, radius, strength);
      return true;
    }
    return this.readyFieldEngine()?.applyImpulse(x, y, radius, strength) ?? false;
  }

  orbit3dMarker(): Orbit3DMarkerSnapshot | null {
    const marker = this.orbit3d?.markerReadout;
    const projected = this.orbit3d?.projectMarker(this.displayWidth, this.displayHeight);
    if (!marker || !projected) return null;
    return {
      ...marker,
      viewportX: projected.x,
      viewportY: projected.y,
    };
  }

  moveOrbit3dMarker(
    viewportX: number,
    viewportY: number,
  ): Orbit3DMarkerSnapshot | null {
    const marker = this.orbit3d?.setMarkerFromViewport(
      viewportX,
      viewportY,
      this.displayWidth,
      this.displayHeight,
    );
    const projected = this.orbit3d?.projectMarker(this.displayWidth, this.displayHeight);
    if (!marker || !projected) return null;
    return {
      ...marker,
      viewportX: projected.x,
      viewportY: projected.y,
    };
  }

  setOrbit3dMarker(re: number, im: number): Orbit3DMarkerSnapshot | null {
    const marker = this.orbit3d?.setMarker(re, im);
    const projected = this.orbit3d?.projectMarker(this.displayWidth, this.displayHeight);
    if (!marker || !projected) return null;
    return {
      ...marker,
      viewportX: projected.x,
      viewportY: projected.y,
    };
  }

  updateOrbit3dParams(
    params: Record<string, number | boolean | string>,
  ): boolean {
    if (!this.orbit3d?.available) return false;
    const buildKey = orbit3dBuildKey(
      this.gridWidth,
      this.gridHeight,
      this.displayWidth,
      this.displayHeight,
      params,
    );
    if (buildKey !== this.orbit3dBuildKey) {
      this.orbit3dBuildKey = buildKey;
      this.orbit3d.rebuild(
        this.gridWidth,
        this.gridHeight,
        params,
        this.displayWidth,
        this.displayHeight,
      );
    } else {
      this.orbit3d.setPlottedIterations(numericParam(params, "plottedIterations", 1));
    }
    return true;
  }

  setOrbit3dRevealPosition(position: number): void {
    this.orbit3d?.setRevealPosition(position);
  }

  orbit3dReady(): boolean {
    return this.orbit3d?.ready === true;
  }

  orbit3dOrbit(deltaAzimuth: number, deltaElevation: number): void {
    this.orbit3d?.orbit(deltaAzimuth, deltaElevation);
  }

  orbit3dSyncCameraToSweep(progress: number, maxDelta: number): void {
    this.orbit3d?.syncCameraToSweep(progress, maxDelta);
  }

  orbit3dDolly(
    factor: number,
    viewportX?: number,
    viewportY?: number,
    aspect?: number,
  ): void {
    this.orbit3d?.dolly(factor, viewportX, viewportY, aspect);
  }

  orbit3dPan(deltaRight: number, deltaUp: number): void {
    this.orbit3d?.pan(deltaRight, deltaUp);
  }

  resetOrbit3dCamera(): void {
    this.orbit3d?.resetCamera();
  }

  draw(frame: RendererBackendFrame): void {
    const { state, kernel, colourOptions, displayOptions, mode } = frame;
    if (frame.fractalNavigation || this.isDeepMandelbrot(frame)) {
      this.drawNavigableFractal(frame, frame.fractalNavigation);
      return;
    }
    if (this.supportsOrbit3d(mode, kernel)) {
      this.drawOrbit3d(frame);
      return;
    }
    if (this.sorting) {
      this.drawGpuField(this.sorting, frame, "gpu-self-sorting");
      return;
    }
    const field = this.claimingFieldEngine(mode, kernel);
    if (field?.engine) {
      this.drawGpuField(field.engine, frame);
      return;
    }
    if (this.boids) this.syncBoids(kernel, mode, frame.params);
    if (this.boidsStepping(mode, kernel)) {
      this.drawGpuBoids(frame);
      return;
    }
    if (this.supportsDirectRendering(mode, kernel, frame.params)) {
      this.drawGpuFractal(frame);
      return;
    }
    delete (this.gl.canvas as HTMLCanvasElement).dataset.fractalRenderer;
    delete (this.gl.canvas as HTMLCanvasElement).dataset.fractalSupersample;
    const canvas = this.gl.canvas as HTMLCanvasElement;
    delete canvas.dataset.orbit3dPoints;
    delete canvas.dataset.orbit3dCandidateCells;
    delete canvas.dataset.orbit3dBoundedCandidates;
    delete canvas.dataset.orbit3dBaseCells;
    delete canvas.dataset.orbit3dBaseRows;
    delete canvas.dataset.orbit3dSlots;
    delete canvas.dataset.orbit3dRefinedSubCells;
    delete canvas.dataset.orbit3dRefinedRows;
    delete canvas.dataset.orbit3dRefineRowBudget;
    delete canvas.dataset.orbit3dRefinedL1SubCells;
    delete canvas.dataset.orbit3dRefinedL1Rows;
    delete canvas.dataset.orbit3dRefinedL2SubCells;
    delete canvas.dataset.orbit3dRefinedL2Rows;
    delete canvas.dataset.orbit3dRefinedDetailSubCells;
    delete canvas.dataset.orbit3dDetailBaseSlots;
    delete canvas.dataset.orbit3dVisiblePoints;
    delete canvas.dataset.orbit3dLayout;
    delete canvas.dataset.orbit3dBuildBytes;
    delete canvas.dataset.orbit3dSamplerBytes;
    delete canvas.dataset.orbit3dMainBoundBytes;
    delete canvas.dataset.orbit3dDetailBoundBytes;
    delete canvas.dataset.orbit3dDetailPoints;
    delete canvas.dataset.orbit3dDetailRing;
    delete canvas.dataset.orbit3dDetailCoreCandidates;
    delete canvas.dataset.orbit3dDetailRingCandidates;
    delete canvas.dataset.orbit3dDetailCandidatesAdmitted;
    delete canvas.dataset.orbit3dDetailRingCells;
    delete canvas.dataset.orbit3dDetailRingBoundedCells;
    delete (canvas as Orbit3DDiagnosticCanvas).orbit3dReadSampleIndices;
    delete (canvas as Orbit3DDiagnosticCanvas).orbit3dReadRefineJobs;
    delete (canvas as Orbit3DDiagnosticCanvas).orbit3dReadPoints;
    delete (canvas as Orbit3DDiagnosticCanvas).orbit3dReadSurface;
    delete canvas.dataset.orbit3dCameraDistance;
    delete canvas.dataset.orbit3dCameraAzimuth;
    delete canvas.dataset.orbit3dBoundaryDetailOpacity;
    delete canvas.dataset.orbit3dPointBudget;
    delete canvas.dataset.orbit3dBuild;
    delete canvas.dataset.orbit3dArrival;
    delete canvas.dataset.orbit3dBoundaryDetail;
    delete canvas.dataset.orbit3dGeometry;
    delete canvas.dataset.orbit3dTriangles;
    delete canvas.dataset.orbit3dRefinedCells;
    delete canvas.dataset.orbit3dRefinedShare;
    delete canvas.dataset.orbit3dSliceMedianMs;
    delete canvas.dataset.orbit3dSliceMaxMs;
    delete canvas.dataset.orbit3dFinalisationMs;
    delete canvas.dataset.orbit3dBandPoints;
    delete canvas.dataset.orbit3dHybridCloudPointsBefore;
    delete canvas.dataset.orbit3dHybridCloudPoints;
    delete canvas.dataset.orbit3dHybridDrawnPoints;
    delete canvas.dataset.orbit3dPeakGeometryBytes;
    delete canvas.dataset.orbit3dSurface;
    delete canvas.dataset.orbit3dSurfaceFallback;
    delete canvas.dataset.orbit3dSurfaceDiagnostic;
    delete canvas.dataset.orbit3dDissolveBandCells;
    delete canvas.dataset.orbit3dCurveTrimmedComponents;
    delete canvas.dataset.orbit3dCurveFallbackComponents;
    if (mode === "orbit3d" && isLogisticMandelbrotState(kernel)) {
      canvas.dataset.simulationRenderer = "orbit3d-fallback-field";
      canvas.dataset.orbit3dSampler = "orbit3d-fallback-field";
      canvas.dataset.orbit3dBoundaryDetail =
        numericParam(frame.params, "boundaryDetail", 0) > 0
          ? "degraded"
          : "off";
    } else if (this.fieldEngines.some(field => field.matchesState(kernel))) {
      canvas.dataset.simulationRenderer = "cpu-kernel";
      delete canvas.dataset.orbit3dSampler;
    } else {
      delete canvas.dataset.simulationRenderer;
      delete canvas.dataset.orbit3dSampler;
    }
    const pictures = mode === "grid" ? pictureNetworkPanels(kernel) : null;
    delete canvas.dataset.pictureSamples;
    if (pictures) canvas.dataset.simulationRenderer = "cpu-kernel";
    const expectedLength = this.gridWidth * this.gridHeight * kernel.channelCount;
    if (state.length !== expectedLength) return;

    this.configureTexture(kernel.channelCount);
    this.uploadState(state, kernel.channelCount);
    this.setUniforms(
      kernel,
      colourOptions,
      displayOptions,
      mode,
      frame.params,
      frame.elapsedTime,
      frame.speedScale,
      state,
    );
    const overlay = pictures ? this.pictureNetworkOverlay(pictures) : undefined;
    if (this.drawMappedState(kernel, mode, displayOptions, frame.frameSeconds, overlay)) {
      canvas.dataset.simulationRenderer = "gpu-picture";
      canvas.dataset.pictureSamples = String(PICTURE_SAMPLES);
    }
  }

  /**
   * Bring the picture panels up to date on the graphics card and return the
   * draw that lays them over the grid, or undefined where the page keeps the
   * kernel's own block picture. The draw is made with the grid's own program
   * and uniforms, so every palette colours the panels as it colours the grid.
   * Any WebGL error raised from here to the end of the draw counts as the
   * pass's: the grid is drawn again over the panels, and the pass is off.
   */
  private pictureNetworkOverlay(
    panels: readonly PictureNetworkPanel[],
  ): (() => boolean) | undefined {
    if (
      this.forceCpuSimulation ||
      this.pictureNetworkFailed ||
      panels.length === 0 ||
      this.gl.isContextLost()
    ) {
      return undefined;
    }
    const gl = this.gl;
    let pass: PictureNetworkPass;
    let uniforms: PictureOverlayUniforms;
    try {
      uniforms = this.pictureOverlayUniforms ??= this.getPictureOverlayUniforms();
      for (let i = 0; i < 8 && gl.getError() !== gl.NO_ERROR; i += 1);
      pass = this.pictureNetwork ??= new PictureNetworkPass(gl, this.quadBuffer);
      pass.prepare(panels);
    } catch (error) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.activeTexture(gl.TEXTURE0);
      this.disablePictureNetwork(error);
      return undefined;
    }
    return () => {
      gl.useProgram(this.program);
      gl.bindVertexArray(this.vao);
      try {
        gl.uniform1i(uniforms.overlay, 1);
        const drew = pass.composite(panels, (rect, unit) => {
          gl.uniform1i(uniforms.picture, unit);
          gl.uniform4f(uniforms.panel, rect.x, rect.y, rect.width, rect.height);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        });
        gl.uniform1i(uniforms.overlay, 0);
        gl.uniform1i(uniforms.picture, 0);
        const error = gl.getError();
        if (error !== gl.NO_ERROR) {
          throw new Error(`picture network pass raised WebGL error ${error}`);
        }
        return drew;
      } catch (error) {
        gl.uniform1i(uniforms.overlay, 0);
        gl.uniform1i(uniforms.picture, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        this.disablePictureNetwork(error);
        return false;
      }
    };
  }

  private getPictureOverlayUniforms(): PictureOverlayUniforms {
    const uniform = (name: string) =>
      mustCreate(this.gl.getUniformLocation(this.program, name), `${name} uniform`);
    return {
      overlay: uniform("u_pictureOverlay"),
      picture: uniform("u_picture"),
      panel: uniform("u_picturePanel"),
    };
  }

  private disablePictureNetwork(error: unknown): void {
    this.pictureNetworkFailed = true;
    try {
      this.pictureNetwork?.destroy();
    } catch {
      // The block picture is already in place; nothing further to release.
    }
    this.pictureNetwork = null;
    console.warn("Picture networks unavailable on the graphics card, showing the kernel's picture", error);
  }

  setOrbit3dCameraPose(pose: string): void {
    this.orbit3d?.setCameraPose(pose === "side" ? "side" : "default");
  }

  finishPendingWork(): void {
    this.orbit3d?.finishBuild();
  }

  private drawOrbit3d(frame: RendererBackendFrame): void {
    const canvas = this.gl.canvas as HTMLCanvasElement;
    const exposure = numericParam(frame.params, "exposure", 1);
    const colourMode = orbit3dColourMode(frame.params);
    // Cycle and Inside-out share the one signed time phase: speed sets its
    // rate, reverse its sign, and speed zero pins it at zero.
    const phase =
      colourMode === "cycle" || colourMode === "inside-out"
        ? palettePhase(
            frame.params,
            frame.elapsedTime,
            frame.colourOptions,
            frame.speedScale,
          )
        : 0;
    const fanActive = frame.params.realAxisSweep === true;
    const surfaceDiagnosticMode = orbit3dSurfaceDiagnosticModeFromUrl();
    const groundDiagnosticMode = orbit3dGroundDiagnosticModeFromUrl();
    const ground = this.ensureOrbit3dGround(frame, phase, colourMode);
    if (
      !this.orbit3d?.draw(
        this.displayWidth,
        this.displayHeight,
        exposure,
        ground,
        colourMode,
        fanActive,
        this.fractalPaletteTexture,
        phase,
        frame.colourOptions.paletteCycleReverse === true,
        numericParam(frame.params, "pointDensity", 1),
        numericParam(frame.params, "surfaceOpacity", 0.4),
        numericParam(frame.params, "edgeGlow", 0),
        surfaceDiagnosticMode,
        numericParam(frame.params, "cycleBands", 1.5),
        numericParam(frame.params, "zoomGrowth", 0),
        groundDiagnosticMode,
      )
    ) {
      return;
    }
    const stats = this.orbit3d.stats;
    const marker = this.orbit3d.markerReadout;
    delete canvas.dataset.fractalRenderer;
    delete canvas.dataset.fractalSupersample;
    canvas.dataset.simulationRenderer = "gpu-orbit3d";
    canvas.dataset.orbit3dPhase = phase.toFixed(6);
    canvas.dataset.orbit3dAttractionBuilds = String(this.orbit3dAttractionBuilds);
    const attraction = this.orbit3dAttractionField;
    if (attraction) {
      canvas.dataset.orbit3dAttractionSource = attraction.source;
      canvas.dataset.orbit3dAttractionBuildMs = attraction.buildMs.toFixed(1);
      canvas.dataset.orbit3dAttractionSize = `${attraction.width}x${attraction.height}`;
    }
    (canvas as Orbit3DDiagnosticCanvas).orbit3dAttractionField = attraction;
    const orbit3d = this.orbit3d;
    (canvas as Orbit3DDiagnosticCanvas).orbit3dReadSampleIndices = (count) =>
      orbit3d.readSampleIndices(count);
    (canvas as Orbit3DDiagnosticCanvas).orbit3dReadRefineJobs = (level, count) =>
      orbit3d.readRefineJobs(level, count);
    (canvas as Orbit3DDiagnosticCanvas).orbit3dReadPoints = (first, count) => orbit3d.readPoints(first, count);
    (canvas as Orbit3DDiagnosticCanvas).orbit3dReadSurface = () => orbit3d.readSurface();
    canvas.dataset.orbit3dPoints = String(stats.pointCount);
    canvas.dataset.orbit3dCandidateCells = String(stats.candidateCells);
    canvas.dataset.orbit3dBoundedCandidates = String(stats.boundedCandidates);
    canvas.dataset.orbit3dBaseCells = String(stats.baseCells);
    canvas.dataset.orbit3dBaseRows = String(stats.baseRows);
    canvas.dataset.orbit3dSlots = String(stats.slotCount);
    canvas.dataset.orbit3dRefinedSubCells = String(stats.refinedSubCells);
    canvas.dataset.orbit3dRefinedRows = String(stats.refinedRows);
    canvas.dataset.orbit3dRefineRowBudget = String(stats.refineRowBudget);
    canvas.dataset.orbit3dRefinedL1SubCells = String(stats.refinedL1SubCells);
    canvas.dataset.orbit3dRefinedL1Rows = String(stats.refinedL1Rows);
    canvas.dataset.orbit3dRefinedL2SubCells = String(stats.refinedL2SubCells);
    canvas.dataset.orbit3dRefinedL2Rows = String(stats.refinedL2Rows);
    canvas.dataset.orbit3dRefinedDetailSubCells = String(stats.refinedDetailSubCells);
    canvas.dataset.orbit3dDetailBaseSlots = String(stats.detailBaseSlots);
    canvas.dataset.orbit3dVisiblePoints = String(stats.visiblePoints);
    canvas.dataset.orbit3dLayout = stats.layout;
    canvas.dataset.orbit3dBuildBytes = String(stats.buildBytes);
    canvas.dataset.orbit3dSamplerBytes = String(stats.samplerBytes);
    canvas.dataset.orbit3dMainBoundBytes = String(stats.mainBoundBytes);
    canvas.dataset.orbit3dDetailBoundBytes = String(stats.detailBoundBytes);
    canvas.dataset.orbit3dDetailPoints = String(stats.detailPoints);
    canvas.dataset.orbit3dDetailRing = String(stats.detailRing);
    canvas.dataset.orbit3dDetailCoreCandidates = String(stats.detailCoreCandidates);
    canvas.dataset.orbit3dDetailRingCandidates = String(stats.detailRingCandidates);
    canvas.dataset.orbit3dDetailCandidatesAdmitted = String(stats.detailCandidatesAdmitted);
    canvas.dataset.orbit3dDetailRingCells = stats.detailRingCells.join(",");
    canvas.dataset.orbit3dDetailRingBoundedCells = stats.detailRingBoundedCells.join(",");
    canvas.dataset.orbit3dCameraDistance = String(this.orbit3d.cameraReadout.distance);
    canvas.dataset.orbit3dCameraAzimuth = String(this.orbit3d.cameraReadout.azimuth);
    canvas.dataset.orbit3dBoundaryDetailOpacity = String(this.orbit3d.boundaryDetailOpacity);
    canvas.dataset.orbit3dPointBudget = String(stats.pointBudget);
    canvas.dataset.orbit3dBuild = stats.building ? "building" : "complete";
    if (stats.pointsArriving) canvas.dataset.orbit3dArrival = "points";
    else delete canvas.dataset.orbit3dArrival;
    canvas.dataset.orbit3dSampler = stats.samplingPath;
    canvas.dataset.orbit3dBoundaryDetail = stats.boundaryDetail;
    canvas.dataset.orbit3dGeometry = stats.geometryMode;
    canvas.dataset.orbit3dTriangles = String(stats.triangleCount);
    canvas.dataset.orbit3dRefinedCells = String(stats.refinedCellCount);
    canvas.dataset.orbit3dRefinedShare = stats.refinedCellShare.toFixed(6);
    canvas.dataset.orbit3dSliceMedianMs = stats.buildMedianSliceMs.toFixed(3);
    canvas.dataset.orbit3dSliceMaxMs = stats.buildMaxSliceMs.toFixed(3);
    canvas.dataset.orbit3dFinalisationMs = stats.finalisationMs.toFixed(3);
    if (stats.geometryMode === "hybrid") {
      canvas.dataset.orbit3dBandPoints = String(stats.bandPointCount);
      canvas.dataset.orbit3dHybridCloudPointsBefore = String(
        stats.hybridCloudPointCountBefore,
      );
      canvas.dataset.orbit3dHybridCloudPoints = String(stats.hybridCloudPointCount);
      canvas.dataset.orbit3dHybridDrawnPoints = String(stats.hybridDrawnPointCount);
      canvas.dataset.orbit3dPeakGeometryBytes = String(stats.peakGeometryBytes);
      canvas.dataset.orbit3dSheetCoverage = stats.sheetCoverageShare.toFixed(6);
      canvas.dataset.orbit3dSamplerCoverage = stats.samplerCoverageShare.toFixed(6);
      canvas.dataset.orbit3dCloudBandCells = String(ORBIT_SURFACE_CLOUD_BAND_CELLS);
      canvas.dataset.orbit3dCurveTrimmedComponents = String(
        stats.curveTrimmedComponentCount,
      );
      canvas.dataset.orbit3dCurveFallbackComponents = String(
        stats.curveFallbackComponentCount,
      );
    } else {
      delete canvas.dataset.orbit3dBandPoints;
      delete canvas.dataset.orbit3dHybridCloudPointsBefore;
      delete canvas.dataset.orbit3dHybridCloudPoints;
      delete canvas.dataset.orbit3dHybridDrawnPoints;
      delete canvas.dataset.orbit3dPeakGeometryBytes;
      delete canvas.dataset.orbit3dSheetCoverage;
      delete canvas.dataset.orbit3dSamplerCoverage;
      delete canvas.dataset.orbit3dCloudBandCells;
      delete canvas.dataset.orbit3dCurveTrimmedComponents;
      delete canvas.dataset.orbit3dCurveFallbackComponents;
    }
    canvas.dataset.orbit3dSurfaceDiagnostic = surfaceDiagnosticMode;
    canvas.dataset.orbit3dDissolveBandCells = String(
      ORBIT_SURFACE_DISSOLVE_BAND_CELLS,
    );
    canvas.dataset.orbit3dSurface = stats.surfaceAvailable
      ? "available"
      : stats.geometryMode === "hybrid"
        ? "fallback"
        : "not-requested";
    if (stats.surfaceFallback) {
      canvas.dataset.orbit3dSurfaceFallback = stats.surfaceFallback;
    } else {
      delete canvas.dataset.orbit3dSurfaceFallback;
    }
    canvas.dataset.orbit3dMarkerRe = marker.re.toFixed(6);
    canvas.dataset.orbit3dMarkerIm = marker.im.toFixed(6);
    canvas.dataset.orbit3dMarkerPeriod = String(marker.period);
  }

  /**
   * Render (or fetch the cached) Mandelbrot ground-plane texture covering the
   * orbit3d c-domain, reusing the fractal escape-time program and palette.
   * Re-rendered only when the palette configuration or the escape-colouring
   * phase changes, so a cycling mode redraws it each frame and a static one
   * keeps it; switching colour mode changes the phase and refreshes it.
   */
  private ensureOrbit3dGround(
    frame: RendererBackendFrame,
    phase: number,
    colourMode: Orbit3DColourMode,
  ): Orbit3DGroundPlane | null {
    const gl = this.gl;
    this.updateFractalPalette(frame.colourOptions);
    const width = ORBIT3D_GROUND_TEXTURE_WIDTH;
    const scale = GROUND_DOMAIN.span[0] / width;
    const height = Math.round(GROUND_DOMAIN.span[1] / scale);
    const attraction = colourMode === "inside-out"
      ? this.ensureOrbit3dAttractionField(frame.params)
      : null;
    const key = [
      this.fractalPaletteKey,
      frame.colourOptions.paletteCycleReverse ? 1 : 0,
      phase.toFixed(6),
    ].join(":");
    if (this.orbit3dGroundTexture && this.orbit3dGroundKey === key) {
      return {
        texture: this.orbit3dGroundTexture,
        interiorDistanceTexture: this.orbit3dInteriorDistanceTexture,
        attractionTexture: attraction,
        centre: GROUND_DOMAIN.centre,
        span: [width * scale, height * scale],
      };
    }

    if (!this.orbit3dGroundTexture || !this.orbit3dGroundFbo) {
      const texture = gl.createTexture();
      const fbo = gl.createFramebuffer();
      if (!texture || !fbo) return null;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA8,
        width,
        height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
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
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(fbo);
        gl.deleteTexture(texture);
        return null;
      }
      this.orbit3dGroundTexture = texture;
      this.orbit3dGroundFbo = fbo;
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.orbit3dGroundFbo);
    }

    gl.viewport(0, 0, width, height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(this.fractalProgram);
    gl.uniform1i(this.fractalUniforms.kind, 0);
    gl.uniform2f(this.fractalUniforms.resolution, width, height);
    gl.uniform2f(
      this.fractalUniforms.center,
      GROUND_DOMAIN.centre[0],
      GROUND_DOMAIN.centre[1],
    );
    gl.uniform1f(
      this.fractalUniforms.zoom,
      3 / (Math.min(width, height) * scale),
    );
    gl.uniform1i(this.fractalUniforms.maxIterations, ORBIT3D_GROUND_ITERATIONS);
    gl.uniform2f(this.fractalUniforms.juliaC, 0, 0);
    gl.uniform1f(this.fractalUniforms.modelPhase, 0);
    gl.uniform1f(this.fractalUniforms.palettePhase, phase);
    gl.uniform1i(
      this.fractalUniforms.paletteReverse,
      frame.colourOptions.paletteCycleReverse ? 1 : 0,
    );
    gl.uniform1i(
      this.fractalUniforms.paletteCyclic,
      isCyclic(frame.colourOptions.preset) ? 1 : 0,
    );
    gl.uniform1i(this.fractalUniforms.escapeMaskOutput, 1);
    // The orbit sampler binds its scratch textures on whichever unit is
    // active and deletes them afterwards, which can leave the palette unit
    // empty on the frame the attraction field is built; bind it here rather
    // than trusting the binding to have survived since the palette upload.
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.fractalPaletteTexture);
    gl.bindVertexArray(this.fractalVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    if (!this.orbit3dInteriorDistanceAttempted) {
      this.buildOrbit3dInteriorDistance(width, height, scale);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.orbit3dGroundKey = key;
    return {
      texture: this.orbit3dGroundTexture,
      interiorDistanceTexture: this.orbit3dInteriorDistanceTexture,
      attractionTexture: attraction,
      centre: GROUND_DOMAIN.centre,
      span: [width * scale, height * scale],
    };
  }

  /**
   * Build (or fetch the cached) attraction field texture for Inside-out's
   * ground. Keyed on the sampling inputs only, so time, palette, reverse and
   * exposure never rebuild it; a change of warmup or sample count does, and
   * the previous texture is released first.
   */
  private ensureOrbit3dAttractionField(
    params: Record<string, number | boolean | string>,
  ): WebGLTexture | null {
    const warmupIterations = boundedInteger(
      params.warmupIterations,
      16,
      2000,
      DEFAULT_WARMUP_ITERATIONS,
    );
    const sampleCount = boundedInteger(params.sampleCount, 8, 96, DEFAULT_SAMPLE_COUNT);
    const key = `${warmupIterations}:${sampleCount}`;
    if (this.orbit3dAttractionTexture && this.orbit3dAttractionKey === key) {
      return this.orbit3dAttractionTexture;
    }
    this.releaseOrbit3dAttractionField();
    this.orbit3dAttractionKey = key;
    const field = this.buildOrbit3dAttractionField(warmupIterations, sampleCount);
    if (!field) return null;

    const gl = this.gl;
    const texture = gl.createTexture();
    if (!texture) return null;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // Nearest: interpolating a spread across a classification edge would
    // invent readings between a bulb and its exterior.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA32F,
      field.width,
      field.height,
      0,
      gl.RGBA,
      gl.FLOAT,
      field.data,
    );
    if (gl.getError() !== gl.NO_ERROR) {
      gl.deleteTexture(texture);
      return null;
    }
    this.orbit3dAttractionTexture = texture;
    this.orbit3dAttractionField = field;
    this.orbit3dAttractionBuilds += 1;
    return texture;
  }

  private buildOrbit3dAttractionField(
    warmupIterations: number,
    sampleCount: number,
  ): Orbit3DAttractionField | null {
    const started = performance.now();
    const groundScale = GROUND_DOMAIN.span[0] / ORBIT3D_GROUND_TEXTURE_WIDTH;
    const groundHeight = Math.round(GROUND_DOMAIN.span[1] / groundScale);
    const groundSpan = [
      ORBIT3D_GROUND_TEXTURE_WIDTH * groundScale,
      groundHeight * groundScale,
    ] as const;
    const build = (width: number, height: number) => {
      const reMin = GROUND_DOMAIN.centre[0] - groundSpan[0] / 2;
      const reMax = GROUND_DOMAIN.centre[0] + groundSpan[0] / 2;
      const imMin = GROUND_DOMAIN.centre[1] - groundSpan[1] / 2;
      const imMax = GROUND_DOMAIN.centre[1] + groundSpan[1] / 2;
      const coordinates = new Float64Array(width * height * 2);
      for (let y = 0; y < height; y += 1) {
        const im = cellCoordinate(imMin, imMax, y, height);
        for (let x = 0; x < width; x += 1) {
          const cell = y * width + x;
          coordinates[cell * 2] = cellCoordinate(reMin, reMax, x, width);
          coordinates[cell * 2 + 1] = im;
        }
      }
      return coordinates;
    };

    const gpuWidth = ORBIT3D_ATTRACTION_FIELD_WIDTH;
    const gpuHeight = groundHeight;
    const gpuCoordinates = build(gpuWidth, gpuHeight);
    const sampled = this.orbit3d?.sampleCells(gpuCoordinates, warmupIterations, sampleCount);
    if (sampled) {
      const data = new Float32Array(sampled.cellCount * ATTRACTION_FIELD_CHANNELS);
      for (let cell = 0; cell < sampled.cellCount; cell += 1) {
        const escaped = sampled.escaped[cell] === 1;
        const period = escaped ? 0 : sampled.periods[cell];
        const offset = cell * ATTRACTION_FIELD_CHANNELS;
        data[offset] = escaped ? 0 : sampled.centres[cell];
        data[offset + 1] = escaped ? 0 : sampled.spreads[cell];
        data[offset + 2] = classifyAttraction(escaped, period);
        data[offset + 3] = period;
      }
      return {
        width: gpuWidth,
        height: gpuHeight,
        centre: GROUND_DOMAIN.centre,
        span: groundSpan,
        data,
        source: "gpu",
        warmupIterations,
        sampleCount,
        buildMs: performance.now() - started,
      };
    }

    const width = ORBIT3D_ATTRACTION_FIELD_CPU_WIDTH;
    const height = Math.max(1, Math.round((groundSpan[1] / groundSpan[0]) * width));
    const coordinates = build(width, height);
    const cells = width * height;
    const data = new Float32Array(cells * ATTRACTION_FIELD_CHANNELS);
    const samples = new Float32Array(sampleCount);
    const measure: AttractorCellMeasure = { interior: 1, centre: 0, spread: 0 };
    for (let cell = 0; cell < cells; cell += 1) {
      const result = sampleAttractorCell(
        coordinates[cell * 2],
        coordinates[cell * 2 + 1],
        warmupIterations,
        sampleCount,
        samples,
        0,
        measure,
      );
      const escaped = result === ESCAPED;
      const period = escaped ? 0 : result;
      const offset = cell * ATTRACTION_FIELD_CHANNELS;
      data[offset] = escaped ? 0 : measure.centre;
      data[offset + 1] = escaped ? 0 : measure.spread;
      data[offset + 2] = classifyAttraction(escaped, period);
      data[offset + 3] = period;
    }
    return {
      width,
      height,
      centre: GROUND_DOMAIN.centre,
      span: groundSpan,
      data,
      source: "cpu",
      warmupIterations,
      sampleCount,
      buildMs: performance.now() - started,
    };
  }

  private releaseOrbit3dAttractionField(): void {
    if (this.orbit3dAttractionTexture) {
      this.gl.deleteTexture(this.orbit3dAttractionTexture);
    }
    this.orbit3dAttractionTexture = null;
    this.orbit3dAttractionField = null;
    this.orbit3dAttractionKey = "";
  }

  private buildOrbit3dInteriorDistance(width: number, height: number, cellScale: number): void {
    const gl = this.gl;
    this.orbit3dInteriorDistanceAttempted = true;
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    if (gl.getError() !== gl.NO_ERROR) return;

    const escaped = new Uint8Array(width * height);
    for (let index = 0; index < escaped.length; index += 1) {
      escaped[index] = pixels[index * 4 + 3] >= 128 ? 1 : 0;
    }
    const distances = boundaryDistanceField(escaped, width, height);
    const encoded = new Uint8Array(escaped.length);
    for (let index = 0; index < encoded.length; index += 1) {
      encoded[index] = Math.round(Math.min(1, distances[index] * cellScale) * 255);
    }

    const texture = gl.createTexture();
    if (!texture) return;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const unpackAlignment = gl.getParameter(gl.UNPACK_ALIGNMENT) as number;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, width, height, 0, gl.RED, gl.UNSIGNED_BYTE, encoded);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, unpackAlignment);
    if (gl.getError() !== gl.NO_ERROR) {
      gl.deleteTexture(texture);
      return;
    }
    this.orbit3dInteriorDistanceTexture = texture;
  }

  private drawGpuField(
    simulation: Pick<GpuFieldEngine, "bindForPresentation">,
    frame: RendererBackendFrame,
    renderer = "gpu-ping-pong",
  ): void {
    if (!simulation.bindForPresentation()) return;
    const canvas = this.gl.canvas as HTMLCanvasElement;
    delete canvas.dataset.fractalRenderer;
    delete canvas.dataset.fractalSupersample;
    delete canvas.dataset.orbit3dSampler;
    delete canvas.dataset.orbit3dBoundaryDetail;
    canvas.dataset.simulationRenderer = renderer;
    this.setUniforms(
      frame.kernel,
      frame.colourOptions,
      frame.displayOptions,
      frame.mode,
      frame.params,
      frame.elapsedTime,
      frame.speedScale,
      frame.state,
    );
    this.drawMappedState(frame.kernel, frame.mode, frame.displayOptions, frame.frameSeconds);
  }

  /**
   * Draw the grid, then `overlay` over it in the same target. Returns whether
   * the overlay drew.
   */
  private drawMappedState(
    kernel: SimKernel,
    mode: RenderMode,
    displayOptions: DisplayOptions,
    frameSeconds: number | undefined,
    overlay?: () => boolean,
  ): boolean {
    const gl = this.gl;
    const rect = containRect(
      this.displayWidth,
      this.displayHeight,
      this.gridWidth,
      this.gridHeight,
    );

    const trailFade = trailFadeFor(mode, displayOptions, frameSeconds);
    const bloom = bloomIntensityFor(displayOptions);

    if (trailFade <= 0 && bloom <= 0) {
      // Clear the whole canvas to black, then draw the grid into a centred,
      // aspect-preserving rectangle (letterbox). clear() ignores the viewport,
      // so the bars stay black while the quad fills only the contain rect.
      gl.viewport(0, 0, this.displayWidth, this.displayHeight);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.viewport(rect.x, rect.y, rect.width, rect.height);
      gl.useProgram(this.program);
      gl.bindVertexArray(this.vao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return overlay?.() ?? false;
    }

    // Trails and/or bloom: render the scene into an offscreen texture first,
    // then present it (with the bloom post-pass when enabled). The overlay
    // joins the scene, so bloom lights it as it lights the grid.
    let overlaid = false;
    const sceneTexture =
      trailFade > 0
        ? this.renderTrailScene(rect, trailFade, backgroundFor(kernel))
        : this.renderPlainScene(rect, () => {
            overlaid = overlay?.() ?? false;
          });
    if (!sceneTexture) return false;
    this.present(rect, sceneTexture, bloom);
    return overlaid;
  }

  private claimingFieldEngine(mode: RenderMode, kernel: SimKernel): RegisteredFieldEngine | undefined {
    if (this.forceCpuSimulation) return undefined;
    return this.fieldEngines.find(field => field.claims(mode, kernel));
  }

  private readyFieldEngine(): GpuFieldEngine | undefined {
    return this.fieldEngines.find(field => field.engine?.ready)?.engine ?? undefined;
  }

  private boidsStepping(mode: RenderMode, kernel: SimKernel): boolean {
    return (
      this.boids !== null &&
      this.boids.ready &&
      mode === "particle" &&
      kernel === this.boidsKernel
    );
  }

  /**
   * Keep the flock on the engine that may step it: take it over from the CPU
   * kernel while the field is clear, and hand it back in place (positions and
   * velocities) once a layout or a dropped boulder needs obstacle steering.
   */
  private syncBoids(
    kernel: SimKernel,
    mode: RenderMode,
    params: Record<string, number | boolean | string>,
  ): void {
    const boids = this.boids;
    if (!boids) return;
    if (!isBoidsState(kernel) || !hasBoidsKernelAccess(kernel) || mode !== "particle") {
      if (boids.ready) this.releaseBoids();
      return;
    }
    const steering = kernel.steeringConfig();
    const eligible = boidsGpuEligible({
      requested: true,
      floatTargets: true,
      obstacleLayout: params.obstacleLayout,
      hasObstacles: kernel.hasObstacles(),
      visualRadius: steering.visualRadius,
      boidCount: steering.boidCount,
      binningMinBoids: steering.binningMinBoids,
    });
    if (boids.ready) {
      if (kernel !== this.boidsKernel) {
        this.releaseBoids();
      } else if (!eligible) {
        const flock = boids.read();
        if (flock) kernel.importBoids(flock);
        this.releaseBoids();
        return;
      } else {
        return;
      }
    }
    if (
      eligible &&
      !boids.failed &&
      steering.width === this.gridWidth &&
      steering.height === this.gridHeight &&
      boids.seed(steering, kernel.exportBoids())
    ) {
      this.boidsKernel = kernel;
      this.attachBoidsDiagnostics();
    }
  }

  private attachBoidsDiagnostics(): void {
    const boids = this.boids;
    if (!boids) return;
    const canvas = this.gl.canvas as BoidsGpuDiagnosticCanvas;
    const held = (on: boolean): void => {
      this.boidsHeld = on;
    };
    canvas.boidsGpu = {
      get count() {
        return boids.count;
      },
      get steps() {
        return boids.steps;
      },
      read: () => boids.read() ?? new Float32Array(0),
      advance: (steps: number, dt: number) => {
        for (let step = 0; step < Math.floor(steps); step += 1) {
          if (!boids.step(dt)) return;
        }
      },
      hold: held,
    };
  }

  private releaseBoids(): void {
    if (!this.boids) return;
    this.boids.releaseState();
    this.boidsKernel = null;
    this.boidsHeld = false;
    delete (this.gl.canvas as BoidsGpuDiagnosticCanvas).boidsGpu;
  }

  private drawGpuBoids(frame: RendererBackendFrame): void {
    const boids = this.boids;
    if (!boids || !boids.bindForPresentation()) return;
    const canvas = this.gl.canvas as HTMLCanvasElement;
    delete canvas.dataset.fractalRenderer;
    delete canvas.dataset.fractalSupersample;
    delete canvas.dataset.orbit3dSampler;
    delete canvas.dataset.orbit3dBoundaryDetail;
    canvas.dataset.simulationRenderer = "gpu-boids";
    this.setUniforms(
      frame.kernel,
      frame.colourOptions,
      frame.displayOptions,
      frame.mode,
      frame.params,
      frame.elapsedTime,
      frame.speedScale,
      frame.state,
      boids.meanDirection,
    );
    this.drawMappedState(frame.kernel, frame.mode, frame.displayOptions, frame.frameSeconds);
  }

  private supportsOrbit3d(mode: RenderMode, kernel: SimKernel): boolean {
    return (
      this.orbit3d?.available === true &&
      this.orbit3d.failed !== true &&
      mode === "orbit3d" &&
      isLogisticMandelbrotState(kernel)
    );
  }

  private isDeepMandelbrot({ mode, kernel, params }: RendererBackendFrame): boolean {
    return mode === "fractal" && this.supportsDeepMandelbrot && fractalKind(kernel) === 0 &&
      numericParam(params, "zoom", 1) > DIRECT_ZOOM_LIMIT;
  }

  private drawNavigableFractal(frame: RendererBackendFrame, navigation?: FractalNavigationFrame): void {
    const pass = navigation?.pass ?? "sample";
    const rect = containRect(this.displayWidth, this.displayHeight, this.gridWidth, this.gridHeight);
    const gpu = this.supportsDirectRendering("fractal", frame.kernel, frame.params);
    const mandelbrot = fractalKind(frame.kernel) === 0;
    const deep = this.isDeepMandelbrot(frame);
    const { width, height } = rect;
    const projection = this.fractalProjection(frame, width, height);
    const canvas = this.gl.canvas as HTMLCanvasElement;
    if (gpu) {
      canvas.dataset.fractalRenderer = deep ? "gpu-perturbation" : "gpu-fragment";
      canvas.dataset.fractalSupersample = "1.00";
    } else {
      delete canvas.dataset.fractalRenderer;
      delete canvas.dataset.fractalSupersample;
    }

    let sampled = false;
    if (pass === "sample" || !this.savedField || !this.savedProjection) {
      this.sampleTarget = gpu ? fractalSamplesPerPixel[detectDeviceTier()] : 0;
      const key = [frame.kernel.name, width, height, projection.exactX ?? projection.centerX,
        projection.exactY ?? projection.centerY, frame.params.zoom, projection.iterations,
        frame.params.cRe, frame.params.cIm, this.sampleTarget].join("|");
      if (!this.savedField || key !== this.sampleKey) {
        this.savedField = this.fractalField(this.savedField, width, height, mandelbrot && gpu && !deep);
        this.sampleFractalField(frame, this.savedField, width, height, { values: gpu ? undefined : frame.state });
        this.sampledDeepPoint = deep ? deepPoint(frame.params, width, height) : null;
        this.savedField.slopeSamples = 0;
        this.sampleKey = key;
        this.sampleCount = 1;
        sampled = true;
      }
      this.savedProjection = projection;
      this.useFill = false;
    }
    if (pass === "refine" && this.needsFractalRefinement() && this.fractalFenceReady()) {
      this.refineFractal(frame, width, height);
      sampled = true;
      navigation?.recordRefinement();
    }
    const saved = this.savedProjection;
    const sx = projection.spanX / saved.spanX;
    const sy = projection.spanY / saved.spanY;
    const dx = (projection.exactX !== undefined && saved.exactX !== undefined
      ? Number(decimal(projection.exactX - saved.exactX)) : projection.centerX - saved.centerX) / saved.spanX;
    const dy = (projection.exactY !== undefined && saved.exactY !== undefined
      ? Number(decimal(projection.exactY - saved.exactY)) : projection.centerY - saved.centerY) / saved.spanY;
    if (navigation?.pass === "move") {
      this.sampleTarget = 0;
      const left = 0.5 - (0.5 + dx) / sx;
      const right = 0.5 + (0.5 - dx) / sx;
      const bottom = 0.5 - (0.5 + dy) / sy;
      const top = 0.5 + (0.5 - dy) / sy;
      this.useFill = left > 0 || right < 1 || bottom > 0 || top < 1;
      if (this.useFill) {
        // GPU edges get one escape sample per display pixel. At depths that
        // need the double-precision kernel, bound the interactive fill cost.
        const fillScale = gpu ? 1 : Math.min(0.35, Math.sqrt(16384 / (rect.width * rect.height)));
        const fw = Math.max(1, Math.round(rect.width * fillScale));
        const fh = Math.max(1, Math.round(rect.height * fillScale));
        this.fillField = this.fractalField(this.fillField, fw, fh);
        const cpu = gpu ? undefined : navigation.sampleCpuFill(fw, fh);
        // Include the hidden neighbours needed for the slope filter when the
        // edge is lit, including when shading is switched mid-gesture.
        const padding = gpu ? 12 : 3;
        this.sampleFractalField(frame, this.fillField, width, height, {
          values: cpu, covered: [left + padding / fw, bottom + padding / fh, right - padding / fw, top - padding / fh],
        });
        this.fillField.slopeSamples = 0;
        if (fw < width || fh < height) navigation.countPreview();
      }
    }

    const aligned = sx === 1 && sy === 1 && dx === 0 && dy === 0;
    const bloom = bloomIntensityFor(frame.displayOptions);
    const directToCanvas = bloom === 0;
    if (!directToCanvas) this.ensureSceneTarget(width, height);
    const presenter = this.getFractalPresenter();
    const gl = this.gl;
    const shading = frame.fractalShading;
    const lit = gpu && shading?.shading === "lit";
    if (lit) {
      const slopes = this.fractalSlopes(this.savedField, saved.iterations, this.sampleCount);
      const fillSlopes = this.useFill && this.fillField
        ? this.fractalSlopes(this.fillField, projection.iterations, 1) : slopes;
      gl.activeTexture(gl.TEXTURE6);
      gl.bindTexture(gl.TEXTURE_2D, slopes);
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D, fillSlopes);
    }
    this.updateFractalPalette(frame.colourOptions);
    gl.bindFramebuffer(gl.FRAMEBUFFER, directToCanvas ? null : this.sceneFbo);
    if (directToCanvas) gl.viewport(rect.x, rect.y, rect.width, rect.height);
    else gl.viewport(0, 0, width, height);
    gl.useProgram(presenter.program);
    gl.bindVertexArray(presenter.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.savedField.texture);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.useFill && this.fillField ? this.fillField.texture : this.savedField.texture);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.fractalPaletteTexture);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.sampleLayers?.texture ?? null);
    gl.uniform1i(presenter.lit, lit ? 1 : 0);
    if (lit) {
      const angle = shading.lightAngle * Math.PI / 180;
      gl.uniform3f(presenter.light, Math.cos(angle) * Math.SQRT1_2, Math.sin(angle) * Math.SQRT1_2, Math.SQRT1_2);
      gl.uniform3f(presenter.material, shading.relief, shading.gloss, shading.texture);

      // Fix the lattice scale to the sampled view throughout a gesture. Reduce
      // the exact centre modulo the repeat period before narrowing it to float.
      const pixelSize = Math.max(Math.abs(saved.spanX) / width, Math.abs(saved.spanY) / height);
      const cell = 2 ** Math.ceil(Math.log2(4 * (pixelSize || 1)));
      const period = fixed(binaryDecimal(cell * 1024));
      const phase = (coordinate: bigint) => Number(decimal(coordinate % period)) / cell;
      gl.uniform4f(presenter.grainDomain, projection.spanX / cell, projection.spanY / cell,
        phase(projection.exactX ?? fixed(projection.centerX)), phase(projection.exactY ?? fixed(projection.centerY)));
    }
    gl.uniform1i(presenter.sampleCount, this.sampleCount);
    gl.uniform4f(presenter.transform, sx, sy, dx, dy);
    gl.uniform1i(presenter.hasFill, this.useFill ? 1 : 0);
    gl.uniform1i(presenter.nativeGrid, aligned ? 1 : 0);
    gl.uniform1f(presenter.iterationRatio, saved.iterations / projection.iterations);
    gl.uniform1f(presenter.phase, palettePhase(frame.params, frame.elapsedTime, frame.colourOptions, frame.speedScale));
    gl.uniform1f(presenter.modelPhase, numericParam(frame.params, "palettePhase", 0));
    gl.uniform1i(presenter.reverse, frame.colourOptions.paletteCycleReverse ? 1 : 0);
    gl.uniform1i(presenter.cyclic, isCyclic(frame.colourOptions.preset) ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (!directToCanvas && this.sceneTexture) this.present(rect, this.sceneTexture, bloom);
    if (this.sampleTarget > 0) {
      if (canvas.dataset.fractalSamples !== String(this.sampleCount)) canvas.dataset.fractalSamples = String(this.sampleCount);
    } else {
      delete canvas.dataset.fractalSamples;
    }
    if (sampled) {
      gl.deleteSync(this.deepFence);
      this.deepFence = deep ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (this.deepFence) gl.flush();
    }
  }

  private fractalProjection(frame: RendererBackendFrame, width: number, height: number): FractalProjection {
    const kind = fractalKind(frame.kernel);
    const slug = (["mandelbrot", "julia-set", "burning-ship"] as const)[kind];
    const zoom = numericParam(frame.params, "zoom", 1);
    const corner = complexAtPoint(slug, { zoom, centerX: 0, centerY: 0 },
      width, height, { x: width - 0.5, y: height - 0.5 });
    return {
      exactX: kind === 0 ? fixed(centreDecimal(frame.params, "centerX")) : undefined,
      exactY: kind === 0 ? fixed(centreDecimal(frame.params, "centerY")) : undefined,
      centerX: numericParam(frame.params, "centerX", kind === 0 ? -0.5 : 0),
      centerY: numericParam(frame.params, "centerY", 0),
      spanX: corner.x * 2,
      spanY: corner.y * 2,
      iterations: (kind === 0 ? mandelbrotIterationLimit : fractalIterationLimit)(numericParam(frame.params, "maxIterations", kind === 0 ? 128 : 180),
        zoom, frame.params.autoIterations !== false),
    };
  }

  private sampleFractalField(
    frame: RendererBackendFrame, field: FractalField | FractalSampleLayers, width: number, height: number,
    { values, offset, covered = [1, 1, 0, 0] }: {
      values?: Float32Array; offset?: readonly [number, number]; covered?: [number, number, number, number];
    },
  ): void {
    const gl = this.gl;
    if (values) {
      const bytes = new Uint8Array(values.length * 4);
      for (let i = 0; i < values.length; i++) {
        const value = Math.round(values[i] * 65535);
        bytes[4 * i] = value >>> 8;
        bytes[4 * i + 1] = value & 255;
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, field.texture);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, field.width, field.height, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      return;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, field.fbo);
    gl.viewport(0, 0, field.width, field.height);
    const params = frame.params;
    const kind = fractalKind(frame.kernel);
    const zoom = numericParam(params, "zoom", 1);
    const limit = (kind === 0 ? mandelbrotIterationLimit : fractalIterationLimit)(
      numericParam(params, "maxIterations", kind === 0 ? 128 : 180), zoom, params.autoIterations !== false);
    if (this.isDeepMandelbrot(frame)) {
      const shifted = offset ? jitterDeepCentre(params, width, height, offset) : params;
      this.deepMandelbrot ??= new DeepMandelbrot(gl, VERTEX_SHADER, this.quadBuffer);
      this.deepMandelbrot.draw(shifted, field.width, field.height, limit, covered);
      return;
    }
    const u = this.directField ??= this.createDirectFieldProgram();
    gl.useProgram(u.program);
    gl.bindVertexArray(u.vao);
    gl.uniform1i(u.kind, kind);
    gl.uniform2f(u.resolution, width, height);
    gl.uniform2f(u.center, numericParam(params, "centerX", kind === 0 ? -0.5 : 0), numericParam(params, "centerY", 0));
    gl.uniform2f(u.offset, offset?.[0] ?? 0, offset?.[1] ?? 0);
    gl.uniform4f(u.covered, ...covered);
    gl.uniform2f(u.juliaC, numericParam(params, "cRe", -0.74543), numericParam(params, "cIm", 0.11301));
    gl.uniform1f(u.zoom, zoom);
    gl.uniform1i(u.limit, limit);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private refineFractal(frame: RendererBackendFrame, width: number, height: number): void {
    if (this.sampleLayers?.width !== width || this.sampleLayers.height !== height ||
        this.sampleLayers.depth !== this.sampleTarget) {
      this.sampleLayers?.destroy();
      this.sampleLayers = new FractalSampleLayers(this.gl, width, height, this.sampleTarget);
    }
    // Replace the centred preview with the first two strata together. The
    // original field remains the exact grid exposed by escape().
    const first = this.sampleCount === 1 ? 0 : this.sampleCount;
    for (let i = first; i <= this.sampleCount; ++i) {
      this.sampleLayers.select(i);
      this.sampleFractalField(frame, this.sampleLayers, width, height, { offset: sampleOffset(i) });
    }
    this.sampleCount++;
  }

  private createDirectFieldProgram() {
    const gl = this.gl;
    const program = createProgram(gl, VERTEX_SHADER, FRACTAL_FIELD_SHADER);
    const uniform = (name: string) => mustCreate(gl.getUniformLocation(program, name), name);
    return {
      program, vao: this.createQuadVao(program), resolution: uniform("u_resolution"),
      zoom: uniform("u_zoom"), center: uniform("u_center"), limit: uniform("u_maxIterations"),
      kind: uniform("u_kind"), juliaC: uniform("u_juliaC"), offset: uniform("u_offset"), covered: uniform("u_covered"),
    };
  }

  fractalSettled(): boolean {
    return !this.needsFractalRefinement() && this.fractalFenceReady();
  }

  needsFractalRefinement(): boolean {
    return this.sampleCount < this.sampleTarget;
  }

  private fractalFenceReady(): boolean {
    if (!this.deepFence) return true;
    const gl = this.gl;
    if (gl.clientWaitSync(this.deepFence, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
    gl.deleteSync(this.deepFence);
    this.deepFence = null;
    return true;
  }

  escapeFrame(): EscapeFrame | null {
    const field = this.savedField;
    if (!field || !this.savedProjection || (!field.points && !this.sampledDeepPoint)) return null;
    const gl = this.gl;
    const { width, height } = field;
    const cells = width * height;
    const previous = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, field.fbo);
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    const pixels = new Uint8Array(cells * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const iterations = new Int16Array(cells);
    const index = (x: number, y: number) => (height - 1 - y) * width + x;
    for (let y = 0; y < height; y++) {
      for (let x = 0, i = 4 * index(0, y); x < width; x++, i += 4) {
        iterations[y * width + x] = (pixels[i + 2] * 256 + pixels[i + 3]) || -1;
      }
    }
    let point = this.sampledDeepPoint;
    if (field.points) {
      // Capture the actual direct shader results, including ANGLE interpolation
      // and fused arithmetic. Reconstructing those in JS loses occasional ulps.
      gl.readBuffer(gl.COLOR_ATTACHMENT1);
      const rg = gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_FORMAT) === gl.RG_INTEGER;
      const stride = rg ? 2 : 4;
      const bits = new Uint32Array(cells * stride);
      gl.readPixels(0, 0, width, height, rg ? gl.RG_INTEGER : gl.RGBA_INTEGER, gl.UNSIGNED_INT, bits);
      const coords = new Float32Array(bits.buffer);
      point = (x, y) => {
        const i = stride * index(x, y);
        return { re: binaryDecimal(coords[i]), im: binaryDecimal(coords[i + 1]) };
      };
      gl.readBuffer(gl.COLOR_ATTACHMENT0);
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, previous);
    return { width, height, maxIterations: this.savedProjection.iterations, iterations, point: point! };
  }

  private fractalField(field: FractalField | null, width: number, height: number, recordPoints = false): FractalField {
    if (field && field.width === width && field.height === height && !!field.points === recordPoints) return field;
    this.releaseFractalField(field);
    const [texture, fbo] = this.createRenderTarget(width, height);
    if (!recordPoints) return { texture, fbo, width, height };
    const gl = this.gl;
    const points = mustCreate(gl.createTexture(), "sampled Mandelbrot coordinates");
    gl.bindTexture(gl.TEXTURE_2D, points);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG32UI, width, height);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, points, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    return { texture, fbo, width, height, points };
  }

  private releaseFractalField(field: FractalField | null): void {
    if (!field) return;
    this.releaseFractalField(field.slopes ?? null);
    if (field.points) this.gl.deleteTexture(field.points);
    this.gl.deleteTexture(field.texture);
    this.gl.deleteFramebuffer(field.fbo);
  }

  private createReliefPrograms() {
    const gl = this.gl;
    const height = createProgram(gl, VERTEX_SHADER, FRACTAL_HEIGHT_SHADER);
    gl.useProgram(height);
    gl.uniform1i(gl.getUniformLocation(height, "u_field"), 0);
    gl.uniform1i(gl.getUniformLocation(height, "u_layers"), 5);
    const slope = createProgram(gl, VERTEX_SHADER, FRACTAL_SLOPE_SHADER);
    gl.useProgram(slope);
    gl.uniform1i(gl.getUniformLocation(slope, "u_height"), 0);
    return {
      height, heightVao: this.createQuadVao(height), count: gl.getUniformLocation(height, "u_count"),
      heightIterations: gl.getUniformLocation(height, "u_iterations"),
      slope, slopeVao: this.createQuadVao(slope), slopeIterations: gl.getUniformLocation(slope, "u_iterations"),
    };
  }

  private fractalSlopes(field: FractalField, iterations: number, count: number): WebGLTexture {
    if (field.slopes && field.slopeSamples === count) return field.slopes.texture;
    const gl = this.gl;
    const programs = this.reliefPrograms ??= this.createReliefPrograms();
    const width = Math.ceil(field.width / 2);
    const height = Math.ceil(field.height / 2);
    this.reliefHeight = this.fractalField(this.reliefHeight, width, height);
    field.slopes = this.fractalField(field.slopes ?? null, width, height);

    gl.viewport(0, 0, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.reliefHeight.fbo);
    gl.useProgram(programs.height);
    gl.bindVertexArray(programs.heightVao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, field.texture);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.sampleLayers?.texture ?? null);
    gl.uniform1i(programs.count, count);
    gl.uniform1f(programs.heightIterations, iterations);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.bindFramebuffer(gl.FRAMEBUFFER, field.slopes.fbo);
    gl.useProgram(programs.slope);
    gl.bindVertexArray(programs.slopeVao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.reliefHeight.texture);
    gl.uniform1f(programs.slopeIterations, iterations);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    field.slopeSamples = count;
    return field.slopes.texture;
  }

  private getFractalPresenter() {
    if (this.fractalPresenter) return this.fractalPresenter;
    const gl = this.gl;
    const program = createProgram(gl, VERTEX_SHADER, FRACTAL_PRESENT_SHADER);
    const uniform = (name: string) => mustCreate(gl.getUniformLocation(program, name), name);
    gl.useProgram(program);
    gl.uniform1i(uniform("u_field"), 0);
    gl.uniform1i(uniform("u_fill"), 2);
    gl.uniform1i(uniform("u_slope"), 6);
    gl.uniform1i(uniform("u_fillSlope"), 7);
    gl.uniform1i(uniform("u_layers"), 5);
    gl.uniform1i(uniform("u_palette"), 3);
    this.fractalPresenter = {
      program, vao: this.createQuadVao(program),
      transform: uniform("u_transform"), iterationRatio: uniform("u_iterationRatio"),
      nativeGrid: uniform("u_nativeGrid"), hasFill: uniform("u_hasFill"),
      lit: uniform("u_lit"), light: uniform("u_light"), material: uniform("u_material"),
      grainDomain: uniform("u_grainDomain"),
      sampleCount: uniform("u_sampleCount"),
      phase: uniform("u_palettePhase"), modelPhase: uniform("u_modelPhase"),
      reverse: uniform("u_paletteReverse"), cyclic: uniform("u_paletteCyclic"),
    };
    return this.fractalPresenter;
  }

  private fractalDimensions() {
    const rect = containRect(
      this.displayWidth,
      this.displayHeight,
      this.gridWidth,
      this.gridHeight,
    );
    const basePixels = Math.max(1, rect.width * rect.height);
    const qualityScale = Math.min(
      1,
      this.gridWidth / Math.max(1, this.displayWidth),
      this.gridHeight / Math.max(1, this.displayHeight),
    );
    const scale =
      qualityScale < 0.99
        ? Math.max(0.2, qualityScale)
        : Math.max(
            1,
            Math.min(
              1.5,
              this.maxTextureSize / Math.max(rect.width, rect.height),
              Math.sqrt(8_388_608 / basePixels),
            ),
          );
    const renderWidth = Math.max(1, Math.round(rect.width * scale));
    const renderHeight = Math.max(1, Math.round(rect.height * scale));
    return { rect, scale, renderWidth, renderHeight };
  }

  private drawGpuFractal(frame: RendererBackendFrame): void {
    const { rect, scale, renderWidth, renderHeight } = this.fractalDimensions();
    this.ensureSceneTarget(renderWidth, renderHeight);
    if (!this.sceneTexture || !this.sceneFbo) return;

    const canvas = this.gl.canvas as HTMLCanvasElement;
    delete canvas.dataset.orbit3dSampler;
    delete canvas.dataset.orbit3dBoundaryDetail;
    canvas.dataset.fractalRenderer = "gpu-fragment";
    canvas.dataset.fractalSupersample = scale.toFixed(2);

    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFbo);
    gl.viewport(0, 0, renderWidth, renderHeight);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.setFractalUniforms(frame, renderWidth, renderHeight);
    gl.useProgram(this.fractalProgram);
    gl.bindVertexArray(this.fractalVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.present(
      rect,
      this.sceneTexture,
      bloomIntensityFor(frame.displayOptions),
    );
  }

  private setFractalUniforms(
    frame: RendererBackendFrame,
    width: number,
    height: number,
  ): void {
    const gl = this.gl;
    const kind = fractalKind(frame.kernel);
    const params = frame.params;
    const zoom = Math.max(0.25, numericParam(params, "zoom", 1));
    const fallbackCenterX = kind === 0 ? -0.5 : 0;
    const baseIterations = numericParam(
      params,
      "maxIterations",
      kind === 0 ? 128 : 180,
    );
    const maxIterations = fractalIterationLimit(
      baseIterations,
      zoom,
      params.autoIterations !== false,
    );

    this.updateFractalPalette(frame.colourOptions);
    gl.useProgram(this.fractalProgram);
    gl.uniform1i(this.fractalUniforms.kind, kind);
    gl.uniform2f(this.fractalUniforms.resolution, width, height);
    gl.uniform2f(
      this.fractalUniforms.center,
      numericParam(params, "centerX", fallbackCenterX),
      numericParam(params, "centerY", 0),
    );
    gl.uniform1f(this.fractalUniforms.zoom, zoom);
    gl.uniform1i(this.fractalUniforms.maxIterations, maxIterations);
    gl.uniform2f(
      this.fractalUniforms.juliaC,
      numericParam(params, "cRe", -0.74543),
      numericParam(params, "cIm", 0.11301),
    );
    gl.uniform1f(
      this.fractalUniforms.modelPhase,
      numericParam(params, "palettePhase", 0),
    );
    gl.uniform1f(
      this.fractalUniforms.palettePhase,
      palettePhase(
        params,
        frame.elapsedTime,
        frame.colourOptions,
        frame.speedScale,
      ),
    );
    gl.uniform1i(
      this.fractalUniforms.paletteReverse,
      frame.colourOptions.paletteCycleReverse ? 1 : 0,
    );
    gl.uniform1i(
      this.fractalUniforms.paletteCyclic,
      isCyclic(frame.colourOptions.preset) ? 1 : 0,
    );
    gl.uniform1i(this.fractalUniforms.escapeMaskOutput, 0);
  }

  private updateFractalPalette(options: ColourMapOptions): void {
    const key = [
      options.preset,
      options.invert ? 1 : 0,
      options.gamma,
      options.contrast,
      options.steps,
    ].join(":");
    if (key === this.fractalPaletteKey) return;
    this.fractalPaletteKey = key;
    const mapper = buildMapper(1, [[0, 1]], {
      ...options,
      paletteCycleReverse: false,
    });
    const sample = new Float32Array(1);
    for (let index = 0; index < 256; index += 1) {
      sample[0] = index / 255;
      const [r, g, b] = mapper(sample, 0);
      const offset = index * 4;
      this.fractalPaletteData[offset] = r;
      this.fractalPaletteData[offset + 1] = g;
      this.fractalPaletteData[offset + 2] = b;
      this.fractalPaletteData[offset + 3] = 255;
    }
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.fractalPaletteTexture);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      256,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      this.fractalPaletteData,
    );
  }

  /**
   * Accumulate-and-fade: previous frame is faded toward the background into
   * the write target, the current frame is alpha-blended on top (the main
   * shader emits per-fragment alpha in trail mode). Ping-pong avoids sampling
   * a texture while rendering into it. Returns the accumulated scene texture.
   */
  private renderTrailScene(
    rect: { x: number; y: number; width: number; height: number },
    fade: number,
    bg: [number, number, number],
  ): WebGLTexture | null {
    const gl = this.gl;
    this.ensureTrailTargets(rect.width, rect.height, bg);
    const textures = this.trailTextures;
    const fbos = this.trailFbos;
    if (!textures || !fbos) return null;

    const read = this.trailIndex;
    const write = 1 - this.trailIndex;

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbos[write]);
    gl.viewport(0, 0, this.trailWidth, this.trailHeight);
    gl.useProgram(this.postProgram);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, textures[read]);
    gl.uniform1i(this.postUniforms.tex, 1);
    gl.uniform1f(this.postUniforms.mix, fade);
    gl.uniform3f(this.postUniforms.bg, bg[0], bg[1], bg[2]);
    gl.bindVertexArray(this.postVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(
      gl.SRC_ALPHA,
      gl.ONE_MINUS_SRC_ALPHA,
      gl.ONE,
      gl.ONE_MINUS_SRC_ALPHA,
    );
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND);

    this.trailIndex = write;
    return textures[write];
  }

  /** Render the main shader into the offscreen scene texture (bloom input). */
  private renderPlainScene(
    rect: { x: number; y: number; width: number; height: number },
    overlay?: () => void,
  ): WebGLTexture | null {
    const gl = this.gl;
    this.ensureSceneTarget(rect.width, rect.height);
    if (!this.sceneTexture || !this.sceneFbo) return null;

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFbo);
    gl.viewport(0, 0, this.sceneWidth, this.sceneHeight);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    overlay?.();
    return this.sceneTexture;
  }

  /** Letterbox the scene texture onto the canvas, adding bloom when enabled. */
  private present(
    rect: { x: number; y: number; width: number; height: number },
    sceneTexture: WebGLTexture,
    bloom: number,
  ): void {
    const gl = this.gl;
    const bloomTexture =
      bloom > 0
        ? this.renderBloomTexture(sceneTexture, rect.width, rect.height)
        : null;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.displayWidth, this.displayHeight);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.viewport(rect.x, rect.y, rect.width, rect.height);

    if (bloomTexture) {
      gl.useProgram(this.compositeProgram);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, sceneTexture);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, bloomTexture);
      gl.uniform1f(this.compositeIntensity, bloom);
      gl.bindVertexArray(this.compositeVao);
    } else {
      gl.useProgram(this.postProgram);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, sceneTexture);
      gl.uniform1i(this.postUniforms.tex, 1);
      gl.uniform1f(this.postUniforms.mix, 1);
      gl.bindVertexArray(this.postVao);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /**
   * Threshold-extract the scene into a half-resolution target, then blur it
   * with a separable gaussian (horizontal, then vertical). Returns the
   * blurred bright-pass texture.
   */
  private renderBloomTexture(
    sceneTexture: WebGLTexture,
    sceneWidth: number,
    sceneHeight: number,
  ): WebGLTexture | null {
    const gl = this.gl;
    this.ensureBloomTargets(
      Math.max(1, Math.floor(sceneWidth / 2)),
      Math.max(1, Math.floor(sceneHeight / 2)),
    );
    const textures = this.bloomTextures;
    const fbos = this.bloomFbos;
    if (!textures || !fbos) return null;

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbos[0]);
    gl.viewport(0, 0, this.bloomWidth, this.bloomHeight);
    gl.useProgram(this.extractProgram);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, sceneTexture);
    gl.uniform1f(this.extractThreshold, 0.6);
    gl.bindVertexArray(this.extractVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.useProgram(this.blurProgram);
    gl.bindVertexArray(this.blurVao);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbos[1]);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, textures[0]);
    gl.uniform2f(this.blurDirection, 1 / this.bloomWidth, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbos[0]);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, textures[1]);
    gl.uniform2f(this.blurDirection, 0, 1 / this.bloomHeight);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    return textures[0];
  }

  /** (Re)allocate the ping-pong accumulation targets; clears trails on resize. */
  private ensureTrailTargets(
    width: number,
    height: number,
    bg: [number, number, number],
  ): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    if (this.trailTextures && this.trailWidth === w && this.trailHeight === h) {
      return;
    }

    const gl = this.gl;
    this.releaseTrailTargets();
    this.trailWidth = w;
    this.trailHeight = h;

    const clearToBg = (fbo: WebGLFramebuffer): void => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.clearColor(bg[0], bg[1], bg[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    };

    const [texA, fboA] = this.createRenderTarget(w, h);
    const [texB, fboB] = this.createRenderTarget(w, h);
    clearToBg(fboA);
    clearToBg(fboB);
    this.trailTextures = [texA, texB];
    this.trailFbos = [fboA, fboB];
    this.trailIndex = 0;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clearColor(0, 0, 0, 1);
  }

  /** (Re)allocate the offscreen scene target used as the bloom input. */
  private ensureSceneTarget(width: number, height: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    if (this.sceneTexture && this.sceneWidth === w && this.sceneHeight === h) {
      return;
    }

    this.releaseSceneTarget();
    const [texture, fbo] = this.createRenderTarget(w, h);
    this.sceneTexture = texture;
    this.sceneFbo = fbo;
    this.sceneWidth = w;
    this.sceneHeight = h;
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
  }

  /** (Re)allocate the half-resolution bloom ping-pong targets. */
  private ensureBloomTargets(width: number, height: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    if (this.bloomTextures && this.bloomWidth === w && this.bloomHeight === h) {
      return;
    }

    this.releaseBloomTargets();
    const [texA, fboA] = this.createRenderTarget(w, h);
    const [texB, fboB] = this.createRenderTarget(w, h);
    this.bloomTextures = [texA, texB];
    this.bloomFbos = [fboA, fboB];
    this.bloomWidth = w;
    this.bloomHeight = h;
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
  }

  private createRenderTarget(
    width: number,
    height: number,
  ): [WebGLTexture, WebGLFramebuffer] {
    const gl = this.gl;
    const texture = mustCreate(gl.createTexture(), "render target texture");
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

    const fbo = mustCreate(gl.createFramebuffer(), "render target framebuffer");
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return [texture, fbo];
  }

  private releaseTrailTargets(): void {
    const gl = this.gl;
    if (this.trailTextures) {
      gl.deleteTexture(this.trailTextures[0]);
      gl.deleteTexture(this.trailTextures[1]);
      this.trailTextures = null;
    }
    if (this.trailFbos) {
      gl.deleteFramebuffer(this.trailFbos[0]);
      gl.deleteFramebuffer(this.trailFbos[1]);
      this.trailFbos = null;
    }
    this.trailWidth = 0;
    this.trailHeight = 0;
  }

  private releaseSceneTarget(): void {
    const gl = this.gl;
    if (this.sceneTexture) {
      gl.deleteTexture(this.sceneTexture);
      this.sceneTexture = null;
    }
    if (this.sceneFbo) {
      gl.deleteFramebuffer(this.sceneFbo);
      this.sceneFbo = null;
    }
    this.sceneWidth = 0;
    this.sceneHeight = 0;
  }

  private releaseBloomTargets(): void {
    const gl = this.gl;
    if (this.bloomTextures) {
      gl.deleteTexture(this.bloomTextures[0]);
      gl.deleteTexture(this.bloomTextures[1]);
      this.bloomTextures = null;
    }
    if (this.bloomFbos) {
      gl.deleteFramebuffer(this.bloomFbos[0]);
      gl.deleteFramebuffer(this.bloomFbos[1]);
      this.bloomFbos = null;
    }
    this.bloomWidth = 0;
    this.bloomHeight = 0;
  }

  destroy(): void {
    const gl = this.gl;
    this.releaseTrailTargets();
    this.releaseSceneTarget();
    this.releaseBloomTargets();
    for (const field of this.fieldEngines) {
      field.release();
      field.engine?.destroy();
    }
    this.releaseBoids();
    this.sorting?.destroy();
    this.boids?.destroy();
    this.pictureNetwork?.destroy();
    this.pictureNetwork = null;
    this.orbit3d?.destroy();
    if (this.orbit3dGroundTexture) gl.deleteTexture(this.orbit3dGroundTexture);
    if (this.orbit3dInteriorDistanceTexture) gl.deleteTexture(this.orbit3dInteriorDistanceTexture);
    if (this.orbit3dGroundFbo) gl.deleteFramebuffer(this.orbit3dGroundFbo);
    this.releaseOrbit3dAttractionField();
    (gl.canvas as Orbit3DDiagnosticCanvas).orbit3dAttractionField = null;
    gl.deleteTexture(this.texture);
    gl.deleteSync(this.deepFence);
    this.deepMandelbrot?.destroy();
    if (this.directField) {
      gl.deleteVertexArray(this.directField.vao);
      gl.deleteProgram(this.directField.program);
    }
    if (this.reliefPrograms) {
      gl.deleteProgram(this.reliefPrograms.height);
      gl.deleteVertexArray(this.reliefPrograms.heightVao);
      gl.deleteProgram(this.reliefPrograms.slope);
      gl.deleteVertexArray(this.reliefPrograms.slopeVao);
    }
    this.releaseFractalField(this.reliefHeight);
    this.releaseFractalField(this.savedField);
    this.sampleLayers?.destroy();
    delete (gl.canvas as HTMLCanvasElement).dataset.fractalSamples;
    this.releaseFractalField(this.fillField);
    if (this.fractalPresenter) {
      gl.deleteProgram(this.fractalPresenter.program);
      gl.deleteVertexArray(this.fractalPresenter.vao);
    }
    gl.deleteTexture(this.fractalPaletteTexture);
    gl.deleteVertexArray(this.vao);
    gl.deleteVertexArray(this.fractalVao);
    gl.deleteVertexArray(this.postVao);
    gl.deleteVertexArray(this.extractVao);
    gl.deleteVertexArray(this.blurVao);
    gl.deleteVertexArray(this.compositeVao);
    gl.deleteBuffer(this.quadBuffer);
    gl.deleteProgram(this.program);
    gl.deleteProgram(this.fractalProgram);
    gl.deleteProgram(this.postProgram);
    gl.deleteProgram(this.extractProgram);
    gl.deleteProgram(this.blurProgram);
    gl.deleteProgram(this.compositeProgram);
  }

  private getUniformLocations(): UniformLocations {
    return {
      sourceSize: mustCreate(
        this.gl.getUniformLocation(this.program, "u_sourceSize"),
        "u_sourceSize uniform",
      ),
      channelCount: mustCreate(
        this.gl.getUniformLocation(this.program, "u_channelCount"),
        "u_channelCount uniform",
      ),
      ranges: mustCreate(
        this.gl.getUniformLocation(this.program, "u_ranges"),
        "u_ranges uniform",
      ),
      preset: mustCreate(
        this.gl.getUniformLocation(this.program, "u_preset"),
        "u_preset uniform",
      ),
      invert: mustCreate(
        this.gl.getUniformLocation(this.program, "u_invert"),
        "u_invert uniform",
      ),
      gamma: mustCreate(
        this.gl.getUniformLocation(this.program, "u_gamma"),
        "u_gamma uniform",
      ),
      contrast: mustCreate(
        this.gl.getUniformLocation(this.program, "u_contrast"),
        "u_contrast uniform",
      ),
      paletteCycleReverse: mustCreate(
        this.gl.getUniformLocation(this.program, "u_paletteCycleReverse"),
        "u_paletteCycleReverse uniform",
      ),
      paletteCyclic: mustCreate(
        this.gl.getUniformLocation(this.program, "u_paletteCyclic"),
        "u_paletteCyclic uniform",
      ),
      steps: mustCreate(
        this.gl.getUniformLocation(this.program, "u_steps"),
        "u_steps uniform",
      ),
      heightMapping: mustCreate(
        this.gl.getUniformLocation(this.program, "u_heightMapping"),
        "u_heightMapping uniform",
      ),
      avalancheGlow: mustCreate(
        this.gl.getUniformLocation(this.program, "u_avalancheGlow"),
        "u_avalancheGlow uniform",
      ),
      smoothSampling: mustCreate(
        this.gl.getUniformLocation(this.program, "u_smoothSampling"),
        "u_smoothSampling uniform",
      ),
      circularPhase: mustCreate(
        this.gl.getUniformLocation(this.program, "u_circularPhase"),
        "u_circularPhase uniform",
      ),
      palettePhase: mustCreate(
        this.gl.getUniformLocation(this.program, "u_palettePhase"),
        "u_palettePhase uniform",
      ),
      boidsGlyph: mustCreate(
        this.gl.getUniformLocation(this.program, "u_boidsGlyph"),
        "u_boidsGlyph uniform",
      ),
      boidsGlyphRadius: mustCreate(
        this.gl.getUniformLocation(this.program, "u_boidsGlyphRadius"),
        "u_boidsGlyphRadius uniform",
      ),
      particleGlyph: mustCreate(
        this.gl.getUniformLocation(this.program, "u_particleGlyph"),
        "u_particleGlyph uniform",
      ),
      particleGlyphRadius: mustCreate(
        this.gl.getUniformLocation(this.program, "u_particleGlyphRadius"),
        "u_particleGlyphRadius uniform",
      ),
      boidsMeanDir: mustCreate(
        this.gl.getUniformLocation(this.program, "u_boidsMeanDir"),
        "u_boidsMeanDir uniform",
      ),
      trailMode: mustCreate(
        this.gl.getUniformLocation(this.program, "u_trailMode"),
        "u_trailMode uniform",
      ),
      streamerMode: mustCreate(
        this.gl.getUniformLocation(this.program, "u_streamerMode"),
        "u_streamerMode uniform",
      ),
      streamerWidth: mustCreate(
        this.gl.getUniformLocation(this.program, "u_streamerWidth"),
        "u_streamerWidth uniform",
      ),
    };
  }

  private getPostUniformLocations(): PostUniformLocations {
    return {
      tex: mustCreate(
        this.gl.getUniformLocation(this.postProgram, "u_tex"),
        "u_tex uniform",
      ),
      mix: mustCreate(
        this.gl.getUniformLocation(this.postProgram, "u_mix"),
        "u_mix uniform",
      ),
      bg: mustCreate(
        this.gl.getUniformLocation(this.postProgram, "u_bg"),
        "u_bg uniform",
      ),
    };
  }

  private getFractalUniformLocations(): FractalUniformLocations {
    const uniform = (name: string): WebGLUniformLocation =>
      mustCreate(
        this.gl.getUniformLocation(this.fractalProgram, name),
        `${name} uniform`,
      );
    return {
      writeField: uniform("u_writeField"),
      covered: uniform("u_covered"),
      kind: uniform("u_kind"),
      resolution: uniform("u_resolution"),
      center: uniform("u_center"),
      zoom: uniform("u_zoom"),
      maxIterations: uniform("u_maxIterations"),
      juliaC: uniform("u_juliaC"),
      modelPhase: uniform("u_modelPhase"),
      palettePhase: uniform("u_palettePhase"),
      paletteReverse: uniform("u_paletteReverse"),
      paletteCyclic: uniform("u_paletteCyclic"),
      escapeMaskOutput: uniform("u_escapeMaskOutput"),
    };
  }

  private createQuadVao(program: WebGLProgram): WebGLVertexArrayObject {
    return createQuadVao(this.gl, program, this.quadBuffer);
  }

  private configureTexture(channelCount: number): void {
    const nextFormat = textureFormatFor(this.gl, channelCount);
    const sameFormat =
      this.textureFormat?.internalFormat === nextFormat.internalFormat &&
      this.textureFormat?.format === nextFormat.format &&
      this.textureFormat?.channels === nextFormat.channels &&
      this.textureFormat?.packed === nextFormat.packed &&
      this.textureWidth === this.gridWidth &&
      this.textureHeight === this.gridHeight;

    if (sameFormat) return;

    this.textureFormat = nextFormat;
    this.textureWidth = this.gridWidth;
    this.textureHeight = this.gridHeight;
    this.uploadBuffer =
      nextFormat.packed || nextFormat.channels === 4
        ? new Float32Array(this.gridWidth * this.gridHeight * 4)
        : null;

    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      nextFormat.internalFormat,
      this.gridWidth,
      this.gridHeight,
      0,
      nextFormat.format,
      gl.FLOAT,
      null,
    );
  }

  private uploadState(state: Float32Array, channelCount: number): void {
    const gl = this.gl;
    const format = this.textureFormat;
    if (!format) return;

    let upload: Float32Array = state;
    if (format.packed || (format.channels === 4 && channelCount !== 4)) {
      upload = this.packRgba(state, channelCount);
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      this.gridWidth,
      this.gridHeight,
      format.format,
      gl.FLOAT,
      upload,
    );
  }

  private packRgba(state: Float32Array, channelCount: number): Float32Array {
    if (!this.uploadBuffer || this.uploadBuffer.length !== this.gridWidth * this.gridHeight * 4) {
      this.uploadBuffer = new Float32Array(this.gridWidth * this.gridHeight * 4);
    }

    const out = this.uploadBuffer;
    for (let cell = 0; cell < this.gridWidth * this.gridHeight; cell += 1) {
      const src = cell * channelCount;
      const dst = cell * 4;
      out[dst] = state[src] ?? 0;
      out[dst + 1] = channelCount > 1 ? state[src + 1] : 0;
      out[dst + 2] = channelCount > 2 ? state[src + 2] : 0;
      out[dst + 3] = channelCount > 3 ? state[src + 3] : 0;
    }
    return out;
  }

  private setUniforms(
    kernel: SimKernel,
    colourOptions: ColourMapOptions,
    displayOptions: DisplayOptions,
    mode: RenderMode,
    params: Record<string, number | boolean | string>,
    elapsedTime: number,
    speedScale: number,
    state: Float32Array,
    boidsMeanDir?: readonly [number, number],
  ): void {
    const gl = this.gl;
    const ranges = new Float32Array(8);
    for (let i = 0; i < 4; i += 1) {
      const [min, max] = kernel.channelRanges[i] ?? [0, 1];
      ranges[i * 2] = min;
      ranges[i * 2 + 1] = max;
    }

    gl.useProgram(this.program);
    gl.uniform2f(this.uniforms.sourceSize, this.gridWidth, this.gridHeight);
    gl.uniform1i(this.uniforms.channelCount, Math.min(4, kernel.channelCount));
    gl.uniform2fv(this.uniforms.ranges, ranges);
    gl.uniform1i(this.uniforms.preset, presetIndex(colourOptions.preset));
    gl.uniform1i(this.uniforms.invert, colourOptions.invert ? 1 : 0);
    gl.uniform1f(this.uniforms.gamma, colourOptions.gamma);
    gl.uniform1f(this.uniforms.contrast, colourOptions.contrast);
    gl.uniform1i(
      this.uniforms.paletteCycleReverse,
      colourOptions.paletteCycleReverse ? 1 : 0,
    );
    gl.uniform1i(this.uniforms.paletteCyclic, isCyclic(colourOptions.preset) ? 1 : 0);
    gl.uniform1i(this.uniforms.steps, Math.max(0, Math.floor(colourOptions.steps || 0)));
    gl.uniform1i(
      this.uniforms.heightMapping,
      channelMappingFor(kernel) === "height" ? 1 : 0,
    );
    gl.uniform1i(this.uniforms.avalancheGlow, colourOptions.avalancheGlow ? 1 : 0);
    gl.uniform1i(this.uniforms.smoothSampling, shouldSmoothSample(mode) ? 1 : 0);
    gl.uniform1i(this.uniforms.circularPhase, isCircularPhaseState(kernel) ? 1 : 0);
    gl.uniform1f(
      this.uniforms.palettePhase,
      mode === "fractal"
        ? palettePhase(params, elapsedTime, colourOptions, speedScale)
        : 0,
    );
    gl.uniform1i(this.uniforms.boidsGlyph, isBoidsState(kernel) ? 1 : 0);
    gl.uniform1f(this.uniforms.boidsGlyphRadius, boidsGlyphRadius(params, displayOptions));
    gl.uniform1i(this.uniforms.particleGlyph, isParticleLifeState(kernel) ? 1 : 0);
    gl.uniform1f(
      this.uniforms.particleGlyphRadius,
      particleGlyphRadius(params, displayOptions),
    );
    gl.uniform1i(this.uniforms.trailMode, trailFadeFor(mode, displayOptions) > 0 ? 1 : 0);
    gl.uniform1i(this.uniforms.streamerMode, isAttractorState(kernel) ? 1 : 0);
    gl.uniform1f(this.uniforms.streamerWidth, numericParam(params, "ribbonWidth", 2.1));
    const meanDir = !isBoidsState(kernel)
      ? [0, 0]
      : boidsMeanDir ??
        boidsMeanDirection(state, kernel.channelCount, this.gridWidth * this.gridHeight);
    gl.uniform2f(this.uniforms.boidsMeanDir, meanDir[0], meanDir[1]);
  }
}

export interface WebGLRendererOptions {
  selfSortingGpu?: boolean;
  /** Keep Boids on its CPU kernel, for one-shot stills drawn from the kernel's own state. */
  boidsOnCpu?: boolean;
}

export function createWebGLRendererBackend(
  canvas: HTMLCanvasElement,
  options: WebGLRendererOptions = {},
): WebGLRendererBackend | null {
  const probe = document.createElement("canvas");
  if (!probe.getContext("webgl2")) {
    console.warn("WebGL2 renderer unavailable; falling back to Canvas 2D.");
    return null;
  }
  return new WebGLRendererBackend(canvas, options);
}

function textureFormatFor(
  gl: WebGL2RenderingContext,
  channelCount: number,
): TextureFormat {
  if (channelCount <= 1) {
    return {
      internalFormat: gl.R32F,
      format: gl.RED,
      channels: 1,
      packed: false,
    };
  }

  if (channelCount === 2) {
    return {
      internalFormat: gl.RG32F,
      format: gl.RG,
      channels: 2,
      packed: false,
    };
  }

  return {
    internalFormat: gl.RGBA32F,
    format: gl.RGBA,
    channels: 4,
    packed: channelCount !== 4,
  };
}

function presetIndex(preset: ColourPreset): number {
  switch (preset) {
    case "viridis":
      return 0;
    case "plasma":
      return 1;
    case "inferno":
      return 2;
    case "ice":
      return 3;
    case "amber":
      return 4;
    case "binary":
      return 5;
    case "chemical":
      return 6;
    case "rgb":
      return 7;
    case "brian":
      return 8;
    case "magma":
      return 9;
    case "turbo":
      return 10;
    case "twilight":
      return 11;
    case "phase":
      return 12;
    case "sand":
      return 13;
    case "lyapunov":
      return 14;
    case "rosewood":
      return 15;
    case "dusk":
      return 16;
    case "verdigris":
      return 17;
    case "magma-cyclic":
      return 18;
    case "sandpile-classic":
      return 19;
    case "sandpile-sunflower":
      return 20;
  }
}

function shouldSmoothSample(mode: RenderMode): boolean {
  return (
    mode === "field" ||
    mode === "smooth" ||
    mode === "fractal" ||
    mode === "orbit3d"
  );
}

/** Effective bloom intensity, clamped to [0, 1]. 0 disables the post-pass. */
function bloomIntensityFor(displayOptions: DisplayOptions): number {
  const bloom = displayOptions.bloom;
  if (typeof bloom !== "number" || !Number.isFinite(bloom) || bloom <= 0) return 0;
  return Math.min(1, bloom);
}

/** Trail background: the boids glyph path paints its own dark blue; else black. */
function backgroundFor(kernel: SimKernel): [number, number, number] {
  if (isBoidsState(kernel)) {
    return [5 / 255, 8 / 255, 18 / 255];
  }
  return [0, 0, 0];
}

function isBoidsState(kernel: SimKernel): boolean {
  return (
    kernel.name === "Boids" &&
    kernel.channelCount >= 4 &&
    kernel.channelLabels[2] === "Velocity X" &&
    kernel.channelLabels[3] === "Velocity Y"
  );
}

function isParticleLifeState(kernel: SimKernel): boolean {
  return (
    kernel.name === "Particle Life" &&
    kernel.channelCount === 3 &&
    kernel.channelLabels[0] === "Red" &&
    kernel.channelLabels[1] === "Green" &&
    kernel.channelLabels[2] === "Blue"
  );
}

function isAttractorState(kernel: SimKernel): boolean {
  return kernel.name === "Strange Attractor" && kernel.channelLabels[0] === "Density";
}

function isKuramotoState(kernel: SimKernel): boolean {
  return (
    kernel.name === "Kuramoto Oscillators" &&
    kernel.channelCount === 1 &&
    kernel.channelLabels[0] === "Phase"
  );
}

function isGrayScottState(kernel: SimKernel): boolean {
  return (
    kernel.name === "Gray-Scott" &&
    kernel.channelCount === 2 &&
    kernel.channelLabels[0] === "U" &&
    kernel.channelLabels[1] === "V"
  );
}

function isNcaState(kernel: SimKernel): boolean {
  return kernel.name === "Neural Cellular Automaton" && kernel.channelCount === 4;
}

function isSandpileState(kernel: SimKernel): boolean {
  return (
    kernel.name === "Abelian Sandpile" &&
    kernel.channelCount === 2 &&
    kernel.channelLabels[0] === "Stable height" &&
    kernel.channelLabels[1] === "Avalanche activity"
  );
}

/**
 * The GPU path re-implements the kernel's rule from these params, so it only
 * stands in for a kernel that declares them; a bare sandpile-shaped state, such
 * as a still drawn from supplied heights, keeps the upload path.
 */
const SANDPILE_STEPPING_PARAMS = ["initialPile", "toppleThreshold", "grainsPerStep", "topplesPerStep"];

function hasSandpileSteppingParams(kernel: SimKernel): boolean {
  return SANDPILE_STEPPING_PARAMS.every((key) =>
    kernel.paramSchema.some((descriptor) => descriptor.key === key),
  );
}

function isLogisticMandelbrotState(kernel: SimKernel): boolean {
  return (
    kernel.name === "Logistic Mandelbrot" &&
    kernel.channelCount === 2 &&
    kernel.channelLabels[0] === "Attractor density" &&
    kernel.channelLabels[1] === "Estimated period"
  );
}

function isCircularPhaseState(kernel: SimKernel): boolean {
  const range = kernel.channelRanges[0];
  return (
    kernel.channelCount === 1 &&
    kernel.channelLabels[0] === "Phase" &&
    range?.[0] === 0 &&
    range[1] === 1
  );
}

function orbit3dBuildKey(
  width: number,
  height: number,
  viewportWidth: number,
  viewportHeight: number,
  params: Record<string, number | boolean | string>,
): string {
  const hybrid = params.geometryMode === "hybrid";
  return [
    width,
    height,
    hybrid ? viewportWidth : 0,
    hybrid ? viewportHeight : 0,
    hybrid ? "hybrid" : "cloud",
    numericParam(params, "warmupIterations", 0),
    numericParam(params, "sampleCount", 0),
    numericParam(params, "tailRefinement", -1),
    numericParam(params, "boundaryDetail", 0),
    params.realSliceOnly === true ? 1 : 0,
    typeof params.modelSource === "string" ? params.modelSource : "live",
  ].join(":");
}

function numericParam(
  params: Record<string, number | boolean | string>,
  key: string,
  fallback: number,
): number {
  const value = params[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function orbit3dColourMode(
  params: Record<string, number | boolean | string>,
): Orbit3DColourMode {
  const value = params.colourMode;
  return value === "inside-out" || value === "mono" || value === "cycle"
    ? value
    : "period";
}

function orbit3dSurfaceDiagnosticModeFromUrl(): Orbit3DSurfaceDiagnosticMode {
  return orbit3dSurfaceDiagnosticMode(
    new URLSearchParams(window.location.search).get("surfaceDiagnostic"),
  );
}

function orbit3dGroundDiagnosticModeFromUrl(): Orbit3DGroundDiagnosticMode {
  return orbit3dGroundDiagnosticMode(
    new URLSearchParams(window.location.search).get("groundDiagnostic"),
  );
}

/**
 * `?orbit3dSampler=cpu` forces the logistic-Mandelbrot live build onto the
 * CPU sampling path (reported as `data-orbit3d-sampler="cpu-sampled"`), so
 * that path can be exercised on a machine whose GPU sampler works. Inert
 * when absent; any other value is ignored.
 */
function orbit3dSamplerOverrideFromUrl(): "cpu" | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("orbit3dSampler") === "cpu"
    ? "cpu"
    : null;
}

/**
 * `?simulationRenderer=cpu` keeps GPU-capable simulations, Boids included, on
 * their CPU kernel (field simulations report
 * `data-simulation-renderer="cpu-kernel"`), for A/B timing and for evidence
 * runs that read the kernel's own state. Boids steps on the GPU by default on
 * every tier when eligible, so `?simulationRenderer=gpu` is the same as no parameter.
 * Read once when the backend is built; any other value is ignored.
 */
export function simulationRendererOverrideFromUrl(): "cpu" | "gpu" | null {
  if (typeof window === "undefined") return null;
  const value = new URLSearchParams(window.location.search).get("simulationRenderer");
  return value === "cpu" || value === "gpu" ? value : null;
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

function fractalKind(kernel: SimKernel): number {
  if (kernel.name === "Mandelbrot") return 0;
  if (kernel.name === "Julia Set") return 1;
  if (kernel.name === "Burning Ship") return 2;
  return -1;
}

function fractalIterationLimit(
  base: number,
  zoom: number,
  automatic: boolean,
): number {
  const boundedBase = Math.max(16, Math.min(2048, Math.round(base)));
  if (!automatic) return boundedBase;
  const boost = Math.floor(48 * Math.log2(Math.max(1, zoom)));
  return Math.min(4096, boundedBase + boost);
}

function boidsMeanDirection(
  state: Float32Array,
  channelCount: number,
  cellCount: number,
): [number, number] {
  let sumX = 0;
  let sumY = 0;
  for (let cell = 0; cell < cellCount; cell += 1) {
    const offset = cell * channelCount;
    const density = state[offset];
    if (density <= 0.02) continue;
    sumX += state[offset + 2] * density;
    sumY += state[offset + 3] * density;
  }
  const magnitude = Math.hypot(sumX, sumY);
  if (magnitude <= 1e-6) return [0, 0];
  return [sumX / magnitude, sumY / magnitude];
}

function boidsGlyphRadius(
  params: Record<string, number | boolean | string>,
  displayOptions: { dotSize: number },
): number {
  const rawSize = params.pointSize;
  const size =
    typeof rawSize === "number" && Number.isFinite(rawSize)
      ? rawSize
      : displayOptions.dotSize;
  return Math.max(2, Math.min(8, size / 2));
}

/**
 * Sphere radius in grid cells for particle-life. The kernel's own pointSize
 * wins when set, so the sim's param and the display slider cannot disagree.
 * The floor is 1.5: below that the disc is too few pixels across to shade, and
 * the dot degenerates back into the square block this glyph replaced.
 */
function particleGlyphRadius(
  params: Record<string, number | boolean | string>,
  displayOptions: { dotSize: number },
): number {
  const rawSize = params.pointSize;
  const size =
    typeof rawSize === "number" && Number.isFinite(rawSize)
      ? rawSize
      : displayOptions.dotSize;
  return Math.max(1.5, Math.min(8, size / 2));
}

/**
 * Signed palette phase shared by the fractal, Cycle and Inside-out paths:
 * speed sets the rate, reverse flips the sign once, speed zero pins it at
 * zero. Exported so the phase a probe drives can be traced to this rule.
 */
export function palettePhase(
  params: Record<string, number | boolean | string>,
  elapsedTime: number,
  colourOptions: ColourMapOptions,
  speedScale: number,
): number {
  const rawSpeed = params.cycleSpeed;
  const speed = typeof rawSpeed === "number" && Number.isFinite(rawSpeed) ? rawSpeed : 0;
  if (speed <= 0) return 0;

  const direction = colourOptions.paletteCycleReverse ? -1 : 1;
  return ((elapsedTime * speed * speedScale * direction) % 1 + 1) % 1;
}

function createOrbit3DPointCloud(
  gl: WebGL2RenderingContext,
): Orbit3DPointCloud | null {
  try {
    return new Orbit3DPointCloud(gl);
  } catch (error) {
    console.error(
      "logistic-mandelbrot: orbit3d setup failed; falling back to the 2D field",
      error,
    );
    return null;
  }
}
