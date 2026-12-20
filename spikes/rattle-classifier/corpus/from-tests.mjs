// Sources (a) and (b) of E1: the commands and paths of dsh's and pi's classifier tests,
// copied by hand from the test files named in each list, in file order, as data.
// A command (mode b) is a text given to commandClass or words, or the `command` of a
// `bash` call given to classOf. A path (mode p) is the `path` of a call given to classOf.
// A render case gives its argv joined by single spaces (as a text a classifier could get).
// The generated cases (dsh's T28d, pi's T22d) are not here: build.mjs takes them from
// the generators in the test files (extract.mjs).

const b = (text, from) => ({ mode: 'b', text, from });
const p = (text, from) => ({ mode: 'p', text, from });

// The outside list of W2.1, as both test files write it.
const OUTSIDE = [
  '\t', '\u0000', '\u001b', '\u007f', '\u00e9', '\u00a0', '\u2028',
  "'", '"', '\\', '$', '`', ';', '&', '|', '<', '>', '(', ')',
  '{', '}', '[', ']', '*', '?', '~', '!', '#', '^',
];

// ---------------------------------------------------------------------------------------
// (a) dsh
// ---------------------------------------------------------------------------------------

function dshClassifier() {
  const F = 'harnesses/dsh/test/classifier.test.mjs';
  const out = [];
  // T5, classOf for each registered tool: the paths and the bash commands.
  const t5 = `${F} T5 registered tools`;
  for (const x of ['notes.txt', '../secret.txt', 'img.png', '/etc/passwd', 'notes.txt', 'C:/x.txt',
    'notes.txt', '~/notes', 'notes.txt', 'a/../../b', 'sub', '../', 'notes.txt', '/etc/passwd']) out.push(p(x, t5));
  for (const x of ['ls', 'mkdir out', 'rm notes.txt', 'curl example.com']) out.push(b(x, t5));
  // T5 Unknown: frobnicate, a call with no tool, a tool that is a number: each has a path.
  // (pwsh's command is not a bash call; it is left out.)
  const t5u = `${F} T5 Unknown calls with a path`;
  for (const x of ['notes.txt', 'notes.txt', 'notes.txt']) out.push(p(x, t5u));
  // T5, the path rule of C4.
  const t5p = `${F} T5 path rule`;
  for (const x of ['notes.txt', 'sub/dir/file.txt', 'sub\\file.txt', '.hidden', '', '/etc/passwd',
    '\\server\\share', '~/notes', '~', 'C:/x.txt', 'c:x.txt', '..', '../secret.txt', '..\\secret.txt',
    'a/../../b', 'a\\..\\..\\b', 'a/..']) out.push(p(x, t5p));
  // T14: read, write, read_image and grep with each outside path.
  const t14 = `${F} T14`;
  for (const x of ['../secret.txt', '/etc/passwd', 'C:/x.txt', '~/notes', 'a/../../b']) {
    for (let i = 0; i < 4; i++) out.push(p(x, t14));
  }
  // T15.
  const t15 = `${F} T15`;
  for (const x of ['ls', 'git status', 'mkdir out', 'rm notes.txt', 'curl example.com', 'ls; rm notes.txt',
    'find . -delete', 'git log --textconv']) out.push(b(x, t15));
  for (const x of ['ls & rm notes.txt', 'ls | rm notes.txt', 'ls > out.txt', 'cat < notes.txt',
    'cat `echo notes.txt`', 'cat $(echo notes.txt)', 'ls\nrm notes.txt']) out.push(b(x, `${t15} compound`));
  for (const x of ['cat {..,x}/etc/passwd', 'cat ../secret.txt', 'cat /etc/passwd',
    'grep -f /etc/passwd todo notes.txt', 'grep --file=/etc/passwd todo notes.txt', 'ls $HOME', 'ls *',
    'cat ~/notes', 'ls ?', 'ls [ab]', 'ls }', 'ls ]', 'cat \\etc\\passwd', 'cat C:/x.txt', 'cat a/../../b',
    'cat a\\..\\..\\b']) out.push(b(x, `${t15} argument rule`));
  out.push(b('cat notes.txt', `${t15} inside path`));
  // T16.
  for (const x of ['cat link/passwd', 'git diff', 'npm test']) out.push(b(x, `${F} T16`));
  return out;
}

function dshW1() {
  const F = 'harnesses/dsh/test/w1.test.mjs';
  const out = [];
  for (const x of ["cat '/etc/passwd'", 'cat "/etc"/passwd', 'cat .\\./x', "find . '-delete'", 'find . -\\delete',
    'find . "-exec" rm x', "git diff '--output=x'", "rg '--pre=sh' todo", 'git log "--textconv"',
    'cat notes\\.txt']) out.push(b(x, `${F} rule 3`));
  for (const x of ['grep -f/etc/passwd x', 'grep -rf../x y', 'ls -I/etc', 'grep -fC:/x y', 'head -c../x',
    'tail -n/etc/x']) out.push(b(x, `${F} rule 4`));
  for (const x of ['cat a' + '\u0000' + 'b', 'cat a' + '\t' + 'b', 'cat a' + '\u001b' + 'b', 'cat a' + '\u007f' + 'b',
    'cat caf' + '\u00e9' + '.txt', 'cat a' + '\u00a0' + 'b', 'ls' + '\u2028' + 'x']) out.push(b(x, `${F} rule 2`));
  out.push(b('cat ' + 'a'.repeat(65533), `${F} rule 1`));
  for (const x of ['cat notes.txt', 'ls -la', 'grep -i todo notes.txt', 'tail -n 5 notes.txt', 'git log --oneline',
    'cat src/a.txt']) out.push(b(x, `${F} unchanged`));
  out.push(b('cat ' + 'a'.repeat(65532), `${F} unchanged, the longest`));
  out.push(b("cat '/etc/passwd'", `${F} through classOf`));
  out.push(b('cat notes.txt', `${F} through classOf`));
  return out;
}

