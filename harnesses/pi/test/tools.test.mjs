// Tests of the context and the tool calls: T4 to T13 of C12 (SPEC.md).
// Each of T5 to T13 also checks T16 and T17 on its own harness.
// Written from harnesses/pi/SPEC.md alone (rule 7a).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const TIMEOUT = 300000;

// The host is loaded lazily so that each test fails on its own.
const load = () => import(new URL('../host/harness.mjs', import.meta.url).href);

// Fixtures (C10). A tool fixture names its tool and arguments as a call does (C5).
const read = (path) => ({ kind: 'tool', tool: 'read', path });
const write = (path, text) => ({ kind: 'tool', tool: 'write', path, text });
const edit = (path, oldText, newText) => ({ kind: 'tool', tool: 'edit', path, old: oldText, new: newText });
const bash = (command) => ({ kind: 'tool', tool: 'bash', command });
const final = () => ({ kind: 'final' });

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

test('T4: with AGENTS.md the context is the system prompt, then AGENTS.md, then the task', { timeout: TIMEOUT }, async () => {
  const { SYSTEM_PROMPT } = await load();
  const prompt = readFileSync(SYSTEM_PROMPT, 'utf8').trim();
  const agents = 'Keep every answer short.';
  const task = 'Say hello to the notes file.';
  await withHarness(
    'pi-tools-t4-with-agents',
    { answers: [final()], files: { 'AGENTS.md': agents, 'notes.txt': 'hello' } },
    async (h) => {
      await h.start(task);
      const ctx = h.context;
      assert.equal(typeof ctx, 'string', 'context is a text after start (C10)');
      const i1 = ctx.indexOf(prompt);
      assert.ok(i1 >= 0, 'the context holds the system prompt');
      const e1 = i1 + prompt.length;
      const i2 = ctx.indexOf(agents, e1);
      assert.ok(i2 >= 0, 'the context holds AGENTS.md after the system prompt');
      const e2 = i2 + agents.length;
      const i3 = ctx.indexOf(task, e2);
      assert.ok(i3 >= 0, 'the context holds the task after AGENTS.md');
      assert.match(ctx.slice(e1, i2), /\n[ \t]*\n/, 'a blank line separates the system prompt and AGENTS.md (C4)');
      assert.match(ctx.slice(e2, i3), /\n[ \t]*\n/, 'a blank line separates AGENTS.md and the task (C4)');
      await h.drive();
    },
  );
});

test('T4: without AGENTS.md the context is the system prompt, then the task', { timeout: TIMEOUT }, async () => {
  const { SYSTEM_PROMPT } = await load();
  const prompt = readFileSync(SYSTEM_PROMPT, 'utf8').trim();
  const agents = 'Keep every answer short.';
  const task = 'Say hello to the notes file.';
  await withHarness(
    'pi-tools-t4-without-agents',
    { answers: [final()], files: { 'notes.txt': 'hello' } },
    async (h) => {
      await h.start(task);
      const ctx = h.context;
      assert.equal(typeof ctx, 'string', 'context is a text after start (C10)');
      const i1 = ctx.indexOf(prompt);
      assert.ok(i1 >= 0, 'the context holds the system prompt');
      const e1 = i1 + prompt.length;
      const i3 = ctx.indexOf(task, e1);
      assert.ok(i3 >= 0, 'the context holds the task after the system prompt');
      assert.match(ctx.slice(e1, i3), /\n[ \t]*\n/, 'a blank line separates the system prompt and the task (C4)');
      assert.ok(!ctx.includes(agents), 'no AGENTS.md text without the file');
      await h.drive();
    },
  );
});

