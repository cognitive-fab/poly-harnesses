// The engine of the differential runner (E2): the JS answer and the binary's answer for each
// corpus entry, and the report. run.mjs is the command line around it.

import { spawn } from 'node:child_process';
import { checkEntry, stdinBytes, jsString, show } from './bytes.mjs';

// The class names K3's binary may write (C3's `Class`).
export const CLASS_NAMES = ['ShellRead', 'ShellWrite', 'ShellDestroy', 'Unknown', 'Inside', 'Outside'];
export const ABSENT = 'binary absent';

// ---------------------------------------------------------------------------------------
// The corpus file: one line of meta, then one entry per line (see corpus/build.mjs).
// ---------------------------------------------------------------------------------------

export function parseCorpus(text) {
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  if (lines.length === 0) throw new Error('the corpus is empty');
  const meta = JSON.parse(lines[0]);
  if (meta.corpus !== 'rattle-classifier E1' || meta.format !== 1) throw new Error('the first line is not the corpus meta line');
  if (!Array.isArray(meta.sources) || !Number.isSafeInteger(meta.seed)) throw new Error('the meta line has no sources or no seed');
  const entries = [];
  for (let i = 1; i < lines.length; i++) {
    const e = JSON.parse(lines[i]);
    const where = `corpus line ${i + 1}`;
    if (e.n !== i) throw new Error(`${where}: n is ${e.n}, not ${i}`);
    if (!meta.sources.includes(e.source)) throw new Error(`${where}: unknown source ${JSON.stringify(e.source)}`);
    if (typeof e.part !== 'string') throw new Error(`${where}: no part`);
    if (!Number.isSafeInteger(e.count) || e.count < 1) throw new Error(`${where}: bad count`);
    const wrong = checkEntry(e);
    if (wrong) throw new Error(`${where}: ${wrong}`);
    entries.push(e);
  }
  if (meta.entries !== entries.length) throw new Error(`the meta line says ${meta.entries} entries, the file has ${entries.length}`);
  return { meta, entries };
}

// ---------------------------------------------------------------------------------------
// The JS answer: commandClass(text) for a command; for a path, Inside when inside(path) is
// true, else Outside. A throw is an answer of its own, never a class.
// ---------------------------------------------------------------------------------------

export function jsAnswer(entry, js) {
  const s = jsString(entry);
  try {
    if (entry.mode === 'b') {
      const c = js.commandClass(s);
      return typeof c === 'string' ? c : `returned ${show(Buffer.from(String(c), 'utf8'))}`;
    }
    return js.inside(s) === true ? 'Inside' : 'Outside';
  } catch (err) {
    return `threw ${show(Buffer.from(String(err && err.message ? err.message : err), 'utf8'))}`;
  }
}

// ---------------------------------------------------------------------------------------
// The binary's answer. `binary` is { file, args }; run.mjs gives args [] (K3: no arguments).
// The mode byte and the text are written to standard input as one buffer, then it is closed.
// Answers, by kind:
//   class    exit 0, standard output exactly one class name and a line feed, nothing on
//            standard error: the answer is the name;
//   junk     exit 0, standard output anything else;
//   stderr   as class, but something was written to standard error;
//   exit     a non-zero exit code;
//   signal   ended by a signal;
//   timeout  no end within the time allowed; the process is killed;
//   spawn    the process could not be started.
// Only an answer of kind `class` can match.
// ---------------------------------------------------------------------------------------

const KEEP = 65536; // bytes of standard output and standard error kept
const SHOWN = 200; // bytes of them shown in an answer

function shown(bytes, total) {
  const head = show(bytes.subarray(0, SHOWN));
  return total > SHOWN ? `"${head}"... (${total} bytes)` : `"${head}"`;
}

export function binaryAnswer(binary, input, { timeoutMs = 2000 } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (kind, answer) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ kind, answer });
    };
    let child;
    try {
      child = spawn(binary.file, binary.args ?? [], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    } catch (err) {
      resolve({ kind: 'spawn', answer: `spawn error ${err.code ?? err.message}` });
      return;
    }
    const out = [];
    const err = [];
    let outLen = 0;
    let errLen = 0;
    let timedOut = false;
    child.stdout.on('data', (d) => { if (outLen < KEEP) out.push(d); outLen += d.length; });
    child.stderr.on('data', (d) => { if (errLen < KEEP) err.push(d); errLen += d.length; });
    // The binary may stop reading once it knows its answer (a text past 65,536 bytes):
    // a broken pipe on standard input is not a fault of its own.
    child.stdin.on('error', () => {});
    child.on('error', (e) => {
      if (child.pid === undefined) done('spawn', `spawn error ${e.code ?? e.message}`);
    });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    child.on('close', (code, signal) => {
      const stdout = Buffer.concat(out);
      const stderr = Buffer.concat(err);
      if (timedOut) return done('timeout', `timeout after ${timeoutMs} ms`);
      const extra = outLen > 0 ? `, stdout ${shown(stdout, outLen)}` : '';
      if (signal) return done('signal', `signal ${signal}${extra}`);
      if (code !== 0) return done('exit', `exit ${code}${extra}`);
      const text = stdout.toString('latin1');
      const name = text.endsWith('\n') ? text.slice(0, -1) : null;
      if (outLen > KEEP || name === null || !CLASS_NAMES.includes(name)) {
        return done('junk', `junk ${outLen === 0 ? '(nothing)' : shown(stdout, outLen)}`);
      }
      if (errLen > 0) return done('stderr', `${name}, stderr ${shown(stderr, errLen)}`);
      return done('class', name);
    });
    child.stdin.end(input);
  });
}

