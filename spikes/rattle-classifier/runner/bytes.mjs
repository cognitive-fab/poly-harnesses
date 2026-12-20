// How one corpus entry maps to the bytes the binary reads and to the string JS reads.
//
// Each entry has an `enc` and one of two fields:
//   enc "utf8", field `text`: the entry is a JS string (from a test file, a captured call,
//     or generated text). JS gets `text`. The binary gets `text` in UTF-8. The string has
//     no lone surrogate, so UTF-8 gives it back exactly: the bytes survive.
//   enc "latin1", field `hex`: the entry is raw bytes that are not the UTF-8 of any string
//     (a byte of 128 to 255 standing alone). The binary gets the bytes. JS gets one
//     character per byte, of the same code (0 to 255): the bytes read as Latin-1.
// Raw bytes that are the UTF-8 of a string (all bytes below 128, for one) are stored as
// "utf8", with that string; so a "latin1" entry is never valid UTF-8.
// Under both rules a byte or character of 127 or more is outside the accepted language
// (K4, W2.1), so the choice cannot move a command across the language's edge.

// ignoreBOM: a text that starts with U+FEFF keeps it (by default the decoder drops it).
const FATAL = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

export const MODES = { b: 0x62, p: 0x70 };

// The fields of an entry for a JS string. Refuses a lone surrogate.
export function fromString(s) {
  if (typeof s !== 'string') throw new Error('fromString needs a string');
  if (!s.isWellFormed()) throw new Error(`a lone surrogate in ${JSON.stringify(s)}`);
  return { enc: 'utf8', text: s };
}

// The fields of an entry for raw bytes, given as a Buffer or an array of numbers.
export function fromBytes(input) {
  const bytes = Buffer.from(input);
  const s = utf8Of(bytes);
  if (s !== null) return { enc: 'utf8', text: s };
  return { enc: 'latin1', hex: bytes.toString('hex') };
}

// The string whose UTF-8 is these bytes, or null if there is none.
function utf8Of(bytes) {
  let s;
  try {
    s = FATAL.decode(bytes);
  } catch {
    return null;
  }
  return s.isWellFormed() && Buffer.from(s, 'utf8').equals(bytes) ? s : null;
}

// The text's bytes (without the mode byte).
export function textBytes(entry) {
  if (entry.enc === 'utf8') {
    if (typeof entry.text !== 'string') throw new Error(`entry ${entry.n}: enc utf8 needs a text`);
    return Buffer.from(entry.text, 'utf8');
  }
  if (entry.enc === 'latin1') {
    if (typeof entry.hex !== 'string' || !/^([0-9a-f]{2})*$/.test(entry.hex)) {
      throw new Error(`entry ${entry.n}: enc latin1 needs a hex`);
    }
    return Buffer.from(entry.hex, 'hex');
  }
  throw new Error(`entry ${entry.n}: bad enc ${JSON.stringify(entry.enc)}`);
}

// What the binary reads on standard input: the mode byte, then the text's bytes (K3).
export function stdinBytes(entry) {
  const mode = MODES[entry.mode];
  if (mode === undefined) throw new Error(`entry ${entry.n}: bad mode ${JSON.stringify(entry.mode)}`);
  return Buffer.concat([Buffer.from([mode]), textBytes(entry)]);
}

// The string JS reads.
export function jsString(entry) {
  if (entry.enc === 'utf8') return entry.text;
  return textBytes(entry).toString('latin1');
}

// Checks that an entry follows the rules above. Returns null, or what is wrong.
export function checkEntry(entry) {
  if (entry.mode !== 'b' && entry.mode !== 'p') return `bad mode ${JSON.stringify(entry.mode)}`;
  if (entry.enc === 'utf8') {
    if (typeof entry.text !== 'string') return 'enc utf8 needs a text';
    if ('hex' in entry) return 'enc utf8 has no hex';
    if (!entry.text.isWellFormed()) return 'a lone surrogate in the text';
    if (FATAL.decode(Buffer.from(entry.text, 'utf8')) !== entry.text) return 'the text does not come back from UTF-8';
    return null;
  }
  if (entry.enc === 'latin1') {
    if ('text' in entry) return 'enc latin1 has no text';
    let bytes;
    try {
      bytes = textBytes(entry);
    } catch (err) {
      return err.message;
    }
    if (utf8Of(bytes) !== null) return 'enc latin1 for bytes that are UTF-8 (must be utf8)';
    return null;
  }
  return `bad enc ${JSON.stringify(entry.enc)}`;
}

// A form of bytes that shows every byte, on one line, in printable ASCII:
//   a byte 0x20 to 0x7e other than `\` stands for itself (0x20 is the space);
//   `\` is written `\\`; any other byte is `\xHH` (two lower-case hex digits);
//   a run of more than 16 equal bytes is the byte's form, then `\{N}`, N the run's length.
// So `cat a\{65532}` is "cat " then 65,532 bytes `a`. `unshow` reads the form back.
const RUN = 16;

function one(v) {
  if (v === 0x5c) return '\\\\';
  if (v >= 0x20 && v <= 0x7e) return String.fromCharCode(v);
  return '\\x' + v.toString(16).padStart(2, '0');
}

export function show(input) {
  const bytes = Buffer.from(input);
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    let j = i + 1;
    while (j < bytes.length && bytes[j] === bytes[i]) j++;
    const n = j - i;
    if (n > RUN) out += one(bytes[i]) + `\\{${n}}`;
    else for (let k = 0; k < n; k++) out += one(bytes[i]);
    i = j;
  }
  return out;
}

export function unshow(text) {
  const out = [];
  let i = 0;
  let last = -1;
  while (i < text.length) {
    const code = text.charCodeAt(i);
    if (code !== 0x5c) {
      if (code < 0x20 || code > 0x7e) throw new Error(`unshow: character ${code} is not printable ASCII`);
      out.push(code);
      last = code;
      i += 1;
      continue;
    }
    const d = text[i + 1];
    if (d === '\\') {
      out.push(0x5c);
      last = 0x5c;
      i += 2;
    } else if (d === 'x' && /^[0-9a-f]{2}$/.test(text.slice(i + 2, i + 4))) {
      last = parseInt(text.slice(i + 2, i + 4), 16);
      out.push(last);
      i += 4;
    } else if (d === '{') {
      const m = /^\\\{(\d+)\}/.exec(text.slice(i));
      if (!m || last < 0) throw new Error(`unshow: bad run at ${i}`);
      for (let k = 1; k < Number(m[1]); k++) out.push(last);
      i += m[0].length;
    } else {
      throw new Error(`unshow: bad escape at ${i}`);
    }
  }
  return Buffer.from(out);
}
