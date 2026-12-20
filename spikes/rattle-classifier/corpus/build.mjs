// Builds the equivalence corpus of E1 and writes it to corpus.jsonl.
//
//   node spikes/rattle-classifier/corpus/build.mjs            write corpus.jsonl (seed 20261219)
//   node spikes/rattle-classifier/corpus/build.mjs --check    exit 1 if corpus.jsonl differs from a fresh build
//   node spikes/rattle-classifier/corpus/build.mjs --seed N --out FILE
//
// The same seed gives the same file, byte for byte. Only dsh's T28d part uses the seed;
// pi's T22d cases use pi's own seed (from pi's test file), and every other part is a fixed list.
// The T29c and T23c cases come from the generators of dsh's and pi's W3 test files, with their own seed.

import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fromString, fromBytes, textBytes } from '../runner/bytes.mjs';
import { dshTests, piTests } from './from-tests.mjs';
import { dshT28d, piT22d, w3Cases, DSH_W3, PI_W3 } from './extract.mjs';
import { SIGNATURES, FIND } from './signatures.mjs';

export const DEFAULT_SEED = 20261219;
export const SOURCES = ['a-dsh-tests', 'b-pi-tests', 'c-dsh-captured', 'd-generated'];
export const CORPUS_FILE = fileURLToPath(new URL('./corpus.jsonl', import.meta.url));
const CAPTURED_FILE = new URL('./dsh-test-inputs.jsonl', import.meta.url);

// ---------------------------------------------------------------------------------------
// Collecting entries. Within one part (source and part), an entry with the same mode and
// bytes as an earlier one is not added again; the earlier one's count goes up by one.
// ---------------------------------------------------------------------------------------

class Parts {
  constructor() {
    this.list = [];
    this.seen = new Map();
  }

  add(source, part, mode, fields, from) {
    const key = `${source}\u0000${part}\u0000${mode}\u0000${textBytes(fields).toString('hex')}`;
    const had = this.seen.get(key);
    if (had) {
      had.count += 1;
      return;
    }
    const entry = { n: 0, source, part, mode, ...fields, count: 1, from };
    this.seen.set(key, entry);
    this.list.push(entry);
  }

  text(source, part, mode, s, from) {
    this.add(source, part, mode, fromString(s), from);
  }

  bytes(source, part, mode, bytes, from) {
    this.add(source, part, mode, fromBytes(bytes), from);
  }
}

// ---------------------------------------------------------------------------------------
// (c) the captured inputs: one JSON string per line, each a call's JSON text.
// A `bash` call gives its command; any call with a string `path` gives that path.
// The calls inside a `run_code` call's `calls` list are read the same way.
// ---------------------------------------------------------------------------------------

export function capturedInputs(text = readFileSync(CAPTURED_FILE, 'utf8')) {
  const out = [];
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    if (line.trim() === '') return;
    const callText = JSON.parse(line);
    let call;
    try {
      call = JSON.parse(callText);
    } catch {
      return; // not a call: no command, no path
    }
    const visit = (c, where) => {
      if (c === null || typeof c !== 'object' || Array.isArray(c)) return;
      if (c.tool === 'bash' && typeof c.command === 'string') out.push({ mode: 'b', text: c.command, from: where });
      if (typeof c.path === 'string') out.push({ mode: 'p', text: c.path, from: where });
      if (Array.isArray(c.calls)) c.calls.forEach((d, k) => visit(d, `${where}, calls[${k}]`));
    };
    visit(call, `corpus/dsh-test-inputs.jsonl line ${i + 1}`);
  });
  return out;
}

// ---------------------------------------------------------------------------------------
// (d) the generated set.
// ---------------------------------------------------------------------------------------

// Values for each kind: inside, outside and wrong. No value is empty here; the empty value
// is written only as `--name=`.
const FILE_VALUES = [
  'notes.txt', 'src/a.txt', 'docs/todo.md', 'a/b/c', '.', '.hidden', 'a..b', '...', './x', 'a/./b', '-x',
  '/etc/passwd', '../x', '..', 'a/..', 'a/../../b', 'C:/x', 'c:x', 'z:', '//x', '~/x', 'a\\..\\b',
];
const NUM_VALUES = ['0', '5', '120', '007', '99999999999999999999', '5k', 'x', '../x', '-5', '+5', '1.5', '/etc/passwd'];
const TEXT_VALUES = ['todo', 'x', 'main', '/etc/passwd', '../x', '%h', 'a=b', '-x', 'C:/x'];
const VALUES = { FILE: FILE_VALUES, NUM: NUM_VALUES, TEXT: TEXT_VALUES };

