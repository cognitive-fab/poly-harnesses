# native: the harness native to poly, checked

Harness 8 of polyness (H6 of the plan). It is not a rebuild of another product: it keeps what the seven harnesses before it showed, and states its rules as properties from the start. The specification is [SPEC.md](SPEC.md). The tests were written from it alone by a separate writer (rule 7a), and the runs are in [TESTRUNS.md](TESTRUNS.md).

**It needs poly v1.8.1.** v1.8.1 holds S598, poly's fix that checks a used module with its own price tables. Plain v1.8.0 refuses this project with `PL1001`, because the session's module uses the child's module, whose decision is priced. Point `POLY_REPO` at a build of v1.8.1 (see "Running it"). The runs before v1.8.1 were on v1.8.0 plus S598 (commit `5e829f78`).

It models five parts of a coding agent:

1. the loop: a session of at most 4 model calls under a cap of 0.25 USD per run, the answer read by the host, a cut-off answer re-prompted once, and the model's abstention typed by the language;
2. tools as classes: a certified classifier gives each call a class, and each class is its own effect kind with its own rule in a signed policy;
3. the context as a declaration: a fixed prefix (the prompt, the tool line, the project's `AGENTS.md`, the adopted entries), the task, and a transcript in which every tool output was scanned for credentials first;
4. one subagent, in its own module, trust scope, signed policy and cap of 0.10 USD per run, with narrowed grants and a stop that reaches it;
5. learning and compaction: a `Review` that proposes what to remember and publishes only on a person's signed `Sign`, and a `Window` that summarises only when it pays or at the limit.

## What is here

| Path | What it is |
|---|---|
| `poly.json` | The project: four modules (`native`, its policy, `native_child`, its policy) and five handler files. |
| `src/native.poly` | Module `native`: the machines `Session`, `Review` and `Window`; their decisions and effects; the budgets `session` (0.25), `review` (0.20) and `window` (0.10). |
| `src/native.policy.poly` | The policy of scope `native`, one rule for each effect kind. |
| `src/native_child.poly` | Module `native_child`: the machine `Child`, its decision and effects, and its budget `child` (0.10). |
| `src/native_child.policy.poly` | The policy of scope `native_child`: the child reads, and never writes. |
| `src/handlers/table.mjs` | The tool registry and the classifier table: dsh's path rule and Pi's command table with dsh's argument rule. |
| `src/handlers/classify.mjs` | The classifier: reads a call and gives its class. |
| `src/handlers/tools.mjs` | The tool handlers: each runs its one declared command or address. |
| `src/handlers/scan.mjs`, `output.mjs` | The credential scan, and the steps that keep or redact a tool's output. |
| `src/handlers/review.mjs`, `window.mjs` | The review's store steps, and the window's measure and compaction. |
| `src/prompt/system.md` | The system prompt, under 4,000 characters. |
| `src/prices/main.json` | Pi's placeholder price table. |
| `host/harness.mjs` | The test host: `poly check` and the seeded faults, admission with keys made for the run, the answer reader, the window's driver, an in-memory workspace in place of the container. |
| `test/` | Nine files by a separate writer, from the SPEC alone: 37 top-level tests and 225 subtests. |

## The gate's rules

| A tool call | Its effect | The session's gate | The child's gate |
|---|---|---|---|
| `read` inside the workspace | `fs.read` | allowed | allowed |
| `glob`, `grep` inside | `fs.search` | allowed | allowed |
| `write`, `edit` inside | `fs.write` | escalated; allowed only under a signed rule | denied |
| a read-only command (`ls`, `cat`, `git diff`, ...) | `shell.read` | allowed | allowed |
| a changing command (`mkdir`, `npm test`, ...) | `shell.write` | escalated | denied |
| a destroying command (`rm`, `git push`, ...) | `shell.destroy` (irreversible) | escalated | denied |
| any file tool on a path outside | `fs.outside` | denied | denied |
| an unknown tool, a command outside the table, a call that cannot be read | `tool.unknown` | denied | denied |
| a second `subagent` | `tool.unlisted` | denied | denied |
| `web_fetch`, `web_search` | `web.access` | escalated; denied in the variant `offline` | `tool.unlisted`, denied |
| `subagent` | `agent.spawn` | allowed; the child gets narrowed grants | `tool.unlisted`, denied |
| publishing an entry the review proposed | `review.publish` | denied unless the step's claims are a verified person's | |

A child's write or changing command is refused twice: by its grants at run time (`outside-mandate`, before any policy), then by its own policy. No rule allows "the rest", and a test checks that every effect kind of the program has a rule.

## What is checked, and how

`poly check` on the project, with poly v1.8.1, is `CLEAN`. It explores:

| Machine | States explored |
|---|---|
| `Session` | 4,377 |
| `Review` | 1,173 |
| `Window` | 396 |
| `Child` | 86 |
| each of the four budgets | 96 |

It proves 82 properties by name: 23 of `Session`, 14 of `Child`, 5 of `Review`, 4 of `Window`, 7 of each of the four budgets, and 8 policy `never` statements (v1.8 lists each, S591). Of the 44 rules of the SPEC, 23 are proved, 15 tested and 6 out of scope.

**Proved** (R1 to R10, R13, R16, R17, R20, R22, R25 to R29, R32 to R34):

- the session makes at most 4 model calls and the child at most 2; every started session and child ends, under weak fairness; a final answer, an abstention and a cut-off answer run nothing, and a cut-off is re-prompted at most once;
- a stopped session has a reason, and a done one ended on a final answer;
- a call reserves inside its cap and the cap is never passed, for each of the four budgets; a cap below one call's reservation is refused (`PL6845`);
- each tool effect comes only from its own class, and the classifier is called only after a tool answer, for the session and the child;
- no outside path, unknown tool or unlisted tool is ever allowed, in either scope; the child never writes;
- the prefix never changes once set; a flagged output is never kept as it is, a clean one never redacted, and every tool output is scanned; for the session, before its next model call (for the child, that order is not yet a property of its own: see the open points below);
- a child holds no grant its parent lacks (`PL6848`), and stopping the session stops its child (`PL5106`, and `PL2201` for a stop that sets nothing);
- a session spawns at most one child;
- an entry is published only by a person's `Sign`, after it was proposed, at most once, and never without a verified person's claims; a review always comes to rest;
- a compaction starts only at a finished step or at the limit, below the limit only when it pays, and at the limit once before an overflow.

**Seeded faults.** 57 one-line edits (S1 to S57 of the SPEC), each of a tagged line in a copy of the project. The check must refuse each, naming the property or rule the SPEC gives for it.

**Tested** (R11, R12, R14, R15, R18, R19, R21, R30, R31, R35, R38 to R40, R42, R43): that a write, a changing command and a web call run only after a signed approval, as one decision with its history; that the cached prefix is the same on every turn and every part is clean; the scan's coverage of each secret and encoding; that only the scan can read a secret; the child's denied writes; that a later session reads only signed entries; that no tool can write them; that no session model call runs while the window compacts; replay of every session from its journal, and each model request rebuilt from it; every seed refused; the offline variant; the answer reader.

**The test runs** (TESTRUNS.md): 262 tests (37 top-level, 225 subtests), all pass on poly v1.8.1 (run 5, 4 h 13 min). Before v1.8.1, run 3 ran every file and passed all but T15, T29 and T32, which read the SPEC's list of the questions asked otherwise than it defines it. Amendment N4 made the text clear, a separate writer corrected those three tests, and run 4 ran their three files again: 101 of 101 pass. All 57 seeds are refused, each naming what the SPEC says.

**Out of scope** (R23, R24, R36, R37, R41, R44): cancelling a call in flight at the child; a cap across a session and its child, review and window; a gateway; figures from a live run; and a person's approval of an abstention, which the policy engine refuses (`approval-unmatched`), so an abstention ends the session after the timeout.

**Open points.** R17 says every tool output is scanned before the next model call, the child's included, but the child has no property like the session's `next-after-store`; one was proposed with its seed, and waits for the owner.

## What poly could not express

Each is a named assumption of the SPEC, tied to a gap of the plan:

- **The answer's kind is read by the host (A1, G4).** Only abstention is typed in v1.8.
- **The classifier is the trust (A2, G2).** A policy cannot read a path or a command; the class comes from a certified table, which is tested, not proved.
- **The context is declared here, not in poly (A3, G6).** The host builds it to the SPEC's declaration, and the tests check it.
- **Approval before a write is tested, not proved (A4, G3).** A policy `never` counts an approved escalation as an allow.
- **The host starts the review and drives the window (A5, A9, G9).** The session, the review and the window are checked alone, not together.
- **A later session reads adopted entries from the store (A6, G11).** No record binds an entry's digest yet.
- **The container is the boundary (A7, G15).** A text classifier reads a command's text, not the world it runs in. The tests use an in-memory workspace with no links and no programs.
- **The scan knows the shapes and encodings it lists (A8).**
- **A stop does not cancel work in flight (A10, G5).** Its late completion is refused.
- **Each helper has its own cap (A11, G7).** The child, the review and the window are not counted against the session's cap. The child's cap could be shared only from inside the session's module, which would give up its own trust scope.
- **Grants are read from the spawn that starts a machine (A12, G8).** With one level of children this changes nothing.
- **The web call is held only by its method (C4, N4).** The web effect is of class `none`, which poly holds to `GET` and `HEAD`; a `POST` is refused (`PL6412`). So the call travels in a request header of a `GET`. poly sees only the method, so this does not prove that the server changes nothing. The address is a placeholder, and every web call waits for a person's approval, or is denied in the variant `offline`.

## Running it

Build poly v1.8.1 (tag `v1.8.1`, commit `5a2e88ec`) in a folder of its own (for example a git worktree of the poly repository), with `npm ci` and `npm run build`. Then, from the repository root:

```
POLY_REPO=<that folder> node --no-warnings --test --test-concurrency=1 "harnesses/native/test/*.test.mjs"
```

No model is called and no key is read. Admission runs a full check of the project, about 7 minutes and 1 GB, so each session test takes minutes. T2 checks all 57 seeds, by default 6 at a time (`POLY_CHECKS` sets how many), and takes hours; give the machine nothing else heavy while it runs. `--test-concurrency=1` runs one file at a time, so the checks of two files never overlap; the whole run took 4 h 13 min on v1.8.1 (3 h 18 min on S598).

## Where each part comes from

From this project's harnesses: core-loop and dsh (the loop, the answer reader, the budget), pi and dsh (the classifier and the command table), codex and claude-code (the fixed prefix), claude-code and dsh (the subagent in its own scope, narrowed grants), hermes (the review and the person's signature). From poly's example harness E3: the credential scan, the compaction rules, the offline variant and the seeds for each proved rule.

