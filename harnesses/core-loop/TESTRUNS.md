# core-loop: test runs

This record starts with amendment K1 (SPEC, "Amendment K1: the key folder"). Earlier runs of this harness are not recorded here.

## K1, step b: the test T16, before the code

A separate test writer, an agent on the same model, was given the text of amendment K1 alone. It read only that text, for core-loop and for pi, and wrote `test/keys.test.mjs`: four tests, one for each way to exit. It did not run them. They are committed before the host is changed.

**Run: not made, and not recorded.** No run of T16 was made before the code. At that time the owner was running core-loop's tests on this machine, and asked that nothing else run beside them. The code (step c) was committed before the machine was free. So this record does not show T16 failing on the old host. The nearest evidence is pi's T20, the same four tests written by the same writer from the same text: on pi's host before the change, its 4 tests failed and the other 44 passed (`harnesses/pi/TESTRUNS.md`).

## K1, step c: the code

The host now removes its key folder in a handler of the process's `exit` event (`host/harness.mjs`), the same change as pi's. No test was changed.

**Run 1, 2026-12-18.** `node --no-warnings --test "harnesses/core-loop/test/*.test.mjs"`, from the repository root, at commit 37ded55. It ran alone: no other test or check of this job ran beside it.

| | |
|---|---|
| Result | 24 tests: 24 pass, 0 fail, 0 cancelled, 0 skipped |
| Of which T16 | its 4 tests pass: normal end, `process.exit(3)`, an uncaught error, an unhandled rejection |
| Duration | 121.0 s (2 min 1 s) |
| poly | v1.8.0, the checkout at `v1.8.0-1-gd9887d5a`: the tag and one commit that changes only `STATUS.md` |
| Node | v24.12.0 |
| OS | Windows 11 Pro (10.0.26300) |

No test was changed. The check in T1 is `CLEAN`; its counts are in the README ("On poly v1.8.0").

## Glossary

| Term | Meaning |
|---|---|
| **Key folder** | The temporary folder the host makes at import for the run's keys and keyring anchors. |
| **Rule 7a** | The SPEC first, then tests by a separate writer, then the code, each its own commit. |
