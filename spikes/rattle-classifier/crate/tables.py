"""Writes the signature table of dsh's W2.3 and W3.1 twice, as AnTT (specs) and as Rattle (src), from one list.

Run: python tables.py OUT. It writes OUT/table.antt and OUT/table.rt. Each is the table's part of specs/Lib.antt and
of src/main.rt, word for word; when the list changes, paste the new parts over the old ones."""
import sys
from pathlib import Path

OUT = Path(sys.argv[1])

FILES, PATTERN_FILES, NO_OPERAND, ONE_TEXT, FILES_FIRST = 0, 1, 2, 3, 4
PATTERN_NAMES = {FILES: "FILE*", PATTERN_FILES: "TEXT FILE*", NO_OPERAND: "none", ONE_TEXT: "TEXT",
                 FILES_FIRST: "FILE* first"}

# id, words, class, short flags, short FILE, short NUM, short TEXT, short (p),
# long flags, long FILE, long NUM, long TEXT, long (p), operands, option words (W3.1: GNU or whole)
P = []
def prog(pid, words, cls, sf="", sfile="", snum="", stext="", smark="", lf="", lfile="", lnum="", ltext="", lmark="", ops=FILES,
         option_words="GNU"):
    P.append(dict(id=pid, words=words, cls=cls, sf=sf, sfile=sfile, snum=snum, stext=stext, smark=smark,
                  lf=lf.split(), lfile=lfile.split(), lnum=lnum.split(), ltext=ltext.split(), lmark=lmark.split(), ops=ops,
                  option_words=option_words))

prog(1, "ls", "ShellRead", sf="aAlhRrtSd1F", lf="--all --almost-all --human-readable --recursive --reverse")
prog(2, "cat", "ShellRead", sf="nbsAETv")
prog(3, "head", "ShellRead", sf="qv", snum="nc", lf="--quiet --verbose", lnum="--lines --bytes")
prog(4, "tail", "ShellRead", sf="qv", snum="nc", lf="--quiet --verbose", lnum="--lines --bytes")
prog(5, "wc", "ShellRead", sf="lwcmL", lf="--lines --words --bytes --chars")
prog(6, "pwd", "ShellRead", sf="LP", ops=NO_OPERAND)
prog(7, "grep", "ShellRead", sf="ivnclLrRwxHhsqEFo", sfile="f", snum="mABC", stext="e", smark="ef",
     lf="--ignore-case --invert-match --line-number --count --files-with-matches --recursive --word-regexp --line-regexp",
     lfile="--file", lnum="--max-count", ltext="--regexp", lmark="--regexp --file", ops=PATTERN_FILES)
prog(8, "rg", "ShellRead", sf="ivnclwxFsSHN", sfile="f", snum="mABC", stext="egtT", smark="ef",
     lf="--hidden --ignore-case --fixed-strings --count --files-with-matches", ltext="--glob --type", ops=PATTERN_FILES)
prog(9, "mkdir", "ShellWrite", sf="pv", stext="m", lf="--parents --verbose")
prog(10, "touch", "ShellWrite", sf="amc")
prog(11, "cp", "ShellWrite", sf="rRafinpvu", lf="--recursive")
prog(12, "mv", "ShellWrite", sf="finvu")
prog(13, "rm", "ShellDestroy", sf="rRfivd", lf="--recursive --force")
prog(14, "find", "ShellRead", lf="-print -empty", lfile="-newer", lnum="-maxdepth -mindepth", ltext="-name -iname -path -type",
     ops=FILES_FIRST, option_words="whole")
prog(20, "git status", "ShellRead", sf="sb", lf="--short --branch --porcelain")
prog(21, "git diff", "ShellRead", sf="w",
     lf="--stat --name-only --name-status --cached --staged --no-color --no-ext-diff --no-textconv")
prog(22, "git log", "ShellRead", sf="p", snum="n",
     lf="--oneline --stat --graph --all --decorate --name-only --no-ext-diff --no-textconv",
     lnum="--max-count", ltext="--author --grep --since --until --format --pretty")
prog(23, "git show", "ShellRead", lf="--stat --name-only --oneline --no-ext-diff --no-textconv", ltext="--format --pretty")
prog(24, "git add", "ShellWrite", sf="Auvn", lf="--all --update --verbose --dry-run")
prog(25, "git commit", "ShellWrite", sf="aqv", sfile="F", stext="m",
     lf="--all --amend --no-edit --allow-empty --quiet", lfile="--file", ltext="--message")
