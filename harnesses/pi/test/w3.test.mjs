// Tests for amendment W3 of the pi SPEC (test T23, parts T23a to T23c).
// Written from the amendment text alone, before the code (rule 7a).
// Pi's W3 is dsh's W3 word for word (W3.6), and Pi's table has the same programs
// in the same classes as dsh's. find's row (W3.1), the programs and their classes
// (W2.3) and the minimal commands are copied into this file as data, not imported
// from the code. The code is only imported as a namespace, so this file loads even
// when the new exports are missing; a test that needs a missing export fails with a
// message that names it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as table from '../src/handlers/table.mjs';

const CLASSES = ['ShellRead', 'ShellWrite', 'ShellDestroy'];

function need(name) {
  const f = table[name];
  if (typeof f !== 'function') {
    throw new Error(`W3.3: src/handlers/table.mjs does not export the function ${name}`);
  }
  return f;
}

function signatures() {
  const S = table.SIGNATURES;
  if (S === null || typeof S !== 'object') {
    throw new Error('W3.3: src/handlers/table.mjs does not export SIGNATURES');
  }
  return S;
}

// ---------------------------------------------------------------------------
// T23a, find by example.
// ---------------------------------------------------------------------------

function checkClasses(commands, expected) {
  const commandClass = need('commandClass');
  const wrong = [];
  for (const c of commands) {
    const got = commandClass(c);
    if (got !== expected) wrong.push(`${JSON.stringify(c)} gives ${got}, expected ${expected}`);
  }
  assert.deepEqual(wrong, [], `${wrong.length} of ${commands.length} commands have the wrong class`);
}

test('T23a find by example: these are Unknown', () => {
  checkClasses([
    'find . -exec', 'find . -execdir x', 'find . -ok x', 'find . -okdir x',
    'find . -delete', 'find . -fprint out', 'find . -fprint0 out', 'find . -fprintf out x', 'find . -fls out',
    'find . -name=x', 'find . --name x', 'find . -nam x', 'find . -print=x',
    'find -name x .', 'find . -name x src', 'find . -name', 'find . -maxdepth x',
    'find /etc -name x', 'find . -newer ../x', 'find . -', 'find . --',
  ], 'Unknown');
});

test('T23a find by example: these are ShellRead', () => {
  checkClasses([
    'find', 'find .', 'find . src', 'find . -name x', 'find -name x',
    'find . -name -x',
    'find . -newer notes.txt -type f', 'find . -print -empty', 'find . -maxdepth 2 -mindepth 1',
    'find src -iname a.txt -path x',
  ], 'ShellRead');
});

// ---------------------------------------------------------------------------
// T23b, the class comes from the row.
// The programs of W2.3 (find with W3.1's row), each with its class and a
// minimal command: the program's words and what its operand pattern needs.
// ---------------------------------------------------------------------------

const W23 = [
  ['ls', 'ShellRead', 'ls'],
  ['cat', 'ShellRead', 'cat'],
  ['head', 'ShellRead', 'head'],
  ['tail', 'ShellRead', 'tail'],
  ['wc', 'ShellRead', 'wc'],
  ['pwd', 'ShellRead', 'pwd'],
  ['grep', 'ShellRead', 'grep x'],
  ['rg', 'ShellRead', 'rg x'],
  ['find', 'ShellRead', 'find .'],
  ['git status', 'ShellRead', 'git status'],
  ['git diff', 'ShellRead', 'git diff'],
  ['git log', 'ShellRead', 'git log'],
  ['git show', 'ShellRead', 'git show'],
  ['mkdir', 'ShellWrite', 'mkdir'],
  ['touch', 'ShellWrite', 'touch'],
  ['cp', 'ShellWrite', 'cp'],
  ['mv', 'ShellWrite', 'mv'],
  ['git add', 'ShellWrite', 'git add'],
  ['git commit', 'ShellWrite', 'git commit'],
  ['npm test', 'ShellWrite', 'npm test'],
  ['npm run', 'ShellWrite', 'npm run x'],
  ['rm', 'ShellDestroy', 'rm'],
  ['git push', 'ShellDestroy', 'git push'],
  ['git reset', 'ShellDestroy', 'git reset'],
  ['git clean', 'ShellDestroy', 'git clean'],
];

