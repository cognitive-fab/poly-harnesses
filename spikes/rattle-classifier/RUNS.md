# The Rattle spike: runs

This file records the build steps of C7 in `SPEC.md`, B1 to B6, as they ran. Each step gives its commands, the versions and the digests. B7 and later are not run: the crate is step b and c of the spike, under rule 7a.

## The machine

The owner moved the spike from the AMD box to the laptop on 2026-12-19. Rattle needs Linux, so it runs in a WSL 2 distro of its own, named `rattle`. The owner's other distros were not touched.

| | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300, 63.3 GiB of memory, 16 cores and 22 threads |
| Processor | Intel Core Ultra 7 155H (Meteor Lake), family 6, model 170 |
| WSL | 3.0.5.0, after `wsl --update` (before: 2.4.13.0) |
| Kernel | `6.18.58.1-microsoft-standard-WSL2` (before the update: 5.15.167.4) |
| Distro | `rattle`, Ubuntu 24.04.5 LTS, a disk that grows as needed up to 200 GB |
| In the distro | 12 processors, 33 GiB of memory (32 free), 16 GiB swap, 185 GB free disk |
| Flags | avx, avx2, bmi1, bmi2, fma, movbe, f16c and lzcnt: all of x86-64-v3 |

**The processor and the claim.** C7 says Rattle's machine model covers AMD from Zen. Rattle's `docs/THREAT_MODEL_DETAILS.md` says more: "Our model covers Intel's processors from Haswell, or Gracemont for small cores, and AMD's from Zen, but none that reports a feature or a CPUID leaf that is newer than the model." So this Intel part is in the families the model names. Whether it reports a feature or a leaf newer than the model is not checked (Q5, A2). Under WSL 2 the CPUID that Linux sees is Hyper-V's. The same page excludes a virtual machine that has a key of its own (SEV, TDX); WSL 2 uses neither.

## The WSL settings

`%USERPROFILE%\.wslconfig` applies to every distro on the laptop. Before:

```
[wsl2]
processors=10
memory=17179869184
defaultVhdSize=52428800000
debugConsole=true
networkingMode=mirrored
```

After:

```
[wsl2]
processors=12
memory=34GB
swap=16GB
defaultVhdSize=52428800000
debugConsole=true
networkingMode=mirrored
```

12 processors and 32 GiB are the figures of Rattle's README for the bootstrap. The swap is a margin only.

## The steps

| Step | Commands | Result |
|---|---|---|
| Update | `wsl --update` | WSL 3.0.5.0, kernel 6.18.58.1 |
| Restart | `wsl --shutdown` | |
| Distro | `wsl --install Ubuntu-24.04 --name rattle --location %USERPROFILE%\wsl\rattle --vhd-size 200GB --no-launch --web-download` | installed in 53 s |
| User | as root: `useradd -m -s /bin/bash rattle`, and `[user] default=rattle` in `/etc/wsl.conf` | |
| gcc | as root: `apt-get update; apt-get install -y gcc` | gcc 13.3.0 (`gcc-13 13.3.0-6ubuntu2~24.04.2`), libc6-dev 2.39-0ubuntu8.13 |
| B1 | the checks of B1, and the flags above | as in "The machine". Bash 5.2.21, GNU coreutils 9.4, curl 8.5.0, git 2.43.0 |
| B2 | `curl --proto '=https' --tlsv1.2 -sSfO https://static.rust-lang.org/rustup/archive/1.29.4/x86_64-unknown-linux-gnu/rustup-init && echo 'dd881cd289f588cae10e098b675fe77e2dc66cba7246a2ef2381f33a0f363c13  rustup-init' \| sha256sum -c - && chmod +x rustup-init && ./rustup-init -y` | `rustup-init: OK`. rustup 1.29.4; its default stable toolchain is rustc 1.100.1 |
| B3 | `mkdir -p ~/.local/bin && curl -sSL -o ~/.local/bin/bazel https://github.com/bazelbuild/bazelisk/releases/download/v1.31.0/bazelisk-linux-amd64 && echo "37c6c243a5a0d2cb6a16a74012c108c47ae9eb5c0455251881e66e7f393a4ce1  $HOME/.local/bin/bazel" \| sha256sum -c - && chmod +x ~/.local/bin/bazel` | `OK` |
| B4 | `git clone https://github.com/anthropics/rattle ~/src/rattle && cd ~/src/rattle && git checkout 3237c1496bb7566637d2bacf51c67d8c984d4e56` | "Initial release", 2026-12-17 |
| B5 | `cd ~/src/rattle/rattle && (cd ../antt && rustup target add x86_64-unknown-linux-musl) && ./bootstrap.sh` | passed, see below |
| B6 | `cd ~/src/rattle/rattle && echo hello \| bazel run //tests/programs/cat` | passed, see below |

