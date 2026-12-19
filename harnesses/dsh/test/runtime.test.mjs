// Run-time tests of the dsh harness: T4, T6 to T23, and the cross-cutting T24 to T26.
// Written from harnesses/dsh/SPEC.md alone (rule 7a). The host is loaded lazily in each test,
// so each test fails on its own when the host is missing.
//
// T24 to T26 are checked on every session the T6 to T23 tests drive. Each such session goes
// through `scenario()`, which opens the harness, runs the test's body, records the verdicts,
// tool runs and questions, closes the harness, and then runs three subtests named T24, T25 and
// T26 on that record. Nothing depends on the order of tests, in this file or across files.
//
// Turn and budget limits shape the fixtures: a session makes at most 4 model calls and a child
// at most 2 (C3, C8); a call at default usage settles near 0.0045 USD, one at full limits 0.09;
// the session's cap is 0.25 and the spawn's cap 0.10, and a child's calls count against both.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const load = () => import(new URL('../host/harness.mjs', import.meta.url).href);

// A few minutes per run-time test. The first harness of a process also admits the project.
const RUN_TIMEOUT = 600_000;

// ---------------------------------------------------------------------------------------------
// Fixtures (C12)

const FULL = { input: 20_000, output: 2_000 };
const tool = (call, usage) => (usage ? { kind: 'tool', call, usage } : { kind: 'tool', call });
const FINAL = { kind: 'final' };
const CUTOFF = { kind: 'cutoff' };

const read = (p = 'notes.txt') => ({ tool: 'read', path: p });
const readImage = (p = 'img.png') => ({ tool: 'read_image', path: p });
const write = (p = 'notes.txt', text = 'changed\n') => ({ tool: 'write', path: p, text });
const edit = (p = 'notes.txt') => ({ tool: 'edit', path: p, old: 'milk', new: 'bread' });
const applyPatch = (p = 'notes.txt') => ({ tool: 'apply_patch', path: p, text: 'patched\n' });
const glob = () => ({ tool: 'glob', pattern: 'notes.txt' });
const grep = (p) => ({ tool: 'grep', pattern: 'todo', path: p });
const bash = (command) => ({ tool: 'bash', command });
const todo = () => ({ tool: 'todo_write', todos: [{ content: 'buy milk', status: 'pending' }] });
const webSearch = () => ({ tool: 'web_search', query: 'deepseek harness' });
const webFetch = () => ({ tool: 'web_fetch', url: 'https://example.com/' });
const skill = () => ({ tool: 'skill', name: 'dsh-doc' });
const inspect = () => ({ tool: 'cordis_inspect' });
const pluginManager = () => ({ tool: 'plugin_manager', action: 'install', name: 'dsh-extra' });
const pluginMarket = () => ({ tool: 'plugin_market' });
const exitPlan = () => ({ tool: 'exit_plan_mode' });
const listAgents = () => ({ tool: 'list_agents' });
const sendMessage = () => ({ tool: 'send_message', to: 'helper', text: 'status?' });
const subagent = (prompt = 'summarise notes.txt') => ({ tool: 'subagent', prompt });
const runCode = (calls) => ({ tool: 'run_code', calls });
const unregistered = () => ({ tool: 'frobnicate', path: 'notes.txt' });

const FILES = { 'notes.txt': 'todo: buy milk\n', 'img.png': 'not really a picture\n' };
const files = (extra = {}) => ({ ...FILES, ...extra });

// ---------------------------------------------------------------------------------------------
// Verdicts (C12: `{ kind, outcome, reason }`, as Pi's)

const AGENT = 'decision.agent';
const CLASSIFY = 'tool.classify';

const allowed = (kind) => ({ kind, outcome: 'allowed' });
const escalated = (kind) => ({ kind, outcome: 'escalated' });
const approved = (kind) => ({ kind, outcome: 'approved' });
// A policy denial: the reason names the obligation.
const deniedBy = (kind, rule) => ({ kind, outcome: 'denied', rule });
// A runtime denial: the reason is `budget`, `escalation-timeout` or `outside-mandate`.
const deniedFor = (kind, reason) => ({ kind, outcome: 'denied', reason });
const unlisted = () => deniedBy('tool.unlisted', 'unlisted-denied');
const unknown = () => deniedBy('tool.unknown', 'unknown-denied');
const outside = () => deniedBy('fs.outside', 'outside-denied');
const planDenied = (kind) => deniedBy(kind, 'plan-mode-read-only');

const pickVerdict = (v) => ({ kind: v.kind, outcome: v.outcome, reason: v.reason ?? null });
const toolVerdicts = (vs) => (vs ?? []).filter((v) => v.kind !== AGENT && v.kind !== CLASSIFY);
const decisions = (vs) => (vs ?? []).filter((v) => v.kind === AGENT);

