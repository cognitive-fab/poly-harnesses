// dsh's test host (SPEC C12), built on Pi's and the core loop's: it checks the project with poly's command line, admits
// it with keys made for the run, loads it with an in-memory store and a clock it drives, answers the model with poly's
// recorded provider, reads each answer of the session and of its child (A1), sends a program's sub-calls, and stands in
// for the container with an in-memory workspace (A7).
//
// No model is called and no key is read: the provider replays synthetic fixtures (S356), and every key is generated here,
// in a temporary folder, with the keyring anchors (S194, useTestAnchors), never in the owner's home. The folders are
// removed when the process exits.
import { createHash, generateKeyPairSync } from 'node:crypto';
import { spawn } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { toolNames } from '../src/handlers/table.mjs';

export { classOf, commandClass, words, render } from '../src/handlers/table.mjs';
import { classWith } from '../src/handlers/table.mjs';

export const MODULE_DIR = dirname(dirname(fileURLToPath(import.meta.url)));
export const SYSTEM_PROMPT = join(MODULE_DIR, 'src', 'prompt', 'system.md');

/** The poly checkout whose built packages the host runs (SPEC C2). poly is used as it is, never changed. */
const POLY = process.env.POLY_REPO || join(homedir(), 'code', 'poly');
const CLI = join(POLY, 'packages', 'poly-check', 'dist', 'src', 'cli.js');
const pkg = (name) => import(pathToFileURL(join(POLY, 'packages', name, 'dist', 'src', 'index.js')).href);

// Every temporary folder this process makes, removed at exit.
const TEMP = [];
const tempDir = (prefix) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  TEMP.push(d);
  return d;
};
process.on('exit', () => { for (const d of TEMP) rmSync(d, { recursive: true, force: true }); });

// ── seeded faults and variants (SPEC C7, C9, C12) ──────────────────────────────────────────────────────────────
// Each edit is anchored on a tagged line (// @S1 to // @S7, // @writes) and must change the text.

const replace = (from, to) => (s) => s.replace(from, to);

const EDITS = {
  // S1: in Session, Classified(Outside) emits read in place of outside.
  'outside-reads': [{ file: 'src/dsh.poly', edit: replace('emit outside(call: c)  // @S1', 'emit read(call: c)  // @S1') }],
  // S2: in Session, Classified(Unknown) emits shellRead in place of unknown.
  'unknown-runs': [{ file: 'src/dsh.poly', edit: replace('emit unknown(call: c)  // @S2', 'emit shellRead(call: c)  // @S2') }],
  // S3: outside-denied allows.
  'outside-allowed': [{ file: 'src/dsh.policy.poly', edit: replace('require false else deny  // @S3', 'require proposal.kind == "effect" else deny  // @S3') }],
  // S4: Minimal also offers ReadInside.
  'minimal-reads': [{ file: 'src/dsh.poly', edit: replace('cls in { ImageInside, ShellRead, ShellWrite, ShellDestroy })  // @S4', 'cls in { ImageInside, ReadInside, ShellRead, ShellWrite, ShellDestroy })  // @S4') }],
  // S5: plan-mode-read-only allows.
  'plan-writes': [{ file: 'src/dsh.policy.poly', edit: replace('require false else deny  // @S5', 'require proposal.kind == "effect" else deny  // @S5') }],
  // S6: the spawn also grants a kind Session does not hold.
  'grants-widened': [{ file: 'src/dsh.poly', edit: replace('"decision.agent" } budget session cap usd 0.10  // @S6', '"decision.agent", "net.raw" } budget session cap usd 0.10  // @S6') }],
  // S7: the child's Stop requires a state, so it does not take effect from every state.
  'stop-ignored': [{ file: 'src/dsh.poly', edit: replace('on Stop(reason) {  // @S7', 'on Stop(reason) {  // @S7\n    require mode is Acting else reject "not-acting"') }],
  // C9: both decisions on another provider, with a price table that names it.
  'provider-swap': [
    { file: 'src/dsh.poly', edit: (s) => s.replaceAll('provider "main"', 'provider "other"').replaceAll('prices "prices/main.json"', 'prices "prices/other.json"') },
    { file: 'src/prices/other.json', create: () => JSON.stringify({ ...JSON.parse(readFileSync(join(MODULE_DIR, 'src', 'prices', 'main.json'), 'utf8')), provider: 'other' }, null, 2) },
  ],
  // C7: the signed rule that lets writes run without asking.
  'writes-allowed': [{ file: 'src/dsh.policy.poly', edit: replace('require false else escalate  // @writes', 'require proposal.kind == "effect" else escalate  // @writes') }],
};