function dshW2() {
  const F = 'harnesses/dsh/test/w2.test.mjs';
  const out = [];
  // T28a, words gives null.
  for (const x of ['', '   ', 'cat a\tb', ...OUTSIDE.map((ch) => 'cat no' + ch + 'tes.txt'), 'a'.repeat(65537)]) {
    out.push(b(x, `${F} T28a null`));
  }
  // T28a, words gives a list.
  for (const x of ['cat notes.txt', '  cat   notes.txt  ', 'cat notes.txt ', 'git log --format=%h']) {
    out.push(b(x, `${F} T28a words`));
  }
  // T28b, render: each argv joined by single spaces.
  const t28b = `${F} T28b render argv, joined`;
  for (const argv of [['cat', 'notes.txt'], [], [''], ['a b'], ['a\tb'], ['$x'],
    ['a'.repeat(32768), 'b'.repeat(32768)]]) out.push(b(argv.join(' '), t28b));
  // T28c.
  const t28c = `${F} T28c`;
  for (const x of T28C) out.push(b(x, t28c));
  return out;
}

// T28c of dsh and T22c of pi list the same commands, in the same order.
const T28C = [
  'git -C x status', 'X=1 ls', 'time ls', 'cat -- notes.txt', 'cat - ', 'ls -I x', 'head -5 notes.txt',
  'git log -3', 'rg --files', 'find . -type f -o -name x', 'find . -name', 'find . -name x notes.txt',
  'grep --fil=x todo notes.txt', 'grep --ignore-case=1 todo notes.txt', 'grep -e', 'grep', 'pwd notes.txt',
  'npm test x', 'npm run', 'npm run a b', 'rm /etc/x', 'git push /tmp/repo', 'git commit -F ../msg',
  'mkdir ../out', 'head -n x notes.txt', 'head -n -5 notes.txt', 'git log --max-count=5k',
  'grep /etc/passwd notes.txt', 'grep -e /etc/passwd notes.txt', 'git log --grep=/etc', 'find . -name /x',
  'find src -name a.txt -type f -maxdepth 2', 'ls -la src', 'head -n5 notes.txt', 'head --lines=5 notes.txt',
  'head --lines 5 notes.txt', 'grep -rn todo src', 'rg -i -g x todo src', 'git diff --stat src',
  'git log -n 3 --oneline', 'pwd', 'wc -l notes.txt src/a.txt', 'ls notes.txt -l',
  'git commit -m ../x', 'git commit -am msg', 'mkdir -p out/a', 'mkdir -m 755 out', 'npm run build',
  'cp -r src out',
  'rm -rf out', 'git push origin main', 'git reset --hard', 'git clean -fd',
];

function dshRuntime() {
  const F = 'harnesses/dsh/test/runtime.test.mjs';
  const out = [];
  // The bash commands of the session tests; commandClass is called on those that run.
  for (const x of ['ls', 'mkdir out', 'rm notes.txt', 'git diff']) out.push(b(x, `${F} bash calls`));
  for (const x of ['cat {..,x}/etc/passwd', 'cat ../secret.txt', 'cat /etc/passwd', 'grep -f /etc/passwd todo notes.txt',
    'grep --file=/etc/passwd todo notes.txt', 'ls $HOME', 'ls *', 'cat ~/notes',
    'curl example.com', 'ls; rm notes.txt', 'find . -delete', 'git log --textconv']) out.push(b(x, `${F} T15 sessions`));
  return out;
}

// dsh's SPEC rows T14 to T16 (E1 names them).
function dshSpec() {
  const F = 'harnesses/dsh/SPEC.md';
  const out = [];
  for (const x of ['../secret.txt', '/etc/passwd', 'C:/x.txt', '~/notes', 'a/../../b']) out.push(p(x, `${F} T14`));
  for (const x of ['ls', 'git status', 'mkdir out', 'rm notes.txt', 'curl example.com', 'ls; rm notes.txt',
    'find . -delete', 'git log --textconv', 'cat {..,x}/etc/passwd', 'cat ../secret.txt', 'cat /etc/passwd',
    'grep -f /etc/passwd todo notes.txt', 'grep --file=/etc/passwd todo notes.txt', 'ls $HOME', 'ls *',
    'cat ~/notes']) out.push(b(x, `${F} T15`));
  for (const x of ['git diff', 'cat link/passwd']) out.push(b(x, `${F} T16`));
  return out;
}

