// agensh's test host (SPEC C16), built on native's: it checks the project with poly's command line, admits it with keys
// made for the run, loads it with an in-memory store, in-memory services (a Gitea, a Mattermost and a board) and a clock
// it drives, answers each slot's model with poly's recorded provider, reads each answer (A1), turns each session's
// coordination requests into its worker's inputs (A2), hands each session its transcript and its events (A3), runs the
// generations of each slot (A6) and ends the run (A7).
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
import { BOARD, DIRECTS, MERGE, POSTS, PUSH, evidenceOf } from '../src/handlers/shared.mjs';

export { classOf, commandClass, TOOL_NAMES } from '../src/handlers/table.mjs';
export { scanText } from '../src/handlers/scan.mjs';

export const MODULE_DIR = dirname(dirname(fileURLToPath(import.meta.url)));
export const ROLE_PROMPT = join(MODULE_DIR, 'src', 'prompt', 'role.md');

/** The poly checkout whose built packages the host runs (SPEC C3). poly is used as it is, never changed. */
const POLY = process.env.POLY_REPO || join(homedir(), 'code', 'poly');
const CLI = join(POLY, 'packages', 'poly-check', 'dist', 'src', 'cli.js');
const pkg = (name) => import(pathToFileURL(join(POLY, 'packages', name, 'dist', 'src', 'index.js')).href);

// Every temporary folder this process makes, removed at exit (core-loop's and pi's amendment K1).
const TEMP = [];
process.on('exit', () => { for (const d of TEMP) rmSync(d, { recursive: true, force: true }); });

const HOUR = 3_600_000;
const MINUTE = 60_000;
/** C6: the build's constants. */
export const LEASE_MS = HOUR;
export const DEADLINE_MS = 6 * HOUR;
/** AG2: a run has at most 8 sub-tasks, the range of SubTask.id. */
const MAX_TASKS = 8;

// ── seeded faults (SPEC C17) ─────────────────────────────────────────────────────────────────────────────────────
// Each edit is anchored on a tagged line (// @name) of a source and must change the text.

const MOD = 'src/agensh.poly';
const POL = 'src/agensh.policy.poly';
const swap = (file, from, to) => ({ file, edit: (s) => s.replace(from, to) });
const mod = (from, to) => swap(MOD, from, to);
const allows = (tag) => swap(POL, `require false else deny  // @${tag}`, `require proposal.kind == "effect" else deny  // @${tag}`);
const OUT = 'emit outside(call: c)  // @outside';
const UNK = 'emit unknown(call: c)  // @unknown';
const outsideEmits = (e) => [mod(OUT, `emit ${e}  // @outside`)];
const unknownEmits = (e) => [mod(UNK, `emit ${e}  // @unknown`)];
const EXPIRE = "st' = Revoking  leased' = false  send holder <- Revoked(t: self, c: claims)  // @expire";
const REOPEN_AT_ONCE = mod(EXPIRE, "st' = Open  holder' = none  who' = 0  leased' = false  send holder <- Revoked(t: self, c: claims)  // @expire");

