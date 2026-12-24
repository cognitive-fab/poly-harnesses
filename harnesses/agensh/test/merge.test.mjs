// T23: verification and merge by the sub-task (C6, C9, R19, R20, R23). Fixtures only.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from './scenarios.mjs';

// A team is opened, so the limit allows an admission of 15 minutes (C18, AG4).
const SLOW = 30 * 60 * 1000;

test('T23 check pass: main holds worker-1\'s files, and one merge by sub-task 1 for slot 1 is recorded', { timeout: SLOW }, async () => {
  const { team } = await run('T23-pass');
  try {
    assert.equal(team.gitea.main()['a.c'], 'one', 'main lacks worker-1\'s file');
    const merges = team.gitea.merges();
    assert.equal(merges.length, 1);
    assert.equal(merges[0].branch, 'worker-1');
    // SPEC reading: C16 gives the merge entry's shape as { branch, base, by } without
    // saying what `by` holds; the test requires it to name sub-task 1 by its number.
    assert.match(String(merges[0].by), /1/);
    assert.equal(team.state(team.tasks()[0]).st, 'Merged');
  } finally {
    await team.close();
  }
});

test('T23 check fail: no merge, and a second failing submit ends sub-task 1 Failed', { timeout: SLOW }, async () => {
  const { team } = await run('T23-fail');
  try {
    assert.equal(team.gitea.merges().length, 0, 'a merge ran after a failed check');
    assert.equal(team.state(team.tasks()[0]).st, 'Failed');
    assert.equal(team.state(team.tasks()[0]).fails, 2);
    // SPEC reading: the intermediate "worker Holding again" after the first failure is
    // not observable through the listed API; the second failure's result is asserted.
  } finally {
    await team.close();
  }
});

test('T23 when main moves between verify and merge, the first merge fails and the sub-task is Held again', { skip: 'The host API cannot hold a verify between its check and its merge: verify and merge complete inside one drive, and no option or call makes a second sub-task land in between (C16). The case is a gap in the test host, not a passing test.' }, async () => {
  // Intended assertions, from T23: the scenario T23-moved gives two sub-tasks; the first
  // merge must fail when main moved, the sub-task must be Held again with fails 1, and
  // main must not hold the first branch's tree unless that tree was checked.
  const { team } = await run('T23-moved');
  try {
    const first = team.state(team.tasks()[0]);
    assert.equal(first.st, 'Held');
    assert.equal(first.fails, 1);
  } finally {
    await team.close();
  }
});
