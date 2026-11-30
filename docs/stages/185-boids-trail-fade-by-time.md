# Stage card 185-boids-trail-fade-by-time: Boids trail fade follows elapsed time, not drawn frames

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Verifier change:** GPT-6.2 Sol to GPT-6.1 Sol on the operator's fleet decision of 30 November 2026.
- **Base branch:** dev
- **Run branch:** autometta/185-boids-trail-fade-by-time
- **Worker effort:** high
- **Verifier effort:** high
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Path claims:** src/app/trailFade.ts, src/app/webglRenderer.ts, src/app/renderer.ts, src/app/rendererBackend.ts, tsconfig.test.json
- **Dispatch:** serial
- **Pairing rationale:** a small, exactly specified change across the renderer seam (one pure function, one optional frame field, one call chain), the kind of TypeScript plumbing the Opus 5.5 worker tier lands first time in this repo. The verifier is the cross-family Codex coding tier: the acceptance is a pure-function unit test, a type check and a diff read, with no browser and nothing to look at.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-27; findings folded in.
- **Decided (orchestrator, 2026-11-27, for the operator to revisit):** a frame longer than a tenth of a second fades as if it were exactly a tenth (six sixtieths), so returning to a stalled tab dims the trail to at most 0.93 to the sixth (about 0.65) instead of wiping it. A draw with no elapsed time (a redraw while paused, after a colour or display change, or a resize) fades by the per-frame factor exactly as today. The canvas-2D fallback renderer keeps its per-frame fade.

## Surfacing concern

The trail fade for particle-mode sims is a fraction of the previous frame kept on every drawn frame. `trailFadeFor` (`src/app/webglRenderer.ts`, near line 3440) returns the setting, capped at 0.985, and `drawMappedState` (near line 2366) hands it to `renderTrailScene` as the `mix` uniform of the fade pass once per draw. Nothing scales it by time, so the same setting gives shorter trails on a 120 Hz screen (0.93 kept 120 times a second) and longer ones at 30 frames a second. `HANDOFF.md` lists "time-based trail fade" among the Boids follow-ups that were never carded, and `docs/todo.md` (2026-07-06) records trail persistence as a particle-mode option with Boids defaulting to 0.93.

Who is affected: `getRenderMode` (`src/app/renderModes.ts`) gives particle mode to `boids` and `particle-life` only, and `trailFadeFor` returns 0 for every other mode. By default only Boids has a trail (`defaultDisplayOptionsFor` in `src/app/savedPresets.ts`: Boids 0.93, Particle Life 0); Particle Life gets one only when a reader raises its Trail fade slider. Both the CPU and the GPU Boids paths present through `drawMappedState` (the generic CPU draw near line 1845, `gpu-ping-pong` near 2350 and `gpu-boids` near 2571), so one seam covers them all.

Where time is available: `Renderer.tick` in `src/app/renderer.ts` computes `dt` in seconds from the animation-frame timestamps, adds it to `elapsedTime`, then calls `draw()`, which builds the `RendererBackendFrame` (`src/app/rendererBackend.ts`). The frame carries the running `elapsedTime` but not the frame's own `dt`, and `draw()` is also called from many places outside the tick (colour, display, resize, pause), where no time has passed. The fade is computed in JavaScript and passed as a uniform, so there is no shader change: the seam is the frame object and `trailFadeFor`.

The operator approved the current look at 60 frames a second, so at exactly 60 the factor must be bit-for-bit today's.

## Objective

The trail fade is a per-second law: the factor applied on a frame of `s` seconds is the setting (capped at 0.985 as today) raised to the power `60 s`, with `s` clamped to at most 0.1. At exactly 1/60 s the factor is today's value bit for bit; at 1/30 it is the square; at 1/120 the square root. No default, preset, palette, shader or thumbnail changes.

## Inputs (read these in your own context)