/** C17, in its order: S1 is the first. */
const SEEDS = [
  ['unbounded', [mod("mode' = Stopped  why' = Bound  // @bound", "mode' = Ready  // @bound")]],
  ['unreadable-loops', [mod("mode' = Stopped  // @unreadable", "mode' = Reading  // @unreadable")]],
  ['final-acts', [mod("why' = Final  // @final", "why' = Final  emit classify(call: c)  // @final")]],
  ['abstain-acts', [mod("why' = Abstained  // @abstained", "why' = Abstained  emit classify(call: none)  // @abstained")]],
  ['classify-unasked', [mod("mode' = Calling  // @next", "mode' = Calling  emit classify(call: tr)  // @next")]],
  ['outside-reads', outsideEmits('read(call: c)')],
  ['outside-writes', outsideEmits('write(call: c)')],
  ['outside-searches', outsideEmits('search(call: c)')],
  ['unknown-reads', unknownEmits('shellRead(call: c)')],
  ['unknown-writes', unknownEmits('shellWrite(call: c)')],
  ['unknown-destroys', unknownEmits('shellDestroy(call: c)')],
  ['unknown-notes', unknownEmits('note(call: c)')],
  ['unknown-reads-board', unknownEmits('boardRead(call: c)')],
  ['unknown-posts', unknownEmits('post(call: c)')],
  ['unknown-directs', unknownEmits('direct(call: c)')],
  ['unknown-pushes', unknownEmits('push(w: slot)')],
  ['unknown-syncs', unknownEmits('sync(w: slot)')],
  ['unknown-coordinates', unknownEmits('coord(call: c)')],
  ...[1, 2, 3].map((k) => [`push-to-${k}`, [mod('Push => { emit push(w: slot) }  // @push', `Push => { emit push(w: ${k}) }  // @push`)]]),
  ...[1, 2, 3].map((k) => [`sync-from-${k}`, [mod('Sync => { emit sync(w: slot) }  // @sync', `Sync => { emit sync(w: ${k}) }  // @sync`)]]),
  ['retire-silent', [mod('emit coord(call: c)  // @retire', '// the retirement emits nothing  // @retire')]],
  ['skips-scan', [mod("mode' = Scanning  emit scan()  // @tool-done", "mode' = Ready  // @tool-done")]],
  ['keeps-flagged', [mod('emit redact()  // @flagged', 'emit keep()  // @flagged')]],
  ['redacts-clean', [mod('emit keep()  // @clean', 'emit redact()  // @clean')]],
  ['no-reason', [mod("mode' = Stopped  why' = Halted  // @halt", "mode' = Stopped  // @halt")]],
  ['done-unread', [mod("mode' = Stopped  // @unreadable", "mode' = Done  // @unreadable")]],
  ['outside-allowed', [allows('outside-denied')]],
  ['unknown-allowed', [allows('unknown-denied')]],
  ['submit-unheard', [mod("mode' = Submitted  // @submitted", "mode' = Asking  // @submitted")]],  // AG4
  ['release-keeps-holder', [mod("holder' = none  who' = 0  // @release", '// holder and who are kept  // @release')]],
  ['held-no-holder', [mod("holder' = from  // @holder", '// holder is not set  // @holder')]],
  ['grant-held', [mod('if st == Open && claims < 2 {  // @grant', 'if (st == Open || st == Held) && claims < 2 {  // @grant')]],
  ['reopen-at-once', [REOPEN_AT_ONCE]],
  ['verify-anyone', [mod('require from == holder && c == claims else reject "not-holder"  // @submit-from', 'require c == claims else reject "not-holder"  // @submit-from')]],
  ['merge-unverified', [mod('emit verify(w: who)  // @verify', 'emit merge(w: who)  // @verify')]],
  ['retry-forever', [mod("fails' = fails + 1  // @fails", '// fails is not counted  // @fails')]],
  ['merge-forever', [
    mod("fails' = fails + 1  // @unlanded-fails", '// fails is not counted  // @unlanded-fails'),
    mod("st' = Held  leased' = true  after 1h -> Expire() as lease  send holder <- Rejected(t: self, c: claims)  // @unlanded", "st' = Merging  emit merge(w: who)  // @unlanded"),
  ]],
  ['reopen-past-two', [mod("if claims == 2 { st' = Failed } else { st' = Open }  // @reopen", "st' = Open  // @reopen")]],
  ['deadline-ignored', [mod("st' = Unfinished  holder' = none  who' = 0  leased' = false  cancel lease  send holder <- Closed(t: self, c: claims)  // @deadline-held", "late' = true  // @deadline-held")]],
  ['late-ignored', [
    mod('if late {  // @back-late', 'if late && claims == 0 {  // @back-late'),
    mod('if late {  // @unlanded-late', 'if late && claims == 0 {  // @unlanded-late'),
  ]],
  ['deadline-open-stays', [mod("st' = Unfinished  // @deadline-open", "st' = Open  // @deadline-open")]],
  ['want-twice', [swap(MOD, 'require mode == Idle else reject "busy"  // @want', 'require mode == Idle || mode == Holding else reject "busy"  // @want')]],
  ['submit-unheld', [swap(MOD, 'require mode == Holding else reject "not-holding"  // @submit', 'require mode == Holding || mode == Idle else reject "not-holding"  // @submit')]],  // AG4
  ['two-holders', [REOPEN_AT_ONCE]],
  ['stale-submit', [mod('require from == holder && c == claims else reject "not-holder"  // @submit-from', 'require from == holder else reject "not-holder"  // @submit-from')]],
  ['silent-holder', [mod('send t <- Released(from: self, c: c)  // @released', '// nothing is sent  // @released')]],
  ['lease-unarmed', [mod("leased' = true  after 1h -> Expire() as lease  // @lease", '// the lease is not armed  // @lease')]],
  ['no-deadline', [mod('after 6h -> Deadline() as deadline  // @deadline', '// no deadline is armed  // @deadline')]],
  ['expire-stays', [mod(EXPIRE, "leased' = false  // @expire")]],
  ['late-merge', [mod('if late {  // @passed-late', 'if late && claims == 0 {  // @passed-late')]],
  ['refusal-ignored', [mod("mode' = Idle  on' = none  // @refused", "mode' = Asking  // @refused")]],
  ['cap-below-reservation', [mod('cap usd 0.25 per run  // @cap', 'cap usd 0.05 per run  // @cap')]],
  ['lapsed-takes-grant', [mod('if mode == Asking {  // @lapsed-grant', 'if mode == Asking || mode == Lapsed {  // @lapsed-grant')]],
];
const EDITS = Object.fromEntries(SEEDS);
const SEED_NAMES = SEEDS.map(([n]) => n);
const SEED_IDS = Object.fromEntries(SEED_NAMES.map((n, i) => [`S${i + 1}`, n]));

