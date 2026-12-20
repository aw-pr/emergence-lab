import { FREQUENCIES, LAYERS, PARAM_COUNT } from "../sims/weights-as-tissue/network.ts";
import { createProgram, createQuadVao, mustCreate } from "./webglHelpers.ts";

/** Each picture network is drawn at the samples it was taught: 256 by 256. */
export const PICTURE_SAMPLES = 256;

/** A rectangle of the grid in cells, with grid row 0 at the bottom of the screen. */
export interface PictureRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** One picture panel of a recognised kernel and the live parameters it shows. */
export interface PictureNetworkPanel {
  readonly key: string;
  readonly rect: PictureRect;
  readonly params: Float32Array;
}

interface WeightsAsTissueAccess {
  readonly params: Float32Array;
  readonly layout: { readonly picture: PictureRect };
}

interface NetworkMergingAccess {
  readonly networks: { readonly a: Float32Array; readonly b: Float32Array; readonly blend: Float32Array };
  readonly layout: { readonly a: PictureRect | null; readonly blend: PictureRect | null; readonly b: PictureRect | null };
}

function isParams(value: unknown): value is Float32Array {
  return value instanceof Float32Array && value.length === PARAM_COUNT;
}

function isRect(value: unknown): value is PictureRect {
  if (typeof value !== "object" || value === null) return false;
  const rect = value as Partial<Record<keyof PictureRect, unknown>>;
  return [rect.x, rect.y, rect.width, rect.height].every(
    (n) => typeof n === "number" && Number.isFinite(n),
  );
}

function isWeightsAsTissue(kernel: unknown): kernel is WeightsAsTissueAccess {
  const candidate = kernel as Partial<Record<keyof WeightsAsTissueAccess, unknown>>;
  const layout = candidate.layout as { picture?: unknown } | undefined;
  return isParams(candidate.params) && typeof layout === "object" && layout !== null && isRect(layout.picture);
}

function isNetworkMerging(kernel: unknown): kernel is NetworkMergingAccess {
  const candidate = kernel as Partial<Record<keyof NetworkMergingAccess, unknown>>;
  const networks = candidate.networks as Record<string, unknown> | undefined;
  const layout = candidate.layout as Record<string, unknown> | undefined;
  if (typeof networks !== "object" || networks === null) return false;
  if (typeof layout !== "object" || layout === null) return false;
  return (["a", "b", "blend"] as const).every(
    (name) => isParams(networks[name]) && name in layout && (layout[name] === null || isRect(layout[name])),
  );
}

function drawable(rect: PictureRect | null): rect is PictureRect {
  return rect !== null && rect.width > 0 && rect.height > 0;
}

/**
 * The picture panels of a Weights as Tissue or Network Merging kernel, read
 * from members both kernels already expose; null for any other kernel. A
 * recognised kernel whose grid is too small for a picture gives no panels.
 */
export function pictureNetworkPanels(kernel: unknown): PictureNetworkPanel[] | null {
  if (isWeightsAsTissue(kernel)) {
    const rect = kernel.layout.picture;
    return drawable(rect) ? [{ key: "tissue", rect, params: kernel.params }] : [];
  }
  if (isNetworkMerging(kernel)) {
    const panels: PictureNetworkPanel[] = [];
    for (const name of ["a", "blend", "b"] as const) {
      const rect = kernel.layout[name];
      if (drawable(rect)) panels.push({ key: `merging-${name}`, rect, params: kernel.networks[name] });
    }
    return panels;
  }
  return null;
}

const [FIRST, SECOND, LAST] = LAYERS;
const PARAM_TEXELS = Math.ceil(PARAM_COUNT / 4);
const TEXTURE_UNIT = 7;

function glslFloat(value: number): string {
  const text = value.toPrecision(17);
  return /[.e]/.test(text) ? text : `${text}.0`;
}

/**
 * The network's forward pass, one fragment a sample. Weights are read four at
 * a time, so every row and offset of the layer layout must fall on a texel.
 */