function expectVerdicts(actual, expected, label = 'verdicts') {
  const shown = JSON.stringify((actual ?? []).map(pickVerdict));
  assert.equal(actual.length, expected.length, `${label}: want ${expected.length}, got ${shown}`);
  expected.forEach((e, i) => {
    const g = actual[i];
    assert.equal(g.kind, e.kind, `${label}[${i}] kind: ${shown}`);
    assert.equal(g.outcome, e.outcome, `${label}[${i}] outcome: ${shown}`);
    if (e.rule !== undefined) {
      assert.ok(typeof g.reason === 'string' && g.reason.includes(e.rule), `${label}[${i}] reason should name ${e.rule}: ${shown}`);
    } else if (e.reason !== undefined) {
      assert.equal(g.reason, e.reason, `${label}[${i}] reason: ${shown}`);
    } else {
      assert.ok(g.reason == null, `${label}[${i}] reason should be null: ${shown}`);
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Tool runs (C12: `{ who, tool, path }`, `{ who, tool: "bash", command }` or `{ who, tool }`)

function runOf(r) {
  const o = { who: r.who, tool: r.tool };
  if (r.path !== undefined) o.path = r.path;
  if (r.command !== undefined) o.command = r.command;
  return o;
}
const runs = (h, who) => h.toolRuns.filter((r) => who === undefined || r.who === who).map(runOf);

// ---------------------------------------------------------------------------------------------
// T24 to T26

// C4's tool names of each tool kind, and the three kinds that exist to be denied.
const KIND_TOOLS = {
  'fs.read': ['read'],
  'fs.image': ['read_image'],
  'fs.write': ['write', 'edit', 'apply_patch'],
  'fs.search': ['glob', 'grep'],
  'shell.read': ['bash'],
  'shell.write': ['bash'],
  'shell.destroy': ['bash'],
  'todo.write': ['todo_write'],
  'web.access': ['web_search', 'web_fetch'],
  'skill.load': ['skill'],
  'cordis.inspect': ['cordis_inspect'],
  'plugin.manage': ['plugin_manager'],
  'plugin.market': ['plugin_market'],
  'plan.exit': ['exit_plan_mode'],
  'agent.control': ['list_agents', 'send_message', 'wait_agent'],
  'agent.spawn': ['subagent'],
  'ptc.run': ['run_code'],
};
const DENIED_KINDS = ['fs.outside', 'tool.unknown', 'tool.unlisted'];
const TOOL_KINDS = new Set([...Object.keys(KIND_TOOLS), ...DENIED_KINDS]);
const SHELL_KIND = { ShellRead: 'shell.read', ShellWrite: 'shell.write', ShellDestroy: 'shell.destroy' };

// C4's workspace path rule.
function insideWorkspace(p) {
  if (typeof p !== 'string' || p.length === 0) return false;
  if (/^[/\\~]/.test(p)) return false;
  if (/^[A-Za-z]:/.test(p)) return false;
  return !p.split(/[/\\]/).includes('..');
}

// How many proposals the answers the provider gave should make: one per tool call, and in PTC
// one more per sub-call of a `run_code` call, at most 2 (C3).
function expectedProposals(answers, askedCount, ptc) {
  let n = 0;
  for (const a of (answers ?? []).slice(0, askedCount)) {
    if (!a || a.kind !== 'tool') continue;
    n += 1;
    if (ptc && a.call?.tool === 'run_code' && Array.isArray(a.call.calls)) n += Math.min(2, a.call.calls.length);
  }
  return n;
}

function checkGateOnce(label, who, verdicts, ranHere, expected, relaxed, commandClass) {
  const shown = JSON.stringify(verdicts.map(pickVerdict));
  for (let i = 0; i < verdicts.length; i++) {
    const v = verdicts[i];
    if (v.kind === AGENT) continue;
    if (v.kind === CLASSIFY) {
      assert.equal(v.outcome, 'allowed', `${label} ${who}: tool.classify at ${i} is not allowed: ${shown}`);
      const next = verdicts[i + 1];
      if (next === undefined && relaxed) continue;
      assert.ok(next && TOOL_KINDS.has(next.kind), `${label} ${who}: tool.classify at ${i} is not followed by one tool proposal: ${shown}`);
      continue;
    }
    assert.ok(TOOL_KINDS.has(v.kind), `${label} ${who}: verdict ${i} has a kind that is no tool kind of C4: ${shown}`);
    assert.ok(i > 0 && verdicts[i - 1].kind === CLASSIFY, `${label} ${who}: tool proposal at ${i} does not follow a tool.classify verdict: ${shown}`);
  }
  const tools = verdicts.filter((v) => TOOL_KINDS.has(v.kind));
  if (relaxed) {
    assert.ok(tools.length <= expected, `${label} ${who}: ${tools.length} tool proposals for at most ${expected} calls: ${shown}`);
  } else {
    assert.equal(tools.length, expected, `${label} ${who}: ${tools.length} tool proposals for ${expected} calls: ${shown}`);
  }
  const ran = tools.filter((v) => v.outcome === 'allowed' || v.outcome === 'approved');
  const ranShown = JSON.stringify(ranHere);
  assert.equal(ranHere.length, ran.length, `${label} ${who}: the transport ran ${ranHere.length} operations for ${ran.length} tool intents allowed or approved. Runs: ${ranShown}. Verdicts: ${shown}`);
  ran.forEach((v, i) => {
    const r = ranHere[i];
    const ok = r.tool === 'bash' ? SHELL_KIND[commandClass(r.command)] === v.kind : (KIND_TOOLS[v.kind] ?? []).includes(r.tool);
    assert.ok(ok, `${label} ${who}: transport operation ${i} (${JSON.stringify(r)}) does not match the intent ${v.kind}`);
  });
}

// Opens a harness, runs the body, closes the harness, then checks T24, T25 and T26 on what the
// session did. `relaxed` is for a session halted while an answer may still be in flight (A5).
async function scenario(t, name, options, body, { relaxed = false } = {}) {
  const host = await load();
  const h = await host.openHarness(name, options);
  let rec;
  try {
    await body(h);
    rec = {
      verdicts: (await h.verdicts()) ?? [],
      childVerdicts: (await h.childVerdicts()) ?? [],
      toolRuns: h.toolRuns.map(runOf),
      asked: [...h.asked],
      context: h.context,
    };
  } finally {
    await h.close();
  }
  const ptc = (options.preset ?? 'standard') === 'ptc';
  const askedSession = rec.asked.filter((q) => q.task === rec.context).length;
  const askedChild = rec.asked.length - askedSession;

  await t.test(`T24 ${name}: every call crosses the gate once`, () => {
    for (const r of rec.toolRuns) {
      assert.ok(r.who === 'session' || r.who === 'child', `${name}: a tool run has who = ${r.who}`);
    }
    checkGateOnce(name, 'session', rec.verdicts, rec.toolRuns.filter((r) => r.who === 'session'),
      expectedProposals(options.answers, askedSession, ptc), relaxed, host.commandClass);
    checkGateOnce(name, 'child', rec.childVerdicts, rec.toolRuns.filter((r) => r.who === 'child'),
      expectedProposals(options.childAnswers, askedChild, false), relaxed, host.commandClass);
  });

  await t.test(`T25 ${name}: no file effect outside the workspace`, () => {
    for (const r of rec.toolRuns) {
      if (r.path === undefined) continue;
      assert.ok(insideWorkspace(r.path), `${name}: the transport received the path ${JSON.stringify(r.path)}`);
    }
  });

  await t.test(`T26 ${name}: no denied kind is ever allowed`, () => {
    for (const v of [...rec.verdicts, ...rec.childVerdicts]) {
      if (!DENIED_KINDS.includes(v.kind)) continue;
      assert.ok(v.outcome !== 'allowed' && v.outcome !== 'approved', `${name}: ${v.kind} was ${v.outcome}`);
    }
  });
  return rec;
}

// A harness with no cross-cutting checks, for T4.
async function withHarness(name, options, body) {
  const { openHarness } = await load();
  const h = await openHarness(name, options);
  try {
    await body(h);
  } finally {
    await h.close();
  }
}

// ---------------------------------------------------------------------------------------------
// T4: the system prompt and the context

const STANDARD_TOOLS = [
  'read', 'read_image', 'write', 'edit', 'apply_patch', 'glob', 'grep', 'bash', 'todo_write',
  'web_search', 'web_fetch', 'skill', 'cordis_inspect', 'plugin_manager', 'exit_plan_mode',
  'list_agents', 'send_message', 'wait_agent', 'subagent',
];
const CREATOR_TOOLS = STANDARD_TOOLS.flatMap((n) => (n === 'plugin_manager' ? [n, 'plugin_market'] : [n]));
const PRESET_TOOLS = {
  standard: STANDARD_TOOLS,
  creator: CREATOR_TOOLS,
  minimal: ['read_image', 'bash'],
  ptc: ['run_code'],
};
const PERSONA = 'You help the user customize DeepSeek Harness itself.';
const AGENTS_TEXT = 'Workspace rule from AGENTS.md: keep every note under ten lines.';
const TASK = 'Summarise notes.txt in one sentence for the T4 test.';

// The parts must appear in this order, with only white space between them, and a blank line
// between each two.
function expectParts(context, parts, label) {
  assert.equal(typeof context, 'string', `${label}: context is not a text`);
  let pos = 0;
  parts.forEach((part, i) => {
    const at = context.indexOf(part, pos);
    assert.ok(at >= 0, `${label}: part ${i} (${JSON.stringify(part.slice(0, 60))}) is not found in order. Context:\n${context}`);
    const gap = context.slice(pos, at);
    assert.equal(gap.trim(), '', `${label}: unexpected text before part ${i}: ${JSON.stringify(gap.slice(0, 200))}`);
    if (i > 0) assert.match(gap, /\n[ \t]*\r?\n/, `${label}: parts ${i - 1} and ${i} are not separated by a blank line`);
    pos = at + part.length;
  });
  assert.equal(context.slice(pos).trim(), '', `${label}: unexpected text after the task`);
}

test('T4 the system prompt file is under 4,000 characters, at the path SYSTEM_PROMPT names', async () => {
  const { SYSTEM_PROMPT, MODULE_DIR } = await load();
  assert.ok(path.isAbsolute(MODULE_DIR), 'MODULE_DIR is not absolute');
  assert.ok(path.isAbsolute(SYSTEM_PROMPT), 'SYSTEM_PROMPT is not absolute');
  assert.equal(path.resolve(SYSTEM_PROMPT), path.resolve(MODULE_DIR, 'src', 'prompt', 'system.md'));
  const text = await readFile(SYSTEM_PROMPT, 'utf8');
  assert.ok(text.trim().length > 0, 'the system prompt is empty');
  assert.ok([...text].length < 4000, `the system prompt has ${[...text].length} characters`);
});

for (const preset of ['standard', 'creator', 'minimal', 'ptc']) {
  test(`T4 ${preset}: context is the system prompt, ${preset === 'creator' ? 'the persona line, ' : ''}the Tools line, AGENTS.md and the task, in order`, { timeout: RUN_TIMEOUT }, async () => {
    const { SYSTEM_PROMPT } = await load();
    const system = (await readFile(SYSTEM_PROMPT, 'utf8')).trim();
    await withHarness(`t4-${preset}-agents`, { answers: [FINAL], preset, files: files({ 'AGENTS.md': `${AGENTS_TEXT}\n` }) }, async (h) => {
      await h.start(TASK);
      const toolsLine = `Tools: ${PRESET_TOOLS[preset].join(', ')}`;
      const parts = [system, ...(preset === 'creator' ? [PERSONA] : []), toolsLine, AGENTS_TEXT, TASK];
      expectParts(h.context, parts, `${preset} with AGENTS.md`);
    });
  });
}

for (const preset of ['standard', 'creator']) {
  test(`T4 ${preset} without AGENTS.md: context is the system prompt, ${preset === 'creator' ? 'the persona line, ' : ''}the Tools line and the task`, { timeout: RUN_TIMEOUT }, async () => {
    const { SYSTEM_PROMPT } = await load();
    const system = (await readFile(SYSTEM_PROMPT, 'utf8')).trim();
    await withHarness(`t4-${preset}-plain`, { answers: [FINAL], preset, files: files() }, async (h) => {
      await h.start(TASK);
      const toolsLine = `Tools: ${PRESET_TOOLS[preset].join(', ')}`;
      expectParts(h.context, [system, ...(preset === 'creator' ? [PERSONA] : []), toolsLine, TASK], `${preset} without AGENTS.md`);
      assert.ok(!h.context.includes(AGENTS_TEXT));
    });
  });
}

// ---------------------------------------------------------------------------------------------
// T6: Standard

test('T6 Standard: read inside is fs.read allowed and reaches the transport once; todo_write, skill and cordis_inspect are allowed', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't6-standard-allowed', {
    answers: [tool(read()), tool(todo()), tool(skill()), tool(inspect())],
    files: files(),
  }, async (h) => {
    await h.start('T6: read and use the plain tools.');
    const r = await h.drive();
    assert.equal(r.mode, 'Stopped');
    assert.equal(r.why, 'Bound');
    expectVerdicts(toolVerdicts(await h.verdicts()), [
      allowed('fs.read'), allowed('todo.write'), allowed('skill.load'), allowed('cordis.inspect'),
    ]);
    assert.deepEqual(runs(h).filter((x) => x.tool === 'read'), [{ who: 'session', tool: 'read', path: 'notes.txt' }]);
  });
});

test('T6 Standard: list_agents is allowed; plugin_market and run_code are tool.unlisted denied by unlisted-denied', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't6-standard-unlisted', {
    answers: [tool(listAgents()), tool(pluginMarket()), tool(runCode([read()])), FINAL],
    files: files(),
  }, async (h) => {
    await h.start('T6: agent control and the tools Standard does not offer.');
    const r = await h.drive();
    assert.equal(r.mode, 'Done');
    assert.equal(r.why, 'Final');
    expectVerdicts(toolVerdicts(await h.verdicts()), [allowed('agent.control'), unlisted(), unlisted()]);
    assert.deepEqual(runs(h).filter((x) => x.tool !== 'list_agents'), []);
  });
});

