# Stage card 189-lab-docs-currency: README, CLAUDE.md and AGENTS.md name and count exactly the sims that are registered

## Metadata

- **Authored:** 2026-11-27
- **Orchestrator:** Claude Fable 5.2 <claude-fable-5-2@local>
- **Worker:** Claude Sonnet 5.5 <claude-sonnet-5-5@local>
- **Verifier:** GPT-6.1 Sol <gpt-6-1-sol@local>
- **Verifier change:** GPT-6.2 Sol to GPT-6.1 Sol on the operator's fleet decision of 30 November 2026.
- **Base branch:** dev
- **Run branch:** autometta/189-lab-docs-currency
- **Worker effort:** medium
- **Verifier effort:** high
- **Verifier panel:** false
- **Recovery attempts:** 5
- **Recovery attempt:** 1
- **Path claims:** README.md, CLAUDE.md, AGENTS.md
- **Dispatch:** serial
- **Pairing rationale:** a short documentation edit checked by a frozen oracle that reads the truth from the registry, so the Sonnet tier is enough as worker. The Codex coding tier verifies across families: it runs the oracle, reads the diff and judges that the new bullets are accurate one-line descriptions; no browser and no look.
- **Open decisions:** none
- **Cold read:** GPT-6.2 Sol, read-only, 2026-11-27; findings folded in.

## Surfacing concern

This week adds up to five sims (`self-sorting-cells`, `weights-as-tissue`, `network-merging`, `neural-cellular-automaton`, `naming-game`), registered by cards 174, 177, 179, 180 and 181. Any number of them may have landed when this card runs. The repo's top-level documents state a sim count and a list that each of those landings makes stale, and the README's list already disagrees with the catalogue's names.

Measured on planning base `4a270fcf4`, 2026-11-27: `CATALOGUE` in `src/app/registry.ts` holds 22 entries; `SHELVED_SLUGS` (line 83) shelves `swarmalators` and `markus-lyapunov`; `REGISTRY` therefore holds 20. The counts are right today; the list is not in the catalogue's terms. Every passage in scope, quoted as it stands:

- `README.md:17`: `## The twenty`
- `README.md:19`: `Twenty simulations, each a deterministic kernel, behind one renderer. Each is a different`
- `README.md:22-39`: 18 bullets for 20 sims. Four do not match a catalogue name: line 26 `- **Conway's Game of Life.** The original, and still the cleanest.` (catalogue name "Game of Life"); line 35 `- **Cyclic cellular automata.** Rock-paper-scissors that spirals into itself.` ("Cyclic Cellular Automaton"); line 37 `- **Mandelbrot, Julia, Burning Ship.** Iterated maps as the geometry of feedback.` (three entries, "Mandelbrot", "Julia Set" and "Burning Ship", in one bullet); line 39 `- **Clifford-DeJong.** Three variants, each its own card: Clifford, De Jong, and Svensson point-map attractors, with live coefficient drift.` ("Clifford & De Jong").
- `README.md:229-231`: `The kernel contract in` / ``[`docs/INTERFACE.md`](docs/INTERFACE.md) stays a reviewed boundary. See`` / ``[`MODELS.md`](MODELS.md).``: names the contract with no version. `docs/INTERFACE.md:3` reads `**Status: reviewed contract, v1.4.0 (2026-11-27)**`.
- `CLAUDE.md:6`: `performance, and UX polish on a working set of 20 simulations. See \`MODELS.md\`.`
- `AGENTS.md:6`: the same line.
- `CLAUDE.md:139` and `AGENTS.md:73`: `` - `docs/INTERFACE.md`: kernel contract (reviewed boundary, v1.4.0)``, already current, kept as they are.

`MODELS.md` states no sim count and no list (checked line by line); it is not edited. Passages that look similar and stay as they are, because they describe the past or something other than the set of sims: `README.md:257` (`| v0.1.0 | 2026-07-20 | Initial public mirror: 19 kernels behind one renderer |`, a dated version row), `CLAUDE.md:69` (the 2026-11-26 entry that names the five planned demos), and the other entries under "Current direction".

