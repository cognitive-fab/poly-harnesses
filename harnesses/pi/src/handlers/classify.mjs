// The certified classifier (SPEC C5, C8): it reads the call through the capability its payload gives it (content.read,
// PS17.4a) and answers one class from the table.
import { classOf } from './table.mjs';

export async function classify(payload, { content }) {
  return { cls: classOf(await content.read(payload.call)) };
}
