// C16 tests T1, T2, T3, T5 and T18: the project's checks and its manifest.
//
// Assumed shapes (C14 does not fix them): checkModule() resolves to { verdict, output }, and a clean
// check's verdict is the string "CLEAN"; manifest() resolves to an array of
// { machine, effect, kind, labels, targets }.
//
// How names are matched in poly's output. A code (PL6848, GRANTS_WIDENED) counts when it is a whole
// token: no letter, digit, underscore or hyphen on either side. A property name (C12) counts as a
// whole token too, and only on a line where it begins the line (after indentation, a bullet or a status
// marker), or on a line that speaks of properties, holding, proof, violation, refusal or a finding.
// That keeps a short name such as `ends` from matching an ordinary word in running text.

import { test } from 'node:test';
import assert from 'node:assert/strict';

async function loadHost() {
  try {
    return await import('../host/harness.mjs');
  } catch (err) {
    throw new Error(`cannot load host/harness.mjs (the test host is not written yet): ${err.message}`);
  }
}

const ONE_HOUR = 60 * 60 * 1000;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const EDGE_BEFORE = '(?<![A-Za-z0-9_-])';
const EDGE_AFTER = '(?![A-Za-z0-9_-])';

function hasToken(text, name) {
  return new RegExp(EDGE_BEFORE + escapeRe(name) + EDGE_AFTER).test(text);
}

function listsProperty(text, name) {
  const token = new RegExp(EDGE_BEFORE + escapeRe(name) + EDGE_AFTER);
  const lead = new RegExp(
    '^\\s*(?:(?:[-*+\\u2022|]|\\d+[.)]|\\[[^\\]]*\\]|\\u2713|\\u2714|\\u2717)\\s*)*' + escapeRe(name) + EDGE_AFTER,
  );
  const speaks = /propert|\bheld\b|\bholds?\b|\bproved\b|violat|refut|reject|broken|fail|refus|counterexample|witness|finding/i;
  return text.split(/\r?\n/).some((line) => token.test(line) && (lead.test(line) || speaks.test(line)));
}

const CODE = /^(PL\d+|[A-Z][A-Z0-9]*(_[A-Z0-9]+)+)$/;
function namedIn(text, name) {
  return CODE.test(name) ? hasToken(text, name) : listsProperty(text, name);
}

// Every property C12 names as held (proved), plus the budgets' within-cap. C12 names only within-cap of
// poly's budget machine; its other six properties have no names in the SPEC, so they are not tested here.
const HELD = [
  // Session
  'calls-bounded', 'ends', 'final-ends', 'abstained-ends', 'no-act-on-a-cutoff', 'cutoff-once',
  'classify-after-tool', 'read-inside', 'write-inside', 'search-class', 'shell-read-class',
  'shell-write-class', 'shell-destroy-class', 'web-class', 'spawn-class', 'spawn-once', 'prefix-fixed',
  'keep-only-clean', 'redact-only-flagged', 'scan-after-tool', 'next-after-store',
  'stopped-has-a-reason', 'done-is-final',
  // Child
  'child-calls-bounded', 'child-ends', 'child-stopped-has-a-reason', 'child-stop-ends',
  'child-keep-only-clean', 'child-redact-only-flagged',
  // Child's tool rules (N3)
  'child-read-inside', 'child-write-inside', 'child-search-class', 'child-shell-read-class',
  'child-shell-write-class', 'child-shell-destroy-class', 'child-classify-after-tool', 'child-scan-after-tool',
  // Review
  'publish-only-by-sign', 'publish-after-propose', 'publish-once', 'review-rests', 'signed-has-a-signer',
  // Window
  'compact-at-step-end-or-limit', 'compaction-pays', 'overflow-compacts-first', 'window-rests',
  // Budgets
  'within-cap',
  // Policies
  'native.no-outside-file', 'native.no-unknown-tool', 'native.no-unlisted-tool',
  'native.no-publish-without-a-person', 'native_child.no-outside-file', 'native_child.no-unknown-tool',
  'native_child.no-unlisted-tool', 'native_child.no-child-write',
];

