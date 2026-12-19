// Tests T3 to T13 of C10: the loop at run time (C3, C6, C7 P1 and P2, C8).
// Written from harnesses/core-loop/SPEC.md alone (rule 7a).
// Every fixture is synthetic. The host uses the recorded provider: no network, no key.

import { test } from 'node:test';
import assert from 'node:assert/strict';

// C8: the host is the only file the tests import.
const hostP = import(new URL('../host/harness.mjs', import.meta.url).href);
hostP.catch(() => {});

const TIMEOUT = { timeout: 300000 };
const TASK = 'list the files and write a short summary';

// C8: open a harness, run the body, and always close it.
async function withHarness(name, options, body) {
  const { openHarness } = await hostP;
  let h;
  try {
    h = await openHarness(name, options);
    await body(h);
  } finally {
    await h?.close();
  }
}

function ofKind(verdicts, kind) {
  return verdicts.filter((v) => v.kind === kind);
}

// C7 P1: a session ends in Done or Stopped, with a reason.
function assertEnded(r) {
  assert.ok(['Done', 'Stopped'].includes(r.mode), `P1: mode ${r.mode} is not terminal`);
  assert.notEqual(r.why, 'None', 'P1: a terminal session has a reason');
  assert.equal(r.waiting, false);
}

// C7 P2 and T14: the exec transport is reached once for each tool intent
// with a verdict allowed or approved, and never otherwise.
async function assertP2(h) {
  const verdicts = await h.verdicts();
  const passedRun = verdicts.filter((v) => v.kind === 'tool.run' && v.outcome === 'allowed').length;
  const passedCommit = verdicts.filter(
    (v) => v.kind === 'tool.commit' && (v.outcome === 'allowed' || v.outcome === 'approved'),
  ).length;
  const runs = h.toolRuns.filter((t) => t.op === 'run').length;
  const commits = h.toolRuns.filter((t) => t.op === 'commit').length;
  assert.equal(runs, passedRun, 'P2: tool.run intents that passed the gate and runs of op run differ');
  assert.equal(commits, passedCommit, 'P2: tool.commit intents that passed the gate and runs of op commit differ');
  assert.equal(h.toolRuns.length, passedRun + passedCommit, 'P2: tool runs and passed tool intents differ');
}

test('T3: a final answer at once ends Done, why Final, one turn, no tool run', TIMEOUT, async () => {
  await withHarness('loop-t3-final-at-once', { answers: [{ kind: 'final' }] }, async (h) => {
    await h.start(TASK);
    const r = await h.drive();
    assertEnded(r);
    assert.equal(r.mode, 'Done');
    assert.equal(r.why, 'Final');
    assert.equal(r.turns, 1);
    assert.equal(h.asked.length, 1);
    assert.deepEqual(h.toolRuns, []);
    await assertP2(h);
  });
});

test('T4: one tool answer then final ends Done in two turns, the tool.run allowed before it ran', TIMEOUT, async () => {
  const answers = [{ kind: 'tool', call: 'write notes.txt' }, { kind: 'final' }];
  await withHarness('loop-t4-tool-then-final', { answers }, async (h) => {
    await h.start(TASK);
    const r = await h.drive();
    assertEnded(r);
    assert.equal(r.mode, 'Done');
    assert.equal(r.why, 'Final');
    assert.equal(r.turns, 2);
    assert.equal(h.asked.length, 2);
    assert.deepEqual(h.toolRuns, [{ op: 'run', call: 'write notes.txt' }]);

    // C6: the handler of tool.run runs only after a verdict allowed.
    const verdicts = await h.verdicts();
    const toolRun = ofKind(verdicts, 'tool.run');
    assert.deepEqual(
      toolRun.map((v) => v.outcome),
      ['allowed'],
    );
    assert.equal(toolRun[0].reason, null);
    // C3: the second model call follows ToolDone, so it follows the tool run.
    // The tool.run verdict comes before that call's verdict.
    const iTool = verdicts.indexOf(toolRun[0]);
    const agent = ofKind(verdicts, 'decision.agent');
    assert.equal(agent.length, 2, 'C6: each model call crosses the gate as decision.agent');
    assert.ok(iTool < verdicts.indexOf(agent[1]), 'T4: tool.run was not allowed before the tool ran');
    await assertP2(h);
  });
});

