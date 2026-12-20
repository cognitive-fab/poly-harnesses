// The corpus (E1): repeatable from its seed, equal to the committed file, every source and
// part present, the counts adding up, and the 256 byte values in their places.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCorpus, serialize, capturedInputs, CORPUS_FILE, SOURCES, DEFAULT_SEED } from '../../corpus/build.mjs';
import { dshT28d, piT22d } from '../../corpus/extract.mjs';
import { parseCorpus } from '../differ.mjs';
import { textBytes, jsString } from '../bytes.mjs';

const built = buildCorpus();
const text = serialize(built);
const parsed = parseCorpus(text);

const hexOf = (e) => textBytes(e).toString('hex');
// An index of the entries by source, part, mode and bytes.
const index = new Map();
for (const e of parsed.entries) {
  for (const k of [`${e.source}|*|${e.mode}|${hexOf(e)}`, `${e.source}|${e.part}|${e.mode}|${hexOf(e)}`]) {
    if (!index.has(k)) index.set(k, e);
  }
}
const find = (source, part, mode, bytes) => index.get(`${source}|${part}|${mode}|${Buffer.from(bytes).toString('hex')}`);
const has = (source, mode, bytes) => find(source, '*', mode, bytes) !== undefined;

test('the same seed gives the same corpus, byte for byte', () => {
  assert.equal(serialize(buildCorpus({ seed: DEFAULT_SEED })), text);
  assert.equal(parsed.meta.seed, 20261219);
  assert.equal(parsed.meta.piSeed, 20261219);
});

test('the committed corpus file is the corpus the seed gives', () => {
  const file = readFileSync(CORPUS_FILE, 'utf8');
  assert.equal(file.length, text.length, 'the same length');
  assert.ok(file === text, 'corpus/corpus.jsonl differs from a fresh build: run corpus/build.mjs and look at why');
});

test('another seed changes the T28d parts and nothing else', () => {
  const other = buildCorpus({ seed: 7 });
  assert.equal(other.meta.seed, 7);
  const key = (e) => `${e.source}|${e.part}|${e.mode}|${hexOf(e)}|${e.count}`;
  const fixed = (c) => c.entries.filter((e) => !e.part.startsWith('T28d')).map(key);
  assert.deepEqual(fixed(other), fixed(built));
  const t28d = (c) => c.entries.filter((e) => e.part.startsWith('T28d')).map(key);
  assert.notDeepEqual(t28d(other), t28d(built));
});

test('every source is present, and every part of the generated set', () => {
  assert.deepEqual(parsed.meta.sources, SOURCES);
  for (const s of SOURCES) assert.ok(parsed.entries.some((e) => e.source === s), s);
  const parts = new Set(parsed.entries.filter((e) => e.source === 'd-generated').map((e) => e.part));
  for (const p of ['program alone', 'program words', 'flags', 'option forms', 'operands', 'unlisted options', 'find',
    'bytes', 'bytes as UTF-8 characters', 'length', 'unicode probes', 'T28d rendered', 'T28d spaced', 'T28d outside character',
    'T28d unlisted option']) assert.ok(parts.has(p), p);
  const piParts = new Set(parsed.entries.filter((e) => e.source === 'b-pi-tests').map((e) => e.part));
  for (const p of ['listed', 'T22d rendered', 'T22d spaced', 'T22d outside character', 'T22d unlisted option']) assert.ok(piParts.has(p), p);
  for (const m of ['b', 'p']) {
    for (const s of ['a-dsh-tests', 'c-dsh-captured', 'd-generated']) assert.ok(parsed.entries.some((e) => e.source === s && e.mode === m), `${s} ${m}`);
  }
});

test('the counts add up', () => {
  const { meta, entries } = parsed;
  assert.equal(meta.entries, entries.length);
  entries.forEach((e, i) => assert.equal(e.n, i + 1));
  // Sources come in order a, b, c, d.
  const order = entries.map((e) => SOURCES.indexOf(e.source));
  assert.deepEqual(order, [...order].sort((x, y) => x - y));
  const cases = (source, part) => entries.filter((e) => e.source === source && e.part === part).reduce((n, e) => n + e.count, 0);
  // dsh's T28d: 5,000 round-trip cases (each rendered and spaced), 1,000 and 1,000.
  assert.equal(cases('d-generated', 'T28d rendered'), 5000);
  assert.equal(cases('d-generated', 'T28d spaced'), 5000);
  assert.equal(cases('d-generated', 'T28d outside character'), 1000);
  assert.equal(cases('d-generated', 'T28d unlisted option'), 1000);
  assert.equal(cases('b-pi-tests', 'T22d rendered'), 5000);
  assert.equal(cases('b-pi-tests', 'T22d spaced'), 5000);
  assert.equal(cases('b-pi-tests', 'T22d outside character'), 1000);
  assert.equal(cases('b-pi-tests', 'T22d unlisted option'), 1000);
  // The captured inputs: as many cases as commands and paths in the file.
  assert.equal(entries.filter((e) => e.source === 'c-dsh-captured').reduce((n, e) => n + e.count, 0), capturedInputs().length);
  // No entry repeats within a part.
  const seen = new Set();
  for (const e of entries) {
    const k = `${e.source}|${e.part}|${e.mode}|${hexOf(e)}`;
    assert.ok(!seen.has(k), `entry ${e.n} repeats`);
    seen.add(k);
  }
});

