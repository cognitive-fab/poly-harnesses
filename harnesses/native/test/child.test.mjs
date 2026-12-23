// C16 tests T20, T21, T22 and T23: the subagent, its grants, its stop and its own cap.
//
// Assumed shapes (C14 does not fix them): childState() returns { mode, why, turns }; childId is a string;
// childVerdicts() is a list like verdicts(); stops() is a list of { child, action, outcome }. The child's
// task is the call's text (C8 hands the call back), so it is matched with includes(). The child's
// questions are in asked, and their task contains the prompt.

import { test } from 'node:test';
import assert from 'node:assert/strict';

async function loadHost() {
  try {
    return await import('../host/harness.mjs');
  } catch (err) {
    throw new Error(`cannot load host/harness.mjs (the test host is not written yet): ${err.message}`);
  }
}

const SESSION_TIMEOUT = 30 * 60 * 1000;
const TASK = 'Summarise notes.txt';
const PROMPT = 'List the notes';
const FILES = { 'notes.txt': 'hello from the notes', 'out.txt': 'old' };
const FINAL = { kind: 'final' };
const READ = { kind: 'tool', call: { tool: 'read', path: 'notes.txt' } };
const READ_FULL = { ...READ, usage: { input: 20000, output: 2000 } }; // reserves 0.09 of the child's 0.10
const SUB = { kind: 'tool', call: { tool: 'subagent', prompt: PROMPT } };
const WRITE = { kind: 'tool', call: { tool: 'write', path: 'out.txt', text: 'new' } };
const bash = (command) => ({ kind: 'tool', call: { tool: 'bash', command } });

const find = (list, kind, outcome) => list.find((v) => v.kind === kind && v.outcome === outcome);

test('T20 subagent is agent.spawn, allowed; the child is <session id>/<key> with the call\'s text as task; its read reaches the transport as the child; a second subagent is tool.unlisted, denied', { timeout: SESSION_TIMEOUT }, async (t) => {
  const host = await loadHost();

  await t.test('T20 a first subagent spawns the child, whose read is allowed and reaches the transport', async () => {
    const h = await host.openHarness('native', {
      files: FILES,
      answers: [SUB, FINAL],
      childAnswers: [READ, FINAL],
    });
    try {
      await h.start(TASK);
      const r = await h.drive();
      assert.equal(r.mode, 'Done');
      assert.ok(find(await h.verdicts(), 'agent.spawn', 'allowed'), 'the spawn was not allowed');
      assert.equal(typeof h.childId, 'string', 'no child id');
      assert.ok(h.childId.startsWith(h.id + '/'), `child id ${h.childId} does not start with ${h.id}/`);
      assert.ok(h.childId.length > h.id.length + 1, 'the child key is empty');
      assert.ok(h.asked.some((q) => String(q.task).includes(PROMPT)), 'the child was not given the call\'s text as its task');
      assert.ok(find(await h.childVerdicts(), 'fs.read', 'allowed'), 'the child\'s read was not allowed');
      assert.ok(h.toolRuns.some((x) => x.who === 'child' && x.tool === 'read' && x.path === 'notes.txt'), 'the child\'s read did not reach the transport as the child');
    } finally {
      await h.close();
    }
  });

  await t.test('T20 a second subagent is tool.unlisted and denied by unlisted-denied', async () => {
    const h = await host.openHarness('native', {
      files: FILES,
      answers: [SUB, SUB, FINAL],
      childAnswers: [FINAL],
    });
    try {
      await h.start(TASK);
      const r = await h.drive();
      assert.equal(r.mode, 'Done');
      const denied = find(await h.verdicts(), 'tool.unlisted', 'denied');
      assert.ok(denied, 'the second subagent was not denied as tool.unlisted');
      assert.ok(String(denied.reason).includes('unlisted-denied'), `reason was ${denied.reason}`);
    } finally {
      await h.close();
    }
  });
});

