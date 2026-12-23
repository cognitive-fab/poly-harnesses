# H6. native: the harness native to poly, specification

*polyness · harness 8 (H6 of `docs/harness-plan.md`) · poly v1.8.1, which holds S598 (N5); this harness changes nothing in poly · rule 7a: this file is committed alone, before any test or code*

Ids in this file: `C1` to `C16` for the requirements, `R1` to `R44` for the rules and their marks, `A1` to `A12` for the named assumptions, `D1` to `D6` for the owner's decisions, `N1` to `N5` for the amendments, `S1` to `S57` for the seeded faults, `T1` to `T34` for the behaviours the tests must cover.

**Amendments N2 to N5 are in force.** N1 put the child in the session's module; N2 puts it back in a module of its own, now that poly checks a used module's price tables (S598). N3 proves the child's tool rules and fixes the review's cap. N4 says which questions T15, T29 and T32 speak of, and states the web call's limit. N5 moves the target to poly v1.8.1, which holds S598. Where an earlier amendment's text and a later one's differ, the later stands; the sections below are written to N5.

**No prototype.** Unlike dsh, no prototype of these modules was written before this file. So the state counts below are estimates, and step c may find a module too large to check or a construct v1.8 refuses. Each such finding is an amendment made before the code, marked where it occurs, as rule 7a asks.

## C1. What this harness is, and where each part comes from

