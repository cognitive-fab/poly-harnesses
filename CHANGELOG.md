# Changelog

## 0.2.0 (unreleased)

- **native**: the harness native to poly, added. It keeps what the harnesses before it showed and states its rules as properties from the start: a loop of at most 4 model calls, tools as classes with a certified classifier, the context as a declaration with every tool output scanned for credentials, one subagent in its own module with narrowed grants and a stop, and memory that a person signs before a later session reads it. It needs poly v1.8.1. Its check is `CLEAN` with 82 properties held, and its tests: 262 of 262 pass.
- **agensh**: a rebuild of Agensh's cooperation protocol, from its public documents, added. A team of equal workers with no orchestrator shares a repository, a channel and a board. A claim on a sub-task is a lock held by the sub-task, so "no two workers hold one sub-task" is proved for two workers on one sub-task, in every order of requests and messages. It needs poly v1.8.1. Its check is `CLEAN` with 62 properties held. Of its 82 tests 79 pass and 3 are skipped: cases the test host cannot reach, as its README says.
- `docs/gaps.md` lists G9 (checking the joint loop) and G11 (adopting what the agent wrote for itself), which native cites.

## 0.1.0 (unreleased)

The first public release of three harnesses written in poly. They need poly v1.8.0 and Node 22.13 or later.

- **core-loop**: the smallest agent loop. A model call, one tool, a bound of 4 turns and a budget per run.
- **pi**: a rebuild of Pi, a minimal coding agent, from its public documents. Four tools, a certified classifier, and plan mode.
- **dsh**: a rebuild of DeepSeek Harness, from its public documents. Four presets, a plugin registry, plan mode, and subagents with narrowed grants and a stop.

Changed before the release:

- dsh's classifier now asks a binary proved in Rattle for the class of a shell command and the place of a path. The host checks the binary's SHA-256 before every run; a missing or changed binary means the call is denied, with no fallback. The spike that built and proved the binary is published in `spikes/rattle-classifier`. dsh's tests: 404 of 404 pass.

- The test hosts of core-loop and pi now remove their key folder when the process exits, also when it exits on an error, as dsh's host does.
- The shell classifiers of pi and dsh now deny a command with a quote, a backslash, a control or non-ASCII character, or more than 64 KiB. dsh's also denies an outside path attached to a short option. So the classifier denies quoted, escaped and option-attached paths (`cat '/etc/passwd'`, `cat .\./x`, `grep -f/etc/passwd x`), and quoted writing options (`find . '-delete'`).
- dsh's shell classifier now accepts only a small grammar of commands, reads each command's words against a signature of its program, and checks a path exactly where the program takes a file. A program or option with no signature is denied.
- pi's shell classifier now uses the same grammar and signatures as dsh's, so it also denies a file argument outside the workspace (`cat /etc/passwd`), where before it read only the program.
- In dsh and pi, `find` now has a signature like every other program, and a command's class comes from its program's signature alone. `find`'s writing and running options (`-exec`, `-delete`, ...) are denied as any option with no signature is. No command's class changed.
