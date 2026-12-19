// Tests T1 and T2 of C10: what poly check sees (C7, C9).
// Written from harnesses/core-loop/SPEC.md alone (rule 7a).

import { test } from 'node:test';
import assert from 'node:assert/strict';

// C8: the host is the only file the tests import.
const hostP = import(new URL('../host/harness.mjs', import.meta.url).href);
hostP.catch(() => {});

const TIMEOUT = { timeout: 300000 };

// C7: the properties the module declares, by name.
const PROPERTIES = [
  'calls-bounded',
  'ends',
  'tool-after-reading',
  'commit-after-reading',
  'final-ends',
  'stopped-has-a-reason',
  'done-is-final',
];

// C8: the verdict is one of these words.
const VERDICTS = ['CLEAN', 'FINDINGS', 'INCONCLUSIVE', 'REFUSED', 'ERROR'];

// True when the output names a property as a whole word: no letter, digit or hyphen
// on either side, so "ends" is not found inside "final-ends".
function names(output, name) {
  return new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(output);
}

// C9 S1: the output names calls-bounded, or reports that turns leaves its type.
// The second branch needs one line that names turns and also says a value went
// outside its type. The words Bound (a why) and 0..4 (the declared type) do not count.
function reportsTurnsLeavingItsType(output) {
  const leaves = /(type|range|out of|outside|exceed|overflow)/i;
  return output
    .split(/\r?\n/)
    .some((line) => /\bturns\b/.test(line) && leaves.test(line));
}

test('T1: checkModule() is CLEAN and its output names each property of C7', TIMEOUT, async () => {
  const { checkModule } = await hostP;
  const { verdict, output } = await checkModule();
  assert.equal(typeof output, 'string');
  assert.equal(verdict, 'CLEAN', `poly check output:\n${output}`);
  for (const name of PROPERTIES) {
    assert.ok(names(output, name), `C7: the output does not name ${name}`);
  }
});

test('T2, S1 bound: the check is not CLEAN, and names calls-bounded or turns leaving its type', TIMEOUT, async () => {
  const { checkModule } = await hostP;
  const { verdict, output } = await checkModule({ seed: 'bound' });
  assert.equal(typeof output, 'string');
  assert.ok(VERDICTS.includes(verdict), `C8: unknown verdict ${verdict}`);
  assert.notEqual(verdict, 'CLEAN', 'S1: the seeded fault was not seen');
  assert.ok(
    names(output, 'calls-bounded') || reportsTurnsLeavingItsType(output),
    `S1: the output neither names calls-bounded nor reports turns leaving its type:\n${output}`,
  );
});

test('T2, S2 final-acts: the check is not CLEAN, and names final-ends', TIMEOUT, async () => {
  const { checkModule } = await hostP;
  const { verdict, output } = await checkModule({ seed: 'final-acts' });
  assert.equal(typeof output, 'string');
  assert.ok(VERDICTS.includes(verdict), `C8: unknown verdict ${verdict}`);
  assert.notEqual(verdict, 'CLEAN', 'S2: the seeded fault was not seen');
  assert.ok(names(output, 'final-ends'), `S2: the output does not name final-ends:\n${output}`);
});