- `src/app/webglRenderer.ts` (`trailFadeFor`, `drawMappedState` and its three callers, `renderTrailScene`, the `trailMode` uniform near line 3325)
- `src/app/renderer.ts` (`tick`, `draw`, and every other `this.draw()` call)
- `src/app/rendererBackend.ts` (`DisplayOptions`, `RenderMode`, `RendererBackendFrame`)
- `src/app/renderModes.ts` (`getRenderMode`), `src/app/savedPresets.ts` (`defaultDisplayOptionsFor`)
- `docs/INTERFACE.md`, section "Testing a pure `src/app` module"
- `src/app/trailFade.contract.test.cjs` (the frozen oracle; read it, do not edit it)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `src/app/trailFade.ts` (new, pure, no DOM, no runtime imports; types may be imported with `import type` from `./rendererBackend.ts`, which compiles under both `tsconfig.json` and `tsconfig.test.json`). Exports `trailFadeFor(mode, displayOptions, frameSeconds?)`, returning the fade factor for one drawn frame:
   - 0 when `mode` is not `"particle"`, or `displayOptions.trailFade` is not a finite number above 0 (today's rules, moved unchanged);
   - otherwise let `f` be the setting capped at 0.985 (today's per-frame factor). When `frameSeconds` is `undefined`, not finite, or not above 0, return `f` exactly. Otherwise return `f` raised to `60 * min(frameSeconds, 0.1)`.
   The cap applies to the setting, so at 120 frames a second the per-frame factor may exceed 0.985 (0.985 gives about 0.9925); that is intended, because the per-second fade is what stays put.
2. `src/app/webglRenderer.ts`: delete the private `trailFadeFor` and import the one from `./trailFade.ts` (the import is written `import { trailFadeFor } from "./trailFade.ts";`). `drawMappedState` takes the frame's seconds and passes them to `trailFadeFor`; its three callers pass `frame.frameSeconds` (written that way, three times: the oracle counts the expression, and checks that `trailFadeFor` is called with three arguments somewhere). The `trailMode` uniform only tests the factor against 0, so it may keep calling without seconds.
3. `src/app/rendererBackend.ts`: `RendererBackendFrame` gains an optional `frameSeconds?: number` (the seconds since the previous animation frame, present only on frames drawn by the tick). It is optional so `src/app/thumbnail.ts`, `src/app/canvasRenderer.ts` and the in-page frames built by `e2e/smoke.spec.ts` compile and behave as today without edits.
4. `src/app/renderer.ts`: the tick passes its `dt` to the draw it makes, written `this.draw(dt)`, and that value reaches the frame as `frameSeconds`; every other draw passes none. The `dt` is the same value the tick already computes; do not re-measure time.
5. `tsconfig.test.json`: add `"src/app/trailFade.ts"` to `include`, after the existing entries (`src/sims/**/kernel.ts` stays first).

## Constraints

- At exactly 60 frames a second the factor is bit-for-bit today's for every setting; the current Boids look is the operator's approved look and must not change there.
- No default, preset, tier count, palette, bloom, shader source or thumbnail change. `defaultDisplayOptionsFor` is untouched (Boids 0.93, Particle Life 0). `public/thumbnails/` is untouched.
- The Trail fade slider in `src/app/controls.ts` is not edited: it still runs from 0 to 0.98 in steps of 0.01, and keeps its meaning at 60 frames a second. 0.985 is not a slider value but the cap the renderer, the display options and the saved-preset validator apply to the setting, and `trailFadeFor` keeps applying it. No new control.
- Non-particle render modes are unaffected: their factor stays 0.
- `src/app/canvasRenderer.ts` keeps its per-frame fade (out of scope, decision above).
- Do not change `src/sims/` or the `SimKernel` interface.
- British English, no em dashes or en dashes, repo-relative paths only, in code comments and the envelope alike.
- Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with 0 failures. Planning base `4a270fcf4` plus this card's oracle, 2026-11-27: exit 0, 534 tests, 443 pass, 0 fail, 91 skipped (the oracle's 8 tests skip without its flag). Oracles of other cards queued ahead of this one add skipped tests, so judge the exit and the failure count, not the totals; skips are not passes.
2. Worker and verifier: `npm run build:test && TRAIL_185=1 node --test src/app/trailFade.contract.test.cjs` reports 8 pass, 0 fail, 0 skipped. Planning base `4a270fcf4`, 2026-11-27, re-run after the cold read: 1 pass, 7 fail (six at `Cannot find module .test-build/app/trailFade.js`, one at "webglRenderer.ts imports trailFadeFor from ./trailFade.ts"); "no default changes" passes, as it must.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/185-boids-trail-fade-by-time.md` exits 0: it checks this card's named oracle and its digest whatever else has changed. Planning base, 2026-11-27: exit 0.
4. Verifier, by reading the diff: the value that reaches `trailFadeFor` on a ticked frame is the tick's own `dt` (no second clock), draws outside the tick carry no `frameSeconds`, and all three `drawMappedState` callers pass it. One sentence of evidence each.
5. Verifier scope: apart from the `state` path the dispatch creates, only the claimed files change (the five paths in Path claims). No frozen block changes, no file under `src/sims/`, `public/` or `e2e/` changes. Every check in this card reads; none asks the verifier to edit a tracked file or run a git command that writes.

**Finish line (operator's fleet instruction, 30 November 2026).** Criterion 4 is judged by reading the code, diff or text for the items it names, one sentence each: the verifier builds no fixture and runs no input, viewport or scenario of its own for it, and behaviour is exercised only through the frozen oracle, the commands this card names and the worker's tests. These cases are the whole of criterion 4; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** src/app/trailFade.contract.test.cjs
- **Oracle command:** `npm run build:test && TRAIL_185=1 node --test src/app/trailFade.contract.test.cjs` (all 8 skip without the flag)
- **Assertions digest:** sha256:d60264a7d08014e1207452595dc8c75c09f04d51b8571a7dfe06f77ce2c7ffcb
- **Oracle proof:** on `4a270fcf4` with the flag, 7 of 8 fail: six at `Cannot find module` for `.test-build/app/trailFade.js` (the module does not exist), and the wiring test at its first assertion (no import from `./trailFade.ts`); the defaults regression passes. Without the flag all 8 skip and `npm test` stays green. Positive side: a throwaway reference in a scratch worktree outside the repo (the function in deliverable 1, about ten lines; the optional frame field; the tick passing `dt`) passed 8 of 8, including the wiring checks added after the cold read (a three-argument `trailFadeFor` call, `frame.frameSeconds` at all three callers, the optional field on `RendererBackendFrame`, `this.draw(dt)` in the tick, and no import of the module by `src/app/canvasRenderer.ts`), so an unused import no longer passes; and `npm run typecheck` exited 0 with the module importing its types `import type ... from "./rendererBackend.ts"`. Expected values are written as literals: 0.93 squared is 0.8649, its square root 0.9643650760992956, the sixth power (the clamp) 0.6469901834490002; the tolerance off 60 frames a second is 1e-12, and at 1/60 s equality is exact (in JavaScript `(1 / 60) * 60 === 1`, and a power of exactly 1 returns its base). The reference was not committed.

## Out of scope

The canvas-2D renderer's fade; scaling Boids steering or stepping by time; the GPU Boids engine (`src/app/boidsGpu.ts`) and its gates; obstacle steering and large radii on the GPU; tablet and phone stepping; any other sim's kernel, defaults, presets or thumbnails; `docs/INTERFACE.md`; the publish scripts (`publish:site`, `deploy`); anything in promo-flow. Nothing in this card publishes, deploys or pushes.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** about 10M tokens an attempt (Opus worker median 7.3M, Sol verifier median 2.6M, from this repo's cost log), five attempts at most.

## Dispatch envelope

Write `state/envelopes/185-boids-trail-fade-by-time.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes` and `worker_identity`. Return the exact commands and exits, the test counts from criteria 1 and 2, and one line naming each `drawMappedState` caller and what it now passes. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Workers make no commits.

## Family-specific notes

None. No browser is needed by either seat.

Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/185-boids-trail-fade-by-time/`); that is expected, is not a change to the tree, and both seats may do it.

## Readiness review

Baselines on `4a270fcf4` on 2026-11-27: `npm run verify` exit 0 (526 tests, 443 pass, 0 fail, 83 skipped before the oracle; 534, 443, 0, 91 with it); the oracle red as stated, all skipped without its flag. Claims closure: `trailFadeFor` has two call sites, both in `src/app/webglRenderer.ts`; `RendererBackendFrame` is built by `src/app/renderer.ts`, `src/app/thumbnail.ts` and in-page code in `e2e/smoke.spec.ts` and `e2e/sandpile-palettes.spec.ts`, which is why the new field is optional and those files are not claimed. `src/app/canvasRenderer.ts` has its own fade expression and is left alone.
