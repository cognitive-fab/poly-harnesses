// The certified handlers of the three output steps (SPEC C5). The scan is the only effect of the project with a
// secrets target, and known-secrets its only one (R19): it reads the newest tool output of its instance, and flags it
// when it holds a known secret or a credential's shape. A flagged output is a permanent failure, which completes as
// Flagged; the scan leaves the redacted text beside the original for redact. keep appends a clean output to the
// transcript as it is; redact appends the redacted text, and puts the original in the table redacted, which no part of
// the context reads. Both clear the output, so a later step never reads it again.
import { scanText } from './scan.mjs';

/** The known secrets, as the secrets transport gives them: a JSON array of strings. */
async function knownSecrets(secrets) {
  const given = await secrets.get('known-secrets');
  const list = typeof given === 'string' ? JSON.parse(given) : given;
  return Array.isArray(list) ? list.filter((s) => typeof s === 'string') : [];
}

const textOf = (row) => (row && typeof row === 'object' && typeof row.text === 'string' ? row.text : null);

export async function scan(_payload, { secrets, store }, ctx) {
  const row = await store.read('output', ctx.instanceId);
  const text = textOf(row);
  if (text === null) return { ok: true };
  const r = scanText(text, await knownSecrets(secrets));
  if (!r.flagged) return { ok: true };
  await store.write('output', ctx.instanceId, { text, redacted: r.redacted });
  throw Object.assign(new Error('the tool output holds a credential'), { permanent: true });
}

/** The transcript's key for one entry: the instance and the step's sequence number, so entries never collide. */
const entryKey = (ctx) => `${ctx.instanceId}#${String(ctx.seq).padStart(6, '0')}`;

export async function keep(_payload, { store }, ctx) {
  const row = await store.read('output', ctx.instanceId);
  const text = textOf(row);
  if (text !== null) {
    await store.write('transcript', entryKey(ctx), { instance: ctx.instanceId, text });
    await store.write('output', ctx.instanceId, null);
  }
  return { ok: true };
}

export async function redact(_payload, { store }, ctx) {
  const row = await store.read('output', ctx.instanceId);
  const text = textOf(row);
  if (text !== null) {
    // A scan that failed before it wrote the redaction counts as a flag: nothing of the output is kept.
    const redacted = row && typeof row.redacted === 'string' ? row.redacted : '[redacted]';
    await store.write('redacted', entryKey(ctx), { instance: ctx.instanceId, text });
    await store.write('transcript', entryKey(ctx), { instance: ctx.instanceId, text: redacted });
    await store.write('output', ctx.instanceId, null);
  }
  return { ok: true };
}
