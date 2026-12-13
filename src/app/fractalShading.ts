export interface FractalShading {
  shading: "flat" | "lit";
  lightAngle: number;
  relief: number;
  gloss: number;
  texture: number;
}

export const DEFAULT_FRACTAL_SHADING: Readonly<FractalShading> = {
  shading: "lit", lightAngle: 135, relief: 1, gloss: 0.5, texture: 0.3,
};

export const shadingRanges = [
  { key: "lightAngle", label: "Light angle (°)", max: 360, step: 1 },
  { key: "relief", label: "Relief", max: 2, step: 0.05 },
  { key: "gloss", label: "Gloss", max: 1, step: 0.05 },
  { key: "texture", label: "Texture", max: 1, step: 0.05 },
] as const;

export function sanitiseFractalShading(raw: unknown): FractalShading {
  const result = { ...DEFAULT_FRACTAL_SHADING };
  if (!raw || typeof raw !== "object") return result;
  const stored = raw as Record<string, unknown>;
  if (stored.shading === "lit" || stored.shading === "flat") result.shading = stored.shading;
  for (const { key, max, step } of shadingRanges) {
    const value = stored[key];
    if (typeof value === "number" && value >= 0 && value <= max) {
      result[key] = Math.round(value * (1 / step)) / (1 / step);
    }
  }
  return result;
}
