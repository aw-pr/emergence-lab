import { centreDecimal, decimalPattern, fixed, setCentre } from "./highPrecision.ts";
import { clampFractalParam } from "./fractalCanvas.ts";
import type { Renderer } from "./renderer.ts";
import type { ParamDescriptor, SimParams } from "./types.ts";

type HookSlug = "mandelbrot" | "julia-set" | "burning-ship";

interface View {
  centerX: string;
  centerY: string;
  zoom: number;
}

interface NextView {
  centerX?: number | string;
  centerY?: number | string;
  zoom?: number;
}

interface FractalCanvas extends HTMLCanvasElement {
  fractalView?: {
    readonly slug: HookSlug;
    view(): View;
    escape?(): ReturnType<Renderer["mandelbrotEscape"]>;
    setView(next: NextView): View;
    idle(): Promise<void>;
    frameLog(): ReturnType<Renderer["fractalFrameLog"]>;
    renders(): { full: number; preview: number };
  };
}

export function attachFractalHook(
  canvas: FractalCanvas,
  slug: HookSlug,
  schema: readonly ParamDescriptor[],
  renderer: Renderer,
  interactionPending: () => boolean,
  commit: (params: SimParams) => void,
): () => void {
  const view = (): View => {
    const params = renderer.currentParams();
    const { centerX, centerY, zoom } = params;
    if (slug === "mandelbrot") return {
      centerX: centreDecimal(params, "centerX"), centerY: centreDecimal(params, "centerY"), zoom: Number(zoom),
    };
    return { centerX: String(centerX), centerY: String(centerY), zoom: Number(zoom) };
  };

  const waiters = new Set<() => void>();
  let frame = 0;
  let disposed = false;
  const resolveIdle = (): void => {
    frame = 0;
    for (const resolve of waiters) resolve();
    waiters.clear();
  };
  const checkIdle = (): void => {
    if (interactionPending() || !renderer.isFractalFrameSettled()) {
      frame = requestAnimationFrame(checkIdle);
      return;
    }
    resolveIdle();
  };

  canvas.fractalView = {
    slug,
    view,
    ...(slug === "mandelbrot" ? { escape: () => renderer.mandelbrotEscape() } : {}),
    setView(next) {
      if (!next || typeof next !== "object" || Array.isArray(next)) {
        throw new TypeError("Expected an object with fractal view parameters");
      }
      const params = renderer.currentParams();
      for (const [key, raw] of Object.entries(next)) {
        if (key !== "centerX" && key !== "centerY" && key !== "zoom") {
          throw new TypeError(`Unknown fractal view parameter: ${key}`);
        }
        const value = key !== "zoom" && typeof raw === "string" && decimalPattern.test(raw)
          ? Number(raw) : raw;
        if (typeof value !== "number" || !Number.isFinite(value)) {
          throw new TypeError(`Invalid fractal view value for ${key}`);
        }
        if (slug === "mandelbrot" && key !== "zoom") {
          const bounds = schema.find(p => p.key === key)!;
          setCentre(params, key, fixed(raw), bounds.min!, bounds.max!);
        } else {
          params[key] = clampFractalParam(schema, key, value);
        }
      }
      commit(params);
      return view();
    },
    idle() {
      if (disposed) return Promise.resolve();
      return new Promise<void>((resolve) => {
        waiters.add(resolve);
        if (frame === 0) frame = requestAnimationFrame(checkIdle);
      });
    },
    renders: () => renderer.fractalRenderCounts(),
    frameLog: () => renderer.fractalFrameLog(),
  };

  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    resolveIdle();
    delete canvas.fractalView;
  };
}
