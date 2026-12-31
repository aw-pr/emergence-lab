# Stage card 207-self-sorting-gpu-default: Open Self-Sorting Cells on GPU on eligible desktops

## Metadata

- **Authored:** 2026-12-13
- **Orchestrator:** GPT-6.3 Astra <gpt-6-3-astra@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Worker effort:** high
- **Verifier effort:** high
- **Base branch:** dev
- **Run branch:** autometta/207-self-sorting-gpu-default
- **Dispatch:** serial
- **Depends on:** 206-self-sorting-gpu
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 10
- **Recovery attempt:** 1
- **Fix rounds:** 2
- **Amendment authority:** park
- **Capabilities:** browser-evidence
- **Pairing rationale:** Opus handles the browser default and its fallbacks, alternating from the 206 Codex worker. Sol 6.1 independently repeats the browser and regression checks.
- **Open decisions:** none
- **Decided (operator):** after comparing 206, "the gpu version is loads better" and "we should default to gpu if there is one there are checks already for that."

## Surfacing concern

The query override is still mandatory on 2a9fef1b9. A routing change risks a fine CPU opening on devices without float targets or after an engine failure. Exercise both failures and the persisted-size path at the real browser seam. Prior checks assumed a plain desktop visit forced CPU, which 207 explicitly supersedes.

## Objective

Use exactly the working 206 GPU path on a plain eligible desktop visit. Keep the existing checks and explicit CPU override.

## Visual goal

The plain desktop opening shows the same fine moving horizontal colour ramps as the explicit GPU version. Falling back opens the working three-point CPU grid.

## Inputs (read these in your own context)

- `src/app/simView.ts` (selfSortingGpu, transientSize)
- `src/app/webglRenderer.ts` (simulationRendererOverrideFromUrl, sortingEnabled)
- `src/app/renderer.ts` (transientCellSizeFallback)
- `e2e/self-sorting-gpu-207.contract.spec.ts` and its config

## Intended path claims

1. `src/app/simView.ts` only.

## Deliverables

1. In the existing Self-Sorting Cells eligibility condition, accept the absence of a renderer override as well as GPU. Keep the explicit cpu override, desktop tier, no touch points, current engine and all capability and failure paths. Reuse the shared URL parser. Treat unknown values as absent as the parser does today.

## Constraints

No second eligibility check. Preserve the kernel, renderer interface, presets, saved choices, other sims, CPU fallback, brush, metric handling and Balanced cap. Do not edit frozen tests, docs or config. No release.

## Checks

- red: SORTING_207=1 npx playwright test -c e2e/self-sorting-gpu-207.config.ts
- green: npm run verify

## Acceptance criteria

1. Both seats run the 207 command below, eight pass with no skips. Plain and forced GPU use the same 830 by 493 grid at 1440 by 900 DPR 1. The plain opening changes frames and an explicit six-point choice survives reload. Insertion stays at thirteen points.
2. Both seats use the same suite to check plain startup without float targets, a shader compile failure that actually fires, tablet and phone emulation, and explicit CPU. Each advances on CPU at three points.
3. Both seats run the four regression commands below and npm run verify. Exit zero throughout, no skips in the four enabled suites.
4. Verifier checks git status --porcelain --untracked-files=all and git diff against dispatch_base_tip, including uncommitted changes. Only the eligibility expression in the claimed file changes, preserving the other predicates and shared parser. The dispatch state link and ignored evidence are outside this diff. Other observations are follow-ups.

## Contract test

- **Test file:** e2e/self-sorting-gpu-207.contract.spec.ts
- **Assertions digest:** sha256:92cb4096c9ad12fbf4d903f23c328e93b8a5a169b09c35c50a85445849da2ddf
- **Oracle command:** `SORTING_207=1 npx playwright test -c e2e/self-sorting-gpu-207.config.ts`
- **Oracle proof:** At 2a9fef1b9 with these tests, 5 passed and 3 failed. Plain and insertion lack the expected GPU marker. FailedShader never reaches the sorting shader. A disposable copy changing only the override predicate passed all 8 including the fault injection and saved size on Chromium Metal.
- **Re-pins:** 174 and 205 now explicitly select CPU for their CPU visual and grid assertions. 206 explicitly returns from GPU to CPU and checks a touch-capable desktop as the plain fallback. All other engine cases unchanged. The new plain GPU opening is covered above.

## Regression

From the repo root after verify, both seats run:

1. `SORTING_171=1 node --test src/sims/self-sorting-cells/kernel.contract.test.cjs`
2. `SORTING_174=1 npx playwright test -c e2e/self-sorting-cells-174.config.ts`
3. `SORTING_205=1 npx playwright test -c e2e/self-sorting-cell-size-205.config.ts`
4. `SORTING_206=1 npx playwright test -c e2e/self-sorting-gpu-206.config.ts`

On the planning base the re-pinned suites passed 5, 5 and 10 respectively. Other opt-in suites concern different simulations or historical tooling outside this single sim predicate, as listed in 206 Regression. No full opt-in sweep claimed.

## Out of scope

Enabling touch devices, changing presets, brush scale, chart refresh, performance tuning, publishing and deployment.

## Budget

- **Worker wall-clock:** 60 minutes
- **Verifier wall-clock:** 60 minutes
- **Spend basis:** 4M per attempt including cached reads, 1.5M worker and 2.5M verifier, comparable to 205 with one more short suite. 12M default loop allowance, two fix rounds. Preparation recorded separately.

## Dispatch envelope

Write `state/envelopes/207-self-sorting-gpu-default.json` last with stage_id, status, worker_identity, deliverables and notes. Include commands, exits, counts and any limitations. No missing evidence may pass.

## Family-specific notes

Run in foreground using the Playwright configs with Chromium Metal. They own loopback ports 5307, 5274, 5305 and 5306. Stop only servers started by your seat.

## Readiness review

The browser proof in a separate copy used only simView.ts. Existing backend and renderer already withdraw the transient size on failed setup. The diagnostic shader failure is confined to its own Playwright page.
