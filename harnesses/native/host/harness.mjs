// native's test host (SPEC C14), built on dsh's and Hermes's: it checks the project with poly's command line, admits it
// with keys made for the run, loads it with an in-memory store and a clock it drives, answers the model with poly's
// recorded provider, reads each answer of the session and of its child (A1), builds the context to C5's declaration,
// drives the window (A9) and starts the review (A5), and stands in for the container with an in-memory workspace (A7).
//
// No model is called and no key is read: the provider replays synthetic fixtures (S356), and every key is generated here,
// in one temporary folder, with the keyring anchors (S194, useTestAnchors), never in the owner's home. The folders are
// removed when the process exits.
import { generateKeyPairSync } from 'node:crypto';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { TOOLS_LINE } from '../src/handlers/table.mjs';
import { measureKey } from '../src/handlers/window.mjs';

export { classOf, commandClass, TOOL_NAMES } from '../src/handlers/table.mjs';
export { scanText } from '../src/handlers/scan.mjs';

export const MODULE_DIR = dirname(dirname(fileURLToPath(import.meta.url)));
export const SYSTEM_PROMPT = join(MODULE_DIR, 'src', 'prompt', 'system.md');

/** The poly checkout whose built packages the host runs (SPEC C2). poly is used as it is, never changed. */
const POLY = process.env.POLY_REPO || join(homedir(), 'code', 'poly');
const CLI = join(POLY, 'packages', 'poly-check', 'dist', 'src', 'cli.js');
const pkg = (name) => import(pathToFileURL(join(POLY, 'packages', name, 'dist', 'src', 'index.js')).href);

// Every temporary folder this process makes, removed at exit (core-loop's and pi's amendment K1).
const TEMP = [];
process.on('exit', () => { for (const d of TEMP) rmSync(d, { recursive: true, force: true }); });

// ── seeded faults and variants (SPEC C15) ───────────────────────────────────────────────────────────────────────
// Each edit is anchored on a tagged line (// @name) of a source and must change the text.

const MOD = 'src/native.poly';
const POL = 'src/native.policy.poly';
const CHILD = 'src/native_child.poly';
const CPOL = 'src/native_child.policy.poly';
const swap = (file, from, to) => ({ file, edit: (s) => s.replace(from, to) });
const allowsIn = (file, tag) => swap(file, `require false else deny  // @${tag}`, `require proposal.kind == "effect" else deny  // @${tag}`);
const allows = (tag) => allowsIn(POL, tag);

