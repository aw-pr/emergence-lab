# CLAUDE.md: emergence-lab

For session pickup, read through the first history marker with `sed '/^<!-- handoff:history -->$/q' HANDOFF.md` when the marker exists. Search the indexed topics for the task. Check live Git and runtime state before acting. Treat older instructions as dated evidence.

## Phase: hone

emergence-lab is in the **hone phase**: refinement, parameter tuning,
performance, and UX polish on a working set of 24 simulations. See `MODELS.md`.

There is **no per-model ownership** of areas of this repo. Whichever agent is
working a task may edit any part of it: code (`src/**`), docs, architecture.
Multi-agent work runs through **autometta** when you want parallel workers and
cross-checking (stage cards under `docs/stages/`, see
`docs/dispatch-contract.md`); otherwise just do the work directly.

## Current direction

As of 2026-10-27, the entire later deep-zoom arc is parked at the operator's request. Normal `dev` was recreated from pre-zoom `main` (`fc063bc51`); main is unchanged. The full arc including failed 130a is preserved on `parked/logistic-mandelbrot-zoom`, checked out in `../emergence-lab-zoom-parked` and backed up to origin. Autometta dispatch itself is not paused (budget not halted, queue empty). Do not resume or promote the zoom work without explicit operator instruction. Read `HANDOFF.md` for runtime state and evidence.

The logistic-Mandelbrot bifurcation reveal is landed and validated, including
free camera navigation and the machine-local prebaked point cloud (see
"Baking a local point cloud" in `README.md`). The analytic surface arc
(stages 52-56) is landed, deployed and mirrored publicly as of 2026-08-23.
The interestingness sweep harness landed via stage 83, which corrected its
structure-term bias; stage 57's original framing is closed, not queued.

The 87-92 logistic-Mandelbrot slate is closed: zoom diagnostic (87), camera
repair (88), period-detection window (89), detail adjudication (91) and the
point-size cap (92) all passed and merged; stage 90 was superseded on card
87's audit. Stage 93 moved parameter grouping into the kernel schema. Stage
94, the CPU-fallback refinement default, landed at `e09473fb` after three
attempts (10/10 criteria). Stage 95, which decided how a pure `src/app`
module becomes testable, landed at `cdc1d2fe`; see `docs/INTERFACE.md` for
the resulting convention (explicit `tsconfig.test.json` include list plus a
preflight guard in `scripts/run-kernel-tests.cjs`); a future card adding a
pure `src/app` module should consult it before improvising.

Stages 96-98 settled the cycling palette (cyclic Magma default) and the
hue-preserving tone map. On 2026-10-02 the operator redefined Inside-out:
each point is coloured by its distance from its column's mean height,
`fract(bands * |Re(z) - h0(c)| - phase)`, mirrored above and below, so bands
leave each bulb's sheet upward and downward and the chaotic band is coloured.
Stage 99 (`docs/audits/2026-10-02-orbit-spread-colouring.md`) fixed the
numbers and stage 100 landed the mode at `f81eee106`; prebaked clouds derive
their centres at load (`src/app/prebakedCentre.ts`). The shipped Magma at
gamma 1.65 / contrast 2.4 is flat across about 58% of a lap, so the period-1
sheet reads pale; that is a tuning question for the interestingness run
(stages 101-102, `docs/sweeps/logistic-mandelbrot-cycle-interestingness.md`),
which hands the operator a shortlist and changes no default. Stages 103
(packed cells for the orbit cloud) and 104 (a hierarchical Inside-out centre,
gated on 103) were queued on 2026-10-06 and have since landed.
Stages 105-107 (second refinement level, tail refinement default, wider extreme pool) landed and shipped 2026-10-08/09 with exposure 0.5 and edge glow 0.25 as the new defaults.

Gray-Scott stays the priority kernel for future refinement. On 2026-11-08 it
moved to GPU-resident stepping in the WebGL2 backend (`src/app/grayScottGpu.ts`,
Kuramoto pattern) with the CPU kernel as fallback, and ultra became its desktop
default grid; the per-sim fallback lives in `qualityProfileFor`'s
`cpuFallbackPreset`. The same-day interestingness re-run is in
`docs/sweeps/2026-11-08-operator-rerun.md`.

