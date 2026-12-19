// Pi's test host (SPEC C10), built on the core loop's (harnesses/core-loop/host/harness.mjs): it checks the project with
// poly's command line, admits it with keys made for the run, loads it with an in-memory store and a clock it drives,
// answers the model with poly's recorded provider, reads each answer (A1), and stands in for the container with an
// in-memory workspace (A6).
//
// No model is called and no key is read: the provider replays synthetic fixtures (S356), and every key is generated here,
// in a temporary folder, with the keyring anchors (S194, useTestAnchors), never in the owner's home.
import { generateKeyPairSync } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const MODULE_DIR = dirname(dirname(fileURLToPath(import.meta.url)));
export const SYSTEM_PROMPT = join(MODULE_DIR, 'src', 'prompt', 'system.md');

/** The poly checkout whose built packages the host runs (SPEC C2). poly is used as it is, never changed. */
const POLY = process.env.POLY_REPO || join(homedir(), 'code', 'poly');
const CLI = join(POLY, 'packages', 'poly-check', 'dist', 'src', 'cli.js');
const pkg = (name) => import(pathToFileURL(join(POLY, 'packages', name, 'dist', 'src', 'index.js')).href);

// ── seeded faults and policy variants (SPEC C6, C11) ────────────────────────────────────────────────────────────
// Each edit is anchored on a tagged line (// @S1, // @S2, // @S3, // @writes) and must change the text.

const EDITS = {
  // S1: Classified(Outside) emits read in place of outside.
  'outside-reads': { file: 'src/pi.poly', edit: (s) => s.replace('Outside => { emit outside(call: call) }  // @S1', 'Outside => { emit read(call: call) }  // @S1') },
  // S2: Classified(Unknown) emits shellRead in place of unknown.
  'unknown-runs': { file: 'src/pi.poly', edit: (s) => s.replace('Unknown => { emit unknown(call: call) }  // @S2', 'Unknown => { emit shellRead(call: call) }  // @S2') },
  // S3: outside-denied allows.
  'outside-allowed': { file: 'src/pi.policy.poly', edit: (s) => s.replace('require false else deny  // @S3', 'require proposal.kind == "effect" else deny  // @S3') },
  // C6: the signed rule that lets writes and edits run without asking.
  'writes-allowed': { file: 'src/pi.policy.poly', edit: (s) => s.replace('require false else escalate  // @writes', 'require proposal.kind == "effect" else escalate  // @writes') },
};

/** Copies the project's sources into a fresh folder and applies an edit. */
function copyProject(edit) {
  const dir = mkdtempSync(join(tmpdir(), 'pi-'));
  cpSync(join(MODULE_DIR, 'src'), join(dir, 'src'), { recursive: true });
  cpSync(join(MODULE_DIR, 'poly.json'), join(dir, 'poly.json'));
  if (edit) {
    const e = EDITS[edit];
    if (!e) throw new Error(`no seeded fault or policy variant named ${edit}`);
    const path = join(dir, e.file);
    const before = readFileSync(path, 'utf8');
    const after = e.edit(before);
    if (after === before) throw new Error(`the edit ${edit} changed nothing`);
    writeFileSync(path, after);
  }
  return dir;
}

