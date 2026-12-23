// The certified handlers of the review's two effects (SPEC C9), Hermes's. A proposal goes to the table proposals only;
// only a publish, emitted by a verified person's Sign, writes the table active a later session's context reads (A6).
// A handler cannot write a table its effect does not name (PT6.5).

const ENTRIES = ['Memory', 'User', 'Skill'];

/** Rows are keyed by the review and the entry: one review proposes at most one entry. */
function key(payload, ctx) {
  // The machine always names one of the three (C9); a payload that does not is refused, never stored.
  if (!ENTRIES.includes(payload.entry)) throw Object.assign(new Error(`no entry kind ${String(payload.entry)}`), { permanent: true });
  return `${ctx.instanceId}#${payload.entry}`;
}

const row = async (payload, content) => ({ entry: payload.entry, text: await content.read(payload.body) });

export async function propose(payload, { content, store }, ctx) {
  await store.write('proposals', key(payload, ctx), await row(payload, content));
  return { ok: true };
}

export async function publish(payload, { content, store }, ctx) {
  await store.write('active', key(payload, ctx), await row(payload, content));
  return { ok: true };
}
