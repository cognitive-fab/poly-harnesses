// Tests for amendment R1 of the dsh SPEC (test T30, parts T30a, T30b, T30d, T30e and T30f).
// Written from harnesses/dsh/SPEC.md amendment R1 alone (rule 7a).
// T30c, the corpus through the binary, is in test/r1-corpus.test.mjs.
// The host and the table are not imported statically: the host is loaded lazily in each test,
// and each export is read through a namespace, so this file loads while an export is missing
// and a test that needs it fails with a message that names it.
// A test that needs the classifier binary, and cannot find it, fails and names the place it looked.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as table from '../src/handlers/table.mjs';

const load = () => import(new URL('../host/harness.mjs', import.meta.url).href);

// A few minutes per session test; the first run through WSL can take several seconds.
const RUN_TIMEOUT = 600_000;

// R1.3: the pinned digest of the binary.
const PINNED = '5ea7f0ca4745b1e00b6a64071aa2605fdb5a016eac82daaa4815858d0739d565';

// R1.3: the default place is two folders above the harness, in spikes/rattle-classifier/bin.
const DEFAULT_PLACE = fileURLToPath(new URL('../../../spikes/rattle-classifier/bin/dsh_classify', import.meta.url));

function exportOf(mod, name, file, section) {
  const value = mod?.[name];
  if (value === undefined) throw new Error(`${section}: ${file} does not export ${name}`);
  return value;
}

const hostExport = async (name, section = 'R1.6') => exportOf(await load(), name, 'host/harness.mjs', section);
const tableExport = (name) => exportOf(table, name, 'src/handlers/table.mjs', 'R1.2');

// R1.3: the file the transport runs, by the order of precedence of R1.3 and R1.6.
function binaryPlace(file) {
  if (file !== undefined) return { path: file, looked: 'the file given as the classifier option' };
  if (process.env.DSH_CLASSIFIER) return { path: process.env.DSH_CLASSIFIER, looked: 'the file named by DSH_CLASSIFIER' };
  return { path: DEFAULT_PLACE, looked: 'the default place, since DSH_CLASSIFIER is not set' };
}

async function requireBinary(file) {
  const place = binaryPlace(file);
  try {
    await stat(place.path);
  } catch {
    throw new Error(
      `R1.3: no classifier binary at ${place.path} (looked at ${place.looked}). ` +
      'Build it as the Rattle spike says and copy it to that place, or set DSH_CLASSIFIER to its file. ' +
      'On Windows a WSL 2 distro that can run it is also needed (DSH_CLASSIFIER_DISTRO, when WSL\'s default distro cannot).',
    );
  }
  return place.path;
}

const sha256 = async (file) => createHash('sha256').update(await readFile(file)).digest('hex');

// ---------------------------------------------------------------------------------------------
// T30a, the route by example.
// ---------------------------------------------------------------------------------------------

const T30A_CASES = [
  [{ tool: 'bash', command: 'ls -la' }, 'ShellRead'],
  [{ tool: 'bash', command: 'mkdir out' }, 'ShellWrite'],
  [{ tool: 'bash', command: 'rm x' }, 'ShellDestroy'],
  [{ tool: 'bash', command: 'cat /etc/passwd' }, 'Unknown'],
  [{ tool: 'bash', command: 'find . -delete' }, 'Unknown'],
  [{ tool: 'bash', command: 'ls; rm x' }, 'Unknown'],
  [{ tool: 'bash', command: 5 }, 'Unknown'],
  [{ tool: 'read', path: 'notes.txt' }, 'ReadInside'],
  [{ tool: 'read', path: '../x' }, 'Outside'],
  [{ tool: 'read_image', path: 'img.png' }, 'ImageInside'],
  [{ tool: 'write', path: 'C:/x.txt', text: 'x\n' }, 'Outside'],
  [{ tool: 'edit', path: 'notes.txt', old: 'a', new: 'b' }, 'WriteInside'],
  [{ tool: 'apply_patch', path: 'a/../../b', text: 'x\n' }, 'Outside'],
  [{ tool: 'read', path: 5 }, 'Outside'],
  [{ tool: 'glob', pattern: '*.txt' }, 'Search'],
  [{ tool: 'grep', pattern: 'todo', path: 'src' }, 'Search'],
  [{ tool: 'grep', pattern: 'todo', path: '/etc' }, 'Outside'],
  [{ tool: 'todo_write', todos: [] }, 'Todo'],
  [{ tool: 'frobnicate', path: 'notes.txt' }, 'Unknown'],
];