The abelian sandpile moved to GPU-resident stepping on 2026-11-11 (card 164,
`5fa81bc62`, `src/app/sandpileGpu.ts`). On 2026-11-12 it began opening at one
cell per device pixel with the pile fitted to the screen (card 165,
`88b86dd53`, new `fitPile` param, Extreme grid on desktop, Balanced on the
tablet tier).

On 2026-11-13 Boids opened with five flocks close in and aimed slightly off the centre (`946357cbc`); a flow sweep and two flocking prototypes found no rule that keeps many headings alive for minutes without losing the look the operator prefers, so the original rule stays. Card 167 made every sim open with the parameters panel minimised and a discreet hint until the tab is first clicked, reversing the 2026-11-08 default. Card 168 (`b7cc927fd`) added a GPU-resident Boids flock (`src/app/boidsGpu.ts`) and, after the operator's side-by-side look ("GPU is better"), card 169 (`0762daf8b`) made it the desktop default; the CPU kernel remains the fallback, the path for tablets, phones, obstacles and large visual radii, and is forced by `?simulationRenderer=cpu`.

On 2026-11-24 the logistic-Mandelbrot mobile opening defaults changed (`3c7185f7f`, `07925cd72`, `59304225d`): tablets open at the Ultra grid with tail refinement 0 and edge glow 1, phones keep Performance and tail refinement 0.6 but open with edge glow 1, and desktop is unchanged. The operator chose these after an iPad Pro look. Machine-adaptive quality (measure frames at open, step the grid, remember per device) was proposed and declined; do not card it without a fresh ask.

On 2026-11-26 the operator approved the Levin emergence arc for the week of 30 November, alongside the hone work: five new demos after Michael Levin's work (self-sorting cells, weights as tissue, network merging, a growing neural cellular automaton and a multi-model naming game), each published as a live lab page that a Substack post links to with a GIF preview. The plan, a proposed card list and the open decisions are in `docs/plans/2026-11-26-levin-emergence-week.md`; cards number from 170.

On 2026-12-19 and 20 cards 210 to 212 (hybrid light `01efbbce1`, hybrid edge `2ae8ee83a`, hybrid cull `3b31a9774`) and 215 (hybrid drop `ce5625e29`, which stops hybrid carrying the points its sheets hide) landed on the hybrid geometry mode of the logistic-Mandelbrot. After his desktop look at 215 the operator preferred hybrid to the cloud and asked for it as the opening geometry on every device tier (`ef5604fb9`, released the same day); the cloud is still one choice away in the Geometry control. Do not put the default back to cloud without a fresh ask. Deep zoom stays parked. A throwaway spike (`state/uat/hybrid-next-20261220/`) found that raising the period ceiling for sheets and spending more points on leaf bulbs do not buy visible cloud detail; keeping every chaotic point does, at about 1.4 times the frame time, and is undecided. Nothing from the spike lands without a card. On 2026-12-21 cards 217 (hybrid under `e2fe80a28`, sheets show when the camera is under the ground plane) and 216 (hybrid seams `3bf686222`, sheets meet cleanly at the period-doubling roots) landed on `dev`, unreleased. Card 216 supersedes six frozen tests of cards 215 and 217 by title, so the full suites of those two cards are red by design; use the `--grep` forms in card 216's Regression section. On 2026-12-21, after the operator's look found thick lines still joining the sheets, card 219 (hybrid roots: a child sheet meets its parent at the root instead of along a wall, which is also the cause of the dashed line along sheet seams) landed on private `dev` at `76fa4fafe`; Tony accepted the postlanding visual result. It remains unreleased, with no live run or new queue authorised. Card 219 supersedes five frozen tests of card 216 and one of card 211 by title, so use the `--grep` forms in card 219's Regression section. Still open: the operator's looks at cards 216 and 217, the hooks and needles card 219 leaves beside each root (next card: cut each sheet at its own outline), and a look at hybrid on a real phone and tablet. On 2026-12-27 card 226 (the hybrid picture builds without freezing the page, `b2fd0018f`) landed and `dev` at `4c1bdef69`, with cards 216, 217 and 219 to 226, was released to `main` and Promo Flow, so the "unreleased" notes above are historical; the public mirror still waits. See `HANDOFF.md`.

