# Stage card 191-smoke-serves-its-own-tree: the smoke suite starts its own server and never tests another tree

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Verifier:** GPT-6.2 Sol <gpt-6-2-sol@local>
- **Base branch:** dev
- **Run branch:** autometta/191-smoke-serves-its-own-tree
- **Worker effort:** high
- **Verifier effort:** high
- **Requires GUI:** true
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Path claims:** e2e/smoke.config.ts, playwright.config.ts, e2e/smoke.spec.ts, e2e/gray-scott-gpu.config.ts, package.json
- **Dispatch:** serial
- **Pairing rationale:** five small, exactly specified edits to test configuration (one new config, one ignore line, one URL derived from the config, one narrowed match, one script); the Opus 5.5 worker tier lands this first time. The verifier is the cross-family Codex coding tier: the acceptance is a frozen Playwright oracle that runs the smoke suite as a child process against a decoy server, plus the full smoke run and a diff read, all headless. Nothing here needs a look judged.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-27; findings folded in.
- **Decided (orchestrator, 2026-11-27, for the operator to revisit):** (1) The smoke suite gets its own config, `e2e/smoke.config.ts`, on 127.0.0.1:5291 with `--strictPort` and `reuseExistingServer: false`; 5291 is this stage's port under the 5200-plus-stage rule, so the smoke port and this card's checks are one port. (2) "Never reuse" is chosen over Vite's `/@fs/<realpath>/package.json` check because it is one setting and is provable. What it guarantees: when anything already listens on 5291, the smoke run exits non-zero before any test runs, so no test ever runs against another tree's code. It reaches that by one of two routes, both measured on Playwright 1.60.0. Playwright first probes the URL over HTTP (a GET of `/`, and of `/index.html` after a 404); a listener answering with any status from 200 to 403 counts as available, and with reuse off Playwright stops at once with "<url> is already used". A listener answering 404 on both or 500 counts as unavailable, so Playwright starts Vite, which cannot bind the port under `--strictPort`, prints "Port 5291 is already in use" and exits, and Playwright stops with "Process from config.webServer was not able to start". In both routes the other server receives only those probe requests. (3) The shared `playwright.config.ts` stops collecting `e2e/smoke.spec.ts` (`testIgnore`), so the old command `npx playwright test e2e/smoke.spec.ts` now fails with "No tests found" instead of reusing whatever listens on 5173; the sweeps and every other config are unchanged. (4) `e2e/gray-scott-gpu.config.ts` stops matching the smoke spec (it reused servers on 5181 and its comment told people to run smoke through it). (5) The command is `npm run test:smoke`.

## Surfacing concern