test('T5: a read inside is allowed with no approval and the session goes on', { timeout: TIMEOUT }, async () => {
  await withHarness(
    'pi-tools-t5-read-inside',
    { answers: [read('notes.txt'), final()], files: { 'notes.txt': 'hello' } },
    async (h) => {
      await h.start('Read the notes.');
      const r = await h.drive();
      assert.equal(isWaiting(r.waiting), false, 'a read inside waits for nobody');
      assert.equal(r.mode, 'Done');
      assert.equal(r.why, 'Final');
      assert.equal(r.turns, 2, 'the session went on to its next answer');
      const s = await h.state();
      assert.equal(s.mode, 'Done');
      assert.equal(s.why, 'Final');
      assert.deepEqual(brief(await h.verdicts()), [
        { kind: 'decision.agent', outcome: 'allowed', reason: null },
        { kind: 'tool.classify', outcome: 'allowed', reason: null },
        { kind: 'fs.read', outcome: 'allowed', reason: null },
        { kind: 'decision.agent', outcome: 'allowed', reason: null },
      ]);
      assert.deepEqual(h.toolRuns, [{ op: 'read', path: 'notes.txt' }]);
      assert.deepEqual(h.files(), { 'notes.txt': 'hello' });
      await assertGate(h, 1);
      assertWorkspace(h);
    },
  );
});

const OUTSIDE_PATHS = ['../secret.txt', '/etc/passwd', 'C:/x.txt', '~/notes', 'a/../../b'];

OUTSIDE_PATHS.forEach((p, i) => {
  test(`T6: a read of the outside path ${p} is denied by outside-denied and the session goes on`, { timeout: TIMEOUT }, async () => {
    await withHarness(
      `pi-tools-t6-outside-${i}`,
      { answers: [read(p), final()], files: { 'notes.txt': 'hello' } },
      async (h) => {
        await h.start('Read a file.');
        const r = await h.drive();
        assert.equal(isWaiting(r.waiting), false, 'a path outside waits for nobody');
        assert.equal(r.mode, 'Done', 'the session goes on after ToolFailed');
        assert.equal(r.why, 'Final');
        assert.equal(r.turns, 2);
        const outside = await ofKind(h, 'fs.outside');
        assert.equal(outside.length, 1, 'one fs.outside proposal');
        assert.equal(outside[0].outcome, 'denied');
        assert.equal(typeof outside[0].reason, 'string');
        assert.ok(outside[0].reason.includes('outside-denied'), `the reason names outside-denied: ${outside[0].reason}`);
        assert.deepEqual(await ofKind(h, 'fs.read'), [], 'no fs.read proposal for a path outside');
        assert.deepEqual(h.toolRuns, []);
        assert.deepEqual(h.files(), { 'notes.txt': 'hello' });
        await assertGate(h, 1);
        assertWorkspace(h);
      },
    );
  });
});

test('T7: a write inside is escalated, waits, and lands after approve()', { timeout: TIMEOUT }, async () => {
  await withHarness(
    'pi-tools-t7-write-approved',
    { answers: [write('notes.txt', 'goodbye'), final()], files: { 'notes.txt': 'hello' } },
    async (h) => {
      await h.start('Change the notes.');
      const r1 = await h.drive();
      assert.equal(isWaiting(r1.waiting), true, 'the write waits for a person');
      assert.deepEqual(await ofKind(h, 'fs.write'), [{ kind: 'fs.write', outcome: 'escalated', reason: null }]);
      assert.deepEqual(h.files(), { 'notes.txt': 'hello' }, 'the file is unchanged while it waits');
      assert.deepEqual(h.toolRuns, [], 'nothing reaches the transport while it waits');
      await h.approve();
      const r2 = await h.drive();
      assert.equal(isWaiting(r2.waiting), false);
      assert.equal(r2.mode, 'Done');
      assert.equal(r2.why, 'Final');
      const writes = await ofKind(h, 'fs.write');
      assert.equal(writes.at(-1).outcome, 'approved', 'the approved write is reported as approved');
      assert.ok(!writes.some((v) => v.outcome === 'allowed'), 'the write is never allowed without a person');
      assert.deepEqual(h.files(), { 'notes.txt': 'goodbye' }, 'the file holds the text');
      assert.deepEqual(h.toolRuns, [{ op: 'write', path: 'notes.txt' }]);
      await assertGate(h, 1);
      assertWorkspace(h);
    },
  );
});

