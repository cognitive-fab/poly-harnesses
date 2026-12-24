# poly-harnesses

Agent harnesses written in poly. A harness is the program around a model that runs its tool calls. Each one here is checked by poly before it runs. The check proves that the loop ends, that every tool call crosses a policy gate, and the properties each harness names in its SPEC. The tests show at run time what the check does not prove.

## The harnesses

| Harness | What it is | States explored | Properties proved | Tests | poly |
|---|---|---|---|---|---|
| [core-loop](harnesses/core-loop) | The smallest loop: a model call, one tool, a turn bound and a budget. | 858 | 7 | 24 of 24 pass | v1.8.0 |
| [pi](harnesses/pi) | A rebuild of Pi, a minimal coding agent: four tools and a certified classifier for them. | 6,612 | 15 | 213 of 213 pass | v1.8.0 |
| [dsh](harnesses/dsh) | A rebuild of DeepSeek Harness: four presets, a plugin registry, plan mode and subagents. | 3,218 | 33 | 404 of 404 pass | v1.8.0 |
| [agensh](harnesses/agensh) | A rebuild of Agensh's cooperation protocol: a team of equal workers with no orchestrator, where a claim on a sub-task is a lock, checked for two workers on one sub-task in every message order. | 506 | 62 | 79 of 82 pass, 3 skipped | v1.8.1 |
| [native](harnesses/native) | The harness native to poly: tools as classes, the context as a declaration, one subagent with narrowed grants, and memory a person signs before it is used. | 4,377 | 82 | 262 of 262 pass | v1.8.1 |

The numbers come from each harness's README:

- **States explored** counts the states of the main machine, `Session`. dsh's subagent machine, `Child`, adds 59. core-loop's budget machine adds 96. native's `Review` adds 1,173, its `Window` 396, its `Child` 86, and each of its four budgets 96. agensh's `SubTask` adds 2,008, its `Worker` 212, its budget 96, and its configuration `pair` 76,524 global states.
- **Properties proved** counts the properties each harness names:
  - core-loop: 7 of its session;
  - pi: 12 of its session and 3 policy rules that never allow an outside path, an unknown command or a write in plan mode;
  - dsh: 20 of its session, 2 of its subagent, 4 policy rules and 7 of its budget;
  - agensh: 30 of its session, 15 of its sub-task, 2 of its worker, 6 of the two-worker configuration `pair`, 7 of its budget and 2 policy rules;
  - native: 23 of its session, 14 of its subagent, 5 of its review, 4 of its window, 7 of each of its four budgets and 8 policy rules.
- pi's numbers were taken on poly v1.7. core-loop's and dsh's were taken on v1.8.0, native's and agensh's on v1.8.1.
- **poly** is the version each harness's tests were run on. native and agensh need v1.8.1. v1.8.0 refuses native, because its session uses its subagent's module, whose decision is priced; v1.8.1 checks a used module with its own price tables. v1.8.0 refuses agensh for a fault of poly's own on a step that only sends a message, which v1.8.1 fixes. The other three were not run on v1.8.1.

Each harness has:

- `SPEC.md`: what it must do, with the named assumptions;
- `src/`: the poly modules and the handlers;
- `host/`: the test host;
- `test/`: the tests;
- `README.md`: what is checked, and what poly could not express.

## The proved classifier

dsh's classifier asks a binary for the class of a shell command and for the place of a path. The binary, `dsh_classify`, is written in [Rattle](https://github.com/anthropics/rattle), and its code is proved to compute dsh's rule: the small command language, how a command splits into words, each program's signature, the class, and the workspace path rule. It is also proved that a command classed as a read, a write or a destroy runs a program of that class, and that every value its signature marks as a file is inside the workspace. The spike that built it is in [spikes/rattle-classifier](spikes/rattle-classifier): its SPEC, its runs, the crate with its specs, code and proofs, and a corpus of 38,354 inputs on which the binary and dsh's JavaScript table agree.

dsh's host checks the binary's SHA-256 before every run, and refuses any other. There is no fallback: without the binary, every shell and path call is denied, and dsh's session tests fail. The binary is a build output and is not in this repository.

**Rebuilding it.** Rattle runs on x86-64 Linux (on Windows, in a WSL 2 distro).

