import type { DisplayOptions, RenderMode } from "./rendererBackend.ts";

export function trailFadeFor(
  mode: RenderMode,
  displayOptions: DisplayOptions,
  frameSeconds?: number,
): number {
  if (mode !== "particle") return 0;
  const fade = displayOptions.trailFade;
  if (typeof fade !== "number" || !Number.isFinite(fade) || fade <= 0) return 0;

  const referenceFade = Math.min(0.985, fade);
  if (frameSeconds === undefined || !Number.isFinite(frameSeconds) || frameSeconds <= 0) {
    return referenceFade;
  }
  return referenceFade ** (60 * Math.min(frameSeconds, 0.1));
}