const SEED_IDS = { S1: 'outside-reads', S2: 'unknown-runs', S3: 'outside-allowed', S4: 'minimal-reads', S5: 'plan-writes', S6: 'grants-widened', S7: 'stop-ignored' };

/** Copies the project's sources into a fresh folder and applies an edit. */
function copyProject(edit) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-'));
  cpSync(join(MODULE_DIR, 'src'), join(dir, 'src'), { recursive: true });
  cpSync(join(MODULE_DIR, 'poly.json'), join(dir, 'poly.json'));
  if (edit) {
    const steps = EDITS[edit];
    if (!steps) throw new Error(`no seeded fault or variant named ${edit}`);
    for (const e of steps) {
      const path = join(dir, e.file);
      if (e.create) { writeFileSync(path, e.create()); continue; }
      const before = readFileSync(path, 'utf8');
      const after = e.edit(before);
      if (after === before) throw new Error(`the edit ${edit} changed nothing in ${e.file}`);
      writeFileSync(path, after);
    }
  }
  return dir;
}

/** Runs poly's command line in a child process, so several checks may run at once (C12). */
function poly(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--no-warnings', CLI, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    const out = [];
    child.stdout.on('data', (b) => out.push(b));
    child.stderr.on('data', (b) => out.push(b));
    child.on('error', (e) => resolve(`ERROR: ${e.message}`));
    child.on('close', () => resolve(Buffer.concat(out).toString('utf8')));
  });
}

/**
 * SPEC C12: `poly check` on a copy with no cache. Under v1.8 the output lists every property by name and outcome (S591).
 * `seed` is a seed's id (S1 to S7) or its name; `variant` is `provider-swap`.
 */
export async function checkModule({ seed, variant } = {}) {
  const edit = seed ? (SEED_IDS[seed] ?? seed) : variant;
  if (edit === 'writes-allowed') throw new Error('writes-allowed is a policy variant for openHarness, not a check');
  if (seed && !Object.values(SEED_IDS).includes(edit)) throw new Error(`no seeded fault ${seed}`);
  if (variant && variant !== 'provider-swap') throw new Error(`no variant ${variant}`);
  const dir = copyProject(edit);
  try {
    const output = await poly(['check', dir, '--no-cache']);
    const verdict = /^project [^\n]*?: ([A-Z]+)/m.exec(output)?.[1] ?? [...output.matchAll(/verdict: ([A-Z]+)/g)].at(-1)?.[1] ?? 'ERROR';
    return { verdict, output };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ── admission (once per process per policy variant and signature) ───────────────────────────────────────────────

const KEYS = tempDir('dsh-keys-');
const ANCHORS = join(KEYS, 'anchors');
mkdirSync(ANCHORS, { recursive: true });

function keyPair() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return { privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), publicKey: publicKey.export({ type: 'spki', format: 'pem' }).toString() };
}

/** The person who signs the policy and the approvals (PT12.5): made for this run only. */
const PERSON = { name: 'reviewer', keyId: 'key-reviewer', ...keyPair() };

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

const admitted = new Map();

/** S194: a person signs each policy scope over its lowered document, its sources and the engine. */
async function signPolicies(check, core, dir) {
  for (const s of await check.policySubjects(dir)) {
    const path = check.policySignaturePath(dir, s.scope);
    mkdirSync(dirname(path), { recursive: true });
    const record = core.signRecord({ kind: 'policy', subject: s.subject, by: PERSON.keyId, at: '2026-12-17T00:00:00.000Z' }, PERSON.privateKeyPem);
    writeFileSync(path, JSON.stringify({ v: 2, sequence: s.parts.sequence, record }, null, 2));
  }
}

