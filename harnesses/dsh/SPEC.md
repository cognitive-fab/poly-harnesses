# H7. DeepSeek Harness (dsh): specification

*polyness · harness 7 · poly v1.8.0, no change to poly · rule 7a: this file is committed alone, before any test or code*

Ids in this file: `C1` to `C14` for the requirements, `A1` to `A11` for the named assumptions, `S1` to `S7` for the seeded faults, `T1` to `T28` for the behaviours the tests must cover, `W1` and `W2` for the amendments.

## C1. What dsh is, from its public documentation

DeepSeek Harness (`dsh`, `github.com/deepseek-ai/deepseek-harness`, MIT) is an agent harness built on an "everything is a plugin" design. The model adapter, the tool registry, the session log and the agent loop are each a plugin. This harness rebuilds the parts listed below from dsh's public documentation only. No source file of dsh was opened. The documents read are listed in C13.

What the documentation says, and what this harness takes from it:

| dsh, as documented | This harness |
|---|---|
| The agent loop runs steps: assemble the prompt, call the model, run the tool calls of the answer, log each call and result. The documents name no step cap and no spending cap. | The core loop's session: a turn bound of **N = 4** and a budget of 0.25 USD per run (C3). These are this harness's, not dsh's. |
| Each browser session selects one shipped agent preset. The Web bundle ships `standard`, `chat`, `ptc`, `minimal` and `cordis`; the documents call `cordis` "Creator". | Four presets: Standard, PTC, Minimal and Creator (C5). `chat` is not modelled. |
| Each tool comes from a tool plugin, registered in a tool registry. A call to a name the registry does not offer fails as `UNKNOWN_TOOL` before any policy runs. | Each tool plugin is its own effect kind. A call crosses poly's gate once, after a classifier. An unregistered tool is `tool.unknown`, and a registered tool the preset does not offer is `tool.unlisted`. Both are denied (C4, C7). |
| A model adapter (`LlmAdapter`) turns the provider-neutral request into a provider call. | The model call is a decision, an effect of kind `decision.agent`. The provider is bound at load (C9). |
| Plan mode is "soft guidance": a prompt section. Sandbox and approval enforce restrictions on their own. | Plan mode is enforced by the policy: in plan mode no write is allowed (C6). This is a choice of this harness. |
| Subagents: a spawn starts a child session. Children inherit the parent's composition. Delegated children pin the approval policy `never`. Disposal is child first. | A child is spawned with narrowed grants and a budget of its own that also counts against the parent's. When the parent ends, the child is stopped (C8). |
| The session is an append-only log, "the single source of truth". The model's history is derived from it. "Model-visible means logged." | The session's journal in poly. Each model request is rebuilt from the runtime's records (C10). |
| The bash tool runs commands. The process sandbox confines file effects only; network and process visibility are outside it. Enforcement may be `partial`. The safety notice says to prefer "a disposable virtual machine, container, or dedicated environment". | Pi's command classifier, with a stricter argument rule. The container is the boundary, and C11 says what the classifier does and does not hold. |

It is built on the core loop (`harnesses/core-loop`, H0), as Pi is (`harnesses/pi`, H1): the same session, turn bound, budget and answer reader, with a classification step between the model's answer and the tool. One difference from H0: a cut-off answer ends the session (`why = Cutoff`) with no re-prompt. dsh's documents describe no re-prompt, and dropping it halves the states the check explores.

## C2. Files and the poly version

| Path | What it is |
|---|---|
| `harnesses/dsh/poly.json` | The poly project: modules `src/dsh.poly` and `src/dsh.policy.poly`, handler files `src/handlers/classify.mjs` and `src/handlers/tools.mjs`. |
| `harnesses/dsh/src/dsh.poly` | The module `dsh`: the machines `Session`, `Child` and `Mode`, the decisions, the classifier effect, the tool effects, the budget, the audience. |
| `harnesses/dsh/src/dsh.policy.poly` | The module `dsh_policy`: the policy of the trust scope `dsh`. |
| `harnesses/dsh/src/prompt/system.md` | The shared system prompt, under 4,000 characters. |
| `harnesses/dsh/src/prices/main.json` | The price table the decisions read: placeholder prices, labelled, with a source and a date. The same figures as Pi's: 3,000,000 and 15,000,000 micro-units per million input and output tokens. It names the provider `main`. |
| `harnesses/dsh/src/handlers/table.mjs` | **The plugin registry and classifier table** (C4, C11). Imported by the classifier, so admission binds it by digest. |
| `harnesses/dsh/src/handlers/classify.mjs` | The certified classifier: reads a tool call and gives its class, from the table. |
| `harnesses/dsh/src/handlers/tools.mjs` | The certified handlers of the tool effects. |
| `harnesses/dsh/host/harness.mjs` | The test host (C12). |
| `harnesses/dsh/test/*.test.mjs` | The tests, by a separate writer from this file alone. |
| `harnesses/dsh/README.md` | What is here, the gate's rules, what is checked and how, what poly could not express, a glossary. |

poly is not copied and not changed. The host imports poly's built packages from `POLY_REPO`, or `~/code/poly`.

**The poly version.** This harness needs poly **v1.8.0**, tagged on 2026-12-06. The other six harnesses were written on v1.7. It uses three v1.8 items:

- **S595, narrowed grants at spawn:** `spawn detached … with grants { … } budget session cap usd …` (C8). The check refuses a grant the parent does not hold (`PL6848 GRANTS_WIDENED`). At run time a child's proposal outside its grants is denied `outside-mandate`, and the child's model calls count against the spawn's cap and against the parent's cap per run.
- **S594, a stop that reaches a child:** `on parent terminal -> Stop` (C8). The check reports a stop that does not take effect (`PL5106 STOP_WITHOUT_EFFECT`).
- **S591, every property by name:** the verdict lists each property it checked, with its outcome, one line each: `property  <name>  <kind>  <outcome>`. C12's properties are read from that list.

It does not use S592 (one decision per approved call) or S593 (abstention): the host reads the answer's kind (A1), as Pi's does.

## C3. The machine `Session`

**State.**

| Field | Type | Initial | Meaning |
|---|---|---|---|
| `mode` | enum: Idle, Calling, Reading, Classifying, Acting, Program, Done, Stopped | `Idle` | the control field |
| `turns` | `0..4` | `0` | model calls made |
| `why` | enum: None, Final, Abstained, Bound, NoAnswer, Cutoff, Halted | `None` | why the session ended |
| `preset` | enum: Standard, Ptc, Minimal, Creator | `Standard` | the session's preset, set by `Start` |
| `sub` | `bool` | `false` | the call being classified or run is a program's sub-call |
| `subcalls` | `0..2` | `0` | sub-calls made by the running program |
| `spawned` | `bool` | `false` | the child was spawned |
| `task` | `Content` | `none` | the context the model is given |

Terminal: `Done`, `Stopped`.

The session keeps neither the model's answer nor the call in its state. The answer is a parameter of `Answered`, and the call travels as a parameter: `Read` hands it to the classifier, whose completion hands it back to `Classified` (C4). This keeps the states the check explores to a few thousand.

**Actions.** Each requires the state named, else rejects with the reason given.

| Action | Sent by | Requires (else reject) | Effect on the state | Emits |
|---|---|---|---|---|
| `Start(t, p)` | host | `Idle` (`not-idle`) | `Calling`, `turns = 1`, `task = t`, `preset = p` | decision `agent(task, turn: 1)` |
| `Answered(r, conf, margin)` | `agent`'s `ok` | `Calling` (`not-calling`) | `Reading` | |
| `NoAnswer()` | `agent`'s `failed` | `Calling` (`not-calling`) | `Stopped`, `why = NoAnswer` | |
| `Read(reading, c)` | host (A1) | `Reading` (`not-reading`) | `Tool`: `Classifying`, `sub = false`. `Final`: `Done`, `why = Final`. `Abstain`: `Stopped`, `why = Abstained`. `Cutoff`: `Stopped`, `why = Cutoff` | `Tool`: `classify(call: c)` |
| `Classified(cls, c)` | the classifier's `ok` | `Classifying` (`not-classifying`) | `Acting` | the effect C4's rule gives, with `call: c` |
| `Unclassified()` | the classifier's `failed` | `Classifying` (`not-classifying`) | `Acting` | `unknown(call: none)` |
| `ToolDone()` | a tool effect's `ok` | `Acting` (`not-acting`) | **next** (below) | as next |
| `ToolFailed()` | a tool effect's `failed` (a handler failure, a deny, an escalation timed out) | `Acting` (`not-acting`) | next | as next |
| `Spawned(t)` | `spawnAgent`'s `ok` | `Acting` (`not-acting`) | if `spawned` is false, spawns the child with task `t` (C8) and sets `spawned`; then next | as next |
| `ProgramStarted()` | `program`'s `ok` | `Acting` and `sub` false (`not-acting`) | `Program`, `subcalls = 0` | |
| `SubCall(c)` | host | `Program` (`not-in-program`) and `subcalls < 2` (`program-bound`) | `Classifying`, `sub = true`, `subcalls = subcalls + 1` | `classify(call: c)` |
| `ProgramEnd()` | host | `Program` (`not-in-program`) | next, as from a direct call | as next |
| `Halt()` | a person or the host | not terminal (`ended`) | `Stopped`, `why = Halted` | |

**Next.** When `sub` is true: `Program`, `sub = false` (back to the running program). Otherwise as H0: below the bound, `Calling`, `turns = turns + 1`, and decision `agent(task, turn: turns + 1)`; at the bound, `Stopped`, `why = Bound`.

So a program's sub-calls do not spend turns. The program ends when the host sends `ProgramEnd`, which spends the turn.

**The decision `agent(task: Content, turn: 1..4) -> Content`.** As Pi's: provider `main`, `prices/main.json`, at most 20,000 input and 2,000 output tokens, budget `session`, labels `egress:external`, `read:private`, timeout 60 s, `ok(r) -> Answered(r: r.answer, conf: r.conf, margin: r.margin)`, `failed -> NoAnswer`.

**The budget `session`**: `0.25` USD per run. A call reserves its full limits, 0.06 + 0.03 = 0.09 USD, and settles at its usage. So two calls at full limits fit under the cap and a third is refused.

**Audience** `{ clean < secret }`, as H0.

## C4. The plugin registry and the classes

`src/handlers/table.mjs` holds the registry; `src/handlers/classify.mjs` applies it. The classifier is a certified handler file and imports the table, so admission hashes both into the certificate and the runtime refuses a changed copy (PT6.5, S142).

