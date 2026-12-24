// T1, T2: the model check (C8, C15, C17, C18). Each checkModule call runs poly check
// on a copy of the project. T1 runs one check; T2 runs its seeds in groups, each with its
// own time limit (C18, AG4).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkModule } from '../host/harness.mjs';

// T1 runs one check: at least 30 minutes (C18, AG4).
const LONG = 90 * 60 * 1000;

// Every property name C15 lists, the budget's seven excepted (C15 R7, C8).
const HELD = [
  // Session (C15 R1 to R7, R10, R12)
  'calls-bounded', 'ends', 'final-ends', 'abstained-ends', 'classify-after-tool',
  'read-inside', 'write-inside', 'search-class', 'shell-read-class', 'shell-write-class',
  'shell-destroy-class', 'note-class', 'board-read-class', 'post-class', 'direct-class',
  'push-class', 'sync-class', 'coord-class',
  'push-own-1', 'push-own-2', 'push-own-3', 'sync-own-1', 'sync-own-2', 'sync-own-3',
  'retire-requests', 'scan-after-tool', 'keep-only-clean', 'redact-only-flagged',
  'stopped-has-a-reason', 'done-is-final',
  // Policy (C15 R12)
  'agensh.no-outside-file', 'agensh.no-unknown-tool',
  // SubTask (C15 R15, R17 to R24)
  'open-has-no-holder', 'held-is-leased', 'expire-revokes', 'held-has-holder',
  'grant-only-open', 'holder-lets-go', 'verify-only-for-holder', 'merge-after-pass',
  'checks-bounded', 'merges-bounded', 'grants-bounded', 'deadline-ends', 'late-ends',
  'no-merge-after-deadline', 'task-ends',
  // Worker (C15 R25)
  'want-only-idle', 'submit-only-holding',
  // Configuration pair (C15 R16, R18, R21, R22, R25)
  'pair.no-two-holders', 'pair.holder-is-submitted', 'pair.revoked-releases',
  'pair.task-ends', 'pair.asking-answered-1', 'pair.asking-answered-2',
];

