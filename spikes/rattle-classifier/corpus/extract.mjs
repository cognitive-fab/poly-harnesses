// Takes the case generators out of dsh's and pi's W2 test files, so the corpus holds the
// very cases those tests make. Each generator's source is cut from its file between fixed
// marks and evaluated in a fresh `node:vm` context; nothing else of the test file runs, and
// no classifier is loaded. A mark not found is an error: the corpus is not built.

import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ROOT = new URL('../../../', import.meta.url);

export const DSH_W2 = 'harnesses/dsh/test/w2.test.mjs';
export const PI_W2 = 'harnesses/pi/test/w2.test.mjs';

function cut(source, file, start, end) {
  const i = source.indexOf(start);
  if (i < 0) throw new Error(`${file}: mark not found: ${JSON.stringify(start)}`);
  const j = source.indexOf(end, i);
  if (j < 0) throw new Error(`${file}: mark not found: ${JSON.stringify(end)}`);
  return source.slice(i, j);
}

function evaluate(code, file) {
  return vm.runInNewContext(code, Object.create(null), { filename: `${file} (generator part)` });
}

// dsh's T28d: SIGNATURES to spacedText, from `const opt =` to the T28a heading.
// Returns { SEED, OUTSIDE, mulberry32, makeCase, spacedText }.
export function dshGenerator() {
  const source = readFileSync(new URL(DSH_W2, ROOT), 'utf8').replace(/\r\n/g, '\n');
  const code = cut(source, DSH_W2, 'const opt = (kind, p = false)',
    '// ---------------------------------------------------------------------------\n// T28a, words.');
  return evaluate(`${code}\n;({ SEED, OUTSIDE, mulberry32, makeCase, spacedText });`, DSH_W2);
}

// The cases of dsh's T28d, as its three tests make them (each test seeds its own mulberry32).
// `seed` defaults to the test file's SEED.
export function dshT28d(seed) {
  const g = dshGenerator();
  const s = seed ?? g.SEED;
  const roundTrip = [];
  let rnd = g.mulberry32(s);
  for (let i = 0; i < 5000; i++) {
    const { argv, expected } = g.makeCase(rnd);
    const spaced = g.spacedText(rnd, argv);
    roundTrip.push({ i, argv: Array.from(argv), expected, text: argv.join(' '), spaced });
  }
  const outside = [];
  rnd = g.mulberry32(s);
  for (let i = 0; i < 1000; i++) {
    const { argv } = g.makeCase(rnd);
    const ch = g.OUTSIDE[i % g.OUTSIDE.length];
    const k = Math.floor(rnd() * argv.length);
    const pos = Math.floor(rnd() * (argv[k].length + 1));
    const changed = argv.slice();
    changed[k] = argv[k].slice(0, pos) + ch + argv[k].slice(pos);
    outside.push({ i, text: changed.join(' ') });
  }
  const unlisted = [];
  rnd = g.mulberry32(s);
  for (let i = 0; i < 1000; i++) {
    const { sig, argv } = g.makeCase(rnd);
    const pool = sig.primaries ? ['-delete', '-exec'] : ['-I', '-z', '--pre=x', '--output=x'];
    const extra = pool[Math.floor(rnd() * pool.length)];
    const n = sig.program.length;
    const changed = [...argv.slice(0, n), extra, ...argv.slice(n)];
    unlisted.push({ i, text: changed.join(' ') });
  }
  return { seed: s, roundTrip, outside, unlisted };
}

// pi's T22d: its OUTSIDE list, then the part between "T22d generator: begin" and "end".
// Returns { SEED, makeCases }.
export function piGenerator() {
  const source = readFileSync(new URL(PI_W2, ROOT), 'utf8').replace(/\r\n/g, '\n');
  const outside = cut(source, PI_W2, 'const OUTSIDE = [', '];\n') + '];\n';
  const code = cut(source, PI_W2, '// T22d generator: begin', '// T22d generator: end');
  return evaluate(`${outside}\n${code}\n;({ SEED, makeCases });`, PI_W2);
}

// The generator of T29c (dsh) or T23c (pi): the part of the test file between
// "W3 generator: begin" and "end". Returns { SEED, findCases, findCasesWithNine }.
export const DSH_W3 = 'harnesses/dsh/test/w3.test.mjs';
export const PI_W3 = 'harnesses/pi/test/w3.test.mjs';

function w3Generator(file) {
  const source = readFileSync(new URL(file, ROOT), 'utf8').replace(/\r\n/g, '\n');
  const code = cut(source, file, '// W3 generator: begin', '// W3 generator: end');
  return evaluate(`${code}\n;({ SEED, findCases, findCasesWithNine });`, file);
}

// The cases of T29c (or T23c): 1,000 argvs, and 1,000 with one of the nine words.
export function w3Cases(file) {
  const g = w3Generator(file);
  return {
    seed: g.SEED,
    argvs: g.findCases(1000).map((c, i) => ({ i, argv: c.argv, expected: c.expected, text: c.argv.join(' ') })),
    nine: g.findCasesWithNine(1000).map((c, i) => ({ i, text: c.argv.join(' ') })),
  };
}

// The cases of pi's T22d, with pi's own seed.
export function piT22d() {
  const g = piGenerator();
  const c = g.makeCases();
  return {
    seed: g.SEED,
    roundTrip: c.roundTrip.map((x, i) => ({ i, argv: Array.from(x.argv), expected: x.expected, text: x.argv.join(' '), spaced: x.spacedText })),
    outside: c.outside.map((x, i) => ({ i, text: x.text })),
    unlisted: c.unlisted.map((x, i) => ({ i, text: x.text })),
  };
}
