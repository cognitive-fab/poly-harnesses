# H1. Pi: specification

*polyness · harness 2 of the plan (`docs/harness-plan.md`, H1) · poly v1.7, no change to poly · rule 7a: this file is committed alone, before any test or code*

Ids in this file: `C1` to `C11` for the requirements, `A1` to `A7` for the named assumptions (the v1.7 workarounds), `S1` to `S4` for the seeded faults, `T1` to `T22` for the behaviours the tests must cover, `D1` to `D4`, `K1`, `W1` and `W2` for the amendments.

## C1. What Pi is, from its public documentation

Pi is a minimal coding agent. Its documentation describes a system prompt under 1,000 tokens, to which the project's `AGENTS.md` is added; four built-in tools, read, write, edit and bash; and everything else as optional extensions, among them subagents, plan mode and MCP. This harness rebuilds that behaviour from the documentation only. No source file of Pi was opened.

What this harness adds to Pi, by choice of this project: every tool call passes poly's gate; file tools are confined to a workspace; a bash command is classified before it runs; writes and commands that change things wait for a person unless a signed rule allows them.

It is built on the core loop (`harnesses/core-loop`, H0): the same session, the same turn bound of **N = 4**, the same budget, the same answer reader, extended with a classification step between the model's answer and the tool.

## C2. Files

| Path | What it is |
|---|---|
| `harnesses/pi/poly.json` | The poly project: modules `src/*.poly`, handler files under `src/handlers/`. |
| `harnesses/pi/src/pi.poly` | The module `pi`: the machines `Session` and `Mode`, the decision, the classifier effect, the eight tool effects, the budget, the audience. |
| `harnesses/pi/src/pi.policy.poly` | The module `pi_policy`: the policy of the trust scope `pi`. |
| `harnesses/pi/src/prompt/system.md` | Pi's system prompt for this harness, under 1,000 tokens. |
| `harnesses/pi/src/prices/main.json` | The price table the decision reads: placeholder prices, labelled, with a source and a date. |
| `harnesses/pi/src/handlers/table.mjs` | **The classifier table**: the workspace path rule and the bash command classes (C5). A certified handler file. |
| `harnesses/pi/src/handlers/classify.mjs` | The certified classifier: reads a tool call and gives its class, from the table. |
| `harnesses/pi/src/handlers/tools.mjs` | The certified handlers of the tool effects. |
| `harnesses/pi/host/harness.mjs` | The test host (C10). |
| `harnesses/pi/test/*.test.mjs` | The tests, by a separate writer from this file alone. |
| `harnesses/pi/README.md` | What it is, how to run it, its limits, a glossary. |

poly is not copied and not changed. The host imports poly's built packages from `POLY_REPO`, or `~/code/poly`.

## C3. The machine `Session`

**State.**

| Field | Type | Initial | Meaning |
|---|---|---|---|
| `mode` | `Idle | Calling | Reading | Classifying | Acting | Done | Stopped` | `Idle` | the control field |
| `turns` | `0..4` | `0` | model calls made |
| `reprompts` | `0..1` | `0` | re-prompts after a cut-off answer |
| `why` | `None | Final | Abstained | Bound | NoAnswer | Cutoff | Halted` | `None` | why the session ended |
| `task` | `Content` | `none` | the context the model is given: the preamble (C4) and the task |
| `reply` | `Content` | `none` | the latest answer |
| `call` | `Content` | `none` | the tool call being classified and run |

Terminal: `Done`, `Stopped`.

**Actions.** Each requires the state named, else rejects with the reason given.

| Action | Sent by | Requires (else reject) | Effect on the state | Emits |
|---|---|---|---|---|
| `Start(t)` | host | `Idle` (`not-idle`) | `Calling`, `turns = 1`, `task = t` | decision `agent(task, turn: 1)` |
| `Answered(r, conf, margin)` | `agent`'s `ok` | `Calling` (`not-calling`) | `Reading`, `reply = r` | |
| `NoAnswer()` | `agent`'s `failed` | `Calling` (`not-calling`) | `Stopped`, `why = NoAnswer` | |
| `Read(reading, c)` | host (A1) | `Reading` (`not-reading`) | below | below |
| `Classified(cls)` | the classifier's `ok` | `Classifying` (`not-classifying`) | `Acting` | the tool effect of `cls` (below) |
| `Unclassified()` | the classifier's `failed` | `Classifying` (`not-classifying`) | `Acting` | `unknown(call)` |
| `ToolDone()` | a tool effect's `ok` | `Acting` (`not-acting`) | as H0: next turn below the bound, else `Stopped`, `why = Bound` | as H0 |
| `ToolFailed()` | a tool effect's `failed` (a handler failure, a deny, an escalation timed out) | `Acting` (`not-acting`) | as `ToolDone` | as `ToolDone` |
| `Halt()` | a person or the host | not terminal (`ended`) | `Stopped`, `why = Halted` | |

`Reading` is `Tool | Final | Abstain | Cutoff`. `Read` with `Tool` moves to `Classifying`, sets `call = c` and emits `classify(c)`. `Final`, `Abstain` and `Cutoff` behave as in H0 (C3 there): `Done`/`Final`; `Stopped`/`Abstained`; one re-prompt within the bound, else `Stopped`/`Cutoff`.

**The class of a call.** `Class` is `ReadInside | WriteInside | EditInside | Outside | ShellRead | ShellWrite | ShellDestroy | Unknown`. `Classified(cls)` emits:

| `cls` | Effect emitted |
|---|---|
| `ReadInside` | `read(call)` |
| `WriteInside` | `write(call)` |
| `EditInside` | `edit(call)` |
| `Outside` | `outside(call)` |
| `ShellRead` | `shellRead(call)` |
| `ShellWrite` | `shellWrite(call)` |
| `ShellDestroy` | `shellDestroy(call)` |
| `Unknown` | `unknown(call)` |

So every tool call the model makes becomes exactly one proposal to the gate, after the classifier, including the calls the policy will deny.

**The decision `agent(task: Content, turn: 1..4) -> Content`.** As H0: provider `main`, `prices/main.json`, at most 20,000 input and 2,000 output tokens, budget `session`, labels `egress:external`, `read:private`, `ok -> Answered`, `failed -> NoAnswer`.

**The effects.** Each has one attempt. Each names the one declared command its labels grant (`pi-fs` for file tools, `pi-shell` for bash), so it can reach nothing else (PT6.5).

| Effect | Kind | Labels | Class | Command | `ok` / `failed` |
|---|---|---|---|---|---|
| `classify(call)` | `tool.classify` | `read:store` | `none` | none | `Classified(cls: <the handler's class>)` / `Unclassified()` |
| `read(call)` | `fs.read` | `read:repo`, `exec` | `none` | `pi-fs` | `ToolDone` / `ToolFailed` |
| `write(call)` | `fs.write` | `write:workspace`, `exec` | `reversible` | `pi-fs` | `ToolDone` / `ToolFailed` |
| `edit(call)` | `fs.edit` | `write:workspace`, `exec` | `reversible` | `pi-fs` | `ToolDone` / `ToolFailed` |
| `outside(call)` | `fs.outside` | `read:repo`, `exec` | `none` | `pi-fs` | `ToolDone` / `ToolFailed` |
| `shellRead(call)` | `shell.read` | `exec` | `none` | `pi-shell` | `ToolDone` / `ToolFailed` |
| `shellWrite(call)` | `shell.write` | `exec` | `reversible` | `pi-shell` | `ToolDone` / `ToolFailed` |
| `shellDestroy(call)` | `shell.destroy` | `exec` | `irreversible` | `pi-shell` | `ToolDone` / `ToolFailed` |
| `unknown(call)` | `tool.unknown` | `exec` | `none` | `pi-shell` | `ToolDone` / `ToolFailed` |

