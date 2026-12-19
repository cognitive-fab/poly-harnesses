// The certified handlers of Pi's tool effects (SPEC C8). Each reads its call (content.read) and reaches the world only
// through exec.run of the one command its effect declares (PT6.5): pi-fs for the file tools, pi-shell for bash.

const fs = (op) => async (payload, { content, exec }) => exec.run('pi-fs', [op, await content.read(payload.call)]);
const shell = async (payload, { content, exec }) => exec.run('pi-shell', ['bash', await content.read(payload.call)]);

export const read = fs('read');
export const write = fs('write');
export const edit = fs('edit');
// Denied by the policy before it can run (outside-denied, unknown-denied); declared so that the call leaves a verdict.
export const outside = fs('read');
export const shellRead = shell;
export const shellWrite = shell;
export const shellDestroy = shell;
export const unknown = shell;
