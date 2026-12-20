# dsh: DeepSeek Harness, checked

Harness 7 of polyness, on poly v1.8.0 with no change to poly. It rebuilds parts of DeepSeek Harness (dsh, `github.com/deepseek-ai/deepseek-harness`, MIT) from its public documentation only. No source file of dsh was opened. The documents read are listed below. The specification is [SPEC.md](SPEC.md). The tests were written from it alone by a separate writer (rule 7a), and the runs are in [TESTRUNS.md](TESTRUNS.md).

It is built on the core loop (`harnesses/core-loop`), as Pi is (`harnesses/pi`): the same session, turn bound, budget and answer reader. A certified classifier sits between the model's answer and the tool. Each tool plugin is its own effect kind, so every call crosses poly's gate once.

It models eight parts of dsh:

1. the loop, with a bound of 4 turns and a budget of 0.25 USD per run;
2. the four presets, Standard, PTC, Minimal and Creator (`cordis`), each with its own tools;
3. the plugin registry: each tool its own effect kind, and an unknown or unoffered tool denied;
4. the model adapter, as a decision bound to a provider at load;
5. plan mode, in which nothing is written;
6. subagents, with narrowed grants, a spawn cap that also counts against the parent's budget, and a stop that reaches the child;
7. the session log, as poly's journal;
8. the shell classifier: Pi's, with a stricter argument rule, answered by a proved binary, and what it does not hold.

## What is here

| Path | What it is |
|---|---|
| `src/dsh.poly` | The machines `Session` (the loop, the presets, programs, the spawn), `Child` (a subagent) and `Mode` (plan mode); the decisions; the classifier effect; one effect per tool kind; the budget. |
| `src/dsh.policy.poly` | The policy of the scope `dsh`: outside paths, unknown tools and unoffered tools denied; nothing written in plan mode; writes, changing commands, plugin installs, web access and leaving plan mode escalated. |
| `src/handlers/table.mjs` | The plugin registry and the classifier table: tool names, the workspace path rule, the command classes and the argument rule, in JavaScript; and `classWith`, the classifier's rule since R1. Bound by digest at admission. |
| `src/handlers/classify.mjs` | The classifier: reads a call, gives its class, and hands the call back. A bash command's class and a path's place come from the proved binary, through `exec.run` (R1). |
| `src/handlers/tools.mjs` | The tool handlers: each runs its one declared command (`dsh-fs`, `dsh-shell` or `dsh-tool`). |
| `src/prices/main.json` | Placeholder prices, the same as Pi's. |
| `src/prompt/system.md` | The system prompt, under 4,000 characters. |
| `host/harness.mjs` | The test host: `poly check`, admission with keys made for the run, the answer reader, program sub-calls, an in-memory workspace in place of the container. |
| `test/` | Six files, by separate writers: three from the SPEC, and `w1.test.mjs`, `w2.test.mjs` and `w3.test.mjs` from amendments W1 to W3. 390 tests, as `node --test` counts them. |

## The gate's rules

| A tool call | Its effect | The gate |
|---|---|---|
| `read`, `read_image` inside the workspace | `fs.read`, `fs.image` | allowed |
| `glob`, `grep` inside | `fs.search` | allowed |
| `write`, `edit`, `apply_patch` inside | `fs.write` | escalated; allowed only under a signed rule |
| any file tool on a path outside | `fs.outside` | denied |
| a read-only command (`ls`, `cat`, `git diff`, …) | `shell.read` | allowed |
| a changing command (`mkdir`, `git commit`, `npm test`, …) | `shell.write` | escalated |
| a destroying command (`rm`, `git push`, …) | `shell.destroy` (irreversible) | escalated |
| a compound command, an unknown program, a writing option, an expanding word or an outside path in a command | `tool.unknown` | denied |
| a tool name the registry does not hold, or a call that cannot be read | `tool.unknown` | denied |
| a registered tool the preset does not offer, or a second `subagent` | `tool.unlisted` | denied |
| `todo_write`, `skill`, `cordis_inspect`, `list_agents` and the other agent controls | their own kinds | allowed |
| `web_search`, `web_fetch` | `web.access` | escalated |
| `plugin_manager` | `plugin.manage` (irreversible) | escalated |
| `plugin_market` (Creator only) | `plugin.market` | allowed |
| `exit_plan_mode` | `plan.exit` | escalated in plan mode, denied outside it |
| `subagent` | `agent.spawn` | allowed; the child runs with narrowed grants |
| `run_code` (PTC only) | `ptc.run` | allowed; each of its first two sub-calls then crosses the gate |
| a write, edit, changing command or plugin install in plan mode | as above | denied |
| a child's write or changing command | as above | denied `outside-mandate`, before any policy |

