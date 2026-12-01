import type { FractalView } from "./fractalView.ts";

interface MotionOptions {
  current(): FractalView;
  constrain(view: FractalView): FractalView;
  present(view: FractalView): void;
  commit(view: FractalView): void;
  canDive(zoom: number): boolean;
  onDiveChange(running: boolean): void;
}

const GLIDE_MS = 400;
const STICKY_ZOOM_DOUBLINGS_PER_SECOND = 1;

export function createFractalMotion(options: MotionOptions) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let glide: { from: FractalView; to: FractalView; start: number } | null = null;
  let dive: { start: number; startZoom: number } | null = null;
  let held: FractalView | null = null;
  let releasePending = false;
  let frame = 0;

  function cancel(): void {
    cancelAnimationFrame(frame);
    frame = 0;
    glide = null;
    held = null;
    releasePending = false;
    if (dive) {
      dive = null;
      options.onDiveChange(false);
    }
  }

  function land(view: FractalView): void {
    cancel();
    options.commit(options.constrain(view));
  }

  function schedule(): void {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function paint(): void {
    frame = 0;
    if (dive) {
      const elapsed = (performance.now() - dive.start) / 1000;
      const zoom = dive.startZoom * 2 ** (elapsed * STICKY_ZOOM_DOUBLINGS_PER_SECOND);
      const view = options.constrain({ ...(held ?? options.current()), zoom });
      if (!options.canDive(view.zoom)) {
        land(options.current());
        return;
      }
      if (view.zoom < zoom) {
        land(view);
        return;
      }
      held = null;
      options.present(view);
      schedule();
    } else if (glide) {
      const elapsed = (performance.now() - glide.start) / GLIDE_MS;
      const { from, to } = glide;
      if (elapsed >= 1 || reducedMotion.matches) {
        land(to);
        return;
      }
      const ease = 1 - (1 - elapsed) ** 3;
      const logRatio = Math.log(to.zoom / from.zoom);
      const zoom = from.zoom * Math.exp(logRatio * ease);
      // A fixed screen point's plane offset is proportional to 1/zoom.
      const travel = logRatio === 0 ? ease : Math.expm1(-logRatio * ease) / Math.expm1(-logRatio);
      options.present(options.constrain({
        zoom,
        centerX: from.centerX + (to.centerX - from.centerX) * travel,
        centerY: from.centerY + (to.centerY - from.centerY) * travel,
      }));
      schedule();
    } else if (held) {
      options.present(held);
      if (releasePending) scheduleLanding();
    }
  }

  function scheduleLanding(): void {
    frame = requestAnimationFrame(() => { if (held) land(held); });
  }

  return {
    current: () => held ?? options.current(),
    targetZoom: () => glide?.to.zoom ?? held?.zoom ?? options.current().zoom,
    hold() {
      if (glide || releasePending) {
        const view = held ?? options.current();
        cancel();
        held = view;
      }
    },
    pending: () => dive !== null || glide !== null || held !== null,
    isDiving: () => dive !== null,
    canStartDive() {
      const view = options.current();
      return options.canDive(view.zoom) && options.constrain({ ...view, zoom: Infinity }).zoom > view.zoom;
    },
    startDive() {
      cancel();
      dive = { start: performance.now(), startZoom: options.current().zoom };
      options.onDiveChange(true);
      schedule();
    },
    stopDive() {
      if (dive) land(options.current());
    },
    glide(to: FractalView) {
      const from = options.current();
      cancel();
      if (reducedMotion.matches) {
        land(to);
        return;
      }
      glide = { from, to, start: performance.now() };
      schedule();
    },
    move(view: FractalView) {
      if (glide || releasePending) cancel();
      held = options.constrain(view);
      schedule();
    },
    release() {
      if (dive || !held || releasePending) return;
      releasePending = true;
      if (!frame) scheduleLanding();
    },
    cancel,
  };
}