1. Clone Rattle at commit `3237c1496bb7566637d2bacf51c67d8c984d4e56` and bootstrap it as its README says. The spike's `RUNS.md` lists the steps and versions used.
2. In `spikes/rattle-classifier/crate/MODULE.bazel`, set the `path` of `local_path_override` to your checkout's `rattle` folder.
3. In `spikes/rattle-classifier/crate`, run `bazel build //:dsh_classify`. The build checks every proof; it took about 6 minutes on 12 threads.
4. Copy `bazel-bin/dsh_classify` to `spikes/rattle-classifier/bin/dsh_classify`, or set `DSH_CLASSIFIER` to its path. On Windows, set `DSH_CLASSIFIER_DISTRO` to the distro that runs it.

The pinned digest is `5ea7f0ca4745b1e00b6a64071aa2605fdb5a016eac82daaa4815858d0739d565`. A clean rebuild gave the same bytes on the machine that built it; another machine is not shown to. If your build differs, dsh refuses it. You can then pin your own digest in `harnesses/dsh/host/harness.mjs` (`CLASSIFIER_SHA256`), after the spike's runner finds no difference on the corpus (`node spikes/rattle-classifier/runner/run.mjs --binary PATH`).

What stays tested, not proved: the JSON and the tool registry around the binary, the host's transport, and that each signature states its program truly.

## How they were written

Each harness follows the same rule, in three commits:

1. The SPEC, alone.
2. The tests, written from the SPEC alone by a separate writer, and committed while they fail.
3. The code. It is done when the tests pass. A test is never changed to make it pass.

## Getting started

You need Node 22.13 or later, and poly built beside this repository: v1.8.0 for core-loop, pi and dsh, v1.8.1 for native and agensh.

```sh
git clone --branch v1.8.0 https://github.com/cognitive-fab/poly
cd poly && npm ci && npm run build && cd ..
export POLY_REPO="$PWD/poly"
```

For native and agensh, clone with `--branch v1.8.1` instead, in a folder of its own, and point `POLY_REPO` at it.

Then, in this repository:

```sh
npm run test:core-loop
npm run test:pi
npm run test:dsh
npm run test:dsh-corpus
npm run test:native
npm run test:agensh
npm run test:agensh-checks
```

No package is installed. No model is called and no key is needed: a recorded provider gives the model's answers, and the keys are made for each run in a temporary folder, then removed. The tests that run `poly check` take several minutes each. dsh's tests need the classifier binary (see "The proved classifier" above); `test:dsh-corpus` runs it on 38,354 inputs and takes up to an hour, so run it on its own. `test:native` checks native's 57 seeded faults, 6 at a time by default (`POLY_CHECKS` sets how many), and takes about 3 hours; give the machine nothing else heavy while it runs. `test:agensh` runs agensh's team tests in one process (about half an hour), and `test:agensh-checks` its project check and 57 seeded faults, 2 checks at a time by default (`POLY_CHECKS=3` took about 2 hours on a laptop).

## What a check proves, and what it does not

A check proves what follows from each machine and policy, over every state it can reach. Some things are tested, not proved. Each harness names these as assumptions, and each assumption names a gap in [docs/gaps.md](docs/gaps.md). Two matter most:

- **The classifier is the trust.** A policy cannot read a path or a command. A certified classifier gives each call a class. In pi the tests show that the classes are right. In dsh the shell and path classes come from a proved binary (above); the rest is tested.
- **The container is the boundary.** A classifier reads the text of a command, not the world it runs in. A symbolic link, or a program that runs other programs from its configuration, can pass it. On a real host, run every command in a container whose only mount is the workspace.

## Rebuilt from public documents

pi, dsh and agensh rebuild the public design of Pi, of DeepSeek Harness and of Agensh's cooperation protocol. Each was written from that project's documentation only. No source file of any of them was opened, and nothing of them was copied. Each README lists the documents read. See [NOTICE](NOTICE).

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
| **Pinned digest** | The SHA-256 dsh's host requires of the classifier binary before every run. |
| **poly** | The language these harnesses are written in, and its checker and runtime. |
| **Policy** | The rules the gate applies: allow, deny or escalate. |
| **Rattle** | A language and prover for programs whose code is proved to meet a specification. |
| **Recorded provider** | poly's model stub. It replays fixtures and calls no model. |
| **SPEC** | A harness's specification, written before its tests and code. |
| **Workspace** | The folder the file tools may touch. |