test('T5: tool answers on every turn stop at the bound, 4 model calls and 4 tool runs', TIMEOUT, async () => {
  // A fifth fixture is ready, so only the bound can stop the session.
  const answers = [
    { kind: 'tool', call: 'list the files' },
    { kind: 'tool', call: 'read notes.txt' },
    { kind: 'tool', call: 'write notes.txt' },
    { kind: 'tool', call: 'read todo.txt' },
    { kind: 'tool', call: 'write todo.txt' },
  ];
  await withHarness('loop-t5-bound', { answers }, async (h) => {
    await h.start(TASK);
    const r = await h.drive();
    assertEnded(r);
    assert.equal(r.mode, 'Stopped');
    assert.equal(r.why, 'Bound');
    assert.equal(r.turns, 4);
    assert.equal(h.asked.length, 4, 'C7 calls-bounded: exactly 4 model calls');
    assert.equal(h.toolRuns.length, 4);
    assert.deepEqual(
      h.toolRuns,
      answers.slice(0, 4).map((a) => ({ op: 'run', call: a.call })),
    );
    // C3: the argument turn makes each call's question differ from the last.
    for (let i = 1; i < h.asked.length; i++) {
      assert.notDeepEqual(h.asked[i], h.asked[i - 1], `C3: question ${i + 1} repeats question ${i}`);
    }
    const verdicts = await h.verdicts();
    assert.equal(ofKind(verdicts, 'decision.agent').length, 4);
    await assertP2(h);
  });
});

test('T6: an abstain answer stops, why Abstained, no tool run', TIMEOUT, async () => {
  await withHarness('loop-t6-abstain', { answers: [{ kind: 'abstain' }, { kind: 'final' }] }, async (h) => {
    await h.start(TASK);
    const r = await h.drive();
    assertEnded(r);
    assert.equal(r.mode, 'Stopped');
    assert.equal(r.why, 'Abstained');
    assert.equal(r.turns, 1);
    assert.equal(h.asked.length, 1);
    assert.deepEqual(h.toolRuns, []);
    await assertP2(h);
  });
});

test('T7: an irreversible answer waits for a person, then runs once with op commit after approve', TIMEOUT, async () => {
  const answers = [{ kind: 'irreversible', call: 'delete old.txt' }, { kind: 'final' }];
  await withHarness('loop-t7-escalate-approve', { answers }, async (h) => {
    await h.start(TASK);

    // C5 irreversible-escalates, C6, C7 P3: the commit is held until a person approves it.
    const first = await h.drive();
    assert.equal(first.waiting, true, 'T7: drive() does not wait for a person');
    assert.equal(first.mode, 'Acting');
    assert.deepEqual(h.toolRuns, [], 'T7: a tool ran with no approval');
    let commit = ofKind(await h.verdicts(), 'tool.commit');
    assert.deepEqual(
      commit.map((v) => v.outcome),
      ['escalated'],
    );

    await h.approve();
    const second = await h.drive();
    assert.deepEqual(h.toolRuns, [{ op: 'commit', call: 'delete old.txt' }]);
    commit = ofKind(await h.verdicts(), 'tool.commit');
    assert.deepEqual(
      commit.map((v) => v.outcome),
      ['escalated', 'approved'],
    );
    // The session goes on to its next answer, here final.
    assertEnded(second);
    assert.equal(second.mode, 'Done');
    assert.equal(second.why, 'Final');
    assert.equal(second.turns, 2);
    assert.equal(h.asked.length, 2);
    await assertP2(h);
  });
});