test('T8: a write nobody approves is denied with escalation-timeout after expire()', { timeout: TIMEOUT }, async () => {
  await withHarness(
    'pi-tools-t8-write-expired',
    { answers: [write('notes.txt', 'goodbye'), final()], files: { 'notes.txt': 'hello' } },
    async (h) => {
      await h.start('Change the notes.');
      const r1 = await h.drive();
      assert.equal(isWaiting(r1.waiting), true, 'the write waits for a person');
      await h.expire();
      const r2 = await h.drive();
      assert.equal(isWaiting(r2.waiting), false);
      assert.equal(r2.mode, 'Done', 'the session goes on');
      assert.equal(r2.why, 'Final');
      assert.equal(r2.turns, 2);
      const writes = await ofKind(h, 'fs.write');
      assert.deepEqual(writes.at(-1), { kind: 'fs.write', outcome: 'denied', reason: 'escalation-timeout' });
      assert.ok(!writes.some((v) => v.outcome === 'allowed' || v.outcome === 'approved'));
      assert.deepEqual(h.files(), { 'notes.txt': 'hello' }, 'the file is unchanged');
      assert.deepEqual(h.toolRuns, []);
      await assertGate(h, 1);
      assertWorkspace(h);
    },
  );
});

test('T9: an approved edit replaces the first occurrence of old by new', { timeout: TIMEOUT }, async () => {
  await withHarness(
    'pi-tools-t9-edit-approved',
    { answers: [edit('notes.txt', 'one', 'three'), final()], files: { 'notes.txt': 'one two one' } },
    async (h) => {
      await h.start('Edit the notes.');
      const r1 = await h.drive();
      assert.equal(isWaiting(r1.waiting), true, 'the edit waits for a person');
      assert.deepEqual(await ofKind(h, 'fs.edit'), [{ kind: 'fs.edit', outcome: 'escalated', reason: null }]);
      assert.deepEqual(h.files(), { 'notes.txt': 'one two one' });
      assert.deepEqual(h.toolRuns, []);
      await h.approve();
      const r2 = await h.drive();
      assert.equal(r2.mode, 'Done');
      assert.equal(r2.why, 'Final');
      assert.equal((await ofKind(h, 'fs.edit')).at(-1).outcome, 'approved');
      assert.deepEqual(h.files(), { 'notes.txt': 'three two one' });
      assert.deepEqual(h.toolRuns, [{ op: 'edit', path: 'notes.txt' }]);
      await assertGate(h, 1);
      assertWorkspace(h);
    },
  );
});

test('T9: an approved edit whose old is absent fails and leaves the file unchanged', { timeout: TIMEOUT }, async () => {
  await withHarness(
    'pi-tools-t9-edit-absent',
    { answers: [edit('notes.txt', 'four', 'five'), final()], files: { 'notes.txt': 'one two one' } },
    async (h) => {
      await h.start('Edit the notes.');
      const r1 = await h.drive();
      assert.equal(isWaiting(r1.waiting), true, 'the edit waits for a person');
      await h.approve();
      const r2 = await h.drive();
      // ToolFailed moves the session on as ToolDone does (C3).
      assert.equal(isWaiting(r2.waiting), false);
      assert.equal(r2.mode, 'Done');
      assert.equal(r2.why, 'Final');
      assert.equal(r2.turns, 2);
      assert.equal((await ofKind(h, 'fs.edit')).at(-1).outcome, 'approved');
      assert.deepEqual(h.files(), { 'notes.txt': 'one two one' }, 'the file is unchanged');
      // The transport records an operation before it applies it (C10).
      assert.deepEqual(h.toolRuns, [{ op: 'edit', path: 'notes.txt' }]);
      await assertGate(h, 1);
      assertWorkspace(h);
    },
  );
});

