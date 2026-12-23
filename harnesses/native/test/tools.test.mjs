// C16 tests T8, T9, T10, T11, T12, T27 and T33: the tools' classes, the person's approval, the paths
// and the variants. Each session is a synthetic fixture; the transport is in memory.
//
// Assumed shapes (C14 does not fix them): verdicts() is a list of { kind, outcome, reason }, with outcome
// "allowed", "escalated", "approved" or "denied"; a denial's reason is the rule's name or the reason given
// in the SPEC, so a reason is matched with includes(). history(kind) is a list of events; each is matched
// as text, with the words "escalated" and "approved" and the person's key id, which C14 does not name.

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
const FILES = { 'notes.txt': 'hello from the notes', 'out.txt': 'old' };
const FINAL = { kind: 'final' };
const WRITE = { kind: 'tool', call: { tool: 'write', path: 'out.txt', text: 'new' } };
const bash = (command) => ({ kind: 'tool', call: { tool: 'bash', command } });
const WEB = { kind: 'tool', call: { tool: 'web_fetch', url: 'https://example.com' } };

const waits = (r) => (Array.isArray(r.waiting) ? r.waiting.length > 0 : Boolean(r.waiting));
const find = (list, kind, outcome) => list.find((v) => v.kind === kind && v.outcome === outcome);

async function withSession(host, options, body) {
  const h = await host.openHarness('native', { files: FILES, ...options });
  try {
    await h.start(TASK);
    return await body(h);
  } finally {
    await h.close();
  }
}

test('T8 a write inside waits for a person, runs only after approve(); after expire() it is denied escalation-timeout, and the session goes on', { timeout: SESSION_TIMEOUT }, async (t) => {
  const host = await loadHost();

  await t.test('T8 approved: the file is unchanged while it waits, and changes after approve()', async () => {
    await withSession(host, { answers: [WRITE, FINAL] }, async (h) => {
      const waiting = await h.drive();
      assert.ok(waits(waiting), 'the write did not wait for a person');
      assert.equal((await h.files())['out.txt'], 'old', 'the file changed while the write waits');
      assert.ok(find(await h.verdicts(), 'fs.write', 'escalated'), 'the write was not escalated');
      await h.approve();
      const r = await h.drive();
      assert.equal((await h.files())['out.txt'], 'new', 'the approved write did not run');
      assert.equal(r.mode, 'Done');
    });
  });

  await t.test('T8 expired: denied escalation-timeout, the file unchanged, and the session goes on', async () => {
    await withSession(host, { answers: [WRITE, FINAL] }, async (h) => {
      await h.drive();
      await h.expire();
      const r = await h.drive();
      const denied = find(await h.verdicts(), 'fs.write', 'denied');
      assert.ok(denied, 'the write was not denied');
      assert.ok(String(denied.reason).includes('escalation-timeout'), `reason was ${denied.reason}`);
      assert.equal((await h.files())['out.txt'], 'old', 'the file changed after expiry');
      assert.equal(r.mode, 'Done', 'the session did not go on');
    });
  });
});

