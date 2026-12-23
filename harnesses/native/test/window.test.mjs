// C16 tests T29 and T30: the window, driven by the host through windows and summaries (C10, C14).
//
// Assumed shapes (C14 does not fix them): windowState() returns { st, compactions }; a question's
// decision name contains "summar" when it is the summarise decision (asked's decision field).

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
const isSummary = (q) => /summar/i.test(String(q.decision ?? ''));
// N4: the session's own questions are those whose decision is the session's agent. The SPEC does not fix
// the form of the decision field (`agent` or `decision.agent`), so this accepts either. No child is spawned here.
const isOwnQuestion = (q) => /(^|\.)agent$/.test(String(q.decision ?? ''));

test('T29 at the limit, the window summarises and compacts once; the session\'s next question is asked after the summary and begins with it', { timeout: SESSION_TIMEOUT }, async () => {
  const host = await loadHost();
  const h = await host.openHarness('native', {
    files: FILES,
    answers: [READ, FINAL],
    windows: [{ finished: true, size: 5, gain: 0 }],
    summaries: ['Summary of the first read.'],
  });
  try {
    await h.start(TASK);
    const r = await h.drive();
    assert.equal(r.mode, 'Done');
    assert.equal((await h.windowState()).compactions, 1, 'the window did not compact once');
    assert.equal(h.asked.filter(isSummary).length, 1, 'the summary was not asked once');
    // asked also holds the summary's question; the session's next question is the second of its own.
    const own = h.asked.filter(isOwnQuestion);
    assert.ok(own.length >= 2, 'the session\'s second question was not asked');
    assert.ok(h.asked.indexOf(own[1]) > h.asked.findIndex(isSummary), 'the session\'s second question came before the summary');
    assert.ok(own[1].transcript.trimStart().startsWith('Summary of the first read.'), 'the transcript does not begin with the summary');
  } finally {
    await h.close();
  }
});

test('T30 the window: below the limit with gain 1 no summary is asked; with gain 5 one is; at the limit with the summary failing the window is Overflowed and the session Halted', { timeout: SESSION_TIMEOUT }, async (t) => {
  const host = await loadHost();

  await t.test('T30 below the limit, finished, size 3, gain 1: no summary is asked', async () => {
    const h = await host.openHarness('native', {
      files: FILES,
      answers: [READ, FINAL],
      windows: [{ finished: true, size: 3, gain: 1 }],
    });
    try {
      await h.start(TASK);
      const r = await h.drive();
      assert.equal(r.mode, 'Done');
      assert.equal(h.asked.filter(isSummary).length, 0, 'a summary was asked');
      assert.equal((await h.windowState()).compactions, 0);
    } finally {
      await h.close();
    }
  });

  await t.test('T30 below the limit, finished, size 3, gain 5: one summary is asked and compacted', async () => {
    const h = await host.openHarness('native', {
      files: FILES,
      answers: [READ, FINAL],
      windows: [{ finished: true, size: 3, gain: 5 }],
      summaries: ['Short summary.'],
    });
    try {
      await h.start(TASK);
      await h.drive();
      assert.equal(h.asked.filter(isSummary).length, 1, 'no summary was asked');
      assert.equal((await h.windowState()).compactions, 1);
    } finally {
      await h.close();
    }
  });

  await t.test('T30 at the limit with the summary failing: the window is Overflowed and the session is Stopped, Halted', async () => {
    const h = await host.openHarness('native', {
      files: FILES,
      answers: [READ, FINAL],
      windows: [{ finished: true, size: 5, gain: 0 }],
      summaries: [{ kind: 'fail' }],
    });
    try {
      await h.start(TASK);
      const r = await h.drive();
      assert.equal(r.mode, 'Stopped');
      assert.equal(r.why, 'Halted');
      assert.equal((await h.windowState()).st, 'Overflowed');
    } finally {
      await h.close();
    }
  });
});