// The operands that make a program's reading succeed with no option.
function baseOperands(s, gaveP) {
  if (s.operands === 'FILE*') return ['notes.txt'];
  if (s.operands === 'TEXT') return ['build'];
  if (s.operands === 'TEXT FILE*') return gaveP ? ['notes.txt'] : ['todo', 'notes.txt'];
  return [];
}

const ALNUM = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('');

function generatedPrograms(add) {
  const S = 'd-generated';
  const cmd = (part, argv, from) => add.text(S, part, 'b', argv.join(' '), from);

  // The program words, and words near them.
  for (const prog of [...Object.keys(SIGNATURES), 'find']) cmd('program alone', [prog], `${prog} with no word`);
  for (const x of ['git', 'npm', 'git -C x status', 'git foo', 'git --version', 'npm install', 'npm run-script build',
    'git status/', 'LS', 'Cat notes.txt', '/bin/ls', './ls', 'ls/', 'X=1 ls', 'time ls', 'if ls', 'exec ls',
    'command ls', 'env ls', 'sudo ls', 'echo x', 'bash', 'sh -c ls', 'xargs cat', 'git  status', 'npm  test']) {
    cmd('program words', [x], 'near a program word');
  }

  for (const [prog, s] of Object.entries(SIGNATURES)) {
    const P = prog.split(' ');
    const base = baseOperands(s, false);
    const listedShort = new Set([...s.shortFlags, ...s.shortValues.map(([c]) => c)]);
    const firstFlag = s.shortFlags[0];

    // The base command.
    cmd('flags', [...P, ...base], `${prog} base`);

    // Each short flag, alone, before and after the operands; all of them in one cluster.
    for (const f of s.shortFlags) {
      cmd('flags', [...P, '-' + f, ...base], `${prog} -${f}`);
      cmd('flags', [...P, ...base, '-' + f], `${prog} -${f} after the operands`);
      cmd('flags', [...P, '-' + f + f, ...base], `${prog} -${f}${f}`);
      cmd('flags', [...P, '--' + f, ...base], `${prog} --${f}`);
    }
    if (s.shortFlags.length > 1) cmd('flags', [...P, '-' + s.shortFlags.join(''), ...base], `${prog} all short flags in one cluster`);
    // Each long flag; with `=x`; in a single-dash form; with one letter less and one more.
    for (const lf of s.longFlags) {
      cmd('flags', [...P, lf, ...base], `${prog} ${lf}`);
      cmd('flags', [...P, lf + '=x', ...base], `${prog} ${lf}=x`);
      cmd('flags', [...P, lf + '=', ...base], `${prog} ${lf}=`);
      cmd('flags', [...P, lf.slice(1), ...base], `${prog} ${lf.slice(1)}`);
      cmd('unlisted options', [...P, lf.slice(0, -1), ...base], `${prog} abbreviation of ${lf}`);
      cmd('unlisted options', [...P, lf + 'x', ...base], `${prog} ${lf} and one more letter`);
    }

    // Each option with a value, in each written form, with each value of its kind.
    for (const [c, kind, p] of s.shortValues) {
      const ops = baseOperands(s, !!p);
      for (const v of VALUES[kind]) {
        cmd('option forms', [...P, '-' + c, v, ...ops], `${prog} -${c} X (${kind})`);
        cmd('option forms', [...P, '-' + c + v, ...ops], `${prog} -${c}X (${kind})`);
        if (firstFlag) {
          cmd('option forms', [...P, '-' + firstFlag + c, v, ...ops], `${prog} -${firstFlag}${c} X (${kind})`);
          cmd('option forms', [...P, '-' + firstFlag + c + v, ...ops], `${prog} -${firstFlag}${c}X (${kind})`);
        }
        cmd('option forms', [...P, ...ops, '-' + c, v], `${prog} -${c} X after the operands (${kind})`);
      }
      cmd('option forms', [...P, ...ops, '-' + c], `${prog} -${c} with no value after it`);
      if (firstFlag) cmd('option forms', [...P, ...ops, '-' + firstFlag + c], `${prog} -${firstFlag}${c} with no value after it`);
      if (p) cmd('option forms', [...P, '-' + c, 'todo'], `${prog} -${c} X and no operand`);
    }
    for (const [name, kind, p] of s.longValues) {
      const ops = baseOperands(s, !!p);
      for (const v of VALUES[kind]) {
        cmd('option forms', [...P, name + '=' + v, ...ops], `${prog} ${name}=X (${kind})`);
        cmd('option forms', [...P, name, v, ...ops], `${prog} ${name} X (${kind})`);
      }
      cmd('option forms', [...P, name + '=', ...ops], `${prog} ${name}= (empty value)`);
      cmd('option forms', [...P, ...ops, name], `${prog} ${name} with no value after it`);
      cmd('option forms', [...P, name + '==5', ...ops], `${prog} ${name}==5`);
      cmd('unlisted options', [...P, name.slice(0, -1) + '=x', ...ops], `${prog} abbreviation of ${name}`);
      cmd('unlisted options', [...P, name + 's=x', ...ops], `${prog} ${name} and one more letter`);
    }

    // The operands against the operand pattern, with values of each kind.
    if (s.operands === 'FILE*') {
      for (const v of FILE_VALUES) {
        cmd('operands', [...P, v], `${prog} FILE operand`);
        cmd('operands', [...P, 'notes.txt', v], `${prog} second FILE operand`);
      }
    } else if (s.operands === 'none') {
      cmd('operands', [...P, 'x'], `${prog} an operand where none is allowed`);
      cmd('operands', [...P, 'notes.txt'], `${prog} an operand where none is allowed`);
    } else if (s.operands === 'TEXT') {
      for (const v of TEXT_VALUES) cmd('operands', [...P, v], `${prog} TEXT operand`);
      cmd('operands', [...P, 'a', 'b'], `${prog} two operands`);
    } else {
      for (const v of TEXT_VALUES) cmd('operands', [...P, v], `${prog} pattern alone`);
      for (const v of FILE_VALUES) cmd('operands', [...P, 'todo', v], `${prog} pattern then FILE`);
      for (const v of FILE_VALUES) cmd('operands', [...P, v, 'notes.txt'], `${prog} the first operand is the pattern`);
    }

    // Options no signature lists.
    for (const c of ALNUM) {
      if (!listedShort.has(c)) cmd('unlisted options', [...P, '-' + c, ...base], `${prog} -${c} (not listed)`);
    }
    for (const x of ['--', '-', '---', '--pre=x', '--output=x', '--help', '--version', '-I', '-z', '--=x']) {
      cmd('unlisted options', [...P, x, ...base], `${prog} ${x}`);
    }
    if (firstFlag) cmd('unlisted options', [...P, '-' + firstFlag + 'I', ...base], `${prog} a cluster with one letter not listed`);
  }

  // find: start points, then primaries.
  const F = ['find'];
  for (const v of FILE_VALUES) cmd('find', [...F, v], 'find start point');
  cmd('find', [...F, '.', 'src', 'docs'], 'find three start points');
  for (const [pr, kind] of FIND.primaries) {
    if (kind === null) {
      cmd('find', [...F, '.', pr], `find ${pr}`);
      cmd('find', [...F, pr], `find ${pr} with no start point`);
      cmd('find', [...F, '.', pr, 'x'], `find ${pr} then a word that is no primary`);
      continue;
    }
    for (const v of VALUES[kind]) {
      cmd('find', [...F, '.', pr, v], `find ${pr} X (${kind})`);
      cmd('find', [...F, pr, v], `find ${pr} X with no start point`);
    }
    cmd('find', [...F, '.', pr], `find ${pr} with no value after it`);
    cmd('find', [...F, '.', pr + '=x'], `find ${pr}=x`);
    cmd('find', [...F, '.', pr, 'x', '.'], `find ${pr} X then a start point`);
  }
  cmd('find', [...F, '.', '-name', 'x', '-type', 'f', '-maxdepth', '2', '-newer', 'notes.txt', '-print', '-empty'], 'find every kind of primary');
  for (const x of ['-delete', '-exec', '-execdir', '-ok', '-okdir', '-fprint', '-fprintf', '-fls', '-ls', '-print0',
    '-printf', '-prune', '-quit', '-o', '-or', '-a', '-and', '-not', '-size', '-mtime', '-user', '-regex', '-L', '-H',
    '-P', '-D', '-O3', '--name', '-Name', '-names', '-nam', '--', '-']) {
    cmd('find', [...F, '.', x], `find ${x} (not listed)`);
    cmd('find', [...F, '.', x, 'x'], `find ${x} x (not listed)`);
    cmd('find', [...F, x, '.'], `find ${x} before a start point (not listed)`);
  }
}

