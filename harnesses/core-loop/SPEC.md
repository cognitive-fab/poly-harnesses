# H0. The core loop: specification

*polyness · harness 1 of the plan (`docs/harness-plan.md`, H0) · poly v1.7, no change to poly · rule 7a: this file is committed alone, before any test or code*

Ids in this file: `C1` to `C9` for the requirements, `A1` to `A6` for the named assumptions (the v1.7 workarounds), `S1` to `S3` for the seeded faults, `T1` to `T14` for the behaviours the tests must cover.

## C1. What the loop does

The loop takes a task and repeats: call the model with the task and the transcript so far; read the answer; if the answer asks for a tool, run the tool and return its result to the model; if the answer is final, stop. It stops also when the model abstains, when an answer is cut off twice, when the model call fails or is refused, when a person or the host halts it, and when it reaches its turn bound.

A **turn** is one model call. The turn bound is **N = 4**.

## C2. Files

| Path | What it is |
|---|---|
| `harnesses/core-loop/poly.json` | The poly project: its modules `src/*.poly` and its handler file `src/handlers/tools.mjs`. |
| `harnesses/core-loop/src/core_loop.poly` | The module `core_loop`: the machine `Session`, its decision, its two tool effects, its budget, its audience. |
| `harnesses/core-loop/src/core_loop.policy.poly` | The module `core_loop_policy`: the policy of the trust scope `core_loop`. |
| `harnesses/core-loop/src/prices/main.json` | The price table the decision reads. Placeholder prices, labelled as such, with a source and a date. |
| `harnesses/core-loop/src/handlers/tools.mjs` | The certified handlers of the two tool effects. |
| `harnesses/core-loop/host/harness.mjs` | The test host: check, admission, loading, the answer reader, the loop driver (C8). |
| `harnesses/core-loop/test/*.test.mjs` | The tests (rule 7a: written by a separate writer from this file alone). |
| `harnesses/core-loop/README.md` | What it is, how to run it, its limits, a glossary. |

poly itself is not copied and not changed. The host imports poly's built packages from the poly checkout named by the environment variable `POLY_REPO`, or `~/code/poly` when it is not set.

## C3. The machine `Session`

**State.**

| Field | Type | Initial | Meaning |
|---|---|---|---|
| `mode` | `Idle | Calling | Reading | Acting | Done | Stopped` | `Idle` | the control field |
| `turns` | `0..4` | `0` | model calls made |
| `reprompts` | `0..1` | `0` | re-prompts after a cut-off answer |
| `why` | `None | Final | Abstained | Bound | NoAnswer | Cutoff | Halted` | `None` | why the session ended |
| `task` | `Content` | `none` | the task |
| `reply` | `Content` | `none` | the latest answer of the model |

Terminal states: `Done` and `Stopped`.

**Actions and handlers.** Each handler first requires the state named in the table, and otherwise rejects with the reason given.

| Action | Sent by | Requires (else reject) | Effect on the state | Emits |
|---|---|---|---|---|
| `Start(task: Content)` | the host | `mode is Idle` (`not-idle`) | `mode = Calling`, `turns = 1`, `task = task` | decision `agent(task, turn: 1)` |
| `Answered(reply: Content, conf: Conf, margin: Conf)` | the runtime: `agent`'s `ok` | `mode is Calling` (`not-calling`) | `mode = Reading`, `reply = reply` | nothing |
| `NoAnswer()` | the runtime: `agent`'s `failed` (a provider failure, a policy deny, a budget refusal) | `mode is Calling` (`not-calling`) | `mode = Stopped`, `why = NoAnswer` | nothing |
| `Read(reading: Reading, call: Content)` | the host, after reading `reply` (A1) | `mode is Reading` (`not-reading`) | by `reading`, below | by `reading`, below |
| `ToolDone()` | the runtime: a tool effect's `ok` | `mode is Acting` (`not-acting`) | if `turns < 4`: `mode = Calling`, `turns = turns + 1`; else `mode = Stopped`, `why = Bound` | if `turns < 4`: decision `agent(task, turn: turns + 1)` |
| `ToolFailed()` | the runtime: a tool effect's `failed` (a handler failure, a policy deny, an escalation that timed out) | `mode is Acting` (`not-acting`) | as `ToolDone` | as `ToolDone` |
| `Halt()` | a person or the host | `mode` is not terminal (the runtime rejects a step in a terminal state with `terminal`) | `mode = Stopped`, `why = Halted` | nothing |

`Reading` is `Tool | IrreversibleTool | Final | Abstain | Cutoff`. `Read` does:

| `reading` | Effect on the state | Emits |
|---|---|---|
| `Tool` | `mode = Acting` | effect `tool(call)` |
| `IrreversibleTool` | `mode = Acting` | effect `commit(call)` |
| `Final` | `mode = Done`, `why = Final` | nothing |
| `Abstain` | `mode = Stopped`, `why = Abstained` | nothing |
| `Cutoff` | if `reprompts < 1` and `turns < 4`: `mode = Calling`, `reprompts = 1`, `turns = turns + 1`; else `mode = Stopped`, `why = Cutoff` | in the first case, decision `agent(task, turn: turns + 1)` |

**The decision `agent(task: Content, turn: 1..4) -> Content`.** Provider `main`. Price table `prices/main.json`, at most 20,000 input tokens and 2,000 output tokens per call. Budget `session`. Labels `egress:external`, `read:private`. `ok(r) -> Answered(reply: r.answer, conf: r.conf, margin: r.margin)`; `failed -> NoAnswer()`. Its answer is a `Content`: the model's text. The argument `turn` is the turn number, so each call's question differs from the last.

**The effect `tool(call: Content)`.** Kind `tool.run`. Labels `exec`. Class `reversible`. Targets: the one command `core-loop-tool`. One attempt. `ok -> ToolDone()`; `failed -> ToolFailed()`.

**The effect `commit(call: Content)`.** Kind `tool.commit`. Labels `exec`. Class `irreversible`. Targets: the one command `core-loop-tool`. One attempt, so no retry can run it twice (PS23.4, G1). `ok -> ToolDone()`; `failed -> ToolFailed()`.

**The budget `session`.** One cap: `0.25` USD **per run**. A run's budget instance is the decision's instance (PS18.4), and the decision is declared in `Session`, so this cap bounds each session. Each call reserves its limits at the table's prices before the gate decides, and a call whose reservation does not fit is denied with the reason `budget` (PS18.4), which `Session` receives as `NoAnswer`.

**Audience.** The module declares `audience { clean < secret }`, so the runtime records a taint for every body it stores and a decision may read the `Content` it is given (S302, v2.0 proposal 17).

## C4. The handlers

`src/handlers/tools.mjs` exports `run` (for `tool.run`) and `commit` (for `tool.commit`). Each calls `exec.run("core-loop-tool", [<the payload's call digest>, <"run" or "commit">])` through the capability the runtime gives it, and returns what the transport returns. A transport that throws makes the attempt fail, which completes as `ToolFailed`. A handler imports nothing that reaches the world (PT6.5).

## C5. The policy of scope `core_loop`

Three rule obligations, in this order:

1. **`irreversible-escalates`**: when the proposal is an effect whose class is `irreversible`, require false, else **escalate**; on unknown, escalate. An irreversible tool runs only after a person's signed approval (PT12.5). An escalation not approved in time is denied (`escalation-timeout`).
2. **`model-calls`**: when the proposal is an effect of kind `decision.agent`, allow. It names the model call, which carries private text to a provider.
3. **`allow-the-rest`**: every other effect is allowed.

The policy is signed by a person before admission (S194). In the tests the person is a key the host generates for the run (C8).

## C6. The gate on every tool call

A tool exists in this harness only as one of the two effects, and the runtime proposes every effect to the gate before its handler runs (PT9). So:

- the handler of `tool.run` runs only after a verdict `allowed`;
- the handler of `tool.commit` runs only after a verdict `escalated` and then `approved` by a person;
- a denied or timed-out tool completes as `ToolFailed`, and its handler never runs;
- the model's calls cross the gate too, as `decision.agent`.

## C7. Properties

**Checked by `poly check`.** The module declares these, with these names, and `poly check` on the project is `CLEAN`:

| Name | Kind | Statement |
|---|---|---|
| `calls-bounded` | path property | at most 4 intents of kind `decision.agent` on any path |
| `ends` | liveness | from any state that is not `Idle`, the session reaches `Done` or `Stopped`, under the fairness of `agent`'s completions, of `Read`, and of the tools' completions |
| `tool-after-reading` | step property (amended, D1) | a step that emits `tool` is a `Read` with `reading == Tool` |
| `commit-after-reading` | step property (amended, D1) | a step that emits `commit` is a `Read` with `reading == IrreversibleTool` |
| `final-ends` | step property | a `Read` with `reading == Final` emits neither `tool` nor `commit` |
| `stopped-has-a-reason` | invariant | `mode is Stopped implies why != None` |
| `done-is-final` | invariant | `mode is Done implies why == Final` |

Deadlock freedom is checked for every machine by poly.