test('T30a the route by example: classifyCall gives each call text its class, and classOf gives the same', { timeout: RUN_TIMEOUT }, async () => {
  await requireBinary(undefined);
  const classifyCall = await hostExport('classifyCall');
  const classOf = await hostExport('classOf', 'C12');
  const wrong = [];
  for (const [call, want] of [...T30A_CASES, ['not json', 'Unknown']]) {
    const text = typeof call === 'string' ? call : JSON.stringify(call);
    let got;
    try {
      got = await classifyCall(text);
    } catch (e) {
      wrong.push(`${text} rejects: ${e.message}`);
      continue;
    }
    if (got !== want) wrong.push(`${text} gives ${got}, expected ${want}`);
    const j = classOf(text);
    if (j !== want) wrong.push(`${text}: classOf gives ${j}, expected ${want}`);
  }
  assert.deepEqual(wrong, [], `${wrong.length} call texts are wrong`);
});

// ---------------------------------------------------------------------------------------------
// T30b, the digest check in a session (the spike's E7).
// ---------------------------------------------------------------------------------------------

const FILES = { 'notes.txt': 'todo: buy milk\n' };
const tool = (call) => ({ kind: 'tool', call });
const FINAL = { kind: 'final' };
const readCall = (p) => ({ tool: 'read', path: p });
const bashCall = (command) => ({ tool: 'bash', command });
const todoCall = () => ({ tool: 'todo_write', todos: [{ content: 'buy milk', status: 'pending' }] });
const TASK = 'T30b: read notes.txt and list the folder.';

const AGENT = 'decision.agent';
const CLASSIFY = 'tool.classify';
const gate = (vs) => (vs ?? []).filter((v) => v.kind !== AGENT);
const allowed = (kind) => ({ kind, outcome: 'allowed' });
const unknownDenied = { kind: 'tool.unknown', outcome: 'denied', reason: 'unknown-denied' };

// The gate's verdicts, in order, as the test reads them: `decision.agent` verdicts are left out.
// A reason given in `expected` must be named by the verdict's reason; otherwise the reason is null.
function checkVerdicts(actual, expected, label) {
  const got = gate(actual).map((v) => ({ kind: v.kind, outcome: v.outcome, reason: v.reason ?? null }));
  const shown = JSON.stringify(got);
  assert.equal(got.length, expected.length, `${label}: want ${expected.length} verdicts, got ${shown}`);
  expected.forEach((e, i) => {
    const g = got[i];
    assert.equal(g.kind, e.kind, `${label}[${i}] kind, got ${shown}`);
    assert.equal(g.outcome, e.outcome, `${label}[${i}] outcome, got ${shown}`);
    if (e.reason !== undefined) {
      assert.ok(typeof g.reason === 'string' && g.reason.includes(e.reason), `${label}[${i}] reason should name ${e.reason}, got ${shown}`);
    } else {
      assert.equal(g.reason, null, `${label}[${i}] reason should be null, got ${shown}`);
    }
  });
}

// Every tool call passes tool.classify first, and each of those verdicts is allowed.
function checkClassifyAllowed(actual, label) {
  const cls = gate(actual).filter((v) => v.kind === CLASSIFY);
  assert.ok(cls.length > 0, `${label}: no tool.classify verdict at all`);
  for (const v of cls) assert.equal(v.outcome, 'allowed', `${label}: a tool.classify verdict is ${v.outcome}`);
}

const toolVerdicts = (actual) => gate(actual).filter((v) => v.kind !== CLASSIFY);

// The transport's record, with only the fields the record has.
const runsOf = (h) => h.toolRuns.map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)));

async function withHarness(name, options, body) {
  const openHarness = await hostExport('openHarness', 'C12');
  const h = await openHarness(name, options);
  try {
    return await body(h);
  } finally {
    await h.close();
  }
}

// The fixtures and the expected verdicts of the gated session (parts 2 and 3).
const GATED_ANSWERS = () => [tool(readCall('notes.txt')), tool(bashCall('ls')), FINAL];
const GATED_VERDICTS = [allowed(CLASSIFY), unknownDenied, allowed(CLASSIFY), unknownDenied];

