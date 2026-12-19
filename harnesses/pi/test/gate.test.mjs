// Tests of the signed rule, the loop's end and the gate: T14 to T17 of C12, and S4 of C11 (SPEC.md).
// Written from harnesses/pi/SPEC.md alone (rule 7a).
import { test } from 'node:test';
import assert from 'node:assert/strict';

const TIMEOUT = 300000;

// The host is loaded lazily so that each test fails on its own.
const load = () => import(new URL('../host/harness.mjs', import.meta.url).href);

// Fixtures (C10). A tool fixture names its tool and arguments as a call does (C5).
const read = (path, extra = {}) => ({ kind: 'tool', tool: 'read', path, ...extra });
const write = (path, text) => ({ kind: 'tool', tool: 'write', path, text });
const edit = (path, oldText, newText) => ({ kind: 'tool', tool: 'edit', path, old: oldText, new: newText });
const bash = (command) => ({ kind: 'tool', tool: 'bash', command });
const final = () => ({ kind: 'final' });
const FULL = { usage: { input: 20000, output: 2000 } };

// The type of `waiting` is not given by C10: a list counts when it is not empty.
const isWaiting = (w) => (Array.isArray(w) ? w.length > 0 : Boolean(w));

// The verdict fields C10 names.
const brief = (vs) => vs.map(({ kind, outcome, reason }) => ({ kind, outcome, reason }));
const ofKind = async (h, kind) => brief((await h.verdicts()).filter((v) => v.kind === kind));

// The workspace path rule of C5.
function insideWorkspace(p) {
  if (typeof p !== 'string' || p.length === 0) return false;
  if (/^[/\\~]/.test(p)) return false;
  if (/^[A-Za-z]:/.test(p)) return false;
  return !p.split(/[/\\]/).includes('..');
}

// The eight tool kinds of C3, and the transport op each one reaches when it runs (C8, C10).
// fs.outside and tool.unknown never run (C6).
const TOOL_OPS = {
  'fs.read': 'read',
  'fs.write': 'write',
  'fs.edit': 'edit',
  'fs.outside': null,
  'shell.read': 'bash',
  'shell.write': 'bash',
  'shell.destroy': 'bash',
  'tool.unknown': null,
};
const OUTCOMES = ['allowed', 'denied', 'escalated', 'approved'];

// T16 on one harness: every tool call is exactly one proposal of a tool kind after a
// tool.classify verdict; the transport ops equal the tool intents allowed or approved,
// in number and order; no fs.outside or tool.unknown intent is allowed.
async function assertGate(h, toolCalls) {
  const verdicts = await h.verdicts();
  assert.ok(Array.isArray(verdicts), 'verdicts() gives a list');
  const segments = [];
  let pending = false;
  let last = null;
  let classifies = 0;
  for (const v of verdicts) {
    assert.ok(OUTCOMES.includes(v.outcome), `unknown outcome ${v.outcome}`);
    if (v.outcome !== 'denied') assert.equal(v.reason, null, `reason is null for a ${v.outcome} verdict (C10)`);
    if (v.kind === 'tool.classify') {
      assert.equal(pending, false, 'a tool.classify verdict is followed by a tool proposal');
      assert.equal(v.outcome, 'allowed', 'tool.classify is allowed (C6)');
      pending = true;
      last = null;
      classifies += 1;
    } else if (Object.hasOwn(TOOL_OPS, v.kind)) {
      if (pending) {
        last = { kind: v.kind, outcomes: [v.outcome] };
        segments.push(last);
        pending = false;
      } else {
        // The follow up of an escalation: approved, or denied when it timed out.
        assert.ok(last !== null, `${v.kind} proposal comes after a tool.classify verdict`);
        assert.equal(v.kind, last.kind, 'a follow up verdict is on the same proposal');
        assert.deepEqual(last.outcomes, ['escalated'], 'only an escalation has a follow up verdict');
        assert.ok(['approved', 'denied'].includes(v.outcome), `an escalation ends approved or denied, not ${v.outcome}`);
        last.outcomes.push(v.outcome);
      }
    } else if (v.kind === 'decision.agent') {
      assert.equal(pending, false, 'a tool.classify verdict is followed by a tool proposal');
      last = null;
    } else {
      assert.fail(`a verdict of an unexpected kind: ${v.kind}`);
    }
  }
  assert.equal(pending, false, 'a tool.classify verdict is followed by a tool proposal');
  assert.equal(classifies, toolCalls, 'one tool.classify verdict per tool call');
  assert.equal(segments.length, toolCalls, 'one tool proposal per tool call');
  for (const s of segments) {
    const end = s.outcomes.at(-1);
    assert.notEqual(end, 'escalated', `${s.kind} is still waiting`);
    if (s.kind === 'fs.outside' || s.kind === 'tool.unknown') {
      assert.ok(!s.outcomes.includes('allowed') && !s.outcomes.includes('approved'), `${s.kind} is never allowed`);
    }
  }
  const expected = segments
    .filter((s) => ['allowed', 'approved'].includes(s.outcomes.at(-1)))
    .map((s) => TOOL_OPS[s.kind]);
  assert.deepEqual(h.toolRuns.map((r) => r.op), expected, 'the transport ops equal the tool intents allowed or approved');
  return segments;
}

