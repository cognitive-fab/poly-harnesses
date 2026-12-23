# native: test runs (rule 7a)

Each run is of this harness's tests only, from the repository root:

```
POLY_REPO=<a build of poly at 5e829f78> node --no-warnings --test "harnesses/native/test/*.test.mjs"
```

Node v24.12.0 on Windows 11. From run 2 on, poly is v1.8.0 plus S598 (SPEC C2, N2), built from commit `5e829f78` in a worktree of its own, apart from the owner's poly checkout. Run 1 was of the tests of N1, which the tests of N2 and N3 replaced.

## Run 1: the tests of N1, before any code (superseded)

The first test writer, a separate agent on the same model, was given `SPEC.md` alone, after amendment N1, and wrote eight files (commit `5d852d1`). Run alone with poly v1.8.0: 193 tests (79 top-level, 114 subtests), 0 pass, 193 fail, each because `host/harness.mjs` did not exist, in 2.7 s.

The owner then chose N1's way (c), the child in its own module, once poly made S598 (amendment N2). A draft of the code had found five points in the SPEC and the tests (N2), and a review found three more (N3). So these tests were replaced, not kept.

## Run 2: the tests of N3, before any code

A separate test writer, on the same model, was given `SPEC.md` alone, after amendment N2. It wrote nine files. When N3 was made, before these tests were committed, the same writer brought them in line with it, again from `SPEC.md` alone. The tests were committed alone, with this record, before `host/harness.mjs`, `poly.json` or any module existed in this folder.

| File | Tests of C16 | Top-level tests | Subtests (when the host loads) |
|---|---|---|---|
| `check.test.mjs` | T1, T2, T3, T5, T18 | 5 | 57 (T2, one per seed) |
| `classifier.test.mjs` | T4, T17 | 4 | 38 |
| `context.test.mjs` | T6 | 2 | 0 |
| `session.test.mjs` | T7, T13, T14, T15, T16, T19 | 6 | 9 |
| `tools.test.mjs` | T8 to T12, T27, T33 | 7 | 25 |
| `child.test.mjs` | T20 to T23 | 4 | 7 |
| `review.test.mjs` | T24 to T26, T28 | 4 | 8 |
| `window.test.mjs` | T29, T30 | 2 | 3 |
| `replay.test.mjs` | T31, T32, T34 | 3 | 76 (T31 and T34, one per scenario, 38 scenarios) |
| **All** | T1 to T34 | **37** | **223** |

| | Count |
|---|---|
| tests | 37 |
| pass | 0 |
| fail | 37 |
| cancelled, skipped, todo | 0 |
| duration | 13.1 s |

Every test fails the same way: `cannot load host/harness.mjs`, because `harnesses/native/host/harness.mjs` does not exist yet. The subtests are made inside their tests after the host loads, so none ran: the 223 are the writer's count.

## Run 3: the full tests on the code, alone

The code of step c, with the tests of run 2 unchanged. All nine files in one command, one file at a time, so that the poly checks of two files never overlap, with nothing else running:

```
POLY_REPO=<poly at 5e829f78> node --no-warnings --test --test-concurrency=1 "harnesses/native/test/*.test.mjs"
```

Started 2026-12-21 at 20:30 PST, ended at 23:49 PST.

| | Count |
|---|---|
| tests (top-level and subtests) | 262 |
| pass | 259 |
| fail | 3 |
| cancelled, skipped, todo | 0 |
| duration | 11,897 s (3 h 18 min) |

| File | Top-level tests | Subtests | Failed |
|---|---|---|---|
| `check.test.mjs` | 5 | 57 | none |
| `classifier.test.mjs` | 4 | 38 | none |
| `context.test.mjs` | 2 | 0 | none |
| `session.test.mjs` | 6 | 9 | T15 |
| `tools.test.mjs` | 7 | 25 | none |
| `child.test.mjs` | 4 | 7 | none |
| `review.test.mjs` | 4 | 8 | none |
| `window.test.mjs` | 2 | 3 | T29 |
| `replay.test.mjs` | 3 | 78 | T32 |
| **All** | **37** | **225** | **3 top-level** |

