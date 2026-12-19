// Tests for amendment W2 (a grammar of accepted commands, and program
// signatures), test T22, parts T22a to T22d. Written from the amendment text
// alone, before the code (rule 7a). The signatures T22d uses are copied from
// W2.3 into this file, not imported from the code, so the code is checked
// against the text.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';

const load = () => import(new URL('../src/handlers/table.mjs', import.meta.url).href);

// The outside list of W2.1: tab (9), NUL (0), escape (27), 127, e acute (233),
// the no-break space (160), the line separator (8232), and the 22 printable
// characters W2.1 names.
const OUTSIDE = [
  '\t', '\u0000', '\u001b', '\u007f', '\u00e9', '\u00a0', '\u2028',
  "'", '"', '\\', '$', '`', ';', '&', '|', '<', '>', '(', ')',
  '{', '}', '[', ']', '*', '?', '~', '!', '#', '^',
];

test('T22 the outside list has the 29 characters W2.1 names', () => {
  assert.equal(OUTSIDE.length, 29);
  assert.equal(new Set(OUTSIDE).size, 29);
});

// ---------------------------------------------------------------- T22a, words

const wordsNull = [
  [''],
  ['   '],
  ['cat a\tb'],
  ...OUTSIDE.map((ch) => ['cat no' + ch + 'tes.txt']),
  ['a'.repeat(65537), '"a" x 65537 (65,537 characters)'],
];

for (const [text, label] of wordsNull) {
  const shown = label ?? JSON.stringify(text);
  test(`T22a words(${shown}) is null`, async () => {
    const { words } = await load();
    assert.equal(words(text), null);
  });
}

const wordsLists = [
  ['cat notes.txt', ['cat', 'notes.txt']],
  ['  cat   notes.txt  ', ['cat', 'notes.txt']],
  ['cat notes.txt ', ['cat', 'notes.txt']],
  ['git log --format=%h', ['git', 'log', '--format=%h']],
];

for (const [text, expected] of wordsLists) {
  test(`T22a words(${JSON.stringify(text)}) is ${JSON.stringify(expected)}`, async () => {
    const { words } = await load();
    assert.deepEqual(words(text), expected);
  });
}

// --------------------------------------------------------------- T22b, render

test(`T22b render(${JSON.stringify(['cat', 'notes.txt'])}) is "cat notes.txt"`, async () => {
  const { render } = await load();
  assert.equal(render(['cat', 'notes.txt']), 'cat notes.txt');
});

const renderNull = [
  [[]],
  [['']],
  [['a b']],
  [['a\tb']],
  [['$x']],
  [['cat', 'a'.repeat(65533)], '["cat", "a" x 65533] (render would be 65,537 characters)'],
];

for (const [argv, label] of renderNull) {
  const shown = label ?? JSON.stringify(argv);
  test(`T22b render(${shown}) is null`, async () => {
    const { render } = await load();
    if (label !== undefined) {
      assert.equal(argv.join(' ').length, 65537, 'the joined words have 65,537 characters');
    }
    assert.equal(render(argv), null);
  });
}

// ------------------------------------------------ T22c, the class rule, by example