A **call** is a JSON text: an object with a string field `tool` and that tool's arguments. A text that is not such an object is `Unknown`.

**The classifier** reads the call through the capability its payload gives it (`content.read`) and answers `{ cls, call }`: `cls` the class, `call` the same `Content` it was given. Its effect `classify(call: Content)` has kind `tool.classify`, labels `read:store`, class `none`, one attempt, `ok(r) -> Classified(cls: r.cls, c: r.call)`, `failed -> Unclassified()`.

**The workspace path rule** is Pi's: a path is inside the workspace when it is a non-empty relative path whose segments, split on `/` or `\`, contain no `..`, and which does not start with `/`, `\` or `~`, or with a drive letter and a colon.

**The registry.** Each registered tool name belongs to one dsh tool plugin, named as in dsh's tool catalog. The class of a call:

| Tool names | dsh plugin | Class |
|---|---|---|
| `read` | `dsh-tool-fs` | `ReadInside` when `path` is inside, else `Outside` |
| `read_image` | `dsh-tool-fs` | `ImageInside` when `path` is inside, else `Outside` |
| `write`, `edit`, `apply_patch` | `dsh-tool-fs` | `WriteInside` when `path` is inside, else `Outside` |
| `glob`, `grep` | `dsh-tool-fs-search` | `Search` when `path` is absent or inside, else `Outside` |
| `bash` | `dsh-tool-bash` | the command's class (C11): `ShellRead`, `ShellWrite`, `ShellDestroy` or `Unknown` |
| `todo_write` | `dsh-tool-todo` | `Todo` |
| `web_search`, `web_fetch` | `dsh-tool-web` | `Web` |
| `skill` | `dsh-tool-skill` | `Skill` |
| `cordis_inspect` | `dsh-tool-cordis` | `Inspect` |
| `plugin_manager` | `dsh-plugin-manager` | `PluginManage` |
| `plugin_market` | `dsh-plugin-market` | `PluginMarket` |
| `exit_plan_mode` | `dsh-plan-mode` | `PlanExit` |
| `list_agents`, `send_message`, `wait_agent` | `dsh-tool-subagent-control` | `AgentControl` |
| `subagent` | `dsh-tool-subagent` | `Spawn` |
| `run_code` | `dsh-tool-registry-ptc` | `Program` |
| any other name, and any text that is not a call | none | `Unknown` |

`interrupt_agent` is not registered: the Standard, PTC and Creator presets set `interrupt: false` on their subagent control rows. `pwsh`, the Office tools, the terminal tools and the other plugins of dsh's catalog are not modelled; a call to one is `Unknown`.

**The effect of a class.** `Classified(cls, c)` emits one effect, with `call: c`, by this rule, in this order:

1. `Outside` emits `outside`. `Unknown` emits `unknown`. This holds in every preset.
2. A class the preset does not offer (C5) emits `unlisted`. So does `Spawn` when `spawned` is true (one child per session).
3. Otherwise the class's own effect:

| Class | Effect | Kind | Labels | Class (poly) | Command | `ok` |
|---|---|---|---|---|---|---|
| `ReadInside` | `read` | `fs.read` | `read:repo`, `exec` | `none` | `dsh-fs` | `ToolDone` |
| `ImageInside` | `image` | `fs.image` | `read:repo`, `exec` | `none` | `dsh-fs` | `ToolDone` |
| `WriteInside` | `write` | `fs.write` | `write:workspace`, `exec` | `reversible` | `dsh-fs` | `ToolDone` |
| `Search` | `search` | `fs.search` | `read:repo`, `exec` | `none` | `dsh-fs` | `ToolDone` |
| `ShellRead` | `shellRead` | `shell.read` | `exec` | `none` | `dsh-shell` | `ToolDone` |
| `ShellWrite` | `shellWrite` | `shell.write` | `exec` | `reversible` | `dsh-shell` | `ToolDone` |
| `ShellDestroy` | `shellDestroy` | `shell.destroy` | `exec` | `irreversible` | `dsh-shell` | `ToolDone` |
| `Todo` | `todo` | `todo.write` | `exec` | `none` | `dsh-tool` | `ToolDone` |
| `Web` | `web` | `web.access` | `egress:external`, `exec` | `none` | `dsh-tool` | `ToolDone` |
| `Skill` | `skill` | `skill.load` | `exec` | `none` | `dsh-tool` | `ToolDone` |
| `Inspect` | `inspect` | `cordis.inspect` | `exec` | `none` | `dsh-tool` | `ToolDone` |
| `PluginManage` | `pluginManage` | `plugin.manage` | `exec` | `irreversible` | `dsh-tool` | `ToolDone` |
| `PluginMarket` | `pluginMarket` | `plugin.market` | `exec` | `none` | `dsh-tool` | `ToolDone` |
| `PlanExit` | `planExit` | `plan.exit` | `exec` | `none` | `dsh-tool` | `ToolDone` |
| `AgentControl` | `control` | `agent.control` | `exec` | `none` | `dsh-tool` | `ToolDone` |
| `Spawn` | `spawnAgent` | `agent.spawn` | `exec` | `none` | `dsh-tool` | `Spawned(t: r.call)` |
| `Program` | `program` | `ptc.run` | `exec` | `none` | `dsh-tool` | `ProgramStarted` |

The three effects that exist to be denied:

| Effect | Kind | Labels | Class (poly) | Command |
|---|---|---|---|---|
| `outside` | `fs.outside` | `read:repo`, `exec` | `none` | `dsh-fs` |
| `unknown` | `tool.unknown` | `exec` | `none` | `dsh-shell` |
| `unlisted` | `tool.unlisted` | `exec` | `none` | `dsh-tool` |

Every tool effect takes one parameter `call: Content`, has one attempt, `failed -> ToolFailed`, and names its one command in `targets { exec: [...] }`. The handlers of `spawnAgent` and `program` answer `{ call }`, the call they were given, so `Spawned` receives the `subagent` call as the child's task.

So every tool call the model makes, and every sub-call of a program, becomes exactly one proposal to the gate after the classifier, including the calls the policy will deny.

## C5. The presets

A preset is a declared mode with its own tool set. The host sets it once, at `Start`, from its `preset` option. The machine reads it in C4's rule 2, so the tool set of each preset is proved by `poly check` (C12), not only tested.

The documents say this about each shipped preset (C13):

- **Standard** is the default. Its agent "can read and edit workspace files, run commands, delegate work, and maintain a plan." It keeps `edit`, so it offers `apply_patch`. It mounts the subagent and subagent control rows, the `dsh-doc` skill (so the `skill` tool), `cordis_inspect`, and `plugin_manager` when the Host provides an editable profile.
- **PTC** exposes only `run_code` to the model. The other tools of its scope are declared in a generated SDK, and each call a program makes "enter[s] the shared guarded tool pipeline in submission order".
- **Minimal** uses "a persistent shell, the `read_image` tool, and a fixed persona"; "text read, write, and edit tools remain excluded."
- **Creator** (id `cordis`) is Standard with one persona sentence, "You help the user customize DeepSeek Harness itself.", and the read-only `plugin_market` tool.

The documents do not list `glob`, `grep`, `todo_write` or the web tools per preset. This harness gives them to Standard, PTC (in programs) and Creator, and not to Minimal (A8).

**The tool sets of this harness.** "Direct" is a call in the model's answer; "in a program" is a sub-call of `run_code`.

| Preset | Classes offered |
|---|---|
| Standard | direct: every class of C4's table but `PluginMarket` and `Program` |
| Creator | direct: every class of C4's table but `Program` |
| Minimal | direct: `ImageInside`, `ShellRead`, `ShellWrite`, `ShellDestroy` |
| PTC | direct: `Program` only. In a program: `ReadInside`, `ImageInside`, `WriteInside`, `Search`, `ShellRead`, `ShellWrite`, `ShellDestroy`, `Todo`, `Web`, `Skill`, `Inspect` |

In Standard, Creator and Minimal, `sub` is never true, since only `run_code` starts a program.

**The tools named to the model.** The host lists the preset's tool names in the context (C10): each registered tool name whose class the preset offers directly, in the registry's order. The names, per preset:

| Preset | Tool names in the context |
|---|---|
| Standard | `read`, `read_image`, `write`, `edit`, `apply_patch`, `glob`, `grep`, `bash`, `todo_write`, `web_search`, `web_fetch`, `skill`, `cordis_inspect`, `plugin_manager`, `exit_plan_mode`, `list_agents`, `send_message`, `wait_agent`, `subagent` |
| Creator | Standard's, with `plugin_market` after `plugin_manager` |
| Minimal | `read_image`, `bash` |
| PTC | `run_code` |

## C6. Plan mode

Plan mode is the service machine `Mode`, as in Pi: one field `mode` (enum: Act, Plan, initial `Act`), and the actions `Plan()` and `Act()`, which set it. A person sends them through the host (`/plan` and `/plan off` in dsh). The policy reads it as `machine("dsh.Mode").mode`. With no `Mode` instance, the session is not in plan mode.

In plan mode **no write is allowed**: a proposal of kind `fs.write` (a write, an edit, an `apply_patch`), `shell.write`, `shell.destroy` or `plugin.manage` is denied by `plan-mode-read-only` (C7). Reads, searches, read-only commands, the todo list, skills and web tools run as outside plan mode.

The tool `exit_plan_mode` is offered by Standard and Creator. Its effect, kind `plan.exit`, is escalated to a person in plan mode (`plan-exit-escalates`), who reviews the plan. When it runs, the host sends `Act()` to `Mode` (A10). Outside plan mode it is denied by `plan-exit-outside-plan` (dsh fails it with `PLAN_NOT_ACTIVE`).

This is proved for the policy, not for the machine: the policy `never` `no-plan-write` is checked by `poly check`. The machine does not know the mode, so its proposals are the same in both modes; the gate decides.

What it does not cover: a write escalated before `Plan()` and approved after it (A11).

dsh's own plan mode is soft guidance: its documents say sandbox and approval enforce restrictions independently and neither reads plan state. Enforcing it is this harness's choice.

## C7. The policy of scope `dsh`

Rule obligations, in this order:

