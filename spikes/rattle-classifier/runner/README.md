# The equivalence corpus (E1) and the differential runner (E2)

*Step b of the Rattle spike, under rule 7a. Written from `SPEC.md` (C3, C5), dsh's amendment W2 and dsh's rows T14 to T16 alone. The writer did not read `table.mjs`'s code, and wrote no Rattle code.*

The runner gives each corpus entry to the JS classifier and to the binary, and lists every entry where the two answers differ. The JS side is `commandClass(text)` and `inside(path)` from `harnesses/dsh/src/handlers/table.mjs`. The binary side runs the binary as K3 says.

## Files

| File | What it is |
|---|---|
| `corpus/build.mjs` | Builds the corpus and writes `corpus/corpus.jsonl`. `--check` compares the file with a fresh build. |
| `corpus/from-tests.mjs` | Sources (a) and (b): the commands and paths of dsh's and pi's classifier tests, and dsh's T14 to T16, copied by hand. |
| `corpus/extract.mjs` | Takes the case generators of dsh's T28d and pi's T22d out of their test files. |
| `corpus/signatures.mjs` | The signatures of W2.3, copied as data, for the generated set. |
| `corpus/corpus.jsonl` | The corpus: one meta line, then one entry per line. |
| `corpus/dsh-test-inputs.jsonl` | Source (c), captured before this step. Unchanged. |
| `runner/bytes.mjs` | How an entry becomes the binary's bytes and JS's string, and the form that shows every byte. |
| `runner/differ.mjs` | The engine: the JS answer, the binary's answer, the comparison, the counts. |
| `runner/run.mjs` | The command line. |
| `runner/test/*.test.mjs`, `runner/test/fakes.mjs` | The runner's tests, and the fake binaries they write. |
| `.gitattributes` | Keeps `corpus/*.jsonl` byte for byte (no line-end change). |

## How to run

In the `rattle` distro (or any x86-64 Linux with Node 22.13 or later), from the repository root. From Windows, a folder on drive C is under `/mnt/c` in the distro.

```
node spikes/rattle-classifier/runner/run.mjs --binary PATH
node spikes/rattle-classifier/runner/run.mjs
node --test 'spikes/rattle-classifier/runner/test/*.test.mjs'
node spikes/rattle-classifier/corpus/build.mjs --check
```

The first line compares the binary at `PATH`. The second runs with no binary. The third runs the tests (about 7 s). The fourth checks that the corpus file is what the seed gives. Use `node spikes/rattle-classifier/corpus/build.mjs` with no option to write the file again.

The runner's options:

| Option | Meaning |
|---|---|
| `--binary PATH` | The binary. If it is not given, or `PATH` does not exist, the binary is absent. |
| `--corpus PATH` | Another corpus file. The default is `corpus/corpus.jsonl`. |
| `--rebuild` | Build the corpus afresh instead of reading the file. The header says whether the build equals the file. |
| `--seed N` | Implies `--rebuild`, with another seed for dsh's T28d part. |
| `--timeout MS` | The time allowed for one run of the binary. The default is 2000. |
| `--jobs N` | How many runs of the binary at once. The default is up to 8. |
| `--list-absent` | When the binary is absent, also write one line per entry. |

With a binary that starts in about 1 ms, a run of the whole corpus takes under a minute: a shell script that answers `Unknown` took 46 s on the laptop's distro.

## The corpus

**Where each source comes from.**

- **(a) `a-dsh-tests`.** These entries come from dsh's `classifier.test.mjs`, `w1.test.mjs`, the T28a to T28c parts of `w2.test.mjs`, and the `bash` commands of `runtime.test.mjs`. dsh's SPEC rows T14 to T16 are here too.
  - A command is a text given to `commandClass` or `words`, or the `command` of a `bash` call given to `classOf`.
  - A path is the `path` of a call given to `classOf`.
  - A T28b `render` case gives its argv joined by single spaces.
  - These were copied by hand, in file order, into `corpus/from-tests.mjs`. A scratch scan of every string literal in the six test files then found no command or path left out.