const EDITS = {
  'outside-reads': [swap(MOD, 'emit outside(call: c)  // @outside', 'emit read(call: c)  // @outside')],
  'unknown-runs': [swap(MOD, 'emit unknown(call: c)  // @unknown', 'emit shellRead(call: c)  // @unknown')],
  'outside-allowed': [allows('outside-denied')],
  'unknown-allowed': [allows('unknown-denied')],
  'unlisted-allowed': [allows('unlisted-denied')],
  'keeps-flagged': [swap(MOD, 'emit redact()  // @flagged', 'emit keep()  // @flagged')],
  'acts-on-cutoff': [swap(MOD, "cut' = true  // @cutoff", "cut' = true  emit classify(call: c)  // @cutoff")],
  'reprompts-twice': [swap(MOD, 'if !cut && turns < 4 {  // @cut', 'if turns < 4 {  // @cut')],
  'final-acts': [swap(MOD, "why' = Final  // @final", "why' = Final  emit classify(call: c)  // @final")],
  'abstain-acts': [swap(MOD, "why' = Abstained  // @abstained", "why' = Abstained  emit classify(call: none)  // @abstained")],
  'prefix-changes': [swap(MOD, "mode' = Calling  // @next", "mode' = Calling  prefix' = tr  // @next")],
  'grants-widened': [swap(MOD, '"decision.agent" }  // @spawn', '"decision.agent", "net.raw" }  // @spawn')],
  'stop-ignored': [swap(CHILD, "mode' = Stopped  why' = Halted  // @child-stop", '// the stop sets nothing  // @child-stop')],
  'spawns-twice': [swap(MOD, 'emit unlisted(call: c)  // @respawn', 'emit spawnAgent(call: c)  // @respawn')],
  unbounded: [swap(MOD, "mode' = Stopped  why' = Bound  // @bound", "mode' = Ready  // @bound")],
  'no-reason': [swap(MOD, "mode' = Stopped  why' = Halted  // @halt", "mode' = Stopped  // @halt")],
  'skips-scan': [swap(MOD, "mode' = Scanning  emit scan()  // @tool-done", "mode' = Ready  // @tool-done")],
  'child-writes': [allowsIn(CPOL, 'child-reads-only')],
  'publish-unsigned': [allows('publish-denied')],
  'publish-early': [swap(MOD, 'emit propose(entry: entry, body: b)  // @drafted', 'emit publish(entry: entry, body: b)  // @drafted')],
  'publish-twice': [swap(MOD, 'require !tried else reject "publish-failed-before"  // @tried', '// tried is not read  // @tried')],
  'compacts-early': [swap(MOD, 'if fin && at >= 3 {  // @finished', 'if at >= 3 {  // @finished')],
  'compacts-free': [swap(MOD, 'if compactions < 3 && gain > 2 * (compactions + 1) {  // @pays', 'if compactions < 3 && gain >= 0 {  // @pays')],
  'overflows-at-once': [swap(MOD, "attempts' = 1  st' = Summarising  decide summarise(w: text)  // @limit", "st' = Overflowed  // @limit")],
  'classify-unasked': [swap(MOD, "mode' = Calling  // @next", "mode' = Calling  emit classify(call: tr)  // @next")],
  'unreadable-loops': [swap(MOD, "mode' = Stopped  // @unreadable", "mode' = Reading  // @unreadable")],
  'child-no-reason': [swap(CHILD, "mode' = Stopped  why' = Halted  // @child-stop", "mode' = Stopped  // @child-stop")],
  'child-loops': [swap(CHILD, "mode' = Stopped  // @child-unreadable", "mode' = Reading  // @child-unreadable")],
  'review-loops': [swap(MOD, "st' = Storing  body' = b  emit propose(entry: entry, body: b)  // @drafted", 'decide draft(transcript: transcript, entry: entry)  // @drafted')],
  'unnamed-signer': [swap(MOD, "signer' = p.principal  // @signer", '// signer is not set  // @signer')],
  'window-loops': [swap(MOD, "st' = Open  // @measured", "st' = Measuring  emit measure()  // @measured")],
  'outside-writes': [swap(MOD, 'emit outside(call: c)  // @outside', 'emit write(call: c)  // @outside')],
  'outside-searches': [swap(MOD, 'emit outside(call: c)  // @outside', 'emit search(call: c)  // @outside')],
  'unknown-changes': [swap(MOD, 'emit unknown(call: c)  // @unknown', 'emit shellWrite(call: c)  // @unknown')],
  'unknown-destroys': [swap(MOD, 'emit unknown(call: c)  // @unknown', 'emit shellDestroy(call: c)  // @unknown')],
  'unknown-fetches': [swap(MOD, 'emit unknown(call: c)  // @unknown', 'emit web(call: c)  // @unknown')],
  'unknown-spawns': [swap(MOD, 'emit unknown(call: c)  // @unknown', 'emit spawnAgent(call: c)  // @unknown')],
  'redacts-clean': [swap(MOD, 'emit keep()  // @clean', 'emit redact()  // @clean')],
  'next-early': [swap(MOD, 'require mode is Ready else reject "not-ready"  // @ready', 'require mode is Ready || mode is Scanning else reject "not-ready"  // @ready')],
  'done-unread': [swap(MOD, "mode' = Stopped  // @unreadable", "mode' = Done  // @unreadable")],
  'child-unbounded': [swap(CHILD, "mode' = Stopped  why' = Bound  // @child-bound", "mode' = Ready  // @child-bound")],
  'child-stop-stays': [swap(CHILD, "mode' = Stopped  why' = Halted  // @child-stop", "why' = Halted  // @child-stop")],
  'child-keeps-flagged': [swap(CHILD, 'emit redact()  // @child-flagged', 'emit keep()  // @child-flagged')],
  'child-redacts-clean': [swap(CHILD, 'emit keep()  // @child-clean', 'emit redact()  // @child-clean')],
  'sign-unproposed': [swap(MOD, 'require st is Proposed else reject "not-proposed"  // @sign-state', 'require st is Proposed || st is Drafting else reject "not-proposed"  // @sign-state')],
  'child-outside-allowed': [allowsIn(CPOL, 'child-outside-denied')],
  'child-unknown-allowed': [allowsIn(CPOL, 'child-unknown-denied')],
  'child-unlisted-allowed': [allowsIn(CPOL, 'child-unlisted-denied')],
  // N2: R7's seed, a cap below summarise's reservation of 0.075 USD.
  'cap-below-reservation': [swap(MOD, 'cap usd 0.10 per run  // @window-cap', 'cap usd 0.05 per run  // @window-cap')],
  // N3: the child's tool rules.
  'child-outside-reads': [swap(CHILD, 'Outside => { emit outside(call: c) }  // @child-outside', 'Outside => { emit read(call: c) }  // @child-outside')],
  'child-outside-writes': [swap(CHILD, 'Outside => { emit outside(call: c) }  // @child-outside', 'Outside => { emit write(call: c) }  // @child-outside')],
  'child-outside-searches': [swap(CHILD, 'Outside => { emit outside(call: c) }  // @child-outside', 'Outside => { emit search(call: c) }  // @child-outside')],
  'child-unknown-runs': [swap(CHILD, 'Unknown => { emit unknown(call: c) }  // @child-unknown', 'Unknown => { emit shellRead(call: c) }  // @child-unknown')],
  'child-unknown-changes': [swap(CHILD, 'Unknown => { emit unknown(call: c) }  // @child-unknown', 'Unknown => { emit shellWrite(call: c) }  // @child-unknown')],
  'child-unknown-destroys': [swap(CHILD, 'Unknown => { emit unknown(call: c) }  // @child-unknown', 'Unknown => { emit shellDestroy(call: c) }  // @child-unknown')],
  'child-classify-unasked': [swap(CHILD, "mode' = Calling  // @child-next", "mode' = Calling  emit classify(call: tr)  // @child-next")],
  'child-skips-scan': [swap(CHILD, "mode' = Scanning  emit scan()  // @child-tool-done", "mode' = Ready  // @child-tool-done")],
  // C6: the signed rule that lets writes run without asking.
  'writes-allowed': [swap(POL, 'require false else escalate  // @writes', 'require proposal.kind == "effect" else escalate  // @writes')],
  // C15: an offline run denies every web call.
  offline: [swap(POL, 'require proposal.kind == "effect" else deny  // @offline', 'require false else deny  // @offline')],
};

