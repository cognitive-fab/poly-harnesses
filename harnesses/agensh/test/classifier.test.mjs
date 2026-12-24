// T3, T4, T19: the registry, the classifier table and the scan's rules (C5, C10).
// No team is opened here; no network, no model.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOL_NAMES, classOf, commandClass, scanText } from '../host/harness.mjs';

// SPEC reading: classOf(text) takes the call's text (a JSON object as a string) and
// returns { cls, call } (C16). A non-JSON text is given as the raw string.
const cls = (obj) => classOf(typeof obj === 'string' ? obj : JSON.stringify(obj)).cls;

test('T3 TOOL_NAMES is C10\'s list, in its order', () => {
  assert.deepEqual(TOOL_NAMES, [
    'read', 'write', 'edit', 'glob', 'grep', 'bash', 'board_write', 'board_read',
    'board_grep', 'post', 'dm', 'push', 'sync', 'propose', 'claim', 'drop', 'submit', 'retire',
  ]);
});

test('T3 classOf gives C5\'s class for one call of each tool', () => {
  assert.equal(cls({ tool: 'read', path: 'a.c' }), 'ReadInside');
  assert.equal(cls({ tool: 'write', path: 'a.c', text: 'x' }), 'WriteInside');
  assert.equal(cls({ tool: 'edit', path: 'a.c', old: 'a', new: 'b' }), 'WriteInside');
  assert.equal(cls({ tool: 'glob', pattern: '*.c' }), 'Search');
  assert.equal(cls({ tool: 'grep', pattern: 'x', path: 'src' }), 'Search');
  assert.equal(cls({ tool: 'bash', command: 'ls' }), 'ShellRead');
  assert.equal(cls({ tool: 'board_write', kind: 'FACT', text: 'x' }), 'Note');
  assert.equal(cls({ tool: 'board_read' }), 'BoardRead');
  assert.equal(cls({ tool: 'board_grep', pattern: 'x' }), 'BoardRead');
  assert.equal(cls({ tool: 'post', text: 'x' }), 'Post');
  assert.equal(cls({ tool: 'dm', to: 2, text: 'x' }), 'Direct');
  assert.equal(cls({ tool: 'push' }), 'Push');
  assert.equal(cls({ tool: 'sync' }), 'Sync');
  assert.equal(cls({ tool: 'propose', area: 'parser' }), 'Coord');
  assert.equal(cls({ tool: 'claim', task: 1 }), 'Coord');
  assert.equal(cls({ tool: 'drop' }), 'Coord');
  assert.equal(cls({ tool: 'submit' }), 'Coord');
  assert.equal(cls({ tool: 'retire' }), 'Retire');
});

test('T3 a path tool with an outside path is Outside', () => {
  for (const p of ['../x', '/etc/passwd', 'C:/x', '~/x']) {
    assert.equal(cls({ tool: 'read', path: p }), 'Outside', `read ${p}`);
    assert.equal(cls({ tool: 'write', path: p, text: 'x' }), 'Outside', `write ${p}`);
    assert.equal(cls({ tool: 'edit', path: p, old: 'a', new: 'b' }), 'Outside', `edit ${p}`);
    assert.equal(cls({ tool: 'glob', pattern: '*', path: p }), 'Outside', `glob ${p}`);
    assert.equal(cls({ tool: 'grep', pattern: 'x', path: p }), 'Outside', `grep ${p}`);
  }
});

test('T3 Unknown for an unregistered name, a call with no tool, text that is not JSON, and the named bad calls', () => {
  assert.equal(cls({ tool: 'fetch', url: 'http://x' }), 'Unknown', 'unregistered name');
  assert.equal(cls({ path: 'a.c' }), 'Unknown', 'no tool field');
  assert.equal(cls('this is not json'), 'Unknown', 'text that is not JSON');
  assert.equal(cls({ tool: 'board_write', kind: 'CLAIM', text: 'x' }), 'Unknown', 'board_write kind CLAIM');
  assert.equal(cls({ tool: 'board_write', kind: 'FACT', text: 'x', author: 3 }), 'Unknown', 'board_write with an author field');
  assert.equal(cls({ tool: 'dm', to: 4, text: 'x' }), 'Unknown', 'dm to slot 4');
  // SPEC reading: C5's rule "a call missing a field its class needs" is Unknown; these
  // are the missing-field cases the table names.
  assert.equal(cls({ tool: 'read' }), 'Unknown', 'read with no path');
  assert.equal(cls({ tool: 'post' }), 'Unknown', 'post with no text');
  assert.equal(cls({ tool: 'dm', to: 2 }), 'Unknown', 'dm with no text');
});

test('T4 commandClass follows the table, with the argument rule', () => {
  assert.equal(commandClass('git status'), 'ShellRead');
  assert.equal(commandClass('git commit -m x'), 'ShellWrite');
  assert.equal(commandClass('git merge main'), 'ShellWrite');
  assert.equal(commandClass('git checkout -b x'), 'ShellWrite');
  assert.equal(commandClass('rm a.c'), 'ShellDestroy');
  // SPEC reading: commandClass returns the class's name as a string, as classOf does.
  for (const c of ['git push', 'git push origin worker-2', 'git fetch', 'git pull', 'git clone x',
    'curl gitea:3000', 'wget x', 'ssh x', 'cat ../x', 'ls; rm a']) {
    assert.equal(commandClass(c), 'Unknown', c);
  }
});

test('T19 scanText flags each known secret in each encoding of C5 (native\'s rules)', () => {
  // C16 (AG2): scanText(text, secrets) returns { flagged, redacted }; this test reads flagged.
  const secret = 'S3CRET-VALUE-0042';
  const forms = {
    plain: `the value is ${secret} here`,
    base64: Buffer.from(secret).toString('base64'),
    urlEncoded: encodeURIComponent(secret),
    hex: Buffer.from(secret).toString('hex'),
    'KEY=value': `API_KEY=${secret}`,
    'password: value': `password: ${secret}`,
  };
  for (const [name, text] of Object.entries(forms)) {
    assert.equal(scanText(text, [secret]).flagged, true, name);
  }
  assert.equal(scanText('nothing to see here', [secret]).flagged, false, 'clean text');
});
