// The certified handlers of the window's two effects (SPEC C10). measure reads the host's measure of the window: the
// saving of a compaction over its cache rewrite, in halves (0 to 8), which the host keeps beside the transcript under
// the window's key (A9). compact writes the summary into the transcript; the host's transcript is the newest summary,
// then the entries kept after it (C5).

/** The key under which the host keeps a window's measure, in the table transcript. */
export const measureKey = (instanceId) => `measure/${instanceId}`;

export async function measure(_payload, { store }, ctx) {
  const m = await store.read('transcript', measureKey(ctx.instanceId));
  const gain = m && Number.isInteger(m.gain) && m.gain >= 0 && m.gain <= 8 ? m.gain : null;
  if (gain === null) throw Object.assign(new Error('the host has no measure of this window'), { permanent: true });
  return { gain };
}

export async function compact(payload, { content, store }, ctx) {
  const summary = await content.read(payload.s);
  await store.write('transcript', `${ctx.instanceId}#${String(ctx.seq).padStart(6, '0')}`, { instance: ctx.instanceId, summary: summary ?? '' });
  return { ok: true };
}