The presets offer: Standard, every tool but `plugin_market` and `run_code`; Creator, every tool but `run_code`, with a persona line; Minimal, `read_image` and `bash`; PTC, `run_code` only, whose sub-calls may use the file, search, shell, todo, web, skill and inspect tools.

## What is checked, and how

`poly check` on the project is `CLEAN`. It explores:

| Machine | States explored |
|---|---|
| `Session` | 3,218 |
| `Child` | 59 |
| `Mode` | 2 |
| the budget `session` | 96 |

Content is explored by representatives: none and two digests (PS4.1f).

It proves 33 properties by name (v1.8 lists each, S591):

- `Session`, 20: at most 4 model calls on any path (`calls-bounded`); every started session ends, under weak fairness (`ends`); a final answer runs nothing (`final-ends`); a classifier call follows only a tool answer or a sub-call; each tool effect comes only from its class (nine step properties); each preset emits only its tools (`standard-tools`, `creator-tools`, `minimal-tools`, `ptc-direct`, `ptc-program`); a stop has a reason, and `Done` means a final answer.
- `Child`, 2: at most 2 model calls, and a stop has a reason.
- The budget, 7: the cap is fixed, a reservation fits under it, and only a settled call adds to what was spent, at its actual cost.
- The policy, 4 `never` statements over every proposal the program can make: no `fs.outside`, no `tool.unknown`, no `tool.unlisted` is ever allowed, and nothing is written in plan mode.

It also checks the spawn: a grant the parent does not hold is refused (`PL6848`), and a stop that cannot take effect is reported (`PL5106`). Seven seeded faults show the check sees each failure it should (S1 to S7 of the SPEC). A provider swap, the two lines that point the decisions at another provider and price table, is also `CLEAN` with the same properties.

The tests show at run time what the check does not prove: every call becomes one proposal after the classifier; the workspace is reached once per allowed or approved intent; no outside path reaches it; each preset's tools; plan mode; the child's grants, its cap and its stop; the same verdicts under two model names; and each model request rebuilt from the journal alone.

## The shell classifier: what holds and what does not

The programs and their classes are Pi's. How dsh reads a command is its own, and was changed three times after the harness was done. Since R1, a binary proved to follow that reading gives the answer.

**R1: the proved classifier.** The Rattle spike (`spikes/rattle-classifier`) built `dsh_classify`, a binary written in Rattle whose code is proved to compute the rule below: the accepted language, `words`, the signatures, the reading of an argv, the class, and the workspace path rule. It is also proved that a `ShellRead`, `ShellWrite` or `ShellDestroy` command's program has a row of that class, and that every value its row marks as a file is inside the workspace. The classifier now asks it for a bash command's class and a path's place. It still reads the JSON and the registry itself. The host checks the binary's SHA-256 against a pinned value before every run, and on Windows runs it through WSL 2. A missing binary, a wrong digest, a bad exit code or a malformed answer is a failure, and the call is denied as unknown. There is no fallback to the JavaScript rule: a fallback would let a run move from proved answers to tested ones without anyone seeing it.

**W3: every program has a row.** W2 still read `find` by a rule of its own. Now `find` has a row like every other program: its tests and values (`-name` text, `-maxdepth` a count, `-newer` a file, ...) and its starting points, which are files. Its options are read by their whole name, as `find` reads them, and an option the row does not list is `Unknown`, so `-exec`, `-delete` and the other writing and running options are refused by the same rule as any unlisted option. The class of a command comes from its program's row alone (T29). No command's class changed: the old and the new code gave the same class for 1,407,723 commands.

