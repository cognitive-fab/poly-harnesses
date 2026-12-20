// The certified classifier (SPEC C4, R1.2): it reads the call through the capability its payload gives it (content.read,
// PS17.4a), and answers one class with the table's classWith. A bash command's class and a path's place come from the
// proved binary, run through exec.run of the one command its effect declares (dsh-classify); with no answer the effect
// fails. It hands the call back, so the session need not keep it in its state.
import { classWith } from './table.mjs';

export async function classify(payload, { content, exec }) {
  const text = await content.read(payload.call);
  const cls = await classWith(text, (mode, t) => exec.run('dsh-classify', [mode, t]));
  return { cls, call: payload.call };
}