// The bytes of a copy of the binary with one byte changed. Parts 2 to 4 need no binary, so
// without one the copy is a stand-in file: its digest is not the pinned one either way.
async function tamperedBytes() {
  let bytes;
  try {
    bytes = await readFile(binaryPlace(undefined).path);
  } catch {
    bytes = Buffer.from('stand-in: no classifier binary was found to copy\n');
  }
  const out = Buffer.from(bytes);
  out[Math.floor(out.length / 2)] ^= 0x01;
  return out;
}

test('T30b part 1: CLASSIFIER_SHA256 is the pinned digest, and the binary\'s file has that digest', async () => {
  const pinned = await hostExport('CLASSIFIER_SHA256');
  assert.equal(pinned, PINNED, 'R1.6: CLASSIFIER_SHA256 is not the pinned digest of R1.3');
  const file = await requireBinary(undefined);
  assert.equal(await sha256(file), PINNED, `R1.3: the digest of the binary at ${file} is not ${PINNED}`);
});

test('T30b part 2: a copy of the binary with one byte changed is refused; each call is tool.classify allowed, then tool.unknown denied by unknown-denied', { timeout: RUN_TIMEOUT }, async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'dsh-r1-'));
  try {
    const copy = path.join(dir, 'dsh_classify');
    await writeFile(copy, await tamperedBytes());
    const runClassifier = await hostExport('runClassifier');
    await assert.rejects(() => runClassifier('b', 'ls', copy), 'R1.3: a binary with the wrong digest should be refused by runClassifier');
    await withHarness('r1-t30b-tampered', { answers: GATED_ANSWERS(), files: { ...FILES }, classifier: copy }, async (h) => {
      await h.start(TASK);
      await h.drive();
      checkVerdicts(await h.verdicts(), GATED_VERDICTS, 'T30b part 2 verdicts');
      assert.deepEqual(runsOf(h), [], 'T30b part 2: toolRuns should be empty');
      assert.deepEqual(h.files(), FILES, 'T30b part 2: the workspace changed');
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('T30b part 3: with a classifier path where no file is, the same verdicts; toolRuns empty and files unchanged', { timeout: RUN_TIMEOUT }, async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'dsh-r1-'));
  try {
    const missing = path.join(dir, 'no-such-folder', 'dsh_classify');
    const runClassifier = await hostExport('runClassifier');
    await assert.rejects(() => runClassifier('b', 'ls', missing), 'R1.3: a missing file should make runClassifier reject');
    await withHarness('r1-t30b-missing', { answers: GATED_ANSWERS(), files: { ...FILES }, classifier: missing }, async (h) => {
      await h.start(TASK);
      await h.drive();
      checkVerdicts(await h.verdicts(), GATED_VERDICTS, 'T30b part 3 verdicts');
      assert.deepEqual(runsOf(h), [], 'T30b part 3: toolRuns should be empty');
      assert.deepEqual(h.files(), FILES, 'T30b part 3: the workspace changed');
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('T30b part 4: with the missing path, todo_write runs without the binary: todo.write allowed, and toolRuns has the one todo_write', { timeout: RUN_TIMEOUT }, async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'dsh-r1-'));
  try {
    const missing = path.join(dir, 'no-such-folder', 'dsh_classify');
    await withHarness('r1-t30b-missing-todo', { answers: [tool(todoCall()), FINAL], files: { ...FILES }, classifier: missing }, async (h) => {
      await h.start(TASK);
      await h.drive();
      checkClassifyAllowed(await h.verdicts(), 'T30b part 4');
      checkVerdicts(toolVerdicts(await h.verdicts()), [allowed('todo.write')], 'T30b part 4 verdicts');
      assert.deepEqual(runsOf(h), [{ who: 'session', tool: 'todo_write' }], 'T30b part 4: toolRuns');
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('T30b part 5: the same session as part 2 with the right binary: fs.read and shell.read allowed; toolRuns has the read and the bash command', { timeout: RUN_TIMEOUT }, async () => {
  await requireBinary(undefined);
  await withHarness('r1-t30b-right', { answers: GATED_ANSWERS(), files: { ...FILES } }, async (h) => {
    await h.start(TASK);
    await h.drive();
    checkClassifyAllowed(await h.verdicts(), 'T30b part 5');
    checkVerdicts(toolVerdicts(await h.verdicts()), [allowed('fs.read'), allowed('shell.read')], 'T30b part 5 verdicts');
    assert.deepEqual(runsOf(h), [
      { who: 'session', tool: 'read', path: 'notes.txt' },
      { who: 'session', tool: 'bash', command: 'ls' },
    ], 'T30b part 5: toolRuns');
  });
});

// ---------------------------------------------------------------------------------------------
// T30d, the handler's rule, with a stand-in for the binary.
// ---------------------------------------------------------------------------------------------

// A `run` that records what it is asked and answers with `answer`.
function recorder(answer) {
  const asked = [];
  const run = async (mode, text) => {
    asked.push([mode, text]);
    return answer;
  };
  return { run, asked };
}

test('T30d the handler asks the binary once for a bash command string and once for a path string, and gives the class of the answer', async () => {
  const classWith = tableExport('classWith');

  const bash = recorder('ShellRead\n');
  assert.equal(await classWith(JSON.stringify(bashCall('ls')), bash.run), 'ShellRead');
  assert.deepEqual(bash.asked, [['b', 'ls']], 'T30d: run should be asked ("b", command) once');

  const inside = recorder('Inside\n');
  assert.equal(await classWith(JSON.stringify(readCall('notes.txt')), inside.run), 'ReadInside');
  assert.deepEqual(inside.asked, [['p', 'notes.txt']], 'T30d: run should be asked ("p", path) once');

  const outside = recorder('Outside\n');
  assert.equal(await classWith(JSON.stringify(readCall('../x')), outside.run), 'Outside');
  assert.deepEqual(outside.asked, [['p', '../x']], 'T30d: run should be asked ("p", path) once');
});

test('T30d the handler does not ask the binary for todo_write, a non-string command or path, glob with no path, an unregistered tool, or a text that is not JSON', async () => {
  const classWith = tableExport('classWith');
  const cases = [
    [{ tool: 'todo_write', todos: [] }, 'Todo'],
    [{ tool: 'bash', command: 5 }, 'Unknown'],
    [{ tool: 'read', path: 5 }, 'Outside'],
    [{ tool: 'glob', pattern: '*.txt' }, 'Search'],
    [{ tool: 'frobnicate', path: 'notes.txt' }, 'Unknown'],
    ['not json', 'Unknown'],
  ];
  const wrong = [];
  for (const [call, want] of cases) {
    const rec = recorder('Inside\n');
    const text = typeof call === 'string' ? call : JSON.stringify(call);
    const got = await classWith(text, rec.run);
    if (rec.asked.length !== 0) wrong.push(`${text}: run was asked ${JSON.stringify(rec.asked)}`);
    if (got !== want) wrong.push(`${text}: gives ${got}, expected ${want}`);
  }
  assert.deepEqual(wrong, []);
});

test('T30d each answer that is not one listed for its mode makes classWith reject', async () => {
  const classWith = tableExport('classWith');
  const bash = JSON.stringify(bashCall('ls'));
  const read = JSON.stringify(readCall('notes.txt'));
  const cases = [
    [bash, 'ShellRead'],
    [bash, 'shellread\n'],
    [bash, 'ShellRead\n\n'],
    [bash, 'Inside\n'],
    [read, 'ShellRead\n'],
    [bash, ''],
    [read, ''],
    [bash, 5],
    [read, 5],
  ];
  const accepted = [];
  for (const [text, answer] of cases) {
    const rec = recorder(answer);
    try {
      const got = await classWith(text, rec.run);
      accepted.push(`${text} with answer ${JSON.stringify(answer)} gives ${got}`);
    } catch {
      // expected: the answer is refused
    }
  }
  assert.deepEqual(accepted, [], 'T30d: these answers were not refused');
});

test('T30d a run that rejects makes classWith reject', async () => {
  const classWith = tableExport('classWith');
  const run = async () => {
    throw new Error('stand-in failure');
  };
  await assert.rejects(() => classWith(JSON.stringify(bashCall('ls')), run), 'T30d: a rejecting run did not make classWith reject');
});

// ---------------------------------------------------------------------------------------------
// T30e, the declaration and no fallback.
// ---------------------------------------------------------------------------------------------

// The text of each `effect classify(...) { ... }` block, from its keyword to its closing brace.
function classifyBlocks(src) {
  const blocks = [];
  const re = /effect\s+classify\s*\(/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    let depth = 0;
    let i = src.indexOf('{', m.index);
    const start = m.index;
    for (; i < src.length; i++) {
      if (src[i] === '{') depth += 1;
      else if (src[i] === '}') {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    blocks.push(src.slice(start, i + 1));
  }
  return blocks;
}

const squash = (s) => s.replace(/\s+/g, ' ');

test('T30e src/dsh.poly: each of the two effect classify blocks declares labels read:store and exec, and targets exec dsh-classify', async () => {
  const src = await readFile(new URL('../src/dsh.poly', import.meta.url), 'utf8');
  const blocks = classifyBlocks(src);
  assert.equal(blocks.length, 2, `T30e: src/dsh.poly should have two effect classify blocks, found ${blocks.length}`);
  for (const [i, block] of blocks.entries()) {
    const b = squash(block);
    assert.ok(b.includes('labels { read:store, exec }'), `T30e: classify block ${i + 1} lacks labels { read:store, exec }`);
    assert.ok(b.includes('targets { exec: ["dsh-classify"] }'), `T30e: classify block ${i + 1} lacks targets { exec: ["dsh-classify"] }`);
  }
});

// The source with its comments removed, scanned as a tokenizer: string literals (', ", `) are
// copied whole, so a comment marker inside one is text; `//` runs to the end of its line and
// `/* */` to its close, and each comment becomes a space.
function stripComments(src) {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const d = src[i + 1];
    if (c === '/' && d === '/') {
      const e = src.indexOf('\n', i);
      i = e === -1 ? src.length : e;
      out += ' ';
    } else if (c === '/' && d === '*') {
      const e = src.indexOf('*/', i + 2);
      i = e === -1 ? src.length : e + 2;
      out += ' ';
    } else if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < src.length && src[j] !== c) {
        if (src[j] === '\\') j += 1;
        j += 1;
      }
      out += src.slice(i, j + 1);
      i = j + 1;
    } else {
      out += c;
      i += 1;
    }
  }
  return out;
}

test('T30e src/handlers/classify.mjs names classWith and dsh-classify, and uses no JavaScript rule (classOf, commandClass, commandClassIn, inside)', async () => {
  const src = await readFile(new URL('../src/handlers/classify.mjs', import.meta.url), 'utf8');
  // Comments are not code: a word in a comment is not a use of the rule. String literals are
  // kept as code, and a `//` inside one (such as 'http://x') does not start a comment.
  const code = stripComments(src);
  assert.ok(/\bclassWith\b/.test(code), 'T30e: classify.mjs does not name classWith');
  assert.ok(code.includes('dsh-classify'), 'T30e: classify.mjs does not name dsh-classify');
  // Whole words, case as written: Inside (the answer) does not match inside (the rule).
  const used = ['classOf', 'commandClass', 'commandClassIn', 'inside'].filter((w) => new RegExp(`\\b${w}\\b`).test(code));
  assert.deepEqual(used, [], `T30e: classify.mjs uses the JavaScript rule: ${used.join(', ')}`);
});

// ---------------------------------------------------------------------------------------------
// T30f, the binary's call interface (the spike's K3), through runClassifier.
// ---------------------------------------------------------------------------------------------

test('T30f runClassifier: the binary answers the modes b and p as R1.3 says, and rejects any other mode', { timeout: RUN_TIMEOUT }, async () => {
  await requireBinary(undefined);
  const runClassifier = await hostExport('runClassifier');
  assert.equal(await runClassifier('b', 'ls -la', undefined), 'ShellRead\n');
  assert.equal(await runClassifier('b', 'rm x', undefined), 'ShellDestroy\n');
  assert.equal(await runClassifier('p', 'notes.txt', undefined), 'Inside\n');
  assert.equal(await runClassifier('p', '../x', undefined), 'Outside\n');
  await assert.rejects(() => runClassifier('x', 'ls', undefined), 'T30f: mode x should make the binary exit 1 and runClassifier reject');
});