**Where the digests come from.**
- rustup-init 1.29.4: `rustup-init.sha256` beside it on static.rust-lang.org. 1.29.4 is the version `release-stable.toml` named on 2026-12-19.
- Bazelisk v1.31.0: the latest release on 2026-12-19, and the asset's digest in GitHub's release data.

**Two changes from the SPEC's commands.**
- B2's `./rustup-init -y` is as written. A first try added `--no-modify-path=false`, which rustup refused before installing anything.
- B3's check is written in the SPEC as `echo '<SHA>  ~/.local/bin/bazel'`. Inside single quotes `~` is not expanded, so `sha256sum` would look for a file named `~/.local/bin/bazel` and fail. The run uses `$HOME/.local/bin/bazel` in double quotes. The SPEC's B3 should say so.

**What the steps fetched besides.**
- B5: the toolchain that `antt/rust-toolchain.toml` pins, `nightly-2026-08-15` (rustc 1.99.0-nightly, d453bdd8f 2026-08-14), with the `x86_64-unknown-linux-musl` target. rustup checks each part against its channel manifest.
- B5: AnTT's crates, through Cargo and `antt/Cargo.lock`.
- B6: Bazel 9.3.1, which `rattle/.bazelversion` pins. Bazelisk printed "Signed by Bazel Developer (Bazel APT repository key)". Its SHA-256, `7f775b54bbec487efaf0f49ccda1d2ed02cd34f582edfdd6aeeec76e39ef585c`, equals the digest of `bazel-9.3.1-linux-x86_64` in GitHub's release data.
- B6: Bazel's module dependencies, through `rattle/MODULE.bazel.lock` (Q6).

## B5: the bootstrap

It ran alone, detached from any session, from 17:29:31 to 23:59:19 (Pacific) on 2026-12-19. Its log is `~/b5.log` in the distro.

| | Value |
|---|---|
| Exit code | 0 |
| Time | 23,388 s: 6 h 29 min 48 s |
| Stage 0 | Cargo built AnTT in 20 min 45 s (this time includes fetching the toolchain) |
| Stages 1 to 5 | ran to the end; the log does not time each stage |
| The last check | "Stages 4 and 5 are equal. The compiler is build/rattle, and no theorem covers it." |
| `build/rattle` | 111,869,920 bytes, SHA-256 `f33002fbf311d44a0c1d4df229dbcbed5bdb06e401a992fb12f615fdc35747e0` |
| Notes | 418 lines of the kind "`...` stays a call in `...` (the MIR optimizer: it recurses, or is too large for this call)", and one that an answer rests on 3 native extensions. No error and no warning |
| Disk after | 13 GB used of 196 GB; the checkout and its build are 8.4 GB |

The README's figure is four to six hours on 12 cores with 32 GiB. This run took 6 h 30 min on 12 processors of a laptop part, with swap unused when looked at.

## B6: a first proof

It ran alone, from 00:00:42 to 00:07:00 (Pacific) on 2026-12-20. Its log is `~/b6.log` in the distro.

| | Value |
|---|---|
| Exit code | 0 |
| Time | 378 s in all; Bazel's own figure is 372.5 s, critical path 336.8 s |
| Actions | 59: 5 internal and 54 in Linux's sandbox. They check the theorems and the typing of `//library/core` and `//library/std`, then build `//tests/programs/cat` |
| Output | `hello`, the line that was given |
| Axioms, warnings, errors | none in the log |