- **(b) `b-pi-tests`.** These are pi's `w1.test.mjs` and `w2.test.mjs`, copied the same way. They also hold pi's own 7,000 generated T22d cases, taken from pi's generator.
- **(c) `c-dsh-captured`.** These come from `corpus/dsh-test-inputs.jsonl`, which holds one call per line.
  - A `bash` call gives its `command`, and any call with a string `path` gives that path.
  - The calls inside a `run_code` call's `calls` list are read the same way.
- **(d) `d-generated`.** This is the generated set E1 lists, plus three additions (marked below).

**The generated set, part by part.**

| Part | What |
|---|---|
| `program alone` | Each program of W2.3, `find` included, with no word. |
| `program words` | Words near a program word: `git`, `npm`, `git -C x status`, `X=1 ls`, `time ls`, `/bin/ls`, and others. |
| `flags` | Each short flag alone, after the operands and doubled, and each long flag. Each long flag also comes with `=x`, with `=`, and in a single-dash form. All short flags of a program in one cluster. |
| `option forms` | Each option with a value, in each written form: `-f X`, `-fX`, a cluster ending in the option with `X` next (`-if X`), the same with `X` attached (`-ifX`), `--file=X` and `--file X`. These are crossed with every value of the option's kind: inside, outside and wrong. Also: the empty value `--file=`, an option last with no value after it, and `--name==5`. |
| `operands` | The operand patterns, with values of each kind, too few and too many. |
| `unlisted options` | Every ASCII letter and digit a program does not list, as `-c`. Also `--`, `-`, `---`, `--pre=x`, `--output=x`, `--help`, `--version`, `-I`, `-z`, `--=x`, and each long name with one letter less or one more. |
| `find` | Start points of each FILE value. Each primary with each value of its kind, and with no value. 33 words no signature lists as a primary, in three positions. |
| `bytes` | Each of the 256 byte values at the start, the middle and the end of the program word `cat` and of the operand `notes.txt`. Each byte also as the separator in place of the space, and as the whole text. For paths: each byte at the start, the middle and the end of `notes.txt` and of `..`, before `:x`, as the separator in `aX..Xb`, and alone. |
| `bytes as UTF-8 characters` | The same places, with the character of each code 128 to 255 written in UTF-8. *Addition.* |
| `length` | K4's bound by bytes: 65,536 and 65,537, reached by one word, by many words, and by leading or trailing spaces. Plus three long paths. |
| `unicode probes` | 35 code points (33 above 255, and U+0085 and U+00A0), in 8 command places and 6 path places. These are characters a Unicode-aware JS pattern could take for a space, a letter, a digit, a dot, a slash or a colon. Examples: U+212A, U+017F, U+FF21, U+2215, U+FEFF. *Addition.* |
| `T28d rendered`, `T28d spaced` | dsh's 5,000 T28d round-trip cases. Each argv is joined by single spaces ("rendered"), and also joined by runs of one to three spaces with runs before and after, as T28d step 3 tests. |
| `T28d outside character`, `T28d unlisted option` | dsh's other two T28d sets, of 1,000 cases each. |

The values used for each kind are these:

- **FILE:** `notes.txt`, `src/a.txt`, `.`, `.hidden`, `a..b`, `-x`, `/etc/passwd`, `../x`, `..`, `a/..`, `C:/x`, `c:x`, `z:`, `//x`, `~/x`, `a\..\b`, and others.
- **NUM:** `0`, `5`, `120`, `007`, a 20-digit number, `5k`, `x`, `../x`, `-5`, `+5`, `1.5`, `/etc/passwd`.
- **TEXT:** `todo`, `/etc/passwd`, `../x`, `%h`, `a=b`, `-x`, `C:/x`, and others.

The full lists are in `corpus/build.mjs`.

**The T28d cases are dsh's own.** `corpus/extract.mjs` cuts dsh's generator from `harnesses/dsh/test/w2.test.mjs`, from `const opt =` up to the T28a heading. It evaluates that code in a fresh `node:vm` context, then drives it as dsh's three T28d tests do: each set seeds its own mulberry32 with 20261219, and each round-trip case also draws its spaced text.

- No other part of the test file runs, and no classifier is loaded.
- pi's T22d is taken the same way, between its "T22d generator: begin" and "end" marks, with pi's own seed (also 20261219).
- A check done while building, not a test: on the 5,000 round-trip cases, dsh's `commandClass` gives the class the generator expects for every case. The rendered and the spaced texts were both checked, which shows the copy draws the same cases as dsh's test.

