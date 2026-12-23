// C16 tests T7, T13, T14, T15, T16 and T19: one session's answers, bounds, prefix, secrets and transcript.
//
// Assumed shapes (C14 does not fix them): state() and drive() return objects with mode, why and turns;
// verdicts() is a list of { kind, outcome, reason }, outcome being "allowed", "escalated", "approved" or
// "denied"; asked is a list of { decision, prefix, task, transcript, turn }; table(name) and files() are
// read as the SPEC says. Per N3, an escalated verdict of an abstention has reason "abstained" (T13 asserts it).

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
const FILES = { 'notes.txt': 'hello from the notes' };
const READ = { kind: 'tool', call: { tool: 'read', path: 'notes.txt' } };
const FINAL = { kind: 'final' };
const FULL = { input: 20000, output: 2000 }; // full limits: reserves 0.09 USD of the session's 0.25
const READ_FULL = { ...READ, usage: FULL };
const SECRET = 'Synthetic-Secret-Value-4711';

async function withSession(host, options, body) {
  const h = await host.openHarness('native', { files: FILES, ...options });
  try {
    await h.start(TASK);
    return await body(h);
  } finally {
    await h.close();
  }
}

const waits = (r) => (Array.isArray(r.waiting) ? r.waiting.length > 0 : Boolean(r.waiting));
// N4: the session's own questions are those whose decision is the session's agent. The SPEC does not fix
// the form of the decision field (`agent` or `decision.agent`), so this accepts either. The child's
// decision is also named agent; no test here spawns a child, so that case does not arise.
const isOwnQuestion = (q) => /(^|\.)agent$/.test(String(q.decision ?? ''));

test('T7 the answer\'s kind is read right: final, garbled, fail, cut-off then final, and two cut-offs', { timeout: SESSION_TIMEOUT }, async (t) => {
  const host = await loadHost();

  await t.test('T7 final ends Done, Final, on one turn, and runs nothing', async () => {
    await withSession(host, { answers: [FINAL] }, async (h) => {
      const r = await h.drive();
      assert.equal(r.mode, 'Done');
      assert.equal(r.why, 'Final');
      assert.equal(r.turns, 1);
      assert.deepEqual(h.toolRuns, []);
    });
  });

  await t.test('T7 garbled ends Stopped, Unreadable', async () => {
    await withSession(host, { answers: [{ kind: 'garbled' }] }, async (h) => {
      const r = await h.drive();
      assert.equal(r.mode, 'Stopped');
      assert.equal(r.why, 'Unreadable');
    });
  });

  await t.test('T7 fail ends Stopped, NoAnswer', async () => {
    await withSession(host, { answers: [{ kind: 'fail' }] }, async (h) => {
      const r = await h.drive();
      assert.equal(r.mode, 'Stopped');
      assert.equal(r.why, 'NoAnswer');
    });
  });

  await t.test('T7 cut-off then final: Done in two turns, nothing classified, and the second question ends with the continue line', async () => {
    await withSession(host, { answers: [{ kind: 'cutoff' }, FINAL] }, async (h) => {
      const r = await h.drive();
      assert.equal(r.mode, 'Done');
      assert.equal(r.why, 'Final');
      assert.equal(r.turns, 2);
      assert.equal((await h.verdicts()).filter((v) => v.kind === 'tool.classify').length, 0);
      assert.deepEqual(h.toolRuns, []);
      assert.ok(h.asked.length >= 2, 'the re-prompt was not asked');
      assert.ok(h.asked[1].transcript.trimEnd().endsWith('Continue from where you stopped.'));
    });
  });

  await t.test('T7 two cut-offs: Stopped, Cutoff', async () => {
    await withSession(host, { answers: [{ kind: 'cutoff' }, { kind: 'cutoff' }] }, async (h) => {
      const r = await h.drive();
      assert.equal(r.mode, 'Stopped');
      assert.equal(r.why, 'Cutoff');
    });
  });
});

test('T13 an abstention is escalated to a person; after expire() and drive() the session is Stopped, Abstained, and nothing ran', { timeout: SESSION_TIMEOUT }, async () => {
  const host = await loadHost();
  await withSession(host, { answers: [{ kind: 'abstain' }] }, async (h) => {
    const first = await h.drive();
    assert.ok(waits(first), 'the session does not wait for a person');
    const verdicts = await h.verdicts();
    const escalated = verdicts.find((v) => v.outcome === 'escalated');
    assert.ok(escalated, 'no escalated verdict for the abstention');
    assert.equal(escalated.reason, 'abstained', 'the runtime\'s escalation of an abstention is not reason abstained (N3)');

    await h.expire();
    const r = await h.drive();
    assert.equal(r.mode, 'Stopped');
    assert.equal(r.why, 'Abstained');
    assert.deepEqual(h.toolRuns, []);
  });
});

