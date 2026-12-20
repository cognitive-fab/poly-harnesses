# Changelog

## 0.1.0 (unreleased)

The first public release of three harnesses written in poly. They need poly v1.8.0 and Node 22.13 or later.

- **core-loop**: the smallest agent loop. A model call, one tool, a bound of 4 turns and a budget per run.
- **pi**: a rebuild of Pi, a minimal coding agent, from its public documents. Four tools, a certified classifier, and plan mode.
- **dsh**: a rebuild of DeepSeek Harness, from its public documents. Four presets, a plugin registry, plan mode, and subagents with narrowed grants and a stop.

Changed before the release:

- The test hosts of core-loop and pi now remove their key folder when the process exits, also when it exits on an error, as dsh's host does.
- The shell classifiers of pi and dsh now deny a command with a quote, a backslash, a control or non-ASCII character, or more than 64 KiB. dsh's also denies an outside path attached to a short option. So the classifier denies quoted, escaped and option-attached paths (`cat '/etc/passwd'`, `cat .\./x`, `grep -f/etc/passwd x`), and quoted writing options (`find . '-delete'`).
- dsh's shell classifier now accepts only a small grammar of commands, reads each command's words against a signature of its program, and checks a path exactly where the program takes a file. A program or option with no signature is denied.
- pi's shell classifier now uses the same grammar and signatures as dsh's, so it also denies a file argument outside the workspace (`cat /etc/passwd`), where before it read only the program.
- In dsh and pi, `find` now has a signature like every other program, and a command's class comes from its program's signature alone. `find`'s writing and running options (`-exec`, `-delete`, ...) are denied as any option with no signature is. No command's class changed.
