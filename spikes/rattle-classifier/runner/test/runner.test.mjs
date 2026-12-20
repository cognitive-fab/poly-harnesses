// The differential runner (E2), against fake binaries (fakes.mjs).

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { compare, summarize, entryLine, binaryAnswer, ABSENT } from '../differ.mjs';
import { main } from '../run.mjs';
import { fromBytes, fromString, stdinBytes, unshow } from '../bytes.mjs';
import { makeFakes, launchFor, io, smallCorpus, writeCorpus, SOURCES, JS_TABLE_URL } from './fakes.mjs';

const fakes = makeFakes();
after(() => fakes.cleanup());

const table = await import(JS_TABLE_URL);
const realJs = { commandClass: table.commandClass, inside: table.inside };

// A stub JS with answers fixed by the test, so the tests do not rest on dsh's table.
const stubJs = (answers) => ({
  commandClass: (s) => answers[s] ?? 'Unknown',
  inside: (s) => answers[s] === 'Inside',
});

const FAST = { timeoutMs: 5000, jobs: 4 };
const run = (path, corpus, js, opts = {}) => compare({ entries: corpus.entries, js, binary: launchFor(path), ...FAST, ...opts });

const MIXED = smallCorpus([
  ['a-dsh-tests', 'b', 'ls'],
  ['a-dsh-tests', 'b', 'cat /etc/passwd'],
  ['a-dsh-tests', 'p', 'notes.txt'],
  ['b-pi-tests', 'b', 'mkdir out'],
  ['b-pi-tests', 'b', 'rm -rf out'],
  ['c-dsh-captured', 'p', '../secret.txt'],
  ['c-dsh-captured', 'b', 'git status'],
  ['d-generated', 'b', 'cat a\u0000b'],
  ['d-generated', 'p', ''],
  ['d-generated', 'b', fromBytes([0x63, 0x61, 0x74, 0x20, 0xe9])],
]);

test('a match is counted as a match', async () => {
  const results = await run(fakes.make('table', { table: JS_TABLE_URL }), MIXED, realJs);
  for (const r of results) {
    assert.equal(r.kind, 'class', entryLine('x', r));
    assert.equal(r.bin, r.js);
    assert.equal(r.match, true);
  }
  const sum = summarize(results, SOURCES);
  assert.deepEqual(sum.total, { entries: 10, cases: 10, match: 10, differ: 0, absent: 0 });
  assert.equal(sum.bySource.get('a-dsh-tests').match, 3);
  assert.equal(sum.kinds.size, 0);
});

test('a difference is one line with the source, the mode, both answers and the text', async () => {
  const corpus = smallCorpus([
    ['a-dsh-tests', 'b', 'ls'],
    ['b-pi-tests', 'b', 'mkdir out'],
    ['d-generated', 'b', 'cat a\tb'],
  ]);
  const js = stubJs({ 'ls': 'ShellRead', 'mkdir out': 'ShellWrite', 'cat a\tb': 'Unknown' });
  const results = await run(fakes.make('fixed', { out: 'ShellWrite\n' }), corpus, js);
  assert.deepEqual(results.map((r) => r.match), [false, true, false]);
  const line = entryLine('differ', results[0]);
  assert.equal(line, 'differ\t1\ta-dsh-tests\tb\tjs=ShellRead\tbinary=ShellWrite\ttext=ls');
  assert.equal(entryLine('differ', results[2]), 'differ\t3\td-generated\tb\tjs=Unknown\tbinary=ShellWrite\ttext=cat a\\x09b');
  assert.equal(line.split('\n').length, 1);

  // Through the command line: exactly one line per difference, and exit code 1.
  const file = writeCorpus(fakes.dir, 'diff.jsonl', smallCorpus([
    ['a-dsh-tests', 'b', 'ls'],
    ['a-dsh-tests', 'b', 'mkdir out'],
    ['d-generated', 'p', 'notes.txt'],
  ]));
  const lines = [];
  const code = await main(['--corpus', file, '--timeout', '20000', '--binary', fakes.make('fixed', { out: 'ShellWrite\n' })], io(lines));
  assert.equal(code, 1);
  const diffs = lines.filter((l) => l.startsWith('differ\t'));
  assert.deepEqual(diffs, [
    'differ\t1\ta-dsh-tests\tb\tjs=ShellRead\tbinary=ShellWrite\ttext=ls',
    'differ\t3\td-generated\tp\tjs=Inside\tbinary=ShellWrite\ttext=notes.txt',
  ]);
  assert.ok(lines.includes('result: 2 differences in 3 entries'));
});

