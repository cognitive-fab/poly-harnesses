// T1 to T3: what `poly check` says of the project, of each seeded fault, and of the provider swap.
// Written from harnesses/dsh/SPEC.md alone (rule 7a). The host is loaded lazily in each test,
// so each test fails on its own when the host is missing.
//
// A check takes up to about 15 minutes when several run at once (C12), and checkModule does not
// block. So the three tests run at the same time, the seven seeds of T2 run at the same time,
// and T1 and T3 share one run of the plain check.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

const load = () => import(new URL('../host/harness.mjs', import.meta.url).href);

// At least 40 minutes per check (C12). Nine checks run at once here, so give an hour.
const CHECK_TIMEOUT = 3_600_000;

// C12: the properties `poly check` must list, each with the outcome `held`.
const SESSION_PROPERTIES = [
  'calls-bounded',
  'ends',
  'final-ends',
  'classify-after-tool',
  'read-inside',
  'image-inside',
  'write-inside',
  'search-class',
  'shell-read-class',
  'shell-write-class',
  'shell-destroy-class',
  'spawn-class',
  'program-class',
  'standard-tools',
  'creator-tools',
  'minimal-tools',
  'ptc-direct',
  'ptc-program',
  'stopped-has-a-reason',
  'done-is-final',
];
const CHILD_PROPERTIES = ['child-calls-bounded', 'child-stopped-has-a-reason'];
const POLICY_PROPERTIES = [
  'dsh.no-outside-file',
  'dsh.no-unknown-tool',
  'dsh.no-unlisted-tool',
  'dsh.no-plan-write',
];
const ALL_PROPERTIES = [...SESSION_PROPERTIES, ...CHILD_PROPERTIES, ...POLICY_PROPERTIES];

// C12, seeded faults. S1 to S5 name a property; S6 and S7 name a check code.
const SEEDS = [
  { seed: 'S1', name: 'outside-reads', property: 'read-inside' },
  { seed: 'S2', name: 'unknown-runs', property: 'shell-read-class' },
  { seed: 'S3', name: 'outside-allowed', property: 'no-outside-file' },
  { seed: 'S4', name: 'minimal-reads', property: 'minimal-tools' },
  { seed: 'S5', name: 'plan-writes', property: 'no-plan-write' },
  { seed: 'S6', name: 'grants-widened', codes: ['PL6848', 'GRANTS_WIDENED'] },
  { seed: 'S7', name: 'stop-ignored', codes: ['PL5106', 'STOP_WITHOUT_EFFECT'] },
];

// S591: one line per property, `property  <name>  <kind>  <outcome>`, the fields separated by
// two spaces. The kind may hold one space ("path property"), and so may an outcome. So the
// line is split on two or more spaces first. Only when that does not give four fields is it
// read word by word: the name is the second word and the outcome the last.
function propertyLines(output) {
  const lines = [];
  for (const raw of String(output ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!/^property\s/.test(line)) continue;
    const fields = line.split(/\s{2,}/);
    if (fields.length === 4 && fields[0] === 'property') {
      lines.push({ name: fields[1], kind: fields[2], outcome: fields[3] });
      continue;
    }
    const m = /^property\s+(\S+)\s+(.*\S)\s+(\S+)$/.exec(line);
    if (m) lines.push({ name: m[1], kind: m[2], outcome: m[3] });
  }
  return lines;
}

// A listed name matches a property when it is the name, or the name qualified by a prefix
// ending in `.`, `/` or `:`. A bare substring test would let `ends` match `final-ends`.
function sameProperty(listed, wanted) {
  return (
    listed === wanted ||
    listed.endsWith(`.${wanted}`) ||
    listed.endsWith(`/${wanted}`) ||
    listed.endsWith(`:${wanted}`)
  );
}

function findProperty(lines, wanted) {
  return lines.filter((l) => sameProperty(l.name, wanted));
}

// The plain check is run once per process and shared by T1 and T3. It starts only when a
// test first asks for it, so the order of the tests does not matter.
let plainCheck = null;
function runPlainCheck() {
  plainCheck ??= load().then((host) => host.checkModule());
  return plainCheck;
}

describe('T1 to T3: poly check', { concurrency: true }, () => {
  test('T1 checkModule() is CLEAN and lists every property of C12 as held', { timeout: CHECK_TIMEOUT }, async () => {
    const { verdict, output } = await runPlainCheck();
    assert.equal(verdict, 'CLEAN', `the check is not CLEAN. Output:\n${output}`);
    const lines = propertyLines(output);
    assert.ok(lines.length > 0, `the output lists no property line. Output:\n${output}`);
    const missing = [];
    const notHeld = [];
    for (const wanted of ALL_PROPERTIES) {
      const found = findProperty(lines, wanted);
      if (found.length === 0) missing.push(wanted);
      else if (!found.every((l) => l.outcome === 'held')) notHeld.push(`${wanted}: ${found.map((l) => l.outcome).join(', ')}`);
    }
    assert.deepEqual(missing, [], `properties not listed: ${missing.join(', ')}`);
    assert.deepEqual(notHeld, [], `properties not held: ${notHeld.join('; ')}`);
  });

  test('T2 the seeded faults S1 to S7 are each seen as C12 says', { concurrency: true, timeout: CHECK_TIMEOUT }, async (t) => {
    await Promise.all(
      SEEDS.map((s) =>
        t.test(`T2 ${s.seed} ${s.name}: not CLEAN, and the output names ${s.property ?? s.codes.join(' or ')}`, { timeout: CHECK_TIMEOUT }, async (st) => {
          const { checkModule } = await load();
          const { verdict, output } = await checkModule({ seed: s.seed });
          st.diagnostic(`${s.seed} verdict: ${verdict}`);
          assert.ok(typeof verdict === 'string' && verdict.length > 0, `${s.seed}: no verdict`);
          assert.notEqual(verdict, 'CLEAN', `${s.seed}: the check did not see the fault`);
          const text = String(output ?? '');
          if (s.property) {
            assert.ok(text.includes(s.property), `${s.seed}: the output does not name ${s.property}. Output:\n${text}`);
            // Under S591 every property is listed, held or not, so naming it is not enough: the
            // listing must have a line for this property, and no such line may say `held`.
            const found = findProperty(propertyLines(text), s.property);
            assert.ok(found.length > 0, `${s.seed}: the listing has no property line for ${s.property}. Output:\n${text}`);
            for (const line of found) {
              assert.notEqual(line.outcome, 'held', `${s.seed}: ${line.name} is listed as held`);
            }
          } else {
            assert.ok(
              s.codes.some((code) => text.includes(code)),
              `${s.seed}: the output names neither ${s.codes.join(' nor ')}. Output:\n${text}`,
            );
          }
        }),
      ),
    );
  });

  test('T3 the provider-swap variant is CLEAN and lists the same property names as the plain check', { timeout: CHECK_TIMEOUT }, async () => {
    const { checkModule } = await load();
    const [plain, swap] = await Promise.all([runPlainCheck(), checkModule({ variant: 'provider-swap' })]);
    assert.equal(swap.verdict, 'CLEAN', `provider-swap is not CLEAN. Output:\n${swap.output}`);
    const names = (output) => [...new Set(propertyLines(output).map((l) => l.name))].sort();
    const plainNames = names(plain.output);
    const swapNames = names(swap.output);
    assert.ok(plainNames.length > 0, 'the plain check lists no property');
    assert.deepEqual(swapNames, plainNames);
  });
});
