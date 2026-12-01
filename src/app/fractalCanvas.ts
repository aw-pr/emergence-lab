import { centreDecimal, decimal, fixed, setCentre, type CentreKey } from "./highPrecision.ts";
import { createFractalMotion } from "./fractalMotion.ts";
import { isEditableKeyboardEvent } from "./keyboardTarget.ts";
import type { ParamDescriptor, SimParams } from "./types.ts";
import {
  type FractalSlug,
  panByBitmapDelta,
  zoomAroundPoint,
  type FractalView,
} from "./fractalView.ts";

/** Slugs whose kernels use centre/zoom fractal navigation (see each kernel's init mapping). */
export const FRACTAL_SLUGS = new Set<string>([
  "mandelbrot",
  "julia-set",
  "burning-ship",
  "markus-lyapunov",
]);

export function isFractalSlug(slug: string): boolean {
  return FRACTAL_SLUGS.has(slug);
}

const PALETTE_CYCLE_SPEED_PARAM = "cycleSpeed";

export interface FractalPaletteCycleKeyboardOptions {
  slug: string;
  paramSchema: readonly ParamDescriptor[];
  getParams: () => SimParams;
  /** Push updated params through the renderer and refresh control widgets (no callback loops). */
  setParams: (next: SimParams) => void;
}

/**
 * Fractal-only: Arrow Up / Arrow Down adjust kernel palette `cycleSpeed`, clamped
 * to the param schema. Reverse animation is not expressible as negative speed
 * while schema min is 0 (kernels clamp); use Colour → cycle direction instead.
 */
export function attachFractalPaletteCycleKeyboard(
  options: FractalPaletteCycleKeyboardOptions,
): () => void {
  if (!FRACTAL_SLUGS.has(options.slug)) {
    return () => {};
  }

  const descriptor = options.paramSchema.find((p) => p.key === PALETTE_CYCLE_SPEED_PARAM);
  if (!descriptor || descriptor.type !== "number") {
    return () => {};
  }

  const step =
    typeof descriptor.step === "number" && descriptor.step > 0 ? descriptor.step : 0.001;
  const min = typeof descriptor.min === "number" ? descriptor.min : 0;
  const max = typeof descriptor.max === "number" ? descriptor.max : 1;
  const fallback =
    typeof descriptor.default === "number" ? descriptor.default : min;

  const abort = new AbortController();

  const onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key !== "ArrowUp" && ev.key !== "ArrowDown") return;
    if (ev.repeat) return;
    if (isEditableKeyboardEvent(ev)) return;

    ev.preventDefault();

    const params = options.getParams();
    const raw = params[PALETTE_CYCLE_SPEED_PARAM];
    const cur = typeof raw === "number" && Number.isFinite(raw) ? raw : fallback;
    const delta = ev.key === "ArrowUp" ? step : -step;
    const nextSpeed = Math.min(max, Math.max(min, cur + delta));
    if (nextSpeed === cur) return;

    options.setParams({ ...params, [PALETTE_CYCLE_SPEED_PARAM]: nextSpeed });
  };

  window.addEventListener("keydown", onKeyDown, { signal: abort.signal, capture: true });
  return () => abort.abort();
}

export interface FractalCanvasInteractionOptions {
  slug: FractalSlug;
  canvas: HTMLCanvasElement;
  paramSchema: readonly ParamDescriptor[];
  getParams: () => SimParams;
  previewParams: (next: SimParams) => void;
  commitParams: (next: SimParams) => void;
  canDive: (zoom: number) => boolean;
  onDiveChange: (running: boolean) => void;
}

export function clampFractalParam(
  schema: readonly ParamDescriptor[],
  key: string,
  value: number,
): number {
  const descriptor = schema.find((p) => p.key === key);
  if (descriptor?.type !== "number") return value;
  return Math.min(descriptor.max ?? Infinity, Math.max(descriptor.min ?? -Infinity, value));
}

export interface Orbit3DMarkerClientSnapshot {
  re: number;
  im: number;
  period: number;
  clientX: number;
  clientY: number;
}

export interface LogisticMandelbrotCanvasInteractionOptions {
  slug: string;
  canvas: HTMLCanvasElement;
  getMarker: () => Orbit3DMarkerClientSnapshot | null;
  moveMarker: (
    clientX: number,
    clientY: number,
  ) => Orbit3DMarkerClientSnapshot | null;
  orbit: (deltaCssX: number, deltaCssY: number) => void;
  pan: (deltaCssX: number, deltaCssY: number) => void;
  /** clientX/clientY anchor the dolly on that viewport point; omit both to
   * dolly on the orbit target. */
  dolly: (factor: number, clientX?: number, clientY?: number) => void;
  resetCamera: () => void;
  onMarkerChange: (marker: Orbit3DMarkerClientSnapshot) => void;
}