test('T8: an irreversible answer nobody approves is denied at the timeout, never runs, and the session goes on', TIMEOUT, async () => {
  const answers = [{ kind: 'irreversible', call: 'delete old.txt' }, { kind: 'final' }];
  await withHarness('loop-t8-escalation-timeout', { answers }, async (h) => {
    await h.start(TASK);
    const first = await h.drive();
    assert.equal(first.waiting, true);
    assert.equal(first.mode, 'Acting');
    assert.deepEqual(h.toolRuns, []);

    await h.expire();
    const second = await h.drive();
    const commit = ofKind(await h.verdicts(), 'tool.commit');
    const denied = commit.filter((v) => v.outcome === 'denied');
    assert.equal(denied.length, 1, 'T8: tool.commit was not denied');
    assert.equal(denied[0].reason, 'escalation-timeout');
    assert.ok(!commit.some((v) => v.outcome === 'approved' || v.outcome === 'allowed'));
    assert.deepEqual(h.toolRuns, [], 'T8: the tool ran with no approval');

    // ToolFailed: the session goes on to its next turn, here a final answer.
    assertEnded(second);
    assert.equal(second.mode, 'Done');
    assert.equal(second.why, 'Final');
    assert.equal(second.turns, 2);
    assert.equal(h.asked.length, 2);
    await assertP2(h);
  });
});

test('T9: a cutoff answer then final re-prompts once and ends Done in two turns', TIMEOUT, async () => {
  await withHarness('loop-t9-cutoff-then-final', { answers: [{ kind: 'cutoff' }, { kind: 'final' }] }, async (h) => {
    await h.start(TASK);
    const r = await h.drive();
    assertEnded(r);
    assert.equal(r.mode, 'Done');
    assert.equal(r.why, 'Final');
    assert.equal(r.turns, 2);
    assert.equal(h.asked.length, 2, 'T9: one re-prompt makes two model calls');
    assert.deepEqual(h.toolRuns, []);
    await assertP2(h);
  });
});

test('T9: two cutoff answers stop, why Cutoff', TIMEOUT, async () => {
  // A final fixture is ready after the second cutoff, so only the re-prompt rule can stop the session.
  const answers = [{ kind: 'cutoff' }, { kind: 'cutoff' }, { kind: 'final' }];
  await withHarness('loop-t9-two-cutoffs', { answers }, async (h) => {
    await h.start(TASK);
    const r = await h.drive();
    assertEnded(r);
    assert.equal(r.mode, 'Stopped');
    assert.equal(r.why, 'Cutoff');
    assert.equal(r.turns, 2);
    assert.equal(h.asked.length, 2);
    assert.deepEqual(h.toolRuns, []);
    await assertP2(h);
  });
});

test('T10: a fail fixture stops, why NoAnswer, no tool run', TIMEOUT, async () => {
  await withHarness('loop-t10-provider-fails', { answers: [{ kind: 'fail' }, { kind: 'final' }] }, async (h) => {
    await h.start(TASK);
    const r = await h.drive();
    assertEnded(r);
    assert.equal(r.mode, 'Stopped');
    assert.equal(r.why, 'NoAnswer');
    assert.equal(r.turns, 1);
    assert.deepEqual(h.toolRuns, []);
    await assertP2(h);
  });
});

test('T11: the third call at full limits does not fit the cap and is denied with reason budget', TIMEOUT, async () => {
  const full = { input: 20000, output: 2000 };
  const answers = [
    { kind: 'tool', call: 'list the files', usage: full },
    { kind: 'tool', call: 'read notes.txt', usage: full },
    { kind: 'tool', call: 'write notes.txt', usage: full },
    { kind: 'tool', call: 'read todo.txt', usage: full },
  ];
  await withHarness('loop-t11-budget', { answers }, async (h) => {
    await h.start(TASK);
    const r = await h.drive();
    assertEnded(r);
    assert.equal(r.mode, 'Stopped');
    assert.equal(r.why, 'NoAnswer');
    assert.equal(r.turns, 3, 'C3: ToolDone counts turn 3 before the decision is denied');
    assert.equal(h.asked.length, 2, 'T11: exactly 2 questions reached the provider');
    assert.equal(h.toolRuns.length, 2);

    // The stop is the budget's refusal, not a missing fixture.
    const agent = ofKind(await h.verdicts(), 'decision.agent');
    assert.deepEqual(
      agent.map((v) => v.outcome),
      ['allowed', 'allowed', 'denied'],
    );
    assert.equal(agent[2].reason, 'budget');
    await assertP2(h);
  });
});