## Worktrees and branches

**Take new worktrees from `dev`.** `dev` is the live branch in practice; `main`
advances from it and `publish` is the mirror boundary. A worktree branched from
anywhere else inherits a history the rest of the fleet is not working against.

As of 2026-11-12 the only long-lived line besides `dev`, `main` and `publish`
is `parked/logistic-mandelbrot-zoom`, checked out in `../emergence-lab-zoom-parked`
and backed up to origin; it and its worktree stay until the operator says
otherwise. Autometta cuts a transient `../emergence-lab-run-<stage>` worktree on
`autometta/<stage>` for a stage in flight and leaves failed attempts on
`wip/<stage>-attempt-N`; those go once the stage lands. `autometta/state` is the
tick's snapshot ref, not a line of work. The branches and worktrees that had
piled up were pruned on 2026-11-12: zoom-arc attempts the parked branch does not
contain are kept as `archive/<branch name>` tags on origin.

Every other parallel line is closed:

- `feat/logistic-mandelbrot-hybrid-surface`: the parked surface experiment.
  Rejected on visual review 2026-07-20 (sawtooth silhouette, no sheet-to-cloud
  dissolve); stages 40-41 reopened it 2026-08-19 against those two defects and
  it stalled again. Superseded by the analytic edge-curve arc below, and retired
  2026-08-23 at operator decision. Its reusable parts already reached `dev`
  independently: both stage cards, `docs/plans/2026-08-19-edge-analysis-findings.md`,
  and `src/app/orbitSurface.ts` (ported at `94024ef`). The branch implementation
  is preserved at tag `archive/logistic-mandelbrot-hybrid-surface`; nothing else
  should be recovered from it without a fresh decision, since the approach was
  rejected twice.
- `feat/logistic-mandelbrot-surface-v2`: the analytic edge-curve arc, stages
  52-56 (`docs/plans/2026-08-22-analytic-edge-curves.md`). Merged to `dev`,
  deployed and mirrored 2026-08-23; branch and worktree deleted.
- `feat/logistic-mandelbrot-gpu-sampler`: stages 34-36, WebGL2 fragment-shader
  orbit sampling. Merged to `dev` at `636315c` on 2026-08-16; branch and worktree
  `../emergence-lab-gpu` deleted. Background survives in
  `docs/plans/2026-08-15-logistic-mandelbrot-gpu-sampler-next-steps.md`.

Retire a branch this way: land or discard the work, confirm anything worth
keeping is on `dev`, tag the tip as `archive/<name>` if the implementation has
diagnostic value, then remove the worktree and delete the branch on both
local and `origin`.

## Interface contract

The `SimKernel` interface in `docs/INTERFACE.md` is a reviewed boundary, not
owned by any one model. A change to its *shape* is a versioned decision: write
it up, bump the version, and commit the contract update before any dependent
code work begins.

## Commit discipline

Atomic commits, one logical change each. Author identity tracks the model
that wrote the change (for example `Claude Opus 5.5 <claude-opus-5-5@local>` or
`GPT-6.1 Sol <gpt-6-1-sol@local>`); committer stays the human user.
Verify gate `npm run verify` green before any commit lands on `main`. See
`.cursor/rules/git-strategy.mdc`.

## Secrets

Never put secrets, tokens, or API keys in code or committed files. Use
`.env.local` (already git-ignored).

## Publishing

This repo uses the private-work → public-mirror model with armed git guard
hooks. See `docs/PUBLISH-WORKFLOW.md` before pushing anywhere.

## Related

- `docs/INTERFACE.md`: kernel contract (reviewed boundary, v1.4.0)
- `MODELS.md`: model policy (no area ownership; autometta for multi-agent)
- `state/handoffs/README.md`: structured handoff envelope (private working
  tree only; `state/` is not published)
- `docs/PUBLISH-WORKFLOW.md`: publish-safety workflow and guard hooks
