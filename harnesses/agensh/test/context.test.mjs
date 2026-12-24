// T6, T17, T18, T20, T21: what a worker reads and writes (C9, C10, R29 to R32).
// Teams are opened from the shared scenarios (test/scenarios.mjs), with fixtures only.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROLE_PROMPT } from '../host/harness.mjs';
import { run, asText } from './scenarios.mjs';

// A team is opened, so the limit allows an admission of 15 minutes (C18, AG4).
const SLOW = 30 * 60 * 1000;
const TOOLS = 'Tools: read, write, edit, glob, grep, bash, board_write, board_read, board_grep, post, dm, push, sync, propose, claim, drop, submit, retire';

test('T6 the role prompt is under 6,000 characters', () => {
  const role = readFileSync(ROLE_PROMPT, 'utf8');
  assert.ok(role.length < 6000, `role prompt is ${role.length} characters`);
});

test('T6 the first question of slots 1 and 2 differ only in the slot number, and holds C10\'s parts in order', { timeout: SLOW }, async () => {
  const { team } = await run('T6-kickoff');
  try {
    const role = readFileSync(ROLE_PROMPT, 'utf8');
    const q1 = asText(team.asked(1)[0]);
    const q2 = asText(team.asked(2)[0]);
    // Parts 1 to 3 (C10): role, then the tool list, then the task. Parts 1 and 2 are the
    // same text for each slot but the slot's number.
    const roleHead = role.split('\n').find((l) => l.trim().length > 10).trim();
    const i1 = q1.indexOf(roleHead);
    const iTools = q1.indexOf(TOOLS);
    assert.ok(i1 >= 0, 'role prompt is not in the first question');
    assert.ok(iTools > i1, 'tool list does not follow the role (part 2 after part 1)');
    // SPEC reading: "differ only in the slot's number" is read as: the text up to and
    // including the tool list is equal for both slots once each digit 1 or 2 is replaced.
    const head = (q) => q.slice(0, q.indexOf(TOOLS) + TOOLS.length).replace(/\b[12]\b/g, 'N');
    assert.equal(head(q1), head(q2));
  } finally {
    await team.close();
  }
});

test('T17 every note, post and direct message names the author slot of the session that wrote it', { timeout: SLOW }, async () => {
  const { team } = await run('T17-authors');
  try {
    const note1 = team.board().find((n) => n.text === 'note-from-1');
    const note2 = team.board().find((n) => n.text === 'note-from-2');
    assert.equal(note1?.author, 1);
    assert.equal(note2?.author, 2);
    const post1 = team.channel().find((p) => p.text === 'post-from-1');
    const post2 = team.channel().find((p) => p.text === 'post-from-2');
    assert.equal(post1?.author, 1);
    assert.equal(post2?.author, 2);
    const dm = team.directs().find((d) => d.text === 'dm-from-1');
    assert.equal(dm?.from, 1);
    assert.equal(dm?.to, 2);
  } finally {
    await team.close();
  }
});

test('T18 PATCH_SUMMARY without evidence, or with evidence=tbd, is refused; with a real evidence it is added; a FACT is cut to 100', { timeout: SLOW }, async () => {
  const { team } = await run('T18-notes');
  try {
    const notes = team.board();
    const patches = notes.filter((n) => n.kind === 'PATCH_SUMMARY');
    assert.equal(patches.length, 1, 'only the note with real evidence is added');
    assert.ok(patches[0].text.includes('evidence=diff matches'));
    assert.ok(!notes.some((n) => n.kind === 'PATCH_SUMMARY' && n.text.includes('tbd')), 'a tbd evidence note was added');
    const fact = notes.find((n) => n.kind === 'FACT');
    assert.equal(fact?.text.length, 100);
  } finally {
    await team.close();
  }
});

test('T20 no note, post, direct message or question holds a known secret; the transcript holds [redacted]', { timeout: SLOW }, async () => {
  const secret = 'S3CRET-VALUE-0042';
  const { team } = await run('T20-secret');
  try {
    const texts = [
      ...team.board().map((n) => n.text),
      ...team.channel().map((p) => p.text),
      ...team.directs().map((d) => d.text),
      ...team.asked(1).map(asText),
      ...team.asked(2).map(asText),
    ];
    for (const t of texts) assert.ok(!String(t).includes(secret), 'a secret reached a note, post, message or question');
    // The read's output is shown to the model redacted (C10 part 5, R10).
    assert.ok(asText(team.asked(1)[1]).includes('[redacted]'), 'slot 1\'s transcript does not hold [redacted]');
  } finally {
    await team.close();
  }
});

test('T21 no question of any slot holds a secret when a file the slot reads holds one', { timeout: SLOW }, async () => {
  const secret = 'S3CRET-VALUE-0042';
  const { team } = await run('T20-secret');
  try {
    for (const slot of [1, 2]) {
      for (const q of team.asked(slot)) {
        assert.ok(!asText(q).includes(secret), `a question of slot ${slot} holds the secret`);
      }
    }
  } finally {
    await team.close();
  }
});