// Each of the 256 byte values at the start, the middle and the end of a word, as raw bytes
// (the text JS gets has one character of the same code), and for 128 to 255 also as the
// character of that code written in UTF-8. Commands and paths.
function generatedBytes(add) {
  const S = 'd-generated';
  // Each shape takes the bytes to put in (x, an array) and gives the text's bytes.
  const ascii = (s) => [...Buffer.from(s, 'latin1')];
  const places = (word) => [
    ['start', (x) => [...x, ...ascii(word)]],
    ['middle', (x) => [...ascii(word.slice(0, 2)), ...x, ...ascii(word.slice(2))]],
    ['end', (x) => [...ascii(word), ...x]],
  ];
  const shapes = [];
  // Commands: a byte in the program word, in the operand word, as the separator, alone.
  for (const [where, f] of places('cat')) shapes.push(['b', `in the program word cat, ${where}`, (x) => [...f(x), ...ascii(' notes.txt')]]);
  for (const [where, f] of places('notes.txt')) shapes.push(['b', `in the operand notes.txt, ${where}`, (x) => [...ascii('cat '), ...f(x)]]);
  shapes.push(['b', 'in place of the space in cat notes.txt', (x) => [...ascii('cat'), ...x, ...ascii('notes.txt')]]);
  shapes.push(['b', 'the whole text', (x) => [...x]]);
  // Paths: a byte in notes.txt and in .., before a colon, around a .. segment, alone.
  for (const [where, f] of places('notes.txt')) shapes.push(['p', `in the path notes.txt, ${where}`, f]);
  shapes.push(['p', 'in the path .., start', (x) => [...x, ...ascii('..')]]);
  shapes.push(['p', 'in the path .., middle', (x) => [...ascii('.'), ...x, ...ascii('.')]]);
  shapes.push(['p', 'in the path .., end', (x) => [...ascii('..'), ...x]]);
  shapes.push(['p', 'before a colon', (x) => [...x, ...ascii(':x')]]);
  shapes.push(['p', 'as the separator around ..', (x) => [...ascii('a'), ...x, ...ascii('..'), ...x, ...ascii('b')]]);
  shapes.push(['p', 'the whole path', (x) => [...x]]);

  for (const [mode, label, make] of shapes) {
    for (let v = 0; v < 256; v++) {
      const hex = v.toString(16).padStart(2, '0');
      add.bytes(S, 'bytes', mode, make([v]), `byte 0x${hex} ${label}`);
    }
    for (let v = 128; v < 256; v++) {
      // The same place, with the character of code v written in UTF-8 (two bytes).
      const s = Buffer.from(make([...Buffer.from(String.fromCharCode(v), 'utf8')])).toString('utf8');
      add.text(S, 'bytes as UTF-8 characters', mode, s, `character U+00${v.toString(16)} ${label}`);
    }
  }
}