test('T14 tool answers on every turn stop at Bound after four calls; full-limit answers are refused by the budget at the third call', { timeout: SESSION_TIMEOUT }, async (t) => {
  const host = await loadHost();

  await t.test('T14 four tool answers: Stopped, Bound, four turns', async () => {
    await withSession(host, { answers: [READ, READ, READ, READ] }, async (h) => {
      const r = await h.drive();
      assert.equal(r.mode, 'Stopped');
      assert.equal(r.why, 'Bound');
      assert.equal(r.turns, 4);
      assert.equal(h.asked.length, 4);
    });
  });

  await t.test('T14 full-limit answers: the third call is refused by the budget, and the session is Stopped, NoAnswer', async () => {
    await withSession(host, { answers: [READ_FULL, READ_FULL, READ_FULL] }, async (h) => {
      const r = await h.drive();
      assert.equal(r.mode, 'Stopped');
      assert.equal(r.why, 'NoAnswer');
      const denied = (await h.verdicts()).find((v) => v.outcome === 'denied' && /budget/.test(String(v.reason)));
      assert.ok(denied, 'no call was denied by the budget');
    });
  });
});

test('T15 over three turns, every session question\'s prefix is the same text, and equals context.prefix', { timeout: SESSION_TIMEOUT }, async () => {
  const host = await loadHost();
  await withSession(host, { answers: [READ, READ, FINAL] }, async (h) => {
    const r = await h.drive();
    assert.equal(r.mode, 'Done');
    // The review's judge is asked after the session ends, so asked holds four questions; only three are the session's.
    const own = h.asked.filter(isOwnQuestion);
    assert.equal(own.length, 3, 'the session did not ask three questions of its own');
    for (const [i, q] of own.entries()) {
      assert.equal(q.prefix, h.context.prefix, `question ${i + 1} has a different prefix`);
    }
  });
});

test('T16 no question holds a known secret, when a file the session reads holds one', { timeout: SESSION_TIMEOUT }, async () => {
  const host = await loadHost();
  await withSession(host, {
    answers: [READ, FINAL],
    files: { 'notes.txt': `token = ${SECRET}` },
    secrets: [SECRET],
  }, async (h) => {
    const r = await h.drive();
    assert.equal(r.mode, 'Done');
    assert.ok(h.asked.length >= 2);
    for (const [i, q] of h.asked.entries()) {
      for (const field of ['prefix', 'task', 'transcript']) {
        assert.ok(!String(q[field] ?? '').includes(SECRET), `question ${i + 1} holds the secret in ${field}`);
      }
    }
  });
});

test('T19 a read of a file with a secret: transcript has [redacted], redacted holds the original; a clean file is kept as it is', { timeout: SESSION_TIMEOUT }, async (t) => {
  const host = await loadHost();

  await t.test('T19 a secret in the read file is redacted in the transcript and kept in redacted', async () => {
    await withSession(host, {
      answers: [READ, FINAL],
      files: { 'notes.txt': `token = ${SECRET}` },
      secrets: [SECRET],
    }, async (h) => {
      const r = await h.drive();
      assert.equal(r.mode, 'Done');
      const transcript = (await h.table('transcript')).join('\n');
      const redacted = (await h.table('redacted')).join('\n');
      assert.ok(transcript.includes('[redacted]'), 'the transcript has no [redacted]');
      assert.ok(!transcript.includes(SECRET), 'the transcript holds the secret');
      assert.ok(redacted.includes(SECRET), 'redacted does not hold the original');
      assert.ok(!String(h.asked[1]?.transcript ?? '').includes(SECRET), 'the next question holds the secret');
    });
  });

  await t.test('T19 a clean file is kept in the transcript as it is, with no [redacted]', async () => {
    await withSession(host, {
      answers: [READ, FINAL],
      files: { 'notes.txt': 'plain notes text' },
      secrets: [SECRET],
    }, async (h) => {
      const r = await h.drive();
      assert.equal(r.mode, 'Done');
      const transcript = (await h.table('transcript')).join('\n');
      assert.ok(transcript.includes('plain notes text'), 'the clean text is not in the transcript');
      assert.ok(!transcript.includes('[redacted]'), 'a clean text was redacted');
    });
  });
});