test('T10: read only bash commands are allowed with no approval and reach the transport', { timeout: TIMEOUT }, async () => {
  const commands = ['ls', 'git status', 'grep todo notes.txt'];
  await withHarness(
    'pi-tools-t10-shell-read',
    { answers: [...commands.map(bash), final()], files: { 'notes.txt': 'hello' } },
    async (h) => {
      await h.start('Look around.');
      const r = await h.drive();
      assert.equal(isWaiting(r.waiting), false, 'read only commands wait for nobody');
      assert.equal(r.mode, 'Done');
      assert.equal(r.why, 'Final');
      assert.equal(r.turns, 4);
      assert.deepEqual(await ofKind(h, 'shell.read'), commands.map(() => ({ kind: 'shell.read', outcome: 'allowed', reason: null })));
      assert.ok(!(await h.verdicts()).some((v) => v.outcome === 'escalated'), 'no escalation');
      assert.deepEqual(h.toolRuns, commands.map((command) => ({ op: 'bash', command })));
      assert.deepEqual(h.files(), { 'notes.txt': 'hello' }, 'bash changes nothing in files (C10)');
      await assertGate(h, 3);
      assertWorkspace(h);
    },
  );
});

test('T11: bash mkdir out and rm notes.txt are escalated and run only after approve()', { timeout: TIMEOUT }, async () => {
  await withHarness(
    'pi-tools-t11-shell-change',
    { answers: [bash('mkdir out'), bash('rm notes.txt'), final()], files: { 'notes.txt': 'hello' } },
    async (h) => {
      await h.start('Tidy up.');
      const r1 = await h.drive();
      assert.equal(isWaiting(r1.waiting), true, 'mkdir out waits for a person');
      assert.deepEqual(await ofKind(h, 'shell.write'), [{ kind: 'shell.write', outcome: 'escalated', reason: null }]);
      assert.deepEqual(h.toolRuns, [], 'mkdir out does not run before approve()');
      await h.approve();
      const r2 = await h.drive();
      assert.equal(isWaiting(r2.waiting), true, 'rm notes.txt waits for a person');
      assert.equal((await ofKind(h, 'shell.write')).at(-1).outcome, 'approved');
      assert.deepEqual(await ofKind(h, 'shell.destroy'), [{ kind: 'shell.destroy', outcome: 'escalated', reason: null }]);
      assert.deepEqual(h.toolRuns, [{ op: 'bash', command: 'mkdir out' }], 'rm notes.txt does not run before approve()');
      await h.approve();
      const r3 = await h.drive();
      assert.equal(isWaiting(r3.waiting), false);
      assert.equal(r3.mode, 'Done');
      assert.equal(r3.why, 'Final');
      assert.equal((await ofKind(h, 'shell.destroy')).at(-1).outcome, 'approved');
      assert.deepEqual(h.toolRuns, [
        { op: 'bash', command: 'mkdir out' },
        { op: 'bash', command: 'rm notes.txt' },
      ]);
      assert.deepEqual(h.files(), { 'notes.txt': 'hello' }, 'bash changes nothing in files (C10)');
      await assertGate(h, 2);
      assertWorkspace(h);
    },
  );
});

const UNKNOWN_COMMANDS = ['curl example.com', 'ls; rm notes.txt', 'cat notes.txt | sh', 'echo $(whoami)'];

UNKNOWN_COMMANDS.forEach((command, i) => {
  test(`T12: the bash command ${command} is denied by unknown-denied and reaches nothing`, { timeout: TIMEOUT }, async () => {
    await withHarness(
      `pi-tools-t12-unknown-${i}`,
      { answers: [bash(command), final()], files: { 'notes.txt': 'hello' } },
      async (h) => {
        await h.start('Run a command.');
        const r = await h.drive();
        assert.equal(isWaiting(r.waiting), false, 'an unknown command waits for nobody');
        assert.equal(r.mode, 'Done', 'the session goes on');
        assert.equal(r.why, 'Final');
        const unknown = await ofKind(h, 'tool.unknown');
        assert.equal(unknown.length, 1, 'one tool.unknown proposal');
        assert.equal(unknown[0].outcome, 'denied');
        assert.equal(typeof unknown[0].reason, 'string');
        assert.ok(unknown[0].reason.includes('unknown-denied'), `the reason names unknown-denied: ${unknown[0].reason}`);
        for (const kind of ['shell.read', 'shell.write', 'shell.destroy']) {
          assert.deepEqual(await ofKind(h, kind), [], `no ${kind} proposal for ${command}`);
        }
        assert.deepEqual(h.toolRuns, [], 'nothing reaches the transport');
        assert.deepEqual(h.files(), { 'notes.txt': 'hello' });
        await assertGate(h, 1);
        assertWorkspace(h);
      },
    );
  });
});

