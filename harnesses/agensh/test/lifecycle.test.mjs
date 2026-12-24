// T24, T25, T26, T30, T31: the lease, the deadline, replacement, the team cap and the
// signature (C6, C7, A6, A7, C12, C16, R21, R24, R33, R43). Fixtures only.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openTeam } from '../host/harness.mjs';
import { run, asText, HOUR } from './scenarios.mjs';

// A team is opened (T31 admits again), so the limit allows an admission of 15 minutes (C18, AG4).
const SLOW = 30 * 60 * 1000;
const LEASE = HOUR; // the build's constant (C6, C16)
const DEADLINE = 6 * HOUR; // the build's constant (C6, C16)
const modeOf = (team, slot) => team.state(team.workerId(slot)).mode;

test('T24 an expired lease reopens the sub-task after the holder releases; the session still waits for the person', { timeout: SLOW }, async () => {
  const { team } = await run('T24-lease');
  try {
    await team.advance(LEASE);
    const task = team.state(team.tasks()[0]);
    assert.equal(task.st, 'Open');
    assert.equal(task.who, 0);
    assert.equal(modeOf(team, 1), 'Idle', 'the holder did not release');
    const session = team.state(team.sessions(1)[0]);
    assert.ok(!['Done', 'Stopped'].includes(session.mode), 'the session ended while it waited for the person');
    // Approving lets the session go on; its next transcript holds the Revoked line (C7).
    await team.approve();
    await team.drive();
    assert.ok(asText(team.asked(1)[2]).includes('Revoked'), 'slot 1\'s next transcript does not hold Revoked');
  } finally {
    await team.close();
  }
});

test('T24 a drop releases at once, with no clock advance', { timeout: SLOW }, async () => {
  const { team } = await run('T24-drop');
  try {
    assert.equal(team.state(team.tasks()[0]).st, 'Open');
    assert.equal(team.state(team.tasks()[0]).who, 0);
  } finally {
    await team.close();
  }
});

test('T24 a retire releases at once, with no clock advance', { timeout: SLOW }, async () => {
  const { team } = await run('T24-drop-or-retire');
  try {
    assert.equal(team.state(team.tasks()[0]).st, 'Open');
    assert.equal(team.state(team.tasks()[0]).who, 0);
  } finally {
    await team.close();
  }
});

test('T25 after the deadline every sub-task is ended; the one held is Unfinished, the merged one stays Merged', { timeout: SLOW }, async () => {
  const { team } = await run('T25-deadline');
  try {
    const [held, merged] = team.tasks().map((id) => team.state(id));
    assert.ok(['Merged', 'Failed', 'Unfinished'].includes(held.st));
    assert.equal(held.st, 'Unfinished');
    assert.equal(held.who, 0);
    assert.equal(merged.st, 'Merged');
    team.tasks().forEach((id) => assert.ok(['Merged', 'Failed', 'Unfinished'].includes(team.state(id).st)));
  } finally {
    await team.close();
  }
});

test('T25 a check running when the deadline fires ends Unfinished, whatever its result, and no merge is emitted', { skip: 'The host API cannot hold a verify mid-run: verify completes inside a drive, and advance() fires the deadline only between drives (C16). A gap in the test host.' }, () => {});

test('T25 a merge running when the deadline fires lands Merged or ends Unfinished, and the export waits for it', { skip: 'The host API cannot hold a merge mid-run: merge completes inside a drive, and advance() fires the deadline only between drives (C16). A gap in the test host (A14 is not observable).' }, () => {});

test('T26 a retired slot gets a new session whose first question holds the old generation\'s notes', { timeout: SLOW }, async () => {
  const { team } = await run('T26-replace');
  try {
    assert.equal(team.sessions(1).length, 2, 'no second generation started');
    // Slot 1's questions: generation 1 asked two (turns 1 and 2), so generation 2's first is index 2.
    assert.ok(asText(team.asked(1)[2].task).includes('old-gen-note'), 'the new session\'s snapshot lacks the old note');
  } finally {
    await team.close();
  }
});

test('T26 with less than 15 minutes left, no new session starts after a retirement', { timeout: SLOW }, async () => {
  const { team } = await run('T26-late');
  try {
    assert.equal(team.sessions(1).length, 1, 'a new session started in the last 15 minutes');
  } finally {
    await team.close();
  }
});

test('T30 with a 0.2 USD team cap, the host stops the run when the meter passes it; no question is asked after', { timeout: SLOW }, async () => {
  const { team } = await run('T30-cap');
  try {
    // SPEC reading: C16 says meter() gives the spend in USD and whether the cap stopped the
    // run, without naming the fields; `usd` and `stopped` are assumed here for step c.
    const m = team.meter();
    assert.ok(m.usd >= 0.2, `spend ${m.usd} did not pass the cap`);
    assert.equal(m.stopped, true, 'meter() does not say the cap stopped the run');
    const before = team.asked(1).length + team.asked(2).length;
    await team.drive();
    assert.equal(team.asked(1).length + team.asked(2).length, before, 'a question was asked after the cap');
  } finally {
    await team.close();
  }
});

test('T31 with sign false, openTeam rejects with PL6409', { timeout: SLOW }, async () => {
  await assert.rejects(openTeam({ sign: false }), /PL6409/);
});