test('T23b the table has the 25 programs of W2.3, find included', () => {
  assert.equal(W23.length, 25);
  assert.equal(new Set(W23.map((x) => x[0])).size, 25);
});

test('T23b SIGNATURES has exactly the programs of the copied list', () => {
  const S = signatures();
  assert.deepEqual(Object.keys(S).sort(), W23.map((x) => x[0]).sort());
});

for (const [prog, cls, cmd] of W23) {
  test(`T23b ${prog}: the class of ${JSON.stringify(cmd)} comes from its row (${cls})`, () => {
    const commandClass = need('commandClass');
    const commandClassIn = need('commandClassIn');
    const S = signatures();
    assert.ok(Object.hasOwn(S, prog), `SIGNATURES has no row for ${JSON.stringify(prog)}`);
    const before = structuredClone(S);

    // 1. The class is the program's class in W2.3.
    assert.equal(commandClass(cmd), cls, 'step 1: the class of the minimal command');

    // 2. With the row's class changed to each class, the class follows the row.
    for (const c of CLASSES) {
      const copy = { ...S, [prog]: { ...S[prog], cls: c } };
      assert.equal(commandClassIn(copy, cmd), c, `step 2: with the row's class set to ${c}`);
    }

    // 3. Without the program's row, the class is Unknown.
    const { [prog]: _removed, ...withoutRow } = S;
    assert.equal(commandClassIn(withoutRow, cmd), 'Unknown', 'step 3: without the row');

    // 4. SIGNATURES is unchanged by all of this.
    assert.equal(commandClass(cmd), cls, 'step 4: the class after the copies');
    assert.deepEqual(S, before, 'SIGNATURES was changed by the test');
  });
}

// ---------------------------------------------------------------------------
// T23c, find, generated.
// The generator is cut out of this file by the corpus builder (extract.mjs),
// between the two marks below. It must not refer to anything outside them.
// ---------------------------------------------------------------------------

// W3 generator: begin
// The seed of T23c, and mulberry32, written here.
const SEED = 20261219;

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

// The value pools, as T28d of dsh gives them (no value starts with a dash).
// Pi's T22d is to be checked against these lists.
const FILE_INSIDE = ['notes.txt', 'src/a.txt', 'docs/todo.md', 'a/b/c', '.'];
const FILE_OUTSIDE = ['/etc/passwd', '../x', 'a/../../b', 'C:/x', '..'];
const NUM_DIGITS = ['0', '5', '120'];
const NUM_OTHER = ['5k', 'x', '../x'];
const TEXTS = ['todo', 'x', 'main', '/etc/passwd', '../x'];
const FILE_ALL = [...FILE_INSIDE, ...FILE_OUTSIDE];
const NUM_ALL = [...NUM_DIGITS, ...NUM_OTHER];

// find's row, copied from W3.1 as data.
const FIND_ROW = {
  cls: 'ShellRead',
  optionWords: 'whole',
  flags: ['-print', '-empty'],
  valueOpts: { '-name': 'TEXT', '-iname': 'TEXT', '-path': 'TEXT', '-type': 'TEXT',
    '-maxdepth': 'NUM', '-mindepth': 'NUM', '-newer': 'FILE' },
  operands: 'FILE* first',
};

// The nine words of W3.4, none of them in find's row.
const NINE = ['-exec', '-execdir', '-ok', '-okdir', '-delete', '-fprint', '-fprint0', '-fprintf', '-fls'];

function pickFrom(rnd, list) {
  return list[Math.floor(rnd() * list.length)];
}