prog(26, "git push", "ShellDestroy", sf="funv", lf="--force --set-upstream --dry-run --tags --verbose")
prog(27, "git reset", "ShellDestroy", sf="q", lf="--hard --soft --mixed --keep --quiet")
prog(28, "git clean", "ShellDestroy", sf="fdnxXq", stext="e", lf="--force --dry-run --quiet")
prog(30, "npm test", "ShellWrite", ops=NO_OPERAND)
prog(31, "npm run", "ShellWrite", ops=ONE_TEXT)

CLASSES = ["ShellRead", "ShellWrite", "ShellDestroy", "Unknown", "Inside", "Outside"]


def nums(text):
    return "".join(f"{ord(c)} ∷ " for c in text) + "[]"


def rbytes(text):
    return 'b"' + text + '"'


def lookup(group):
    """Name to id, for the programs of one word, of git or of npm."""
    items = [(p["words"].split()[-1], p["id"]) for p in P if (len(p["words"].split()) == 1) == (group == "single")
             and (group == "single" or p["words"].split()[0] == group)]
    return items


def spec_chain(var, cases, default, test):
    s = default
    for key, val in reversed(cases):
        s = f"cond ({test(key)}) {val}\n    ({s})" if False else f"cond ({test(key)}) ({val}) ({s})"
    return s


def spec_lines_chain(name, sig, var, cases, default, test, comment):
    out = [f"-- {comment}", f"abbrev pub {name} : {sig}", f"{name} {var} ="]
    # one case a line, closing parentheses at the end
    body = []
    for key, val, note in cases:
        body.append(f"  cond ({test(key)}) ({val}) ({'' if not note else ''}")
    lines = []
    for key, val, note in cases:
        lines.append(f"  cond ({test(key)}) ({val}) (" + (f" -- {note}" if note else ""))
    # AnTT comments run to the end of a line, so the note goes after the open parenthesis
    out += lines
    out.append(f"  {default}" + ")" * len(cases))
    return "\n".join(out) + "\n"


def code_chain(name, params, ret, ensures, cases, default, test, doc):
    out = [f"/// {doc}", f"fn {name}({params}) -> {ret}", f"    ensures {{ {ensures} }}", "{"]
    first = True
    for key, val, note in cases:
        kw = "if" if first else "} else if"
        out.append(f"    {kw} {test(key)} {{" + (f" // {note}" if note else ""))
        out.append(f"        {val}")
        first = False
    if cases:
        out.append("    } else {")
        out.append(f"        {default}")
        out.append("    }")
    else:
        out.append(f"    {default}")
    out.append("}")
    return "\n".join(out) + "\n"


spec = []
code = []

# Programs by name.
for group, fname, doc in (("single", "program", "The id of a program of one word, by that word, or 0."),
                          ("git", "git_program", "The id of a git program, by its second word, or 0."),
                          ("npm", "npm_program", "The id of an npm program, by its second word, or 0.")):
    items = lookup(group)
    cases = [(w, str(i), w) for w, i in items]
    rows = group.upper().replace("SINGLE", "ONE_WORD") + "_ROWS"
    lines = [f"-- {doc[:-1]}: the rows, each a name and an id, in order.", f"abbrev pub {rows} : List (List ℕ × ℕ)",
             f"{rows} ="]
    for w, i, _ in cases:
        lines.append(f"  ({nums(w)}, {i}) ∷ -- {w}")
    lines.append("  []")
    lines += [f"abbrev pub {fname} : List ℕ → ℕ", f"{fname} w = lookup {rows} w"]
    spec.append("\n".join(lines) + "\n")
    code.append(code_chain(fname, "w: &[u8]", "u8", f"result ≡ specs.{fname} w.now",
                           [(rbytes(w), v, None) for w, v, n in cases], "0", lambda k: f"same({k}, w)", doc))

# The class of each program.
cases = [(p["id"], p["cls"], p["words"]) for p in P]
spec.append(spec_lines_chain("program_class", "ℕ → Class", "p", cases, "Unknown", lambda k: f"eqb p {k}",
                             "The class of each program (W2.3)."))
code.append(code_chain("program_class", "p: u8", "Class", "result ≡ specs.program_class p",
                       [(k, f"Class::{v}", n) for k, v, n in cases], "Class::Unknown", lambda k: f"p == {k}",
                       "The class of each program (W2.3)."))

cases = [(p["id"], str(p["ops"]), f'{p["words"]}: {PATTERN_NAMES[p["ops"]]}') for p in P if p["ops"] != FILES]
spec.append(spec_lines_chain("operand_pattern", "ℕ → ℕ", "p", cases, "0", lambda k: f"eqb p {k}",
                             "The operand pattern of each program: 0 for FILE*, 1 for TEXT FILE*, 2 for none, 3 for TEXT, 4 for FILE* first."))