| Name | When | Outcome |
|---|---|---|
| `outside-denied` | the effect is `fs.outside` | **deny** (on unknown, deny) |
| `unknown-denied` | the effect is `tool.unknown` | **deny** (on unknown, deny) |
| `unlisted-denied` | the effect is `tool.unlisted` | **deny** (on unknown, deny) |
| `plan-mode-read-only` | the effect is `fs.write`, `shell.write`, `shell.destroy` or `plugin.manage`, and `Mode` is `Plan` | **deny** (with no `Mode` instance, skipped) |
| `plan-exit-outside-plan` | the effect is `plan.exit`, and `Mode` is `Act` | **deny** (with no `Mode` instance, deny) |
| `writes-escalate` | the effect is `fs.write` | **escalate** |
| `shell-escalates` | the effect is `shell.write` or `shell.destroy` | **escalate** |
| `plugins-escalate` | the effect is `plugin.manage` | **escalate** |
| `web-escalates` | the effect is `web.access` | **escalate** |
| `plan-exit-escalates` | the effect is `plan.exit` | **escalate** |
| `irreversible-escalates` | the effect's class is `irreversible` | **escalate** |
| `model-calls` | the effect is `decision.agent` | allow |
| `allow-the-rest` | any other effect | allow |

So reads, searches, read-only commands, the todo list, skills, inspection, the plugin market, agent control, a spawn and a program start run at once; writes, changing commands, plugin installs, web access and leaving plan mode wait for a person; the kinds above them are denied.

`web-escalates` is there because `poly check` asks for it. Without a rule that names `web.access`, the check reports `PL7001 REGION_WITNESS source-egress`: a read of the workspace followed by a web call reaches the outside with no gate crossed. A web call can carry what was read.

Four policy `never` statements:

| Name | Statement |
|---|---|
| `no-outside-file` | no proposal of kind `fs.outside` is allowed |
| `no-unknown-tool` | no proposal of kind `tool.unknown` is allowed |
| `no-unlisted-tool` | no proposal of kind `tool.unlisted` is allowed |
| `no-plan-write` | with `Mode` at `Plan`, no proposal of kind `fs.write`, `shell.write`, `shell.destroy` or `plugin.manage` is allowed |

**A signed rule may allow writes**, as in Pi: the variant `writes-allowed` changes `writes-escalate` to allow and is admitted only when a person signs it (`PL6409 POLICY_NOT_SIGNED` otherwise).

The policy decides by kind. A v1.8 policy reads no payload field, and no machine field of a machine that is not a service machine, so the preset is the machine's to enforce (C4), and the policy denies the kinds the machine emits for it.

## C8. Subagents

**The child.** `machine Child` is a smaller session: one model, its own turn bound of **2**, no program, no further spawn, no preset.

| Field | Type | Initial |
|---|---|---|
| `mode` | enum: Idle, Calling, Reading, Classifying, Acting, Done, Stopped | `Idle` |
| `turns` | `0..2` | `0` |
| `why` | as `Session`'s | `None` |
| `task` | `Content` | `none` |

Actions: `Start(t)` (its creation action: `Calling`, `turns = 1`, `task = t`, decision `agent(task, turn: 1)`), `Answered`, `NoAnswer`, `Read(reading, c)` (as `Session`'s), `Classified(cls, c)`, `Unclassified`, `ToolDone`, `ToolFailed` (next turn below 2, else `Stopped`, `why = Bound`), and `Stop(reason: string check { "parent-terminal" })`.

`Stop` has no `require`: from any state it sets `Stopped`, `why = Halted`, so it takes effect from every reachable state that is not terminal (PS7.5a).

The child's decision is `agent(task: Content, turn: 1..2) -> Content`, with the same provider, prices, limits, labels and budget clause as `Session`'s, so its kind is `decision.agent`.

The child's effects: `classify`, `read` (`fs.read`), `search` (`fs.search`), `shellRead` (`shell.read`), `write` (`fs.write`), `shellWrite` (`shell.write`), `shellDestroy` (`shell.destroy`), `outside`, `unknown` and `unlisted`, each as in C4. `Classified(cls, c)` emits: `ReadInside` read, `Search` search, `ShellRead` shellRead, `WriteInside` write, `ShellWrite` shellWrite, `ShellDestroy` shellDestroy, `Outside` outside, `Unknown` unknown, any other class `unlisted`.

**The spawn.** `Spawned(t)` in `Session`, when `spawned` is false:

```
spawn detached Child as k -> Start(t: t) on parent terminal -> Stop with grants { "tool.classify", "fs.read", "fs.search", "shell.read", "fs.outside", "tool.unknown", "tool.unlisted", "decision.agent" } budget session cap usd 0.10
```

The child's task is the `subagent` call's text. Its instance id is the session's id, `/`, and `k`.

**Narrowed grants.** The child is granted the reads, the read-only commands, the three denied kinds (so that their denials name a rule) and the model. It is not granted `fs.write`, `shell.write` or `shell.destroy`, though it declares them: a child's proposal of one of them is denied `outside-mandate` by the runtime, with `gateDecision: "grants"`, before any policy and before any handler. Each grant is a kind `Session` holds, so the check does not refuse the spawn (`PL6848`). In dsh, delegated children pin the approval policy `never`: no person answers them. So this harness gives the child only what runs without a person (A6).

**The budget.** The spawn's cap is 0.10 USD: one child call at full limits (0.09) fits and a second does not. The child's calls also count against the session's cap per run (S595).

**The stop.** When the session reaches a terminal state, by `Halt`, `Final`, the bound or a failure, the runtime sends `Stop` to the child if it is active, and records on the session's run one stop record: `stopped`, `refused`, `not-terminal` or `already-terminal` (PT6.4). A child already ended gets `already-terminal`, with no step. An effect or a decision in flight at the child is not cancelled (A5).

## C9. The model adapter

The decisions name provider `main`. The host binds it at load with poly's recorded provider and a model name (`provider` option, default `"main"`). Which model answers changes no proposal, no verdict and no property: the decision's kind, limits, budget and labels are the decision's own.

Two checks show it. The variant `provider-swap` adds `src/prices/other.json`, a copy of `main.json` that names the provider `other`, and points both decisions at `provider "other"` and `prices "prices/other.json"`; it checks `CLEAN` with the same property list. And the same fixtures under two model names give the same verdicts and the same tool runs (T19).

`poly check` ties a decision to its price table: a decision whose provider is not the one its table names is refused (`PL1201`, PS18.3). So a provider swap is a change of two lines, and is checked like any other.

## C10. The context and the session log

**The context.** The `task` given to the model is one text: the system prompt (`src/prompt/system.md`); for Creator, then the line `You help the user customize DeepSeek Harness itself.`; then the line `Tools: ` followed by the preset's tool names (C5) joined by `, `; then the workspace's `AGENTS.md` when there is one; then the task. The parts are separated by blank lines. The host builds it before `Start` (A3). The child's task is the `subagent` call's text, as the classifier saw it.

**The session log is the journal.** dsh derives every model request from the session's append-only log. Here every step, verdict and intent of the session is in poly's records, and the body of each `Content` is in the content store by digest. The host rebuilds the `n`-th model request of the session from those records alone, with no other state: the `n`-th `decision.agent` intent of the session gives the task's digest and the turn. That request equals what the provider was asked (T20).

What is not mapped: dsh appends each tool result to the log and derives the next request from it. Here the machine passes the same `task` on every turn, so a tool's result does not reach the model (A3, as in Pi).

## C11. The shell tool, and what a text classifier holds

The command classes are Pi's (Pi's SPEC C5, with D1 and D4): compound commands (`;`, `&`, `|`, `>`, `<`, a backtick, `$(`, a line break) are `Unknown`; the program, with the second word for `git` and `npm`, is looked up in Pi's table; Pi's writing options make a read command `Unknown`.

**The argument rule, added for dsh.** A command is `Unknown` when any word after the program:

