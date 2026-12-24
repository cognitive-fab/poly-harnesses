// T11, T12, T13, T22, T29, T37, T38: sub-tasks, claims and holds, through the host
// (C6, C7, C16 team API, R16, R25, R26, R44). Fixtures only; no model, no network.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, asText } from './scenarios.mjs';

// A team is opened, so the limit allows an admission of 15 minutes (C18, AG4).
const SLOW = 30 * 60 * 1000;
const modeOf = (team, slot) => team.state(team.workerId(slot)).mode;

test('T11 slot 1 propose: a sub-task exists, slot 1 holds it, and slot 2\'s next transcript says so', { timeout: SLOW }, async () => {
  const { team } = await run('T11-propose');
  try {
    assert.equal(team.tasks().length, 1);
    const task = team.state(team.tasks()[0]);
    assert.equal(task.st, 'Held');
    assert.equal(task.who, 1);
    assert.equal(modeOf(team, 1), 'Holding');
    // SPEC reading: the line is taken to name sub-task 1 and slot 1 on one line.
    assert.ok(/sub-task 1[^\n]*slot 1|slot 1[^\n]*sub-task 1/.test(asText(team.asked(2)[1])), 'slot 2\'s next transcript does not say sub-task 1 is held by slot 1');
  } finally {
    await team.close();
  }
});

test('T12 slot 2 claim of sub-task 1 is refused; slot 2 stays Idle; its next transcript holds Refused', { timeout: SLOW }, async () => {
  const { team } = await run('T12-claim-refused');
  try {
    assert.equal(modeOf(team, 2), 'Idle');
    assert.equal(team.state(team.tasks()[0]).who, 1, 'the holder changed');
    assert.ok(asText(team.asked(2)[1]).includes('Refused'), 'slot 2\'s next transcript does not hold Refused');
  } finally {
    await team.close();
  }
});

test('T13 slot 1 drops, slot 2 claims: the claim is granted', { timeout: SLOW }, async () => {
  const { team } = await run('T13-drop-claim');
  try {
    // SPEC reading: the intermediate Open state (after the drop, before the claim) is not
    // observable through the host's API; the drop is seen through slot 1's worker, Idle.
    assert.equal(modeOf(team, 1), 'Idle');
    const task = team.state(team.tasks()[0]);
    assert.equal(task.st, 'Held');
    assert.equal(task.who, 2);
    assert.equal(modeOf(team, 2), 'Holding');
  } finally {
    await team.close();
  }
});

test('T22 propose reaches the worker as Want: the worker holds, and its Granted reaches the next transcript', { timeout: SLOW }, async () => {
  const { team } = await run('T22-propose');
  try {
    assert.equal(modeOf(team, 1), 'Holding');
    assert.ok(team.asked(1).some((q) => asText(q).includes('Granted')), 'no Granted line in slot 1\'s later transcripts');
  } finally {
    await team.close();
  }
});

test('T22 claim reaches the worker as Want: the worker is refused, back to Idle, and its Refused reaches the next transcript', { timeout: SLOW }, async () => {
  const { team } = await run('T12-claim-refused');
  try {
    assert.equal(modeOf(team, 2), 'Idle');
    assert.ok(team.asked(2).some((q) => asText(q).includes('Refused')), 'no Refused line in slot 2\'s later transcripts');
  } finally {
    await team.close();
  }
});

test('T22 drop reaches the worker as Drop: the worker is Idle, with no event line required', { timeout: SLOW }, async () => {
  const { team } = await run('T13-drop-claim');
  try {
    assert.equal(modeOf(team, 1), 'Idle');
  } finally {
    await team.close();
  }
});

test('T22 submit reaches the worker as Submit: the Merged event reaches a later transcript', { timeout: SLOW }, async () => {
  const { team } = await run('T22-submit');
  try {
    assert.ok(team.asked(1).some((q) => asText(q).includes('Merged')), 'no Merged line in slot 1\'s later transcripts');
  } finally {
    await team.close();
  }
});

test('T22 retire reaches the worker as Retire: the session ends, and its worker is Gone', { timeout: SLOW }, async () => {
  const { team, last } = await run('T22-retire');
  try {
    assert.equal(last.sessions[1][0].why, 'Retired');
    assert.equal(modeOf(team, 1), 'Gone');
  } finally {
    await team.close();
  }
});

test('T29 two slots claim sub-task 1 in one drive: exactly one is granted, in 20 runs', { timeout: 30 * 60 * 1000 }, async () => {
  // SPEC reading: the slot order cannot be reversed through the host's options (C16),
  // so every run has the same drive order; the 20 runs check that no run grants both.
  for (let i = 0; i < 20; i++) {
    const { team } = await run('T29-two-claims');
    try {
      const holding = [2, 3].filter((s) => modeOf(team, s) === 'Holding');
      assert.equal(holding.length, 1, `run ${i}: ${holding.length} slots hold sub-task 1`);
      assert.equal(team.state(team.tasks()[0]).who, holding[0], `run ${i}: holder mismatch`);
    } finally {
      await team.close();
    }
  }
});

test('T37 halt(1) while slot 1 holds: its worker retires, and the sub-task is Open at once', { timeout: SLOW }, async () => {
  const { team } = await run('T37-halt');
  try {
    assert.equal(team.state(team.tasks()[0]).st, 'Held');
    await team.halt(1);
    assert.equal(team.state(team.tasks()[0]).st, 'Open');
    assert.equal(team.state(team.tasks()[0]).who, 0);
    assert.equal(modeOf(team, 1), 'Gone');
    assert.equal(team.state(team.sessions(1)[0]).why, 'Halted');
  } finally {
    await team.close();
  }
});

test('T38 a claim naming no sub-task fails, and slot 1\'s worker stays Idle', { timeout: SLOW }, async () => {
  const { team } = await run('T38-unknown-claim');
  try {
    assert.equal(team.tasks().length, 0);
    assert.equal(modeOf(team, 1), 'Idle');
  } finally {
    await team.close();
  }
});

test('T38 a claim of an ended sub-task fails, and the worker stays Idle', { timeout: SLOW }, async () => {
  const { team } = await run('T38-ended-claim');
  try {
    const id = team.tasks()[0];
    assert.equal(team.state(id).st, 'Merged', 'the sub-task did not end merged first');
    // Slot 2's first call is an escalated command; approve it, then its claim runs.
    await team.approve();
    await team.drive();
    assert.equal(team.state(id).st, 'Merged');
    assert.equal(modeOf(team, 2), 'Idle');
  } finally {
    await team.close();
  }
});
