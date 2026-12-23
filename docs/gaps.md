# The gaps the harnesses cite

The SPEC and README of each harness name assumptions, and each assumption names a gap: something poly does not yet check, so a test or a person covers it instead. The ids come from the plan these harnesses were written under (`docs/harness-plan.md` in `github.com/cognitive-fab/polyness`). Only the gaps the harnesses cite are listed here.

| Id | Gap | What the harnesses do today | Where poly stands |
|---|---|---|---|
| G1 | Handlers scoped by state | Each handler repeats `require mode is X else reject`. | No change planned: sugar only. |
| G2 | Typed effects for shell commands | A certified classifier reads the command and answers a finite class; each class is its own effect kind. That the class is right is the table's, and is tested. | A policy still reads no payload field. |
| G3 | "Allowed only after a person's approval" as a proof | An escalate rule and an end-to-end test. A policy `never` counts an approved escalation as an allow. | Open. |
| G4 | An answer that is text plus a kind, and abstention | The host reads the answer's kind and dispatches it as a fact. | v1.8 adds abstention (S593); the answer's kind is still read by the host. |
| G5 | A stop that reaches child machines, and cancelling what is in flight | dsh uses the v1.8 stop. An effect or a decision in flight at the child is not cancelled. | v1.8 adds the stop (S594); cancelling in-flight work is open. |
| G6 | Context assembled from state | The host builds the context; the machine passes one `Content`. | Open. |
| G7 | A budget for a session | The budget's cap per run, whose instance is the session. | Open as a construct of its own. |
| G8 | A child cannot exceed its parent's grants | dsh uses the v1.8 grants at spawn. | v1.8 adds grants at spawn (S595); what a machine holds is read from the spawns that start it, not its ancestors. |
| G9 | Checking the joint loop | Machines by concern, each checked alone. The host joins them (native's session, review and window), as a named assumption with tests. | Open: a capacity item of the checker, not a language change. |
| G11 | Adopting what the agent wrote for itself | A person adopts an entry by a signed step; a later session reads the adopted entries from the store, as a named assumption with a test. | Open: a signed record that binds an entry's digest, read by the runtime (L8 in the plan), would make it checked. |
| G12 | Tools known only at run time, plugins and hooks from outside the build | Every tool is declared at build time; any other name is denied. | Open. |
| G15 | File tools confined to a workspace | A path rule in the classifier, and a container whose only mount is the workspace, as a named assumption. | Open: poly has no filesystem capability. |
