// The credential scan's rules (SPEC C5), E3's (examples/harness, S554): every known secret in four encodings (plain,
// base64, URL-encoded and hex), and the shapes credentials commonly take (a key, a token, a password line). Plain code,
// no model. It runs on every tool output before any part of it reaches the transcript. Its limit is assumption A8: a
// credential of no listed shape and not among the known secrets passes it.

/** The shapes, each a pattern of one credential. */
export const PATTERNS = [
  { kind: 'aws-access-key', re: /\bAKIA[0-9A-Z]{16}\b/g },
  { kind: 'private-key', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g },
  { kind: 'bearer', re: /\bBearer\s+[A-Za-z0-9._~+/-]{20,}=*/g },
  { kind: 'sk-key', re: /\bsk-[A-Za-z0-9_-]{20,}\b/g },
  { kind: 'github-token', re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g },
  { kind: 'jwt', re: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g },
  // A key, a token or a password line: a name that says so, `=` or `:`, and a value of 8 characters or more.
  { kind: 'assignment', re: /\b[A-Za-z0-9_.-]*(?:api[_-]?key|secret|token|passwd|password|key)\b\s*[:=]\s*["']?[^\s"']{8,}["']?/gi },
];

/** The four encodings of a known secret the scan looks for. */
export const encodings = (s) => [
  s,
  Buffer.from(s, 'utf8').toString('base64'),
  Buffer.from(s, 'utf8').toString('base64url'),
  encodeURIComponent(s),
  Buffer.from(s, 'utf8').toString('hex'),
  Buffer.from(s, 'utf8').toString('hex').toUpperCase(),
];

/** The spans of `text` the scan finds, merged and sorted. */
export function matchesIn(text, secrets = []) {
  const found = [];
  for (const { re } of PATTERNS) {
    for (const m of String(text).matchAll(new RegExp(re.source, re.flags))) found.push({ start: m.index, end: m.index + m[0].length });
  }
  for (const s of secrets) {
    if (typeof s !== 'string' || s.length === 0) continue;
    for (const e of new Set(encodings(s))) {
      if (e.length === 0) continue;
      for (let at = text.indexOf(e); at !== -1; at = text.indexOf(e, at + 1)) found.push({ start: at, end: at + e.length });
    }
  }
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const merged = [];
  for (const f of found) {
    const last = merged[merged.length - 1];
    if (last && f.start <= last.end) last.end = Math.max(last.end, f.end);
    else merged.push({ ...f });
  }
  return merged;
}

/**
 * C14: `{ flagged, redacted }`: whether the text holds a known secret or a credential's shape, and the text with each
 * match replaced by `[redacted]`. A text with no match is not flagged and comes back unchanged.
 */
export function scanText(text, secrets = []) {
  const s = String(text ?? '');
  const matches = matchesIn(s, secrets);
  let redacted = '';
  let at = 0;
  for (const m of matches) {
    redacted += `${s.slice(at, m.start)}[redacted]`;
    at = m.end;
  }
  return { flagged: matches.length > 0, redacted: redacted + s.slice(at) };
}