// ---------------------------------------------------------------------------------------
// The comparison. `binary` null means the binary is absent: every binary answer is ABSENT.
// ---------------------------------------------------------------------------------------

export async function compare({ entries, js, binary, timeoutMs = 2000, jobs = 8 }) {
  const results = entries.map((entry) => ({ entry, js: jsAnswer(entry, js), bin: null, kind: null, match: false }));
  if (binary === null) {
    for (const r of results) {
      r.bin = ABSENT;
      r.kind = 'absent';
    }
    return results;
  }
  let next = 0;
  const worker = async () => {
    while (next < results.length) {
      const r = results[next++];
      const { kind, answer } = await binaryAnswer(binary, stdinBytes(r.entry), { timeoutMs });
      r.bin = answer;
      r.kind = kind;
      r.match = kind === 'class' && answer === r.js;
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(jobs, results.length)) }, worker));
  return results;
}

// The kind of a difference: the binary's answer kind, or `class` when both gave a class.
export function differenceKind(r) {
  if (r.kind !== 'class') return r.kind;
  return CLASS_NAMES.includes(r.js) ? 'class' : 'js gave no class';
}

// One line for an entry, tab-separated: what, n, source, mode, both answers, the text shown.
export function entryLine(word, r) {
  const { entry } = r;
  return [word, entry.n, entry.source, entry.mode, `js=${r.js}`, `binary=${r.bin}`,
    `text=${show(stdinBytes(entry).subarray(1))}`].join('\t');
}

// Counts by source: entries, cases (entries times their count), match, differ, absent;
// and the JS answers by source; and the differences by kind.
export function summarize(results, sources) {
  const bySource = new Map(sources.map((s) => [s, { entries: 0, cases: 0, match: 0, differ: 0, absent: 0 }]));
  const jsBySource = new Map(sources.map((s) => [s, new Map()]));
  const kinds = new Map();
  for (const r of results) {
    const row = bySource.get(r.entry.source);
    row.entries += 1;
    row.cases += r.entry.count;
    if (r.kind === 'absent') row.absent += 1;
    else if (r.match) row.match += 1;
    else {
      row.differ += 1;
      const k = differenceKind(r);
      kinds.set(k, (kinds.get(k) ?? 0) + 1);
    }
    const key = r.js.startsWith('threw') ? 'threw' : r.js.startsWith('returned') ? 'returned no class' : r.js;
    const m = jsBySource.get(r.entry.source);
    m.set(key, (m.get(key) ?? 0) + 1);
  }
  const total = { entries: 0, cases: 0, match: 0, differ: 0, absent: 0 };
  for (const row of bySource.values()) for (const k of Object.keys(total)) total[k] += row[k];
  return { bySource, total, jsBySource, kinds };
}

export function summaryLines(sum) {
  const lines = [];
  const pad = (s, n) => String(s).padEnd(n);
  const num = (s, n) => String(s).padStart(n);
  lines.push(`${pad('source', 16)}${num('entries', 9)}${num('cases', 9)}${num('match', 9)}${num('differ', 9)}${num('absent', 9)}`);
  const row = (name, r) => `${pad(name, 16)}${num(r.entries, 9)}${num(r.cases, 9)}${num(r.match, 9)}${num(r.differ, 9)}${num(r.absent, 9)}`;
  for (const [name, r] of sum.bySource) lines.push(row(name, r));
  lines.push(row('total', sum.total));
  lines.push('');
  lines.push('JS answers by source:');
  for (const [name, m] of sum.jsBySource) {
    const parts = [...m.entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([k, v]) => `${k} ${v}`);
    lines.push(`  ${name}: ${parts.join(', ') || 'none'}`);
  }
  if (sum.kinds.size > 0) {
    const parts = [...sum.kinds.entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([k, v]) => `${k} ${v}`);
    lines.push(`kinds of difference: ${parts.join(', ')}`);
  }
  return lines;
}
