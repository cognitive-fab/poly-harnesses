// T16 (amendment K1): the host makes one key folder when it is imported,
// and removes it when the process exits.
//
// Each case runs a child Node process. The child imports host/harness.mjs,
// calls none of its functions, lists os.tmpdir() and prints that listing.
// Then it ends in one of the four ways K1 lists. The test checks the
// listing the child printed while it ran, the child's exit code, and the
// folder after the child exited.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ID = 'T16';
const PREFIX = 'core-loop-keys-';
const HOST_URL = new URL('../host/harness.mjs', import.meta.url).href;
const HARNESS_DIR = fileURLToPath(new URL('..', import.meta.url));
const LIST_TAG = 'K1LIST ';
const ACT_TAG = 'K1ACT ';
const CHILD_TIMEOUT_MS = 120_000;
const TEST_TIMEOUT_MS = 180_000;

// The child's code. It is a fixed text: the host URL and the way to end
// come in through environment variables. It writes with fs.writeSync so
// that the lines reach the pipe before the process ends.
const CHILD_CODE = [
  "import fs from 'node:fs';",
  "import os from 'node:os';",
  'await import(process.env.K1_HOST);',
  'const tmp = os.tmpdir();',
  'const entries = fs.readdirSync(tmp, { withFileTypes: true })',
  '  .map((e) => ({ name: e.name, isDir: e.isDirectory() }));',
  `fs.writeSync(1, ${JSON.stringify(LIST_TAG)} + JSON.stringify({ tmp, entries }) + '\\n');`,
  'const mode = process.env.K1_MODE;',
  `fs.writeSync(1, ${JSON.stringify(ACT_TAG)} + mode + '\\n');`,
  "if (mode === 'exit') process.exit(3);",
  "if (mode === 'throw') setTimeout(() => { throw new Error('K1 child throws on purpose'); }, 0);",
  "if (mode === 'reject') Promise.reject(new Error('K1 child rejects on purpose'));",
].join('\n');

// The four ways to exit, and the exit code each one must give.
// A thrown error that nothing catches, and a rejected promise that
// nothing handles, end a Node process with code 1.
const CASES = [
  { mode: 'normal', code: 0, title: 'normal end, nothing left to run' },
  { mode: 'exit', code: 3, title: 'process.exit with code 3' },
  { mode: 'throw', code: 1, title: 'error thrown and not caught' },
  { mode: 'reject', code: 1, title: 'promise rejected and not handled' },
];

// The child keeps the rest of the environment. Any temp variable, in any
// letter case, is dropped first, so the child sees only the new folder.
function childEnv(dir, mode) {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (/^(tmpdir|tmp|temp)$/i.test(key)) continue;
    env[key] = value;
  }
  env.TMPDIR = dir;
  env.TMP = dir;
  env.TEMP = dir;
  env.K1_HOST = HOST_URL;
  env.K1_MODE = mode;
  return env;
}

function findLine(stdout, tag) {
  return stdout.split(/\r?\n/).find((line) => line.startsWith(tag));
}

for (const c of CASES) {
  test(`${ID} key folder exists while the child runs and is gone after: ${c.title}`, { timeout: TEST_TIMEOUT_MS }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'k1-t16-'));
    try {
      const result = spawnSync(
        process.execPath,
        ['--input-type=module', '-e', CHILD_CODE],
        {
          cwd: HARNESS_DIR,
          env: childEnv(dir, c.mode),
          stdio: ['ignore', 'pipe', 'pipe'],
          encoding: 'utf8',
          timeout: CHILD_TIMEOUT_MS,
          windowsHide: true,
        },
      );
      const stdout = result.stdout ?? '';
      const stderr = result.stderr ?? '';
      const report = `\nstatus: ${result.status}\nsignal: ${result.signal}\nstdout:\n${stdout}\nstderr:\n${stderr}`;

      assert.equal(result.error, undefined, `the child could not run or timed out: ${result.error}${report}`);
      assert.equal(result.signal, null, `the child was killed by a signal${report}`);

      // What the child saw while it ran.
      const listLine = findLine(stdout, LIST_TAG);
      assert.ok(listLine, `the child printed no listing, so it ended before it listed the folder${report}`);
      const seen = JSON.parse(listLine.slice(LIST_TAG.length));
      assert.equal(
        path.resolve(seen.tmp),
        path.resolve(dir),
        `os.tmpdir() in the child is not the new folder${report}`,
      );
      const keyEntries = seen.entries.filter((e) => e.name.startsWith(PREFIX));
      assert.equal(
        keyEntries.length,
        1,
        `while the child ran, the folder held ${keyEntries.length} entries starting with ${PREFIX}, not exactly one: ${JSON.stringify(seen.entries)}${report}`,
      );
      assert.equal(keyEntries[0].isDir, true, `the entry ${keyEntries[0].name} is not a folder${report}`);

      // The child reached the way to end the test meant, and ended that way.
      assert.equal(findLine(stdout, ACT_TAG), `${ACT_TAG}${c.mode}`, `the child did not reach the ${c.mode} step${report}`);
      assert.equal(result.status, c.code, `the child exited with ${result.status}, not ${c.code}${report}`);

      // After the child exited.
      const left = fs.readdirSync(dir).filter((name) => name.startsWith(PREFIX));
      assert.deepEqual(left, [], `after the child exited, the folder still holds: ${JSON.stringify(left)}${report}`);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    }
  });
}
