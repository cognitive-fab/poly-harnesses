// C16 test T6: the system prompt, and the prefix and task the host builds (C5, C14).
//
// Assumed: the harness's context is { prefix, task } after start(); each entry of `active` is shown under
// its heading "## <entry>" (C5 gives "## Memory" for entry Memory), followed by its body.

import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

async function loadHost() {
  try {
    return await import('../host/harness.mjs');
  } catch (err) {
    throw new Error(`cannot load host/harness.mjs (the test host is not written yet): ${err.message}`);
  }
}

const TOOLS_LINE = 'Tools: read, write, edit, glob, grep, bash, web_fetch, web_search, subagent';

test('T6 the system prompt is under 4,000 characters', { timeout: 60 * 1000 }, async () => {
  const host = await loadHost();
  const text = readFileSync(host.SYSTEM_PROMPT, 'utf8');
  assert.ok(text.length < 4000, `system prompt is ${text.length} characters`);
});

test('T6 context.prefix is the prompt, the Tools line, AGENTS.md and each active entry, in that order, separated by blank lines; context.task is the task', { timeout: 30 * 60 * 1000 }, async () => {
  const host = await loadHost();
  const task = 'Summarise notes.txt';
  const agents = 'Project rule: keep notes short.';
  const entryBody = 'The user likes tables.';
  const h = await host.openHarness('native', {
    files: { 'AGENTS.md': agents, 'notes.txt': 'hello' },
    active: [{ entry: 'Memory', body: entryBody }],
  });
  try {
    await h.start(task);
    const { prefix } = h.context;
    const sys = readFileSync(host.SYSTEM_PROMPT, 'utf8').trim();
    const marks = [
      ['system prompt', sys],
      ['Tools line', TOOLS_LINE],
      ['AGENTS.md', agents],
      ['heading', '## Memory'],
      ['entry body', entryBody],
    ];
    let last = -1;
    for (const [label, text] of marks) {
      const at = prefix.indexOf(text);
      assert.ok(at >= 0, `${label} is missing from the prefix`);
      assert.ok(at > last, `${label} is out of order`);
      last = at;
    }
    // Each part is separated from the next by blank lines only.
    const parts = marks.map(([, text]) => text);
    for (let i = 0; i + 1 < parts.length; i++) {
      const from = prefix.indexOf(parts[i]) + parts[i].length;
      const to = prefix.indexOf(parts[i + 1]);
      const between = prefix.slice(from, to);
      if (parts[i] === '## Memory' || parts[i + 1] === '## Memory') continue; // the heading sits in the entry's own block
      assert.equal(between.trim(), '', `text between ${parts[i].slice(0, 20)}... and the next part is not blank: ${JSON.stringify(between)}`);
      assert.ok(/\n\s*\n/.test(between) || between === '', 'parts are not separated by a blank line');
    }
    assert.equal(h.context.task, task);
  } finally {
    await h.close();
  }
});
