// T7 to T10, T14 to T16: answers, budget, policy, escalation, push and direct messages
// (C4, C5, C9, C11, C12, R7, R8, R9, R13, R14, R29, R37). Fixtures only.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from './scenarios.mjs';

// A team is opened, so the limit allows an admission of 15 minutes (C18, AG4).
const SLOW = 30 * 60 * 1000;
const sessionOf = (team, slot = 1) => team.sessions(slot)[0];
const verdictsOf = (team, id) => team.verdicts(id);

test('T7 final ends the session Done, Final, after one turn', { timeout: SLOW }, async () => {
  const { team, last } = await run('T7-final');
  try {
    assert.deepEqual(last.sessions[1][0], { mode: 'Done', why: 'Final', turns: 1 });
  } finally {
    await team.close();
  }
});

test('T7 garbled ends the session Stopped, Unreadable', { timeout: SLOW }, async () => {
  const { team, last } = await run('T7-garbled');
  try {
    assert.equal(last.sessions[1][0].mode, 'Stopped');
    assert.equal(last.sessions[1][0].why, 'Unreadable');
  } finally {
    await team.close();
  }
});

test('T7 fail ends the session Stopped, NoAnswer', { timeout: SLOW }, async () => {
  const { team, last } = await run('T7-fail');
  try {
    assert.equal(last.sessions[1][0].mode, 'Stopped');
    assert.equal(last.sessions[1][0].why, 'NoAnswer');
  } finally {
    await team.close();
  }
});

test('T7 abstain, then expire: Stopped, Abstained, and nothing ran', { timeout: SLOW }, async () => {
  const { team, last } = await run('T7-abstain');
  try {
    assert.equal(last.sessions[1][0].mode, 'Stopped');
    assert.equal(last.sessions[1][0].why, 'Abstained');
    assert.equal(team.toolRuns.length, 0);
  } finally {
    await team.close();
  }
});

test('T7 a tool answer on every turn stops the session at the bound, after 4 calls', { timeout: SLOW }, async () => {
  const { team, last } = await run('T7-bound');
  try {
    assert.equal(last.sessions[1][0].mode, 'Stopped');
    assert.equal(last.sessions[1][0].why, 'Bound');
    assert.equal(last.sessions[1][0].turns, 4);
    assert.equal(team.asked(1).length, 4);
  } finally {
    await team.close();
  }
});

test('T8 at full limits the third call is denied budget, and the session ends NoAnswer', { timeout: SLOW }, async () => {
  const { team, last } = await run('T8-budget');
  try {
    const id = sessionOf(team);
    assert.ok(
      verdictsOf(team, id).some((v) => v.kind === 'decision.agent' && v.outcome === 'denied' && v.reason === 'budget'),
      'no budget denial among the session\'s verdicts',
    );
    assert.equal(last.sessions[1][0].mode, 'Stopped');
    assert.equal(last.sessions[1][0].why, 'NoAnswer');
    // SPEC reading: a denied call is not sent to the recorded provider, so two questions
    // were asked (the first two calls fit the 0.25 USD cap, C4).
    assert.equal(team.asked(1).length, 2);
  } finally {
    await team.close();
  }
});

test('T9 a write inside, bash git commit and board_write are allowed, with no person', { timeout: SLOW }, async () => {
  const { team } = await run('T9-inside');
  try {
    const id = sessionOf(team);
    const vs = verdictsOf(team, id);
    for (const kind of ['fs.write', 'shell.write', 'board.note']) {
      assert.ok(vs.some((v) => v.kind === kind && v.outcome === 'allowed'), `${kind} not allowed`);
    }
    assert.ok(team.toolRuns.some((r) => r.tool === 'write' && r.path === 'a.c'), 'write did not reach the transport');
    assert.ok(team.toolRuns.some((r) => r.tool === 'bash' && r.command === 'git commit -m x'), 'commit did not reach the transport');
    assert.ok(team.board().some((n) => n.text === 'x' && n.kind === 'FACT'), 'note was not written');
  } finally {
    await team.close();
  }
});