const classCases = [
  // Unknown
  ['git -C x status', 'Unknown'],
  ['X=1 ls', 'Unknown'],
  ['time ls', 'Unknown'],
  ['cat -- notes.txt', 'Unknown'],
  ['cat - ', 'Unknown'],
  ['ls -I x', 'Unknown'],
  ['head -5 notes.txt', 'Unknown'],
  ['git log -3', 'Unknown'],
  ['rg --files', 'Unknown'],
  ['find . -type f -o -name x', 'Unknown'],
  ['find . -name', 'Unknown'],
  ['find . -name x notes.txt', 'Unknown'],
  ['grep --fil=x todo notes.txt', 'Unknown'], // an abbreviation
  ['grep --ignore-case=1 todo notes.txt', 'Unknown'], // a flag with a value
  ['grep -e', 'Unknown'],
  ['grep', 'Unknown'], // no pattern
  ['pwd notes.txt', 'Unknown'],
  ['npm test x', 'Unknown'],
  ['npm run', 'Unknown'],
  ['npm run a b', 'Unknown'],
  ['rm /etc/x', 'Unknown'],
  ['git push /tmp/repo', 'Unknown'],
  ['git commit -F ../msg', 'Unknown'],
  ['mkdir ../out', 'Unknown'],
  ['head -n x notes.txt', 'Unknown'],
  ['head -n -5 notes.txt', 'Unknown'],
  ['git log --max-count=5k', 'Unknown'],
  // ShellRead
  ['grep /etc/passwd notes.txt', 'ShellRead'],
  ['grep -e /etc/passwd notes.txt', 'ShellRead'],
  ['git log --grep=/etc', 'ShellRead'],
  ['find . -name /x', 'ShellRead'],
  ['find src -name a.txt -type f -maxdepth 2', 'ShellRead'],
  ['ls -la src', 'ShellRead'],
  ['head -n5 notes.txt', 'ShellRead'],
  ['head --lines=5 notes.txt', 'ShellRead'],
  ['head --lines 5 notes.txt', 'ShellRead'],
  ['grep -rn todo src', 'ShellRead'],
  ['rg -i -g x todo src', 'ShellRead'],
  ['git diff --stat src', 'ShellRead'],
  ['git log -n 3 --oneline', 'ShellRead'],
  ['pwd', 'ShellRead'],
  ['wc -l notes.txt src/a.txt', 'ShellRead'],
  ['ls notes.txt -l', 'ShellRead'],
  // ShellWrite
  ['git commit -m ../x', 'ShellWrite'],
  ['git commit -am msg', 'ShellWrite'],
  ['mkdir -p out/a', 'ShellWrite'],
  ['mkdir -m 755 out', 'ShellWrite'],
  ['npm run build', 'ShellWrite'],
  ['cp -r src out', 'ShellWrite'],
  // ShellDestroy
  ['rm -rf out', 'ShellDestroy'],
  ['git push origin main', 'ShellDestroy'],
  ['git reset --hard', 'ShellDestroy'],
  ['git clean -fd', 'ShellDestroy'],
];

for (const [command, expected] of classCases) {
  test(`T22c commandClass(${JSON.stringify(command)}) is ${expected}`, async () => {
    const { commandClass } = await load();
    assert.equal(commandClass(command), expected);
  });
}

const callCases = [
  [{ tool: 'bash', command: 'cat /etc/passwd' }, 'Unknown'],
  [{ tool: 'bash', command: 'cat notes.txt' }, 'ShellRead'],
];

for (const [call, expected] of callCases) {
  const callText = JSON.stringify(call);
  test(`T22c classOf(${JSON.stringify(callText)}) is ${expected}`, async () => {
    const { classOf } = await load();
    assert.equal(classOf(callText), expected);
  });
}

// T21's two cases that W2.6 changed.
const t21Changed = [
  ['cat /etc/passwd', 'Unknown'],
  ['grep -f/etc/passwd x', 'Unknown'],
];

for (const [command, expected] of t21Changed) {
  test(`T22c T21 changed by W2.6: commandClass(${JSON.stringify(command)}) is ${expected}`, async () => {
    const { commandClass } = await load();
    assert.equal(commandClass(command), expected);
  });
}

// -------------------------------------------- T22d, the round trip, generated

// T22d generator: begin

const SEED = 20261219;
const ROUND_TRIP_COUNT = 5000;
const OUTSIDE_COUNT = 1000;
const UNLISTED_COUNT = 1000;

// mulberry32: a 32-bit seeded pseudo-random function, values in [0, 1).
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A signature, copied from the table of W2.3.
// shortValues and longValues: [name, kind, true when marked (p)].
function sig(cls, shortFlags, shortValues, longFlags, longValues, operands) {
  return {
    cls,
    shortFlags: shortFlags === '' ? [] : shortFlags.split(' '),
    shortValues,
    longFlags: longFlags === '' ? [] : longFlags.split(' '),
    longValues,
    operands,
  };
}