**W2: a grammar, not a list.** The classifier accepts only commands of a small language: up to 64 KiB of letters, digits, `_ - . / , : = + @ %` and spaces. Anything else (a quote, a backslash, `$`, `*`, `;`, a tab, a non-ASCII character, ...) is `Unknown` by construction. In that language bash splits on spaces and changes nothing, so `words(text)` is the argv bash builds. Each program has a signature: its options, whether each option's value is a file, a count or plain text, and what its operands are. The words are read against it the way GNU programs read them (`-rf../x` is `-r`, then `-f` with the file `../x`). A command is `ShellRead`, `ShellWrite` or `ShellDestroy` only if every value its signature marks as a file is inside the workspace. A program or an option with no signature is `Unknown`. `render(argv)` writes an argv back as text, and `words(render(a))` is `a`; a seeded property test checks that and the class of 7,000 generated commands (T28).

**W1: the hole it closed.** The first rule read each word as it is written and refused outside paths and expanding characters. But bash removes quotes and backslashes first, and a short option can carry its value in the same word. So `cat '/etc/passwd'`, `cat "/etc"/passwd`, `cat .\./x`, `grep -f/etc/passwd x` and `grep -rf../x y` were reads, and ran with no person. Quotes also hid Pi's writing options: `find . '-delete'` was a read. W1 refused quotes, backslashes, control and non-ASCII characters and long commands, and checked attached option values (T27). Pi had W1 without the path part (its T21); since its own amendment W2, Pi has this same grammar and these signatures.

What holds: every command crosses the gate once; a command outside the language, a program or option with no signature, and a command whose argv names a file outside the workspace where a signature says file are denied; changing and destroying commands wait for a person. Since R1 this is proved of the binary, by Rattle, against Rattle's trusted base. Still tested, not proved: the JSON and the registry in `classify.mjs` and `table.mjs`, the host's transport (the digest check, the call to WSL, the bytes it writes), and that the binary equals the JavaScript table on the spike's corpus of 38,354 entries (T30c). That each signature states its program truly is not proved either: the signatures are the definition the proof is about.

What does not hold: a text classifier reads the text of a command, not the world it runs in. A symbolic link inside the workspace can lead outside it. `git diff` runs a diff program set in `.git/config`, with no person. `npm test` runs what `package.json` names, and the person sees only `npm test`. A program also reads its own defaults and environment. The signatures are this harness's statement of each program: an option that reads a file but is marked as a flag or as text would be a hole. They were written from the programs' manuals, and are not proved to match them. So the container is the boundary: on a real host every command runs in a container whose only mount is the workspace. dsh's own documents say the same: its sandbox covers file effects only, its enforcement may be partial, and its safety notice asks for a disposable machine, container or dedicated environment. Test T16 runs `git diff` with such a `.git/config` and shows the classifier lets it through.

## What poly could not express

Each is a named assumption of the SPEC, tied to a gap of the plan:

- **The answer's kind and a program's sub-calls are read by the host (A1, G4).** The machine sees a reading and a call, not the model's text. A program is not run by poly: the host reads the `run_code` call and sends its sub-calls.
- **The classifier is the trust (A2, G2).** A v1.8 policy reads no payload field, so it cannot read the path or the command. The class comes from a certified classifier. Since R1 a bash command's class and a path's place come from a binary proved to compute the table's rule; the JSON and the registry are tested, not proved.
- **The context and the transcript are the host's (A3, G6).** The machine passes one task on every turn, so a tool's result does not reach the model, unlike dsh's log.
- **Approval before a write is tested, not proved (A4, G3).** A policy `never` counts an approved escalation as an allow.
- **A stop does not cancel work in flight (A5, G5).** Its late completion is refused.
- **Grants are read from the spawn that starts a machine, not its ancestors (A6, G8).** With one level of children this makes no difference here.
- **The container is outside the model (A7, G15).** The tests use an in-memory workspace with no links and no programs.
- **A machine cannot send to a service machine without a configuration (A10, G6).** So the host, not `Session`, sends `Act()` to `Mode` after `exit_plan_mode` runs.
- **The plan rule is decided when the gate decides (A11, G3).** A write escalated before `Plan()` and approved after it may run.
- **Size.** To keep the check to a few thousand states, the session keeps neither the answer nor the call in its state, a session spawns at most one child, a program runs at most two sub-calls, and a cut-off answer ends the session with no re-prompt.

