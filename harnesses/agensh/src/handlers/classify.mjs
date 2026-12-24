// The certified classifier (SPEC C5): it reads the call through the capability its payload gives it (content.read,
// PS17.4a), answers one class from the table, and hands the call back for the class's effect.
import { classOfText } from './table.mjs';

export async function classify(payload, { content }) {
  return { cls: classOfText(await content.read(payload.call)), call: payload.call };
}
