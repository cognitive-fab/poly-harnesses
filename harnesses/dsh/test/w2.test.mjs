// Tests for amendment W2 of the dsh SPEC (test T28, parts T28a to T28d).
// Written from the amendment text alone, before the code (rule 7a).
// The signatures below are copied from W2.3 as data; none is imported from the code.

import { test } from 'node:test';
import assert from 'node:assert/strict';

const load = () => import(new URL('../host/harness.mjs', import.meta.url).href);

// A test name for an input: JSON, with every character outside 32..126 as \uXXXX.
const show = (x) => JSON.stringify(x).replace(/[^\x20-\x7e]/g,
  (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

// ---------------------------------------------------------------------------
// The signatures of W2.3, copied from the amendment text (not imported).
// ---------------------------------------------------------------------------

const opt = (kind, p = false) => ({ kind, p });

const SIGNATURES = [
  { program: ['ls'], cls: 'ShellRead', shortFlags: 'aAlhRrtSd1F', shortOpts: {},
    longFlags: ['--all', '--almost-all', '--human-readable', '--recursive', '--reverse'], longOpts: {},
    operands: 'FILE*' },
  { program: ['cat'], cls: 'ShellRead', shortFlags: 'nbsAETv', shortOpts: {},
    longFlags: [], longOpts: {}, operands: 'FILE*' },
  { program: ['head'], cls: 'ShellRead', shortFlags: 'qv', shortOpts: { n: opt('NUM'), c: opt('NUM') },
    longFlags: ['--quiet', '--verbose'], longOpts: { '--lines': opt('NUM'), '--bytes': opt('NUM') },
    operands: 'FILE*' },
  { program: ['tail'], cls: 'ShellRead', shortFlags: 'qv', shortOpts: { n: opt('NUM'), c: opt('NUM') },
    longFlags: ['--quiet', '--verbose'], longOpts: { '--lines': opt('NUM'), '--bytes': opt('NUM') },
    operands: 'FILE*' },
  { program: ['wc'], cls: 'ShellRead', shortFlags: 'lwcmL', shortOpts: {},
    longFlags: ['--lines', '--words', '--bytes', '--chars'], longOpts: {}, operands: 'FILE*' },
  { program: ['pwd'], cls: 'ShellRead', shortFlags: 'LP', shortOpts: {},
    longFlags: [], longOpts: {}, operands: 'none' },
  { program: ['grep'], cls: 'ShellRead', shortFlags: 'ivnclLrRwxHhsqEFo',
    shortOpts: { e: opt('TEXT', true), f: opt('FILE', true), m: opt('NUM'), A: opt('NUM'), B: opt('NUM'), C: opt('NUM') },
    longFlags: ['--ignore-case', '--invert-match', '--line-number', '--count', '--files-with-matches',
      '--recursive', '--word-regexp', '--line-regexp'],
    longOpts: { '--regexp': opt('TEXT', true), '--file': opt('FILE', true), '--max-count': opt('NUM') },
    operands: 'TEXT FILE*' },
  { program: ['rg'], cls: 'ShellRead', shortFlags: 'ivnclwxFsSHN',
    shortOpts: { e: opt('TEXT', true), f: opt('FILE', true), g: opt('TEXT'), t: opt('TEXT'), T: opt('TEXT'),
      m: opt('NUM'), A: opt('NUM'), B: opt('NUM'), C: opt('NUM') },
    longFlags: ['--hidden', '--ignore-case', '--fixed-strings', '--count', '--files-with-matches'],
    longOpts: { '--glob': opt('TEXT'), '--type': opt('TEXT') },
    operands: 'TEXT FILE*' },
  { program: ['git', 'status'], cls: 'ShellRead', shortFlags: 'sb', shortOpts: {},
    longFlags: ['--short', '--branch', '--porcelain'], longOpts: {}, operands: 'FILE*' },
  { program: ['git', 'diff'], cls: 'ShellRead', shortFlags: 'w', shortOpts: {},
    longFlags: ['--stat', '--name-only', '--name-status', '--cached', '--staged', '--no-color',
      '--no-ext-diff', '--no-textconv'], longOpts: {}, operands: 'FILE*' },
  { program: ['git', 'log'], cls: 'ShellRead', shortFlags: 'p', shortOpts: { n: opt('NUM') },
    longFlags: ['--oneline', '--stat', '--graph', '--all', '--decorate', '--name-only', '--no-ext-diff',
      '--no-textconv'],
    longOpts: { '--max-count': opt('NUM'), '--author': opt('TEXT'), '--grep': opt('TEXT'),
      '--since': opt('TEXT'), '--until': opt('TEXT'), '--format': opt('TEXT'), '--pretty': opt('TEXT') },
    operands: 'FILE*' },
  { program: ['git', 'show'], cls: 'ShellRead', shortFlags: '', shortOpts: {},
    longFlags: ['--stat', '--name-only', '--oneline', '--no-ext-diff', '--no-textconv'],
    longOpts: { '--format': opt('TEXT'), '--pretty': opt('TEXT') }, operands: 'FILE*' },
  { program: ['mkdir'], cls: 'ShellWrite', shortFlags: 'pv', shortOpts: { m: opt('TEXT') },
    longFlags: ['--parents', '--verbose'], longOpts: {}, operands: 'FILE*' },
  { program: ['touch'], cls: 'ShellWrite', shortFlags: 'amc', shortOpts: {},
    longFlags: [], longOpts: {}, operands: 'FILE*' },
  { program: ['cp'], cls: 'ShellWrite', shortFlags: 'rRafinpvu', shortOpts: {},
    longFlags: ['--recursive'], longOpts: {}, operands: 'FILE*' },
  { program: ['mv'], cls: 'ShellWrite', shortFlags: 'finvu', shortOpts: {},
    longFlags: [], longOpts: {}, operands: 'FILE*' },
  { program: ['git', 'add'], cls: 'ShellWrite', shortFlags: 'Auvn', shortOpts: {},
    longFlags: ['--all', '--update', '--verbose', '--dry-run'], longOpts: {}, operands: 'FILE*' },
  { program: ['git', 'commit'], cls: 'ShellWrite', shortFlags: 'aqv', shortOpts: { m: opt('TEXT'), F: opt('FILE') },
    longFlags: ['--all', '--amend', '--no-edit', '--allow-empty', '--quiet'],
    longOpts: { '--message': opt('TEXT'), '--file': opt('FILE') }, operands: 'FILE*' },
  { program: ['npm', 'test'], cls: 'ShellWrite', shortFlags: '', shortOpts: {},
    longFlags: [], longOpts: {}, operands: 'none' },
  { program: ['npm', 'run'], cls: 'ShellWrite', shortFlags: '', shortOpts: {},
    longFlags: [], longOpts: {}, operands: 'TEXT' },
  { program: ['rm'], cls: 'ShellDestroy', shortFlags: 'rRfivd', shortOpts: {},
    longFlags: ['--recursive', '--force'], longOpts: {}, operands: 'FILE*' },
  { program: ['git', 'push'], cls: 'ShellDestroy', shortFlags: 'funv', shortOpts: {},
    longFlags: ['--force', '--set-upstream', '--dry-run', '--tags', '--verbose'], longOpts: {}, operands: 'FILE*' },
  { program: ['git', 'reset'], cls: 'ShellDestroy', shortFlags: 'q', shortOpts: {},
    longFlags: ['--hard', '--soft', '--mixed', '--keep', '--quiet'], longOpts: {}, operands: 'FILE*' },
  { program: ['git', 'clean'], cls: 'ShellDestroy', shortFlags: 'fdnxXq', shortOpts: { e: opt('TEXT') },
    longFlags: ['--force', '--dry-run', '--quiet'], longOpts: {}, operands: 'FILE*' },
  // find: start points (FILE), then whole-word primaries (W2.3, "find").
  { program: ['find'], cls: 'ShellRead',
    primaries: { '-name': 'TEXT', '-iname': 'TEXT', '-path': 'TEXT', '-type': 'TEXT', '-maxdepth': 'NUM',
      '-mindepth': 'NUM', '-newer': 'FILE', '-print': null, '-empty': null } },
];

// The value pools of T28d. No TEXT or FILE value starts with '-'.
const FILE_INSIDE = ['notes.txt', 'src/a.txt', 'docs/todo.md', 'a/b/c', '.'];
const FILE_OUTSIDE = ['/etc/passwd', '../x', 'a/../../b', 'C:/x', '..'];
const NUM_DIGITS = ['0', '5', '120'];
const NUM_OTHER = ['5k', 'x', '../x'];
const TEXTS = ['todo', 'x', 'main', '/etc/passwd', '../x'];

// The outside list of W2.1: 7 characters, then the 22 printable ones.
const OUTSIDE = [
  '\t', '\u0000', '\u001b', '\u007f', '\u00e9', '\u00a0', '\u2028',
  '\'', '"', '\\', '$', '`', ';', '&', '|', '<', '>', '(', ')', '{', '}', '[', ']', '*', '?', '~', '!', '#', '^',
];

const SEED = 20261219;

// mulberry32, written here.
function mulberry32(seed) {
  let a = seed | 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// One generated case: { sig, argv, expected, forms }.
// The argv is built from the signature; the expected class is computed from
// the values put in: Unknown if any FILE value is outside or any NUM value is
// not digits, the program's class otherwise.
function makeCase(rnd) {
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
  // Half the cases draw only inside paths and digit counts, so every class
  // occurs often; the other half draw from the full pools.
  const clean = rnd() < 0.5;
  let bad = false;
  const forms = [];
  const value = (kind) => {
    if (kind === 'FILE') {
      const v = pick(clean ? FILE_INSIDE : FILE_INSIDE.concat(FILE_OUTSIDE));
      if (FILE_OUTSIDE.includes(v)) bad = true;
      return v;
    }
    if (kind === 'NUM') {
      const v = pick(clean ? NUM_DIGITS : NUM_DIGITS.concat(NUM_OTHER));
      if (!/^[0-9]+$/.test(v)) bad = true;
      return v;
    }
    return pick(TEXTS);
  };

  const sig = pick(SIGNATURES);
  const argv = [...sig.program];

  if (sig.primaries) {
    const starts = int(0, 3);
    for (let i = 0; i < starts; i++) argv.push(value('FILE'));
    const names = Object.keys(sig.primaries);
    const count = int(0, 4);
    for (let i = 0; i < count; i++) {
      const name = pick(names);
      const kind = sig.primaries[name];
      argv.push(name);
      if (kind) argv.push(value(kind));
      forms.push('primary');
    }
    return { sig, argv, expected: bad ? 'Unknown' : sig.cls, forms };
  }

  const flags = sig.shortFlags.split('');
  const shortOptChars = Object.keys(sig.shortOpts);
  const longOptNames = Object.keys(sig.longOpts);
  const kinds = [];
  if (flags.length) kinds.push('shortFlags');
  if (shortOptChars.length) kinds.push('shortOpt');
  if (sig.longFlags.length) kinds.push('longFlag');
  if (longOptNames.length) kinds.push('longOpt');

  const cluster = () => {
    const n = int(1, 3);
    let s = '';
    for (let i = 0; i < n; i++) s += pick(flags);
    return s;
  };

  // Each option is one unit of one or two words, kept whole when mixed with operands.
  const units = [];
  let gaveP = false;
  const count = kinds.length ? int(0, 4) : 0;
  for (let i = 0; i < count; i++) {
    const kind = pick(kinds);
    if (kind === 'shortFlags') {
      const c = cluster();
      units.push(['-' + c]);
      forms.push(c.length === 1 ? 'flag alone' : 'flag cluster');
    } else if (kind === 'longFlag') {
      units.push([pick(sig.longFlags)]);
      forms.push('long flag');
    } else if (kind === 'shortOpt') {
      const ch = pick(shortOptChars);
      const o = sig.shortOpts[ch];
      if (o.p) gaveP = true;
      let form = int(0, 3);
      if (form >= 2 && !flags.length) form -= 2;
      const v = value(o.kind);
      if (form === 0) { units.push(['-' + ch, v]); forms.push('-o X'); }
      else if (form === 1) { units.push(['-' + ch + v]); forms.push('-oX'); }
      else if (form === 2) { units.push(['-' + cluster() + ch, v]); forms.push('cluster ending -o, X'); }
      else { units.push(['-' + cluster() + ch + v]); forms.push('cluster ending -oX'); }
    } else {
      const name = pick(longOptNames);
      const o = sig.longOpts[name];
      if (o.p) gaveP = true;
      const v = value(o.kind);
      if (rnd() < 0.5) { units.push([name + '=' + v]); forms.push('--opt=X'); }
      else { units.push([name, v]); forms.push('--opt X'); }
    }
  }

  const operands = [];
  if (sig.operands === 'FILE*') {
    const n = int(0, 3);
    for (let i = 0; i < n; i++) operands.push(value('FILE'));
  } else if (sig.operands === 'TEXT') {
    operands.push(value('TEXT'));
  } else if (sig.operands === 'TEXT FILE*') {
    if (!gaveP) operands.push(value('TEXT'));
    const n = int(0, 3);
    for (let i = 0; i < n; i++) operands.push(value('FILE'));
  }

  // Mix option units and operands; operands keep their order.
  let u = 0;
  let o = 0;
  while (u < units.length || o < operands.length) {
    const takeUnit = o >= operands.length || (u < units.length && rnd() < 0.5);
    if (takeUnit) argv.push(...units[u++]);
    else argv.push(operands[o++]);
  }
  return { sig, argv, expected: bad ? 'Unknown' : sig.cls, forms };
}

// The words joined by runs of one to three spaces, with such a run before and after.
function spacedText(rnd, argv) {
  const run = () => ' '.repeat(1 + Math.floor(rnd() * 3));
  let s = run();
  for (const w of argv) s += w + run();
  return s;
}

// ---------------------------------------------------------------------------
// T28a, words.
// ---------------------------------------------------------------------------

const T28A_NULL = [
  { text: '' },
  { text: '   ' },
  { text: 'cat a\tb' },
  ...OUTSIDE.map((ch) => ({ text: 'cat no' + ch + 'tes.txt' })),
  { text: 'a'.repeat(65537), label: '"a" x 65537' },
];

for (const { text, label } of T28A_NULL) {
  test(`T28a words(${label ?? show(text)}) is null`, async () => {
    const { words } = await load();
    assert.equal(words(text), null);
  });
}

const T28A_WORDS = [
  ['cat notes.txt', ['cat', 'notes.txt']],
  ['  cat   notes.txt  ', ['cat', 'notes.txt']],
  ['cat notes.txt ', ['cat', 'notes.txt']],
  ['git log --format=%h', ['git', 'log', '--format=%h']],
];

for (const [text, expected] of T28A_WORDS) {
  test(`T28a words(${show(text)}) is ${show(expected)}`, async () => {
    const { words } = await load();
    assert.deepEqual(words(text), expected);
  });
}

// ---------------------------------------------------------------------------
// T28b, render.
// ---------------------------------------------------------------------------

test(`T28b render(${show(['cat', 'notes.txt'])}) is "cat notes.txt"`, async () => {
  const { render } = await load();
  assert.equal(render(['cat', 'notes.txt']), 'cat notes.txt');
});

const T28B_NULL = [
  { argv: [] },
  { argv: [''] },
  { argv: ['a b'] },
  { argv: ['a\tb'] },
  { argv: ['$x'] },
  // Two words of 32,768 letters: the render would be 65,537 characters.
  { argv: ['a'.repeat(32768), 'b'.repeat(32768)], label: '["a" x 32768, "b" x 32768]' },
];

for (const { argv, label } of T28B_NULL) {
  test(`T28b render(${label ?? show(argv)}) is null`, async () => {
    const { render } = await load();
    assert.equal(render(argv), null);
  });
}

// ---------------------------------------------------------------------------
// T28c, the class rule, by example.
// ---------------------------------------------------------------------------

const T28C = [
  ...[
    'git -C x status',
    'X=1 ls',
    'time ls',
    'cat -- notes.txt',
    'cat - ',
    'ls -I x',
    'head -5 notes.txt',
    'git log -3',
    'rg --files',
    'find . -type f -o -name x',
    'find . -name',
    'find . -name x notes.txt',
    'grep --fil=x todo notes.txt',
    'grep --ignore-case=1 todo notes.txt',
    'grep -e',
    'grep',
    'pwd notes.txt',
    'npm test x',
    'npm run',
    'npm run a b',
    'rm /etc/x',
    'git push /tmp/repo',
    'git commit -F ../msg',
    'mkdir ../out',
    'head -n x notes.txt',
    'head -n -5 notes.txt',
    'git log --max-count=5k',
  ].map((t) => [t, 'Unknown']),
  ...[
    'grep /etc/passwd notes.txt',
    'grep -e /etc/passwd notes.txt',
    'git log --grep=/etc',
    'find . -name /x',
    'find src -name a.txt -type f -maxdepth 2',
    'ls -la src',
    'head -n5 notes.txt',
    'head --lines=5 notes.txt',
    'head --lines 5 notes.txt',
    'grep -rn todo src',
    'rg -i -g x todo src',
    'git diff --stat src',
    'git log -n 3 --oneline',
    'pwd',
    'wc -l notes.txt src/a.txt',
    'ls notes.txt -l',
  ].map((t) => [t, 'ShellRead']),
  ...[
    'git commit -m ../x',
    'git commit -am msg',
    'mkdir -p out/a',
    'mkdir -m 755 out',
    'npm run build',
    'cp -r src out',
  ].map((t) => [t, 'ShellWrite']),
  ...[
    'rm -rf out',
    'git push origin main',
    'git reset --hard',
    'git clean -fd',
  ].map((t) => [t, 'ShellDestroy']),
];

for (const [text, cls] of T28C) {
  test(`T28c commandClass(${show(text)}) is ${cls}`, async () => {
    const { commandClass } = await load();
    assert.equal(commandClass(text), cls);
  });
}

// ---------------------------------------------------------------------------
// T28d, the round trip, generated.
// ---------------------------------------------------------------------------

const MAX_LISTED = 20;

// Runs `count` cases through `check`, which returns null when a case passes
// or a record of the failure. Returns the first MAX_LISTED failures and the total.
function runCases(count, check) {
  const failures = [];
  let failed = 0;
  for (let i = 0; i < count; i++) {
    let failure;
    try {
      failure = check(i);
    } catch (err) {
      failure = { case: i, threw: String(err && err.message ? err.message : err) };
    }
    if (failure) {
      failed++;
      if (failures.length < MAX_LISTED) failures.push(failure);
    }
  }
  return { failures, failed };
}

test('T28d the round trip, 5,000 generated argv values', async (t) => {
  const { commandClass, words, render } = await load();
  const COUNT = 5000;
  const rnd = mulberry32(SEED);
  t.diagnostic(`seed ${SEED}, cases ${COUNT}`);
  const byClass = {};
  const { failures, failed } = runCases(COUNT, (i) => {
    const { argv, expected } = makeCase(rnd);
    byClass[expected] = (byClass[expected] ?? 0) + 1;
    const spaced = spacedText(rnd, argv);
    const text = render(argv);
    if (text === null) return { case: i, argv, expected: 'a text', actual: 'render gave null' };
    const back = words(text);
    if (!Array.isArray(back) || back.length !== argv.length || back.some((w, k) => w !== argv[k])) {
      return { case: i, argv, text, expected: argv, actual: back };
    }
    const cls = commandClass(text);
    if (cls !== expected) return { case: i, argv, text, expected, actual: cls };
    const cls2 = commandClass(spaced);
    if (cls2 !== expected) return { case: i, argv, text: spaced, expected, actual: cls2 };
    return null;
  });
  t.diagnostic(`expected classes ${JSON.stringify(byClass)}`);
  t.diagnostic(`failed ${failed} of ${COUNT}`);
  assert.deepEqual(failures, [], `${failed} of ${COUNT} cases failed (first ${MAX_LISTED} listed)`);
});

test('T28d one outside character in one word, 1,000 cases', async (t) => {
  const { commandClass, words } = await load();
  const COUNT = 1000;
  const rnd = mulberry32(SEED);
  t.diagnostic(`seed ${SEED}, cases ${COUNT}`);
  const { failures, failed } = runCases(COUNT, (i) => {
    const { argv } = makeCase(rnd);
    const ch = OUTSIDE[i % OUTSIDE.length];
    const k = Math.floor(rnd() * argv.length);
    const pos = Math.floor(rnd() * (argv[k].length + 1));
    const changed = argv.slice();
    changed[k] = argv[k].slice(0, pos) + ch + argv[k].slice(pos);
    const text = changed.join(' ');
    const cls = commandClass(text);
    const w = words(text);
    if (cls !== 'Unknown' || w !== null) {
      return { case: i, argv: changed, text: show(text), expected: 'Unknown and null', actual: [cls, w] };
    }
    return null;
  });
  t.diagnostic(`failed ${failed} of ${COUNT}`);
  assert.deepEqual(failures, [], `${failed} of ${COUNT} cases failed (first ${MAX_LISTED} listed)`);
});

test('T28d one unlisted option after the program, 1,000 cases', async (t) => {
  const { commandClass } = await load();
  const COUNT = 1000;
  const rnd = mulberry32(SEED);
  t.diagnostic(`seed ${SEED}, cases ${COUNT}`);
  const { failures, failed } = runCases(COUNT, (i) => {
    const { sig, argv } = makeCase(rnd);
    const pool = sig.primaries ? ['-delete', '-exec'] : ['-I', '-z', '--pre=x', '--output=x'];
    const extra = pool[Math.floor(rnd() * pool.length)];
    const n = sig.program.length;
    const changed = [...argv.slice(0, n), extra, ...argv.slice(n)];
    const text = changed.join(' ');
    const cls = commandClass(text);
    if (cls !== 'Unknown') return { case: i, argv: changed, text, expected: 'Unknown', actual: cls };
    return null;
  });
  t.diagnostic(`failed ${failed} of ${COUNT}`);
  assert.deepEqual(failures, [], `${failed} of ${COUNT} cases failed (first ${MAX_LISTED} listed)`);
});