test('the T28d cases follow dsh\'s generator: the same seed gives the same cases, another seed others', () => {
  const x = dshT28d();
  const y = dshT28d(20261219);
  assert.equal(x.seed, 20261219);
  assert.deepEqual(x, y);
  assert.equal(x.roundTrip.length, 5000);
  assert.equal(x.outside.length, 1000);
  assert.equal(x.unlisted.length, 1000);
  assert.notDeepEqual(dshT28d(1).roundTrip.map((c) => c.text), x.roundTrip.map((c) => c.text));
  // The rendered text is the argv joined by single spaces; the spaced text has the same words.
  for (const c of x.roundTrip) {
    assert.equal(c.text, c.argv.join(' '));
    assert.deepEqual(c.spaced.split(' ').filter((w) => w !== ''), c.argv);
  }
  const p = piT22d();
  assert.equal(p.roundTrip.length + p.outside.length + p.unlisted.length, 7000);
});

test('every command and path of the captured inputs is in source c', () => {
  const lines = readFileSync(new URL('../../corpus/dsh-test-inputs.jsonl', import.meta.url), 'utf8').split('\n').filter((l) => l.trim());
  let n = 0;
  for (const line of lines) {
    const call = JSON.parse(JSON.parse(line));
    if (call.tool === 'bash') {
      assert.ok(has('c-dsh-captured', 'b', Buffer.from(call.command, 'utf8')), call.command);
      n++;
    }
    if (typeof call.path === 'string') {
      assert.ok(has('c-dsh-captured', 'p', Buffer.from(call.path, 'utf8')), call.path);
      n++;
    }
  }
  assert.ok(n > 0);
});

test('sources a and b hold the commands and paths of the tests and of T14 to T16', () => {
  const a = (mode, s) => has('a-dsh-tests', mode, Buffer.from(s, 'utf8'));
  const b = (mode, s) => has('b-pi-tests', mode, Buffer.from(s, 'utf8'));
  for (const s of ['../secret.txt', '/etc/passwd', 'C:/x.txt', '~/notes', 'a/../../b', '', '\\server\\share', 'c:x.txt', '~']) assert.ok(a('p', s), s);
  for (const s of ['ls', 'git status', 'mkdir out', 'rm notes.txt', 'curl example.com', 'ls; rm notes.txt', 'find . -delete',
    'git log --textconv', 'cat {..,x}/etc/passwd', 'ls $HOME', 'cat ~/notes', 'cat link/passwd', 'git diff', 'npm test',
    'grep -rf../x y', 'cat a\u0000b', 'ls\u2028x', 'cat ' + 'a'.repeat(65532), 'cat ' + 'a'.repeat(65533), 'a'.repeat(65537),
    'cat - ', 'git log --max-count=5k', 'git clean -fd', 'cat no\u00e9tes.txt']) assert.ok(a('b', s), JSON.stringify(s.slice(0, 40)));
  for (const s of ["'rm' notes.txt", 'cat caf\u00e9.txt', 'find . -name notes.txt', 'grep -f/etc/passwd x', 'npm run build',
    'cat ' + 'a'.repeat(65533)]) assert.ok(b('b', s), JSON.stringify(s.slice(0, 40)));
});

test('each of the 256 byte values is at the start, the middle and the end of a word, for commands and paths', () => {
  const ascii = (s) => [...Buffer.from(s, 'latin1')];
  for (let v = 0; v < 256; v++) {
    const want = [
      ['b', [v, ...ascii('cat notes.txt')]],
      ['b', [...ascii('ca'), v, ...ascii('t notes.txt')]],
      ['b', [...ascii('cat'), v, ...ascii(' notes.txt')]],
      ['b', [...ascii('cat '), v, ...ascii('notes.txt')]],
      ['b', [...ascii('cat no'), v, ...ascii('tes.txt')]],
      ['b', [...ascii('cat notes.txt'), v]],
      ['p', [v, ...ascii('notes.txt')]],
      ['p', [...ascii('no'), v, ...ascii('tes.txt')]],
      ['p', [...ascii('notes.txt'), v]],
      ['p', [v]],
    ];
    for (const [mode, bytes] of want) {
      const found = find('d-generated', 'bytes', mode, bytes);
      assert.ok(found, `byte ${v} in ${mode} ${Buffer.from(bytes).toString('hex')}`);
      assert.equal(found.enc, v < 128 ? 'utf8' : 'latin1');
      assert.equal(jsString(found), Buffer.from(bytes).toString('latin1'));
    }
  }
});

test('the generated set has each program alone and each option in each written form', () => {
  const d = (s) => has('d-generated', 'b', Buffer.from(s, 'utf8'));
  for (const s of ['ls', 'git status', 'npm run', 'find', 'git clean']) assert.ok(d(s), s);
  for (const s of ['grep -f notes.txt notes.txt', 'grep -fnotes.txt notes.txt', 'grep -if notes.txt notes.txt',
    'grep -ifnotes.txt notes.txt', 'grep --file=notes.txt notes.txt', 'grep --file notes.txt notes.txt',
    'grep -f ../x notes.txt', 'head -n 5k notes.txt', 'head --lines= notes.txt', 'git log --grep=/etc/passwd notes.txt',
    'ls -I notes.txt', 'ls --pre=x notes.txt', 'find . -newer ../x', 'find . -delete']) assert.ok(d(s), s);
});