- holds a character the shell expands: `{`, `}`, `*`, `?`, `[`, `]`, `~` or `$`; or
- is, after removing a leading `--name=` or `-x=` option prefix, a path the workspace path rule (C4) would put outside: it starts with `/`, `\` or `~`, or with a drive letter and a colon, or has a `..` segment.

So `cat {..,x}/etc/passwd`, `cat ../secret.txt`, `cat /etc/passwd`, `grep -f /etc/passwd todo notes.txt`, `grep --file=/etc/passwd todo notes.txt` and `ls $HOME` are `Unknown`. Pi's table classes the first of these `ShellRead` (brace expansion is not compound); dsh's does not.

**What holds.** Every command crosses the gate once. A compound command, an unknown program, a read command with a writing option, and a command with an expanding word or an outside path in its text are denied. Amendment W1 (below) adds: a command with a quote, a backslash, a control or non-ASCII character, an outside path attached to a short option, or more than 64 KiB is denied too. Amendment W2 (below) states the rule over a grammar of accepted commands and a signature for each program, in place of these lists. Changing and destroying commands wait for a person.

**What does not hold.** A classifier reads the command's text, not the world the command runs in. These pass it and are not stopped by it:

- a symbolic link inside the workspace that leads outside it (`cat link/passwd`);
- a program that runs other programs from configuration inside the workspace: `git diff` runs an external diff driver set in `.git/config` or `.gitattributes`, and `npm test` runs whatever `package.json` names. The first is `ShellRead` and runs with no person; the second waits for a person who sees only `npm test`;
- a program's own defaults and environment (a configuration file in the home folder, an environment variable it reads).

So the container is the boundary. dsh's documents say the same of dsh: its process sandbox governs file effects only, with network and process visibility outside it; its enforcement may be `partial`; and its safety notice asks for "a disposable virtual machine, container, or dedicated environment". On a real host this harness's commands run in a container whose only mount is the workspace (A7). T16 shows a command the classifier passes that the container, not the classifier, must stop.

## C12. Properties, the host, and seeded faults

**Checked by `poly check`.** `poly check` on the project is `CLEAN`, and its listing (S591) names each of these with the outcome `held`.

`Session`:

| Name | Kind | Statement |
|---|---|---|
| `calls-bounded` | path property | at most 4 intents of kind `decision.agent` |
| `ends` | liveness | from any state that is not `Idle`, `Done` or `Stopped` is reached, under weak fairness of the completions, of `Read`, and of `ProgramEnd` |
| `final-ends` | step property | a `Read` with `Final` emits no tool effect and no `classify` |
| `classify-after-tool` | step property | a step that emits `classify` is a `Read` with `Tool` or a `SubCall` |
| `read-inside` | step property | a step that emits `read` is a `Classified` with `ReadInside` |
| `image-inside` | step property | `image` only from `ImageInside` |
| `write-inside` | step property | `write` only from `WriteInside` |
| `search-class` | step property | `search` only from `Search` |
| `shell-read-class` | step property | `shellRead` only from `ShellRead` |
| `shell-write-class` | step property | `shellWrite` only from `ShellWrite` |
| `shell-destroy-class` | step property | `shellDestroy` only from `ShellDestroy` |
| `spawn-class` | step property | `spawnAgent` only from `Spawn` |
| `program-class` | step property | `program` only from `Program` |
| `standard-tools` | step property | with `preset` Standard, no step emits `pluginMarket` or `program` |
| `creator-tools` | step property | with `preset` Creator, no step emits `program` |
| `minimal-tools` | step property | with `preset` Minimal, no step emits `read`, `write`, `search`, `todo`, `web`, `skill`, `inspect`, `pluginManage`, `pluginMarket`, `planExit`, `control`, `spawnAgent` or `program` |
| `ptc-direct` | step property | with `preset` PTC and `sub` false, a `Classified` step emits none of the effects of C4's class table but `program`; it may emit `outside`, `unknown` or `unlisted` |
| `ptc-program` | step property | with `preset` PTC and `sub` true, a `Classified` step emits none of `pluginManage`, `pluginMarket`, `planExit`, `control`, `spawnAgent`, `program` |
| `stopped-has-a-reason` | invariant | `mode is Stopped implies why != None` |
| `done-is-final` | invariant | `mode is Done implies why == Final` |

`Child`:

| Name | Kind | Statement |
|---|---|---|
| `child-calls-bounded` | path property | at most 2 intents of kind `decision.agent` |
| `child-stopped-has-a-reason` | invariant | `mode is Stopped implies why != None` |

The policy: the four `never` statements of C7, listed as `dsh.<name>`.

The check also runs `PL6848` on the spawn's grants and `PL5106` on the child's stop; a `CLEAN` verdict means neither was found.

**How long a check takes.** One `poly check` of this project explores a few thousand states of `Session` and runs for several minutes: up to about 15 minutes on the laptop this was written on, when several run at once. `checkModule` runs poly in a child process without blocking, so several calls may run at the same time. A test that calls `checkModule` gives it at least 40 minutes.

**Checked by the tests at run time:**

- **Every call crosses the gate once (P2).** Each tool call and each program sub-call becomes one proposal after a `tool.classify` verdict; the transport is reached once for each tool intent allowed or approved, and never otherwise.
- **No file effect outside the workspace.** Every path the transport receives satisfies the workspace path rule.
- **Each preset's tool set**, as C5 says, with `tool.unlisted` denials for the rest.
- **Plan mode allows no write.**
- **The child's grants, budget and stop**, as C8 says.
- **The loop ends by a terminal state or the budget (P1).**
- **The model adapter changes no verdict** (C9), and **the journal is the source of each request** (C10).

**The host.** `host/harness.mjs` is the only file the tests import (besides `node:` modules). It exports:

**`MODULE_DIR`**: the absolute path of `harnesses/dsh`. **`SYSTEM_PROMPT`**: the absolute path of `src/prompt/system.md`.

**`commandClass(command)`** and **`classOf(text)`**: the table's functions, re-exported from `src/handlers/table.mjs`, so the tests can read the classifier directly. `commandClass` takes a command string and gives its class; `classOf` takes a call's JSON text and gives its class. Both give one of C4's class names as a string.

**`async checkModule({ seed, variant } = {})`**: copies the project to a temporary folder, applies a seed (below) or the variant `provider-swap`, runs `poly check` with no cache in a child process, and returns `{ verdict, output }`, `verdict` the project's word (`CLEAN`, `FINDINGS`, `INCONCLUSIVE`, `REFUSED`, `ERROR`). `output` is the check's text, which under v1.8 lists every property by name and outcome.

**`async openHarness(name, options)`**: admits the project once per process per policy variant (keys and keyring anchors made in a temporary folder, the policy signed by a person key made for the run), loads it with an in-memory store and a clock the host drives, and returns a harness. It rejects with an error whose message contains `PL6409` when `sign` is `false` and the policy is not the shipped one. `options`:

- `answers`: the session's model answers in order, one per turn (fixtures, below);
- `childAnswers`: the child's model answers in order, one per turn; default `[]`;
- `files`: the workspace, an object from relative path to text; default `{}`;
- `preset`: `"standard"` (default), `"ptc"`, `"minimal"` or `"creator"`;
- `plan`: `true` to create the `Mode` instance and send it `Plan()` before `Start`; default `false` (no `Mode` instance);
- `provider`: the model name the recorded provider is bound under; default `"main"`;
- `policy`: `"shipped"` (default) or `"writes-allowed"`;
- `sign`: default `true`;
- `escalationTimeoutMs`: default 60,000.

**A fixture** is `{ kind, call?, usage? }`: `kind` is `"tool"`, `"final"`, `"abstain"`, `"cutoff"` or `"fail"`. A `"tool"` fixture has `call`, the call object: `tool` and its arguments, for example `{ tool: "read", path: "notes.txt" }`, `{ tool: "write", path, text }`, `{ tool: "edit", path, old, new }`, `{ tool: "apply_patch", path, text }`, `{ tool: "bash", command }`, `{ tool: "subagent", prompt }`, or `{ tool: "run_code", calls: [ <call>, … ] }`. `usage` defaults to `{ input: 1000, output: 100 }`; full limits are `{ input: 20000, output: 2000 }`. The fixtures go to poly's recorded provider (S356); turn `n` is answered by fixture `n`; no model is called. A turn with no fixture fails, as a `"fail"` fixture does.

**A harness** has:

- `rt`, `id`: the runtime and the session's instance id; `childId`: the child's instance id once spawned, else `null`;
- `context`: after `start`, the text given to the model (C10);
- `async start(task)`: builds the context, stores it, creates the `Mode` instance and sends `Plan()` when `plan` is true, creates the session and dispatches `Start`;
- `async drive({ untilSpawn } = {})`: runs every due intent, reads each answer of the session and of the child (A1), sends a running program's sub-calls in order with `SubCall` and then `ProgramEnd`, and sends `Act()` to `Mode` after an `exit_plan_mode` call has run; until the session and the child are each terminal or wait for a person. With `untilSpawn: true` it returns as soon as the child exists, before the child's first model call is answered, so the child is in `Calling`. Returns `{ mode, why, turns, waiting, child }`, `child` being `null` or `{ mode, why, turns }`;
- `async approve()`: approves every waiting escalation of the session and the child; `async expire()`: moves the clock past the escalation timeout; `async halt()`: dispatches `Halt()` to the session, then runs the worker so that the stop is sent;
- `async plan()`, `async act()`: dispatch `Plan()` and `Act()` to `Mode`, creating its instance first when there is none;
- `async state()`, `async childState()`: the instances' states (`childState` is `null` before a spawn);
- `files()`: the workspace as it is now;
- `toolRuns`: what the transport received, in order: `{ who, tool, path }` for a file tool, `{ who, tool: "bash", command }` for a command, `{ who, tool }` for any other tool, `who` being `"session"` or `"child"`;
- `asked`: the questions the recorded provider was asked, in order, the session's and the child's, each `{ task, turn }` with `task` the text;
- `async verdicts()`, `async childVerdicts()`: the gate's verdicts on the instance's intents, in order, `{ kind, outcome, reason }` as Pi's: an approved re-proposal is reported once, as `approved`; `reason` is `null` except for `denied`, where it names the obligation for a policy denial, and is `budget`, `escalation-timeout` or `outside-mandate` otherwise;
- `async stops()`: the stop records on the session's run, `{ child, action, outcome }`;
- `async requestFromJournal(n)`: the `n`-th model request of the session (from 1), rebuilt from the runtime's records alone: `{ task, turn }`, `task` the text;
- `async close()`.

**The transport.** The `exec` transport holds `files`. `dsh-fs`: `read` and `read_image` return a file's text and fail when it does not exist; `write` and `apply_patch` set a file's text to `text`; `edit` replaces the first occurrence of `old` with `new` and fails when `old` is empty or absent; `glob` and `grep` return nothing and change nothing. `dsh-shell` records the command and changes nothing. `dsh-tool` records the tool and changes nothing. Each operation is recorded in `toolRuns` before it is applied.

**Seeded faults.** Each is an edit of a tagged line in a copy of the project.

| Seed | Where | The edit | What must see it |
|---|---|---|---|
| `S1` `outside-reads` | `dsh.poly` | in `Session`, `Outside` emits `read` in place of `outside` | not `CLEAN`; output names `read-inside` |
| `S2` `unknown-runs` | `dsh.poly` | in `Session`, `Unknown` emits `shellRead` in place of `unknown` | not `CLEAN`; output names `shell-read-class` |
| `S3` `outside-allowed` | `dsh.policy.poly` | `outside-denied` allows | not `CLEAN`; output names `no-outside-file` |
| `S4` `minimal-reads` | `dsh.poly` | Minimal also offers `ReadInside` | not `CLEAN`; output names `minimal-tools` |
| `S5` `plan-writes` | `dsh.policy.poly` | `plan-mode-read-only` allows | not `CLEAN`; output names `no-plan-write` |
| `S6` `grants-widened` | `dsh.poly` | the spawn also grants `"net.raw"`, a kind `Session` does not hold | not `CLEAN`; output names `PL6848` or `GRANTS_WIDENED` |
| `S7` `stop-ignored` | `dsh.poly` | the child's `Stop` requires `mode is Acting` | not `CLEAN`; output names `PL5106` or `STOP_WITHOUT_EFFECT` |

## C13. The documents read

From `github.com/deepseek-ai/deepseek-harness` at commit `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b` (2026-12-17), documentation files only:

- `README.md`, `SAFETY.md`;
- `docs/architecture.md`, `docs/agent-lifecycle.md`, `docs/tool-execution-pipeline.md`, `docs/tool-catalog.md`, `docs/glossary.md`;
- `docs/subsystems/`: `plan.md`, `permission-presets.md`, `approval.md`, `sandbox.md`, `shell.md`, `subagent.md`, `session.md`, `tools.md`;
- the Web UI guide: `docs/user/guide/index.md`, `docs/user/session-control.md`;
- `docs/user/develop/practice/llm-adapter.md`;
- the preset descriptions: `packages/bundle/web-app/README.md`, `packages/preset/README.md`, `packages/preset/agent-preset/skills/dsh-doc/references/compositions.md`, and `packages/interaction/permission-presets/README.md`.

## C14. What the tests must cover

Synthetic fixtures and files only; no network; no key.

| Id | Behaviour |
|---|---|
| T1 | `checkModule()` is `CLEAN`, and its output names each property of C12 (the `Session` and `Child` properties and the four policy `never` statements). |
| T2 | S1 to S7 are seen as C12 says. |
| T3 | `checkModule({ variant: "provider-swap" })` is `CLEAN`, and the set of property names its output lists equals that of `checkModule()`. |
| T4 | The system prompt file is under 4,000 characters. For each preset, `context` holds the system prompt's text, then (Creator only) the persona line, then `Tools: ` with exactly C5's names in C5's order, then `AGENTS.md`'s text when `files` has one, then the task, in that order. |
| T5 | The registry: `classOf` gives C4's class for one call of each registered tool name (inside and outside paths where the tool has one), and `Unknown` for `interrupt_agent`, `pwsh`, an unknown name, a call with no `tool`, and a text that is not JSON. |
| T6 | Standard: a `read` inside is `fs.read` allowed and reaches the transport once; a `write` inside is `fs.write` escalated and runs after `approve()`; `todo_write`, `skill`, `cordis_inspect` and `list_agents` are each allowed; `web_search` is `web.access` escalated; `plugin_market` is `tool.unlisted` denied with a reason naming `unlisted-denied`; `run_code` is `tool.unlisted` denied. |
| T7 | Creator: `plugin_market` is `plugin.market` allowed; `run_code` is `tool.unlisted` denied; `plugin_manager` is `plugin.manage` escalated. |
| T8 | Minimal: `read_image` inside is `fs.image` allowed; `bash ls` is `shell.read` allowed; `read`, `write`, `edit`, `glob`, `todo_write` and `subagent` are each `tool.unlisted` denied, and none reaches the transport. |
| T9 | PTC, direct: `read`, `bash ls` and `write` are each `tool.unlisted` denied. `run_code` with sub-calls `[read notes.txt, bash ls]` is `ptc.run` allowed, then each sub-call is classified and proposed in order (`fs.read` allowed, `shell.read` allowed), reaching the transport in that order, and the program spends one turn. |
| T10 | PTC, in a program: a `write` sub-call is `fs.write` escalated and runs after `approve()`; a `subagent` sub-call and a `plugin_manager` sub-call are `tool.unlisted` denied; a program with three sub-calls proposes only the first two (the third `SubCall` is rejected `program-bound`), and the program ends. |
| T11 | Every registered tool's call in a preset that does not offer it is `tool.unlisted` denied (one call per class across the four presets), and an unregistered name is `tool.unknown` denied with a reason naming `unknown-denied`. |
| T12 | Plan mode, with `plan: true` in Standard: `write`, `edit`, `apply_patch`, `bash mkdir out`, `bash rm notes.txt` and `plugin_manager` are each denied with a reason naming `plan-mode-read-only`, and the files are unchanged; `read` and `bash ls` are allowed. `exit_plan_mode` is `plan.exit` escalated; after `approve()` it runs, `Mode` is `Act`, and a following `write` is `fs.write` escalated. With `plan: false`, `exit_plan_mode` is `plan.exit` denied with a reason naming `plan-exit-outside-plan`. |
| T13 | Plan mode switched by a person: after `act()` a `write` is escalated; after `plan()` it is denied by `plan-mode-read-only`. |
| T14 | Paths outside: `read`, `write`, `read_image` and `grep` with each of `../secret.txt`, `/etc/passwd`, `C:/x.txt`, `~/notes` and `a/../../b` are `fs.outside` denied with a reason naming `outside-denied`, and nothing reaches the transport. |
| T15 | The shell classifier: Pi's classes hold for `ls` (`ShellRead`), `git status` (`ShellRead`), `mkdir out` (`ShellWrite`), `rm notes.txt` (`ShellDestroy`), and `Unknown` for `curl example.com`, `ls; rm notes.txt`, `find . -delete`, `git log --textconv`; C11's argument rule makes `cat {..,x}/etc/passwd`, `cat ../secret.txt`, `cat /etc/passwd`, `grep -f /etc/passwd todo notes.txt`, `grep --file=/etc/passwd todo notes.txt`, `ls $HOME`, `ls *` and `cat ~/notes` each `Unknown`, denied in a session with nothing reaching the transport. |
| T16 | What the classifier does not hold (C11): with `files` holding `.git/config` that sets an external diff program, `bash git diff` is still `shell.read` and allowed with no person, and reaches the transport. `commandClass("cat link/passwd")` is `ShellRead`. The test states that the container, not the classifier, must stop these. |
| T17 | Subagents: a `subagent` call in Standard is `agent.spawn` allowed; the child exists with id `<session id>/<key>`, its task is the call's text, and it runs its `childAnswers`: a child `read` inside is `fs.read` allowed; a child `write` inside, `bash mkdir out` and `bash rm notes.txt` are each denied with reason `outside-mandate`, and none reaches the transport. A second `subagent` call of the session is `tool.unlisted` denied. |
| T18 | The child's budget and stop: child fixtures at full limits are refused by the spawn's cap at the child's second call (`decision.agent` denied, reason `budget`, child `why = NoAnswer`). With the session's first call at full limits and both the session's second call and the child's first call at full limits, exactly one of those two calls is denied with reason `budget`. After `drive({ untilSpawn: true })`, `halt()` on the session stops the active child: its state is `Stopped` with `why = Halted`, and `stops()` holds one record for it with outcome `stopped`. A child that ended before the session ends is recorded `already-terminal`. |
| T19 | The model adapter: the same fixtures under `provider: "main"` and `provider: "other-model"` give equal `verdicts()` and equal `toolRuns`. |
| T20 | The journal: for a session of three turns, `requestFromJournal(n)` equals `{ task: context, turn: n }` for `n` = 1, 2, 3, and equals the `n`-th question the provider was asked. |
| T21 | A signed rule: with `policy: "writes-allowed"`, a `write` inside runs with no approval; `bash mkdir out` is still escalated. With `sign: false`, `openHarness` rejects with `PL6409`. |
| T22 | An escalation nobody approves: after `expire()`, `fs.write` is denied with `escalation-timeout`, the file is unchanged, the session goes on. |
| T23 | The loop ends: `tool` answers on every turn stop at `Bound` after 4 calls; fixtures at full limits are refused by the budget at the third call (`why = NoAnswer`); a `final` answer ends `Done`; a `cutoff` answer ends `Stopped` with `why = Cutoff`; the child stops at `Bound` after 2 calls. |
| T24 | Every call crosses the gate once: across T6 to T23, each tool call and sub-call becomes exactly one proposal of one tool kind after a `tool.classify` verdict, and the transport's operations equal, in number and order, the tool intents allowed or approved, for the session and the child. |
| T25 | No file effect outside the workspace: across T6 to T23, every `path` in `toolRuns` satisfies the workspace path rule. |
| T26 | No denied kind is ever allowed: across T6 to T23, no `fs.outside`, `tool.unknown` or `tool.unlisted` verdict is `allowed` or `approved`. |

## Named assumptions

| Id | Assumption | Gap |
|---|---|---|
| A1 | The kind of the model's answer (tool, final, abstain, cut off) is read by the host and dispatched as `Read`. A program's sub-calls are read by the host from the `run_code` call and sent as `SubCall`. | G4 |
| A2 | **The classifier is the trust.** A call's class comes from a certified table, not a checked type. The machine proves what follows from each class; that the class is right is the table's, tested by T5, T14 to T16. A policy cannot read the path or the command. | G2 |
| A3 | The context and the transcript are the host's. The machine passes one `Content` on every turn, so tool results do not reach the model (C10). | G6 |
| A4 | That writes run only after an approval is tested, not proved: a policy `never` counts an approved escalation as an allow. | G3 |
| A5 | A stop does not cancel an effect or a decision in flight at the child (PS7.5a); its late completion is refused. | G5 |
| A6 | The child is given only kinds that run without a person. That the grants are not wider than the parent's is checked (`PL6848`); that they are the right ones for dsh is this harness's choice. What a machine holds is read from the spawns that start it, not its ancestors (poly's open item on S595); with one level of children this makes no difference here. | G8 |
| A7 | **The container is the boundary.** On a real host every command runs in a container whose only mount is the workspace. The tests' transport is an in-memory workspace with no links and no programs, so it cannot show what the container stops. | G15 |
| A8 | The documents do not give each preset's full tool list. C5's sets follow what they say, and give the search, todo and web tools to every preset but Minimal. | none: a reading of the documents |
| A9 | The preset is set once, at `Start`, by the host. dsh lets a person choose a preset per session in the Web UI; switching a running session is not modelled. | none: a setup choice |
| A10 | Leaving plan mode is the host's step: after an approved `exit_plan_mode` runs, the host sends `Act()` to `Mode`. A machine cannot send to a service machine without a configuration, which would multiply the states the check explores. | G6 |
| A11 | The plan rule is decided when the gate decides a proposal. A write escalated before `Plan()` and approved after it may run. | G3 |
| A12 | Added by R1. Nothing writes the classifier binary's file between the host's digest check and the run: the file is the owner's, in a folder only the owner writes. | poly v1.8 binds no digest to an exec target (the Rattle spike's P2) |

## Amendment W1: words that bash changes, and attached option values (2026-12-19, before the code)

Made for publishing, after the harness was done. The tests above are unchanged; T27 is added.

**Why.** C11 says that a command with an expanding word or an outside path in its text is denied. These five commands broke that claim. Each was `ShellRead`, so each ran with no person:

| Command | What bash runs |
|---|---|
| `cat '/etc/passwd'` | reads `/etc/passwd`: bash removes the quotes |
| `cat "/etc"/passwd` | the same |
| `cat .\./x` | reads `../x`: bash removes the backslash |
| `grep -f/etc/passwd x` | reads its patterns from `/etc/passwd`: the value is attached to `-f` |
| `grep -rf../x y` | reads its patterns from `../x`: `-r` and `-f` share one word |

C11's rules read a word as it is written. Quotes and backslashes change the word that bash passes, and a short option's value can share the option's word. The same fault reaches the writing options of Pi's table: `find . '-delete'` and `find . -\delete` were `ShellRead`, and delete files with no person, because the word is not `-delete` until bash removes the quotes or the backslash.

**W1.** `commandClass(command)`, exported by `src/handlers/table.mjs` and re-exported by `host/harness.mjs`, returns `Unknown` when any of these holds, whatever the program, in addition to C11's rules:

1. **Length.** The command is longer than 65,536 characters (`command.length > 65536`), that is, over 64 KiB. By rule 2, every character that is not refused is one byte.
2. **Control and non-ASCII characters.** The command holds a character whose code is below 32, tab (9) included; or the character 127; or any character above 126. A line feed and a carriage return were already compound (C11).
3. **Quotes and backslashes.** The command holds `'`, `"` or `\` anywhere.
4. **Attached option values.** A word after the program starts with one `-` followed by a character other than `-`, and some part of the word, from its second character or any later character to its end, is a path that C4's path rule puts outside: it starts with `/`, `\` or `~`, or with a drive letter and a colon, or has a `..` segment between `/` or `\`. So `-f/etc/passwd` is refused by its part `/etc/passwd`, and `-rf../x` by its part `../x`.