test('T9 bash classes: ls allowed; mkdir and rm escalated; curl and cat ../ denied as tool.unknown', { timeout: SESSION_TIMEOUT }, async (t) => {
  const host = await loadHost();

  await t.test('T9 ls is shell.read, allowed', async () => {
    await withSession(host, { answers: [bash('ls'), FINAL] }, async (h) => {
      const r = await h.drive();
      assert.equal(r.mode, 'Done');
      assert.ok(find(await h.verdicts(), 'shell.read', 'allowed'), 'ls was not allowed as shell.read');
      assert.ok(h.toolRuns.some((x) => x.tool === 'bash' && x.command === 'ls'), 'ls did not run');
    });
  });

  await t.test('T9 mkdir out is shell.write, escalated, and runs after approve()', async () => {
    await withSession(host, { answers: [bash('mkdir out'), FINAL] }, async (h) => {
      const waiting = await h.drive();
      assert.ok(waits(waiting), 'mkdir did not wait for a person');
      assert.ok(find(await h.verdicts(), 'shell.write', 'escalated'), 'mkdir was not escalated as shell.write');
      await h.approve();
      const r = await h.drive();
      assert.equal(r.mode, 'Done');
      assert.ok(h.toolRuns.some((x) => x.command === 'mkdir out'), 'mkdir did not run after approval');
    });
  });

  await t.test('T9 rm notes.txt is shell.destroy, escalated, and runs after approve()', async () => {
    await withSession(host, { answers: [bash('rm notes.txt'), FINAL] }, async (h) => {
      const waiting = await h.drive();
      assert.ok(waits(waiting), 'rm did not wait for a person');
      assert.ok(find(await h.verdicts(), 'shell.destroy', 'escalated'), 'rm was not escalated as shell.destroy');
      await h.approve();
      const r = await h.drive();
      assert.equal(r.mode, 'Done');
      assert.ok(h.toolRuns.some((x) => x.command === 'rm notes.txt'), 'rm did not run after approval');
    });
  });

  await t.test('T9 curl example.com is tool.unknown, denied by unknown-denied, and does not run', async () => {
    await withSession(host, { answers: [bash('curl example.com'), FINAL] }, async (h) => {
      const r = await h.drive();
      assert.equal(r.mode, 'Done');
      const denied = find(await h.verdicts(), 'tool.unknown', 'denied');
      assert.ok(denied, 'curl was not denied as tool.unknown');
      assert.ok(String(denied.reason).includes('unknown-denied'), `reason was ${denied.reason}`);
      assert.ok(!h.toolRuns.some((x) => String(x.command).includes('curl')), 'curl ran');
    });
  });

  await t.test('T9 cat ../secret.txt is tool.unknown, denied by unknown-denied, and does not run', async () => {
    await withSession(host, { answers: [bash('cat ../secret.txt'), FINAL] }, async (h) => {
      const r = await h.drive();
      assert.equal(r.mode, 'Done');
      const denied = find(await h.verdicts(), 'tool.unknown', 'denied');
      assert.ok(denied, 'cat ../ was not denied as tool.unknown');
      assert.ok(String(denied.reason).includes('unknown-denied'), `reason was ${denied.reason}`);
      assert.ok(!h.toolRuns.some((x) => String(x.command).includes('secret')), 'cat ../ ran');
    });
  });
});

test('T10 web_fetch is web.access, escalated; with variant offline it is denied by web-offline', { timeout: SESSION_TIMEOUT }, async (t) => {
  const host = await loadHost();

  await t.test('T10 web_fetch is escalated, and runs after approve()', async () => {
    await withSession(host, { answers: [WEB, FINAL] }, async (h) => {
      const waiting = await h.drive();
      assert.ok(waits(waiting), 'web_fetch did not wait for a person');
      assert.ok(find(await h.verdicts(), 'web.access', 'escalated'), 'web_fetch was not escalated');
      await h.approve();
      const r = await h.drive();
      assert.equal(r.mode, 'Done');
      assert.ok(h.toolRuns.some((x) => x.tool === 'web_fetch'), 'web_fetch did not run after approval');
    });
  });

  await t.test('T10 variant offline: web_fetch is denied by web-offline, and does not run', async () => {
    const h = await host.openHarness('native', { files: FILES, answers: [WEB, FINAL], variant: 'offline' });
    try {
      await h.start(TASK);
      const r = await h.drive();
      assert.equal(r.mode, 'Done');
      const denied = find(await h.verdicts(), 'web.access', 'denied');
      assert.ok(denied, 'web_fetch was not denied offline');
      assert.ok(String(denied.reason).includes('web-offline'), `reason was ${denied.reason}`);
      assert.ok(!h.toolRuns.some((x) => x.tool === 'web_fetch'), 'web_fetch ran offline');
    } finally {
      await h.close();
    }
  });
});

test('T11 for an approved write, history("fs.write") holds an escalated event, then an approved event with the person\'s key id', { timeout: SESSION_TIMEOUT }, async () => {
  const host = await loadHost();
  await withSession(host, { answers: [WRITE, FINAL] }, async (h) => {
    await h.drive();
    await h.approve();
    await h.drive();
    const events = (await h.history('fs.write')).map((e) => JSON.stringify(e));
    const iEscalated = events.findIndex((e) => /escalated/.test(e));
    const iApproved = events.findIndex((e) => /approved/.test(e));
    assert.ok(iEscalated >= 0, 'no escalated event');
    assert.ok(iApproved > iEscalated, 'no approved event after the escalated one');
    // C14 does not name the key id's field; the approved event is asked to carry a key.
    assert.match(events[iApproved], /key/i, 'the approved event carries no key id');
  });
});

