# dsh: test runs (rule 7a)

Each run is of this harness's tests only:

```
node --no-warnings --test "harnesses/dsh/test/*.test.mjs"
```

Node v24.12.0 on Windows 11, poly v1.8.0 built at its default place.

## Run 1: the tests alone, before any code

The test writer was a separate agent on the same model. It was given `SPEC.md` alone and wrote three files: `check.test.mjs` (T1 to T3), `classifier.test.mjs` (T5, and the static parts of T14 to T16) and `runtime.test.mjs` (T4, T6 to T23, with T24 to T26 as subtests of each session). The tests were committed alone, with this record, before `host/harness.mjs` or any module existed.

| | Count |
|---|---|
| tests | 76 |
| pass | 0 |
| fail | 76 |
| cancelled, skipped, todo | 0 |
| duration | 3.6 s |

Every test fails the same way: `ERR_MODULE_NOT_FOUND` for `harnesses/dsh/host/harness.mjs`, which does not exist yet. The 76 are the 69 top-level tests and the seven seed subtests of T2. The T24 to T26 subtests run only after a session closes, so none of them ran.

## Run 2: the code, all tests passing

The code is `poly.json`, `src/` (the two modules, the handlers, the prices and the prompt) and `host/harness.mjs`. No test was changed: `test/` is as committed in step b.

| | Count |
|---|---|
| tests | 226 |
| pass | 226 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 29 min 42 s |

By file:

- `check.test.mjs`: 10 (T1, T3, and T2 with its seven seed subtests). T1 to T3 run nine `poly check`s at once, about 18 minutes each. S6 is refused in 29 s, before the model check.
- `classifier.test.mjs`: 9.
- `runtime.test.mjs`: 207: the 57 top-level tests, and T24, T25 and T26 as subtests of each of the 50 sessions they drive.

The same day, `poly check` on `harnesses/dsh` alone was CLEAN in 4 min 23 s. pi's tests, run beside these with no change to pi, passed 44 of 44 on poly v1.8.0.

## What came before the tests: the prototypes

Before the SPEC was written, the author wrote prototypes of the modules to learn whether poly v1.8 could check this design at all, and in how many states. The facts:

- **Where.** In a scratch folder of the author's session, outside the repository: `dshproto/`, then `proto2/` to `proto5/`, and three edited copies of `proto5/` (`p5s6/`, `p5s7/`, `p5swap/`) to try seeds S6 and S7 and the provider swap. Each held `poly.json`, `src/dsh.poly`, `src/dsh.policy.poly`, the price table and stub handlers. None of them was ever in the repository.
- **When.** The files were written from 05:06 to 06:09, and the last `poly check` of `proto5/` ended at 06:19, all on 2026-12-17 (times are Pacific). SPEC.md was committed at 06:25 (`2faf696`). The tests were committed at 06:47 (`f8fea3b`). So every prototype was written before the SPEC and before the tests.
- **What the prototypes shaped.** What the SPEC says about states, about the session keeping neither the answer nor the call, about dropping the re-prompt, about `PL6848`, `PL5106` and `PL1201`, and about a check taking several minutes was learned from them.
- **What the code took from them.** The two modules of step c are `proto5/`'s, with comments, the seed tags, and the full list of effects in `final-ends`. Compared with `proto5/` with comments removed, the committed modules differ only in `final-ends`. The prototypes' handlers were stubs: a one-line table that gave every call `Unknown`, a classifier that gave the class alone, and tool handlers that each ran one command. The table, the classifier, the tool handlers and the host of step c were written after the tests.
- **Did the test writer see them? No.** The test writer was a separate agent. Its instructions were to read exactly one file, SPEC.md, and no other file. Its own record shows one file read, SPEC.md. Every other step it took was a write or an edit of its three test files, or a shell command run in `harnesses/dsh/test/`: a syntax check of the files, a search of them for dashes and banned words, a count of their tests, a listing of the folder, and one `git status` of the repository. It never listed, searched or opened the scratch folder, and its record does not name it. It could have opened the folder, as its tools were not limited to `harnesses/dsh`. Its instructions and its record show that it did not.
- **What this means for rule 7a.** The tests were written from the SPEC alone. But the author of the SPEC and the code knew, before writing the SPEC, that a design like this one checks CLEAN. So the SPEC was written to fit what poly could check. The tests were not written to fit the code.

