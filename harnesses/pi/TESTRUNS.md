# pi: test runs

This record starts with amendment K1 (SPEC, "Amendment K1: the key folder"). Earlier runs of this harness are not recorded here.

Each run is of this harness's tests only, on poly v1.8.0 and Node v24.12.0 on Windows 11:

```
node --no-warnings --test "harnesses/pi/test/*.test.mjs"
```

## K1, step b: the test T20, before the code

A separate test writer, an agent on the same model, was given the text of amendment K1 alone. It read only that text, for core-loop and for pi, and wrote `test/keys.test.mjs`: four tests, one for each way to exit. It did not run them. They are committed before the host is changed.

| | Count |
|---|---|
| tests | 48 |
| pass | 44 |
| fail | 4 |
| cancelled, skipped, todo | 0 |
| duration | 11 min 40 s |

The 4 that fail are T20's, one for each way to exit. Each fails the same way: the key folder is there while the child runs, and is still there after it exits (`after the child exited, the folder still holds: ["pi-keys-…"]`). The 44 that pass are the tests from before K1.

## K1, step c: the code, all tests passing

The host now removes its key folder in a handler of the process's `exit` event (`host/harness.mjs`). No test was changed.

| | Count |
|---|---|
| tests | 48 |
| pass | 48 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 10 min 21 s |

After the run, the system's temporary folder held no `pi-keys-` folder made during it. The `pi-keys-` folders left there come from runs before the change. They were not removed by hand.

## W1, step b: the tests, before the code

Amendment W1 (SPEC, "Amendment W1") was committed alone in `88fd78e`. A separate test writer, an agent on the same model (Claude Opus 5.5), was given the text of W1 alone and told to read no other file. It wrote `test/w1.test.mjs`, 29 tests for T21, one per command, and did not run them. The tests are committed before `src/handlers/table.mjs` is changed.

This step runs only the classifier tests. Pi has no other test file of the table alone (`tools.test.mjs` drives whole sessions), so the run is the new file:

```
node --no-warnings --test harnesses/pi/test/w1.test.mjs
```

| | Count |
|---|---|
| tests | 29 |
| pass | 11 |
| fail | 18 |
| cancelled, skipped, todo | 0 |
| duration | 0.6 s |

The 18 that fail are the cases of T21 that expect `Unknown`, but one: ten by rule 3, seven by rule 2 and one by rule 1. Each fails the same way: the table answers `ShellRead`. The 11 that pass are the ten cases W1 leaves as they were, and `'rm' notes.txt`, which was already `Unknown` before W1: its program is the word `'rm'`, with its quotes, which is not in the table.

Before the amendment, the author ran dsh's five commands, and some quoted writing options, through this table as it was, with a scratch script outside the repository, to find the hole. No new code was written or run before these tests.

## W1, step c: the code, the classifier tests passing

`src/handlers/table.mjs` now refuses, before C5's rules, a command over 65,536 characters, one with a character outside 32 to 126, and one with a quote or a backslash; and it splits words on spaces only. No test was changed: `test/` is as committed in step b (`29cbb88`).

| | Count |
|---|---|
| tests | 29 |
| pass | 29 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 0.5 s |

## W1, step c: the full run

After dsh's full run ended, this harness's full tests ran once, alone, with no other test or check on the machine, from 05:12 to 05:20 (Pacific) on 2026-12-19:

```
node --no-warnings --test "harnesses/pi/test/*.test.mjs"
```

| | Count |
|---|---|
| tests | 77 |
| pass | 77 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 8 min 0 s |

The 77 are the 48 of K1's step c and the 29 of `w1.test.mjs`.

## After dsh's W2: the full run

dsh's amendment W2 changed dsh's table only; pi's code and tests are as at W1. After dsh's full run for W2 ended, this harness's full tests ran once, alone, from 05:53 to 06:00 (Pacific) on 2026-12-19:

| | Count |
|---|---|
| tests | 77 |
| pass | 77 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 6 min 40 s |

## W2, step b: the tests, before the code

Amendment W2 (SPEC, "Amendment W2"), which brings Pi onto dsh's W2 grammar, was committed alone in `5c4ca47`. A separate test writer, an agent on the same model (Claude Opus 5.5), was given the text of W2 alone. It wrote `test/w2.test.mjs`, 105 tests: 37 for T22a (`words`), 7 for T22b (`render`), 57 for T22c (the class rule by example, two calls through `classOf`, and T21's two changed cases), 3 for T22d (the generated cases), and one that checks the test file's own list of 29 outside characters. The signatures T22d uses are copied into the test file from W2.3. T22d's generator is mulberry32, seed `20261219`: 5,000 round-trip cases, then 1,000 with a character outside the alphabet, then 1,000 with an unlisted option. The writer checked its generator alone, in a scratch script, against a reader it wrote from W2.4.

As W2.6 asks, the same writer changed two cases of T21 in `test/w1.test.mjs`, and nothing else in that file: `cat /etc/passwd` and `grep -f/etc/passwd x` now expect `Unknown`, where they expected `ShellRead` by A6. This is the only change to an earlier test, made by the test writer from the amendment, before the code.