## Running it

From the repository root, with poly v1.8.0 built at `~/code/poly` (or `POLY_REPO`):

```
node --no-warnings --test harnesses/dsh/test/check.test.mjs harnesses/dsh/test/classifier.test.mjs harnesses/dsh/test/r1.test.mjs harnesses/dsh/test/runtime.test.mjs harnesses/dsh/test/w1.test.mjs harnesses/dsh/test/w2.test.mjs harnesses/dsh/test/w3.test.mjs
node --no-warnings --test harnesses/dsh/test/r1-corpus.test.mjs
```

The first line runs every test file but the corpus one; the second runs the corpus one. Run them one after the other, not together (see the binary below).

No model is called and no key is read. Admission runs a full check, so the runtime tests take several minutes, and the check tests take up to 40.

**The classifier binary.** The session tests need the Rattle spike's binary, `dsh_classify`, with SHA-256 `5ea7f0ca4745b1e00b6a64071aa2605fdb5a016eac82daaa4815858d0739d565`, at `spikes/rattle-classifier/bin/dsh_classify`, or at the path in `DSH_CLASSIFIER`. It is a build output and is not committed; the spike's `RUNS.md` says how it was built. On Linux the host runs it directly. On Windows it runs it in WSL 2, in the distro named by `DSH_CLASSIFIER_DISTRO` (WSL's default distro if unset). Without the binary every bash and path call is denied, and the tests that read, write or run a command fail. `test/r1-corpus.test.mjs` runs the binary on every entry of the spike's corpus, 38,354 runs, and takes about 40 to 70 minutes on Windows. Run beside the other files, it slowed them so much that two sessions waiting for admission passed their 10-minute limit; so it runs on its own.

## The documents read

From `github.com/deepseek-ai/deepseek-harness` at commit `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b`, documentation files only:

- `README.md`, `SAFETY.md`;
- `docs/architecture.md`, `docs/agent-lifecycle.md`, `docs/tool-execution-pipeline.md`, `docs/tool-catalog.md`, `docs/glossary.md`;
- `docs/subsystems/`: `plan.md`, `permission-presets.md`, `approval.md`, `sandbox.md`, `shell.md`, `subagent.md`, `session.md`, `tools.md`;
- `docs/user/guide/index.md`, `docs/user/session-control.md`, `docs/user/develop/practice/llm-adapter.md`;
- `packages/bundle/web-app/README.md`, `packages/preset/README.md`, `packages/preset/agent-preset/skills/dsh-doc/references/compositions.md`, `packages/interaction/permission-presets/README.md`.

## Glossary

| Term | Meaning |
|---|---|
| **AGENTS.md** | A project file of instructions for coding agents, added to the context. |
| **Child** | A session spawned by a `subagent` call, with narrowed grants and its own budget. |
| **Class** | The classifier's answer for one tool call. |
| **Classifier table** | The certified rules that give a call its class: the registry, the path rule and the command classes. |
| **Container** | The process boundary a real host runs commands in, with the workspace as its only mount. |
| **dsh_classify** | The Rattle spike's binary. It reads a mode byte and a text on standard input and writes the class. Its code is proved to compute the shell rule and the path rule (R1). |
| **Escalation** | A gate outcome that holds an effect until a person approves it. |
| **Gate** | The runtime's policy check before every effect. |
| **Grants** | The effect kinds a child may propose, fixed at its spawn. |
| **Journal** | poly's append-only record of every step, verdict and effect of an instance. |
| **Pinned digest** | The SHA-256 the host requires of the binary's file before every run. |
| **Plan mode** | The mode in which no write is allowed. |
| **Plugin registry** | The table of tool names a call may use, each tied to a dsh tool plugin. |
| **Preset** | A named agent setup with its own tool set: Standard, PTC, Minimal or Creator. |
| **Program** | A `run_code` call in the PTC preset; each of its sub-calls crosses the gate. |
| **Recorded provider** | poly's model stub; it calls no model. |
| **Signed rule** | A rule of a policy a person signed; only such a rule lets writes run without asking. |
| **Stop** | The step the runtime sends a child when its parent ends. |
| **Workspace** | The folder the file tools may touch. |