**Checked by the tests at run time.** These cannot be proved by `poly check` in v1.7 and are held by tests:

- **The loop ends by a terminal state or the budget (P1).** Every scripted session ends in `Done` or `Stopped` with a reason; a session whose calls exhaust the cap is stopped by a `budget` refusal.
- **Every tool call passes the gate (P2).** The world (the `exec` transport) is reached once for each tool intent the gate allowed, and never otherwise.
- **An irreversible action escalates (P3).** A `tool.commit` is held until a person approves it; without approval it is denied at the timeout and never runs.

## C8. The host

`host/harness.mjs` is the test host. It is the only file the tests import (besides `node:` modules). It exports:

**`MODULE_DIR`**: the absolute path of `harnesses/core-loop`.

**`async checkModule({ seed } = {})`**: copies the project into a temporary folder, applies the seeded fault named by `seed` if one is given (C9), runs poly's command `poly check` on the copy with no result cache, and returns `{ verdict, output }`: `verdict` is the word the command prints after `verdict:` for the project as a whole (`CLEAN`, `FINDINGS`, `INCONCLUSIVE`, `REFUSED` or `ERROR`), and `output` its full text. When the verdict is `CLEAN`, `output` is followed by the text of `poly rules` on the same copy (amended, D2).

**`async openHarness(name, options)`**: admits the project (with its policy signed by a person key generated for the run, keyring anchors in a temporary folder, never the owner's), loads it with an in-memory store and a clock the host drives, registers the handlers, and returns a harness. Admission is done once per process per `seed` and reused. `name` is unique per test. `options`:

- `answers`: the model's answers in order, one per turn, each a synthetic fixture (below);
- `seed`: a seeded fault (C9), or none;
- `escalationTimeoutMs`: how long an escalation waits for a person, default 60,000;
- `toolFails`: a function from the tool call's text to `true` when the `exec` transport must throw for it; default never.

**A synthetic fixture** is an object: `{ kind, call?, usage? }`. `kind` is `"tool"`, `"irreversible"`, `"final"`, `"abstain"`, `"cutoff"` or `"fail"`. `call` is the text of the tool call, for `"tool"` and `"irreversible"`. `usage` is `{ input, output }` in tokens; by default `{ input: 1000, output: 100 }`. A `"fail"` fixture makes the provider fail. The host gives the fixtures to poly's recorded provider (`recordedProvider`, S356): each call of the turn `n` is answered by the fixture `n`, and a call with no fixture fails. No model is called and no key is read.

**A harness** has:

- `rt`: poly's runtime, for a test that wants to look further;
- `id`: the session's instance id;
- `async start(task)`: stores the task's text as a body, creates the `Session`, and dispatches `Start`;
- `async drive()`: runs the loop: it lets the runtime's worker run every due intent, and whenever the session is in `Reading` it reads the reply (A1) and dispatches `Read`. It returns when the session is terminal, or when nothing is left to do but wait for a person. It returns `{ mode, why, turns, waiting }`: `waiting` is `true` exactly when an escalated intent of this session is waiting for an approval;
- `async approve()`: signs, with the run's person key, an approval for each escalated intent of the session that is still waiting, and gives it to the runtime;
- `async expire()`: moves the clock past the escalation timeout, so a waiting escalation is denied the next time the worker runs;
- `async halt()`: dispatches `Halt`;
- `async state()`: the session's current state, as the runtime gives it;
- `toolRuns`: the calls the `exec` transport received, in order, each `{ op, call }` with `op` `"run"` or `"commit"` and `call` the tool call's text;
- `asked`: the questions the recorded provider was asked, in order;
- `async verdicts()`: the gate's verdicts on this session's intents, in order, each `{ kind, outcome, reason }`: `kind` the effect kind (`decision.agent`, `tool.run` or `tool.commit`), `outcome` one of `allowed`, `denied`, `escalated` and `approved`, `reason` the denial's reason or `null`;
- `async close()`: closes the runtime.

**Reading an answer (A1).** The fixture's `kind` is carried in the answer's text, which the host reads back from the content store and maps to a `Reading`: `tool` to `Tool`, `irreversible` to `IrreversibleTool`, `final` to `Final`, `abstain` to `Abstain`, `cutoff` to `Cutoff`. For `Cutoff`, `call` is a continuation note the host writes. Text the host cannot read is read as `Abstain`. So is a `tool` or `irreversible` answer that carries no `call`: a tool call with nothing to run cannot be read (amended, D4).

## C9. Seeded faults

Each seed is an edit the host applies to its copy of the sources. Each must turn a property's guarantee off, and the check or the tests must see it.

| Seed | The edit | What must see it |
|---|---|---|
| `S1` `bound` | `ToolDone` and `ToolFailed` always call the model again, whatever `turns` is | `checkModule({ seed: "bound" })` is not `CLEAN`, and its output names `calls-bounded` or reports that `turns` leaves its type |
| `S2` `final-acts` | a `Read` with `reading == Final` also emits `tool` | `checkModule({ seed: "final-acts" })` is not `CLEAN`, and its output names `final-ends` |
| `S3` `no-escalate` | the rule `irreversible-escalates` allows instead of escalating | `poly check` cannot see it in v1.7 (gap G3). The run must: with `openHarness(..., { seed: "no-escalate" })`, a `tool.commit` runs with no approval, so the test that asserts T7 fails on this seed |

## C10. What the tests must cover

Every test uses the recorded provider through `openHarness`, synthetic fixtures only, no network and no key.

| Id | Behaviour |
|---|---|
| T1 | `checkModule()` is `CLEAN`, and its output names each property of C7. |
| T2 | S1 and S2 are seen as C9 says. |
| T3 | A `final` answer at once: `Done`, `why = Final`, one turn, no tool run. |
| T4 | One `tool` answer, then `final`: `Done`, two turns, one tool run of op `run` with the call's text; the verdicts show `tool.run` `allowed` before the tool ran. |
| T5 | `tool` answers on every turn: `Stopped`, `why = Bound`, exactly 4 model calls and 4 tool runs. |
| T6 | An `abstain` answer: `Stopped`, `why = Abstained`, no tool run. |
| T7 | An `irreversible` answer: `drive()` returns `waiting: true`, the session is in `Acting`, no tool has run, and the verdicts show `tool.commit` `escalated`; after `approve()` and `drive()`, the tool ran once with op `commit`, and the session goes on to its next answer. |
| T8 | An `irreversible` answer that nobody approves: after `expire()` and `drive()`, the verdicts show `tool.commit` denied with the reason `escalation-timeout`, the tool never ran, and the session went on to its next turn (`ToolFailed`). |
| T9 | A `cutoff` answer then `final`: one re-prompt, `Done`, two turns. Two `cutoff` answers: `Stopped`, `why = Cutoff`. |
| T10 | A `fail` fixture: `Stopped`, `why = NoAnswer`, no tool run. |
| T11 | The budget: fixtures that use the call's full limits on every turn, with `tool` answers: the third call does not fit the cap of 0.25 USD (each reservation is 0.09), so it is denied with the reason `budget`, the session is `Stopped` with `why = NoAnswer`, and exactly 2 questions reached the provider. |
| T12 | A tool whose transport throws: the session receives `ToolFailed` and calls the model again. |
| T13 | `halt()` while a call is pending: `Stopped`, `why = Halted`; the late answer is rejected (`terminal`) and no tool runs. |
| T14 | Across T3 to T13, the number of tool runs equals the number of tool intents with a verdict `allowed` or `approved` (P2); and S3 makes T7's assertion fail. |
| T15 | A `tool` fixture with no `call`, then `final`: the session is `Stopped` with `why = Abstained` after one turn, no tool runs, and no `tool.run` intent is proposed. The same for an `irreversible` fixture with no `call`. |

## Named assumptions (v1.7 workarounds)

Each stands in for a gap of the plan (Part 4). Each is listed in the README's limits.

| Id | Assumption | Gap it stands in for |
|---|---|---|
| A1 | **The answer's kind is read by the host.** A decision answers one type, here a `Content`, so the kind of the answer (tool, final, abstain, cut off) enters the machine as the host's `Read`, not as part of the checked answer. Each `Read` is required to arrive in `Reading`, so an untimely one is rejected. | G4 (an answer with a kind, and abstention as an outcome) |
| A2 | **The class of a tool call is the host's.** Whether a call is reversible or irreversible is the reading's (`Tool` or `IrreversibleTool`). A tool the host misreads as reversible is not escalated. | G2 (typed effects for shell commands) |
| A3 | **The transcript is the host's.** The machine passes the task and the turn; the host keeps the transcript (the answers and the tool results) and gives it to the provider. Which parts reach the model is not a checked fact. | G6 (context assembled from state) |
| A4 | **P3 is tested, not proved.** A policy `never` in v1.7 counts an approved escalation as an allow, so "an irreversible tool runs only after an approval" is held by the escalate rule and by T7, T8 and S3. | G3 (confirmed effects) |
| A5 | **A halt does not cancel what is in flight.** `Halt` stops the session; an intent already started finishes, and its completion is rejected as `terminal`. | G5 (a stop that reaches children and cancels intents) |
| A6 | **The command is the host's.** The tools reach the world only through the declared command `core-loop-tool`; in the tests the `exec` transport is a recorder. What the command does on a real host is outside this harness. | G15 (file tools confined to a workspace) |

## Departures found while writing the code

Each is marked where it occurs above. The tests were not changed.

- **D1. Two properties changed form.** `tool-after-reading` and `commit-after-reading` were first `never` statements (`never emit tool() while !(mode is Reading)`). `poly check` judged both vacuous, so the verdict was `INCONCLUSIVE` (PT12.3, PS5.2a): `Read`'s require already keeps every emitting step in `Reading`, so no accepted step tests them. As step properties they are exercised on every accepted `Read`, and they state more: a tool is emitted only by a reading of that kind of tool. The names are unchanged.
- **D2. What `checkModule` returns for a `CLEAN` verdict.** v1.7's `poly check` names a property only when it fails or is vacuous; a `CLEAN` report gives counts, not names, in its text and in its JSON. T1 asks that the output name each property, so for a `CLEAN` verdict the host appends `poly rules`, which lists every rule of the sources. A verdict that is not `CLEAN` gets the check's text alone, so a seeded fault is seen only if the check names it (T2).
- **D4. A tool answer with no call (after the code, on a review of the host).** The host read a `tool` answer with no `call` as `Tool` and ran the tool with no call. C8 now says such an answer is read as `Abstain`, and T15 covers it.
- **D3. How S1 is applied.** S1's first edit (`if true` in place of the bound) also drove `turns` out of its type, and the checker took seven minutes to report it. The edit now calls the model again at the bound in place of stopping, so `turns` stays in its type: `poly check` reports `calls-bounded` (PL4001) and `ends` (a liveness lasso) in about a minute. C9's statement of S1 is unchanged.

The plan named a host cap as the workaround for G7 (a budget per session). It is not needed here: the decision is declared in `Session`, so poly's per-run cap is a cap per session (C3). G7 remains for a harness whose model calls live in a child machine, as E3's do.

## Conclusion

The core loop is one machine, one decision, two tool effects and a three-rule policy. `poly check` proves the loop's shape: the bound on model calls, that tools follow a reading, that a final answer acts on nothing, that every non-idle session ends. The tests show at run time what v1.7 cannot prove: the gate before every tool, the escalation before every irreversible one, and the budget's refusal. Six assumptions name what the host does that the checker does not see, each tied to a gap the plan proposes to close in poly.

## Amendment K1: the key folder (2026-12-17, before the code)

Made for publishing, after the harness was done. The tests above are unchanged; T16 is added.

**K1.** When `host/harness.mjs` is imported, it makes one folder, `fs.mkdtempSync(path.join(os.tmpdir(), 'core-loop-keys-'))`, before any of its functions is called. The folder holds the keys and keyring anchors made for the run (C8). The host removes this folder, with everything in it, when the process exits:

- at a normal end, when nothing is left to run;
- when the process calls `process.exit`, with any code;
- when an error is thrown and not caught;
- when a promise is rejected and nothing handles it.

It need not remove the folder when the process is killed by a signal. It removes no other folder of `os.tmpdir()`.

**T16.** For each of the four ways to exit above, a child Node process is run with the environment variables `TMPDIR`, `TMP` and `TEMP` set to a new, empty folder, so that `os.tmpdir()` is that folder. The child imports `host/harness.mjs`, calls none of its functions, and lists that folder. While the child runs, the folder holds exactly one entry whose name starts with `core-loop-keys-`. After the child exits, it holds none. The child calls no model, reads no key and needs no network.

## Glossary

| Term | Meaning |
|---|---|
| **Answer reading** | The host's mapping of the model's text to a `Reading` (A1). |
| **Approval** | A person's signed record that lifts one escalation, once (PT12.5). |
| **Budget** | A cap on what the model calls of a run may cost; each call reserves before the gate and settles after (PS18.4). |
| **Escalation** | A gate outcome that holds an effect until a person approves it, or denies it at the timeout. |
| **Fixture** | A synthetic model answer written for a test, given to poly's recorded provider. |
| **Gate** | The runtime's policy check before every effect: allow, deny or escalate (PT9). |
| **Recorded provider** | poly's model stub: it answers from recorded entries and calls no model (S356). |
| **Seeded fault** | An edit that breaks one guarantee on purpose, so a check or a test is shown to see it. |
| **Session** | One run of the loop on one task: the machine of this harness. |
| **Turn** | One model call. |
| **Verdict** | The gate's recorded decision on one intent. |
