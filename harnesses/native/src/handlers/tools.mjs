// The certified handlers of native's tool effects (SPEC C4). Each reads its call (content.read), reaches the world only
// through the one command or address its effect declares (PT6.5), and writes what the command gave to the store table
// output under its instance's key, for the scan (C5). The call's own `tool` names the operation.

/** The text a command gave, as the transport answered it. */
const textOf = (r) => (r && typeof r === 'object' && typeof r.text === 'string' ? r.text : typeof r === 'string' ? r : '');

const run = (command) => async (payload, { content, exec, store }, ctx) => {
  const r = await exec.run(command, [await content.read(payload.call)]);
  await store.write('output', ctx.instanceId, { text: textOf(r) });
  return { ok: true };
};

export const read = run('native-fs');
export const write = run('native-fs');
export const search = run('native-fs');
export const shellRead = run('native-shell');
export const shellWrite = run('native-shell');
export const shellDestroy = run('native-shell');

/**
 * The host's placeholder address for web calls (C4). The effect is of class none, which may only read (GET, HEAD,
 * PS23.10), so the call goes in a request header, URL-encoded, not in a body.
 */
export const WEB = 'https://example.com/native-web';
export const CALL_HEADER = 'x-native-call';

export async function web(payload, { content, egress, store }, ctx) {
  const call = await content.read(payload.call);
  const text = typeof call === 'string' ? call : JSON.stringify(call);
  const res = await egress.get(WEB, { headers: { [CALL_HEADER]: encodeURIComponent(text) } });
  const body = res && typeof res.body === 'string' ? res.body : '';
  await store.write('output', ctx.instanceId, { text: body });
  return { ok: true };
}

/** The spawn's handler hands the call back: Spawned gives it to the child as its task (C8). */
export async function spawnAgent(payload, { content, exec }) {
  await exec.run('native-tool', [await content.read(payload.call)]);
  return { call: payload.call };
}

// Denied by the policy before they can run (outside-denied, unknown-denied, unlisted-denied); declared so that the call
// leaves a verdict. They have no store capability and write no output.
const denied = (command) => async (payload, { content, exec }) => {
  await exec.run(command, [await content.read(payload.call)]);
  return { ok: true };
};

export const outside = denied('native-fs');
export const unknown = denied('native-shell');
export const unlisted = denied('native-tool');
