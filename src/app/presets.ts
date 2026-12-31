import { NAMING_GAME_RECORDINGS } from "../sims/naming-game/recordingIndex.generated.js";
import type { SimParams } from "./types.ts";

export interface ParamPreset {
  id: string;
  label: string;
  params: SimParams;
}

const PRESETS: Record<string, readonly ParamPreset[]> = {
  "weights-as-tissue": [
    { id: "monarch", label: "Monarch", params: { target: "monarch", openingLesion: 0 } },
    { id: "elephant", label: "Elephant", params: { target: "elephant", openingLesion: 0 } },
    { id: "aw-mark", label: "AW mark", params: { target: "aw-mark", openingLesion: 0 } },
    { id: "heavy-damage", label: "Heavy damage", params: { target: "monarch", openingLesion: 0.6 } },
  ],
  "naming-game": NAMING_GAME_RECORDINGS.map(({ id, title, synthetic }) => ({
    id,
    label: synthetic && !/synthetic/i.test(title) ? `Synthetic: ${title}`
      : synthetic ? title : title.replace(/synthetic/gi, "recorded"),
    params: { recording: id },
  })),
  "gray-scott": [
    {
      id: "mitosis",
      label: "Mitosis",
      params: { Du: 0.2097, Dv: 0.105, F: 0.0367, k: 0.0649, stepsPerFrame: 14 },
    },
    {
      id: "coral",
      label: "Coral",
      params: { Du: 0.2097, Dv: 0.105, F: 0.0545, k: 0.062, stepsPerFrame: 7 },
    },
    {
      id: "worms",
      label: "Worms",
      params: { Du: 0.2097, Dv: 0.105, F: 0.054, k: 0.063, stepsPerFrame: 9 },
    },
    {
      id: "maze",
      label: "Maze",
      params: { Du: 0.2097, Dv: 0.105, F: 0.029, k: 0.057, stepsPerFrame: 6 },
    },
    {
      id: "spots",
      label: "Spots",
      params: { Du: 0.2097, Dv: 0.105, F: 0.026, k: 0.0597, stepsPerFrame: 9 },
    },
    {
      id: "waves",
      label: "Waves",
      params: { Du: 0.2097, Dv: 0.105, F: 0.018, k: 0.0487, stepsPerFrame: 2 },
    },
    // A "U-skate gliders" preset (F=0.062, k=0.0609) shipped here until the
    // 2026-09-02 sweep retired it. That is the canonical u-skate pair from the
    // literature, but this kernel's five-point Laplacian at Du=0.2097 floods it
    // to the uniform high-V steady state and freezes: no soliton, nothing that
    // glides. Neither the seed nor the step budget is the cause, and no pair
    // reachable on the F/k sliders produces travelling solitons either — see
    // docs/sweeps/gray-scott-interestingness.md. Re-adding it needs a finer
    // stencil or a smaller timestep, not another parameter guess.
  ],
  "abelian-sandpile": [
    {
      id: "classic-critical",
      label: "Classic critical",
      params: {
        fitPile: false,
        initialPile: 100000,
        toppleThreshold: 4,
        grainsPerStep: 1,
        topplesPerStep: 50000,
      },
    },
    {
      id: "fast-avalanches",
      label: "Fast avalanches",
      params: {
        fitPile: false,
        initialPile: 250000,
        toppleThreshold: 4,
        grainsPerStep: 16,
        topplesPerStep: 150000,
      },
    },
    {
      id: "high-threshold",
      label: "High threshold",
      params: {
        fitPile: false,
        initialPile: 350000,
        toppleThreshold: 8,
        grainsPerStep: 8,
        topplesPerStep: 120000,
      },
    },
    // Tuned by hand by the operator on 2026-11-09 (saved as Test1); CPU-heavy at ultra.
    {
      id: "sandstorm",
      label: "Sandstorm",
      params: {
        fitPile: false,
        initialPile: 15650000,
        toppleThreshold: 12,
        grainsPerStep: 1000,
        topplesPerStep: 2000000,
      },
    },
    // 2^18 grains dropped once and never fed, so it settles (about 47 s on
    // the orchestrator's Mac) into the classic single-drop picture; 2^19 took
    // 166 s, so bigger piles wait for GPU toppling.
    {
      id: "mandala",
      label: "Mandala",
      params: {
        fitPile: false,
        initialPile: 262144,
        toppleThreshold: 4,
        grainsPerStep: 0,
        topplesPerStep: 500000,
      },
    },
  ],
  "ising-model": [
    {
      id: "critical",
      label: "Critical domains",
      params: { temperature: 2.269, coupling: 1, externalField: 0, sweepsPerStep: 0.5, initialState: "random" },
    },
    {
      id: "cold-quench",
      label: "Cold quench",
      params: { temperature: 0.7, coupling: 1, externalField: 0, sweepsPerStep: 0.8, initialState: "random" },
    },
    {
      id: "hot-noise",
      label: "Hot noise",
      params: { temperature: 4.5, coupling: 1, externalField: 0, sweepsPerStep: 1, initialState: "random" },
    },
    {
      // Promoted by the 2026-08-25 external-field sweep (0.003 → 0.519):
      // field 0.02 is the largest tested bias with score >= 0.3 and coverage
      // <= 0.9; stronger fields saturate the lattice at this temperature.
      id: "field-sweep",
      label: "Positive field",
      params: { temperature: 1.8, coupling: 1, externalField: 0.02, sweepsPerStep: 0.5, initialState: "random" },
    },
  ],
  "kuramoto-oscillators": [
    {
      id: "local-waves",
      label: "Local phase waves",
      params: { coupling: 1.8, frequencySpread: 0.45, timestep: 0.045, couplingMode: "local", initialPattern: "waves", noise: 0.015 },
    },
    {
      id: "vortex-field",
      label: "Vortex field",
      params: { coupling: 3.2, frequencySpread: 0.18, timestep: 0.04, couplingMode: "local", initialPattern: "vortices", noise: 0.005 },
    },
    {
      id: "global-threshold",
      label: "Global threshold",
      params: { coupling: 1.1, frequencySpread: 0.55, timestep: 0.055, couplingMode: "global", initialPattern: "random", noise: 0.01 },
    },
    {
      id: "global-lock",
      label: "Global lock",
      params: { coupling: 4.2, frequencySpread: 0.3, timestep: 0.05, couplingMode: "global", initialPattern: "random", noise: 0 },
    },
  ],
  "game-of-life": [
    {
      id: "conway",
      label: "Conway",
      params: {
        birthMin: 3,
        birthMax: 3,
        surviveMin: 2,
        surviveMax: 3,
        seedDensity: 0.28,
      },
    },
    {
      id: "maze",
      label: "Maze-like",
      params: {
        birthMin: 3,
        birthMax: 3,
        surviveMin: 1,
        surviveMax: 5,
        seedDensity: 0.05,
      },
    },
    {
      // Promoted by the 2026-08-23 interestingness sweep (0.374 → 0.411):
      // this preset was a byte-for-byte duplicate of "conway" and scored
      // identically. Raising the seed density is what the label already
      // claimed, and it was the sweep's top-scoring B3/S23 set.
      id: "dense-ash",
      label: "Dense ash",
      params: {
        birthMin: 3,
        birthMax: 3,
        surviveMin: 2,
        surviveMax: 3,
        seedDensity: 0.4,
      },
    },
  ],
  // All presets sit in the sustained-oscillation regime (kill <= 0.03):
  // damping above ~0.04 collapses this medium to a fixed point within ~1200
  // steps, which reads as the sim "stopping".
  "belousov-zhabotinsky": [
    {
      id: "spiral-waves",
      label: "Spiral waves",
      params: {
        diffusionA: 0.18,
        diffusionB: 0.08,
        diffusionC: 0.035,
        feed: 0.02,
        kill: 0.02,
        stepsPerFrame: 1,
      },
    },
    {
      id: "soft-rings",
      label: "Soft rings",
      params: {
        diffusionA: 0.14,
        diffusionB: 0.06,
        diffusionC: 0.055,
        feed: 0.012,
        kill: 0.03,
        stepsPerFrame: 1,
      },
    },
    {
      id: "fast-catalyst",
      label: "Fast catalyst",
      params: {
        diffusionA: 0.24,
        diffusionB: 0.11,
        diffusionC: 0.08,
        feed: 0.03,
        kill: 0.03,
        stepsPerFrame: 3,
      },
    },
  ],
  boids: [
    {
      id: "balanced-flock",
      label: "Balanced flock",
      params: {
        boidCount: 17777,
        visualRadius: 36,
        separationRadius: 6,
        maxSpeed: 16,
        alignment: 0.06,
        cohesion: 0.012,
        separation: 0.2,
      },
    },
    {
      id: "tight-flock",
      label: "Tight flock",
      params: {
        boidCount: 17777,
        visualRadius: 30,
        separationRadius: 5,
        maxSpeed: 20,
        alignment: 0.1,
        cohesion: 0.02,
        separation: 0.16,
      },
    },
    {
      id: "scatter",
      label: "Scatter",
      params: {
        boidCount: 17777,
        visualRadius: 24,
        separationRadius: 10,
        maxSpeed: 26,
        alignment: 0.03,
        cohesion: 0.004,
        separation: 0.5,
      },
    },
  ],
  swarmalators: [
    {
      id: "static-sync",
      label: "Static sync",
      params: { particleCount: 384, A: 1, B: 18, J: 0.1, K: 1, frequencySpread: 0, timestep: 0.05 },
    },
    {
      id: "static-async",
      label: "Static async",
      params: { particleCount: 384, A: 1, B: 18, J: 0.1, K: -1, frequencySpread: 0, timestep: 0.05 },
    },
    {
      id: "static-phase-wave",
      label: "Static phase wave",
      params: { particleCount: 384, A: 1, B: 18, J: 1, K: 0, frequencySpread: 0, timestep: 0.05 },
    },
    {
      id: "splintered-phase-wave",
      label: "Splintered phase wave",
      params: { particleCount: 384, A: 1, B: 18, J: 1, K: -0.1, frequencySpread: 0, timestep: 0.05 },
    },
    {
      id: "active-phase-wave",
      label: "Active phase wave",
      params: { particleCount: 384, A: 1, B: 18, J: 1, K: -0.75, frequencySpread: 0, timestep: 0.05 },
    },
    {
      id: "restless-mix",
      label: "Restless mix",
      params: { particleCount: 384, A: 1, B: 18, J: 1, K: -0.6, frequencySpread: 0.6, noise: 0.35, timestep: 0.05 },
    },
  ],
  physarum: [
    {
      id: "veins",
      label: "Veins",
      params: {
        agentCount: 32000,
        sensorAngle: 22.5,
        sensorDistance: 9,
        turnSpeed: 22.5,
        moveSpeed: 1,
        depositAmount: 0.24,
        evaporation: 0.9,
        stepsPerFrame: 1,
      },
    },
    {
      id: "coral-fans",
      label: "Coral fans",
      params: {
        agentCount: 26000,
        sensorAngle: 15,
        sensorDistance: 17,
        turnSpeed: 14,
        moveSpeed: 1.35,
        depositAmount: 0.2,
        evaporation: 0.94,
        stepsPerFrame: 1,
      },
    },
    {
      id: "filigree-web",
      label: "Filigree web",
      params: {
        agentCount: 60000,
        sensorAngle: 38,
        sensorDistance: 5,
        turnSpeed: 34,
        moveSpeed: 0.8,
        depositAmount: 0.12,
        evaporation: 0.96,
        stepsPerFrame: 1,
      },
    },
    {
      // Promoted by the 2026-08-23 interestingness sweep (0.851 → 0.901):
      // 14,000 agents at 256² scales to 14,000 × (384 / 256)² = 31,500
      // at the app's grid. The remaining parameters inherit the sweep's pinned
      // base rather than being selected by the search.
      id: "root-mat",
      label: "Root mat",
      params: {
        agentCount: 31500,
        sensorAngle: 60,
        sensorDistance: 5,
        turnSpeed: 12,
        moveSpeed: 1,
        depositAmount: 0.22,
        evaporation: 0.9,
        stepsPerFrame: 1,
      },
    },
    {
      // Operator decision 2026-11-03: stage-144 row
      // evaporation0.975_depositAmount0.06_moveSpeed2.5_sensorDistance3_sensorAngle30.
      id: "restless-threads",
      label: "Restless threads",
      params: {
        agentCount: 32000,
        sensorAngle: 30,
        sensorDistance: 3,
        turnSpeed: 22.5,
        moveSpeed: 2.5,
        depositAmount: 0.06,
        evaporation: 0.975,
        stepsPerFrame: 1,
      },
    },
  ],
  "particle-life": [
    {
      id: "cells",
      label: "Cells",
      params: {
        particleCount: 6000,
        species: 5,
        rmax: 40,
        rmin: 12,
        forceScale: 45,
        friction: 0.7,
        matrixBias: 0.08,
      },
    },
    {
      id: "chasers",
      label: "Chasers",
      params: {
        particleCount: 5000,
        species: 6,
        rmax: 48,
        rmin: 14,
        forceScale: 85,
        friction: 0.2,
        matrixBias: 0,
      },
    },
    {
      id: "gas-clouds",
      label: "Gas clouds",
      params: {
        particleCount: 12000,
        species: 4,
        rmax: 30,
        rmin: 8,
        forceScale: 22,
        friction: 0.45,
        matrixBias: -0.05,
      },
    },
  ],
  "lorenz-attractor": [
    {
      id: "classic",
      label: "Classic butterfly",
      params: { sigma: 10, rho: 28, beta: 2.6667, stepsPerFrame: 8, fade: 0.985 },
    },
    {
      id: "wide-wings",
      label: "Wide wings",
      params: { sigma: 10, rho: 35, beta: 2.6667, stepsPerFrame: 12, fade: 0.99 },
    },
    // Sweep 2026-08-13: 0.731 vs Wide wings 0.677 (+7.9% composite).
    {
      id: "dense-wings",
      label: "Dense wings",
      params: { beta: 2.6667, stepsPerFrame: 6, fade: 0.997, rho: 41.6, sigma: 14 },
    },
    {
      id: "fast-trace",
      label: "Fast trace",
      params: { sigma: 14, rho: 32, beta: 3.1, stepsPerFrame: 20, fade: 0.975 },
    },
    {
      id: "rossler-spiral",
      label: "Rössler spiral",
      params: { attractor: "rossler", stepsPerFrame: 10, fade: 0.992 },
    },
    {
      id: "thomas-coil",
      label: "Thomas coil",
      params: { attractor: "thomas", stepsPerFrame: 14, fade: 0.995 },
    },
    {
      id: "aizawa-spindle",
      label: "Aizawa spindle",
      params: { attractor: "aizawa", stepsPerFrame: 12, fade: 0.991 },
    },
    {
      id: "halvorsen-bloom",
      label: "Halvorsen bloom",
      params: { attractor: "halvorsen", stepsPerFrame: 12, fade: 0.99 },
    },
  ],
  "clifford-dejong": [
    {
      id: "clifford-classic",
      label: "Clifford classic",
      params: { map: "clifford", a: -1.4, b: 1.6, c: 1.0, d: 0.7 },
    },
    {
      // Promoted by the 2026-08-16 interestingness sweep (0.481 → 0.740):
      // the old set (-1.7, 1.3, -0.1, -1.2) drew a few thin ribbons.
      id: "clifford-veils",
      label: "Clifford veils",
      params: { map: "clifford", a: -1.8, b: -2.4, c: -1.0, d: 1.0 },
    },
    {
      id: "clifford-bloom",
      label: "Clifford bloom",
      params: { map: "clifford", a: -1.8, b: -2.0, c: -0.5, d: -0.9 },
    },
    {
      id: "dejong-classic",
      label: "De Jong classic",
      params: { map: "dejong", a: 1.4, b: -2.3, c: 2.4, d: -2.1 },
    },
    {
      // Promoted by the 2026-08-16 interestingness sweep (replaced "web",
      // 0.435 → 0.762, which rendered as a small off-centre line figure).
      id: "dejong-swan",
      label: "De Jong swan",
      params: { map: "dejong", a: 1.4, b: -2.8, c: 2.8, d: -1.87 },
    },
    {
      // Promoted by the same sweep (replaced "scroll", 0.262 → 0.768 — the
      // top-scoring point-map set of the whole run).
      id: "dejong-heart",
      label: "De Jong heart",
      params: { map: "dejong", a: 1.4, b: -2.8, c: 2.4, d: -2.1 },
    },
    {
      id: "svensson-drape",
      label: "Svensson drape",
      params: { map: "svensson", a: 1.4, b: 1.56, c: 1.4, d: -6.56 },
    },
    {
      id: "svensson-moth",
      label: "Svensson moth",
      params: { map: "svensson", a: 1.5, b: -1.8, c: 1.6, d: 0.9 },
    },
    {
      // Live coefficient drift around the "veils" sweep winner. Fade drops so
      // the outgoing figure dissolves as fast as the morph moves; exposure
      // rises to hold mid-tone brightness at the shorter accumulation window.
      id: "clifford-morph",
      label: "Clifford morph",
      params: {
        map: "clifford",
        a: -1.8,
        b: -2.4,
        c: -1.0,
        d: 1.0,
        driftAmount: 0.35,
        driftSpeed: 0.5,
        fade: 0.985,
        exposure: 0.09,
        pointsPerFrame: 40000,
      },
    },
    {
      // Same treatment around the "heart" winner, the top scorer of the
      // 2026-08-16 sweep.
      id: "dejong-morph",
      label: "De Jong morph",
      params: {
        map: "dejong",
        a: 1.4,
        b: -2.8,
        c: 2.4,
        d: -2.1,
        driftAmount: 0.3,
        driftSpeed: 0.5,
        fade: 0.985,
        exposure: 0.09,
        pointsPerFrame: 40000,
      },
    },
  ],
  "diffusion-limited-aggregation": [
    {
      id: "branching",
      label: "Branching",
      params: {
        walkersPerStep: 64,
        maxWalkSteps: 400,
        spawnRadius: 0.06,
        stickiness: 1,
        seedCount: 1,
      },
    },
    {
      // Promoted by the 2026-08-23 interestingness sweep (0.397 → 0.542):
      // low stickiness lets walkers work their way into the fjords instead of
      // freezing on the first tip they touch, which is what actually produces
      // a dense cluster. Every metric improves, not just fill — coverage
      // 0.397 → 0.430, entropy 0.351 → 0.610, autocorrelation 0.519 → 0.660.
      // walkersPerStep moves 80 → 64 because the sweep held it fixed there; it
      // sets growth rate, not the morphology of the finished cluster.
      id: "dense-coral",
      label: "Dense coral",
      params: {
        walkersPerStep: 64,
        maxWalkSteps: 400,
        spawnRadius: 0.06,
        stickiness: 0.15,
        seedCount: 4,
      },
    },
    {
      id: "multi-seed",
      label: "Multi-seed",
      params: {
        walkersPerStep: 64,
        maxWalkSteps: 400,
        spawnRadius: 0.06,
        stickiness: 0.8,
        seedCount: 8,
      },
    },
  ],
  "elementary-cellular-automata": [
    {
      id: "rule-30",
      label: "Rule 30 chaos",
      params: { rule: 30, seedMode: 0, stepsPerFrame: 1 },
    },
    {
      id: "rule-90",
      label: "Rule 90 triangles",
      params: { rule: 90, seedMode: 0, stepsPerFrame: 1 },
    },
    {
      id: "rule-110",
      label: "Rule 110 complexity",
      params: { rule: 110, seedMode: 0, stepsPerFrame: 1 },
    },
    {
      id: "rule-184",
      label: "Rule 184 traffic",
      params: { rule: 184, seedMode: 1, stepsPerFrame: 2 },
    },
  ],
  "brians-brain": [
    {
      id: "classic",
      label: "Classic waves",
      params: { birthCount: 2, seedDensity: 0.22, dyingValue: 0.5 },
    },
    {
      // Retuned 2026-09-06 on the corrected float32 dyingValue kernel
      // (0.62 -> 0.9, composite 0.051 -> 0.055). dyingValue is the chosen
      // value from the 2026-09-06 sweep; birthCount and seedDensity are
      // inherited unchanged. The change is a brighter afterglow, not a
      // change in dynamics: firing coverage is 0.028 at every swept value.
      id: "sparse-spirals",
      label: "Sparse spirals",
      params: { birthCount: 2, seedDensity: 0.12, dyingValue: 0.9 },
    },
    {
      // Retuned 2026-09-06 on the corrected float32 dyingValue kernel
      // (0.42 -> 0.9, composite 0.057 -> 0.070). dyingValue is the chosen
      // value from the 2026-09-06 sweep; birthCount and seedDensity are
      // inherited unchanged. The change is a brighter afterglow, not a
      // change in dynamics: firing coverage is 0.034 at every swept value.
      id: "storm",
      label: "Storm",
      params: { birthCount: 2, seedDensity: 0.36, dyingValue: 0.9 },
    },
  ],
  mandelbrot: [
    {
      id: "whole-set",
      label: "Whole set",
      params: {
        centerX: -0.5,
        centerY: 0,
        zoom: 1,
        maxIterations: 128,
        palettePhase: 0,
        cycleSpeed: 0.25,
      },
    },
    {
      id: "seahorse-valley",
      label: "Seahorse valley",
      params: {
        centerX: -0.75,
        centerY: 0.047,
        zoom: 18,
        maxIterations: 256,
        palettePhase: 0.08,
        cycleSpeed: 0.35,
      },
    },
    {
      id: "spiral-hub",
      label: "Spiral hub",
      params: {
        centerX: -0.761574,
        centerY: -0.0847596,
        zoom: 96,
        maxIterations: 384,
        palettePhase: 0.28,
        cycleSpeed: 0.55,
      },
    },
  ],
  "julia-set": [
    {
      id: "kernel-dendrite",
      label: "Dendrite seed",
      params: {
        cRe: -0.8,
        cIm: 0.156,
        centerX: 0,
        centerY: 0,
        zoom: 1,
        maxIterations: 128,
        palettePhase: 0,
        cycleSpeed: 0.30,
      },
    },
    {
      id: "douady-rabbit",
      label: "Douady rabbit",
      params: {
        cRe: -0.123,
        cIm: 0.745,
        centerX: 0,
        centerY: 0,
        zoom: 1.15,
        maxIterations: 220,
        palettePhase: 0.12,
        cycleSpeed: 0.40,
      },
    },
  ],
  "burning-ship": [
    {
      id: "harbour",
      label: "Harbour view",
      params: {
        centerX: -0.5,
        centerY: -0.5,
        zoom: 1,
        maxIterations: 128,
        palettePhase: 0.15,
        cycleSpeed: 0.20,
      },
    },
    {
      id: "mast",
      label: "Mast detail",
      params: {
        centerX: -1.755,
        centerY: -0.03,
        zoom: 14,
        maxIterations: 260,
        palettePhase: 0.1,
        cycleSpeed: 0.35,
      },
    },
    {
      id: "ridge-deep",
      label: "Ridge deep zoom",
      params: {
        centerX: -1.744,
        centerY: -0.017,
        zoom: 72,
        maxIterations: 384,
        palettePhase: 0.42,
        cycleSpeed: 0.50,
      },
    },
  ],
  "logistic-mandelbrot": [
    {
      id: "full-object",
      label: "The full object",
      params: {
        warmupIterations: 1500,
        sampleCount: 48,
        plottedIterations: 48,
        cascadeReveal: false,
        realAxisSweep: false,
        realSliceOnly: false,
        exposure: 1.35,
        pointDensity: 1,
        colourMode: "period",
      },
    },
    {
      id: "bifurcation-curtain",
      label: "Bifurcation curtain",
      params: {
        warmupIterations: 1500,
        sampleCount: 64,
        plottedIterations: 64,
        cascadeReveal: false,
        realAxisSweep: false,
        realSliceOnly: true,
        exposure: 1.6,
        pointDensity: 1,
        colourMode: "inside-out",
      },
    },
    {
      id: "cascade",
      label: "Cascade",
      params: {
        warmupIterations: 1500,
        sampleCount: 48,
        plottedIterations: 1,
        cascadeReveal: true,
        cascadeDuration: 18,
        realAxisSweep: true,
        sweepSpeed: 0.12,
        realSliceOnly: false,
        exposure: 1.35,
        pointDensity: 1,
        colourMode: "inside-out",
      },
    },
  ],
  "markus-lyapunov": [
    {
      id: "zircon-zity",
      label: "Zircon Zity",
      params: {
        centerX: 3,
        centerY: 3,
        zoom: 1,
        warmupIterations: 200,
        sampleIterations: 500,
        sequence: "AB",
      },
    },
    {
      id: "woven-boundary",
      label: "Woven boundary",
      params: {
        centerX: 3.48,
        centerY: 3.64,
        zoom: 4.5,
        warmupIterations: 300,
        sampleIterations: 700,
        sequence: "AABAB",
      },
    },
  ],
  "cyclic-ca": [
    {
      id: "demons",
      label: "Demons",
      params: { states: 14, threshold: 1, neighbourhood: "moore" },
    },
    {
      // Promoted by the 2026-08-23 interestingness sweep (0.250 → 0.719):
      // at threshold 3 the medium froze into static noise within ~150 steps
      // (temporal flux 0.0000, autocorrelation 0.04). Threshold 2 keeps the
      // same eight states rotating — flux 0.1036, autocorrelation 0.82.
      id: "turbulence",
      label: "Turbulence",
      params: { states: 8, threshold: 2, neighbourhood: "moore" },
    },
    {
      // Promoted by the 2026-08-25 fine von Neumann sweep (0.283 → 0.626):
      // threshold 2 froze completely (flux 0.0000, autocorrelation 0.02), while
      // threshold 1 sustains distinct diamond waves (flux 0.4625, autocorrelation 0.55).
      id: "crystal-lattice",
      label: "Crystal lattice",
      params: { states: 12, threshold: 1, neighbourhood: "vonNeumann" },
    },
    {
      // Promoted from card 147's c43 (0.887 against Demons 0.752):
      // the operator's 2026-11-09 look approved the nested square scrolls.
      id: "square-scrolls",
      label: "Square scrolls",
      params: { states: 23, threshold: 1, neighbourhood: "moore" },
    },
  ],
  "network-merging": [
    { id: "siblings", label: "Siblings", params: { mode: "siblings", autoSweep: true } },
    { id: "strangers", label: "Strangers", params: { mode: "strangers", autoSweep: true } },
    { id: "midpoint", label: "Sibling midpoint", params: { mode: "siblings", autoSweep: false, blend: 0.5 } },
  ],
  "self-sorting-cells": [
    {
      id: "bubble-sort",
      label: "Bubble sort",
      params: {
        algotypes: "bubble",
        values: "distinct",
        cellSize: 3,
        frozenShare: 0,
        frozenKind: "movable",
        activationsPerCell: 0.25,
        view: "value",
      },
    },
    {
      id: "insertion-sort",
      label: "Insertion sort",
      params: {
        algotypes: "insertion",
        values: "distinct",
        cellSize: 13,
        frozenShare: 0,
        frozenKind: "movable",
        activationsPerCell: 4,
        view: "value",
      },
    },
    {
      id: "selection-sort",
      label: "Selection sort",
      params: {
        algotypes: "selection",
        values: "distinct",
        cellSize: 3,
        frozenShare: 0,
        frozenKind: "movable",
        activationsPerCell: 0.25,
        view: "value",
      },
    },
    {
      id: "mixed-policies",
      label: "Two policies clump",
      params: {
        algotypes: "bubble-selection",
        values: "distinct",
        cellSize: 3,
        frozenShare: 0,
        frozenKind: "movable",
        activationsPerCell: 0.15,
        view: "algotype",
      },
    },
    {
      id: "repeated-values",
      label: "Repeated values stay clumped",
      params: {
        algotypes: "insertion-selection",
        values: "repeated",
        cellSize: 13,
        frozenShare: 0,
        frozenKind: "movable",
        activationsPerCell: 1,
        view: "algotype",
      },
    },
    {
      id: "broken-pushed-aside",
      label: "Broken cells pushed aside",
      params: {
        algotypes: "bubble",
        values: "distinct",
        cellSize: 3,
        frozenShare: 0.03,
        frozenKind: "movable",
        activationsPerCell: 0.25,
        view: "value",
      },
    },
    {
      id: "stuck-routed-around",
      label: "Stuck cells routed around",
      params: {
        algotypes: "selection",
        values: "distinct",
        cellSize: 3,
        frozenShare: 0.03,
        frozenKind: "immovable",
        activationsPerCell: 0.25,
        view: "value",
      },
    },
  ],
  "neural-cellular-automaton": [
    {
      id: "butterfly",
      label: "The butterfly",
      params: { weights: "butterfly", organisms: 1, fireRate: 0.5 },
    },
    {
      id: "grow",
      label: "Grow from one cell",
      params: { weights: "planarian", organisms: 1, fireRate: 0.5 },
    },
    {
      id: "three-organisms",
      label: "Three at once",
      params: { weights: "planarian", organisms: 3, fireRate: 0.5 },
    },
    {
      id: "slow-cells",
      label: "A quarter of cells fire",
      params: { weights: "planarian", organisms: 1, fireRate: 0.25 },
    },
    {
      id: "all-at-once",
      label: "Every cell at once",
      params: { weights: "planarian", organisms: 1, fireRate: 1 },
    },
    {
      id: "aw-mark",
      label: "The AW mark",
      params: { weights: "aw-mark", organisms: 1, fireRate: 0.5 },
    },
    {
      id: "regrowth",
      label: "Trained with cuts",
      params: { weights: "planarian-regrowth", organisms: 1, fireRate: 0.5 },
    },
  ],
  // muDrift keeps the field reorganising; muDrift 0 is classic static-growth
  // Lenia, which condenses into stationary spots within ~20 s.
  lenia: [
    {
      id: "orbium-soup",
      label: "Drifting soup",
      params: {
        mu: 0.15,
        sigma: 0.017,
        muDrift: 0.015,
        dt: 0.1,
        radius: 8,
        stepsPerFrame: 1,
      },
    },
    {
      id: "coral-growth",
      label: "Still spots",
      params: {
        mu: 0.15,
        sigma: 0.017,
        muDrift: 0,
        dt: 0.1,
        radius: 8,
        stepsPerFrame: 1,
      },
    },
    {
      id: "geminium-storm",
      label: "Geminium storm",
      params: {
        mu: 0.15,
        sigma: 0.017,
        muDrift: 0.02,
        dt: 0.1,
        radius: 10,
        stepsPerFrame: 1,
      },
    },
    {
      // Promoted by the 2026-08-25 radius follow-up (0.414 -> 0.463):
      // radius, mu and sigma are the winning searched values; muDrift, dt and
      // stepsPerFrame are inherited unchanged from the stage 62 harness.
      id: "living-labyrinth",
      label: "Living labyrinth",
      params: {
        mu: 0.24,
        sigma: 0.028,
        muDrift: 0.015,
        dt: 0.1,
        radius: 14,
        stepsPerFrame: 1,
      },
    },
  ],
};

export function presetsFor(slug: string): readonly ParamPreset[] {
  return PRESETS[slug] ?? [];
}

/** Simulations that open on a preset, by preset id, when nothing is saved. */
const OPENING_PRESET_IDS: Readonly<Record<string, string>> = {
  "logistic-mandelbrot": "cascade",
};

export function openingPresetFor(slug: string): ParamPreset | undefined {
  return presetsFor(slug).find((preset) => preset.id === OPENING_PRESET_IDS[slug]);
}
