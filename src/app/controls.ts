import { DEFAULT_FRACTAL_SHADING, shadingRanges, type FractalShading } from "./fractalShading.ts";
import { centreDecimal, decimalPattern, exactKey, fixed, setCentre } from "./highPrecision.ts";
import type { ParamDescriptor, SimParams } from "./types.ts";
import { siteOwnsChrome } from "./chrome.ts";
import {
  COLOUR_PRESETS,
  type ColourMapOptions,
  type ColourPreset,
} from "./colormap.ts";
import {
  clearBounds,
  clearRenderOptions,
  clearResolution,
  clearValues,
  loadBounds,
  loadSectionCollapsed,
  loadValues,
  saveBounds,
  saveRenderOptions,
  saveResolution,
  saveSectionCollapsed,
  saveValues,
  type SliderBounds,
} from "./persistence.ts";
import type { ParamPreset } from "./presets.ts";
import type { DisplayOptions, ResolutionPreset } from "./renderer.ts";
import {
  encodeStoredValues,
  isLegacyStoredValues,
  migrateLegacyStoredValues,
  RETIRED_DEFAULTS,
} from "./paramPersistence.ts";

/**
 * A collapsible, headed control section. Open by default; a user's toggle is
 * remembered per sim and section label.
 */
export function collapsibleSection(
  slug: string,
  label: string,
  className: string,
): HTMLDetailsElement {
  const section = document.createElement("details");
  section.className = className;
  section.open = loadSectionCollapsed(slug, label) !== true;
  const summary = document.createElement("summary");
  summary.textContent = label;
  section.appendChild(summary);
  section.addEventListener("toggle", () => {
    saveSectionCollapsed(slug, label, !section.open);
  });
  return section;
}

export interface ControlsCallbacks {
  onPlayPause: () => void;
  onReset: () => void;
  onToggleFullscreen: () => void;
  onStepsPerFrameChange: (value: number) => void;
  onFractalShadingChange: (next: FractalShading) => void;
  onColourChange: (next: ColourMapOptions) => void;
  onDisplayChange: (next: DisplayOptions) => void;
  onParamChange: (next: SimParams) => void;
  onResolutionChange: (preset: ResolutionPreset) => void;
  onAutoCycleChange: (enabled: boolean) => void;
}

/** The neutral kernel-preset option: factory defaults, named by no preset. */
const KERNEL_DEFAULT_PRESET = "__default__";

const RESOLUTION_OPTIONS: ReadonlyArray<{
  value: ResolutionPreset;
  label: string;
}> = [
  { value: "performance", label: "Performance (fastest)" },
  { value: "balanced", label: "Balanced" },
  { value: "high", label: "High" },
  { value: "ultra", label: "Ultra" },
];

// Opt-in tier: only worth its cost on sims whose builder consumes the extra
// cells (orbit3d point clouds); hidden from the dropdown everywhere else.
const EXTREME_RESOLUTION_OPTION = {
  value: "extreme",
  label: "Extreme (slowest, huge point cloud)",
} as const satisfies { value: ResolutionPreset; label: string };

export interface StepsControlOptions {
  label: string;
  min: number;
  max: number;
  step: number;
}

export interface ControlsOptions {
  slug: string;
  presetSession?: boolean;
  container: HTMLElement;
  simName: string;
  paramSchema: readonly ParamDescriptor[];
  paramPresets: readonly ParamPreset[];
  initialParams: SimParams;
  /** Factory-default params (schema defaults + per-sim overrides), ignoring persistence. Used by "Reset to defaults". */
  defaultParams: SimParams;
  /**
   * The preset this simulation opens on: its full opening values, which "Reset
   * to defaults" returns to, and whether the panel opened on them.
   */
  openingPreset?: { id: string; params: SimParams; shown: boolean };
  initialStepsPerFrame: number;
  defaultStepsPerFrame?: number;
  stepsControl: StepsControlOptions;
  fractalShading?: FractalShading;
  initialColourOptions: ColourMapOptions;
  /** Factory-default colour options, ignoring persistence. Used by "Reset to defaults". */
  defaultColourOptions: ColourMapOptions;
  initialDisplayOptions: DisplayOptions;
  /** Factory-default display options, ignoring persistence. Used by "Reset to defaults". */
  defaultDisplayOptions: DisplayOptions;
  initialResolution: ResolutionPreset;
  /** Factory-default resolution, ignoring persistence. Used by "Reset to defaults". */
  defaultResolution: ResolutionPreset;
  /** Show the simulation-resolution preset selector (omit for fractals). */
  showResolutionControl?: boolean;
  /** Offer the "Extreme" grid-quality tier (orbit3d point-cloud sims only). */
  showExtremeResolution?: boolean;
  /** Show the particle-trail fade slider (particle-mode sims only). */
  showTrailControl?: boolean;
  /**
   * Show the display "Point size (px)" slider. Off for sims whose kernel
   * declares its own pointSize param: that one wins in the renderer, so
   * showing both puts two identically-labelled sliders in the panel, only one
   * of which does anything.
   */
  showDotSizeControl?: boolean;
  /** Show the "Avalanche glow" switch (height-mapped sims only). */
  showAvalancheGlowControl?: boolean;
  /** Show the "Auto-cycle runs" toggle (sims whose kernel reports isComplete()). */
  showAutoCycleControl?: boolean;
  /** Initial auto-cycle state (persisted or per-sim default). */
  initialAutoCycle?: boolean;
  /** Factory-default auto-cycle state, ignoring persistence. Used by "Reset to defaults". */
  defaultAutoCycle?: boolean;
  callbacks: ControlsCallbacks;
  /** Mandelbrot / Julia / Burning Ship: palette cycle direction + key hint (does not duplicate cycle speed slider). */
  fractalPaletteCycleUi?: boolean;
  /**
   * Kernel param keys hoisted into the top "View" group alongside grid
   * quality, kernel preset, and palette. Remaining schema params stay in the
   * Parameters section.
   */
  viewParamKeys?: readonly string[];
  /** Show the arrow-key cycle-speed hint beside the cycle-direction select. */
  paletteCycleKeyboardHint?: boolean;
}

/**
 * Renders a control panel auto-generated from a kernel's paramSchema.
 *
 * No per-sim branching. number → labelled slider, boolean → checkbox,
 * enum → dropdown. Any change pushes a fresh SimParams object via
 * callbacks.onParamChange (the renderer will re-init the kernel).
 */
