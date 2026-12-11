# Stage card 184-em-dash-sweep: No em dash left in the essays, the catalogue or the About text, wording otherwise untouched

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Verifier:** Claude Opus 5.5 <claude-opus-5-5@local>
- **Base branch:** dev
- **Run branch:** autometta/184-em-dash-sweep
- **Worker effort:** medium
- **Verifier effort:** medium
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 5
- **Path claims:** essays, src/app/registry.ts, src/app/about.ts
- **Dispatch:** serial
- **Pairing rationale:** Sol handles the punctuation sweep. Opus checks the word-preserving diff after the exhibit essays land. Attempt 5 is a repair that restores a preserved sweep and changes one mark, so both seats run at medium; Opus already passed criteria 1 to 4 and every other line under criterion 5.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-27; findings folded in. Claude Opus 5.5 reviewed the revised seats and evidence on 30 November 2026.

## Surfacing concern

The house style bans em dashes (U+2014). The HANDOFF (section "Recent activity (2026-11-22 docs-review)") records about 84 left in the essays. Counted on planning base `4a270fcf4`, 2026-11-27: 104 in all.

- 84 in 18 of the 20 files in `essays/`. `essays/ising-model.md` and `essays/kuramoto-oscillators.md` have none. Per file: abelian-sandpile 4, belousov-zhabotinsky 5, boids 5, brians-brain 6, burning-ship 5, clifford-dejong 8, cyclic-ca 2, diffusion-limited-aggregation 2, elementary-cellular-automata 5, game-of-life 4, gray-scott 3, julia-set 3, lenia 7, logistic-mandelbrot 3, lorenz-attractor 6, mandelbrot 2, particle-life 7, physarum 7.
- 14 in string literals in `src/app/registry.ts`, all in `description` fields (lines 167, 179, 191, 203, 215 (two), 222, 230, 269, 346, 358, 370, 406). They reach the public site: `scripts/emit-registry-manifest.mjs` serialises `REGISTRY` (slug, name, family, subtitle, description and each variant's) into promo-flow's `registry.json` at publish time. One of them, line 203, belongs to the shelved `swarmalators` entry; it is swept too.
- 6 in `src/app/about.ts`, in the `ABOUT` entries `clifford-dejong` (line 135), `clifford-dejong/clifford` (141, two), `clifford-dejong/dejong` (145) and `clifford-dejong/svensson` (153, two). `simView.ts` shows them in the sim header.

En dashes (U+2013) are a different thing and stay. The catalogue's `family` and `name` strings contain them (the family Reaction Diffusion, shared by Gray-Scott and Belousov-Zhabotinsky, and the names Belousov Zhabotinsky and Markus Lyapunov Fractal are each written with U+2013 between the two names), and those strings are keys: `src/app/gallery.ts` groups cards by family, and promo-flow's manifest carries them. Other en dashes sit in prose (`registry.ts:155`, `about.ts:133`, four in `essays/belousov-zhabotinsky.md`, one each in `brians-brain.md` and `gray-scott.md`).

Consumers checked: nothing in `src/` reads the essays; no test reads the About text or a catalogue description (`git grep` for the phrases finds only the two source files); `docs/audits/2026-09-12-param-groups-before.json`, which `src/app/paramGroups.test.cjs` deep-equals, holds no descriptions and no em dash, so it does not change.

## Objective

Every em dash in `essays/*.md`, `src/app/registry.ts` and `src/app/about.ts` is replaced by punctuation that reads correctly, and nothing else in those files changes: not a word, not a letter's case, not an en dash, not a line break, not code.

## Inputs (read these in your own context)

- `essays/*.md` (the 18 files listed above)
- `src/app/registry.ts` (the `CATALOGUE` array)
- `src/app/about.ts` (the `ABOUT` table)
- `src/app/emDashSweep.contract.test.cjs` (the frozen oracle; read it to see exactly what is measured)

Do not read anything else unless you need to; keep your context lean.

## Deliverables

1. The 18 essays listed in the Surfacing concern, each with every em dash replaced under the rule in Constraints.
2. `src/app/registry.ts`: the 14 em dashes in description strings replaced under the same rule.
3. `src/app/about.ts`: the 6 em dashes replaced under the same rule.
4. The dispatch envelope `state/envelopes/184-em-dash-sweep.json`.

## Constraints

- **The replacement rule (decided by the orchestrator, 2026-11-27, for the operator to revisit).** Each em dash becomes exactly one of these five marks: comma `,`, colon `:`, semicolon `;`, opening bracket `(` or closing bracket `)`. A pair of dashes around an aside becomes a pair of commas or a pair of brackets ("almost, but not exactly, the same point"; "Three fields (A, B, and C) diffuse"); a single dash before an explanation or a list becomes a colon or a comma. Recasting a clause means changing punctuation only: no word may be added, dropped, reordered or re-cased, so no full stop that would capitalise the next word, and no "which" or "that" added. Adjust the spaces around the new mark to normal typography (no space before a comma, colon, semicolon or closing bracket; one after; one before an opening bracket and none after it). Where the em dash ends a source line, the new mark ends that line and the line break serves as the space after it; do not move words between lines. Never use a hyphen, an en dash, a spaced hyphen or any other character in place of an em dash.
- Change no line that does not contain an em dash today, and keep every changed line as one line: no joining, splitting or re-wrapping.
- Do not change any en dash (U+2013) anywhere, and no catalogue `slug`, `name`, `family`, variant id or variant name.
- Do not edit `essays/ising-model.md`, `essays/kuramoto-oscillators.md`, or any other file. Em dashes elsewhere in the repo (code comments, tests, docs, `HANDOFF.md`) are out of scope.
- Scope is exactly the units named in the Surfacing concern: the 18 essays, the 10 catalogue entries and the 4 About entries that held an em dash on the planning base. If an essay, catalogue entry or About entry added by another card since then holds an em dash, leave it alone and report it in the envelope (file, line); the oracle does not judge it and criterion 4 does not allow the edit.
- No absolute home-directory paths in any file. British English.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with 0 failed tests. Planning base `4a270fcf4`, 2026-11-27: exit 0, 526 tests, 443 pass, 0 fail, 83 skipped; this card's oracle adds six tests, all skipped without its flag (measured with the oracle added: 538 tests, 443 pass, 0 fail, 95 skipped, with the oracles of cards 184 and 189 both present; these totals are a baseline note, not a criterion, since other cards add tests). Skips are not passes.
2. Worker and verifier: `npm run build:test && EM_DASH_184=1 node --test src/app/emDashSweep.contract.test.cjs` passes all 6 tests with 0 skipped. Planning base: 2 pass, 4 fail ("no em dash is left" lists all 18 swept essays; the three unit tests report em dashes remaining and each unit one mark short per dash), the intended red. Without the flag all 6 skip. The oracle holds: no U+2014 in any of the 18 swept essays; for each of the 18 essays, 10 catalogue entries (physarum, boids, particle-life, swarmalators, lorenz-attractor, clifford-dejong, mandelbrot, julia-set, burning-ship, cyclic-ca; subtitle, description and each variant's subtitle and description) and 4 About entries that held an em dash on the base, the same sequence of words (runs of letters and digits, case kept) and the same skeleton (the text with spaces, tabs, em dashes and the five marks removed, line breaks kept) as pinned hashes, the same number of en dashes, and exactly one more of the five marks per em dash it held; all 22 catalogue entries' slug, name, family, variant ids and variant names unchanged; and, against `HEAD`, no changed file under `essays`, `src/app/registry.ts` or `src/app/about.ts` other than the 18 essays and the two source files, and a `git diff -U0` over them in which every removed line held an em dash, no added line holds one, and every hunk removes as many lines as it adds.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/184-em-dash-sweep.md` exits 0: it checks this card's named oracle and its digest whatever else has changed. Planning base, 2026-11-27: exit 0.
4. Verifier, scope: the tree is uncommitted (workers make no commits). `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list only modified files among the 18 essays, `src/app/registry.ts` and `src/app/about.ts`, plus the `state` path the dispatch creates in every run worktree (an untracked `state` and the deletions under it); no untracked file under `essays/`; `git diff --stat HEAD` reports equal insertions and deletions (planning base reference sweep: 20 files, 93 insertions, 93 deletions). Do not compare with `dev`, which may have moved. No frozen block changed.
5. Verifier, reading: read every changed line of `git diff -U0 HEAD -- essays src/app/registry.ts src/app/about.ts`. FAIL only on an objective fault: a bracket opened and not closed in the same sentence (or closed without being opened), or a mark that changes what the sentence says (for example a comma that makes an aside read as a list item, or a colon that turns a clause into a definition it was not). Name each such line. A preference for a different mark where both read correctly is not a FAIL; record it in `additional_findings`.

**Finish line (operator's fleet instruction, 30 November 2026).** Criterion 5 is every changed line of the one diff it names, judged for the two objective faults it defines and nothing else. These cases are the whole of criterion 5; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** src/app/emDashSweep.contract.test.cjs
- **Oracle command:** `npm run build:test && EM_DASH_184=1 node --test src/app/emDashSweep.contract.test.cjs` (all 6 skip without the flag)
- **Assertions digest:** sha256:ee3056f77fe5c717786e607751ec4fe270882417ceefa1535edf4a103f4294a9
- **Oracle proof:** on `4a270fcf4` with the flag, 4 of 6 fail: "no em dash is left in the 18 swept essays" first (each with its count), then each unit test reports the em dashes remaining and the mark count short by one per dash; the identity test and the diff-shape test pass (the diff is empty). Positive side, bounded: a throwaway sweep in scratch on a copy of the base tree replaced each em dash with a comma by regular expression (104 replacements, 20 files, 93 insertions and 93 deletions) and all 6 passed; it proves the oracle is satisfiable, not that commas read well. Negative probes on that swept copy each went red: a reworded phrase (words test), a dash turned into a hyphen (skeleton test), the Gray-Scott family's en dash turned into a hyphen (identity and diff tests), a line split in two (skeleton and diff tests), a sentence added to `ising-model.md` (diff test). Swapping a new comma for a colon stayed green, as intended. Re-frozen after the cold read (scope is the pinned units only): re-run red on base as above; the swept copy green again 6 of 6, also with a new essay holding an em dash committed into its base (left alone, as the card says); sweeping that new essay, or editing `ising-model.md`, went red at the diff test.

## Out of scope

- Em dashes anywhere else: code comments, tests, `docs/`, `HANDOFF.md`, `README.md`, the stage cards.
- En dashes (U+2013) anywhere, including the family names and prose such as the 1980s to 90s span at `about.ts:133`.
- Any wording, factual or style change to the essays or descriptions beyond the dash; essay frontmatter; the two essays without an em dash.
- Other sims' kernels, defaults, presets and thumbnails; `docs/INTERFACE.md`; `docs/audits/2026-09-12-param-groups-before.json`.
- Publishing: no `publish:site`, no deploy, no push to a public remote, no change in promo-flow. The new descriptions reach promo-flow's `registry.json` only at the next publish, which is the operator's.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** 6.8M per attempt. One attempt is estimated at 4.8M worker and 2.0M verifier tokens including cached reads, using the 30 November run estimate.
- **Fix rounds:** 1

## Dispatch envelope

Write `state/envelopes/184-em-dash-sweep.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes`, `worker_identity`. Return the exact commands and exits, the number of em dashes replaced per file, and every replacement where you were unsure which mark reads best (file, line, before and after). State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Make no commits. Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Family-specific notes

None. No browser is needed by either role. The oracle compiles `src/app/registry.ts` and `src/app/about.ts` in memory with the repo's TypeScript and reads `CATALOGUE` and `ABOUT`, so run `npm run build:test` first as the oracle command does. Edit the files with a tool that writes UTF-8 without changing line endings; the five marks are plain ASCII.

Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/184-em-dash-sweep/`); that is expected, is not a change to the tree, and both seats may do it.

## Readiness review

Baselines on `4a270fcf4`, 2026-11-27: `npm run verify` exit 0 (526 tests, 443 pass, 0 fail, 83 skipped, before the oracle was added); the oracle red as stated and all-skip without its flag; the contract gate exit 2 on the clean tree. Counts made by script per file and per catalogue and About entry; they match the HANDOFF's 84 for the essays and the coordinator's 14 and 6. Why the oracle keys the two source files per entry rather than per file: every registering card this week (174, 177, 179, 180, 181) adds an entry to `registry.ts` and to `about.ts`, so a whole-file hash or en dash count there would go red for reasons outside this card whenever one of them lands first; the identity table asserts each of today's 22 entries is still present and unchanged, not that the catalogue is exactly those 22. Entries and essays that hold no em dash are not hashed for the same reason (card 170 or an exhibit card may legitimately touch one); the diff-shape test, which compares against the run's own base, and criterion 4 cover them instead. Claims closure: the gallery, `docTitle.ts`, `simView.ts`, the param-groups snapshot and promo-flow's manifest read `slug`, `name` and `family`, all pinned unchanged; descriptions are display text only.

## Recovery log

- **Attempt 1:** dispatched 2026-12-02T04:43Z on base `b877e1f84`. Worker pass (GPT-6.1 Sol); verifier FAIL (Claude Opus 5.5, 04:53Z) on criterion 5 only, criteria 1 to 4 PASS. Meaning fault at `essays/clifford-dejong.md:45`: the comma replacing the opening dash makes "the chaos culture" read as the first of four coordinate sources. Preserved at `bd2616d19` on `wip/184-em-dash-sweep-attempt-1`; envelope, verdict, logs and fix rounds at `state/uat/184-em-dash-sweep/attempt-1/`.
- **Attempts 2 to 4:** fix loop rounds 1 to 3 (GPT-6.1 Sol), 04:59Z to 05:28Z. Each made the same one-mark repair (line 45 comma to colon) but started from the committed snapshot `bd2616d19`, so oracle test 6, which diffs against `HEAD`, rejected the repaired line as one that held no em dash. Rounds 1 and 2 refused at collection, round 3 disputed, loop closed `no-envelope`. Harness defect, recorded as proposal `P-20261202-9f51`; the product and the oracle are sound.
- **Proof (orchestrator, Claude Opus 5.5, 2026-12-02):** the preserved sweep plus the round-3 repair (`79c48aa4e`, ref `refs/autometta/fixes/184-em-dash-sweep/held-3`), laid uncommitted on `b877e1f84` in a scratch worktree, passes the oracle 6 of 6, 0 skipped, with 20 files, 93 insertions and 93 deletions.
- **Attempt 5 (last of 5):** repair re-brief below, operator approval 2026-12-02 ("i'll go with your recomendations and you can start a run to fix those failures"). Same seats at medium effort. `Fix rounds` set to 1 so a failure cannot open a long loop on the same harness defect.

## Recovery re-brief (attempt 5)

The sweep exists and passed every criterion but 5, and only one line of criterion 5 failed. Do not redo the sweep.

1. Restore the preserved sweep as uncommitted changes, without writing the Git index: for each of the 20 deliverable files, run `git show 79c48aa4ef5a0a627c9c7e4e0af4810c26e5a52f:<path> > <path>`. That commit is the preserved sweep `bd2616d19` plus the one-mark repair. If your base is not `b877e1f84` and a deliverable file changed on the base since then, apply `git diff b877e1f84 79c48aa4ef5a0a627c9c7e4e0af4810c26e5a52f -- <path>` with `git apply` instead and resolve by content, so you keep the base's new lines and carry only the em-dash replacements.
2. Read `state/uat/184-em-dash-sweep/attempt-1/verifier.json` (criterion 5 and `additional_findings`) first.
3. The defect and its fix: `essays/clifford-dejong.md:45` ends `90s:` (a colon introducing the examples), with line 47's `scaled variant:` kept. Confirm by reading lines 45 to 48 that the books, the map and the variant read as examples of the culture, not as further sources.
4. Do not commit. Run criteria 1 to 4 once each and record exits and counts in the envelope, including `git diff --stat HEAD` (expect 20 files, 93 insertions and 93 deletions on `b877e1f84`).