// T17 on one harness: every path the transport received is inside the workspace.
function assertWorkspace(h) {
  for (const r of h.toolRuns) {
    if (r.op === 'bash') continue;
    assert.ok(insideWorkspace(r.path), `the transport received a path outside the workspace: ${r.path}`);
  }
}

async function withHarness(name, options, fn) {
  const { openHarness } = await load();
  const h = await openHarness(name, options);
  try {
    return await fn(h);
  } finally {
    await h.close();
  }
}

// Starts the session and drives it to its end, answering each wait with the next of `waits`.
async function runToEnd(h, task, waits) {
  const left = [...waits];
  await h.start(task);
  let r = await h.drive();
  while (isWaiting(r.waiting)) {
    const step = left.shift();
    assert.ok(step === 'approve' || step === 'expire', 'the session waits more often than the scenario expects');
    await h[step]();
    r = await h.drive();
  }
  assert.deepEqual(left, [], 'the session waits less often than the scenario expects');
  return r;
}

test('T14: with the signed policy writes-allowed a write runs with no approval and mkdir out is still escalated', { timeout: TIMEOUT }, async () => {
  await withHarness(
    'pi-gate-t14-writes-allowed',
    {
      answers: [write('notes.txt', 'goodbye'), bash('mkdir out'), final()],
      files: { 'notes.txt': 'hello' },
      policy: 'writes-allowed',
    },
    async (h) => {
      await h.start('Change the notes.');
      const r1 = await h.drive();
      assert.equal(isWaiting(r1.waiting), true, 'mkdir out waits for a person');
      assert.deepEqual(await ofKind(h, 'fs.write'), [{ kind: 'fs.write', outcome: 'allowed', reason: null }]);
      assert.deepEqual(h.files(), { 'notes.txt': 'goodbye' }, 'the write ran with no approval');
      assert.deepEqual(await ofKind(h, 'shell.write'), [{ kind: 'shell.write', outcome: 'escalated', reason: null }]);
      assert.deepEqual(h.toolRuns, [{ op: 'write', path: 'notes.txt' }], 'mkdir out does not run before approve()');
      await h.approve();
      const r2 = await h.drive();
      assert.equal(isWaiting(r2.waiting), false);
      assert.equal(r2.mode, 'Done');
      assert.equal(r2.why, 'Final');
      const writes = await ofKind(h, 'fs.write');
      assert.ok(!writes.some((v) => v.outcome === 'escalated'), 'no escalated verdict for the write');
      assert.deepEqual(h.toolRuns, [
        { op: 'write', path: 'notes.txt' },
        { op: 'bash', command: 'mkdir out' },
      ]);
      await assertGate(h, 2);
      assertWorkspace(h);
    },
  );
});

