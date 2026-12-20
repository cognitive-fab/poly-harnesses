# Spike: a proved classifier for dsh, in Rattle

*polyness · spike · poly v1.8.0, no change to poly · rule 7a, step a: this SPEC only. Nothing here is built, installed or run.*

Ids in this file: `C1` to `C10` for the sections, `K1` to `K14` for the contracts, `P1` to `P3` for what poly would need, `E1` to `E7` for the equivalence steps, `B1` to `B8` for the build steps, `R1` to `R8` for the risks, `A1` to `A13` for the named assumptions, `Q1` to `Q9` for the open questions.

## C1. The goal, and what the spike is

dsh's README says "the classifier is the trust" (its A2, gap G2). A v1.8 policy reads no payload field, so it decides by the class the classifier gave. That class comes from a JavaScript table (`harnesses/dsh/src/handlers/table.mjs`), admitted by digest and tested, not proved.

The spike asks whether the class can be proved instead. It rewrites the shell and path rules of that table in Rattle, with `requires` and `ensures` contracts.

**Restated over dsh's W2.** Since this SPEC was first written, dsh's SPEC was amended twice under rule 7a: W1 closed the holes of C2, and W2 replaced the lists with a grammar of accepted commands, a function `words(text)` that gives the argv bash builds, a printer `render(argv)`, and a signature for each program. A third amendment, W3, gave `find` a full row in the same table, read by the same rule as every other program, so that a class comes from its program's row alone. The contracts of C3 are stated over W2's grammar, signatures and `words()`, with W3. The Rattle step proves this same function: the `commandClass` of dsh's W2, not a variant of it (K12). Rattle proves a program's contracts down to the x86-64 Linux executable. poly would run the executable through a certified handler, as it runs any declared command.

What the spike delivers, in order, each step its own commit under rule 7a:

1. **Step a** (this file): the contracts, how poly calls the binary, the equivalence plan, the trusted base, the build plan, the risks.
2. **Step b**: a separate writer, given this SPEC alone, writes the equivalence corpus and the differential runner (C5).
3. **Step c**: the Rattle crate, built and proved in the laptop's WSL distro, then the runner.

The spike does not change dsh. Wiring the binary into dsh is a later amendment to dsh's SPEC (C5, E6), after the spike's result.

**Rattle, in one paragraph** (from its README). A Rust-like, dependently typed language. Functions carry `requires` and `ensures` clauses written in AnTT, a proof assistant. The compiler turns each function into proof obligations about MIR, its intermediate form, and a verified backend carries them down to the executable, against a model of x86-64 and Linux. It is a research preview: "Not maintained and not accepting contributions", and "not security audited, so it should not be used for deployment or verification of untrusted or malicious code". It runs on x86-64 Linux only. It has no runtime to embed: it builds static executables.

## C2. What the classifier does today

`table.mjs` has two kinds of rule.