## Objective

README.md, CLAUDE.md and AGENTS.md state the number of sims in `REGISTRY` when the card runs (catalogue entries not shelved), and the README lists exactly those sims, one bullet each, each led by its catalogue name; the README's kernel-contract sentence names the contract version that `docs/INTERFACE.md` states (v1.4.0 today).

## Inputs (read these in your own context)

- `src/app/registry.ts` (`SHELVED_SLUGS`, `CATALOGUE`: each entry's `slug`, `name`, `subtitle`, `description`; `REGISTRY`)
- `README.md` (sections "The twenty" and "Adding a simulation")
- `CLAUDE.md` and `AGENTS.md` (line 6 of each)
- `docs/INTERFACE.md` (line 3 only)
- `src/app/labDocsCurrency.contract.test.cjs` (the frozen oracle)
- For a sim registered since 2026-11-27, its essay `essays/<slug>.md`, to write its one-line description

Do not read anything else unless you need to; keep your context lean.

## Deliverables

Every item below is a correctness requirement: a passage that is already correct when the card runs stays exactly as it is.

1. `README.md`, the sims section:
   - the heading `## The <count>` with the count of `REGISTRY` entries as a lowercase English word ("twenty", "twenty-one" and so on, hyphenated);
   - the first line under it begins `<Count> simulations, each a deterministic kernel` with the same word capitalised ("Twenty-three simulations, each a deterministic kernel, behind one renderer.");
   - exactly one bullet per `REGISTRY` entry, each of the form `- **<lead>** <one short line>` where the bold lead is that entry's catalogue `name`. Fix the four bullets quoted above (for example `- **Game of Life.** Conway's original, and still the cleanest.`; split the escape-time bullet into `Mandelbrot`, `Julia Set` and `Burning Ship`), keep the other bullets' wording, and add a bullet for each sim registered since 2026-11-27 with a one-line description drawn from its catalogue subtitle or essay. Keep the strange-attractor and Clifford & De Jong bullets' variant notes. Keep the line "Gray-Scott is the priority kernel..." after the list.
2. `README.md:229-231`: the sentence names the version, for example ``The kernel contract in [`docs/INTERFACE.md`](docs/INTERFACE.md) (v1.4.0) stays a reviewed boundary.``
3. `CLAUDE.md:6` and `AGENTS.md:6`: each reads `a working set of <count> simulations`, the count in digits. If the count is already right (no sim registered since the base), the line stays exactly as it is.
   `CLAUDE.md:139` and `AGENTS.md:73` (the Related lines): each names the version that `docs/INTERFACE.md` states. They read v1.4.0 today; edit them only if `docs/INTERFACE.md` has moved on when the card runs.
4. The dispatch envelope `state/envelopes/189-lab-docs-currency.json`.

## Constraints

- **The matching rule (decided by the orchestrator, 2026-11-27, for the operator to revisit).** A README bullet names a sim when its bold lead equals the entry's catalogue `name`, compared ignoring letter case, runs of white space, one trailing full stop or colon, and treating U+2013 in the catalogue name as a hyphen (so `**Belousov-Zhabotinsky**` matches). The lead is the name and nothing else: "Conway's Game of Life" does not match "Game of Life". Write names with a plain hyphen where the catalogue has U+2013; the house style bans en dashes and em dashes in these documents.
- The count is the length of `REGISTRY`, which is `CATALOGUE` minus `SHELVED_SLUGS`; variants (the five strange attractors, the three Clifford & De Jong maps) are not counted separately, as today. A shelved sim (`swarmalators`, `markus-lyapunov` today) gets no bullet and is not named in the section. A planned slug that is not registered when the card runs is not named in the section, neither as its slug nor as its words ("naming game").
- Every `<number> simulations` or `<number> sims` phrase of 20 or more in the three documents, in digits or in words, states the registered count. Today there are exactly three (README line 19, CLAUDE.md and AGENTS.md line 6). Smaller numbers are not judged: the base registers 20 and the count only rises this week, so a dated remark such as "three simulations were retuned" is history, not a total, and stays as written.
- Change nothing else in the three documents. In particular leave alone: the tests badge on `README.md:3` ("442 passing"), `README.md:89` ("525, of which 83 are opt-in"), `README.md:61` ("91 named parameter sets"), the grid-quality sentence at `README.md:49-56` ("Ultra for twelve ... Balanced for the other three"), the version history table, `CLAUDE.md:69` and every other dated entry. These go stale too, but each needs its own measurement; they are listed for a later card.
- Do not edit `MODELS.md`, `HANDOFF.md`, `docs/INTERFACE.md`, the plan documents, the essays or `src/`.
- British English. No em dashes or en dashes. Repo-relative paths only.

## Acceptance criteria

The verifier will check each of these. Failure of any one is a failure of the stage.

1. Worker and verifier: `npm run verify` exits 0 with 0 failed tests. Planning base `4a270fcf4`, 2026-11-27: exit 0, 526 tests, 443 pass, 0 fail, 83 skipped; this card's oracle adds six tests, all skipped without its flag (measured with the oracle added: 538 tests, 443 pass, 0 fail, 95 skipped, with the oracles of cards 184 and 189 both present; these totals are a baseline note, not a criterion, since other cards add tests). Skips are not passes.
2. Worker and verifier: `npm run build:test && DOCS_189=1 node --test src/app/labDocsCurrency.contract.test.cjs` passes all 6 tests with 0 skipped. Planning base: 4 pass, 2 fail, the intended red: "README lists each registered sim once" (18 bullets for 20 registered sims) and "README's kernel contract mention ... carry the INTERFACE.md version" (no version in the README paragraph). Without the flag all 6 skip. The oracle reads `REGISTRY`, `SHELVED_SLUGS` and `CATALOGUE` from `src/app/registry.ts` at test time and the version from `docs/INTERFACE.md:3`, and holds: the README heading and opening line state the count in words; the bold leads equal the registered names one for one, every bullet has text after its lead, and the section holds no en dash or em dash; no shelved sim, and no unregistered planned slug or its words, appears in the section; `CLAUDE.md` and `AGENTS.md` each have one `a working set of N simulations` with N the count; every `<number> simulations` or `<number> sims` of 20 or more in the three documents states the count; the README's "The kernel contract in" paragraph names the INTERFACE version, and the Related lines of `CLAUDE.md` and `AGENTS.md` keep it.
3. Worker and verifier: `scripts/check-contract-test-gate.sh --verify-card docs/stages/189-lab-docs-currency.md` exits 0: it checks this card's named oracle and its digest whatever else has changed. Planning base, 2026-11-27: exit 0.
4. Verifier, scope: the tree is uncommitted (workers make no commits). `git status --porcelain --untracked-files=all` and `git diff --stat HEAD` list nothing beyond `README.md`, `CLAUDE.md` and `AGENTS.md`, plus the `state` path the dispatch creates in every run worktree (an untracked `state` and the deletions under it); `README.md` is always among them (the four bullets and the version are wrong on the base). Do not compare with `dev`, which may have moved. Each passage in scope is correct, and differs from `HEAD` only where it was wrong: in `git diff -U0 HEAD`, `CLAUDE.md` and `AGENTS.md` show changes on line 6 only if the count was wrong, and on the Related line (139 and 73) only if the version there was not the one `docs/INTERFACE.md` states, and nowhere else; the README shows changes only in the sims section (heading to the line before "## Defaults and presets") and the kernel-contract sentence. No frozen block changed.
5. Verifier, accuracy: each new or changed README bullet describes its sim in a way its catalogue subtitle or essay supports, in one short line, with no em dash or en dash. One sentence of evidence per new bullet.

**Finish line (operator's fleet instruction, 30 November 2026).** Criterion 5 is each new or changed README bullet, read against that sim's catalogue subtitle or essay. These cases are the whole of criterion 5; anything further the verifier finds goes in `additional_findings` as a follow-up and fails the stage only if it breaks a listed case or another criterion.

## Contract test

- **Test file:** src/app/labDocsCurrency.contract.test.cjs
- **Oracle command:** `npm run build:test && DOCS_189=1 node --test src/app/labDocsCurrency.contract.test.cjs` (all 6 skip without the flag)
- **Assertions digest:** sha256:2cd3c1da151b6afec3562befba7895527b4b3a8ebb7bda9f4a6727878b8053e0
- **Oracle proof:** on `4a270fcf4` with the flag, 2 of 6 fail: "README lists each registered sim once" first (18 bullets for 20 registered sims), then the version test (the README's kernel-contract paragraph has no version); the count tests pass because the counts are right today. Positive side, bounded, three throwaway trees in scratch: (a) the base with the four bullets fixed and "(v1.4.0)" added: 6 of 6 pass; (b) that tree plus a fake 23rd catalogue entry (`naming-game`, "Naming Game") and the documents updated to twenty-one and 21 with a Naming Game bullet: 6 of 6 pass; (c) the same fake entry with the documents left at twenty: 4 fail (heading, bullets, phase lines, count phrases), as intended. So the oracle follows the registry whichever sims have landed. Probes: a dated line "the five sims landed and 3 simulations were retuned" appended to CLAUDE.md left (b) green; removing "(v1.4.0)" turned the version test red; naming "a naming game" in a README bullet while it is unregistered turned the planned-sim test red. Re-frozen after the cold read (bullets must carry text after the lead; no en or em dash in the section): red on base unchanged (2 of 6, the same two tests); tree (a) green 6 of 6; a bullet cut to its bare lead, and an en dash written into a lead, each turned the bullet test red.

## Out of scope

- The other stale numbers named in Constraints (tests badge, test counts, preset count, grid-quality counts) and the version history.
- `MODELS.md`, `HANDOFF.md`, the plan documents, `docs/INTERFACE.md`, the essays, the stage cards.
- Registering, shelving or renaming any sim; any change in `src/`. Other sims' kernels, defaults, presets and thumbnails.
- Publishing: no `publish:site`, no deploy, no push to a public remote, no change in promo-flow.

## Budget

- **Worker wall-clock:** 90 minutes
- **Verifier wall-clock:** 45 minutes
- **Spend basis:** a Sonnet worker on a short documentation edit, below the repo's Opus median of 7.3M cache-inclusive tokens; the Sol verifier median is 2.6M. Plan about 8M tokens an attempt, five attempts at most.

## Dispatch envelope

Write `state/envelopes/189-lab-docs-currency.json` with `stage_id`, `status` (pass, fail or partial), `deliverables`, `notes`, `worker_identity`. Return the exact commands and exits, the registered count and the slugs you found registered beyond the base's 20, and the text of every bullet you added or changed. State PASS, FAIL or partial honestly. Stop at wall-clock or an unresolved evidence failure; preserve the work rather than guessing. Make no commits. Run everything in the foreground. Never start a background process and wait for it. Write the dispatch envelope as your final action.

## Family-specific notes

None. No browser is needed by either role. The oracle compiles `src/app/registry.ts` in memory with the repo's TypeScript, so run `npm run build:test` first as the oracle command does.

Running this card's acceptance commands writes git-ignored build and evidence output (`.test-build/`, `dist/`, `test-results/` and `state/uat/189-lab-docs-currency/`); that is expected, is not a change to the tree, and both seats may do it.

## Readiness review

Baselines on `4a270fcf4`, 2026-11-27: `npm run verify` exit 0 (526 tests, 443 pass, 0 fail, 83 skipped, before the oracle was added); the oracle red as stated and all-skip without its flag; the contract gate exit 2 on the clean tree. Every count and list statement in the four named documents found by reading them and by `grep` for numbers next to "simulations", "sims" and "kernels"; MODELS.md has none. Truth from the implementation on purpose: the documents must agree with whatever the registry holds when the card runs, so the oracle derives the count and names at test time; the only literals are the five planned slugs and the document passages. Claims closure: nothing reads these documents except people and this oracle.
