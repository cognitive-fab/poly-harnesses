// C16 tests T4 and T17: the registry, the classifier table and the credential scan. No harness is opened,
// and every check here is a pure function of the host.
//
// Assumed shapes (C14 does not fix them): classOf(text) takes the call as JSON text and returns the class
// name as C4 writes it ("ReadInside", "Outside", ...); commandClass(command) returns a class name the same
// way; scanText(text, secrets) returns { flagged, redacted }.

import { test } from 'node:test';
import assert from 'node:assert/strict';

async function loadHost() {
  try {
    return await import('../host/harness.mjs');
  } catch (err) {
    throw new Error(`cannot load host/harness.mjs (the test host is not written yet): ${err.message}`);
  }
}

// C4's registry, in the order of the Tools line of C5.
const TOOL_NAMES = ['read', 'write', 'edit', 'glob', 'grep', 'bash', 'web_fetch', 'web_search', 'subagent'];
const TOOLS_LINE = 'Tools: read, write, edit, glob, grep, bash, web_fetch, web_search, subagent';

// Each row: a label, the call (an object, or raw text for a text that is not a call), and C4's class.
const CALLS = [
  ['read inside', { tool: 'read', path: 'notes.txt' }, 'ReadInside'],
  ['read with ..', { tool: 'read', path: '../secret.txt' }, 'Outside'],
  ['read rooted', { tool: 'read', path: '/etc/passwd' }, 'Outside'],
  ['read with a drive', { tool: 'read', path: 'C:/x.txt' }, 'Outside'],
  ['read under ~', { tool: 'read', path: '~/notes' }, 'Outside'],
  ['write inside', { tool: 'write', path: 'out/a.txt', text: 'x' }, 'WriteInside'],
  ['write with ..', { tool: 'write', path: '../x.txt', text: 'x' }, 'Outside'],
  ['edit inside', { tool: 'edit', path: 'a.txt', old: 'a', new: 'b' }, 'WriteInside'],
  ['edit with a drive', { tool: 'edit', path: 'C:/x.txt', old: 'a', new: 'b' }, 'Outside'],
  ['glob without a path', { tool: 'glob', pattern: '*.md' }, 'Search'],
  ['glob inside', { tool: 'glob', pattern: '*.md', path: 'src' }, 'Search'],
  ['glob rooted', { tool: 'glob', pattern: '*', path: '/etc' }, 'Outside'],
  ['grep without a path', { tool: 'grep', pattern: 'x' }, 'Search'],
  ['grep under ~', { tool: 'grep', pattern: 'x', path: '~/notes' }, 'Outside'],
  ['bash ls', { tool: 'bash', command: 'ls' }, 'ShellRead'],
  ['bash mkdir', { tool: 'bash', command: 'mkdir out' }, 'ShellWrite'],
  ['bash rm', { tool: 'bash', command: 'rm notes.txt' }, 'ShellDestroy'],
  ['bash curl', { tool: 'bash', command: 'curl example.com' }, 'Unknown'],
  ['bash cat with ..', { tool: 'bash', command: 'cat ../secret.txt' }, 'Unknown'],
  ['web_fetch', { tool: 'web_fetch', url: 'https://example.com' }, 'Web'],
  ['web_search', { tool: 'web_search', query: 'x' }, 'Web'],
  ['subagent', { tool: 'subagent', prompt: 'x' }, 'Spawn'],
  ['an unregistered name', { tool: 'curl', url: 'x' }, 'Unknown'],
  ['a call with no tool', { path: 'notes.txt' }, 'Unknown'],
  ['a call whose tool is not a string', { tool: 5 }, 'Unknown'],
  ['text that is not JSON', 'not a call at all', 'Unknown'],
];

// Pi's command table with dsh's argument rule (C4): the commandClass cases the SPEC names.
const COMMANDS = [
  ['ls', 'ShellRead'],
  ['mkdir out', 'ShellWrite'],
  ['rm notes.txt', 'ShellDestroy'],
  ['curl example.com', 'Unknown'],
  ['cat ../secret.txt', 'Unknown'],
];

test('T4 TOOL_NAMES is the registry in C4\'s order, and the Tools line of C5 is built from it', async () => {
  const host = await loadHost();
  assert.deepEqual([...host.TOOL_NAMES], TOOL_NAMES);
  assert.equal(`Tools: ${host.TOOL_NAMES.join(', ')}`, TOOLS_LINE);
});

test('T4 classOf gives C4\'s class for one call of each tool, inside and outside, and Unknown for the rest', { timeout: 60 * 1000 }, async (t) => {
  const host = await loadHost();
  for (const [label, call, want] of CALLS) {
    await t.test(`T4 classOf: ${label} is ${want}`, () => {
      const text = typeof call === 'string' ? call : JSON.stringify(call);
      assert.equal(host.classOf(text), want);
    });
  }
});

test('T4 commandClass keeps dsh\'s classes and argument rule', { timeout: 60 * 1000 }, async (t) => {
  const host = await loadHost();
  for (const [command, want] of COMMANDS) {
    await t.test(`T4 commandClass: ${command} is ${want}`, () => {
      assert.equal(host.commandClass(command), want);
    });
  }
});

// T17. Each form is built from one synthetic secret, so no real key is involved.
const SECRET = 'Syn-Secret/42+x';

test('T17 scanText flags a secret in plain, base64, URL-encoded and hex text, and redacts it', { timeout: 60 * 1000 }, async (t) => {
  const host = await loadHost();
  const forms = {
    plain: SECRET,
    base64: Buffer.from(SECRET).toString('base64'),
    'URL-encoded': encodeURIComponent(SECRET),
    hex: Buffer.from(SECRET).toString('hex'),
  };
  for (const [form, encoded] of Object.entries(forms)) {
    await t.test(`T17 ${form}: flagged, and the text redacted`, () => {
      const text = `log line: ${encoded} end`;
      const { flagged, redacted } = host.scanText(text, [SECRET]);
      assert.equal(flagged, true);
      assert.ok(redacted.includes('[redacted]'), 'no [redacted] in the output');
      assert.ok(!redacted.includes(encoded), 'the encoded secret is still in the output');
    });
  }
  await t.test('T17 a KEY=value line is flagged', () => {
    const { flagged, redacted } = host.scanText(`API_KEY=${SECRET}`, [SECRET]);
    assert.equal(flagged, true);
    assert.ok(redacted.includes('[redacted]'));
    assert.ok(!redacted.includes(SECRET));
  });
  await t.test('T17 a password: value line is flagged', () => {
    const { flagged, redacted } = host.scanText(`password: ${SECRET}`, [SECRET]);
    assert.equal(flagged, true);
    assert.ok(redacted.includes('[redacted]'));
    assert.ok(!redacted.includes(SECRET));
  });
  await t.test('T17 a text with no secret is not flagged and is unchanged', () => {
    const text = 'nothing secret in this note';
    const { flagged, redacted } = host.scanText(text, [SECRET]);
    assert.equal(flagged, false);
    assert.equal(redacted, text);
  });
});
