// The certified handlers of dsh's tool effects (SPEC C4). Each reads its call (content.read) and reaches the world only
// through exec.run of the one command its effect declares (PT6.5): dsh-fs for the file tools, dsh-shell for bash,
// dsh-tool for the others. The call's own `tool` names the operation.

const run = (command) => async (payload, { content, exec }) => exec.run(command, [await content.read(payload.call)]);

// The spawn's and the program's handlers hand the call back: Spawned gives it to the child as its task (C8).
const handBack = (command) => async (payload, { content, exec }) => {
  await exec.run(command, [await content.read(payload.call)]);
  return { call: payload.call };
};

export const read = run('dsh-fs');
export const image = run('dsh-fs');
export const write = run('dsh-fs');
export const search = run('dsh-fs');
export const shellRead = run('dsh-shell');
export const shellWrite = run('dsh-shell');
export const shellDestroy = run('dsh-shell');
export const todo = run('dsh-tool');
export const web = run('dsh-tool');
export const skill = run('dsh-tool');
export const inspect = run('dsh-tool');
export const pluginManage = run('dsh-tool');
export const pluginMarket = run('dsh-tool');
export const planExit = run('dsh-tool');
export const control = run('dsh-tool');
export const spawnAgent = handBack('dsh-tool');
export const program = handBack('dsh-tool');
// Denied by the policy before they can run (outside-denied, unknown-denied, unlisted-denied); declared so that the call
// leaves a verdict.
export const outside = run('dsh-fs');
export const unknown = run('dsh-shell');
export const unlisted = run('dsh-tool');