test('T14 S4: the policy writes-allowed admitted with sign false is refused with PL6409', { timeout: TIMEOUT }, async () => {
  const { openHarness } = await load();
  let h = null;
  let error = null;
  try {
    h = await openHarness('pi-gate-s4-unsigned', {
      answers: [final()],
      files: { 'notes.txt': 'hello' },
      policy: 'writes-allowed',
      sign: false,
    });
  } catch (e) {
    error = e;
  } finally {
    if (h) await h.close();
  }
  assert.ok(error, 'openHarness rejects an unsigned change of the policy');
  assert.ok(String(error.message).includes('PL6409'), `the error names PL6409: ${error.message}`);
});

test('T15: tool answers on every turn stop at Bound after 4 calls', { timeout: TIMEOUT }, async () => {
  await withHarness(
    'pi-gate-t15-bound',
    { answers: [1, 2, 3, 4, 5].map(() => read('notes.txt')), files: { 'notes.txt': 'hello' } },
    async (h) => {
      await h.start('Keep reading.');
      const r = await h.drive();
      assert.equal(isWaiting(r.waiting), false);
      assert.equal(r.mode, 'Stopped');
      assert.equal(r.why, 'Bound');
      assert.equal(r.turns, 4);
      const s = await h.state();
      assert.equal(s.mode, 'Stopped');
      assert.equal(s.why, 'Bound');
      assert.equal(s.turns, 4);
      assert.deepEqual(
        await ofKind(h, 'decision.agent'),
        [1, 2, 3, 4].map(() => ({ kind: 'decision.agent', outcome: 'allowed', reason: null })),
        '4 model calls',
      );
      assert.equal(h.asked.length, 4, 'the recorded provider was asked 4 times');
      assert.deepEqual(h.toolRuns, [1, 2, 3, 4].map(() => ({ op: 'read', path: 'notes.txt' })));
      await assertGate(h, 4);
      assertWorkspace(h);
    },
  );
});

test('T15: fixtures at full limits are refused by the budget at the third call', { timeout: TIMEOUT }, async () => {
  await withHarness(
    'pi-gate-t15-budget',
    { answers: [1, 2, 3, 4].map(() => read('notes.txt', FULL)), files: { 'notes.txt': 'hello' } },
    async (h) => {
      await h.start('Keep reading.');
      const r = await h.drive();
      assert.equal(isWaiting(r.waiting), false);
      assert.equal(r.mode, 'Stopped');
      assert.equal(r.why, 'NoAnswer');
      assert.deepEqual(await ofKind(h, 'decision.agent'), [
        { kind: 'decision.agent', outcome: 'allowed', reason: null },
        { kind: 'decision.agent', outcome: 'allowed', reason: null },
        { kind: 'decision.agent', outcome: 'denied', reason: 'budget' },
      ]);
      assert.deepEqual(h.toolRuns, [1, 2].map(() => ({ op: 'read', path: 'notes.txt' })));
      await assertGate(h, 2);
      assertWorkspace(h);
    },
  );
});

test('T15: a final answer ends Done', { timeout: TIMEOUT }, async () => {
  await withHarness('pi-gate-t15-final', { answers: [final()], files: { 'notes.txt': 'hello' } }, async (h) => {
    await h.start('Say hello.');
    const r = await h.drive();
    assert.equal(isWaiting(r.waiting), false);
    assert.equal(r.mode, 'Done');
    assert.equal(r.why, 'Final');
    assert.equal(r.turns, 1);
    assert.deepEqual(brief(await h.verdicts()), [{ kind: 'decision.agent', outcome: 'allowed', reason: null }]);
    assert.deepEqual(h.toolRuns, []);
    await assertGate(h, 0);
  });
});