interface ActiveOrbitPointer {
  clientX: number;
  clientY: number;
  pointerType: string;
  moved: boolean;
  pan: boolean;
}

/** Logistic-Mandelbrot only: orbit camera, dolly, reset, and c-marker drag. */
export function attachLogisticMandelbrotCanvasInteractions(
  options: LogisticMandelbrotCanvasInteractionOptions,
): () => void {
  if (options.slug !== "logistic-mandelbrot") return () => {};

  const { canvas } = options;
  const abort = new AbortController();
  const { signal } = abort;
  const pointers = new Map<number, ActiveOrbitPointer>();
  const originalTouchAction = canvas.style.touchAction;
  let markerPointerId: number | null = null;
  let lastTapAt = 0;
  let lastTapX = 0;
  let lastTapY = 0;
  let multiTouchGesture = false;

  canvas.style.touchAction = "none";

  const markerHit = (ev: PointerEvent): boolean => {
    const marker = options.getMarker();
    if (!marker) return false;
    const radius = ev.pointerType === "touch" ? 32 : 21;
    return Math.hypot(ev.clientX - marker.clientX, ev.clientY - marker.clientY) <= radius;
  };

  const releasePointer = (pointerId: number): void => {
    try {
      canvas.releasePointerCapture(pointerId);
    } catch {
      /* capture may already have been released */
    }
  };

  canvas.addEventListener(
    "pointerdown",
    (ev) => {
      if (ev.button !== 0 && ev.button !== 2) return;
      ev.preventDefault();
      pointers.set(ev.pointerId, {
        clientX: ev.clientX,
        clientY: ev.clientY,
        pointerType: ev.pointerType,
        moved: false,
        pan: ev.button === 2 || ev.shiftKey,
      });
      canvas.setPointerCapture(ev.pointerId);

      if (pointers.size === 1 && !ev.shiftKey && ev.button === 0 && markerHit(ev)) {
        markerPointerId = ev.pointerId;
      } else if (pointers.size > 1) {
        markerPointerId = null;
        multiTouchGesture = true;
      }
    },
    { passive: false, signal },
  );

  canvas.addEventListener(
    "pointermove",
    (ev) => {
      const previous = pointers.get(ev.pointerId);
      if (!previous) return;
      ev.preventDefault();

      const before = Array.from(pointers.values());
      const dx = ev.clientX - previous.clientX;
      const dy = ev.clientY - previous.clientY;
      pointers.set(ev.pointerId, {
        ...previous,
        clientX: ev.clientX,
        clientY: ev.clientY,
        moved: previous.moved || Math.hypot(dx, dy) > 2,
      });

      if (pointers.size >= 2) {
        const after = Array.from(pointers.values());
        const beforeDistance = Math.hypot(
          before[0].clientX - before[1].clientX,
          before[0].clientY - before[1].clientY,
        );
        const afterDistance = Math.hypot(
          after[0].clientX - after[1].clientX,
          after[0].clientY - after[1].clientY,
        );
        if (beforeDistance > 0 && afterDistance > 0) {
          options.dolly(
            Math.min(1.25, Math.max(0.8, beforeDistance / afterDistance)),
            (after[0].clientX + after[1].clientX) / 2,
            (after[0].clientY + after[1].clientY) / 2,
          );
        }
        const centroidDx =
          (after[0].clientX + after[1].clientX - before[0].clientX - before[1].clientX) / 2;
        const centroidDy =
          (after[0].clientY + after[1].clientY - before[0].clientY - before[1].clientY) / 2;
        if (centroidDx !== 0 || centroidDy !== 0) options.pan(centroidDx, centroidDy);
        return;
      }

      if (markerPointerId === ev.pointerId) {
        const marker = options.moveMarker(ev.clientX, ev.clientY);
        if (marker) options.onMarkerChange(marker);
        return;
      }
      const active = pointers.get(ev.pointerId);
      if (active?.pan) {
        options.pan(dx, dy);
        return;
      }
      options.orbit(dx, dy);
    },
    { passive: false, signal },
  );

  const endPointer = (ev: PointerEvent): void => {
    const pointer = pointers.get(ev.pointerId);
    if (!pointer) return;
    ev.preventDefault();
    releasePointer(ev.pointerId);
    pointers.delete(ev.pointerId);
    if (markerPointerId === ev.pointerId) markerPointerId = null;

    if (
      ev.type === "pointerup" &&
      pointer.pointerType === "touch" &&
      !pointer.moved &&
      !multiTouchGesture
    ) {
      const now = performance.now();
      const nearPrevious = Math.hypot(ev.clientX - lastTapX, ev.clientY - lastTapY) < 32;
      if (now - lastTapAt < 320 && nearPrevious) {
        options.resetCamera();
        lastTapAt = 0;
      } else {
        lastTapAt = now;
        lastTapX = ev.clientX;
        lastTapY = ev.clientY;
      }
    }
    if (pointers.size === 0) multiTouchGesture = false;
  };

  canvas.addEventListener("pointerup", endPointer, { passive: false, signal });
  canvas.addEventListener("pointercancel", endPointer, { passive: false, signal });

  canvas.addEventListener(
    "wheel",
    (ev) => {
      ev.preventDefault();
      const sensitivity = ev.ctrlKey
        ? 0.012
        : ev.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? 0.08
          : 0.0015;
      const factor = Math.exp(ev.deltaY * sensitivity);
      options.dolly(Math.min(1.35, Math.max(1 / 1.35, factor)), ev.clientX, ev.clientY);
    },
    { passive: false, signal },
  );

  canvas.addEventListener(
    "dblclick",
    (ev) => {
      ev.preventDefault();
      options.resetCamera();
    },
    { signal },
  );

  canvas.addEventListener(
    "contextmenu",
    (ev) => ev.preventDefault(),
    { signal },
  );

  const initialMarker = options.getMarker();
  if (initialMarker) options.onMarkerChange(initialMarker);

  return () => {
    abort.abort();
    for (const pointerId of pointers.keys()) releasePointer(pointerId);
    pointers.clear();
    canvas.style.touchAction = originalTouchAction;
  };
}

