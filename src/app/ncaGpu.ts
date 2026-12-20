import { NCA_DEFAULT_WEIGHTS, NCA_WEIGHT_SET_NAMES, ncaSeedCells, ncaWeights } from "../sims/neural-cellular-automaton/model.ts";
import type { SimParams } from "./types.ts";
import { createProgram, createQuadVao, mustCreate } from "./webglHelpers.ts";

export interface NcaDiagnosticCanvas extends HTMLCanvasElement {
  ncaReadState?: () => Float32Array;
  ncaUpdateCount?: () => number;
}

const VERTEX = `#version 300 es
layout(location = 0) in vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }
`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`;

const FIELD_OUTPUTS = `
layout(location = 0) out vec4 colour;
layout(location = 1) out vec4 hidden1;
layout(location = 2) out vec4 hidden2;
layout(location = 3) out vec4 hidden3;
`;

const NEIGHBOURHOOD = `
vec4 sampleCell(sampler2D plane, ivec2 cell) {
  if (any(lessThan(cell, ivec2(0))) || any(greaterThanEqual(cell, textureSize(plane, 0)))) {
    return vec4(0.0);
  }
  return texelFetch(plane, cell, 0);
}

bool alive(sampler2D rgba, ivec2 cell) {
  for (int dy = -1; dy <= 1; ++dy) {
    for (int dx = -1; dx <= 1; ++dx) {
      if (sampleCell(rgba, cell + ivec2(dx, dy)).a > 0.1) return true;
    }
  }
  return false;
}
`;

// Preserve the old alive mask before the masked output reuses the old field.
const ALIVE_BEFORE = FRAGMENT + NEIGHBOURHOOD + `
uniform sampler2D u_colour;
layout(location = 0) out float mask;
void main() { mask = alive(u_colour, ivec2(gl_FragCoord.xy)) ? 1.0 : 0.0; }
`;

const UPDATE = FRAGMENT + FIELD_OUTPUTS + NEIGHBOURHOOD + `
uniform sampler2D u_field[4];
uniform sampler2D u_aliveBefore;
uniform sampler2D u_weights;
uniform uint u_seed;
uniform uint u_update;
uniform float u_fireRate;

uint hash(uint n) {
  n ^= n >> 16u;
  n *= 0x7feb352du;
  n ^= n >> 15u;
  n *= 0x846ca68bu;
  return n ^ (n >> 16u);
}

bool canAffectSurvivor(ivec2 cell) {
  for (int dy = -1; dy <= 1; ++dy) {
    for (int dx = -1; dx <= 1; ++dx) {
      if (sampleCell(u_aliveBefore, cell + ivec2(dx, dy)).r > 0.0) return true;
    }
  }
  return false;
}

void perceive(sampler2D plane, ivec2 cell, vec4 centre, int first, inout vec3 p[16]) {
  vec4 tl = sampleCell(plane, cell + ivec2(-1, -1));
  vec4 t  = sampleCell(plane, cell + ivec2( 0, -1));
  vec4 tr = sampleCell(plane, cell + ivec2( 1, -1));
  vec4 l  = sampleCell(plane, cell + ivec2(-1,  0));
  vec4 r  = sampleCell(plane, cell + ivec2( 1,  0));
  vec4 bl = sampleCell(plane, cell + ivec2(-1,  1));
  vec4 b  = sampleCell(plane, cell + ivec2( 0,  1));
  vec4 br = sampleCell(plane, cell + ivec2( 1,  1));
  vec4 sx = (tr - tl + 2.0 * (r - l) + br - bl) * 0.125;
  vec4 sy = (bl - tl + 2.0 * (b - t) + br - tr) * 0.125;
  for (int i = 0; i < 4; ++i) p[first + i] = vec3(centre[i], sx[i], sy[i]);
}