**Duplicates.** Within one part, an entry with the same mode and bytes as an earlier one is kept once. Its `count` says how often it came. So a part's cases are the sum of its counts: for example 5,000 for `T28d rendered`, held in 4,171 entries.

**The counts.**

| Source | Entries | Cases | Commands (b) | Paths (p) |
|---|---|---|---|---|
| `a-dsh-tests` | 177 | 262 | 157 | 20 |
| `b-pi-tests` | 10,675 | 12,130 | 10,675 | 0 |
| `c-dsh-captured` | 26 | 103 | 16 | 10 |
| `d-generated` | 23,711 | 24,967 | 20,044 | 3,667 |
| **total** | **34,589** | **37,462** | | |

The seed is 20261219. It is used only by dsh's T28d part. Every other part is a fixed list, so it gives the same entries each time. pi's T22d uses pi's own seed, read from pi's file.

**A committed file and a generator: both.**

- **The file is the corpus the runner reads.** Step c must run against a corpus fixed now, at step b, before the binary exists (rule 7a). It must not move if dsh's or pi's test files change later. The file also lets anyone grep for an entry.
- **The generator shows where every entry came from.** A test builds the corpus afresh and checks that it equals the committed file byte for byte. If a test file it reads changes, that test fails, and the change is seen.
- **The cost is size.** The file is 6.8 MB. A fifth of that, 1.4 MB, is 21 long texts of 65,536 bytes or more, which are stored as they are.

**The file's format.**

- The first line is the meta line: `corpus`, `format`, `seed`, `piSeed`, `entries`, `sources`.
- Then each entry is one line, with these fields:
  - `n`, the line's place, from 1;
  - `source`, `part`, and `mode`, which is `b` or `p`;
  - `enc`, then `text` or `hex`;
  - `count`;
  - `from`, the first place the entry came from.
- Lines end in a line feed.

## Bytes and strings

The binary reads bytes (K3, and K4 counts bytes). The JS functions take a string. One entry maps to both as follows.

- **`enc: "utf8"`, with a `text` field.** This is any entry that began as a JS string: from a test file, the captured calls, or generated text.
  - The binary gets the text in UTF-8.
  - JS gets the text itself.
  - The text has no lone surrogate, so UTF-8 gives it back exactly. `bytes.mjs` refuses a lone surrogate.
  - So `é` (U+00E9) in a test reaches the binary as the two bytes `c3 a9`, and the line separator U+2028 as `e2 80 a8`.
- **`enc: "latin1"`, with a `hex` field.** This is raw bytes that are not the UTF-8 of any string: a byte from 128 to 255 standing alone, in the `bytes` part. Raw bytes that are the UTF-8 of a string are stored as that string, so a `latin1` entry is never valid UTF-8; `checkEntry` refuses one that is.
  - The binary gets the bytes.
  - JS gets one character per byte, of the same code. So byte `e9` is the character U+00E9 for JS.
  - Raw bytes all below 128 are stored as `utf8`, since both rules give the same string.
- **What the binary reads.** It gets the mode byte (`b` is 0x62, `p` is 0x70), then the text's bytes, then the end of input. No line feed is added. An empty path is the mode byte alone.

Why this cannot hide a difference: any byte or character of 127 or more is outside the accepted language under both K4 and W2.1. So the mapping never moves a command across the language's edge. The path rule K1 looks only at ASCII bytes.

**The tests check the mapping.**

- Each of the 256 byte values comes out as that byte for the binary and that code for JS.
- Each of the characters 128 to 255 comes out as two bytes.
- Characters above 255 come out as their UTF-8, a leading U+FEFF included.
- Each entry survives JSON byte for byte.
- In a test with a fake binary, the bytes written to standard input are exactly the mode byte and the text, for all 256 values.

## The runner's answers

**The JS answer.** For a command it is `commandClass(text)`. For a path it is `Inside` when `inside(path)` is true, else `Outside`. If the function throws, the answer is `threw <message>`. If `commandClass` returns something that is not a string, the answer is `returned <value>`. Neither of these can match.