## W1, step b: the tests, before the code

Amendment W1 (SPEC, "Amendment W1") was committed alone in `88fd78e`. A separate test writer, an agent on the same model (Claude Opus 5.5), was given the text of W1 alone and told to read no other file. It wrote `test/w1.test.mjs`, 33 tests for T27, one per command or call, and did not run them. The tests are committed before `src/handlers/table.mjs` is changed.

This step runs only the classifier tests:

```
node --no-warnings --test harnesses/dsh/test/classifier.test.mjs harnesses/dsh/test/w1.test.mjs
```

| | Count |
|---|---|
| tests | 42 |
| pass | 17 |
| fail | 25 |
| cancelled, skipped, todo | 0 |
| duration | 0.9 s |

The 25 that fail are every case of T27 that expects `Unknown`: ten by rule 3, six by rule 4, seven by rule 2, one by rule 1, and the call `cat '/etc/passwd'` through `classOf`. Each fails the same way: the table answers `ShellRead`. The 17 that pass are the nine tests of `classifier.test.mjs` from before W1, and the eight cases of T27 that W1 leaves as they were (`cat notes.txt` and the others).

Two notes on the tests. W1's T27 lists `grep -f/etc/passwd x` and `grep -rf../x y` among "the five commands" under rule 3, though they hold no quote or backslash; the writer tested each once, under rule 4, which is the rule that applies. T27 does not list `mkdir out`, so it has no test here.

Before the amendment, the author ran the five commands, and some quoted writing options, through the table as it was, with a scratch script outside the repository, to find the hole. No new code was written or run before these tests.

## W1, step c: the code, the classifier tests passing

`src/handlers/table.mjs` now refuses, before C11's rules, a command over 65,536 characters, one with a character outside 32 to 126, and one with a quote or a backslash; it splits words on spaces only; and it adds rule 4, a short option word with an outside path attached from its second character on. No test was changed: `test/` is as committed in step b (`29cbb88`).

| | Count |
|---|---|
| tests | 42 |
| pass | 42 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 0.9 s |

## W1, step c: the full runs

Then this harness's full tests ran once, alone, with no other test or check on the machine, from 04:37 to 05:12 (Pacific) on 2026-12-19:

```
node --no-warnings --test "harnesses/dsh/test/*.test.mjs"
```

| | Count |
|---|---|
| tests | 259 |
| pass | 259 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 34 min 42 s |

The 259 are the 226 of Run 2 and the 33 of `w1.test.mjs`. pi's full tests ran after this run ended, not beside it.

## W2, step b: the tests, before the code

Amendment W2 (SPEC, "Amendment W2") was committed alone in `ca2d961`. A separate test writer, an agent on the same model (Claude Opus 5.5), was given the text of W2 alone and told to read no other file. It wrote `test/w2.test.mjs`, 100 tests for T28: 37 for T28a (`words`), 7 for T28b (`render`), 53 for T28c (the class rule, by example) and 3 for T28d (the generated cases). The signatures T28d uses are copied into the test file from W2.3; nothing is imported from the code but the four functions under test. The writer checked its generator alone, in a scratch script that imports no file of the repository, against a reader it wrote from W2.4. It did not run the tests against the code. The tests are committed before `src/handlers/table.mjs` or `host/harness.mjs` is changed.

T28d's generator is mulberry32, seed `20261219`, each of its three tests starting its own: 5,000 round-trip cases, 1,000 cases with a character outside the alphabet, and 1,000 cases with an option no signature lists.

This step runs only the classifier tests:

```
node --no-warnings --test harnesses/dsh/test/classifier.test.mjs harnesses/dsh/test/w1.test.mjs harnesses/dsh/test/w2.test.mjs
```

| | Count |
|---|---|
| tests | 142 |
| pass | 70 |
| fail | 72 |
| cancelled, skipped, todo | 0 |
| duration | 1.6 s |