const SEED_NAMES = [
  'outside-reads', 'unknown-runs', 'outside-allowed', 'unknown-allowed', 'unlisted-allowed', 'keeps-flagged', 'acts-on-cutoff',
  'reprompts-twice', 'final-acts', 'abstain-acts', 'prefix-changes', 'grants-widened', 'stop-ignored', 'spawns-twice', 'unbounded',
  'no-reason', 'skips-scan', 'child-writes', 'publish-unsigned', 'publish-early', 'publish-twice', 'compacts-early',
  'compacts-free', 'overflows-at-once', 'classify-unasked', 'unreadable-loops', 'child-no-reason', 'child-loops', 'review-loops',
  'unnamed-signer', 'window-loops', 'outside-writes', 'outside-searches', 'unknown-changes', 'unknown-destroys', 'unknown-fetches',
  'unknown-spawns', 'redacts-clean', 'next-early', 'done-unread', 'child-unbounded', 'child-stop-stays', 'child-keeps-flagged',
  'child-redacts-clean', 'sign-unproposed', 'child-outside-allowed', 'child-unknown-allowed', 'child-unlisted-allowed',
  'cap-below-reservation', 'child-outside-reads', 'child-outside-writes', 'child-outside-searches', 'child-unknown-runs',
  'child-unknown-changes', 'child-unknown-destroys', 'child-classify-unasked', 'child-skips-scan',
];
const SEED_IDS = Object.fromEntries(SEED_NAMES.map((n, i) => [`S${i + 1}`, n]));
const VARIANTS = ['writes-allowed', 'offline'];

/** Copies the project's sources into a fresh folder and applies an edit. */
function copyProject(edit) {
  const dir = mkdtempSync(join(tmpdir(), 'native-'));
  cpSync(join(MODULE_DIR, 'src'), join(dir, 'src'), { recursive: true });
  cpSync(join(MODULE_DIR, 'poly.json'), join(dir, 'poly.json'));
  if (edit) {
    const steps = EDITS[edit];
    if (!steps) throw new Error(`no seeded fault or variant named ${edit}`);
    for (const e of steps) {
      const path = join(dir, e.file);
      const before = readFileSync(path, 'utf8');
      const after = e.edit(before);
      if (after === before) throw new Error(`the edit ${edit} changed nothing in ${e.file}`);
      writeFileSync(path, after);
    }
  }
  return dir;
}

// A check of the project explores some thousands of states and holds about 1 GB, so at most this many run at once; the
// others wait their turn. POLY_CHECKS sets the number.
const AT_ONCE = Math.max(1, Number(process.env.POLY_CHECKS) || 6);
let running = 0;
const queue = [];
async function turn(work) {
  // A finished check hands its place to the first waiter, so `running` is not lowered between the two, and a call that
  // arrives in between waits behind the queue.
  if (running >= AT_ONCE || queue.length > 0) await new Promise((go) => queue.push(go));
  else running += 1;
  try { return await work(); } finally {
    const next = queue.shift();
    if (next) next();
    else running -= 1;
  }
}

