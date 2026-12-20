// The mapping from a corpus entry to the binary's bytes and to JS's string (runner/bytes.mjs),
// and the form that shows every byte.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromString, fromBytes, textBytes, stdinBytes, jsString, checkEntry, show, unshow } from '../bytes.mjs';

const e = (mode, fields) => ({ n: 1, mode, ...fields });

test('each byte 0 to 255 as raw bytes: the binary gets that byte, JS gets the character of that code', () => {
  for (let v = 0; v < 256; v++) {
    for (const mode of ['b', 'p']) {
      const entry = e(mode, fromBytes([0x61, v, 0x62]));
      assert.equal(checkEntry(entry), null, `byte ${v}`);
      assert.deepEqual([...stdinBytes(entry)], [mode === 'b' ? 0x62 : 0x70, 0x61, v, 0x62], `byte ${v}`);
      const s = jsString(entry);
      assert.equal(s.length, 3);
      assert.equal(s.charCodeAt(1), v, `byte ${v}`);
      assert.equal(entry.enc, v < 128 ? 'utf8' : 'latin1', `byte ${v}`);
    }
  }
});

test('a JS string from a test file: the binary gets its UTF-8, JS gets the same string', () => {
  const cases = [
    ['cat notes.txt', '636174206e6f7465732e747874'],
    ['cat café.txt', '63617420636166c3a92e747874'],
    ['cat a b', '6361742061c2a062'],
    ['ls x', '6c73e280a878'],
    ['cat a\u0000b', '63617420610062'],
    ['', ''],
    ['\u{1f600}', 'f09f9880'],
    // A leading U+FEFF stays: the binary gets its three bytes, JS gets the character.
    ['﻿:x', 'efbbbf3a78'],
  ];
  for (const [s, hex] of cases) {
    const entry = e('b', fromString(s));
    assert.equal(checkEntry(entry), null, JSON.stringify(s));
    assert.equal(entry.enc, 'utf8');
    assert.equal(textBytes(entry).toString('hex'), hex, JSON.stringify(s));
    assert.equal(jsString(entry), s);
    assert.equal(stdinBytes(entry)[0], 0x62);
  }
});

test('a character of 128 to 255 in a JS string is two bytes for the binary, one character for JS', () => {
  for (let v = 128; v < 256; v++) {
    const s = 'cat ' + String.fromCharCode(v);
    const entry = e('b', fromString(s));
    assert.deepEqual([...textBytes(entry)], [...Buffer.from('cat ', 'latin1'), 0xc0 | (v >> 6), 0x80 | (v & 0x3f)]);
    assert.equal(jsString(entry), s);
  }
});

test('the stored form survives JSON, byte for byte', () => {
  const entries = [];
  for (let v = 0; v < 256; v++) entries.push(e('b', fromBytes([v, v, 0x20, v])));
  for (const s of ['cat a\tb', 'x y', 'café', '\u0000', '\r\n']) entries.push(e('p', fromString(s)));
  for (const entry of entries) {
    const back = JSON.parse(JSON.stringify(entry));
    assert.deepEqual(stdinBytes(back), stdinBytes(entry));
    assert.equal(jsString(back), jsString(entry));
  }
});

test('checkEntry refuses entries that break the rule', () => {
  assert.throws(() => fromString('a\ud800b'), /lone surrogate/);
  assert.match(checkEntry({ mode: 'b', enc: 'utf8', text: 'a\ud800' }), /lone surrogate/);
  assert.match(checkEntry({ mode: 'b', enc: 'latin1', hex: '6c73' }), /are UTF-8/);
  // Bytes that are the UTF-8 of a string are stored as that string, never as latin1.
  assert.match(checkEntry({ mode: 'b', enc: 'latin1', hex: 'c3a9' }), /are UTF-8/);
  assert.deepEqual(fromBytes([0xc3, 0xa9]), { enc: 'utf8', text: 'é' });
  assert.deepEqual(fromBytes([0xef, 0xbb, 0xbf]), { enc: 'utf8', text: '﻿' });
  assert.deepEqual(fromBytes([0xc3]), { enc: 'latin1', hex: 'c3' });
  assert.deepEqual(fromBytes([0xed, 0xa0, 0x80]), { enc: 'latin1', hex: 'eda080' }); // a surrogate's bytes
  assert.match(checkEntry({ mode: 'b', enc: 'latin1', hex: '6c7' }), /hex/);
  assert.match(checkEntry({ mode: 'b', enc: 'utf8', text: 'ls', hex: '6c73' }), /no hex/);
  assert.match(checkEntry({ mode: 'b', enc: 'latin1', text: 'ls', hex: '80' }), /no text/);
  assert.match(checkEntry({ mode: 'x', enc: 'utf8', text: 'ls' }), /bad mode/);
  assert.match(checkEntry({ mode: 'b', enc: 'utf16', text: 'ls' }), /bad enc/);
  assert.equal(checkEntry({ mode: 'p', enc: 'latin1', hex: 'ff' }), null);
});

test('show writes every byte in printable ASCII, and unshow reads it back', () => {
  const all = Buffer.from(Array.from({ length: 256 }, (_, v) => v));
  const s = show(all);
  assert.match(s, /^[\x20-\x7e]*$/);
  assert.deepEqual(unshow(s), all);
  assert.equal(show(Buffer.from('cat notes.txt')), 'cat notes.txt');
  assert.equal(show(Buffer.from([0x09, 0x5c, 0x0a, 0xe9])), '\\x09\\\\\\x0a\\xe9');
  // A run of more than 16 equal bytes is written once with its length.
  const long = Buffer.from('cat ' + 'a'.repeat(65532));
  assert.equal(show(long), 'cat a\\{65532}');
  assert.deepEqual(unshow(show(long)), long);
  assert.equal(show(Buffer.from('a'.repeat(16))), 'a'.repeat(16));
  const runs = Buffer.concat([Buffer.alloc(40, 0x00), Buffer.alloc(17, 0x5c), Buffer.from('x{3}'), Buffer.alloc(20, 0xff)]);
  assert.deepEqual(unshow(show(runs)), runs);
});

test('show and unshow agree on 2,000 seeded random buffers', () => {
  let a = 20261219;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < 2000; i++) {
    const n = Math.floor(rnd() * 60);
    const pool = [0x00, 0x20, 0x5c, 0x78, 0x7b, 0x7d, 0x61, 0xff, Math.floor(rnd() * 256)];
    const buf = Buffer.from(Array.from({ length: n }, () => (rnd() < 0.3 ? 0x61 : pool[Math.floor(rnd() * pool.length)])));
    const withRun = Buffer.concat([buf, Buffer.alloc(Math.floor(rnd() * 40), pool[Math.floor(rnd() * pool.length)])]);
    assert.deepEqual(unshow(show(withRun)), withRun);
  }
});