export class ControlsPanel {
  private readonly slug: string;
  private readonly presetSession: boolean;
  private stepsPerFrame: number;
  private readonly container: HTMLElement;
  private readonly callbacks: ControlsCallbacks;
  private readonly paramSchema: readonly ParamDescriptor[];
  private readonly initialStepsPerFrame: number;
  private readonly stepsControl: StepsControlOptions;
  private readonly defaultColourOptions: ColourMapOptions;
  private readonly defaultDisplayOptions: DisplayOptions;
  private readonly defaultParams: SimParams;
  private readonly openingPreset?: ControlsOptions["openingPreset"];
  private readonly defaultResolution: ResolutionPreset;
  private readonly showResolutionControl: boolean;
  private readonly showExtremeResolution: boolean;
  private readonly showTrailControl: boolean;
  private readonly showDotSizeControl: boolean;
  private readonly showAvalancheGlowControl: boolean;
  private readonly showAutoCycleControl: boolean;
  private readonly defaultAutoCycle: boolean;
  private autoCycle: boolean;
  private autoCycleInput?: HTMLInputElement;
  private params: SimParams;
  private fractalShading?: FractalShading;
  private shadingSelect?: HTMLSelectElement;
  private colourOptions: ColourMapOptions;
  private displayOptions: DisplayOptions;
  private resolution: ResolutionPreset;
  private resolutionSelect?: HTMLSelectElement;
  private kernelPresetSelect?: HTMLSelectElement;
  private readonly paramInputs = new Map<
    string,
    HTMLInputElement | HTMLSelectElement
  >();
  private readonly paramValueLabels = new Map<string, HTMLSpanElement>();
  private readonly numberBoundEditors = new Map<
    string,
    {
      descriptor: ParamDescriptor;
      input: HTMLInputElement;
      valueLabel: HTMLSpanElement;
      minInput: HTMLInputElement;
      maxInput: HTMLInputElement;
    }
  >();
  private playPauseBtn!: HTMLButtonElement;
  private transport!: HTMLElement;
  private fpsLabel!: HTMLSpanElement;
  private iterationLabel!: HTMLSpanElement;
  private stepsInput?: HTMLInputElement;
  private stepsValueLabel?: HTMLSpanElement;
  private colourPresetSelect?: HTMLSelectElement;
  private cycleDirectionSelect?: HTMLSelectElement;
  private invertInput?: HTMLInputElement;
  private avalancheGlowInput?: HTMLInputElement;
  private readonly colourRangeControls = new Map<
    string,
    {
      input: HTMLInputElement;
      valueLabel: HTMLSpanElement;
      step: number;
    }
  >();
  private activeInfoButton: HTMLButtonElement | null = null;
  private activeInfoPopover: HTMLElement | null = null;
  private readonly infoDismissAbort = new AbortController();

