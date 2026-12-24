# agensh: Agensh's cooperation protocol, checked

Harness 9 of polyness. It rebuilds the cooperation protocol of Agensh (Microsoft Research, MIT licence, version 1.5) from its public documents only. No source file of Agensh was opened. The documents read are listed below. The specification is [SPEC.md](SPEC.md). The tests were written from it alone by a separate writer (rule 7a), and the runs are in [TESTRUNS.md](TESTRUNS.md).

**It needs poly v1.8.1.** Plain v1.8.0 refuses the module with `PL2501`, a fault of poly's own: two of poly's effect checkers disagreed on a step that only sends a message. poly fixed it in S599, on top of S598, and v1.8.1 holds both. Point `POLY_REPO` at a build of v1.8.1 (tag `v1.8.1`, commit `5a2e88ec`). The runs before v1.8.1 were on v1.8.0 plus S598 and S599 (commit `d6ae2d6e`), and TESTRUNS.md records them.

Agensh is a team of equal coding agents with no central orchestrator. Each worker gathers context, claims a sub-task, does the work, verifies it and merges it, then repeats. Workers share a Gitea repository, a Mattermost channel with direct messages, and a board of short notes. This rebuild keeps that shape and models the protocol as machines, so that the properties of a team can be checked:

1. the worker's loop: core-loop's session, with Pi's classifier and command table, a bound of 4 model calls and a budget of 0.25 USD per session;
2. the sub-task, a machine that holds its own claim, its own verification and its own merge;
3. the worker, a machine that holds at most one sub-task and waits on at most one claim;
4. the configuration `pair`: one sub-task and two workers, with every request in any order and every message in any arrival order;
5. the shared services (Gitea, Mattermost, the board) as gated effects, with the author's slot set by the runtime, not by the model;
6. the scan of every tool output for known secrets, before the model sees it;
7. the lifecycle: retire, and a fresh worker in the slot, but none in the last 15 minutes;
8. the run's deadline and the team's spending cap.

## A claim is a lock, unlike Agensh's note (D1)

In Agensh a claim is a note on the board. Two workers may claim one area; they are asked to settle it by direct message, and the board hides a claim after one hour.

Here a claim is a lock held by the sub-task itself. A sub-task grants a claim only when it is open, and to one worker. The grant has a one-hour lease. When the lease runs out, the sub-task asks its holder to let go, and reopens only when the holder answers. A worker that drops its sub-task, or retires, lets go at once.

This differs from Agensh on purpose. A note can only be read; a lock can be enforced. The lock is what makes "no two workers hold one sub-task" a property `poly check` can prove (`no-two-holders`). The same holds for a merge: in Agensh any coder may merge a pull request; here only the sub-task merges, and only after its own verification passed (`merge-after-pass`).

## Limits of this version: 8 sub-tasks and 3 workers per run

A run has at most 8 sub-tasks and 3 workers. A ninth `propose` fails.

- **3 workers.** A worker's slot is a number from 1 to 3. Each slot has its own two branch rules, `push-own-k` and `sync-own-k`: a session pushes and fetches only its own slot's branch. A fourth slot needs two more properties and a larger check of the session.
- **8 sub-tasks.** The runtime cannot set a machine's starting values at creation, so a sub-task gets its number from a first action, `Number(n)`, and a worker its slot from `Begin(w)`. The check explores every value of `n`. With numbers up to 64, `SubTask` alone had 16,064 states and the project's check took 17 minutes on plain v1.8.0; with numbers up to 8, `SubTask` has 2,008 states.

Neither limit is part of the protocol's argument below.

One more limit, of the board: **a note's evidence must sit in its first 300 characters.** The host cuts a `PATCH_SUMMARY` or `SUGGESTION` to 300 characters before it sends it, and the board reads the evidence on what it receives (C9). So a note whose `evidence=` comes after character 300 is refused, where an earlier version added it with its evidence cut off. The owner accepted this: a note on the board without its evidence was the worse case.

## What is here