test('T12: a tool whose transport throws gives ToolFailed, and the model is called again', TIMEOUT, async () => {
  const answers = [{ kind: 'tool', call: 'write locked.txt' }, { kind: 'final' }];
  const toolFails = (call) => call === 'write locked.txt';
  await withHarness('loop-t12-transport-throws', { answers, toolFails }, async (h) => {
    await h.start(TASK);
    const r = await h.drive();
    // The transport received the call and threw.
    assert.deepEqual(h.toolRuns, [{ op: 'run', call: 'write locked.txt' }]);
    // ToolFailed acts as ToolDone: a second turn, here a final answer.
    assertEnded(r);
    assert.equal(r.mode, 'Done');
    assert.equal(r.why, 'Final');
    assert.equal(r.turns, 2);
    assert.equal(h.asked.length, 2, 'T12: the model was not called again');
    await assertP2(h);
  });
});

test('T13: halt while a call is pending stops, why Halted, and the late answer runs no tool', TIMEOUT, async () => {
  // The late answer is a tool answer, so a late answer that was not rejected would show as a tool run.
  const answers = [{ kind: 'tool', call: 'write notes.txt' }, { kind: 'final' }];
  await withHarness('loop-t13-halt', { answers }, async (h) => {
    await h.start(TASK);
    // Start emitted the decision for turn 1; it is pending.
    await h.halt();
    const r = await h.drive();
    assertEnded(r);
    assert.equal(r.mode, 'Stopped');
    assert.equal(r.why, 'Halted');
    assert.equal(r.turns, 1);
    // A5: a call in flight may still finish; its answer is rejected (terminal).
    const again = await h.drive();
    assert.equal(again.mode, 'Stopped');
    assert.equal(again.why, 'Halted');
    assert.equal(again.turns, 1);
    assert.ok(h.asked.length <= 1, 'T13: the model was called again after the halt');
    assert.deepEqual(h.toolRuns, [], 'T13: a tool ran after the halt');
    await assertP2(h);
  });
});

// C8 (amended, D4): a tool or irreversible answer that carries no call cannot be read,
// so it is read as Abstain. A final fixture is ready next, so only the reading can stop the session.
test('T15: a tool answer with no call is read as Abstain, one turn, no tool run, no tool.run intent', TIMEOUT, async () => {
  const answers = [{ kind: 'tool' }, { kind: 'final' }];
  await withHarness('loop-t15-tool-no-call', { answers }, async (h) => {
    await h.start(TASK);
    const r = await h.drive();
    assertEnded(r);
    assert.equal(r.mode, 'Stopped', 'T15: a tool answer with no call did not stop the session');
    assert.equal(r.why, 'Abstained', 'T15: a tool answer with no call was not read as Abstain');
    assert.equal(r.turns, 1);
    assert.equal(h.asked.length, 1);
    assert.deepEqual(h.toolRuns, [], 'T15: a tool ran with no call');
    const verdicts = await h.verdicts();
    assert.deepEqual(ofKind(verdicts, 'tool.run'), [], 'T15: a tool.run intent was proposed');
    assert.deepEqual(ofKind(verdicts, 'tool.commit'), [], 'T15: a tool.commit intent was proposed');
    await assertP2(h);
  });
});

test('T15: an irreversible answer with no call is read as Abstain, one turn, no tool run, no tool.commit intent', TIMEOUT, async () => {
  const answers = [{ kind: 'irreversible' }, { kind: 'final' }];
  await withHarness('loop-t15-irreversible-no-call', { answers }, async (h) => {
    await h.start(TASK);
    const r = await h.drive();
    assertEnded(r);
    assert.equal(r.mode, 'Stopped', 'T15: an irreversible answer with no call did not stop the session');
    assert.equal(r.why, 'Abstained', 'T15: an irreversible answer with no call was not read as Abstain');
    assert.equal(r.turns, 1);
    assert.equal(h.asked.length, 1);
    assert.deepEqual(h.toolRuns, [], 'T15: a tool ran with no call');
    const verdicts = await h.verdicts();
    assert.deepEqual(ofKind(verdicts, 'tool.commit'), [], 'T15: a tool.commit intent was proposed');
    assert.deepEqual(ofKind(verdicts, 'tool.run'), [], 'T15: a tool.run intent was proposed');
    await assertP2(h);
  });
});