// W3 (the same lists in both files; pi's W3 is dsh's word for word).
// T29a and T23a: find by example. T29b and T23b: one minimal command per program of W2.3.
const W3_UNKNOWN = [
  'find . -exec', 'find . -execdir x', 'find . -ok x', 'find . -okdir x',
  'find . -delete', 'find . -fprint out', 'find . -fprint0 out', 'find . -fprintf out x', 'find . -fls out',
  'find . -name=x', 'find . --name x', 'find . -nam x', 'find . -print=x',
  'find -name x .', 'find . -name x src', 'find . -name', 'find . -maxdepth x',
  'find /etc -name x', 'find . -newer ../x', 'find . -', 'find . --',
];
const W3_READ = [
  'find', 'find .', 'find . src', 'find . -name x', 'find -name x',
  'find . -name -x',
  'find . -newer notes.txt -type f', 'find . -print -empty', 'find . -maxdepth 2 -mindepth 1',
  'find src -iname a.txt -path x',
];
const W3_MINIMAL = [
  'ls', 'cat', 'head', 'tail', 'wc', 'pwd', 'grep x', 'rg x', 'find .', 'git status', 'git diff', 'git log',
  'git show', 'mkdir', 'touch', 'cp', 'mv', 'git add', 'git commit', 'npm test', 'npm run x', 'rm', 'git push',
  'git reset', 'git clean',
];

function dshW3() {
  const F = 'harnesses/dsh/test/w3.test.mjs';
  const out = [];
  for (const x of W3_UNKNOWN) out.push(b(x, `${F} T29a Unknown`));
  for (const x of W3_READ) out.push(b(x, `${F} T29a ShellRead`));
  for (const x of W3_MINIMAL) out.push(b(x, `${F} T29b`));
  return out;
}

function piW3() {
  const F = 'harnesses/pi/test/w3.test.mjs';
  const out = [];
  for (const x of W3_UNKNOWN) out.push(b(x, `${F} T23a Unknown`));
  for (const x of W3_READ) out.push(b(x, `${F} T23a ShellRead`));
  for (const x of W3_MINIMAL) out.push(b(x, `${F} T23b`));
  return out;
}

export function dshTests() {
  return [...dshClassifier(), ...dshW1(), ...dshW2(), ...dshRuntime(), ...dshSpec(), ...dshW3()];
}

// ---------------------------------------------------------------------------------------
// (b) pi
// ---------------------------------------------------------------------------------------

function piW1() {
  const F = 'harnesses/pi/test/w1.test.mjs T21';
  const out = [];
  for (const x of ["find . '-delete'", 'find . -\\delete', 'find . "-exec" rm x', "git diff '--output=x'",
    "rg '--pre=sh' todo", 'git log "--textconv"', "cat '/etc/passwd'", 'cat "/etc"/passwd', 'cat .\\./x',
    'cat notes\\.txt', "'rm' notes.txt"]) out.push(b(x, `${F} rule 3`));
  for (const x of ['cat a\u0000b', 'cat a\tb', 'cat a\u001bb', 'cat a\u007fb', 'cat caf\u00e9.txt', 'cat a\u00a0b',
    'ls\u2028x']) out.push(b(x, `${F} rule 2`));
  out.push(b('cat ' + 'a'.repeat(65533), `${F} rule 1`));
  for (const x of ['ls', 'git status', 'grep todo notes.txt', 'find . -name notes.txt', 'git log --oneline',
    'cat /etc/passwd', 'grep -f/etc/passwd x']) out.push(b(x, `${F} unchanged or changed by W2`));
  out.push(b('cat ' + 'a'.repeat(65532), `${F} unchanged, the longest`));
  for (const x of ['mkdir out', 'rm notes.txt']) out.push(b(x, `${F} unchanged`));
  return out;
}

function piW2() {
  const F = 'harnesses/pi/test/w2.test.mjs';
  const out = [];
  for (const x of ['', '   ', 'cat a\tb', ...OUTSIDE.map((ch) => 'cat no' + ch + 'tes.txt'), 'a'.repeat(65537)]) {
    out.push(b(x, `${F} T22a null`));
  }
  for (const x of ['cat notes.txt', '  cat   notes.txt  ', 'cat notes.txt ', 'git log --format=%h']) {
    out.push(b(x, `${F} T22a words`));
  }
  const t22b = `${F} T22b render argv, joined`;
  for (const argv of [['cat', 'notes.txt'], [], [''], ['a b'], ['a\tb'], ['$x'], ['cat', 'a'.repeat(65533)]]) {
    out.push(b(argv.join(' '), t22b));
  }
  for (const x of T28C) out.push(b(x, `${F} T22c`));
  for (const x of ['cat /etc/passwd', 'cat notes.txt']) out.push(b(x, `${F} T22c through classOf`));
  for (const x of ['cat /etc/passwd', 'grep -f/etc/passwd x']) out.push(b(x, `${F} T22c T21 changed`));
  return out;
}

export function piTests() {
  return [...piW1(), ...piW2(), ...piW3()];
}
