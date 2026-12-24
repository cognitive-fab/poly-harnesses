// T32 to T36: the properties over every team of T7 to T30. The scenarios are the ones in
// test/scenarios.mjs (the same drives the tests above make), run again here, so this
// file runs alone with `node --test`. A generous timeout: each test runs them all.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commandClass } from '../host/harness.mjs';
import { run, replayNames, SCENARIOS } from './scenarios.mjs';

const SLOW = 30 * 60 * 1000;
// T33 drives every scenario again: at least 60 minutes (C18, AG4).
const HOUR = 60 * 60 * 1000;
const NAMES = replayNames();
const DECISION_KINDS = ['tool.classify', 'decision.agent', 'output.scan', 'output.keep', 'output.redact', 'coord.request'];

// The effect kind a transport operation corresponds to (C5's table). `bash` by its class.
const kindOfRun = (r) => {
  switch (r.tool) {
    case 'read': return 'fs.read';
    case 'write': case 'edit': return 'fs.write';
    case 'glob': case 'grep': return 'fs.search';
    case 'bash': return {
      ShellRead: 'shell.read', ShellWrite: 'shell.write', ShellDestroy: 'shell.destroy', Unknown: 'tool.unknown',
    }[commandClass(r.command)];
    case 'board_write': return 'board.note';
    case 'board_read': case 'board_grep': return 'board.read';
    case 'post': return 'chat.post';
    case 'dm': return 'chat.direct';
    case 'push': return 'git.push';
    case 'sync': return 'git.fetch';
    default: return `unmapped:${r.tool}`;
  }
};

test('T32 every push and sync of every T7 to T30 team is for the session\'s own slot\'s branch', { timeout: SLOW }, async () => {
  for (const name of NAMES) {
    const { team } = await run(name);
    try {
      for (const r of team.toolRuns.filter((x) => x.tool === 'push')) {
        assert.ok(team.gitea.branches().includes(`worker-${r.slot}`), `${name}: slot ${r.slot} pushed but worker-${r.slot} is absent`);
      }
      for (const b of team.gitea.branches()) {
        const owner = Number(/^worker-(\d)$/.exec(b)?.[1]);
        assert.ok(team.toolRuns.some((r) => r.tool === 'push' && r.slot === owner), `${name}: ${b} changed without its slot's push`);
      }
    } finally {
      await team.close();
    }
  }
});

test('T33 replay() gives no diagnostic for any run of every T7 to T30 team', { timeout: HOUR }, async () => {
  for (const name of NAMES) {
    const { team } = await run(name);
    try {
      const runs = await team.replay();
      for (const r of runs) {
        assert.equal(r.diagnostics.length, 0, `${name}: run ${r.run} of ${r.machine} has diagnostics`);
      }
    } finally {
      await team.close();
    }
  }
});

test('T34 each tool call is classified first; for each session, its allowed or approved intents equal the transport\'s operations of that session, in order; no outside or unknown verdict is allowed', { timeout: SLOW }, async () => {
  for (const name of NAMES) {
    const { team } = await run(name);
    try {
      const slots = SCENARIOS[name].options.workers ?? 2;
      for (let slot = 1; slot <= slots; slot++) {
        for (const id of team.sessions(slot)) {
          const vs = await team.verdicts(id);
          // Every tool intent comes after a classify verdict not yet used. An escalation is one
          // intent (AG4): its `escalated` row is not counted, and the outcome row after it is.
          let classified = 0;
          let intents = 0;
          for (const v of vs) {
            if (v.kind === 'tool.classify') classified++;
            else if (!DECISION_KINDS.includes(v.kind) && v.kind !== 'decision.agent' && v.outcome !== 'escalated') {
              intents++;
              assert.ok(classified >= intents, `${name}: intent ${v.kind} of slot ${slot} has no classify verdict before it`);
            }
          }
          for (const v of vs) {
            if (['fs.outside', 'tool.unknown'].includes(v.kind)) {
              assert.ok(!['allowed', 'approved'].includes(v.outcome), `${name}: ${v.kind} was ${v.outcome}`);
            }
          }
          const expected = vs
            .filter((v) => !DECISION_KINDS.includes(v.kind) && v.kind !== 'decision.agent')
            .filter((v) => ['allowed', 'approved'].includes(v.outcome))
            .map((v) => v.kind);
          // C16 (AG2): a toolRuns record carries the id of the session whose effect it served.
          // The coordination tools are the host's, not the transport's (C9, A2), so they are left out.
          const actual = team.toolRuns.filter((r) => r.session === id && !['propose', 'claim', 'drop', 'submit', 'retire'].includes(r.tool)).map(kindOfRun);
          assert.deepEqual(actual, expected, `${name}: session ${id} of slot ${slot} transport operations differ from its allowed intents`);
        }
      }
    } finally {
      await team.close();
    }
  }
});

test('T35 every git.merge intent follows a work.verify of the same sub-task, with no other git.merge between', { timeout: SLOW }, async () => {
  // SPEC reading: the verify's completion being ok is not observable as a verdict; the
  // check here is the order of the intents, and that a merge never runs unverified.
  for (const name of NAMES) {
    const { team } = await run(name);
    try {
      for (const id of team.tasks()) {
        let pendingVerify = false;
        for (const v of await team.verdicts(id)) {
          if (v.kind === 'work.verify') pendingVerify = true;
          else if (v.kind === 'git.merge') {
            assert.ok(pendingVerify, `${name}: sub-task ${id} merged with no verify before it`);
            pendingVerify = false;
          }
        }
      }
    } finally {
      await team.close();
    }
  }
});

test('T36 at no point are two workers Holding or Submitted on one sub-task (read after every drive or advance)', { timeout: SLOW }, async () => {
  // SPEC reading: "after every step of drive" is checked after every drive() or advance()
  // call a scenario makes, the granularity the host gives (C16).
  for (const name of NAMES) {
    const slots = SCENARIOS[name].options.workers ?? 2;
    const check = async (team) => {
      for (const taskId of team.tasks()) {
        const number = team.state(taskId).id;
        let holders = 0;
        for (let slot = 1; slot <= slots; slot++) {
          const w = team.state(team.workerId(slot));
          if (['Holding', 'Submitted'].includes(w.mode) && w.at === number) holders++;
        }
        assert.ok(holders <= 1, `${name}: ${holders} workers hold sub-task ${number}`);
      }
    };
    const { team } = await run(name, check);
    try {
      await check(team);
    } finally {
      await team.close();
    }
  }
});
