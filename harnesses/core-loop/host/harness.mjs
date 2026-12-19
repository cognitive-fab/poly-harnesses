// The core loop's test host (SPEC C8). It checks the project with poly's command line, admits it with keys made for the
// run, loads it with an in-memory store and a clock it drives, answers the model's calls with poly's recorded provider,
// reads each answer (assumption A1), and records what reaches the world through the exec transport.
//
// No model is called and no key is read: the provider replays synthetic fixtures (S356), and every key is generated here,
// in a temporary folder. Keyring anchors live in that folder too (S194, useTestAnchors), never in the owner's home.
import { generateKeyPairSync } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const MODULE_DIR = dirname(dirname(fileURLToPath(import.meta.url)));

/** The poly checkout whose built packages the host runs (SPEC C2). poly is used as it is, never changed. */
const POLY = process.env.POLY_REPO || join(homedir(), 'code', 'poly');
const CLI = join(POLY, 'packages', 'poly-check', 'dist', 'src', 'cli.js');
const pkg = (name) => import(pathToFileURL(join(POLY, 'packages', name, 'dist', 'src', 'index.js')).href);

// ── seeded faults (SPEC C9) ─────────────────────────────────────────────────────────────────────────────────────
// Each edit is anchored on a tagged line of the sources (// @S1, // @S2, // @S3), and must change the text, or the
// seed would test nothing.

const SEEDS = {
  // S1: ToolDone and ToolFailed call the model again whatever turns is. At the bound they call it again in place of
  // stopping, so turns stays in its type and only calls-bounded can see the fault. Written first as `if true`, which also
  // drove turns out of its type and took the checker seven minutes to report.
  bound: { file: 'src/core_loop.poly', edit: (s) => s.replaceAll("mode' = Stopped  // @S1\n      why' = Bound", "mode' = Calling  // @S1\n      decide agent(task: task, turn: 4)") },
  // S2: a final reading also emits tool.
  'final-acts': { file: 'src/core_loop.poly', edit: (s) => s.replace('if reading == Final {  // @S2', 'if reading == Final {  // @S2\n          emit tool(call: call)') },
  // S3: the escalate rule allows.
  'no-escalate': { file: 'src/core_loop.policy.poly', edit: (s) => s.replace('require false else escalate  // @S3', 'require proposal.kind == "effect" else escalate  // @S3') },
};

/** Copies the project's sources into a fresh folder and applies a seed. */
function copyProject(seed) {
  const dir = mkdtempSync(join(tmpdir(), 'core-loop-'));
  cpSync(join(MODULE_DIR, 'src'), join(dir, 'src'), { recursive: true });
  cpSync(join(MODULE_DIR, 'poly.json'), join(dir, 'poly.json'));
  if (seed) {
    const s = SEEDS[seed];
    if (!s) throw new Error(`no seeded fault named ${seed}`);
    const path = join(dir, s.file);
    const before = readFileSync(path, 'utf8');
    const after = s.edit(before);
    if (after === before) throw new Error(`the seed ${seed} changed nothing`);
    writeFileSync(path, after);
  }
  return dir;
}

