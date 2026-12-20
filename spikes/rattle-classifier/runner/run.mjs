// The differential runner of E2. For each corpus entry: the JS answer (dsh's table.mjs) and
// the binary's answer (K3: no arguments, the mode byte and the text on standard input).
//
//   node spikes/rattle-classifier/runner/run.mjs [--binary PATH] [options]
//
// Options:
//   --binary PATH    the classifier binary. Without it, or if PATH does not exist, the binary
//                    is absent: every binary answer is "binary absent".
//   --corpus PATH    the corpus file (default: corpus/corpus.jsonl beside this folder).
//   --rebuild        build the corpus afresh instead of reading the file.
//   --seed N         with --rebuild: the seed of dsh's T28d part (default 20261219).
//   --timeout MS     time allowed for one run of the binary (default 2000).
//   --jobs N         runs of the binary at once (default: up to 8).
//   --list-absent    with an absent binary, also write one line per entry.
//   --help
//
// Exit codes: 0 no difference; 1 one or more differences; 2 the binary is absent (nothing
// was compared); 3 the runner could not run (a bad option, a bad corpus, JS not loaded).

import { readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { availableParallelism } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseCorpus, compare, summarize, summaryLines, entryLine } from './differ.mjs';

const HERE = new URL('./', import.meta.url);
export const DEFAULT_CORPUS = fileURLToPath(new URL('../corpus/corpus.jsonl', HERE));
export const JS_TABLE = fileURLToPath(new URL('../../../harnesses/dsh/src/handlers/table.mjs', HERE));

const HELP = `usage: node spikes/rattle-classifier/runner/run.mjs [--binary PATH] [--corpus PATH | --rebuild [--seed N]]
       [--timeout MS] [--jobs N] [--list-absent]
exit codes: 0 no difference, 1 differences, 2 binary absent, 3 runner error`;

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function parseArgs(argv) {
  const o = { binary: null, corpus: DEFAULT_CORPUS, rebuild: false, seed: null, timeoutMs: 2000,
    jobs: Math.min(8, availableParallelism()), listAbsent: false, help: false };
  const value = (i, name) => {
    if (i >= argv.length) throw new Error(`${name} needs a value`);
    return argv[i];
  };
  const int = (s, name) => {
    if (!/^[0-9]+$/.test(s) || Number(s) < 1 || !Number.isSafeInteger(Number(s))) throw new Error(`${name} needs a whole number above 0`);
    return Number(s);
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--binary') o.binary = value(++i, a);
    else if (a === '--corpus') o.corpus = value(++i, a);
    else if (a === '--rebuild') o.rebuild = true;
    else if (a === '--seed') { o.seed = int(value(++i, a), a); o.rebuild = true; }
    else if (a === '--timeout') o.timeoutMs = int(value(++i, a), a);
    else if (a === '--jobs') o.jobs = int(value(++i, a), a);
    else if (a === '--list-absent') o.listAbsent = true;
    else if (a === '--help' || a === '-h') o.help = true;
    else throw new Error(`unknown option ${a}`);
  }
  return o;
}

// `io.write(line)` takes one line of output. `io.launch(path)` gives { file, args } for the
// binary; by default { file: path, args: [] }. The tests use it to start a script with Node
// on Windows, where a script cannot be started on its own.
export async function main(argv, io = {}) {
  const write = io.write ?? ((line) => process.stdout.write(line + '\n'));
  const launch = io.launch ?? ((path) => ({ file: path, args: [] }));
  let o;
  try {
    o = parseArgs(argv);
  } catch (err) {
    write(`error: ${err.message}`);
    write(HELP);
    return 3;
  }
  if (o.help) {
    write(HELP);
    return 0;
  }

  // The corpus.
  let corpus;
  let corpusLine;
  try {
    if (o.rebuild) {
      const { buildCorpus, serialize, DEFAULT_SEED } = await import('../corpus/build.mjs');
      const text = serialize(buildCorpus({ seed: o.seed ?? DEFAULT_SEED }));
      corpus = parseCorpus(text);
      let same = 'no file to compare';
      try {
        same = (await readFile(o.corpus, 'utf8')) === text ? 'equal to' : 'not equal to';
        same += ` ${o.corpus}`;
      } catch { /* no file */ }
      corpusLine = `corpus: rebuilt, sha256 ${sha256(text)}, ${same}`;
    } else {
      const bytes = await readFile(o.corpus);
      corpus = parseCorpus(bytes.toString('utf8'));
      corpusLine = `corpus: ${o.corpus}, sha256 ${sha256(bytes)}`;
    }
  } catch (err) {
    write(`error: the corpus: ${err.message}`);
    return 3;
  }

  // The JS answer.
  let js;
  let jsLine;
  try {
    const mod = await import(pathToFileURL(JS_TABLE).href);
    if (typeof mod.commandClass !== 'function' || typeof mod.inside !== 'function') {
      throw new Error('it does not export commandClass and inside');
    }
    js = { commandClass: mod.commandClass, inside: mod.inside };
    jsLine = `js: ${JS_TABLE}, sha256 ${sha256(await readFile(JS_TABLE))}`;
  } catch (err) {
    write(`error: the JS table ${JS_TABLE}: ${err.message}`);
    return 3;
  }

  // The binary: absent when not given, or when its path does not exist.
  let binary = null;
  let binaryLine;
  if (o.binary === null) {
    binaryLine = `binary: ${'binary absent'} (no --binary given)`;
  } else {
    try {
      const st = await stat(o.binary);
      binary = launch(o.binary);
      binaryLine = st.isFile()
        ? `binary: ${o.binary}, sha256 ${sha256(await readFile(o.binary))}`
        : `binary: ${o.binary} (not a file)`;
    } catch (err) {
      if (err.code !== 'ENOENT' && err.code !== 'ENOTDIR') {
        write(`error: the binary ${o.binary}: ${err.message}`);
        return 3;
      }
      binaryLine = `binary: binary absent (${o.binary} does not exist)`;
    }
  }

  const { meta, entries } = corpus;
  const cases = entries.reduce((n, e) => n + e.count, 0);
  write('rattle-classifier differential runner (E2)');
  write(`seed: ${meta.seed} (dsh's T28d); pi's T22d seed: ${meta.piSeed}`);
  write(corpusLine);
  write(`corpus: ${entries.length} entries, ${cases} cases`);
  write(jsLine);
  write(binaryLine);
  write(`node ${process.version}, timeout ${o.timeoutMs} ms, jobs ${o.jobs}`);
  write('');

  const results = await compare({ entries, js, binary, timeoutMs: o.timeoutMs, jobs: o.jobs });
  for (const r of results) {
    if (r.kind === 'absent') {
      if (o.listAbsent) write(entryLine('absent', r));
    } else if (!r.match) {
      write(entryLine('differ', r));
    }
  }
  const sum = summarize(results, meta.sources);
  write('');
  for (const line of summaryLines(sum)) write(line);
  write('');
  if (binary === null) {
    write(`result: binary absent, nothing compared (${sum.total.absent} entries)`);
    return 2;
  }
  if (sum.total.differ > 0) {
    write(`result: ${sum.total.differ} differences in ${sum.total.entries} entries`);
    return 1;
  }
  write(`result: no differences in ${sum.total.entries} entries`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (err) => {
    process.stdout.write(`error: ${err && err.stack ? err.stack : err}\n`);
    process.exitCode = 3;
  });
}