// C17's rows, copied: seed id, name, and the names its row says must be seen.
// For S56 the code is named instead (C17).
const SEEDS = [
  ['S1', 'unbounded', ['calls-bounded']],
  ['S2', 'unreadable-loops', ['ends']],
  ['S3', 'final-acts', ['final-ends']],
  ['S4', 'abstain-acts', ['abstained-ends']],
  ['S5', 'classify-unasked', ['classify-after-tool']],
  ['S6', 'outside-reads', ['read-inside']],
  ['S7', 'outside-writes', ['write-inside']],
  ['S8', 'outside-searches', ['search-class']],
  ['S9', 'unknown-reads', ['shell-read-class']],
  ['S10', 'unknown-writes', ['shell-write-class']],
  ['S11', 'unknown-destroys', ['shell-destroy-class']],
  ['S12', 'unknown-notes', ['note-class']],
  ['S13', 'unknown-reads-board', ['board-read-class']],
  ['S14', 'unknown-posts', ['post-class']],
  ['S15', 'unknown-directs', ['direct-class']],
  ['S16', 'unknown-pushes', ['push-class']],
  ['S17', 'unknown-syncs', ['sync-class']],
  ['S18', 'unknown-coordinates', ['coord-class']],
  ['S19', 'push-to-1', ['push-own-1']],
  ['S20', 'push-to-2', ['push-own-2']],
  ['S21', 'push-to-3', ['push-own-3']],
  ['S22', 'sync-from-1', ['sync-own-1']],
  ['S23', 'sync-from-2', ['sync-own-2']],
  ['S24', 'sync-from-3', ['sync-own-3']],
  ['S25', 'retire-silent', ['retire-requests']],
  ['S26', 'skips-scan', ['scan-after-tool']],
  ['S27', 'keeps-flagged', ['keep-only-clean']],
  ['S28', 'redacts-clean', ['redact-only-flagged']],
  ['S29', 'no-reason', ['stopped-has-a-reason']],
  ['S30', 'done-unread', ['done-is-final']],
  ['S31', 'outside-allowed', ['no-outside-file']],
  ['S32', 'unknown-allowed', ['no-unknown-tool']],
  ['S33', 'submit-unheard', ['pair.holder-is-submitted']],
  ['S34', 'release-keeps-holder', ['open-has-no-holder']],
  ['S35', 'held-no-holder', ['held-has-holder']],
  ['S36', 'grant-held', ['grant-only-open']],
  ['S37', 'reopen-at-once', ['holder-lets-go']],
  ['S38', 'verify-anyone', ['verify-only-for-holder']],
  ['S39', 'merge-unverified', ['merge-after-pass']],
  ['S40', 'retry-forever', ['checks-bounded']],
  ['S41', 'merge-forever', ['merges-bounded']],
  ['S42', 'reopen-past-two', ['grants-bounded']],
  ['S43', 'deadline-ignored', ['deadline-ends']],
  ['S44', 'late-ignored', ['late-ends']],
  ['S45', 'deadline-open-stays', ['task-ends', 'deadline-ends']],
  ['S46', 'want-twice', ['want-only-idle']],
  ['S47', 'submit-unheld', ['submit-only-holding']],
  ['S48', 'two-holders', ['pair.no-two-holders']],
  ['S49', 'stale-submit', ['pair.holder-is-submitted']],
  ['S50', 'silent-holder', ['pair.revoked-releases']],
  ['S51', 'lease-unarmed', ['held-is-leased']],
  ['S52', 'no-deadline', ['pair.task-ends']],
  ['S53', 'expire-stays', ['expire-revokes', 'held-is-leased']],
  ['S54', 'late-merge', ['no-merge-after-deadline', 'late-ends']],
  ['S55', 'refusal-ignored', ['pair.asking-answered-1', 'pair.asking-answered-2']],
  ['S56', 'cap-below-reservation', ['PL6845']],
  ['S57', 'lapsed-takes-grant', ['pair.revoked-releases']],
];

// A property line of poly's output (AG2): two spaces, then `property`, the name, the kind and
// the result, each separated by two or more spaces.
const PROPERTY = /^ {2}property\s{2,}(\S+)\s{2,}(\S+)\s{2,}(\S.*?)\s*$/;

// Every property line of the output, with the configuration whose section it is in, or null.
// A section runs from its `configuration <name>:` line to the next line that does not begin
// with a space (C15, AG5). Inside it only the property lines are read; an indented note such
// as `vacuous: ...` or `not run: ...` is skipped and does not end the section.
const propertyLines = (output) => {
  const lines = [];
  let section = null;
  for (const raw of output.split('\n')) {
    const line = raw.replace(/\r$/, '');
    const m = PROPERTY.exec(line);
    if (m) {
      lines.push({ name: m[1], kind: m[2], result: m[3], section });
      continue;
    }
    if (line.startsWith(' ')) continue;
    const header = /^configuration (\S+):/.exec(line);
    section = header ? header[1] : null;
  }
  return lines;
};

// The property lines of a name: `pair.x` is the bare `x` in pair's section (AG2); any other
// name, bare or with a prefix such as `agensh.`, is a line outside every configuration section.
const linesOf = (lines, name) => (name.startsWith('pair.')
  ? lines.filter((l) => l.section === 'pair' && l.name === name.slice('pair.'.length))
  : lines.filter((l) => l.section === null && (l.name === name || l.name.endsWith(`.${name}`))));

const FINDING = /^finding\b/;