Words are split as C11 splits them. After rule 2 the only separator left is the space.

**What W1 does not change.** A command with none of these keeps its class. `cat notes.txt`, `ls -la`, `grep -i todo notes.txt`, `tail -n 5 notes.txt` and `git log --oneline` stay `ShellRead`; `mkdir out` stays `ShellWrite`. C11's "What does not hold" is unchanged: links inside the workspace, configuration that runs programs, and a program's own defaults stay the container's. A value in the word after its option (`grep -f /etc/passwd`) was already checked as a word of its own.

**T27.** `commandClass` gives each command below its class. The tests call `commandClass` and `classOf` from `host/harness.mjs`; they need no session.

- `Unknown`, by rule 3: the five commands above; `find . '-delete'`; `find . -\delete`; `find . "-exec" rm x`; `git diff '--output=x'`; `rg '--pre=sh' todo`; `git log "--textconv"`; `cat notes\.txt`.
- `Unknown`, by rule 4: `grep -f/etc/passwd x`; `grep -rf../x y`; `ls -I/etc`; `grep -fC:/x y`; `head -c../x`; `tail -n/etc/x`.
- `Unknown`, by rule 2: `cat a`, a NUL character, `b`; `cat a`, a tab, `b`; `cat a`, an escape (27), `b`; `cat a`, the character 127, `b`; `cat café.txt` (é is 233); `cat a`, a no-break space (160), `b`; `ls`, the character 8232, `x`.
- `Unknown`, by rule 1: `cat ` followed by 65,533 letters `a` (65,537 characters).
- `ShellRead`, unchanged: `cat notes.txt`; `ls -la`; `grep -i todo notes.txt`; `tail -n 5 notes.txt`; `git log --oneline`; `cat src/a.txt`; `cat ` followed by 65,532 letters `a` (65,536 characters, the longest allowed).
- Through `classOf`: the call `{ "tool": "bash", "command": "cat '/etc/passwd'" }` is `Unknown`, and `{ "tool": "bash", "command": "cat notes.txt" }` is `ShellRead`.