This step runs only the classifier tests:

```
node --no-warnings --test harnesses/pi/test/w1.test.mjs harnesses/pi/test/w2.test.mjs
```

| | Count |
|---|---|
| tests | 134 |
| pass | 58 |
| fail | 76 |
| cancelled, skipped, todo | 0 |
| duration | 2.3 s |

The 76 that fail: T21's two changed cases; the 37 of T22a and the 7 of T22b (`words` and `render` are not exported yet); 27 of T22c, the two changed T21 cases among them; and the 3 of T22d. The 58 that pass: T21's other 27 cases, 30 cases of T22c whose class the W1 table already gives, and the check of the outside list.

## W2, step c: the code, the classifier tests passing

`src/handlers/table.mjs` now has dsh's W2 code for the shell rule, word for word: `words`, `render`, `SIGNATURES`, the reading of W2.4 and `commandClass` on `words(text)`. `inside` and `classOf` are as before. C5's lists and W1's rules are gone from the code. No test was changed: `test/` is as committed in step b (`ff2befb`).

| | Count |
|---|---|
| tests | 134 |
| pass | 134 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 2.0 s |

T22d, seed `20261219`: 0 failing cases in 5,000 round trips, 1,000 outside characters and 1,000 unlisted options.

## W2, step c: the full run

Then this harness's full tests ran once, alone, with no other test or check on the machine, from 07:20 to 07:28 (Pacific) on 2026-12-19:

```
node --no-warnings --test "harnesses/pi/test/*.test.mjs"
```

| | Count |
|---|---|
| tests | 182 |
| pass | 182 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 8 min 36 s |

The 182 are the 77 of W1's full run and the 105 of `w2.test.mjs`. dsh's full tests ran after this run ended, not beside it.

## W3, step b: the tests, before the code

Amendment W3 (SPEC, "Amendment W3") was committed alone in `88ebfca`. A separate test writer, an agent on the same model (Claude Opus 5.5), was given W3's text, with dsh's W2.3 table and T28d's values, which W3.6 and W2.6 say are Pi's, and told not to read the code. It wrote `test/w3.test.mjs`, 31 tests for T23:

- 2 for T23a (the `Unknown` and the `ShellRead` examples);
- 27 for T23b: one that the table has 25 programs, one that `SIGNATURES` has exactly those, and one for each program;
- 2 for T23c (the 1,000 generated `find` argvs, and the 1,000 with one of W3.4's nine words added).

`find`'s row and each program's class are copied into the test file from the SPEC. From the code, it imports only `commandClass`, `commandClassIn`, `SIGNATURES` and `render`, through a namespace import, so the file loads before the code has the new exports. The same writer added T23's cases to the Rattle spike's corpus (see the spike's RUNS.md). The tests are committed before `src/handlers/table.mjs` is changed.

The classifier tests then ran once, alone, at 08:10 (Pacific) on 2026-12-20:

```
node --no-warnings --test harnesses/pi/test/w1.test.mjs harnesses/pi/test/w2.test.mjs harnesses/pi/test/w3.test.mjs
```

| | Count |
|---|---|
| tests | 165 |
| pass | 140 |
| fail | 25 |
| cancelled, skipped, todo | 0 |
| duration | 1.2 s |

- **The 25 that fail** are T23b's per-program tests. Each fails with "W3.3: src/handlers/table.mjs does not export the function commandClassIn".
- **The 148 that pass** are the 134 of W2's step c, and 6 of T23: both of T23a, T23b's two table checks, and both of T23c (0 of 1,000 and 0 of 1,000 cases failed, seed `20261219`).
- **Why T23a and T23c pass before the code.** W3 changes no command's class (W3.5).

## W3, step c: the code, the classifier tests passing

`src/handlers/table.mjs` has the same change as dsh's: `find`'s row in `SIGNATURES`, `commandClassIn`, and no `find` rule outside the table. No test was changed: `test/` is as committed in step b (`d23c1a7`). The old and the new table gave the same class for all 1,407,723 commands of dsh's check (see dsh's TESTRUNS.md), run on pi's table too.

The classifier tests then ran once, alone, at 08:12 (Pacific) on 2026-12-20, with the command of step b:

| | Count |
|---|---|
| tests | 165 |
| pass | 165 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 1.4 s |

## W3, step c: the full run

Then this harness's full tests ran once, alone, after dsh's full run ended, from 08:29:11 to 08:35:24 (Pacific) on 2026-12-20:

```
node --no-warnings --test "harnesses/pi/test/*.test.mjs"
```

| | Count |
|---|---|
| tests | 213 |
| pass | 213 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 6 min 12 s |

The 213 are the 182 of W2's full run and the 31 of `w3.test.mjs`. T22d passed on its 5,000, 1,000 and 1,000 cases, seed `20261219`, and T23c failed 0 of 1,000 and 0 of 1,000.

## Glossary

| Term | Meaning |
|---|---|
| **Key folder** | The temporary folder the host makes at import for the run's keys and keyring anchors. |
| **Rule 7a** | The SPEC first, then tests by a separate writer, then the code, each its own commit. |