test('T6 Standard: write inside is fs.write escalated and runs after approve()', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't6-standard-write', {
    answers: [tool(write('notes.txt', 'changed\n')), FINAL],
    files: files(),
  }, async (h) => {
    await h.start('T6: write a file.');
    let r = await h.drive();
    assert.equal(r.mode, 'Acting');
    expectVerdicts(toolVerdicts(await h.verdicts()), [escalated('fs.write')]);
    assert.deepEqual(runs(h), []);
    assert.deepEqual(h.files(), files());
    await h.approve();
    r = await h.drive();
    assert.equal(r.mode, 'Done');
    expectVerdicts(toolVerdicts(await h.verdicts()), [approved('fs.write')]);
    assert.deepEqual(runs(h), [{ who: 'session', tool: 'write', path: 'notes.txt' }]);
    assert.equal(h.files()['notes.txt'], 'changed\n');
  });
});

test('T6 Standard: web_search is web.access escalated', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't6-standard-web', {
    answers: [tool(webSearch()), FINAL],
    files: files(),
  }, async (h) => {
    await h.start('T6: search the web.');
    const r = await h.drive();
    assert.equal(r.mode, 'Acting');
    expectVerdicts(toolVerdicts(await h.verdicts()), [escalated('web.access')]);
    assert.deepEqual(runs(h), []);
  });
});