async function admitProject(variant, sign) {
  const { check, core } = await polyEngines();
  const name = `dsh-${variant}${sign ? '' : '-unsigned'}`;
  const dir = copyProject(variant === 'shipped' ? null : variant);
  TEMP.push(dir);
  const admission = keyPair();
  const keyFile = join(KEYS, `${name}.pem`);
  writeFileSync(keyFile, admission.privateKeyPem);
  const rings = { people: [{ name: PERSON.name, keyId: PERSON.keyId, publicKey: PERSON.publicKey }], agents: [] };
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
    const text = JSON.stringify(r, (_, v) => (typeof v === 'string' && v.length > 400 ? `${v.slice(0, 400)}…` : v));
    throw new Error(`admission refused the dsh project (${variant}${sign ? '' : ', unsigned'}): ${text.slice(0, 4000)}`);
  }
  return { build: join(dir, '.poly', 'build'), certificate: r.certificatePath, trust: { [`test-${name}`]: admission.publicKey } };
}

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

// ── the answer reader (A1) ──────────────────────────────────────────────────────────────────────────────────────

const READINGS = { tool: 'Tool', final: 'Final', abstain: 'Abstain', cutoff: 'Cutoff' };

/** C12: text the host cannot read is read as Abstain; a tool answer carries its call object. */
function readAnswer(body) {
  try {
    const a = JSON.parse(body ?? '');
    const kind = a && typeof a === 'object' ? a.kind : undefined;
    // Own keys only, so a kind such as `constructor` is not read from the object's prototype.
    const reading = typeof kind === 'string' && Object.hasOwn(READINGS, kind) ? READINGS[kind] : 'Abstain';
    if (reading === 'Tool') return a.call && typeof a.call === 'object' && !Array.isArray(a.call) ? { reading, call: a.call } : { reading: 'Abstain', call: null };
    return { reading, call: null };
  } catch {
    return { reading: 'Abstain', call: null };
  }
}

// ── the proved classifier (R1.3, R1.6) ─────────────────────────────────────────────────────────────────────────

/** R1.3: the SHA-256 of the binary of the Rattle spike's final proved build; the transport runs no other. */
export const CLASSIFIER_SHA256 = '5ea7f0ca4745b1e00b6a64071aa2605fdb5a016eac82daaa4815858d0739d565';

/** R1.3: where the spike's build instructions put the binary, two folders above this harness. */
const DEFAULT_CLASSIFIER = join(MODULE_DIR, '..', '..', 'spikes', 'rattle-classifier', 'bin', 'dsh_classify');

/** R1.3: a Windows path's place in WSL's default mounts, `X:\a\b` being `/mnt/x/a/b`. */
function inDistro(file) {
  const m = /^([A-Za-z]):[\\/](.*)$/.exec(resolve(file));
  if (!m) throw new Error(`R1.3: ${file} is not on a drive WSL mounts`);
  return `/mnt/${m[1].toLowerCase()}/${m[2].replace(/\\/g, '/')}`;
}

/**
 * R1.3: one run of the binary at `file` (default: DSH_CLASSIFIER, then the spike's bin folder). Its digest is checked
 * first, on every run. The mode byte and the text, in UTF-8, go to its standard input; its standard output comes back
 * when it exits 0. Anything else rejects, and runs nothing when the file is missing or not the pinned one.
 */