// C15's seeds: id, name, and the text its last column says the output must name ("or" separates alternatives).
const SEEDS = [
  ['S1', 'outside-reads', 'read-inside'],
  ['S2', 'unknown-runs', 'shell-read-class'],
  ['S3', 'outside-allowed', 'no-outside-file'],
  ['S4', 'unknown-allowed', 'no-unknown-tool'],
  ['S5', 'unlisted-allowed', 'no-unlisted-tool'],
  ['S6', 'keeps-flagged', 'keep-only-clean'],
  ['S7', 'acts-on-cutoff', 'no-act-on-a-cutoff'],
  ['S8', 'reprompts-twice', 'cutoff-once'],
  ['S9', 'final-acts', 'final-ends'],
  ['S10', 'abstain-acts', 'abstained-ends'],
  ['S11', 'prefix-changes', 'prefix-fixed'],
  ['S12', 'grants-widened', 'PL6848 or GRANTS_WIDENED'],
  ['S13', 'stop-ignored', 'PL2201 or SILENT_NOOP'],
  ['S14', 'spawns-twice', 'spawn-once'],
  ['S15', 'unbounded', 'calls-bounded'],
  ['S16', 'no-reason', 'stopped-has-a-reason'],
  ['S17', 'skips-scan', 'scan-after-tool'],
  ['S18', 'child-writes', 'no-child-write'],
  ['S19', 'publish-unsigned', 'no-publish-without-a-person'],
  ['S20', 'publish-early', 'publish-only-by-sign'],
  ['S21', 'publish-twice', 'publish-once'],
  ['S22', 'compacts-early', 'compact-at-step-end-or-limit'],
  ['S23', 'compacts-free', 'compaction-pays'],
  ['S24', 'overflows-at-once', 'overflow-compacts-first'],
  ['S25', 'classify-unasked', 'classify-after-tool'],
  ['S26', 'unreadable-loops', 'ends'],
  ['S27', 'child-no-reason', 'child-stopped-has-a-reason'],
  ['S28', 'child-loops', 'child-ends'],
  ['S29', 'review-loops', 'review-rests'],
  ['S30', 'unnamed-signer', 'signed-has-a-signer'],
  ['S31', 'window-loops', 'window-rests'],
  ['S32', 'outside-writes', 'write-inside'],
  ['S33', 'outside-searches', 'search-class'],
  ['S34', 'unknown-changes', 'shell-write-class'],
  ['S35', 'unknown-destroys', 'shell-destroy-class'],
  ['S36', 'unknown-fetches', 'web-class'],
  ['S37', 'unknown-spawns', 'spawn-class'],
  ['S38', 'redacts-clean', 'redact-only-flagged'],
  ['S39', 'next-early', 'next-after-store'],
  ['S40', 'done-unread', 'done-is-final'],
  ['S41', 'child-unbounded', 'child-calls-bounded'],
  ['S42', 'child-stop-stays', 'child-stop-ends'],
  ['S43', 'child-keeps-flagged', 'child-keep-only-clean'],
  ['S44', 'child-redacts-clean', 'child-redact-only-flagged'],
  ['S45', 'sign-unproposed', 'publish-after-propose'],
  ['S46', 'child-outside-allowed', 'native_child.no-outside-file'],
  ['S47', 'child-unknown-allowed', 'native_child.no-unknown-tool'],
  ['S48', 'child-unlisted-allowed', 'native_child.no-unlisted-tool'],
  ['S49', 'cap-below-reservation', 'PL6845 or RESERVATION_ABOVE_CAP'],
  ['S50', 'child-outside-reads', 'child-read-inside'],
  ['S51', 'child-outside-writes', 'child-write-inside'],
  ['S52', 'child-outside-searches', 'child-search-class'],
  ['S53', 'child-unknown-runs', 'child-shell-read-class'],
  ['S54', 'child-unknown-changes', 'child-shell-write-class'],
  ['S55', 'child-unknown-destroys', 'child-shell-destroy-class'],
  ['S56', 'child-classify-unasked', 'child-classify-after-tool'],
  ['S57', 'child-skips-scan', 'child-scan-after-tool'],
];

const FIVE_HOURS = 5 * ONE_HOUR;

