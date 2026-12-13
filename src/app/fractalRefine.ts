import { centreDecimal, decimal, fixed } from "./highPrecision.ts";
import type { SimParams } from "./types.ts";
import { mustCreate } from "./webglHelpers.ts";

// Centres of the 4x4 strata, in eighths of a pixel. Each group of four
// covers all quadrants; the first eight cover a checkerboard.
const strata = [
  [-3, -1], [3, -3], [1, 3], [-1, 1],
  [-1, -3], [1, -1], [3, 1], [-3, 3],
  [-3, -3], [3, -1], [1, 1], [-1, 3],
  [-1, -1], [1, -3], [3, 3], [-3, 1],
] as const;

export function sampleOffset(index: number): [number, number] {
  const [x, y] = strata[index];
  return [x / 8, y / 8];
}

// Perturbation uses gl_FragCoord relative to its reference orbit. Move that
// reference in decimal precision so the offset survives even at zoom 1e30.
export function jitterDeepCentre(params: SimParams, width: number, height: number, offset: readonly number[]): SimParams {
  const cell = 3 / (Math.min(width, height) * Number(params.zoom));
  const exactCenterX = decimal(fixed(centreDecimal(params, "centerX")) + fixed(offset[0] * cell));
  const exactCenterY = decimal(fixed(centreDecimal(params, "centerY")) + fixed(offset[1] * cell));
  return { ...params, exactCenterX, exactCenterY, centerX: Number(exactCenterX), centerY: Number(exactCenterY) };
}

/** The first field also carries escape diagnostics. Later layers only need its smooth 16-bit value. */
export class FractalSampleLayers {
  readonly texture: WebGLTexture;
  readonly fbo: WebGLFramebuffer;

  constructor(private gl: WebGL2RenderingContext, readonly width: number, readonly height: number, readonly depth: number) {
    this.texture = mustCreate(gl.createTexture(), "fractal sample layers");
    this.fbo = mustCreate(gl.createFramebuffer(), "fractal sample framebuffer");
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texture);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RG8, width, height, depth);
  }

  select(layer: number): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.texture, 0, layer);
  }

  destroy(): void {
    this.gl.deleteTexture(this.texture);
    this.gl.deleteFramebuffer(this.fbo);
  }
}
