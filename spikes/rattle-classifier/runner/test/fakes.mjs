// Fake binaries for the runner's tests: small Node scripts, written at test time to a new
// folder under the system's temporary folder, with a `#!` line naming this Node and mode 755.
// On Linux the runner starts one with no arguments, as it would start the real binary. On
// Windows a script cannot be started on its own, so `launchFor` starts it with Node.

import { mkdtempSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { fromString } from '../bytes.mjs';
import { serialize } from '../../corpus/build.mjs';

export const JS_TABLE_URL = pathToFileURL(fileURLToPath(new URL('../../../../harnesses/dsh/src/handlers/table.mjs', import.meta.url))).href;

// What each fake does once it has read all of its standard input (`input`, a Buffer).
// `say(s)` writes s to standard output.
const BEHAVIOURS = {
  // The answer dsh's JS table gives, so every entry matches.
  table: `
    const t = await import(OPTS.table);
    const bytes = input.subarray(1);
    let s;
    try { s = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { s = bytes.toString('latin1'); }
    const cls = input[0] === 0x70 ? (t.inside(s) === true ? 'Inside' : 'Outside') : t.commandClass(s);
    say(cls + '\\n');`,
  // A fixed output, then a fixed exit code.
  fixed: `
    say(OPTS.out);
    if (OPTS.err) process.stderr.write(OPTS.err);
    process.exitCode = OPTS.code ?? 0;`,
  // An answer looked up by the text (after the mode byte); OPTS.other when not listed.
  lookup: `
    const key = input.subarray(1).toString('latin1');
    say(OPTS.answers[key] ?? OPTS.other);`,
  // Ends by a signal.
  signal: `
    process.kill(process.pid, 'SIGABRT');`,
  // Never ends.
  hang: `
    setInterval(() => {}, 1000);`,
  // Keeps its standard input and its arguments in files named by the input's SHA-256.
  record: `
    const { createHash } = await import('node:crypto');
    const { writeFileSync } = await import('node:fs');
    const name = createHash('sha256').update(input).digest('hex');
    writeFileSync(OPTS.dir + '/' + name + '.in', input);
    writeFileSync(OPTS.dir + '/' + name + '.argv', JSON.stringify(process.argv.slice(2)));
    say('Unknown\\n');`,
};

export function makeFakes() {
  const dir = mkdtempSync(join(tmpdir(), 'rattle-runner-fakes-'));
  let k = 0;
  const make = (behaviour, opts = {}, { read = true } = {}) => {
    const body = BEHAVIOURS[behaviour];
    if (!body) throw new Error(`no fake ${behaviour}`);
    const code = `#!${process.execPath}
const OPTS = ${JSON.stringify(opts)};
const say = (s) => process.stdout.write(s);
const run = async (input) => {${body}
};
${read
    ? `const chunks = [];
process.stdin.on('data', (c) => chunks.push(c));
process.stdin.on('end', () => { run(Buffer.concat(chunks)); });`
    : 'run(Buffer.alloc(0));'}
`;
    const file = join(dir, `fake-${behaviour}-${++k}.mjs`);
    writeFileSync(file, code);
    chmodSync(file, 0o755);
    return file;
  };
  return { dir, make, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

// How to start a fake: on its own (Linux), or with Node (Windows).
export function launchFor(path) {
  return process.platform === 'win32' ? { file: process.execPath, args: [path] } : { file: path, args: [] };
}

export const io = (lines) => ({
  write: (line) => lines.push(line),
  launch: launchFor,
});

// A small corpus: items are [source, mode, text]. Sources are the four of E1.
export const SOURCES = ['a-dsh-tests', 'b-pi-tests', 'c-dsh-captured', 'd-generated'];

export function entry(n, source, mode, fields) {
  return { n, source, part: 'test', mode, ...fields, count: 1, from: 'test' };
}

export function smallCorpus(items) {
  const entries = items.map(([source, mode, text], i) => entry(i + 1, source, mode,
    typeof text === 'string' ? fromString(text) : text));
  return { meta: { corpus: 'rattle-classifier E1', format: 1, seed: 20261219, piSeed: 20261219, entries: entries.length, sources: SOURCES }, entries };
}

export function writeCorpus(dir, name, corpus) {
  const file = join(dir, name);
  writeFileSync(file, serialize(corpus));
  return file;
}