code.append(code_chain("operand_pattern", "p: u8", "u8", "result ≡ specs.operand_pattern p",
                       [(k, v, n) for k, v, n in cases], "FILES", lambda k: f"p == {k}",
                       "The operand pattern of each program (W2.3)."))

for key, fname, what in (("sf", "short_flags", "short flags"), ("sfile", "short_files", "short options with a FILE value"),
                         ("snum", "short_nums", "short options with a NUM value"),
                         ("stext", "short_texts", "short options with a TEXT value"),
                         ("smark", "short_marked", "short options marked (p)")):
    cases = [(p["id"], p[key], p["words"]) for p in P if p[key]]
    spec.append(spec_lines_chain(fname, "ℕ → List ℕ", "p", [(k, nums(v), f'{n}: {v}') for k, v, n in cases], "[]",
                                 lambda k: f"eqb p {k}", f"Each program's {what}."))
    code.append(code_chain(fname, "p: u8", "&'static [u8]", f"result.now ≡ specs.{fname} p",
                           [(k, rbytes(v), n) for k, v, n in cases], 'b""', lambda k: f"p == {k}",
                           f"Each program's {what}."))

for key, fname, what in (("lf", "long_flags", "long flags"), ("lfile", "long_files", "long options with a FILE value"),
                         ("lnum", "long_nums", "long options with a NUM value"),
                         ("ltext", "long_texts", "long options with a TEXT value"),
                         ("lmark", "long_marked", "long options marked (p)")):
    cases = [(p["id"], p[key], p["words"]) for p in P if p[key]]
    spec_cases = [(k, " ∷ ".join(f"({nums(n)})" for n in v) + " ∷ []", f'{w}: {" ".join(v)}') for k, v, w in cases]
    spec.append(spec_lines_chain(fname, "ℕ → List (List ℕ)", "p", spec_cases, "[]", lambda k: f"eqb p {k}",
                                 f"Each program's {what}."))
    # The code says whether a name is one of them, in the order of the list.
    code_cases = []
    for k, v, w in cases:
        expr = "false"
        for n in reversed(v):
            expr = f"same({rbytes(n)}, name) || ({expr})" if expr != "false" else f"same({rbytes(n)}, name) || false"
        code_cases.append((k, expr, w))
    code.append(code_chain(f"is_{fname[:-1]}" if False else f"in_{fname}", "p: u8, name: &[u8]", "bool",
                           f"result ≡ specs.has_name (specs.{fname} p) name.now", code_cases, "false",
                           lambda k: f"p == {k}", f"Whether a name is one of the program's {what}."))

# W3.1: the programs whose options are whole words.
cases = [(p["id"], "true", p["words"]) for p in P if p["option_words"] == "whole"]
spec.append(spec_lines_chain("whole_words", "ℕ → Bool", "p", cases, "false", lambda k: f"eqb p {k}",
                             "Whether a program's options are whole words (W3.1); else they are GNU's."))
code.append(code_chain("whole_words", "p: u8", "bool", "result ≡ specs.whole_words p", cases, "false",
                       lambda k: f"p == {k}", "Whether a program's options are whole words (W3.1)."))

# K10 and K11: the read, write and destroy lists, by the programs' words. Only the statement uses them.
for cls, fname in (("ShellRead", "read_names"), ("ShellWrite", "write_names"), ("ShellDestroy", "destroy_names")):
    names = [p["words"] for p in P if p["cls"] == cls]
    lines = [f"-- The programs whose row says {cls} (K10, K11), by their words.",
             f"abbrev pub {fname} : List (List (List ℕ))", f"{fname} ="]
    for n in names:
        lines.append("  (" + " ∷ ".join(f"({nums(w)})" for w in n.split()) + f" ∷ []) ∷ -- {n}")
    lines.append("  []")
    spec.append("\n".join(lines) + "\n")

# The class names that main writes.
sl = ["-- The line main writes for a class: its name and a line feed.", "abbrev pub class_line : Class → List ℕ"]
for c in CLASSES:
    sl.append(f"class_line {c} = {nums(c + chr(10))}")
spec.append("\n".join(sl) + "\n")
cl = ["/// The line main writes for a class: its name and a line feed.",
      "fn class_line(class: Class) -> &'static [u8]", "    ensures { result.now ≡ specs.class_line class }", "{",
      "    match class {"]
for c in CLASSES:
    cl.append(f'        Class::{c} => b"{c}\\n",')
cl += ["    }", "}"]
code.append("\n".join(cl) + "\n")

(OUT / "table.antt").write_text("\n".join(spec), encoding="utf-8", newline="\n")
(OUT / "table.rt").write_text("\n".join(code), encoding="utf-8", newline="\n")
print("ok", len(P), "programs")