function evaluateShader(): string {
  const aligned = LAYERS.every((layer) =>
    layer.cols % 4 === 0 && layer.weightOffset % 4 === 0 && layer.biasOffset % 4 === 0);
  if (
    !aligned ||
    FREQUENCIES.length !== FIRST.cols ||
    SECOND.cols !== FIRST.rows ||
    LAST.cols !== SECOND.rows ||
    FIRST.rows % 4 !== 0 ||
    SECOND.rows % 4 !== 0 ||
    LAST.rows !== 3
  ) {
    throw new Error("picture network layout does not fit the graphics pass");
  }
  const inputs = FIRST.cols / 4;
  const hidden1 = FIRST.rows / 4;
  const hidden2 = SECOND.rows / 4;
  const frequencies = Array.from(FREQUENCIES, glslFloat).join(", ");
  const texel = (offset: number) => offset / 4;
  return `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D u_params;
out vec4 outColor;

const float TAU = 6.283185307179586;
const float FREQUENCIES[${FREQUENCIES.length}] = float[${FREQUENCIES.length}](${frequencies});

vec4 param(int texel) {
  return texelFetch(u_params, ivec2(texel, 0), 0);
}

void main() {
  // Sample (x, y), counted from the picture's top-left corner, sits at
  // texel row y, so u and v are the training points (x + 0.5) / 256 and
  // (y + 0.5) / 256.
  vec2 uv = gl_FragCoord.xy / ${glslFloat(PICTURE_SAMPLES)};

  vec4 features[${inputs}];
  for (int j = 0; j < ${inputs}; j++) {
    vec2 turns = vec2(
      FREQUENCIES[4 * j] * uv.x + FREQUENCIES[4 * j + 1] * uv.y,
      FREQUENCIES[4 * j + 2] * uv.x + FREQUENCIES[4 * j + 3] * uv.y
    );
    vec2 angle = TAU * fract(turns);
    features[j] = vec4(sin(angle.x), cos(angle.x), sin(angle.y), cos(angle.y));
  }

  vec4 first[${hidden1}];
  for (int q = 0; q < ${hidden1}; q++) {
    vec4 sum = param(${texel(FIRST.biasOffset)} + q);
    int row = ${texel(FIRST.weightOffset)} + 4 * q * ${inputs};
    for (int c = 0; c < ${inputs}; c++) {
      vec4 x = features[c];
      sum += vec4(
        dot(param(row + c), x),
        dot(param(row + ${inputs} + c), x),
        dot(param(row + ${2 * inputs} + c), x),
        dot(param(row + ${3 * inputs} + c), x)
      );
    }
    first[q] = max(sum, 0.0);
  }

  vec4 second[${hidden2}];
  for (int q = 0; q < ${hidden2}; q++) {
    vec4 sum = param(${texel(SECOND.biasOffset)} + q);
    int row = ${texel(SECOND.weightOffset)} + 4 * q * ${hidden1};
    for (int c = 0; c < ${hidden1}; c++) {
      vec4 x = first[c];
      sum += vec4(
        dot(param(row + c), x),
        dot(param(row + ${hidden1} + c), x),
        dot(param(row + ${2 * hidden1} + c), x),
        dot(param(row + ${3 * hidden1} + c), x)
      );
    }
    second[q] = max(sum, 0.0);
  }

  vec3 sum = param(${texel(LAST.biasOffset)}).rgb;
  for (int c = 0; c < ${hidden2}; c++) {
    vec4 x = second[c];
    sum += vec3(
      dot(param(${texel(LAST.weightOffset)} + c), x),
      dot(param(${texel(LAST.weightOffset)} + ${hidden2} + c), x),
      dot(param(${texel(LAST.weightOffset)} + ${2 * hidden2} + c), x)
    );
  }
  outColor = vec4(1.0 / (1.0 + exp(-sum)), 1.0);
}
`;
}