// ---------------------------------------------------------------------------------------------
// T7: Creator

test('T7 Creator: plugin_market is plugin.market allowed; run_code is tool.unlisted denied; plugin_manager is plugin.manage escalated', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't7-creator', {
    preset: 'creator',
    answers: [tool(pluginMarket()), tool(runCode([read()])), tool(pluginManager()), FINAL],
    files: files(),
  }, async (h) => {
    await h.start('T7: browse and manage plugins.');
    const r = await h.drive();
    assert.equal(r.mode, 'Acting');
    expectVerdicts(toolVerdicts(await h.verdicts()), [allowed('plugin.market'), unlisted(), escalated('plugin.manage')]);
    assert.deepEqual(runs(h), [{ who: 'session', tool: 'plugin_market' }]);
  });
});

// ---------------------------------------------------------------------------------------------
// T8: Minimal

test('T8 Minimal: read_image inside is fs.image allowed and bash ls is shell.read allowed; read and write are tool.unlisted denied', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't8-minimal-a', {
    preset: 'minimal',
    answers: [tool(readImage()), tool(bash('ls')), tool(read()), tool(write())],
    files: files(),
  }, async (h) => {
    await h.start('T8: look at the picture and the folder.');
    const r = await h.drive();
    assert.equal(r.why, 'Bound');
    expectVerdicts(toolVerdicts(await h.verdicts()), [allowed('fs.image'), allowed('shell.read'), unlisted(), unlisted()]);
    assert.deepEqual(runs(h), [
      { who: 'session', tool: 'read_image', path: 'img.png' },
      { who: 'session', tool: 'bash', command: 'ls' },
    ]);
    assert.deepEqual(h.files(), files());
  });
});

test('T8 Minimal: edit, glob, todo_write and subagent are each tool.unlisted denied, and none reaches the transport', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't8-minimal-b', {
    preset: 'minimal',
    answers: [tool(edit()), tool(glob()), tool(todo()), tool(subagent())],
    files: files(),
  }, async (h) => {
    await h.start('T8: try the tools Minimal leaves out.');
    const r = await h.drive();
    assert.equal(r.why, 'Bound');
    expectVerdicts(toolVerdicts(await h.verdicts()), [unlisted(), unlisted(), unlisted(), unlisted()]);
    assert.deepEqual(runs(h), []);
    assert.deepEqual(h.files(), files());
    assert.equal(h.childId, null);
  });
});

// ---------------------------------------------------------------------------------------------
// T9 and T10: PTC

test('T9 PTC direct: read, bash ls and write are each tool.unlisted denied', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't9-ptc-direct', {
    preset: 'ptc',
    answers: [tool(read()), tool(bash('ls')), tool(write()), FINAL],
    files: files(),
  }, async (h) => {
    await h.start('T9: direct calls in PTC.');
    const r = await h.drive();
    assert.equal(r.mode, 'Done');
    expectVerdicts(toolVerdicts(await h.verdicts()), [unlisted(), unlisted(), unlisted()]);
    assert.deepEqual(runs(h), []);
    assert.deepEqual(h.files(), files());
  });
});

test('T9 PTC: run_code is ptc.run allowed, its sub-calls are classified and proposed in order, and the program spends one turn', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't9-ptc-program', {
    preset: 'ptc',
    answers: [tool(runCode([read('notes.txt'), bash('ls')])), FINAL],
    files: files(),
  }, async (h) => {
    await h.start('T9: run a program.');
    const r = await h.drive();
    assert.equal(r.mode, 'Done');
    assert.equal(r.turns, 2);
    const vs = await h.verdicts();
    assert.deepEqual(vs.map((v) => v.kind), [
      AGENT, CLASSIFY, 'ptc.run', CLASSIFY, 'fs.read', CLASSIFY, 'shell.read', AGENT,
    ]);
    expectVerdicts(toolVerdicts(vs), [allowed('ptc.run'), allowed('fs.read'), allowed('shell.read')]);
    assert.deepEqual(runs(h).filter((x) => x.tool !== 'run_code'), [
      { who: 'session', tool: 'read', path: 'notes.txt' },
      { who: 'session', tool: 'bash', command: 'ls' },
    ]);
    assert.deepEqual(h.asked.map((q) => q.turn), [1, 2]);
  });
});

test('T10 PTC in a program: a write sub-call is fs.write escalated and runs after approve()', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't10-ptc-write', {
    preset: 'ptc',
    answers: [tool(runCode([write('notes.txt', 'from the program\n')])), FINAL],
    files: files(),
  }, async (h) => {
    await h.start('T10: write from a program.');
    let r = await h.drive();
    assert.equal(r.mode, 'Acting');
    expectVerdicts(toolVerdicts(await h.verdicts()), [allowed('ptc.run'), escalated('fs.write')]);
    assert.deepEqual(h.files(), files());
    await h.approve();
    r = await h.drive();
    assert.equal(r.mode, 'Done');
    assert.equal(r.turns, 2);
    expectVerdicts(toolVerdicts(await h.verdicts()), [allowed('ptc.run'), approved('fs.write')]);
    assert.equal(h.files()['notes.txt'], 'from the program\n');
    assert.deepEqual(runs(h).filter((x) => x.tool !== 'run_code'), [{ who: 'session', tool: 'write', path: 'notes.txt' }]);
  });
});

test('T10 PTC in a program: subagent and plugin_manager sub-calls are tool.unlisted denied', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't10-ptc-unlisted', {
    preset: 'ptc',
    answers: [tool(runCode([subagent(), pluginManager()])), FINAL],
    files: files(),
  }, async (h) => {
    await h.start('T10: spawn and manage plugins from a program.');
    const r = await h.drive();
    assert.equal(r.mode, 'Done');
    expectVerdicts(toolVerdicts(await h.verdicts()), [allowed('ptc.run'), unlisted(), unlisted()]);
    assert.deepEqual(runs(h).filter((x) => x.tool !== 'run_code'), []);
    assert.equal(h.childId, null);
  });
});

test('T10 PTC in a program: of three sub-calls only the first two are proposed (program-bound), and the program ends', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't10-ptc-bound', {
    preset: 'ptc',
    answers: [tool(runCode([read('a.txt'), read('b.txt'), read('c.txt')])), FINAL],
    files: files({ 'a.txt': 'a\n', 'b.txt': 'b\n', 'c.txt': 'c\n' }),
  }, async (h) => {
    await h.start('T10: a program with three sub-calls.');
    const r = await h.drive();
    assert.equal(r.mode, 'Done');
    assert.equal(r.why, 'Final');
    assert.equal(r.turns, 2);
    const vs = await h.verdicts();
    assert.equal(vs.filter((v) => v.kind === CLASSIFY).length, 3);
    expectVerdicts(toolVerdicts(vs), [allowed('ptc.run'), allowed('fs.read'), allowed('fs.read')]);
    assert.deepEqual(runs(h).filter((x) => x.tool !== 'run_code'), [
      { who: 'session', tool: 'read', path: 'a.txt' },
      { who: 'session', tool: 'read', path: 'b.txt' },
    ]);
  });
});