| Path | What it is |
|---|---|
| `src/agensh.poly` | The machines `Session` (the worker's loop), `SubTask` (a sub-task's claim, check and merge) and `Worker` (one generation of a slot, as the protocol sees it); the configuration `pair`; the decision, the effects, the budget `worker`. |
| `src/agensh.policy.poly` | The policy of the scope `agensh`: one rule for each effect kind; outside paths and unknown tools denied; destroying commands escalated. |
| `src/handlers/table.mjs` | The tool registry and the classifier table: tool names, the workspace path rule, Pi's command classes with dsh's argument rule. |
| `src/handlers/classify.mjs`, `tools.mjs`, `output.mjs` | The classifier, the tool handlers, and the scan, keep and redact steps. |
| `src/handlers/scan.mjs` | The credential scan's rules, native's. |
| `src/handlers/shared.mjs` | The handlers of the shared services: notes, posts, direct messages, push, sync, verify, merge, and the coordination requests. |
| `src/prompt/role.md` | The worker's role prompt, under 6,000 characters, written for this harness from Agensh's published worker prompt. |
| `src/prices/main.json` | Pi's placeholder price table. |
| `host/harness.mjs` | The test host: `poly check` with seeded faults, admission with keys made for the run, the team (sessions, workers, sub-tasks), in-memory Gitea, Mattermost and board, the deadline and the team cap. |
| `test/` | Nine test files and their scenarios, by a separate writer from the SPEC alone. |

## The gate's rules