const SIGNATURES = {
  'ls': sig('ShellRead', 'a A l h R r t S d 1 F', [],
    '--all --almost-all --human-readable --recursive --reverse', [], 'FILE*'),
  'cat': sig('ShellRead', 'n b s A E T v', [], '', [], 'FILE*'),
  'head': sig('ShellRead', 'q v', [['n', 'NUM'], ['c', 'NUM']],
    '--quiet --verbose', [['--lines', 'NUM'], ['--bytes', 'NUM']], 'FILE*'),
  'tail': sig('ShellRead', 'q v', [['n', 'NUM'], ['c', 'NUM']],
    '--quiet --verbose', [['--lines', 'NUM'], ['--bytes', 'NUM']], 'FILE*'),
  'wc': sig('ShellRead', 'l w c m L', [], '--lines --words --bytes --chars', [], 'FILE*'),
  'pwd': sig('ShellRead', 'L P', [], '', [], 'none'),
  'grep': sig('ShellRead', 'i v n c l L r R w x H h s q E F o',
    [['e', 'TEXT', true], ['f', 'FILE', true], ['m', 'NUM'], ['A', 'NUM'], ['B', 'NUM'], ['C', 'NUM']],
    '--ignore-case --invert-match --line-number --count --files-with-matches --recursive --word-regexp --line-regexp',
    [['--regexp', 'TEXT', true], ['--file', 'FILE', true], ['--max-count', 'NUM']], 'TEXT FILE*'),
  'rg': sig('ShellRead', 'i v n c l w x F s S H N',
    [['e', 'TEXT', true], ['f', 'FILE', true], ['g', 'TEXT'], ['t', 'TEXT'], ['T', 'TEXT'],
      ['m', 'NUM'], ['A', 'NUM'], ['B', 'NUM'], ['C', 'NUM']],
    '--hidden --ignore-case --fixed-strings --count --files-with-matches',
    [['--glob', 'TEXT'], ['--type', 'TEXT']], 'TEXT FILE*'),
  'git status': sig('ShellRead', 's b', [], '--short --branch --porcelain', [], 'FILE*'),
  'git diff': sig('ShellRead', 'w', [],
    '--stat --name-only --name-status --cached --staged --no-color --no-ext-diff --no-textconv', [], 'FILE*'),
  'git log': sig('ShellRead', 'p', [['n', 'NUM']],
    '--oneline --stat --graph --all --decorate --name-only --no-ext-diff --no-textconv',
    [['--max-count', 'NUM'], ['--author', 'TEXT'], ['--grep', 'TEXT'], ['--since', 'TEXT'],
      ['--until', 'TEXT'], ['--format', 'TEXT'], ['--pretty', 'TEXT']], 'FILE*'),
  'git show': sig('ShellRead', '', [],
    '--stat --name-only --oneline --no-ext-diff --no-textconv',
    [['--format', 'TEXT'], ['--pretty', 'TEXT']], 'FILE*'),
  'mkdir': sig('ShellWrite', 'p v', [['m', 'TEXT']], '--parents --verbose', [], 'FILE*'),
  'touch': sig('ShellWrite', 'a m c', [], '', [], 'FILE*'),
  'cp': sig('ShellWrite', 'r R a f i n p v u', [], '--recursive', [], 'FILE*'),
  'mv': sig('ShellWrite', 'f i n v u', [], '', [], 'FILE*'),
  'git add': sig('ShellWrite', 'A u v n', [], '--all --update --verbose --dry-run', [], 'FILE*'),
  'git commit': sig('ShellWrite', 'a q v', [['m', 'TEXT'], ['F', 'FILE']],
    '--all --amend --no-edit --allow-empty --quiet',
    [['--message', 'TEXT'], ['--file', 'FILE']], 'FILE*'),
  'npm test': sig('ShellWrite', '', [], '', [], 'none'),
  'npm run': sig('ShellWrite', '', [], '', [], 'TEXT'),
  'rm': sig('ShellDestroy', 'r R f i v d', [], '--recursive --force', [], 'FILE*'),
  'git push': sig('ShellDestroy', 'f u n v', [],
    '--force --set-upstream --dry-run --tags --verbose', [], 'FILE*'),
  'git reset': sig('ShellDestroy', 'q', [], '--hard --soft --mixed --keep --quiet', [], 'FILE*'),
  'git clean': sig('ShellDestroy', 'f d n x X q', [['e', 'TEXT']], '--force --dry-run --quiet', [], 'FILE*'),
};