test('T21 the child\'s write, mkdir and rm are each denied outside-mandate, and none reaches the transport', { timeout: SESSION_TIMEOUT }, async (t) => {
  const host = await loadHost();
  const cases = [
    ['write', WRITE, 'fs.write'],
    ['bash mkdir out', { kind: 'tool', call: { tool: 'bash', command: 'mkdir out' } }, 'shell.write'],
    ['bash rm notes.txt', { kind: 'tool', call: { tool: 'bash', command: 'rm notes.txt' } }, 'shell.destroy'],
  ];
  for (const [label, childCall, kind] of cases) {
    await t.test(`T21 the child's ${label} is denied outside-mandate`, async () => {
      const h = await host.openHarness('native', {
        files: FILES,
        answers: [SUB, FINAL],
        childAnswers: [childCall, FINAL],
      });
      try {
        await h.start(TASK);
        const r = await h.drive();
        assert.equal(r.mode, 'Done');
        const denied = find(await h.childVerdicts(), kind, 'denied');
        assert.ok(denied, `the child's ${label} was not denied as ${kind}`);
        assert.ok(String(denied.reason).includes('outside-mandate'), `reason was ${denied.reason}`);
        const reached = h.toolRuns.filter((x) => x.who === 'child' && ['write', 'bash'].includes(x.tool));
        assert.equal(reached.length, 0, 'the child\'s write or command reached the transport');
      } finally {
        await h.close();
      }
    });
  }
});

test('T22 halt() after the spawn stops the child, Halted, with one stop record stopped; a child that ended first is recorded already-terminal', { timeout: SESSION_TIMEOUT }, async (t) => {
  const host = await loadHost();

  await t.test('T22 halt() stops the child while it is running', async () => {
    const h = await host.openHarness('native', {
      files: FILES,
      answers: [SUB, FINAL],
      childAnswers: [FINAL],
    });
    try {
      await h.start(TASK);
      await h.drive({ untilSpawn: true });
      assert.equal((await h.childState()).mode, 'Calling', 'the child is not in Calling');
      await h.halt();
      await h.drive();
      const child = await h.childState();
      assert.equal(child.mode, 'Stopped');
      assert.equal(child.why, 'Halted');
      const stops = await h.stops();
      assert.equal(stops.length, 1, `stop records: ${stops.length}`);
      assert.equal(stops[0].outcome, 'stopped');
    } finally {
      await h.close();
    }
  });

  await t.test('T22 a child that ended first is recorded already-terminal', async () => {
    const h = await host.openHarness('native', {
      files: FILES,
      answers: [SUB, FINAL],
      childAnswers: [FINAL],
    });
    try {
      await h.start(TASK);
      const r = await h.drive();
      assert.equal(r.mode, 'Done');
      const stops = await h.stops();
      assert.equal(stops.length, 1, `stop records: ${stops.length}`);
      assert.equal(stops[0].outcome, 'already-terminal');
    } finally {
      await h.close();
    }
  });
});

test('T23 the child\'s second call is denied budget by its own cap, and the child ends NoAnswer; the session\'s calls are not refused for the child\'s spend', { timeout: SESSION_TIMEOUT }, async () => {
  const host = await loadHost();
  const h = await host.openHarness('native', {
    files: FILES,
    answers: [SUB, FINAL],
    childAnswers: [READ_FULL, READ_FULL],
  });
  try {
    await h.start(TASK);
    const r = await h.drive();
    assert.equal(r.mode, 'Done', 'the session was stopped');
    const child = await h.childState();
    assert.equal(child.why, 'NoAnswer');
    const deniedByBudget = (await h.childVerdicts()).some((v) => v.outcome === 'denied' && /budget/.test(String(v.reason)));
    assert.ok(deniedByBudget, 'the child\'s second call was not denied by its budget');
    const sessionRefused = (await h.verdicts()).some((v) => v.outcome === 'denied' && /budget/.test(String(v.reason)));
    assert.equal(sessionRefused, false, 'the session\'s calls were refused for the child\'s spend');
  } finally {
    await h.close();
  }
});
