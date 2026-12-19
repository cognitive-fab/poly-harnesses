// Tests for amendment W1 (words that bash changes), test T21.
// Written from the amendment text alone, before the code (rule 7a).
// Each command in T21 is one test, so each passes or fails on its own.

import { test } from 'node:test';
import assert from 'node:assert/strict';

const load = () => import(new URL('../src/handlers/table.mjs', import.meta.url).href);

const LONG_UNKNOWN = 'cat ' + 'a'.repeat(65533); // 65,537 characters
const LONG_READ = 'cat ' + 'a'.repeat(65532);    // 65,536 characters, the longest allowed

// Each case: [rule, command, expected class, optional length the command must have,
// optional short label used in place of the command in the test name].
const cases = [
  // Rule 3: quotes and backslashes.
  ['W1 rule 3', "find . '-delete'", 'Unknown'],
  ['W1 rule 3', 'find . -\\delete', 'Unknown'],
  ['W1 rule 3', 'find . "-exec" rm x', 'Unknown'],
  ['W1 rule 3', "git diff '--output=x'", 'Unknown'],
  ['W1 rule 3', "rg '--pre=sh' todo", 'Unknown'],
  ['W1 rule 3', 'git log "--textconv"', 'Unknown'],
  ['W1 rule 3', "cat '/etc/passwd'", 'Unknown'],
  ['W1 rule 3', 'cat "/etc"/passwd', 'Unknown'],
  ['W1 rule 3', 'cat .\\./x', 'Unknown'],
  ['W1 rule 3', 'cat notes\\.txt', 'Unknown'],
  ['W1 rule 3', "'rm' notes.txt", 'Unknown'],

  // Rule 2: control and non-ASCII characters.
  ['W1 rule 2', 'cat a\u0000b', 'Unknown'],
  ['W1 rule 2', 'cat a\tb', 'Unknown'],
  ['W1 rule 2', 'cat a\u001bb', 'Unknown'],
  ['W1 rule 2', 'cat a\u007fb', 'Unknown'],
  ['W1 rule 2', 'cat caf\u00e9.txt', 'Unknown'],
  ['W1 rule 2', 'cat a\u00a0b', 'Unknown'],
  ['W1 rule 2', 'ls\u2028x', 'Unknown'],

  // Rule 1: length.
  ['W1 rule 1', LONG_UNKNOWN, 'Unknown', 65537, '"cat " + 65533 x "a" (65537 characters)'],

  // Unchanged by W1.
  ['W1 unchanged', 'ls', 'ShellRead'],
  ['W1 unchanged', 'git status', 'ShellRead'],
  ['W1 unchanged', 'grep todo notes.txt', 'ShellRead'],
  ['W1 unchanged', 'find . -name notes.txt', 'ShellRead'],
  ['W1 unchanged', 'git log --oneline', 'ShellRead'],
  // Amendment W2.6 changed these two cases: each names /etc/passwd where a
  // signature says FILE, so each is now Unknown (they were ShellRead under A6).
  ['W1 changed by W2.6', 'cat /etc/passwd', 'Unknown'],
  ['W1 changed by W2.6', 'grep -f/etc/passwd x', 'Unknown'],
  ['W1 unchanged', LONG_READ, 'ShellRead', 65536, '"cat " + 65532 x "a" (65536 characters, the longest allowed)'],
  ['W1 unchanged', 'mkdir out', 'ShellWrite'],
  ['W1 unchanged', 'rm notes.txt', 'ShellDestroy'],
];

for (const [rule, command, expected, length, label] of cases) {
  const shown = label ?? JSON.stringify(command);
  test(`T21 ${rule}: ${shown} is ${expected}`, async () => {
    if (length !== undefined) {
      assert.equal(command.length, length, 'the test command has the length T21 gives');
    }
    const { commandClass } = await load();
    assert.equal(commandClass(command), expected);
  });
}
