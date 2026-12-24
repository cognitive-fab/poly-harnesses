# agensh: a poly rebuild of Agensh's cooperation protocol, specification

*polyness · harness 9 · poly v1.8.1, which holds S598 and S599, poly's fix of `PL2501` on a send (AG4); this harness changes nothing in poly · rule 7a: this file is committed alone, before any test or code*

Ids in this file: `C1` to `C19` for the requirements, `R1` to `R45` for the rules and their marks, `A1` to `A14` for the named assumptions, `S1` to `S57` for the seeded faults, `T1` to `T39` for the behaviours the tests must cover, `D1` to `D12` for the owner's decisions, `AG1` to `AG5` for the amendments.

**Amendment AG1 is in force.** No prototype was written before this file. Before any test, probes on plain v1.8.0 checked the five language points C8 first named and the protocol of C6 and C7 (the section "Amendment AG1", before the Glossary). They found that the protocol as first written let two workers hold one sub-task, that its end states could not answer, and that only the configuration `pair` fits in memory. C2, C3, C6, C7, C8, C10, C14 to C18, A2, A6, A7, A11, D5 and the Glossary are written as amended. The state counts of C8 are measured; the others are estimates.

**Amendment AG2 is in force too.** At step c, before the code was done, the check and the runtime showed six things the text above had wrong or could not do (the section "Amendment AG2"): an instance's starting values cannot be set at creation on the runtime; a configuration's properties are printed by their bare names; T19, T34 and C17's column for S19 to S24 were wrong; and poly v1.8 refuses `SubTask` for a fault of its own (`PL2501`). C3, C6, C7, C8, C15 to C18, the owner's decisions and the Glossary are written as amended. Where AG1's text and AG2's differ, AG2 stands.

**Amendment AG3 records two more checks of `trio`**, with a larger heap for that one process (the section "Amendment AG3"). The protocol the module ships did not fit poly's cap on global states, so no mark changes: C8 and AG1's table record the result.

**Amendment AG4 is in force too.** The first run on poly's fix (TESTRUNS.md, run 3) found that three seeds of C17 and two rules for the tests could not be met as written: S33 and S47 did not end, S52 could not show one of the two properties it named, T34 counted an escalation as more than one intent, and the tests' time limits were too short for the seeds (the section "Amendment AG4"). The target becomes poly v1.8.1. C3, C15, C17, C18, the owner's decisions and the header are written as amended.

**Amendment AG5 is in force too.** Runs 4 and 5 (TESTRUNS.md) found that poly may print a note inside a configuration's section, before its property lines, and that the tests read a section too narrowly (the section "Amendment AG5"). C15, C18, the owner's decisions, the Glossary and the header are written as amended.

**From public documents only.** C19 lists every document read. No source file of Agensh was opened. Where this file says what Agensh does, it cites those documents; where it changes Agensh, it says so.

## C1. What Agensh is, from its documents

Agensh (Microsoft Research, MIT licence, version 1.5 of 2026-12-15) is a multi-agent harness with no central orchestrator. Its paper calls the per-worker loop the *multi-agent cooperation loop*: each worker gathers context, claims a sub-task, takes action, verifies its result and merges its progress, then repeats. Workers run at once and do not wait for each other.

Three shared services connect them:

- **The shared workspace** is a Gitea server. Issue #1 is the task. Each worker works on its own checkout and branch, opens a pull request and merges it into `main`. The bootstrap lets coders merge pull requests "with zero required approvals"; only the administrator pushes to `main` directly.
- **The message interface** is a Mattermost server: one task channel for the team, and direct messages, which reach a peer inside its current turn.
- **The shared context** is a board service adapted from DeLM: an append-only log of short typed notes (`OBSERVED`, `FACT`, `FAIL`, `CLAIM`, `PATCH_SUMMARY`, `SUGGESTION`), rendered into each worker's prompt and delivered mid-turn. A `PATCH_SUMMARY` or `SUGGESTION` without an `evidence=` field is refused. The board checks a note's text only: it does not run the verification commands an agent reports.

What the documents say about claims, verification and merging, which this file changes:

- **A claim is a note, not a lock.** A worker "announces the area you are taking as a `CLAIM`". When two claims overlap, workers "are encouraged to resolve the issue through direct messages". The board hides a claim from live reads after one hour. The optional `adaptive_n_agent` skill uses a model to compare claims and stops a worker whose claim repeats another's.
- **Verification is the worker's own.** "Check your work by running the reference and your build on the same inputs and comparing." Optional skills add a CI gate (required status checks on `main`), peer review, and independent testers.
- **A merge is a pull request any coder may merge.** "If the merge is refused, merge the latest `main` into your branch, re-check your work against the reference, and push again."
- **Identity on the board is the caller's word.** "The board checks that the name is a member of the board, not that the caller is that member, so one worker can still write or read as a peer."
- **Lifecycle (1.5).** A worker that has finished or handed over its claimed work commits, publishes its findings and calls `retire`; a new worker with a fresh context takes its slot, on current `main`. No replacement is admitted in the last 15 minutes.
- **The run** has a fixed wall-clock budget (six hours in the paper), with reminders at T-45 or T-15 and T-5 minutes. At the deadline the runner exports `main`.
- **Network.** Workers are offline: an internal network with no route outside. Gitea, Mattermost, the board and the model proxy are on that network. The model credential stays in the proxy.
- **Budget.** The model proxy meters tokens per worker, and with `UPSTREAM_MAX_MODEL_TOKENS` the team has one token budget; at the limit a request is answered `429 budget_exhausted`.

Each worker's own loop is a full coding harness: Copilot, Codex, Claude Code or Pi.

## C2. What this rebuild keeps, changes and leaves out

The rebuild models the cooperation protocol as machines, so that the properties the owner named can be checked. It keeps Agensh's shape: equal workers, a shared workspace, messages, shared context, sub-tasks chosen by the workers. Its main change is that **a claim becomes a lock held by the sub-task itself**, and **a merge is emitted by the sub-task after a passing verification**, not by the worker.

**This differs from Agensh, on purpose (D1).** In Agensh a claim is a note: two workers may claim one area, and they settle it by message. Here a claim is a lock: a sub-task grants it only when it is open, to one worker. That is what makes "no two workers hold one sub-task" a property the check can prove (`no-two-holders`, C8). A note could only be read, not enforced. The README, written at step c, says the same.

| Part | Agensh | Here | Why |
|---|---|---|---|
| A worker's loop | Copilot, Codex, Claude Code or Pi | core-loop's session (as dsh and native carry it), with Pi's classifier and command table (C4, C5) | core-loop alone does not classify file and shell tools; Agensh's workers code through them, and Pi is one of Agensh's four backends, so Pi's classes are the nearest match |
| A sub-task | an area a worker announces in a `CLAIM` note | a `SubTask` machine, created when a worker proposes it (C6) | so that "held by one worker" is a fact of one machine's state, not of a note's text |
| A claim | a note, hidden after one hour; overlap settled by message | a request to the `SubTask`, granted only when it is open; a lease that expires after one hour (C6) | exclusivity, and release of an abandoned claim, become provable |
| Verification | the worker's own comparison, or optional CI | the effect `verify`, emitted by the `SubTask` when its holder submits (C6, C9) | so that a merge can be tied to a passing check |
| Merge | any coder merges a pull request | the effect `merge`, a kind of its own, emitted only by the `SubTask` after `verify` passed (C9) | the owner's "nothing merged without a passing verification" |
| Board, channel, direct messages | MCP tools that reach the services over the network | effects through the gate, each with a rule (C9, C11) | every write to a shared service is a gated, journaled effect |
| Identity of a note | the caller's word | the runtime's: the effect has no author parameter (C9) | a worker cannot write as a peer |
| Lifecycle | `retire`, then a fresh worker in the slot | `retire` ends the session and the `Worker`; the host starts a new pair for the slot (C7, A6) | kept |
| Deadline | the runner stops the workers and exports `main` | a timer of each `SubTask`, which the host also delivers at the run's end, plus the host's export (C6, A7) | no machine has to tell every sub-task that the run ended |
| Budget | proxy meter per worker; one team token budget | a cap per session, proved; a team cap kept by the host's meter (C12) | v1.8 counts per machine instance, not across peers |
| Skills: deadline pins, nudges, watchdogs, testers, CI gate, peer review, backlog sync, adaptive team size, token budget stop | optional, by skill pack | out of scope for v1 (R40), except the deadline and the token budget, above | each is a separate protocol; the adaptive team size is a central authority that stops workers, which this rebuild does not have |
| Mid-turn delivery of messages and notes | a wrapper around every infrastructure tool call | the host adds them to the transcript at the next call (A3) | the loop's state does not hold texts |

## C3. Files and the poly version

| Path | What it is |
|---|---|
| `harnesses/agensh/poly.json` | The project: modules `src/agensh.poly`, `src/agensh.policy.poly`; handler files `src/handlers/classify.mjs`, `src/handlers/tools.mjs`, `src/handlers/output.mjs`, `src/handlers/shared.mjs`. |
| `src/agensh.poly` | Module `agensh`: the machines `Session` (C4), `SubTask` (C6) and `Worker` (C7); the configuration `pair` (C8); the decision, the effects, the budget `worker`, the audience. |
| `src/agensh.policy.poly` | Module `agensh_policy`: the policy of scope `agensh` (C11). |
| `src/handlers/classify.mjs`, `src/handlers/tools.mjs`, `src/handlers/output.mjs` | The handlers of the classifier, of the tools, and of the scan, keep and redact steps (C5). |
| `src/handlers/table.mjs` | The registry and the classifier table (C5), imported by the handlers. |
| `src/handlers/scan.mjs` | The credential scan's rules, native's (native C5). |
| `src/handlers/shared.mjs` | The handlers of the shared services (C9). |
| `src/prompt/role.md` | The worker's role prompt, under 6,000 characters, written for this harness from Agensh's published worker prompt (C10). |
| `src/prices/main.json` | Pi's placeholder price table, provider `main`. |
| `host/harness.mjs` | The test host (C16). |
| `test/*.test.mjs` | The tests, by a separate writer from this file alone. |
| `README.md`, `TESTRUNS.md` | What is here and what is checked; the test runs. |

poly is not copied and not changed. The host imports poly's built packages from `POLY_REPO`, or `~/code/poly`.

**The poly version: v1.8.1 (AG4).** Plain v1.8.0 refuses `SubTask` with `PL2501 LOWERING_MISMATCH`, a fault of poly's own (AG2): its two effect checkers disagreed on a step that only sends. poly fixed it in S599, on top of S598 ("a used module is checked with its own price tables", which native needs), and v1.8.1 holds both. This harness uses no feature of S598. Before v1.8.1 the target was v1.8.0 plus S598 and S599 (commit `d6ae2d6e`), built apart from the owner's poly checkout; TESTRUNS.md records the runs on it. `POLY_REPO` names a build of v1.8.1, made apart from the owner's poly checkout; TESTRUNS.md and the README name its commit. On plain v1.8.0 every part of the check but `SubTask`'s effects stage is `CLEAN`, and `checks-bounded` and `merges-bounded` are not run.

It uses:

- **S591**, every property listed by name in a verdict;
- **S593**, abstention as a typed outcome of the worker's decision;
- **configurations** (PS13): named instances, each with its own starting values (a group gives every instance the same ones, AG1); messages between them with `self` as an address; `inputs`; `bounds { transit n }`; configuration `invariant` and `liveness` over the instances' fields, under a stated fairness, written once for each instance; `PL5401 CONFIGURATION_INVARIANT` with a witness; and timers in a configuration (S206);
- **terminal states** that take no message (PS3.2), and a configuration's rule that a state with nothing in transit and no input accepted has every instance terminal (`PL5402 STUCK`);
- **`never … while`** with a field filter on the emitted effect (S178).

It does not use spawns (S594, S595): no machine starts a worker (C14).

## C4. The worker's loop: the machine `Session`

One session is one worker generation's loop: one kickoff, at most 4 model calls, one end. A real run's generation is longer; the bound keeps the check small, and the host starts the slot's next session when one ends (A6), as Agensh 1.5 replaces a retired worker.

**State.**

| Field | Type | Initial | Meaning |
|---|---|---|---|
| `mode` | enum: Idle, Calling, Reading, Classifying, Acting, Scanning, Storing, Ready, Done, Stopped | `Idle` | the control field |
| `turns` | `0..4` | `0` | model calls made |
| `why` | enum: None, Final, Abstained, Bound, NoAnswer, Unreadable, Fault, Retired, Halted | `None` | why the session ended |
| `slot` | `0..3` | `0` | the worker slot, set by `Start`; `0` before it |
| `task` | `Content` | `none` | the kickoff: the task brief and the board's snapshot (C10) |

Terminal: `Done`, `Stopped`.

As in dsh and native, the answer and the call are parameters, not state. The transcript is the host's (A3).

**Actions.** Each requires the state named, else rejects with the reason given.

| Action | Sent by | Requires (else reject) | Effect on the state | Emits |
|---|---|---|---|---|
| `Start(t, w)` | host | `Idle` (`not-idle`); `w` in `1..3` (`no-slot`) | `Calling`, `turns = 1`, `task = t`, `slot = w` | decision `agent(task: t, transcript: none, turn: 1)` |
| `Answered(r, conf, margin)` | `agent`'s `ok` | `Calling` (`not-calling`) | `Reading` | |
| `NoAnswer()` | `agent`'s `failed` | `Calling` (`not-calling`) | `Stopped`, `why = NoAnswer` | |
| `Abstained()` | `agent`'s `abstained` (S593) | `Calling` (`not-calling`) | `Stopped`, `why = Abstained` | |
| `Read(reading, c)` | host (A1) | `Reading` (`not-reading`) | `Tool`: `Classifying`. `Final`: `Done`, `why = Final`. `Unreadable`: `Stopped`, `why = Unreadable` | `Tool`: `classify(call: c)` |
| `Classified(cls, c)` | the classifier's `ok` | `Classifying` (`not-classifying`) | `Acting`; for `Retire`, `Stopped`, `why = Retired` | the effect C5's rule gives |
| `Unclassified()` | the classifier's `failed` | `Classifying` (`not-classifying`) | `Acting` | `unknown(call: none)` |
| `ToolDone()` | a tool effect's `ok` | `Acting` (`not-acting`) | `Scanning` | `scan()` |
| `ToolFailed()` | a tool effect's `failed` (a handler failure, a deny, an escalation timed out) | `Acting` (`not-acting`) | `Scanning` | `scan()` |
| `Clean()` | `scan`'s `ok` | `Scanning` (`not-scanning`) | `Storing` | `keep()` |
| `Flagged()` | `scan`'s `failed` | `Scanning` (`not-scanning`) | `Storing` | `redact()` |
| `Kept()` | `keep`'s or `redact`'s `ok` | `Storing` (`not-storing`) | below the bound, `Ready`; at `turns == 4`, `Stopped`, `why = Bound` | |
| `StoreFailed()` | `keep`'s or `redact`'s `failed` | `Storing` (`not-storing`) | `Stopped`, `why = Fault` | |
| `Next(tr)` | host (A3) | `Ready` (`not-ready`) | `Calling`, `turns = turns + 1` | decision `agent(task, transcript: tr, turn: turns + 1)` |
| `Halt()` | the host | not terminal (`ended`) | `Stopped`, `why = Halted` | |