const QUAD_VERTEX_SHADER = `#version 300 es
in vec2 a_position;
out vec2 v_uv;

void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

interface PanelSlot {
  readonly paramTexture: WebGLTexture;
  readonly pictureTexture: WebGLTexture;
  readonly framebuffer: WebGLFramebuffer;
  readonly drawn: Float32Array;
  evaluated: boolean;
}

/**
 * Evaluates each picture network on the graphics card at its 256 by 256
 * training points into a texture read with linear filtering, clamped at the
 * edges, which the renderer draws into the panel's rectangle over the grid. A
 * panel is evaluated again only when its parameters differ from the ones last
 * drawn.
 */
export class PictureNetworkPass {
  private readonly evaluateProgram: WebGLProgram;
  private readonly evaluateVao: WebGLVertexArrayObject;
  private readonly paramsUniform: WebGLUniformLocation;
  private readonly slots = new Map<string, PanelSlot>();
  private readonly upload = new Float32Array(PARAM_TEXELS * 4);

  constructor(private readonly gl: WebGL2RenderingContext, quadBuffer: WebGLBuffer) {
    this.evaluateProgram = createProgram(gl, QUAD_VERTEX_SHADER, evaluateShader());
    this.evaluateVao = createQuadVao(gl, this.evaluateProgram, quadBuffer);
    this.paramsUniform = mustCreate(gl.getUniformLocation(this.evaluateProgram, "u_params"), "u_params uniform");
  }

  /**
   * Bring each panel's 256 by 256 picture up to date with its parameters.
   * Leaves the default framebuffer bound and texture unit 0 active.
   */
  prepare(panels: readonly PictureNetworkPanel[]): void {
    const gl = this.gl;
    // Slots are made before any binding below, which making one would undo.
    const slots = panels.map((panel) => this.slot(panel.key));
    let bound = false;
    try {
      for (const [i, panel] of panels.entries()) {
        const slot = slots[i];
        if (slot.evaluated && sameParams(slot.drawn, panel.params)) continue;
        if (!bound) {
          gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
          gl.useProgram(this.evaluateProgram);
          gl.uniform1i(this.paramsUniform, TEXTURE_UNIT);
          gl.bindVertexArray(this.evaluateVao);
          gl.viewport(0, 0, PICTURE_SAMPLES, PICTURE_SAMPLES);
          gl.disable(gl.BLEND);
          bound = true;
        }
        slot.drawn.set(panel.params);
        this.upload.set(panel.params);
        gl.bindTexture(gl.TEXTURE_2D, slot.paramTexture);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PARAM_TEXELS, 1, gl.RGBA, gl.FLOAT, this.upload);
        gl.bindFramebuffer(gl.FRAMEBUFFER, slot.framebuffer);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        slot.evaluated = true;
      }
    } finally {
      if (bound) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.activeTexture(gl.TEXTURE0);
      }
    }
  }

  /**
   * Hand each prepared panel's 256 by 256 texture, bound to `unit`, to `draw`.
   * Returns false, drawing nothing, when a panel has no picture yet.
   */
  composite(
    panels: readonly PictureNetworkPanel[],
    draw: (rect: PictureRect, unit: number) => void,
  ): boolean {
    const gl = this.gl;
    const slots = panels.map((panel) => this.slots.get(panel.key));
    if (slots.some((slot) => !slot?.evaluated)) return false;
    gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
    try {
      panels.forEach((panel, i) => {
        gl.bindTexture(gl.TEXTURE_2D, slots[i]!.pictureTexture);
        draw(panel.rect, TEXTURE_UNIT);
      });
    } finally {
      gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
    }
    return true;
  }

  destroy(): void {
    const gl = this.gl;
    for (const slot of this.slots.values()) releaseSlot(gl, slot);
    this.slots.clear();
    gl.deleteProgram(this.evaluateProgram);
    gl.deleteVertexArray(this.evaluateVao);
  }

  private slot(key: string): PanelSlot {
    const existing = this.slots.get(key);
    if (existing) return existing;
    const slot = createSlot(this.gl);
    this.slots.set(key, slot);
    return slot;
  }
}

function sameParams(drawn: Float32Array, live: Float32Array): boolean {
  for (let i = 0; i < drawn.length; i += 1) {
    if (drawn[i] !== live[i]) return false;
  }
  return true;
}

function createSlot(gl: WebGL2RenderingContext): PanelSlot {
  const paramTexture = mustCreate(gl.createTexture(), "picture network parameter texture");
  const pictureTexture = mustCreate(gl.createTexture(), "picture network texture");
  const framebuffer = mustCreate(gl.createFramebuffer(), "picture network framebuffer");
  const slot: PanelSlot = {
    paramTexture,
    pictureTexture,
    framebuffer,
    drawn: new Float32Array(PARAM_COUNT),
    evaluated: false,
  };
  try {
    // An error left by earlier work must not be read as this slot's.
    for (let i = 0; i < 8 && gl.getError() !== gl.NO_ERROR; i += 1);
    gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, paramTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, PARAM_TEXELS, 1);

    gl.bindTexture(gl.TEXTURE_2D, pictureTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, PICTURE_SAMPLES, PICTURE_SAMPLES);

    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pictureTexture, 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    const error = gl.getError();
    if (status !== gl.FRAMEBUFFER_COMPLETE || error !== gl.NO_ERROR) {
      throw new Error(`picture network target unavailable (status ${status}, error ${error})`);
    }
  } catch (error) {
    releaseSlot(gl, slot);
    throw error;
  } finally {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
  }
  return slot;
}

function releaseSlot(gl: WebGL2RenderingContext, slot: PanelSlot): void {
  gl.deleteTexture(slot.paramTexture);
  gl.deleteTexture(slot.pictureTexture);
  gl.deleteFramebuffer(slot.framebuffer);
}