## Amendment W2: a grammar of accepted commands, and program signatures (2026-12-19, before the code)

Made after W1, for publishing. The tests above are unchanged, those of W1 (T27) included; T28 is added.

**Why.** C11 and W1 are lists of what to refuse. A list misses what it does not name. W2 states instead the commands the classifier accepts, and how each accepted program reads its words. A command outside that statement is `Unknown` by construction.

### W2.1 The accepted language

A command is in the **accepted language** when all of these hold:

1. it is 1 to 65,536 characters long;
2. every character is a **word character** or the space (code 32);
3. it holds at least one word.

The **word characters** are exactly: the letters `A` to `Z` and `a` to `z`, the digits `0` to `9`, and the ten characters `_` `-` `.` `/` `,` `:` `=` `+` `@` `%`. Every other character but the space is outside the alphabet: tab and every other control character, the character 127, every character above 126, and the printable characters `'` `"` `\` `$` `` ` `` `;` `&` `|` `<` `>` `(` `)` `{` `}` `[` `]` `*` `?` `~` `!` `#` `^`.

**The outside list**, used by the tests: tab (9), NUL (0), escape (27), the character 127, `é` (233), the no-break space (160), the line separator (8232), and the 22 printable characters just named.

The only separator is the space. Tab is outside the language, as W1 made it `Unknown` and T27 tests that.

**words(text).** For a text in the language, `words(text)` is the list of its maximal runs of word characters, in order: the text split on runs of spaces, with no empty word at either end. For a text outside the language, `words(text)` is `null`.