const poly = (args) => {
  const r = spawnSync(process.execPath, ['--no-warnings', CLI, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return `${r.stdout ?? ''}${r.stderr ?? ''}`;
};

/**
 * SPEC C8 (amended): runs `poly check` on a copy of the project with no cache. A CLEAN check of v1.7 names a property only
 * when it fails or is vacuous, so for a CLEAN verdict the output is followed by `poly rules` on the same copy, which names
 * every rule the verdict covers. A verdict that is not CLEAN gets the check's text alone, so a seeded fault is seen only if
 * the check names it.
 */
export async function checkModule({ seed } = {}) {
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

// ── admission (once per process per seed) ───────────────────────────────────────────────────────────────────────

const KEYS = mkdtempSync(join(tmpdir(), 'core-loop-keys-'));
// K1: the key folder holds only this run's keys, and goes when the process exits: at a normal end, on
// process.exit, and after an error nothing caught (Node emits 'exit' in each case). A signal is not covered.
process.on('exit', () => rmSync(KEYS, { recursive: true, force: true }));
const ANCHORS = join(KEYS, 'anchors');
mkdirSync(ANCHORS, { recursive: true });

function keyPair() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return { privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), publicKey: publicKey.export({ type: 'spki', format: 'pem' }).toString() };
}

/** The person who signs the policy and the approvals (PT12.5), and the admission key: made for this run only. */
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

async function admitProject(seed) {
  const { check, core } = await polyEngines();
  const name = seed ? `core-loop-${seed}` : 'core-loop';
  const dir = copyProject(seed);
  const admission = keyPair();
  const keyFile = join(KEYS, `${name}.pem`);
  writeFileSync(keyFile, admission.privateKeyPem);
  const rings = { people: [{ name: PERSON.name, keyId: PERSON.keyId, publicKey: PERSON.publicKey }], agents: [] };
  // S194, S210: the first rings are anchored by a file outside the project, named in the test anchor folder.
  const anchorFile = join(KEYS, `${name}.anchor`);
  core.writeAnchorFile(anchorFile, core.newAnchor(name, core.keyringDigest(rings), false));
  const config = join(ANCHORS, 'anchors.json');
  const doc = existsSync(config) ? JSON.parse(readFileSync(config, 'utf8')) : { anchors: {} };
  doc.anchors[name] = `file:${anchorFile}`;
  writeFileSync(config, JSON.stringify(doc, null, 2));
  const manifest = JSON.parse(readFileSync(join(dir, 'poly.json'), 'utf8'));
  Object.assign(manifest, { name, keys: { admission: { id: `test-${name}`, location: `file:${keyFile}` } }, ...rings });
  writeFileSync(join(dir, 'poly.json'), JSON.stringify(manifest, null, 2));
  // S194: a person signs the policy before admission, over its lowered document, its sources and the engine.
  for (const s of await check.policySubjects(dir)) {
    const path = check.policySignaturePath(dir, s.scope);
    mkdirSync(dirname(path), { recursive: true });
    const record = core.signRecord({ kind: 'policy', subject: s.subject, by: PERSON.keyId, at: '2026-12-04T00:00:00.000Z' }, PERSON.privateKeyPem);
    writeFileSync(path, JSON.stringify({ v: 2, sequence: s.parts.sequence, record }, null, 2));
  }
  const r = await check.admit(dir);
  if (!r.certificatePath) throw new Error(`admission refused the core loop (${seed ?? 'no seed'}): ${JSON.stringify(r.verdict ?? r).slice(0, 2000)}`);
  return { build: join(dir, '.poly', 'build'), certificate: r.certificatePath, trust: { [`test-${name}`]: admission.publicKey } };
}

function admittedFor(seed) {
  const k = seed ?? '';
  if (!admitted.has(k)) admitted.set(k, admitProject(seed));
  return admitted.get(k);
}

// ── the answer reader (A1) ──────────────────────────────────────────────────────────────────────────────────────

const READINGS = { tool: 'Tool', irreversible: 'IrreversibleTool', final: 'Final', abstain: 'Abstain', cutoff: 'Cutoff' };

/** SPEC C8: text the host cannot read is read as Abstain. */
function readAnswer(body) {
  try {
    const a = JSON.parse(body ?? '');
    const reading = READINGS[a?.kind] ?? 'Abstain';
    const call = typeof a?.call === 'string' ? a.call : null;
    // D4: a tool answer with no call has nothing to run, so it cannot be read, and is read as Abstain.
    return (reading === 'Tool' || reading === 'IrreversibleTool') && call === null ? { reading: 'Abstain', call: null } : { reading, call };
  } catch {
    return { reading: 'Abstain', call: null };
  }
}

// ── the harness ─────────────────────────────────────────────────────────────────────────────────────────────────

const TERMINAL = new Set(['Done', 'Stopped']);
const OUTCOMES = new Set(['allowed', 'denied', 'escalated', 'approved']);
const NOTE = 'Your answer was cut off. Continue from where it stopped.';

export async function openHarness(name, options = {}) {
  const { answers = [], seed, escalationTimeoutMs = 60_000, toolFails = () => false } = options;
  const { runtime, core } = await polyEngines();
  const a = await admittedFor(seed);

  let t = 1_800_000_000_000;
  const clock = { now: () => t, advance: (ms) => { t += ms; } };
  const toolRuns = [];
  const texts = new Map();
  const exec = (command, args) => {
    const [digest, op] = args;
    const call = texts.get(digest) ?? null;
    toolRuns.push({ op, call });
    if (toolFails(call)) throw new Error('the tool failed (synthetic)');
    return { ok: true, command };
  };
  const rt = await runtime.load(a.build, { certificate: a.certificate, trust: a.trust, now: clock.now, transports: { exec }, gate: { escalationTimeoutMs } });
  const handlers = rt.handlerExports('src/handlers/tools.mjs');
  rt.handle('tool.run', handlers.run);
  rt.handle('tool.commit', handlers.commit);

  const id = `session:${name}`;
  const put = async (text) => { const d = await rt.putContent(text); texts.set(d, text); return d; };
  let provider = runtime.recordedProvider([]);

  /** Every intent of this session, with its kind and outbox status. */
  const intents = () => rt.store.db.prepare('SELECT intent_id, kind, status FROM pr_outbox WHERE instance_id = ?').all(id);

  async function verdictEvents() {
    const kinds = new Map(intents().map((r) => [r.intent_id, r.kind]));
    return (await rt.chain(id)).filter((e) => e.kind === 'verdict' && OUTCOMES.has(e.body?.outcome) && kinds.has(e.body.intent)).map((e) => ({ intent: e.body.intent, kind: kinds.get(e.body.intent), outcome: e.body.outcome, reason: e.body.reason ?? null }));
  }

  /** Escalated intents of this session that no approval or denial has settled yet. */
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
    get asked() { return provider.asked; },

    async start(task) {
      const d = await put(task);
      // Each call of turn n is answered by fixture n (SPEC C8): the decision's payload is its task and its turn.
      provider = runtime.recordedProvider(answers.map((f, i) => {
        const match = { payload: { task: d, turn: i + 1 } };
        if (f.kind === 'fail') return { match, fail: 'the provider failed (synthetic)' };
        return { match, answer: JSON.stringify({ kind: f.kind, call: f.call }), usage: f.usage ?? { input: 1000, output: 100 } };
      }));
      rt.provide('agent', { provider, model: 'recorded' });
      await rt.create('core_loop.Session', { id });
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
          await rt.dispatch(id, 'Read', { reading, call: text == null ? null : await put(text) });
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

    state: snapshot,

    /**
     * The gate's verdicts on this session's intents (SPEC C8). An approved re-proposal is recorded as `approved`; an
     * `allowed` verdict the runtime records after it for the same intent is the same decision and is not repeated.
     */
    async verdicts() {
      const out = [];
      const approved = new Set();
      for (const v of await verdictEvents()) {
        if (v.outcome === 'approved') approved.add(v.intent);
        else if (v.outcome === 'allowed' && approved.has(v.intent)) continue;
        // SPEC C8: the reason is a denial's; an escalation's rule name is in the journal, not here.
        out.push({ kind: v.kind, outcome: v.outcome, reason: v.outcome === 'denied' ? v.reason : null });
      }
      return out;
    },

    async close() { await rt.close(); },
  };
  return h;
}