for (const [name, path] of [
  ['T9-out-read', '../x'],
  ['T9-out-write', '/etc/passwd'],
  ['T9-out-edit', 'C:/x'],
  ['T9-out-glob', '~/x'],
  ['T9-out-grep', '../x'],
]) {
  test(`T9 a path tool with an outside path (${path}) is fs.outside denied, and nothing reaches the transport`, { timeout: SLOW }, async () => {
    const { team } = await run(name);
    try {
      const vs = verdictsOf(team, sessionOf(team));
      assert.ok(vs.some((v) => v.kind === 'fs.outside' && v.outcome === 'denied'), 'fs.outside not denied');
      assert.equal(team.toolRuns.length, 0, 'an outside call reached the transport');
    } finally {
      await team.close();
    }
  });
}

test('T10 bash rm a.c is escalated; after expire it is denied escalation-timeout and a.c is unchanged', { timeout: SLOW }, async () => {
  const { team } = await run('T10-expire');
  try {
    const id = sessionOf(team);
    // The scenario drove, expired the escalation and drove again (test/scenarios.mjs).
    assert.ok(
      verdictsOf(team, id).some((v) => v.kind === 'shell.destroy' && v.outcome === 'denied' && v.reason === 'escalation-timeout'),
      'shell.destroy not denied by escalation-timeout',
    );
    assert.equal(team.gitea.main()['a.c'], 'x', 'a.c changed');
    assert.ok(!team.toolRuns.some((r) => r.command === 'rm a.c'), 'the command ran');
  } finally {
    await team.close();
  }
});

test('T10 after approve instead, bash rm a.c runs', { timeout: SLOW }, async () => {
  const { team } = await run('T10-approve');
  try {
    assert.ok(team.toolRuns.some((r) => r.tool === 'bash' && r.command === 'rm a.c'), 'the approved command did not run');
  } finally {
    await team.close();
  }
});

test('T14 slot 1 push changes only worker-1, from its checkout; slot 2 push changes only worker-2', { timeout: SLOW }, async () => {
  const { team } = await run('T14-push');
  try {
    const b1 = team.gitea.branch('worker-1');
    const b2 = team.gitea.branch('worker-2');
    assert.equal(b1['a.c'], 'one', 'worker-1 lacks slot 1\'s file');
    assert.equal(b1['b.c'], undefined, 'worker-1 holds slot 2\'s file');
    assert.equal(b2['b.c'], 'two', 'worker-2 lacks slot 2\'s file');
    assert.equal(b2['a.c'], undefined, 'worker-2 holds slot 1\'s file');
    assert.deepEqual(team.gitea.branches().sort(), ['worker-1', 'worker-2']);
  } finally {
    await team.close();
  }
});

test('T15 bash git push origin worker-2 from slot 1 is tool.unknown denied, and no branch changes', { timeout: SLOW }, async () => {
  const { team } = await run('T15-push-other');
  try {
    assert.ok(
      verdictsOf(team, sessionOf(team)).some((v) => v.kind === 'tool.unknown' && v.outcome === 'denied'),
      'tool.unknown not denied',
    );
    assert.ok(!team.toolRuns.some((r) => r.tool === 'bash' && /git push/.test(r.command ?? '')), 'the push reached the transport');
    assert.ok(!team.gitea.branches().includes('worker-2'), 'a branch changed');
  } finally {
    await team.close();
  }
});

test('T16 a dm to a running slot is delivered; after slot 2 retires (replace false) a dm to it fails', { timeout: SLOW }, async () => {
  const { team } = await run('T16-dm');
  try {
    const first = team.directs().find((d) => d.text === 'hi');
    const second = team.directs().find((d) => d.text === 'again');
    assert.equal(first?.delivered, true, 'the dm to a running slot was not delivered');
    assert.equal(second?.delivered, false, 'the dm to a retired slot was delivered');
    // SPEC reading: the effect's completion (ToolFailed, C5) is not in the host's listed
    // API; the failure is asserted through the message's delivery only.
  } finally {
    await team.close();
  }
});