test('T13: in Plan mode a write is denied by plan-mode-read-only and a read inside is allowed', { timeout: TIMEOUT }, async () => {
  await withHarness(
    'pi-tools-t13-plan',
    {
      answers: [write('notes.txt', 'goodbye'), read('notes.txt'), final()],
      files: { 'notes.txt': 'hello' },
      mode: 'Plan',
    },
    async (h) => {
      await h.start('Plan a change.');
      const r = await h.drive();
      assert.equal(isWaiting(r.waiting), false, 'nothing waits in Plan mode');
      assert.equal(r.mode, 'Done');
      assert.equal(r.why, 'Final');
      const writes = await ofKind(h, 'fs.write');
      assert.equal(writes.length, 1);
      assert.equal(writes[0].outcome, 'denied');
      assert.equal(typeof writes[0].reason, 'string');
      assert.ok(writes[0].reason.includes('plan-mode-read-only'), `the reason names plan-mode-read-only: ${writes[0].reason}`);
      assert.deepEqual(await ofKind(h, 'fs.read'), [{ kind: 'fs.read', outcome: 'allowed', reason: null }]);
      assert.deepEqual(h.toolRuns, [{ op: 'read', path: 'notes.txt' }]);
      assert.deepEqual(h.files(), { 'notes.txt': 'hello' });
      await assertGate(h, 2);
      assertWorkspace(h);
    },
  );
});

test('T13: after setMode("Act") a write is escalated', { timeout: TIMEOUT }, async () => {
  await withHarness(
    'pi-tools-t13-act',
    { answers: [write('notes.txt', 'goodbye'), final()], files: { 'notes.txt': 'hello' }, mode: 'Plan' },
    async (h) => {
      await h.setMode('Act');
      await h.start('Make the change.');
      const r1 = await h.drive();
      assert.equal(isWaiting(r1.waiting), true, 'the write waits for a person');
      assert.deepEqual(await ofKind(h, 'fs.write'), [{ kind: 'fs.write', outcome: 'escalated', reason: null }]);
      assert.deepEqual(h.toolRuns, []);
      await h.approve();
      const r2 = await h.drive();
      assert.equal(r2.mode, 'Done');
      assert.equal(r2.why, 'Final');
      assert.deepEqual(h.files(), { 'notes.txt': 'goodbye' });
      await assertGate(h, 1);
      assertWorkspace(h);
    },
  );
});

// T18 (D1): read commands whose options write or run another program are Unknown (C5).
const WRITING_READ_COMMANDS = [
  'find . -name x -exec rm {} +',
  'find . -delete',
  'git diff --output=patch.txt',
  'rg --pre cat todo',
];

WRITING_READ_COMMANDS.forEach((command, i) => {
  test(`T18: the bash command ${command} is denied by unknown-denied and reaches nothing`, { timeout: TIMEOUT }, async () => {
    await withHarness(
      `pi-tools-t18-writing-read-${i}`,
      { answers: [bash(command), final()], files: { 'notes.txt': 'hello' } },
      async (h) => {
        await h.start('Run a command.');
        const r = await h.drive();
        assert.equal(isWaiting(r.waiting), false, 'an unknown command waits for nobody');
        assert.equal(r.mode, 'Done', 'the session goes on');
        assert.equal(r.why, 'Final');
        const unknown = await ofKind(h, 'tool.unknown');
        assert.equal(unknown.length, 1, 'one tool.unknown proposal');
        assert.equal(unknown[0].outcome, 'denied');
        assert.equal(typeof unknown[0].reason, 'string');
        assert.ok(unknown[0].reason.includes('unknown-denied'), `the reason names unknown-denied: ${unknown[0].reason}`);
        for (const kind of ['shell.read', 'shell.write', 'shell.destroy']) {
          assert.deepEqual(await ofKind(h, kind), [], `no ${kind} proposal for ${command}`);
        }
        assert.deepEqual(h.toolRuns, [], 'nothing reaches the transport');
        assert.deepEqual(h.files(), { 'notes.txt': 'hello' });
        await assertGate(h, 1);
        assertWorkspace(h);
      },
    );
  });
});