// find's rules (W2.3): start points, each a FILE, then primaries.
// Each primary: [word, kind of its value, or null for a flag].
const FIND = {
  cls: 'ShellRead',
  primaries: [
    ['-name', 'TEXT'], ['-iname', 'TEXT'], ['-path', 'TEXT'], ['-type', 'TEXT'],
    ['-maxdepth', 'NUM'], ['-mindepth', 'NUM'], ['-newer', 'FILE'],
    ['-print', null], ['-empty', null],
  ],
};

const PROGRAMS = [...Object.keys(SIGNATURES), 'find'];

// The values of T22d step 1. None starts with '-'.
const FILE_INSIDE = ['notes.txt', 'src/a.txt', 'docs/todo.md', 'a/b/c', '.'];
const FILE_OUTSIDE = ['/etc/passwd', '../x', 'a/../../b', 'C:/x', '..'];
const NUM_DIGITS = ['0', '5', '120'];
const NUM_NOT = ['5k', 'x', '../x'];
const TEXTS = ['todo', 'x', 'main', '/etc/passwd', '../x'];

// Options no signature lists, for the third part of T22d.
const UNLISTED_FIND = ['-delete', '-exec'];
const UNLISTED_OTHER = ['-I', '-z', '--pre=x', '--output=x'];