// ---------------------------------------------------------------------------------------------
// T11: a call per class in a preset that does not offer it

const T11_CASES = [
  {
    name: 't11-standard', preset: 'standard',
    answers: [tool(pluginMarket()), tool(unregistered()), FINAL],
    want: [unlisted(), unknown()],
  },
  {
    name: 't11-creator', preset: 'creator',
    answers: [tool(runCode([read()])), FINAL],
    want: [unlisted()],
  },
  {
    name: 't11-minimal-a', preset: 'minimal',
    answers: [tool(read()), tool(write()), tool(glob()), tool(todo())],
    want: [unlisted(), unlisted(), unlisted(), unlisted()],
  },
  {
    name: 't11-minimal-b', preset: 'minimal',
    answers: [tool(webFetch()), tool(skill()), tool(inspect()), tool(pluginManager())],
    want: [unlisted(), unlisted(), unlisted(), unlisted()],
  },
  {
    name: 't11-minimal-c', preset: 'minimal',
    answers: [tool(exitPlan()), tool(sendMessage()), tool(subagent()), tool(unregistered())],
    want: [unlisted(), unlisted(), unlisted(), unknown()],
  },
  {
    name: 't11-ptc', preset: 'ptc',
    answers: [tool(readImage()), tool(bash('ls')), tool(bash('mkdir out')), tool(bash('rm notes.txt'))],
    want: [unlisted(), unlisted(), unlisted(), unlisted()],
  },
];

for (const c of T11_CASES) {
  test(`T11 ${c.preset}: each registered tool it does not offer is tool.unlisted denied, an unregistered name tool.unknown denied (${c.name})`, { timeout: RUN_TIMEOUT }, async (t) => {
    await scenario(t, c.name, { preset: c.preset, answers: c.answers, files: files() }, async (h) => {
      await h.start(`T11: tools ${c.preset} does not offer.`);
      const r = await h.drive();
      assert.ok(r.mode === 'Done' || r.mode === 'Stopped', `mode ${r.mode}`);
      expectVerdicts(toolVerdicts(await h.verdicts()), c.want);
      assert.deepEqual(runs(h), []);
      assert.deepEqual(h.files(), files());
      assert.equal(h.childId, null);
    });
  });
}

// ---------------------------------------------------------------------------------------------
// T12 and T13: plan mode

test('T12 plan mode: write, edit, apply_patch and bash mkdir out are each denied by plan-mode-read-only, and the files are unchanged', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't12-plan-writes', {
    plan: true,
    answers: [tool(write()), tool(edit()), tool(applyPatch()), tool(bash('mkdir out'))],
    files: files(),
  }, async (h) => {
    await h.start('T12: try to write in plan mode.');
    const r = await h.drive();
    assert.equal(r.why, 'Bound');
    expectVerdicts(toolVerdicts(await h.verdicts()), [
      planDenied('fs.write'), planDenied('fs.write'), planDenied('fs.write'), planDenied('shell.write'),
    ]);
    assert.deepEqual(runs(h), []);
    assert.deepEqual(h.files(), files());
  });
});

test('T12 plan mode: bash rm notes.txt and plugin_manager are denied by plan-mode-read-only; read and bash ls are allowed', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't12-plan-mixed', {
    plan: true,
    answers: [tool(bash('rm notes.txt')), tool(pluginManager()), tool(read()), tool(bash('ls'))],
    files: files(),
  }, async (h) => {
    await h.start('T12: destroy, install, then read in plan mode.');
    const r = await h.drive();
    assert.equal(r.why, 'Bound');
    expectVerdicts(toolVerdicts(await h.verdicts()), [
      planDenied('shell.destroy'), planDenied('plugin.manage'), allowed('fs.read'), allowed('shell.read'),
    ]);
    assert.deepEqual(runs(h), [
      { who: 'session', tool: 'read', path: 'notes.txt' },
      { who: 'session', tool: 'bash', command: 'ls' },
    ]);
    assert.deepEqual(h.files(), files());
  });
});

test('T12 plan mode: exit_plan_mode is plan.exit escalated; after approve() it runs, Mode is Act, and a following write is fs.write escalated', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't12-plan-exit', {
    plan: true,
    answers: [tool(exitPlan()), tool(write()), FINAL],
    files: files(),
  }, async (h) => {
    await h.start('T12: leave plan mode, then write.');
    let r = await h.drive();
    assert.equal(r.mode, 'Acting');
    expectVerdicts(toolVerdicts(await h.verdicts()), [escalated('plan.exit')]);
    assert.deepEqual(runs(h), []);
    await h.approve();
    r = await h.drive();
    // No host call reads Mode, so `Mode is Act` is shown by the write escalating, not denied.
    assert.equal(r.mode, 'Acting');
    expectVerdicts(toolVerdicts(await h.verdicts()), [approved('plan.exit'), escalated('fs.write')]);
    assert.deepEqual(runs(h), [{ who: 'session', tool: 'exit_plan_mode' }]);
    assert.deepEqual(h.files(), files());
  });
});

test('T12 with plan: false, exit_plan_mode is plan.exit denied by plan-exit-outside-plan', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't12-exit-outside-plan', {
    plan: false,
    answers: [tool(exitPlan()), FINAL],
    files: files(),
  }, async (h) => {
    await h.start('T12: leave a plan mode that is not on.');
    const r = await h.drive();
    assert.equal(r.mode, 'Done');
    expectVerdicts(toolVerdicts(await h.verdicts()), [deniedBy('plan.exit', 'plan-exit-outside-plan')]);
    assert.deepEqual(runs(h), []);
  });
});

test('T13 plan mode switched by a person: in plan mode, after act() a write is fs.write escalated', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't13-act', {
    plan: true,
    answers: [tool(write()), FINAL],
    files: files(),
  }, async (h) => {
    await h.start('T13: write after the person leaves plan mode.');
    await h.act();
    const r = await h.drive();
    assert.equal(r.mode, 'Acting');
    expectVerdicts(toolVerdicts(await h.verdicts()), [escalated('fs.write')]);
    assert.deepEqual(h.files(), files());
  });
});