export async function runClassifier(mode, text, file) {
  const path = file ?? (process.env.DSH_CLASSIFIER || DEFAULT_CLASSIFIER);
  let bytes;
  try {
    bytes = readFileSync(path);
  } catch (err) {
    throw new Error(`R1.3: no classifier binary at ${path} (${err.code ?? err.message}); set DSH_CLASSIFIER or build it into the spike's bin folder`);
  }
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (digest !== CLASSIFIER_SHA256) throw new Error(`R1.3: the classifier binary at ${path} has the SHA-256 ${digest}, not the pinned ${CLASSIFIER_SHA256}; it is not run`);
  let command;
  let args;
  if (process.platform === 'linux') {
    command = resolve(path);
    args = [];
  } else if (process.platform === 'win32') {
    const distro = process.env.DSH_CLASSIFIER_DISTRO;
    command = 'wsl.exe';
    args = [...(distro ? ['-d', distro] : []), '--exec', inDistro(path)];
  } else {
    throw new Error(`R1.3: no transport runs the classifier binary on ${process.platform}`);
  }
  return new Promise((done, fail) => {
    const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    const out = [];
    const timer = setTimeout(() => {
      child.kill();
      fail(new Error('R1.3: the classifier binary did not end within 60 seconds'));
    }, 60_000);
    child.stdout.on('data', (b) => out.push(b));
    child.on('error', (err) => {
      clearTimeout(timer);
      fail(new Error(`R1.3: the classifier binary did not start: ${err.message}`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) done(Buffer.concat(out).toString('latin1'));
      else fail(new Error(`R1.3: the classifier binary exited with ${code}`));
    });
    // A binary that ends before it has read all of its input closes the pipe; its exit code says what happened.
    child.stdin.on('error', () => {});
    child.stdin.end(Buffer.concat([Buffer.from(String(mode), 'utf8'), Buffer.from(String(text), 'utf8')]));
  });
}

/** R1.6: the class the certified handler gives a call text, with the binary run by the host's transport. */
export function classifyCall(text, { classifier } = {}) {
  return classWith(text, (mode, t) => runClassifier(mode, t, classifier));
}

// ── the harness ─────────────────────────────────────────────────────────────────────────────────────────────────

const TERMINAL = new Set(['Done', 'Stopped']);
const OUTCOMES = new Set(['allowed', 'denied', 'escalated', 'approved']);
const PRESETS = { standard: 'Standard', ptc: 'Ptc', minimal: 'Minimal', creator: 'Creator' };
const PERSONA = 'You help the user customize DeepSeek Harness itself.';

/** Kind to handler export (C4). Session and Child share the kinds, and so the handlers. */
const HANDLERS = {
  'fs.read': 'read', 'fs.image': 'image', 'fs.write': 'write', 'fs.search': 'search',
  'shell.read': 'shellRead', 'shell.write': 'shellWrite', 'shell.destroy': 'shellDestroy',
  'todo.write': 'todo', 'web.access': 'web', 'skill.load': 'skill', 'cordis.inspect': 'inspect',
  'plugin.manage': 'pluginManage', 'plugin.market': 'pluginMarket', 'plan.exit': 'planExit', 'agent.control': 'control',
  'agent.spawn': 'spawnAgent', 'ptc.run': 'program', 'fs.outside': 'outside', 'tool.unknown': 'unknown', 'tool.unlisted': 'unlisted',
};

const usageOf = (f) => f.usage ?? { input: 1000, output: 100 };

/** poly's recorded provider entries for one instance's fixtures, matched on its task's digest and the turn (S356). */
function recordedEntries(fixtures, taskDigest) {
  return fixtures.map((f, i) => {
    const match = { payload: { task: taskDigest, turn: i + 1 } };
    if (f.kind === 'fail') return { match, fail: 'the provider failed (synthetic)' };
    return { match, answer: JSON.stringify({ kind: f.kind, ...(f.kind === 'tool' ? { call: f.call } : {}) }), usage: usageOf(f) };
  });
}

export async function openHarness(name, options = {}) {
  const {
    answers = [], childAnswers = [], files = {}, preset = 'standard', plan = false, provider: model = 'main',
    policy = 'shipped', sign = true, escalationTimeoutMs = 60_000, classifier,
  } = options;
  if (!['shipped', 'writes-allowed'].includes(policy)) throw new Error(`no policy variant named ${policy}`);
  if (!Object.hasOwn(PRESETS, preset)) throw new Error(`no preset named ${preset}`);
  const { runtime, core } = await polyEngines();
  // The shipped policy is the reviewed one: it is always signed. An unsigned variant is admitted as asked, and refused.
  const a = await admittedFor(policy, policy === 'shipped' ? true : sign);

  let t = 1_800_000_000_000;
  const clock = { now: () => t, advance: (ms) => { t += ms; } };
  const toolRuns = [];
  // No prototype, so a path such as __proto__ is a file like any other and not an object's setter.
  const workspace = Object.assign(Object.create(null), files);
  // The texts the host stored, by digest, and the call texts it stored for the child. A child's call text ends with a
  // line break, so the transport can tell whose call it runs: the runtime gives a transport no instance (A7).
  const texts = new Map();
  const childTexts = new Set();
  let leavePlan = false;
  let rt;

  // A7: the in-memory workspace stands in for the container. Each operation is recorded before it is applied.
  const exec = (command, args) => {
    // R1.3: the proved classifier, checked by digest before every run. It is not a tool, so not in toolRuns.
    if (command === 'dsh-classify') return runClassifier(args[0], args[1], classifier);
    const text = args[0];
    const call = JSON.parse(text);
    const who = childTexts.has(text) ? 'child' : 'session';
    if (command === 'dsh-shell') {
      toolRuns.push({ who, tool: 'bash', command: call.command });
      return { ok: true };
    }
    if (command === 'dsh-tool') {
      toolRuns.push({ who, tool: call.tool });
      if (call.tool === 'exit_plan_mode' && who === 'session') leavePlan = true;
      return { ok: true };
    }
    toolRuns.push(call.path === undefined ? { who, tool: call.tool } : { who, tool: call.tool, path: call.path });
    switch (call.tool) {
      case 'read':
      case 'read_image':
        if (!Object.hasOwn(workspace, call.path)) throw new Error(`no file ${call.path}`);
        return { ok: true, text: workspace[call.path] };
      case 'write':
      case 'apply_patch':
        workspace[call.path] = String(call.text ?? '');
        return { ok: true };
      case 'edit': {
        const now = workspace[call.path];
        if (typeof now !== 'string' || typeof call.old !== 'string' || call.old === '' || !now.includes(call.old)) throw new Error(`the text to replace is not in ${call.path}`);
        // A function replacement, so `$&` or `$$` in the new text are written as they are, not expanded.
        workspace[call.path] = now.replace(call.old, () => String(call.new));
        return { ok: true };
      }
      case 'glob':
      case 'grep':
        return { ok: true, matches: [] };
      default:
        throw new Error(`no workspace operation ${call.tool}`);
    }
  };

  rt = await runtime.load(a.build, { certificate: a.certificate, trust: a.trust, now: clock.now, transports: { exec }, gate: { escalationTimeoutMs } });
  rt.handle('tool.classify', rt.handlerExports('src/handlers/classify.mjs').classify);
  const tools = rt.handlerExports('src/handlers/tools.mjs');
  for (const [kind, fn] of Object.entries(HANDLERS)) rt.handle(kind, tools[fn]);

  const put = async (text) => {
    const d = await rt.putContent(text);
    texts.set(d, text);
    return d;
  };
  // The Rattle spike's E1: with DSH_CLASSIFIER_LOG set to a file, each call text the host hands the session or the
  // child, which is what the classifier reads, is appended to it as one JSON string a line. Off by default.
  const CLASSIFIER_LOG = process.env.DSH_CLASSIFIER_LOG;
  const putCall = async (text) => {
    if (CLASSIFIER_LOG) appendFileSync(CLASSIFIER_LOG, `${JSON.stringify(text)}
`);
    return put(text);
  };

  const id = `session:${name}`;
  const modeId = `${id}:mode`;
  let modeCreated = false;
  const ensureMode = async () => {
    if (!modeCreated) { await rt.create('dsh.Mode', { id: modeId }); modeCreated = true; }
  };

  // C9: one provider for both decisions, bound under the model name. It routes each question to poly's recorded
  // provider of the session or of the child, by the task's digest, and keeps what was asked.
  let contextDigest = null;
  let sessionProvider = runtime.recordedProvider([]);
  const childProviders = new Map();
  const asked = [];
  const provider = (q) => {
    const task = q?.payload?.task;
    asked.push({ task: texts.get(task) ?? task, turn: q?.payload?.turn });
    if (task === contextDigest) return sessionProvider(q);
    if (!childProviders.has(task)) childProviders.set(task, runtime.recordedProvider(recordedEntries(childAnswers, task)));
    return childProviders.get(task)(q);
  };

  const outbox = (instance) => rt.store.db.prepare('SELECT intent_id, kind, status, payload FROM pr_outbox WHERE instance_id = ? ORDER BY rowid').all(instance);
  const childIdNow = () => rt.store.db.prepare('SELECT instance_id FROM pr_instance WHERE instance_id LIKE ? ORDER BY instance_id').all(`${id}/%`).map((r) => r.instance_id)[0] ?? null;
  const stateOf = async (instance) => (await rt.getState(instance))?.state ?? null;

  /** The gate's verdicts on an instance's intents, one per intent, in the order of its first verdict (C12). */
  async function verdictsOf(instance) {
    if (!instance) return [];
    const kinds = new Map(outbox(instance).map((r) => [r.intent_id, r.kind]));
    const byIntent = new Map();
    for (const e of await rt.chain(instance)) {
      if (e.kind !== 'verdict' || !OUTCOMES.has(e.body?.outcome) || !kinds.has(e.body.intent)) continue;
      const cur = byIntent.get(e.body.intent);
      const next = { kind: kinds.get(e.body.intent), outcome: e.body.outcome, reason: e.body.reason ?? null };
      // An approved re-proposal is reported once, as approved: the allow that follows the approval is not reported.
      if (cur && cur.outcome === 'approved' && next.outcome === 'allowed') continue;
      if (cur) Object.assign(cur, next); else byIntent.set(e.body.intent, next);
    }
    return [...byIntent.values()].map((v) => ({ kind: v.kind, outcome: v.outcome, reason: v.outcome === 'denied' ? v.reason : null }));
  }

  async function waitingIntents(instance) {
    if (!instance) return [];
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

  // A program's sub-calls (A1): the last direct call the session read, and how many of its sub-calls were sent.
  let lastCall = null;
  let program = null;

  /** One pass of the host's own steps. Returns true when it dispatched something. */
  async function hostSteps() {
    let acted = false;
    if (leavePlan) {
      leavePlan = false;
      await ensureMode();
      await rt.dispatch(modeId, 'Act', {});
      acted = true;
    }
    const s = await stateOf(id);
    if (s?.mode === 'Reading') {
      const { reading, call } = readAnswer(await latestAnswer(id));
      lastCall = call;
      await rt.dispatch(id, 'Read', { reading, c: call ? await putCall(JSON.stringify(call)) : null });
      acted = true;
    } else if (s?.mode === 'Program') {
      if (!program) program = { calls: Array.isArray(lastCall?.calls) ? lastCall.calls : [], next: 0 };
      if (program.next < program.calls.length) {
        const sub = program.calls[program.next++];
        await rt.dispatch(id, 'SubCall', { c: await putCall(JSON.stringify(sub)) });
      } else {
        program = null;
        await rt.dispatch(id, 'ProgramEnd', {});
      }
      acted = true;
    }
    const cid = childIdNow();
    const c = cid ? await stateOf(cid) : null;
    if (c?.mode === 'Reading') {
      const { reading, call } = readAnswer(await latestAnswer(cid));
      let d = null;
      if (call) {
        const text = `${JSON.stringify(call)}\n`;
        childTexts.add(text);
        d = await putCall(text);
      }
      await rt.dispatch(cid, 'Read', { reading, c: d });
      acted = true;
    }
    return acted;
  }

  const fingerprint = async () => JSON.stringify([await stateOf(id), childIdNow() && (await stateOf(childIdNow())), outbox(id).map((r) => r.status), toolRuns.length]);

  async function report() {
    const s = await stateOf(id);
    const cid = childIdNow();
    const c = cid ? await stateOf(cid) : null;
    const waiting = (await waitingIntents(id)).length + (await waitingIntents(cid)).length > 0;
    return { mode: s.mode, why: s.why, turns: s.turns, waiting, child: c ? { mode: c.mode, why: c.why, turns: c.turns } : null };
  }

  const h = {
    rt,
    id,
    toolRuns,
    context: undefined,
    get childId() { return childIdNow(); },
    get asked() { return asked; },
    files: () => ({ ...workspace }),

    async start(task) {
      // C10: the system prompt; the persona line for Creator; the Tools line; AGENTS.md when the workspace has one; the
      // task. The parts are separated by blank lines.
      const parts = [readFileSync(SYSTEM_PROMPT, 'utf8').trim()];
      if (preset === 'creator') parts.push(PERSONA);
      parts.push(`Tools: ${toolNames(preset).join(', ')}`);
      if (Object.hasOwn(workspace, 'AGENTS.md')) parts.push(workspace['AGENTS.md'].trim());
      parts.push(task);
      h.context = parts.join('\n\n');
      contextDigest = await put(h.context);
      sessionProvider = runtime.recordedProvider(recordedEntries(answers, contextDigest));
      rt.provide('agent', { provider, model });
      if (plan) {
        await ensureMode();
        await rt.dispatch(modeId, 'Plan', {});
      }
      await rt.create('dsh.Session', { id });
      await rt.dispatch(id, 'Start', { t: contextDigest, p: PRESETS[preset] });
    },

    async drive({ untilSpawn = false } = {}) {
      for (let round = 0; round < 256; round++) {
        if (untilSpawn) {
          // One worker pass at a time, so the host returns as soon as the child exists, before its first answer.
          await rt.tick();
          if (childIdNow()) break;
          await hostSteps();
          continue;
        }
        await rt.advance();
        if (await hostSteps()) continue;
        const s = await stateOf(id);
        const cid = childIdNow();
        const c = cid ? await stateOf(cid) : null;
        if (TERMINAL.has(s.mode) && (!c || TERMINAL.has(c.mode))) {
          // The worker passes that send a stop to a child and record it (S594).
          for (let k = 0; k < 3; k++) { clock.advance(1_000); await rt.advance(); }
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
      for (const instance of [id, childIdNow()]) {
        for (const intent of await waitingIntents(instance)) {
          const esc = await rt.escalationOf(intent);
          if (!esc) continue;
          await rt.approve(core.signRecord({ kind: 'approval', subject: esc.hash, by: PERSON.keyId, at: new Date(t).toISOString() }, PERSON.privateKeyPem));
        }
      }
    },

    async expire() { clock.advance(escalationTimeoutMs + 1); },

    async halt() {
      await rt.dispatch(id, 'Halt', {});
      // The worker passes that send the stop to the child (S594).
      for (let k = 0; k < 3; k++) { clock.advance(1_000); await rt.advance(); }
    },

    async plan() { await ensureMode(); await rt.dispatch(modeId, 'Plan', {}); },
    async act() { await ensureMode(); await rt.dispatch(modeId, 'Act', {}); },

    state: () => stateOf(id),
    async childState() { const cid = childIdNow(); return cid ? stateOf(cid) : null; },

    verdicts: () => verdictsOf(id),
    childVerdicts: () => verdictsOf(childIdNow()),

    async stops() {
      return (await rt.chain(id)).filter((e) => e.kind === 'verdict' && e.body?.stage === 'stop').map((e) => ({ child: e.body.child, action: e.body.action, outcome: e.body.outcome }));
    },

    /** C10: the n-th model request of the session, rebuilt from the runtime's records alone. */
    async requestFromJournal(n) {
      const row = outbox(id).filter((r) => r.kind === 'decision.agent')[n - 1];
      if (!row) return null;
      const payload = JSON.parse(row.payload);
      return { task: await rt.contentBody(payload.task), turn: payload.turn };
    },

    async close() { await rt.close(); },
  };
  return h;
}