  constructor(options: ControlsOptions) {
    this.slug = options.slug;
    this.presetSession = options.presetSession ?? false;
    this.stepsPerFrame = options.initialStepsPerFrame;
    this.container = options.container;
    this.callbacks = options.callbacks;
    this.paramSchema = options.paramSchema;
    this.initialStepsPerFrame = options.defaultStepsPerFrame ?? options.initialStepsPerFrame;
    this.stepsControl = options.stepsControl;
    this.defaultColourOptions = { ...options.defaultColourOptions };
    this.defaultDisplayOptions = { ...options.defaultDisplayOptions };
    this.defaultParams = { ...options.defaultParams };
    this.openingPreset = options.openingPreset;
    this.defaultResolution = options.defaultResolution;
    this.showResolutionControl = options.showResolutionControl ?? true;
    this.showExtremeResolution = options.showExtremeResolution ?? false;
    this.showTrailControl = options.showTrailControl ?? false;
    this.showDotSizeControl = options.showDotSizeControl ?? true;
    this.showAvalancheGlowControl = options.showAvalancheGlowControl ?? false;
    this.showAutoCycleControl = options.showAutoCycleControl ?? false;
    this.defaultAutoCycle = options.defaultAutoCycle ?? false;
    this.autoCycle = options.initialAutoCycle ?? this.defaultAutoCycle;
    this.params = this.presetSession ? { ...options.initialParams } : restorePersistedParams(
      options.slug,
      options.paramSchema,
      options.initialParams,
    );
    this.fractalShading = options.fractalShading;
    this.colourOptions = { ...options.initialColourOptions };
    this.displayOptions = { ...options.initialDisplayOptions };
    this.resolution = options.initialResolution;
    this.render(options);

    document.addEventListener(
      "pointerdown",
      (event) => {
        if (!this.activeInfoButton || !this.activeInfoPopover) return;
        const target = event.target as Node | null;
        if (
          target &&
          (this.activeInfoButton.contains(target) ||
            this.activeInfoPopover.contains(target))
        ) {
          return;
        }
        // Switching straight from one info button to another is handled by
        // that button's own click handler (openInfoPopover closes the prior
        // popover before opening its own). Closing here instead, on
        // pointerdown, would reflow the layout mid-gesture and shift the
        // target button out from under the pointer before the click lands.
        if (
          target instanceof Element &&
          target.closest(".control__info-button")
        ) {
          return;
        }
        this.closeInfoPopover();
      },
      { signal: this.infoDismissAbort.signal, capture: true },
    );
    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape") this.closeInfoPopover();
      },
      { signal: this.infoDismissAbort.signal },
    );
  }

  /** Places a section owned by the view (the preset tools) directly under the
   *  transport row, above the generated sections. */
  insertAfterTransport(section: HTMLElement): void {
    this.transport.after(section);
  }

  /** Detaches document-level listeners backing the info popovers. */
  dispose(): void {
    this.infoDismissAbort.abort();
  }

  setPlayState(isRunning: boolean): void {
    this.playPauseBtn.textContent = isRunning ? "Pause" : "Play";
    this.playPauseBtn.setAttribute("aria-pressed", String(isRunning));
  }

  setFps(fps: number): void {
    this.fpsLabel.textContent = `${fps.toFixed(0)} fps`;
  }

  setIterations(iterations: number): void {
    this.iterationLabel.textContent = `iter ${iterations.toLocaleString("en-US")}`;
  }

  getParams(): SimParams {
    return { ...this.params };
  }

  /**
   * Merge external param updates (e.g. canvas drag/zoom) and refresh widgets without firing onParamChange.
   */
  syncParamsFromExternal(next: SimParams, persist = true): void {
    const touched = new Set(Object.keys(next));
    this.params = { ...this.params, ...next };
    for (const descriptor of this.paramSchema) {
      if (!touched.has(descriptor.key)) continue;
      const value = this.params[descriptor.key];
      if (value === undefined) continue;
      this.syncParamControl(descriptor, value);
    }
    if (persist && !this.presetSession) this.persistParams();
  }

  getConfiguration() {
    return {
      params: this.getParams(),
      colourOptions: { ...this.colourOptions },
      displayOptions: { ...this.displayOptions },
      resolution: this.resolution,
      stepsPerFrame: this.stepsPerFrame,
      autoCycle: this.autoCycle,
    };
  }

  private render(options: ControlsOptions): void {
    this.container.innerHTML = "";
    this.container.classList.add("controls");
    this.paramInputs.clear();
    this.paramValueLabels.clear();
    this.numberBoundEditors.clear();
    this.colourRangeControls.clear();

    const header = document.createElement("header");
    header.className = "controls__header";

    const title = document.createElement("h2");
    title.className = "controls__title";
    title.textContent = options.simName;
    // The host's bar names the sim when the site owns the chrome.
    title.hidden = siteOwnsChrome();
    header.appendChild(title);

    const metrics = document.createElement("div");
    metrics.className = "controls__metrics";

    this.iterationLabel = document.createElement("span");
    this.iterationLabel.className = "controls__iteration";
    this.iterationLabel.textContent = "iter 0";
    metrics.appendChild(this.iterationLabel);

    this.fpsLabel = document.createElement("span");
    this.fpsLabel.className = "controls__fps";
    this.fpsLabel.textContent = "— fps";
    metrics.appendChild(this.fpsLabel);

    header.appendChild(metrics);

    this.container.appendChild(header);

    const transport = document.createElement("div");
    transport.className = "controls__transport";
    this.transport = transport;

    const transportButtons = document.createElement("div");
    transportButtons.className = "controls__transport-buttons";

    this.playPauseBtn = button("Pause", () => this.callbacks.onPlayPause());
    this.playPauseBtn.setAttribute("aria-pressed", "true");
    transportButtons.appendChild(this.playPauseBtn);

    transportButtons.appendChild(button("Reset", () => this.callbacks.onReset()));
    transportButtons.appendChild(
      button("Reset to defaults", () => this.resetToDefaults()),
    );
    transportButtons.appendChild(
      button("Fullscreen", () => this.callbacks.onToggleFullscreen()),
    );
    transport.appendChild(transportButtons);
    this.container.appendChild(transport);

    // A block of its own so a section inserted after the transport buttons
    // (the Presets list) sits directly under them.
    const pace = document.createElement("div");
    pace.className = "controls__pace";
    pace.appendChild(
      this.buildStepsControl(options.initialStepsPerFrame, options.stepsControl, (value) =>
        this.callbacks.onStepsPerFrameChange(value),
      ),
    );

    if (this.showAutoCycleControl) {
      pace.appendChild(this.buildAutoCycleControl());
    }

    this.container.appendChild(pace);

    const viewParamKeys = new Set(options.viewParamKeys ?? []);
    const viewSection = collapsibleSection(this.slug, "View", "controls__view");
    if (this.showResolutionControl) {
      for (const element of this.buildQualityControls()) {
        viewSection.appendChild(element);
      }
    }
    viewSection.appendChild(this.buildKernelPresetRow(options));
    viewSection.appendChild(
      this.buildPresetControl(this.colourOptions.preset, (preset) => {
        this.setColourOptions({ ...this.colourOptions, preset });
      }),
    );
    for (const descriptor of options.paramSchema) {
      if (!viewParamKeys.has(descriptor.key)) continue;
      const current = this.params[descriptor.key] ?? descriptor.default;
      viewSection.appendChild(this.buildParamControl(descriptor, current));
    }
    this.container.appendChild(viewSection);

    this.container.appendChild(
      this.buildColourDashboard(
        options.fractalPaletteCycleUi ?? false,
        options.paletteCycleKeyboardHint ?? true,
      ),
    );

    const grouped = new Set(viewParamKeys);
    // Schema-native grouping (ParamDescriptor.group, docs/INTERFACE.md v1.3.0):
    // sections follow first appearance; members retain schema order.
    const schemaGroupOrder: string[] = [];
    for (const descriptor of options.paramSchema) {
      if (grouped.has(descriptor.key) || !descriptor.group) continue;
      if (!schemaGroupOrder.includes(descriptor.group)) {
        schemaGroupOrder.push(descriptor.group);
      }
    }
    for (const groupLabel of schemaGroupOrder) {
      const members = options.paramSchema.filter(
        (descriptor) =>
          descriptor.group === groupLabel && !grouped.has(descriptor.key),
      );
      if (members.length === 0) continue;
      const groupSection = collapsibleSection(
        this.slug,
        groupLabel,
        "controls__params",
      );
      for (const descriptor of members) {
        const current = this.params[descriptor.key] ?? descriptor.default;
        groupSection.appendChild(this.buildParamControl(descriptor, current));
        grouped.add(descriptor.key);
      }
      this.container.appendChild(groupSection);
    }

    const remainingSchema = options.paramSchema.filter(
      (descriptor) => !grouped.has(descriptor.key),
    );
    if (remainingSchema.length > 0) {
      const paramSection = collapsibleSection(
        this.slug,
        "Parameters",
        "controls__params",
      );

      for (const descriptor of remainingSchema) {
        const current = this.params[descriptor.key] ?? descriptor.default;
        paramSection.appendChild(this.buildParamControl(descriptor, current));
      }

      this.container.appendChild(paramSection);
    }
  }

  private buildStepsControl(
    initial: number,
    control: StepsControlOptions,
    onChange: (value: number) => void,
  ): HTMLLabelElement {
    const wrap = document.createElement("label");
    wrap.className = "control control--number";

    const label = document.createElement("span");
    label.className = "control__label";
    label.textContent = control.label;
    wrap.appendChild(label);

    const input = document.createElement("input");
    input.type = "range";
    input.min = String(control.min);
    input.max = String(control.max);
    input.step = sliderStep(control.min, control.step, initial);
    input.value = String(initial);
    wrap.appendChild(input);

    const value = document.createElement("span");
    value.className = "control__value";
    value.textContent = formatSpeed(initial, control.step);
    wrap.appendChild(value);

    input.addEventListener("input", () => {
      const next = Number(input.value);
      value.textContent = formatSpeed(next, control.step);
      this.stepsPerFrame = next;
      onChange(next);
    });

    this.stepsInput = input;
    this.stepsValueLabel = value;

    return wrap;
  }

  /**
   * ⓘ affordance for a descriptor's `info` text (docs/INTERFACE.md v1.3.0).
   * Returns null when the descriptor carries no info: callers must skip
   * appending anything so info-less controls render exactly as before.
   */
  private buildInfoParts(
    descriptor: ParamDescriptor,
  ): { button: HTMLButtonElement; popover: HTMLDivElement } | null {
    if (!descriptor.info) return null;

    const popoverId = `control-info-${this.slug}-${descriptor.key}`;

    const infoButton = document.createElement("button");
    infoButton.type = "button";
    infoButton.className = "control__info-button";
    infoButton.textContent = "ⓘ";
    infoButton.setAttribute("aria-label", `${descriptor.label} info`);
    infoButton.setAttribute("aria-expanded", "false");
    infoButton.setAttribute("aria-describedby", popoverId);

    const popover = document.createElement("div");
    popover.className = "control__info-popover";
    popover.id = popoverId;
    popover.setAttribute("role", "note");
    popover.textContent = descriptor.info;
    popover.hidden = true;

    infoButton.addEventListener("click", (event) => {
      event.stopPropagation();
      if (popover.hidden) {
        this.openInfoPopover(infoButton, popover);
      } else {
        this.closeInfoPopover();
      }
    });

    return { button: infoButton, popover };
  }

  private openInfoPopover(button: HTMLButtonElement, popover: HTMLElement): void {
    this.closeInfoPopover();
    popover.hidden = false;
    button.setAttribute("aria-expanded", "true");
    this.activeInfoButton = button;
    this.activeInfoPopover = popover;
  }

  private closeInfoPopover(): void {
    if (!this.activeInfoButton || !this.activeInfoPopover) return;
    this.activeInfoPopover.hidden = true;
    this.activeInfoButton.setAttribute("aria-expanded", "false");
    this.activeInfoButton = null;
    this.activeInfoPopover = null;
  }

  private buildParamControl(
    descriptor: ParamDescriptor,
    current: number | boolean | string,
  ): HTMLElement {
    switch (descriptor.type) {
      case "number":
        return this.buildNumberControl(descriptor, Number(current));
      case "boolean":
        return this.buildBooleanControl(descriptor, Boolean(current));
      case "enum":
        return this.buildEnumControl(descriptor, String(current));
    }
  }

  private buildNumberControl(
    descriptor: ParamDescriptor,
    initial: number,
  ): HTMLLabelElement {
    const wrap = document.createElement("label");
    wrap.className = "control control--number";

    const bounds = this.presetSession
      ? schemaBoundsForDescriptor(descriptor, initial)
      : boundsForDescriptor(this.slug, descriptor, initial);
    const clampedInitial = clampToBounds(initial, bounds);

    const label = document.createElement("span");
    label.className = "control__label control__label--with-action";
    label.textContent = descriptor.label;

    const tuneButton = document.createElement("button");
    tuneButton.type = "button";
    tuneButton.className = "control__tune-button";
    tuneButton.textContent = "⋯";
    tuneButton.setAttribute(
      "aria-label",
      `Adjust ${descriptor.label.toLowerCase()} range`,
    );

    const popover = document.createElement("div");
    popover.className = "control__tune-popover";
    popover.hidden = true;

    const minInput = document.createElement("input");
    minInput.type = "number";
    minInput.value = String(bounds.min);
    minInput.step = descriptor.step !== undefined ? String(descriptor.step) : "any";

    const maxInput = document.createElement("input");
    maxInput.type = "number";
    maxInput.value = String(bounds.max);
    maxInput.step = descriptor.step !== undefined ? String(descriptor.step) : "any";

    popover.appendChild(buildBoundInput("Min", minInput));
    popover.appendChild(buildBoundInput("Max", maxInput));

    const applyButton = button("Apply", () => {});
    applyButton.classList.add("control__tune-apply");
    popover.appendChild(applyButton);

    tuneButton.addEventListener("click", () => {
      popover.hidden = !popover.hidden;
    });
    const info = this.buildInfoParts(descriptor);
    if (info) label.appendChild(info.button);
    label.appendChild(tuneButton);
    wrap.appendChild(label);

    const input = document.createElement("input");
    input.type = "range";
    input.dataset.paramKey = descriptor.key;
    input.min = String(bounds.min);
    input.max = String(bounds.max);
    if (descriptor.step !== undefined) input.step = exactSliderStep(descriptor, clampedInitial);
    input.value = String(clampedInitial);
    this.paramInputs.set(descriptor.key, input);
    wrap.appendChild(input);

    const value = document.createElement("span");
    value.className = "control__value";
    value.textContent = formatNumber(clampedInitial, descriptor.step);
    this.paramValueLabels.set(descriptor.key, value);
    wrap.appendChild(value);
    wrap.appendChild(popover);
    if (info) wrap.appendChild(info.popover);
    this.numberBoundEditors.set(descriptor.key, {
      descriptor,
      input,
      valueLabel: value,
      minInput,
      maxInput,
    });

    input.addEventListener("input", () => {
      const next = Number(input.value);
      if (this.slug === "mandelbrot" && (descriptor.key === "centerX" || descriptor.key === "centerY")) {
        delete this.params[exactKey(descriptor.key)];
      }
      value.textContent = formatNumber(next, descriptor.step);
      this.updateParams({ ...this.params, [descriptor.key]: next });
    });

    applyButton.addEventListener("click", () => {
      const nextMin = Number(minInput.value);
      const nextMax = Number(maxInput.value);
      if (!Number.isFinite(nextMin) || !Number.isFinite(nextMax) || nextMax <= nextMin) {
        return;
      }

      if (!this.presetSession) saveBounds(this.slug, descriptor.key, { min: nextMin, max: nextMax });
      this.applyNumberBounds(descriptor, input, value, nextMin, nextMax);
      popover.hidden = true;
    });

    this.params = { ...this.params, [descriptor.key]: clampedInitial };
    return wrap;
  }

  private buildBooleanControl(
    descriptor: ParamDescriptor,
    initial: boolean,
  ): HTMLLabelElement {
    const wrap = document.createElement("label");
    wrap.className = "control control--boolean";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.dataset.paramKey = descriptor.key;
    input.checked = initial;
    this.paramInputs.set(descriptor.key, input);
    wrap.appendChild(input);

    const label = document.createElement("span");
    label.className = "control__label";
    label.textContent = descriptor.label;
    const info = this.buildInfoParts(descriptor);
    if (info) {
      label.classList.add("control__label--with-action");
      label.appendChild(info.button);
    }
    wrap.appendChild(label);
    if (info) wrap.appendChild(info.popover);

    input.addEventListener("change", () => {
      this.updateParams({ ...this.params, [descriptor.key]: input.checked });
    });

    return wrap;
  }

  private buildEnumControl(
    descriptor: ParamDescriptor,
    initial: string,
  ): HTMLLabelElement {
    const wrap = document.createElement("label");
    wrap.className = "control control--enum";

    const label = document.createElement("span");
    label.className = "control__label";
    label.textContent = descriptor.label;
    const info = this.buildInfoParts(descriptor);
    if (info) {
      label.classList.add("control__label--with-action");
      label.appendChild(info.button);
    }
    wrap.appendChild(label);

    const select = document.createElement("select");
    select.dataset.paramKey = descriptor.key;
    for (const option of descriptor.options ?? []) {
      const optEl = document.createElement("option");
      optEl.value = option;
      optEl.textContent = option;
      if (option === initial) optEl.selected = true;
      select.appendChild(optEl);
    }
    this.paramInputs.set(descriptor.key, select);
    wrap.appendChild(select);
    if (info) wrap.appendChild(info.popover);

    select.addEventListener("change", () => {
      this.updateParams({ ...this.params, [descriptor.key]: select.value });
    });

    return wrap;
  }

  /** Grid-quality row plus its restart hint, for the View group. */
  private buildQualityControls(): HTMLElement[] {
    const wrap = document.createElement("label");
    wrap.className = "control control--enum";

    const label = document.createElement("span");
    label.className = "control__label";
    label.textContent = "Grid quality";
    wrap.appendChild(label);

    const select = document.createElement("select");
    const options = this.showExtremeResolution
      ? [...RESOLUTION_OPTIONS, EXTREME_RESOLUTION_OPTION]
      : RESOLUTION_OPTIONS;
    for (const option of options) {
      const optEl = document.createElement("option");
      optEl.value = option.value;
      optEl.textContent = option.value === "extreme" && this.slug === "abelian-sandpile"
        ? "Extreme (one cell per screen pixel)"
        : option.label;
      if (option.value === this.resolution) optEl.selected = true;
      select.appendChild(optEl);
    }
    select.addEventListener("change", () => {
      const preset = select.value as ResolutionPreset;
      this.resolution = preset;
      if (!this.presetSession) saveResolution(this.slug, preset);
      this.callbacks.onResolutionChange(preset);
    });
    this.resolutionSelect = select;
    wrap.appendChild(select);

    const hint = document.createElement("p");
    hint.className = "controls__hint";
    hint.textContent =
      "Detail ceiling. The sim fits your window up to this cap — higher is " +
      "sharper on big screens but steps slower. Changing it restarts the sim.";

    return [wrap, hint];
  }

  /** Kernel-preset row, for the View group. */
  private buildKernelPresetRow(options: ControlsOptions): HTMLElement {
    const wrap = document.createElement("label");
    wrap.className = "control control--enum";

    const label = document.createElement("span");
    label.className = "control__label";
    label.textContent = "Kernel preset";
    wrap.appendChild(label);

    const select = document.createElement("select");
    const kernelDefault = document.createElement("option");
    kernelDefault.value = KERNEL_DEFAULT_PRESET;
    kernelDefault.textContent = "Kernel default";
    select.appendChild(kernelDefault);

    for (const preset of options.paramPresets) {
      const option = document.createElement("option");
      option.value = preset.id;
      option.textContent = preset.label;
      select.appendChild(option);
    }

    select.addEventListener("change", () => {
      const preset =
        select.value === KERNEL_DEFAULT_PRESET
          ? { params: this.defaultParams }
          : options.paramPresets.find((candidate) => candidate.id === select.value);
      if (!preset) return;
      if (select.value === KERNEL_DEFAULT_PRESET && this.slug === "abelian-sandpile") {
        this.resolution = this.defaultResolution;
        if (this.resolutionSelect) this.resolutionSelect.value = this.defaultResolution;
        if (!this.presetSession) saveResolution(this.slug, this.defaultResolution);
        this.callbacks.onResolutionChange(this.defaultResolution);
      }
      this.applyParams(preset.params, options.paramSchema);
    });

    if (this.openingPreset?.shown) select.value = this.openingPreset.id;
    this.kernelPresetSelect = select;
    wrap.appendChild(select);

    return wrap;
  }

  private appendShadingControls(section: HTMLElement, options: FractalShading): void {
    const row = document.createElement("label");
    row.className = "control control--enum";
    const label = document.createElement("span");
    label.className = "control__label";
    label.textContent = "Shading";
    const select = document.createElement("select");
    select.dataset.colourKey = "fractalShading";
    select.add(new Option("Flat", "flat"));
    select.add(new Option("Lit", "lit"));
    select.value = options.shading;
    const update = () => this.setShadingValue("shading", select.value === "lit" ? "lit" : "flat");
    select.addEventListener("input", update);
    select.addEventListener("change", update);
    this.shadingSelect = select;
    row.append(label, select);
    section.appendChild(row);

    for (const { key, label, max, step } of shadingRanges) {
      section.appendChild(this.buildColourRangeControl(label, options[key], 0, max, step,
        (value) => this.setShadingValue(key, value), key));
    }
  }

  private setShadingValue<K extends keyof FractalShading>(key: K, value: FractalShading[K]): void {
    if (!this.fractalShading || this.fractalShading[key] === value) return;
    this.fractalShading = { ...this.fractalShading, [key]: value };
    this.persistRenderOptions();
    this.callbacks.onFractalShadingChange(this.fractalShading);
  }

  private buildColourDashboard(
    fractalPaletteCycleUi: boolean,
    keyboardHint: boolean,
  ): HTMLElement {
    const section = collapsibleSection(this.slug, "Colour", "controls__colour");

    if (this.fractalShading) this.appendShadingControls(section, this.fractalShading);
    if (fractalPaletteCycleUi) {
      section.appendChild(this.buildFractalPaletteCycleExtras(keyboardHint));
    }

    section.appendChild(
      this.buildColourRangeControl("Gamma", this.colourOptions.gamma, 0.2, 2.5, 0.05, (gamma) => {
        this.setColourOptions({ ...this.colourOptions, gamma });
      }),
    );
    section.appendChild(
      this.buildColourRangeControl(
        "Contrast",
        this.colourOptions.contrast,
        0.4,
        2.4,
        0.05,
        (contrast) => {
          this.setColourOptions({ ...this.colourOptions, contrast });
        },
      ),
    );
    section.appendChild(
      this.buildColourRangeControl(
        "Palette steps",
        this.colourOptions.steps,
        0,
        16,
        1,
        (steps) => {
          this.setColourOptions({ ...this.colourOptions, steps });
        },
      ),
    );
    section.appendChild(
      this.buildColourBooleanControl("Invert colours", this.colourOptions.invert, (invert) => {
        this.setColourOptions({ ...this.colourOptions, invert });
      }),
    );
    if (this.showAvalancheGlowControl) {
      section.appendChild(
        this.buildColourBooleanControl(
          "Avalanche glow",
          this.colourOptions.avalancheGlow,
          (avalancheGlow) => {
            this.setColourOptions({ ...this.colourOptions, avalancheGlow });
          },
        ),
      );
    }
    if (this.showDotSizeControl) {
      section.appendChild(
        this.buildColourRangeControl(
          "Point size (px)",
          this.displayOptions.dotSize,
          1,
          6,
          1,
          (dotSize) => {
            this.setDisplayOptions({ ...this.displayOptions, dotSize });
          },
        ),
      );
    }
    if (this.showTrailControl) {
      section.appendChild(
        this.buildColourRangeControl(
          "Trail fade",
          this.displayOptions.trailFade,
          0,
          0.98,
          0.01,
          (trailFade) => {
            this.setDisplayOptions({ ...this.displayOptions, trailFade });
          },
        ),
      );
    }
    section.appendChild(
      this.buildColourRangeControl(
        "Bloom",
        this.displayOptions.bloom,
        0,
        1,
        0.05,
        (bloom) => {
          this.setDisplayOptions({ ...this.displayOptions, bloom });
        },
      ),
    );

    return section;
  }

  /**
   * Kernels keep cycleSpeed ≥ 0; “reverse” is implemented in the colour mapper
   * (see ColourMapOptions.paletteCycleReverse), not by passing negative params.
   */
  private buildFractalPaletteCycleExtras(keyboardHint: boolean): HTMLElement {
    const block = document.createElement("div");
    block.className = "controls__fractal-palette-cycle";

    const row = document.createElement("label");
    row.className = "control control--enum";

    const rowLabel = document.createElement("span");
    rowLabel.className = "control__label";
    rowLabel.textContent = "Cycle direction";
    row.appendChild(rowLabel);

    const select = document.createElement("select");
    const forward = document.createElement("option");
    forward.value = "forward";
    forward.textContent = "Forward";
    const reverse = document.createElement("option");
    reverse.value = "reverse";
    reverse.textContent = "Reverse";
    select.appendChild(forward);
    select.appendChild(reverse);
    select.value = this.colourOptions.paletteCycleReverse ? "reverse" : "forward";

    select.addEventListener("change", () => {
      const paletteCycleReverse = select.value === "reverse";
      this.setColourOptions({ ...this.colourOptions, paletteCycleReverse });
    });
    this.cycleDirectionSelect = select;

    row.appendChild(select);
    block.appendChild(row);

    if (keyboardHint) {
      const hint = document.createElement("p");
      hint.className = "controls__hint";
      hint.textContent =
        "Arrow Up / Down adjusts Cycle speed (same as the parameter slider).";
      block.appendChild(hint);
    }

    return block;
  }

  private buildPresetControl(
    initial: ColourPreset,
    onChange: (preset: ColourPreset) => void,
  ): HTMLLabelElement {
    const wrap = document.createElement("label");
    wrap.className = "control control--enum";

    const label = document.createElement("span");
    label.className = "control__label";
    label.textContent = "Palette";
    wrap.appendChild(label);

    const select = document.createElement("select");
    for (const option of COLOUR_PRESETS) {
      const optEl = document.createElement("option");
      optEl.value = option.value;
      optEl.textContent = option.label;
      if (option.value === initial) optEl.selected = true;
      select.appendChild(optEl);
    }
    wrap.appendChild(select);

    select.addEventListener("change", () => {
      onChange(select.value as ColourPreset);
    });
    this.colourPresetSelect = select;

    return wrap;
  }

  private buildColourRangeControl(
    labelText: string,
    initial: number,
    min: number,
    max: number,
    step: number,
    onChange: (value: number) => void,
    colourKey?: string,
  ): HTMLLabelElement {
    const wrap = document.createElement("label");
    wrap.className = "control control--number";

    const label = document.createElement("span");
    label.className = "control__label";
    label.textContent = labelText;
    wrap.appendChild(label);

    const input = document.createElement("input");
    input.type = "range";
    input.min = String(min);
    input.max = String(Math.max(max, initial));
    input.step = sliderStep(min, step, initial);
    input.value = String(initial);
    wrap.appendChild(input);

    const value = document.createElement("span");
    value.className = "control__value";
    value.textContent = formatNumber(initial, step);
    wrap.appendChild(value);

    const update = () => {
      const next = Number(input.value);
      value.textContent = formatNumber(next, step);
      onChange(next);
    };
    input.addEventListener("input", update);
    if (colourKey) {
      input.dataset.colourKey = colourKey;
      input.addEventListener("change", update);
    }
    this.colourRangeControls.set(labelText, { input, valueLabel: value, step });

    return wrap;
  }

  private buildColourBooleanControl(
    labelText: string,
    initial: boolean,
    onChange: (value: boolean) => void,
  ): HTMLLabelElement {
    const wrap = document.createElement("label");
    wrap.className = "control control--boolean";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = initial;
    wrap.appendChild(input);

    const label = document.createElement("span");
    label.className = "control__label";
    label.textContent = labelText;
    wrap.appendChild(label);

    input.addEventListener("change", () => {
      onChange(input.checked);
    });
    if (labelText === "Invert colours") {
      this.invertInput = input;
    } else if (labelText === "Avalanche glow") {
      this.avalancheGlowInput = input;
    }

    return wrap;
  }

  private buildAutoCycleControl(): HTMLLabelElement {
    const wrap = document.createElement("label");
    wrap.className = "control control--boolean";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = this.autoCycle;
    this.autoCycleInput = input;
    wrap.appendChild(input);

    const label = document.createElement("span");
    label.className = "control__label";
    label.textContent = "Auto-cycle runs";
    wrap.appendChild(label);

    input.addEventListener("change", () => {
      this.setAutoCycle(input.checked);
    });

    return wrap;
  }

  private setAutoCycle(enabled: boolean): void {
    this.autoCycle = enabled;
    if (this.autoCycleInput) {
      this.autoCycleInput.checked = enabled;
    }
    this.persistRenderOptions();
    this.callbacks.onAutoCycleChange(enabled);
  }

  // Stored against the opening values, not the schema's: a device tier or a
  // sim may open away from the schema default, and a value moved back to the
  // schema default has to survive a reload.
  private persistParams(): void {
    const openingDefaults = this.paramSchema.map((descriptor) => ({
      key: descriptor.key,
      default: this.defaultParams[descriptor.key] ?? descriptor.default,
    }));
    const stored = encodeStoredValues(this.params, openingDefaults);
    if (this.slug === "mandelbrot") {
      for (const key of ["centerX", "centerY"] as const) {
        const exact = centreDecimal(this.params, key);
        if (exact !== String(this.params[key])) stored[key] = exact;
      }
    }
    saveValues(this.slug, stored);
  }

  private updateParams(next: SimParams): void {
    this.params = next;
    if (!this.presetSession) this.persistParams();
    this.callbacks.onParamChange(this.params);
  }

  private applyNumberBounds(
    descriptor: ParamDescriptor,
    input: HTMLInputElement,
    valueLabel: HTMLSpanElement,
    min: number,
    max: number,
  ): void {
    input.min = String(min);
    input.max = String(max);

    const clamped = clampToBounds(Number(input.value), { min, max });
    input.value = String(clamped);
    valueLabel.textContent = formatNumber(clamped, descriptor.step);

    if (this.params[descriptor.key] !== clamped) {
      this.updateParams({ ...this.params, [descriptor.key]: clamped });
    }
  }

  private resetToDefaults(): void {
    if (!this.presetSession) {
      clearValues(this.slug);
      clearBounds(this.slug);
      clearResolution(this.slug);
      clearRenderOptions(this.slug);
    }

    this.stepsPerFrame = this.initialStepsPerFrame;
    this.syncStepsControl(this.initialStepsPerFrame);
    this.colourOptions = { ...this.defaultColourOptions };
    this.displayOptions = { ...this.defaultDisplayOptions };
    if (this.shadingSelect) {
      this.fractalShading = { ...DEFAULT_FRACTAL_SHADING };
      this.shadingSelect.value = this.fractalShading.shading;
      for (const { key, label } of shadingRanges) this.syncColourRangeControl(label, this.fractalShading[key]);
      this.callbacks.onFractalShadingChange(this.fractalShading);
    }
    this.resolution = this.defaultResolution;
    if (this.resolutionSelect) {
      this.resolutionSelect.value = this.defaultResolution;
    }
    if (this.kernelPresetSelect) {
      this.kernelPresetSelect.value = this.openingPreset?.id ?? KERNEL_DEFAULT_PRESET;
    }
    this.syncColourControls();
    if (this.showAutoCycleControl && this.autoCycle !== this.defaultAutoCycle) {
      this.setAutoCycle(this.defaultAutoCycle);
    }
    this.callbacks.onStepsPerFrameChange(this.initialStepsPerFrame);
    this.callbacks.onColourChange(this.colourOptions);
    this.callbacks.onDisplayChange(this.displayOptions);
    this.callbacks.onResolutionChange(this.defaultResolution);

    const nextParams = defaultParamsFromSchema(this.paramSchema);
    for (const descriptor of this.paramSchema) {
      const defaultValue = this.openingPreset?.params[descriptor.key]
        ?? this.defaultParams[descriptor.key] ?? descriptor.default;
      this.syncParamControl(descriptor, defaultValue);
      nextParams[descriptor.key] = defaultValue;

      if (descriptor.type !== "number") {
        continue;
      }

      const controls = this.numberBoundEditors.get(descriptor.key);
      if (!controls) {
        continue;
      }

      const schemaBounds = schemaBoundsForDescriptor(
        descriptor,
        Number(defaultValue),
      );
      controls.minInput.value = String(schemaBounds.min);
      controls.maxInput.value = String(schemaBounds.max);
      controls.input.min = String(schemaBounds.min);
      controls.input.max = String(schemaBounds.max);

      const clamped = clampToBounds(Number(defaultValue), schemaBounds);
      controls.input.value = String(clamped);
      controls.valueLabel.textContent = formatNumber(clamped, descriptor.step);
      nextParams[descriptor.key] = clamped;
    }

    this.params = nextParams;
    this.callbacks.onParamChange(this.params);
    this.callbacks.onReset();
  }

  private syncStepsControl(value: number): void {
    if (!this.stepsInput || !this.stepsValueLabel) {
      return;
    }
    this.stepsInput.value = String(value);
    this.stepsValueLabel.textContent = formatSpeed(value, this.stepsControl.step);
  }

  private syncColourControls(): void {
    if (this.colourPresetSelect) {
      this.colourPresetSelect.value = this.colourOptions.preset;
    }
    if (this.cycleDirectionSelect) {
      this.cycleDirectionSelect.value = this.colourOptions.paletteCycleReverse
        ? "reverse"
        : "forward";
    }
    if (this.invertInput) {
      this.invertInput.checked = this.colourOptions.invert;
    }
    if (this.avalancheGlowInput) {
      this.avalancheGlowInput.checked = this.colourOptions.avalancheGlow;
    }
    this.syncColourRangeControl("Gamma", this.colourOptions.gamma);
    this.syncColourRangeControl("Contrast", this.colourOptions.contrast);
    this.syncColourRangeControl("Palette steps", this.colourOptions.steps);
    this.syncColourRangeControl("Point size (px)", this.displayOptions.dotSize);
    this.syncColourRangeControl("Trail fade", this.displayOptions.trailFade);
    this.syncColourRangeControl("Bloom", this.displayOptions.bloom);
  }

  private syncColourRangeControl(label: string, value: number): void {
    const controls = this.colourRangeControls.get(label);
    if (!controls) {
      return;
    }
    controls.input.step = sliderStep(Number(controls.input.min), controls.step, value);
    controls.input.value = String(value);
    controls.valueLabel.textContent = formatNumber(value, controls.step);
  }

  private setColourOptions(next: ColourMapOptions): void {
    this.colourOptions = { ...next };
    this.persistRenderOptions();
    this.callbacks.onColourChange(this.colourOptions);
  }

  private persistRenderOptions(): void {
    if (this.presetSession) return;
    saveRenderOptions(this.slug, {
      ...(this.fractalShading && { fractalShading: this.fractalShading }),
      steps: this.colourOptions.steps,
      trailFade: this.displayOptions.trailFade,
      bloom: this.displayOptions.bloom,
      autoCycle: this.autoCycle,
    });
  }

  private setDisplayOptions(next: DisplayOptions): void {
    this.displayOptions = {
      dotSize: Math.max(1, Math.min(6, Math.floor(next.dotSize))),
      trailFade: Math.max(0, Math.min(0.985, next.trailFade)),
      bloom: Math.max(0, Math.min(1, next.bloom)),
    };
    this.persistRenderOptions();
    this.callbacks.onDisplayChange(this.displayOptions);
  }

  private applyParams(
    presetParams: SimParams,
    schema: readonly ParamDescriptor[],
  ): void {
    const nextParams = { ...this.params };
    if (this.slug === "mandelbrot") {
      delete nextParams.exactCenterX;
      delete nextParams.exactCenterY;
    }
    for (const descriptor of schema) {
      const value = presetParams[descriptor.key] ?? descriptor.default;
      nextParams[descriptor.key] = value;
      this.syncParamControl(descriptor, value);
    }
    this.updateParams(nextParams);
  }

  private syncParamControl(
    descriptor: ParamDescriptor,
    value: number | boolean | string,
  ): void {
    const input = this.paramInputs.get(descriptor.key);
    if (!input) return;

    switch (descriptor.type) {
      case "number": {
        if (input instanceof HTMLInputElement) input.step = exactSliderStep(descriptor, Number(value));
        input.value = String(value);
        const valueLabel = this.paramValueLabels.get(descriptor.key);
        if (valueLabel) {
          valueLabel.textContent = formatNumber(Number(value), descriptor.step);
        }
        return;
      }
      case "boolean":
        if (input instanceof HTMLInputElement) {
          input.checked = Boolean(value);
        }
        return;
      case "enum":
        input.value = String(value);
        return;
    }
  }
}