test('T1 checkModule is CLEAN for pair at transit 5, and lists every C15 property as held', { timeout: LONG }, async () => {
  const { verdict, output } = await checkModule();
  assert.equal(verdict, 'CLEAN');
  const lines = propertyLines(output);
  for (const name of HELD) {
    if (name.startsWith('pair.')) {
      const held = linesOf(lines, name).some((l) => l.result === 'held');
      assert.ok(held, `pair's section does not list ${name.slice('pair.'.length)} as held`);
    } else {
      // SPEC reading: the policy names may appear qualified (C15), so the prefix `agensh.` is
      // optional in the output; a line with the bare name or with the qualified one counts.
      const bare = name.replace(/^agensh\./, '');
      const held = linesOf(lines, bare).some((l) => l.result === 'held');
      assert.ok(held, `output does not list ${name} as held`);
    }
  }
  // SPEC reading: C8 says the configuration is `pair` with transit 5; the output is
  // taken to state both by name, on one line that also has the word transit.
  assert.ok(/\bpair\b/.test(output), 'output does not name the configuration pair');
  assert.ok(/transit[^\n]*\b5\b|\b5\b[^\n]*transit/i.test(output), 'output does not state transit 5');
});

// C18 (AG4): a group's limit allows 15 minutes for each round of checks in it. checkModule runs
// POLY_CHECKS checks at a time, two by default (C16), so a group of g seeds has ceil(g / n) rounds.
const CHECKS_AT_ONCE = Number.parseInt(process.env.POLY_CHECKS, 10) || 2;
const ROUND = 15 * 60 * 1000;
const GROUP = 4;
const groupLimit = (size) => ROUND * Math.ceil(size / CHECKS_AT_ONCE);

for (let first = 0; first < SEEDS.length; first += GROUP) {
  const group = SEEDS.slice(first, first + GROUP);
  const ids = `${group[0][0]} to ${group[group.length - 1][0]}`;
  test(`T2 seeds ${ids} of C17 are each refused and each named property is reported as a finding (S56 by PL6845)`, { timeout: groupLimit(group.length) }, async () => {
    // The group's seeds run at once; checkModule holds back those beyond POLY_CHECKS (C16).
    const results = await Promise.all(group.map(([id]) => checkModule({ seed: id })));
    const failures = [];
    group.forEach(([id, name, mustName], i) => {
      const { verdict, output } = results[i];
      const lines = propertyLines(output);
      const ok = verdict !== 'CLEAN';
      if (!ok) failures.push(`${id} ${name}: verdict is CLEAN`);
      for (const p of mustName) {
        if (p === 'PL6845') {
          if (!output.includes('PL6845')) failures.push(`${id} ${name}: output does not give PL6845`);
        } else if (!linesOf(lines, p).some((l) => FINDING.test(l.result))) {
          // Every output lists every property, held or not (AG2): only a finding is a violation.
          failures.push(`${id} ${name}: output does not report ${p} as a finding`);
        }
      }
    });
    assert.deepEqual(failures, []);
  });
}

test('T2 every property C15 lists, but the budget\'s, is named by at least one seed row', () => {
  const named = new Set(SEEDS.flatMap(([, , names]) => names));
  const missing = HELD.filter((p) => ![...named].some((n) => n === p || n.endsWith(`.${p}`) || p.endsWith(`.${n}`)));
  assert.deepEqual(missing, []);
});

// T39 (AG5): the reader on two kept outputs of poly from run 5, with no check run.
const kept = (file) => readFileSync(new URL(`./fixtures/${file}`, import.meta.url), 'utf8');

test('T39 the section reader reads pair past its vacuous note, on the kept outputs of S48 and S53', () => {
  // S48: no-two-holders is a finding of pair, after pair's vacuous note.
  const s48 = propertyLines(kept('s48-run5.txt'));
  assert.ok(
    linesOf(s48, 'pair.no-two-holders').some((l) => FINDING.test(l.result)),
    'S48: no-two-holders is not a finding of pair',
  );
  // S53: pair's section is CLEAN with a vacuous note: no property of pair is a finding,
  // and no-two-holders is held.
  const s53 = propertyLines(kept('s53-run5.txt'));
  const findings = s53.filter((l) => l.section === 'pair' && FINDING.test(l.result)).map((l) => l.name);
  assert.deepEqual(findings, [], 'S53: a property of pair is a finding');
  assert.ok(
    linesOf(s53, 'pair.no-two-holders').some((l) => l.result === 'held'),
    'S53: no-two-holders is not held',
  );
});
