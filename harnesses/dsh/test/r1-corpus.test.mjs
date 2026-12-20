// Test T30c of the dsh SPEC, amendment R1: the corpus through the binary.
// Written from harnesses/dsh/SPEC.md amendment R1 alone (rule 7a).
// The corpus is the one R1 names (spikes/rattle-classifier/corpus/corpus.jsonl), read as R1 T30c says.
// It is in its own file because it is long: about 38,000 runs of the binary, about 40 minutes on
// Windows, 8 at a time. The host is loaded lazily, so this file loads while an export is missing.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const load = () => import(new URL('../host/harness.mjs', import.meta.url).href);

// R1 says no timeout shorter than 3 hours; this one is 6.
const CORPUS_TIMEOUT = 6 * 60 * 60 * 1000;
const CONCURRENCY = 8;

const CORPUS = new URL('../../../spikes/rattle-classifier/corpus/corpus.jsonl', import.meta.url);
const DEFAULT_PLACE = fileURLToPath(new URL('../../../spikes/rattle-classifier/bin/dsh_classify', import.meta.url));

function exportOf(mod, name, file, section) {
  const value = mod?.[name];
  if (value === undefined) throw new Error(`${section}: ${file} does not export ${name}`);
  return value;
}

const hostExport = async (name, section = 'R1.6') => exportOf(await load(), name, 'host/harness.mjs', section);

// R1.3 and R1.6: the binary is the classifier option, else DSH_CLASSIFIER, else the default place.
async function requireBinary() {
  const place = process.env.DSH_CLASSIFIER
    ? { path: process.env.DSH_CLASSIFIER, looked: 'the file named by DSH_CLASSIFIER' }
    : { path: DEFAULT_PLACE, looked: 'the default place, since DSH_CLASSIFIER is not set' };
  try {
    await stat(place.path);
  } catch {
    throw new Error(
      `R1.3: no classifier binary at ${place.path} (looked at ${place.looked}). ` +
      'Build it as the Rattle spike says and copy it to that place, or set DSH_CLASSIFIER to its file. ' +
      'On Windows a WSL 2 distro that can run it is also needed (DSH_CLASSIFIER_DISTRO, when WSL\'s default distro cannot).',
    );
  }
}

// The header (the first line) and the entries, in file order.
async function readCorpus() {
  const text = await readFile(CORPUS, 'utf8');
  const lines = text.split('\n').filter((l) => l.trim().length > 0);
  const header = JSON.parse(lines[0]);
  const entries = lines.slice(1).map((l) => JSON.parse(l));
  return { header, entries };
}

// The string an entry gives: its text for enc utf8, and one character per byte (code 0 to 255) for enc latin1.
function stringOf(entry) {
  if (entry.enc === 'utf8') {
    if (typeof entry.text !== 'string') throw new Error(`entry ${entry.n}: enc utf8 needs a text`);
    return entry.text;
  }
  if (entry.enc === 'latin1') {
    if (typeof entry.hex !== 'string') throw new Error(`entry ${entry.n}: enc latin1 needs a hex`);
    return Buffer.from(entry.hex, 'hex').toString('latin1');
  }
  throw new Error(`entry ${entry.n}: bad enc ${JSON.stringify(entry.enc)}`);
}

// The call an entry gives, by its mode: b is a bash command, p is a read of a path.
function callOf(entry) {
  const s = stringOf(entry);
  if (entry.mode === 'b') return { tool: 'bash', command: s };
  if (entry.mode === 'p') return { tool: 'read', path: s };
  throw new Error(`entry ${entry.n}: bad mode ${JSON.stringify(entry.mode)}`);
}

test('T30c the corpus through the binary: classifyCall equals classOf on every entry, 8 at a time', { timeout: CORPUS_TIMEOUT }, async (t) => {
  await requireBinary();
  const classifyCall = await hostExport('classifyCall');
  const classOf = await hostExport('classOf', 'C12');
  const { header, entries } = await readCorpus();
  assert.equal(entries.length, header.entries, `T30c: the file has ${entries.length} entries after its header, its header says ${header.entries}`);

  const results = new Array(entries.length);
  let next = 0;
  const worker = async () => {
    while (next < entries.length) {
      const i = next;
      next += 1;
      const entry = entries[i];
      let text;
      let want;
      try {
        text = JSON.stringify(callOf(entry));
        want = await classOf(text);
      } catch (e) {
        results[i] = { n: entry.n, error: `cannot build the call: ${e.message}` };
        continue;
      }
      try {
        results[i] = { n: entry.n, got: await classifyCall(text), want };
      } catch (e) {
        results[i] = { n: entry.n, want, error: `classifyCall rejects: ${e.message}` };
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  const counts = {};
  const differs = [];
  for (const r of results) {
    if (r.got !== undefined) counts[r.got] = (counts[r.got] ?? 0) + 1;
    if (r.error !== undefined) {
      differs.push(`n ${r.n}: ${r.error}`);
    } else if (r.got !== r.want) {
      differs.push(`n ${r.n}: binary gives ${r.got}, classOf gives ${r.want}`);
    }
  }
  t.diagnostic(`entries: ${results.length}`);
  t.diagnostic(`calls by class (binary's answer): ${JSON.stringify(counts)}`);
  t.diagnostic(`entries that differ: ${differs.length}`);
  assert.deepEqual(differs, [], `${differs.length} of ${results.length} entries differ`);
});
