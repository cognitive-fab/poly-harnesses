// The certified handlers of the core loop's two tools (SPEC C4). Each reaches the world only through the capability the
// runtime gives it: exec.run of the one declared command (PT6.5). It imports nothing.

export async function run(payload, { exec }) {
  return exec.run('core-loop-tool', [String(payload.call), 'run']);
}

export async function commit(payload, { exec }) {
  return exec.run('core-loop-tool', [String(payload.call), 'commit']);
}