test('T1 checkModule() is CLEAN, and its output lists as held every property of C12 by name', { timeout: 90 * 60 * 1000 }, async () => {
  const host = await loadHost();
  const { verdict, output } = await host.checkModule();
  assert.equal(verdict, 'CLEAN', `verdict was ${verdict}`);
  const missing = HELD.filter((name) => !listsProperty(output, name));
  assert.deepEqual(missing, [], `not listed as held: ${missing.join(', ')}`);
});

test('T2 S1 to S57 are each refused, and name what C15 says (all seeds checked at once)', { timeout: FIVE_HOURS }, async (t) => {
  const host = await loadHost();
  const runs = await Promise.all(SEEDS.map(([id]) => host.checkModule({ seed: id })));
  for (let i = 0; i < SEEDS.length; i++) {
    const [id, name, must] = SEEDS[i];
    const { verdict, output } = runs[i];
    await t.test(`T2 ${id} ${name}: not CLEAN, and names ${must}`, () => {
      assert.notEqual(verdict, 'CLEAN', `${id} was CLEAN`);
      const alternatives = must.split(' or ');
      assert.ok(alternatives.some((a) => namedIn(output, a)), `${id}: output names none of ${must}`);
    });
  }
});

test('T3 the variants writes-allowed and offline are each CLEAN, and list the same properties as the plain check', { timeout: 4 * ONE_HOUR }, async () => {
  const host = await loadHost();
  // The plain check's property names are T1's list, HELD; each variant is compared with that list.
  const runs = await Promise.all([
    host.checkModule({ variant: 'writes-allowed' }),
    host.checkModule({ variant: 'offline' }),
  ]);
  const names = ['writes-allowed', 'offline'];
  for (let i = 0; i < names.length; i++) {
    const { verdict, output } = runs[i];
    assert.equal(verdict, 'CLEAN', `${names[i]}: verdict was ${verdict}`);
    const missing = HELD.filter((p) => !listsProperty(output, p));
    assert.deepEqual(missing, [], `${names[i]}: not listed as held: ${missing.join(', ')}`);
  }
});

// The effect kinds C6 (and C8 for the child, whose kinds are a subset) gives a rule to.
const RULED_KINDS = new Set([
  'fs.outside', 'tool.unknown', 'tool.unlisted', 'review.publish', 'web.access', 'fs.write',
  'shell.write', 'shell.destroy', 'fs.read', 'fs.search', 'shell.read', 'tool.classify', 'agent.spawn',
  'output.scan', 'output.keep', 'output.redact', 'review.propose', 'context.measure', 'context.compact',
  'decision.agent', 'decision.judge', 'decision.draft', 'decision.summarise',
]);

test('T5 every effect kind in manifest() has a rule in C6 (or C8 for the child)', { timeout: ONE_HOUR }, async () => {
  const host = await loadHost();
  const manifest = await host.manifest();
  assert.ok(Array.isArray(manifest) && manifest.length > 0, 'manifest() is empty or not an array');
  const kinds = [...new Set(manifest.map((e) => e.kind))].sort();
  const unruled = kinds.filter((k) => !RULED_KINDS.has(k));
  assert.deepEqual(unruled, [], `kinds with no rule in C6: ${unruled.join(', ')}`);
});

test('T18 in manifest(), scan is the only effect with a secrets target, and publish the only one whose targets name active', { timeout: ONE_HOUR }, async () => {
  // Assumption: a target is serialised in the manifest so that the word "secrets" (or "active") appears in it,
  // for example as the store or secrets key of an object, or as a string.
  const host = await loadHost();
  const manifest = await host.manifest();
  const targetText = (e) => JSON.stringify(e.targets ?? null);
  const withSecrets = [...new Set(manifest.filter((e) => /secrets/.test(targetText(e))).map((e) => e.effect))].sort();
  const withActive = [...new Set(manifest.filter((e) => /active/.test(targetText(e))).map((e) => e.effect))].sort();
  assert.deepEqual(withSecrets, ['scan'], `effects with a secrets target: ${withSecrets.join(', ')}`);
  assert.deepEqual(withActive, ['publish'], `effects whose targets name active: ${withActive.join(', ')}`);
});
