// The certified classifier (SPEC C4): it reads the call through the capability its payload gives it (content.read,
// PS17.4a), answers one class from the table, and hands the call back, so the session need not keep it in its state.
import { classOf } from './table.mjs';

export async function classify(payload, { content }) {
  return { cls: classOf(await content.read(payload.call)), call: payload.call };
}