// One argv from find's row, with the class computed from the values put in.
// Unknown if any FILE value is outside or any NUM value is not digits.
function makeFindCase(rnd) {
  const argv = ['find'];
  const values = [];
  const nStarts = Math.floor(rnd() * 4); // zero to three start points
  for (let k = 0; k < nStarts; k++) {
    const v = pickFrom(rnd, FILE_ALL);
    argv.push(v);
    values.push(['FILE', v]);
  }
  const optionNames = [...FIND_ROW.flags, ...Object.keys(FIND_ROW.valueOpts)];
  const nOpts = Math.floor(rnd() * 5); // zero to four options
  for (let k = 0; k < nOpts; k++) {
    const name = pickFrom(rnd, optionNames);
    argv.push(name);
    const kind = FIND_ROW.valueOpts[name];
    if (kind === undefined) continue; // a flag: no value
    let v;
    if (kind === 'FILE') v = pickFrom(rnd, FILE_ALL);
    else if (kind === 'NUM') v = pickFrom(rnd, NUM_ALL);
    else v = pickFrom(rnd, TEXTS);
    argv.push(v);
    values.push([kind, v]);
  }
  const bad = values.some(([kind, v]) =>
    (kind === 'FILE' && FILE_OUTSIDE.includes(v)) || (kind === 'NUM' && !/^[0-9]+$/.test(v)));
  return { argv, starts: nStarts, expected: bad ? 'Unknown' : 'ShellRead' };
}

// The 1,000 argvs of T23c: mulberry32 with the seed, from its start.
function findCases(count = 1000) {
  const rnd = mulberry32(SEED);
  const out = [];
  for (let i = 0; i < count; i++) out.push(makeFindCase(rnd));
  return out;
}

// The further 1,000 of T23c: each takes one of the nine words, right after the
// start points or at the end. The place and the word are drawn from the generator.
function findCasesWithNine(count = 1000) {
  const rnd = mulberry32(SEED);
  const out = [];
  for (let i = 0; i < count; i++) {
    const { argv, starts } = makeFindCase(rnd);
    const word = pickFrom(rnd, NINE);
    const atEnd = rnd() < 0.5;
    const pos = atEnd ? argv.length : 1 + starts; // argv[0] is find
    const changed = [...argv.slice(0, pos), word, ...argv.slice(pos)];
    out.push({ argv: changed, word, atEnd, expected: 'Unknown' });
  }
  return out;
}
// W3 generator: end

const MAX_LISTED = 20;

test('T23c find, generated: 1,000 argvs, the class comes from the values put in', (t) => {
  const commandClass = need('commandClass');
  const render = need('render');
  const cases = findCases(1000);
  t.diagnostic(`seed ${SEED}, cases ${cases.length}`);
  const byClass = {};
  const failures = [];
  for (const { argv, expected } of cases) {
    byClass[expected] = (byClass[expected] ?? 0) + 1;
    const text = render(argv);
    if (text === null) {
      failures.push({ argv, text, expected, actual: 'render gave null' });
      continue;
    }
    const got = commandClass(text);
    if (got !== expected) failures.push({ argv, text, expected, actual: got });
  }
  t.diagnostic(`expected classes ${JSON.stringify(byClass)}`);
  t.diagnostic(`failed ${failures.length} of ${cases.length}`);
  assert.equal(failures.length, 0,
    `${failures.length} of ${cases.length} failed; first ones: ${JSON.stringify(failures.slice(0, MAX_LISTED))}`);
});

test('T23c find, generated: a further 1,000 argvs with one of the nine words is Unknown', (t) => {
  const commandClass = need('commandClass');
  const render = need('render');
  const cases = findCasesWithNine(1000);
  t.diagnostic(`seed ${SEED}, cases ${cases.length}`);
  const failures = [];
  for (const { argv, word, atEnd, expected } of cases) {
    const text = render(argv);
    if (text === null) {
      failures.push({ argv, word, atEnd, actual: 'render gave null' });
      continue;
    }
    const got = commandClass(text);
    if (got !== expected) failures.push({ text, word, atEnd, expected, actual: got });
  }
  t.diagnostic(`failed ${failures.length} of ${cases.length}`);
  assert.equal(failures.length, 0,
    `${failures.length} of ${cases.length} failed; first ones: ${JSON.stringify(failures.slice(0, MAX_LISTED))}`);
});