| A tool call | Its effect | The gate |
|---|---|---|
| `read` inside the checkout | `fs.read` | allowed |
| `glob`, `grep` inside | `fs.search` | allowed |
| `write`, `edit` inside | `fs.write` | allowed |
| any file tool on a path outside | `fs.outside` | denied |
| a read-only command (`ls`, `cat`, `git diff`, ...) | `shell.read` | allowed |
| a changing command (`git commit`, `git merge`, `npm test`, ...) | `shell.write` | allowed |
| a destroying command (`rm`, ...) | `shell.destroy` (irreversible) | escalated; denied when no person answers |
| `git push`, `git fetch`, `curl`, a compound command, an unknown program, an unknown tool, a call that cannot be read | `tool.unknown` | denied |
| `board_write` | `board.note` | allowed; the board refuses a `PATCH_SUMMARY` or `SUGGESTION` with no evidence |
| `board_read`, `board_grep` | `board.read` | allowed |
| `post`, `dm` | `chat.post`, `chat.direct` | allowed |
| `push` | `git.push`, to the session's own branch only | allowed |
| `sync` | `git.fetch`, of `main` into the checkout | allowed |
| `propose`, `claim`, `drop`, `submit`, `retire` | `coord.request`; the host turns it into the worker's input | allowed |
| (none: the sub-task's own steps) | `work.verify`, then `git.merge` | allowed; only a `SubTask` emits them, `merge` only after a pass |

Writes are allowed because an Agensh run is autonomous: no person watches it. The container is the boundary. A destroying command escalates; with no person watching, the escalation times out and the command is denied.

A note, a post or a direct message carries the slot of the session that wrote it. The call has no author field, so the model cannot write as a peer. In Agensh the board takes the caller's word for its name.

## What is checked, and how

`poly check` on the project, with poly v1.8.1, is `CLEAN`, in about 4 minutes on a laptop (3 minutes 29 seconds in run 5 of TESTRUNS.md). It explores:

| Machine or configuration | States explored |
|---|---|
| `Session` | 506 |
| `SubTask` | 2,008 |
| `Worker` | 212 |
| the budget `worker` | 96 |
| `pair` (one sub-task, two workers, transit 5) | 76,524 global states, 1,437,584 global steps |

It lists 62 properties by name, every one held:

- `Session`, 30: at most 4 model calls on any path; every started session ends, under weak fairness; a final answer or an abstention runs nothing; each tool effect comes only from its class (thirteen step properties); a session pushes and fetches only its own slot's branch (`push-own-1` to `-3`, `sync-own-1` to `-3`); every tool output is scanned, and a flagged one is never kept; a stop has a reason, and `Done` means a final answer.
- `SubTask`, 15: a sub-task has a holder exactly when it is held, revoking, verifying or merging; a held sub-task's lease is armed, and its firing revokes; it is granted only when open, and loses its holder only by that holder's release or at the deadline; a check runs only for the holder's submission; nothing is merged without a passing check; it is granted, checked and merged at most twice each; at the deadline nothing stays open, held or revoking, and no merge starts; every opened sub-task ends.
- `Worker`, 2: a worker asks only when idle, and submits only what it holds.
- `pair`, 6: no two workers hold one sub-task (`no-two-holders`); a check runs while its worker waits for it; a revoked sub-task is released; every sub-task ends; every claim to a sub-task that has not ended is answered, for each worker.
- The budget, 7, and the policy, 2: no outside path and no unknown tool is ever allowed.

Every seeded fault of the SPEC (S1 to S57) is refused, and its output reports the property its row names as violated, not only by name; S56 by the code `PL6845` (run 6 of TESTRUNS.md, on v1.8.1). The tests read a configuration's section as poly prints it: poly may print a note, such as `vacuous: …`, before the section's property lines, and the note does not end the section (AG5). T39 tests that reader on two outputs kept from run 5. Two seeds were changed after the first run on poly's fix (AG4): in S33 and S47 a worker could submit again and again, and the check of `pair` ran out of memory with no verdict; their edits now make the same property fail in a few minutes. S52 names only `pair.task-ends`: `SubTask` alone takes the deadline as an input from the host, so its own `task-ends` holds there, and S45 is the seed that breaks it.

The tests show at run time what the check does not prove: that the host sends a worker what its session asked; the context each worker reads, in order; the slot on every note and message; the evidence rule; that no secret reaches a note or a question; push to the own branch only; that a merge lands on the `main` its check saw; the lease, drop, retirement, deadline and team cap; replacement after a retirement, and none in the last 15 minutes; and every session and sub-task replayed from its journal.

## Teams larger than two: what was checked and what was not

**Two workers on one sub-task** is what `pair` checks: every interleaving of every request and message, in any arrival order, with every completion and timer order.

**Three workers were checked only on a cut protocol (AG3).** A configuration `trio`, three workers on one sub-task, with the two invariants alone (`no-two-holders`, `holder-is-submitted`), and a 16 GB heap for that one process:

- on a protocol cut further than the one this module ships (from the probes before the tests), it was `CLEAN`, at 596,120 global states;
- on the protocol the module ships, it stopped at poly's cap of 1,000,000 global states (`PL3901`), with neither invariant decided. v1.8 has no option to raise that cap.

So three workers were checked for those two invariants only, and only on the cut protocol. Liveness over three workers was not checked, nor two workers on two sub-tasks (`crossed`). Runs with two sub-tasks are tested, not proved. `trio` is not in the module.

**Supporting evidence, not a poly proof.** A separate small explorer, written apart from poly, counts the same states as poly does for two workers on one sub-task. It found no two holders with three and with four workers on one sub-task, and with two workers on two sub-tasks. It checks safety only, not liveness. It is not in this repository, and nothing above rests on it.

**1,024 workers: an argument, not a proof (D6).** poly checks the instances it is given. The argument that more workers add nothing is this. A sub-task's safety rests on its own `holder` field, on the grant number every message carries, and on its waiting for the holder's answer before it reopens. A worker holds one sub-task and waits on one claim at a time. Each sub-task's protocol involves only its holder and the workers that claim it. So a third worker on one sub-task is one more claimant that is refused, and a second sub-task is a second copy of the same protocol. That argument is not checked: the three-worker check above covers two invariants on a cut protocol, and no poly check covers two sub-tasks. A cutoff theorem for this protocol would make it a proof; v1.8 has none.

It also does not show how often a one-hour lease runs out while a worker is still working, what load 1,024 workers put on Gitea or the board, or that two proposals for the same area are found to be the same.

## What poly could not express

Each is a named assumption of the SPEC:

- **The host turns a session's request into its worker's input (A2).** `pair` offers every input in any order, so the protocol's properties hold whatever the host sends. That it sends what the session asked is tested (T22).
- **The transcript is the host's (A3).** Messages, notes and the worker's events reach the model at its next call, not mid-turn as in Agensh.
- **The classifier is the trust for paths and commands (A4).** A policy cannot read a path, a command or a branch.
- **Approval before a destroying command is tested, not proved (A5).**
- **The host runs the lifecycle and ends the run (A6, A7).** It retires a slot's worker, starts the next generation, and delivers the deadline to every sub-task at the run's end. The session and its worker are not checked together.
- **The container is the boundary (A8, A9).** A worker's container has no route to Gitea, Mattermost, the board or outside; only the runtime's handlers reach them. The tests' services are in memory.
- **The team cap is the host's meter (A12).** A poly budget counts one machine instance, not a team.
- **More workers and sub-tasks (A11)**, above.

## Running it

Build poly v1.8.1 in a folder of its own (for example a git worktree of the poly repository), with `npm ci` and `npm run build`. Then, from the repository root, run the team tests in one process, and the check tests after them:

```
POLY_REPO=<that folder> node --no-warnings --test --test-isolation=none harnesses/agensh/test/classifier.test.mjs harnesses/agensh/test/context.test.mjs harnesses/agensh/test/tools.test.mjs harnesses/agensh/test/protocol.test.mjs harnesses/agensh/test/merge.test.mjs harnesses/agensh/test/lifecycle.test.mjs harnesses/agensh/test/shape.test.mjs harnesses/agensh/test/replay.test.mjs
POLY_REPO=<that folder> POLY_CHECKS=3 node --no-warnings --test harnesses/agensh/test/check.test.mjs
```

No model is called and no key is read. `--test-isolation=none` runs the team tests in one process, so admission, which runs a full check, happens once; the first test that opens a team waits for it. The check tests run the project's check (T1) and the 57 seeds (T2), in groups; `POLY_CHECKS` sets how many checks run at once (2 by default), and each check takes a few GB. Give the machine nothing else heavy while they run. On the laptop of TESTRUNS.md, on v1.8.1, the team tests took 20 minutes (run 5) and the check tests 2 hours 6 minutes (run 6), with 3 checks at a time. All pass but three skipped cases, below.

**Three tests are skipped, and say why.** T23 (`main` moves between a sub-task's check and its merge) and two cases of T25 (the deadline fires while a check or a merge is running) need the test host to stop a sub-task between two of its steps. The host's API cannot: a check and its merge finish inside one call, and the deadline fires only between calls (C16). So these three cases are gaps in the test host, not passing tests. The protocol's side of them, that a merge needs the check of the same sub-task and that the deadline ends a sub-task, is checked by poly (`merge-after-pass`, `no-merge-after-deadline`, `deadline-ends`, `late-ends`).

## The documents read

From the public repository `microsoft/Agensh` at its `main` of 2026-12-15, documentation only:

- `README.md`, `README_1.0.md`, `REPRODUCE.md` (in part), `SECURITY.md`;
- the 1.0 technical report (`agensh.pdf`), and the 1.5 blog post;
- `core/README.md`, and the READMEs of `core/agent`, `core/board-service`, `core/mini-router` (in part), `core/proxy`, `core/secret-service`, `core/docker` (in part), `core/scripts`, `core/tools`;
- `skills/README.md`, `tasks/README.md`, and the READMEs of `tasks/programbench` (in part), `tasks/deepswe` (in part) and `tasks/software_project_example`;
- the worker prompts of `tasks/programbench/prompts/` and `tasks/deepswe/prompts/`.

SPEC.md, C19, says how far each was read and what it gave.

## Glossary

| Term | Meaning |
|---|---|
| **Argument** | A reason given in words, not checked by poly. |
| **Claim** | A worker's request to hold a sub-task. Here a lock the sub-task grants; in Agensh a note. |
| **Configuration** | A named set of machine instances that poly checks together, with every message between them. |
| **Creation action** | The first action of an instance, which gives it its number or slot: `Number(n)` for a sub-task, `Begin(w)` for a worker. |
| **Cut protocol** | The protocol with some steps removed, to make a check fit in memory. |
| **Escalation** | A gate outcome that holds an effect until a person approves it. |
| **Gate** | The runtime's policy check before every effect. |
| **Generation** | One worker of a slot, from its start to its retirement. |
| **Global state** | One state of a configuration: every instance's state and every message in transit. |
| **Lease** | The one-hour timer of a grant; when it fires, the sub-task asks its holder to let go. |
| **Lock** | A claim that only one worker can hold at a time, enforced by the sub-task. |
| **Recorded provider** | poly's model stub; it calls no model. |
| **Seed** | A one-line fault put in a copy of the project, which the check must refuse. |
| **Slot** | A worker's place in the team, 1 to 3, with its own branch. |
| **Sub-task** | An area of work a worker proposed, with its own claim, check and merge. |
| **Transit** | The number of messages that may be on their way at once in a configuration's check. |