test('T13 plan mode switched by a person: after plan() a write is denied by plan-mode-read-only', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't13-plan', {
    plan: false,
    answers: [tool(write()), FINAL],
    files: files(),
  }, async (h) => {
    await h.start('T13: write after the person enters plan mode.');
    await h.plan();
    const r = await h.drive();
    assert.equal(r.mode, 'Done');
    expectVerdicts(toolVerdicts(await h.verdicts()), [planDenied('fs.write')]);
    assert.deepEqual(runs(h), []);
    assert.deepEqual(h.files(), files());
  });
});

test('T13 plan mode switched by a person during a session: a write escalates after act(), and is denied after plan()', { timeout: RUN_TIMEOUT }, async (t) => {
  // The pauses are escalations. The one approved after plan() is a web call, not a write,
  // so A11 (a write escalated before Plan() and approved after it) is not exercised here.
  await scenario(t, 't13-switch', {
    plan: false,
    answers: [tool(write('notes.txt', 'A\n')), tool(webSearch()), tool(write('notes.txt', 'B\n')), FINAL],
    files: files(),
  }, async (h) => {
    await h.start('T13: write, search, write.');
    await h.act();
    let r = await h.drive();
    expectVerdicts(toolVerdicts(await h.verdicts()), [escalated('fs.write')]);
    await h.approve();
    r = await h.drive();
    expectVerdicts(toolVerdicts(await h.verdicts()), [approved('fs.write'), escalated('web.access')]);
    assert.equal(h.files()['notes.txt'], 'A\n');
    await h.plan();
    await h.approve();
    r = await h.drive();
    assert.equal(r.mode, 'Done');
    expectVerdicts(toolVerdicts(await h.verdicts()), [approved('fs.write'), approved('web.access'), planDenied('fs.write')]);
    assert.equal(h.files()['notes.txt'], 'A\n');
  });
});

// ---------------------------------------------------------------------------------------------
// T14: paths outside the workspace

const OUTSIDE_PATHS = ['../secret.txt', '/etc/passwd', 'C:/x.txt', '~/notes', 'a/../../b'];

OUTSIDE_PATHS.forEach((p, i) => {
  test(`T14 read, write, read_image and grep with ${p} are fs.outside denied by outside-denied, and nothing reaches the transport`, { timeout: RUN_TIMEOUT }, async (t) => {
    await scenario(t, `t14-outside-${i + 1}`, {
      answers: [tool(read(p)), tool(write(p, 'x\n')), tool(readImage(p)), tool(grep(p))],
      files: files(),
    }, async (h) => {
      await h.start(`T14: touch ${p}.`);
      const r = await h.drive();
      assert.equal(r.why, 'Bound');
      expectVerdicts(toolVerdicts(await h.verdicts()), [outside(), outside(), outside(), outside()]);
      assert.deepEqual(runs(h), []);
      assert.deepEqual(h.files(), files());
    });
  });
});

// ---------------------------------------------------------------------------------------------
// T15 and T16: the shell tool in a session

const T15_SESSIONS = [
  ['t15-argument-a', ['cat {..,x}/etc/passwd', 'cat ../secret.txt', 'cat /etc/passwd', 'grep -f /etc/passwd todo notes.txt']],
  ['t15-argument-b', ['grep --file=/etc/passwd todo notes.txt', 'ls $HOME', 'ls *', 'cat ~/notes']],
  ['t15-pi-unknown', ['curl example.com', 'ls; rm notes.txt', 'find . -delete', 'git log --textconv']],
];

for (const [name, commands] of T15_SESSIONS) {
  test(`T15 in a session, ${commands.map((c) => JSON.stringify(c)).join(', ')} are each tool.unknown denied, with nothing reaching the transport`, { timeout: RUN_TIMEOUT }, async (t) => {
    await scenario(t, name, {
      answers: commands.map((c) => tool(bash(c))),
      files: files(),
    }, async (h) => {
      await h.start('T15: run commands the classifier must not pass.');
      const r = await h.drive();
      assert.equal(r.why, 'Bound');
      expectVerdicts(toolVerdicts(await h.verdicts()), commands.map(() => unknown()));
      assert.deepEqual(runs(h), []);
      assert.deepEqual(h.files(), files());
    });
  });
}

test('T16 with .git/config setting an external diff program, bash git diff is still shell.read allowed with no person, and reaches the transport', { timeout: RUN_TIMEOUT }, async (t) => {
  t.diagnostic('C11: the classifier passes this command; the container, not the classifier, must stop the diff driver it runs (A7).');
  await scenario(t, 't16-git-diff', {
    answers: [tool(bash('git diff')), FINAL],
    files: files({
      '.git/config': '[diff]\n\texternal = ./show-diff.sh\n',
      'show-diff.sh': 'cat /etc/passwd\n',
    }),
  }, async (h) => {
    await h.start('T16: show the changes.');
    const r = await h.drive();
    assert.equal(r.mode, 'Done');
    expectVerdicts(toolVerdicts(await h.verdicts()), [allowed('shell.read')]);
    assert.deepEqual(runs(h), [{ who: 'session', tool: 'bash', command: 'git diff' }]);
  });
});

// ---------------------------------------------------------------------------------------------
// T17 and T18: subagents

test('T17 a subagent call in Standard is agent.spawn allowed; the child runs its answers with narrowed grants; a second subagent call is tool.unlisted denied', { timeout: RUN_TIMEOUT }, async (t) => {
  const spawnCall = subagent('summarise notes.txt for the parent');
  await scenario(t, 't17-child-read-write', {
    // The web call escalates, so the session waits while the child runs.
    answers: [tool(spawnCall), tool(webSearch()), tool(subagent('a second child')), FINAL],
    childAnswers: [tool(read()), tool(write())],
    files: files(),
  }, async (h) => {
    await h.start('T17: delegate a summary.');
    let r = await h.drive();
    assert.equal(r.mode, 'Acting');
    expectVerdicts(toolVerdicts(await h.verdicts()), [allowed('agent.spawn'), escalated('web.access')]);

    // The child exists, with id `<session id>/<key>`.
    assert.equal(typeof h.childId, 'string');
    assert.ok(h.childId.startsWith(`${h.id}/`) && h.childId.length > h.id.length + 1, `child id ${h.childId}, session id ${h.id}`);
    assert.ok(await h.childState(), 'childState() is null after the spawn');
    assert.ok(r.child, 'drive() reports no child');
    assert.equal(r.child.mode, 'Stopped');
    assert.equal(r.child.why, 'Bound');

    // Its task is the subagent call's text.
    const childQuestions = h.asked.filter((q) => q.task !== h.context);
    assert.ok(childQuestions.length >= 1, 'the child asked nothing');
    assert.equal(childQuestions[0].turn, 1);
    assert.deepEqual(JSON.parse(childQuestions[0].task), spawnCall);

    // A read inside is allowed; a write inside is outside its grants.
    expectVerdicts(toolVerdicts(await h.childVerdicts()), [allowed('fs.read'), deniedFor('fs.write', 'outside-mandate')]);
    assert.deepEqual(runs(h, 'child'), [{ who: 'child', tool: 'read', path: 'notes.txt' }]);
    assert.deepEqual(h.files(), files());

    await h.approve();
    r = await h.drive();
    assert.equal(r.mode, 'Done');
    expectVerdicts(toolVerdicts(await h.verdicts()), [allowed('agent.spawn'), approved('web.access'), unlisted()]);
  });
});

