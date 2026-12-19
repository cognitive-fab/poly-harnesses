# core-loop: the smallest checked agent loop

Harness 1 of the plan (`docs/harness-plan.md`, H0), on poly v1.7 with no change to poly. The specification is [SPEC.md](SPEC.md); the tests were written from it alone by a separate writer (rule 7a).

The loop takes a task and repeats: call the model, read its answer, run the tool it asks for, return the result. It ends on a final answer, an abstention, a second cut-off, a failed or refused model call, a halt, or the bound of 4 model calls.

## What is here

| Path | What it is |
|---|---|
| `src/core_loop.poly` | The machine `Session`, the decision `agent`, the tools `tool` (reversible) and `commit` (irreversible), the budget `session`. |
| `src/core_loop.policy.poly` | The policy of the scope `core_loop`: an irreversible tool waits for a person; model calls are named; the rest is allowed. |
| `src/handlers/tools.mjs` | The certified handlers: each runs the one declared command through the capability it is given. |
| `src/prices/main.json` | A placeholder price table, labelled as such. |
| `host/harness.mjs` | The test host: `poly check`, admission with keys made for the run, the answer reader, the loop driver. |
| `test/` | 24 tests, as `node --test` counts them: the check and its seeded faults, the loop's behaviours, the gate on every tool, and the key folder (T16). |

## What is checked, and how

`poly check` is `CLEAN` on the project. It proves, over every answer, confidence, reading and completion:

- at most 4 model calls on any path (`calls-bounded`);
- every session that started reaches `Done` or `Stopped` (`ends`, liveness under the fairness of the completions);
- a tool is emitted only by a reading of that kind of tool (`tool-after-reading`, `commit-after-reading`);
- a final answer runs no tool (`final-ends`);
- a stopped session has a reason, a done one has a final answer (two invariants);
- no deadlock; the irreversible tool has one attempt, so no retry runs it twice.

The tests show at run time what v1.7 cannot prove:

- every tool call passes the gate: the world (the `exec` transport) is reached once for each tool intent the gate allowed or a person approved, and never otherwise;
- an irreversible tool waits for a person's signed approval, and is denied when nobody approves in time;
- the budget refuses the call that does not fit, and the session stops.

Three seeded faults show the checks see what they claim to: removing the bound (the check reports `calls-bounded` and `ends`), letting a final answer run a tool (`final-ends`), and allowing irreversible tools without a person (only the run sees it, as test T14 shows).

## On poly v1.8.0

The same sources, unchanged, were checked and tested again on poly v1.8.0 (2026-12-18; `TESTRUNS.md`, Run 1).

- `poly check` is `CLEAN`. From the certificate of that check: `Session` explored in 858 states and 27,456 transitions, its budget `session` in 96 states and 2,976 transitions.
- It proves the 7 named properties of `Session` above (`calls-bounded`, `ends`, `tool-after-reading`, `commit-after-reading`, `final-ends`, `stopped-has-a-reason`, `done-is-final`), and deadlock freedom.
- The tests: 24 of 24 pass, with T16 (the key folder, amendment K1), in 2 min 1 s on Node v24.12.0 and Windows 11.

## Running it

From the repository root, with poly v1.7 built at `~/code/poly` (or the path in `POLY_REPO`):

```
node --test "harnesses/core-loop/test/*.test.mjs"
```

No model is called and no key is read: the host gives synthetic answers to poly's recorded provider, and makes every key it needs in a temporary folder, with the keyring anchors there too. Each admission takes under a minute; the whole run takes about ten. The folder form (`node --test harnesses/core-loop/test/`) does not run these files on Node 24.

## Limits

Each is a named assumption of the specification, tied to a gap the plan proposes to close in poly:

- **A1, G4.** The kind of the model's answer (tool, final, abstain, cut off) is read by the host and dispatched as `Read`. The machine holds `Read` to the state `Reading`, but the reading itself is not checked.
- **A2, G2.** Whether a tool call is reversible is the host's reading. A call misread as reversible is not escalated.
- **A3, G6.** The transcript is the host's. The machine passes the task and the turn.
- **A4, G3.** That an irreversible tool runs only after an approval is tested, not proved: a policy `never` in v1.7 counts an approved escalation as an allow.
- **A5, G5.** A halt does not cancel what is in flight; a late completion meets a terminal state and is rejected.
- **A6, G15.** The tools reach the world only through the declared command `core-loop-tool`; in the tests it is a recorder.
- **The host is a test host.** It admits with test anchors (certificates of `source: "test"`), which a production runtime refuses. A live host is not part of this step.

Not a limit: the plan's host cap for the session budget (G7) is not needed here. The decision is declared in `Session`, so poly's per-run cap is keyed to the session instance (PS18.4).

## Glossary

| Term | Meaning |
|---|---|
| **Admission** | poly's check of a project followed by a signed certificate; only an admitted build loads. |
| **Approval** | A person's signed record that lifts one escalation, once. |
| **Budget** | A cap on what a run's model calls may cost, reserved before each call. |
| **Escalation** | A gate outcome that holds an effect until a person approves it. |
| **Fixture** | A synthetic model answer written for a test. |
| **Gate** | The runtime's policy check before every effect: allow, deny or escalate. |
| **Recorded provider** | poly's model stub: it answers from recorded entries and calls no model. |
| **Seeded fault** | An edit that breaks one guarantee on purpose, to show a check sees it. |
| **Session** | One run of the loop on one task. |
| **Turn** | One model call. |