For `Retire`, `Classified` emits `coord(call: c)` and ends the session in the same step (C5): the host then sends `Retire()` to the slot's `Worker` (C7). Every other tool completion, a deny included, goes through the scan, as in native.

**The decision `agent(task: Content, transcript: Content, turn: 1..4) -> Content`.** Provider `main`, `prices/main.json`, at most 20,000 input and 2,000 output tokens, budget `worker`, labels `egress:external`, timeout 60 s. `ok(r) -> Answered(r: r.answer, conf: r.conf, margin: r.margin)`, `failed -> NoAnswer()`, `abstained -> Abstained()`. At run time an abstention is escalated with the reason `abstained` (S593). Agensh's workers are autonomous and no person watches a run, so with no approval before the timeout the session receives `Abstained()`.

**The budget `worker`**: `0.25` USD per run. A call at full limits reserves 0.09 USD, so two fit and a third is refused. The decision is declared in `Session`, so the cap per run is a cap per session (PS18.4), that is per worker generation. C12 says what this does not count.

**Audience** `{ clean < secret }`.

## C5. Tools: the registry, the classes and their effects

The registry is a table in `src/handlers/table.mjs`. A call is a JSON object with a string `tool`. The path rule is native's and dsh's: a path is inside when it is a non-empty relative path with no `..` segment, not rooted, not under `~`, with no drive.

| Tool name | Class | What it does |
|---|---|---|
| `read` | `ReadInside` for a path inside, else `Outside` | reads a file of the worker's checkout |
| `write`, `edit` | `WriteInside` for a path inside, else `Outside` | writes or edits a file of the checkout |
| `glob`, `grep` | `Search` when `path` is absent or inside, else `Outside` | searches the checkout |
| `bash` | `ShellRead`, `ShellWrite`, `ShellDestroy` or `Unknown`, by the command table below | runs one command in the checkout |
| `board_write` | `Note` when `kind` is one of `OBSERVED`, `FACT`, `FAIL`, `PATCH_SUMMARY`, `SUGGESTION` and `text` is a string; else `Unknown` | publishes a note |
| `board_read`, `board_grep` | `BoardRead` | reads the board, or searches its history |
| `post` | `Post` when `text` is a string | posts to the task channel |
| `dm` | `Direct` when `to` is a slot number `1..3` and `text` is a string | sends a direct message to a peer |
| `push` | `Push` | pushes the worker's own branch |
| `sync` | `Sync` | fetches the current `main` into the checkout |
| `propose`, `claim`, `drop`, `submit` | `Coord` (with `area` a string for `propose`, `task` a sub-task number for `claim`) | coordination requests (C7) |
| `retire` | `Retire` | ends the worker's generation |
| any other name, a call with no string `tool`, text that is not a JSON object, a call missing a field its class needs | `Unknown` | |

There is no `CLAIM` note: a claim is `claim` (or `propose`), and the host renders the sub-tasks' holders on the board (C10).

**The command table** is Pi's (Pi's SPEC C5, with its D1 and D4) with dsh's argument rule (dsh C11), and these changes for this harness:

- `git push` is `Unknown`, not `ShellDestroy`: a worker reaches Gitea only through `push`, `sync` and the sub-task's `verify` and `merge`;
- `git merge`, `git checkout`, `git switch` and `git branch` are `ShellWrite` (a worker merges `main` into its branch after a refused merge, as Agensh's work cycle says);
- `git fetch`, `git pull`, `git clone` and `git remote` stay `Unknown`, as any program the table does not name is;
- `curl`, `wget`, `ssh`, `nc` stay `Unknown`.

**Each class is one effect kind**, with its own rule in the policy (C11). A write to a team service is labelled `egress:external`, with the service's exact address as its target: the services are inside the run's network, but the write leaves the worker's container, and `egress:external` is the label polycheck reads as egress (PT8.4). C11 says why an allow rule is enough:

| Class | Effect | Kind | Labels | Class of effect |
|---|---|---|---|---|
| `ReadInside` | `read(call)` | `fs.read` | `read:repo`, `exec`, `write:store` | `none` |
| `WriteInside` | `write(call)` | `fs.write` | `write:workspace`, `exec`, `write:store` | `reversible` |
| `Search` | `search(call)` | `fs.search` | `read:repo`, `exec`, `write:store` | `none` |
| `ShellRead` | `shellRead(call)` | `shell.read` | `read:repo`, `exec`, `write:store` | `none` |
| `ShellWrite` | `shellWrite(call)` | `shell.write` | `write:workspace`, `exec`, `write:store` | `reversible` |
| `ShellDestroy` | `shellDestroy(call)` | `shell.destroy` | `write:workspace`, `exec`, `write:store` | `irreversible` |
| `Note` | `note(call)` | `board.note` | `egress:external`, `write:store` | `irreversible` |
| `BoardRead` | `boardRead(call)` | `board.read` | `read:store`, `write:store` | `none` |
| `Post` | `post(call)` | `chat.post` | `egress:external`, `write:store` | `irreversible` |
| `Direct` | `direct(call)` | `chat.direct` | `egress:external`, `write:store` | `irreversible` |
| `Push` | `push(w: slot)` | `git.push` | `egress:external`, `read:repo`, `write:store` | `reversible` |
| `Sync` | `sync(w: slot)` | `git.fetch` | `write:workspace`, `write:store` | `reversible` |
| `Coord` | `coord(call)` | `coord.request` | `write:store` | `none` |
| `Retire` | `coord(call)` | `coord.request` | as above | as above |
| `Outside` | `outside(call)` | `fs.outside` | `exec` | `none` |
| `Unknown` | `unknown(call)` | `tool.unknown` | `exec` | `none` |

`Classified(cls, c)` emits the class's effect with `call: c`; for `Push` and `Sync` it emits `push(w: slot)` and `sync(w: slot)`: the branch is the session's slot, never a field of the call. Every effect has one attempt, `ok -> ToolDone()`, `failed -> ToolFailed()`.

**The classifier** is the effect `classify(call: Content)`, kind `tool.classify`, labels `read:store`, class `none`, one attempt, `ok(r) -> Classified(cls: r.cls, c: r.call)`, `failed -> Unclassified()`.

**The scan, keep and redact** steps are native's (native C5): `scan()`, kind `output.scan`, the only effect with a `secrets` target; `keep()`, kind `output.keep`; `redact()`, kind `output.redact`.

## C6. The protocol: the machine `SubTask`

One sub-task: an area of work one worker proposed. It holds its own claim, its own verification and its own merge. No machine holds every sub-task.

**Messages arrive in any order (AG1).** poly delivers any message in transit next, whatever order it was sent in (PS13.4), and v1.8's runtime refuses an in-order pair (`fifo`, `PL5405`). So a sub-task's `Revoked` can reach a worker before the `Granted` it sent earlier. For that reason every message about a grant carries the grant's number `c`, the value of `claims` when it was granted. A sub-task ignores a message about an older grant; a worker ignores one when it holds a later grant (C7 says what an asking worker does).

**State.**

| Field | Type | Initial | Meaning |
|---|---|---|---|
| `st` | enum: New, Open, Held, Revoking, Verifying, Merging, Merged, Failed, Unfinished | `New` | the control field |
| `holder` | `Ref<Worker>` | `none` | the worker that holds it |
| `who` | `0..3` | `0` | the holder's slot; `0` when none |
| `claims` | `0..2` | `0` | claims granted; the current grant's number |
| `fails` | `0..2` | `0` | verifications or merges that failed |
| `leased` | `bool` | `false` | the timer `lease` is armed |
| `late` | `bool` | `false` | the deadline passed while a check or a merge was running |
| `id` | `1..8` | `1`, then the host's `Number(n)` at creation | the sub-task's number, as the host numbers them; a run has at most 8 sub-tasks (C16, AG2) |

Terminal: `Merged`, `Failed`, `Unfinished`. A terminal instance takes no message and sends no reply (PS3.2), so **a claim to an ended sub-task gets no answer**; the worker's ask timer lapses the claim, and the host answers it (C7, C16). The end states must be terminal: a configuration in which nothing is in transit and no input is accepted must have every instance terminal, or it is `PL5402 STUCK` (AG1).

**Timers.** Both lengths are constants of the build (a timer's length cannot be a parameter in v1.8, AG1). `lease`, one hour, armed when a claim is granted and when a failed check or merge returns the sub-task to its holder; cancelled when the holder releases or submits, and at the deadline. Each line that arms or cancels it also sets `leased`, so the state says whether it is armed. `deadline`, six hours, the run's length, armed by `Open`. A sub-task opened after the run began would pass the run's end, so the host also delivers `Deadline()` to every sub-task not yet ended when the run ends (A7).

**Actions.** Messages from workers carry `from: Ref<Worker>`, sent as `self`. "Matches" means `from == holder` and `c == claims`. In this table and C7's, the values a row sends or emits are read from the state before its step, as poly reads every unprimed field: `Granted`'s `c: claims + 1` is the new number, and `Deadline` from `Held` sends `Closed` to the holder it is clearing.

| Action | From | Requires (else reject) | Effect on the state | Sends and emits |
|---|---|---|---|---|
| `Number(n)` | host, the creation action, before `Open` (C16, AG2) | `New` (`not-new`) | `id = n` | |
| `Open()` | host, when a worker proposes the sub-task (A2, A7) | `New` (`not-new`) | `Open`; arm `deadline` | |
| `Claim(from, w)` | a worker | `from` is an address (`no-worker`, AG2); nothing else: every claim to a sub-task that has not ended is answered | when `Open` and `claims < 2`: `Held`, `holder = from`, `who = w`, `claims = claims + 1`, arm `lease`, `leased = true`. Otherwise no change | granted: `send from <- Granted(n: id, t: self, c: claims + 1)`. Otherwise `send from <- Refused(t: self)` |
| `Release(from, c)` | the holder | `Held` or `Revoking` (`not-held`); matches (`not-holder`) | `holder = none`, `who = 0`; from `Held`, cancel `lease`, `leased = false`; `Failed` when `claims == 2`, else `Open` | |
| `Expire()` | timer `lease` | `Held` (`not-held`) | `Revoking`, `leased = false` | `send holder <- Revoked(t: self, c: claims)` |
| `Released(from, c)` | the holder, answering `Revoked` | `Revoking` (`not-revoking`); matches (`not-holder`) | `holder = none`, `who = 0`; `Failed` when `claims == 2`, else `Open` | |
| `Submit(from, c)` | the holder | `Held` (`not-held`); matches (`not-holder`) | `Verifying`, cancel `lease`, `leased = false` | `verify(w: who)` |
| `Passed()` | `verify`'s `ok` | `Verifying` (`not-verifying`) | when `late`: `Unfinished`. Otherwise `Merging` | when `late`: `send holder <- Closed(t: self, c: claims)`. Otherwise `merge(w: who)` |
| `Unverified()` | `verify`'s `failed` | `Verifying` (`not-verifying`) | **back** (below) | as back |
| `Landed()` | `merge`'s `ok` | `Merging` (`not-merging`) | `Merged` | `send holder <- Merged(t: self, c: claims)` |
| `Unlanded()` | `merge`'s `failed` (a conflict, or `main` moved since the check) | `Merging` (`not-merging`) | back | as back |
| `Deadline()` | timer `deadline`, or the host at the run's end | `Open`, `Held`, `Revoking`, `Verifying` or `Merging` (`ended`) | from `Open`: `Unfinished`. From `Held`: `Unfinished`, `holder = none`, `who = 0`, cancel `lease`, `leased = false`. From `Revoking`: `Unfinished`, `holder = none`, `who = 0`. From `Verifying` or `Merging`: `late = true` | from `Held`: `send holder <- Closed(t: self, c: claims)` |

**Back.** `fails = fails + 1`. Then: when `late` is true, `Unfinished`, `send holder <- Closed(t: self, c: claims)`; when `fails` reaches 2, `Failed`, `send holder <- Closed(t: self, c: claims)`; otherwise `Held`, arm `lease`, `leased = true`, `send holder <- Rejected(t: self, c: claims)`.

So a sub-task is granted at most twice, checked at most twice and merged at most twice. The deadline ends it at once when it is open, held or revoking. No merge starts after the deadline: a check running when it fires ends the sub-task `Unfinished` when it completes, whatever its result. A merge already running when it fires is the one change to `main` that can land after the deadline; it ends the sub-task `Merged` or `Unfinished`, and the host exports `main` only when no merge is running (A14).

**A sub-task is reassigned only after its holder let go.** When the lease expires, the sub-task does not reopen at once: it asks the holder (`Revoked`) and reopens on the holder's `Released`, or on its `Release` if the holder let go at the same time. Both must name the current grant. A holder that has retired cannot answer (C7); its sub-task stays `Revoking` until the deadline. This is what makes `no-two-holders` (C8) hold while messages are in transit.

**An abandoned claim is released.** A held sub-task always has its lease armed (`held-is-leased`); the lease's firing always revokes (`expire-revokes`); and a revocation always ends with no holder, unless the holder has retired, whose sub-task the deadline ends (`revoked-releases`, C8). A worker that drops or retires while holding releases at once (C7).

**The effects.**

| Effect | Kind | Labels | Class | Targets | Completions |
|---|---|---|---|---|---|
| `verify(w: 1..3)` | `work.verify` | `read:repo`, `exec`, `write:store` | `none` | exec `agensh-check` | `Passed` / `Unverified` |
| `merge(w: 1..3)` | `git.merge` | `egress:external`, `write:store` | `irreversible` | egress exact the Gitea address | `Landed` / `Unlanded` |

`verify(w)` takes the current `main`, merges branch `worker-<w>` into it in a scratch checkout, records `main`'s commit, and runs the task's check command there in a container with no network (C9). `merge(w)` merges branch `worker-<w>` into `main` only when `main` is still the commit the last `verify` of that sub-task recorded; otherwise it fails. Both have one attempt. `verify` has class `none` and no egress target: its handler reads the in-memory Gitea of the host, not a network address.

`merge` is declared only in `SubTask`. No other machine of the program can emit it.

## C7. The protocol: the machine `Worker`

One worker slot's generation, as the protocol sees it: what it asked for, and what it holds. It is not the model's loop: the host turns the session's `coord` requests into the worker's inputs (A2), and the worker's answers into events the session reads (A3).

**State.**

| Field | Type | Initial | Meaning |
|---|---|---|---|
| `mode` | enum: Idle, Asking, Lapsed, Holding, Submitted, Gone | `Idle` | the control field |
| `on` | `Ref<SubTask>` | `none` | the sub-task asked for or held |
| `slot` | `1..3` | `1`, then the host's `Begin(w)` at creation | the slot (AG2) |
| `begun` | `bool` | `false` | `Begin` was taken; nothing but `Begin` and `Retire` is taken before it (AG2) |
| `at` | `0..8` | `0` | the number (`id`) of the sub-task held; `0` when none. A configuration property cannot compare `on` with an instance, so it reads `at` (AG1) |
| `grant` | `0..2` | `0` | the number of the grant held; `0` when none |

Terminal: `Gone`. A worker holds at most one sub-task, and has at most one claim waiting.

**`Lapsed`.** A claim whose answer has not come in one minute lapses, and so does a claim whose grant is revoked or closed before the grant arrives. A lapsed worker takes no new claim: it waits for the answer still to come, and gives back a grant that arrives (`Release`). So a `Granted` that arrives after its claim lapsed never makes a worker a holder. A claim to an ended sub-task gets no answer: the ask timer lapses it, and nothing more would come. The host does not send a claim for an ended sub-task, and when a claim crosses its sub-task's end (sent while it was open, arrived after it ended), the host answers it: it delivers `Refused(t)` to a worker that is `Lapsed` on a sub-task that has ended, once no message is due to that worker (C16).

**An older `Revoked` or `Closed`.** A worker that is `Asking` cannot tell the grant number of the answer still to come. So a `Revoked` or `Closed` of an earlier grant of the same sub-task (sent before the worker let that grant go) lapses the new claim too. Nothing unsafe follows: the new grant, when it arrives, is given back. The claim is lost, and the session may claim again.

**Actions.**

| Action | From | Requires (else reject) | Effect | Sends |
|---|---|---|---|---|
| `Begin(w)` | host, the creation action (C16, AG2) | not `begun`, `Idle`, `on == none` (`begun`) | `slot = w`, `begun = true` | |
| `Want(t)` | host, for the session's `claim` or `propose` (A2) | `begun` (`not-begun`); `Idle` (`busy`); `t` is a sub-task (`no-task`) | `Asking`, `on = t`; arm `ask`, one minute | `send t <- Claim(from: self, w: slot)` |
| `NoAnswer()` | timer `ask` | `Asking` (`not-asking`) | `Lapsed` | |
| `Granted(n, t, c)` | a sub-task | `Asking` or `Lapsed`, and `t == on` (`not-asking`) | `Asking`: `Holding`, `at = n`, `grant = c`, cancel `ask`. `Lapsed`: `Idle`, `on = none` | `Lapsed`: `send t <- Release(from: self, c: c)` |
| `Refused(t)` | a sub-task | `Asking` or `Lapsed`, and `t == on` (`not-asking`) | `Idle`, `on = none`; from `Asking`, cancel `ask` | |
| `Submit()` | host, for `submit` | `Holding` (`not-holding`) | `Submitted` | `send on <- Submit(from: self, c: grant)` |
| `Drop()` | host, for `drop` | `Holding` (`not-holding`) | `Idle`, `on = none`, `at = 0`, `grant = 0` | `send on <- Release(from: self, c: grant)` |
| `Rejected(t, c)` | `on` | `Submitted`, `t == on`, `c == grant` (`not-submitted`) | `Holding` | |
| `Merged(t, c)` | `on` | `Submitted`, `t == on`, `c == grant` (`not-submitted`) | `Idle`, `on = none`, `at = 0`, `grant = 0` | |
| `Closed(t, c)` | `on` | `t == on`, and either `Asking`, or `Holding` or `Submitted` with `c == grant` (`not-holding`) | `Asking`: `Lapsed`, cancel `ask`. Otherwise `Idle`, `on = none`, `at = 0`, `grant = 0` | |
| `Revoked(t, c)` | `on` | `t == on`, and either `Asking`, or `Holding` or `Submitted` with `c == grant` (`not-on`) | `Asking`: `Lapsed`, cancel `ask`. Otherwise `Idle`, `on = none`, `at = 0`, `grant = 0` | from `Holding` or `Submitted`: `send t <- Released(from: self, c: c)` |
| `Retire()` | host, when the session retires or ends (A6) | not `Gone` (`ended`) | `Gone`, `on = none`, `at = 0`, `grant = 0`; from `Asking`, cancel `ask` | from `Holding`: `send on <- Release(from: self, c: grant)` |

A revoked holder that had submitted lets go too: its sub-task was `Revoking`, so the `Submit` it sent finds no `Held` sub-task and is rejected. A worker asked while `Asking` to give back a grant it has not yet received goes `Lapsed` and needs no answer: the sub-task reopens on the `Release` it sends when the grant arrives.

A retired worker is `Gone` at once, and `Gone` is terminal: it answers nothing. A worker that retires while `Submitted` has nothing to release yet: its sub-task finishes its check and merge, and its messages to the worker are dropped. A sub-task that a `Gone` worker holds (a grant that arrived after it retired, or a failed check returned to it) is revoked by its lease and waits for the deadline (C6). The host keeps this rare: it delivers every due message before it sends `Retire` (A6).

## C8. Configurations: what is checked over a team, and what that shows for 1,024

One configuration, `pair`, in module `agensh`: one sub-task and two workers. It offers, as inputs, the sub-task's `Open` and each worker's `Want` (with the sub-task's address), `Submit`, `Drop` and `Retire`, in any order. So it covers every request a model could make, through the host, in any interleaving. The timers `lease`, `deadline` and `ask` are fired by the environment, as poly does for every configuration (S206). The completions of `verify` and `merge` are inputs, below.

```
configuration pair {
  t1 : SubTask { id: 1 }
  w1 : Worker { slot: 1, begun: true }
  w2 : Worker { slot: 2, begun: true }
  inputs { t1.Open, t1.Passed, t1.Unverified, t1.Landed, t1.Unlanded,
           w1.Want, w1.Submit, w1.Drop, w1.Retire, w2.Want, w2.Submit, w2.Drop, w2.Retire }
  bounds { transit 5 }
  ...properties below...
}
```

The instances are named, not a group: a group gives every instance the same starting values, and each worker needs its own `slot` (AG1). A configuration sets the starting values the runtime cannot (AG2): its workers start `begun`, with their slots, and `Number` and `Begin` are not among its inputs. The verify and merge completions are listed as inputs because poly offers an effect's completions in a configuration only when they are listed (S61).

**The bound.** Transit 5 is the lowest bound the check does not hit: at 4, a step would put 5 messages in transit (`PL5301`), and the check is not a proof. At 5, `pair` is `CLEAN`: 76,524 global states and 1,437,584 global steps, in about two minutes, in node's default heap (AG1).

**Configuration properties.** Each is written over the named instances. The fair set `F` is: the timers `t1.Deadline` and `t1.Expire`, the completions `t1.Passed | t1.Unverified` and `t1.Landed | t1.Unlanded`, and the ask timers `w1.NoAnswer` and `w2.NoAnswer`. Delivery is fair in every configuration (PS14.2).

| Name | Kind | Statement |
|---|---|---|
| `no-two-holders` | invariant | `w1` and `w2` are not both `Holding` or `Submitted` with `at == 1` |
| `holder-is-submitted` | invariant | when `t1` is `Verifying` or `Merging`, the worker whose slot is `t1.who` is `Submitted` or `Gone` |
| `revoked-releases` | liveness | `t1` in `Revoking` leads to `t1.who == 0`, or to the holder `Gone`; under `F` without `t1.Deadline` |
| `task-ends` | liveness | `t1` in `Open` leads to `Merged`, `Failed` or `Unfinished`, under `F` |
| `asking-answered-1`, `asking-answered-2` | liveness | worker `wi` in `Asking` leads to `Idle`, `Holding` or `Gone`, or to `t1` ended; under `F` without the ask timers and without `t1.Deadline` |

`revoked-releases` does not count the deadline: a revocation ends because the holder answers, unless the holder has retired; a retired holder's sub-task is ended by the deadline (`task-ends`). `asking-answered` counts neither the ask timer nor the deadline: a claim is answered by the sub-task, unless the sub-task ends some other way (merged, or failed) before the claim arrives. With `SubTask`'s `held-is-leased` and `expire-revokes`, `revoked-releases` is the owner's "a claim that is abandoned is released": a worker that stops asking (its session silent, or waiting for a person) loses the sub-task when its lease fires, and a worker that drops or retires while holding releases at once.

**What was not checked (AG1).** C8 first named two more configurations: `trio`, three workers on one sub-task, and `crossed`, two workers on two sub-tasks. Neither fits in node's default heap, even with the protocol cut further than C6 and C7 (AG1). `trio` ran out of memory with its two invariants alone at transit 4 and at transit 6, and so did a `trio` whose third worker only claims. `crossed` ran out of memory with its invariants alone at transit 6. An earlier shape of `crossed`, with every property, ran out of memory at transit 4 and 6 in a 16 GB heap. No `trio` or `crossed` is in the module, and no rule says it was checked (R45, out). Two more checks of `trio`, invariants only, with a 16 GB heap for that one process (AG3): with AG1's cut, `CLEAN` at 596,120 global states; on the protocol the module ships, `INCONCLUSIVE`: it stopped at poly's cap of 1,000,000 global states (`PL3901`), which v1.8 offers no way to raise. So `trio` is still not in the module, and no mark changes.

**What this check shows.** For two workers on one sub-task, every interleaving of every request and every message, in any arrival order, with every completion and timer order, keeps one holder per sub-task, releases every abandoned claim, checks only for the holder that waits, answers every claim to a sub-task that has not ended, and ends every sub-task.

**What it does not show.**

- **Three workers, or two sub-tasks.** These were not checked (above). Runs with two sub-tasks are tested (T23, T36), not proved.
- **More than 3 workers or 8 sub-tasks in one run (AG2).** This version runs at most 3 workers and 8 sub-tasks. A slot is a number `1..3` because each slot has its own branch rules, `push-own-k` and `sync-own-k`, written once per slot: a fourth slot needs two more properties and a larger `Session` check. A sub-task's number is `1..8` because the check of `SubTask` and `Worker` explores every value of `Number(n)` and of `Granted`'s `n`: at `1..64` the project's check took 17 minutes instead of 3 (AG2). Neither limit is part of the protocol's argument below.
- **1,024 workers: an argument, not a proof (D6).** The checks are not a proof for any number of workers: poly checks the instances it is given, here two workers on one sub-task. The argument that more workers add nothing is this: a sub-task's safety rests on its own `holder` field, on the grant number every message carries, and on its waiting for the holder's answer before it reopens; a worker holds one sub-task and waits on one claim at a time; and each sub-task's protocol involves only its holder and the workers that claim it. So a third worker on one sub-task is one more claimant that is refused, and a second sub-task is a second copy of the same protocol. That argument is not checked, not even for three workers or two sub-tasks. A cutoff theorem for this protocol would make it a proof; v1.8 has none (R27, out).
- **Timing.** A one-hour lease can expire while a worker is still working, at any team size; the worker then loses the sub-task and must claim again. How often that happens with 1,024 workers is a measure of a live run.
- **Load.** Message backlog, Gitea's merge rate with many workers, and the board's size are outside the model.
- **The work.** Two workers may propose two sub-tasks for the same area under two names (R28, out). A passing check may test too little (R42, out). A model may claim and never submit; the lease ends that, but the time is lost.

## C9. The shared services as effects

Each write to a shared service is an effect of the session or of a sub-task. The handlers are in `src/handlers/shared.mjs`. The host's transport gives each one service: a Gitea, a Mattermost and a board, in memory in the tests (C16).

| Effect | Who emits it | What the handler does | Identity |
|---|---|---|---|
| `note(call)`, `board.note` | `Session` | appends `{ kind, text, detail?, author }` to the board; refuses a `PATCH_SUMMARY` or `SUGGESTION` with no `evidence=` field or whose evidence is `tbd`, `pending` or `unverified` (Agensh's rule); caps `text` at 100 characters, 300 for `PATCH_SUMMARY` and `SUGGESTION` | `author` is the slot of the instance the effect came from, read by the handler from the runtime's context; the call has no author field, and a call that holds one is `Unknown` (C5) |
| `boardRead(call)`, `board.read` | `Session` | returns the board's notes, or those that match a `&` and `\|` query | |
| `post(call)`, `chat.post` | `Session` | posts `text` to the task channel | the slot, as for a note |
| `direct(call)`, `chat.direct` | `Session` | sends `text` to slot `to`; fails when that slot's worker has ended (Agensh: "retired accounts are deactivated and their direct messages fail") | the slot |
| `push(w)`, `git.push` | `Session` | pushes the checkout's commits to branch `worker-<w>` | the slot |
| `sync(w)`, `git.fetch` | `Session` | fetches `main` into the checkout's `main` | |
| `verify(w)`, `work.verify` | `SubTask` | C6 | |
| `merge(w)`, `git.merge` | `SubTask` | C6 | the sub-task, on behalf of slot `w` |
| `coord(call)`, `coord.request` | `Session` | records the request; the host acts on it (A2) | |

**A worker writes only its own branch.** `push` and `sync` take `w` from the session's `slot`, never from the call (C5); three `never` statements prove that `push(w: k)` is emitted only by a session whose slot is `k` (R8). The handler maps `w` to `worker-<w>` and pushes nothing else (R9, tested). Nothing else of the session reaches Gitea: `git push` is `Unknown` (C5), and the container has no route to Gitea (C13, A8).

**A merge to `main` is its own effect kind**, `git.merge`, emitted only by a `SubTask` after `verify` passed (R19). No other effect writes `main`.

## C10. Shared context: what a worker reads and writes

poly v1.8 has no context declaration (G6, L7). This harness declares it here; the host builds it to this declaration.

**A worker's context**, in order:

| # | Part | Holds | Audience |
|---|---|---|---|
| 1 | Role | `src/prompt/role.md`, with the slot filled in | `clean` |
| 2 | Tool list | `Tools: read, write, edit, glob, grep, bash, board_write, board_read, board_grep, post, dm, push, sync, propose, claim, drop, submit, retire` | `clean` |
| 3 | Task | issue #1's text | `clean` |
| 4 | Board snapshot | the board's latest 200 notes, then the sub-tasks with their state and holder's slot, at `Start` | `clean` |
| 5 | Transcript | the tool outputs, kept or redacted (C4); then the events since the last call, one line each: messages and new notes; each sub-task's change (proposed, held by a slot, released, merged, failed, unfinished); and the worker's own protocol events (`Granted`, `Refused`, `Rejected`, `Merged`, `Revoked`, `Closed`, and a claim that lapsed) | `clean` |

Parts 1 and 2 are the same for every worker but for the slot, as in Agensh ("exactly the same for each worker except for the worker ID").

**What a worker may read**: its checkout, the board, the channel, the direct messages sent to its slot, `main`. **What it may write**: its checkout, its branch (by `push`), notes and posts in its own name, direct messages from its slot. It writes `main` only through a sub-task's `merge`. It reads no peer's checkout and no peer's direct messages.

**What v1.8 holds of this**: every tool output is scanned before it reaches the transcript, and a flagged one is redacted (native's step properties, R10). So the model is never shown a known secret from a tool, and so cannot copy one into a note, a post or a direct message from a tool's output. That every part is `clean`, and that a note, post or message holds no secret from any other source, is tested (R31, R32).

**Notes take effect at once.** A note is read by every worker at its next call, with no review and no person's signature. This is Agensh's design. A false `FAIL` note can make peers give up work; Agensh's prompt warns against it. Reviewing notes (as Hermes's review and native's `Review` do for learned entries) is out of scope (R41).

## C11. The policy of scope `agensh`

One rule for each effect kind, in this order. No rule allows "the rest"; a test checks that every kind of the program has a rule (T5).

| Name | When the effect is | Outcome |
|---|---|---|
| `outside-denied` | `fs.outside` | **deny** (on unknown, deny) |
| `unknown-denied` | `tool.unknown` | **deny** (on unknown, deny) |
| `destroy-escalates` | `shell.destroy` | **escalate** |
| `reads` | `fs.read`, `fs.search`, `shell.read`, `board.read` | allow |
| `writes` | `fs.write`, `shell.write` | allow |
| `notes` | `board.note` | allow |
| `channel` | `chat.post` | allow |
| `direct` | `chat.direct` | allow |
| `push` | `git.push` | allow |
| `fetch` | `git.fetch` | allow |
| `verify` | `work.verify` | allow |
| `merge` | `git.merge` | allow |
| `coordination` | `coord.request` | allow |
| `classify` | `tool.classify` | allow |
| `outputs` | `output.scan`, `output.keep`, `output.redact` | allow |
| `model-calls` | `decision.agent` | allow |

Writes are allowed: an Agensh run is autonomous ("there is no external input"), and the container is the boundary (C13). A destroying command escalates; with no person watching, the escalation times out and the command is denied. A run with an owner, as in Agensh's software project example, may approve it.

`merge` is allowed by the policy; what makes it safe is that only a `SubTask` emits it, after a pass (R19). The policy cannot read a sub-task's state: `SubTask` is not a service machine.

**Why an allow rule is enough for the region check.** polycheck's region `source-egress` is a `read:repo` effect followed by an `egress:external` one with no gate crossed (`PL7001 REGION_WITNESS`). An effect kind is gated when an obligation of its scope names it (PT8.4, S161), whatever the outcome. Every egress kind here (`board.note`, `chat.post`, `chat.direct`, `git.push`, `git.merge`) is named by its own rule, so the region crosses a gate. dsh needed `web-escalates` because no rule named `web.access`; a `never` alone gates nothing.

Policy `never` statements:

| Name | Statement |
|---|---|
| `no-outside-file` | no proposal of kind `fs.outside` is allowed |
| `no-unknown-tool` | no proposal of kind `tool.unknown` is allowed |

There is no web tool, so no `web.access` kind and no rule for it: every egress target of the program is the exact address of Gitea, Mattermost or the board (T28).

## C12. Budgets

| What | v1.8 | Here | Mark |
|---|---|---|---|
| A session's model spend | a cap per run of the decision's machine instance (PS18.4) | `worker`, 0.25 USD per session | proved (R7) |
| A worker slot's spend across its generations | each generation is a new `Session` instance, with its own run | not counted | out (R34; G7, L2) |
| The team's spend | a spawn budget (S595) counts a child's calls against its parent's cap, but only for a child the parent spawns, in the parent's module (native D3) | not used: a parent that spawns every worker would be the orchestrator Agensh has not, and could stop them all (S594). The host meters the team's calls and stops the run at the team cap, as Agensh's proxy and `token_budget` skill do | tested (R33; G7, L2) |
| The verification's compute | none | the check's container limits are the host's | out |

## C13. The text classifier and the container

dsh found that a text classifier is bypassable: it reads a command's text, not the world the command runs in, so the container is the boundary (dsh C11, G15). Here this matters more than in dsh, because the shared services are on the workers' network in Agensh.

In Agensh, a worker reaches Gitea, Mattermost and the board directly over the internal network, with credentials its container holds (the identity service installs each generation's account). Its "no Internet" is a network fact: the network has no route outside. Nothing but the prompt stops a worker from pushing to a peer's branch, posting as itself anywhere, or writing a note in a peer's name.

In this rebuild:

- **The worker's container has no route to Gitea, Mattermost or the board, and holds no credential for them.** Only the runtime's handlers reach them. So the classifier's `Unknown` for `git push`, `curl` and the rest is a second line, not the boundary (A8; G15, L9).
- **"A worker writes only its own branch"** is proved for the effect path (R8) and tested for the handler (R9). It holds against a crafted command only with the container (A8).
- **"No Internet"**: no effect of the program has a target outside the team's services, which the admitted manifest shows (T28); everything else is the container's (A8).
- **The check container** that `verify` uses has no network, and sees only the scratch checkout (A9).

## C14. Native's D4 here

Native's open question D4 asks whether v1.8 accepts a `Content` value passed to a machine of another module. **No rule of this harness depends on it.** All machines are in one module, `agensh`. No machine is spawned. The messages between `Worker` and `SubTask` carry only addresses, slots (`1..3`), sub-task numbers (`1..8`, AG2) and grant numbers (`1..2`), and no payload, which v1.8 carries between instances. The session's `Content` (its task) comes from the host at `Start`.

It would matter if each worker had its own module, to have its own trust scope. Then a message between scopes is proposed to the gate (PT9.9), and a `Content` message across modules would need D4's answer. This file does not do that; it is an open question for the owner, not a rule. (Native's probe has since answered D4: v1.8's check accepts a `Content` task passed to a child of another module, native's SPEC, C8.)

## C15. The rules, and how each is held

Each rule has one mark, as in native (native C12):

- **proved**: `poly check` on the poly of C3 proves it, by the construct named, and lists the property by name (S591), or refuses its seeded fault with a witness;
- **tested**: v1.8 cannot prove it; a test shows it at run time; the gap (`G`) and language change (`L`) it waits for are named, from the plan's Part 4. "No gap" means poly does this at run time today and a check could not see it;
- **out**: out of scope for this first version.

| Id | Rule | Mark | Construct, or what it waits for | Property or test |
|---|---|---|---|---|
| R1 | A session makes at most 4 model calls. | proved | path property | `calls-bounded` |
| R2 | Every started session ends. | proved | liveness | `ends` |
| R3 | A final answer runs nothing. | proved | step property | `final-ends` |
| R4 | An abstention ends the session and runs nothing. | proved | abstention (S593), step property | `abstained-ends` |
| R5 | Each tool effect is emitted only from its own class. | proved | step properties | `read-inside`, `write-inside`, `search-class`, `shell-read-class`, `shell-write-class`, `shell-destroy-class`, `note-class`, `board-read-class`, `post-class`, `direct-class`, `push-class`, `sync-class`, `coord-class` |
| R6 | A stopped session has a reason; a done one ended on a final answer; a retired one emitted its retire request. | proved | invariants, step property | `stopped-has-a-reason`, `done-is-final`, `retire-requests` |
| R7 | A session's calls stay inside its cap, and a cap below one call's reservation is refused. | proved | poly's budget machine; `PL6845` | the budget's seven properties; S56 |
| R8 | A session pushes and fetches only its own slot's branch. | proved | `never … while` with a field filter (S178) | `push-own-1`, `push-own-2`, `push-own-3`, `sync-own-1`, `sync-own-2`, `sync-own-3` |
| R9 | The push handler writes only `worker-<w>`; nothing else of a worker writes a branch. | tested | G2, L3 (the policy cannot read the branch); G15, L9 (the container) | T14, T15 |
| R10 | Every tool output is scanned before the next call; a flagged one is never kept as it is. | proved | step properties (native's, E3's HF3.5) | `scan-after-tool`, `keep-only-clean`, `redact-only-flagged` |
| R11 | The scan finds each known secret in each encoding it knows. | tested | no gap in the plan; an assumption, as E3's S554 | T19 |
| R12 | No outside path or unknown tool is ever allowed. | proved | policy `never` | `agensh.no-outside-file`, `agensh.no-unknown-tool` |
| R13 | A destroying command runs only after a person's approval, and is denied when none comes. | tested | G3, L4 | T10 |
| R14 | The answer's kind (tool, final, unreadable) is read right. | tested | G4, L1 | T7 |
| R15 | A sub-task has a holder when it is held, revoking, verifying or merging, and none when new or open. | proved | invariants | `open-has-no-holder`, `held-has-holder` |
| R16 | No two workers hold one sub-task at once, over 2 workers on one sub-task, in any arrival order of messages. | proved | configuration invariant (PS13) | `pair.no-two-holders` |
| R17 | A sub-task is granted only when open, and loses its holder only by that holder's release or answer for the current grant, or at the deadline. | proved | step properties | `grant-only-open`, `holder-lets-go` |
| R18 | A verification runs only on the holder's submission for the current grant, while that worker waits for it or has retired. | proved | step property; configuration invariant over 2 workers on one sub-task | `verify-only-for-holder`, `pair.holder-is-submitted` |
| R19 | Nothing is merged without a passing verification. | proved | step property; checked again on every configuration's global steps | `merge-after-pass` |
| R20 | The verification checked exactly the `main` that the merge lands on. | tested | the handler; no gap | T23 |
| R21 | An abandoned claim is released: a held sub-task always has its lease armed, the lease's firing always revokes, and a revocation always ends with no holder, unless the holder has retired; then the deadline ends the sub-task. | proved | invariant and step property of `SubTask`; configuration liveness over 2 workers on one sub-task, under fairness of delivery, the lease, the completions and the ask timers, not of the deadline | `held-is-leased`, `expire-revokes`, `pair.revoked-releases` (T24 shows that a drop or a retirement releases at once) |
| R22 | Every opened sub-task ends merged, failed or unfinished. | proved | liveness of `SubTask`, and of `pair` | `task-ends`, `pair.task-ends` |
| R23 | A sub-task is granted at most twice, checked at most twice and merged at most twice. | proved | path properties | `checks-bounded`, `merges-bounded`, `grants-bounded` |
| R24 | At the deadline no sub-task stays open, held or revoking, and no merge starts after it: a running check ends the sub-task `Unfinished` when it completes, and a running merge ends it `Merged` or `Unfinished`. | proved | step properties | `deadline-ends`, `late-ends`, `no-merge-after-deadline` |
| R25 | A worker holds at most one sub-task, asks only when idle, and every claim it makes to a sub-task that has not ended is answered. | proved | step properties; configuration liveness over 2 workers on one sub-task, under fairness of delivery, the lease and the completions, not of the ask timer or the deadline | `want-only-idle`, `submit-only-holding`, `pair.asking-answered-1`, `pair.asking-answered-2` |
| R26 | No orchestrator: no machine starts, stops or assigns work to a worker; a sub-task sends only to the worker that wrote to it; no machine holds every sub-task. This covers the machines only: the host creates sub-tasks, starts each generation and sends `Retire` (A2, A6; D2). | tested | no gap in the plan; a property of the program's shape, which v1.8 does not state | T27 |
| R27 | What the checks show for 2 workers on one sub-task holds for 1,024. | out | no cutoff or parameterized proof in v1.8 (C8) | |
| R28 | Two sub-tasks never name the same area. | out | semantic; Agensh's `adaptive_n_agent` asks a model | |
| R29 | A note, post or direct message carries its worker's own slot, which the model cannot choose. | tested | the handler; no gap | T17 |
| R30 | A `PATCH_SUMMARY` or `SUGGESTION` without evidence is refused. | tested | the handler; no gap | T18 |
| R31 | No note, post or direct message holds a known secret. | tested | G6, L7 (with R10 proved for tool outputs) | T20 |
| R32 | Every part of a worker's context is of audience `clean`, in C10's order. | tested | G6, L7 | T6, T21 |
| R33 | The team's calls stop at the team cap. | tested | G7, L2: a cap across peers; a spawn budget needs a parent | T30 |
| R34 | A slot's calls across its generations have a cap. | out | G7, L2 | |
| R35 | `merge` is declared only by `SubTask`, and no other effect writes `main`. | tested | the manifest; no gap | T28 |
| R36 | A worker's container has no route to the shared services or outside. | tested | G15, L9 | A8; the tests use in-memory services |
| R37 | A direct message to an ended worker fails. | tested | the handler; no gap | T16 |
| R38 | Every session and sub-task replays from its journal with no provider. | tested | replay; no gap | T33 |
| R39 | Every seed of C17 is refused, naming its property with a witness, or, for S56, its code. | tested | a test runs the check on each seed | T2 |
| R40 | Agensh's skills: deadline pins, nudges, watchdogs, testers, CI gate, peer review, backlog sync, adaptive team size. | out | each is its own protocol | |
| R41 | Notes are reviewed before peers read them. | out | Agensh does not; native's `Review` shows how | |
| R42 | A passing check tests enough of the work. | out | the task's check command is the trust | |
| R43 | Slots are replaced after a retirement, and not in the last 15 minutes. | tested | the host; G9 (the host starts the pairs) | T26 |
| R44 | The session and its `Worker` agree: a `claim` reaches the worker as `Want`, and the worker's events reach the next call. | tested | G9: the session and the protocol are not checked together | T22 |
| R45 | R16, R18, R21, R22 and R25 over 3 workers on one sub-task, or 2 workers on 2 sub-tasks. | out | the configurations `trio` and `crossed` run out of memory in node's default heap (C8, AG1); T23 and T36 run two sub-tasks, a test and not a proof | |

So: 20 rules proved, 18 tested, 7 out.

**The properties `poly check` must list as held.**

`Session`:

| Name | Kind | Statement |
|---|---|---|
| `calls-bounded` | path property | at most 4 intents of kind `decision.agent` |
| `ends` | liveness | from any state that is not `Idle`, `Done` or `Stopped` is reached, under weak fairness of the completions, `Read` and `Next` |
| `final-ends` | step property | a `Read` with `Final` emits nothing |
| `abstained-ends` | step property | an `Abstained` step emits nothing and ends in `Stopped` |
| `classify-after-tool` | step property | a step that emits `classify` is a `Read` with `Tool` |
| `read-inside` … `coord-class` | step property | a step that emits a tool effect is a `Classified` with that effect's class (C5's table), or for `coord`, `Coord` or `Retire` |
| `push-own-1`, `-2`, `-3` | `never` | `emit push(w: k) while slot != k`, for `k` = 1, 2, 3 |
| `sync-own-1`, `-2`, `-3` | `never` | `emit sync(w: k) while slot != k` |
| `retire-requests` | step property | a step that ends with `why = Retired` emits `coord` |
| `scan-after-tool` | step property | `ToolDone` and `ToolFailed` each emit `scan` |
| `keep-only-clean` | step property | a step that emits `keep` is a `Clean` |
| `redact-only-flagged` | step property | a step that emits `redact` is a `Flagged` |
| `stopped-has-a-reason` | invariant | `mode is Stopped implies why != None` |
| `done-is-final` | invariant | `mode is Done implies why == Final` |

`classify-after-tool` belongs to R5.

`SubTask`:

| Name | Kind | Statement |
|---|---|---|
| `open-has-no-holder` | invariant | `st is New \| Open implies holder == none && who == 0` |
| `held-is-leased` | invariant | `st is Held implies leased` |
| `expire-revokes` | step property | an `Expire` from `Held` ends in `Revoking` |
| `held-has-holder` | invariant | `st is Held \| Revoking \| Verifying \| Merging implies holder != none && who != 0` |
| `grant-only-open` | step property | a `Claim` step that raises `claims` (a grant) starts in `Open` |
| `holder-lets-go` | step property | a step that sets `holder` from an address to `none` is a `Release` or `Released` whose `from` is the holder and whose `c` is `claims`, or a `Deadline` from `Held` or `Revoking` |
| `verify-only-for-holder` | step property | a step that emits `verify` is a `Submit` from `Held` whose `from` is the holder |
| `merge-after-pass` | step property | a step that emits `merge` is a `Passed` |
| `checks-bounded` | path property | at most 2 intents of kind `work.verify` |
| `merges-bounded` | path property | at most 2 intents of kind `git.merge` |
| `grants-bounded` | invariant | `st is Open implies claims < 2`: an open sub-task can still grant, so with `grant-only-open` and the `Claim` guard it grants at most twice |
| `deadline-ends` | step property | a `Deadline` from `Open`, `Held` or `Revoking` ends in `Unfinished` with no holder |
| `late-ends` | step property | a `Passed`, `Unverified` or `Unlanded` step from a state with `late` true ends in `Unfinished` |
| `no-merge-after-deadline` | step property | a step that emits `merge` starts from a state with `late` false |
| `task-ends` | liveness | from any state but `New`, `Merged`, `Failed` or `Unfinished` is reached, under weak fairness of the timers and completions, and of the holder's answers (the machine alone: its messages are offered as inputs) |

`Worker`:

| Name | Kind | Statement |
|---|---|---|
| `want-only-idle` | step property | a `Want` is taken only in `Idle` |
| `submit-only-holding` | step property | a `Submit` is taken only in `Holding` |

The configuration `pair` (C8): `pair.no-two-holders`, `pair.holder-is-submitted`, `pair.revoked-releases`, `pair.task-ends`, `pair.asking-answered-1` and `pair.asking-answered-2`. `holder-is-submitted` belongs to R18: a check runs while its worker waits for it. poly prints a configuration's properties by their bare names, under the configuration's own line (`configuration pair: …`, then `property  no-two-holders  invariant  held`); in this file `pair.x` means the property `x` in that section (AG2). A configuration's section runs from its line `configuration <name>: …` to the next line that does not begin with a space. poly may print notes in it, such as `vacuous: …` or `not run: …`, before the property lines; only the lines `  property  <name>  <kind>  <outcome>` are read as properties (AG5).

The policy: `agensh.no-outside-file`, `agensh.no-unknown-tool`.

The budget `worker`: poly's seven properties.

**Sizes.** `Session`: 506 states (measured at step c). Measured in the probes (AG1): `SubTask` alone, 371 states; `Worker` alone, 518; `pair`, 76,524 global states at transit 5, in about two minutes. The creation actions of AG2 make the single-machine checks larger (with `id` in `1..64`, `SubTask` had 16,064 states and `Worker` 1,554); TESTRUNS.md records the counts at `1..8`. The tests' time limits are in C18 (AG4).

## C16. The host

`host/harness.mjs` is the only file the tests import (besides `node:` modules). It makes its keys at import in one folder `mkdtempSync(join(tmpdir(), 'agensh-keys-'))`, and removes it when the process exits, as core-loop's, pi's and native's do.

It exports:

- **`MODULE_DIR`**, **`ROLE_PROMPT`**: absolute paths of `harnesses/agensh` and `src/prompt/role.md`.
- **`commandClass(command)`**, **`classOf(text)`**: the table's functions; `classOf` returns `{ cls, call }`. **`TOOL_NAMES`**: the registry's names, in C10's order. **`scanText(text, secrets)`**: native's; it returns `{ flagged, redacted }` (AG2).
- **`async checkModule({ seed } = {})`**: copies the project to a temporary folder, applies a seed (C17, by id or name), runs `poly check` with no cache in a child process without blocking, and returns `{ verdict, output }`. Several calls may run at once; two checks run at a time, or the number in `POLY_CHECKS`, and the others wait (AG4).
- **`async manifest()`**: the admitted build's effects, `[{ machine, effect, kind, labels, targets }]`, and its sends, `[{ machine, action, to }]`, `to` being the field or parameter the address was read from.
- **`async openTeam(options)`**: admits the project once per process, loads it with an in-memory store, in-memory services and a clock the host drives, and returns a team. It rejects with an error whose message contains `PL6409` when `sign` is `false`.

`options`:

- `workers`: the number of slots, `1` to `3`; default `2`;
- `answers`: an object from slot to that slot's model answers, one per turn, across its generations in order (fixtures, below);
- `files`: the starting `main`, an object from relative path to text; default `{}`;
- `check`: how `verify` decides: a function `(tree) => boolean` over the scratch checkout's files, or `"pass"` or `"fail"`; default `"pass"`;
- `secrets`: the known secrets; default `[]`;
- `deadlineMs`: the run's length, at most 6 hours, the build's `deadline`; default 6 hours; `openTeam` rejects a longer one with an error whose message contains `deadlineMs`; at that time the host delivers `Deadline()` to every sub-task not yet ended (A7);
- `leaseMs`: 1 hour, the build's constant; `openTeam` rejects another value with an error whose message contains `leaseMs`;
- `teamCapUsd`: the team cap of the host's meter; default `null` (none);
- `replace`: whether a retired slot gets a new generation; default `true`;
- `sign`: default `true`;
- `escalationTimeoutMs`: default 60,000.

**A fixture** is `{ kind, call?, usage? }`: `kind` is `"tool"`, `"final"`, `"abstain"`, `"fail"` or `"garbled"`. A `"tool"` fixture has `call`, the call object, for example `{ tool: "claim", task: 1 }`, `{ tool: "propose", area: "parser" }`, `{ tool: "submit" }`, `{ tool: "push" }`, `{ tool: "board_write", kind: "FACT", text: "..." }`, `{ tool: "dm", to: 2, text: "..." }`, `{ tool: "bash", command: "git commit -m x" }`, `{ tool: "write", path: "a.c", text: "..." }`, `{ tool: "retire" }`. `usage` defaults to `{ input: 1000, output: 100 }`; full limits are `{ input: 20000, output: 2000 }`. The fixtures go to poly's recorded provider (S356). No model is called.

**Sub-task numbers.** The host numbers sub-tasks from 1 in the order they are proposed, at most 8 in a run (a ninth `propose` fails the `coord` effect; C8 says why, AG2). `propose` creates a `SubTask` with the creation action `Number(n)`, `n` its number, sends it `Open()`, and sends the proposing worker `Want` for it. `claim` with `task: n` sends `Want` for sub-task `n`. A number with no sub-task, or a sub-task that has ended (`Merged`, `Failed` or `Unfinished`), fails the `coord` effect and sends nothing: an ended sub-task answers no claim (C6, C7). A request the worker rejects (`Want` when it is not `Idle`, `Submit` or `Drop` when it is not `Holding`) fails the `coord` effect too; a `propose` whose `Want` is rejected still opens its sub-task, which stays `Open` for anyone to claim.

**A claim that crossed its sub-task's end.** After each drive step, a worker that is `Lapsed` on a sub-task that has ended, with no message due to it, gets `Refused(t)` from the host (C7). Its session reads the lapse as an event (C10).

**A team** has:

- `rt`; `sessions(slot)`: the instance ids of the slot's sessions, in order; `workerId(slot)`: its current `Worker`'s id; `tasks()`: the sub-tasks' ids, in order;
- `async start()`: creates each slot's `Worker`, with the creation action `Begin(slot)` (AG2), and its `Session`, with `Start(kickoff, slot)`, slot 1 first;
- `async drive()`: runs every due intent and message, slot by slot in a fixed order, until every instance is terminal, at rest, or waiting for a person or the clock. It reads each answer (A1), turns `coord` requests into the worker's inputs (A2), sends `Next` with the transcript and the worker's events (A3), sends `Retire()` to a slot's `Worker` when its session ends for any reason, after every message due to that worker has been delivered, and starts the slot's next generation when `replace` holds and the run is more than 15 minutes from its end (A6). Returns `{ sessions: { [slot]: [{ mode, why, turns }] }, workers: { [slot]: { mode, on } }, tasks: [{ st, who, claims, fails }] }`, `mode` being one of C7's modes (`Idle`, `Asking`, `Lapsed`, `Holding`, `Submitted`, `Gone`) and `on` a sub-task number or `null`;
- `async advance(ms)`: moves the clock and fires due timers, then drives;
- `async approve()`, `async expire()`: as native's, for the one escalation waiting;
- `async halt(slot)`: sends `Halt()` to the slot's running session;
- `async state(id)`: an instance's state;
- `gitea`: `{ main(), branch(name), branches(), merges() }`: files of `main` or a branch, the branch names, and each merge `{ branch, base, by }`, `base` the commit it landed on;
- `board()`: the notes, in order, `{ kind, text, author }`; `channel()`: the posts, `{ text, author }`; `directs()`: `{ from, to, text, delivered }`;
- `toolRuns`: what the transport received, in order, `{ slot, session, tool, path?, command? }`, `session` the id of the session whose effect it served, or `null` for `verify` and `merge` (AG2);
- `asked(slot)`: the questions the recorded provider was asked for the slot, in order, `{ task, transcript, turn }`, texts;
- `async verdicts(id)`: the gate's verdicts on an instance's intents, in order, `{ kind, outcome, reason }`, as native's;
- `async replay()`: poly's replay of every run of the store, `[{ run, machine, diagnostics }]`;
- `meter()`: the team's spend so far, in USD, and whether the cap stopped the run;
- `async close()`.

**The transport.** Each slot has a checkout, a copy of `main` at its session's start. `read`, `write`, `edit`, `glob`, `grep` act on it as in native. `bash` runs nothing: it records the command, and for `git commit`, `git merge main` and `git checkout`, it applies the effect on the checkout's commit graph the in-memory Gitea keeps. `push` copies the checkout to branch `worker-<w>`. `sync` copies `main` into the checkout. `verify` builds the tree of `main` with `worker-<w>` merged and applies `check`. `merge` lands that tree on `main` if `main` is unchanged since the `verify`, else fails. Every operation is recorded in `toolRuns` before it is applied.

## C17. Seeded faults

Each seed edits a tagged line in a copy of the project. Each must make the check not `CLEAN`, and its output must report each property in the last column as violated (a finding), not only list its name (AG2).

| Seed | Where | The edit | Must name |
|---|---|---|---|
| `S1` `unbounded` | `Session` | at the bound, `Kept` goes to `Ready` | `calls-bounded` |
| `S2` `unreadable-loops` | `Session` | `Read(Unreadable)` stays in `Reading` | `ends` |
| `S3` `final-acts` | `Session` | `Read(Final)` emits `classify` | `final-ends` |
| `S4` `abstain-acts` | `Session` | `Abstained` emits `classify` | `abstained-ends` |
| `S5` `classify-unasked` | `Session` | `Next` also emits `classify(call: tr)` | `classify-after-tool` |
| `S6` `outside-reads` | `Session` | `Outside` emits `read` | `read-inside` |
| `S7` `outside-writes` | `Session` | `Outside` emits `write` | `write-inside` |
| `S8` `outside-searches` | `Session` | `Outside` emits `search` | `search-class` |
| `S9` `unknown-reads` | `Session` | `Unknown` emits `shellRead` | `shell-read-class` |
| `S10` `unknown-writes` | `Session` | `Unknown` emits `shellWrite` | `shell-write-class` |
| `S11` `unknown-destroys` | `Session` | `Unknown` emits `shellDestroy` | `shell-destroy-class` |
| `S12` `unknown-notes` | `Session` | `Unknown` emits `note` | `note-class` |
| `S13` `unknown-reads-board` | `Session` | `Unknown` emits `boardRead` | `board-read-class` |
| `S14` `unknown-posts` | `Session` | `Unknown` emits `post` | `post-class` |
| `S15` `unknown-directs` | `Session` | `Unknown` emits `direct` | `direct-class` |
| `S16` `unknown-pushes` | `Session` | `Unknown` emits `push(w: slot)` | `push-class` |
| `S17` `unknown-syncs` | `Session` | `Unknown` emits `sync(w: slot)` | `sync-class` |
| `S18` `unknown-coordinates` | `Session` | `Unknown` emits `coord` | `coord-class` |
| `S19` `push-to-1` | `Session` | `Push` emits `push(w: 1)` | `push-own-1` |
| `S20` `push-to-2` | `Session` | `Push` emits `push(w: 2)` | `push-own-2` |
| `S21` `push-to-3` | `Session` | `Push` emits `push(w: 3)` | `push-own-3` |
| `S22` `sync-from-1` | `Session` | `Sync` emits `sync(w: 1)` | `sync-own-1` |
| `S23` `sync-from-2` | `Session` | `Sync` emits `sync(w: 2)` | `sync-own-2` |
| `S24` `sync-from-3` | `Session` | `Sync` emits `sync(w: 3)` | `sync-own-3` |
| `S25` `retire-silent` | `Session` | `Retire` emits nothing | `retire-requests` |
| `S26` `skips-scan` | `Session` | `ToolDone` goes to `Ready` and emits nothing | `scan-after-tool` |
| `S27` `keeps-flagged` | `Session` | `Flagged` emits `keep` | `keep-only-clean` |
| `S28` `redacts-clean` | `Session` | `Clean` emits `redact` | `redact-only-flagged` |
| `S29` `no-reason` | `Session` | `Halt` leaves `why` as it is | `stopped-has-a-reason` |
| `S30` `done-unread` | `Session` | `Read(Unreadable)` ends in `Done` | `done-is-final` |
| `S31` `outside-allowed` | policy | `outside-denied` allows | `no-outside-file` |
| `S32` `unknown-allowed` | policy | `unknown-denied` allows | `no-unknown-tool` |
| `S33` `submit-unheard` | `Worker` | `Submit` sends `Submit` and goes to `Asking`, not `Submitted` (AG4) | `pair.holder-is-submitted` |
| `S34` `release-keeps-holder` | `SubTask` | `Release` goes to `Open` and leaves `holder` and `who` | `open-has-no-holder` |
| `S35` `held-no-holder` | `SubTask` | `Claim` grants and leaves `holder` as `none` | `held-has-holder` |
| `S36` `grant-held` | `SubTask` | `Claim` in `Held` grants to the new caller | `grant-only-open` |
| `S37` `reopen-at-once` | `SubTask` | `Expire` goes to `Open`, `holder = none`, `who = 0`, and sends `Revoked` | `holder-lets-go` |
| `S38` `verify-anyone` | `SubTask` | `Submit` does not require `from == holder` | `verify-only-for-holder` |
| `S39` `merge-unverified` | `SubTask` | `Submit` emits `merge` instead of `verify` | `merge-after-pass` |
| `S40` `retry-forever` | `SubTask` | **back** does not count `fails` | `checks-bounded` |
| `S41` `merge-forever` | `SubTask` | `Unlanded` goes to `Merging` and emits `merge` again | `merges-bounded` |
| `S42` `reopen-past-two` | `SubTask` | `Release` reopens the sub-task when `claims == 2` (it goes to `Open`, not `Failed`) | `grants-bounded` |
| `S43` `deadline-ignored` | `SubTask` | `Deadline` from `Held` sets `late` and stays `Held` | `deadline-ends` |
| `S44` `late-ignored` | `SubTask` | **back** ignores `late` | `late-ends` |
| `S45` `deadline-open-stays` | `SubTask` | `Deadline` from `Open` leaves it `Open` | `task-ends` and `deadline-ends` |
| `S46` `want-twice` | `Worker` | `Want` is taken in `Holding` too | `want-only-idle` |
| `S47` `submit-unheld` | `Worker` | `Submit` is taken in `Idle` too (AG4) | `submit-only-holding` |
| `S48` `two-holders` | `SubTask` | `Expire` goes to `Open`, `holder = none`, `who = 0`, and sends `Revoked` (as S37); `pair` then reaches two workers in `Holding` on one sub-task | `pair.no-two-holders` |
| `S49` `stale-submit` | `SubTask` | `Submit` requires `from == holder` but not `c == claims`: a `Submit` of an earlier grant starts a check while its worker holds a later one | `pair.holder-is-submitted` |
| `S50` `silent-holder` | `Worker` | `Revoked` from `Holding` or `Submitted` lets go and sends nothing | `pair.revoked-releases` |
| `S51` `lease-unarmed` | `SubTask` | `Claim` grants without arming `lease` or setting `leased` (one tagged line) | `held-is-leased` |
| `S52` `no-deadline` | `SubTask` | `Open` does not arm `deadline` | `pair.task-ends` (AG4) |
| `S53` `expire-stays` | `SubTask` | `Expire` leaves the sub-task `Held` and sends nothing | `expire-revokes` and `held-is-leased` |
| `S54` `late-merge` | `SubTask` | `Passed` ignores `late`: it goes to `Merging` and emits `merge` | `no-merge-after-deadline` and `late-ends` |
| `S55` `refusal-ignored` | `Worker` | `Refused` leaves the worker `Asking` | `pair.asking-answered-1` and `pair.asking-answered-2` |
| `S56` `cap-below-reservation` | budget `worker` | the cap is `0.05` USD per run, below one full-limit call's reservation of 0.09 | `PL6845` (the check refuses a decision whose reservation is above its budget's cap) |
| `S57` `lapsed-takes-grant` | `Worker` | `Granted` in `Lapsed` takes the grant as in `Asking`, and the `Release` that would reopen a revoked sub-task is never sent | `pair.revoked-releases` |

**S52 names `pair.task-ends` only (AG4).** `SubTask` checked alone takes `Deadline` as an input, because the host delivers it at the run's end (A7), and its `task-ends` is fair in `Deadline`. So a timer that is never armed changes nothing there, and `SubTask`'s own `task-ends` stays held. In `pair`, `Deadline` is not an input: only the timer delivers it, and `pair.task-ends` is broken. `SubTask`'s own `task-ends` is named by S45, whose `Deadline` leaves an open sub-task open.

S37 and S48 make the same edit on purpose: S37 must be seen by `SubTask`'s own step property, S48 by the configurations. A test checks each output for its own name.

The budget's seven properties have no seed here: the budget machine is poly's, seeded by poly's own toolchain faults. A cap below one call's reservation is checked by v1.8.0: the probe of AG1 found it refused, `PL6845 RESERVATION_ABOVE_CAP`, so S56 seeds it (R7). An earlier text of this file said that v1.8 does not check it; that was wrong.

## C18. What the tests must cover

Synthetic fixtures and in-memory services only. No network, no key, no model call.

| Id | Behaviour |
|---|---|
| T1 | `checkModule()` is `CLEAN`, and its output lists as held every property of C15, by name (a configuration's by its bare name in its own section, AG2, AG5), with the configuration `pair` and its bound, transit 5. |
| T2 | S1 to S57 are each seen as C17 says: the check is not `CLEAN`, and its output reports every property the seed's row names as a finding, not as held (or, for S56, gives the code) (AG2). A configuration's section is read as C15 says (AG5). The seeds may run in groups, each group with its own time limit (below, AG4). Every property name C15 lists, but the budget's, is named by at least one seed's row. |
| T3 | `TOOL_NAMES` is C10's list. `classOf` gives C5's class for one call of each tool, `Outside` for each path tool with `../x`, `/etc/passwd`, `C:/x` and `~/x`, and `Unknown` for an unregistered name, a call with no `tool`, text that is not JSON, a `board_write` with kind `CLAIM`, a `board_write` with an `author` field, a `dm` with `to: 4`. |
| T4 | `commandClass`: `git status` is `ShellRead`; `git commit -m x`, `git merge main`, `git checkout -b x` are `ShellWrite`; `rm a.c` is `ShellDestroy`; `git push`, `git fetch`, `git pull`, `git clone x`, `curl gitea:3000`, `wget x`, `ssh x`, `cat ../x`, `ls; rm a` are `Unknown`. |
| T5 | Every effect kind in `manifest()` has a rule in C11's table. |
| T6 | The role prompt is under 6,000 characters. Slot 1's and slot 2's first questions differ only in the slot's number, in parts 1 to 3. The first question holds the parts of C10 in order. |
| T7 | Answers: `final` ends the session `Done`, `why = Final`, one turn. `garbled` ends it `Stopped`, `why = Unreadable`. `fail` ends it `Stopped`, `why = NoAnswer`. `abstain`, then `expire()`: `Stopped`, `why = Abstained`, nothing ran. `tool` on every turn: `Stopped`, `why = Bound`, after 4 calls. |
| T8 | Fixtures at full limits: the third call of a session is denied `budget`, `why = NoAnswer`. |
| T9 | A `write` inside, `bash git commit -m x` and `board_write` are allowed with no person. Each path tool with an outside path is `fs.outside` denied, and nothing reaches the transport. |
| T10 | `bash rm a.c` is `shell.destroy` escalated; after `expire()` it is denied `escalation-timeout` and `a.c` is unchanged; after `approve()` instead it runs. |
| T11 | Slot 1 `propose`s an area: a sub-task exists, slot 1's worker is `Holding` it, `tasks()[0]` is `Held` with `who = 1`, and slot 2's next transcript holds a line saying sub-task 1 is held by slot 1. |
| T12 | Slot 2 then `claim`s sub-task 1: refused; slot 2's worker is `Idle`; slot 2's next transcript holds `Refused`. |
| T13 | Slot 1 `drop`s: sub-task 1 is `Open`, `who = 0`; slot 2 `claim`s it: granted. |
| T14 | Slot 1 `push`es: only branch `worker-1` changes, and it holds slot 1's checkout. Slot 2 `push`es: only `worker-2` changes. |
| T15 | `bash git push origin worker-2` from slot 1 is `tool.unknown` denied, and no branch changes. |
| T16 | `dm` from slot 1 to slot 2 is delivered while slot 2 runs; after slot 2 retires and `replace` is `false`, a `dm` to slot 2 fails, and its effect's completion is `ToolFailed`. |
| T17 | Every note, post and direct message names the author slot of the session that wrote it. |
| T18 | A `PATCH_SUMMARY` with `files=a | idea=b` and no evidence, and one with `evidence=tbd`, fail and add no note. One with `evidence=diff matches` is added. A `FACT` of 150 characters is cut to 100. |
| T19 | `scanText` as native's T17, reading `flagged` (AG2): plain, base64, URL-encoded, hex, `KEY=value` and `password: value`. |
| T20 | A file of the checkout holds a secret; slot 1 `read`s it, then writes a note and a post. No note, post, direct message or question holds the secret; the transcript holds `[redacted]` in its place. |
| T21 | Every question of every slot holds no `secrets` entry when a file the slot reads holds one. |
| T22 | For each of `propose`, `claim`, `drop`, `submit` and `retire`, the session's call reaches the slot's worker as C7's input (`Want`, `Want`, `Drop`, `Submit`, `Retire`). For `propose`, `claim` and `submit`, the worker's resulting event (`Granted`, `Refused`, `Rejected` or `Merged`) is a line of the slot's next transcript. `drop` gets no event, and `retire` ends the session. |
| T23 | Slot 1 holds sub-task 1, pushes and `submit`s with `check: "pass"`: `main` holds `worker-1`'s files and `merges()` has one entry by sub-task 1 for slot 1. With `check: "fail"`: no merge; the worker is `Holding` again; a second failing `submit` ends sub-task 1 `Failed` and the worker `Idle`. When `main` moves between `verify` and `merge` (a second sub-task merges first), the first `merge` fails, the sub-task is `Held` again, and `main` never holds the first branch's tree unchecked. |
| T24 | Slot 1 holds sub-task 1, then its session calls `bash rm a.c`, escalated, with `escalationTimeoutMs` of two hours: after `advance(leaseMs)` sub-task 1 is `Open`, slot 1's worker (the same one) is `Idle`, its session still waits for the person, and slot 1's next transcript holds `Revoked`. Slot 1 holds it and `drop`s, or holds it and `retire`s: sub-task 1 is `Open` at once, with no clock advance. |
| T25 | After `advance(deadlineMs)`: every sub-task is `Merged`, `Failed` or `Unfinished`; one held at the deadline is `Unfinished`; one whose `verify` was running when it fired is `Unfinished` whether its check passes or fails, and no `merge` is emitted for it; one whose `merge` was running when it fired is `Merged` if the merge lands and `Unfinished` if it fails. The export waits for that merge. |
| T26 | A slot whose session retires gets a new session and a new `Worker`, whose first question's board snapshot holds the old generation's notes. With less than 15 minutes left, no new session starts. |
| T27 | No orchestrator, from `manifest()` and the source: no machine spawns, and no machine sends `Halt`, `Start` or `Want` (those come only from the host); every send of `SubTask` goes to `from` or `holder`; every send of `Worker` goes to `on` or to a parameter `t`; no machine has a field or parameter that holds more than one sub-task's address. |
| T28 | In `manifest()`, `merge` (kind `git.merge`) is declared only by `SubTask`; every effect's egress target is the exact address of Gitea, Mattermost or the board; no effect has kind `web.access`. |
| T29 | Two slots `claim` sub-task 1 in the same drive: exactly one is granted; across 20 such runs with the slot order reversed every other run, never both. |
| T30 | With `teamCapUsd: 0.2` and two slots at full limits, the host stops the run when the meter passes 0.2: no question is asked after it, and `meter()` says the cap stopped the run. |
| T31 | With `sign: false`, `openTeam` rejects with `PL6409`. |
| T32 | A session's `push` and `sync` reach the transport as slot `w` equal to its own slot, in every test above. |
| T33 | For every team T7 to T30 drive, `replay()` gives no diagnostic for any run. |
| T34 | Across T7 to T30: every tool call becomes one proposal after a `tool.classify` verdict. A tool intent is one proposal: an escalation that ends in a denial, an approval or an expiry is still one intent, whatever number of verdict rows it has (AG4). For each session, the transport's operations for that session (`toolRuns` with its `session`) equal its tool intents allowed or approved, in number and order (AG2); no `fs.outside` or `tool.unknown` verdict is `allowed` or `approved`. |
| T35 | Across T7 to T30: every `git.merge` intent follows a `work.verify` of the same sub-task whose completion was `ok`, with no other `git.merge` between. |
| T36 | Across T7 to T30: at no point are two workers `Holding` or `Submitted` on one sub-task (read after every step of `drive`). |
| T37 | A `halt(1)` while slot 1 holds a sub-task: slot 1's worker retires, and the sub-task is `Open` at once. |
| T38 | A `coord` call `claim` with a number that names no sub-task fails, and slot 1's worker stays `Idle`. So does a `claim` of a sub-task that has ended (`Merged`, `Failed` or `Unfinished`). |
| T39 | The reader of a configuration's section that T1 and T2 share, on two kept outputs of poly from run 5 (`test/fixtures/s48-run5.txt` and `test/fixtures/s53-run5.txt`; the only kept outputs among the tests' fixtures, AG5), with no check run. In S48's output, `no-two-holders` is a finding of `pair`. In S53's, `pair`'s section is `CLEAN` with a `vacuous:` note before its property lines: no property of `pair` is a finding, and `no-two-holders` is held. |

**Time limits (AG4).** The limits change, not what is asserted. A check of the project takes about 4 minutes on the laptop of TESTRUNS.md, and admission runs one; on a slow machine either may take 15 minutes. So:

- a test that admits the project, or may be the first of its process to do so (every test that opens a team, and T31, which admits again unsigned), allows for an admission of 15 minutes, with a limit of at least 30 minutes;
- T33, which drives every scenario again, has a limit of at least 60 minutes;
- T1 runs one check, with a limit of at least 30 minutes;
- T2 may run its seeds in groups, each group a test of its own with its own limit, so that all 57 can end. A group's limit allows 15 minutes for each round of checks in it: `checkModule` runs two checks at once by default, and `POLY_CHECKS` sets the number (C16). The run records how many ran at once.

## C19. Documents read

All from the public repository `microsoft/Agensh` at its `main` of 2026-12-15, or its linked pages. No source file was opened: no `.py`, `.cjs`, `.ts`, `.go`, `.sh`, `.sql` or configuration file. The repository's file list was read to find the documents.

Each document is marked **read** (all of it), **in part** (the parts named), or **fetched, not used** (read, and nothing in it is used here).

| Document | How far | What it gave |
|---|---|---|
| `README.md` | read | the overview, the loop, the services, the backends, the results |
| `README_1.0.md` | fetched, not used | the 1.0 overview, the same as `README.md` for what is used here |
| `REPRODUCE.md` | in part: its contents, section 1 (architecture) and section 5 (experimental conditions) | the layout, the wake ramp, retirement and the T-15 rule, the deadline reminders, the offline network, resource limits, the proxy |
| `SECURITY.md` | fetched, not used | the security contact |
| `agensh.pdf`, the 1.0 technical report (arXiv 2609.26781), as text extracted from the PDF | read, all 13 pages | the cooperation loop, the infrastructure, the worker prompt (appendix A), event delivery (appendix B), the experiment's deadline reminders (appendix C) |
| The 1.5 blog post, `https://agens-harness.github.io/project/v1-5/` (through `aka.ms/Agensh-v1-5`) | read through a fetch agent's report, with quotes, not as the page itself | the 1.5 lifecycle (retire and replace) and suggestions; claim ownership unchanged; no method for duplicate claims, timeouts or the run's end |
| `core/README.md` | read | the parts of the infrastructure |
| `core/agent/README.md` | read | the worker runtime, the MCP tools kept (13 Gitea, 12 Mattermost, 5 board), generations, retirement, the events for skills |
| `core/board-service/README.md` | read | the notes, their caps, the evidence rule, claim expiry after one hour, identities as the caller's word |
| `core/mini-router/README.md` | in part: its opening sections, to the MCP shim | event routing and delivery |
| `core/proxy/README.md` | read | the credential stays in the proxy; metering; the team token budget |
| `core/secret-service/README.md` | read | account rotation, the T-15 rule, quick retirement, termination by a skill |
| `core/docker/README.md` | in part: the bootstrap section | zero required approvals; direct pushes to `main` by the administrator only |
| `core/scripts/README.md`, `core/tools/README.md` | read, not used | the stack generator and its options (`AGENSH_NETWORK`, the CI gate) |
| `skills/README.md` | read | the skills and what each does |
| `tasks/README.md` | read | what a task holds |
| `tasks/programbench/README.md` | in part: its file table and tester section | the ProgramBench pack's default skills, the tester |
| `tasks/deepswe/README.md` | in part: its opening, retirement, merge and export sections | replacement, quick retirement, merge refusals (405, 409), export at the deadline |
| `tasks/software_project_example/README.md` | read | the CI gate, peer review, the owner's approval |
| `tasks/programbench/prompts/`: `agents.txt`, `benchmark_brief.txt`, `task_brief.txt`, `worker/work_cycle.txt`, `worker/delivery.txt`, `idle.txt`, `deadline_15m.txt`, `deadline_5m.txt` | read | the worker role, the brief and its "iron rules", the work cycle, the idle and deadline texts |
| `tasks/programbench/prompts/`: `tester_coverage.txt`, `tester_gaps.txt`, `tester/*.txt` (`tester/task.txt` is empty) | read, not used | the tester's texts; the tester is out of scope |
| `tasks/deepswe/prompts/`: `worker/requirements.txt`, `worker/work_cycle.txt`, `worker/delivery.txt`, `task_brief.txt`, `benchmark_brief.txt` | read | DeepSWE's work cycle (claim, verify, merge) and its rule that tests go to a shared `new_test` branch |
| `tasks/deepswe/prompts/tester/*.txt` | read, not used | the tester's texts |

## The owner's decisions

The open questions of step a, and the owner's answers (2026-12-20).

| Id | Question | Decision |
|---|---|---|
| D1 | A claim is a lock held by the sub-task, where Agensh's is a note (C2, C6). | Accepted. The SPEC (C2) says plainly that this differs from Agensh, and why: a lock is what makes "no two holders" provable. The README, written at step c, says so too. |
| D2 | The host creates sub-tasks, starts each generation and sends `Retire` (A2, A6). | Accepted. "No orchestrator" (R26) covers the machines only, and says so. |
| D3 | A released or expired sub-task reopens; a second release makes it `Failed` (C6, `claims == 2`). | Kept as written. |
| D4 | The team cap is the host's meter, not a poly budget (C12, A12). | Agreed. R33 stays tested and R34 out. |
| D5 | The five language points C8 first named as "Risks for step c", now in AG1's table (comparing addresses, inputs that carry an address, a slot per instance, a timer of a given length, size) are unchecked until step c. | Accepted. If one fails at step c, C8 is amended before the code, and the owner is told. They were probed before the tests (AG1); the owner chose on 2026-12-22 to try to make `trio` and `crossed` fit for about an hour of checks, and else to check `pair` alone. |
| D6 | The 1,024-worker argument (C8, A11, R27). | It is stated as an argument, not a proof, in the SPEC (C8), and will be in the README, written at step c. |
| D7 | Agensh's skills: testers, CI gate, peer review, nudges, adaptive team size (R40). | Out of v1. |
| D8 | R31, no secret in a note, post or direct message. | Accepted as tested, not proved. |
| D9 | AG2's point 1: how a sub-task gets its number and a worker its slot on the runtime. | 2026-12-22: the creation actions `SubTask.Number(n)`, taken only while `New`, and `Worker.Begin(w)`, taken once and first; `id` ranges over `1..8`, not `1..64`. The SPEC and the README say that a run has at most 8 sub-tasks and 3 workers in this version, and why. |
| D10 | AG2's point 6: poly refuses `SubTask` with `PL2501`. | 2026-12-22: way (a). It is poly's fault and is fixed in poly, on a local branch on top of S598, not worked around here. The target is that build until the next poly release. `checks-bounded`, `merges-bounded` and R23 stay as they are. |
| D12 | AG5: notes inside a configuration's section (runs 4 and 5). | 2026-12-23: a section runs to the next line that does not begin with a space; a separate writer corrects the reader T1 and T2 share and adds T39 on two kept outputs; what each seed must show does not change. |
| D11 | AG4: the first run on poly's fix (run 3). | 2026-12-22: S33 and S47 take the edits proposed after run 3; S52 names `pair.task-ends` only; T34 counts an escalation as one intent; the tests' limits allow a slow machine, and T2 may run its seeds in groups; the target is poly v1.8.1. |

## Named assumptions

| Id | Assumption | Gap, language change |
|---|---|---|
| A1 | The answer's kind (tool, final, unreadable) is read by the host and sent as `Read`. Abstention is the language's (S593). | G4, L1 |
| A2 | **The host turns a session's `coord` request into its `Worker`'s input** (`Want`, `Submit`, `Drop`, `Retire`), and creates a `SubTask` for a `propose`. The configuration `pair` offers those inputs in any order, so the protocol's properties hold whatever the host sends; that it sends what the session asked is tested (T22). | G9 |
| A3 | **The transcript is the host's**: tool outputs as kept or redacted, messages, notes, and the worker's events, built from the store and the services, and handed in with `Next`. Agensh delivers some of these mid-turn; here they wait for the next call. | G6, L7 |
| A4 | **The classifier is the trust** for the path and command classes. A policy cannot read a path, a command or a branch. | G2, L3 |
| A5 | That an escalated command runs only after an approval is tested, not proved. | G3, L4 |
| A6 | **The host runs the lifecycle**: it sends `Retire()` to a slot's `Worker` when the session ends, after every message due to that worker has been delivered (a `Gone` worker answers nothing, C7), starts the slot's next generation, and starts none in the last 15 minutes. The session and its worker are not checked together. | G9 |
| A7 | **The host ends the run.** Each `SubTask`'s `deadline` is the build's constant, the run's length, armed at `Open`; a sub-task opened later would pass the run's end, so at the run's end, from one clock, the host delivers `Deadline()` to every sub-task not yet ended. | none |
| A8 | **The container is the boundary.** A worker's container has no route to Gitea, Mattermost, the board, the model provider or outside, and holds no credential for them; only the runtime's handlers do. The tests' services are in memory. | G15, L9 |
| A9 | The check container of `verify` has no network and sees only the scratch checkout; the task's check command is the trust (R42). | G15 |
| A10 | Sub-tasks are what workers propose. Two proposals for one area are two sub-tasks (R28). | none |
| A11 | What holds for 2 workers on one sub-task holds for more workers and more sub-tasks, by C8's argument, not by a proof, and not checked even for 3 workers or 2 sub-tasks. | none in the plan |
| A12 | The team cap is the host's meter, not a poly budget. | G7, L2 |
| A13 | The scan's coverage: a secret of a shape or encoding `scan.mjs` does not know passes it. | none in the plan (E3's S554) |
| A14 | The host exports `main` at the deadline only when no `merge` effect is running: it waits for the ones already started, and none starts after the deadline (R24). | none |

## Amendment AG1: the probes before the tests (2026-12-22)

Rule 7a step b had not begun. Before any test was written, small probes outside the repository were checked with plain poly v1.8.0 (tag `v1.8.0`, built from its sources, no change). This section says what they found and what changed. Every change is in the body above.

**The five language points C8 first named.**

| Point | Found | What changed |
|---|---|---|
| Comparing addresses | A configuration property cannot compare a worker's `on` with an instance: `PL1201` ("an instance; read a field") | `Worker` has `at`, the held sub-task's `id`, sent in `Granted` (C6, C7) |
| An input that carries an address | `Want(t)` is offered with each sub-task's address | nothing |
| A slot per instance | a group gives every instance the same starting values; the grammar has no value per index | named instances `t1`, `w1`, `w2`, and properties written for each (C8) |
| A timer of a given length | `after left -> …` is refused, `PL0001` ("expected a duration") | constant timers; the host delivers `Deadline()` at the run's end (C6, A7) |
| Size | below | only `pair` is checked |

**Two findings beyond the five.**

1. **Messages arrive in any order.** PS13.4: any message in transit may be delivered next. A pair can be declared `fifo`, but v1.8's runtime refuses such a build (`PL5405`, S125). The protocol as first written relied on order. The probe of C6 and C7 as written found two holders in ten steps: a worker's claim is granted while the `Granted` is in transit; the lease expires and `Revoked` reaches the worker first; the worker, still asking, answers `Released`; the sub-task reopens and grants the other worker; the old `Granted` then makes the first worker a holder too. A stale `Submit` also started a check while its worker held a later grant. **Fix:** every message about a grant carries its number `c`; a sub-task takes `Release`, `Released` and `Submit` only for the current grant; a worker revoked while asking goes `Lapsed` and gives back the grant when it arrives (C6, C7).
2. **A terminal instance answers nothing** (PS3.2), and a configuration in which nothing is in transit and no input is accepted must have every instance terminal, or it is `PL5402 STUCK`. The first text kept the sub-task's end states non-terminal so that they could answer claims, and every quiescent end was `STUCK`; it also had a terminal worker answer messages, which v1.8 cannot do. **Fix:** the end states are terminal; a claim to an ended sub-task gets no answer; the worker's ask timer lapses it; the host sends no such claim, and answers `Refused` to one that crossed its sub-task's end; a retired worker is `Gone` (terminal) at once. A probe that kept both machines resting in answering, non-terminal states held every property but was `STUCK`, so the owner's preferred wording could not be kept that way.

These change three statements, each still proved. Two are over `pair`: R21's revocation ends with no holder "unless the holder has retired", and R25's claim is answered when "the sub-task has not ended". The third is a step property of `SubTask`: R24's revocation at the deadline ends at once. Neither of the two liveness properties leans on a timer that would make it hold by itself. `revoked-releases` is checked without the deadline's fairness. `asking-answered` is checked without the ask timer's and without the deadline's. A first probe that counted the deadline made `revoked-releases` hold even for a holder that never answers; the property was restated so that S50 is refused.

**Size.** The owner asked for about an hour of checks to make `trio`, then `crossed`, fit, in node's default heap, with no change to the memory settings, and else to check `pair` alone. The state the properties do not read was cut ("cut" below: a retired worker is `Gone` at once, with no answers and no end timer, and a failed check ends the sub-task instead of returning it), and the invariants were checked apart from the liveness properties. The protocol of C6 and C7 keeps the first cut, which `pair` needs to fit, and not the second: a failed check still returns the sub-task once.

| Configuration | Properties | Transit | Result |
|---|---|---|---|
| `pair`, the protocol of C6 and C7 | all | 4 | `INCONCLUSIVE`: a step would put 5 in transit (`PL5301`), 70,056 states explored; not a proof |
| `pair`, the protocol of C6 and C7 | all | 5 | `CLEAN`, 76,524 global states, 1,437,584 steps, about 2 minutes |
| `trio`, cut | invariants only | 4 | out of memory after 4.5 minutes |
| `trio`, cut | invariants only | 6 | out of memory after 6 minutes |
| `trio`, cut, the third worker only claims | invariants only | 6 | out of memory after 5 minutes |
| `crossed`, cut | invariants only | 6 | out of memory after 6 minutes |
| `crossed`, an earlier shape, 16 GB heap (before the owner's limit) | all | 4 and 6 | out of memory after 16 and 18 minutes |
| `trio`, cut, 16 GB heap (AG3) | invariants only | 8 | `CLEAN`, 596,120 global states, 14,678,772 steps, 7 minutes; the bound not hit |
| `trio`, the protocol of C6 and C7 after AG2, 16 GB heap (AG3) | invariants only | 10 | `INCONCLUSIVE`: stopped at poly's cap of 1,000,000 global states (`PL3901`), 24,764,719 steps, 22 minutes; not a proof |

So only `pair` is checked (C8). R16, R18, R21, R22 and R25 are proved over two workers on one sub-task; over three workers or two sub-tasks they are out (R45). C8's argument for 1,024 workers no longer says that a third worker is checked.

**Seeds.** The new or changed seeds of the protocol were checked on the probe before this text: S49 `stale-submit`, S50 `silent-holder`, S55 `refusal-ignored` and S57 `lapsed-takes-grant` each make `pair` report the property their row names. S36 and S42 could never fire against the properties first written (a grant in `Held` does not set `holder` from `none`; `Open` with `claims == 2` cannot be reached); `grant-only-open`, `grants-bounded` and S42 were restated, and step c checks them. S56 `cap-below-reservation` was refused `PL6845` by plain v1.8.0; C17's earlier sentence that v1.8 does not check a cap below a reservation was wrong.

**Points from native, checked here.** No effect of class `none` in this file has an egress target, so the refusal of a `POST` from such an effect (`PL6412`) is not met. No test approves an abstention (T7 lets it expire), so native's finding that such an approval is refused is not met either.

**A review of this amendment** found, and this text fixes: a `Closed` that reaches an asking worker before its `Granted` (the worker now lapses, C7); `asking-answered` holding by the deadline alone (its fair set no longer has the deadline); a worker left `Lapsed` by a claim that crossed its sub-task's end (the host answers it, C16); S36 and S42 (above); T22's events for `drop` and `retire`, which have none; and T24, whose first case never ran a lease.

**Not changed.** D1 to D4 and D6 to D8 (D5 records the owner's choice). The `Session`, the tools, the policy, the budgets, the shared services, and C18's tests but T1, T2, T22, T24 and T38.

## Amendment AG2: what step c found (2026-12-22)

Rule 7a step c had begun: the tests of C18 were committed (`b212ec6`) and the code was being written. Six points could not be met as written. The owner chose for each (D9, D10). Every change is in the body above. The tests of C18 that change (T1, T2, T19, T34) are corrected by a separate writer from this file, after it.

| Point | What the text said | What was found | What changed |
|---|---|---|---|
| 1. Values set at creation | `SubTask.id` and `Worker.slot` are "set at creation" (C6, C7) | v1.8's runtime creates an instance with its declared starting values; `create` takes no values, only a creation action. Every sub-task would be number 1 and every worker slot 1. This is D5's point "a slot per instance", failing at step c | the creation actions `Number(n)` (only while `New`) and `Begin(w)` (once and first, with the field `begun`); `id` ranges over `1..8`, `at` over `0..8`; a run has at most 8 sub-tasks and 3 workers (C6, C7, C8, C16; D9). `pair` starts its workers `begun`, and the two actions are not its inputs |
| 2. Names of `pair`'s properties | `pair.no-two-holders` and so on (C15, C17, T1, T2) | poly prints them bare, under `configuration pair:` | `pair.x` is kept as a way of writing; T1 and T2 look for the bare name in `pair`'s section (C15, C18) |
| 3. T19 | `scanText` true for a secret | native's `scanText` returns `{ flagged, redacted }` (C16 says native's) | T19 reads `flagged` (C16, C18) |
| 4. T34 | every operation of a slot equals one session's intents | a slot with two generations (T26) has the operations of both | each session is compared with its own operations; `toolRuns` carries `session` (C16, C18) |
| 5. S19 to S24 | S19 names `push-own-2` and `push-own-3`, and so on | with S19 every session emits `push(w: 1)`; a session of slot 2 or 3 then breaks `push-own-1`, and `push-own-2` and `push-own-3` can no longer fire | S19 to S21 name `push-own-1` to `-3`, S22 to S24 `sync-own-1` to `-3`. T2 checks that each named property is reported as a finding, not only that its name is in the output, which every output lists (C17, C18) |
| 6. `PL2501` | the module checks `CLEAN` on v1.8.0 | `SubTask`'s refused `Claim` only sends `Refused`. poly's spec does not count a send as an emission (S63), and poly-ref does not; polyrun's `check-effects` does, and reports a step that emits and leaves the state unchanged. The two disagree, which is `PL2501`, addressed to the toolchain; the effects stage is refused, and `checks-bounded` and `merges-bounded` are not run. A 50-line file with nothing of agensh shows the same | nothing in the module: poly fixes it (D10), and the target is v1.8.0 plus S598 and that fix until the next release (C3) |

**Found while writing the code.** `SubTask`'s `Claim` from no address (`from` = `none`) granted to no one, and the check found `held-has-holder` broken (`PL3001`, two steps). `Claim` now requires an address (`no-worker`). The host never sends one; the configuration offers it, so the guard is what the invariant needs.

**Measured.** With `id` in `1..64`, the single-machine checks grew: `SubTask` from 371 to 16,064 states, `Worker` from 518 to 1,554, the project's check from about 3 minutes to 17. `pair` did not change: 76,524 states, `CLEAN`. That is why D9 takes `1..8`.

**Not changed.** D1 to D8. The protocol's messages, the properties and their marks, R23 and its two path properties, the `Session`, the tools, the policy and the budgets. `trio` is the subject of the next amendment.

## Amendment AG3: `trio` with a larger heap (2026-12-22)

The owner allowed two checks of `trio` with a 16 GB heap, set with `node --max-old-space-size=16384` on that one command (no environment variable), invariants only, on the laptop (the AMD box was not reachable from its network). Nothing else heavy ran beside them.

| Check | Protocol | Transit | Result |
|---|---|---|---|
| 1 | AG1's probe with AG1's cut: a failed check or merge ends the sub-task | 8 | `CLEAN`: 596,120 global states, 14,678,772 steps, 6 minutes 54 seconds; `no-two-holders` and `holder-is-submitted`, written for three workers, held; the bound not hit |
| 2 | the protocol of C6 and C7 as the module ships it after AG2 (`SubTask` and `Worker` copied from `src/agensh.poly`), with no cut | 10 | `INCONCLUSIVE`: the exploration stopped at 1,000,000 global states (`PL3901 BOUND_HIT`), 24,764,719 steps, 21 minutes 40 seconds; neither invariant was decided |

**What check 1 shows.** Three workers on one sub-task, every arrival order, at most 8 messages in transit: no two workers hold the sub-task, and a checked sub-task's holder waits for the check or is gone. It is the cut protocol, which leaves out a failed check returning the sub-task to its holder, so it is not a proof for the module.

**What check 2 shows.** Nothing about the invariants. The cap of 1,000,000 global states is poly's (`poly-ref`'s exploration, for every configuration); v1.8 has no option to raise it, and the heap was not the limit (the process was not stopped for memory; its peak was not measured). A check of `trio` on this protocol needs a poly that lets a configuration's check go past that cap.

**So nothing changes in the marks.** `trio` is not in the module and has no test. R16 and R18 stay proved over two workers on one sub-task; over three workers they stay out (R45), with the liveness properties and `crossed`. C8's argument for 1,024 workers stays an argument, and its text stands: nothing about three workers on the protocol the module ships was checked.

## Amendment AG4: the first run on poly's fix (2026-12-22)

Run 3 of TESTRUNS.md ran the project's check, the seeds and the tests on v1.8.0 plus S598 and S599. The check was `CLEAN` in 4 minutes, with every property held, and T1 passed. Five points could not be met as written. The owner chose for each (D11). Every change is in the body above. The tests that change (T2's S52 row and its grouping, T34, the time limits) are corrected by a separate writer from this file, after it; no other assertion changes.

| Point | What the text said | What was found | What changed |
|---|---|---|---|
| 1. S33 | `Submit` sends `Submit` and leaves the worker `Holding` | the worker can submit again and again, and `pair`'s messages in transit grow: the check ran out of memory in node's default heap after about 15 minutes, with no verdict. Without `pair` the same check is `CLEAN` in 5 minutes | `Submit` goes to `Asking`, not `Submitted`: `pair` reports `holder-is-submitted` (`PL5401`, 16,664 global states, 4 minutes) |
| 2. S47 | `Submit` is taken in `Asking` too | as S33: out of memory, no verdict | `Submit` is taken in `Idle` too: `Worker` reports `submit-only-holding` (`PL3002`, 5 minutes) |
| 3. S52 | names `task-ends` and `pair.task-ends` | `pair.task-ends` is broken; `SubTask`'s own `task-ends` is held, because `SubTask` alone takes `Deadline` as an input and is fair in it | S52 names `pair.task-ends` only; S45 names `SubTask`'s `task-ends` (C17) |
| 4. T34 | each tool intent allowed or approved equals one transport operation | an escalation has more than one verdict row (`escalated`, then `denied` or `allowed`), as native's `verdicts()` gives them (C16); T34 counted each row as an intent and failed on every escalation | a tool intent is one proposal, whatever number of verdict rows it has (C18) |
| 5. Time limits | T2's seeds run at once; a test that calls `checkModule` has 90 minutes | 51 seeds took 95 minutes at three checks at a time, more than T2's limit; the first admission took 4.8 minutes on the laptop, and may take 15 on a slow machine | the limits of C18; T2 may run its seeds in groups |

**The target.** poly v1.8.1, which holds S598 and S599 (C3). The runs before it, on v1.8.0 plus S598 and S599, are TESTRUNS.md's run 3.

**Not changed.** D1 to D10. The module, the properties and their marks, the rules, every other seed, and every other assertion of the tests.

## Amendment AG5: notes inside a configuration's section (2026-12-23)

Runs 4 and 5 of TESTRUNS.md, on v1.8.1, found T2 failing for S48 alone: "output does not report `pair.no-two-holders` as a finding". Run 5 kept the whole output of every check (the host's `AGENSH_CHECK_LOG`, a diagnosis aid C16 does not need). poly does report the finding. It prints a note between the configuration's line and its property lines:

```
configuration pair: configuration FINDINGS (162666 global states, 3115576 global steps; ...)
  vacuous: revoked-releases, its antecedent t1.st == Revoking is never true (PT12.3)
  property  no-two-holders  invariant  finding PL5401
```

The tests read a section as the property lines right after the configuration's line, so the note ended `pair`'s section before `no-two-holders`. That is poly's documented output: poly's technical spec (PT12.3a, v1.8.1) puts a stage's property lines "after its other lines". The tests read it too narrowly; the check and the module are right. The owner chose (D12):

| Point | What the text said | What was found | What changed |
|---|---|---|---|
| 1. A configuration's section | T1 and T2 look for the bare name in `pair`'s section (AG2); the tests ended a section at the first line that was not a property line | poly may print notes (`vacuous:`, `not run:`) in a section before its property lines. All seven outputs of S48 kept on 2026-12-23 have one, so run 4's failure was the same; S35, S37 and S53 have one too, but name no property of `pair` | a section runs from `configuration <name>:` to the next line that does not begin with a space; only its `  property` lines are read as properties (C15, T1, T2) |
| 2. A test of the reader | none | | T39, on S48's and S53's outputs kept from run 5 (C18) |

**Who changes what.** This file is committed alone. The author then adds the two kept outputs under `test/fixtures/`, as poly printed them, with only the check's temporary folder written as `<tmp>` and the host's first line (the verdict and exit code it adds) left out. A separate writer, from this file alone, corrects the section reader in `test/check.test.mjs` and adds T39. Nothing else in the tests changes.

**Not changed.** D1 to D11. What each seed must show (C17 and T2's row), the module, the properties and their marks, the rules, the host, and every other assertion.

## Glossary

| Term | Meaning |
|---|---|
| **Abstention** | A model's typed answer that it cannot decide (S593). |
| **Board** | The shared context: an append-only log of short typed notes every worker reads. |
| **Checkout** | A worker's own copy of the repository. |
| **Claim** | A worker's request to hold a sub-task. Here it is granted only when the sub-task is open. |
| **Configuration** | A set of machine instances poly checks together, with the messages between them. |
| **Container** | The process boundary a real host runs a worker in. |
| **Creation action** | The action the runtime runs when it creates an instance; here, how the host gives a sub-task its number and a worker its slot (AG2). |
| **Deadline** | The end of the run, a timer of each sub-task. |
| **Escalation** | A gate outcome that holds an effect until a person approves it. |
| **Fixture** | A synthetic model answer written for a test. T39's two are outputs of poly kept from run 5 (AG5). |
| **Gate** | The runtime's policy check before every effect. |
| **Generation** | One session of a worker slot, from its kickoff to its end. |
| **Grant number** | The value of a sub-task's `claims` when it granted a claim; every message about that grant carries it, so a sub-task ignores a message about an older grant. |
| **Holder** | The worker a sub-task is granted to. |
| **Lapsed** | A worker's state when its claim got no answer in a minute, or was revoked or closed before the grant arrived: it takes no new claim, and gives back a grant that arrives. |
| **Lease** | The time a claim lasts without a submission, one hour. |
| **Merge** | Landing a worker's branch on `main`, here only by a sub-task after a passing check. |
| **Orchestrator** | A machine with authority to assign, start or stop other workers. This harness has none. |
| **Recorded provider** | poly's model stub; it calls no model. |
| **Section** | The lines of a check's output that belong to one configuration: from its line `configuration <name>:` to the next line that does not begin with a space (AG5). |
| **Seeded fault** | A one-line edit that breaks one property, which the check must refuse. |
| **Stuck** | A configuration state with nothing in transit and no input accepted in which some instance is not terminal, `PL5402`. |
| **Terminal** | A state in which an instance takes no message and sends no reply. |
| **Slot** | A worker's number, `1` to `3` in the checks; it names the worker's branch. |
| **Sub-task** | An area of work a worker proposed, with its own claim, check and merge. |
| **Transcript** | What a session's later calls read: tool outputs, messages, notes and events. |
| **Transit bound** | The most messages a configuration's check lets be in transit at once; a check that hits it (`PL5301`) is not a proof. |
| **Verification** | The task's check, run on the holder's branch merged with the current `main`. |
| **Witness** | The path to a state where a property fails, which the check prints. |
| **Worker** | One slot's generation as the protocol sees it: what it asked for, and what it holds. |