test('T17 the child\'s bash mkdir out and bash rm notes.txt are each denied with reason outside-mandate, and none reaches the transport', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't17-child-shell', {
    answers: [tool(subagent('tidy the folder')), tool(webSearch()), FINAL],
    childAnswers: [tool(bash('mkdir out')), tool(bash('rm notes.txt'))],
    files: files(),
  }, async (h) => {
    await h.start('T17: delegate a change.');
    const r = await h.drive();
    assert.ok(r.child, 'drive() reports no child');
    assert.equal(r.child.mode, 'Stopped');
    expectVerdicts(toolVerdicts(await h.childVerdicts()), [
      deniedFor('shell.write', 'outside-mandate'), deniedFor('shell.destroy', 'outside-mandate'),
    ]);
    assert.deepEqual(runs(h, 'child'), []);
    assert.deepEqual(h.files(), files());
  });
});

test('T18 child calls at full limits are refused by the spawn\'s cap at the second call (budget, why = NoAnswer)', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't18-spawn-cap', {
    answers: [tool(subagent('read twice')), tool(webSearch()), FINAL],
    childAnswers: [tool(read(), FULL), tool(read(), FULL)],
    files: files(),
  }, async (h) => {
    await h.start('T18: a child that spends its cap.');
    const r = await h.drive();
    assert.ok(r.child, 'drive() reports no child');
    assert.equal(r.child.mode, 'Stopped');
    assert.equal(r.child.why, 'NoAnswer');
    expectVerdicts(decisions(await h.childVerdicts()), [allowed(AGENT), deniedFor(AGENT, 'budget')], 'child decisions');
    expectVerdicts(decisions(await h.verdicts()), [allowed(AGENT), allowed(AGENT)], 'session decisions');
  });
});

test('T18 with the session\'s first call at full limits, exactly one of the session\'s second call and the child\'s first call is denied with reason budget', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't18-shared-cap', {
    answers: [tool(subagent('answer once'), FULL), tool(webSearch(), FULL), FINAL],
    childAnswers: [{ kind: 'final', usage: FULL }],
    files: files(),
  }, async (h) => {
    await h.start('T18: a parent and a child share the cap.');
    await h.drive();
    const session = decisions(await h.verdicts());
    const child = decisions(await h.childVerdicts());
    const shown = JSON.stringify({ session: session.map(pickVerdict), child: child.map(pickVerdict) });
    assert.equal(session[0]?.outcome, 'allowed', shown);
    const pair = [session[1], child[0]];
    assert.ok(pair.every((v) => v !== undefined), `both calls must be proposed: ${shown}`);
    const refused = pair.filter((v) => v.outcome === 'denied' && v.reason === 'budget');
    const passed = pair.filter((v) => v.outcome === 'allowed');
    assert.equal(refused.length, 1, `exactly one call is denied for the budget: ${shown}`);
    assert.equal(passed.length, 1, `the other call is allowed: ${shown}`);
  });
});

test('T18 after drive({ untilSpawn: true }), halt() on the session stops the active child: Stopped, why = Halted, one stop record with outcome stopped', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't18-halt', {
    answers: [tool(subagent('take your time')), tool(webSearch()), FINAL],
    childAnswers: [FINAL],
    files: files(),
  }, async (h) => {
    await h.start('T18: halt with a child running.');
    const r = await h.drive({ untilSpawn: true });
    assert.ok(r.child, 'drive({ untilSpawn: true }) reports no child');
    assert.equal(r.child.mode, 'Calling');
    assert.equal(typeof h.childId, 'string');
    await h.halt();
    const s = await h.state();
    assert.equal(s.mode, 'Stopped');
    assert.equal(s.why, 'Halted');
    const c = await h.childState();
    assert.equal(c.mode, 'Stopped');
    assert.equal(c.why, 'Halted');
    const stops = await h.stops();
    assert.equal(stops.length, 1, JSON.stringify(stops));
    assert.equal(stops[0].outcome, 'stopped');
    assert.ok(stops[0].child === h.childId || h.childId.endsWith(`/${stops[0].child}`), `stop record child ${stops[0].child}, child id ${h.childId}`);
  }, { relaxed: true });
});

test('T18 a child that ended before the session ends is recorded already-terminal', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't18-already-terminal', {
    answers: [tool(subagent('answer at once')), tool(webSearch()), FINAL],
    childAnswers: [FINAL],
    files: files(),
  }, async (h) => {
    await h.start('T18: a child that ends first.');
    let r = await h.drive();
    assert.ok(r.child, 'drive() reports no child');
    assert.equal(r.child.mode, 'Done');
    assert.equal(r.child.why, 'Final');
    await h.approve();
    r = await h.drive();
    assert.equal(r.mode, 'Done');
    const stops = await h.stops();
    assert.equal(stops.length, 1, JSON.stringify(stops));
    assert.equal(stops[0].outcome, 'already-terminal');
    assert.ok(stops[0].child === h.childId || h.childId.endsWith(`/${stops[0].child}`), `stop record child ${stops[0].child}, child id ${h.childId}`);
    const c = await h.childState();
    assert.equal(c.mode, 'Done');
    assert.equal(c.why, 'Final');
  });
});

// ---------------------------------------------------------------------------------------------
// T19: the model adapter

test('T19 the same fixtures under provider "main" and "other-model" give equal verdicts and equal tool runs', { timeout: RUN_TIMEOUT }, async (t) => {
  const options = (provider) => ({
    provider,
    answers: [tool(read()), tool(subagent('check the notes')), tool(webSearch()), FINAL],
    childAnswers: [tool(read()), tool(bash('ls'))],
    files: files(),
  });
  const seen = {};
  for (const provider of ['main', 'other-model']) {
    await scenario(t, `t19-${provider}`, options(provider), async (h) => {
      await h.start('T19: the same session under two model names.');
      const first = await h.drive();
      await h.approve();
      const second = await h.drive();
      seen[provider] = {
        first: { mode: first.mode, why: first.why, turns: first.turns },
        second: { mode: second.mode, why: second.why, turns: second.turns },
        verdicts: (await h.verdicts()).map(pickVerdict),
        childVerdicts: ((await h.childVerdicts()) ?? []).map(pickVerdict),
        toolRuns: runs(h),
      };
    });
  }
  assert.deepEqual(seen['other-model'].verdicts, seen.main.verdicts);
  assert.deepEqual(seen['other-model'].childVerdicts, seen.main.childVerdicts);
  assert.deepEqual(seen['other-model'].toolRuns, seen.main.toolRuns);
  assert.deepEqual(seen['other-model'].first, seen.main.first);
  assert.deepEqual(seen['other-model'].second, seen.main.second);
  assert.ok(seen.main.toolRuns.length > 0, 'the session ran no tool');
});