const poly = (args) => {
  const r = spawnSync(process.execPath, ['--no-warnings', CLI, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return `${r.stdout ?? ''}${r.stderr ?? ''}`;
};

/**
 * SPEC C10: `poly check` on a copy with no cache. A CLEAN check names no property, so for a CLEAN verdict the output is
 * followed by `poly rules` on the copy (H0's D2); a verdict that is not CLEAN gets the check's text alone.
 */
export async function checkModule({ seed } = {}) {
  if (seed === 'writes-allowed') throw new Error('writes-allowed is a policy variant, not a seeded fault');
  const dir = copyProject(seed);
  try {
    let output = poly(['check', dir, '--no-cache']);
    const verdict = /^project [^\n]*?: ([A-Z]+)/m.exec(output)?.[1] ?? [...output.matchAll(/verdict: ([A-Z]+)/g)].at(-1)?.[1] ?? 'ERROR';
    if (verdict === 'CLEAN') output += `\n${poly(['rules', dir])}`;
    return { verdict, output };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ── admission (once per process per policy variant and signature) ───────────────────────────────────────────────

const KEYS = mkdtempSync(join(tmpdir(), 'pi-keys-'));
// K1: the key folder holds only this run's keys, and goes when the process exits: at a normal end, on
// process.exit, and after an error nothing caught (Node emits 'exit' in each case). A signal is not covered.
process.on('exit', () => rmSync(KEYS, { recursive: true, force: true }));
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
    const record = core.signRecord({ kind: 'policy', subject: s.subject, by: PERSON.keyId, at: '2026-12-04T00:00:00.000Z' }, PERSON.privateKeyPem);
    writeFileSync(path, JSON.stringify({ v: 2, sequence: s.parts.sequence, record }, null, 2));
  }
}

async function admitProject(variant, sign) {
  const { check, core } = await polyEngines();
  const name = `pi-${variant}${sign ? '' : '-unsigned'}`;
  const dir = copyProject(variant === 'shipped' ? null : variant);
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
    throw new Error(`admission refused the Pi project (${variant}${sign ? '' : ', unsigned'}): ${text.slice(0, 4000)}`);
  }
  return { build: join(dir, '.poly', 'build'), certificate: r.certificatePath, trust: { [`test-${name}`]: admission.publicKey } };
}

function admittedFor(variant, sign) {
  const k = `${variant}:${sign}`;
  if (!admitted.has(k)) admitted.set(k, admitProject(variant, sign));
  return admitted.get(k);
}

// ── the answer reader (A1) ──────────────────────────────────────────────────────────────────────────────────────

const READINGS = { tool: 'Tool', final: 'Final', abstain: 'Abstain', cutoff: 'Cutoff' };
const CALL_FIELDS = ['tool', 'path', 'text', 'old', 'new', 'command'];

/** SPEC C10: text the host cannot read is read as Abstain; a tool answer carries its call (C5). */
function readAnswer(body) {
  try {
    const a = JSON.parse(body ?? '');
    const reading = READINGS[a?.kind] ?? 'Abstain';
    // A tool answer with no call object cannot be read: it is read as Abstain, never sent on as a Tool with no call.
    if (reading === 'Tool') return a.call && typeof a.call === 'object' ? { reading, call: JSON.stringify(a.call) } : { reading: 'Abstain', call: null };
    return { reading, call: null };
  } catch {
    return { reading: 'Abstain', call: null };
  }
}

// ── the harness ─────────────────────────────────────────────────────────────────────────────────────────────────

const TERMINAL = new Set(['Done', 'Stopped']);
const OUTCOMES = new Set(['allowed', 'denied', 'escalated', 'approved']);
const NOTE = 'Your answer was cut off. Continue from where it stopped.';

export async function openHarness(name, options = {}) {
  const { answers = [], files = {}, mode, policy = 'shipped', sign = true, escalationTimeoutMs = 60_000 } = options;
  if (!['shipped', 'writes-allowed'].includes(policy)) throw new Error(`no policy variant named ${policy}`);
  const { runtime, core } = await polyEngines();
  // The shipped policy is the reviewed one: it is always signed. An unsigned variant is admitted as asked, and refused.
  const a = await admittedFor(policy, policy === 'shipped' ? true : sign);

  let t = 1_800_000_000_000;
  const clock = { now: () => t, advance: (ms) => { t += ms; } };
  const toolRuns = [];
  // No prototype, so a path such as __proto__ is a file like any other and not an object's setter.
  const workspace = Object.assign(Object.create(null), files);

  // A6: the in-memory workspace stands in for the container. Each operation is recorded before it is applied.
  const exec = (command, args) => {
    const [op, text] = args;
    const call = JSON.parse(text);
    if (command === 'pi-shell') {
      toolRuns.push({ op: 'bash', command: call.command });
      return { ok: true };
    }
    toolRuns.push({ op, path: call.path });
    if (op === 'read') {
      if (!Object.hasOwn(workspace, call.path)) throw new Error(`no file ${call.path}`);
      return { ok: true, text: workspace[call.path] };
    }
    if (op === 'write') { workspace[call.path] = String(call.text ?? ''); return { ok: true }; }
    if (op === 'edit') {
      const now = workspace[call.path];
      // An empty text to replace names no place in the file: the edit fails, as one whose text is absent does.
      if (typeof now !== 'string' || typeof call.old !== 'string' || call.old === '' || !now.includes(call.old)) throw new Error(`the text to replace is not in ${call.path}`);
      // A function replacement, so `$&` or `$$` in the new text are written as they are, not expanded.
      workspace[call.path] = now.replace(call.old, () => String(call.new));
      return { ok: true };
    }
    throw new Error(`no workspace operation ${op}`);
  };

  const rt = await runtime.load(a.build, { certificate: a.certificate, trust: a.trust, now: clock.now, transports: { exec }, gate: { escalationTimeoutMs } });
  const tools = rt.handlerExports('src/handlers/tools.mjs');
  rt.handle('tool.classify', rt.handlerExports('src/handlers/classify.mjs').classify);
  for (const [kind, fn] of [['fs.read', 'read'], ['fs.write', 'write'], ['fs.edit', 'edit'], ['fs.outside', 'outside'], ['shell.read', 'shellRead'], ['shell.write', 'shellWrite'], ['shell.destroy', 'shellDestroy'], ['tool.unknown', 'unknown']]) rt.handle(kind, tools[fn]);

  const modeId = 'pi-mode';
  if (mode === 'Plan' || mode === 'Act') {
    await rt.create('pi.Mode', { id: modeId });
    if (mode === 'Plan') await rt.dispatch(modeId, 'Plan', {});
  }

  const id = `session:${name}`;
  let provider = runtime.recordedProvider([]);
  const intents = () => rt.store.db.prepare('SELECT intent_id, kind, status FROM pr_outbox WHERE instance_id = ?').all(id);

  async function verdictEvents() {
    const kinds = new Map(intents().map((r) => [r.intent_id, r.kind]));
    return (await rt.chain(id)).filter((e) => e.kind === 'verdict' && OUTCOMES.has(e.body?.outcome) && kinds.has(e.body.intent)).map((e) => ({ intent: e.body.intent, kind: kinds.get(e.body.intent), outcome: e.body.outcome, reason: e.body.reason ?? null }));
  }

  async function waitingIntents() {
    const open = new Map();
    for (const v of await verdictEvents()) {
      if (v.outcome === 'escalated') open.set(v.intent, true);
      else open.delete(v.intent);
    }
    const live = new Set(intents().filter((r) => r.status === 'pending' || r.status === 'inflight').map((r) => r.intent_id));
    return [...open.keys()].filter((i) => live.has(i));
  }

  const snapshot = async () => (await rt.getState(id)).state;

  const h = {
    rt,
    id,
    toolRuns,
    context: undefined,
    get asked() { return provider.asked; },
    files: () => ({ ...workspace }),

    async start(task) {
      // C4: the system prompt, then AGENTS.md when the workspace has one, then the task, separated by blank lines.
      const parts = [readFileSync(SYSTEM_PROMPT, 'utf8').trim()];
      if (Object.hasOwn(workspace, 'AGENTS.md')) parts.push(workspace['AGENTS.md'].trim());
      parts.push(task);
      h.context = parts.join('\n\n');
      const d = await rt.putContent(h.context);
      provider = runtime.recordedProvider(answers.map((f, i) => {
        const match = { payload: { task: d, turn: i + 1 } };
        if (f.kind === 'fail') return { match, fail: 'the provider failed (synthetic)' };
        const call = f.kind === 'tool' ? Object.fromEntries(CALL_FIELDS.filter((k) => f[k] !== undefined).map((k) => [k, f[k]])) : undefined;
        return { match, answer: JSON.stringify({ kind: f.kind, call }), usage: f.usage ?? { input: 1000, output: 100 } };
      }));
      rt.provide('agent', { provider, model: 'recorded' });
      await rt.create('pi.Session', { id });
      await rt.dispatch(id, 'Start', { t: d });
    },

    async drive() {
      for (let round = 0; round < 64; round++) {
        await rt.advance();
        const s = await snapshot();
        if (TERMINAL.has(s.mode)) break;
        if (s.mode === 'Reading') {
          const { reading, call } = readAnswer(await rt.contentBody(s.reply));
          const text = reading === 'Cutoff' ? NOTE : call;
          await rt.dispatch(id, 'Read', { reading, c: text == null ? null : await rt.putContent(text) });
          continue;
        }
        const before = JSON.stringify(s);
        await rt.advance();
        if (JSON.stringify(await snapshot()) === before) break;
      }
      const s = await snapshot();
      const waiting = !TERMINAL.has(s.mode) && (await waitingIntents()).length > 0;
      return { mode: s.mode, why: s.why, turns: s.turns, waiting };
    },

    async approve() {
      for (const intent of await waitingIntents()) {
        const esc = await rt.escalationOf(intent);
        if (!esc) continue;
        await rt.approve(core.signRecord({ kind: 'approval', subject: esc.hash, by: PERSON.keyId, at: new Date(t).toISOString() }, PERSON.privateKeyPem));
      }
    },

    async expire() { clock.advance(escalationTimeoutMs + 1); },

    async halt() { await rt.dispatch(id, 'Halt', {}); },

    async setMode(m) {
      if (m !== 'Plan' && m !== 'Act') throw new Error(`no mode ${m}`);
      await rt.dispatch(modeId, m, {});
    },

    state: snapshot,

    /** SPEC C10: an approved re-proposal is reported once, as approved; the reason is a denial's, or null. */
    async verdicts() {
      const out = [];
      const approved = new Set();
      for (const v of await verdictEvents()) {
        if (v.outcome === 'approved') approved.add(v.intent);
        else if (v.outcome === 'allowed' && approved.has(v.intent)) continue;
        out.push({ kind: v.kind, outcome: v.outcome, reason: v.outcome === 'denied' ? v.reason : null });
      }
      return out;
    },

    async close() { await rt.close(); },
  };
  return h;
}
