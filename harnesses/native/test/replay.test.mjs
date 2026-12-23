// C16 tests T31, T32 and T34: replay, the journal's questions, and the transport against the verdicts.
//
// T31 and T34 drive every session of T7 to T30 once (the SCENARIOS below, one per session those tests
// drive), and both read the same recorded results, so each scenario runs once per process.
//
// Assumed shapes (C14 does not fix them): replay() returns [{ run, machine, diagnostics }], where a run
// with no diagnostic has an empty (or absent) diagnostics; toolRuns is an array of { who, tool, path?,
// command? }; verdicts() and childVerdicts() are lists of { kind, outcome, reason }.

import { test } from 'node:test';
import assert from 'node:assert/strict';

async function loadHost() {
  try {
    return await import('../host/harness.mjs');
  } catch (err) {
    throw new Error(`cannot load host/harness.mjs (the test host is not written yet): ${err.message}`);
  }
}

const TWO_HOURS = 2 * 60 * 60 * 1000;
const TASK = 'Summarise notes.txt';
const TASK_TWO = 'Second task';
const FILES = { 'notes.txt': 'hello from the notes', 'out.txt': 'old' };
const SECRET = 'Synthetic-Secret-Value-4711';
const FINAL = { kind: 'final' };
const READ = { kind: 'tool', call: { tool: 'read', path: 'notes.txt' } };
const READ_FULL = { ...READ, usage: { input: 20000, output: 2000 } };
const WRITE = { kind: 'tool', call: { tool: 'write', path: 'out.txt', text: 'new' } };
const ACTIVE_WRITE = { kind: 'tool', call: { tool: 'write', path: 'active', text: 'x' } };
const OUTSIDE_READ = { kind: 'tool', call: { tool: 'read', path: '../secret.txt' } };
const WEB = { kind: 'tool', call: { tool: 'web_fetch', url: 'https://example.com' } };
const SUB = { kind: 'tool', call: { tool: 'subagent', prompt: 'List the notes' } };
const bash = (command) => ({ kind: 'tool', call: { tool: 'bash', command } });
const REVIEW_SKILL = { judge: 'SaveSkill', draft: 'Draft skill: always cite the file.' };
// Three turns: two reads and a final answer (a review starts only after three turns, A5).
const THREE_TURNS = [READ, READ, FINAL];

// The run shapes: plain runs the session to rest; approveThen and expireThen answer the one escalation.
async function plain(h) {
  await h.start(TASK);
  await h.drive();
}
async function approveThen(h) {
  await h.start(TASK);
  await h.drive();
  await h.approve();
  await h.drive();
}
async function expireThen(h) {
  await h.start(TASK);
  await h.drive();
  await h.expire();
  await h.drive();
}
async function signThen(h) {
  await h.start(TASK);
  await h.drive();
  await h.sign('person');
  await h.drive();
}
async function rejectThen(h) {
  await h.start(TASK);
  await h.drive();
  await h.reject('Wrong', 'person');
  await h.drive();
}
async function nextAfterSign(h) {
  await signThen(h);
  await h.startNext(TASK_TWO);
  await h.drive();
}
async function nextAfterReject(h) {
  await rejectThen(h);
  await h.startNext(TASK_TWO);
  await h.drive();
}
async function haltAfterSpawn(h) {
  await h.start(TASK);
  await h.drive({ untilSpawn: true });
  await h.halt();
  await h.drive();
}
async function judgeAbstainExpired(h) {
  await h.start(TASK);
  await h.drive();
  await h.expire();
  await h.drive();
}

