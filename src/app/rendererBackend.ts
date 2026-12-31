import type { FractalShading } from "./fractalShading.ts";
import type { EscapeFrame } from "./fractalDeep.ts";
import type { ColourMapOptions } from "./colormap.ts";
import type { SimKernel, SimParams } from "./types.ts";

export interface DisplayOptions {
  dotSize: number;
  /**
   * Fraction of a particle trail retained per frame at 60 Hz. Zero disables trails.
   */
  trailFade: number;
  /**
   * Bloom post-pass intensity (WebGL only): threshold extract + blur +
   * additive composite. 0 = off; ~0.3 is a modest glow.
   */
  bloom: number;
}

export type RenderMode =
  | "grid"
  | "field"
  | "smooth"
  | "fractal"
  | "particle"
  | "orbit3d";

export type FractalFrameKind = "full" | "preview" | "reprojected" | "refine";
export type FractalPass = "sample" | "move" | "redraw" | "refine";

export interface FractalNavigationFrame {
  pass: FractalPass;
  /** Double-precision samples for newly exposed areas past the fragment precision limit. */
  sampleCpuFill(width: number, height: number): Float32Array;
  countPreview(): void;
  recordRefinement(): void;
}

export interface RendererBackendFrame {
  fractalShading?: FractalShading;
  fractalNavigation?: FractalNavigationFrame;
  state: Float32Array;
  kernel: SimKernel;
  colourOptions: ColourMapOptions;
  displayOptions: DisplayOptions;
  mode: RenderMode;
  params: SimParams;
  elapsedTime: number;
  /** Seconds since the previous animation frame for a running tick. */
  frameSeconds?: number;
  speedScale: number;
}

export interface Orbit3DMarkerSnapshot {
  re: number;
  im: number;
  period: number;
  viewportX: number;
  viewportY: number;
}

export interface RendererBackend {
  readonly supportsDeepMandelbrot?: boolean;
  fractalSettled?(): boolean;
  needsFractalRefinement?(): boolean;
  escapeFrame?(): EscapeFrame | null;
  readonly kind: "webgl2" | "canvas2d";
  readonly maxTextureSize?: number;
  supportsFractalReprojection?(kernel: SimKernel): boolean;
  /** True when this backend can render the current model without a CPU field. */
  supportsDirectRendering?(
    mode: RenderMode,
    kernel: SimKernel,
    params: SimParams,
  ): boolean;
  /**
   * Advance a GPU-resident simulation without stepping or reading back its CPU
   * kernel. A continuous-time simulation steps once at dt seconds instead.
   */
  advanceDirect?(steps: number, params: SimParams, dt?: number): boolean;
  /** Preserve resident state for a live-only reinitialisation. */
  updateDirectLive?(params: SimParams): boolean;
  readDirectMetrics?(out: Float32Array): boolean;
  directComplete?(): boolean | undefined;
  /** Apply a grid-space brush directly to GPU-resident simulation state. */
  applyDirectImpulse?(
    x: number,
    y: number,
    radius: number,
    strength: number,
  ): boolean;
  orbit3dMarker?(): Orbit3DMarkerSnapshot | null;
  moveOrbit3dMarker?(
    viewportX: number,
    viewportY: number,
  ): Orbit3DMarkerSnapshot | null;
  setOrbit3dMarker?(re: number, im: number): Orbit3DMarkerSnapshot | null;
  updateOrbit3dParams?(params: SimParams): boolean;
  /** The Cascade reveal's position in layers; its fraction lights the layer
   * being added. */
  setOrbit3dRevealPosition?(position: number): void;
  orbit3dReady?(): boolean;
  orbit3dOrbit?(deltaAzimuth: number, deltaElevation: number): void;
  orbit3dSyncCameraToSweep?(progress: number, maxDelta: number): void;
  /** viewportX/viewportY (0-1, origin top-left) and aspect anchor the dolly
   * on a screen point instead of the orbit target; omit all three to dolly
   * on-target as before. */
  orbit3dDolly?(
    factor: number,
    viewportX?: number,
    viewportY?: number,
    aspect?: number,
  ): void;
  /** Slide the orbit target across the camera plane; deltas are fractions of
   * the viewport height. */
  orbit3dPan?(deltaRight: number, deltaUp: number): void;
  resetOrbit3dCamera?(): void;
  /** Snap the orbit3d camera to a named pose ("default" or "side"). */
  setOrbit3dCameraPose?(pose: string): void;
  /** Complete any time-sliced background work (e.g. orbit3d point builds)
   * synchronously, for one-shot render paths such as thumbnails. */
  finishPendingWork?(): void;
  /**
   * Resize the on-screen backing store (device pixels). Cheap: it does not
   * reallocate simulation buffers. The grid is letterboxed into this area.
   */
  resizeDisplay(displayWidth: number, displayHeight: number): void;
  /**
   * (Re)allocate buffers for a new compute grid size. The grid (the kernel's
   * resolution) is independent of the display size.
   */
  setGrid(
    gridWidth: number,
    gridHeight: number,
    kernel: SimKernel,
    mode?: RenderMode,
    params?: SimParams,
  ): void;
  draw(frame: RendererBackendFrame): void;
  destroy(): void;
}

export interface ContainRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The largest centred rectangle that matches the grid's aspect ratio and fits
 * inside the display. Used to letterbox a fixed-resolution grid onto a canvas
 * of any size without distortion.
 */
export function containRect(
  displayWidth: number,
  displayHeight: number,
  gridWidth: number,
  gridHeight: number,
): ContainRect {
  if (displayWidth <= 0 || displayHeight <= 0 || gridWidth <= 0 || gridHeight <= 0) {
    return {
      x: 0,
      y: 0,
      width: Math.max(0, displayWidth),
      height: Math.max(0, displayHeight),
    };
  }

  const scale = Math.min(displayWidth / gridWidth, displayHeight / gridHeight);
  const width = Math.max(1, Math.round(gridWidth * scale));
  const height = Math.max(1, Math.round(gridHeight * scale));
  const x = Math.floor((displayWidth - width) / 2);
  const y = Math.floor((displayHeight - height) / 2);
  return { x, y, width, height };
}