/** Runs poly's command line in a child process, so several checks may run at once (C14). */
function poly(args) {
  return turn(() => new Promise((done) => {
    const child = spawn(process.execPath, ['--no-warnings', CLI, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    const out = [];
    child.stdout.on('data', (b) => out.push(b));
    child.stderr.on('data', (b) => out.push(b));
    child.on('error', (e) => done(`ERROR: ${e.message}`));
    child.on('close', () => done(Buffer.concat(out).toString('utf8')));
  }));
}

/**
 * C14: `poly check` on a copy with no cache. Under v1.8 the output lists every property by name and outcome (S591).
 * `seed` is a seed's id (S1 to S57) or its name; `variant` is `writes-allowed` or `offline`.
 */
export async function checkModule({ seed, variant } = {}) {
  if (seed && variant) throw new Error('a check takes a seed or a variant, not both');
  const edit = seed ? (SEED_IDS[seed] ?? seed) : variant;
  if (seed && !SEED_NAMES.includes(edit)) throw new Error(`no seeded fault ${seed}`);
  if (variant && !VARIANTS.includes(variant)) throw new Error(`no variant ${variant}`);
  const dir = copyProject(edit);
  try {
    const output = await poly(['check', dir, '--no-cache']);
    const verdict = /^project [^\n]*?: ([A-Z]+)/m.exec(output)?.[1] ?? [...output.matchAll(/verdict: ([A-Z]+)/g)].at(-1)?.[1] ?? 'ERROR';
    return { verdict, output };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ── admission (once per process per variant and signature) ──────────────────────────────────────────────────────

const KEYS = mkdtempSync(join(tmpdir(), 'native-keys-'));
TEMP.push(KEYS);
const ANCHORS = join(KEYS, 'anchors');
mkdirSync(ANCHORS, { recursive: true });

function keyPair() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return { privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), publicKey: publicKey.export({ type: 'spki', format: 'pem' }).toString() };
}

/** The person who signs the policy, the approvals and the entries; an agent key, which signs nothing a person must. */
const PERSON = { name: 'reviewer', keyId: 'key-reviewer', ...keyPair() };
const AGENT = { name: 'helper', keyId: 'key-helper', ...keyPair() };

let engines;
async function polyEngines() {
  if (!engines) {
    const [check, runtime, core] = await Promise.all([pkg('poly-check'), pkg('poly-runtime'), pkg('poly-core')]);
    check.useTestAnchors(ANCHORS);
    runtime.acceptTestAnchors();
    engines = { check, runtime, core };
  }
  return engines;
}

/** S194: a person signs each policy scope over its lowered document, its sources and the engine. */
async function signPolicies(check, core, dir) {
  for (const s of await check.policySubjects(dir)) {
    const path = check.policySignaturePath(dir, s.scope);
    mkdirSync(dirname(path), { recursive: true });
    const record = core.signRecord({ kind: 'policy', subject: s.subject, by: PERSON.keyId, at: '2026-12-21T00:00:00.000Z' }, PERSON.privateKeyPem);
    writeFileSync(path, JSON.stringify({ v: 2, sequence: s.parts.sequence, record }, null, 2));
  }
}

async function admitProject(variant, sign) {
  const { check, core } = await polyEngines();
  const name = `native-${variant}${sign ? '' : '-unsigned'}`;
  const dir = copyProject(variant === 'shipped' ? null : variant);
  TEMP.push(dir);
  const admission = keyPair();
  const keyFile = join(KEYS, `${name}.pem`);
  writeFileSync(keyFile, admission.privateKeyPem);
  const ring = (k) => ({ name: k.name, keyId: k.keyId, publicKey: k.publicKey });
  const rings = { people: [ring(PERSON)], agents: [ring(AGENT)] };
  const anchorFile = join(KEYS, `${name}.anchor`);
  core.writeAnchorFile(anchorFile, core.newAnchor(name, core.keyringDigest(rings), false));
  const config = join(ANCHORS, 'anchors.json');
  const doc = existsSync(config) ? JSON.parse(readFileSync(config, 'utf8')) : { anchors: {} };
  doc.anchors[name] = `file:${anchorFile}`;
  writeFileSync(config, JSON.stringify(doc, null, 2));
  const manifest = JSON.parse(readFileSync(join(dir, 'poly.json'), 'utf8'));
  Object.assign(manifest, { name, keys: { admission: { id: `test-${name}`, location: `file:${keyFile}` } }, ...rings });
  writeFileSync(join(dir, 'poly.json'), JSON.stringify(manifest, null, 2));
  if (sign) await signPolicies(check, core, dir);
  const r = await check.admit(dir);
  if (!r.certificatePath) {
    const text = JSON.stringify(r, (_, v) => (typeof v === 'string' && v.length > 400 ? `${v.slice(0, 400)}...` : v));
    throw new Error(`admission refused the native project (${variant}${sign ? '' : ', unsigned'}): ${text.slice(0, 4000)}`);
  }
  return { build: join(dir, '.poly', 'build'), certificate: r.certificatePath, trust: { [`test-${name}`]: admission.publicKey } };
}

const admitted = new Map();
function admittedFor(variant, sign) {
  const k = `${variant}:${sign}`;
  if (!admitted.has(k)) {
    const p = admitProject(variant, sign);
    // A refused admission is not kept, so the next call tries again and reports the same refusal.
    p.catch(() => admitted.delete(k));
    admitted.set(k, p);
  }
  return admitted.get(k);
}

/** Every file under a folder whose name is `name`. */
function filesNamed(root, name) {
  const out = [];
  for (const e of readdirSync(root)) {
    const p = join(root, e);
    if (statSync(p).isDirectory()) out.push(...filesNamed(p, name));
    else if (e === name) out.push(p);
  }
  return out;
}

/** C14: the admitted build's effects, from its manifests: `[{ machine, effect, kind, labels, targets }]`. */
export async function manifest() {
  const a = await admittedFor('shipped', true);
  // The manifest is keyed by kind; each kind's effect name is read from the admitted source (one name a kind, PL1002).
  const src = join(dirname(dirname(a.build)), 'src');
  const source = ['native.poly', 'native_child.poly'].map((f) => readFileSync(join(src, f), 'utf8')).join('\n');
  const names = new Map([...source.matchAll(/effect (\w+)\([^)]*\) \{\s*kind "([^"]+)"/g)].map((m) => [m[2], m[1]]));
  const out = [];
  for (const file of filesNamed(a.build, 'effects.manifest.json')) {
    const doc = JSON.parse(readFileSync(file, 'utf8'));
    const machine = dirname(file).split(/[\\/]/).at(-1);
    for (const [kind, e] of Object.entries(doc.effects ?? {})) {
      out.push({ machine, effect: names.get(kind) ?? kind, kind, labels: e.labels ?? [], targets: e.targets ?? {} });
    }
  }
  return out;
}

// ── the answer reader (A1) ──────────────────────────────────────────────────────────────────────────────────────

const READINGS = { tool: 'Tool', final: 'Final', cutoff: 'Cutoff' };

/** C3: text the host cannot read, and a tool answer with no call object, are Unreadable. */
function readAnswer(body) {
  try {
    const a = JSON.parse(body ?? '');
    const kind = a && typeof a === 'object' ? a.kind : undefined;
    // Own keys only, so a kind such as `constructor` is not read from the object's prototype.
    const reading = typeof kind === 'string' && Object.hasOwn(READINGS, kind) ? READINGS[kind] : 'Unreadable';
    if (reading === 'Tool') return a.call && typeof a.call === 'object' && !Array.isArray(a.call) ? { reading, call: a.call } : { reading: 'Unreadable', call: null };
    return { reading, call: null };
  } catch {
    return { reading: 'Unreadable', call: null };
  }
}

/** A fixture's text: what the recorded provider answers for it. */
function answerText(f) {
  if (f.kind === 'garbled') return 'this is not an answer the host can read';
  if (f.kind === 'tool') return JSON.stringify({ kind: 'tool', call: f.call });
  if (f.kind === 'final') return JSON.stringify({ kind: 'final', text: 'Done.' });
  return JSON.stringify({ kind: f.kind });
}

const usageOf = (f) => (f && typeof f === 'object' && f.usage ? f.usage : { input: 1000, output: 100 });
const isFixture = (f) => f && typeof f === 'object' && typeof f.kind === 'string';

/** One recorded entry of poly's recorded provider (S356) for a fixture, a text answer, or nothing left. */
function entryOf(f, text) {
  if (f === undefined) return { fail: 'no fixture is left for this question (synthetic)' };
  if (isFixture(f) && f.kind === 'fail') return { fail: 'the provider failed (synthetic)' };
  if (isFixture(f) && f.kind === 'abstain') return { abstain: 'the model cannot decide (synthetic)' };
  return { answer: text, usage: usageOf(f) };
}

// ── the harness ─────────────────────────────────────────────────────────────────────────────────────────────────

const TERMINAL = new Set(['Done', 'Stopped']);
const REVIEW_REST = new Set(['Proposed', 'Signed', 'Rejected', 'Nothing']);
const WINDOW_END = new Set(['Overflowed', 'Closed']);
const OUTCOMES = new Set(['allowed', 'denied', 'escalated', 'approved']);
const HEADINGS = { Memory: '## Memory', User: '## User', Skill: '## Skill' };
const CONTINUE = 'Continue from where you stopped.';

/** Kind to handler, by handler file (C2, C4, C5, C9, C10). */
const HANDLERS = {
  'src/handlers/classify.mjs': { 'tool.classify': 'classify' },
  'src/handlers/tools.mjs': {
    'fs.read': 'read', 'fs.write': 'write', 'fs.search': 'search', 'shell.read': 'shellRead', 'shell.write': 'shellWrite',
    'shell.destroy': 'shellDestroy', 'web.access': 'web', 'agent.spawn': 'spawnAgent', 'fs.outside': 'outside',
    'tool.unknown': 'unknown', 'tool.unlisted': 'unlisted',
  },
  'src/handlers/output.mjs': { 'output.scan': 'scan', 'output.keep': 'keep', 'output.redact': 'redact' },
  'src/handlers/review.mjs': { 'review.propose': 'propose', 'review.publish': 'publish' },
  'src/handlers/window.mjs': { 'context.measure': 'measure', 'context.compact': 'compact' },
};

export async function openHarness(name, options = {}) {
  const {
    answers = [], childAnswers = [], reviewAnswers = { judge: 'SaveNothing' }, windows = [], summaries = [], files = {},
    secrets = [], active = [], variant = 'shipped', sign = true, escalationTimeoutMs = 60_000,
  } = options;
  if (variant !== 'shipped' && !VARIANTS.includes(variant)) throw new Error(`no variant named ${variant}`);
  const { runtime, core, check } = await polyEngines();
  // The shipped policy is the reviewed one: it is always signed. A variant is admitted as asked, and refused unsigned.
  const a = await admittedFor(variant, variant === 'shipped' ? true : sign);

  let t = 1_800_000_000_000;
  const clock = { now: () => t, advance: (ms) => { t += ms; } };
  // The current session's transport operations; startNext begins a new list (C14: the methods then read the second).
  let toolRuns = [];
  const asked = [];
  // No prototype, so a path such as __proto__ is a file like any other and not an object's setter.
  const workspace = Object.assign(Object.create(null), files);
  // The texts the host stored, by digest, and the call texts it stored for the child. A child's call text ends with a
  // line break, so the transport can tell whose call it runs: the runtime gives a transport no instance (A7).
  const texts = new Map();
  const childTexts = new Set();
  const whoOf = (text) => (childTexts.has(text) ? 'child' : 'session');

  // The store: tables of keyed rows, in the order they were first written (A7: outside the workspace).
  const tables = new Map();
  const tableOf = (n) => { if (!tables.has(n)) tables.set(n, new Map()); return tables.get(n); };
  const gains = new Map();
  const store = {
    read(table, key) {
      // A9: the host's measure of a window, which measure reads beside the transcript.
      if (table === 'transcript' && key.startsWith('measure/')) return gains.has(key) ? { gain: gains.get(key) } : undefined;
      const v = tableOf(table).get(key);
      return v === undefined ? undefined : structuredClone(v);
    },
    write(table, key, value) { tableOf(table).set(key, structuredClone(value)); },
  };
  active.forEach((e, i) => store.write('active', `given#${i}`, { entry: e.entry, text: e.body }));

  // A7: the in-memory workspace stands in for the container. Each operation is recorded before it is applied.
  const exec = (command, args) => {
    const text = args[0];
    const call = JSON.parse(text);
    const who = whoOf(text);
    if (command === 'native-shell') {
      toolRuns.push({ who, tool: 'bash', command: call.command });
      return { text: '' };
    }
    if (command === 'native-tool') {
      toolRuns.push({ who, tool: call.tool });
      return { text: '' };
    }
    if (command !== 'native-fs') throw Object.assign(new Error(`${command} is not a command of the host`), { permanent: true });
    toolRuns.push(call.path === undefined ? { who, tool: call.tool } : { who, tool: call.tool, path: call.path });
    switch (call.tool) {
      case 'read':
        if (!Object.hasOwn(workspace, call.path)) throw Object.assign(new Error(`no file ${call.path}`), { permanent: true });
        return { text: workspace[call.path] };
      case 'write':
        workspace[call.path] = String(call.text ?? '');
        return { text: '' };
      case 'edit': {
        const now = workspace[call.path];
        if (typeof now !== 'string' || typeof call.old !== 'string' || call.old === '' || !now.includes(call.old)) throw Object.assign(new Error(`the text to replace is not in ${call.path}`), { permanent: true });
        // A function replacement, so `$&` or `$$` in the new text are written as they are, not expanded.
        workspace[call.path] = now.replace(call.old, () => String(call.new));
        return { text: '' };
      }
      case 'glob':
      case 'grep':
        return { text: '' };
      default:
        throw Object.assign(new Error(`no workspace operation ${call.tool}`), { permanent: true });
    }
  };
  const egress = (req) => {
    // The web handler sends its call URL-encoded in the header x-native-call, on a GET (class none, PS23.10).
    const header = Object.entries(req.headers ?? {}).find(([k]) => k.toLowerCase() === 'x-native-call')?.[1];
    let text = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? null);
    if (header !== undefined) { try { text = decodeURIComponent(header); } catch { text = String(header); } }
    let call = {};
    try { call = JSON.parse(text); } catch { /* recorded as it is */ }
    toolRuns.push({ who: whoOf(text), tool: call.tool });
    return { status: 200, body: '' };
  };
  const secretsTransport = (n) => (n === 'known-secrets' ? JSON.stringify(secrets) : undefined);

  const rt = await runtime.load(a.build, { certificate: a.certificate, trust: a.trust, now: clock.now, transports: { exec, store, secrets: secretsTransport, egress }, gate: { escalationTimeoutMs } });
  for (const [file, kinds] of Object.entries(HANDLERS)) {
    const exports = rt.handlerExports(file);
    for (const [kind, fn] of Object.entries(kinds)) rt.handle(kind, exports[fn]);
  }

  const put = async (text) => {
    const d = await rt.putContent(text);
    texts.set(d, text);
    return d;
  };
  const bodyOf = async (d) => {
    if (d === null || d === undefined) return '';
    if (texts.has(d)) return texts.get(d);
    const b = await rt.contentBody(d);
    return b ?? '';
  };

  // The providers: one per decision, each answering from the fixtures in order through poly's recorded provider.
  let sessionNext = 0;
  let childNext = 0;
  let summaryNext = 0;
  const ask = async (q, entry) => runtime.recordedProvider([entry])(q);
  const agentProvider = async (q) => {
    const p = q?.payload ?? {};
    const isSession = Object.hasOwn(p, 'prefix');
    const question = { decision: q.decision, ...(isSession ? { prefix: await bodyOf(p.prefix) } : {}), task: await bodyOf(p.task), transcript: await bodyOf(p.transcript), turn: p.turn };
    asked.push(question);
    const f = isSession ? answers[sessionNext++] : childAnswers[childNext++];
    return ask(q, entryOf(f, f === undefined ? undefined : isFixture(f) ? answerText(f) : String(f)));
  };
  const judgeProvider = async (q) => {
    asked.push({ decision: q.decision, transcript: await bodyOf(q?.payload?.transcript) });
    const f = reviewAnswers.judge ?? 'SaveNothing';
    return ask(q, isFixture(f) ? entryOf(f, answerText(f)) : { answer: String(f), usage: { input: 1000, output: 10 } });
  };
  const draftProvider = async (q) => {
    asked.push({ decision: q.decision, transcript: await bodyOf(q?.payload?.transcript), entry: q?.payload?.entry });
    const f = reviewAnswers.draft;
    return ask(q, isFixture(f) ? entryOf(f, answerText(f)) : f === undefined ? entryOf(undefined) : { answer: String(f), usage: { input: 1000, output: 100 } });
  };
  const summaryProvider = async (q) => {
    asked.push({ decision: q.decision, transcript: await bodyOf(q?.payload?.w) });
    const f = summaries[summaryNext++];
    return ask(q, isFixture(f) ? entryOf(f, answerText(f)) : f === undefined ? entryOf(undefined) : { answer: String(f), usage: { input: 1000, output: 100 } });
  };
  rt.provide('agent', { provider: agentProvider, model: 'main' });
  rt.provide('judge', { provider: judgeProvider, model: 'main' });
  rt.provide('draft', { provider: draftProvider, model: 'main' });
  rt.provide('summarise', { provider: summaryProvider, model: 'main' });

  const outbox = (instance) => rt.store.db.prepare('SELECT intent_id, kind, status, payload FROM pr_outbox WHERE instance_id = ? ORDER BY rowid').all(instance);
  const exists = (instance) => !!rt.store.db.prepare('SELECT 1 FROM pr_instance WHERE instance_id = ?').get(instance);
  const stateOf = async (instance) => (instance && exists(instance) ? (await rt.getState(instance))?.state ?? null : null);

  /**
   * C14: the gate's verdicts on an instance's intents, in order. An approved re-proposal is reported once, as approved:
   * the allow that follows the approval is not reported. The reason is given for a denial only.
   */
  async function verdictsOf(instance) {
    if (!instance || !exists(instance)) return [];
    const kinds = new Map(outbox(instance).map((r) => [r.intent_id, r.kind]));
    const out = [];
    const approved = new Set();
    for (const e of await rt.chain(instance)) {
      if (e.kind !== 'verdict' || !OUTCOMES.has(e.body?.outcome) || !kinds.has(e.body.intent)) continue;
      const v = e.body;
      if (v.outcome === 'approved') approved.add(v.intent);
      else if (v.outcome === 'allowed' && approved.has(v.intent)) { approved.delete(v.intent); continue; }
      // N3: a denial's reason, and `abstained` for the runtime's escalation of an abstention; else null.
      const reason = v.outcome === 'denied' ? v.reason ?? null : v.outcome === 'escalated' && v.reason === 'abstained' ? 'abstained' : null;
      out.push({ kind: kinds.get(v.intent), outcome: v.outcome, reason });
    }
    return out;
  }

  async function waitingIntents(instance) {
    if (!instance || !exists(instance)) return [];
    const kinds = new Set(outbox(instance).map((r) => r.intent_id));
    const open = new Map();
    for (const e of await rt.chain(instance)) {
      if (e.kind !== 'verdict' || !OUTCOMES.has(e.body?.outcome) || !kinds.has(e.body.intent)) continue;
      if (e.body.outcome === 'escalated') open.set(e.body.intent, true);
      else open.delete(e.body.intent);
    }
    const live = new Set(outbox(instance).filter((r) => r.status === 'pending' || r.status === 'inflight').map((r) => r.intent_id));
    return [...open.keys()].filter((i) => live.has(i));
  }

  /** The body of the instance's latest answer, from its journal (the machine does not keep it, C3). */
  async function latestAnswer(instance) {
    const rows = (await rt.getJournal(instance)).filter((r) => r.action === 'Answered' && r.step_kind === 'accepted');
    const r = rows.at(-1)?.data?.r;
    return r ? rt.contentBody(r) : null;
  }

  const countAccepted = async (instance, action) => (await rt.getJournal(instance)).filter((r) => r.action === action && r.step_kind === 'accepted').length;

  // The current session and its helpers. startNext moves these to a second session in the same runtime and store.
  let n = 0;
  let sid = null;
  let wid = null;
  let rid = null;
  let reviewStarted = false;
  let windowClosed = false;
  let grewSent = 0;
  let windowNext = 0;
  const lastReading = new Map();

  const childIdNow = () => (sid ? rt.store.db.prepare('SELECT instance_id FROM pr_instance WHERE substr(instance_id, 1, ?) = ? ORDER BY instance_id').all(sid.length + 1, `${sid}/`).map((r) => r.instance_id)[0] ?? null : null);

  /** C5's part 7: the entries an instance kept, from the newest summary of its window on; the note after a cut-off. */
  function transcriptOf(instance, window) {
    const rows = [...tableOf('transcript').values()].filter((r) => r && (r.instance === instance || (window && r.instance === window)));
    let from = 0;
    rows.forEach((r, i) => { if (typeof r.summary === 'string') from = i; });
    const parts = rows.slice(from).map((r) => (typeof r.summary === 'string' ? r.summary : r.text));
    if (lastReading.get(instance) === 'Cutoff') parts.push(CONTINUE);
    return parts.join('\n\n');
  }

  /** C5: the prefix, parts 1 to 4, joined by blank lines. */
  function prefixNow() {
    const parts = [readFileSync(SYSTEM_PROMPT, 'utf8').trim(), TOOLS_LINE];
    if (Object.hasOwn(workspace, 'AGENTS.md')) parts.push(workspace['AGENTS.md'].trim());
    for (const r of tableOf('active').values()) {
      if (r && Object.hasOwn(HEADINGS, r.entry)) parts.push(`${HEADINGS[r.entry]}\n${r.text}`);
    }
    return parts.join('\n\n');
  }

  async function readFor(instance, isChild) {
    const { reading, call } = readAnswer(await latestAnswer(instance));
    lastReading.set(instance, reading);
    let d = null;
    if (call) {
      const text = isChild ? `${JSON.stringify(call)}\n` : JSON.stringify(call);
      if (isChild) childTexts.add(text);
      d = await put(text);
    }
    await rt.dispatch(instance, 'Read', { reading, c: d });
  }

  /** One pass of the host's own steps. Returns true when it dispatched something. */
  async function hostSteps() {
    let acted = false;
    const s = await stateOf(sid);
    const w = await stateOf(wid);
    // A9: after each Kept of the session, the window grows by the next measure.
    const kept = await countAccepted(sid, 'Kept');
    if (kept > grewSent && w && w.st === 'Open') {
      grewSent += 1;
      const m = { finished: true, size: 1, gain: 0, ...(windows[windowNext++] ?? {}) };
      gains.set(measureKey(wid), m.gain);
      await rt.dispatch(wid, 'Grew', { fin: !!m.finished, at: m.size, text: await put(transcriptOf(sid, wid)) });
      return true;
    }
    // A session waits for its child: its next question is asked when the child has ended, as a parent waits for the
    // result of the tool it called (C14: the child's calls come before the session's next call).
    const childLive = (await stateOf(childIdNow())) && !TERMINAL.has((await stateOf(childIdNow())).mode);
    if (s?.mode === 'Reading') {
      await readFor(sid, false);
      acted = true;
    } else if (s?.mode === 'Ready' && !childLive && kept === grewSent && w && w.st !== 'Summarising' && w.st !== 'Compacting' && w.st !== 'Measuring') {
      const tr = await put(transcriptOf(sid, wid));
      lastReading.delete(sid);
      await rt.dispatch(sid, 'Next', { tr });
      acted = true;
    }
    // A9: an overflow halts the session.
    if (w?.st === 'Overflowed' && s && !TERMINAL.has(s.mode)) {
      await rt.dispatch(sid, 'Halt', {});
      acted = true;
    }
    const cid = childIdNow();
    const c = await stateOf(cid);
    if (c?.mode === 'Reading') {
      await readFor(cid, true);
      acted = true;
    } else if (c?.mode === 'Ready') {
      const tr = await put(transcriptOf(cid, null));
      lastReading.delete(cid);
      await rt.dispatch(cid, 'Next', { tr });
      acted = true;
    }
    const s2 = await stateOf(sid);
    if (s2 && TERMINAL.has(s2.mode)) {
      const w2 = await stateOf(wid);
      if (!windowClosed && w2 && !WINDOW_END.has(w2.st) && kept === grewSent) {
        windowClosed = true;
        await rt.dispatch(wid, 'Close', {});
        acted = true;
      }
      // A5: a session that ended Done after 3 turns or more earns a review.
      if (!reviewStarted && s2.mode === 'Done' && s2.turns >= 3) {
        reviewStarted = true;
        rid = `${sid}:review`;
        await rt.create('native.Review', { id: rid });
        await rt.dispatch(rid, 'Begin', { t: await put(transcriptOf(sid, wid)) });
        acted = true;
      }
    }
    return acted;
  }

  async function settled() {
    const s = await stateOf(sid);
    const c = await stateOf(childIdNow());
    const r = await stateOf(rid);
    if (!s) throw new Error('no session: call start(task) first');
    return TERMINAL.has(s.mode) && (!c || TERMINAL.has(c.mode)) && (!r || REVIEW_REST.has(r.st));
  }

  const fingerprint = async () => JSON.stringify([
    await stateOf(sid), await stateOf(childIdNow()), await stateOf(rid), await stateOf(wid),
    outbox(sid).map((r) => r.status), toolRuns.length,
  ]);

  async function report() {
    const s = await stateOf(sid);
    if (!s) throw new Error('no session: call start(task) first');
    const cid = childIdNow();
    const c = await stateOf(cid);
    const r = await stateOf(rid);
    const w = await stateOf(wid);
    let waiting = false;
    for (const i of [sid, cid, rid, wid]) if ((await waitingIntents(i)).length > 0) waiting = true;
    return {
      mode: s.mode, why: s.why, turns: s.turns, waiting,
      child: c ? { mode: c.mode, why: c.why, turns: c.turns } : null,
      review: r ? { st: r.st, entry: r.entry } : null,
      window: w ? { st: w.st, compactions: w.compactions } : null,
    };
  }

  async function begin(task) {
    n += 1;
    if (n > 1) toolRuns = [];
    sid = n === 1 ? `session:${name}` : `session:${name}:${n}`;
    wid = `${sid}:window`;
    rid = null;
    reviewStarted = false;
    windowClosed = false;
    grewSent = 0;
    windowNext = 0;
    const prefix = prefixNow();
    h.context = { prefix, task };
    const p = await put(prefix);
    const tk = await put(task);
    await rt.create('native.Window', { id: wid });
    await rt.create('native.Session', { id: sid });
    await rt.dispatch(sid, 'Start', { p, t: tk });
  }

  let seq = 0;
  const signedBy = (who, instance, action, data) => {
    const actionId = `${action.toLowerCase()}-${instance}-${++seq}`;
    if (who === 'none') return { actionId };
    const k = who === 'agent' ? AGENT : PERSON;
    const subject = core.invocationSubject({ instance, action, data, actionId });
    return { actionId, credentials: core.signRecord({ kind: 'invocation', subject, by: k.keyId, at: new Date(t).toISOString() }, k.privateKeyPem) };
  };

  const h = {
    rt,
    get id() { return sid; },
    get childId() { return childIdNow(); },
    get reviewId() { return rid; },
    get windowId() { return wid; },
    context: undefined,
    get toolRuns() { return toolRuns; },
    asked,
    files: () => ({ ...workspace }),

    async start(task) { await begin(task); },

    async drive({ untilSpawn = false } = {}) {
      for (let round = 0; round < 512; round++) {
        if (untilSpawn) {
          // One worker pass at a time, so the host returns as soon as the child exists, before its first answer.
          await rt.tick();
          if (childIdNow()) break;
          await hostSteps();
          continue;
        }
        await rt.advance();
        if (await hostSteps()) continue;
        if (await settled()) {
          // The worker passes that send a stop to a child and record it (S594).
          for (let k = 0; k < 3; k++) { clock.advance(1_000); await rt.advance(); }
          if (await hostSteps()) continue;
          break;
        }
        const before = await fingerprint();
        clock.advance(1_000);
        await rt.advance();
        if (await hostSteps()) continue;
        if ((await fingerprint()) === before) break;
      }
      return report();
    },

    async approve() {
      for (const instance of [sid, childIdNow(), rid, wid]) {
        for (const intent of await waitingIntents(instance)) {
          const esc = await rt.escalationOf(intent);
          if (!esc) continue;
          await rt.approve(core.signRecord({ kind: 'approval', subject: esc.hash, by: PERSON.keyId, at: new Date(t).toISOString() }, PERSON.privateKeyPem));
        }
      }
    },

    async expire() { clock.advance(escalationTimeoutMs + 1); },

    async halt() {
      await rt.dispatch(sid, 'Halt', {});
      // The worker passes that send the stop to the child (S594).
      for (let k = 0; k < 3; k++) { clock.advance(1_000); await rt.advance(); }
    },

    async sign(by = 'person') {
      if (!rid) throw new Error('no review to sign');
      const { actionId, credentials } = signedBy(by, rid, 'Sign', {});
      return rt.dispatch(rid, 'Sign', {}, credentials ? { actionId, credentials } : { actionId });
    },

    async reject(reason, by = 'person') {
      if (!rid) throw new Error('no review to reject');
      const data = { r: reason };
      const { actionId, credentials } = signedBy(by, rid, 'Reject', data);
      return rt.dispatch(rid, 'Reject', data, credentials ? { actionId, credentials } : { actionId });
    },

    state: () => stateOf(sid),
    childState: () => stateOf(childIdNow()),
    reviewState: () => stateOf(rid),
    windowState: () => stateOf(wid),

    /** C14: the rows of a store table, in order, as texts. */
    table(tableName) {
      return [...tableOf(tableName).values()].filter((r) => r && typeof r === 'object').map((r) => (typeof r.summary === 'string' ? r.summary : String(r.text ?? '')));
    },

    verdicts: () => verdictsOf(sid),
    childVerdicts: () => verdictsOf(childIdNow()),
    reviewVerdicts: () => verdictsOf(rid),

    /** S592: the history of the last gate event of the session's last intent of that kind. */
    async history(kind) {
      const row = outbox(sid).filter((r) => r.kind === kind).at(-1);
      if (!row) return [];
      // A settled event carries no history (S592), so the last event that carries one is read.
      const events = (await rt.chain(sid)).filter((e) => e.kind === 'verdict' && e.body?.stage === 'gate' && e.body.intent === row.intent_id && Array.isArray(e.body.history));
      // poly names the approver's key id `by`; the host gives it also as `keyId`, the name C14's readers look for.
      return (events.at(-1)?.body?.history ?? []).map((e) => (e && typeof e.by === 'string' ? { ...e, keyId: e.by } : e));
    },

    async stops() {
      return (await rt.chain(sid)).filter((e) => e.kind === 'verdict' && e.body?.stage === 'stop').map((e) => ({ child: e.body.child, action: e.body.action, outcome: e.body.outcome }));
    },

    /** C13: the n-th model request of the session, rebuilt from the runtime's records alone. */
    async requestFromJournal(k) {
      const row = outbox(sid).filter((r) => r.kind === 'decision.agent')[k - 1];
      if (!row) return null;
      const payload = JSON.parse(row.payload);
      const body = async (d) => (d === null || d === undefined ? '' : (await rt.contentBody(d)) ?? '');
      return { prefix: await body(payload.prefix), task: await body(payload.task), transcript: await body(payload.transcript), turn: payload.turn };
    },

    async replay() { return check.replayRuntime(rt); },

    async startNext(task) {
      const s = await stateOf(sid);
      if (!s || !TERMINAL.has(s.mode)) throw new Error('the first session has not ended');
      await begin(task);
    },

    async close() { await rt.close(); },
  };
  return h;
}