// The length bound of K4: 65,536 bytes in, 65,537 out, reached by words or by spaces.
function generatedLengths(add) {
  const S = 'd-generated';
  const t = (s, from) => add.text(S, 'length', 'b', s, from);
  t('cat ' + 'a'.repeat(65532), '65,536 bytes: cat and one word');
  t('cat ' + 'a'.repeat(65533), '65,537 bytes: cat and one word');
  t('ls' + ' '.repeat(65534), '65,536 bytes: ls and trailing spaces');
  t('ls' + ' '.repeat(65535), '65,537 bytes: ls and trailing spaces');
  t(' '.repeat(65534) + 'ls', '65,536 bytes: leading spaces and ls');
  t(' '.repeat(65535) + 'ls', '65,537 bytes: leading spaces and ls');
  t('a'.repeat(65536), '65,536 bytes: one word');
  t(' '.repeat(65536), '65,536 spaces');
  t('ls ' + 'a '.repeat(32766) + 'a', '65,536 bytes: ls and 32,767 one-letter words');
  t('ls ' + 'a '.repeat(32766) + 'ab', '65,537 bytes: ls and 32,767 words');
  t('cat ' + 'a'.repeat(65531) + '\u00e9', '65,536 characters, 65,537 bytes: a word ending in U+00E9');
  add.text(S, 'length', 'p', 'a'.repeat(65536), '65,536-byte path');
  add.text(S, 'length', 'p', 'a/'.repeat(40000) + '..', '80,002-byte path ending in ..');
  add.text(S, 'length', 'p', 'a'.repeat(70000), '70,000-byte path');
}

