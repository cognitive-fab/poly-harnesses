# agensh: the test runs

Each run is recorded here as it was made. The tests were written by a separate writer from `SPEC.md` alone (rule 7a, step b), after amendment AG1. No test is changed to pass.

## Run 1: the tests before any code

The writer read only `SPEC.md` (as of `1679ea3`) and wrote the tests of C18 in `test/`. The code did not exist: no `host/harness.mjs`, no module.

**The files**, as the writer reported them:

| File | Tests | Ids |
|---|---|---|
| `check.test.mjs` | 3 | T1, T2 |
| `classifier.test.mjs` | 6 | T3, T4, T19 |
| `context.test.mjs` | 6 | T6, T17, T18, T20, T21 |
| `tools.test.mjs` | 17 | T7, T8, T9, T10, T14, T15, T16 |
| `protocol.test.mjs` | 12 | T11, T12, T13, T22, T29, T37, T38 |
| `merge.test.mjs` | 3 (1 skipped) | T23 |
| `lifecycle.test.mjs` | 10 (2 skipped) | T24, T25, T26, T30, T31 |
| `shape.test.mjs` | 5 | T5, T27, T28 |
| `replay.test.mjs` | 5 | T32, T33, T34, T35, T36 |
| **All** | **67 (3 skipped)** | T1 to T38 |

`test/scenarios.mjs` is not a test file: it holds the scenarios that T33 to T36 drive again.

**What the writer could not test as written**, in its words, summarised:

- T23's case where `main` moves between `verify` and `merge`, and T25's cases where a `verify` or a `merge` is running when the deadline fires: the host's API offers no way to stop between the two. These three are skipped.
- T29's "slot order reversed every other run": no option of `openTeam` sets the order. The 20 runs are the same.
- T13's `Open` after the drop, T23's `Holding` again after the first failure, T16's `ToolFailed`: not observable through the API C16 lists; the tests assert what is.
- T36 "after every step of drive": checked after each `drive()` or `advance()`.
- T27: "no spawns" and "no field that holds more than one address" need more than `manifest()` gives; the sends are checked.
- T28: the services' exact addresses are not exported; the targets are checked as plain, exact strings.
- Names and shapes C16 does not state were assumed, to be checked at step c: the verdict `CLEAN`, `scanText` returning a boolean, `commandClass` returning a string, `meter()`'s `usd` and `stopped`, the verdicts' outcome and reason strings, `state()`'s fields, `merges()`'s `by`, an author as a slot number, `asked()`'s transcripts as strings.

These are recorded, not changed: they are the writer's reading of the SPEC.

Run alone, with nothing else running:

```
POLY_REPO=<poly at v1.8.0> node --no-warnings --test --test-concurrency=1 test/*.test.mjs
```

On 2026-12-22 at 07:36 PST: 9 test files, 9 fail, 0 pass, 19 s. Each file fails at its import: `ERR_MODULE_NOT_FOUND`, `host/harness.mjs` does not exist. This is the failing run rule 7a asks for.

## Run 2: the code before poly's fix (2026-12-22)

After amendments AG2 and AG3, a separate writer corrected T1, T2, T19 and T34 from `SPEC.md` (`881ad90`). It was also given poly's property line format, which the SPEC does not state. Its notes: the SPEC does not say whether `propose`, `claim`, `drop`, `submit` and `retire` appear in `toolRuns` (T34 keeps them out, on both sides); and T1 and T2 assume a machine's properties print bare outside any configuration's section, which they do.

The project's check cannot be `CLEAN` on plain v1.8.0 until poly's fix of `PL2501` (D10), and admission needs a `CLEAN` check. So this run used a local copy of the harness, not committed, in which `SubTask`'s two path properties (`checks-bounded`, `merges-bounded`) were removed so that plain v1.8.0 admits it, and in which the tests' limit of 10 minutes was raised to 40 (the first test that opens a team waits for admission). Every test file but `check.test.mjs` ran in one process:

```
POLY_REPO=<poly at v1.8.0> node --no-warnings --test --test-isolation=none test/<every file but check.test.mjs>
```