test('a missing binary gives "binary absent" for every entry, counted, not listed', async () => {
  const file = writeCorpus(fakes.dir, 'absent.jsonl', MIXED);
  for (const binaryArgs of [[], ['--binary', join(fakes.dir, 'no-such-binary')]]) {
    const lines = [];
    const code = await main(['--corpus', file, ...binaryArgs], io(lines));
    assert.equal(code, 2);
    assert.ok(lines.some((l) => l.startsWith('binary: binary absent')), lines.join('\n'));
    assert.ok(lines.includes("seed: 20261219 (dsh's T28d); pi's T22d seed: 20261219"));
    assert.equal(lines.filter((l) => l.startsWith('differ\t') || l.startsWith('absent\t')).length, 0);
    assert.ok(lines.some((l) => /^a-dsh-tests\s+3\s+3\s+0\s+0\s+3$/.test(l)), lines.join('\n'));
    assert.ok(lines.some((l) => /^c-dsh-captured\s+2\s+2\s+0\s+0\s+2$/.test(l)));
    assert.ok(lines.some((l) => /^total\s+10\s+10\s+0\s+0\s+10$/.test(l)));
    assert.ok(lines.includes('result: binary absent, nothing compared (10 entries)'));
  }
  // With --list-absent: one line per entry.
  const lines = [];
  assert.equal(await main(['--corpus', file, '--list-absent'], io(lines)), 2);
  const listed = lines.filter((l) => l.startsWith('absent\t'));
  assert.equal(listed.length, 10);
  assert.ok(listed.every((l) => l.includes(`\tbinary=${ABSENT}\t`)));
  // In the engine: every answer is ABSENT, none a match.
  const results = await compare({ entries: MIXED.entries, js: realJs, binary: null });
  assert.ok(results.every((r) => r.bin === ABSENT && r.kind === 'absent' && !r.match));
});

test('a binary that crashes, writes junk, hangs or writes to standard error is a difference, never a match', async () => {
  const corpus = smallCorpus([['a-dsh-tests', 'b', 'ls']]);
  const js = stubJs({ ls: 'ShellRead' });
  const cases = [
    ['exit 3', fakes.make('fixed', { out: '', code: 3 }), 'exit', /^exit 3$/],
    ['the right class, then exit 1', fakes.make('fixed', { out: 'ShellRead\n', code: 1 }), 'exit', /^exit 1, stdout "ShellRead\\x0a"$/],
    ['no line feed', fakes.make('fixed', { out: 'ShellRead' }), 'junk', /^junk "ShellRead"$/],
    ['two line feeds', fakes.make('fixed', { out: 'ShellRead\n\n' }), 'junk', /^junk /],
    ['a carriage return', fakes.make('fixed', { out: 'ShellRead\r\n' }), 'junk', /^junk "ShellRead\\x0d\\x0a"$/],
    ['a space', fakes.make('fixed', { out: 'ShellRead \n' }), 'junk', /^junk /],
    ['not a class name', fakes.make('fixed', { out: 'shellread\n' }), 'junk', /^junk /],
    ['two class names', fakes.make('fixed', { out: 'ShellRead\nShellRead\n' }), 'junk', /^junk /],
    ['nothing', fakes.make('fixed', { out: '' }), 'junk', /^junk \(nothing\)$/],
    ['a long output', fakes.make('fixed', { out: 'x'.repeat(100000) }), 'junk', /\(100000 bytes\)$/],
    ['standard error', fakes.make('fixed', { out: 'ShellRead\n', err: 'warning\n' }), 'stderr', /^ShellRead, stderr "warning\\x0a"$/],
    ['a hang', fakes.make('hang'), 'timeout', /^timeout after 400 ms$/],
  ];
  if (process.platform !== 'win32') cases.push(['a signal', fakes.make('signal'), 'signal', /^signal SIGABRT$/]);
  for (const [label, path, kind, answer] of cases) {
    const [r] = await run(path, corpus, js, { timeoutMs: label === 'a hang' ? 400 : 5000 });
    assert.equal(r.kind, kind, label);
    assert.match(r.bin, answer, label);
    assert.equal(r.match, false, label);
    assert.equal(summarize([r], SOURCES).total.differ, 1, label);
  }
  // A path that cannot be run is a difference too.
  const [r] = await compare({ entries: corpus.entries, js, binary: { file: fakes.dir, args: [] }, ...FAST });
  assert.equal(r.match, false);
  assert.match(r.bin, /^spawn error|^exit/);
});

test('a hang does not hold up the run: the binary is killed at the timeout', async () => {
  const corpus = smallCorpus(Array.from({ length: 4 }, (_, i) => ['d-generated', 'b', `ls ${i}`]));
  const start = Date.now();
  const results = await run(fakes.make('hang'), corpus, realJs, { timeoutMs: 300, jobs: 4 });
  assert.ok(Date.now() - start < 4000, `took ${Date.now() - start} ms`);
  assert.ok(results.every((r) => r.kind === 'timeout' && !r.match));
});