T31 and T34 have 39 subtests each, one per scenario, where the writer counted 38: the test file lists 39 scenarios (the last, T27's approved write to `active`, was not in the writer's count), so 225 subtests ran, not 223. Every subtest passed.

**The check (T1).** `poly check` on the project, with poly v1.8.0 plus S598: `CLEAN` over 4 modules. States explored:

| Machine | States |
|---|---|
| `Session` | 4,377 |
| `Review` | 1,173 |
| `Window` | 396 |
| `Child` | 86 |
| the budgets `session`, `review`, `window`, `child` | 96 each |

82 properties held, listed by name:

- `Session`, 23: `calls-bounded`, `ends`, `final-ends`, `abstained-ends`, `no-act-on-a-cutoff`, `cutoff-once`, `classify-after-tool`, `read-inside`, `write-inside`, `search-class`, `shell-read-class`, `shell-write-class`, `shell-destroy-class`, `web-class`, `spawn-class`, `spawn-once`, `prefix-fixed`, `keep-only-clean`, `redact-only-flagged`, `scan-after-tool`, `next-after-store`, `stopped-has-a-reason`, `done-is-final`.
- `Child`, 14: `child-calls-bounded`, `child-ends`, `child-stop-ends`, `child-keep-only-clean`, `child-redact-only-flagged`, `child-read-inside`, `child-write-inside`, `child-search-class`, `child-shell-read-class`, `child-shell-write-class`, `child-shell-destroy-class`, `child-classify-after-tool`, `child-scan-after-tool`, `child-stopped-has-a-reason`.
- `Review`, 5: `review-rests`, `publish-only-by-sign`, `publish-after-propose`, `publish-once`, `signed-has-a-signer`.
- `Window`, 4: `compact-at-step-end-or-limit`, `compaction-pays`, `overflow-compacts-first`, `window-rests`.
- Each of the four budgets, 7: `within-cap`, `spent-is-final`, `reserve-fits`, `cap-fixed`, `settle-charges-actual`, `overrun-recorded`, `spent-only-by-settle`.
- The policies, 8: `native.no-outside-file`, `native.no-unknown-tool`, `native.no-unlisted-tool`, `native.no-publish-without-a-person`, `native_child.no-outside-file`, `native_child.no-unknown-tool`, `native_child.no-unlisted-tool`, `native_child.no-child-write`.

**The seeds (T2).** All 57 seeds, S1 to S57, were refused, each naming what C15 says, with 6 checks at a time: 5,499 s. T3: the variants `writes-allowed` and `offline` are `CLEAN` with the same properties.

**The three failures.** Each test reads the SPEC's `asked` otherwise than C14 defines it, and none was changed:

- **T15** and **T32** expect 3 questions for a session of three turns. But C14's `asked` is every question the recorded provider was asked, and `drive()` starts the review when a session ends `Done` with `turns >= 3` (C14, A5, T24). So the judge is asked too, and `asked` has 4 entries (`4 !== 3`); the judge's question has no prefix.
- **T29** takes `asked[1]` as the session's next question. Under C14 `asked` is in order and holds the summary's own question, so `asked[1]` is that question, whose transcript is the window's text; the session's next question is `asked[2]`. The test also counts the summary question in `asked`, so it cannot hold both readings.

These wait for the owner's decision (a proposed amendment N4, then the test writer corrects the three tests from the SPEC alone).

**Fixed in the code during step c, no test changed.** The system prompt named the heading `## Memory` ahead of the entries (T6); the web handler sent a POST from an effect of class `none`, refused `PL6412` (T10), and now sends the call in a header on a GET; and six points of the host that a review found (the check queue's bound, fixture answers of the judge, draft and summary, a plain-text answer, an undecodable header, the child's id found by a pattern, a missing session).

## Run 4: T15, T29 and T32 corrected to N4

