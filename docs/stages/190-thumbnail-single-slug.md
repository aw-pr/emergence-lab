# Stage card 190-thumbnail-single-slug: `generate-thumbnails.mjs --only <slug>` writes that sim's PNGs and touches no other

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.2 Sol <gpt-6-2-sol@local>
- **Base branch:** dev
- **Run branch:** autometta/190-thumbnail-single-slug
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Path claims:** scripts/generate-thumbnails.mjs
- **Dispatch:** serial
- **Pairing rationale:** a small change to one Node script that drives Vite and Playwright, where the traps are process and port handling rather than volume, so the Opus tier works it. The Codex coding tier verifies across families from a frozen script-level oracle and short commands; it needs a browser because the generator launches headless Chromium, hence Requires GUI.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-27; findings folded in.

## Surfacing concern

`scripts/generate-thumbnails.mjs` (read on planning base `4a270fcf4`, 2026-11-27) starts by deleting the whole of `public/thumbnails` (line 56, `rm(OUT_DIR, { recursive: true, force: true })`), then starts a Vite dev server on the fixed port 5177 (line 21) and repaints every gallery card: one PNG per `REGISTRY` entry, or one per variant, named `<slug>.png` or `<slug>__<variant>.png` (lines 71 to 88), through `paintKernelThumbnail` in `src/app/thumbnail.ts`. So adding one sim's thumbnail rewrites all 26, and any that have drifted since they were committed change with it. The HANDOFF and this week's brief record the hazard: frozen tests pin some of those images (for example `src/app/cyclicCaPresets.contract.test.cjs` pins `cyclic-ca.png` by hash), and every registering card has to restore the others by hand with `git checkout -- public/thumbnails`.

Measured today on this machine:

- A full run does not finish in a working window. The generator's `chromium.launch()` gets software WebGL (SwiftShader, `--use-angle=swiftshader-webgl`), and at a load average of 50 to 75 it wrote `gray-scott.png` (the first card) and no second file in more than 13 minutes, when it was stopped. The second card is the sandpile, which `STEPS_BY_SLUG` steps 2000 times; whether the run was slow or stuck there was not established. That is a second reason to be able to paint one sim.
- One sim is cheap and deterministic. A throwaway `--only` (in scratch, not committed) painted `game-of-life`, the three `clifford-dejong` variants and `mandelbrot` in under 20 seconds; two runs gave byte-identical files. Against the committed files: `mandelbrot.png`, `gray-scott.png` and the three Clifford & De Jong variants regenerate byte-identical, `game-of-life.png` does not (the committed one predates a later change). So no check here asserts that a regenerated file equals the committed one.
- Port 5177 is shared. Every registering card's worker runs the generator on 5177 in its own worktree, and `waitForServer` accepts whatever answers on the port: if its own server fails to bind (`--strictPort`), the generator paints from another tree's server without noticing. The oracle therefore runs on its own port, 5290, and the generator gains a `--port` option and a refusal when the port is already taken.

## Objective

`node scripts/generate-thumbnails.mjs --only <slug>[,<slug>...] [--port <n>]` writes exactly the PNGs of the named sims and leaves every other file in `public/thumbnails` untouched, byte for byte and unrewritten; it refuses an unknown, shelved or empty slug list and a port already in use before touching anything. With no arguments it behaves exactly as today.

## Inputs (read these in your own context)

- `scripts/generate-thumbnails.mjs`
- `src/app/thumbnail.ts` (`paintKernelThumbnail`; read only, not changed)
- `src/app/registry.ts` (`REGISTRY`, `SHELVED_SLUGS`, the variants)
- `scripts/generate-thumbnails.contract.test.cjs` (the frozen oracle)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

1. `scripts/generate-thumbnails.mjs`:
   - `--only <list>`: a comma-separated list of `REGISTRY` slugs. For each, write the files that the full run writes for that slug and only those: `<slug>.png`, or every `<slug>__<variant>.png` for a slug with variants (`--only clifford-dejong` writes three files). Do not delete the directory or any other file, and do not rewrite any other file even with identical bytes. Accepting `--only=<list>` as well is allowed.
   - Argument errors are refused at once, before the server or the browser starts, each with a non-zero exit code (not a signal) and nothing written or deleted: an empty list (`--only ""`), a bare `--only` with no value after it (last argument, or followed by another `--` option), an empty field in the list (`game-of-life,,clifford-dejong`, or a leading or trailing comma), each with a message containing `--only`; a slug named twice (`game-of-life,game-of-life`), with a message naming that slug; a `--port` value that is not a whole number from 1 to 65535 (`abc`, `70000`), with a message containing `--port`. These are decided by the orchestrator, 2026-11-27, for the operator to revisit: refusing is the conservative reading of each.
   - Validation before anything is written or deleted: a slug that is not in `REGISTRY`, including a shelved one such as `swarmalators`, exits non-zero with a message naming that slug, and nothing is written even for the valid slugs beside it. The check may run in the page after the registry loads, or in Node before the browser starts; either way nothing in `public/thumbnails` changes.
   - `--port <n>`: the dev server's port, default 5177 as today. Before starting its server the generator checks the port by connecting to `localhost:<n>`; if anything answers it exits non-zero, before writing or deleting anything, with a message containing the port number. (Vite's `--strictPort` alone is not enough: Vite may bind the IPv6 loopback while another process holds the IPv4 one, and `waitForServer` would then talk to whichever answers.)
   - On every exit, success or failure, the generator stops the Vite server it started, so nothing is left listening on the port.
   - The usage comment at the top shows the new options.
   - With no `--only`, everything else is as today: the directory is deleted and every card is repainted, with the same step counts (`STEPS_BY_SLUG`), size (640 by 400), seed path and file names. The new port probe, the `--port` validation and the server shutdown apply to that path too, so a full run on a busy port now refuses instead of painting from another tree's server; that is the only intended change to it.
