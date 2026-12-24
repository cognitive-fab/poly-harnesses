// T5, T27, T28: the admitted build's shape, read from manifest() (C11, C6, C7, R26,
// R35, R36). No team is opened; the manifest is the host's admitted build.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { manifest } from '../host/harness.mjs';

// Every effect kind named in C11's table, one rule each.
const C11_KINDS = [
  'fs.outside', 'tool.unknown', 'shell.destroy', 'fs.read', 'fs.search', 'shell.read',
  'board.read', 'fs.write', 'shell.write', 'board.note', 'chat.post', 'chat.direct',
  'git.push', 'git.fetch', 'work.verify', 'git.merge', 'coord.request', 'tool.classify',
  'output.scan', 'output.keep', 'output.redact', 'decision.agent',
];

test('T5 every effect kind in manifest() has a rule in C11\'s table', async () => {
  const { effects } = await manifest();
  // SPEC reading: the policy's rules cannot be read through the host, so C11's table is
  // the reference: each kind the build declares must be one of the table's kinds.
  const unruled = effects.map((e) => e.kind).filter((k) => !C11_KINDS.includes(k));
  assert.deepEqual([...new Set(unruled)], []);
});

test('T27 no machine sends Halt, Start or Want: those come only from the host', async () => {
  const { sends } = await manifest();
  const hostOnly = sends.filter((s) => ['Halt', 'Start', 'Want'].includes(s.action));
  assert.deepEqual(hostOnly, []);
});

test('T27 every send of SubTask goes to from or holder; every send of Worker goes to on or to t', async () => {
  const { sends } = await manifest();
  for (const s of sends.filter((x) => x.machine === 'SubTask')) {
    assert.ok(['from', 'holder'].includes(s.to), `SubTask ${s.action} sends to ${s.to}`);
  }
  for (const s of sends.filter((x) => x.machine === 'Worker')) {
    assert.ok(['on', 't'].includes(s.to), `Worker ${s.action} sends to ${s.to}`);
  }
});

test('T28 merge (git.merge) is declared only by SubTask', async () => {
  const { effects } = await manifest();
  const merges = effects.filter((e) => e.kind === 'git.merge');
  assert.ok(merges.length > 0, 'no git.merge effect declared');
  for (const m of merges) assert.equal(m.machine, 'SubTask');
});

test('T28 every egress effect has a target, and no effect has kind web.access', async () => {
  const { effects } = await manifest();
  // SPEC reading: C16 does not export the service addresses, so "the exact address" is
  // asserted only as: a non-empty list of plain strings with no wildcard. Step c must
  // compare the targets with the host's Gitea, Mattermost and board addresses.
  for (const e of effects.filter((x) => (x.labels ?? []).includes('egress:external'))) {
    assert.ok(Array.isArray(e.targets) && e.targets.length > 0, `${e.machine}.${e.effect} has no target`);
    for (const t of e.targets) {
      assert.equal(typeof t, 'string', `${e.machine}.${e.effect} target is not a string`);
      assert.ok(!/[*]|any/i.test(t), `${e.machine}.${e.effect} target ${t} is not exact`);
    }
  }
  assert.ok(!effects.some((e) => e.kind === 'web.access'), 'a web.access effect is declared');
});