void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  colour  = texelFetch(u_field[0], cell, 0);
  hidden1 = texelFetch(u_field[1], cell, 0);
  hidden2 = texelFetch(u_field[2], cell, 0);
  hidden3 = texelFetch(u_field[3], cell, 0);

  uint index = uint(cell.y * textureSize(u_field[0], 0).x + cell.x);
  uint bits = hash(index ^ hash(u_update + hash(u_seed)));
  float draw = float(bits >> 8u) * (1.0 / 16777216.0);
  if (draw >= u_fireRate || !canAffectSurvivor(cell)) return;

  vec3 p[16];
  perceive(u_field[0], cell, colour,   0, p);
  perceive(u_field[1], cell, hidden1,  4, p);
  perceive(u_field[2], cell, hidden2,  8, p);
  perceive(u_field[3], cell, hidden3, 12, p);

  vec4 delta[4] = vec4[4](vec4(0), vec4(0), vec4(0), vec4(0));
  for (int group = 0; group < 32; ++group) {
    vec4 h = texelFetch(u_weights, ivec2(0, group), 0);
    for (int c = 0; c < 16; ++c) {
      ivec2 w1 = ivec2(1 + c * 3, group);
      h += p[c].x * texelFetch(u_weights, w1, 0);
      h += p[c].y * texelFetchOffset(u_weights, w1, 0, ivec2(1, 0));
      h += p[c].z * texelFetchOffset(u_weights, w1, 0, ivec2(2, 0));
    }
    h = max(h, vec4(0));
    for (int plane = 0; plane < 4; ++plane) {
      ivec2 w2 = ivec2(49 + 4 * plane, group);
      delta[plane] += vec4(dot(h, texelFetch(u_weights, w2, 0)),
                           dot(h, texelFetchOffset(u_weights, w2, 0, ivec2(1, 0))),
                           dot(h, texelFetchOffset(u_weights, w2, 0, ivec2(2, 0))),
                           dot(h, texelFetchOffset(u_weights, w2, 0, ivec2(3, 0))));
    }
  }
  colour  += delta[0];
  hidden1 += delta[1];
  hidden2 += delta[2];
  hidden3 += delta[3];
}
`;

const MASK = FRAGMENT + FIELD_OUTPUTS + NEIGHBOURHOOD + `
uniform sampler2D u_field[4];
uniform sampler2D u_aliveBefore;
void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  bool keep = texelFetch(u_aliveBefore, cell, 0).r > 0.0 && alive(u_field[0], cell);
  colour  = keep ? texelFetch(u_field[0], cell, 0) : vec4(0.0);
  hidden1 = keep ? texelFetch(u_field[1], cell, 0) : vec4(0.0);
  hidden2 = keep ? texelFetch(u_field[2], cell, 0) : vec4(0.0);
  hidden3 = keep ? texelFetch(u_field[3], cell, 0) : vec4(0.0);
}
`;

const WIPE = FRAGMENT + FIELD_OUTPUTS + `
uniform vec2 u_centre;
uniform float u_radiusSquared;
void main() {
  vec2 offset = gl_FragCoord.xy - u_centre;
  if (dot(offset, offset) > u_radiusSquared) discard;
  colour = hidden1 = hidden2 = hidden3 = vec4(0.0);
}
`;

// Each texel holds four consecutive hidden neurons. Across a row lie their
// biases, their 48 input weights and their contributions to the 16 outputs.
function packWeights(name: string): Float32Array {
  const { w1, b1, w2 } = ncaWeights(name);
  const packed = new Float32Array(65 * 32 * 4);
  for (let j = 0; j < 128; ++j) {
    const base = (j >> 2) * 65 * 4 + (j % 4);
    packed[base] = b1[j];
    for (let i = 0; i < 48; ++i) packed[base + (1 + i) * 4] = w1[j * 48 + i];
    for (let c = 0; c < 16; ++c) packed[base + (49 + c) * 4] = w2[c * 128 + j];
  }
  return packed;
}

const STATE_UNITS = [4, 5, 6, 7];
const TENTATIVE_UNITS = [8, 9, 10, 11];
const MASK_UNIT = 12;
const WEIGHT_UNIT = 13;

interface Target {
  framebuffer: WebGLFramebuffer;
  planes: WebGLTexture[];
}

function bounded(value: SimParams[string], fallback: number, min: number, max: number): number {
  return typeof value === "number" && !Number.isNaN(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

export class GpuNcaSimulation {
  private readonly gl: WebGL2RenderingContext;
  private readonly programs: WebGLProgram[] = [];
  private readonly vao: WebGLVertexArrayObject;
  private readonly before: WebGLProgram;
  private readonly update: WebGLProgram;
  private readonly mask: WebGLProgram;
  private readonly wipe: WebGLProgram;
  private readonly seedLoc: WebGLUniformLocation;
  private readonly updateLoc: WebGLUniformLocation;
  private readonly fireRateLoc: WebGLUniformLocation;
  private readonly centreLoc: WebGLUniformLocation;
  private readonly radiusLoc: WebGLUniformLocation;

  private current: Target | null = null;
  private tentative: Target | null = null;
  private aliveBefore: Target | null = null;
  private readonly weights = new Map<string, WebGLTexture>();
  private weightName = "";
  private width = 0;
  private height = 0;
  private organisms = 0;
  private seed = 0;
  private fireRate = 0.5;
  private updates = 0;
  private setupFailed = false;

  constructor(gl: WebGL2RenderingContext, quadBuffer: WebGLBuffer) {
    this.gl = gl;
    const program = (source: string) => {
      const result = createProgram(gl, VERTEX, source);
      this.programs.push(result);
      gl.useProgram(result);
      return result;
    };
    const uniform = (p: WebGLProgram, name: string) =>
      mustCreate(gl.getUniformLocation(p, name), `NCA ${name} uniform`);
    try {
      this.before = program(ALIVE_BEFORE);
      gl.uniform1i(uniform(this.before, "u_colour"), STATE_UNITS[0]);

      this.update = program(UPDATE);
      gl.uniform1iv(uniform(this.update, "u_field[0]"), STATE_UNITS);
      gl.uniform1i(uniform(this.update, "u_aliveBefore"), MASK_UNIT);
      gl.uniform1i(uniform(this.update, "u_weights"), WEIGHT_UNIT);
      this.seedLoc = uniform(this.update, "u_seed");
      this.updateLoc = uniform(this.update, "u_update");
      this.fireRateLoc = uniform(this.update, "u_fireRate");

      this.mask = program(MASK);
      gl.uniform1iv(uniform(this.mask, "u_field[0]"), TENTATIVE_UNITS);
      gl.uniform1i(uniform(this.mask, "u_aliveBefore"), MASK_UNIT);

      this.wipe = program(WIPE);
      this.centreLoc = uniform(this.wipe, "u_centre");
      this.radiusLoc = uniform(this.wipe, "u_radiusSquared");
      this.vao = createQuadVao(gl, this.update, quadBuffer);
    } catch (error) {
      for (const p of this.programs) gl.deleteProgram(p);
      throw error;
    }
  }

  get ready(): boolean { return this.current !== null; }
  get failed(): boolean { return this.setupFailed; }
  get updateCount(): number { return this.updates; }

  initialise(width: number, height: number, params: SimParams): boolean {
    if (this.failed) return false;
    const gl = this.gl;
    const name = typeof params.weights === "string" && NCA_WEIGHT_SET_NAMES.includes(params.weights)
      ? params.weights : NCA_DEFAULT_WEIGHTS;
    const organisms = Math.round(bounded(params.organisms, 1, 1, 6));
    const seed = typeof params.seed === "number" ? (Math.floor(params.seed) >>> 0) || 1 : 1;
    this.fireRate = bounded(params.fireRate, 0.5, 0.1, 1);
    const resize = !this.current || width !== this.width || height !== this.height;
    if (!resize && this.weightName === name && this.organisms === organisms && this.seed === seed) return true;

    try {
      for (let i = 0; i < 16 && gl.getError() !== gl.NO_ERROR; ++i) { /* Drain stale errors. */ }
      gl.activeTexture(gl.TEXTURE0 + STATE_UNITS[0]);
      if (resize) {
        this.releaseTargets();
        this.width = width;
        this.height = height;
        this.current = this.createTarget(4);
        this.tentative = this.createTarget(4);
        this.aliveBefore = this.createTarget(1);
      }
      if (!this.weights.has(name)) {
        this.weights.set(name, this.createTexture(65, 32, gl.RGBA32F, packWeights(name)));
      }
      const cells = ncaSeedCells(width, height, organisms);
      const plane = new Float32Array(width * height * 4);
      for (let group = 0; group < 4; ++group) {
        for (let i = 0; i < cells.length; i += 2) {
          const base = (cells[i + 1] * width + cells[i]) * 4;
          plane.fill(1, base + (group === 0 ? 3 : 0), base + 4);
        }
        gl.bindTexture(gl.TEXTURE_2D, this.current!.planes[group]);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.FLOAT, plane);
      }
      const error = gl.getError();
      if (error !== gl.NO_ERROR) throw new Error(`NCA state setup: WebGL error 0x${error.toString(16)}`);
      this.weightName = name;
      this.organisms = organisms;
      this.seed = seed;
      this.updates = 0;
      return true;
    } catch (error) {
      this.releaseState();
      if (!gl.isContextLost()) {
        this.setupFailed = true;
        console.error("NCA GPU state setup failed. Using the CPU kernel.", error);
      }
      return false;
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
    }
  }

  advance(steps: number): boolean {
    if (!this.current || !this.tentative || !this.aliveBefore) return false;
    const count = Math.min(64, Math.max(0, Math.floor(steps)));
    if (!count) return true;
    const gl = this.gl;
    this.beginDraw();
    for (let i = 0; i < 4; ++i) {
      this.bindTexture(STATE_UNITS[i], this.current.planes[i]);
      this.bindTexture(TENTATIVE_UNITS[i], this.tentative.planes[i]);
    }
    this.bindTexture(MASK_UNIT, this.aliveBefore.planes[0]);
    this.bindTexture(WEIGHT_UNIT, this.weights.get(this.weightName)!);
    gl.useProgram(this.update);
    gl.uniform1ui(this.seedLoc, this.seed);
    gl.uniform1f(this.fireRateLoc, this.fireRate);
    for (let i = 0; i < count; ++i) {
      gl.useProgram(this.before);
      this.drawTo(this.aliveBefore);
      gl.useProgram(this.update);
      gl.uniform1ui(this.updateLoc, this.updates);
      this.drawTo(this.tentative);
      gl.useProgram(this.mask);
      this.drawTo(this.current);
      ++this.updates;
    }
    this.endDraw();
    return true;
  }

  applyImpulse(x: number, y: number, radius: number, strength: number): boolean {
    if (!this.current) return false;
    const r = radius * Math.max(0, Math.min(1, strength));
    if (!(r > 0)) return true;
    const gl = this.gl;
    this.beginDraw();
    gl.useProgram(this.wipe);
    gl.uniform2f(this.centreLoc, x, y);
    gl.uniform1f(this.radiusLoc, r * r);
    this.drawTo(this.current);
    this.endDraw();
    return true;
  }

  bindForPresentation(): boolean {
    if (!this.current) return false;
    this.bindTexture(0, this.current.planes[0]);
    return true;
  }

  readState(): Float32Array {
    const gl = this.gl;
    const cells = this.width * this.height;
    const state = new Float32Array(cells * 16);
    if (!this.current) return state;
    const plane = new Float32Array(cells * 4);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.current.framebuffer);
    for (let group = 0; group < 4; ++group) {
      gl.readBuffer(gl.COLOR_ATTACHMENT0 + group);
      gl.readPixels(0, 0, this.width, this.height, gl.RGBA, gl.FLOAT, plane);
      for (let cell = 0; cell < cells; ++cell) {
        const base = cell * 16 + group * 4;
        for (let c = 0; c < 4; ++c) state[base + c] = plane[cell * 4 + c];
      }
    }
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    return state;
  }

  releaseState(): void {
    this.releaseTargets();
    for (const texture of this.weights.values()) this.gl.deleteTexture(texture);
    this.weights.clear();
    this.width = this.height = this.updates = 0;
  }

  destroy(): void {
    this.releaseState();
    this.gl.deleteVertexArray(this.vao);
    for (const p of this.programs) this.gl.deleteProgram(p);
  }

  private bindTexture(unit: number, texture: WebGLTexture): void {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(this.gl.TEXTURE_2D, texture);
  }

  private beginDraw(): void {
    const gl = this.gl;
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.vao);
    gl.viewport(0, 0, this.width, this.height);
  }

  private drawTo(target: Target): void {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, target.framebuffer);
    this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4);
  }

  private endDraw(): void {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
    this.gl.bindVertexArray(null);
    this.gl.activeTexture(this.gl.TEXTURE0);
  }

  private createTexture(w: number, h: number, format: number, data: Float32Array | null): WebGLTexture {
    const gl = this.gl;
    const texture = mustCreate(gl.createTexture(), "NCA texture");
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const mask = format === gl.R8;
    gl.texImage2D(gl.TEXTURE_2D, 0, format, w, h, 0, mask ? gl.RED : gl.RGBA, mask ? gl.UNSIGNED_BYTE : gl.FLOAT, data);
    return texture;
  }

  private createTarget(planeCount: number): Target {
    const gl = this.gl;
    const framebuffer = mustCreate(gl.createFramebuffer(), "NCA framebuffer");
    const target: Target = { framebuffer, planes: [] };
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    try {
      const attachments: number[] = [];
      for (let i = 0; i < planeCount; ++i) {
        const texture = this.createTexture(this.width, this.height, planeCount === 1 ? gl.R8 : gl.RGBA32F, null);
        target.planes.push(texture);
        attachments.push(gl.COLOR_ATTACHMENT0 + i);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, attachments[i], gl.TEXTURE_2D, texture, 0);
      }
      gl.drawBuffers(attachments);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        throw new Error("WebGL2 NCA framebuffer is incomplete.");
      }
      return target;
    } catch (error) {
      this.deleteTarget(target);
      throw error;
    }
  }

  private deleteTarget(target: Target | null): void {
    if (!target) return;
    this.gl.deleteFramebuffer(target.framebuffer);
    for (const plane of target.planes) this.gl.deleteTexture(plane);
  }

  private releaseTargets(): void {
    this.deleteTarget(this.current);
    this.deleteTarget(this.tentative);
    this.deleteTarget(this.aliveBefore);
    this.current = this.tentative = this.aliveBefore = null;
  }
}

export function createGpuNca(gl: WebGL2RenderingContext, quadBuffer: WebGLBuffer): GpuNcaSimulation | null {
  try {
    return new GpuNcaSimulation(gl, quadBuffer);
  } catch (error) {
    console.error("NCA GPU program setup failed. Using the CPU kernel.", error);
    return null;
  }
}