// Not in E1's list: 35 code points (33 above 255, and U+0085 and U+00A0) that a Unicode-aware
// JS pattern could take for a space, a letter, a digit, a dot, a slash or a colon, where K1
// and K4 look at ASCII bytes only.
const PROBES = [
  0x85, 0xa0, 0x1680, 0x2000, 0x200a, 0x200b, 0x2028, 0x2029, 0x202f, 0x205f, 0x3000, 0xfeff, // spaces
  0x212a, 0x017f, 0x0130, 0x0131, 0xff21, 0xff41, // letters that fold to ASCII, fullwidth A and a
  0x0660, 0x06f5, 0xff10, 0x1d7ce, // digits
  0x2024, 0xfe52, 0xff0e, 0x2215, 0x2044, 0xff0f, 0xff3c, 0x29f5, // dots, slashes, backslashes
  0xff1a, 0xfe55, 0x02d0, // colons
  0x10ffff, 0x1f600,
];

function generatedProbes(add) {
  const S = 'd-generated';
  for (const cp of PROBES) {
    const c = String.fromCodePoint(cp);
    const u = `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
    const b = (s, where) => add.text(S, 'unicode probes', 'b', s, `${u} ${where}`);
    const p = (s, where) => add.text(S, 'unicode probes', 'p', s, `${u} ${where}`);
    b(`cat ${c}notes.txt`, 'at the start of an operand');
    b(`cat no${c}tes.txt`, 'in the middle of an operand');
    b(`cat${c}notes.txt`, 'in place of the space');
    b(`c${c}at notes.txt`, 'in the program word');
    b(`head -n 5${c} notes.txt`, 'after a NUM value');
    b(`head -n ${c} notes.txt`, 'as a NUM value');
    b(`cat ${c}${c}/x`, 'as a path segment');
    b(`cat a/${c}./b`, 'beside a dot in a path segment');
    p(`${c}:x`, 'before a colon');
    p(`${c}notes.txt`, 'at the start of a path');
    p(`a${c}..${c}b`, 'as the separator around ..');
    p(`.${c}`, 'after a dot');
    p(`${c}${c}`, 'twice, alone');
    p(c, 'alone');
  }
}

// dsh's T28d, rendered: the 5,000 round-trip cases (each as rendered and as spaced),
// the 1,000 with an outside character, the 1,000 with an unlisted option.
function generatedT28d(add, seed) {
  const S = 'd-generated';
  const t = dshT28d(seed);
  for (const c of t.roundTrip) add.text(S, 'T28d rendered', 'b', c.text, `case ${c.i}`);
  for (const c of t.roundTrip) add.text(S, 'T28d spaced', 'b', c.spaced, `case ${c.i}`);
  for (const c of t.outside) add.text(S, 'T28d outside character', 'b', c.text, `case ${c.i}`);
  for (const c of t.unlisted) add.text(S, 'T28d unlisted option', 'b', c.text, `case ${c.i}`);
  return t.seed;
}

function piGenerated(add) {
  const S = 'b-pi-tests';
  const t = piT22d();
  for (const c of t.roundTrip) add.text(S, 'T22d rendered', 'b', c.text, `case ${c.i}`);
  for (const c of t.roundTrip) add.text(S, 'T22d spaced', 'b', c.spaced, `case ${c.i}`);
  for (const c of t.outside) add.text(S, 'T22d outside character', 'b', c.text, `case ${c.i}`);
  for (const c of t.unlisted) add.text(S, 'T22d unlisted option', 'b', c.text, `case ${c.i}`);
  return t.seed;
}

// W3's generated cases: T29c in dsh's part, T23c in pi's.
function generatedW3(add) {
  const d = w3Cases(DSH_W3);
  for (const c of d.argvs) add.text('d-generated', 'T29c find', 'b', c.text, `${DSH_W3} T29c case ${c.i}`);
  for (const c of d.nine) add.text('d-generated', 'T29c find, one of the nine words', 'b', c.text, `${DSH_W3} T29c further case ${c.i}`);
  const p = w3Cases(PI_W3);
  for (const c of p.argvs) add.text('b-pi-tests', 'T23c find', 'b', c.text, `${PI_W3} T23c case ${c.i}`);
  for (const c of p.nine) add.text('b-pi-tests', 'T23c find, one of the nine words', 'b', c.text, `${PI_W3} T23c further case ${c.i}`);
}

// ---------------------------------------------------------------------------------------
// The corpus.
// ---------------------------------------------------------------------------------------

export function buildCorpus({ seed = DEFAULT_SEED, captured } = {}) {
  if (!Number.isSafeInteger(seed)) throw new Error(`the seed must be an integer: ${seed}`);
  const add = new Parts();
  for (const e of dshTests()) add.text('a-dsh-tests', 'listed', e.mode, e.text, e.from);
  for (const e of piTests()) add.text('b-pi-tests', 'listed', e.mode, e.text, e.from);
  const piSeed = piGenerated(add);
  for (const e of capturedInputs(captured)) add.text('c-dsh-captured', 'captured', e.mode, e.text, e.from);
  generatedPrograms(add);
  generatedBytes(add);
  generatedLengths(add);
  generatedProbes(add);
  generatedT28d(add, seed);
  generatedW3(add);

  const order = new Map(SOURCES.map((s, i) => [s, i]));
  const entries = add.list.slice().sort((x, y) => order.get(x.source) - order.get(y.source));
  entries.forEach((e, i) => { e.n = i + 1; });
  const meta = {
    corpus: 'rattle-classifier E1',
    format: 1,
    seed,
    piSeed,
    entries: entries.length,
    sources: SOURCES,
  };
  return { meta, entries };
}

// One line of meta, then one line per entry, each ending in a line feed.
export function serialize({ meta, entries }) {
  const keys = ['n', 'source', 'part', 'mode', 'enc', 'text', 'hex', 'count', 'from'];
  let out = JSON.stringify(meta) + '\n';
  for (const e of entries) {
    out += JSON.stringify(Object.fromEntries(keys.filter((k) => e[k] !== undefined).map((k) => [k, e[k]]))) + '\n';
  }
  return out;
}

// The same file by its path, or by its device and file number (so also another case, or a link).
function sameFile(a, b) {
  if (resolve(a) === resolve(b)) return true;
  try {
    const x = statSync(a, { bigint: true });
    const y = statSync(b, { bigint: true });
    // A file system that gives every file the number 0 says nothing by it.
    return x.ino !== 0n && x.dev === y.dev && x.ino === y.ino;
  } catch {
    return false;
  }
}

function main(argv) {
  let seed = DEFAULT_SEED;
  let out = CORPUS_FILE;
  let check = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--seed' || a === '--out') {
      const value = argv[++i];
      if (value === undefined || value === '') {
        process.stderr.write(`${a} needs a value\n`);
        return 3;
      }
      if (a === '--seed') seed = Number(value);
      else out = value;
    } else if (a === '--check') check = true;
    else {
      process.stderr.write(`unknown option ${a}\n`);
      return 3;
    }
  }
  if (!Number.isSafeInteger(seed)) {
    process.stderr.write(`the seed must be an integer: ${seed}\n`);
    return 3;
  }
  // corpus.jsonl is the corpus of seed 20261219 and must not move: another seed is written only to another file.
  if (!check && seed !== DEFAULT_SEED && sameFile(out, CORPUS_FILE)) {
    process.stderr.write(`--seed ${seed} needs --out FILE, not ${CORPUS_FILE}: that is the corpus of seed ${DEFAULT_SEED}\n`);
    return 3;
  }
  const corpus = buildCorpus({ seed });
  const text = serialize(corpus);
  if (check) {
    let have = '';
    try {
      have = readFileSync(out, 'utf8');
    } catch {
      have = null;
    }
    if (have !== text) {
      process.stdout.write(`${out} differs from a fresh build with seed ${seed}\n`);
      return 1;
    }
    process.stdout.write(`${out} equals a fresh build with seed ${seed} (${corpus.entries.length} entries)\n`);
    return 0;
  }
  writeFileSync(out, text);
  process.stdout.write(`wrote ${out}: ${corpus.entries.length} entries, seed ${seed}, ${Buffer.byteLength(text)} bytes\n`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = main(process.argv.slice(2));
}