On 2026-12-22, 11:34 to 12:10 PST: 64 tests, 58 pass, 3 fail, 3 skipped (the writer's three, run 1). Admission took about 3 minutes; T33 (replay of every scenario) 21 minutes.

| Test | Failed because | Now |
|---|---|---|
| T6 | the role prompt's first line held the slot's placeholder, so its text was not in the first question | fixed in the prompt (`6a47966`); passes |
| T28 | `manifest()` listed the decision `agent`, which is `egress:external` with no target | `manifest()` lists the module's effects only (`6a47966`); passes |
| T34 | `T10-expire`: the escalated `shell.destroy` has two verdicts, `escalated` then `denied`, as native's `verdicts()` gives them (C16); T34 counts each as a tool intent, so two intents follow one classify verdict | not changed: a question for the owner |

**Seeds S19 to S24**, on the committed module and plain v1.8.0, through `checkModule` (three at a time, 9.8 minutes): each is `REFUSED`, and of the six `push-own` and `sync-own` properties exactly one is a finding (`PL3002`), the one C17 now names: S19 `push-own-1`, S20 `push-own-2`, S21 `push-own-3`, S22 `sync-own-1`, S23 `sync-own-2`, S24 `sync-own-3`. The other five are `held`.

**The project's check** on plain v1.8.0, alone, 11 minutes: `Session` 506 states, `SubTask` 2,008, `Worker` 212, the budget 96, `pair` 76,524 global states and 1,437,584 steps (`CLEAN`); the verdict `REFUSED` for `PL2501` alone. `SubTask`'s effects stage takes 7 of the 11 minutes.

Not run: T1, T2, and the run on the committed module, which wait for poly's fix.

## Run 3: on poly's fix, S599 (2026-12-22)

poly at S599, commit `d6ae2d6e` (parent S598, `5e829f78`), built in a worktree of its own, apart from the owner's poly checkout and from native's S598 build. Not merged or released. Windows laptop, node v24.12.0, node's default heap.

**The project's check**, alone, 12:35 to 12:39 PST: `CLEAN`, 4 minutes. 62 properties listed, every one `held`, none `not-run`:

| Machine or configuration | States | Properties |
|---|---|---|
| `Session` | 506 | 30 |
| `SubTask` | 2,008 | 15 |
| `Worker` | 212 | 2 |
| the budget `worker` | 96 | 7 |
| `pair`, transit 5 | 76,524 global states, 1,437,584 global steps | 6 |
| the policy of scope `agensh` | 32 obligations | 2 |

The slowest stages: `Session`'s effects 93 s, `SubTask`'s effects 65 s, `pair` 53 s. `SubTask`'s effects stage now runs both path properties (`checks-bounded`, `merges-bounded`); on plain v1.8.0 it was refused for `PL2501` and they were not run. poly prints a note where the two engines read a send-only step: `polyrun reports identity-accept-emits at Claim(...), a step whose only intents are sends: not counted (S63), confirmed by poly-ref`.

**T1**, alone: passes, 5.6 minutes. The T2 test that every C15 property is named by a seed row passes.

**The seeds**, through `checkModule`, three at a time (`POLY_CHECKS=3`), in two runs: six seeds (12:41 to 13:04), then the other 51 (13:25 to 15:00, 95 minutes). For each, the property lines that are not `held` were compared with C17's last column.

- 53 of 57 are seen as C17 says: the verdict is not `CLEAN`, and each named property is reported as a finding (S56 by `PL6845`; S31 and S32 by `PL6503` on `agensh.no-outside-file` and `agensh.no-unknown-tool`).
- **S33** `submit-unheard` and **S47** `submit-unheld`: the check runs out of memory (node's default heap, about 4 GB), after about 15 minutes, with no verdict. Without the configuration `pair`, S33's check is `CLEAN` in 5 minutes, so the memory goes to `pair`. In both seeds a worker can submit again and again, and `pair`'s messages in transit grow. Two other one-line edits were checked as proposals, each in 4 to 5 minutes: `Submit` goes to `Asking` instead of `Submitted` makes `pair` report `holder-is-submitted` (`PL5401`, 16,664 global states); `Submit` taken in `Idle` too makes `Worker` report `submit-only-holding` (`PL3002`). Neither is in the host: they wait for the owner.
- **S52** `no-deadline`: `pair.task-ends` is a finding, but `SubTask`'s own `task-ends` is held. `SubTask` alone offers `Deadline` as an input (the host delivers it at the run's end, A7), and `task-ends` is fair in `Deadline`, so an unarmed timer changes nothing there. C17's row names both. This waits for the owner.

Every seed but S56 also prints `PL4002` in a note about `Worker` ("decided by poly-ref alone"), as the `CLEAN` check does; it is not a finding.

**Every test file but `check.test.mjs`**, on the committed module, in one process, with the tests as committed (`--test-isolation=none`), 15:13 to 15:40 PST, 27 minutes: 64 tests, 60 pass, 1 fails, 3 skipped (the writer's three, run 1). The first test that opens a team (T6) took 4.8 minutes, admission included; T31, which admits again unsigned, 6.9 minutes; T33 11 minutes, within its 30. The one failure is T34, as in run 2: the escalated `shell.destroy` of `T10-expire` has two verdicts, `escalated` then `denied`, and T34 counts each as a tool intent.

Not run: T2 over all 57 seeds as the test runs them. Its limit is 90 minutes; at the host's default of two checks at a time it would take longer than that (above, three at a time, 51 seeds took 95 minutes), and S33 and S47 do not end.

## Run 4: the final run, on poly v1.8.1 (2026-12-23)

poly v1.8.1, tag `v1.8.1`, commit `5a2e88ec`, built from its tag in a worktree of its own, apart from the owner's poly checkout. Windows laptop, node v24.12.0, node's default heap, nothing else heavy running. The SPEC as amended by AG4, the host's seeds as AG4 amends them (`8de2b37`), and the tests as the writer corrected them to AG4 (`5bd5d32`). No test was changed.

**The project's check**, alone, 02:36:07 to 02:39:41 PST: `CLEAN`, 3 minutes 34 seconds. 62 properties listed, every one `held`. The states are run 3's: `Session` 506, `SubTask` 2,008, `Worker` 212, the budget 96, `pair` 76,524 global states and 1,437,584 global steps.

**The team tests**, every file but `check.test.mjs`, in one process, as the README's "Running it" says:

```
POLY_REPO=<poly at v1.8.1> node --no-warnings --test --test-isolation=none harnesses/agensh/test/<every file but check.test.mjs>
```

02:40:16 to 03:08:07 PST, 28 minutes: 64 tests, 60 pass, 1 fails, 3 skipped (the writer's three, run 1). T6, which waits for admission, 3.9 minutes; T31 3.9 minutes; T33 15.6 minutes, within its 60.

The one failure is T34, on the scenario `T18-notes`: slot 1's session has four `board.note` intents `allowed` by the gate, and the transport received two. The two notes the board refuses (a `PATCH_SUMMARY` with no evidence, and one with `evidence=tbd`, as T18 and C9 ask) are refused by the `board.note` handler after the gate allowed them, so they never reach the transport. T34 asks that every allowed intent be a transport operation (C18). In run 3, T34 stopped at `T10-expire`, which comes before `T18-notes`, so this case was not reached then. T34 stops at its first failing scenario, so the scenarios after `T18-notes` were not compared in this run.

**The check tests**, after the team tests:

```
POLY_REPO=<poly at v1.8.1> POLY_CHECKS=3 node --no-warnings --test harnesses/agensh/test/check.test.mjs
```

03:08:07 to 04:54:42 PST, 107 minutes: 17 tests, 16 pass, 1 fails. T1 passes (4.2 minutes). T2 runs the 57 seeds in 15 groups of 4 (the last of 1), 3 checks at a time; every group but one passes, each in 3.5 to 8.4 minutes (the failing group took 8.6). S33 and S47, as AG4 edits them, end and are refused as C17 says.

The one failure is T2's group S45 to S48: S48 `two-holders` was not `CLEAN`, but its output did not report `pair.no-two-holders` as a finding. The test does not keep the output, so what it held instead is not known. After the run, S48 was checked twice more through `checkModule`, as a diagnosis and not as a test run: alone (4.4 minutes), and with S45 to S47 three at a time as T2 runs them (8.3 minutes). Both times it reported `pair.no-two-holders` as a finding (`PL5401`), with `expire-revokes`, `holder-lets-go` and `grants-bounded`; S45 to S47 were as C17 says. In run 3 S48 was seen as C17 says too.

So on v1.8.1: the check is `CLEAN`, T1 passes, 56 of 57 seeds passed in the test run, and T34 fails on `T18-notes`. Both wait for the owner.

## Run 5: after the host fix for T34 (2026-12-23)

The owner ruled T34's failure a fault of the host: C16 already says every operation is recorded before it is applied. Before the fix, a diagnosis (a script, not a test) ran T34's comparison over all 37 scenarios without stopping at the first difference: only `T18-notes` differed. The fix (`ffb6814`): the `board.note` handler sends the note; the board records it in `toolRuns`, applies Agensh's evidence rule, and answers 422; the handler refuses it as before. The same diagnosis after it: 0 differences. One edge: the rule now reads the note after its cut to 300 characters, so a note whose `evidence=` sits past character 300 is refused. The same commit adds a diagnosis aid, not part of C16: with `AGENSH_CHECK_LOG` set to a folder, `checkModule` keeps each check's whole output there, with poly's exit code. No test and no SPEC text changed.

**S48, five times.** Before the run, the S45 to S48 group was checked five times through `checkModule`, three at a time, with every output kept. Each time S48 was `FINDINGS` (exit 1, about 8 minutes) with the line `property  no-two-holders  invariant  finding PL5401` under `configuration pair:`.

poly v1.8.1 as in run 4, Windows laptop, node v24.12.0, nothing else heavy running, `AGENSH_CHECK_LOG` set.

- **The project's check**, 13:52:03 to 13:55:32 PST: `CLEAN`, 3.5 minutes, 62 properties held.
- **The team tests**, as in run 4, 13:55:32 to 14:15:36 PST, 20 minutes: 64 tests, 61 pass, 0 fail, 3 skipped (the writer's three, run 1). T34 passes.
- **The check tests**, `POLY_CHECKS=3`, 14:15:36 to 17:05:15 PST, 170 minutes: 17 tests, 16 pass, 1 fails. T1 passes (4.6 minutes). The groups took longer than in run 4, 3.5 to 24.5 minutes each; every one stayed within its limit.

The one failure is again T2's group S45 to S48, for S48 alone: "output does not report `pair.no-two-holders` as a finding". This time the output was kept, and it shows why. poly reports the finding, but it prints a note line between the configuration's line and its property lines:

```
configuration pair: configuration FINDINGS (162666 global states, 3115576 global steps; ...)
  vacuous: revoked-releases, its antecedent t1.st == Revoking is never true (PT12.3)
  property  no-two-holders  invariant  finding PL5401
```

T2 reads a section as the property lines right after a `configuration <name>:` line, and the first line that is not a property line ends it (AG2, C18). So the note ends `pair`'s section, and `no-two-holders` is read as a line outside every configuration. All seven outputs of S48 kept today have this note in this place, so the failure is not intermittent: run 4's S48 failure was the same, and the diagnostic script of runs 3 and 4 read sections otherwise and saw the finding. S35, S37 and S53 print the same kind of note inside `pair`'s section, but they name no property of `pair`, so T2 passes them. This waits for the owner.

## Glossary

| Term | Meaning |
|---|---|
| **Rule 7a** | The order of work: the specification, then tests by a separate writer from it alone, committed failing, then the code. No test is changed to pass. |
| **Seed** | A one-line fault put in a copy of the project, which the check must refuse (C17). |
| **Test writer** | The agent that wrote the tests from the specification alone, separate from the author of the code. |

## Run 6: the check tests after AG5 (2026-12-23)

The owner chose AG5 (D12): a configuration's section runs to the next line that does not begin with a space, so a note does not end it. The SPEC was amended alone (`40814cb`). The author added S48's and S53's outputs kept from run 5 as fixtures, with only the temporary folder written `<tmp>` (`6378e66`). A separate writer, from the SPEC alone, corrected the reader T1 and T2 share and added T39 (`1257b4e`); T39 alone passed before the run. Nothing else in the tests changed, and what each seed must show did not change.

poly v1.8.1 as in runs 4 and 5, the same laptop, nothing else heavy running from this job (another session did light work), `AGENSH_CHECK_LOG` set. Only `check.test.mjs` ran: the team tests passed in run 5 on the same host, and AG5 touches only this file.

- **The check tests**, `POLY_CHECKS=3`, 17:15:31 to 19:21:44 PST, 2 hours 6 minutes: 18 tests, **18 pass**, 0 fail. T1 passes (11.1 minutes, beside the first group of seeds). Every group of T2 passes, 3.8 to 17.4 minutes each, S45 to S48 in 8.4 minutes. T2's coverage test passes, and T39 passes.
- S48's kept output has, as in run 5, a `vacuous:` note in `pair`'s section, and then `property  no-two-holders  invariant  finding PL5401`, which T2 now reads as a finding of `pair`.

So on v1.8.1, after the host fix and AG5: the check is `CLEAN` (run 5), the team tests pass with three cases skipped as since run 1 (run 5), and the check tests pass, all 57 seeds included (run 6).
