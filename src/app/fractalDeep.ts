import { binaryDecimal, centreDecimal, decimal, fixed, referenceOrbit } from "./highPrecision.js";
import { createProgram, createQuadVao, mustCreate } from "./webglHelpers.js";
import type { SimParams } from "./types.js";
import { effectiveIterationLimit, MAX_FRACTAL_ZOOM } from "../sims/fractal/detail.js";

export const DIRECT_ZOOM_LIMIT = 1000;
const ORBIT_WIDTH = 256;

export function mandelbrotIterationLimit(base: number, zoom: number, automatic: boolean): number {
  const shallow = effectiveIterationLimit(base, Math.min(zoom, MAX_FRACTAL_ZOOM), automatic);
  if (!automatic || zoom <= MAX_FRACTAL_ZOOM) return shallow;
  return Math.min(12000, shallow + Math.round(900 * Math.log10(zoom / MAX_FRACTAL_ZOOM)));
}

// The presenter uses RG for its smooth 16-bit value. BA holds the escape
// iteration from the very same loop. Zero is reserved for interior.
export const PACK_ESCAPE_GLSL = `
vec4 packEscape(float smoothValue, int n) {
  float v = floor(clamp(smoothValue, 0.0, 1.0) * 65535.0 + 0.5);
  return vec4(floor(v / 256.0), mod(v, 256.0), n >> 8, n & 255) / 255.0;
}
`;

const DEEP_SHADER = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D u_orbit;
uniform int u_last;
uniform int u_limit;
uniform vec2 u_size;
uniform float u_scale;
uniform bool u_interior;
uniform vec4 u_covered;
out vec4 outColor;
${PACK_ESCAPE_GLSL}

vec3 reference(int n) {
  return texelFetch(u_orbit, ivec2(n % ${ORBIT_WIDTH}, n / ${ORBIT_WIDTH}), 0).rgb;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_size;
  if (all(greaterThan(uv, u_covered.xy)) && all(lessThan(uv, u_covered.zw))) discard;
  outColor = vec4(0.0);
  if (u_interior) return;
  vec2 dc = (gl_FragCoord.xy - 0.5 * u_size) * u_scale;
  vec2 d = vec2(0.0), ref = vec2(0.0);
  int k = 0;
  for (int n = 1; n < u_limit; ++n) {
    d = vec2(2.0 * (ref.x * d.x - ref.y * d.y) + (d.x * d.x - d.y * d.y),
             2.0 * (ref.x * d.y + ref.y * d.x + d.x * d.y)) + dc;
    vec3 sampleZ = reference(++k);
    ref = sampleZ.xy;
    vec2 z = ref + d;
    float r2 = dot(z, z);
    bool escaped = r2 > 4.0;
    if (r2 == 4.0) {
      float linear = sampleZ.z + 2.0 * dot(ref, d);
      escaped = linear == 0.0 ? any(notEqual(d, vec2(0.0))) : linear + dot(d, d) > 0.0;
    }
    if (escaped) {
      float smoothN = float(n) + 1.0 - log2(max(log2(sqrt(max(r2, 4.000001))), 0.000001));
      outColor = packEscape(smoothN / float(u_limit), n);
      break;
    }
    // Cancellation makes the zero reference more accurate. An escaped
    // reference also ends here, even when this particular pixel is bounded.
    if (r2 < dot(d, d) || k == u_last) {
      d = z;
      ref = vec2(0.0);
      k = 0;
    }
  }
}
`;

export interface EscapeFrame {
  width: number;
  height: number;
  maxIterations: number;
  iterations: Int16Array;
  point(x: number, y: number): { re: string; im: string };
}

export function deepPoint(params: SimParams, width: number, height: number): EscapeFrame["point"] {
  const re = fixed(centreDecimal(params, "centerX")), im = fixed(centreDecimal(params, "centerY"));
  const scale = Math.fround(3 / (Math.min(width, height) * Number(params.zoom)));
  const offset = (p: number) => fixed(binaryDecimal(Math.fround(p * scale)));
  return (x, y) => ({
    re: decimal(re + offset(x + 0.5 - width / 2)),
    im: decimal(im + offset(height / 2 - y - 0.5)),
  });
}

export class DeepMandelbrot {
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly texture: WebGLTexture;
  private readonly uniforms;
  private referenceKey = "";
  private last = 0;

  constructor(private gl: WebGL2RenderingContext, vertex: string, quad: WebGLBuffer) {
    this.program = createProgram(gl, vertex, DEEP_SHADER);
    this.vao = createQuadVao(gl, this.program, quad);
    this.texture = mustCreate(gl.createTexture(), "Mandelbrot reference orbit");
    const uniform = (name: string) => mustCreate(gl.getUniformLocation(this.program, name), name);
    this.uniforms = {
      orbit: uniform("u_orbit"), last: uniform("u_last"), limit: uniform("u_limit"),
      size: uniform("u_size"), scale: uniform("u_scale"), interior: uniform("u_interior"),
      covered: uniform("u_covered"),
    };
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }

  draw(params: SimParams, w: number, h: number, limit: number, covered: readonly number[]): void {
    const gl = this.gl;
    const re = centreDecimal(params, "centerX"), im = centreDecimal(params, "centerY");
    const scale = 3 / (Math.min(w, h) * Number(params.zoom));
    // Enclose the view before taking either analytic shortcut. Padding covers
    // rounding of the centre and radius, including at a cardioid/bulb edge.
    const radius = Math.hypot(w, h) * scale / 2 + 1e-14;
    const x = Number(re) - 0.25, y = Number(im);
    const qMax = (Math.abs(x) + radius) ** 2 + (Math.abs(y) + radius) ** 2;
    const interior = qMax + x + radius < 0 || Math.hypot(Number(re) + 1, y) + radius < 0.25;
    const key = [re, im, limit, interior].join(",");
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    if (key !== this.referenceKey) {
      // The analytic shortcut still needs a complete texture bound to the sampler.
      const orbit = interior ? new Float32Array(4) : referenceOrbit(fixed(re), fixed(im), limit);
      const rows = Math.ceil(orbit.length / (4 * ORBIT_WIDTH));
      const data = new Float32Array(4 * rows * ORBIT_WIDTH);
      data.set(orbit);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, ORBIT_WIDTH, rows, 0, gl.RGBA, gl.FLOAT, data);
      this.last = orbit.length / 4 - 1;
      this.referenceKey = key;
    }
    const u = this.uniforms;
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    gl.uniform1i(u.orbit, 4);
    gl.uniform1i(u.last, this.last);
    gl.uniform1i(u.limit, limit);
    gl.uniform2f(u.size, w, h);
    gl.uniform1f(u.scale, scale);
    gl.uniform1i(u.interior, interior ? 1 : 0);
    gl.uniform4fv(u.covered, covered);
    // Bound the worst-case work of one draw even for a completely interior tile.
    const tile = Math.max(32, Math.min(512, Math.floor(Math.sqrt(128_000_000 / limit))));
    gl.enable(gl.SCISSOR_TEST);
    for (let y = 0; y < h; y += tile) {
      for (let x = 0; x < w; x += tile) {
        gl.scissor(x, y, Math.min(tile, w - x), Math.min(tile, h - y));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }
    gl.disable(gl.SCISSOR_TEST);
  }

  destroy(): void {
    this.gl.deleteTexture(this.texture);
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.program);
  }
}