**The binary's answer.** The runner starts the binary with no arguments. It writes the mode byte and the text to the binary's standard input as one buffer, then closes it. It then waits for the end of the process, up to the timeout. The kinds of answer:

| Kind | When | The answer |
|---|---|---|
| `class` | Exit 0; standard output is exactly one of `ShellRead`, `ShellWrite`, `ShellDestroy`, `Unknown`, `Inside`, `Outside`, then a line feed; nothing on standard error. | the name |
| `junk` | Exit 0, and standard output is anything else (no line feed, two lines, a carriage return, nothing). | `junk "<bytes>"` |
| `stderr` | As `class`, but something was written to standard error. | `<name>, stderr "<bytes>"` |
| `exit` | A non-zero exit code, even with a right answer on standard output. | `exit N` (plus what standard output held) |
| `signal` | The process ended by a signal. | `signal SIGxxx` |
| `timeout` | The process did not end in time. It is killed with SIGKILL. | `timeout after N ms` |
| `spawn` | The process could not be started (for example, not executable). | `spawn error CODE` |
| `absent` | The binary is absent. | `binary absent` |

An entry matches only when the binary's answer is of kind `class` and equal to the JS answer. Every other kind is a difference (E4, K14), and is never a match.

The runner ignores a broken pipe on standard input. The binary may stop reading once it knows its answer, for example past 65,536 bytes, and K3 does not require it to read to the end.

**The output.** The output has these parts, in order:

- A header. It gives the seed, the corpus file and its SHA-256, the entries and cases, the JS table and its SHA-256, the binary and its SHA-256 (or why it is absent), and the timeout.
- One line per difference, in corpus order. Each line is fields separated by tabs:

  ```
  differ  <n>  <source>  <mode>  js=<answer>  binary=<answer>  text=<the text shown>
  ```

  The text is shown so that every byte can be seen, in printable ASCII on one line:
  - a byte from 0x20 to 0x7e stands for itself, except `\`, which is written `\\`;
  - any other byte is `\xHH`;
  - a run of more than 16 equal bytes is written once, then `\{N}`. So `cat a\{65532}` is `cat ` then 65,532 bytes `a`.

  `unshow` in `bytes.mjs` reads the form back, and a test checks that it gives the same bytes.
- A table of counts by source: entries, cases, match, differ, absent.
- The JS answers by source.
- The kinds of difference.
- A result line.

When the binary is absent, no line per entry is written, unless `--list-absent` is given.

**Exit codes.**

| Code | When |
|---|---|
| 0 | The binary was compared, and there is no difference. |
| 1 | The binary was compared, and there is at least one difference. |
| 2 | The binary is absent, so nothing was compared. The corpus is still counted by source and the seed printed. This is never 0, so a script cannot take an absent binary for a pass. |
| 3 | The runner could not run: a bad option, a corpus file missing or not well formed, or the JS table not loaded. |

## The tests

`runner/test/` holds three files.

- **`bytes.test.mjs`** tests the mapping, the show form and its reverse.
- **`corpus.test.mjs`** checks these:
  - the same seed gives the same corpus byte for byte;
  - the committed file equals a fresh build;
  - another seed changes the T28d parts and nothing else;
  - every source and every part is present;
  - the counts add up: 5,000, 5,000, 1,000 and 1,000 for each generator, and the captured file's every command and path is in source c;
  - the 256 byte values are in their places;
  - the samples of each source are present.
- **`runner.test.mjs`** uses fake binaries, which are small Node scripts written to the temporary folder at test time with mode 755. It checks these:
  - a match is counted;
  - a difference is one line with both answers;
  - a missing binary gives `binary absent` for all, counted;
  - a crash, an exit after a right answer, a signal, junk of eight kinds, standard error and a hang are each a difference;
  - a hang is killed at the timeout;
  - the mode byte and the text reach standard input unchanged, with bytes 0 to 255 and no argument;
  - a binary that answers without reading its input is fine;
  - the counts add up;
  - each exit code;
  - a run with no binary over the whole corpus;
  - `--rebuild`.

Last run in the `rattle` distro: 28 tests, 28 passed, in 8.5 s.

**On Windows** the same tests pass with Node 24, through `node --test "spikes/rattle-classifier/runner/test/*.test.mjs"`. The last full run there took 208 s, because starting Node on Windows is slow and one test starts it 524 times. A script cannot be started on its own on Windows. So there the tests start each fake with Node (`launchFor` in `fakes.mjs`, and the `launch` hook of `main`). The command line itself always starts the binary on its own, with no arguments.

## Choices, and questions on the SPEC

1. **Bytes versus strings.** The SPEC does not say how a JS string becomes bytes. A5 and C6 say only that the host's transport writes the text "unchanged". The runner uses UTF-8, the encoding Node writes a string in by default, and Latin-1 for raw bytes. *Question:* should the SPEC name UTF-8 for the transport (A5)?
2. **K4 counts bytes, W2.1 counts characters.** They agree inside the language, which is ASCII. They part only for texts that are `Unknown` under both, so no difference can come of it. *Question:* should K4 or W2.1 say so?
3. **Standard error.** K3 says the binary writes the class to standard output and makes no other system call of its own. The runner counts any output on standard error as a difference (`stderr`), though the host's transport might ignore it. *Question:* is that intended, or should standard error be ignored?
4. **A broken pipe** on standard input is not counted against the binary. K3 says it "reads its standard input", not that it reads to the end. *Question:* may the binary stop reading early?
5. **Mode bytes other than `b` and `p`.** No corpus entry uses one, and the SPEC does not say what the binary does with one, or with an empty input (no mode byte at all). *Question:* should K3 say, for example `Unknown`?
6. **pi's T22d cases are in source (b).** E1 names dsh's T28d only. pi's 7,000 generated cases are part of pi's classifier tests, so they are included, with pi's own seed. *Question:* keep them, or should (b) be pi's listed cases only?
7. **Paths from all calls.** In source (c), every call with a string `path` gives a path, even when the tool is not a file tool (for example `frobnicate`, which `classOf` calls `Unknown` without reading the path). It is harmless, since it only adds path entries.
8. **Two texts per T28d round-trip case.** "The 7,000 cases, rendered" is read as: each round-trip case's argv joined by single spaces, and also its spaced text, since T28d step 3 gives both to `commandClass`. The other two sets each have one text per case.
9. **Additions beyond E1.** Three parts are additions: `bytes as UTF-8 characters`, `unicode probes`, and the path places in `bytes`. They are where a gap between bytes and characters, or a Unicode-aware JS pattern, would show. On the corpus as built, the JS answers on the probes are `Unknown` for every command and `Inside` for every path, as K1 and K4 say.
10. **The exit code for an absent binary is 2, not 0,** so that nothing compared never reads as a pass.
11. **"Wrong" values.** For FILE, wrong means an empty value or one that starts with `-`. For NUM, it means not digits. TEXT has no wrong value.
    - Where W2.4 takes the next word as a value, a value that starts with `-` is still a value: `grep -f -x todo` reads `-x` as a FILE.
    - E1 does not say what "wrong" means. These are the writer's reading.

## Glossary

| Term | Meaning |
|---|---|
| **Binary** | The Rattle classifier built at step c: it reads a mode byte and a text on standard input and writes a class name (K3). |
| **Case** | One input as a test made it. Repeated inputs within a part are one entry with a count. |
| **Corpus** | The list of inputs the runner compares the two classifiers on (E1). |
| **Entry** | One line of the corpus: a source, a part, a mode, and the exact text. |
| **Fake binary** | A small script the tests write, which acts as the binary would in one way: right, wrong, crashing, hanging. |
| **JS answer** | What dsh's `commandClass` or `inside` gives for an entry. |
| **Latin-1** | Reading each byte as the character of the same code, 0 to 255. |
| **Mode byte** | The first byte the binary reads: `b` for a bash command, `p` for a path. |
| **mulberry32** | A small seeded pseudo-random function. The same seed gives the same numbers. |
| **Part** | A group of entries within a source, such as `option forms` or `T28d spaced`. |
| **Seed** | The number that starts mulberry32. Here 20261219, the seed of dsh's T28d. |
| **Show form** | The one-line, printable form of a text's bytes that the runner writes. |
| **Source** | Where an entry came from: (a) dsh's tests, (b) pi's tests, (c) the captured inputs, (d) the generated set. |
| **UTF-8** | The usual way of writing a string's characters as bytes. One to four bytes per character. |
