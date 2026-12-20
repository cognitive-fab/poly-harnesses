# pi: a minimal coding agent, checked

Harness 2 of the plan (`docs/harness-plan.md`, H1), on poly v1.7 with no change to poly. It rebuilds Pi from its public documentation only: a system prompt under 1,000 tokens with `AGENTS.md` added, four tools (read, write, edit, bash), and optional extensions. No source file of Pi was opened. The specification is [SPEC.md](SPEC.md); the tests were written from it alone by a separate writer (rule 7a).

It is built on the core loop (`harnesses/core-loop`): the same session, turn bound and budget, with one step added between the model's answer and the tool. A certified classifier gives each call a class, and each class is its own effect kind, so every call crosses poly's gate once.

## What is here

| Path | What it is |
|---|---|
| `src/pi.poly` | The machine `Session` (the loop with its classification step), the optional machine `Mode` (plan mode), the decision, the classifier effect, eight tool effects, the budget. |
| `src/pi.policy.poly` | The policy of the scope `pi`: outside paths and unknown commands denied, writes and changing commands escalated, nothing written in plan mode. |
| `src/handlers/table.mjs` | The classifier table: the workspace path rule, the bash command classes, and dsh's W2 grammar (`words`, `render`, a signature per program; since W3, `find` has one too, and a class comes from a row alone). A certified handler file, so admission binds it by digest. |
| `src/handlers/classify.mjs` | The classifier: reads a call and gives its class. |
| `src/handlers/tools.mjs` | The tool handlers: each runs its one declared command (`pi-fs` or `pi-shell`). |
| `src/prompt/system.md` | The system prompt: under 4,000 characters, with one line per tool. |
| `host/harness.mjs` | The test host: `poly check`, admission with keys made for the run, the answer reader, an in-memory workspace in place of the container. |
| `test/` | 213 tests, as `node --test` counts them. |

## The gate's rules

| A tool call | Its effect | The gate |
|---|---|---|
| `read` of a path inside the workspace | `fs.read` | allowed |
| `write` or `edit` inside | `fs.write`, `fs.edit` | escalated to a person; allowed only if a signed rule says so |
| any file tool on a path outside | `fs.outside` | denied |
| a read-only command (`ls`, `cat`, `grep`, `git status`, …) whose file arguments are inside | `shell.read` | allowed |
| a command that changes files (`mkdir`, `mv`, `git commit`, `npm test`, …) | `shell.write` | escalated |
| a command that destroys (`rm`, `git push`, `git reset`, `git clean`) | `shell.destroy` (irreversible) | escalated |
| any other command: outside the accepted language (a quote, `$`, `*`, `;`, a pipe, a tab, …), a program or option with no signature (`find -delete`, `git diff --output`), or a file argument outside the workspace (`cat /etc/passwd`) | `tool.unknown` | denied |
| a write, edit or changing command in plan mode | as above | denied |

## What is checked, and how

`poly check` on the project is `CLEAN`, with 6,612 states of `Session` explored. It proves:

- at most 4 model calls on any path, and every started session ends;
- a tool effect follows the classifier's class for it, and nothing else emits one (eight step properties);
- a final answer runs nothing;
- three policy `never` statements, over every proposal the program can make: no `fs.outside`, no `tool.unknown`, and no write in plan mode is ever allowed.

The tests show at run time what v1.7 cannot prove: every call becomes one proposal after the classifier, the workspace is reached once per allowed or approved intent, no path outside the workspace ever reaches it, unknown commands are denied, writes wait for a person unless a signed rule allows them, and an unsigned rule is refused at admission.

## Running it

From the repository root, with poly v1.7 built at `~/code/poly` (or `POLY_REPO`):

```
node --test "harnesses/pi/test/*.test.mjs"
```

No model is called and no key is read.

## Extensions

- **Plan mode** is built: the service machine `Mode`, read by the policy. With no `Mode` instance the extension is off.
- **Subagents** wait for a spawn with narrowed grants and a stop that reaches children (gaps G8 and G5), with H5.
- **MCP** waits for tools declared from a pinned catalogue (G12). With none declared, no MCP call can happen.

## Limits

Each is a named assumption of the specification, tied to a gap of the plan:

- **A1, G4.** The kind of the model's answer is read by the host.
- **A2, G2.** The classifier is the trust: a call's class comes from a certified table, not from a checked type, and a v1.7 policy cannot read the path or the command.
- **A3, G6.** The context (system prompt, `AGENTS.md`, task) and the transcript are the host's.
- **A4, G3.** That writes run only after an approval is tested, not proved.
- **A5, G5.** A halt does not cancel what is in flight.
- **A6, G15.** The workspace is the transport's. On a real host the commands run in a container whose only mount is the workspace; the path rule is lexical, so a symbolic link inside the workspace is the runner's and the container's to stop. The tests use an in-memory workspace. Since amendment W2 the classifier also reads a bash command's arguments, as dsh's does: only commands of a small grammar are accepted, each program's words are read against its signature, and a file argument outside the workspace is denied. The signatures are a statement of each program, written from its manual and not proved to match it; a link, a program's configuration and its environment stay the container's.
- **A7.** Plan mode is switched by the host, not by a `Declare` with a person's claims, which needs a claims verifier the test host does not set up.

## Glossary

| Term | Meaning |
|---|---|
| **AGENTS.md** | A project file of instructions for coding agents, added to the system prompt. |
| **Class** | The classifier's answer for one tool call. |
| **Classifier table** | The certified rules that give a call its class. |
| **Escalation** | A gate outcome that holds an effect until a person approves it. |
| **Gate** | The runtime's policy check before every effect. |
| **Plan mode** | The extension in which only reads run. |
| **Signed rule** | A rule of a policy a person signed; only such a rule lets writes run without asking. |
| **Workspace** | The folder the file tools may touch. |