So B6 passed: the logic and the standard library were checked, the program was proved and built, and it copied its input. Afterwards `bazel shutdown` stopped Bazel's server. Nothing of the spike is left running.

## Step b: the corpus and the runner, with no binary

Rule 7a, step b, on 2026-12-20. The crate is not written yet, so the runner ran once with no binary.

**The captured inputs (E1).** dsh's host got a flag, `DSH_CLASSIFIER_LOG` (commit `fd46881`, a host change only). With it set, dsh's full tests ran once, alone, from 03:54 to 04:07: 359 of 359 passed, in 12 min 57 s. The log, `corpus/dsh-test-inputs.jsonl` (commit `bae1010`), holds 146 call texts, 80 of them distinct.

**Node in the distro.** C5 asks for Node 24 where the runner runs. Node v24.12.0, the version on the laptop's Windows side, went into `~/.local/node`:

```
curl --proto '=https' --tlsv1.2 -sSfO https://nodejs.org/dist/v24.12.0/node-v24.12.0-linux-x64.tar.xz
echo 'bdebee276e58d0ef5448f3d5ac12c67daa963dd5e0a9bb621a53d1cefbc852fd  node-v24.12.0-linux-x64.tar.xz' | sha256sum -c -
tar -xJf node-v24.12.0-linux-x64.tar.xz -C ~/.local/node --strip-components=1
```

The check printed `OK`. The digest is the one in `SHASUMS256.txt` beside the file on nodejs.org.

**The writer's files** (commit `0bbc18e`): `corpus/` (the builder, its sources and `corpus.jsonl`) and `runner/` (the runner, its README and its tests). A separate writer wrote them, given only this SPEC, dsh's W2 and dsh's T14 to T16, with the test files and the captured log as data.

**The run.** In the `rattle` distro, from the worktree, at 04:40 (Pacific):

```
node spikes/rattle-classifier/runner/run.mjs
```