## Glossary

| Term | Meaning |
|---|---|
| **Abstention** | A model's answer that it cannot decide, typed by poly v1.8 (S593); the runtime escalates it to a person. |
| **Budget** | A cap in USD per run on a machine's model calls, checked by poly's budget machine. |
| **Child** | The one subagent a session may spawn: a smaller session in its own module, trust scope and cap, that reads and never writes. |
| **Class** | The classifier's answer for one tool call; each class is one effect kind. |
| **Container** | The process boundary a real host runs commands in, with the workspace as its only mount. |
| **Escalation** | A gate outcome that holds an effect until a person approves it. |
| **Gate** | The runtime's policy check before every effect. |
| **Grants** | The effect kinds a child may propose, fixed at its spawn. |
| **Journal** | poly's append-only record of every step, verdict and effect of an instance. |
| **Prefix** | The fixed first part of every model request of a session: the prompt, the tool line, `AGENTS.md` and the adopted entries. |
| **Review** | The machine that judges a finished session, drafts an entry and proposes it; only a person's signed `Sign` publishes it. |
| **S598** | poly's fix that checks a used module with its own price tables; poly v1.8.1 holds it. |
| **Seeded fault** | A one-line edit that breaks one rule; the check must refuse it, naming that rule. |
| **Trust scope** | The module a machine belongs to, with its own signed policy. |
| **Window** | The machine that measures the transcript and compacts it with a summary. |
