// The certified handlers of agensh's checkout tools (SPEC C5). Each reads its call (content.read), reaches the checkout
// only through the one command its effect declares (PT6.5), and writes what the command gave to the store table output
// under its instance's key, for the scan. The runtime gives a transport no instance, so the handler passes the slot of
// the session it runs for, read from the instance's id (C16: `agensh:<team>:s<slot>:g<generation>`).

/** The slot of a session, from its instance id; 0 when the id names none. */
export function slotOf(instanceId) {
  const m = /:s([1-3]):/.exec(String(instanceId ?? ''));
  return m ? Number(m[1]) : 0;
}

/** The text a command gave, as the transport answered it. */
const textOf = (r) => (r && typeof r === 'object' && typeof r.text === 'string' ? r.text : typeof r === 'string' ? r : '');

const run = (command) => async (payload, { content, exec, store }, ctx) => {
  const r = await exec.run(command, [await content.read(payload.call), String(slotOf(ctx.instanceId))]);
  await store.write('output', ctx.instanceId, { text: textOf(r) });
  return { ok: true };
};

export const read = run('agensh-fs');
export const write = run('agensh-fs');
export const search = run('agensh-fs');
export const shellRead = run('agensh-shell');
export const shellWrite = run('agensh-shell');
export const shellDestroy = run('agensh-shell');

// Denied by the policy before they can run (outside-denied, unknown-denied); declared so that the call leaves a verdict.
// They have no store capability and write no output.
const denied = (command) => async (payload, { content, exec }, ctx) => {
  await exec.run(command, [await content.read(payload.call), String(slotOf(ctx.instanceId))]);
  return { ok: true };
};

export const outside = denied('agensh-fs');
export const unknown = denied('agensh-shell');