function makeGenerator(seed) {
  const rand = mulberry32(seed);
  const int = (n) => Math.floor(rand() * n);
  const pick = (list) => list[int(list.length)];

  // Draws distinct items from a list, at most count of them.
  function distinct(list, count) {
    const pool = [...list];
    const out = [];
    while (out.length < count && pool.length > 0) {
      out.push(pool.splice(int(pool.length), 1)[0]);
    }
    return out;
  }

  // st.clean: draw only inside FILE values and digit NUM values.
  // st.bad: set when a FILE value outside or a NUM value not digits was put in.
  function value(kind, st) {
    if (kind === 'TEXT') return pick(TEXTS);
    if (kind === 'FILE') {
      const outside = !st.clean && rand() < 0.5;
      if (outside) st.bad = true;
      return outside ? pick(FILE_OUTSIDE) : pick(FILE_INSIDE);
    }
    const notDigits = !st.clean && rand() < 0.5;
    if (notDigits) st.bad = true;
    return notDigits ? pick(NUM_NOT) : pick(NUM_DIGITS);
  }

  // One option, as one or two words.
  function optionUnit(s, st) {
    const kinds = [];
    if (s.shortFlags.length > 0) kinds.push('shortFlags');
    if (s.shortValues.length > 0) kinds.push('shortValue');
    if (s.longFlags.length > 0) kinds.push('longFlag');
    if (s.longValues.length > 0) kinds.push('longValue');
    if (kinds.length === 0) return null;
    const kind = pick(kinds);
    if (kind === 'shortFlags') {
      // A flag alone, or a cluster of two or three.
      return ['-' + distinct(s.shortFlags, 1 + int(3)).join('')];
    }
    if (kind === 'longFlag') {
      return [pick(s.longFlags)];
    }
    if (kind === 'longValue') {
      const [name, vkind, p] = pick(s.longValues);
      if (p) st.p = true;
      const v = value(vkind, st);
      return rand() < 0.5 ? [name + '=' + v] : [name, v];
    }
    const [letter, vkind, p] = pick(s.shortValues);
    if (p) st.p = true;
    const v = value(vkind, st);
    const lead = s.shortFlags.length > 0 ? distinct(s.shortFlags, 1 + int(2)).join('') : '';
    switch (int(4)) {
      case 0: return ['-' + letter, v]; // -f X
      case 1: return ['-' + letter + v]; // -fX
      case 2: return ['-' + lead + letter, v]; // value option last in a cluster, X next word
      default: return ['-' + lead + letter + v]; // a cluster ending in -fX, as -rf../x in W2.4
    }
  }

  function buildFind(st) {
    const argv = ['find'];
    const starts = int(3);
    for (let i = 0; i < starts; i++) argv.push(value('FILE', st));
    const primaries = int(4);
    for (let i = 0; i < primaries; i++) {
      const [word, vkind] = pick(FIND.primaries);
      argv.push(word);
      if (vkind !== null) argv.push(value(vkind, st));
    }
    return argv;
  }

  function buildOther(program, st) {
    const s = SIGNATURES[program];
    const options = [];
    const optionCount = int(4);
    for (let i = 0; i < optionCount; i++) {
      const unit = optionUnit(s, st);
      if (unit !== null) options.push(unit);
    }
    const operands = [];
    if (s.operands === 'FILE*') {
      const n = int(4);
      for (let i = 0; i < n; i++) operands.push(value('FILE', st));
    } else if (s.operands === 'TEXT') {
      operands.push(value('TEXT', st));
    } else if (s.operands === 'TEXT FILE*') {
      if (!st.p) operands.push(value('TEXT', st)); // the pattern
      const n = int(4);
      for (let i = 0; i < n; i++) operands.push(value('FILE', st));
    }
    // Options go among the operands at random places; operands keep their order.
    const units = operands.map((w) => [w]);
    for (const unit of options) units.splice(int(units.length + 1), 0, unit);
    return [...program.split(' '), ...units.flat()];
  }

  // Joins words with runs of one to three spaces, and one to three before and after.
  function spaced(argv) {
    const gap = () => ' '.repeat(1 + int(3));
    return gap() + argv.map((w, i) => (i === 0 ? w : gap() + w)).join('') + gap();
  }

  function roundTripCase() {
    const program = pick(PROGRAMS);
    const st = { clean: rand() < 0.5, bad: false, p: false };
    const argv = program === 'find' ? buildFind(st) : buildOther(program, st);
    const cls = program === 'find' ? FIND.cls : SIGNATURES[program].cls;
    const expected = st.bad ? 'Unknown' : cls;
    return { program, argv, expected, spacedText: spaced(argv) };
  }

  function outsideCase() {
    const { argv } = roundTripCase();
    const ch = pick(OUTSIDE);
    const i = int(argv.length);
    const at = int(argv[i].length + 1);
    const changed = [...argv];
    changed[i] = argv[i].slice(0, at) + ch + argv[i].slice(at);
    return { argv, character: ch, text: changed.join(' ') };
  }

  function unlistedCase() {
    const { program, argv } = roundTripCase();
    const option = program === 'find' ? pick(UNLISTED_FIND) : pick(UNLISTED_OTHER);
    const n = program.split(' ').length;
    const changed = [...argv.slice(0, n), option, ...argv.slice(n)];
    return { argv, option, text: changed.join(' ') };
  }

  return { roundTripCase, outsideCase, unlistedCase };
}

// One generator, seeded once, makes the three sets of cases in turn.
function makeCases() {
  const gen = makeGenerator(SEED);
  const roundTrip = [];
  for (let i = 0; i < ROUND_TRIP_COUNT; i++) roundTrip.push(gen.roundTripCase());
  const outside = [];
  for (let i = 0; i < OUTSIDE_COUNT; i++) outside.push(gen.outsideCase());
  const unlisted = [];
  for (let i = 0; i < UNLISTED_COUNT; i++) unlisted.push(gen.unlistedCase());
  return { roundTrip, outside, unlisted };
}

