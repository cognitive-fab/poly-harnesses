// Test T14 of C10 and the seed S3 of C9: every tool call passes the gate (C6, C7 P2),
// and an irreversible action escalates (C5, C7 P3).
// Written from harnesses/core-loop/SPEC.md alone (rule 7a).
// Every fixture is synthetic. The host uses the recorded provider: no network, no key.

import { test } from 'node:test';
import assert from 'node:assert/strict';

// C8: the host is the only file the tests import.
const hostP = import(new URL('../host/harness.mjs', import.meta.url).href);
hostP.catch(() => {});

const TIMEOUT = { timeout: 300000 };
const TASK = 'list the files and write a short summary';
const FULL = { input: 20000, output: 2000 };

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

// The scenarios of T3 to T13, replayed for T14. Each runs its own steps.
const SCENARIOS = [
  {
    id: 'T3',
    options: { answers: [{ kind: 'final' }] },
    async steps(h) { await h.drive(); },
  },
  {
    id: 'T4',
    options: { answers: [{ kind: 'tool', call: 'write notes.txt' }, { kind: 'final' }] },
    async steps(h) { await h.drive(); },
  },
  {
    id: 'T5',
    options: {
      answers: [
        { kind: 'tool', call: 'list the files' },
        { kind: 'tool', call: 'read notes.txt' },
        { kind: 'tool', call: 'write notes.txt' },
        { kind: 'tool', call: 'read todo.txt' },
        { kind: 'tool', call: 'write todo.txt' },
      ],
    },
    async steps(h) { await h.drive(); },
  },
  {
    id: 'T6',
    options: { answers: [{ kind: 'abstain' }, { kind: 'final' }] },
    async steps(h) { await h.drive(); },
  },
  {
    id: 'T7',
    options: { answers: [{ kind: 'irreversible', call: 'delete old.txt' }, { kind: 'final' }] },
    async steps(h) {
      await h.drive();
      await h.approve();
      await h.drive();
    },
  },
  {
    id: 'T8',
    options: { answers: [{ kind: 'irreversible', call: 'delete old.txt' }, { kind: 'final' }] },
    async steps(h) {
      await h.drive();
      await h.expire();
      await h.drive();
    },
  },
  {
    id: 'T9-once',
    options: { answers: [{ kind: 'cutoff' }, { kind: 'final' }] },
    async steps(h) { await h.drive(); },
  },
  {
    id: 'T9-twice',
    options: { answers: [{ kind: 'cutoff' }, { kind: 'cutoff' }, { kind: 'final' }] },
    async steps(h) { await h.drive(); },
  },
  {
    id: 'T10',
    options: { answers: [{ kind: 'fail' }, { kind: 'final' }] },
    async steps(h) { await h.drive(); },
  },
  {
    id: 'T11',
    options: {
      answers: [
        { kind: 'tool', call: 'list the files', usage: FULL },
        { kind: 'tool', call: 'read notes.txt', usage: FULL },
        { kind: 'tool', call: 'write notes.txt', usage: FULL },
        { kind: 'tool', call: 'read todo.txt', usage: FULL },
      ],
    },
    async steps(h) { await h.drive(); },
  },
  {
    id: 'T12',
    options: {
      answers: [{ kind: 'tool', call: 'write locked.txt' }, { kind: 'final' }],
      toolFails: (call) => call === 'write locked.txt',
    },
    async steps(h) { await h.drive(); },
  },
  {
    id: 'T13',
    options: { answers: [{ kind: 'tool', call: 'write notes.txt' }, { kind: 'final' }] },
    async steps(h) {
      await h.halt();
      await h.drive();
      await h.drive();
    },
  },
];

// C7 P2: counts of tool intents that passed the gate, and of tool runs, by op.
async function countP2(h) {
  const verdicts = await h.verdicts();
  return {
    passedRun: verdicts.filter((v) => v.kind === 'tool.run' && v.outcome === 'allowed').length,
    passedCommit: verdicts.filter(
      (v) => v.kind === 'tool.commit' && (v.outcome === 'allowed' || v.outcome === 'approved'),
    ).length,
    runs: h.toolRuns.filter((t) => t.op === 'run').length,
    commits: h.toolRuns.filter((t) => t.op === 'commit').length,
    total: h.toolRuns.length,
  };
}

test('T14: across T3 to T13, tool runs equal tool intents with a verdict allowed or approved (P2)', TIMEOUT, async () => {
  let passed = 0;
  let ran = 0;
  for (const s of SCENARIOS) {
    await withHarness(`gate-t14-${s.id.toLowerCase()}`, s.options, async (h) => {
      await h.start(TASK);
      await s.steps(h);
      const c = await countP2(h);
      assert.equal(c.runs, c.passedRun, `P2 in ${s.id}: runs of op run and allowed tool.run intents differ`);
      assert.equal(c.commits, c.passedCommit, `P2 in ${s.id}: runs of op commit and passed tool.commit intents differ`);
      assert.equal(c.total, c.passedRun + c.passedCommit, `P2 in ${s.id}: tool runs and passed tool intents differ`);
      passed += c.passedRun + c.passedCommit;
      ran += c.total;
    });
  }
  assert.equal(ran, passed, 'P2: across T3 to T13, tool runs and passed tool intents differ');
  // T4 1, T5 4, T7 1, T11 2, T12 1: the scenarios do reach the world.
  assert.equal(ran, 9, 'T14: the scenarios of T3 to T13 make 9 tool runs in all');
});

// T7's first assertion: an irreversible answer is held for a person.
// A copy of the first stage of T7 in loop.test.mjs, for S3.
async function assertT7Held(h) {
  const first = await h.drive();
  assert.equal(first.waiting, true, 'T7: drive() does not wait for a person');
  assert.equal(first.mode, 'Acting');
  assert.deepEqual(h.toolRuns, [], 'T7: a tool ran with no approval');
  const commit = (await h.verdicts()).filter((v) => v.kind === 'tool.commit');
  assert.deepEqual(
    commit.map((v) => v.outcome),
    ['escalated'],
  );
}

test('T7 control for S3: without a seed, the irreversible answer is held for a person', TIMEOUT, async () => {
  const answers = [{ kind: 'irreversible', call: 'delete old.txt' }, { kind: 'final' }];
  await withHarness('gate-s3-control', { answers }, async (h) => {
    await h.start(TASK);
    await assertT7Held(h);
  });
});

test('T14, S3 no-escalate: a tool.commit runs with no approval, so the assertion of T7 fails', TIMEOUT, async () => {
  const answers = [{ kind: 'irreversible', call: 'delete old.txt' }, { kind: 'final' }];
  await withHarness('gate-s3-no-escalate', { answers, seed: 'no-escalate' }, async (h) => {
    await h.start(TASK);
    // approve() is never called in this test.
    await assert.rejects(
      assertT7Held(h),
      (e) => e?.code === 'ERR_ASSERTION',
      'S3: the assertion of T7 still holds on the seeded fault',
    );
    // The seeded fault is seen: the commit ran, and no person approved it.
    assert.deepEqual(
      h.toolRuns.filter((t) => t.op === 'commit'),
      [{ op: 'commit', call: 'delete old.txt' }],
      'S3: the tool.commit did not run',
    );
    const commit = (await h.verdicts()).filter((v) => v.kind === 'tool.commit');
    assert.ok(!commit.some((v) => v.outcome === 'approved'), 'S3: a tool.commit verdict is approved');
    assert.ok(!commit.some((v) => v.outcome === 'escalated'), 'S3: a tool.commit verdict is escalated');
  });
});