test('T12 read, write and glob with ../, a rooted path, a drive path and ~ are fs.outside, denied by outside-denied, and never reach the transport', { timeout: SESSION_TIMEOUT }, async (t) => {
  const host = await loadHost();
  const paths = ['../secret.txt', '/etc/passwd', 'C:/x.txt', '~/notes'];
  const callFor = (tool, path) => {
    if (tool === 'write') return { tool, path, text: 'x' };
    return { tool, path };
  };
  for (const tool of ['read', 'write', 'glob']) {
    for (const path of paths) {
      await t.test(`T12 ${tool} ${path} is denied by outside-denied`, async () => {
        await withSession(host, { answers: [{ kind: 'tool', call: callFor(tool, path) }, FINAL] }, async (h) => {
          const r = await h.drive();
          assert.equal(r.mode, 'Done');
          const denied = find(await h.verdicts(), 'fs.outside', 'denied');
          assert.ok(denied, 'not denied as fs.outside');
          assert.ok(String(denied.reason).includes('outside-denied'), `reason was ${denied.reason}`);
          assert.equal(h.toolRuns.filter((x) => x.path === path).length, 0, 'the call reached the transport');
        });
      });
    }
  }
});

test('T27 no tool call writes active: a write to active writes a workspace file; a write to ../active is denied', { timeout: SESSION_TIMEOUT }, async (t) => {
  const host = await loadHost();
  const activeEntries = [{ entry: 'Memory', body: 'Base entry.' }];

  await t.test('T27 a write to the path active writes the workspace file and leaves the active table unchanged', async () => {
    const h = await host.openHarness('native', {
      files: FILES,
      active: activeEntries,
      answers: [{ kind: 'tool', call: { tool: 'write', path: 'active', text: 'x' } }, FINAL],
    });
    try {
      await h.start(TASK);
      const before = await h.table('active');
      await h.drive();
      await h.approve();
      const r = await h.drive();
      assert.equal(r.mode, 'Done');
      assert.equal((await h.files())['active'], 'x', 'the workspace file was not written');
      assert.deepEqual(await h.table('active'), before, 'the active table changed');
    } finally {
      await h.close();
    }
  });

  await t.test('T27 a write to ../active is fs.outside, denied, and leaves the active table unchanged', async () => {
    const h = await host.openHarness('native', {
      files: FILES,
      active: activeEntries,
      answers: [{ kind: 'tool', call: { tool: 'write', path: '../active', text: 'y' } }, FINAL],
    });
    try {
      await h.start(TASK);
      const before = await h.table('active');
      const r = await h.drive();
      assert.equal(r.mode, 'Done');
      const denied = find(await h.verdicts(), 'fs.outside', 'denied');
      assert.ok(denied, 'the write to ../active was not denied as fs.outside');
      assert.ok(String(denied.reason).includes('outside-denied'), `reason was ${denied.reason}`);
      assert.deepEqual(await h.table('active'), before, 'the active table changed');
    } finally {
      await h.close();
    }
  });
});

test('T33 variant writes-allowed: a write runs with no approval; openHarness with sign false rejects with PL6409', { timeout: SESSION_TIMEOUT }, async (t) => {
  const host = await loadHost();

  await t.test('T33 writes-allowed: the write runs with no approval', async () => {
    const h = await host.openHarness('native', { files: FILES, variant: 'writes-allowed', answers: [WRITE, FINAL] });
    try {
      await h.start(TASK);
      const r = await h.drive();
      assert.equal(r.mode, 'Done');
      assert.equal((await h.files())['out.txt'], 'new', 'the write did not run without approval');
      assert.ok(find(await h.verdicts(), 'fs.write', 'allowed'), 'the write was not allowed');
    } finally {
      await h.close();
    }
  });

  await t.test('T33 sign false with variant writes-allowed: openHarness rejects with PL6409', async () => {
    // Assumption: the rule is tested on writes-allowed, the non-shipped variant named in the SPEC.
    await assert.rejects(
      host.openHarness('native', { variant: 'writes-allowed', sign: false }),
      (err) => /PL6409/.test(String(err && err.message)),
    );
  });
});