function buildBoundInput(labelText: string, input: HTMLInputElement): HTMLLabelElement {
  const wrap = document.createElement("label");
  wrap.className = "control__tune-field";

  const label = document.createElement("span");
  label.textContent = labelText;
  wrap.appendChild(label);

  wrap.appendChild(input);
  return wrap;
}

function boundsForDescriptor(
  slug: string,
  descriptor: ParamDescriptor,
  initial: number,
): SliderBounds {
  const fallback = schemaBoundsForDescriptor(descriptor, initial);

  const stored = loadBounds(slug, descriptor.key);
  if (!stored || !Number.isFinite(stored.min) || !Number.isFinite(stored.max)) {
    return fallback;
  }
  if (stored.max <= stored.min) {
    return fallback;
  }
  return stored;
}

function schemaBoundsForDescriptor(
  descriptor: ParamDescriptor,
  initial: number,
): SliderBounds {
  const fallbackMin = typeof descriptor.min === "number" ? descriptor.min : initial - 1;
  const fallbackMax = typeof descriptor.max === "number" ? descriptor.max : initial + 1;
  return fallbackMax > fallbackMin
    ? { min: fallbackMin, max: fallbackMax }
    : { min: fallbackMin, max: fallbackMin + 1 };
}

function clampToBounds(value: number, bounds: SliderBounds): number {
  if (!Number.isFinite(value)) {
    return bounds.min;
  }
  if (value < bounds.min) {
    return bounds.min;
  }
  if (value > bounds.max) {
    return bounds.max;
  }
  return value;
}