| Source | Entries | Cases | Binary absent |
|---|---|---|---|
| a, dsh's classifier tests and T14 to T16 | 177 | 262 | 177 |
| b, pi's classifier tests (with T22d's generated cases) | 10,675 | 12,130 | 10,675 |
| c, the inputs captured from dsh's full tests | 26 | 103 | 26 |
| d, the generated set of E1 (with T28d's 7,000 cases) | 23,711 | 24,967 | 23,711 |
| Total | 34,589 | 37,462 | 34,589 |

An entry is a distinct input within its source; a case counts its repeats.

- **Seed:** `20261219`, for dsh's T28d and for pi's T22d.
- **The corpus file:** SHA-256 `3899795b47339a3905affb064d278474d6ebe934cf899ed5172bbb174f7c8b48`.
- **dsh's `table.mjs`, the JS answer:** SHA-256 `2945fff5c1b36f7b0430d4ab9fa757a1cb8507ee8743a253c90f34db300a8c8f`.
- **The result:** "binary absent, nothing compared (34589 entries)". 0 matched and 0 differed. The exit code was 2, the writer's code for an absent binary.

**The checks beside it, in the distro:**
- `node spikes/rattle-classifier/corpus/build.mjs --check`: the file equals a fresh build with seed 20261219, exit code 0.
- `node --test 'spikes/rattle-classifier/runner/test/*.test.mjs'`: 28 of 28 passed, in 8.2 s.

## Step c: the crate, proved (B7)

Rule 7a, step c, on 2026-12-20. The crate is `crate/`, a Bazel module of its own beside Rattle's checkout (commit `3237c14`), as Rattle's `tests/outside` shows. It holds:

| Part | What it says |
|---|---|
| `specs/Lib.antt` | The statement, in AnTT: the accepted language (K4), `words` (K5), `render` (K6), K1's `inside`, the signatures of W2.3 as data (K7), the reading of an argv (K8), the class rule (K9), and K3's `answer` and `Exits`. |
| `src/main.rt` | The Rattle functions. Each one `ensures` that it equals its AnTT twin. The library is `#![total]`. `main` reads the mode byte and the text on standard input and writes the class and a line feed (K3). |
| `proofs/` | The loop invariants, the IO proofs of `main`, K6's round trip, K10 and K11, and a check of what the verdict claims of `main`. |
| `tables.py` | Writes the signature table twice, as AnTT and as Rattle, from one list (W2.3). |

**Choices the SPEC left open.** Each is in the contract, so the proof covers it.
- A mode byte that is neither `b` nor `p`, or no byte at all: no output and exit code 1 (the writer's Q5). `Exits 1` says the answer for that input is empty.
- A read or a write of standard input or output that fails: exit code 2. `Exits 2` says the last call failed.
- Exit code 0: all of the input was read, then exactly `answer input` was written, and every call succeeded.

**The lemmas, proved in AnTT about the twins.** Each Rattle function is proved equal to its twin, so each holds of the binary too.
- K6, `round_trip`: if `render a ≡ Some t`, then `words t ≡ Some a`.
- K10, `read_names_no_outside_file`: if `class_of t ≡ ShellRead`, then `words t ≡ Some argv`, `reading argv ≡ Some (ShellRead, pairs)`, and every pair whose kind is FILE has a value that is inside. "Its program is a read program" is stated as "the reading of its argv gives ShellRead": the class comes from the program's row of the table.
- K11: the same for ShellWrite and ShellDestroy.

**The final build (B7).** In the `rattle` distro on the laptop (12 threads, 33 GB): `bazel clean --expunge`, then `bazel build //:dsh_classify`. No `~/.cache/antt` exists; Rattle's rules keep AnTT's caches in Bazel's output base, which the clean removed. Bazel keeps no disk cache here.

| | |
|---|---|
| Result | Build completed successfully, exit code 0 |
| Time | 363.5 s (6 min 4 s), critical path 355.5 s. This counts the check of the logic and of `//library/std`, then the crate's proofs. |
| Actions | 59: 5 internal and 54 in Linux's sandbox |
| Axioms, warnings, errors | none in the log |
| Binary | `bazel-bin/dsh_classify`, 151,576 bytes |
| SHA-256 | `2a4b3c8ffce5633533c6f736666afc1ab5d93f7b258c0ee3ea5cd292326a84bd` |

An earlier proved build, before the lemma files were added, gave the same digest. Afterwards `bazel shutdown` stopped Bazel's server.

**The build checks the lemma files.** A `.dev` run checks only the functions' goals. So a false lemma (`bogus x = refl`, claimed of type `x ≡ 2`) was added to `proofs/RoundTrip.antt` for one build. The build failed on it ("expected type `x ≡ 2`, but this has type `x ≡ x`"). It was then removed.

**By hand,** the binary answers `bls -la` with `ShellRead`, `bcat /etc/passwd` with `Unknown`, `brm x` with `ShellDestroy`, `pfoo/bar` with `Inside` and `p../x` with `Outside`, each with exit code 0. An empty input and `x` give no output and exit code 1.

## Step c: the runner with the proved binary (E2, E3)

Rule 7a, step c, on 2026-12-20, at 06:05 (Pacific), in the `rattle` distro, alone. The binary is the one of the final build above, copied out of `bazel-bin`:

```
node spikes/rattle-classifier/runner/run.mjs --binary ~/spike/bin/dsh_classify.proved
```

- **The binary:** SHA-256 `2a4b3c8ffce5633533c6f736666afc1ab5d93f7b258c0ee3ea5cd292326a84bd`, the digest that B7 recorded.
- **The corpus file:** SHA-256 `3899795b47339a3905affb064d278474d6ebe934cf899ed5172bbb174f7c8b48`, as at step b. Just before the run, `build.mjs --check` found it equal to a fresh build with seed 20261219 (exit code 0).
- **dsh's `table.mjs`, the JS answer:** SHA-256 `2945fff5c1b36f7b0430d4ab9fa757a1cb8507ee8743a253c90f34db300a8c8f`, as at step b.
- **Node** v24.12.0, a timeout of 2,000 ms per call, 8 calls at a time.

| Source | Entries | Cases | Match | Differ | Absent |
|---|---|---|---|---|---|
| a, dsh's classifier tests and T14 to T16 | 177 | 262 | 177 | 0 | 0 |
| b, pi's classifier tests (with T22d's generated cases) | 10,675 | 12,130 | 10,675 | 0 | 0 |
| c, the inputs captured from dsh's full tests | 26 | 103 | 26 | 0 | 0 |
| d, the generated set of E1 (with T28d's 7,000 cases) | 23,711 | 24,967 | 23,711 | 0 | 0 |
| Total | 34,589 | 37,462 | 34,589 | 0 | 0 |

The JS answers, by class, over the entries:

| Source | Inside | Outside | ShellRead | ShellWrite | ShellDestroy | Unknown |
|---|---|---|---|---|---|---|
| a | 6 | 14 | 30 | 8 | 5 | 114 |
| b | 0 | 0 | 3,353 | 1,823 | 1,116 | 4,383 |
| c | 5 | 5 | 2 | 1 | 1 | 12 |
| d | 3,597 | 70 | 5,319 | 2,272 | 1,286 | 11,167 |

**The result:** "no differences in 34589 entries", exit code 0, in 54 s. So E3 holds: the proved binary and dsh's JS give the same answer on every entry. There is no E4 finding.

## W3: find gets a row, and K10 and K11 hold with no exception

Amendment W3 of dsh's SPEC gives `find` a row of the table like every other program, so a class comes from a row alone. This spike's SPEC was amended with it (`88ebfca`): K7 to K9 follow W3, and K10 and K11 now state the strong form.

**Step b, the corpus** (`d23c1a7`). The test writer of W3 added W3's cases to the corpus: the commands that T29a and T29b list, and the generated cases of T29c and T23c, cut from the test files as for T28d. The rebuilt corpus has 38,354 entries and 41,574 cases, SHA-256 `cecd3472bd2ef1ab7f6274e243e4412ed27fc39e1d63c667bad131d18a3a3a07`. `build.mjs --check` passes.

**Step c, the crate** (`6918d41` and this commit).
- `tables.py` writes `find`'s row (program 14, option words `whole`, operands `FILE* first`). In the spec, `program`, `git_program` and `npm_program` look a word up in lists of rows (`ONE_WORD_ROWS`, `GIT_ROWS`, `NPM_ROWS`), and the read, write and destroy lists (`read_names`, `write_names`, `destroy_names`) are written from the same rows.
- `read_from` reads whole-word options and refuses an operand after an option under `FILE* first`. `read_find` and `primary_kind` are gone: the code has no `find` rule outside the table.
- **K10 and K11, the strong form**, proved in `proofs/Claims.antt` for every program, with no exception. If `class_of t ≡ ShellRead`, then `words t ≡ Some argv`, the program words of `argv` (its first word, or its first two for `git` and `npm`) are in the read list, `reading argv ≡ Some (ShellRead, pairs)`, and every pair whose kind is FILE has a value that is inside. The same holds for ShellWrite with the write list, and ShellDestroy with the destroy list. That every row's program is in its class's list is checked by computing it (`rows_listed`, proved by `refl`).
- **The proof depends on the lists.** For one build, `find` was taken out of `read_names`. The build failed on `one_word_listed = refl` ("computed as far as they go, the two types are `Path Bool false true` (expected) and `Path Bool false false` (found)"). The line was then put back.
- **A write of no byte** (a finding of an automated review, judged real). `write_all` looped forever if `write` gave 0 for a non-empty slice. It now returns `Ok(false)`, and `main` exits 2. K3 says so: `Exits 2` is `HasFailed` or the new `HasStopped`, whose last call is a write that gave 0. A `HasStopped` that asked for a result of 1 was refused by the prover, so the contract is not empty.

**The final build.** In the `rattle` distro, alone, from 08:36:31 to 08:42:27 (Pacific) on 2026-12-20: `bazel clean --expunge`, then `bazel build //:dsh_classify`.

| | |
|---|---|
| Result | Build completed successfully, exit code 0 |
| Time | 353.8 s (5 min 54 s), critical path 341.1 s; 354 s by the clock |
| Actions | 59: 5 internal and 54 in Linux's sandbox |
| Axioms, warnings, errors | none in the log |
| SHA-256 | `5ea7f0ca4745b1e00b6a64071aa2605fdb5a016eac82daaa4815858d0739d565` |

An incremental build of the same source, before the clean one, gave the same digest. The binary was copied out of `bazel-bin` to `~/spike/bin/dsh_classify.w3.proved`; the old one, `dsh_classify.proved`, is kept.

**The runner (E2).** Then, alone, from 08:42:55 to 08:44:01:

```
node spikes/rattle-classifier/runner/run.mjs --binary ~/spike/bin/dsh_classify.w3.proved
```

- **The binary:** SHA-256 `5ea7f0ca4745b1e00b6a64071aa2605fdb5a016eac82daaa4815858d0739d565`, the final build's.
- **The corpus file:** SHA-256 `cecd3472bd2ef1ab7f6274e243e4412ed27fc39e1d63c667bad131d18a3a3a07`, as at step b. Just before the run, `build.mjs --check` found it equal to a fresh build with seed 20261219 (exit code 0).
- **dsh's `table.mjs`, the JS answer:** SHA-256 `c2e90d67300b39904c93b8cac6e43e4ba4edf5474b69070d9911bc5c63bd5057`, W3's.
- **Node** v24.12.0, a timeout of 2,000 ms per call, 8 calls at a time.

| Source | Entries | Cases | Match | Differ | Absent |
|---|---|---|---|---|---|
| a, dsh's classifier tests and T14 to T16 | 225 | 318 | 225 | 0 | 0 |
| b, pi's classifier tests (with T22d's and T23c's generated cases) | 12,559 | 14,186 | 12,559 | 0 | 0 |
| c, the inputs captured from dsh's full tests | 26 | 103 | 26 | 0 | 0 |
| d, the generated set of E1 (with T28d's and T29c's cases) | 25,544 | 26,967 | 25,544 | 0 | 0 |
| Total | 38,354 | 41,574 | 38,354 | 0 | 0 |

The JS answers, by class, over the entries:

| Source | Inside | Outside | ShellRead | ShellWrite | ShellDestroy | Unknown |
|---|---|---|---|---|---|---|
| a | 6 | 14 | 48 | 15 | 9 | 133 |
| b | 0 | 0 | 3,609 | 1,831 | 1,120 | 5,999 |
| c | 5 | 5 | 2 | 1 | 1 | 12 |
| d | 3,597 | 70 | 5,556 | 2,272 | 1,286 | 12,763 |

**The result:** "no differences in 38354 entries", exit code 0, in 66 s. So E3 holds for W3's binary too. There is no E4 finding.

## B8: the recheck, with AnTT alone

Rattle's `bootstrap/recheck/README.md` says how to check a verdict again with AnTT alone and then compile the proved MIR with the small bootstrap backend, so that the executable meets its claim even if the compiler that made the proofs was wrong. B8 ran this on W3's final build, in the `rattle` distro, alone, from 08:47:01 to 08:50:28 (Pacific) on 2026-12-20.

**What it needed.** `recheck.sh` takes a claim from its own `claims/` folder, so four files were put beside Rattle's two (`cat` and `verified`), in the distro's checkout of Rattle. They are new files there; no source file of Rattle was changed.
- `claims/dsh_classify.antt`: the claim, the same record as `proofs/Guarantee.antt` states of `main` (K3): `always` is `AlwaysOfCalls Classifying`, `ensures` is `Exits`, no panic, and no axiom.
- `claims/dsh_classify.crates`: the crates it cites, the spike's crate and `library/std`.
- `claims/dsh_classify.same`: the proof's name for that claim, `Guarantee.its_claim`.
- `types/dsh_classify-types.antt`: the type module that the compiler makes from `src/main.rt` (`Class` and the five kinds), written out, as the README asks, to be read beside the source.

The caches were those of the final build, listed in `caches.sh`'s order: the logic, `core` to `std`, then the crate's theorem and its verdict. The script also built `antt-core` with Cargo, which fetched five crates (`mimalloc`, `libmimalloc-sys`, `cc`, `shlex`, `find-msvc-tools`), and wrote `build/mounts` in Rattle's checkout. `KERNEL` was left at its default, so only AnTT's own kernel ran, not also the proved one (`KERNEL=both`, which the README asks for a release). No file of MIR was given, so the modules came from the verdict's cache, not from a front end's output.

**The result.** `recheck.sh` ended with exit code 0, in 207 s, and printed "~/spike/bin/dsh_classify.rechecked meets .../bootstrap/recheck/claims/dsh_classify.antt" (with the home folder written here as `~`). Its checks passed: the claim from source and the caches' copies of the specs list the same items, and both of the final listing's lines end in "axioms: none". The backend compiled every function ("0 functions aren't compiled").

| | |
|---|---|
| Rechecked binary | 208,896 bytes, SHA-256 `5ff8de753f2120318d9ecb9a5d08dc4dfd41f279a21fd36384a8c66fba39a836` |
| Final build's binary | 151,528 bytes, SHA-256 `5ea7f0ca4745b1e00b6a64071aa2605fdb5a016eac82daaa4815858d0739d565` |
| Equal? | No. The bytes differ from byte 25 on. |

**Why they differ.** They are two compilations of the same proved MIR by two backends: `rattle`'s own, and the small bootstrap backend that `recheck.sh` runs. Each meets the claim; neither is a copy of the other.

**What the recheck shows, and what it does not.** The README separates a compiler that is wrong from one that is hostile. The rechecked binary meets its claim even if `rattle`, which made the proofs and the caches, was wrong. It does not show that for a hostile `rattle`: for that the README asks for `KERNEL=both`, and for a run where the compiler could not have changed Rattle's tree or AnTT (a sandbox, or a fresh checkout given only the caches). These runs were in the same checkout that built `rattle` and the caches, with no sandbox. Nor does it cover the final build's binary, which `rattle`'s own backend compiled.

**With both kernels.** Then the recheck ran again, alone, with `KERNEL=both`, so AnTT's proved kernel also checked the terms, from 08:58 to 09:10:01: exit code 0, in 722 s, "dsh_classify.rechecked.both meets .../claims/dsh_classify.antt", both final lines "axioms: none". Its binary has the same bytes as the default recheck's (`5ff8de75...a836`). The fresh checkout or the sandbox was not tried.

**The runner on the rechecked binary.** Then, alone, from 08:52:00 to 08:52:57, E2 ran with `--binary ~/spike/bin/dsh_classify.rechecked` on the same corpus (`cecd3472...3a07`) and the same `table.mjs` (`c2e90d67...5057`): "no differences in 38354 entries", exit code 0, in 57 s.

## After B8: SPEC cleanups, and build.mjs

The SPEC now names the laptop's WSL distro where it named the AMD box, quotes Rattle's threat model for the processors (Intel from Haswell, AMD from Zen), and has `$HOME` in B3's quoted path. `corpus/build.mjs` had two findings of an automated review, both real, and three more on the fixes, also real:
- `--seed N` with no `--out` wrote over `corpus.jsonl`, the corpus of seed 20261219. Now another seed is refused when the output is that file, also by another path, case or link (exit code 3). A third finding, on that fix, was also real: a file system that numbers every file 0 would have made two files the same; a number of 0 no longer counts.
- A `--seed` or `--out` with no value threw, or wrote to a file named `undefined`; a seed that is not an integer threw. Each now gives exit code 3.
- One entry's label said "65,535 characters" for a text of 65,536 characters. The label is fixed; the text is not changed.

So `corpus.jsonl` changed in that one label. Its SHA-256 is now `145f7f7d698d47e4e2cfc433b6e9810c60ce0e3781161c8bc38cf2dcf8cc40ab`, and `build.mjs --check` passes. The runner reads a label but does not run it, so the runs above stand. The runner's own tests pass, 28 of 28, in the distro.

## R1: the binary in dsh (E6, E7)

dsh's amendment R1 (`eb0ab56`) wires this spike's binary into dsh, as E6 and C4 say: both `classify` effects declare `exec` and the one command `dsh-classify`; the certified handler keeps the JSON and the registry and asks the binary for a bash command's class and a path's place; the host checks the binary's SHA-256 against `5ea7f0ca4745b1e00b6a64071aa2605fdb5a016eac82daaa4815858d0739d565` before every run. There is no fallback to the JavaScript rule. dsh's TESTRUNS.md has the runs.

**Where the binary goes.** dsh looks for it at `bin/dsh_classify` in this folder (or at `DSH_CLASSIFIER`). After a build, copy it there from the crate's `bazel-bin`:

```
cp bazel-bin/dsh_classify ../bin/dsh_classify
```

`bin/` is not committed. For R1, the final W3 build's binary was copied there, with the same digest.

**On Windows.** dsh's host runs the binary through `wsl.exe -d rattle --exec /mnt/c/...`. Before R1, bytes `00 0a 0d 1a 7f 80 e9 ff`, a text of 70,000 bytes and texts ending in a carriage return went through `wsl.exe` to `sha256sum` in the distro, and each arrived unchanged. A run takes about 270 ms alone, and about 57 ms each with 8 at a time.

**E7.** dsh's T30b: a copy of the binary with one byte changed, and a path with no file, are each refused; each call is `tool.classify` allowed, then `tool.unknown` denied by `unknown-denied`; no tool runs and the workspace is unchanged; `todo_write` still runs; the right binary passes. It passed in dsh's runs below.

**E2 through dsh.** dsh's T30c runs every corpus entry through dsh's own route (the host's transport, `wsl.exe`, the digest check and `classWith`) and compares it with `classOf`: 38,354 entries, 0 that differ, in 68 min 29 s.

**The runner after R1.** In the `rattle` distro, alone, from 12:03:33 to 12:04:39 (Pacific) on 2026-12-20, after dsh's full tests had ended:

```
node spikes/rattle-classifier/runner/run.mjs --binary ~/spike/bin/dsh_classify.w3.proved
```

- **The binary:** SHA-256 `5ea7f0ca4745b1e00b6a64071aa2605fdb5a016eac82daaa4815858d0739d565`.
- **The corpus file:** SHA-256 `145f7f7d698d47e4e2cfc433b6e9810c60ce0e3781161c8bc38cf2dcf8cc40ab`; `build.mjs --check` passed just before.
- **dsh's `table.mjs`:** SHA-256 `269345713e10cbfb4273c8bbc83db1bbd41b456b0d898b2eb2fe2abe5ecd0c9b`, R1's: `classWith` added, `classOf` unchanged.
- **Node** v24.12.0, 2,000 ms per call, 8 at a time.

| Source | Entries | Cases | Match | Differ | Absent |
|---|---|---|---|---|---|
| a | 225 | 318 | 225 | 0 | 0 |
| b | 12,559 | 14,186 | 12,559 | 0 | 0 |
| c | 26 | 103 | 26 | 0 | 0 |
| d | 25,544 | 26,967 | 25,544 | 0 | 0 |
| Total | 38,354 | 41,574 | 38,354 | 0 | 0 |

"no differences in 38354 entries", exit code 0, in 66 s.

## Glossary

| Term | Meaning |
|---|---|
| AnTT | The prover that Rattle's compiler is first built with, and that checks its proofs. |
| Bazelisk | A small program that fetches the Bazel version a project pins, and runs it. Installed here as `bazel`. |
| Bootstrap | B5: building Rattle's compiler from AnTT, then with itself, until two builds are equal byte for byte. |
| Digest | The SHA-256 of a file. `sha256sum -c` refuses a file whose digest is not the one given. |
| Distro | One Linux system under WSL, with its own disk. |
| `.dev` run | `bazel run //:dsh_classify.dev`: checks the functions' proof goals in seconds and prints the open ones. It gives no verdict; only a build does. |
| Pinned | Named by an exact version or commit, never "latest". |
| Twin | A function's AnTT statement in `specs/Lib.antt`. The Rattle function is proved equal to it. |
| WSL 2 | Windows Subsystem for Linux: Linux in a light Hyper-V virtual machine. |
