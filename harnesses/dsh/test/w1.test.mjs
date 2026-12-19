// Tests for amendment W1 (words that bash changes, and attached option values), test T27.
// Written from the amendment text alone, before the code (rule 7a).
//
// T27 lists `grep -f/etc/passwd x` and `grep -rf../x y` twice: among "the five
// commands above" under rule 3, and again under rule 4. They hold no quote or
// backslash, so each has one test here, named by rule 4.

import { test } from 'node:test';
import assert from 'node:assert/strict';

const load = () => import(new URL('../host/harness.mjs', import.meta.url).href);

const cases = [];
const add = (rule, command, expected, label) => cases.push({ rule, command, expected, label });

// Rule 3: quotes and backslashes.
add('rule 3', "cat '/etc/passwd'", 'Unknown');
add('rule 3', 'cat "/etc"/passwd', 'Unknown');
add('rule 3', 'cat .\\./x', 'Unknown');
add('rule 3', "find . '-delete'", 'Unknown');
add('rule 3', 'find . -\\delete', 'Unknown');
add('rule 3', 'find . "-exec" rm x', 'Unknown');
add('rule 3', "git diff '--output=x'", 'Unknown');
add('rule 3', "rg '--pre=sh' todo", 'Unknown');
add('rule 3', 'git log "--textconv"', 'Unknown');
add('rule 3', 'cat notes\\.txt', 'Unknown');

// Rule 4: attached option values.
add('rule 4', 'grep -f/etc/passwd x', 'Unknown');
add('rule 4', 'grep -rf../x y', 'Unknown');
add('rule 4', 'ls -I/etc', 'Unknown');
add('rule 4', 'grep -fC:/x y', 'Unknown');
add('rule 4', 'head -c../x', 'Unknown');
add('rule 4', 'tail -n/etc/x', 'Unknown');

// Rule 2: control and non-ASCII characters.
add('rule 2', 'cat a' + '\u0000' + 'b', 'Unknown');
add('rule 2', 'cat a' + '\t' + 'b', 'Unknown');
add('rule 2', 'cat a' + '\u001b' + 'b', 'Unknown');
add('rule 2', 'cat a' + '\u007f' + 'b', 'Unknown');
add('rule 2', 'cat caf' + '\u00e9' + '.txt', 'Unknown');
add('rule 2', 'cat a' + '\u00a0' + 'b', 'Unknown');
add('rule 2', 'ls' + '\u2028' + 'x', 'Unknown');

// Rule 1: length.
const tooLong = 'cat ' + 'a'.repeat(65533);
const longest = 'cat ' + 'a'.repeat(65532);
add('rule 1', tooLong, 'Unknown', "'cat ' + 65533 letters a (65537 characters)");

// Unchanged by W1.
add('unchanged', 'cat notes.txt', 'ShellRead');
add('unchanged', 'ls -la', 'ShellRead');
add('unchanged', 'grep -i todo notes.txt', 'ShellRead');
add('unchanged', 'tail -n 5 notes.txt', 'ShellRead');
add('unchanged', 'git log --oneline', 'ShellRead');
add('unchanged', 'cat src/a.txt', 'ShellRead');
add('unchanged', longest, 'ShellRead', "'cat ' + 65532 letters a (65536 characters, the longest allowed)");

const lengths = new Map([
  [tooLong, 65537],
  [longest, 65536],
]);

for (const { rule, command, expected, label } of cases) {
  const shown = label ?? JSON.stringify(command);
  test(`W1 ${rule}: commandClass(${shown}) is ${expected}`, async () => {
    if (lengths.has(command)) {
      assert.equal(command.length, lengths.get(command), 'test input has the length T27 gives');
    }
    const { commandClass } = await load();
    assert.equal(commandClass(command), expected);
  });
}

// Through classOf.
const calls = [
  { call: { tool: 'bash', command: "cat '/etc/passwd'" }, expected: 'Unknown', rule: 'rule 3' },
  { call: { tool: 'bash', command: 'cat notes.txt' }, expected: 'ShellRead', rule: 'unchanged' },
];

for (const { call, expected, rule } of calls) {
  const text = JSON.stringify(call);
  test(`W1 ${rule}: classOf(${JSON.stringify(text)}) is ${expected}`, async () => {
    const { classOf } = await load();
    assert.equal(classOf(text), expected);
  });
}