interface Contact {
  x: number;
  y: number;
}

interface Grip {
  point: Contact;
  spread: number;
}

interface GripStart {
  view: FractalView;
  grip: Grip;
}

export function attachFractalCanvasInteractions(options: FractalCanvasInteractionOptions) {
  const { canvas, slug, paramSchema, getParams } = options;
  const abort = new AbortController();
  const listener = { signal: abort.signal, passive: false };
  const touchAction = canvas.style.touchAction;
  canvas.style.touchAction = "none";

  const clamp = (key: keyof FractalView, value: number) => clampFractalParam(paramSchema, key, value);
  // Ease and pan in plane offsets about the start of the gesture. Offsets
  // stay small even when adding one pixel to the displayed double would do nothing.
  const centreBounds = {
    centerX: paramSchema.find(p => p.key === "centerX")!,
    centerY: paramSchema.find(p => p.key === "centerY")!,
  };
  const originCentre = { centerX: 0n, centerY: 0n };
  let homeTarget: SimParams | null = null;
  const rebase = () => {
    if (slug !== "mandelbrot") return;
    const params = getParams();
    originCentre.centerX = fixed(centreDecimal(params, "centerX"));
    originCentre.centerY = fixed(centreDecimal(params, "centerY"));
  };
  const relative = (params: SimParams, key: CentreKey) => slug === "mandelbrot"
    ? Number(decimal(fixed(centreDecimal(params, key)) - originCentre[key])) : Number(params[key]);
  const limitOffset = (key: CentreKey, offset: number) => {
    if (slug !== "mandelbrot") return clamp(key, offset);
    const { min, max } = centreBounds[key];
    return Math.min(Number(decimal(fixed(max!) - originCentre[key])),
      Math.max(Number(decimal(fixed(min!) - originCentre[key])), offset));
  };
  const paramsFor = (view: FractalView, home?: SimParams | null): SimParams => {
    const params = { ...getParams(), ...view };
    if (slug === "mandelbrot") {
      for (const key of ["centerX", "centerY"] as const) {
        const { min, max } = centreBounds[key];
        const value = home ? fixed(centreDecimal(home, key)) : originCentre[key] + fixed(view[key]);
        setCentre(params, key, value, min!, max!);
      }
    }
    return params;
  };
  const motion = createFractalMotion({
    current() {
      const params = getParams();
      return { centerX: relative(params, "centerX"), centerY: relative(params, "centerY"), zoom: Number(params.zoom) };
    },
    constrain: v => ({
      centerX: limitOffset("centerX", v.centerX),
      centerY: limitOffset("centerY", v.centerY),
      zoom: clamp("zoom", v.zoom),
    }),
    canDive: options.canDive,
    onDiveChange(running) {
      if (!running) {
        // A finger still on the glass must not resume a drag from the old view.
        origin = null;
        moved = true;
      }
      options.onDiveChange(running);
    },
    present(view) {
      options.previewParams(paramsFor(view));
      // Keep steering offsets relative to the latest exact centre, even after
      // a dive spans many orders of magnitude in one continuous drag.
      if (motion.isDiving()) rebase();
    },
    commit(view) {
      options.commitParams(paramsFor(view, homeTarget));
      homeTarget = null;
    },
  });

  const bitmap = (point: Contact): Contact => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (point.x - rect.left) * canvas.width / (rect.width || 1),
      y: (point.y - rect.top) * canvas.height / (rect.height || 1),
    };
  };
  const anchored = (from: FractalView, point: Contact, zoom: number): FractalView => {
    // Classic grids measure pixel centres upwards from the lower left.
    const anchor = slug === "markus-lyapunov" ? point : { x: point.x - 0.5, y: canvas.height - 0.5 - point.y };
    return zoomAroundPoint(slug, from, canvas.width, canvas.height, anchor, clamp("zoom", zoom));
  };
  const zoomBy = (factor: number, pointer?: Contact): void => {
    stopDive();
    const zoom = clamp("zoom", motion.targetZoom() * factor);
    homeTarget = null;
    if (slug === "mandelbrot" && !contacts.size && !safari) {
      motion.cancel();
      rebase();
    }
    const from = motion.current();
    motion.glide(pointer ? anchored(from, bitmap(pointer), zoom) : { ...from, zoom });
  };
  const contacts = new Map<number, Contact>();
  let origin: GripStart | null = null;
  let multiTouch = false;
  let moved = false;
  let lastPointer: Contact = { x: 0, y: 0 };
  let lastTap: { point: Contact; time: number } | null = null;
  let doubleTap: { point: Contact; time: number } | null = null;
  let safari: GripStart | null = null;
  let pinchOwner: "pointer" | "safari" | null = null;
  const position = (ev: MouseEvent): Contact => ({ x: ev.clientX, y: ev.clientY });

  function grip(): Grip {
    const [a, b] = contacts.values();
    if (!b) return { point: a, spread: 1 };
    return {
      point: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      spread: Math.hypot(b.x - a.x, b.y - a.y),
    };
  }

  function moveGrip(start: GripStart, next: Grip): void {
    const from = bitmap(start.grip.point);
    const to = bitmap(next.point);
    if (start.grip.spread === 0) {
      if (next.spread > 0) start.grip = next;
      return;
    }
    const zoom = start.view.zoom * next.spread / start.grip.spread;
    const view = zoom === start.view.zoom ? start.view : anchored(start.view, from, zoom);
    motion.move(panByBitmapDelta(slug, view, canvas.width, canvas.height, to.x - from.x, to.y - from.y));
  }

  canvas.addEventListener("wheel", ev => {
    ev.preventDefault();
    if ((contacts.size || safari) && !motion.isDiving()) return;
    const lines = ev.deltaMode === WheelEvent.DOM_DELTA_LINE;
    const sensitivity = ev.ctrlKey ? 0.02 : lines ? 0.47 : 0.0025;
    const ceiling = ev.ctrlKey || lines ? 1.7 : 1.35;
    zoomBy(Math.min(ceiling, Math.max(1 / ceiling, Math.exp(-ev.deltaY * sensitivity))), position(ev));
  }, listener);

  canvas.addEventListener("dblclick", ev => {
    ev.preventDefault();
    const point = position(ev);
    // Some browsers also emit a compatibility dblclick for the same two taps.
    if (doubleTap && performance.now() - doubleTap.time < 500 &&
        Math.hypot(point.x - doubleTap.point.x, point.y - doubleTap.point.y) < 28) return;
    zoomBy(2, point);
  }, listener);

  canvas.addEventListener("pointerdown", ev => {
    if (ev.button !== 0 || (contacts.size && (ev.pointerType !== "touch" || ev.isPrimary))) return;
    ev.preventDefault();
    if (contacts.size) motion.stopDive();
    homeTarget = null;
    if (!contacts.size && !safari && !motion.pending()) rebase();
    motion.hold();
    lastPointer = position(ev);
    contacts.set(ev.pointerId, lastPointer);
    canvas.setPointerCapture(ev.pointerId);
    if (contacts.size === 1) moved = false;
    else {
      multiTouch = true;
      lastTap = null;
      pinchOwner ??= "pointer";
    }
    origin = { view: motion.current(), grip: grip() };
  }, listener);

  function updatePointer(ev: PointerEvent): void {
    const previous = contacts.get(ev.pointerId);
    lastPointer = position(ev);
    if (!previous || !origin || pinchOwner === "safari") return;
    if (lastPointer.x === previous.x && lastPointer.y === previous.y) return;
    ev.preventDefault();
    contacts.set(ev.pointerId, lastPointer);
    const next = grip();
    if (!multiTouch && !moved && ev.pointerType === "touch" &&
        Math.hypot(next.point.x - origin.grip.point.x, next.point.y - origin.grip.point.y) < 3) return;
    moved = true;
    if (motion.isDiving()) {
      // Use each delta at the scale currently under the pointer.
      moveGrip({ view: motion.current(), grip: origin.grip }, next);
      origin.grip = next;
      return;
    }
    moveGrip(origin, next);
  }
  canvas.addEventListener("pointermove", updatePointer, listener);

  function endPointer(ev: PointerEvent): void {
    if (!contacts.has(ev.pointerId)) return;
    if (ev.type === "pointerup") updatePointer(ev);
    if (ev.type === "pointerup" && !moved) motion.stopDive();
    contacts.delete(ev.pointerId);
    if (canvas.hasPointerCapture(ev.pointerId)) canvas.releasePointerCapture(ev.pointerId);
    if (contacts.size) {
      if (!safari && pinchOwner === "safari" && contacts.size === 1) pinchOwner = null;
      origin = { view: motion.current(), grip: grip() };
      return;
    }
    if (!safari || pinchOwner !== "safari") motion.release();
    if (ev.pointerType === "touch") {
      const now = performance.now();
      const point = position(ev);
      if (ev.type === "pointerup" && !multiTouch && !moved && !safari) {
        if (lastTap && now - lastTap.time <= 350 && Math.hypot(point.x - lastTap.point.x, point.y - lastTap.point.y) < 28) {
          doubleTap = { point, time: now };
          zoomBy(2, point);
          lastTap = null;
        } else lastTap = { time: now, point };
      } else lastTap = null;
    }
    origin = null;
    multiTouch = false;
    if (!safari) pinchOwner = null;
  }
  canvas.addEventListener("pointerup", endPointer, listener);
  canvas.addEventListener("pointercancel", endPointer, listener);
  canvas.addEventListener("lostpointercapture", endPointer, listener);

  type GestureEvent = Event & { clientX?: number; clientY?: number; scale?: number };
  const gesturePoint = (ev: GestureEvent): Contact => ({
    x: ev.clientX ?? lastPointer.x, y: ev.clientY ?? lastPointer.y,
  });
  canvas.addEventListener("gesturestart", (ev: GestureEvent) => {
    ev.preventDefault();
    motion.stopDive();
    homeTarget = null;
    if (!contacts.size && !safari && !motion.pending()) rebase();
    motion.hold();
    safari = { view: motion.current(), grip: { point: gesturePoint(ev), spread: 1 } };
    lastTap = null;
  }, listener);
  canvas.addEventListener("gesturechange", (ev: GestureEvent) => {
    ev.preventDefault();
    if (!safari || pinchOwner === "pointer" || !(Number(ev.scale) > 0)) return;
    pinchOwner = "safari";
    multiTouch = true;
    moveGrip(safari, { point: gesturePoint(ev), spread: Number(ev.scale) });
  }, listener);
  canvas.addEventListener("gestureend", ev => {
    ev.preventDefault();
    safari = null;
    if (pinchOwner === "safari" && contacts.size === 1) {
      origin = { view: motion.current(), grip: grip() };
      pinchOwner = null;
    }
    if (!contacts.size) {
      motion.release();
      pinchOwner = null;
      multiTouch = false;
    }
  }, listener);

  function cancel(): void {
    homeTarget = null;
    motion.cancel();
    for (const id of contacts.keys()) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    contacts.clear();
    origin = null;
    safari = null;
    pinchOwner = null;
    lastTap = null;
    doubleTap = null;
    multiTouch = false;
    moved = false;
  }

  function stopDive(): void {
    if (!motion.isDiving()) return;
    motion.stopDive();
    cancel();
  }

  return {
    zoomBy,
    toggleDive() {
      if (motion.isDiving()) {
        stopDive();
      } else if (!document.hidden && motion.canStartDive()) {
        cancel();
        rebase();
        motion.startDive();
      }
    },
    stopDive,
    home(defaults: SimParams) {
      stopDive();
      if (!contacts.size && !safari) rebase();
      homeTarget = defaults;
      motion.glide({
        centerX: relative(defaults, "centerX"), centerY: relative(defaults, "centerY"), zoom: Number(defaults.zoom),
      });
    },
    isPending: () => motion.pending() || origin !== null || (safari !== null && pinchOwner !== "pointer"),
    cancel,
    dispose() {
      abort.abort();
      motion.stopDive();
      cancel();
      canvas.style.touchAction = touchAction;
    },
  };
}
