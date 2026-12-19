// Tests of the module check and the system prompt: T1, T2, T3 of C12 (SPEC.md).
// Written from harnesses/pi/SPEC.md alone (rule 7a).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const TIMEOUT = 300000;

// True when the output names `name` as a whole name, so that ends is not found inside final-ends.
const names = (out, name) => new RegExp(`(?<![\\w-])${name.replace(/-/g, '\\-')}(?![\\w-])`).test(out);

// The host is loaded lazily so that each test fails on its own.
const load = () => import(new URL('../host/harness.mjs', import.meta.url).href);

// Every property of C9, by name.
const C9_PROPERTIES = [
  'calls-bounded',
  'ends',
  'final-ends',
  'classify-after-tool-reading',
  'read-inside',
  'write-inside',
  'edit-inside',
  'shell-read-class',
  'shell-write-class',
  'shell-destroy-class',
  'stopped-has-a-reason',
  'done-is-final',
  'no-outside-file',
  'no-unknown-command',
  'plan-mode-no-write',
];

test('T1: checkModule() is CLEAN and its output names each property of C9', { timeout: TIMEOUT }, async () => {
  const { checkModule } = await load();
  const { verdict, output } = await checkModule();
  assert.equal(verdict, 'CLEAN', `poly check verdict was ${verdict}:\n${output}`);
  assert.equal(typeof output, 'string');
  for (const name of C9_PROPERTIES) {
    assert.ok(names(output, name), `the output of checkModule() does not name ${name}`);
  }
});

// The seeds S1, S2 and S3 of C11, and the name each output must hold.
const SEEDS = [
  { id: 'S1', seed: 'outside-reads', named: 'read-inside' },
  { id: 'S2', seed: 'unknown-runs', named: 'shell-read-class' },
  { id: 'S3', seed: 'outside-allowed', named: 'no-outside-file' },
];

for (const { id, seed, named } of SEEDS) {
  test(`T2 ${id}: checkModule({ seed: "${seed}" }) is not CLEAN and names ${named}`, { timeout: TIMEOUT }, async () => {
    const { checkModule } = await load();
    const { verdict, output } = await checkModule({ seed });
    assert.equal(typeof verdict, 'string');
    assert.notEqual(verdict, 'CLEAN', `seed ${seed} was not seen:\n${output}`);
    assert.equal(typeof output, 'string');
    assert.ok(names(output, named), `the output for seed ${seed} does not name ${named}:\n${output}`);
  });
}

test('T3: the system prompt is under 4,000 characters and its tool lines are exactly read, write, edit and bash', { timeout: TIMEOUT }, async () => {
  const { SYSTEM_PROMPT, MODULE_DIR } = await load();
  assert.ok(path.isAbsolute(MODULE_DIR), 'MODULE_DIR is an absolute path (C10)');
  assert.ok(path.isAbsolute(SYSTEM_PROMPT), 'SYSTEM_PROMPT is an absolute path (C10)');
  assert.equal(
    path.resolve(SYSTEM_PROMPT),
    path.resolve(MODULE_DIR, 'src', 'prompt', 'system.md'),
    'SYSTEM_PROMPT is src/prompt/system.md of the module (C2, C10)',
  );
  const text = readFileSync(SYSTEM_PROMPT, 'utf8');
  assert.ok(text.length > 0, 'the system prompt is not empty');
  assert.ok(text.length < 4000, `the system prompt has ${text.length} characters, not under 4,000 (C4)`);
  // A tool line starts with "- " and the tool's name in backticks (C4, D3).
  const tools = text
    .split(/\r?\n/)
    .map((line) => /^- `([^`]+)`/.exec(line))
    .filter((m) => m !== null)
    .map((m) => m[1]);
  assert.deepEqual(
    [...tools].sort(),
    ['bash', 'edit', 'read', 'write'],
    `the tool lines of the system prompt are exactly read, write, edit and bash, one line each: ${tools.join(', ')}`,
  );
});