The plan's H6 asks for a harness that is poly's own: not a seventh copy, but one that keeps what the rebuilds showed and states its rules as properties from the start. It is named **native**, in `harnesses/native` (the owner's decision D5).

It is built from the seven harnesses this project wrote, and from poly's own example harness (E3, `examples/harness` in the poly repository):

| Part | From | Kept | Changed |
|---|---|---|---|
| The loop (C3) | core-loop (H0), as dsh has it | the session, the turn bound of 4, the budget per run, the answer reader, `stopped-has-a-reason`, `done-is-final` | the model's abstention is typed (v1.8, S593), not read by the host; a cut-off answer is re-prompted once, through the host, as H0 and E3 do; a step between the tool and the next call scans the tool's output (from E3) |
| Tools as classes (C4, C6) | pi, then dsh | the certified classifier, one effect kind per class, the workspace path rule, Pi's command table with dsh's argument rule, `fs.outside` and `tool.unknown` denied | fewer tools: no presets, no plugins, no program (PTC); every class has its own rule in the signed policy, and no rule allows "the rest" |
| Context as a declaration (C5) | codex and claude-code (the stable prefix), E3 (the credential scan) | the prefix held by the session and never changed; the scan of every tool output before it reaches a model | the parts, their order and their audiences are declared in this file; poly cannot yet check them (G6, L7) |
| Subagents (C8) | dsh, then claude-code | narrowed grants at spawn, a stop on parent terminal (v1.8, S594, S595) | the child runs in its own module and trust scope, with its own signed policy and its own cap, as claude-code's subagent does (D3, N2) |
| Learning (C9) | hermes | the `Review` machine: everything it writes is proposed, and published only by a person's signed `Sign` | the judge may abstain (S593); adopted entries are read by the next session's context |
| Compaction (C10) | E3, as codex and claude-code took it | the pay-gate, compaction only at a finished step or at the limit, one compaction at the limit before an overflow ends the session | E3's `Context` becomes `Window`, driven by the host and checked alone |
| Gateway | openclaw | nothing in the first version | out of scope (R37) |
| Evidence (C13) | E3, and every harness here | a seeded fault for each rule the check proves, a witness for each finding, replay from the journal | replay is a test of every session, not only of a live run |

What the seven harnesses showed, and this file acts on:

- **A machine of one concern is checkable; a joint loop is not** (E3, G9). So the session, the child, the review and the window are separate machines, each checked alone.
- **The classifier is the trust** (pi, codex, claude-code, dsh, G2). The table is a certified handler file. A policy cannot read the command.
- **A text classifier is bypassable, so the container is the boundary** (dsh C11, G15). Every command runs in a container whose only mount is the workspace.
- **The answer's kind is read by the host** in every harness (G4). v1.8 types one kind, abstention (S593); the others stay the host's.
- **A child's grants, its spend and its stop are now the language's** (dsh, v1.8 S594 and S595).
- **"Allowed only after a person's approval" is tested, never proved** (every harness, G3).
- **Keeping the answer and the call out of the state keeps the check small** (dsh: 3,218 states with four presets).

## C2. Files and the poly version

| Path | What it is |
|---|---|
| `harnesses/native/poly.json` | The project: modules `src/native.poly`, `src/native.policy.poly`, `src/native_child.poly`, `src/native_child.policy.poly`; handler files `src/handlers/classify.mjs`, `src/handlers/tools.mjs`, `src/handlers/output.mjs`, `src/handlers/review.mjs`, `src/handlers/window.mjs`. |
| `src/native.poly` | Module `native`: the machines `Session` (C3), `Review` (C9) and `Window` (C10); their decisions and effects; the budgets `session`, `review` and `window`; the audience. |
| `src/native.policy.poly` | Module `native_policy`: the policy of scope `native` (C6). |
| `src/native_child.poly` | Module `native_child`: the machine `Child` (C8), its decision and effects, and its budget `child`. |
| `src/native_child.policy.poly` | Module `native_child_policy`: the policy of scope `native_child` (C8). |
| `src/handlers/table.mjs` | The registry and the classifier table (C4), dsh's with fewer tools. |
| `src/handlers/scan.mjs` | The credential scan's rules (C5), imported by `output.mjs`. |
| `src/handlers/*.mjs` | The certified handlers. |
| `src/prompt/system.md` | The system prompt, under 4,000 characters. |
| `src/prices/main.json` | Pi's placeholder price table, provider `main`. |
| `host/harness.mjs` | The test host (C14). |
| `test/*.test.mjs` | The tests, by a separate writer from this file alone. |
| `README.md`, `TESTRUNS.md` | What is here and what is checked; the test runs. |

poly is not copied and not changed by this harness. The host imports poly's built packages from `POLY_REPO`, or `~/code/poly`.

**The poly version: v1.8.1 (N5).** It holds S598, poly's fix "a used module is checked with its own price tables". Without it, v1.8.0 refuses `native` because it uses `native_child`, whose decision is priced (N2). Before v1.8.1 the target was v1.8.0 plus S598, built from commit `5e829f78` (N2); TESTRUNS.md's runs 2 to 4 are on it. `POLY_REPO` names a build of v1.8.1, made apart from the owner's own poly checkout; TESTRUNS.md and the README name its commit.

It uses these v1.8 items, and S598, each named where it is used:

- **S591**, every property listed by name in a verdict. Each `R` marked proved below is read from that list, or from the check's finding on its seed.
- **S592**, one decision per approved call. The journal's gate events carry `history`. This is a change to the runtime and the risk report, not to the checker. It proves nothing at check time; the tests read it (R12).
- **S593**, abstention as a typed outcome: `abstained -> A()` in a decision.
- **S594**, a stop that reaches a child: `on parent terminal -> Stop`, and `PL5106 STOP_WITHOUT_EFFECT`.
- **S595**, narrowed grants and a spawn budget: `with grants { … } budget b cap usd …`, and `PL6848 GRANTS_WIDENED`. This harness uses the grants, not the spawn budget (C8).
- **S598** (after v1.8.0, in v1.8.1), a used module checked with its own price tables: `native` uses `native_child`, whose decision `agent` is priced and under the budget `child`.

## C3. The machine `Session`

One session: one task, at most 4 model calls, one end.

**State.**

| Field | Type | Initial | Meaning |
|---|---|---|---|
| `mode` | enum: Idle, Calling, Reading, Classifying, Acting, Scanning, Storing, Ready, Done, Stopped | `Idle` | the control field |
| `turns` | `0..4` | `0` | model calls made |
| `why` | enum: None, Final, Abstained, Bound, NoAnswer, Cutoff, Unreadable, Fault, Halted | `None` | why the session ended |
| `cut` | `bool` | `false` | the one re-prompt after a cut-off answer was used |
| `spawned` | `bool` | `false` | the child was spawned |
| `prefix` | `Content` | `none` | the stable part of the context (C5) |
| `task` | `Content` | `none` | the task |

Terminal: `Done`, `Stopped`.

As in dsh, the session keeps neither the answer nor the call in its state: they travel as parameters. The transcript is not kept either. The host builds it from the store table `transcript` and hands it in with `Next` (C5, A3).

**Actions.** Each requires the state named, else rejects with the reason given.

| Action | Sent by | Requires (else reject) | Effect on the state | Emits |
|---|---|---|---|---|
| `Start(p, t)` | host | `Idle` (`not-idle`) | `Calling`, `turns = 1`, `prefix = p`, `task = t` | decision `agent(prefix: p, task: t, transcript: none, turn: 1)` |
| `Answered(r, conf, margin)` | `agent`'s `ok` | `Calling` (`not-calling`) | `Reading` | |
| `NoAnswer()` | `agent`'s `failed` | `Calling` (`not-calling`) | `Stopped`, `why = NoAnswer` | |
| `Abstained()` | `agent`'s `abstained` (S593) | `Calling` (`not-calling`) | `Stopped`, `why = Abstained` | |
| `Read(reading, c)` | host (A1) | `Reading` (`not-reading`) | `Tool`: `Classifying`. `Final`: `Done`, `why = Final`. `Cutoff`: when `cut` is false and `turns < 4`, `Ready` and `cut = true`; otherwise `Stopped`, `why = Cutoff`. `Unreadable`: `Stopped`, `why = Unreadable` | `Tool`: `classify(call: c)` |
| `Classified(cls, c)` | the classifier's `ok` | `Classifying` (`not-classifying`) | `Acting` | the effect C4's rule gives, with `call: c` |
| `Unclassified()` | the classifier's `failed` | `Classifying` (`not-classifying`) | `Acting` | `unknown(call: none)` |
| `ToolDone()` | a tool effect's `ok` | `Acting` (`not-acting`) | `Scanning` | `scan()` |
| `ToolFailed()` | a tool effect's `failed` (a handler failure, a deny, an escalation timed out) | `Acting` (`not-acting`) | `Scanning` | `scan()` |
| `Spawned(t)` | `spawnAgent`'s `ok` | `Acting` (`not-acting`) | if `spawned` is false: spawns the child with task `t` (C8), `spawned = true`. Then `Scanning` | `scan()` |
| `Clean()` | `scan`'s `ok` | `Scanning` (`not-scanning`) | `Storing` | `keep()` |
| `Flagged()` | `scan`'s `failed` | `Scanning` (`not-scanning`) | `Storing` | `redact()` |
| `Kept()` | `keep`'s or `redact`'s `ok` | `Storing` (`not-storing`) | below the bound, `Ready`; at the bound (`turns == 4`), `Stopped`, `why = Bound` | |
| `StoreFailed()` | `keep`'s or `redact`'s `failed` | `Storing` (`not-storing`) | `Stopped`, `why = Fault` | |
| `Next(tr)` | host (A3) | `Ready` (`not-ready`) | `Calling`, `turns = turns + 1` | decision `agent(prefix, task, transcript: tr, turn: turns + 1)` |
| `Halt()` | a person or the host | not terminal (`ended`) | `Stopped`, `why = Halted` | |

Every tool completion, a deny included, goes through the scan, so no tool output reaches the transcript unscanned. A scan that fails counts as a flag: the output is redacted.

A cut-off answer is never acted on: `Read(Cutoff, …)` emits nothing. The re-prompt is the host's `Next`, whose transcript ends with a note asking the model to go on (A1). It spends a turn.

**The decision `agent(prefix: Content, task: Content, transcript: Content, turn: 1..4) -> Content`.** Provider `main`, `prices/main.json`, at most 20,000 input and 2,000 output tokens, budget `session`, labels `egress:external`, timeout 60 s. `ok(r) -> Answered(r: r.answer, conf: r.conf, margin: r.margin)`, `failed -> NoAnswer()`, `abstained -> Abstained()`.

At run time an abstention is escalated to a person with the reason `abstained` (S593). With no approval before the timeout, the session receives `Abstained()`. A person's approval is meant to ask the model again, but poly cannot do that under a policy today: the runtime raised the escalation, not the policy engine, so the engine refuses the approved call as `wrong-participant:polyaxion:approval-unmatched` and the session receives `NoAnswer()`. Approving an abstention is out of this version (R44, N2).

**The budget `session`**: `0.25` USD per run. A call at full limits reserves 0.09 USD, so two fit and a third is refused. The decision is declared in `Session`, so the cap per run is a cap per session (PS18.4). The child's calls do not count against it: the child has its own budget (C8).

**Audience** `{ clean < secret }`.

**The answer** a fixture gives is read by the host (A1): `tool` to `Tool` with its call, `final` to `Final`, `cutoff` to `Cutoff`. Text the host cannot read, and a `tool` answer with no call, are `Unreadable`. An abstention is not a reading: it is the provider's own outcome (C14).

## C4. Tools: the registry, the classes and their effects

The registry is a table in `src/handlers/table.mjs`. A call is a JSON object with a string `tool`. The path rule and the command classes are dsh's (dsh C4 and C11): a path is inside when it is a non-empty relative path with no `..` segment, not rooted, not under `~` and with no drive; a bash command is classed by Pi's table, with Pi's writing options and dsh's argument rule.

| Tool name | Class |
|---|---|
| `read` | `ReadInside` for a path inside, else `Outside` |
| `write`, `edit` | `WriteInside` for a path inside, else `Outside` |
| `glob`, `grep` | `Search` when `path` is absent or inside, else `Outside` |
| `bash` | `ShellRead`, `ShellWrite`, `ShellDestroy` or `Unknown`, by the command table |
| `web_fetch`, `web_search` | `Web` |
| `subagent` | `Spawn` |
| any other name, a call with no string `tool`, text that is not a JSON object | `Unknown` |

Each class is one effect kind, with its own rule in the policy (C6):

| Class | Effect | Kind | Labels | Class of effect | Command |
|---|---|---|---|---|---|
| `ReadInside` | `read` | `fs.read` | `read:repo`, `exec`, `write:store` | `none` | `native-fs` |
| `WriteInside` | `write` | `fs.write` | `write:workspace`, `exec`, `write:store` | `reversible` | `native-fs` |
| `Search` | `search` | `fs.search` | `read:repo`, `exec`, `write:store` | `none` | `native-fs` |
| `ShellRead` | `shellRead` | `shell.read` | `read:repo`, `exec`, `write:store` | `none` | `native-shell` |
| `ShellWrite` | `shellWrite` | `shell.write` | `write:workspace`, `exec`, `write:store` | `reversible` | `native-shell` |
| `ShellDestroy` | `shellDestroy` | `shell.destroy` | `write:workspace`, `exec`, `write:store` | `irreversible` | `native-shell` |
| `Web` | `web` | `web.access` | `egress:external`, `write:store` | `none` | (a `GET` to the host's placeholder address, the call in a request header; N4) |
| `Spawn` | `spawnAgent` | `agent.spawn` | `exec` | `none` | `native-tool` |
| `Outside` | `outside` | `fs.outside` | `exec` | `none` | `native-fs` |
| `Unknown` | `unknown` | `tool.unknown` | `exec` | `none` | `native-shell` |
| `Spawn` when `spawned` | `unlisted` | `tool.unlisted` | `exec` | `none` | `native-tool` |

Every tool effect has one attempt. Its handler reads the call (`content.read`), runs its one command, and writes the command's output to the store table `output` under the instance's key. `ok -> ToolDone()`, `failed -> ToolFailed()`, except `spawnAgent`: `ok(r) -> Spawned(t: r.call)`, its handler handing the call back.

**The web call's limit (N4).** `web` is of class `none`, which poly holds to the methods `GET` and `HEAD` (PS23.10; a `POST` is refused, `PL6412`). So its handler sends the call in a request header of a `GET`. poly sees only the method, not what the server does with the request, so this does not prove that the server changes nothing. Two things bound it: the address is the host's placeholder, and every web call waits for a person's approval (`web-escalates`, R11), or is denied in the variant `offline` (R42).

`Classified(cls, c)` emits: `Outside` → `outside`; `Unknown` → `unknown`; `Spawn` with `spawned` true → `unlisted`; any other class → its own effect from the table.

**The classifier** is the effect `classify(call: Content)`, kind `tool.classify`, labels `read:store`, class `none`, one attempt, `ok(r) -> Classified(cls: r.cls, c: r.call)`, `failed -> Unclassified()`. Its handler gives the class from the table and hands the call back.

**The tool list** given to the model is the registry's names, in the table's order, in one line `Tools: read, write, edit, glob, grep, bash, web_fetch, web_search, subagent` (C5). A test compares that line with the registry.

## C5. The context, as a declaration

poly v1.8 has no `context` declaration (G6, L7). This harness declares it here, and the host builds it to this declaration. What the machine proves and what is tested is marked on each rule (C12).

**The parts, in order.**

| # | Part | What it holds | Audience | Where it is fixed |
|---|---|---|---|---|
| 1 | System prompt | `src/prompt/system.md` | `clean` | the build |
| 2 | Tool list | the `Tools:` line of C4 | `clean` | the build |
| 3 | Project instructions | the workspace's `AGENTS.md`, when there is one | `clean` | the host, at `Start` |
| 4 | Adopted entries | the bodies of the store table `active` (C9), in the order they were signed, each under its heading (`## Memory`, `## User`, `## Skill`) | `clean` | the host, at `Start` |
| 5 | **Cache boundary** | | | |
| 6 | Task | the person's task | `clean` | the host, at `Start` |
| 7 | Transcript | the store table `transcript`, in order: each tool output kept or redacted (C3), and after a compaction the summary (C10); then, after a cut-off, the line `Continue from where you stopped.` | `clean` | the host, at each `Next` |

Parts 1 to 4 are one text, the **prefix**, joined by blank lines. The session holds it in `prefix`, set at `Start` and never changed (R13). Part 6 is `task`. Part 7 is the `transcript` argument of each call after the first.

**No credential in context.** Every part is of audience `clean`. Three things keep a credential out:

1. **Tool outputs are scanned.** The effect `scan()`, kind `output.scan`, labels `read:private`, `read:store`, `write:store`, class `none`, targets `secrets: ["known-secrets"]`, `store: ["output", "redacted"]`, reads the newest entry of `output` and looks in it for each known secret, in the encodings and shapes of `src/handlers/scan.mjs` (E3's: plain, base64, URL-encoded and hex; a key, a token, a password line). `ok -> Clean()` when none is found, `failed -> Flagged()` when one is, or when the scan fails.
2. **Only a clean output is kept as it is.** `keep()`, kind `output.keep`, labels `read:store`, `write:store`, targets `store: ["output", "transcript"]`, appends the output to `transcript`. `redact()`, kind `output.redact`, same labels, targets `store: ["output", "redacted", "transcript"]`, writes the output with every match replaced by `[redacted]` to `transcript`, and the original to `redacted`, which no part of the context reads. Both: one attempt, `ok -> Kept()`, `failed -> StoreFailed()`. The session emits `keep` only from `Clean` and `redact` only from `Flagged` (R16).
3. **Only the scan can read a secret.** `scan` is the only effect of the project with a `secrets` target, and `known-secrets` is its only one. No other handler is given a `secrets` capability. No v1.8 property states this; the admitted manifest shows it (T18).

**The cache boundary** is the end of the prefix. The host sends parts 1 to 4 as the request's cached part. That a call's cached part is the same on every turn of a session is tested (R14).

## C6. The policy of scope `native`

One rule for each effect kind, in this order. No rule allows "the rest": a kind with no rule is allowed by the engine, so C12 lists a test that every kind of the program has a rule (T5).

| Name | When the effect is | Outcome |
|---|---|---|
| `outside-denied` | `fs.outside` | **deny** (on unknown, deny) |
| `unknown-denied` | `tool.unknown` | **deny** (on unknown, deny) |
| `unlisted-denied` | `tool.unlisted` | **deny** (on unknown, deny) |
| `publish-needs-a-person` | `review.publish`, and the emitting step's claims are not a verified person's | **deny** (on unknown, deny) |
| `web-offline` | `web.access`, in the variant `offline` only (C15) | **deny** |
| `writes-escalate` | `fs.write` | **escalate** |
| `shell-write-escalates` | `shell.write` | **escalate** |
| `shell-destroy-escalates` | `shell.destroy` | **escalate** |
| `web-escalates` | `web.access` | **escalate** |
| `irreversible-escalates` | any effect of class `irreversible` | **escalate** |
| `reads` | `fs.read`, `fs.search`, `shell.read` | allow |
| `classify` | `tool.classify` | allow |
| `spawn` | `agent.spawn` | allow |
| `outputs` | `output.scan`, `output.keep`, `output.redact` | allow |
| `proposals` | `review.propose` | allow |
| `window` | `context.measure`, `context.compact` | allow |
| `model-calls` | `decision.agent`, `decision.judge`, `decision.draft`, `decision.summarise` | allow |

`web-escalates` also keeps `PL7001 REGION_WITNESS source-egress` away, as in dsh: a read followed by a web call crosses a gate.

Policy `never` statements:

| Name | Statement |
|---|---|
| `no-outside-file` | no proposal of kind `fs.outside` is allowed |
| `no-unknown-tool` | no proposal of kind `tool.unknown` is allowed |
| `no-unlisted-tool` | no proposal of kind `tool.unlisted` is allowed |
| `no-publish-without-a-person` | no proposal of kind `review.publish` is allowed unless its step's claims are a verified person's |

**A signed rule may allow writes**, as in Pi and dsh: the variant `writes-allowed` changes `writes-escalate` to allow, and is admitted only when a person signs it (`PL6409` otherwise).

## C7. The answer, the stop and the budget: what is the language's

| Need | v1.7 | v1.8 here |
|---|---|---|
| The model says it cannot decide | the host read an `abstain` answer | `abstained -> Abstained()`, explored by the check, escalated to a person at run time (S593); an approval of it is refused under a policy (R44) |
| The answer is a tool call, a final answer or cut off | the host | still the host (A1, G4, L1) |
| A session's spend has a cap | the host, or a cap per decision instance | the decision lives in `Session`, so poly's cap per run is the session's. A spawn budget (S595) would count a child's calls against it, but only for a child in the same module; this child has its own module and its own cap (C8) |
| The review's and the window's spend count against the session's cap | no | no: each has its own cap per run (G7, L2) |
| Stopping a session stops its child | the host sent `Stop` | `on parent terminal -> Stop`, sent by the runtime, recorded on the parent's run (S594) |
| Cancelling a call in flight | no | no (G5, L5) |

## C8. Subagents: the machine `Child`, in its own trust scope

**The child.** `machine Child`, in module `native_child` (D3, N2), is a smaller session: turns `0..2`, no spawn, no re-prompt.

| Field | Type | Initial |
|---|---|---|
| `mode` | enum: Idle, Calling, Reading, Classifying, Acting, Scanning, Storing, Ready, Done, Stopped | `Idle` |
| `turns` | `0..2` | `0` |
| `why` | as `Session`'s | `None` |
| `task` | `Content` | `none` |

Actions as `Session`'s, with these differences: `Start(t)` is its creation action (`Calling`, `turns = 1`, `task = t`, decision `agent(task, transcript: none, turn: 1)`); `Read(Cutoff, …)` ends it `Stopped`, `why = Cutoff`; `Kept()` at `turns == 2` ends it `Bound`; `Next(tr)` decides `agent(task, transcript: tr, turn: turns + 1)`; there is no `Spawned` and no `Halt`; and `Stop(reason: string check { "parent-terminal" })`, as dsh's, has no `require`: it sets `Stopped`, `why = Halted`, from any state.

Its decision `agent(task: Content, transcript: Content, turn: 1..2) -> Content` has the session's provider, limits and labels, kind `decision.agent`, budget `child`, with `abstained -> Abstained()`, and the price table `prices/main.json` beside its own source, which is the session's `src/prices/main.json`, both modules being in `src`. Its parameters differ from the session's `agent`: a decision is not an effect, and the check accepts two decisions of one kind with different parameters in two modules (N1's probe).

Its effects are `classify`, `read`, `search`, `shellRead`, `write`, `shellWrite`, `shellDestroy`, `outside`, `unknown`, `unlisted`, `scan`, `keep` and `redact`, each as in C4 and C5. `Classified` emits `read`, `search`, `shellRead`, `write`, `shellWrite`, `shellDestroy`, `outside` or `unknown` for those classes, and `unlisted` for any other.

**The spawn**, in `Spawned(t)` of `Session`:

```
spawn detached native_child.Child as k -> Start(t: t) on parent terminal -> Stop with grants { "tool.classify", "fs.read", "fs.search", "shell.read", "fs.outside", "tool.unknown", "tool.unlisted", "output.scan", "output.keep", "output.redact", "decision.agent" }
```

The child's instance id is the session's id, `/`, and `k`. It is granted reads, read-only commands, the denied kinds (so their denials name a rule), the output steps and the model. A write or a changing command it proposes is denied `outside-mandate` by the runtime before any policy (S595). Each grant is a kind `Session` holds, so `PL6848` does not fire.

**The child's budget.** The spawn names no budget. poly's spawn budget (S595) must be a budget of the parent's module, and it counts only the child's decisions declared under that same budget. A machine's trust scope is its module (S160), so a child in its own scope cannot declare a decision under the session's budget. The child's decision is under its own budget `child`, declared in `native_child`: `0.10` USD per run. One child call at full limits (0.09) fits, a second does not. That a child's calls also count against the session's cap is out of this version (R24). The owner chose this: the child keeps its own trust scope and its own cap (D3). poly checks this budget from `native` only with S598 (C2).

**Its own trust scope.** Module `native_child` is the trust scope `native_child`, with its own policy, signed by a person on its own:

| Name | When the effect is | Outcome |
|---|---|---|
| `outside-denied` | `fs.outside` | **deny** (on unknown, deny) |
| `unknown-denied` | `tool.unknown` | **deny** (on unknown, deny) |
| `unlisted-denied` | `tool.unlisted` | **deny** (on unknown, deny) |
| `child-reads-only` | `fs.write`, `shell.write`, `shell.destroy` | **deny** (on unknown, deny) |
| `reads`, `classify`, `outputs`, `model-calls` | as in C6 | allow |

So a child's write is refused twice: by its grants at run time, then by its own policy. Policy `never` statements: `no-outside-file`, `no-unknown-tool`, `no-unlisted-tool` and `no-child-write` (no proposal of kind `fs.write`, `shell.write` or `shell.destroy` is allowed), listed as `native_child.<name>`.

**The `Content` task across modules (D4).** The check accepts a `Content` task passed to a child of another module (the probe of 2026-12-20, CLEAN over 2 modules), so the task travels in `Start(t)`, not by digest in the store. That the runtime carries the task to the child is for the tests (T20).

These rules of poly bind the two modules, and C8 keeps each:

- **PL6303.** An effect that declares `exec` targets needs the `exec` label. C4's tool effects have it.
- **PL1002 (S41): one kind, one declaration, in the whole project.** Two effects of one kind, in two modules, with a different payload, completions or class are refused. So each effect of `Child` whose kind `Session` also has (`classify`, `read`, `search`, `shellRead`, `write`, `shellWrite`, `shellDestroy`, `outside`, `unknown`, `unlisted`, `scan`, `keep`, `redact`) is declared exactly as `Session`'s: the same parameters, the same completions to actions of the same names, the same class. "Each as in C4 and C5" above means exactly that.
- **PL6848.** The parent must hold every kind it grants. As above, each grant is a kind `Session` holds.
- **PL1001 before S598.** A priced decision in a used module was refused for want of its price table (N1). With S598 the table is read beside `native_child`'s source.
- **A `Content` parameter may be `none`.** The check explores `Start(t)` with `t` none. `Child`'s `Start` takes the task as it comes; no property of C12 assumes it is not `none`.

## C9. Learning: the machine `Review`

Hermes's review (harnesses/hermes, C4), in module `native`. One review of one session, and the life of the one entry it may propose.

| Field | Type | Initial |
|---|---|---|
| `st` | enum: Idle, Judging, Drafting, Storing, Proposed, Publishing, Signed, Rejected, Nothing | `Idle` |
| `entry` | enum: None, Memory, User, Skill | `None` |
| `reason` | enum: None, Wrong, Private, Duplicate, Unsafe | `None` |
| `signer` | `Principal` | `none` |
| `tried` | `bool` | `false` |
| `transcript` | `Content` | `none` |
| `body` | `Content` | `none` |

Terminal: `Signed`, `Rejected`, `Nothing`. `Proposed` is not terminal: it rests until a person acts.

The claims type `Signer` is Hermes's: `kind : Person | Agent | Service`, `attest : Verified | Failed | Absent`, `assurance : 0..3`, `principal : Principal`, from poly's person-key verifier (S107).

| Action | Sent by | Requires (else reject) | Effect | Emits |
|---|---|---|---|---|
| `Begin(t)` | host, after a session ends `Done` with `turns >= 3` (A5) | `Idle` (`not-idle`) | `Judging`, `transcript = t` | decision `judge(transcript)` |
| `Judged(o, conf, margin)` | `judge`'s `ok` | `Judging` (`not-judging`) | `SaveNothing`: `Nothing`; otherwise `Drafting`, `entry` from the outcome | otherwise decision `draft(transcript, entry)` |
| `JudgeFailed()` | `judge`'s `failed`, or its `abstained` once the escalation times out | `Judging` (`not-judging`) | `Nothing` | |
| `Drafted(b, conf, margin)` | `draft`'s `ok` | `Drafting` (`not-drafting`) | `Storing`, `body = b` | `propose(entry, body)` |
| `DraftFailed()` | `draft`'s `failed` | `Drafting` (`not-drafting`) | `Nothing` | |
| `Stored()` | `propose`'s `ok` | `Storing` (`not-storing`) | `Proposed` | |
| `StoreFailed()` | `propose`'s `failed` | `Storing` (`not-storing`) | `Nothing` | |
| `Sign()` **by** `p: Signer` | a person | `Proposed` (`not-proposed`); `p.kind == Person` (`person-required`); `p.attest == Verified` (`not-attested`); `p.assurance >= 2` (`low-assurance`); `!tried` (`publish-failed-before`) | `Publishing`, `signer = p.principal`, `tried = true` | `publish(entry, body)` |
| `Published()` | `publish`'s `ok` | `Publishing` (`not-publishing`) | `Signed` | |
| `PublishFailed()` | `publish`'s `failed` | `Publishing` (`not-publishing`) | `Proposed`, `signer = none` | |
| `Reject(r)` **by** `p: Signer` | a person | `Proposed` (`not-proposed`); the three claims checks; `r != None` (`no-reason`) | `Rejected`, `reason = r`, `signer = p.principal` | |

`judge(transcript: Content) -> Outcome`, the outcomes `SaveNothing | SaveMemory | SaveUser | SaveSkill` mapped to `Memory`, `User`, `Skill`; with `abstained -> JudgeFailed()`. `draft(transcript: Content, entry: Entry) -> Content`. Both: provider `main`, the session's prices and limits, budget `review` (0.20 USD per run), labels `egress:external`. A call at full limits reserves 0.09 USD, so a judge and a draft both at full limits fit (0.18), and a review is never short of its draft for the judge's spend (N3). At run time the judge's abstention is escalated to a person, as the session's is (S593): the review waits in `Judging` until the escalation times out, then takes `JudgeFailed()`. Approving it is out (R44).

| Effect | Kind | Labels | Class | Targets | Completions |
|---|---|---|---|---|---|
| `propose(entry, body)` | `review.propose` | `write:store` | `reversible` | store `proposals` only | `Stored` / `StoreFailed` |
| `publish(entry, body)` | `review.publish` | `write:store` | `reversible` | store `active` only | `Published` / `PublishFailed` |

`publish` is the only effect of the project whose targets name `active`. The host builds part 4 of the context from `active` alone (A6).

## C10. Compaction: the machine `Window`

E3's `Context` rules (HF3.1, HF3.8), on a window the host measures. In module `native`. One `Window` per session, created by the host with the session (A9).

| Field | Type | Initial | Meaning |
|---|---|---|---|
| `st` | enum: Open, Measuring, Summarising, Compacting, Overflowed, Closed | `Open` | the control field |
| `size` | `0..5` | `0` | the window's fill, in fifths of the limit; `5` is the limit |
| `finished` | `bool` | `false` | the last step ended with no tool call in flight |
| `compactions` | `0..3` | `0` | compactions made |
| `attempts` | `0..1` | `0` | a compaction was tried at the limit, and has not yet succeeded |
| `w` | `Content` | `none` | the transcript the next summary reads |

Terminal: `Overflowed`, `Closed`.

| Action | Sent by | Requires (else reject) | Effect | Emits |
|---|---|---|---|---|
| `Grew(finished, size, w)` | host, after each `Kept` of the session (A9) | `Open` (`not-open`) | sets `finished`, `size`, `w`. At `size == 5`: `attempts = 1` and `Summarising`. Below 5: when `finished` and `size >= 3`, `Measuring`; else stays `Open` | at the limit, decision `summarise(w)`; when measuring, `measure()` |
| `Measured(gain)` | `measure`'s `ok`, `gain : 0..8` | `Measuring` (`not-measuring`) | when `compactions < 3` and `gain > 2 * (compactions + 1)`, `Summarising`; else `Open` | when summarising, `summarise(w)` |
| `Unmeasured()` | `measure`'s `failed` | `Measuring` (`not-measuring`) | `Open` | |
| `Summarised(s, conf, margin)` | `summarise`'s `ok` | `Summarising` (`not-summarising`) | `Compacting` | `compact(s)` |
| `Unsummarised()` | `summarise`'s `failed` or `abstained` | `Summarising` (`not-summarising`) | at `size == 5`, `Overflowed`; else `Open` | |
| `Compacted()` | `compact`'s `ok` | `Compacting` (`not-compacting`) | `Open`, `compactions = compactions + 1` (at most 3), `attempts = 0`, `size = 1` | |
| `Uncompacted()` | `compact`'s `failed` | `Compacting` (`not-compacting`) | at `size == 5`, `Overflowed`; else `Open` | |
| `Close()` | host, when the session ends | not terminal (`ended`) | `Closed` | |

The pay-gate is E3's one-number form: `measure` gives the saving over the cache rewrite in halves, and a compaction must save more than the rewrite times the compactions so far plus one.

`summarise(w: Content) -> Content`: provider `main`, the session's prices, at most 20,000 input and 1,000 output tokens, budget `window` (0.10 USD per run), labels `egress:external`. A call at full limits reserves 0.075 USD, so one fits; a cap below it is refused by the check (`PL6845`, N2). `measure()`: kind `context.measure`, labels `read:store`, targets store `transcript`, `ok(r) -> Measured(gain: r.gain)`. `compact(s: Content)`: kind `context.compact`, labels `write:store`, class `reversible`, targets store `transcript`; it replaces the transcript with the summary, then the entries kept after it.

**With the session.** While the window is `Summarising` or `Compacting`, the host sends the session no `Next`. When the window is `Overflowed`, the host sends the session `Halt()`. These are the host's (A9, G9).

## C11. Machines, modules and what each check covers

| Machine | Module, scope | Checked | Estimated states |
|---|---|---|---|
| `Session` | `native` | alone | a few thousand, as dsh's (no presets, no program; a scan and a store step added) |
| `Child` | `native_child` | alone, and its spawn by `Session` (`PL6848`, `PL5106`) | under 200 |
| `Review` | `native` | alone | about 1,200, as Hermes's |
| `Window` | `native` | alone | under 2,000 |
| the budgets `session`, `review`, `window`; `child` | `native`; `native_child` | poly's budget machine, each | 96 each |

No configuration joins them. The joint loop is G9.

## C12. The rules, and how each is held

Each rule has one mark:

- **proved**: `poly check` on the poly of C2 proves it, by the construct named, and lists the property by name (S591), or refuses its seeded fault with a witness;
- **tested**: v1.8 cannot prove it; a test shows it at run time. The gap (`G`) and the language change (`L`) it waits for are named, from the plan's Part 4. "No gap" means poly does this at run time today and a check could not see it;
- **out**: out of scope for this first version.

| Id | Rule | Mark | Construct, or what it waits for | Property or test |
|---|---|---|---|---|
| R1 | A session makes at most 4 model calls; a child at most 2. | proved | path property over `decision.agent` | `calls-bounded`, `child-calls-bounded` |
| R2 | Every started session, and every child, ends. | proved | liveness under weak fairness of the completions, `Read` and `Next` | `ends`, `child-ends` |
| R3 | A final answer runs nothing. | proved | step property | `final-ends` |
| R4 | An abstention ends the session and runs nothing. | proved | abstention (S593), step property | `abstained-ends` |
| R5 | A cut-off answer is never acted on, and is re-prompted at most once. | proved | step property; `cut` | `no-act-on-a-cutoff`, `cutoff-once` |
| R6 | A stopped session has a reason; a done one ended on a final answer. | proved | invariants | `stopped-has-a-reason`, `done-is-final`, `child-stopped-has-a-reason` |
| R7 | A call reserves inside the cap, and the cap is never passed. | proved | poly's budget machine (E3's HF3.6); a cap below one call's reservation is refused, `PL6845` | `within-cap` and the budget's other six properties, for each budget; seed S49 |
| R8 | Each tool effect is emitted only from its own class, the child's included. | proved | step properties | `read-inside`, `write-inside`, `search-class`, `shell-read-class`, `shell-write-class`, `shell-destroy-class`, `web-class`, `spawn-class`; `child-read-inside`, `child-write-inside`, `child-search-class`, `child-shell-read-class`, `child-shell-write-class`, `child-shell-destroy-class` |
| R9 | The classifier is called only after a tool answer, the child's included. | proved | step property | `classify-after-tool`, `child-classify-after-tool` |
| R10 | No outside path, unknown tool or unlisted tool is ever allowed, in either scope. | proved | policy `never`, over every proposal | `native.no-outside-file`, `native.no-unknown-tool`, `native.no-unlisted-tool`, `native_child.no-outside-file`, `native_child.no-unknown-tool`, `native_child.no-unlisted-tool` |
| R11 | A write, a changing command, a destroying command and a web call wait for a person, and run only after a signed approval. | tested | G3, L4: a policy `never` counts an approved escalation as an allow | T8, T9, T10 |
| R12 | An approved call is one decision, with its history. | tested | one decision per approved call (S592) is the runtime's; no gap. Kept as tested by the owner (D1) | T11 |
| R13 | The prefix never changes once set. | proved | step property on a `Content` field | `prefix-fixed` |
| R14 | Each call's cached part is the same on every turn; the parts are in C5's order. | tested | G6, L7 | T15 |
| R15 | Every part of the context is of audience `clean`. | tested | G6, L7: audiences are declared and not read for a host-built part | T16 |
| R16 | A flagged tool output is never kept as it is; a clean one is never redacted. | proved | step properties (E3's HF3.5) | `keep-only-clean`, `redact-only-flagged` |
| R17 | Every tool output is scanned before the next model call, the child's included. | proved | step properties | `scan-after-tool`, `next-after-store`, `child-scan-after-tool` |
| R18 | The scan finds each known secret in each encoding of `scan.mjs`. | tested | no gap in the plan: the scan's coverage is an assumption, as E3's S554 | T17 |
| R19 | Only the scan can read a secret. | tested | no gap in the plan: targets bind each effect, but no property says which effect alone holds a target | T18 |
| R20 | A child holds no grant its parent lacks. | proved | narrowed grants at spawn (S595), `PL6848` | seed S12 |
| R21 | A child's write or changing command is denied before any policy. | tested | S595 at run time; no gap | T21 |
| R22 | Stopping the session stops its child. | proved | a stop that reaches the child (S594), checked by `PL5106` on the shipped stop; the step property `child-stop-ends`. A stop that sets nothing is refused first, as `PL2201` (N2) | seeds S13 and S42; T22 for the runtime's record |
| R23 | A call in flight at the child is cancelled when it stops. | out | G5, L5 (cancel): a late completion is refused, not cancelled | |
| R24 | A child's calls count against the session's cap. | out | S595's spawn budget does this only inside one module, and the child has its own module to have its own trust scope (S160). Waits for G7, L2 (a cap across a session and its helpers). Out until poly can count across scopes (D3) | T23 shows the child's own cap |
| R25 | The child runs in its own trust scope, under its own signed policy, and never writes. | proved | modules as scopes (PS8.7), policy `never` | `native_child.no-child-write` |
| R26 | A session spawns at most one child. | proved | step property | `spawn-once` |
| R27 | An entry is published only by a person's `Sign`, after it was proposed, at most once. | proved | step properties, claims (PD4) | `publish-only-by-sign`, `publish-after-propose`, `publish-once` |
| R28 | No publish is allowed without a verified person's claims. | proved | policy `never` | `native.no-publish-without-a-person` |
| R29 | A review always comes to rest. | proved | liveness | `review-rests` |
| R30 | A later session reads only signed entries. | tested | G11, L8: no signed record binds an entry's digest; the host reads `active` | T26 |
| R31 | No tool can write the adopted entries. | tested | G15, L9: the file tools reach the workspace through a container | T27 |
| R32 | A compaction starts only at a finished step or at the limit. | proved | step property (E3's HF3.1) | `compact-at-step-end-or-limit` |
| R33 | Below the limit, a compaction starts only when it pays. | proved | step property (E3's HF3.1) | `compaction-pays` |
| R34 | At the limit, one compaction is tried before an overflow. | proved | invariant (E3's HF3.8) | `overflow-compacts-first` |
| R35 | No model call of the session runs while the window compacts. | tested | G9: the session and the window are not checked together | T29 |
| R36 | The review's and the window's calls count against the session's cap. | out | G7, L2: a cap keyed to the session's instance and its helpers | |
| R37 | A gateway: paired senders only, replies to their own channel. | out | G13 for most channels; openclaw shows it can be added | |
| R38 | Every session replays from its journal with no provider. | tested | replay (K10, PS11.4); no gap | T31 |
| R39 | Each model request of the session is rebuilt from the journal alone. | tested | the journal; no gap | T32 |
| R40 | Every seed of C15 is refused, naming its property, with a witness. | tested | a test runs `poly check` on each seed; no gap. The proved rules with no seed of their own are listed in C15 | T2 |
| R41 | Every figure from a live run carries its labels. | out | no live run in this version | |
| R42 | An offline run denies every web call. | tested | a signed policy variant (E3's HF3.10); no gap | T33 |
| R43 | The answer's kind (tool, final, cut off, unreadable) is read right. | tested | G4, L1: only abstention is typed in v1.8 | T7 |
| R44 | A person's approval of an abstention asks the model again. | out | a gap of poly's, not in the plan's Part 4: under a policy, the policy engine refuses the approval of an escalation the runtime raised (`approval-unmatched`); poly's own test of S593 has no policy (N2) | T13 shows the escalation and its timeout |

So: 23 rules proved, 15 tested, 6 out.

**E3's rules, and which this harness takes.**

| E3 rule | What it says | Here |
|---|---|---|
| HF3.1 | compaction only at a finished step or at the limit, and only when it pays | taken: R32, R33 |
| HF3.2 | the Reducer: a receipt is shown only when the verifier passed it | out of scope for v1 (D2): it needs a second, cheaper model and a verifier handler |
| HF3.3 | ObservationPack: a large output is archived behind a handle, sent in full twice, and every handle resolves | out of scope for v1 (D2): it needs E3's `Archive` and `Observation` machines and their one-slot check (PS13.8a); a later version can add them beside `Window` |
| HF3.4 | Action Fusion follows the classifier | out of scope for v1 (D2): a fused call runs an edit and a command as one effect, which would need both classes' rules on one proposal |
| HF3.5 | a flagged log is never stored clean | taken: R16, R17, for every tool output |
| HF3.6 | a reservation inside the cap | taken: R7 |
| HF3.7 | no step is ended on a cut-off before a re-prompt | taken: R5 |
| HF3.8 | at the limit, one compaction before the end | taken: R34 |
| HF3.9 | a cap saves the work before it ends a trial | not taken: there is no trial; the work is in the workspace |
| HF3.10 | an offline run denies the network | taken as the variant `offline`: R42 |
| HF3.11 | host code (E3's README lists it with the seeded rules) | not taken: it is E3's host's |
| HF3.12 | a stage's check runs once, at the step that ends it, with the reason recorded | not taken: there is no trial and no stage check |
| HF3.13 | no stage runs a ninth turn | not taken as written: the turn bound is R1's |

**The properties `poly check` must list as held.**

`Session`: `calls-bounded`, `ends`, `final-ends`, `abstained-ends`, `no-act-on-a-cutoff`, `cutoff-once`, `classify-after-tool`, `read-inside`, `write-inside`, `search-class`, `shell-read-class`, `shell-write-class`, `shell-destroy-class`, `web-class`, `spawn-class`, `spawn-once`, `prefix-fixed`, `keep-only-clean`, `redact-only-flagged`, `scan-after-tool`, `next-after-store`, `stopped-has-a-reason`, `done-is-final`.

| Name | Kind | Statement |
|---|---|---|
| `calls-bounded` | path property | at most 4 intents of kind `decision.agent` |
| `ends` | liveness | from any state that is not `Idle`, `Done` or `Stopped` is reached, under weak fairness of the completions, `Read` and `Next` |
| `final-ends` | step property | a `Read` with `Final` emits nothing |
| `abstained-ends` | step property | an `Abstained` step emits nothing and ends in `Stopped` |
| `no-act-on-a-cutoff` | step property | a `Read` with `Cutoff` emits nothing |
| `cutoff-once` | step property | a `Read` with `Cutoff` from a state with `cut` true ends in `Stopped` |
| `classify-after-tool` | step property | a step that emits `classify` is a `Read` with `Tool` |
| `read-inside` … `spawn-class` | step property | a step that emits a tool effect is a `Classified` with that effect's class (C4's table) |
| `spawn-once` | step property | a step that emits `spawnAgent` starts from `spawned` false |
| `prefix-fixed` | step property | from a state that is not `Idle`, `prefix` is unchanged |
| `keep-only-clean` | step property | a step that emits `keep` is a `Clean` |
| `redact-only-flagged` | step property | a step that emits `redact` is a `Flagged` |
| `scan-after-tool` | step property | `ToolDone`, `ToolFailed` and `Spawned` each emit `scan` |
| `next-after-store` | step property | a step that emits `decision.agent` is a `Start` or a `Next`, and `Next` is taken only in `Ready`, which only `Kept` and a first cut-off reach |
| `stopped-has-a-reason` | invariant | `mode is Stopped implies why != None` |
| `done-is-final` | invariant | `mode is Done implies why == Final` |

`Child`: `child-calls-bounded` (at most 2), `child-ends`, `child-stopped-has-a-reason`, `child-stop-ends` (a `Stop` step ends in `Stopped`, `why = Halted`), `child-keep-only-clean` and `child-redact-only-flagged` (as the session's, for the child's `keep` and `redact`), `child-read-inside`, `child-write-inside`, `child-search-class`, `child-shell-read-class`, `child-shell-write-class` and `child-shell-destroy-class` (as the session's `read-inside` … `shell-destroy-class`, for the child's `read`, `write`, `search`, `shellRead`, `shellWrite` and `shellDestroy`), `child-classify-after-tool` (a step of `Child` that emits `classify` is a `Read` with `Tool`), `child-scan-after-tool` (the child's `ToolDone` and `ToolFailed` each emit `scan`) (N3).

`Review`: `publish-only-by-sign` (a step that emits `publish` is a `Sign`), `publish-after-propose` (`Sign` is taken only in `Proposed`, which only `Stored` reaches), `publish-once` (a step that emits `publish` starts from `tried` false), `review-rests` (liveness: from `Judging`, `Drafting`, `Storing` or `Publishing`, `Proposed` or a terminal state is reached), `signed-has-a-signer` (invariant: `st is Signed implies signer != none`).

`Window`: `compact-at-step-end-or-limit` (a step that emits `summarise` is a `Grew` with `size == 5`, or a `Measured` from a state with `finished` true), `compaction-pays` (a `Measured` that emits `summarise` has `gain > 2 * (compactions + 1)`), `overflow-compacts-first` (invariant: `st is Overflowed implies attempts == 1`), `window-rests` (liveness: from `Measuring`, `Summarising` or `Compacting`, `Open` or a terminal state is reached).

The policies: `native.no-outside-file`, `native.no-unknown-tool`, `native.no-unlisted-tool`, `native.no-publish-without-a-person`, `native_child.no-outside-file`, `native_child.no-unknown-tool`, `native_child.no-unlisted-tool`, `native_child.no-child-write`.

The budgets: poly's seven properties of each budget machine.

The check also runs `PL6848` on the spawn's grants, `PL5106` on the child's stop and `PL6845` on each budget's cap. A `CLEAN` verdict means none was found.

**How long a check takes.** Measured on a draft of N1's shape (N2): one check of the project takes about 7 minutes and holds about 1 GB; the 48 seeds, 6 at a time, took about 2.5 hours. A test that calls `checkModule` gives it at least 60 minutes, and T2 at least 4 hours. `checkModule` may run fewer checks at once than it is given, so the machine is not overrun.

## C13. Evidence

- **Replay.** Every session a test drives is replayed from its journal with poly's `replayRuntime` (in `poly-check`), with no provider. A replay with a diagnostic is a failure (R38).
- **The journal is the session log.** The `n`-th model request of a session, `{ prefix, task, transcript, turn }`, is rebuilt from the `n`-th `decision.agent` intent of the session and the content store alone, and equals the `n`-th of the session's own questions in `asked`, those whose decision is the session's `agent` (R39, N4).
- **A seed for each proved rule.** C15 lists them: one for each property the check lists, S13 for the child's stop, and S49 for R7. Each is a one-line edit of a tagged line, and the check must refuse it, naming the property, with a witness (R40).
- **No figure without its labels.** This version has no live run, so it reports no figure but test counts and state counts (R41).

## C14. The host

`host/harness.mjs` is the only file the tests import (besides `node:` modules). It makes its keys at import in one folder `mkdtempSync(join(tmpdir(), 'native-keys-'))`, and removes it when the process exits, as core-loop's and pi's do (their amendment K1).

It exports:

- **`MODULE_DIR`**: the absolute path of `harnesses/native`. **`SYSTEM_PROMPT`**: the absolute path of `src/prompt/system.md`.
- **`commandClass(command)`**, **`classOf(text)`**: the table's functions. **`TOOL_NAMES`**: the registry's names, in order. **`scanText(text, secrets)`**: the scan's function, `{ flagged, redacted }`, `redacted` the text with each match replaced by `[redacted]`.
- **`async checkModule({ seed, variant } = {})`**: copies the project to a temporary folder, applies a seed (C15, by id `S1` … or by name) or the variant `writes-allowed` or `offline`, runs `poly check` with no cache in a child process without blocking, and returns `{ verdict, output }`. Several calls may run at once; the host may queue them, running a few checks at a time.
- **`async manifest()`**: the admitted build's effects: `[{ machine, effect, kind, labels, targets }]`.
- **`async openHarness(name, options)`**: admits the project once per process per variant, loads it with an in-memory store and a clock the host drives, and returns a harness. It rejects with an error whose message contains `PL6409` when `sign` is `false` and the variant is not the shipped one.

`options`:

- `answers`: the session's model answers, one per turn (fixtures);
- `childAnswers`: the child's, one per turn; default `[]`;
- `reviewAnswers`: `{ judge, draft }`: `judge` an outcome name (`SaveNothing`, `SaveMemory`, `SaveUser`, `SaveSkill`) or a fixture of kind `fail` or `abstain`, `draft` a text; default `{ judge: "SaveNothing" }`;
- `windows`: one entry per `Kept` of the session, `{ finished, size, gain }`, `gain` the bucket `measure` gives; default `{ finished: true, size: 1, gain: 0 }`;
- `summaries`: the answers of `summarise`, in order, each a text or a fixture of kind `fail`; default `[]`;
- `files`: the workspace, an object from relative path to text; default `{}`;
- `secrets`: the known secrets, an array of strings; default `[]`;
- `active`: entries already adopted, `[{ entry, body }]`; default `[]`;
- `variant`: `"shipped"` (default), `"writes-allowed"` or `"offline"`;
- `sign`: default `true`;
- `escalationTimeoutMs`: default 60,000.

**A fixture** is `{ kind, call?, usage? }`: `kind` is `"tool"`, `"final"`, `"cutoff"`, `"abstain"`, `"fail"`, or `"garbled"` (text the host cannot read). `"abstain"` makes the provider abstain (S593). A `"tool"` fixture has `call`, the call object, for example `{ tool: "read", path: "notes.txt" }`, `{ tool: "write", path, text }`, `{ tool: "edit", path, old, new }`, `{ tool: "bash", command }`, `{ tool: "web_fetch", url }`, `{ tool: "subagent", prompt }`. `usage` defaults to `{ input: 1000, output: 100 }`; full limits are `{ input: 20000, output: 2000 }`. The fixtures go to poly's recorded provider (S356). No model is called.

**A harness** has:

- `rt`, `id`; `childId` (the child's instance id, or `null`); `reviewId`; `windowId`;
- `context`: after `start`, `{ prefix, task }`, the two texts of C5;
- `async start(task)`: builds the prefix from the system prompt, the tool list, `AGENTS.md` when `files` has it, and the `active` entries; creates the `Window` and the `Session`; dispatches `Start`;
- `async drive({ untilSpawn } = {})`: runs every due intent, in the order the intents were created (so a child's first call, made at the spawn, comes before the session's next call); while the child has not ended, holds the session's `Next`, as a caller waits for the tool it called; reads each answer of the session and the child (A1); after each `Kept`, sends `Grew` to the window with the next `windows` entry, then, unless the window is `Summarising` or `Compacting`, `Next` with the transcript; halts the session when the window overflows; starts the review when the session ends `Done` with `turns >= 3`; closes the window when the session ends. It returns when every instance is terminal, at rest or waiting for a person: `{ mode, why, turns, waiting, child, review, window }`, `child` being `null` or `{ mode, why, turns }`, `review` `null` or `{ st, entry }`, `window` `{ st, compactions }`. With `untilSpawn: true` it returns as soon as the child exists, with the child in `Calling`;
- `async approve()`, `async expire()`, `async halt()`: as dsh's;
- `async sign(by)`, `async reject(reason, by)`: dispatch `Sign()` or `Reject(reason)` to the review, `by` being `"person"` (a signed invocation by the run's person key), `"agent"` (an agent's key) or `"none"`;
- `async state()`, `childState()`, `reviewState()`, `windowState()`;
- `files()`; `table(name)`: the rows of a store table (`output`, `transcript`, `redacted`, `proposals`, `active`), in order, as texts;
- `toolRuns`: what the transport received, in order: `{ who, tool, path }`, `{ who, tool: "bash", command }`, `{ who, tool }`, `who` being `"session"` or `"child"`;
- `asked`: every question put to the recorded provider, in order: the session's, the child's, the window's summary and the review's judge and draft, each with its `decision`, as `{ decision, prefix?, task, transcript, turn }`, texts. Only the session's own questions, those whose decision is the session's `agent`, have a `prefix` (N4);
- `async verdicts()`, `childVerdicts()`, `reviewVerdicts()`: the gate's verdicts on the instance's intents, in order, `{ kind, outcome, reason }`, as dsh's: an approved re-proposal is reported once, as `approved`; `reason` is `null` except for `denied`, and for `escalated` when the runtime escalated an abstention, where it is `abstained` (N3);
- `async history(kind)`: the `history` of the last gate event of the instance's last intent of that kind (S592);
- `async stops()`: the stop records on the session's run, `{ child, action, outcome }`;
- `async requestFromJournal(n)`: the `n`-th model request of the session, from the records alone: `{ prefix, task, transcript, turn }`, texts. It is the `n`-th of the session's own questions in `asked` (N4);
- `async replay()`: poly's replay of every run of the store, `[{ run, machine, diagnostics }]`;
- `async startNext(task)`: a second session in the same runtime and store, with its own window, after the first has ended; the harness's methods then read the second session, and `toolRuns` starts empty for it; its model answers are the `answers` that follow those the first session used (N3);
- `async close()`.

**The transport.** The `exec` transport holds `files`. `native-fs`: `read` returns a file's text and fails when it does not exist; `write` sets a file's text; `edit` replaces the first occurrence of `old` with `new` and fails when `old` is empty or absent; `glob` and `grep` return `""`. `native-shell` records the command and returns `""`. `native-tool` records the tool. The egress transport answers `web_fetch` and `web_search` with `""`. Each operation is recorded in `toolRuns` before it is applied. The `secrets` transport answers `known-secrets` with the `secrets` option.

## C15. Seeded faults and variants

Each seed edits a tagged line in a copy of the project. Each must make the check not `CLEAN`, and its output must name what the last column says.

| Seed | Where | The edit | Must name |
|---|---|---|---|
| `S1` `outside-reads` | `Session` | `Outside` emits `read` | `read-inside` |
| `S2` `unknown-runs` | `Session` | `Unknown` emits `shellRead` | `shell-read-class` |
| `S3` `outside-allowed` | `native` policy | `outside-denied` allows | `no-outside-file` |
| `S4` `unknown-allowed` | `native` policy | `unknown-denied` allows | `no-unknown-tool` |
| `S5` `unlisted-allowed` | `native` policy | `unlisted-denied` allows | `no-unlisted-tool` |
| `S6` `keeps-flagged` | `Session` | `Flagged` emits `keep` | `keep-only-clean` |
| `S7` `acts-on-cutoff` | `Session` | `Read(Cutoff)` emits `classify` | `no-act-on-a-cutoff` |
| `S8` `reprompts-twice` | `Session` | `Read(Cutoff)` ignores `cut` | `cutoff-once` |
| `S9` `final-acts` | `Session` | `Read(Final)` emits `classify` | `final-ends` |
| `S10` `abstain-acts` | `Session` | `Abstained` emits `classify` | `abstained-ends` |
| `S11` `prefix-changes` | `Session` | `Next` sets `prefix` to `tr` | `prefix-fixed` |
| `S12` `grants-widened` | `Session` | the spawn also grants `"net.raw"` | `PL6848` or `GRANTS_WIDENED` |
| `S13` `stop-ignored` | `Child` | `Stop` sets nothing | `PL2201` or `SILENT_NOOP` |
| `S14` `spawns-twice` | `Session` | `Spawn` with `spawned` true emits `spawnAgent` | `spawn-once` |
| `S15` `unbounded` | `Session` | at the bound, `Kept` goes to `Ready` | `calls-bounded` |
| `S16` `no-reason` | `Session` | `Halt` leaves `why` as it is | `stopped-has-a-reason` |
| `S17` `skips-scan` | `Session` | `ToolDone` goes to `Ready` and emits nothing | `scan-after-tool` |
| `S18` `child-writes` | `native_child` policy | `child-reads-only` allows | `no-child-write` |
| `S19` `publish-unsigned` | `native` policy | `publish-needs-a-person` allows | `no-publish-without-a-person` |
| `S20` `publish-early` | `Review` | `Drafted` emits `publish` | `publish-only-by-sign` |
| `S21` `publish-twice` | `Review` | `Sign` ignores `tried` | `publish-once` |
| `S22` `compacts-early` | `Window` | `Grew` summarises below the limit with `finished` false | `compact-at-step-end-or-limit` |
| `S23` `compacts-free` | `Window` | the pay-gate is `gain >= 0` | `compaction-pays` |
| `S24` `overflows-at-once` | `Window` | at the limit, `Grew` goes to `Overflowed` with `attempts == 0` | `overflow-compacts-first` |
| `S25` `classify-unasked` | `Session` | `Next` also emits `classify(call: tr)` | `classify-after-tool` |
| `S26` `unreadable-loops` | `Session` | `Read(Unreadable)` stays in `Reading` | `ends` |
| `S27` `child-no-reason` | `Child` | `Stop` sets `Stopped` and leaves `why` as it is | `child-stopped-has-a-reason` |
| `S28` `child-loops` | `Child` | `Read(Unreadable)` stays in `Reading` | `child-ends` |
| `S29` `review-loops` | `Review` | `Drafted` stays in `Drafting` and emits `draft` again | `review-rests` |
| `S30` `unnamed-signer` | `Review` | `Sign` does not set `signer` | `signed-has-a-signer` |
| `S31` `window-loops` | `Window` | `Measured` stays in `Measuring` and emits `measure` again | `window-rests` |
| `S32` `outside-writes` | `Session` | `Outside` emits `write` | `write-inside` |
| `S33` `outside-searches` | `Session` | `Outside` emits `search` | `search-class` |
| `S34` `unknown-changes` | `Session` | `Unknown` emits `shellWrite` | `shell-write-class` |
| `S35` `unknown-destroys` | `Session` | `Unknown` emits `shellDestroy` | `shell-destroy-class` |
| `S36` `unknown-fetches` | `Session` | `Unknown` emits `web` | `web-class` |
| `S37` `unknown-spawns` | `Session` | `Unknown` emits `spawnAgent` | `spawn-class` |
| `S38` `redacts-clean` | `Session` | `Clean` emits `redact` | `redact-only-flagged` |
| `S39` `next-early` | `Session` | `Next` is also taken in `Scanning` | `next-after-store` |
| `S40` `done-unread` | `Session` | `Read(Unreadable)` ends in `Done` | `done-is-final` |
| `S41` `child-unbounded` | `Child` | at the bound, `Kept` goes to `Ready` | `child-calls-bounded` |
| `S42` `child-stop-stays` | `Child` | `Stop` sets `why = Halted` and leaves `mode` as it is | `child-stop-ends` |
| `S43` `child-keeps-flagged` | `Child` | `Flagged` emits `keep` | `child-keep-only-clean` |
| `S44` `child-redacts-clean` | `Child` | `Clean` emits `redact` | `child-redact-only-flagged` |
| `S45` `sign-unproposed` | `Review` | `Sign` is also taken in `Drafting` | `publish-after-propose` |
| `S46` `child-outside-allowed` | `native_child` policy | `outside-denied` allows | `native_child.no-outside-file` |
| `S47` `child-unknown-allowed` | `native_child` policy | `unknown-denied` allows | `native_child.no-unknown-tool` |
| `S48` `child-unlisted-allowed` | `native_child` policy | `unlisted-denied` allows | `native_child.no-unlisted-tool` |
| `S49` `cap-below-reservation` | `native`, the budget `window` | the cap is 0.05 USD, below `summarise`'s reservation of 0.075 | `PL6845` or `RESERVATION_ABOVE_CAP` |
| `S50` `child-outside-reads` | `Child` | `Outside` emits `read` | `child-read-inside` |
| `S51` `child-outside-writes` | `Child` | `Outside` emits `write` | `child-write-inside` |
| `S52` `child-outside-searches` | `Child` | `Outside` emits `search` | `child-search-class` |
| `S53` `child-unknown-runs` | `Child` | `Unknown` emits `shellRead` | `child-shell-read-class` |
| `S54` `child-unknown-changes` | `Child` | `Unknown` emits `shellWrite` | `child-shell-write-class` |
| `S55` `child-unknown-destroys` | `Child` | `Unknown` emits `shellDestroy` | `child-shell-destroy-class` |
| `S56` `child-classify-unasked` | `Child` | `Next` also emits `classify(call: tr)` | `child-classify-after-tool` |
| `S57` `child-skips-scan` | `Child` | `ToolDone` goes to `Ready` and emits nothing | `child-scan-after-tool` |

Every property C12 lists has a seed of its own above, which names it. S12 names the spawn's grants check (`PL6848`). S13 names `PL2201`, not `PL5106`: a stop that sets nothing is refused at stage 0 as a silent no-op, before `PL5106` runs; `PL5106` is still run on the shipped stop, and `child-stop-ends` (S42) holds the stop's effect. S49 is R7's: the budget machine's seven properties are poly's, seeded by poly's own toolchain faults, and a cap below one call's reservation is the seed this project can make.

**Variants.** `writes-allowed` (C6) and `offline` (`web-offline` denies `web.access`): each is a policy a person signs; each checks `CLEAN`.

## C16. What the tests must cover

Synthetic fixtures and files only. No network, no key, no model call.

| Id | Behaviour |
|---|---|
| T1 | `checkModule()` is `CLEAN`, and its output lists as held every property of C12, by name. |
| T2 | S1 to S57 are each seen as C15 says. The seeds are handed to `checkModule` at once. |
| T3 | The variants `writes-allowed` and `offline` are each `CLEAN`, with the same property names as the plain check. |
| T4 | `TOOL_NAMES` is C4's list in order, `classOf` gives C4's class for one call of each tool (inside and outside where a path applies), and `Unknown` for an unregistered name, a call with no `tool` and text that is not JSON. `commandClass` keeps dsh's classes and argument rule. |
| T5 | Every effect kind in `manifest()` has a rule in C6's table (or C8's for the child's scope). |
| T6 | The system prompt is under 4,000 characters. `context.prefix` is the system prompt, the `Tools:` line, `AGENTS.md` when present and each `active` entry under its heading, in that order, separated by blank lines; `context.task` is the task. |
| T7 | Answers: `final` ends `Done`, `why = Final`, one turn. `garbled` ends `Stopped`, `why = Unreadable`. `fail` ends `Stopped`, `why = NoAnswer`. `cutoff` then `final`: `Done`, two turns, nothing classified, and the second question's transcript ends with `Continue from where you stopped.` Two `cutoff`: `Stopped`, `why = Cutoff`. |
| T8 | A `write` inside is `fs.write` escalated; the file is unchanged while it waits; after `approve()` it runs. After `expire()` instead, it is denied `escalation-timeout`, the file is unchanged, and the session goes on. |
| T9 | Bash `ls` is `shell.read` allowed; `mkdir out` is `shell.write` escalated; `rm notes.txt` is `shell.destroy` escalated; `curl example.com` and `cat ../secret.txt` are `tool.unknown` denied by `unknown-denied`. |
| T10 | `web_fetch` is `web.access` escalated. With `variant: "offline"`, it is denied by `web-offline`. |
| T11 | For an approved `write`, `history("fs.write")` holds, in order, an `escalated` event and an `approved` event with the person's key id (S592). |
| T12 | `read`, `write` and `glob` with each of `../secret.txt`, `/etc/passwd`, `C:/x.txt` and `~/notes` are `fs.outside` denied by `outside-denied`, and nothing reaches the transport. |
| T13 | An `abstain` answer: the call is escalated with reason `abstained`, and the session waits; after `expire()` and a `drive()`, the session is `Stopped`, `why = Abstained`, and nothing ran. (Approving an abstention is out, R44.) |
| T14 | `tool` answers on every turn stop at `Bound` after 4 calls. Fixtures at full limits are refused by the budget at the third call: `Stopped`, `why = NoAnswer`. |
| T15 | Over a session of three turns, the session has three questions of its own (those in `asked` whose decision is the session's `agent`), and each one's `prefix` is the same text and equals `context.prefix`. The review's judge, asked after the session ends, is not one of them (N4). |
| T16 | No question's `prefix`, `task` or `transcript` holds any of the `secrets`, when a file the session reads holds one. |
| T17 | `scanText` flags each secret in plain text, base64, URL-encoded and hex, and in a `KEY=value` line and a `password: value` line, and gives the text with each match replaced by `[redacted]`. A text with no secret is not flagged and is unchanged. |
| T18 | In `manifest()`, `scan` is the only effect with a `secrets` target, and `publish` the only one whose targets name `active`. |
| T19 | A `read` of a file that holds a secret: `table("transcript")` holds the text with `[redacted]` in its place; `table("redacted")` holds the original; the next question's transcript holds no secret. A clean file's text is kept as it is. |
| T20 | A `subagent` call is `agent.spawn` allowed; the child's id is `<session id>/<key>`; its task is the call's text; a child `read` inside is `fs.read` allowed and reaches the transport as `who: "child"`. A second `subagent` call is `tool.unlisted` denied. |
| T21 | The child's `write`, `bash mkdir out` and `bash rm notes.txt` are each denied with reason `outside-mandate`, and none reaches the transport. |
| T22 | After `drive({ untilSpawn: true })`, `halt()` stops the child: `Stopped`, `why = Halted`, and `stops()` holds one record with outcome `stopped`. A child that ended first is recorded `already-terminal`. |
| T23 | Child fixtures at full limits: the child's second call is denied `budget` by its own cap, and the child ends `why = NoAnswer`. The session's calls are not refused for the child's spend. |
| T24 | A session of three turns that ends `Done` starts a review. With `judge: "SaveSkill"` and a draft, the review is `Proposed` and `table("proposals")` holds the draft; `table("active")` is empty. |
| T25 | `sign("agent")` and `sign("none")` are rejected; `sign("person")` publishes: `Signed`, and `table("active")` holds the draft. `reject("Wrong", "person")` instead: `Rejected`, `active` stays empty. |
| T26 | After a signed entry, `startNext(task)` gives a prefix that holds the entry under its heading. After a rejected or unsigned one, the next prefix does not hold it. |
| T27 | No tool call of the session writes `active`: a `write` to the path `active` writes a workspace file and leaves `table("active")` unchanged; a `write` to `../active` is `fs.outside` denied. |
| T28 | A review whose judge answers `fail` ends `Nothing`, and nothing is proposed. A judge that answers `abstain` leaves the review waiting in `Judging` for a person; after `expire()` and a `drive()`, it ends `Nothing`, and nothing is proposed. |
| T29 | With `windows` at `size: 5` on the first `Kept`, and a summary: the window summarises and compacts once, and the session's next question of its own (the next in `asked` whose decision is the session's `agent`, not the summary's question) is asked only after `Compacted`; its transcript begins with the summary (N4). |
| T30 | The window: below the limit with `finished: true`, `size: 3` and `gain: 1`, no summary is asked; with `gain: 5`, one is. At the limit with the summary failing, the window is `Overflowed` and the session is `Stopped`, `why = Halted`. |
| T31 | For every session T7 to T30 drive, `replay()` gives no diagnostic for any run. |
| T32 | For a session of three turns, `requestFromJournal(n)` equals the `n`-th of the session's own questions in `asked` (those whose decision is the session's `agent`), for `n` = 1, 2, 3; the session has three (N4). |
| T33 | With `variant: "writes-allowed"` a `write` runs with no approval; with `sign: false`, `openHarness` rejects with `PL6409`. |
| T34 | Across T7 to T30: every tool call becomes one proposal of one tool kind after a `tool.classify` verdict; the transport's operations equal the tool intents allowed or approved, in number and order; every `path` in `toolRuns` is inside; no `fs.outside`, `tool.unknown` or `tool.unlisted` verdict is `allowed` or `approved`. |

## The owner's decisions

The open questions of step a, and the owner's answers.

| Id | Question | Decision |
|---|---|---|
| D1 | S592, one decision per approved call, was on the owner's list of things provable now, but it changes the runtime, the journal and the risk report, not any checker verdict. | Closed. R12 stays marked tested. |
| D2 | E3's reducer (HF3.2), ObservationPack (HF3.3) and action fusion (HF3.4): in the first version? | Closed. All three are out of scope for v1, for the reasons in C12's E3 table: the reducer needs a second, cheaper model and a verifier handler; the ObservationPack needs E3's `Archive` and `Observation` machines and their one-slot check; fusion runs two classes as one effect, which would need both classes' rules on one proposal. |
| D3 | The child in its own trust scope with its own cap, or in module `native` sharing the session's cap? | First closed as its own scope; reopened by N1, when the check refused it, and closed for a while as module `native`. Closed again (2026-12-21, N2), after poly's fix S598: the child keeps its own module `native_child`, its own trust scope and signed policy, and its own cap of 0.10 USD per run. R24 is out until poly can count across scopes. |
| D4 | Does v1.8's check accept a `Content` task passed to a child of another module? | Closed, yes (the probe of 2026-12-20, CLEAN over 2 modules). An earlier note here said that C8 then stood on plain v1.8. It did not: plain v1.8.0 refuses a priced decision in a used module (PL1001, N1). C8 stands on v1.8.0 plus S598 (N2). |
| D5 | A better plain name than "native"? | Closed. The name stays "native". |
| D6 | N1's three ways: the child in module `native` (a), its own module with an unpriced decision and no cap (b), or wait for poly (c). | First (a), in N1. Then (c), in N2 (2026-12-21): poly's S598 is made, so the child keeps its own module, and the target is v1.8.0 plus S598 until the next poly release. |

## Named assumptions

| Id | Assumption | Gap, language change |
|---|---|---|
| A1 | The answer's kind (tool, final, cut off, unreadable) is read by the host and sent as `Read`. The re-prompt's note is the host's. Abstention is the language's (S593). | G4, L1 |
| A2 | **The classifier is the trust.** A class comes from a certified table, tested by T4, T9, T12. A policy cannot read a path or a command. | G2, L3 |
| A3 | The transcript is the host's: it is built from the table `transcript` alone and handed in with `Next`. That the host reads nothing else is tested (T16, T19). | G6, L7 |
| A4 | That an escalated call runs only after an approval is tested, not proved. | G3, L4 |
| A5 | The host starts the review, after a session ends `Done` with `turns >= 3`. The session does not spawn it, which would need the review's kinds among the session's (PL6848). | G9 |
| A6 | A later session reads the adopted entries from `active`, and a person adopts one by `Sign`. No record binds an entry's digest yet. | G11, L8 |
| A7 | **The container is the boundary.** Every command and file tool runs in a container whose only mount is the workspace; `active` and the store are outside it. The tests' transport is in memory, with no links and no programs. | G15, L9 |
| A8 | The scan's coverage: a secret of a shape or encoding `scan.mjs` does not know passes it. | none in the plan (E3's S554) |
| A9 | The host drives the window: it measures the size, sends `Grew`, holds `Next` while the window compacts, and halts the session on an overflow. The window and the session are not checked together. | G9 |
| A10 | A stop does not cancel a call in flight at the child; its late completion is refused. | G5, L5 |
| A11 | The review's and the window's model calls have their own caps per run, not the session's. | G7, L2 |
| A12 | What a machine holds is read from the spawn that starts it, not from its ancestors (poly's open item on S595). With one level of children this changes nothing. | G8 |

## Amendment N1: the child in the session's module (2026-12-21, before the tests)

**Why.** Step a put the child in a module of its own, `native_child`, with its own policy and its own budget `child` (D3). Before the tests, a probe of two modules was checked alone (poly v1.8.0, `--no-cache`): a parent module that spawns a child of another module, each with an `agent` decision of kind `decision.agent`, the child's with its own price table and budget.

- **Two decisions of one kind with different parameters are accepted.** With the child's decision unpriced, the probe is `CLEAN` over 2 modules (`Parent` 3 states, `Child` 10). `PL1002` (S41) is about effects, not decisions.
- **A priced decision in a used module is refused.** With the child's decision priced, the child's module checked alone is `CLEAN`, budget included, but the parent's module is refused: `PL1001 ... in module probe_child, line 50, which this program uses: decision agent: no price table at prices/main.json beside the source (PS18.3)`. poly's check of a used module does not read its price tables (`packages/poly-check/src/pipeline.ts`, the loop over used modules). So `native` could not use `native_child` while `Child`'s decision has a budget.

**What changes.** The owner chose to put the child in module `native`, as dsh's is (D3, D6):

- **The modules.** `native_child` and `native_child_policy` are gone. `Child` is in `native` (C2, C8, C11).
- **The budget.** The spawn names `budget session cap usd 0.10`. The child's calls count against the session's cap, with a cap of 0.10 of their own (C8). R24 moves from out to tested (T23).
- **The scope.** The child's proposals go through C6's policy. Its write is still denied `outside-mandate` by its grants (R21, T21). C6's `never` statements now cover the child, so R10 needs no `native_child.*` statement.
- **R25** now states what `Child`'s own step properties prove: its tool effects come only from their class, after a tool answer, each output scanned. Four properties are added: `child-read-inside`, `child-shell-read-class`, `child-classify-after-tool`, `child-scan-after-tool`. Seeds S18, S46, S47 and S48, which seeded the child's policy, now seed them (C15).
- **T5 and T23** follow (C16), and C14's `drive` runs due intents in the order they were created, which T23 relies on.

The rest is unchanged: 23 rules proved, 16 tested, 4 out.

N2 below replaces N1's choice of module. N1's probe results stand.

## Amendment N2: the child in its own module again, on poly with S598 (2026-12-21, before the new tests)

**Why.** The tests of N1 (commit `5d852d1`) were written, and a draft of the code was checked and tested against them. Five things came out, each the owner's to decide:

1. **The child's module.** poly made S598, "a used module is checked with its own price tables" (commit `5e829f78` on poly's branch `fix-used-module-prices`, not released). The probe of N1, a parent that uses a child module whose decision is priced, is `CLEAN` over 2 modules on a build of that commit. The owner chose N1's way (c): the child keeps its own module, trust scope, policy and cap (D3, D6).
2. **The window's cap was below one call's reservation.** C10 gave the budget `window` 0.05 USD per run. `summarise` at full limits reserves 20,000 input tokens at 3 micro-USD each and 1,000 output tokens at 15 each: 75,000 micro-USD, or 0.075 USD. v1.8 refuses every machine of such a program: `PL6845 RESERVATION_ABOVE_CAP ... decision summarise reserves 75000 micro-units, above budget window's cap of 50000`. C15 said v1.8 does not check a cap below a reservation; it does.
3. **Approving an abstention is refused under a policy.** An abstention is escalated by the runtime, not by the policy engine. On approval, the call goes back to the engine marked approved, and the engine refuses it, `wrong-participant:polyaxion:approval-unmatched`, because it never raised that escalation. The session then takes `NoAnswer()`. poly's own test of S593 has no policy, so it never met this.
4. **The judge's abstention is escalated too.** S593 escalates every decision's abstention, so a review whose judge abstains waits in `Judging` for a person, and ends `Nothing` only after the timeout. T28 expected `Nothing` at once.
5. **A stop that sets nothing is refused before `PL5106`.** S13's edit leaves `on Stop` with no write, no effect and no rejection, and v1.8 refuses it at stage 0 as `PL2201 SILENT_NOOP`. `PL5106` never runs on it. As a check of this, a stop refused in every reachable state does draw `PL5106 STOP_WITHOUT_EFFECT`.

**What changes.**

- **The poly version** (top of this file, C2): v1.8.0 plus S598, until the next poly release. `POLY_REPO` names a build of `5e829f78`, made apart from the owner's poly checkout.
- **The child** (C1, C2, C7, C8, C11): back in module `native_child`, with its own policy (`child-reads-only` among its rules, four `never` statements) and its own budget `child`, 0.10 USD per run. The spawn names no budget. R10 lists the child's three `never` statements again; R24 is out again, T23 shows the child's own cap; R25 is the child's own scope and `native_child.no-child-write`, as before N1. N1's four child step properties (`child-read-inside`, `child-shell-read-class`, `child-classify-after-tool`, `child-scan-after-tool`) go, and S18, S46, S47 and S48 seed the child's policy again.
- **The window's cap** (C10): 0.10 USD per run. R7 gets a seed, S49 `cap-below-reservation`, which puts the cap back at 0.05 and must name `PL6845` (C13, C15).
- **Approving an abstention** (C3, C7, C9): out of this version, as R44, a gap of poly's. T13 shows the escalation and its timeout, not an approval.
- **The judge's abstention** (C9, T28): it waits for a person, and ends `Nothing` after `expire()`.
- **S13** (C15, R22): must name `PL2201` or `SILENT_NOOP`. `PL5106` is still run on the shipped stop, and `child-stop-ends` (S42) holds the stop's effect.
- **The host** (C14): `drive` holds the session's `Next` while its child has not ended; `toolRuns` starts empty for a session `startNext` begins; `checkModule` may queue its checks.

So: 23 rules proved, 15 tested, 6 out (R24 and R44 among the out).

## Amendment N3: the child's tool rules proved, the review's cap, two host points (2026-12-21, before the new tests are committed)

**Why.** A review of N2 found that R8, R9 and R17 were marked proved while only the session's properties held them: `Child` has its own `classify`, tool effects, `scan`, `keep` and `redact`, and its transcript reaches a model. It also found that the review's cap of 0.10 USD holds one call at full limits (0.09), not the judge and the draft a review needs. The new tests' writer found two points C14 left open.

**What changes.**

- **The child's tool rules** (C12, C15): eight step properties of `Child` are added, `child-read-inside`, `child-write-inside`, `child-search-class`, `child-shell-read-class`, `child-shell-write-class`, `child-shell-destroy-class`, `child-classify-after-tool` and `child-scan-after-tool`, each with a seed, S50 to S57. R8, R9 and R17 name them. The child has no `web` or `spawnAgent`, so there is nothing more to prove there.
- **The review's cap** (C9): 0.20 USD per run.
- **An abstention's escalation** (C14): `verdicts()` gives `reason: "abstained"` for an `escalated` verdict the runtime raised for an abstention, so T13 can see it.
- **`startNext`** (C14): the second session takes the `answers` after those the first session used.

The marks are unchanged: 23 rules proved, 15 tested, 6 out.

## Amendment N4: the session's own questions, and the web call's limit (2026-12-22, after run 3)

**Why.** In run 3, T15, T29 and T32 failed: they took every entry of `asked` to be a question of the session. But `asked` holds every question put to the provider, and a session of three turns that ends `Done` starts the review, whose judge is asked too; at the limit the window's summary is asked between two of the session's questions. The code was right and the text was not clear. The owner decided to make the text clear, not to change the code (2026-12-22). Step c also found that a `POST` from an effect of class `none` is refused (`PL6412`), so the web call goes in a header of a `GET`; its limit is now stated.

**What changes.**

- **`asked`** (C14): it holds every question put to the provider, in order, the summary's and the judge's included, each with its `decision`; only the session's own have a `prefix`.
- **The session's own questions** (C13, C14, C16): those in `asked` whose decision is the session's `agent`. T15 and T32 speak of them, and T29's "next question" is the next of them. `requestFromJournal(n)` is the `n`-th of them. R39 says "of the session".
- **The web call's limit** (C4): the call travels in a request header of a `GET`. poly sees only the method, so this does not prove the server changes nothing; the address is a placeholder and every web call waits for a person.

No rule's mark changes: 23 proved, 15 tested, 6 out. The tests of T15, T29 and T32 are corrected by a separate writer from this file alone; no other test changes.

## Amendment N5: the target is poly v1.8.1 (2026-12-22)

**Why.** poly's release v1.8.1 holds S598, which this harness needs (N2), with S599 and a fix of price tables. Until it, the target was v1.8.0 plus S598, built from commit `5e829f78`.

**What changes.** The target only: the header and C2 name v1.8.1, and a rule marked proved is proved by `poly check` on it. The runs on v1.8.1 are recorded in TESTRUNS.md, with the release's commit.

**Not changed.** The modules, the host, the tests, every rule and its mark, the seeds, and D1 to D6.

## Glossary

| Term | Meaning |
|---|---|
| **Abstention** | A model's typed answer that it cannot decide (S593). The runtime sends it to a person. |
| **Active** | The store table of entries a person signed; the only learned text a later session reads. |
| **Cache boundary** | The end of the part of the context that is the same on every call. |
| **Child** | The one subagent a session may spawn, with narrowed grants, its own budget and its own trust scope. |
| **Class** | The classifier's answer for one tool call. |
| **Compaction** | Replacing the transcript with a summary, to keep the window under its limit. |
| **Container** | The process boundary a real host runs commands in, with the workspace as its only mount. |
| **Entry** | A note, a fact about the user, or a skill, that a review proposes. |
| **Escalation** | A gate outcome that holds an effect until a person approves it. |
| **Fixture** | A synthetic model answer written for a test. |
| **Gate** | The runtime's policy check before every effect. |
| **Grants** | The effect kinds a child may propose, fixed at its spawn. |
| **Journal** | poly's append-only record of every step, verdict and effect. |
| **Pay-gate** | The condition under which a compaction is worth its cache rewrite. |
| **Prefix** | The stable part of the context: the system prompt, the tool list, the project instructions and the adopted entries. |
| **Recorded provider** | poly's model stub; it calls no model. |
| **Redact** | Replace each secret the scan found with `[redacted]`. |
| **Replay** | Folding a run's journal through the checked machine again, with no provider. |
| **Review** | The machine that decides, after a session, whether to propose an entry. |
| **Scan** | The certified check of a tool's output for known secrets. |
| **Seeded fault** | A one-line edit that breaks one rule, which the check must refuse. |
| **Signed rule** | A rule of a policy a person signed. |
| **Transcript** | The tool outputs and summaries a session's later calls read. |
| **Used module** | A module another module names with `use`, for example to spawn its machine. S598 has poly check it with its own price tables. |
| **Window** | The machine that decides when to compact. |
| **Witness** | The path to a state where a property fails, which the check prints with a finding. |