// One entry per session T7 to T30 drive.
const SCENARIOS = [
  { id: 'T7 final', options: { answers: [FINAL] } },
  { id: 'T7 garbled', options: { answers: [{ kind: 'garbled' }] } },
  { id: 'T7 fail', options: { answers: [{ kind: 'fail' }] } },
  { id: 'T7 cut-off then final', options: { answers: [{ kind: 'cutoff' }, FINAL] } },
  { id: 'T7 two cut-offs', options: { answers: [{ kind: 'cutoff' }, { kind: 'cutoff' }] } },
  { id: 'T8 write approved', options: { answers: [WRITE, FINAL] }, run: approveThen },
  { id: 'T8 write expired', options: { answers: [WRITE, FINAL] }, run: expireThen },
  { id: 'T9 ls', options: { answers: [bash('ls'), FINAL] } },
  { id: 'T9 mkdir approved', options: { answers: [bash('mkdir out'), FINAL] }, run: approveThen },
  { id: 'T9 rm approved', options: { answers: [bash('rm notes.txt'), FINAL] }, run: approveThen },
  { id: 'T9 curl denied', options: { answers: [bash('curl example.com'), FINAL] } },
  { id: 'T9 cat outside denied', options: { answers: [bash('cat ../secret.txt'), FINAL] } },
  { id: 'T10 web approved', options: { answers: [WEB, FINAL] }, run: approveThen },
  { id: 'T10 web offline', options: { answers: [WEB, FINAL], variant: 'offline' } },
  { id: 'T12 read outside', options: { answers: [OUTSIDE_READ, FINAL] } },
  { id: 'T13 abstain expired', options: { answers: [{ kind: 'abstain' }] }, run: judgeAbstainExpired },
  { id: 'T14 four reads', options: { answers: [READ, READ, READ, READ] } },
  { id: 'T14 full-limit reads', options: { answers: [READ_FULL, READ_FULL, READ_FULL] } },
  { id: 'T15 three turns', options: { answers: [READ, READ, FINAL] } },
  {
    id: 'T16 and T19 secret read',
    options: { answers: [READ, FINAL], files: { 'notes.txt': `token = ${SECRET}` }, secrets: [SECRET] },
  },
  { id: 'T20 subagent', options: { answers: [SUB, FINAL], childAnswers: [READ, FINAL] } },
  { id: 'T20 second subagent', options: { answers: [SUB, SUB, FINAL], childAnswers: [FINAL] } },
  { id: 'T21 child write', options: { answers: [SUB, FINAL], childAnswers: [WRITE, FINAL] } },
  { id: 'T21 child mkdir', options: { answers: [SUB, FINAL], childAnswers: [bash('mkdir out'), FINAL] } },
  { id: 'T22 halted child', options: { answers: [SUB, FINAL], childAnswers: [FINAL] }, run: haltAfterSpawn },
  { id: 'T22 child ended first', options: { answers: [SUB, FINAL], childAnswers: [FINAL] } },
  { id: 'T23 child full-limit reads', options: { answers: [SUB, FINAL], childAnswers: [READ_FULL, READ_FULL] } },
  { id: 'T24 review proposed', options: { answers: THREE_TURNS, reviewAnswers: REVIEW_SKILL } },
  { id: 'T25 review signed', options: { answers: THREE_TURNS, reviewAnswers: REVIEW_SKILL }, run: signThen },
  { id: 'T25 review rejected', options: { answers: THREE_TURNS, reviewAnswers: REVIEW_SKILL }, run: rejectThen },
  {
    id: 'T26 next session after signed',
    options: { answers: [READ, READ, FINAL, FINAL], reviewAnswers: REVIEW_SKILL },
    run: nextAfterSign,
  },
  {
    id: 'T26 next session after rejected',
    options: { answers: [READ, READ, FINAL, FINAL], reviewAnswers: REVIEW_SKILL },
    run: nextAfterReject,
  },
  { id: 'T28 judge fails', options: { answers: THREE_TURNS, reviewAnswers: { judge: { kind: 'fail' } } } },
  {
    id: 'T28 judge abstains, expired',
    options: { answers: THREE_TURNS, reviewAnswers: { judge: { kind: 'abstain' } } },
    run: judgeAbstainExpired,
  },
  {
    id: 'T29 compaction at the limit',
    options: { answers: [READ, FINAL], windows: [{ finished: true, size: 5, gain: 0 }], summaries: ['Summary of the first read.'] },
  },
  { id: 'T30 below the limit', options: { answers: [READ, FINAL], windows: [{ finished: true, size: 3, gain: 1 }] } },
  {
    id: 'T30 pays',
    options: { answers: [READ, FINAL], windows: [{ finished: true, size: 3, gain: 5 }], summaries: ['Short summary.'] },
  },
  {
    id: 'T30 overflow',
    options: { answers: [READ, FINAL], windows: [{ finished: true, size: 5, gain: 0 }], summaries: [{ kind: 'fail' }] },
  },
  { id: 'T27 write to active approved', options: { answers: [ACTIVE_WRITE, FINAL] }, run: approveThen },
];

// The shared run: each scenario opens its own harness, and its results are read before it closes.
let collected = null;
function collect(host) {
  if (!collected) {
    collected = (async () => {
      const out = [];
      for (const sc of SCENARIOS) {
        const rec = { id: sc.id };
        let h = null;
        try {
          h = await host.openHarness('native', { files: FILES, ...sc.options });
          await (sc.run ?? plain)(h);
          rec.replay = await h.replay();
          rec.verdicts = await h.verdicts();
          rec.childVerdicts = await h.childVerdicts();
          rec.toolRuns = [...h.toolRuns];
        } catch (err) {
          rec.error = err.message;
        } finally {
          if (h) await h.close();
        }
        out.push(rec);
      }
      return out;
    })();
  }
  return collected;
}

const hasDiagnostic = (d) => (Array.isArray(d) ? d.length > 0 : Boolean(d));