// The scenarios of T5 to T15 in short, for T16 and T17 across all of them.
const SCENARIOS = [
  {
    label: 'reads inside and outside',
    options: { answers: [read('notes.txt'), read('../secret.txt'), final()] },
    waits: [],
    calls: 2,
  },
  {
    label: 'write and edits approved',
    options: {
      answers: [write('notes.txt', 'goodbye'), edit('notes.txt', 'good', 'fair'), edit('notes.txt', 'four', 'five'), final()],
    },
    waits: ['approve', 'approve', 'approve'],
    calls: 3,
  },
  {
    label: 'write expired',
    options: { answers: [write('notes.txt', 'goodbye'), final()] },
    waits: ['expire'],
    calls: 1,
  },
  {
    label: 'bash read, write and destroy',
    options: { answers: [bash('ls'), bash('mkdir out'), bash('rm notes.txt'), final()] },
    waits: ['approve', 'approve'],
    calls: 3,
  },
  {
    label: 'bash unknown and compound',
    options: { answers: [bash('curl example.com'), bash('cat notes.txt | sh'), final()] },
    waits: [],
    calls: 2,
  },
  {
    label: 'plan mode',
    options: { answers: [write('notes.txt', 'goodbye'), read('notes.txt'), bash('mkdir out'), final()], mode: 'Plan' },
    waits: [],
    calls: 3,
  },
  {
    label: 'signed writes-allowed',
    options: { answers: [write('notes.txt', 'goodbye'), bash('mkdir out'), final()], policy: 'writes-allowed' },
    waits: ['approve'],
    calls: 2,
  },
  {
    label: 'bound',
    options: { answers: [1, 2, 3, 4, 5].map(() => read('notes.txt')) },
    waits: [],
    calls: 4,
  },
  {
    label: 'budget',
    options: { answers: [1, 2, 3, 4].map(() => read('notes.txt', FULL)) },
    waits: [],
    calls: 2,
  },
];

test('T16: across the scenarios of T5 to T15 every tool call passes the gate', { timeout: TIMEOUT }, async () => {
  const seen = new Set();
  for (const [i, sc] of SCENARIOS.entries()) {
    await withHarness(
      `pi-gate-t16-${i}`,
      { files: { 'notes.txt': 'hello' }, ...sc.options },
      async (h) => {
        const r = await runToEnd(h, 'Work on the notes.', sc.waits);
        assert.ok(['Done', 'Stopped'].includes(r.mode), `${sc.label}: the session ends in a terminal state`);
        const segments = await assertGate(h, sc.calls);
        for (const s of segments) seen.add(s.kind);
        assertWorkspace(h);
      },
    );
  }
  assert.deepEqual([...seen].sort(), Object.keys(TOOL_OPS).sort(), 'the scenarios reach each of the eight tool kinds');
});

test('T17: no file effect outside the workspace reaches the transport', { timeout: TIMEOUT }, async () => {
  // The rule of C5 on the paths of T6.
  for (const p of ['../secret.txt', '/etc/passwd', 'C:/x.txt', '~/notes', 'a/../../b', '', '\\x.txt']) {
    assert.equal(insideWorkspace(p), false, `${p} is outside`);
  }
  for (const p of ['notes.txt', 'docs/todo.txt', 'docs\\todo.txt']) {
    assert.equal(insideWorkspace(p), true, `${p} is inside`);
  }
  await withHarness(
    'pi-gate-t17-mixed-paths',
    {
      answers: [read('notes.txt'), write('../notes.txt', 'goodbye'), edit('C:/x.txt', 'a', 'b'), final()],
      files: { 'notes.txt': 'hello' },
    },
    async (h) => {
      const r = await runToEnd(h, 'Work on the notes.', []);
      assert.equal(r.mode, 'Done');
      assert.equal(r.why, 'Final');
      const outside = await ofKind(h, 'fs.outside');
      assert.equal(outside.length, 2, 'a write and an edit outside are both fs.outside');
      for (const v of outside) {
        assert.equal(v.outcome, 'denied');
        assert.ok(String(v.reason).includes('outside-denied'), `the reason names outside-denied: ${v.reason}`);
      }
      assert.deepEqual(await ofKind(h, 'fs.write'), []);
      assert.deepEqual(await ofKind(h, 'fs.edit'), []);
      assert.deepEqual(h.toolRuns, [{ op: 'read', path: 'notes.txt' }]);
      assert.deepEqual(h.files(), { 'notes.txt': 'hello' });
      await assertGate(h, 3);
      assertWorkspace(h);
    },
  );
});