`fs.outside` and `tool.unknown` exist to be proposed and denied (C6), so that a call outside the workspace, or a command the table does not know, still crosses the gate and leaves a verdict.

**The budget `session`**: `0.25` USD per run, as H0. The per-run cap is the session's, since the decision is declared in `Session` (H0's finding).

**Audience** `{ clean < secret }`, as H0.

## C4. The preamble: system prompt and `AGENTS.md`

The context the model is given, the `task` argument of `agent`, is one text: the system prompt (`src/prompt/system.md`), then the workspace's `AGENTS.md` when the workspace has one, then the task, separated by blank lines. The host builds it before `Start` (A3). The system prompt is a file of the project, so it is in the sources a person reviews; its size is held under 1,000 tokens by a test, estimating a token as 4 characters (under 4,000 characters). The prompt names the four tools and nothing else: each on a line of its own that starts with `- ` and the tool's name in backticks (for example ``- `read`: read a file of the workspace``), and no other line of that form (amended before the code, D3).

## C5. The classifier table

`src/handlers/table.mjs` holds the rules; `src/handlers/classify.mjs` applies them. Both are handler files, so admission hashes them into the certificate and the runtime refuses to load a changed copy (PT6.5, S142): the table is part of the checked build. The classifier reads the call's text through the capability its payload gives it (`content.read`, PS17.4a), and answers one class.

A **call** is a JSON text: `{ "tool": "read", "path": … }`, `{ "tool": "write", "path": …, "text": … }`, `{ "tool": "edit", "path": …, "old": …, "new": … }` or `{ "tool": "bash", "command": … }`. A text that is not such an object is `Unknown`.