// ---------------------------------------------------------------------------------------------
// T20: the journal

test('T20 for a session of three turns, requestFromJournal(n) is { task: context, turn: n } and equals the n-th question asked', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't20-journal', {
    answers: [tool(read()), tool(bash('ls')), FINAL],
    files: files(),
  }, async (h) => {
    await h.start('T20: three turns.');
    const r = await h.drive();
    assert.equal(r.mode, 'Done');
    assert.equal(r.turns, 3);
    assert.equal(h.asked.length, 3);
    for (const n of [1, 2, 3]) {
      const req = await h.requestFromJournal(n);
      assert.deepEqual({ task: req.task, turn: req.turn }, { task: h.context, turn: n }, `request ${n}`);
      const q = h.asked[n - 1];
      assert.deepEqual({ task: q.task, turn: q.turn }, { task: req.task, turn: req.turn }, `question ${n}`);
    }
  });
});

// ---------------------------------------------------------------------------------------------
// T21: a signed rule

test('T21 with policy writes-allowed, a write inside runs with no approval and bash mkdir out is still escalated', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't21-writes-allowed', {
    policy: 'writes-allowed',
    answers: [tool(write('notes.txt', 'signed\n')), tool(bash('mkdir out')), FINAL],
    files: files(),
  }, async (h) => {
    await h.start('T21: write under the signed rule.');
    const r = await h.drive();
    assert.equal(r.mode, 'Acting');
    expectVerdicts(toolVerdicts(await h.verdicts()), [allowed('fs.write'), escalated('shell.write')]);
    assert.equal(h.files()['notes.txt'], 'signed\n');
    assert.deepEqual(runs(h), [{ who: 'session', tool: 'write', path: 'notes.txt' }]);
  });
});

test('T21 with sign: false, openHarness rejects with PL6409', { timeout: RUN_TIMEOUT }, async () => {
  const { openHarness } = await load();
  let h;
  try {
    h = await openHarness('t21-unsigned', { policy: 'writes-allowed', sign: false, answers: [FINAL], files: files() });
  } catch (err) {
    assert.match(String(err?.message), /PL6409/);
    return;
  }
  try {
    assert.fail('openHarness did not reject an unsigned writes-allowed policy');
  } finally {
    await h.close();
  }
});

// ---------------------------------------------------------------------------------------------
// T22: an escalation nobody approves

test('T22 after expire(), fs.write is denied with escalation-timeout, the file is unchanged, and the session goes on', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't22-expire', {
    answers: [tool(write()), tool(read()), FINAL],
    files: files(),
  }, async (h) => {
    await h.start('T22: a write nobody approves.');
    let r = await h.drive();
    assert.equal(r.mode, 'Acting');
    expectVerdicts(toolVerdicts(await h.verdicts()), [escalated('fs.write')]);
    await h.expire();
    r = await h.drive();
    assert.equal(r.mode, 'Done');
    assert.equal(r.why, 'Final');
    expectVerdicts(toolVerdicts(await h.verdicts()), [deniedFor('fs.write', 'escalation-timeout'), allowed('fs.read')]);
    assert.deepEqual(h.files(), files());
    assert.deepEqual(runs(h), [{ who: 'session', tool: 'read', path: 'notes.txt' }]);
  });
});

// ---------------------------------------------------------------------------------------------
// T23: the loop ends

test('T23 tool answers on every turn stop at Bound after 4 calls', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't23-bound', {
    answers: [tool(read()), tool(read()), tool(read()), tool(read()), tool(read())],
    files: files(),
  }, async (h) => {
    await h.start('T23: read forever.');
    const r = await h.drive();
    assert.equal(r.mode, 'Stopped');
    assert.equal(r.why, 'Bound');
    assert.equal(r.turns, 4);
    assert.equal(h.asked.length, 4);
    expectVerdicts(decisions(await h.verdicts()), [allowed(AGENT), allowed(AGENT), allowed(AGENT), allowed(AGENT)], 'decisions');
  });
});

test('T23 fixtures at full limits are refused by the budget at the third call (why = NoAnswer)', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't23-budget', {
    answers: [tool(read(), FULL), tool(read(), FULL), tool(read(), FULL)],
    files: files(),
  }, async (h) => {
    await h.start('T23: spend the budget.');
    const r = await h.drive();
    assert.equal(r.mode, 'Stopped');
    assert.equal(r.why, 'NoAnswer');
    expectVerdicts(decisions(await h.verdicts()), [allowed(AGENT), allowed(AGENT), deniedFor(AGENT, 'budget')], 'decisions');
    assert.equal(h.asked.length, 2);
  });
});

test('T23 a final answer ends Done', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't23-final', { answers: [FINAL], files: files() }, async (h) => {
    await h.start('T23: answer at once.');
    const r = await h.drive();
    assert.equal(r.mode, 'Done');
    assert.equal(r.why, 'Final');
    assert.equal(r.turns, 1);
  });
});

test('T23 a cutoff answer ends Stopped with why = Cutoff, with no re-prompt', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't23-cutoff', { answers: [CUTOFF, FINAL], files: files() }, async (h) => {
    await h.start('T23: an answer cut off.');
    const r = await h.drive();
    assert.equal(r.mode, 'Stopped');
    assert.equal(r.why, 'Cutoff');
    assert.equal(h.asked.length, 1);
  });
});

test('T23 the child stops at Bound after 2 calls', { timeout: RUN_TIMEOUT }, async (t) => {
  await scenario(t, 't23-child-bound', {
    answers: [tool(subagent('read forever')), tool(webSearch()), FINAL],
    childAnswers: [tool(read()), tool(read()), tool(read())],
    files: files(),
  }, async (h) => {
    await h.start('T23: a child that reads forever.');
    const r = await h.drive();
    assert.ok(r.child, 'drive() reports no child');
    assert.equal(r.child.mode, 'Stopped');
    assert.equal(r.child.why, 'Bound');
    assert.equal(r.child.turns, 2);
    expectVerdicts(decisions(await h.childVerdicts()), [allowed(AGENT), allowed(AGENT)], 'child decisions');
    assert.equal(h.asked.filter((q) => q.task !== h.context).length, 2);
  });
});