- **The path rule** (`inside`, dsh's C4): a path is inside the workspace when it is a non-empty string, does not start with `/`, `\` or `~`, does not start with a drive letter and a colon, and has no `..` segment between `/` or `\`.
- **The shell rule** (`commandClass`, dsh's C11 as amended by W2): a command outside the accepted language (word characters and spaces, at most 64 KiB) is `Unknown`. Otherwise `words(text)` gives its argv; the program must have a signature; the words after it are read against the signature; every value the signature marks FILE must pass the path rule, and every NUM value must be digits. Otherwise the class is `Unknown`; if all hold, it is the program's class: `ShellRead`, `ShellWrite` or `ShellDestroy`.

When this SPEC was first written, the shell rule was C11's lists: compound characters, a program list, writing options, expanding characters, and outside words once a leading `--name=` or `-x=` was removed.

Around these, `classOf` parses the call's JSON, looks the tool up in the registry, and applies the path rule or the shell rule. `classify.mjs` reads the call through the `content.read` capability and returns the class.

**Two holes found while writing this SPEC, now closed.** dsh's C11 said that "a command with an expanding word or an outside path in its text" is denied. Run against the table as it was (a scratch script, no test changed), these were `ShellRead`:

| Command | What bash runs | Class then |
|---|---|---|
| `cat '/etc/passwd'` | reads `/etc/passwd`: bash removes the quotes | `ShellRead` |
| `cat "/etc"/passwd` | the same | `ShellRead` |
| `cat .\./x` | reads `../x`: bash removes the backslash | `ShellRead` |
| `grep -f/etc/passwd x` | reads its patterns from `/etc/passwd`: the value is attached to `-f` | `ShellRead` |
| `grep -rf../x y` | reads its patterns from `../x`: `-r` and `-f` share a word | `ShellRead` |

The word rule looked at the word's text as written. Quotes and backslashes change the word bash passes, and a short option's value can share the option's word. A proof of the stronger statement in dsh's C11 cannot go through for that rule, which is how a proof would have found them. dsh's W1 closed both; under W2 each of the five is `Unknown`: the first three are outside the language (K4), and the last two give an outside FILE value when read against grep's signature (K8).

## C3. The contracts

Each contract is stated in plain words, then as a Rattle sketch. The sketches show the shape only: step c writes the real syntax, with the vocabulary in the crate's `specs/` (in AnTT). Each is marked:

- **provable**: Rattle can prove it of the executable, from the docs read;
- **provable, form to confirm**: provable, but the docs read do not show the exact clause, so step c confirms it;
- **not provable**: why, and who holds it instead.

### The crate's shape

One crate, `dsh_classify`, with `#![total]` for the library and an IO contract for `main`. The vocabulary lives in `specs/Lib.antt`: `Class` (an enum of `ShellRead`, `ShellWrite`, `ShellDestroy`, `Unknown`, `Inside`, `Outside`), the rows of dsh's W2.3 and W3.1 as a constant, and AnTT functions `inside`, `in_language`, `words`, `render`, `program`, `read` and `class_of`, over lists of bytes. These AnTT functions are the specification a person reads. As in Rattle's `exprc` example, each Rattle function has an AnTT twin, and its contract says it returns what the twin returns, so the twins need no trust of their own.

```rattle
#![total]
pub fn inside(path: &[u8]) -> bool        ensures { result ≡ specs.inside path.now }
pub fn words(text: &[u8]) -> Option<Vec<Vec<u8>>> ensures { result ≡ specs.words text.now }
pub fn render(argv: &[Vec<u8>]) -> Option<Vec<u8>> ensures { result ≡ specs.render argv.now }
pub fn command_class(text: &[u8]) -> Class ensures { result ≡ specs.class_of text.now }
```

### The contracts

| Id | In plain words | Mark |
|---|---|---|
| K1 | **The path rule.** `inside(p)` is true exactly when `p` is non-empty, does not start with `/`, `\` or `~`, does not start with an ASCII letter and a colon, and has no segment equal to `..` between `/` or `\` bytes. | provable |
| K2 | **The class is a function of the text alone.** `command_class` is `#[total]`: it ends, never panics, and its result is `specs.class_of` of its argument. It reads nothing else: no file, no clock, no environment. | provable |
| K3 | **The binary reads one text and writes one class.** `main` takes no arguments. It reads its standard input: one mode byte (`p` for a path, `b` for a bash command), then the text. It writes the class's name and a line feed to standard output, and exits 0. For a mode byte other than `p` or `b`, or none, it writes nothing and exits 1. If a read or a write fails, or a write writes no byte of a line that is not empty, it stops and exits 2. It makes no other system call of its own: no open, no exec, no network. | provable, form to confirm |
| K4 | **The accepted language** (dsh's W2.1). `in_language(t)` is true exactly when `t` has 1 to 65,536 bytes, every byte is a word byte or the space (32), and `t` holds at least one word. The word bytes are `A` to `Z`, `a` to `z`, `0` to `9`, and `_` `-` `.` `/` `,` `:` `=` `+` `@` `%`. If it is false, the class is `Unknown`. So a quote, a backslash, a compound or expanding character, a tab, any other control byte and any byte of 127 or more give `Unknown`. | provable |
| K5 | **words.** `words(t)` is `Some` of the list of the maximal runs of word bytes of `t`, in order, when `in_language(t)`, and `None` otherwise. That this list is the argv bash builds is assumed (A4, dsh's W2-A1), not proved. | provable |
| K6 | **render, and the round trip** (new). `render(a)` is the words of `a` joined by one space, when `a` is a non-empty list of non-empty words of word bytes and the result has at most 65,536 bytes, and `None` otherwise. For every `a`: if `render(a) = Some t`, then `words(t) = Some a`. The round trip is a lemma about the twins, proved in AnTT; each Rattle function is proved equal to its twin, so it holds of the binary's functions too. | provable |
| K7 | **The signatures are data.** The table of dsh's W2.3 is a constant of the crate and of `specs/`: for each program, its short and long flags, its options with a value of kind FILE, NUM or TEXT, the options marked (p), its operand pattern, its option words (`GNU` or `whole`, dsh's W3.1) and its class. `find` has a row like every other program. A program not in the table has no row, and its class is `Unknown`. | provable |
| K8 | **The reading** (dsh's W2.4, with W3.2). `read(sig, args)` reads the words after the program as W2.4 says, for every program, `find` included: `--` and `-` fail; in a row with `GNU` option words, a long option by its exact name, with the part after `=` or the next word as its value, and a short cluster byte by byte, where the first option with a value takes the rest of the word, or the next word; in a row with `whole` option words, a word that starts with `-` is an option by its whole name, with the next word as its value; any other word is an operand, which the pattern `FILE* first` refuses after an option; the operands are checked against the operand pattern. It gives the list of `(kind, value)` pairs, or `None`. So `-f/etc/passwd` gives the FILE value `/etc/passwd`, and `-rf../x` gives `-r` and the FILE value `../x`. | provable |
| K9 | **The class rule** (dsh's W2.2). `class_of(t)` is `Unknown` when `words(t)` is `None`, when the program has no signature, when the reading fails, when a FILE value fails K1, or when a NUM value is not one or more digits. Otherwise it is the class in the program's row, and no class comes from anywhere else (dsh's W3.3). | provable |
| K10 | **A `ShellRead` command is a read program's, and names no outside file in its argv.** If `class_of(t) = ShellRead`, then `words(t) = Some argv`; the program of `argv` (its first word, or its first two for `git` and `npm`) is in the **read list**, the programs whose row says `ShellRead`; the reading of the rest of `argv` against that program's row gives a list of pairs; and every value it marks FILE is inside by K1. This holds for every program, `find` included, with no exception: since W3 every program has a row and is read by the same rule. This is the old K12, stated now on the argv and the rows, not on the raw text. | provable |
| K11 | **The same for every class.** If `class_of(t)` is `ShellWrite`, the same holds with the **write list**, the programs whose row says `ShellWrite`; if it is `ShellDestroy`, with the **destroy list**. So `rm /etc/x` is `Unknown`, not `ShellDestroy`. | provable |
| K12 | **The same function as dsh's.** `specs.class_of` is written from dsh's SPEC, amendment W2: the same text dsh's `commandClass` was written from and tested against (its T28, with the seeded round trip). The Rattle step proves this function, not a variant of it. That the JavaScript and the binary agree is shown by E2, with no expected difference (E3). | provable of the binary; agreement with the JavaScript shown by E2 |
| K13 | **A `ShellRead` command opens nothing outside the workspace when it runs.** | not provable |
| K14 | **A crash fails closed.** If the binary aborts (stack, heap) or writes anything else, the handler reports a failure, and dsh denies the call as `Unknown`. | not provable in Rattle; held by poly and dsh (C4) |

### Why K13 is not provable

The proof ends at the text of the command. What the command opens depends on the world it runs in, which the binary never sees:

- **Symbolic links.** `cat link/passwd` is inside by its text. A link in the workspace can lead anywhere.
- **Configuration inside the workspace.** `git diff` runs a diff driver set in `.git/config` or `.gitattributes`. `npm test` runs what `package.json` names. Both pass the text rule.
- **The signatures themselves.** K7 to K11 hold for the signatures as written. That they state the real programs (that every option which reads or writes a file is marked FILE) is dsh's W2-A2, checked by reading each program's manual, not proved. An option no signature lists is `Unknown`, so a missing option is a refusal, not a hole; an option listed with the wrong kind would be a hole.
- **A program's own defaults.** A file named in an environment variable or a configuration file in the home folder is outside the text.
- **What bash does.** K4 refuses every byte bash would treat specially, so the argv bash builds is `words(t)`. That bash, run non-interactively with no aliases, does so is assumed (A4, dsh's W2-A1), not proved.

These stay the container's, as dsh's C11 already says: on a real host the commands run in a container whose only mount is the workspace.

Rattle's own guarantee also has limits that touch K2 and K3 (its threat model): a run may abort for lack of stack or heap, and "an executable that overflows immediately therefore satisfies the theorem". So K2 and K3 say what the binary does when it answers, not that it answers. K14 covers the rest.

### What stays in JavaScript

The binary covers the path rule and the shell rule (K1 to K12). Parsing the call's JSON and the registry's dispatch by tool name stay in `table.mjs`, tested as today. A JSON reader in Rattle is possible but would double the size of the crate and its proofs; it is out of the spike (Q2).

## C4. How poly calls it

**The shape.** dsh's effect `classify` would keep its kind, `tool.classify`, and gain the `exec` label and one declared command:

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

The certified handler reads the call through `content.read` (as today), parses the JSON and finds the tool (as today), and for a `bash` call or a path runs `exec.run("dsh-classify", [mode, text])`. v1.8's `exec.run(command, args)` has no parameter for standard input, so the two arguments are the transport's to place: the host's transport runs the binary with no arguments and writes the mode byte, then the text, to its standard input (A5). This is the one call interface; K3 states the binary's side of it. A wrong or missing answer is a failure: `Unclassified`, then `unknown`, which dsh's policy denies (`no-unknown-tool`).

**Checked against v1.8's rules** (`docs/03-technical-spec.md` at v1.8.0, PT6.2, PT6.5):

- `exec` is a label of the closed vocabulary (PT6.2). An `exec` target needs the `exec` label (`PL6303` otherwise).
- The runtime passes the handler only the capabilities its labels and targets grant: `content.read` for the call (as today, PS17.4a) and `exec.run(command, args)` "bound to the declared commands" (PT6.5's table).
- The handler file is linted (`poly lint handlers`): it may import only relative files in the project, reaches no `fs`, `net` or `child_process`, and is hashed into the certificate (S72, S142). The current handler meets this; the change adds one call to a capability it is given.
- The host gives the transport at load: `load(…, { transports: { exec } })`. poly-runtime imports no process module. So what `"dsh-classify"` runs is the host's choice.

**What poly does not do in v1.8.** A declared command is a name. Nothing in the certificate binds the name to an executable's bytes: handler files and installed packages are hashed (S142, S154), a command's program is not. So "bound by digest at admission" is not what v1.8 does.

**What poly would need.**

| Id | Need | Without it |
|---|---|---|
| P1 | **None, to run.** The label, the target and the handler call exist in v1.8. | |
| P2 | **A digest on an exec target**, such as `targets { exec: [ "dsh-classify" sha256 "…" ] }`, written to the certificate at admission, with the runtime refusing a transport whose program does not match. This is the S142 rule for handlers, applied to a command. | The host's `exec` transport checks the binary's SHA-256 against a value in the host's configuration before each run. That check is the host's, tested by E7, not part of the certificate (A6). |
| P3 | **A place for the Rattle verdict in the certificate**, so a reader of the certificate sees which proved build the digest names. | The spike's README records the verdict's digest beside the binary's. |

P2 and P3 are requests for a later poly version. The spike uses the fallback, so poly stays unchanged.

**What the certificate should name.** The class the gate reads is right only if it came from the binary Rattle proved. So the certificate should name both: the binary's SHA-256 (P2) and Rattle's verdict for the build that made it, with the axioms it rests on (P3). With both, a reader of the certificate can check that the classifier dsh ran is the function of K4 to K12, proved. Without them, the host checks the digest (A6) and the spike's README records the verdict.

**What still does not compose.** poly's check and Rattle's proof stay two results. The policy decides by the class's kind, as today; poly does not import Rattle's theorem. What joins them is the digest: the class the gate reads came from the binary whose contracts Rattle proved. With P2 that join is in the certificate; without it, in the host.

## C5. Equivalence with the JavaScript classifier

The aim is to show where the Rattle classifier and `commandClass` and `inside` give the same answer, and to account for every place they do not.

| Id | Step |
|---|---|
| E1 | **The corpus.** Every command and path in dsh's classifier tests and in its SPEC's T14 to T16; every command that dsh's tests send through the classifier, recorded by a host flag that logs the classifier's inputs (a host change, no test changed); a generated set: each program of the table, with no word, with each option of its signature in each written form (`-f X`, `-fX`, a cluster ending in the option, `--file=X`, `--file X`), with each value kind given inside, outside and wrong values, with options no signature lists, and each of the 256 byte values put at the start, the middle and the end of a word; and the 7,000 cases of dsh's T28d (mulberry32, seed `20261219`), rendered. |
| E2 | **The runner.** For each text, the JS answer and the binary's answer, run in the laptop's WSL distro. The runner writes one line per text where they differ, and counts the rest. |
| E3 | **Expected differences: none.** When this SPEC was first written, the JS and the contracts differed on quotes, attached values and non-ASCII bytes. dsh's W1 and W2 changed the JS, and the contracts are now stated over W2, so the two are meant to be the same function. Every difference is a finding (E4). |
| E4 | **Any other difference is a finding.** The binary meets its proved contract, so a difference means either the JS is wrong, or the contract says something other than intended. Neither side is changed to make the count zero. Each one is reported to the owner with the text, both answers, and which contract it touches. |
| E5 | **dsh's tests, twice.** dsh's test suite runs once as it is (the JS classifier) and once with the host's classifier switched to the binary. Both runs must pass. A test that passes with JS and fails with the binary is a finding, as in E4. |
| E6 | **Wiring the binary in.** dsh's SPEC is already amended (W1, W2), and the JS table matches it. When E2 counts zero differences and E5 passes twice, the binary is wired into dsh by a further amendment that changes `classify` as in C4. That amendment is dsh's R1 (2026-12-20): no fallback to the JavaScript rule, a digest pinned in the host, and on Windows a run through WSL 2. |
| E7 | **The digest check.** The second amendment's tests include a binary with one byte changed, and a missing binary. For each, the host's transport refuses to run it, `classify` fails, the call is denied as `Unknown`, and nothing reaches the workspace. The same test with the right binary passes the call through. |

The runs are in the laptop's WSL distro (`rattle`, a WSL 2 distro of its own), as the binary runs only on Linux. They need Node 24 and poly v1.8.0 built there, as on Windows.

## C6. The trusted base after the change

**What Rattle trusts** (its `THREAT_MODEL.md`, its details, the backend's README, and the two `CLAIM.md` files):

- **AnTT**: its kernel, elaborator and cache, and Rattle's interface to them. "Its kernel and elaborator are new, and no person has read the kernel line by line." AnTT's own README adds the Rust toolchain, `libc`, `num-bigint` and `mimalloc`, and any native extensions.
- **The front end**: lowering source to MIR, and reading a contract. Proofs are about MIR, so a front end bug means "we verify the wrong program or statement". The threat model says the front end silently miscompiles some programs, and an audit found dozens of bugs in it.
- **The definitions**: MIR's semantics, the program logic, the statements of the theorems (the backend's `IsCompiledFrom` included), and the standard library's contracts.
- **The machine model**: x86-64 and Linux, "tested (often on an emulated processor) but not proven to match real systems". The processor claim (`x86-model/x86/docs/CLAIM.md`) is one-sided and "tested, not proved", and ends where one of its assumptions A1 to A49 fails. The Linux claim (`x86-model/x86-user/docs/CLAIM.md`) is a simulation of runs, "tested on Linux, not proved". Rattle assumes an x86-64-v3 processor of a covered family (Intel from Haswell, AMD from Zen), and a kernel that "behaves as Linux 6.18 intends".
- **The driver and the `rattle` executable**: the code that runs AnTT and writes the executable, and the bootstrap that builds `rattle`, which statically links AnTT and musl and is not itself verified. For a program with no `async`, assembly or foreign code, the backend's proofs can be rechecked with AnTT alone (B8).
- **The build**: Bazel, Rattle's rules, their caches and SHA-256.
- **The machine's conditions at run time**, which nothing checks: no debugger, no other process writing the program's memory, no special file opened, descriptors 0, 1 and 2 open, enough stack and memory, no seccomp filter refusing a needed call, only expected signals.

**What this harness adds to it**: the AnTT twins in `specs/` (read by a person, as they are the statement); the host's exec transport (it writes the mode byte and the text unchanged to standard input, reads standard output, and checks the binary's SHA-256 first); the JS handler and `table.mjs`'s JSON and registry part; Node; poly v1.8.0's runtime and gate.

**What leaves it**: the JS functions `inside` and `commandClass`, their regular expressions, and the V8 engine that runs them, for the bash and path classes.

**What moves in dsh's README**, if E6 closes:

| Today | After |
|---|---|
| "The classifier is the trust (A2, G2) ... tested, not proved." | The shell and path classes are proved of the text, over W2's grammar and signatures (K1 to K12), by Rattle, against its trusted base above. The JSON parsing and the registry stay tested. The class still reaches the gate through the host's transport (tested) and the digest check (host, or P2). |
| C11's "What holds", as W2 states it: a command outside the language, or whose argv names an outside file where a signature says FILE, is denied. | The same, proved (K4 to K11). |
| C11's "What does not hold": links, configuration, defaults; and W2-A2, that the signatures state the programs. | Unchanged (K13). The container is still the boundary. |

## C7. The build plan, for the laptop's WSL distro only

Nothing in this section runs until the owner approves it. Windows is not a target: the build and the runs are in `rattle`, a WSL 2 distro of its own on the laptop (RUNS.md has its processor, kernel and memory). The plan was first written for an AMD box; the owner moved the spike to the laptop on 2026-12-19. The figures are the docs'; the spike measures its own.

**What the docs ask** (Rattle's `rattle/README.md`):

| Need | Figure |
|---|---|
| Processor | x86-64 with AVX2 (x86-64-v3). Rattle's threat model (`docs/THREAT_MODEL_DETAILS.md`): "Our model covers Intel's processors from Haswell, or Gracemont for small cores, and AMD's from Zen, but none that reports a feature or a CPUID leaf that is newer than the model" (Q5). The laptop's Intel Core Ultra 7 155H is in those families. |
| Memory | 16 GiB to use; 32 GiB to bootstrap. |
| Disk | About 10 GB. 100 GB only to run Rattle's own test suite, which the spike does not. |
| Time | Bootstrap: four to six hours on 12 cores with 32 GiB ("a healthy run can be silent for an hour"). The first build that checks the logic and the standard library: about 5 minutes on 12 cores. |
| Tools | Bazelisk installed as `bazel`; rustup (with the `x86_64-unknown-linux-musl` target); gcc; Bash 4.4 or later; GNU coreutils 8.31 or later; network access during the build. |
| Kernel | Building needs none in particular. Running the binary under the claim needs a kernel that behaves as Linux 6.18 intends (Q5). |

**What it pulls.** AnTT, built by Cargo, with its crates (the docs name `libc`, `num-bigint`, `mimalloc`); AnTT's own libraries; Rattle's logic and standard library as AnTT libraries; the x86 model in the same repository (`../x86-model`); and Bazel's module dependencies, which the docs read do not list (Q6). The docs read do not say whether Mathlib is pulled for an ordinary crate.

**The steps.** Each is one approved command or group. Paths are examples in the distro.

| Id | Step | Commands |
|---|---|---|
| B1 | Check the distro | `nproc; free -g; df -h ~; uname -r; grep -o -m1 'avx2' /proc/cpuinfo; grep -m1 'model name' /proc/cpuinfo; bash --version \| head -1; ls --version \| head -1; gcc --version \| head -1` |
| B2 | Install rustup, pinned | `curl --proto '=https' --tlsv1.2 -sSfO https://static.rust-lang.org/rustup/archive/<RUSTUP_VERSION>/x86_64-unknown-linux-gnu/rustup-init && echo '<RUSTUP_SHA256>  rustup-init' \| sha256sum -c - && chmod +x rustup-init && ./rustup-init -y` (the version and its published SHA-256 are written in when the owner approves the step; `sha256sum -c` refuses a mismatch). The Rust toolchain it then installs is the one AnTT's checkout pins, which rustup checks against its own manifest's hashes. |
| B3 | Install Bazelisk as `bazel`, pinned | `mkdir -p ~/.local/bin && curl -L -o ~/.local/bin/bazel https://github.com/bazelbuild/bazelisk/releases/download/<BAZELISK_VERSION>/bazelisk-linux-amd64 && echo "<BAZELISK_SHA256>  $HOME/.local/bin/bazel" \| sha256sum -c - && chmod +x ~/.local/bin/bazel` (a named release, not `latest`; its SHA-256 is written in at approval). The path is `$HOME` in double quotes: a `~` in quotes is not expanded, and `sha256sum` would look for a file named `~`. Bazelisk then fetches the Bazel version the repository pins; the run record lists that version and the binary's SHA-256. |
| B4 | Get Rattle, pinned | `git clone https://github.com/anthropics/rattle ~/src/rattle && cd ~/src/rattle && git checkout 3237c1496bb7566637d2bacf51c67d8c984d4e56` (main on 2026-12-17; the repository has no tags or releases) |
| B5 | Bootstrap the compiler | `cd ~/src/rattle/rattle && (cd ../antt && rustup target add x86_64-unknown-linux-musl) && ./bootstrap.sh` (four to six hours; the result is `build/rattle`) |
| B6 | A first proof, to see it works | `cd ~/src/rattle/rattle && echo hello \| bazel run //tests/programs/cat` |
| B7 | Build and prove the spike's crate | from the spike's Bazel module, set up as Rattle's `tests/outside` shows (read at step c): `bazel build //:dsh_classify`. A passing build prints nothing about its proofs but any axioms; the spike expects none. |
| B8 | Recheck the proofs without `rattle` (optional) | the recheck in `rattle/bootstrap/recheck/README.md` (read at step c), which checks a program's proofs with AnTT alone and compiles it with the bootstrap backend. This takes the `rattle` executable out of the trusted base for the rechecked binary, if `rattle` was wrong; for a hostile `rattle`, the README also asks for `KERNEL=both` and a sandbox or a fresh checkout. Run at step c, with both kernels, in the same checkout (RUNS.md, B8). |

The Bazel and AnTT caches stay in the distro and are not shared, as Rattle's README asks ("Do not share AnTT's or Bazel's cache with people or jobs that you do not trust").

## C8. Risks

| Id | Risk | What the spike does |
|---|---|---|
| R1 | **Research preview, not maintained.** No fixes will come. A bug that blocks the spike stays. | Pin one commit (B4), and pin and hash the tools that build it (B2, B3). Report a blocker; do not patch Rattle. |
| R2 | **Not security audited; known holes.** The threat model lists holes: stale AnTT caches have accepted false statements, a custom axiom can change meaning, editing during a build, misleading contracts. | No custom axioms. Clean caches before the final build. Read the contracts against the "contracts that mislead" list before relying on them. |
| R3 | **Front end bugs.** It "silently miscompiles some programs"; the proof is of the MIR it produced. | E2 and E5 compare behaviour; the contract is what is proved, so a miscompile shows as a difference. |
| R4 | **No registry, no packages.** Rattle assumes a monorepo driven by Bazel. | The spike's crate lives in its own Bazel module beside a local checkout. Nothing is published. |
| R5 | **Compile time of proofs.** Bootstrap takes hours; a crate's proofs may be slow, and "very large functions and crates can also exceed AnTT's step limit". Some safe code needs a handwritten proof. | Keep the crate small: bytes in, a class out, no generics, no traits of its own. Use `.dev` builds while writing proofs. Report the times. |
| R6 | **Library gaps.** Most of the standard library has no functional contracts, for example "what some iterators yield". | Write the byte loops by hand, with invariants, rather than through iterators. |
| R7 | **The binary can abort.** A stack or heap overflow meets any contract. | K14: a failure is `Unknown`. The handler limits the text's length (Q3). |
| R8 | **Two results, not one.** poly does not import Rattle's theorem, and v1.8 binds the command by name. | The host checks the digest (A6). P2 and P3 are asked of poly. |

## C9. Documents read

All through the web, as text, from `anthropics/rattle` on GitHub at main of 2026-12-17 (`3237c14`). No source file was opened: no `.rt`, `.antt`, `.rs`, `.bzl`, `BUILD.bazel` or `MODULE.bazel`. The repository's file list was read to find the documents.

| Document | How far | What it gave |
|---|---|---|
| `README.md` | read | the goals, the preview status, the security notes, the open questions |
| `rattle/README.md` | read | how it works, bootstrapping, requirements, times, build commands |
| `rattle/docs/GUIDE.md` | read | crates, contracts, `#[total]`, `#[unconfined]`, operators, what is missing |
| `rattle/docs/THREAT_MODEL.md` | read | what a build guarantees, the trusted base, the machine, known holes |
| `rattle/docs/THREAT_MODEL_DETAILS.md` | in part: what a proved build guarantees, the compiler's own proofs, what is trusted, the machine, what is not claimed | `main`'s limits on system calls; the IO clauses; the trusted table |
| `rattle/compiler/backend/refinement/README.md` | read | the backend's theorem and its assumptions |
| `rattle/compiler/backend/refinement/x86/README.md`, `.../model/README.md` | fetched, not used | |
| `rattle/bootstrap/README.md` | read | the bootstrap stages, the recheck, what it trusts |
| `x86-model/README.md` | read | the model's parts and its validation |
| `x86-model/x86/docs/CLAIM.md` | in part: the claim and its main limits | the processor claim |
| `x86-model/x86-user/docs/CLAIM.md` | in part: the claim and when it ends | the Linux claim |
| `antt/README.md` | in part: the trusted base | AnTT's trusted base |
| `antt/docs/primer.md` | in part: its sections, and text as bytes | how specs are written |
| `rattle/examples/exprc/README.md` | read | twins, a theorem about what an executable prints, the driver with no functional contract |
| `rattle/examples/chunks/README.md`, `rounding/README.md` | read, not used | |
| `rattle/examples/ray_tracer/README.md`, `zlib/README.md` | fetched, not read | |

The owner's list named "the x86-model CLAIM.md files": they are the two above. From poly: `docs/03-technical-spec.md` at v1.8.0, PT6.2 and PT6.5. From this repository: dsh's `SPEC.md` (C4, C11), `README.md`, `src/dsh.poly`, `src/dsh.policy.poly` and `src/handlers/`.

## C10. Open questions for the owner

| Id | Question |
|---|---|
| Q1 | **Closed.** dsh was amended under rule 7a, independent of Rattle: W1 closed C2's holes, and W2 stated the rule as a grammar and signatures. The contracts follow W2. |
| Q2 | **JSON in Rattle?** The spike leaves JSON parsing and the registry in JS. Proving them too would cover the whole classifier, at roughly twice the work. |
| Q3 | **Closed by W2.** The language's bound is 65,536 bytes (K4). The handler may also refuse a longer text without running the binary, which gives the same answer. |
| Q4 | **Standard input, not arguments.** The docs read show a Rattle program reading standard input (`exprc`'s driver), not its arguments, so C4 and K3 put the mode and the text on standard input, and the host's transport does the placing. Is a host change of that kind acceptable? |
| Q5 | **The machine.** Which processor, how many cores, how much memory, which kernel? (Answered for the laptop's WSL distro in RUNS.md; whether the processor reports a feature or a leaf newer than the model is not checked.) Rattle's claim needs a covered processor and a kernel that behaves as Linux 6.18 intends. |
| Q6 | **What B5 downloads.** Bazel's module dependencies and Cargo's crates are fetched during the build. Approve network access for B2 to B5 in the distro? |
| Q7 | **P2 and P3.** Ask for a digest on exec targets and a verdict field in the certificate, for a later poly version? |
| Q8 | **B8, the recheck.** Run it? It adds time but removes the `rattle` executable from the trusted base for the rechecked binary. (Run at W3's step c; see RUNS.md. A sandboxed or fresh-checkout run is still open.) |
| Q9 | **Who reads the twins.** The AnTT functions in `specs/` are the statement. Who reviews them against dsh's W2, and the signature constant against W2.3, byte for byte? |

## Named assumptions

| Id | Assumption | Where it is held |
|---|---|---|
| A1 | Rattle's trusted base (C6) is correct: AnTT, the front end, the definitions, the machine model, the driver, the bootstrap, the build. | Rattle; not checked by the spike |
| A2 | The laptop's processor, seen through WSL 2, and the distro's kernel are a processor and a kernel that Rattle's claim covers (Q5). | the owner, at B1 |
| A3 | The AnTT twins in `specs/` say what C3 says in plain words. | a person's review (Q9) |
| A4 | For a text in the accepted language, bash, run non-interactively with the default `IFS` and no aliases, builds the argv `words(t)` (dsh's W2-A1). | bash; tested by E5 |
| A5 | The host's exec transport, given `[mode, text]`, runs the binary with no arguments, writes the mode byte and then the text unchanged to its standard input, and returns standard output unchanged. | the host; tested by E5 |
| A6 | The host's transport runs only the binary whose SHA-256 it was given (until P2). | the host; tested by E7 |
| A7 | A failure of the binary reaches dsh as `Unclassified`, and so as `unknown`, denied. | dsh's machine and policy (proved there) |
| A8 | The JSON parsing and the registry in `table.mjs` are right. | dsh's tests, as today |
| A9 | The program's options, links, configuration and environment are outside the text (K13). | the container |
| A10 | No custom axiom is used; the build prints none. | the build output, read at B7 |
| A11 | The build caches are clean and not shared. | the distro's setup |
| A12 | No file is edited while a build verifies it. | the person running the build |
| A13 | The signatures state the real programs: every option that reads or writes a file is marked FILE (dsh's W2-A2). | a person, from each program's manual |

## Glossary

| Term | Meaning |
|---|---|
| **Accepted language** | The commands dsh's W2 classifies at all: up to 64 KiB of word bytes and spaces (K4). |
| **AnTT** | The proof assistant in which Rattle's contracts and proofs are written. |
| **Bazel, Bazelisk** | The build tool Rattle uses; Bazelisk fetches the version a repository pins. |
| **Certified handler** | A JavaScript file poly admits by digest, which reaches the world only through the capabilities its effect's labels grant. |
| **Contract** | A function's `requires` (what each caller proves) and `ensures` (what holds when it returns). |
| **Digest** | A SHA-256 hash of a file's bytes. |
| **Distro, WSL 2** | WSL 2 is Windows Subsystem for Linux: Linux in a light virtual machine. A distro is one Linux system under it, with its own disk; the spike's is named `rattle`. |
| **Equivalence run** | Running the JS classifier and the binary on the same texts and listing every difference. |
| **exec capability** | `exec.run(command, args)`, given to a handler whose effect has the `exec` label, for its declared commands only. |
| **Front end** | The part of Rattle's compiler that lowers source to MIR. It is trusted, not verified. |
| **MIR** | Rattle's intermediate form. Proofs are about it; the verified backend carries them to the executable. |
| **Path rule** | dsh's rule for a path inside the workspace (K1). |
| **Read list, write list, destroy list** | The programs whose row in dsh's table says `ShellRead`, `ShellWrite` or `ShellDestroy` (K10, K11). |
| **Row** | One program's line of dsh's table: its class and its signature, with its option words (dsh's W2.3, W3.1). |
| **Rule 7a** | The SPEC first, then tests by a separate writer from the SPEC alone, then the code, each its own commit. |
| **Round trip** | `words(render(a)) = a` for every argv `a` that `render` can write (K6). |
| **Shell rule** | dsh's rule for a bash command's class, as its W2 states it (K4 to K11). |
| **Signature** | dsh's statement of one program's options, the kind of each option's value (FILE, NUM, TEXT) and its operands (W2.3, K7). |
| **`#[total]`** | A Rattle mark: the function ends and never panics. Total code does no IO. |
| **Threat model** | Rattle's `docs/THREAT_MODEL_DETAILS.md`: what its claim covers and trusts, among it the processors its machine model covers. |
| **Twin** | An AnTT function with the same meaning as a Rattle function, used in contracts. The Rattle function's contract proves they agree. |
| **Verdict** | Rattle's result for a proved program, with the axioms it rests on. |
| **words, render** | `words(t)` splits a text of the accepted language into its argv; `render(a)` joins an argv with single spaces (K5, K6). |
| **Workspace** | The folder a session may work in; dsh's path rule says what is inside it. |