test('the mode byte and the text reach standard input unchanged, bytes 0 to 255 included, with no argument', async () => {
  const dir = fakes.dir;
  const items = [];
  for (let v = 0; v < 256; v++) {
    items.push(['d-generated', 'b', fromBytes([0x63, 0x61, 0x74, 0x20, v, 0x78])]);
    items.push(['d-generated', 'p', fromBytes([v])]);
  }
  for (const s of ['', 'cat café.txt', 'ls x', 'x\u{1f600}', 'cat a\r\nb', 'cat ' + 'a'.repeat(65533)]) {
    items.push(['a-dsh-tests', 'b', fromString(s)]);
    items.push(['a-dsh-tests', 'p', fromString(s)]);
  }
  const corpus = smallCorpus(items);
  const results = await run(fakes.make('record', { dir }), corpus, realJs, { jobs: 8 });
  assert.equal(results.length, 524);
  for (const r of results) {
    const want = stdinBytes(r.entry);
    const name = createHash('sha256').update(want).digest('hex');
    assert.ok(existsSync(join(dir, `${name}.in`)), `no record for entry ${r.entry.n}`);
    assert.deepEqual(readFileSync(join(dir, `${name}.in`)), want, `entry ${r.entry.n}`);
    assert.equal(want[0], r.entry.mode === 'b' ? 0x62 : 0x70);
    assert.equal(readFileSync(join(dir, `${name}.argv`), 'utf8'), '[]');
    assert.equal(r.bin, 'Unknown');
  }
  // The text shown in a line gives back the same bytes.
  for (const r of results) {
    const shownText = entryLine('x', r).split('\ttext=')[1];
    assert.deepEqual(unshow(shownText), stdinBytes(r.entry).subarray(1));
  }
});

test('a binary that answers without reading all its input is not a fault of the runner', async () => {
  const corpus = smallCorpus([['d-generated', 'b', 'cat ' + 'a'.repeat(300000)]]);
  const [r] = await run(fakes.make('fixed', { out: 'Unknown\n' }, { read: false }), corpus, realJs);
  assert.equal(r.kind, 'class');
  assert.equal(r.bin, 'Unknown');
  assert.equal(r.match, true);
});

test('the counts add up: match plus differ is entries, by source and in all', async () => {
  const answers = { 'ls': 'ShellRead\n', 'mkdir out': 'Unknown\n', 'notes.txt': 'Inside\n', '../secret.txt': 'junk\n' };
  const results = await run(fakes.make('lookup', { answers, other: 'Unknown\n' }), MIXED, realJs);
  const sum = summarize(results, SOURCES);
  let entries = 0;
  for (const s of SOURCES) {
    const row = sum.bySource.get(s);
    assert.equal(row.match + row.differ + row.absent, row.entries, s);
    entries += row.entries;
  }
  assert.equal(entries, MIXED.entries.length);
  assert.equal(sum.total.match + sum.total.differ, sum.total.entries);
  assert.equal(sum.total.match, results.filter((r) => r.match).length);
  // The kinds of difference add up to the differences.
  assert.equal([...sum.kinds.values()].reduce((a, b) => a + b, 0), sum.total.differ);
  assert.ok(sum.total.match > 0 && sum.total.differ > 0);
  // JS answers by source add up to the entries.
  for (const s of SOURCES) {
    const m = sum.jsBySource.get(s);
    assert.equal([...m.values()].reduce((a, b) => a + b, 0), sum.bySource.get(s).entries);
  }
});

test('exit codes: 0 no difference, 1 differences, 2 binary absent, 3 a runner error', async () => {
  const file = writeCorpus(fakes.dir, 'codes.jsonl', MIXED);
  const code = async (args) => main(['--timeout', '20000', ...args], io([]));
  assert.equal(await code(['--corpus', file, '--binary', fakes.make('table', { table: JS_TABLE_URL })]), 0);
  assert.equal(await code(['--corpus', file, '--binary', fakes.make('fixed', { out: 'Outside\n' })]), 1);
  assert.equal(await code(['--corpus', file]), 2);
  assert.equal(await code(['--corpus', file, '--no-such-option']), 3);
  assert.equal(await code(['--corpus', file, '--timeout', 'x']), 3);
  assert.equal(await code(['--corpus', join(fakes.dir, 'no-corpus.jsonl')]), 3);
  const bad = writeCorpus(fakes.dir, 'bad.jsonl', MIXED);
  const text = readFileSync(bad, 'utf8').replace('"enc":"utf8","text":"ls"', '"enc":"latin1","text":"ls"');
  const badFile = join(fakes.dir, 'bad2.jsonl');
  (await import('node:fs')).writeFileSync(badFile, text);
  assert.equal(await code(['--corpus', badFile]), 3);
});

test('a run with no binary over the whole corpus counts it by source and prints the seed', async () => {
  const lines = [];
  const code = await main([], io(lines));
  assert.equal(code, 2);
  assert.ok(lines.includes("seed: 20261219 (dsh's T28d); pi's T22d seed: 20261219"));
  for (const s of SOURCES) assert.ok(lines.some((l) => l.startsWith(s + ' ')), s);
  const total = lines.find((l) => l.startsWith('total '));
  const [entries, , match, differ, absent] = total.split(/\s+/).slice(1).map(Number);
  assert.ok(entries > 20000);
  assert.equal(match + differ, 0);
  assert.equal(absent, entries);
});

test('--rebuild builds the corpus afresh and says it equals the committed file', async () => {
  const lines = [];
  assert.equal(await main(['--rebuild'], io(lines)), 2);
  assert.ok(lines.some((l) => /^corpus: rebuilt, sha256 [0-9a-f]{64}, equal to /.test(l)), lines.slice(0, 6).join('\n'));
});