`e2e/smoke.spec.ts` hard-codes `REGISTRY_URL = "http://localhost:5173/src/app/registry.ts"` (line 6), which the in-page kernel tests (`fieldCoverage`: DLA, sandpile, Boids occupancy) import, and runs under the shared `playwright.config.ts`, whose `webServer` is `npm run dev -- --port 5173 --strictPort` with `reuseExistingServer: !process.env.CI`. Off CI that means: if anything already answers on 5173, Playwright reuses it. On this machine that is often the operator's dev server or another checkout's, so a run worktree's smoke can pass or fail on another tree's code. `e2e/gray-scott-gpu.config.ts` also matches the smoke spec, reuses a server on 5181, and still imports the registry from 5173. Cards have worked round this by hand (card 164's notes: "if another checkout's server is listening, stop and report rather than checking the wrong tree"), and this week's brief forbids any card from using the shared smoke suite as acceptance for that reason.

This card is queued early in the run because it protects how later cards are checked: once it lands, `npm run test:smoke` is a regression check a later card can name without risking another tree's server. It changes only test configuration; no application code.

Per-card configs already show the safe shape: `e2e/boids-gpu-168.config.ts` spreads the base, sets its own `baseURL`, and starts `npm run dev -- --host 127.0.0.1 --port 5193 --strictPort` with `reuseExistingServer: false`. `e2e/sweep.spec.ts` shares the base config and its own 5173 literals; it is left exactly as it is.

## Objective

`npm run test:smoke` runs the smoke suite against a Vite server it starts itself from the checkout it is run in, on 127.0.0.1:5291 with `--strictPort`, and takes every URL from its config. If anything already listens on 5291 the run exits non-zero before any test runs (decision 2 gives the two routes), so a smoke result always comes from the tree the command was run in. The shared config no longer runs the smoke suite at all. The sweeps run exactly as before.

## Inputs (read these in your own context)

- `playwright.config.ts`, `e2e/smoke.spec.ts` (the `REGISTRY_URL` constant and `fieldCoverage`), `e2e/gray-scott-gpu.config.ts`, `e2e/boids-gpu-168.config.ts` (the shape to copy), `package.json` scripts
- `e2e/sweep.spec.ts`, only to confirm it is untouched by the base-config change
- `e2e/smoke-server-191.contract.spec.ts` and `e2e/smoke-server-191.config.ts` (the frozen oracle; read, do not edit)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

All files listed here must be created or modified. Paths are relative to repo root.

1. `e2e/smoke.config.ts` (new): spreads the base config; `testDir: "."`; `testMatch` matching `smoke.spec.ts` only (not `sweep.spec.ts`, not any contract spec); `testIgnore: []` (overriding the base's new ignore); `use: { ...base.use, baseURL: "http://127.0.0.1:5291" }`; `webServer: { command: "npm run dev -- --host 127.0.0.1 --port 5291 --strictPort", url: "http://127.0.0.1:5291", reuseExistingServer: false, timeout: 120_000 }`. Viewport and context stay the base's, so the smoke tests run as they do today. A one-line comment says why reuse is off.
2. `playwright.config.ts`: add `testIgnore` matching `smoke.spec.ts` (for example `/(^|\/)smoke\.spec\.ts$/`), with a one-line comment pointing at `npm run test:smoke`. Nothing else in the file changes: `testDir`, `use.baseURL`, `webServer` (command, url, `reuseExistingServer: !process.env.CI`, timeout), timeout and workers are byte-for-byte as today.
3. `e2e/smoke.spec.ts`: replace the `REGISTRY_URL` literal with a URL built from the running project's `baseURL` (for example `new URL("/src/app/registry.ts", test.info().project.use.baseURL).href`, evaluated inside the test, not at module load). After the change the file contains no `http://`, `localhost`, `127.0.0.1`, `5173` or `5174`. No test, title, slug list or threshold changes.
4. `e2e/gray-scott-gpu.config.ts`: `testMatch` becomes `/gray-scott-gpu\.spec\.ts/`, and its header comment no longer tells readers to run smoke tests through it (say smoke runs through `npm run test:smoke`). Its port, reuse setting and everything else stay as they are.
5. `package.json`: add the script `"test:smoke": "playwright test -c e2e/smoke.config.ts"`. No other script or dependency changes.

## Constraints

- Never reuse, stop or bind a server you did not start, and never use 5173 or 5174 for any check in this card (the oracle and the smoke run use 5291 only).
- `e2e/sweep.spec.ts` and how sweeps run are unchanged: still the shared config, still its 5173 server and literals. No other `e2e/*.config.ts` changes except deliverable 4.
- No application code changes: nothing under `src/`, `public/`, `scripts/` or `docs/INTERFACE.md`.
- No smoke test is added, removed, renamed, loosened or skipped.
- British English, no em dashes or en dashes, repo-relative paths only, in comments and the envelope alike.
- Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with 0 failures. Planning base `4a270fcf4`, 2026-11-27: exit 0, 526 tests, 443 pass, 0 fail, 83 skipped. This card adds no unit test; oracles of other cards queued ahead of it add skipped tests, so judge the exit and the failure count, not the totals.
2. Worker and verifier: `SMOKE_191=1 npx playwright test -c e2e/smoke-server-191.config.ts` passes all 5 tests with no skips. The oracle's config starts no server; its tests run Playwright as a child process. Planning base `4a270fcf4`, 2026-11-27, re-run after the cold read: 5 of 5 fail, the intended red: the config test at `Cannot find module e2e/smoke.config.ts`; the collection test at "the shared config no longer collects the smoke suite" (it still lists 43 smoke tests, exit 0); the two decoy tests and the normal-run test at "e2e/smoke.config.ts exists". Without the flag all 5 skip. The oracle checks: the smoke config's server entry (127.0.0.1:5291, `--strictPort`, no reuse) and `baseURL`; no port or host literal left in `e2e/smoke.spec.ts`; the `test:smoke` script; the shared config's sweep server lines unchanged; `--list` under the shared config finds no smoke test, under the smoke config at least 43 and nothing else, under `e2e/gray-scott-gpu.config.ts` its own spec and no smoke test, and the sweep spec still lists at least 75; with a decoy HTTP server started from a fresh temporary directory on 127.0.0.1:5291 answering 200, a smoke run exits non-zero with Playwright's "http://127.0.0.1:5291 is already used", and with one answering 500, non-zero with Vite's "Port 5291 is already in use"; in both, nothing passes, the decoy was probed at least once (so it really was on the smoke port) and it received no request other than `/` or `/index.html`; with the port free, the Gray-Scott live route and the sandpile registry test (which imports the registry through the config's origin) pass, 2 of 2, and the port is free again afterwards.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/191-smoke-serves-its-own-tree.md` exits 0: it checks this card's named oracle and its digest whatever else has changed. Planning base, 2026-11-27: exit 0.
4. Worker and verifier: `npm run test:smoke` passes every smoke test with none failed or skipped. Planning base `4a270fcf4` plus a throwaway reference of this card, 2026-11-27, machine heavily loaded: 43 passed in 1.8 minutes. A registering card that lands first may add slugs, so the count may be higher; judge "all passed". The two colour-mapping smoke tests skip themselves with "WebGL2 is unavailable" when the browser has no WebGL2; that is a broken environment for this card, not a pass: report it and do not count the criterion as met. Check `lsof -nP -iTCP:5291 -sTCP:LISTEN` before and after: nothing before, nothing left after.
5. Verifier, by reading the diff: `playwright.config.ts` differs from the base only by the `testIgnore` line and its comment, and `e2e/smoke.spec.ts` only by the registry URL. One sentence of evidence each.
6. Verifier scope: apart from the `state` path the dispatch creates, only the claimed files change (the five paths in Path claims). No frozen block changes. No check in this card asks the verifier to edit a tracked file or run a git command that writes: the oracle writes its decoy into a fresh directory under the system temporary directory and removes it, and its child runs and `npm run test:smoke` write only git-ignored output (`test-results/`, `e2e/artifacts/`).

## Contract test

- **Test file:** e2e/smoke-server-191.contract.spec.ts
- **Oracle command:** `SMOKE_191=1 npx playwright test -c e2e/smoke-server-191.config.ts` (all 5 skip without the flag)
- **Assertions digest:** sha256:e3938aa7c1e78e7a806b030e993f43f2fa4f1d9c1935557215bed3ed05081d88
- **Oracle proof:** on `4a270fcf4` with the flag, 5 of 5 fail for the reasons in criterion 2. Positive side: a throwaway reference in a scratch worktree outside the repo (deliverables 1 to 5: a 16-line config and five changed lines elsewhere) passed 5 of 5 in 31.2 s under a load average near 50, and its `npm run test:smoke` passed 43 of 43 in 1.8 minutes. By hand against the same reference, a listener answering 500 drew four probes of `/` and then "Port 5291 is already in use" from Vite before any test. Two Playwright behaviours the oracle relies on were measured on 1.60.0 that day: `--list` loads tests without starting any `webServer`, and exits 1 with "No tests found" when nothing matches; and with `reuseExistingServer: false`, a URL that answers 200 to 403 makes the run fail before any test with "<url> is already used", while one that answers 500 lets Vite start and fail to bind. The child runs drop the parent's `TEST_`, `PW_`, `PLAYWRIGHT_`, `NODE_OPTIONS` and `CI` variables so the nested run behaves like one started from a shell. The decoy sits on the smoke port, not on 5173, because 5173 belongs to the operator and no agent may bind it; the static checks prove the suite no longer names 5173 at all. The oracle does not look inside the child's server to see which directory it was started from; that follows from the configuration it checks: with reuse off and `--strictPort`, the only server a smoke run can test is the one Playwright launched with `npm run dev` from the config's directory, and the decoy tests prove a foreign listener stops the run instead. The reference was not committed.

## Out of scope

`e2e/sweep.spec.ts` and its 5173 literals, `e2e/harness/packedCells.ts` and `e2e/inside-out-cycling.spec.ts` (their own baseline URLs), every other per-card config, a Vite `cacheDir` for worktrees with linked `node_modules`, CI configuration, the README and `CLAUDE.md` (card 189 owns those), `docs/INTERFACE.md`, any sim's kernel, defaults, presets or thumbnails, the publish scripts (`publish:site`, `deploy`) and anything in promo-flow. Nothing in this card publishes, deploys or pushes.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** about 10M tokens an attempt (Opus worker median 7.3M, Sol verifier median 2.6M, from this repo's cost log), five attempts at most.

## Dispatch envelope

Write `state/envelopes/191-smoke-serves-its-own-tree.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes` and `worker_identity`. Return the exact commands and exits, the oracle's per-test results, the smoke count and duration from criterion 4, and the `lsof` readings for 5291 before and after. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Workers make no commits.

## Family-specific notes

Both roles need a browser (the smoke suite drives Chromium), and this card declares Requires GUI. Run browser checks headless by default (WebGL2 works headless on this machine through ANGLE Metal). Go headed only if a criterion cannot be met headless, and batch such checks into one launch. Start your own Vite server on the port this card names with `--strictPort`; never reuse or stop a server you did not start, and never use 5173 or 5174.

The operator's look server on port 5174 serves the primary checkout; leave it alone. Every check in this card uses 5291; run `lsof -nP -iTCP:5291 -sTCP:LISTEN` first and stop only a server you started. The oracle refuses to start a decoy or a smoke run if 5291 is already taken, and says so. Headless Chromium needs `--use-angle=metal --enable-gpu` for WebGL2 on this machine; the base Playwright config already passes them and the smoke config inherits them. Do not edit a source file while a Playwright run is using the dev server: Vite reloads the page under the test. The machine may be heavily loaded. No assertion in the oracle or the smoke suite compares a duration with a limit, but both carry deadlines that a badly stalled machine could reach: the oracle gives each child run 120 to 360 s and each test 420 s, and each live-route smoke test checks that the iteration counter has advanced after a fixed 1.5 s wait (`e2e/smoke.spec.ts`, near line 82), which a stalled browser could miss. If a deadline is hit, report it as an environment failure with the load average, not as a code failure.

Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/191-smoke-serves-its-own-tree/`); that is expected, is not a change to the tree, and both seats may do it.

## Readiness review

Baselines on `4a270fcf4` on 2026-11-27: `npm run verify` exit 0 (526, 443, 0, 83); the oracle 4 of 4 red as stated and 4 skipped without its flag; `npx playwright test --list e2e/smoke.spec.ts` 43 tests and `--list e2e/sweep.spec.ts` 75 tests under the shared config. Claims closure: `REGISTRY_URL` has one use in `e2e/smoke.spec.ts` (`fieldCoverage`); the only other config whose `testMatch` reaches the smoke spec is `e2e/gray-scott-gpu.config.ts`; every per-card config spreads the base but sets its own `testMatch`, so the inherited `testIgnore` changes nothing for them. A registering card that edits `ALL_SLUGS` touches a different part of `e2e/smoke.spec.ts`.
