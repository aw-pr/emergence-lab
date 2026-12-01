import { MetricsHistory, chartOpening, linePoints } from "./metricsHistory.ts";
import type { MetricDescriptor } from "./types.ts";

const SVG_NS = "http://www.w3.org/2000/svg";
/** The plot's own units; the SVG stretches them over whatever box CSS gives it. */
const PLOT_WIDTH = 1000;
const PLOT_HEIGHT = 100;

/**
 * Categorical line colours in a fixed order, checked as a set for separation
 * under colour-vision deficiency and for contrast on the lab's dark surface.
 * A schema longer than the set carries on round the hue wheel by the golden
 * angle, so no two lines of one chart share a stroke.
 */
const LINE_COLOURS = [
  "#338ced",
  "#e76624",
  "#00a888",
  "#d28e05",
  "#e24d8b",
  "#0aac23",
  "#9887ef",
  "#eb6263",
] as const;

function lineColour(index: number): string {
  if (index < LINE_COLOURS.length) return LINE_COLOURS[index];
  const hue = ((index * 137.508) % 360).toFixed(1);
  return `hsl(${hue} 72% 64%)`;
}

export interface MetricsChart {
  readonly root: HTMLElement;
  /** Add one reading per metric, in schema order. */
  sample(values: ArrayLike<number>): void;
  clear(): void;
}

function pathData(points: readonly number[]): string {
  let d = "";
  for (let i = 0; i < points.length; i += 2) {
    const x = (points[i] * PLOT_WIDTH).toFixed(1);
    const y = (points[i + 1] * PLOT_HEIGHT).toFixed(2);
    d += `${i === 0 ? "M" : "L"}${x} ${y}`;
  }
  return d;
}

/**
 * A small live chart built from a kernel's metric descriptors alone. It keeps
 * sampling while collapsed, so expanding shows the whole run so far, and
 * while expanded it redraws in the same call as each sample and each clear.
 */
export function createMetricsChart(schema: readonly MetricDescriptor[]): MetricsChart {
  const history = new MetricsHistory(schema.length);

  const root = document.createElement("div");
  root.className = "metrics-chart";
  root.setAttribute("data-metrics-chart", "");
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", "Metrics");

  const body = document.createElement("div");
  body.className = "metrics-chart__body";

  const legend = document.createElement("div");
  legend.className = "metrics-chart__legend";

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "metrics-chart__svg");
  svg.setAttribute("viewBox", `0 0 ${PLOT_WIDTH} ${PLOT_HEIGHT}`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");

  const readings: HTMLElement[] = [];
  const lines: SVGPathElement[] = [];
  schema.forEach((descriptor, index) => {
    const colour = lineColour(index);

    const row = document.createElement("div");
    row.className = "metrics-chart__row";
    row.setAttribute("data-metric-label", descriptor.key);
    const swatch = document.createElement("span");
    swatch.className = "metrics-chart__swatch";
    swatch.style.background = colour;
    const label = document.createElement("span");
    label.className = "metrics-chart__label";
    label.textContent = descriptor.label;
    label.title = descriptor.label;
    const reading = document.createElement("span");
    reading.className = "metrics-chart__value";
    row.append(swatch, label, reading);
    legend.appendChild(row);
    readings.push(reading);

    const line = document.createElementNS(SVG_NS, "path");
    line.setAttribute("class", "metrics-chart__line");
    line.setAttribute("data-metric-line", descriptor.key);
    line.setAttribute("stroke", colour);
    svg.appendChild(line);
    lines.push(line);
  });

  const plot = document.createElement("div");
  plot.className = "metrics-chart__plot";
  plot.appendChild(svg);
  body.append(legend, plot);

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "metrics-chart__toggle";
  toggle.textContent = "Chart";

  root.append(body, toggle);

  const draw = (): void => {
    const times = history.times();
    const values = history.values();
    const latest = history.latest();
    schema.forEach((descriptor, index) => {
      readings[index].textContent = latest ? latest[index].toPrecision(3) : "";
      lines[index].setAttribute(
        "d",
        pathData(linePoints(times, values[index], descriptor.range)),
      );
    });
  };

  let expanded = false;
  const setExpanded = (next: boolean): void => {
    expanded = next;
    root.setAttribute("data-expanded", String(next));
    toggle.setAttribute("aria-expanded", String(next));
    toggle.setAttribute("aria-label", next ? "Hide chart" : "Show chart");
    if (next) draw();
  };
  toggle.addEventListener("click", () => setExpanded(!expanded));
  setExpanded(chartOpening(schema) === "expanded");

  Object.defineProperty(root, "metricsHistory", {
    value: Object.freeze({
      keys: Object.freeze(schema.map((descriptor) => descriptor.key)),
      capacity: history.capacity,
      get count() {
        return history.count;
      },
      get stride() {
        return history.stride;
      },
      times: () => history.times(),
      values: () => history.values(),
      latest: () => history.latest(),
    }),
  });

  return {
    root,
    sample(values) {
      history.push(values);
      if (expanded) draw();
    },
    clear() {
      history.clear();
      if (expanded) draw();
    },
  };
}
