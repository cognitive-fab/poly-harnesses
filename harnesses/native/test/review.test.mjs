// C16 tests T24, T25, T26 and T28: the review, the person's signature and the next session's prefix.
//
// Assumed shapes (C14 does not fix them): reviewState() returns { st, entry }; drive() returns review as
// { st, entry } or null; table(name) returns texts. A rejected sign() may throw or resolve; the test reads
// the review's state either way. startNext's session takes the answers that follow those the first session
// used (N3): the answer lists below are [read, read, final] for the first session, then a final for the next.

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
const TASK_TWO = 'Second task';
const FILES = { 'notes.txt': 'hello from the notes' };
const READ = { kind: 'tool', call: { tool: 'read', path: 'notes.txt' } };
const FINAL = { kind: 'final' };
const THREE_TURNS = [READ, READ, FINAL];
const DRAFT = 'Draft skill: always cite the file.';
const SKILL = { judge: 'SaveSkill', draft: DRAFT };

test('T24 a session of three turns that ends Done starts a review; with SaveSkill and a draft the review is Proposed, the draft is in proposals, and active is empty', { timeout: SESSION_TIMEOUT }, async () => {
  const host = await loadHost();
  const h = await host.openHarness('native', { files: FILES, answers: THREE_TURNS, reviewAnswers: SKILL });
  try {
    await h.start(TASK);
    const r = await h.drive();
    assert.equal(r.mode, 'Done');
    assert.ok(r.review, 'no review was started');
    assert.equal(r.review.st, 'Proposed');
    assert.equal(r.review.entry, 'Skill');
    assert.ok((await h.table('proposals')).some((t) => t.includes(DRAFT)), 'the draft is not in proposals');
    assert.deepEqual(await h.table('active'), []);
  } finally {
    await h.close();
  }
});

test('T25 sign("agent") and sign("none") are rejected; sign("person") publishes; reject("Wrong", "person") rejects and leaves active empty', { timeout: SESSION_TIMEOUT }, async (t) => {
  const host = await loadHost();

  await t.test('T25 sign by an agent or none is rejected, and the review stays Proposed', async () => {
    const h = await host.openHarness('native', { files: FILES, answers: THREE_TURNS, reviewAnswers: SKILL });
    try {
      await h.start(TASK);
      await h.drive();
      for (const by of ['agent', 'none']) {
        await h.sign(by).catch(() => undefined);
        assert.equal((await h.reviewState()).st, 'Proposed', `sign("${by}") moved the review`);
      }
      assert.deepEqual(await h.table('active'), []);
    } finally {
      await h.close();
    }
  });

  await t.test('T25 sign("person") publishes the draft: Signed, and active holds it', async () => {
    const h = await host.openHarness('native', { files: FILES, answers: THREE_TURNS, reviewAnswers: SKILL });
    try {
      await h.start(TASK);
      await h.drive();
      await h.sign('person');
      await h.drive();
      assert.equal((await h.reviewState()).st, 'Signed');
      assert.ok((await h.table('active')).some((t) => t.includes(DRAFT)), 'the draft is not in active');
    } finally {
      await h.close();
    }
  });

  await t.test('T25 reject("Wrong", "person") rejects, and active stays empty', async () => {
    const h = await host.openHarness('native', { files: FILES, answers: THREE_TURNS, reviewAnswers: SKILL });
    try {
      await h.start(TASK);
      await h.drive();
      await h.reject('Wrong', 'person');
      await h.drive();
      assert.equal((await h.reviewState()).st, 'Rejected');
      assert.deepEqual(await h.table('active'), []);
    } finally {
      await h.close();
    }
  });
});

test('T26 after a signed entry the next session\'s prefix holds it under its heading; after a rejected or unsigned one it does not', { timeout: SESSION_TIMEOUT }, async (t) => {
  const host = await loadHost();
  const answers = [READ, READ, FINAL, FINAL];

  await t.test('T26 after sign("person"), the next session\'s prefix holds the entry under ## Skill', async () => {
    const h = await host.openHarness('native', { files: FILES, answers, reviewAnswers: SKILL });
    try {
      await h.start(TASK);
      await h.drive();
      await h.sign('person');
      await h.drive();
      await h.startNext(TASK_TWO);
      await h.drive();
      const q = h.asked.find((x) => x.task === TASK_TWO);
      assert.ok(q, 'the second session asked nothing');
      const at = q.prefix.indexOf('## Skill');
      assert.ok(at >= 0, 'the prefix has no ## Skill heading');
      assert.ok(q.prefix.indexOf(DRAFT) > at, 'the entry is not under its heading');
    } finally {
      await h.close();
    }
  });

  await t.test('T26 after reject("Wrong", "person"), the next session\'s prefix does not hold the entry', async () => {
    const h = await host.openHarness('native', { files: FILES, answers, reviewAnswers: SKILL });
    try {
      await h.start(TASK);
      await h.drive();
      await h.reject('Wrong', 'person');
      await h.drive();
      await h.startNext(TASK_TWO);
      await h.drive();
      const q = h.asked.find((x) => x.task === TASK_TWO);
      assert.ok(q, 'the second session asked nothing');
      assert.ok(!q.prefix.includes(DRAFT), 'the rejected entry is in the prefix');
    } finally {
      await h.close();
    }
  });

  await t.test('T26 after no signature (the review still Proposed), the next session\'s prefix does not hold the entry', async () => {
    const h = await host.openHarness('native', { files: FILES, answers, reviewAnswers: SKILL });
    try {
      await h.start(TASK);
      await h.drive();
      await h.startNext(TASK_TWO);
      await h.drive();
      const q = h.asked.find((x) => x.task === TASK_TWO);
      assert.ok(q, 'the second session asked nothing');
      assert.ok(!q.prefix.includes(DRAFT), 'the unsigned entry is in the prefix');
    } finally {
      await h.close();
    }
  });
});

test('T28 a judge that fails ends the review Nothing; a judge that abstains waits for a person, then after expire() ends Nothing; nothing is proposed', { timeout: SESSION_TIMEOUT }, async (t) => {
  const host = await loadHost();

  await t.test('T28 a judge answering fail: the review ends Nothing, and nothing is proposed', async () => {
    const h = await host.openHarness('native', { files: FILES, answers: THREE_TURNS, reviewAnswers: { judge: { kind: 'fail' } } });
    try {
      await h.start(TASK);
      const r = await h.drive();
      assert.equal(r.review.st, 'Nothing');
      assert.deepEqual(await h.table('proposals'), []);
    } finally {
      await h.close();
    }
  });

  await t.test('T28 a judge answering abstain: the review waits in Judging, then ends Nothing after expire()', async () => {
    const h = await host.openHarness('native', { files: FILES, answers: THREE_TURNS, reviewAnswers: { judge: { kind: 'abstain' } } });
    try {
      await h.start(TASK);
      await h.drive();
      assert.equal((await h.reviewState()).st, 'Judging', 'the review did not wait for a person');
      await h.expire();
      await h.drive();
      assert.equal((await h.reviewState()).st, 'Nothing');
      assert.deepEqual(await h.table('proposals'), []);
    } finally {
      await h.close();
    }
  });
});