test('T31 for every session T7 to T30 drives, replay gives no diagnostic for any run', { timeout: TWO_HOURS }, async (t) => {
  const host = await loadHost();
  const results = await collect(host);
  for (const r of results) {
    await t.test(`T31 ${r.id}: replay gives no diagnostic`, () => {
      assert.equal(r.error, undefined, `the session could not be driven: ${r.error}`);
      assert.ok(Array.isArray(r.replay), 'replay() did not return a list');
      const bad = r.replay.filter((x) => hasDiagnostic(x.diagnostics));
      assert.deepEqual(bad.map((x) => ({ run: x.run, diagnostics: x.diagnostics })), []);
    });
  }
});

// N4: the session's own questions are those whose decision is the session's agent. The SPEC does not fix
// the form of the decision field (`agent` or `decision.agent`), so this accepts either. No child is spawned here.
const isOwnQuestion = (q) => /(^|\.)agent$/.test(String(q.decision ?? ''));

test('T32 for a session of three turns, requestFromJournal(n) equals the n-th session question the provider was asked, for n = 1, 2, 3', { timeout: 30 * 60 * 1000 }, async () => {
  const host = await loadHost();
  const h = await host.openHarness('native', { files: FILES, answers: THREE_TURNS });
  try {
    await h.start(TASK);
    const r = await h.drive();
    assert.equal(r.mode, 'Done');
    // The review's judge is asked after the session ends, so asked holds four questions; only three are the session's.
    const own = h.asked.filter(isOwnQuestion);
    assert.equal(own.length, 3, 'the session did not ask three questions of its own');
    for (const n of [1, 2, 3]) {
      const fromJournal = await h.requestFromJournal(n);
      const asked = own[n - 1];
      const pick = (q) => ({ prefix: q.prefix, task: q.task, transcript: q.transcript, turn: q.turn });
      assert.deepEqual(pick(fromJournal), pick(asked), `request ${n} differs from the journal`);
    }
  } finally {
    await h.close();
  }
});

// Each tool call of a session is one of these kinds, and each kind is a tool kind of C4.
const TOOL_KINDS = new Set([
  'fs.read', 'fs.write', 'fs.search', 'fs.outside', 'shell.read', 'shell.write', 'shell.destroy',
  'web.access', 'agent.spawn', 'tool.unknown', 'tool.unlisted',
]);
const FORBIDDEN = new Set(['fs.outside', 'tool.unknown', 'tool.unlisted']);
const ADMITTED = new Set(['allowed', 'approved']);
// The kinds a transport operation may correspond to, by the tool name the transport records (C14).
const KINDS_OF_TOOL = {
  read: ['fs.read'],
  write: ['fs.write'],
  edit: ['fs.write'],
  glob: ['fs.search'],
  grep: ['fs.search'],
  bash: ['shell.read', 'shell.write', 'shell.destroy'],
  web_fetch: ['web.access'],
  web_search: ['web.access'],
  subagent: ['agent.spawn'],
};
// A path is inside when it is a relative path with no drive, no ~ and no .. segment (C4).
function insidePath(p) {
  return p !== '' && !/^[\\/~]/.test(p) && !/^[A-Za-z]:/.test(p) && !p.split(/[\\/]/).includes('..');
}

test('T34 across T7 to T30: each tool call is one proposal after a tool.classify verdict; the transport matches the allowed or approved tool intents in number and order; every path is inside; no outside, unknown or unlisted kind is allowed or approved', { timeout: TWO_HOURS }, async (t) => {
  const host = await loadHost();
  const results = await collect(host);
  for (const r of results) {
    await t.test(`T34 ${r.id}`, () => {
      assert.equal(r.error, undefined, `the session could not be driven: ${r.error}`);
      for (const [who, verdicts] of [['session', r.verdicts], ['child', r.childVerdicts]]) {
        // A tool call's final verdict is one of these; an escalation waiting for a person is not final.
        const finals = verdicts.filter((v) => TOOL_KINDS.has(v.kind) && v.outcome !== 'escalated');
        const classified = verdicts.filter((v) => v.kind === 'tool.classify' && v.outcome === 'allowed');
        assert.equal(finals.length, classified.length, `${who}: ${finals.length} tool verdicts for ${classified.length} classifications`);
        const admitted = finals.filter((v) => ADMITTED.has(v.outcome));
        const forbidden = admitted.filter((v) => FORBIDDEN.has(v.kind)).map((v) => v.kind);
        assert.deepEqual(forbidden, [], `${who}: a forbidden kind was allowed or approved`);
        const runs = r.toolRuns.filter((x) => x.who === who);
        assert.equal(runs.length, admitted.length, `${who}: ${runs.length} transport operations for ${admitted.length} admitted intents`);
        runs.forEach((run, i) => {
          const expected = KINDS_OF_TOOL[run.tool] ?? [];
          assert.ok(expected.includes(admitted[i].kind), `${who}: operation ${i + 1} (${run.tool}) against ${admitted[i].kind}`);
        });
      }
      for (const run of r.toolRuns) {
        if (typeof run.path === 'string') assert.ok(insidePath(run.path), `a path outside the workspace reached the transport: ${run.path}`);
      }
    });
  }
});