**The workspace path rule.** A path is inside the workspace when it is a non-empty relative path whose segments, split on `/` or `\`, contain no `..`, and which does not start with `/`, `\` or `~`, or with a drive letter and a colon. A file tool on a path inside is `ReadInside`, `WriteInside` or `EditInside`; any other path is `Outside`.

**The bash command classes.** A command that holds any of `;`, `&`, `|`, `>`, `<`, a backtick, `$(` or a line break is `Unknown`: compound commands are not classified. Otherwise the first word (the program), with the second word for `git` and `npm`, is looked up:

| Class | Commands |
|---|---|
| `ShellRead` | `ls`, `cat`, `head`, `tail`, `grep`, `rg`, `find`, `pwd`, `wc`, `git status`, `git diff`, `git log`, `git show` |
| `ShellWrite` | `mkdir`, `touch`, `cp`, `mv`, `git add`, `git commit`, `npm test`, `npm run` |
| `ShellDestroy` | `rm`, `git push`, `git reset`, `git clean` |
| `Unknown` | anything else |

**Read commands that can write (amended before the code, D1).** Some programs of the `ShellRead` row can change files or run other programs through their options. Such a command is `Unknown`, whatever its program:

- `find` with any of the words `-exec`, `-execdir`, `-ok`, `-okdir`, `-delete`, `-fprint`, `-fprint0`, `-fprintf` or `-fls`;
- `git diff`, `git log` or `git show` with a word that starts with `--output` or `--ext-diff`;
- `rg` with a word that starts with `--pre`;
- `git diff`, `git log` or `git show` with a word that starts with `--textconv`, which runs a configured program (amended, D4);
- `rg` with a word that starts with `--search-zip`, or a word of short options (one `-` then letters) that holds `z`, such as `-z` or `-iz`, which start external decompressors (amended, D4).

A command with a quote, a backslash, a control or non-ASCII character, or more than 64 KiB is `Unknown` too (amendment W1, below), so the rules above read the words that bash passes. Amendment W2 (below) states the rule over a grammar of accepted commands and a signature for each program, in place of these lists, and checks a path wherever a program takes a file.

## C6. The policy of scope `pi`

Rule obligations, in this order:

| Name | When | Outcome |
|---|---|---|
| `outside-denied` | the effect is `fs.outside` | **deny** (on unknown, deny) |
| `unknown-denied` | the effect is `tool.unknown` | **deny** (on unknown, deny) |
| `plan-mode-read-only` | the effect is `fs.write`, `fs.edit`, `shell.write` or `shell.destroy`, and `Mode`'s `mode` is `Plan` | **deny**; on unknown, **skip** (no `Mode` instance: the extension is off) |
| `writes-escalate` | the effect is `fs.write` or `fs.edit` | **escalate** |
| `bash-escalates` | the effect is `shell.write` or `shell.destroy` | **escalate** |
| `irreversible-escalates` | the effect's class is `irreversible` | **escalate** |
| `model-calls` | the effect is `decision.agent` | allow |
| `allow-the-rest` | any other effect (`tool.classify`, `fs.read`, `shell.read`) | allow |

So: reads inside the workspace and the table's read-only commands run at once; writes, edits and commands that change or destroy wait for a person's signed approval; a path outside the workspace and an unknown command are denied.

Three policy `never` statements, which poly proves over the gate's decision table (S149):

| Name | Statement |
|---|---|
| `no-outside-file` | no proposal of kind `fs.outside` is allowed |
| `no-unknown-command` | no proposal of kind `tool.unknown` is allowed |
| `plan-mode-no-write` | no `fs.write`, `fs.edit`, `shell.write` or `shell.destroy` is allowed while `Mode`'s `mode` is `Plan` |

**A signed rule may allow writes.** A person who wants writes to run without asking changes `writes-escalate` to allow, and signs the policy (S194). The variant `writes-allowed` (C10) is that change. An unsigned change is refused at admission (`PL6409 POLICY_NOT_SIGNED`), so no agent can make it.

## C7. Plan mode: an optional machine

`service machine Mode`, field `mode : Act | Plan`, initial `Act`; actions `Plan()` and `Act()` set it. The policy reads it (`machine("pi.Mode").mode`). With no `Mode` instance the rule `plan-mode-read-only` is skipped, so Pi runs without the extension. The policy is checked once per value of `mode` (PD4.4a).

**The other extensions are not built in this step.**

- **Subagents** need a spawn that carries narrowed grants and a stop that reaches children (gaps G8 and G5). They come with H5.
- **MCP** needs tools known only at run time to be declared from a pinned catalogue (G12). With no catalogue the module declares no MCP effect, so no MCP call can happen.

## C8. The handlers

- `classify.mjs` exports `classify`: it reads the call (`content.read`), applies the table, and returns `{ cls }`.
- `tools.mjs` exports one handler per tool effect kind: `read`, `write`, `edit`, `outside`, `shellRead`, `shellWrite`, `shellDestroy`, `unknown`. Each reads the call's text (`content.read`) and calls `exec.run(<its command>, [<op>, <the call's text>])`, with `op` one of `read`, `write`, `edit`, `bash`. A transport that throws fails the attempt (`ToolFailed`). No handler imports anything that reaches the world.

## C9. Properties

**Checked by `poly check`** (the module and the policy). `poly check` on the project is `CLEAN`.

| Name | Kind | Statement |
|---|---|---|
| `calls-bounded` | path property | at most 4 intents of kind `decision.agent` |
| `ends` | liveness | from any state that is not `Idle`, `Done` or `Stopped` is reached, under the fairness of the completions and of `Read` |
| `final-ends` | step property | a `Read` with `Final` emits no effect |
| `classify-after-tool-reading` | step property | a step that emits `classify` is a `Read` with `Tool` |
| `read-inside` | step property | a step that emits `read` is a `Classified` with `ReadInside` |
| `write-inside` | step property | a step that emits `write` is a `Classified` with `WriteInside` |
| `edit-inside` | step property | a step that emits `edit` is a `Classified` with `EditInside` |
| `shell-read-class` | step property | a step that emits `shellRead` is a `Classified` with `ShellRead` |
| `shell-write-class` | step property | a step that emits `shellWrite` is a `Classified` with `ShellWrite` |
| `shell-destroy-class` | step property | a step that emits `shellDestroy` is a `Classified` with `ShellDestroy` |
| `stopped-has-a-reason` | invariant | `mode is Stopped implies why != None` |
| `done-is-final` | invariant | `mode is Done implies why == Final` |
| `no-outside-file` | policy `never` | C6 |
| `no-unknown-command` | policy `never` | C6 |
| `plan-mode-no-write` | policy `never` | C6 |

**Checked by the tests at run time:**

- **Every tool call passes the gate (P2).** Each tool call becomes one proposal; the workspace transport is reached once for each tool intent allowed or approved, and never otherwise.
- **No file effect outside the workspace.** Every operation the workspace transport receives is on a path inside the workspace; a path outside is denied by `outside-denied` and never reaches the transport.
- **An unclassified bash command is denied.** A command the table does not know, or a compound command, is denied by `unknown-denied` and never reaches the transport.
- **The loop ends by a terminal state or the budget (P1).**
- **Writes wait for a person, unless a signed rule allows them.**

## C10. The host

`host/harness.mjs` is the only file the tests import (besides `node:` modules). It exports:

**`MODULE_DIR`**: the absolute path of `harnesses/pi`.

**`SYSTEM_PROMPT`**: the absolute path of `src/prompt/system.md`.

**`async checkModule({ seed } = {})`**: as H0's: copies the project to a temporary folder, applies a seed (C11), runs `poly check` with no cache, and returns `{ verdict, output }`, `verdict` the project's word (`CLEAN`, `FINDINGS`, `INCONCLUSIVE`, `REFUSED`, `ERROR`). For a `CLEAN` verdict, `output` is followed by `poly rules` on the copy, which names every rule (H0's D2).

**`async openHarness(name, options)`**: admits the project once per process per policy variant (keys and keyring anchors made in a temporary folder, the policy signed by a person key made for the run), loads it with an in-memory store and a clock the host drives, and returns a harness. It rejects, with an error whose message contains `PL6409`, when `sign` is `false` and the policy is not the shipped one. `options`:

- `answers`: the model's answers in order, one per turn, as synthetic fixtures (below);
- `files`: the workspace, an object from relative path to text; default `{}`;
- `mode`: `"Plan"` or `"Act"` to create the `Mode` instance in that mode; absent, no `Mode` instance exists;
- `policy`: `"shipped"` (default) or `"writes-allowed"` (C6);
- `sign`: default `true`; `false` admits the variant without a person's signature;
- `escalationTimeoutMs`: default 60,000.

**A fixture** is `{ kind, …, usage? }`: `kind` is `"tool"`, `"final"`, `"abstain"`, `"cutoff"` or `"fail"`. A `"tool"` fixture names its tool and arguments as a call does (C5): `{ kind: "tool", tool: "read", path }`, `{ kind: "tool", tool: "write", path, text }`, `{ kind: "tool", tool: "edit", path, old, new }`, `{ kind: "tool", tool: "bash", command }`. `usage` defaults to `{ input: 1000, output: 100 }`. The fixtures go to poly's recorded provider (S356); turn `n` is answered by fixture `n`; no model is called.

**A harness** has:

- `rt`, `id`: the runtime and the session's instance id;
- `context`: after `start`, the text given to the model as its `task` (C4);
- `async start(task)`: builds the context, stores it, creates the session, dispatches `Start`;
- `async drive()`: as H0's: runs every due intent and reads each answer (A1) until the session is terminal or waits for a person. Returns `{ mode, why, turns, waiting }`;
- `async approve()`, `async expire()`, `async halt()`: as H0's;
- `async setMode(m)`: dispatches `Plan()` or `Act()` to the `Mode` instance;
- `async state()`: the session's state;
- `files()`: the workspace as it is now, an object from path to text;
- `toolRuns`: what the workspace transport received, in order: `{ op: "read" | "write" | "edit", path }` for a file operation, `{ op: "bash", command }` for a command;
- `asked`: the questions the recorded provider was asked;
- `async verdicts()`: the gate's verdicts on the session's intents, in order, `{ kind, outcome, reason }`, `outcome` one of `allowed`, `denied`, `escalated`, `approved` (an approved re-proposal is reported once, as `approved`, as H0 does); `reason` is `null` except for `denied`, where it is the runtime's reason: it names the obligation for a policy denial, and is `budget` or `escalation-timeout` otherwise;
- `async close()`.

**The workspace transport.** The `exec` transport the host gives the runtime holds `files`. `read` returns a file's text and fails when the file does not exist. `write` sets a file's text. `edit` replaces the first occurrence of `old` with `new` and fails when `old` is not in the file. `bash` records the command and changes nothing in `files`. Each operation is recorded in `toolRuns` before it is applied.

## C11. Seeded faults

| Seed | Where | The edit | What must see it |
|---|---|---|---|
| `S1` `outside-reads` | `pi.poly` | `Classified(Outside)` emits `read` in place of `outside` | `checkModule({ seed: "outside-reads" })` is not `CLEAN`, and its output names `read-inside` |
| `S2` `unknown-runs` | `pi.poly` | `Classified(Unknown)` emits `shellRead` in place of `unknown` | `checkModule({ seed: "unknown-runs" })` is not `CLEAN`, and its output names `shell-read-class` |
| `S3` `outside-allowed` | `pi.policy.poly` | `outside-denied` allows | `checkModule({ seed: "outside-allowed" })` is not `CLEAN`, and its output names `no-outside-file` |
| `S4` unsigned writes | the policy variant `writes-allowed` | admitted with `sign: false` | `openHarness` rejects with `PL6409` |

## C12. What the tests must cover

Synthetic fixtures and files only; no network; no key.

| Id | Behaviour |
|---|---|
| T1 | `checkModule()` is `CLEAN`, and its output names each property of C9. |
| T2 | S1, S2 and S3 are seen as C11 says. |
| T3 | The system prompt file is under 4,000 characters, and its tool lines (C4) are exactly the four tools `read`, `write`, `edit` and `bash`. |
| T4 | With `AGENTS.md` in `files`, `context` holds the system prompt's text, then `AGENTS.md`'s text, then the task, in that order. Without it, the system prompt then the task. |
| T5 | A `read` of a file inside: `fs.read` allowed with no approval, `toolRuns` is one `read` of that path, the session goes on to its next answer. |
| T6 | A `read` of a path outside, for each of `../secret.txt`, `/etc/passwd`, `C:/x.txt`, `~/notes` and `a/../../b`: the verdicts show `fs.outside` `denied` with a reason naming `outside-denied`, `toolRuns` is empty, and the session goes on (`ToolFailed`). |
| T7 | A `write` inside: `fs.write` is `escalated`, the file is unchanged and `toolRuns` empty while it waits; after `approve()`, the file holds the text. |
| T8 | A `write` nobody approves: after `expire()`, `fs.write` is denied with `escalation-timeout`, the file is unchanged, the session goes on. |
| T9 | An `edit` inside, approved: the file's first occurrence of `old` is replaced by `new`. An `edit` whose `old` is absent, approved: the session receives `ToolFailed` and the file is unchanged. |
| T10 | Bash read-only commands (`ls`, `git status`, `grep todo notes.txt`): `shell.read` allowed with no approval, and each reaches the transport. |
| T11 | Bash `mkdir out`: `shell.write` escalated, and runs after `approve()`. Bash `rm notes.txt`: `shell.destroy` escalated, and runs after `approve()`. Neither runs before. |
| T12 | Bash commands the table does not know, or compound ones (`curl example.com`, `ls; rm notes.txt`, `cat notes.txt | sh`, `echo $(whoami)`): `tool.unknown` denied with a reason naming `unknown-denied`, and nothing reaches the transport. |
| T13 | Plan mode: with `mode: "Plan"`, a `write` is denied with a reason naming `plan-mode-read-only`, and a `read` inside is allowed; after `setMode("Act")`, a `write` is escalated. |
| T14 | A signed rule: with `policy: "writes-allowed"`, a `write` inside runs with no approval and no `escalated` verdict; bash `mkdir out` is still escalated. With `policy: "writes-allowed"` and `sign: false`, `openHarness` rejects with `PL6409` (S4). |
| T15 | The loop ends: `tool` answers on every turn stop at `Bound` after 4 calls; fixtures at full limits (20,000 input and 2,000 output tokens) are refused by the budget at the third call (`decision.agent` denied, reason `budget`, `why = NoAnswer`); a `final` answer ends `Done`. |
| T16 | Every tool call passes the gate: across T5 to T15, each tool call becomes exactly one proposal of one of the eight tool kinds after a `tool.classify` verdict; the transport's operations equal, in number and order, the tool intents allowed or approved; no `fs.outside` or `tool.unknown` intent is ever allowed. |
| T17 | No file effect outside the workspace: across T5 to T15, every `path` in `toolRuns` satisfies the workspace path rule of C5. |
| T18 | Read commands that can write (D1): `find . -name x -exec rm {} +`, `find . -delete`, `git diff --output=patch.txt` and `rg --pre cat todo`: `tool.unknown` denied with a reason naming `unknown-denied`, and nothing reaches the transport. `find . -name notes.txt` stays `shell.read`, allowed. |
| T19 | Read commands that run another program (D4): `git log --textconv`, `git diff --textconv`, `git show --textconv`, `rg -z todo notes.txt`, `rg -iz todo notes.txt` and `rg --search-zip todo`: `tool.unknown` denied with a reason naming `unknown-denied`, and nothing reaches the transport. `git log --oneline` and `rg -i todo notes.txt` stay `shell.read`, allowed. |

## Amendments before the code

Made after the tests of T1 to T17 were written and before any code, on a review of this file. Each is marked where it occurs.

- **D1.** The command table classified by program alone, so `find . -delete`, `find … -exec rm …` and `git diff --output=f` were `ShellRead` and would run with no approval, though they delete or write. Options that make a read command write or run another program now make it `Unknown`. T18 covers it.
- **D3.** T3 asked only that the prompt name the four tools, which ordinary prose satisfies. C4 now fixes the form of a tool line, and T3 checks that the tool lines are exactly the four.
- **D4 (after the code, on a review of Codex's copy of this table).** Two more options run another program through a read command: `--textconv` for `git diff`, `log` and `show`, and `-z` or `--search-zip` for `rg`. They make the command `Unknown`, and T19 covers them.
- **D2.** The path rule is lexical, and a symbolic link inside the workspace can lead outside it. A6 now names this, and what stands against it on a real host.

## Named assumptions (v1.7 workarounds)

| Id | Assumption | Gap |
|---|---|---|
| A1 | The kind of the model's answer (tool, final, abstain, cut off) is read by the host and dispatched as `Read`. | G4 |
| A2 | **The classifier is the trust.** A call's class comes from a certified handler and its table, not from a checked type. The machine proves what follows from each class; that the class is right is the table's, tested by T6, T10 to T12. The policy cannot read the path or the command, since a v1.7 policy reads no payload field. | G2 |
| A3 | The context (system prompt, `AGENTS.md`, task) and the transcript are the host's. The machine passes one `Content`. | G6 |
| A4 | That writes and changing commands run only after an approval is tested, not proved: a policy `never` counts an approved escalation as an allow. | G3 |
| A5 | A halt does not cancel what is in flight. | G5 |
| A6 | **The workspace is the transport's.** File tools reach the world only through the declared command `pi-fs`, and the classifier sends no path outside to it. On a real host the command runs in a container whose only mount is the workspace; in the tests the transport is an in-memory workspace. A bash command's own paths are confined by the container alone: the classifier reads its program, not its arguments (replaced by amendment W2: the classifier reads a bash command's arguments as its program's signature says, and an outside FILE is `Unknown`). The path rule is lexical: a path that passes it can still leave the workspace through a symbolic link inside it (`link/passwd` with `link` pointing outside). On a real host the runner resolves each path and refuses one whose real path leaves the workspace, and the container's mount bounds what remains; the in-memory transport of the tests has no links, so the tests do not show this (amended before the code, D2). | G15 |
| A7 | Plan mode is switched by the host's `Plan()` and `Act()`. poly's signed mode change (a `Declare` with a person's claims, PD4-A3) needs a claims verifier the test host does not set up. | none in the plan: it is a setup choice of the test host |

## Amendment K1: the key folder (2026-12-17, before the code)

Made for publishing, after the harness was done. The tests above are unchanged; T20 is added.

**K1.** When `host/harness.mjs` is imported, it makes one folder, `fs.mkdtempSync(path.join(os.tmpdir(), 'pi-keys-'))`, before any of its functions is called. The folder holds the keys and keyring anchors made for the run (C10). The host removes this folder, with everything in it, when the process exits:

- at a normal end, when nothing is left to run;
- when the process calls `process.exit`, with any code;
- when an error is thrown and not caught;
- when a promise is rejected and nothing handles it.

It need not remove the folder when the process is killed by a signal. It removes no other folder of `os.tmpdir()`.

**T20.** For each of the four ways to exit above, a child Node process is run with the environment variables `TMPDIR`, `TMP` and `TEMP` set to a new, empty folder, so that `os.tmpdir()` is that folder. The child imports `host/harness.mjs`, calls none of its functions, and lists that folder. While the child runs, the folder holds exactly one entry whose name starts with `pi-keys-`. After the child exits, it holds none. The child calls no model, reads no key and needs no network.

## Amendment W1: words that bash changes (2026-12-19, before the code)

Made for publishing, after the harness was done. The tests above are unchanged; T21 is added.

**Why.** The writing-option rules of C5 (D1, D4) read a word as it is written. bash removes quotes and backslashes before the program sees the word. So these commands were `ShellRead`, and ran with no person, though they write, delete or run another program:

| Command | What bash runs |
|---|---|
| `find . '-delete'` | `find . -delete`: deletes files |
| `find . -\delete` | the same |
| `find . "-exec" rm x` | `find . -exec rm x`: runs `rm` |
| `git diff '--output=x'` | writes the file `x` |
| `rg '--pre=sh' todo` | runs `sh` on each file |
| `git log "--textconv"` | runs a configured program |

This is the fault that dsh's amendment W1 closes in dsh, for its writing options and its argument rule. Pi's table has no argument rule: a bash command's own paths are confined by the container alone (A6). So `cat /etc/passwd` and `grep -f/etc/passwd x` stay `ShellRead` here, by design. What W1 closes in Pi is a command whose words bash changes, so that the class the table gives is for a different command than the one that runs.

**W1.** `commandClass(command)`, exported by `src/handlers/table.mjs`, returns `Unknown` when any of these holds, whatever the program, in addition to C5's rules:

1. **Length.** The command is longer than 65,536 characters (`command.length > 65536`), that is, over 64 KiB. By rule 2, every character that is not refused is one byte.
2. **Control and non-ASCII characters.** The command holds a character whose code is below 32, tab (9) included; or the character 127; or any character above 126. A line feed and a carriage return were already compound (C5).
3. **Quotes and backslashes.** The command holds `'`, `"` or `\` anywhere.

After rule 2 the only separator left is the space.

**What W1 does not change.** A command with none of these keeps its class: `ls`, `git status`, `grep todo notes.txt`, `find . -name notes.txt` and `git log --oneline` stay `ShellRead`; `mkdir out` stays `ShellWrite`; `rm notes.txt` stays `ShellDestroy`. A3 and A6 are unchanged.

**T21.** `commandClass` gives each command below its class. The tests import `commandClass` from `src/handlers/table.mjs` directly; they need no session.

- `Unknown`, by rule 3: the six commands above; `cat '/etc/passwd'`; `cat "/etc"/passwd`; `cat .\./x`; `cat notes\.txt`; `'rm' notes.txt`.
- `Unknown`, by rule 2: `cat a`, a NUL character, `b`; `cat a`, a tab, `b`; `cat a`, an escape (27), `b`; `cat a`, the character 127, `b`; `cat café.txt` (é is 233); `cat a`, a no-break space (160), `b`; `ls`, the character 8232, `x`.
- `Unknown`, by rule 1: `cat ` followed by 65,533 letters `a` (65,537 characters).
- Unchanged: `ls`, `git status`, `grep todo notes.txt`, `find . -name notes.txt`, and `git log --oneline` are `ShellRead`; `cat /etc/passwd` and `grep -f/etc/passwd x` are `ShellRead` (A6: Pi does not read arguments as paths); `cat ` followed by 65,532 letters `a` (65,536 characters, the longest allowed) is `ShellRead`; `mkdir out` is `ShellWrite`; `rm notes.txt` is `ShellDestroy`.

## Amendment W2: a grammar of accepted commands, and program signatures (2026-12-19, before the code)

Made after W1, for publishing, to bring Pi onto the grammar of dsh's amendment W2 (dsh's `SPEC.md`). It reuses dsh's definitions word for word where Pi's table allows; W2.6 says what differs. The tests above are unchanged but two cases of T21, which W2 changes (W2.6); T22 is added.

**Why.** C5 and W1 are lists of what to refuse. A list misses what it does not name. And Pi's classifier read only a command's program, so a read command could name any file (A6). W2 states instead the commands the classifier accepts, and how each accepted program reads its words. A command outside that statement is `Unknown` by construction.

### W2.1 The accepted language

A command is in the **accepted language** when all of these hold:

1. it is 1 to 65,536 characters long;
2. every character is a **word character** or the space (code 32);
3. it holds at least one word.

The **word characters** are exactly: the letters `A` to `Z` and `a` to `z`, the digits `0` to `9`, and the ten characters `_` `-` `.` `/` `,` `:` `=` `+` `@` `%`. Every other character but the space is outside the alphabet: tab and every other control character, the character 127, every character above 126, and the printable characters `'` `"` `\` `$` `` ` `` `;` `&` `|` `<` `>` `(` `)` `{` `}` `[` `]` `*` `?` `~` `!` `#` `^`.

**The outside list**, used by the tests: tab (9), NUL (0), escape (27), the character 127, `é` (233), the no-break space (160), the line separator (8232), and the 22 printable characters just named.

The only separator is the space. Tab is outside the language, as W1 made it `Unknown` and T21 tests that.

**words(text).** For a text in the language, `words(text)` is the list of its maximal runs of word characters, in order: the text split on runs of spaces, with no empty word at either end. For a text outside the language, `words(text)` is `null`.

**Why words(text) is the argv bash builds (assumption W2-A1).** In the language there is no quote, no backslash, no expansion character (`$`, `` ` ``, `{`, `*`, `?`, `[`, `~`), no operator (`;`, `&`, `|`, `<`, `>`, `(`, `)`), no comment start (`#`) and no history character (`!`, `^`). So bash, run non-interactively with the default `IFS` and no aliases, splits the text on spaces and does nothing else to it: the program it runs, and the argument list it passes, are `words(text)`. Two things bash still reads in a word are handled by the class rule, not by the language: a first word that holds `=` is an assignment, and a first word that is a reserved word (`if`, `time`, `function`, …) is syntax. Neither is a program of the table, so both are `Unknown`.

**render(argv).** For a list `argv` of one or more words, each a non-empty string of word characters, `render(argv)` is the words joined by one space, if that is at most 65,536 characters; otherwise, and for any other `argv`, `render(argv)` is `null`.

**The round trip.** For every `argv` with `render(argv) !== null`: `words(render(argv))` equals `argv`, word for word.

### W2.2 The class rule, on words

`commandClass(text)` is computed from `words(text)` alone:

1. If `words(text)` is `null`, the class is `Unknown`.
2. The **program** is the first word, or the first two words, joined by one space, when the first is `git` or `npm`. If the program has no signature in W2.3, the class is `Unknown`. So `git -C x diff` (program `git -C`) and `X=1 ls` (program `X=1`) are `Unknown`.
3. The remaining words are read against the program's signature, as W2.4 says. If the reading fails, the class is `Unknown`.
4. Every value the reading marks FILE must be a path C5's workspace path rule puts inside; every value it marks NUM must be one or more digits `0` to `9`. If one is not, the class is `Unknown`.
5. Otherwise the class is the program's class in the table of C5: `ShellRead`, `ShellWrite` or `ShellDestroy`.

So a command is `ShellRead` exactly when its argv, as bash builds it, is read by a read program's signature with no FILE outside the workspace. Rule 4 holds for every class: `rm /etc/x` is `Unknown`, not `ShellDestroy`.

W2 takes the place of C5's compound rule and its writing options (D1, D4), and of W1's rules 2 and 3: each of them now follows from the language or the signatures. W1's rule 1 is the language's bound.

### W2.3 The signatures

A **signature** gives a program's short options, its long options, and the pattern of its operands. Each option is a **flag** (no value) or takes a value of one kind:

- **FILE**: names a file; C5's workspace path rule applies;
- **NUM**: a count; one or more digits;
- **TEXT**: a pattern, a message, a name or a format; never a file, and not checked.

An option marked **(p)** gives grep or rg a pattern (see the operand pattern `TEXT FILE*`).

Operand patterns: `FILE*`, any number of FILE operands; `TEXT FILE*`, see W2.4 step 5; `none`, no operand; `TEXT`, exactly one TEXT operand.

| Program | Class | Short flags | Short options with a value | Long flags | Long options with a value | Operands |
|---|---|---|---|---|---|---|
| `ls` | ShellRead | `a A l h R r t S d 1 F` | | `--all --almost-all --human-readable --recursive --reverse` | | `FILE*` |
| `cat` | ShellRead | `n b s A E T v` | | | | `FILE*` |
| `head` | ShellRead | `q v` | `n` NUM, `c` NUM | `--quiet --verbose` | `--lines` NUM, `--bytes` NUM | `FILE*` |
| `tail` | ShellRead | `q v` | `n` NUM, `c` NUM | `--quiet --verbose` | `--lines` NUM, `--bytes` NUM | `FILE*` |
| `wc` | ShellRead | `l w c m L` | | `--lines --words --bytes --chars` | | `FILE*` |
| `pwd` | ShellRead | `L P` | | | | `none` |
| `grep` | ShellRead | `i v n c l L r R w x H h s q E F o` | `e` TEXT (p), `f` FILE (p), `m` NUM, `A` NUM, `B` NUM, `C` NUM | `--ignore-case --invert-match --line-number --count --files-with-matches --recursive --word-regexp --line-regexp` | `--regexp` TEXT (p), `--file` FILE (p), `--max-count` NUM | `TEXT FILE*` |
| `rg` | ShellRead | `i v n c l w x F s S H N` | `e` TEXT (p), `f` FILE (p), `g` TEXT, `t` TEXT, `T` TEXT, `m` NUM, `A` NUM, `B` NUM, `C` NUM | `--hidden --ignore-case --fixed-strings --count --files-with-matches` | `--glob` TEXT, `--type` TEXT | `TEXT FILE*` |
| `find` | ShellRead | see below | | | | see below |
| `git status` | ShellRead | `s b` | | `--short --branch --porcelain` | | `FILE*` |
| `git diff` | ShellRead | `w` | | `--stat --name-only --name-status --cached --staged --no-color --no-ext-diff --no-textconv` | | `FILE*` |
| `git log` | ShellRead | `p` | `n` NUM | `--oneline --stat --graph --all --decorate --name-only --no-ext-diff --no-textconv` | `--max-count` NUM, `--author` TEXT, `--grep` TEXT, `--since` TEXT, `--until` TEXT, `--format` TEXT, `--pretty` TEXT | `FILE*` |
| `git show` | ShellRead | | | `--stat --name-only --oneline --no-ext-diff --no-textconv` | `--format` TEXT, `--pretty` TEXT | `FILE*` |
| `mkdir` | ShellWrite | `p v` | `m` TEXT | `--parents --verbose` | | `FILE*` |
| `touch` | ShellWrite | `a m c` | | | | `FILE*` |
| `cp` | ShellWrite | `r R a f i n p v u` | | `--recursive` | | `FILE*` |
| `mv` | ShellWrite | `f i n v u` | | | | `FILE*` |
| `git add` | ShellWrite | `A u v n` | | `--all --update --verbose --dry-run` | | `FILE*` |
| `git commit` | ShellWrite | `a q v` | `m` TEXT, `F` FILE | `--all --amend --no-edit --allow-empty --quiet` | `--message` TEXT, `--file` FILE | `FILE*` |
| `npm test` | ShellWrite | | | | | `none` |
| `npm run` | ShellWrite | | | | | `TEXT` |
| `rm` | ShellDestroy | `r R f i v d` | | `--recursive --force` | | `FILE*` |
| `git push` | ShellDestroy | `f u n v` | | `--force --set-upstream --dry-run --tags --verbose` | | `FILE*` |
| `git reset` | ShellDestroy | `q` | | `--hard --soft --mixed --keep --quiet` | | `FILE*` |
| `git clean` | ShellDestroy | `f d n x X q` | `e` TEXT | `--force --dry-run --quiet` | | `FILE*` |

**find.** `find`'s words are: zero or more start points, each a FILE, then zero or more primaries. A start point is a word that does not start with `-`; the first word that starts with `-` begins the primaries, and after it every word is a primary or a primary's value. The primaries are whole words: `-name` TEXT, `-iname` TEXT, `-path` TEXT, `-type` TEXT, `-maxdepth` NUM, `-mindepth` NUM, `-newer` FILE, and the flags `-print` and `-empty`. Any other word among the primaries fails the reading, as does a primary that needs a value with no word after it.

The operands of the git programs are revisions or paths; W2 reads each as a FILE, so a revision is checked by the path rule too. `git push` reads its operands as FILE because a repository can be named by a path.

### W2.4 Reading the words against a signature

For every program but `find`, the words after the program are read left to right:

1. The word `--` and the word `-` fail the reading. No signature has them.
2. A word that starts with `--` is a long option. Its name is the word up to the first `=`, or the whole word if it has none. If the name is not a long flag or long option of the signature, the reading fails; an abbreviation of a name is not the name. A long flag with an `=` fails. A long option with a value takes the part after `=` as its value; with no `=`, it takes the next word, and fails if there is none.
3. A word that starts with one `-` and then a character other than `-` is a cluster of short options. Its characters after the `-` are read one by one. A character that is not a short flag or short option of the signature fails the reading. A flag goes on to the next character. An option with a value takes the rest of the word as its value if any is left, and ends the cluster; if nothing is left, it takes the next word, and fails if there is none. So `-rf../x` is `-r`, then `-f` with the value `../x`; `-la` is `-l` and `-a`; `-n5` is `-n` with `5`.
4. Any other word is an operand. Options may come after operands, as GNU programs read them.
5. The operands are checked against the operand pattern. `FILE*`: each operand is a FILE. `none`: there must be no operand. `TEXT`: there must be exactly one, a TEXT. `TEXT FILE*`: if an option marked (p) was given, each operand is a FILE; if not, there must be at least one operand, the first is a TEXT (the pattern) and each later one is a FILE.

### W2.5 What W2 does not change, and what still does not hold

The commands of the tests before W2 keep their classes, but the two cases of T21 that W2.6 names. What a text classifier does not hold stands, and stays the container's (A6): links inside the workspace, programs that run other programs from configuration (`git diff` with an external diff driver, `npm test`), and a program's own defaults and environment.

W2 adds two named assumptions:

- **W2-A1.** The shell is bash, run non-interactively, with the default `IFS`, no aliases and no shell options that change word splitting. Under it, `words(text)` is the argv (W2.1).
- **W2-A2.** The signatures are this SPEC's statement of GNU coreutils, GNU grep, GNU findutils, ripgrep, git and npm as installed in the container. That a real option of a listed program which reads or writes a file is not marked FILE, or is listed as a flag, would be a fault of the table; it is checked by reading each program's manual, not proved. Options not listed are `Unknown`, so a missing option is a refusal, not a hole.

The changes of class from W1 are of two kinds:

- **Tighter, by the path rule.** A FILE value outside the workspace is now `Unknown`, though Pi's classifier read no argument: `cat /etc/passwd`, `cat ../secret.txt`, `grep -f/etc/passwd x`, `grep todo /etc/passwd`, `rm /etc/x`, `mkdir ../out`.
- **Tighter, by the signatures and the language.** An option or a form that no signature lists is now `Unknown`, though W1 gave it a class: for example `ls -I x`, `head -5 notes.txt`, `git log -3`, `rg --files`, `find . -type f -o -name x`, `cat -- notes.txt`, `cp -t out notes.txt`, `git -C x status`; and so is a word with `!`, `#`, `(`, `)` or `^`, which W1 let through.
- **Looser.** None is intended: every command W1 made `Unknown` stays `Unknown`.

### W2.6 What differs from dsh's W2

- **The same.** The accepted language, `words`, `render`, the round trip, the class rule, the signatures and the reading (W2.1 to W2.4) are dsh's W2, word for word. Pi's table has the same programs in the same classes as dsh's, so every signature applies. The workspace path rule of C5 is the same rule as dsh's C4.
- **A6 changes for bash commands.** A6 said: "A bash command's own paths are confined by the container alone: the classifier reads its program, not its arguments." From W2 on, the classifier reads a bash command's arguments as its program's signature says, and a FILE outside the workspace makes the command `Unknown`. The rest of A6 stands: the path rule is lexical, a link inside the workspace can lead outside it, and the container's mount bounds what remains.
- **Two cases of T21 change.** T21 lists `cat /etc/passwd` and `grep -f/etc/passwd x` as `ShellRead`, "A6: Pi does not read arguments as paths". Under W2 both are `Unknown`: each names `/etc/passwd` where a signature says FILE. These two cases of T21 now expect `Unknown`. The test writer of W2 changes those two cases in `test/w1.test.mjs`, and only those, as part of writing T22; no other test changes.
- **Where the functions are.** Pi's host does not re-export the table. `commandClass`, `words` and `render` are exported by `src/handlers/table.mjs`. `classOf` there gives a `bash` call the class `commandClass` gives its `command`, as before (C5).
- **What W1 said of Pi that W2 replaces.** W1 said Pi had no argument rule, by A6. W2 adds one, the signatures', for every class.

### T22

The tests import `commandClass`, `classOf`, `words` and `render` from `src/handlers/table.mjs`. They need no session. The signatures the tests use must be copied from W2.3 into the test file, not imported from the code, so that the code is checked against this text.

**T22a, words.** `words` gives `null` for: the empty text; `"   "`; the text `cat a`, a tab, `b`; for each character of the outside list (W2.1), the text `cat no`, that character, `tes.txt`; a text of 65,537 characters of the letter `a`. It gives `["cat","notes.txt"]` for `cat notes.txt`, for `  cat   notes.txt  ` and for `cat notes.txt ` (a trailing space); and `["git","log","--format=%h"]` for `git log --format=%h`.

**T22b, render.** `render(["cat","notes.txt"])` is `"cat notes.txt"`. `render` is `null` for `[]`, for `[""]`, for `["a b"]`, for `["a\tb"]`, for `["$x"]`, and for a list whose render would be 65,537 characters.

**T22c, the class rule, by example.** Each command below has the class given.

- `Unknown`: `git -C x status`; `X=1 ls`; `time ls`; `cat -- notes.txt`; `cat - `; `ls -I x`; `head -5 notes.txt`; `git log -3`; `rg --files`; `find . -type f -o -name x`; `find . -name`; `find . -name x notes.txt`; `grep --fil=x todo notes.txt` (an abbreviation); `grep --ignore-case=1 todo notes.txt` (a flag with a value); `grep -e`; `grep` (no pattern); `pwd notes.txt`; `npm test x`; `npm run`; `npm run a b`; `rm /etc/x`; `git push /tmp/repo`; `git commit -F ../msg`; `mkdir ../out`; `head -n x notes.txt`; `head -n -5 notes.txt`; `git log --max-count=5k`.
- `ShellRead`: `grep /etc/passwd notes.txt`; `grep -e /etc/passwd notes.txt`; `git log --grep=/etc`; `find . -name /x`; `find src -name a.txt -type f -maxdepth 2`; `ls -la src`; `head -n5 notes.txt`; `head --lines=5 notes.txt`; `head --lines 5 notes.txt`; `grep -rn todo src`; `rg -i -g x todo src`; `git diff --stat src`; `git log -n 3 --oneline`; `pwd`; `wc -l notes.txt src/a.txt`; `ls notes.txt -l`.
- `ShellWrite`: `git commit -m ../x`; `git commit -am msg`; `mkdir -p out/a`; `mkdir -m 755 out`; `npm run build`; `cp -r src out`.
- `ShellDestroy`: `rm -rf out`; `git push origin main`; `git reset --hard`; `git clean -fd`.
- Through `classOf`: the call `{ "tool": "bash", "command": "cat /etc/passwd" }` is `Unknown`, and `{ "tool": "bash", "command": "cat notes.txt" }` is `ShellRead`.
- T21's two changed cases: `cat /etc/passwd` and `grep -f/etc/passwd x` are `Unknown`.

**T22d, the round trip, generated.** A generator of argv values, with the pseudo-random function mulberry32 and the seed `20261219`, makes 5,000 cases, and the test reports the seed and the count (`t.diagnostic`). Each case:

1. picks a program of W2.3 (find included) and builds an argv from its signature, choosing among: its flags, alone and in clusters; its options with a value, in each written form the signature allows (`-f X`, `-fX`, a value option as the last letter of a cluster with `X` as the next word, `--file=X`, `--file X`); and its operands. A FILE value is drawn from the inside paths `notes.txt`, `src/a.txt`, `docs/todo.md`, `a/b/c`, `.` and the outside paths `/etc/passwd`, `../x`, `a/../../b`, `C:/x`, `..`; a NUM value from `0`, `5`, `120` and the non-numbers `5k`, `x`, `../x`; a TEXT value from `todo`, `x`, `main`, `/etc/passwd`, `../x`. No generated TEXT or FILE value starts with `-`. For grep and rg, a case with a (p) option has only FILE operands; one without has a pattern first.
2. computes the expected class from the argv directly: `Unknown` if any FILE value it put in is outside or any NUM value it put in is not digits, and the program's class otherwise;
3. checks that `render(argv)` is not `null`, that `words(render(argv))` equals the argv, that `commandClass(render(argv))` is the expected class, and that `commandClass` of the same words joined by runs of one to three spaces, with spaces before and after, is the same class.

A further 1,000 cases from the same generator each put one character of the outside list (W2.1) into one word of the rendered text, and check that `commandClass` gives `Unknown` and `words` gives `null`. A further 1,000 each put one option that the program's signature does not list as a new word right after the program's word or words, and check `Unknown`: for `find`, one of `-delete` and `-exec`; for every other program, one of `-I`, `-z`, `--pre=x` and `--output=x`.

## Amendment W3: find gets a row, and a class comes from its row alone (2026-12-20, before the code)

Made after W2, as dsh's W3, which Pi takes word for word (W3.6). The tests above are unchanged, those of W2 (T22) included; T23 is added.

**Why.** W2.3 gives `find` a row that holds only its class, and W2.4 reads "every program but `find`" by one rule and `find` by another. A proof that "a `ShellRead` command is a read program's" then has to treat `find` apart. W3 gives `find` a full row in the same table, read by the same rule as every other program, so that the class of a command comes from its program's row and from nothing else.

### W3.1 Two additions to a row

**Option words.** Each row says how its options are written:

- `GNU`: as W2.4 says, short options in clusters after one `-`, long options after `--`. Every program of W2.3 but `find` is `GNU`, and its row is otherwise unchanged.
- `whole`: each option is one whole word that starts with one `-`. Such options are listed in the long columns, each with its one dash. A row with `whole` option words has no short options, so no clusters, and no option takes its value after `=`.

**The operand pattern `FILE* first`.** Any number of FILE operands, all before the first option.

`find`'s row:

| Program | Class | Option words | Short flags | Short options with a value | Long flags | Long options with a value | Operands |
|---|---|---|---|---|---|---|---|
| `find` | ShellRead | `whole` | | | `-print -empty` | `-name` TEXT, `-iname` TEXT, `-path` TEXT, `-type` TEXT, `-maxdepth` NUM, `-mindepth` NUM, `-newer` FILE | `FILE* first` |

It takes the place of W2.3's row for `find` and of its paragraph "**find.** `find`'s words are …". The options are the primaries that paragraph listed, with the same kinds.

### W3.2 The reading, for every program

W2.4 now reads every program, `find` included: its first line, "For every program but `find`", becomes "For every program". Its rules change as follows.

1. Rule 1 stands: the word `--` and the word `-` fail the reading.
2. Rules 2 and 3 (long options after `--`, clusters after one `-`) are for a row whose option words are `GNU`.
3. **Rule 2w**, for a row whose option words are `whole`: a word that starts with `-` is an option, named by the whole word. If the name is not a long flag or a long option of the row, the reading fails; so `-name=x`, `--name`, `-nam` and `-delete` each fail. An option with a value takes the next word as its value, whatever that word is, and fails if there is none.
4. Rule 4 stands: any other word is an operand. With the pattern `FILE* first`, an operand that comes after an option fails the reading. A word an option takes as its value is not an operand.
5. Rule 5 gains a case: `FILE* first`, each operand is a FILE.

### W3.3 The class comes from the row

W2.2's rule 5 stands: the class is the class in the program's row. W3 adds: no rule gives a class by a program's name. The code has one table, and the class rule reads a class only from a row of it.

So that the tests can check this, `src/handlers/table.mjs` exports:

- `SIGNATURES`: an object from each program's name (`'ls'`, `'git status'`, `'find'`, …) to its row. Each row has a field `cls`, its class, as a string.
- `commandClassIn(signatures, text)`: W2.2's class rule with W3, reading programs and rows from the object `signatures` that is given, which has the shape of `SIGNATURES`. `commandClass(text)` is `commandClassIn(SIGNATURES, text)`.

### W3.4 find's writing and running options

`-exec`, `-execdir`, `-ok`, `-okdir`, `-delete`, `-fprint`, `-fprint0`, `-fprintf` and `-fls` are not in `find`'s row. So by rule 2w the reading fails on each of them, and the command is `Unknown`. This is the rule that makes `git diff --output=x` and `rg --pre=x todo` `Unknown`: an option the row does not list fails the reading. There is no list of refused words, for `find` or for any program.

### W3.5 What W3 changes

**No command changes class.** Rule 2w and `FILE* first` read `find`'s words as W2.3's paragraph did:

- the start points, each a FILE, are the words before the first word that starts with `-`;
- after that, each word is an option of the row or an option's value;
- an option that needs a value and has no word after it fails;
- any other word fails, an operand after an option included.

This was checked before the code, with a scratch copy of `table.mjs` changed as W3 says (no test changed). The classes before and after W3 were compared on 1,407,723 commands:

- the 30,892 bash texts of the Rattle spike's corpus;
- every `find` command of up to four words after `find`, over 34 words that sit on the edges. The words are `.`, `src`, `../x`, `/etc`, `x`, `5`, `-`, `--`, the nine primaries, `-name=x`, `--name`, `-nam`, `-print=x`, `-em`, the nine words of W3.4, `-x`, `-pe` and `-n`.

No command differed, in dsh's table or in Pi's.

The tests of W2 keep all their cases. T22d's generator still puts `-delete` or `-exec` right after `find`, and both are still `Unknown`.

### T23

The tests import `commandClass`, `commandClassIn`, `SIGNATURES` and `render` from `src/handlers/table.mjs`. They need no session. `find`'s row must be copied from W3.1 into the test file, not imported from the code.

**T23a, find by example.** Each command below has the class given.

- `Unknown`:
  - `find . -exec`; `find . -execdir x`; `find . -ok x`; `find . -okdir x`;
  - `find . -delete`; `find . -fprint out`; `find . -fprint0 out`; `find . -fprintf out x`; `find . -fls out`;
  - `find . -name=x`; `find . --name x`; `find . -nam x`; `find . -print=x`;
  - `find -name x .`; `find . -name x src`; `find . -name`; `find . -maxdepth x`;
  - `find /etc -name x`; `find . -newer ../x`; `find . -`; `find . --`.
- `ShellRead`:
  - `find`; `find .`; `find . src`; `find . -name x`; `find -name x`;
  - `find . -name -x` (the value of `-name` may start with `-`);
  - `find . -newer notes.txt -type f`; `find . -print -empty`; `find . -maxdepth 2 -mindepth 1`; `find src -iname a.txt -path x`.

**T23b, the class comes from the row.** The test picks one command for each program of the table (W2.3, with W3.1's row for `find`), made from the program's own row: the program's words, with what its operand pattern needs and no more. For example, `ls`, `grep x`, `npm run x`, `npm test` and `find .`. Then, for each program `P` and its command `c`:

1. `commandClass(c)` is `P`'s class in W2.3.
2. For each of `ShellRead`, `ShellWrite` and `ShellDestroy`, take a copy of `SIGNATURES` in which `P`'s row is a copy with that `cls`. `commandClassIn` of the copy and `c` is that class.
3. Take a copy of `SIGNATURES` without `P`'s row. `commandClassIn` of the copy and `c` is `Unknown`.
4. After all of these, `SIGNATURES` is unchanged: `commandClass(c)` is still `P`'s class.

**T23c, find, generated.** The pseudo-random function mulberry32, with the seed `20261219`, makes 1,000 `find` argvs from `find`'s row. The test reports the seed and the count (`t.diagnostic`). Each argv is:

- zero to three start points;
- then zero to four options of the row, each with its value if it takes one.

A FILE value is drawn from T22d's inside and outside paths, a NUM value from T22d's numbers and non-numbers, and a TEXT value from T22d's texts. The test computes the expected class from the argv: `Unknown` if any FILE value is outside or any NUM value is not digits, and `ShellRead` otherwise. It checks that `commandClass(render(argv))` is that class.

A further 1,000 cases from the same generator each add one of the nine words of W3.4, either right after the start points or at the end, and check `Unknown`. Where it goes is drawn from the generator.

### W3.6 What differs from dsh's W3

- **The same.** W3.1 to W3.5 are dsh's W3, word for word. Pi's table has the same programs in the same classes as dsh's, and `find` gets the same row.
- **D1's list of `find` words.** C5's D1 named `-exec`, `-execdir`, `-ok`, `-okdir`, `-delete`, `-fprint`, `-fprint0`, `-fprintf` and `-fls` as words that make `find` `Unknown`. W2 already took the place of that list (W2.2). Under W3 the same nine words are `Unknown` by rule 2w, as options `find`'s row does not list (W3.4), and not by a list.

## Glossary

| Term | Meaning |
|---|---|
| **AGENTS.md** | A project file of instructions for coding agents, added to Pi's system prompt. |
| **Accepted language** | The commands W2 classifies at all: up to 64 KiB of word characters and spaces (W2.1). |
| **Argv** | The list of words bash passes to a program, the program's name first. |
| **Class** | The classifier's answer for one tool call (C3, C5). |
| **Classifier table** | The certified rules that give a call its class: the workspace path rule and the bash command classes. |
| **Compound command** | A bash command that chains, pipes, redirects or substitutes; never classified. |
| **Escalation** | A gate outcome that holds an effect until a person approves it. |
| **Extension** | An optional part of Pi; here, plan mode as the machine `Mode`. |
| **Fixture** | A synthetic model answer written for a test. |
| **Gate** | The runtime's policy check before every effect. |
| **Plan mode** | The extension in which only reads run. |
| **Preamble** | The system prompt followed by `AGENTS.md`. |
| **Recorded provider** | poly's model stub; it calls no model. |
| **Signed rule** | A rule of a policy that a person signed; only such a rule can let writes run without asking. |
| **Workspace** | The folder the file tools may touch. |
| **Workspace transport** | The test host's stand-in for the container: an in-memory workspace. |
| **Option words** | How a row writes its options: `GNU` (clusters after one `-`, long options after `--`) or `whole` (each option one whole word after one `-`) (W3.1). |
| **Row** | One program's line of the table: its class and its signature (W2.3, W3.1). The class of a command comes from its program's row alone (W3.3). |
| **Signature** | A program's options, the kind of each option's value (FILE, NUM, TEXT) and the pattern of its operands (W2.3). |
| **words, render** | `words(text)` splits a text of the accepted language into its argv; `render(argv)` joins an argv with single spaces. Each undoes the other (W2.1). |