The owner decided that the code was right and the SPEC unclear (2026-12-22). Amendment N4 (`bee6fc8`) says that `asked` holds every question put to the provider, each with its `decision`, and that T15, T29 and T32 speak of the session's own questions, those whose decision is the session's `agent`. A separate test writer, given `SPEC.md` alone, corrected those three tests and nothing else (`21a1d00`). The code did not change.

**The diff of the tests.** In each of `session.test.mjs`, `window.test.mjs` and `replay.test.mjs`, a helper `isOwnQuestion(q)` is added: a question whose `decision` is `agent` or ends in `.agent`. Then:

- **T15**: `assert.equal(h.asked.length, 3)` and the loop over `h.asked` became a filter `own = h.asked.filter(isOwnQuestion)`, `own.length === 3`, and the loop over `own`. The title says "every session question's prefix".
- **T29**: `h.asked[1]` became `own[1]`, the session's second question of its own, with one more assertion: it comes after the summary's question in `asked`.
- **T32**: `h.asked.length === 3` became `own.length === 3`, and `requestFromJournal(n)` is compared with `own[n - 1]`.

No other test, helper or timeout changed. The counts are unchanged.

Run alone, one file at a time, with nothing else running:

```
POLY_REPO=<poly at 5e829f78> node --no-warnings --test --test-concurrency=1 harnesses/native/test/session.test.mjs harnesses/native/test/window.test.mjs harnesses/native/test/replay.test.mjs
```

Started 2026-12-22 at 00:42 PST, ended at 01:20 PST.

| File | Top-level tests | Subtests | Failed |
|---|---|---|---|
| `session.test.mjs` | 6 | 9 | none |
| `window.test.mjs` | 2 | 3 | none |
| `replay.test.mjs` | 3 | 78 | none |
| **All** | **11** | **90** | **none** |

101 tests, 101 pass, 0 fail, 2,313 s. With run 3's six other files, which did not change and passed there, every test of native passes: 262 tests (37 top-level, 225 subtests), 0 fail.

## Run 5: the final run, on poly v1.8.1 (2026-12-23)

poly v1.8.1, tag `v1.8.1`, commit `5a2e88ec`, which holds S598 (SPEC C2, N5). Built from its tag in a worktree of its own, apart from the owner's poly checkout. Node v24.12.0 on Windows 11, node's default heap, nothing else heavy running. The tests as committed after N4 (`21a1d00`); no test was changed.

**The project's check**, alone, 05:09:33 to 05:15:58 PST: `CLEAN`, 6 minutes 25 seconds. 82 properties listed, every one `held`. `Session` 4,377 states, `Review` 1,173, `Window` 396, `Child` 86, each of the four budgets 96, the same as on S598.

**Every test file**, one file at a time, alone:

```
POLY_REPO=<poly at v1.8.1> node --no-warnings --test --test-concurrency=1 "harnesses/native/test/*.test.mjs"
```

Started 2026-12-23 at 05:16:20 PST, ended at 09:29:37 PST.

| | Count |
|---|---|
| tests (top-level and subtests) | 262 |
| top-level | 37 |
| subtests | 225 |
| pass | 262 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 15,197 s (4 h 13 min) |

T2 checked the 57 seeds, 6 at a time, in 67 minutes: each is refused and names what C15 says. The slowest tests besides: T31 (replay of every session) 43 minutes, T24 22 minutes, T20 18 minutes, T33 16.5 minutes, T5 13.6 minutes. Every test of native passes on v1.8.1.

## Glossary

| Term | Meaning |
|---|---|
| **Rule 7a** | The order of work: the specification, then tests by a separate writer from it alone, committed failing, then the code. No test is changed to pass. |
| **S598** | poly's fix that checks a used module with its own price tables (commit `5e829f78`), which native needs until the next poly release. |
| **Subtest** | A test inside another test, counted on its own by Node's test runner. |
| **Test writer** | The agent that wrote the tests from the specification alone, separate from the author of the code. |