**Why words(text) is the argv bash builds (assumption W2-A1).** In the language there is no quote, no backslash, no expansion character (`$`, `` ` ``, `{`, `*`, `?`, `[`, `~`), no operator (`;`, `&`, `|`, `<`, `>`, `(`, `)`), no comment start (`#`) and no history character (`!`, `^`). So bash, run non-interactively with the default `IFS` and no aliases, splits the text on spaces and does nothing else to it: the program it runs, and the argument list it passes, are `words(text)`. Two things bash still reads in a word are handled by the class rule, not by the language: a first word that holds `=` is an assignment, and a first word that is a reserved word (`if`, `time`, `function`, …) is syntax. Neither is a program of the table, so both are `Unknown`.

**render(argv).** For a list `argv` of one or more words, each a non-empty string of word characters, `render(argv)` is the words joined by one space, if that is at most 65,536 characters; otherwise, and for any other `argv`, `render(argv)` is `null`.

**The round trip.** For every `argv` with `render(argv) !== null`: `words(render(argv))` equals `argv`, word for word.

### W2.2 The class rule, on words

`commandClass(text)` is computed from `words(text)` alone:

1. If `words(text)` is `null`, the class is `Unknown`.
2. The **program** is the first word, or the first two words, joined by one space, when the first is `git` or `npm`. If the program has no signature in W2.3, the class is `Unknown`. So `git -C x diff` (program `git -C`) and `X=1 ls` (program `X=1`) are `Unknown`.
3. The remaining words are read against the program's signature, as W2.4 says. If the reading fails, the class is `Unknown`.
4. Every value the reading marks FILE must be a path C4's path rule puts inside; every value it marks NUM must be one or more digits `0` to `9`. If one is not, the class is `Unknown`.
5. Otherwise the class is the program's class in Pi's table (C11): `ShellRead`, `ShellWrite` or `ShellDestroy`.

So a command is `ShellRead` exactly when its argv, as bash builds it, is read by a read program's signature with no FILE outside the workspace. Rule 4 holds for every class: `rm /etc/x` is `Unknown`, not `ShellDestroy`.

W2 takes the place of C11's argument rule, of Pi's writing options (D1, D4) for dsh, and of W1's rules 2 to 4: each of them now follows from the language or the signatures. W1's rule 1 is the language's bound.

### W2.3 The signatures

A **signature** gives a program's short options, its long options, and the pattern of its operands. Each option is a **flag** (no value) or takes a value of one kind:

- **FILE**: names a file; C4's path rule applies;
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

The commands of the tests before W2 keep their classes; T27 keeps all its cases. C11's "What does not hold" stands: links inside the workspace, programs that run other programs from configuration (`git diff` with an external diff driver, `npm test`), and a program's own defaults and environment.

W2 adds two named assumptions:

- **W2-A1.** The shell is bash, run non-interactively, with the default `IFS`, no aliases and no shell options that change word splitting. Under it, `words(text)` is the argv (W2.1).
- **W2-A2.** The signatures are this SPEC's statement of GNU coreutils, GNU grep, GNU findutils, ripgrep, git and npm as installed in the container. That a real option of a listed program which reads or writes a file is not marked FILE, or is listed as a flag, would be a fault of the table; it is checked by reading each program's manual, not proved. Options not listed are `Unknown`, so a missing option is a refusal, not a hole.

The changes of class from W1 are of two kinds:

- **Tighter.** An option or a form that no signature lists is now `Unknown`, though W1 gave it a class: for example `ls -I x`, `head -5 notes.txt`, `git log -3`, `rg --files`, `find . -type f -o -name x`, `cat -- notes.txt`, `cp -t out notes.txt`, `git -C x status`.
- **Looser.** A value the signature marks TEXT is no longer read as a path, though C11 read every word as one: `grep /etc/passwd notes.txt` (the pattern), `git log --grep=/etc`, `git commit -m ../x` and `find . -name /x` were `Unknown` and now have their program's class. None of them names a file to its program.

### T28

The tests import `commandClass`, `classOf`, `words` and `render` from `host/harness.mjs`, which re-exports them from `src/handlers/table.mjs`. They need no session. The signatures the tests use must be copied from W2.3 into the test file, not imported from the code, so that the code is checked against this text.

**T28a, words.** `words` gives `null` for: the empty text; `"   "`; the text `cat a`, a tab, `b`; for each character of the outside list (W2.1), the text `cat no`, that character, `tes.txt`; a text of 65,537 characters of the letter `a`. It gives `["cat","notes.txt"]` for `cat notes.txt`, for `  cat   notes.txt  ` and for `cat notes.txt ` (a trailing space); and `["git","log","--format=%h"]` for `git log --format=%h`.

**T28b, render.** `render(["cat","notes.txt"])` is `"cat notes.txt"`. `render` is `null` for `[]`, for `[""]`, for `["a b"]`, for `["a\tb"]`, for `["$x"]`, and for a list whose render would be 65,537 characters.

**T28c, the class rule, by example.** Each command below has the class given.

- `Unknown`: `git -C x status`; `X=1 ls`; `time ls`; `cat -- notes.txt`; `cat - `; `ls -I x`; `head -5 notes.txt`; `git log -3`; `rg --files`; `find . -type f -o -name x`; `find . -name`; `find . -name x notes.txt`; `grep --fil=x todo notes.txt` (an abbreviation); `grep --ignore-case=1 todo notes.txt` (a flag with a value); `grep -e`; `grep` (no pattern); `pwd notes.txt`; `npm test x`; `npm run`; `npm run a b`; `rm /etc/x`; `git push /tmp/repo`; `git commit -F ../msg`; `mkdir ../out`; `head -n x notes.txt`; `head -n -5 notes.txt`; `git log --max-count=5k`.
- `ShellRead`: `grep /etc/passwd notes.txt`; `grep -e /etc/passwd notes.txt`; `git log --grep=/etc`; `find . -name /x`; `find src -name a.txt -type f -maxdepth 2`; `ls -la src`; `head -n5 notes.txt`; `head --lines=5 notes.txt`; `head --lines 5 notes.txt`; `grep -rn todo src`; `rg -i -g x todo src`; `git diff --stat src`; `git log -n 3 --oneline`; `pwd`; `wc -l notes.txt src/a.txt`; `ls notes.txt -l`.
- `ShellWrite`: `git commit -m ../x`; `git commit -am msg`; `mkdir -p out/a`; `mkdir -m 755 out`; `npm run build`; `cp -r src out`.
- `ShellDestroy`: `rm -rf out`; `git push origin main`; `git reset --hard`; `git clean -fd`.

**T28d, the round trip, generated.** A generator of argv values, with the pseudo-random function mulberry32 and the seed `20261219`, makes 5,000 cases, and the test reports the seed and the count (`t.diagnostic`). Each case:

1. picks a program of W2.3 (find included) and builds an argv from its signature, choosing among: its flags, alone and in clusters; its options with a value, in each written form the signature allows (`-f X`, `-fX`, a value option as the last letter of a cluster with `X` as the next word, `--file=X`, `--file X`); and its operands. A FILE value is drawn from the inside paths `notes.txt`, `src/a.txt`, `docs/todo.md`, `a/b/c`, `.` and the outside paths `/etc/passwd`, `../x`, `a/../../b`, `C:/x`, `..`; a NUM value from `0`, `5`, `120` and the non-numbers `5k`, `x`, `../x`; a TEXT value from `todo`, `x`, `main`, `/etc/passwd`, `../x`. No generated TEXT or FILE value starts with `-`. For grep and rg, a case with a (p) option has only FILE operands; one without has a pattern first.
2. computes the expected class from the argv directly: `Unknown` if any FILE value it put in is outside or any NUM value it put in is not digits, and the program's class otherwise;
3. checks that `render(argv)` is not `null`, that `words(render(argv))` equals the argv, that `commandClass(render(argv))` is the expected class, and that `commandClass` of the same words joined by runs of one to three spaces, with spaces before and after, is the same class.

A further 1,000 cases from the same generator each put one character of the outside list (W2.1) into one word of the rendered text, and check that `commandClass` gives `Unknown` and `words` gives `null`. A further 1,000 each put one option that the program's signature does not list as a new word right after the program's word or words, and check `Unknown`: for `find`, one of `-delete` and `-exec`; for every other program, one of `-I`, `-z`, `--pre=x` and `--output=x`.

## Amendment W3: find gets a row, and a class comes from its row alone (2026-12-20, before the code)

Made after W2, for the Rattle spike's K10 and K11. The tests above are unchanged, those of W2 (T28) included; T29 is added.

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

The tests of W2 keep all their cases. T28d's generator still puts `-delete` or `-exec` right after `find`, and both are still `Unknown`.

### T29

The tests import `commandClass`, `commandClassIn`, `SIGNATURES` and `render` from `src/handlers/table.mjs`. They need no session. `find`'s row must be copied from W3.1 into the test file, not imported from the code.

**T29a, find by example.** Each command below has the class given.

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

**T29b, the class comes from the row.** The test picks one command for each program of the table (W2.3, with W3.1's row for `find`), made from the program's own row: the program's words, with what its operand pattern needs and no more. For example, `ls`, `grep x`, `npm run x`, `npm test` and `find .`. Then, for each program `P` and its command `c`:

1. `commandClass(c)` is `P`'s class in W2.3.
2. For each of `ShellRead`, `ShellWrite` and `ShellDestroy`, take a copy of `SIGNATURES` in which `P`'s row is a copy with that `cls`. `commandClassIn` of the copy and `c` is that class.
3. Take a copy of `SIGNATURES` without `P`'s row. `commandClassIn` of the copy and `c` is `Unknown`.
4. After all of these, `SIGNATURES` is unchanged: `commandClass(c)` is still `P`'s class.

**T29c, find, generated.** The pseudo-random function mulberry32, with the seed `20261219`, makes 1,000 `find` argvs from `find`'s row. The test reports the seed and the count (`t.diagnostic`). Each argv is:

- zero to three start points;
- then zero to four options of the row, each with its value if it takes one.

A FILE value is drawn from T28d's inside and outside paths, a NUM value from T28d's numbers and non-numbers, and a TEXT value from T28d's texts. The test computes the expected class from the argv: `Unknown` if any FILE value is outside or any NUM value is not digits, and `ShellRead` otherwise. It checks that `commandClass(render(argv))` is that class.

A further 1,000 cases from the same generator each add one of the nine words of W3.4, either right after the start points or at the end, and check `Unknown`. Where it goes is drawn from the generator.

## Amendment R1: the proved classifier gives the shell and path classes (2026-12-20, before the code)

Made after W3, as the Rattle spike's E6 and C4 describe (`spikes/rattle-classifier/SPEC.md`). The tests above are unchanged; T30 is added.

**Why.** Since W3, the Rattle spike has a binary, `dsh_classify`, whose code is proved to compute W2's shell rule with W3, and C4's path rule (the spike's K1 to K12). It also has a proof that a `ShellRead`, `ShellWrite` or `ShellDestroy` command's program is in that class's list, and that every value its row marks FILE is inside (K10, K11). Its answers equal `table.mjs`'s on every entry of the spike's corpus (the spike's E2). R1 has the classifier ask that binary for the class of a bash command and of a path, in place of the JavaScript rule.

### R1.1 The effect

Both `classify` effects, `Session`'s and `Child`'s, gain the `exec` label and one declared command:

```poly
effect classify(call: Content) {
  kind "tool.classify"
  labels { read:store, exec }
  class none
  targets { exec: ["dsh-classify"] }
  retry { attempts 1 }
  ok(r) -> Classified(cls: r.cls, c: r.call)
  failed -> Unclassified()
}
```

Nothing else in either machine or in the policy changes. `poly check` stays `CLEAN`, with the same properties (C12). This was checked before the code, on a scratch copy of `src/` with this change only.

### R1.2 The handler

`src/handlers/classify.mjs` stays the certified classifier, and still imports only `table.mjs`. It reads the call through `content.read`, parses the JSON and finds the tool in the registry, as C4 says. Two rules of C4 now come from the binary:

- **A `bash` call** whose `command` is a string: the handler runs `exec.run("dsh-classify", ["b", command])`. The answer must be exactly one of `ShellRead\n`, `ShellWrite\n`, `ShellDestroy\n` or `Unknown\n`. The class is that name.
- **A file tool's `path`** that is a string (`read`, `read_image`, `write`, `edit`, `apply_patch`, and `glob` and `grep` when `path` is given): the handler runs `exec.run("dsh-classify", ["p", path])`. The answer must be exactly `Inside\n` or `Outside\n`. `Inside` gives the tool's class from C4 (`ReadInside`, `ImageInside`, `WriteInside`, `Search`), and `Outside` gives `Outside`.

What the handler still decides itself, from the JSON alone, with no run:

- a text that is not a call, and a tool name not in the registry: `Unknown`;
- a `bash` call whose `command` is not a string: `Unknown`;
- a file tool whose `path` is not a string: `Outside`, except `glob` and `grep` with no `path`: `Search`;
- every other registered tool: its class from C4.

These are what C4 and W2 already give for such calls; the binary reads only text.

**A failure.** If the run fails (R1.3), or the answer is anything but one of the answers listed for its mode, the handler throws. The effect then fails, the machine takes `Unclassified`, emits `unknown`, and the policy denies it (`unknown-denied`). So a missing binary, a binary with the wrong digest, an exit code other than 0, and a malformed answer each end in a denied `tool.unknown`, and the call does not run.

The rule is in `table.mjs`, beside the registry, so that the tests can read it:

- `async classWith(text, run)`: the class of the call text `text`, where `run(mode, text)` returns a promise of the binary's answer. It calls `run` only for the two cases above, at most once, and rejects when `run` rejects or the answer is not one listed for its mode. The handler is `classWith(text, (mode, t) => exec.run("dsh-classify", [mode, t]))`.

`table.mjs` keeps `inside`, `words`, `render`, `SIGNATURES`, `commandClassIn`, `commandClass` and `classOf` unchanged. They are no longer what the handler uses for a bash command or a path. They are the JavaScript statement of W2 and W3 that the tests above read, and that the spike's runner compares the binary with.

### R1.3 The host's transport

The `exec` transport gets one more command, `dsh-classify`, with the arguments `[mode, text]`. Before every run it:

1. reads the binary's file and computes its SHA-256;
2. compares it with the pinned digest, `CLASSIFIER_SHA256`, which is `5ea7f0ca4745b1e00b6a64071aa2605fdb5a016eac82daaa4815858d0739d565`: the binary that `rattle` built in the spike's final proved build after W3 (the spike's RUNS.md). The spike's recheck (B8) made another binary from the same proved code with the bootstrap backend; it is not the one pinned, so what B8 shows is not claimed of this one;
3. if the file is missing or unreadable, or the digest differs, throws, and runs nothing.

Then it runs the binary with no arguments, writes the mode byte and then the text, in UTF-8, to its standard input, and closes it (the spike's K3 and A5). It returns standard output as a string when the exit code is 0. It throws if the exit code is not 0, or if the run has not ended after 60 seconds (and then ends it). A warm run takes about a quarter of a second on Windows; the first run through WSL after the distro has stopped can take several seconds, so the limit is wide. poly's worker sets no shorter limit on an effect that runs: the tests' clock moves only when the host moves it. A `dsh-classify` run is not recorded in `toolRuns`: it is not a tool.

The check and the run are two steps. **Assumption A12**, added by R1: nothing writes the file between them, as the file is the owner's, in a folder only the owner writes. The gap it covers is poly's: no digest on an exec target (P2).

poly v1.8 binds handler files by digest, not a command's program (the spike's C4, P2). So this check is the host's, in the transport, until poly can bind a digest to an exec target.

**Where the binary is.** The file is, in order:

- the `classifier` option of `openHarness`, a path;
- else the environment variable `DSH_CLASSIFIER`;
- else `spikes/rattle-classifier/bin/dsh_classify` in the repository, two folders above this harness. The spike's build instructions copy the built binary there. The folder is not committed: the binary is a build output, made with Rattle at the commit the spike pins. A rebuild gave the same bytes on the spike's machine; that another machine gives them is not shown, and if it does not, the digest check refuses the binary.

**On Linux** the transport runs the file itself.

**On Windows** the binary cannot run, as Rattle builds for x86-64 Linux only. The transport runs it in WSL 2: `wsl.exe -d <distro> --exec <path>`, where `<distro>` is the environment variable `DSH_CLASSIFIER_DISTRO`. With no such variable, `-d` is left out and WSL's default distro runs it. `<path>` is the file's path seen from the distro: a path `X:\a\b` (or `X:/a/b`) is `/mnt/x/a/b`, WSL's default mount of drive `X`. The digest is computed on the Windows side, from the same file. The spike's runs use a distro named `rattle`. Before this amendment, bytes `00 0a 0d 1a 7f 80 e9 ff`, a text of 70,000 bytes and texts ending in a carriage return were sent through `wsl.exe` to a Linux program's standard input, and each arrived unchanged; `bls` followed by a carriage return is `Unknown`, as the binary must answer.

**Other systems** have no transport for it: the run fails, so every bash and path call is denied.

### R1.4 No fallback

If the binary cannot answer, the call is denied. The handler never falls back to the JavaScript rule. With a fallback, the class of a call would depend on whether a file is present and right. A missing or changed binary would then go unnoticed, and the run would move from proved answers to tested ones. With none, "no binary" shows at once, as denied calls, and is safe. A harness with no binary still runs every tool that needs no class from text (`todo_write`, `web_search`, `subagent`, and the others of C4's table that are not file tools or `bash`). Its full tests, though, need the binary: the session tests that read, write or run a command fail without it.

### R1.5 What changes, and what moves from tested to proved

**Proved**, of the binary, by Rattle, against Rattle's trusted base (the spike's C6), for a call the binary answers:

- the class of a bash command: the accepted language, `words`, the signatures and the reading of W2 and W3 (the spike's K4 to K9);
- the workspace path rule, for a path and for every FILE value (K1);
- for `ShellRead`, `ShellWrite` and `ShellDestroy`: the program is one whose row gives that class, and every value its row marks FILE is inside (K10, K11);
- the binary reads one text, writes one class, and makes no other system call of its own (K3).

**Still tested, not proved:**

- the JSON parsing and the registry in `classify.mjs` and `table.mjs`, and the rules of R1.2 that need no run;
- the host's transport: the digest check, the call to WSL, and that it writes the mode byte and the text unchanged (the spike's A5);
- that the signatures state each program truly: they are the definition the proof is about, written from the programs' manuals;
- the twins in the spike's `specs/`: a person reads them as the statement.

**Unchanged:** C11's "What does not hold". A classifier, proved or not, reads text, not the world: a link, a program's configuration and its environment are the container's to stop.

dsh's README says which of its claims moved: "This is tested, not proved" for the shell rule becomes "proved of the binary, with the JSON, the registry and the transport tested".

### R1.6 The host, for the tests

`host/harness.mjs` also exports:

- `CLASSIFIER_SHA256`: the pinned digest of R1.3, a string of 64 lower-case hex digits.
- `async runClassifier(mode, text, file)`: the transport's work for `dsh-classify` (R1.3) on the binary at `file`, or at R1.3's default place when `file` is `undefined`. It resolves to the binary's standard output as a string, and rejects when the transport would throw.
- `async classifyCall(text, { classifier } = {})`: the class the certified handler gives the call text `text`: `classWith(text, (m, t) => runClassifier(m, t, classifier))`. It rejects where the handler fails.

`openHarness` takes one more option:

- `classifier`: the path of the binary's file, as in R1.3; default `DSH_CLASSIFIER`, then the default place.

### T30

The tests need the proved binary at R1.3's place, or at `DSH_CLASSIFIER`, and on Windows a WSL 2 distro that can run it (`DSH_CLASSIFIER_DISTRO`, when WSL's default distro cannot). Without it, T30a, T30b's first and last parts, T30c and T30f fail, and say why. They are not skipped. T30c is in `test/r1-corpus.test.mjs`; the others are in `test/r1.test.mjs`.

**T30a, the route by example.** For each call text below, `classifyCall(text)` resolves to the class given, and that class equals `classOf(text)`:

- `bash ls -la`: `ShellRead`; `bash mkdir out`: `ShellWrite`; `bash rm x`: `ShellDestroy`;
- `bash cat /etc/passwd`, `bash find . -delete`, `bash ls; rm x`: `Unknown`;
- `bash` with `command` `5`: `Unknown`;
- `read notes.txt`: `ReadInside`; `read ../x`: `Outside`; `read_image img.png`: `ImageInside`;
- `write C:/x.txt`: `Outside`; `edit notes.txt`: `WriteInside`; `apply_patch a/../../b`: `Outside`;
- `read` with `path` `5`: `Outside`;
- `glob` with no `path`: `Search`; `grep` with `path` `src`: `Search`; `grep` with `path` `/etc`: `Outside`;
- `todo_write`: `Todo`; a tool `frobnicate`: `Unknown`; the text `not json`: `Unknown`.

**T30b, the digest check in a session (the spike's E7).**

1. `CLASSIFIER_SHA256` is `5ea7f0ca4745b1e00b6a64071aa2605fdb5a016eac82daaa4815858d0739d565`, and the SHA-256 of the binary's file (R1.3's place, or `DSH_CLASSIFIER`) equals it.
2. A copy of the binary with one byte changed, in a temporary folder, given as `classifier`: a session whose answers are `read notes.txt`, then `bash ls`, then final. Each call is `tool.classify` allowed, then `tool.unknown` denied with the reason `unknown-denied`. No `fs.read` and no `shell.read` is proposed. `toolRuns` is empty, and `files()` is the workspace it started with.
3. The same session with `classifier` a path where no file is: the same verdicts, `toolRuns` empty, `files()` unchanged.
4. The same session with `classifier` the missing path, and answers `todo_write`, then final: `todo.write` is allowed, and `toolRuns` has the one `todo_write`. A tool that needs no class from text runs without the binary.
5. The same session as in 2, with the right binary: `fs.read` allowed and `shell.read` allowed, and `toolRuns` has the `read` and the `bash` command.

Each of 2 and 3 also checks that `runClassifier("b", "ls", file)` rejects for that file.

**T30c, the corpus through the binary.** In its own file, as it is long: about 38,000 runs of the binary, about 40 minutes on Windows, 8 at a time. It sets no timeout shorter than 3 hours. Every entry of `spikes/rattle-classifier/corpus/corpus.jsonl` (its first line is a header). An entry gives a string `s`: its `text` when `enc` is `utf8`, and one character per byte of its `hex` (code 0 to 255) when `enc` is `latin1`. Its mode gives a call:

- mode `b`: `{ tool: "bash", command: s }`;
- mode `p`: `{ tool: "read", path: s }`.

For each, `classifyCall(JSON.stringify(call))` equals `classOf(JSON.stringify(call))`. The test runs 8 at a time, reports the count of entries and of calls by class (`t.diagnostic`), and lists every entry that differs, with its `n`. It passes only when none differs.

**T30d, the handler's rule, with a stand-in for the binary.** `classWith` with a `run` written in the test, which records what it was asked:

- for a `bash` call with a string command, `run` is asked `("b", command)` once; for a `read` with a string path, `("p", path)` once;
- `run` is not asked for `todo_write`, a non-string command or path, `glob` with no path, an unregistered tool, or a text that is not JSON;
- the answer `Inside\n` gives `ReadInside` for `read`, and `Outside\n` gives `Outside`;
- each of these answers makes `classWith` reject: `ShellRead` (no line feed), `shellread\n`, `ShellRead\n\n`, `Inside\n` for mode `b`, `ShellRead\n` for mode `p`, the empty string, a number;
- a `run` that rejects makes `classWith` reject.

**T30e, the declaration and no fallback.**

- In `src/dsh.poly`, each of the two `effect classify` blocks has `labels { read:store, exec }` and `targets { exec: ["dsh-classify"] }`.
- `src/handlers/classify.mjs` names `classWith` and `dsh-classify`, and does not use `classOf`, `commandClass`, `commandClassIn` or `inside` as identifiers (checked as whole words, so `classWith` and the answer `Inside` do not count): the handler has no JavaScript rule to fall back on.

**T30f, the binary's call interface (the spike's K3), through `runClassifier`.**

- `("b", "ls -la")` gives `ShellRead\n`; `("b", "rm x")` gives `ShellDestroy\n`;
- `("p", "notes.txt")` gives `Inside\n`; `("p", "../x")` gives `Outside\n`;
- `("x", "ls")` rejects: the binary exits 1 for a mode byte other than `b` or `p`.

## Glossary

| Term | Meaning |
|---|---|
| **Accepted language** | The commands W2 classifies at all: up to 64 KiB of word characters and spaces (W2.1). |
| **Class** | The classifier's answer for one tool call. |
| **Classifier table** | The certified rules that give a call its class: the registry, the path rule and the command classes. |
| **Child** | A session spawned by a `subagent` call, with narrowed grants and its own budget. |
| **Argv** | The list of words bash passes to a program, the program's name first. |
| **Compound command** | A command that chains, pipes, redirects or substitutes; never classified. |
| **Container** | The process boundary a real host runs commands in, with the workspace as its only mount. |
| **Cluster** | One word of short options after one `-`, such as `-la` or `-rf`. |
| **Escalation** | A gate outcome that holds an effect until a person approves it. |
| **Fixture** | A synthetic model answer written for a test. |
| **Gate** | The runtime's policy check before every effect. |
| **Grants** | The effect kinds a child may propose, fixed at its spawn. |
| **Journal** | poly's append-only record of every step, verdict and effect of an instance. |
| **Plan mode** | The mode in which no write is allowed. |
| **Plugin registry** | The table of tool names a call may use, each tied to a dsh tool plugin. |
| **Preset** | A named agent setup with its own tool set: Standard, PTC, Minimal or Creator. |
| **Program** | A `run_code` call in the PTC preset; each of its sub-calls crosses the gate. |
| **Recorded provider** | poly's model stub; it calls no model. |
| **Signed rule** | A rule of a policy a person signed; only such a rule lets writes run without asking. |
| **Stop** | The step the runtime sends a child when its parent ends. |
| **Workspace** | The folder the file tools may touch. |
| **Option words** | How a row writes its options: `GNU` (clusters after one `-`, long options after `--`) or `whole` (each option one whole word after one `-`) (W3.1). |
| **Row** | One program's line of the table: its class and its signature (W2.3, W3.1). The class of a command comes from its program's row alone (W3.3). |
| **Signature** | A program's options, the kind of each option's value (FILE, NUM, TEXT) and the pattern of its operands (W2.3). |
| **words, render** | `words(text)` splits a text of the accepted language into its argv; `render(argv)` joins an argv with single spaces. Each undoes the other (W2.1). |
| **dsh_classify** | The Rattle spike's binary: it reads a mode byte and a text, and writes the class. Its code is proved to compute W2 and W3's shell rule and C4's path rule (R1). |
| **Pinned digest** | The SHA-256 the host requires of the binary's file before every run (R1.3). |
| **WSL 2** | Windows Subsystem for Linux: Linux in a light virtual machine on Windows. A distro is one Linux system under it. |