2. The dispatch envelope `state/envelopes/190-thumbnail-single-slug.json`.

## Constraints

- Change only `scripts/generate-thumbnails.mjs`. `src/app/thumbnail.ts`, `STEPS_BY_SLUG` values, the registry and every file in `public/thumbnails` stay as they are; the run worktree ends with no change under `public/thumbnails`.
- Never run the generator without `--only` in the run worktree: a full run is not needed by any criterion, takes far longer than a shell command may run on this machine, and deletes the committed images. If you do run anything that changes `public/thumbnails`, restore it with `git checkout -- public/thumbnails`.
- Use port 5290 for every run this card makes. Never use 5173, 5174 or 5177.
- No new dependency. No absolute home-directory paths in committed files.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with 0 failed tests. Planning base `4a270fcf4`, 2026-11-27: exit 0, 526 tests, 443 pass, 0 fail, 83 skipped (a baseline note, not a criterion: other cards add tests). This card's oracle lives under `scripts/`, which the unit runner does not walk, so it adds nothing to those counts. Skips are not passes.
2. Worker and verifier: `THUMBS_190=1 node --test scripts/generate-thumbnails.contract.test.cjs` passes all 4 tests with 0 skipped (port 5290 must be free first: `lsof -nP -iTCP:5290 -sTCP:LISTEN`). Planning base: 4 fail within seconds, each at "touched a file it must leave alone: abelian-sandpile.png: deleted", because today's generator ignores both options and deletes the directory at once; the oracle stops it and puts the files back. Without the flag all 4 skip. The oracle holds: `--only game-of-life,clifford-dejong --port 5290` exits 0, writes `game-of-life.png` and the three `clifford-dejong__*.png` (removed first, so they must be written) as 640 by 400 PNGs, creates no other file, leaves every other file with the same bytes and modification time, and leaves nothing listening on 5290; `--only game-of-life,not-a-sim` and `--only swarmalators` each exit non-zero naming `not-a-sim` and `swarmalators`, with the directory untouched and no server left; each argument error in Deliverable 1 (`--only ""`, a bare `--only`, an empty field, a duplicate, `--port abc`, `--port 70000`) exits non-zero within 15 s naming `--only`, the slug or `--port`, directory untouched, no server left; with 5290 held by another listener, `--only game-of-life --port 5290` exits non-zero naming 5290, directory untouched. The painting run is stopped at 180 s, each registry refusal at 60 s and each argument refusal at 15 s, so the whole file stays under eight minutes even when every run hits its limit; the reference took 115 s for the whole file on a loaded machine. Every exit code must be a number other than 0; a run killed by a signal does not count as a refusal. "Leaves nothing listening" is judged after the generator exits, allowing it 5 s to stop its server, before the oracle cleans up its process group.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/190-thumbnail-single-slug.md` exits 0: it checks this card's named oracle and its digest whatever else has changed. Planning base, 2026-11-27: exit 0.
4. Verifier, thumbnails left as committed: after criterion 2, `git status --porcelain --untracked-files=all public/thumbnails` prints nothing, and `lsof -nP -iTCP:5290 -sTCP:LISTEN` shows nothing. The oracle restores what it moved by writing back the bytes and times it read itself, never through git; no deliverable lives in that path, so the worker's other changes do not show in it. The verifier runs no git command that writes and edits no tracked file by hand.
5. Verifier, no-argument path and usage comment by reading: in `git diff HEAD -- scripts/generate-thumbnails.mjs`, a run without `--only` still deletes `public/thumbnails`, still repaints every card from `REGISTRY` with the same `STEPS_BY_SLUG`, size and file names, and still uses port 5177 when `--port` is absent; the usage comment at the top shows `--only` and `--port`. Not executed: a full run is far longer than a command may take on this machine (Surfacing concern). One sentence of evidence with line numbers.
6. Verifier, scope: the tree is uncommitted (workers make no commits). `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list only `scripts/generate-thumbnails.mjs` as modified, plus the `state` path the dispatch creates in every run worktree (an untracked `state` and the deletions under it); do not compare with `dev`, which may have moved. No frozen block changed.

## Contract test

- **Test file:** scripts/generate-thumbnails.contract.test.cjs
- **Oracle command:** `THUMBS_190=1 node --test scripts/generate-thumbnails.contract.test.cjs` (all 4 skip without the flag)
- **Assertions digest:** sha256:6d68af35e8065f59f858c1824d934328c8212419d6a5e207273d4038e7b21c1a
- **Oracle proof:** on `4a270fcf4` with the flag, 3 of 3 fail within seconds at "touched a file it must leave alone: abelian-sandpile.png: deleted" (today's generator ignores `--only` and `--port`, uses 5177 and deletes the directory first); afterwards `git status --porcelain public/thumbnails` was empty. Positive side, bounded: a throwaway `--only`/`--port` in a scratch copy of the base tree (about 30 lines: argument parsing, a connect probe on the port, validation against the page's card list before any write, the delete moved under the no-`--only` branch) passed 3 of 3 (22 s on a first run, 95 s on a second at higher load), the tree clean afterwards; with its `server.kill` replaced by `server.unref()` the painting test failed at "left a server on 5290 after it exited". A first throwaway that probed the port by listening on it instead of connecting reported 5290 free while the oracle's IPv4 listener held it; that is why Deliverable 1 prescribes a connect probe. Re-frozen after the cold read (argument errors, integer exit codes, no server left after a refusal): on `4a270fcf4` 4 of 4 fail within seconds at the same message, tree clean afterwards; the reference, extended with the argument checks, passed 4 of 4 in 115 s (painting 58 s, registry refusals 48 s, argument refusals 4 s, busy port 5 s).

## Out of scope

- Any change to `src/app/thumbnail.ts`, to `STEPS_BY_SLUG` values, or to how a thumbnail is painted; regenerating or recommitting any thumbnail; making the full run faster or launching Chromium with GPU flags.
- Other sims' kernels, defaults, presets and thumbnails; the frozen thumbnail pins in other contract tests; `docs/INTERFACE.md`.
- Changing the registering cards' instructions to use `--only` (they are already carded; the orchestrator may amend them after this lands).
- Publishing: no `publish:site`, no deploy, no push to a public remote, no change in promo-flow.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** from this repo's cost log, Opus worker median 7.3M cache-inclusive tokens (largest 14.1M) and Sol verifier median 2.6M; a one-file script change. About 10M tokens an attempt, five attempts at most.

## Dispatch envelope

Write `state/envelopes/190-thumbnail-single-slug.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes`, `worker_identity`. Return the exact commands and exits, the oracle's per-test durations, the output of criterion 5's run, and how the port check and the slug validation work. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Make no commits. Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Family-specific notes

Both roles need a browser, and this card declares Requires GUI. The generator launches its own headless Chromium through Playwright and its own Vite dev server; run it headless as it already does. Playwright's Chromium is installed on this machine (the generator and the oracle ran with it on 2026-11-27); Requires GUI also covers the loopback sockets the oracle and the generator open. Run browser checks headless by default (WebGL2 works headless on this machine through ANGLE Metal). Go headed only if a criterion cannot be met headless, and batch such checks into one launch. Start your own Vite server on the port this card names with `--strictPort`; never reuse or stop a server you did not start, and never use 5173 or 5174. Here that means: the generator starts the server itself, always with `--port 5290`; check `lsof -nP -iTCP:5290 -sTCP:LISTEN` before each run and stop only a server you started. The operator's look server on port 5174 serves the primary checkout; leave it alone, and leave 5177 to the registering cards. Do not edit a source file while the generator is running: Vite reloads the page under it.

Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/190-thumbnail-single-slug/`); that is expected, is not a change to the tree, and both seats may do it.

## Readiness review

Baselines on `4a270fcf4`, 2026-11-27: `npm run verify` exit 0 (526 tests, 443 pass, 0 fail, 83 skipped); the oracle red as stated and all-skip without its flag; the contract gate exit 2 on the clean tree. Port 5290 was free and is this card's (5200 plus 90). Determinism and timing measured as in the Surfacing concern. The oracle snapshots the directory at test time (it pins no hash, so a thumbnail another card adds or repaints first does not break it), restores every file's bytes and modification time in a `finally`, and stops a generator at the first sign of a touched file, so a wrong tree fails fast instead of running for minutes. Claims closure: the generator has no importer; the gallery reads only the PNG files, which this card does not change.
