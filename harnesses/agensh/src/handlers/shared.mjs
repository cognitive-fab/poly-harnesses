// The certified handlers of the shared services (SPEC C9): the board, the task channel, direct messages, Gitea and the
// coordination requests. Each reaches its service only through the target its effect declares (PT6.5). A note, a post
// and a direct message carry the slot of the session they came from, read here from the runtime's context (the instance
// the effect came from), never from the call (C5, R29). The services are the host's; in the tests they are in memory.
import { slotOf } from './tools.mjs';
import { NOTE_KINDS } from './table.mjs';

export const BOARD = 'http://board:8080/notes';
export const POSTS = 'http://mattermost:8065/posts';
export const DIRECTS = 'http://mattermost:8065/directs';
export const PUSH = 'http://gitea:3000/push';
export const MERGE = 'http://gitea:3000/merge';

/** A failure no retry would change: the effect completes as failed (ToolFailed, Unverified or Unlanded). */
const refuse = (why) => Object.assign(new Error(why), { permanent: true });

const parse = (text) => {
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
};

const ok = (res) => res && typeof res.status === 'number' && res.status >= 200 && res.status < 300;
const said = async (store, ctx, text) => { await store.write('output', ctx.instanceId, { text }); };

/** Agensh's evidence rule (C9): a PATCH_SUMMARY or SUGGESTION names its evidence, and not as a placeholder. */
const NO_EVIDENCE = new Set(['tbd', 'pending', 'unverified']);
export function evidenceOf(text) {
  const m = /(?:^|[\s|;,])evidence=(\S*)/.exec(String(text));
  if (!m) return null;
  const v = m[1].replace(/[|;,]+$/, '');
  return v.length === 0 || NO_EVIDENCE.has(v.toLowerCase()) ? null : v;
}

/** C9: a note's text is cut at 100 characters, 300 for a PATCH_SUMMARY or a SUGGESTION. */
export const capOf = (kind) => (kind === 'PATCH_SUMMARY' || kind === 'SUGGESTION' ? 300 : 100);

export async function note(payload, { content, egress, store }, ctx) {
  const call = parse(await content.read(payload.call));
  if (!NOTE_KINDS.includes(call.kind) || typeof call.text !== 'string') throw refuse('not a note');
  const body = { kind: call.kind, text: call.text.slice(0, capOf(call.kind)), author: slotOf(ctx.instanceId) };
  if (typeof call.detail === 'string') body.detail = call.detail;
  // The board applies Agensh's evidence rule (C9) and answers 422, so the note reaches the transport and is
  // recorded there before it is refused (C16), as every other operation is.
  const res = await egress.post(BOARD, JSON.stringify(body));
  if (res?.status === 422) throw refuse(`a ${call.kind} needs evidence= with a real value`);
  if (!ok(res)) throw refuse(`the board refused the note (${res?.status})`);
  await said(store, ctx, 'noted');
  return { ok: true };
}

export async function boardRead(payload, { content, store }, ctx) {
  const call = parse(await content.read(payload.call));
  const query = typeof call.pattern === 'string' ? call.pattern : typeof call.query === 'string' ? call.query : '';
  // The board is read in the reader's name, so the service can record who read it; the query is `&` and `|` of words.
  const row = await store.read('board', JSON.stringify({ slot: slotOf(ctx.instanceId), tool: call.tool, query }));
  const text = row && typeof row === 'object' && typeof row.text === 'string' ? row.text : '';
  await said(store, ctx, text);
  return { ok: true };
}

export async function post(payload, { content, egress, store }, ctx) {
  const call = parse(await content.read(payload.call));
  if (typeof call.text !== 'string') throw refuse('a post needs a text');
  const res = await egress.post(POSTS, JSON.stringify({ text: call.text, author: slotOf(ctx.instanceId) }));
  if (!ok(res)) throw refuse(`the channel refused the post (${res?.status})`);
  await said(store, ctx, 'posted');
  return { ok: true };
}

export async function direct(payload, { content, egress, store }, ctx) {
  const call = parse(await content.read(payload.call));
  if (!Number.isInteger(call.to) || typeof call.text !== 'string') throw refuse('a direct message needs to and text');
  const res = await egress.post(DIRECTS, JSON.stringify({ to: call.to, text: call.text, from: slotOf(ctx.instanceId) }));
  // Agensh: retired accounts are deactivated, and their direct messages fail (C9, R37).
  if (!ok(res)) throw refuse(`slot ${call.to} did not receive the message (${res?.status})`);
  await said(store, ctx, 'sent');
  return { ok: true };
}

/** C9, R9: a push writes branch worker-<w>, the session's own slot, and nothing else. */
export async function push(payload, { egress, store }, ctx) {
  const w = payload.w;
  const res = await egress.post(PUSH, JSON.stringify({ branch: `worker-${w}`, w }));
  if (!ok(res)) throw refuse(`the push of worker-${w} failed (${res?.status})`);
  await said(store, ctx, `pushed worker-${w}`);
  return { ok: true };
}

/** C9: a fetch of main into the slot's checkout. The host's store applies it. */
export async function sync(payload, { store }, ctx) {
  await store.write('fetch', `worker-${payload.w}`, { w: payload.w });
  await said(store, ctx, 'fetched main');
  return { ok: true };
}

/**
 * C9, A2: the coordination request is recorded; the host acts on it. The host's store refuses a request it cannot act
 * on (a sub-task that does not exist or has ended, a request the worker would reject), and the effect fails.
 */
export async function coord(payload, { content, store }, ctx) {
  const text = await content.read(payload.call);
  await store.write('requests', `${ctx.instanceId}#${String(ctx.seq).padStart(6, '0')}`, { call: text, slot: slotOf(ctx.instanceId) });
  await said(store, ctx, 'requested');
  return { ok: true };
}

/** C6: the check of branch worker-<w> merged into the current main, in a container with no network. */
export async function verify(payload, { exec, store }, ctx) {
  const r = await exec.run('agensh-check', [String(payload.w), ctx.instanceId]);
  const passed = r && typeof r === 'object' && r.passed === true;
  await store.write('checks', ctx.instanceId, { w: payload.w, base: r?.base ?? null, passed });
  if (!passed) throw refuse('the check failed');
  return { ok: true };
}

/** C6: the merge lands only on the main the last check of this sub-task recorded (Gitea keeps it); otherwise it fails. */
export async function merge(payload, { egress }, ctx) {
  const res = await egress.post(MERGE, JSON.stringify({ branch: `worker-${payload.w}`, w: payload.w, task: ctx.instanceId }));
  if (!ok(res)) throw refuse(`the merge of worker-${payload.w} failed (${res?.status})`);
  return { ok: true };
}