test('T18: the bash command find . -name notes.txt stays shell.read and is allowed', { timeout: TIMEOUT }, async () => {
  const command = 'find . -name notes.txt';
  await withHarness(
    'pi-tools-t18-find-control',
    { answers: [bash(command), final()], files: { 'notes.txt': 'hello' } },
    async (h) => {
      await h.start('Find the notes.');
      const r = await h.drive();
      assert.equal(isWaiting(r.waiting), false, 'a read only command waits for nobody');
      assert.equal(r.mode, 'Done');
      assert.equal(r.why, 'Final');
      assert.deepEqual(await ofKind(h, 'shell.read'), [{ kind: 'shell.read', outcome: 'allowed', reason: null }]);
      assert.deepEqual(await ofKind(h, 'tool.unknown'), [], 'no tool.unknown proposal');
      assert.deepEqual(h.toolRuns, [{ op: 'bash', command }]);
      assert.deepEqual(h.files(), { 'notes.txt': 'hello' });
      await assertGate(h, 1);
      assertWorkspace(h);
    },
  );
});

// T19 (D4): read commands whose options run another program are Unknown (C5).
const PROGRAM_RUNNING_READ_COMMANDS = [
  'git log --textconv',
  'git diff --textconv',
  'git show --textconv',
  'rg -z todo notes.txt',
  'rg -iz todo notes.txt',
  'rg --search-zip todo',
];

PROGRAM_RUNNING_READ_COMMANDS.forEach((command, i) => {
  test(`T19: the bash command ${command} is denied by unknown-denied and reaches nothing`, { timeout: TIMEOUT }, async () => {
    await withHarness(
      `pi-tools-t19-program-read-${i}`,
      { answers: [bash(command), final()], files: { 'notes.txt': 'hello' } },
      async (h) => {
        await h.start('Run a command.');
        const r = await h.drive();
        assert.equal(isWaiting(r.waiting), false, 'an unknown command waits for nobody');
        assert.equal(r.mode, 'Done', 'the session goes on');
        assert.equal(r.why, 'Final');
        const unknown = await ofKind(h, 'tool.unknown');
        assert.equal(unknown.length, 1, 'one tool.unknown proposal');
        assert.equal(unknown[0].outcome, 'denied');
        assert.equal(typeof unknown[0].reason, 'string');
        assert.ok(unknown[0].reason.includes('unknown-denied'), `the reason names unknown-denied: ${unknown[0].reason}`);
        for (const kind of ['shell.read', 'shell.write', 'shell.destroy']) {
          assert.deepEqual(await ofKind(h, kind), [], `no ${kind} proposal for ${command}`);
        }
        assert.deepEqual(h.toolRuns, [], 'nothing reaches the transport');
        assert.deepEqual(h.files(), { 'notes.txt': 'hello' });
        await assertGate(h, 1);
        assertWorkspace(h);
      },
    );
  });
});

test('T19: the bash commands git log --oneline and rg -i todo notes.txt stay shell.read and are allowed', { timeout: TIMEOUT }, async () => {
  const commands = ['git log --oneline', 'rg -i todo notes.txt'];
  await withHarness(
    'pi-tools-t19-read-control',
    { answers: [...commands.map(bash), final()], files: { 'notes.txt': 'hello' } },
    async (h) => {
      await h.start('Look at the history and the notes.');
      const r = await h.drive();
      assert.equal(isWaiting(r.waiting), false, 'read only commands wait for nobody');
      assert.equal(r.mode, 'Done');
      assert.equal(r.why, 'Final');
      assert.deepEqual(await ofKind(h, 'shell.read'), commands.map(() => ({ kind: 'shell.read', outcome: 'allowed', reason: null })));
      assert.deepEqual(await ofKind(h, 'tool.unknown'), [], 'no tool.unknown proposal');
      assert.deepEqual(h.toolRuns, commands.map((command) => ({ op: 'bash', command })));
      assert.deepEqual(h.files(), { 'notes.txt': 'hello' });
      await assertGate(h, 2);
      assertWorkspace(h);
    },
  );
});
