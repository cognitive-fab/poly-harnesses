# poly-harnesses

Agent harnesses written in poly. A harness is the program around a model that runs its tool calls. Each one here is checked by poly before it runs. The check proves that the loop ends, that every tool call crosses a policy gate, and the properties each harness names in its SPEC. The tests show at run time what the check does not prove.

## The harnesses

| Harness | What it is | States explored | Properties proved | Tests on poly v1.8.0 |
|---|---|---|---|---|
| [core-loop](harnesses/core-loop) | The smallest loop: a model call, one tool, a turn bound and a budget. | 858 | 7 | 24 of 24 pass |
| [pi](harnesses/pi) | A rebuild of Pi, a minimal coding agent: four tools and a certified classifier for them. | 6,612 | 15 | 182 of 182 pass |
| [dsh](harnesses/dsh) | A rebuild of DeepSeek Harness: four presets, a plugin registry, plan mode and subagents. | 3,218 | 33 | 359 of 359 pass |

The numbers come from each harness's README:

- **States explored** counts the states of the main machine, `Session`. dsh's subagent machine, `Child`, adds 59. core-loop's budget machine adds 96.
- **Properties proved** counts the properties each harness names:
  - core-loop: 7 of its session;
  - pi: 12 of its session and 3 policy rules that never allow an outside path, an unknown command or a write in plan mode;
  - dsh: 20 of its session, 2 of its subagent, 4 policy rules and 7 of its budget.
- pi's numbers were taken on poly v1.7. core-loop's and dsh's were taken on v1.8.0.

Each harness has:

- `SPEC.md`: what it must do, with the named assumptions;
- `src/`: the poly modules and the handlers;
- `host/`: the test host;
- `test/`: the tests;
- `README.md`: what is checked, and what poly could not express.

## How they were written

Each harness follows the same rule, in three commits:

1. The SPEC, alone.
2. The tests, written from the SPEC alone by a separate writer, and committed while they fail.
3. The code. It is done when the tests pass. A test is never changed to make it pass.

## Getting started

You need Node 22.13 or later, and poly v1.8.0 built beside this repository:

```sh
git clone --branch v1.8.0 https://github.com/cognitive-fab/poly
cd poly && npm ci && npm run build && cd ..
export POLY_REPO="$PWD/poly"
```

Then, in this repository:

```sh
npm run test:core-loop
npm run test:pi
npm run test:dsh
```

No package is installed. No model is called and no key is needed: a recorded provider gives the model's answers, and the keys are made for each run in a temporary folder, then removed. The tests that run `poly check` take several minutes each.

## What a check proves, and what it does not

A check proves what follows from each machine and policy, over every state it can reach. Some things are tested, not proved. Each harness names these as assumptions, and each assumption names a gap in [docs/gaps.md](docs/gaps.md). Two matter most:

- **The classifier is the trust.** A policy cannot read a path or a command. A certified table gives each call a class, and the tests show that the classes are right.
- **The container is the boundary.** A classifier reads the text of a command, not the world it runs in. A symbolic link, or a program that runs other programs from its configuration, can pass it. On a real host, run every command in a container whose only mount is the workspace.

## Rebuilt from public documents

pi and dsh rebuild the public design of Pi and of DeepSeek Harness. Each was written from that project's documentation only. No source file of either was opened, and nothing of either was copied. Each README lists the documents read. See [NOTICE](NOTICE).

## Changes

See [CHANGELOG.md](CHANGELOG.md).

## Licence

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

## Glossary

| Term | Meaning |
|---|---|
| **Check** | `poly check`: it explores every state a machine can reach and proves its properties. |
| **Classifier** | A certified handler that gives each tool call a class, such as a read inside the workspace. |
| **Container** | The process boundary a real host runs commands in, with the workspace as its only mount. |
| **Effect** | Something a machine asks the world to do, such as a tool call. |
| **Escalation** | A gate outcome that holds an effect until a person approves it. |
| **Fixture** | A model answer written for a test. |
| **Gate** | The runtime's policy check before every effect. |
| **Harness** | The program around a model that runs its tool calls. |
| **poly** | The language these harnesses are written in, and its checker and runtime. |
| **Policy** | The rules the gate applies: allow, deny or escalate. |
| **Recorded provider** | poly's model stub. It replays fixtures and calls no model. |
| **SPEC** | A harness's specification, written before its tests and code. |
| **Workspace** | The folder the file tools may touch. |