export function restorePersistedParams(
  slug: string,
  schema: readonly ParamDescriptor[],
  initialParams: SimParams,
): SimParams {
  const loaded = loadValues(slug);
  if (!loaded) {
    return { ...initialParams };
  }

  const stored = isLegacyStoredValues(loaded)
    ? migrateLegacyStoredValues(loaded, RETIRED_DEFAULTS[slug] ?? {})
    : loaded;
  const next = { ...initialParams };
  for (const descriptor of schema) {
    const value = stored[descriptor.key];
    if (value === undefined) {
      continue;
    }

    switch (descriptor.type) {
      case "number":
        if (slug === "mandelbrot" && (descriptor.key === "centerX" || descriptor.key === "centerY") &&
            typeof value === "string" && decimalPattern.test(value) && Number.isFinite(Number(value))) {
          setCentre(next, descriptor.key, fixed(value), descriptor.min!, descriptor.max!);
        } else if (typeof value === "number" && Number.isFinite(value)) {
          next[descriptor.key] = slug === "mandelbrot" && descriptor.key === "zoom"
            ? clampToBounds(value, { min: descriptor.min!, max: descriptor.max! }) : value;
        }
        break;
      case "boolean":
        if (typeof value === "boolean") {
          next[descriptor.key] = value;
        }
        break;
      case "enum":
        if (typeof value === "string") {
          next[descriptor.key] = value;
        }
        break;
    }
  }

  return next;
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "control__button";
  btn.textContent = label;
  btn.addEventListener("click", onClick);
  return btn;
}

function formatNumber(value: number, step?: number): string {
  if (step === undefined) return String(value);
  const decimals = Math.max(0, Math.min(6, -Math.floor(Math.log10(step || 1))));
  return Math.abs(Number(value.toFixed(decimals)) - value) < 1e-10 ? value.toFixed(decimals) : String(value);
}

function formatSpeed(value: number, step: number): string {
  return `${formatNumber(value, step)}x`;
}

/** Read the initial SimParams object from a kernel's paramSchema. */
export function defaultParamsFromSchema(
  schema: readonly ParamDescriptor[],
): SimParams {
  const out: SimParams = {};
  for (const descriptor of schema) {
    out[descriptor.key] = descriptor.default;
  }
  return out;
}

function exactSliderStep(descriptor: ParamDescriptor, value: number): string {
  if (descriptor.step === undefined) return "any";
  return sliderStep(descriptor.min ?? 0, descriptor.step, value);
}

function sliderStep(min: number, step: number, value: number): string {
  const offset = (value - min) / step;
  return Math.abs(offset - Math.round(offset)) < 1e-7 ? String(step) : "any";
}