The 72 that fail are all of T28: the 37 of T28a and the 7 of T28b (`words` and `render` are not exported yet: `words is not a function`), 25 of T28c, and the 3 of T28d (5,000 of 5,000, 1,000 of 1,000 and 622 of 1,000 cases failed). The 70 that pass are the 42 classifier tests of W1's step c, and 28 cases of T28c whose class the W1 table already gives: for example `rm /etc/x` (`Unknown` by C11's argument rule) and `ls -la src` (`ShellRead`).

## W2, step c: the code, the classifier tests passing

`src/handlers/table.mjs` now has `words`, `render`, the signatures of W2.3 and the reading of W2.4; `commandClass` is computed on `words(text)`. C11's lists and W1's rules are gone from the code; each follows from the language or the signatures. `host/harness.mjs` re-exports `words` and `render`. No test was changed: `test/` is as committed in step b (`3bc8190`).

| | Count |
|---|---|
| tests | 142 |
| pass | 142 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 1.3 s |

T28d, seed `20261219`: 0 of 5,000 round-trip cases failed (their expected classes: 1,249 `Unknown`, 1,895 `ShellRead`, 1,268 `ShellWrite`, 588 `ShellDestroy`), 0 of 1,000 with a character outside the alphabet, and 0 of 1,000 with an unlisted option.

## W2, step c: the full runs

Then this harness's full tests ran once, alone, with no other test or check on the machine, from 05:39 to 05:53 (Pacific) on 2026-12-19:

```
node --no-warnings --test "harnesses/dsh/test/*.test.mjs"
```

| | Count |
|---|---|
| tests | 359 |
| pass | 359 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 14 min 19 s |

The 359 are the 259 of W1's full run and the 100 of `w2.test.mjs`; T28d failed 0 of 5,000, 0 of 1,000 and 0 of 1,000 cases, seed `20261219`. The run took less than half the time of W1's full run (34 min 42 s) with the same check tests; the record does not show why. pi's full tests ran after this run ended, not beside it.

## After pi's W2: the full run

pi's amendment W2 copied dsh's shell rule into pi's own table; dsh's code and tests are unchanged. To show that nothing shared broke, after pi's full run ended this harness's full tests ran once, alone, from 07:28 to 07:52 (Pacific) on 2026-12-19:

| | Count |
|---|---|
| tests | 359 |
| pass | 359 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 23 min 25 s |

T28d failed 0 of 5,000, 0 of 1,000 and 0 of 1,000 cases, seed `20261219`.

## W3, step b: the tests, before the code

Amendment W3 (SPEC, "Amendment W3") was committed alone in `88ebfca`. A separate test writer, an agent on the same model (Claude Opus 5.5), was given W3's text, with W2.3's table and T28d's values that W3 refers to, and told not to read the code. It wrote `test/w3.test.mjs`, 31 tests for T29:

- 2 for T29a (the `Unknown` and the `ShellRead` examples);
- 27 for T29b: one that the table has 25 programs, one that `SIGNATURES` has exactly those, and one for each program;
- 2 for T29c (the 1,000 generated `find` argvs, and the 1,000 with one of W3.4's nine words added).

`find`'s row and each program's class are copied into the test file from the SPEC. From the code, it imports only `commandClass`, `commandClassIn`, `SIGNATURES` and `render`, through a namespace import, so the file loads before the code has the new exports. The same writer added W3's cases to the Rattle spike's corpus (see the spike's RUNS.md). The tests are committed before `src/handlers/table.mjs` is changed.

The classifier tests then ran once, alone, at 08:10 (Pacific) on 2026-12-20:

```
node --no-warnings --test harnesses/dsh/test/classifier.test.mjs harnesses/dsh/test/w1.test.mjs harnesses/dsh/test/w2.test.mjs harnesses/dsh/test/w3.test.mjs
```

| | Count |
|---|---|
| tests | 173 |
| pass | 148 |
| fail | 25 |
| cancelled, skipped, todo | 0 |
| duration | 1.9 s |

- **The 25 that fail** are T29b's per-program tests. Each fails with "W3.3: src/handlers/table.mjs does not export the function commandClassIn".
- **The 148 that pass** are the 142 of W2's step c, and 6 of T29: both of T29a, T29b's two table checks, and both of T29c (0 of 1,000 and 0 of 1,000 cases failed, seed `20261219`).
- **Why T29a and T29c pass before the code.** W3 changes no command's class (W3.5).

## W3, step c: the code, the classifier tests passing

`src/handlers/table.mjs` now has `find`'s row in `SIGNATURES` (option words `whole`, operands `FILE* first`), and `commandClassIn(signatures, text)`; `commandClass` is it on `SIGNATURES`. `FIND_PRIMARIES` and `readFind` are gone: a class comes from a row alone (W3.3). No test was changed: `test/` is as committed in step b (`d23c1a7`).

Before the tests, the old and the new `table.mjs` were run side by side on 1,407,723 commands: the corpus's 30,892 bash texts, and every `find` command of up to 4 words over 34 edge words (`-delete`, `-exec`, `-name`, `-newer`, `/etc`, `..`, `{}`, `;` and others). They gave the same class for every one. So `find`'s behaviour does not change (W3.5).

The classifier tests then ran once, alone, at 08:12 (Pacific) on 2026-12-20, with the command of step b:

| | Count |
|---|---|
| tests | 173 |
| pass | 173 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 1.5 s |

T28d, seed `20261219`: 0 of 5,000, 0 of 1,000 and 0 of 1,000 cases failed. T29c: 0 of 1,000 and 0 of 1,000.

## W3, step c: the full runs

Then this harness's full tests ran once, alone, from 08:15:57 to 08:29:11 (Pacific) on 2026-12-20:

```
node --no-warnings --test "harnesses/dsh/test/*.test.mjs"
```

| | Count |
|---|---|
| tests | 390 |
| pass | 390 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 13 min 14 s |

The 390 are the 359 of W2's full run and the 31 of `w3.test.mjs`. T28d failed 0 of 5,000, 0 of 1,000 and 0 of 1,000 cases, and T29c 0 of 1,000 and 0 of 1,000, seed `20261219`. pi's full tests ran after this run ended, not beside it.

## R1, step b: the tests, before the code

Amendment R1 (SPEC, "Amendment R1") was committed alone in `eb0ab56`. A separate test writer, an agent on the same model (Claude Opus 5.5), was given R1's text, C4 and C12, the existing tests for their conventions, and the corpus's line format, and told not to read the code. It wrote two files for T30:

- `test/r1.test.mjs`, 13 tests: T30a (1), T30b (5, one per part), T30d (4), T30e (2), T30f (1);
- `test/r1-corpus.test.mjs`, 1 test: T30c, the whole corpus through the binary.

They import the host and `table.mjs` through namespace or lazy imports, so the files load before the code has the new exports. A review of the first draft found that T30e's comment stripper also cut the text after `//` inside a string; the writer replaced it with a small tokenizer before any test was committed. The tests are committed before any code of R1.

The binary was at R1.3's default place (`spikes/rattle-classifier/bin/dsh_classify`, SHA-256 `5ea7f0ca...d565`), with `DSH_CLASSIFIER_DISTRO=rattle`, so the failures below are "no code", not "no binary". Each file then ran once, alone, on 2026-12-20: `r1-corpus.test.mjs` at 10:29, and `r1.test.mjs`, after the writer's fix, from 10:30:17 to 10:34:05 (Pacific):

```
node --no-warnings --test harnesses/dsh/test/r1.test.mjs
node --no-warnings --test harnesses/dsh/test/r1-corpus.test.mjs
```

| | `r1.test.mjs` | `r1-corpus.test.mjs` |
|---|---|---|
| tests | 13 | 1 |
| pass | 2 | 0 |
| fail | 11 | 1 |
| cancelled, skipped, todo | 0 | 0 |
| duration | 3 min 47 s | 0.5 s |

- **The 12 that fail** each fail on what R1 adds: "R1.6: host/harness.mjs does not export CLASSIFIER_SHA256" (or `runClassifier`, `classifyCall`), "R1.2: src/handlers/table.mjs does not export classWith", "classify block 1 lacks labels { read:store, exec }" in `src/dsh.poly`, and "classify.mjs does not name classWith".
- **The 2 that pass** are T30b's parts 4 and 5. Part 4: a tool that needs no class from text runs whatever the binary. Part 5: with the right binary the session runs `read` and `bash ls`, which the JavaScript classifier also allows. Part 4's 3 min 45 s is the first session of the run, which waits for the module's admission (`poly check`).

## R1, step c: the code, the classifier tests passing

The code of R1: both `classify` effects in `src/dsh.poly` gain `exec` and `targets { exec: ["dsh-classify"] }`; `table.mjs` gains `classWith`; `classify.mjs` calls it with `exec.run("dsh-classify", ...)`; `host/harness.mjs` gains `CLASSIFIER_SHA256`, `runClassifier`, `classifyCall`, the `classifier` option and the `dsh-classify` transport. No test was changed. The binary was at R1.3's default place, SHA-256 `5ea7f0ca...d565`, with `DSH_CLASSIFIER_DISTRO=rattle`, on Node v24.12.0.

The classifier tests with R1's then ran once, alone, from 10:36:29 to 10:40:25 (Pacific) on 2026-12-20:

```
node --no-warnings --test harnesses/dsh/test/classifier.test.mjs harnesses/dsh/test/w1.test.mjs harnesses/dsh/test/w2.test.mjs harnesses/dsh/test/w3.test.mjs harnesses/dsh/test/r1.test.mjs
```

| | Count |
|---|---|
| tests | 186 |
| pass | 186 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 3 min 56 s |

The 186 are W3's 173 and the 13 of `r1.test.mjs`. T28d failed 0 of 5,000, 0 of 1,000 and 0 of 1,000 cases, and T29c 0 of 1,000 and 0 of 1,000, seed `20261219`.

## R1, step c: the full runs

**First, all eight files together**, once, alone, from 10:40:33 to 11:49:05:

```
node --no-warnings --test "harnesses/dsh/test/*.test.mjs"
```

| | Count |
|---|---|
| tests | 401 |
| pass | 399 |
| fail | 0 |
| cancelled | 2 |
| skipped, todo | 0 |
| duration | 68 min 31 s |

- **T30c passed**: 38,354 entries, 0 that differ, in 68 min 29 s. The binary's answers, by call: `ReadInside` 3,608, `Outside` 89, `ShellRead` 9,215, `ShellWrite` 4,119, `ShellDestroy` 2,416, `Unknown` 18,907.
- **2 were cancelled** by their 600-second limit: T30b part 2 (after 1,416 s) and T21's `writes-allowed` session (after 682 s). Each is the first session of a policy or classifier setting, so it waits for admission, which runs a full `poly check`. Node ran the eight files at once, and T30c kept 8 runs of `wsl.exe` going for the whole hour, so the checks ran far slower than alone (T30b part 4 waited 3 min 45 s at step b). With T21 cancelled, its three subtests did not run, so 401 tests, not 404.

**Then the seven files but `r1-corpus.test.mjs`**, once, alone, from 11:49:44 to 12:03:19:

```
node --no-warnings --test harnesses/dsh/test/check.test.mjs harnesses/dsh/test/classifier.test.mjs harnesses/dsh/test/r1.test.mjs harnesses/dsh/test/runtime.test.mjs harnesses/dsh/test/w1.test.mjs harnesses/dsh/test/w2.test.mjs harnesses/dsh/test/w3.test.mjs
```

| | Count |
|---|---|
| tests | 403 |
| pass | 403 |
| fail | 0 |
| cancelled, skipped, todo | 0 |
| duration | 13 min 33 s |

The 403 are W3's 390 and the 13 of `r1.test.mjs`. With T30c from the first run, all 404 of dsh's tests pass. T28d and T29c failed 0 of every count, seed `20261219`. The README now runs `r1-corpus.test.mjs` on its own, after the others.

**The spike's runner (E2)** then ran once, alone, in the `rattle` distro, from 12:03:33 to 12:04:39, on the same binary (`5ea7f0ca...d565`), the corpus (`145f7f7d...40ab`, `build.mjs --check` passing just before) and R1's `table.mjs` (`26934571...0c9b`): "no differences in 38354 entries", exit code 0. See the spike's RUNS.md.