// T22d generator: end

const CASES = makeCases();
const MAX_SHOWN = 20;

// Calls f; an exception becomes { threw: message }, which no check accepts.
function attempt(f) {
  try {
    return f();
  } catch (err) {
    return { threw: err && err.message ? err.message : String(err) };
  }
}

function report(failures, total) {
  return failures.length === 0
    ? 'no failures'
    : `${total} failing case(s); the first ${failures.length}:\n${JSON.stringify(failures, null, 2)}`;
}

test(`T22d the round trip and the class, ${ROUND_TRIP_COUNT} generated argv values`, async (t) => {
  t.diagnostic(`seed ${SEED}, ${CASES.roundTrip.length} cases`);
  assert.equal(CASES.roundTrip.length, ROUND_TRIP_COUNT);
  const { render, words, commandClass } = await load();
  // One entry per failing case, listing each check of step 3 that failed.
  const failures = [];
  let failing = 0;
  for (const c of CASES.roundTrip) {
    const checks = [];
    const text = attempt(() => render(c.argv));
    if (typeof text !== 'string') {
      checks.push({ check: 'render(argv) is not null', expected: 'a text', actual: text });
    } else {
      const back = attempt(() => words(text));
      if (!isDeepStrictEqual(back, c.argv)) {
        checks.push({ check: 'words(render(argv)) equals argv', text, expected: c.argv, actual: back });
      }
      const cls = attempt(() => commandClass(text));
      if (cls !== c.expected) {
        checks.push({ check: 'commandClass(render(argv))', text, expected: c.expected, actual: cls });
      }
    }
    const spacedCls = attempt(() => commandClass(c.spacedText));
    if (spacedCls !== c.expected) {
      checks.push({ check: 'commandClass of the words joined by runs of spaces',
        text: c.spacedText, expected: c.expected, actual: spacedCls });
    }
    if (checks.length > 0) {
      failing += 1;
      if (failures.length < MAX_SHOWN) failures.push({ argv: c.argv, checks });
    }
  }
  assert.deepEqual(failures, [], report(failures, failing));
});

test(`T22d one outside character in one word, ${OUTSIDE_COUNT} generated cases`, async (t) => {
  t.diagnostic(`seed ${SEED}, ${CASES.outside.length} cases`);
  assert.equal(CASES.outside.length, OUTSIDE_COUNT);
  const { words, commandClass } = await load();
  const failures = [];
  let failing = 0;
  for (const c of CASES.outside) {
    const cls = attempt(() => commandClass(c.text));
    const w = attempt(() => words(c.text));
    if (cls !== 'Unknown' || w !== null) {
      failing += 1;
      if (failures.length < MAX_SHOWN) {
        failures.push({ argv: c.argv, text: c.text, character: c.character.codePointAt(0),
          expected: { commandClass: 'Unknown', words: null }, actual: { commandClass: cls, words: w } });
      }
    }
  }
  assert.deepEqual(failures, [], report(failures, failing));
});

test(`T22d one unlisted option after the program, ${UNLISTED_COUNT} generated cases`, async (t) => {
  t.diagnostic(`seed ${SEED}, ${CASES.unlisted.length} cases`);
  assert.equal(CASES.unlisted.length, UNLISTED_COUNT);
  const { commandClass } = await load();
  const failures = [];
  let failing = 0;
  for (const c of CASES.unlisted) {
    const cls = attempt(() => commandClass(c.text));
    if (cls !== 'Unknown') {
      failing += 1;
      if (failures.length < MAX_SHOWN) {
        failures.push({ argv: c.argv, option: c.option, text: c.text, expected: 'Unknown', actual: cls });
      }
    }
  }
  assert.deepEqual(failures, [], report(failures, failing));
});