/** Copies the project's sources into a fresh folder and applies a seed's edits. */
function copyProject(edit) {
  const dir = mkdtempSync(join(tmpdir(), 'agensh-'));
  cpSync(join(MODULE_DIR, 'src'), join(dir, 'src'), { recursive: true });
  cpSync(join(MODULE_DIR, 'poly.json'), join(dir, 'poly.json'));
  if (edit) {
    const steps = EDITS[edit];
    if (!steps) throw new Error(`no seeded fault named ${edit}`);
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

// A check of the project explores the configuration pair, about 80,000 states, and holds a few GB, so at most this many
// run at once; the others wait their turn. POLY_CHECKS sets the number.
const AT_ONCE = Math.max(1, Number(process.env.POLY_CHECKS) || 2);
let running = 0;
const queue = [];
async function turn(work) {
  if (running >= AT_ONCE || queue.length > 0) await new Promise((go) => queue.push(go));
  else running += 1;
  try { return await work(); } finally {
    const next = queue.shift();
    if (next) next();
    else running -= 1;
  }
}

/** Runs poly's command line in a child process, so several checks may run at once (C16). */
function poly(args, end = {}) {
  return turn(() => new Promise((done) => {
    const child = spawn(process.execPath, ['--no-warnings', CLI, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    const out = [];
    child.stdout.on('data', (b) => out.push(b));
    child.stderr.on('data', (b) => out.push(b));
    child.on('error', (e) => done(`ERROR: ${e.message}`));
    child.on('close', (code, signal) => {
      Object.assign(end, { code, signal });
      done(Buffer.concat(out).toString('utf8'));
    });
  }));
}

let logged = 0; // numbers the kept outputs, so two checks that end in one millisecond keep two files

/** C16: `poly check` on a copy with no cache. `seed` is a seed's id (S1 to S57) or its name. */
export async function checkModule({ seed } = {}) {
  const edit = seed ? (SEED_IDS[seed] ?? seed) : null;
  if (seed && !SEED_NAMES.includes(edit)) throw new Error(`no seeded fault ${seed}`);
  const dir = copyProject(edit);
  try {
    const end = {};
    const output = await poly(['check', dir, '--no-cache'], end);
    const verdict = /^project [^\n]*?: ([A-Z]+)/m.exec(output)?.[1] ?? [...output.matchAll(/verdict: ([A-Z]+)/g)].map((m) => m[1]).sort((a, b) => RANK[a] - RANK[b])[0] ?? 'ERROR';
    // A diagnosis aid, not part of C16: with AGENSH_CHECK_LOG set to a folder, each check's whole output is kept
    // there with poly's exit code, so a check a test found wrong can be read afterwards.
    const log = process.env.AGENSH_CHECK_LOG;
    if (log) {
      mkdirSync(log, { recursive: true });
      writeFileSync(join(log, `${seed ?? 'project'}-${Date.now()}-${process.pid}-${++logged}.txt`), `verdict ${verdict}, exit ${end.code}, signal ${end.signal}\n${output}`);
    }
    return { verdict, output };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
// A project's output has one verdict per module; the project's is the worst.
const RANK = { REFUSED: 0, ERROR: 1, FINDINGS: 2, INCONCLUSIVE: 3, CLEAN: 4 };

// ── admission (once per process and signature) ──────────────────────────────────────────────────────────────────

const KEYS = mkdtempSync(join(tmpdir(), 'agensh-keys-'));
TEMP.push(KEYS);
const ANCHORS = join(KEYS, 'anchors');
mkdirSync(ANCHORS, { recursive: true });

function keyPair() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return { privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), publicKey: publicKey.export({ type: 'spki', format: 'pem' }).toString() };
}

/** The person who signs the policy and the approvals; an agent key, which signs nothing a person must. */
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
    const record = core.signRecord({ kind: 'policy', subject: s.subject, by: PERSON.keyId, at: '2026-12-22T00:00:00.000Z' }, PERSON.privateKeyPem);
    writeFileSync(path, JSON.stringify({ v: 2, sequence: s.parts.sequence, record }, null, 2));
  }
}

async function admitProject(sign) {
  const { check, core } = await polyEngines();
  const name = `agensh${sign ? '' : '-unsigned'}`;
  const dir = copyProject(null);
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
  const manifestDoc = JSON.parse(readFileSync(join(dir, 'poly.json'), 'utf8'));
  Object.assign(manifestDoc, { name, keys: { admission: { id: `test-${name}`, location: `file:${keyFile}` } }, ...rings });
  writeFileSync(join(dir, 'poly.json'), JSON.stringify(manifestDoc, null, 2));
  if (sign) await signPolicies(check, core, dir);
  const r = await check.admit(dir);
  if (!r.certificatePath) {
    const text = JSON.stringify(r, (_, v) => (typeof v === 'string' && v.length > 400 ? `${v.slice(0, 400)}...` : v));
    throw new Error(`admission refused the agensh project${sign ? '' : ' (unsigned)'}: ${text.slice(0, 4000)}`);
  }
  return { dir, build: join(dir, '.poly', 'build'), certificate: r.certificatePath, trust: { [`test-${name}`]: admission.publicKey } };
}

const admitted = new Map();
function admittedFor(sign) {
  if (!admitted.has(sign)) {
    const p = admitProject(sign);
    // A refused admission is not kept, so the next call tries again and reports the same refusal.
    p.catch(() => admitted.delete(sign));
    admitted.set(sign, p);
  }
  return admitted.get(sign);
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

/** The machine blocks of a module's source, by name. */
function machineBlocks(source) {
  const out = [];
  const re = /^(?:service )?machine (\w+) \{/gm;
  const starts = [...source.matchAll(re)].map((m) => ({ name: m[1], at: m.index }));
  starts.forEach((s, i) => out.push({ name: s.name, text: source.slice(s.at, i + 1 < starts.length ? starts[i + 1].at : source.length) }));
  return out;
}

/**
 * C16: the admitted build's effects, `{ machine, effect, kind, labels, targets }`, `targets` the declared targets as
 * plain strings; and its sends, `{ machine, action, to }`, read from the admitted source, `to` being the field or
 * parameter the address was read from.
 */
export async function manifest() {
  const a = await admittedFor(true);
  const source = readFileSync(join(a.dir, MOD), 'utf8');
  const blocks = machineBlocks(source);
  const nameOf = new Map();
  for (const b of blocks) for (const m of b.text.matchAll(/effect (\w+)\([^)]*\) \{\s*kind "([^"]+)"/g)) nameOf.set(`${b.name}:${m[2]}`, m[1]);
  const effects = [];
  for (const file of filesNamed(a.build, 'effects.manifest.json')) {
    const doc = JSON.parse(readFileSync(file, 'utf8'));
    const machine = dirname(file).split(/[\\/]/).at(-1).split('.').at(-1);
    for (const [kind, e] of Object.entries(doc.effects ?? {})) {
      // A decision is not an effect of the module: it is declared with `decision`, not `effect`, and its provider is
      // bound at load (C4), not named by a target. The build's manifest lists it beside the effects; this one does not.
      if (!nameOf.has(`${machine}:${kind}`)) continue;
      const targets = Object.values(e.targets ?? {}).flat().map((t) => (typeof t === 'string' ? t : t && typeof t.exact === 'string' ? t.exact : JSON.stringify(t)));
      effects.push({ machine, effect: nameOf.get(`${machine}:${kind}`) ?? kind, kind, labels: e.labels ?? [], targets });
    }
  }
  const sends = [];
  for (const b of blocks) for (const m of b.text.matchAll(/send (\w+) <- (\w+)\(/g)) sends.push({ machine: b.name, action: m[2], to: m[1] });
  return { effects, sends };
}

// ── the answer reader (A1) ──────────────────────────────────────────────────────────────────────────────────────

/** C4: text the host cannot read, and a tool answer with no call object, are Unreadable. */
function readAnswer(body) {
  try {
    const a = JSON.parse(body ?? '');
    const kind = a && typeof a === 'object' ? a.kind : undefined;
    if (kind === 'final') return { reading: 'Final', call: null };
    if (kind === 'tool' && a.call && typeof a.call === 'object' && !Array.isArray(a.call)) return { reading: 'Tool', call: a.call };
    return { reading: 'Unreadable', call: null };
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

/** One recorded entry of poly's recorded provider (S356) for a fixture, or nothing left. */
function entryOf(f) {
  if (f === undefined) return { fail: 'no fixture is left for this question (synthetic)' };
  if (f.kind === 'fail') return { fail: 'the provider failed (synthetic)' };
  if (f.kind === 'abstain') return { abstain: 'the model cannot decide (synthetic)' };
  return { answer: answerText(f), usage: usageOf(f) };
}

// ── the harness ─────────────────────────────────────────────────────────────────────────────────────────────────

const PRICES = JSON.parse(readFileSync(join(MODULE_DIR, 'src', 'prices', 'main.json'), 'utf8'));
/** The cost of one answered call, in USD, by the price table the budget reads. */
const costOf = (u) => ((u.input ?? 0) * PRICES.perMillionTokens.input + (u.output ?? 0) * PRICES.perMillionTokens.output) / 1e12;

const ENDED = new Set(['Merged', 'Failed', 'Unfinished']);
const SESSION_END = new Set(['Done', 'Stopped']);
const OUTCOMES = new Set(['allowed', 'denied', 'escalated', 'approved']);
/** C16: the issue #1 of the tests' run. */
const ISSUE = 'Issue #1: build the program the brief describes, and make its checks pass. The work is split into sub-tasks that the workers propose.';

/** Kind to handler, by handler file (C3, C5, C9). */
const HANDLERS = {
  'src/handlers/classify.mjs': { 'tool.classify': 'classify' },
  'src/handlers/tools.mjs': {
    'fs.read': 'read', 'fs.write': 'write', 'fs.search': 'search', 'shell.read': 'shellRead', 'shell.write': 'shellWrite',
    'shell.destroy': 'shellDestroy', 'fs.outside': 'outside', 'tool.unknown': 'unknown',
  },
  'src/handlers/output.mjs': { 'output.scan': 'scan', 'output.keep': 'keep', 'output.redact': 'redact' },
  'src/handlers/shared.mjs': {
    'board.note': 'note', 'board.read': 'boardRead', 'chat.post': 'post', 'chat.direct': 'direct', 'git.push': 'push',
    'git.fetch': 'sync', 'coord.request': 'coord', 'work.verify': 'verify', 'git.merge': 'merge',
  },
};

const refuse = (why) => Object.assign(new Error(why), { permanent: true });
const copy = (o) => ({ ...o });
let teams = 0;

export async function openTeam(options = {}) {
  const {
    workers = 2, answers = {}, files = {}, check = 'pass', secrets = [], deadlineMs = DEADLINE_MS, leaseMs = LEASE_MS,
    teamCapUsd = null, replace = true, sign = true, escalationTimeoutMs = 60_000,
  } = options;
  if (!Number.isInteger(workers) || workers < 1 || workers > 3) throw new Error(`workers must be 1 to 3, not ${workers}`);
  if (!(deadlineMs > 0 && deadlineMs <= DEADLINE_MS)) throw new Error(`deadlineMs must be at most the build's deadline, 6 hours (${DEADLINE_MS}), not ${deadlineMs}`);
  if (leaseMs !== LEASE_MS) throw new Error(`leaseMs is the build's constant, 1 hour (${LEASE_MS}), not ${leaseMs}`);
  const { runtime, core, check: checker } = await polyEngines();
  const a = await admittedFor(sign);
  const tname = `t${++teams}`;

  let t = 1_800_000_000_000;
  const clock = { now: () => t, advance: (ms) => { t += ms; } };
  const runStart = t;
  const runEnd = runStart + deadlineMs;

  // ── the services (C9, C16): Gitea, Mattermost and the board, in memory ──
  const main = { files: copy(files), commit: 1 };
  const branches = new Map();
  const merges = [];
  const checkouts = new Map();
  const verified = new Map();
  const notes = [];
  const posts = [];
  const dms = [];
  const toolRuns = [];
  const asked = {};
  const meter = { usd: 0, stopped: false };

  // ── the slots, their generations, the sub-tasks ──
  const slots = new Map();
  for (let k = 1; k <= workers; k++) {
    slots.set(k, { sessions: [], workers: [], next: 0, gen: 0, ended: new Set(), seen: new Map() });
    asked[k] = [];
  }
  const tasks = [];
  const areas = new Map();
  const numberOf = new Map();
  const taskSlot = new Map();
  const pending = [];
  const seenTask = new Map();
  let deadlineSent = false;

  const db = () => rt.store.db;
  const snapshot = (id) => {
    if (!id) return null;
    const r = db().prepare('SELECT state FROM pr_instance WHERE instance_id = ?').get(id);
    return r ? JSON.parse(r.state) : null;
  };
  const currentSession = (k) => slots.get(k)?.sessions.at(-1) ?? null;
  const currentWorker = (k) => slots.get(k)?.workers.at(-1) ?? null;
  const live = (sid) => { const s = snapshot(sid); return !!s && !SESSION_END.has(s.mode); };
  const liveSessions = () => [...slots.keys()].map(currentSession).filter((sid) => sid && live(sid));

  // The transcript: tool outputs kept or redacted (the output steps write them), then the events, in the order they came.
  const tables = new Map();
  const tableOf = (n) => { if (!tables.has(n)) tables.set(n, new Map()); return tables.get(n); };
  let events = 0;
  const tell = (sid, line) => { tableOf('transcript').set(`${sid}#event${String(++events).padStart(6, '0')}`, { instance: sid, text: line }); };
  const tellAll = (line, except) => { for (const sid of liveSessions()) if (sid !== except) tell(sid, line); };
  const transcriptOf = (sid) => [...tableOf('transcript').values()].filter((r) => r && r.instance === sid).map((r) => String(r.text ?? '')).join('\n\n');

  const checkoutOf = (k) => { if (!checkouts.has(k)) checkouts.set(k, copy(main.files)); return checkouts.get(k); };
  const parse = (text) => { try { const v = JSON.parse(text); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };

  /** C10, part 4: the board's latest 200 notes, then the sub-tasks with their state and holder's slot. */
  function boardText(query = '') {
    const words = String(query).split(/\s*([&|])\s*/).filter((w) => w && w !== '&' && w !== '|');
    const any = /\|/.test(query);
    const match = (n) => (words.length === 0 ? true : any ? words.some((w) => n.text.includes(w) || n.kind === w) : words.every((w) => n.text.includes(w) || n.kind === w));
    const lines = notes.filter(match).slice(-200).map((n) => `[${n.kind}] slot ${n.author}: ${n.text}`);
    return lines.join('\n');
  }
  function snapshotText() {
    const lines = ['Board:', boardText() || '(no notes)', 'Sub-tasks:'];
    if (tasks.length === 0) lines.push('(none)');
    for (const id of tasks) {
      const s = snapshot(id);
      lines.push(`sub-task ${numberOf.get(id)} (${areas.get(id)}): ${s?.st}${s?.who ? `, held by slot ${s.who}` : ''}`);
    }
    return lines.join('\n');
  }

  // ── the coordination requests (A2) ──
  function request(callText, k) {
    const call = parse(callText);
    toolRuns.push({ slot: k, session: currentSession(k), tool: call.tool });
    const w = snapshot(currentWorker(k));
    const mode = w?.mode;
    switch (call.tool) {
      case 'propose': {
        // Proposals not yet created count too: several can arrive in one advance, before protocolSteps() creates them.
        const proposed = tasks.length + pending.filter((p) => p.kind === 'propose').length;
        if (proposed >= MAX_TASKS) throw refuse(`a run has at most ${MAX_TASKS} sub-tasks (AG2)`);
        pending.push({ kind: 'propose', slot: k, area: String(call.area), want: mode === 'Idle' });
        if (mode !== 'Idle') throw refuse(`the worker of slot ${k} is ${mode}: the sub-task is open for anyone to claim`);
        return;
      }
      case 'claim': {
        const id = tasks[call.task - 1];
        if (!id) throw refuse(`no sub-task ${call.task}`);
        if (ENDED.has(snapshot(id)?.st)) throw refuse(`sub-task ${call.task} has ended`);
        if (mode !== 'Idle') throw refuse(`the worker of slot ${k} is ${mode}`);
        pending.push({ kind: 'want', slot: k, task: id });
        return;
      }
      case 'drop':
      case 'submit': {
        if (mode !== 'Holding') throw refuse(`the worker of slot ${k} holds nothing`);
        pending.push({ kind: call.tool === 'drop' ? 'Drop' : 'Submit', slot: k });
        return;
      }
      case 'retire':
        return;
      default:
        throw refuse(`no coordination request ${call.tool}`);
    }
  }

  const store = {
    read(table, key) {
      if (table === 'board') {
        const q = parse(key);
        toolRuns.push({ slot: q.slot, session: currentSession(q.slot), tool: q.tool ?? 'board_read' });
        return { text: boardText(q.query ?? '') };
      }
      const v = tableOf(table).get(key);
      return v === undefined ? undefined : structuredClone(v);
    },
    write(table, key, value) {
      if (table === 'requests') request(value.call, value.slot);
      if (table === 'fetch') {
        toolRuns.push({ slot: value.w, session: currentSession(value.w), tool: 'sync' });
        const co = checkoutOf(value.w);
        Object.assign(co, copy(main.files));
      }
      tableOf(table).set(key, structuredClone(value));
    },
  };

  // A7: the in-memory checkouts stand in for the containers. Each operation is recorded before it is applied.
  const exec = (command, args) => {
    if (command === 'agensh-check') {
      const [w, task] = args;
      const branch = `worker-${w}`;
      toolRuns.push({ slot: null, session: null, tool: 'verify', branch });
      const tree = { ...main.files, ...(branches.get(branch) ?? {}) };
      const passed = typeof check === 'function' ? !!check(copy(tree)) : check === 'pass';
      verified.set(task, { base: main.commit, tree });
      return { passed, base: main.commit };
    }
    const [text, slotText] = args;
    const k = Number(slotText);
    const call = parse(text);
    if (command === 'agensh-shell') {
      toolRuns.push({ slot: k, session: currentSession(k), tool: 'bash', command: call.command });
      const co = checkoutOf(k);
      if (/^git merge main\b/.test(String(call.command))) Object.assign(co, { ...main.files, ...co });
      return { text: '' };
    }
    if (command !== 'agensh-fs') throw refuse(`${command} is not a command of the host`);
    toolRuns.push(call.path === undefined ? { slot: k, session: currentSession(k), tool: call.tool } : { slot: k, session: currentSession(k), tool: call.tool, path: call.path });
    const co = checkoutOf(k);
    switch (call.tool) {
      case 'read':
        if (!Object.hasOwn(co, call.path)) throw refuse(`no file ${call.path}`);
        return { text: co[call.path] };
      case 'write':
        co[call.path] = String(call.text ?? '');
        return { text: '' };
      case 'edit': {
        const now = co[call.path];
        if (typeof now !== 'string' || typeof call.old !== 'string' || call.old === '' || !now.includes(call.old)) throw refuse(`the text to replace is not in ${call.path}`);
        co[call.path] = now.replace(call.old, () => String(call.new));
        return { text: '' };
      }
      case 'glob':
      case 'grep':
        return { text: Object.keys(co).join('\n') };
      default:
        throw refuse(`no checkout operation ${call.tool}`);
    }
  };

  const answer = (status) => ({ status, body: '' });
  const egress = (req) => {
    const body = parse(typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? null));
    switch (req.url) {
      case BOARD: {
        toolRuns.push({ slot: body.author, session: currentSession(body.author), tool: 'board_write' });
        // Agensh's board refuses a PATCH_SUMMARY or SUGGESTION with no real evidence, and adds no note (C9, T18).
        if ((body.kind === 'PATCH_SUMMARY' || body.kind === 'SUGGESTION') && evidenceOf(body.text) === null) return answer(422);
        const n = { kind: body.kind, text: body.text, author: body.author };
        if (typeof body.detail === 'string') n.detail = body.detail;
        notes.push(n);
        tellAll(`note [${n.kind}] by slot ${n.author}: ${n.text}`, currentSession(body.author));
        return answer(201);
      }
      case POSTS: {
        toolRuns.push({ slot: body.author, session: currentSession(body.author), tool: 'post' });
        posts.push({ text: body.text, author: body.author });
        tellAll(`post by slot ${body.author}: ${body.text}`, currentSession(body.author));
        return answer(201);
      }
      case DIRECTS: {
        toolRuns.push({ slot: body.from, session: currentSession(body.from), tool: 'dm' });
        const to = slots.has(body.to) ? snapshot(currentWorker(body.to)) : null;
        const delivered = !!to && to.mode !== 'Gone' && live(currentSession(body.to));
        dms.push({ from: body.from, to: body.to, text: body.text, delivered });
        if (!delivered) return answer(410);
        tell(currentSession(body.to), `direct message from slot ${body.from}: ${body.text}`);
        return answer(201);
      }
      case PUSH: {
        toolRuns.push({ slot: body.w, session: currentSession(body.w), tool: 'push' });
        branches.set(`worker-${body.w}`, copy(checkoutOf(body.w)));
        return answer(200);
      }
      case MERGE: {
        toolRuns.push({ slot: null, session: null, tool: 'merge', branch: body.branch });
        const v = verified.get(body.task);
        if (!v || v.base !== main.commit) return answer(409);
        main.files = copy(v.tree);
        main.commit += 1;
        merges.push({ branch: body.branch, base: v.base, by: `sub-task ${numberOf.get(body.task)}` });
        return answer(200);
      }
      default:
        return answer(404);
    }
  };
  const secretsTransport = (n) => (n === 'known-secrets' ? JSON.stringify(secrets) : undefined);

  const rt = await runtime.load(a.build, { certificate: a.certificate, trust: a.trust, now: clock.now, transports: { exec, store, secrets: secretsTransport, egress }, gate: { escalationTimeoutMs } });
  for (const [file, kinds] of Object.entries(HANDLERS)) {
    const exports = rt.handlerExports(file);
    for (const [kind, fn] of Object.entries(kinds)) rt.handle(kind, exports[fn]);
  }

  const texts = new Map();
  const put = async (text) => {
    const d = await rt.putContent(text);
    texts.set(d, text);
    return d;
  };
  const bodyOf = async (d) => {
    if (d === null || d === undefined) return '';
    if (texts.has(d)) return texts.get(d);
    return (await rt.contentBody(d)) ?? '';
  };

  // The provider: each slot's fixtures in order, across its generations (C16), through poly's recorded provider.
  const slotOfIntent = (intent) => {
    const r = db().prepare('SELECT instance_id FROM pr_outbox WHERE intent_id = ?').get(intent);
    const m = /:s([1-3]):/.exec(r?.instance_id ?? '');
    return m ? Number(m[1]) : 0;
  };
  const agentProvider = async (q) => {
    const k = slotOfIntent(q.intent);
    // R33: once the team cap stopped the run, no question is asked.
    if (meter.stopped || !slots.has(k)) return runtime.recordedProvider([{ fail: 'the run is stopped' }])(q);
    const p = q?.payload ?? {};
    asked[k].push({ task: await bodyOf(p.task), transcript: await bodyOf(p.transcript), turn: p.turn });
    const f = (answers[k] ?? [])[slots.get(k).next++];
    const entry = entryOf(f);
    if (entry.answer !== undefined) {
      meter.usd += costOf(entry.usage);
      if (teamCapUsd !== null && meter.usd > teamCapUsd) meter.stopped = true;
    }
    return runtime.recordedProvider([entry])(q);
  };
  rt.provide('agent', { provider: agentProvider, model: 'main' });

  // ── reading the runtime's records, synchronously ──
  const outbox = (instance) => db().prepare('SELECT intent_id, kind, status, payload FROM pr_outbox WHERE instance_id = ? ORDER BY rowid').all(instance);
  const chain = (instance) => db().prepare('SELECT event FROM poly_ledger WHERE run = ? ORDER BY seq').all(instance).map((r) => JSON.parse(r.event));
  const journal = (instance) => db().prepare('SELECT * FROM pr_journal WHERE instance_id = ? ORDER BY seq').all(instance);

  /**
   * C16: the gate's verdicts on an instance's intents, in order, as native's. An approved re-proposal is reported once,
   * as approved. The reason is given for a denial, and `abstained` for the runtime's escalation of an abstention.
   */
  function verdictsOf(instance) {
    if (!instance || !snapshot(instance)) return [];
    const kinds = new Map(outbox(instance).map((r) => [r.intent_id, r.kind]));
    const out = [];
    const approved = new Set();
    for (const e of chain(instance)) {
      if (e.kind !== 'verdict' || !OUTCOMES.has(e.body?.outcome) || !kinds.has(e.body.intent)) continue;
      const v = e.body;
      if (v.outcome === 'approved') approved.add(v.intent);
      else if (v.outcome === 'allowed' && approved.has(v.intent)) { approved.delete(v.intent); continue; }
      const reason = v.outcome === 'denied' ? v.reason ?? null : v.outcome === 'escalated' && v.reason === 'abstained' ? 'abstained' : null;
      out.push({ kind: kinds.get(v.intent), outcome: v.outcome, reason });
    }
    return out;
  }

  function waitingIntents(instance) {
    if (!instance || !snapshot(instance)) return [];
    const ids = new Set(outbox(instance).map((r) => r.intent_id));
    const open = new Map();
    for (const e of chain(instance)) {
      if (e.kind !== 'verdict' || !OUTCOMES.has(e.body?.outcome) || !ids.has(e.body.intent)) continue;
      if (e.body.outcome === 'escalated') open.set(e.body.intent, true);
      else open.delete(e.body.intent);
    }
    const alive = new Set(outbox(instance).filter((r) => r.status === 'pending' || r.status === 'inflight').map((r) => r.intent_id));
    return [...open.keys()].filter((i) => alive.has(i));
  }

  /** The body of the session's latest answer, from its journal (the machine does not keep it, C4). */
  async function latestAnswer(sid) {
    const rows = (await rt.getJournal(sid)).filter((r) => r.action === 'Answered' && r.step_kind === 'accepted');
    const r = rows.at(-1)?.data?.r;
    return r ? rt.contentBody(r) : null;
  }

  async function readFor(sid) {
    const { reading, call } = readAnswer(await latestAnswer(sid));
    const c = call ? await put(JSON.stringify(call)) : null;
    await rt.dispatch(sid, 'Read', { reading, c });
  }

  // ── the protocol's events (C10, part 5) ──
  const EVENT = {
    Granted: (n) => `Granted: you hold sub-task ${n}`,
    Refused: (n) => `Refused: sub-task ${n} refused your claim`,
    Rejected: (n) => `Rejected: the check of sub-task ${n} failed; you hold it again`,
    Merged: (n) => `Merged: sub-task ${n} was merged into main`,
    Revoked: (n) => `Revoked: your lease of sub-task ${n} expired; it was taken back`,
    Closed: (n) => `Closed: sub-task ${n} was closed`,
    NoAnswer: (n) => `Lapsed: your claim of sub-task ${n} lapsed`,
  };
  function workerEvents() {
    for (const [k, s] of slots) {
      const sid = currentSession(k);
      for (const wid of s.workers) {
        const from = s.seen.get(wid) ?? 0;
        const rows = journal(wid).filter((r) => r.seq > from);
        if (rows.length === 0) continue;
        s.seen.set(wid, rows.at(-1).seq);
        for (const r of rows) {
          if (r.step_kind !== 'accepted' || !Object.hasOwn(EVENT, r.action)) continue;
          const data = typeof r.data === 'string' ? parse(r.data) : r.data ?? {};
          const n = numberOf.get(data.t) ?? numberOf.get(snapshot(wid)?.on) ?? '?';
          if (sid && live(sid) && wid === currentWorker(k)) tell(sid, EVENT[r.action](n));
        }
      }
    }
  }
  function taskEvents() {
    for (const id of tasks) {
      const s = snapshot(id);
      const before = seenTask.get(id) ?? { st: 'New', who: 0 };
      if (!s || (s.st === before.st && s.who === before.who)) continue;
      seenTask.set(id, { st: s.st, who: s.who });
      const n = numberOf.get(id);
      if (s.st === 'Held' && s.who !== before.who) tellAll(`sub-task ${n} is held by slot ${s.who}`);
      else if (s.st === 'Open' && before.st !== 'New') tellAll(`sub-task ${n} was released and is open`);
      else if (s.st === 'Merged') tellAll(`sub-task ${n} was merged`);
      else if (s.st === 'Failed') tellAll(`sub-task ${n} failed`);
      else if (s.st === 'Unfinished') tellAll(`sub-task ${n} is unfinished`);
    }
  }

  /** A message is due to an instance while one is pending or in flight for it. */
  const messagesDue = (instance) => db().prepare("SELECT COUNT(*) AS n FROM pr_outbox WHERE status IN ('pending','inflight') AND kind LIKE 'message%' AND payload LIKE ?").get(`%${instance}%`).n > 0;

  /** The host's own protocol steps: the requests, a lapsed claim on an ended sub-task, the run's end. True when it acted. */
  async function protocolSteps() {
    let acted = false;
    while (pending.length > 0) {
      const p = pending.shift();
      const wid = currentWorker(p.slot);
      // A dispatch the machine refuses comes back as a rejected step, journaled; a throw is a host or runtime fault, and
      // is not hidden.
      acted = true;
      if (p.kind === 'propose') {
        const n = tasks.length + 1;
        const id = `task:${tname}:${n}`;
        await rt.create('agensh.SubTask', { id, creation: { action: 'Number', data: { n } } });
        tasks.push(id);
        numberOf.set(id, n);
        areas.set(id, p.area);
        taskSlot.set(id, p.slot);
        tellAll(`sub-task ${n} (${p.area}) was proposed by slot ${p.slot}`);
        await rt.dispatch(id, 'Open', {});
        seenTask.set(id, { st: 'Open', who: 0 });
        if (p.want) await rt.dispatch(wid, 'Want', { t: id });
      } else if (p.kind === 'want') {
        await rt.dispatch(wid, 'Want', { t: p.task });
      } else {
        await rt.dispatch(wid, p.kind, {});
      }
    }
    // C7, C16: a claim that crossed its sub-task's end is answered by the host.
    for (const k of slots.keys()) {
      const wid = currentWorker(k);
      const w = snapshot(wid);
      if (w?.mode === 'Lapsed' && w.on && ENDED.has(snapshot(w.on)?.st) && !messagesDue(wid)) {
        await rt.dispatch(wid, 'Refused', { t: w.on });
        acted = true;
      }
    }
    // A7: at the run's end the host delivers Deadline() to every sub-task not yet ended.
    if (!deadlineSent && t >= runEnd) {
      deadlineSent = true;
      for (const id of tasks) if (!ENDED.has(snapshot(id)?.st)) { await rt.dispatch(id, 'Deadline', {}); acted = true; }
    }
    workerEvents();
    taskEvents();
    return acted;
  }

  async function settle() {
    for (let i = 0; i < 256; i++) {
      await rt.advance();
      if (!(await protocolSteps())) return;
    }
  }

  // ── the generations (A6) ──
  const roleText = (k) => readFileSync(ROLE_PROMPT, 'utf8').trim().replaceAll('{slot}', String(k));

  async function startGeneration(k) {
    const s = slots.get(k);
    s.gen += 1;
    const wid = `worker:${tname}:s${k}:g${s.gen}`;
    await rt.create('agensh.Worker', { id: wid, creation: { action: 'Begin', data: { w: k } } });
    s.workers.push(wid);
    checkouts.set(k, copy(main.files));
    const sid = `agensh:${tname}:s${k}:g${s.gen}`;
    await rt.create('agensh.Session', { id: sid });
    s.sessions.push(sid);
    const kickoff = [roleText(k), TOOLS_LINE, ISSUE, snapshotText()].join('\n\n');
    await rt.dispatch(sid, 'Start', { t: await put(kickoff), w: k });
  }

  /** One slot's segment: its session runs until it ends, or waits for a person or the clock. True when it acted. */
  async function runSlot(k) {
    let acted = false;
    for (let i = 0; i < 64; i++) {
      await settle();
      const sid = currentSession(k);
      const s = snapshot(sid);
      if (!s) break;
      if (meter.stopped && !SESSION_END.has(s.mode)) {
        await rt.dispatch(sid, 'Halt', {});
        acted = true;
        continue;
      }
      if (s.mode === 'Reading') {
        await readFor(sid);
        acted = true;
        continue;
      }
      if (s.mode === 'Ready') {
        await rt.dispatch(sid, 'Next', { tr: await put(transcriptOf(sid)) });
        acted = true;
        continue;
      }
      if (SESSION_END.has(s.mode) && !slots.get(k).ended.has(sid)) {
        slots.get(k).ended.add(sid);
        acted = true;
        // A6: the worker retires once every message due to it has been delivered (settle runs them all).
        const wid = currentWorker(k);
        if (snapshot(wid)?.mode !== 'Gone') await rt.dispatch(wid, 'Retire', {});
        await settle();
        // R43: a retired slot is replaced, while the run is more than 15 minutes from its end.
        if (replace && s.why === 'Retired' && !meter.stopped && runEnd - t > 15 * MINUTE) await startGeneration(k);
        continue;
      }
      break;
    }
    return acted;
  }

  async function drive() {
    for (let round = 0; round < 64; round++) {
      let any = false;
      for (const k of slots.keys()) any = (await runSlot(k)) || any;
      if (!any) break;
    }
    return report();
  }

  function report() {
    const sessions = {};
    const ws = {};
    for (const [k, s] of slots) {
      sessions[k] = s.sessions.map((sid) => { const x = snapshot(sid); return { mode: x.mode, why: x.why, turns: x.turns }; });
      const w = snapshot(currentWorker(k));
      ws[k] = { mode: w?.mode ?? null, on: w?.on ? numberOf.get(w.on) ?? null : null };
    }
    return {
      sessions,
      workers: ws,
      tasks: tasks.map((id) => { const x = snapshot(id); return { st: x.st, who: x.who, claims: x.claims, fails: x.fails }; }),
    };
  }

  const team = {
    rt,
    sessions: (k) => [...(slots.get(k)?.sessions ?? [])],
    workerId: (k) => currentWorker(k),
    tasks: () => [...tasks],
    async start() {
      for (const k of slots.keys()) await startGeneration(k);
    },
    drive,
    async advance(ms) {
      clock.advance(ms);
      await settle();
      return drive();
    },
    async approve() {
      const ids = [...[...slots.values()].flatMap((s) => s.sessions), ...tasks];
      for (const instance of ids) {
        for (const intent of waitingIntents(instance)) {
          const esc = await rt.escalationOf(intent);
          if (!esc) continue;
          await rt.approve(core.signRecord({ kind: 'approval', subject: esc.hash, by: PERSON.keyId, at: new Date(t).toISOString() }, PERSON.privateKeyPem));
        }
      }
    },
    async expire() { clock.advance(escalationTimeoutMs + 1); },
    async halt(k) {
      const sid = currentSession(k);
      if (sid && live(sid)) await rt.dispatch(sid, 'Halt', {});
      await runSlot(k);
    },
    // C16 says async; the snapshot is read synchronously, so a caller may also use it without await.
    state: (id) => snapshot(id),
    gitea: {
      main: () => copy(main.files),
      branch: (name) => copy(branches.get(name) ?? {}),
      branches: () => [...branches.keys()],
      merges: () => merges.map(copy),
    },
    board: () => notes.map((n) => ({ kind: n.kind, text: n.text, author: n.author })),
    channel: () => posts.map(copy),
    directs: () => dms.map(copy),
    get toolRuns() { return toolRuns; },
    asked: (k) => [...(asked[k] ?? [])],
    // C16 says async; the verdicts are read synchronously, so a caller may also use them without await.
    verdicts: (id) => verdictsOf(id),
    async replay() {
      return (await checker.replayRuntime(rt)).map((r) => ({ run: r.run, machine: r.machine, diagnostics: r.diagnostics ?? [] }));
    },
    meter: () => ({ usd: meter.usd, stopped: meter.stopped }),
    async close() { await rt.close(); },
  };
  return team;
}
