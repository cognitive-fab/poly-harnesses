// The registry and the classifier table of agensh (SPEC C5): native's and dsh's path rule, Pi's command table with
// dsh's argument rule, and C5's changes: `git push` is Unknown (a worker reaches Gitea only through push, sync and the
// sub-task's verify and merge); `git merge`, `git checkout`, `git switch` and `git branch` change the checkout. The
// classifier imports it, so admission hashes it into the certificate (PT6.5, S142). That the class is right is this
// table's (assumption A4, gap G2).

/** The workspace path rule (C4, Pi's): a non-empty relative path with no `..` segment, not rooted, not under `~`, no drive. */
export function inside(path) {
  if (typeof path !== 'string' || path.length === 0) return false;
  if (/^[/\\~]/.test(path)) return false;
  if (/^[A-Za-z]:/.test(path)) return false;
  return !path.split(/[/\\]/).includes('..');
}

/** W2.1: the longest command in the accepted language, in characters (64 KiB; every word character is one byte). */
export const MAX_COMMAND = 65536;

/** W2.1: one word: one or more word characters. */
const WORD = /^[A-Za-z0-9_\-./,:=+@%]+$/;

/** W2.1: a text of word characters and spaces only. */
const LANGUAGE = /^[A-Za-z0-9_\-./,:=+@% ]+$/;

/** W2.1: the argv bash builds from a text of the accepted language, or null for a text outside it. */
export function words(text) {
  if (typeof text !== 'string' || text.length > MAX_COMMAND || !LANGUAGE.test(text)) return null;
  const list = text.split(' ').filter((w) => w !== '');
  return list.length === 0 ? null : list;
}

/** W2.1: the text of an argv, its words joined by one space, or null when the argv cannot be written in the language. */
export function render(argv) {
  if (!Array.isArray(argv) || argv.length === 0) return null;
  if (!argv.every((w) => typeof w === 'string' && WORD.test(w))) return null;
  const text = argv.join(' ');
  return text.length > MAX_COMMAND ? null : text;
}

/**
 * One row (W2.3, W3.1). `shortValued` and `longValued` list `[name, kind, pattern]`: kind is FILE, NUM or TEXT, and
 * `pattern` is true for an option marked (p). A flag has the kind null. `optionWords` is 'GNU' (clusters after one `-`,
 * long options after `--`) or 'whole' (each option one whole word after one `-`, listed with the long ones).
 */
function signature(cls, shortFlags, shortValued, longFlags, longValued, operands, optionWords = 'GNU') {
  const short = {};
  const long = {};
  const pattern = [];
  for (const c of shortFlags.split(' ').filter(Boolean)) short[c] = null;
  for (const [c, kind, p] of shortValued) {
    short[c] = kind;
    if (p) pattern.push(`-${c}`);
  }
  for (const name of longFlags.split(' ').filter(Boolean)) long[name] = null;
  for (const [name, kind, p] of longValued) {
    long[name] = kind;
    if (p) pattern.push(name);
  }
  return { cls, optionWords, short, long, pattern, operands };
}

const HEAD = [[['n', 'NUM'], ['c', 'NUM']], '--quiet --verbose', [['--lines', 'NUM'], ['--bytes', 'NUM']]];
const NO_DIFF_PROGRAM = '--no-ext-diff --no-textconv';

/** W2.3 and W3.1: the row of each program of the table, by its name (with the second word for git and npm). */
export const SIGNATURES = {
  ls: signature('ShellRead', 'a A l h R r t S d 1 F', [], '--all --almost-all --human-readable --recursive --reverse', [], 'FILE*'),
  cat: signature('ShellRead', 'n b s A E T v', [], '', [], 'FILE*'),
  head: signature('ShellRead', 'q v', HEAD[0], HEAD[1], HEAD[2], 'FILE*'),
  tail: signature('ShellRead', 'q v', HEAD[0], HEAD[1], HEAD[2], 'FILE*'),
  wc: signature('ShellRead', 'l w c m L', [], '--lines --words --bytes --chars', [], 'FILE*'),
  pwd: signature('ShellRead', 'L P', [], '', [], 'none'),
  grep: signature('ShellRead', 'i v n c l L r R w x H h s q E F o',
    [['e', 'TEXT', true], ['f', 'FILE', true], ['m', 'NUM'], ['A', 'NUM'], ['B', 'NUM'], ['C', 'NUM']],
    '--ignore-case --invert-match --line-number --count --files-with-matches --recursive --word-regexp --line-regexp',
    [['--regexp', 'TEXT', true], ['--file', 'FILE', true], ['--max-count', 'NUM']], 'TEXT FILE*'),
  rg: signature('ShellRead', 'i v n c l w x F s S H N',
    [['e', 'TEXT', true], ['f', 'FILE', true], ['g', 'TEXT'], ['t', 'TEXT'], ['T', 'TEXT'], ['m', 'NUM'], ['A', 'NUM'], ['B', 'NUM'], ['C', 'NUM']],
    '--hidden --ignore-case --fixed-strings --count --files-with-matches', [['--glob', 'TEXT'], ['--type', 'TEXT']], 'TEXT FILE*'),
  find: signature('ShellRead', '', [], '-print -empty',
    [['-name', 'TEXT'], ['-iname', 'TEXT'], ['-path', 'TEXT'], ['-type', 'TEXT'], ['-maxdepth', 'NUM'], ['-mindepth', 'NUM'], ['-newer', 'FILE']],
    'FILE* first', 'whole'),
  'git status': signature('ShellRead', 's b', [], '--short --branch --porcelain', [], 'FILE*'),
  'git diff': signature('ShellRead', 'w', [], `--stat --name-only --name-status --cached --staged --no-color ${NO_DIFF_PROGRAM}`, [], 'FILE*'),
  'git log': signature('ShellRead', 'p', [['n', 'NUM']], `--oneline --stat --graph --all --decorate --name-only ${NO_DIFF_PROGRAM}`,
    [['--max-count', 'NUM'], ['--author', 'TEXT'], ['--grep', 'TEXT'], ['--since', 'TEXT'], ['--until', 'TEXT'], ['--format', 'TEXT'], ['--pretty', 'TEXT']], 'FILE*'),
  'git show': signature('ShellRead', '', [], `--stat --name-only --oneline ${NO_DIFF_PROGRAM}`, [['--format', 'TEXT'], ['--pretty', 'TEXT']], 'FILE*'),
  mkdir: signature('ShellWrite', 'p v', [['m', 'TEXT']], '--parents --verbose', [], 'FILE*'),
  touch: signature('ShellWrite', 'a m c', [], '', [], 'FILE*'),
  cp: signature('ShellWrite', 'r R a f i n p v u', [], '--recursive', [], 'FILE*'),
  mv: signature('ShellWrite', 'f i n v u', [], '', [], 'FILE*'),
  'git add': signature('ShellWrite', 'A u v n', [], '--all --update --verbose --dry-run', [], 'FILE*'),
  'git commit': signature('ShellWrite', 'a q v', [['m', 'TEXT'], ['F', 'FILE']], '--all --amend --no-edit --allow-empty --quiet',
    [['--message', 'TEXT'], ['--file', 'FILE']], 'FILE*'),
  'git merge': signature('ShellWrite', 'q v', [['m', 'TEXT']], '--no-ff --ff-only --no-edit --abort --quiet', [['--message', 'TEXT']], 'FILE*'),
  'git checkout': signature('ShellWrite', 'q f', [['b', 'TEXT'], ['B', 'TEXT']], '--quiet --force', [], 'FILE*'),
  'git switch': signature('ShellWrite', 'q', [['c', 'TEXT'], ['C', 'TEXT']], '--quiet', [['--create', 'TEXT']], 'FILE*'),
  'git branch': signature('ShellWrite', 'a r v l', [['d', 'TEXT'], ['D', 'TEXT'], ['m', 'TEXT']], '--all --list --verbose', [], 'FILE*'),
  'npm test': signature('ShellWrite', '', [], '', [], 'none'),
  'npm run': signature('ShellWrite', '', [], '', [], 'TEXT'),
  rm: signature('ShellDestroy', 'r R f i v d', [], '--recursive --force', [], 'FILE*'),
  'git reset': signature('ShellDestroy', 'q', [], '--hard --soft --mixed --keep --quiet', [], 'FILE*'),
  'git clean': signature('ShellDestroy', 'f d n x X q', [['e', 'TEXT']], '--force --dry-run --quiet', [], 'FILE*'),
};

/** W2.4 and W3.2: read the words after a program against its row. The values as `[kind, value]`, or null if the reading fails. */
function readWords(sig, args) {
  const values = [];
  const operands = [];
  let patternGiven = false;
  let optionSeen = false;
  for (let i = 0; i < args.length; i++) {
    const w = args[i];
    if (w === '--' || w === '-') return null;
    if (w.startsWith('-')) optionSeen = true;
    if (sig.optionWords === 'whole' && w.startsWith('-')) {
      if (!Object.hasOwn(sig.long, w)) return null;
      const kind = sig.long[w];
      if (kind === null) continue;
      if (i + 1 >= args.length) return null;
      values.push([kind, args[++i]]);
      if (sig.pattern.includes(w)) patternGiven = true;
      continue;
    }
    if (w.startsWith('--')) {
      const eq = w.indexOf('=');
      const name = eq < 0 ? w : w.slice(0, eq);
      if (!Object.hasOwn(sig.long, name)) return null;
      const kind = sig.long[name];
      if (kind === null) {
        if (eq >= 0) return null;
        continue;
      }
      let value;
      if (eq >= 0) value = w.slice(eq + 1);
      else if (i + 1 < args.length) value = args[++i];
      else return null;
      values.push([kind, value]);
      if (sig.pattern.includes(name)) patternGiven = true;
      continue;
    }
    if (w.startsWith('-')) {
      for (let j = 1; j < w.length; j++) {
        const c = w[j];
        if (!Object.hasOwn(sig.short, c)) return null;
        const kind = sig.short[c];
        if (kind === null) continue;
        let value;
        if (j + 1 < w.length) value = w.slice(j + 1);
        else if (i + 1 < args.length) value = args[++i];
        else return null;
        values.push([kind, value]);
        if (sig.pattern.includes(`-${c}`)) patternGiven = true;
        break;
      }
      continue;
    }
    if (sig.operands === 'FILE* first' && optionSeen) return null;
    operands.push(w);
  }
  if (sig.operands === 'none') {
    if (operands.length > 0) return null;
  } else if (sig.operands === 'TEXT') {
    if (operands.length !== 1) return null;
    values.push(['TEXT', operands[0]]);
  } else if (sig.operands === 'TEXT FILE*' && !patternGiven) {
    if (operands.length === 0) return null;
    values.push(['TEXT', operands[0]]);
    for (const o of operands.slice(1)) values.push(['FILE', o]);
  } else {
    for (const o of operands) values.push(['FILE', o]);
  }
  return values;
}

/**
 * The class of a bash command (W2.2, W3.3) against the rows `signatures`: read on words(text), with the path rule wherever
 * a row says FILE. The class is the row's `cls`; no class comes from anywhere else.
 */
export function commandClassIn(signatures, command) {
  const argv = words(command);
  if (argv === null) return 'Unknown';
  const two = argv[0] === 'git' || argv[0] === 'npm';
  const program = two ? `${argv[0]} ${argv[1] ?? ''}` : argv[0];
  if (!Object.hasOwn(signatures, program)) return 'Unknown';
  const sig = signatures[program];
  const args = argv.slice(two ? 2 : 1);
  const values = readWords(sig, args);
  if (values === null) return 'Unknown';
  for (const [kind, value] of values) {
    if (kind === 'FILE' && !inside(value)) return 'Unknown';
    if (kind === 'NUM' && !/^[0-9]+$/.test(value)) return 'Unknown';
  }
  return sig.cls;
}

/** The class of a bash command (W2.2), against the table's own rows. */
export const commandClass = (command) => commandClassIn(SIGNATURES, command);

const pathed = (cls) => (call) => (typeof call.path !== 'string' ? 'Unknown' : inside(call.path) ? cls : 'Outside');
const searched = (call) => (call.path === undefined || inside(call.path) ? 'Search' : 'Outside');
const fixed = (cls) => () => cls;
const textual = (call) => typeof call.text === 'string';

/** C5: the kinds of note a worker may write. A claim is not a note here: it is `claim` (C5, C6). */
export const NOTE_KINDS = Object.freeze(['OBSERVED', 'FACT', 'FAIL', 'PATCH_SUMMARY', 'SUGGESTION']);

/** C9: a note's author is the runtime's, never the call's: a call that names one is Unknown. */
const noted = (call) => (NOTE_KINDS.includes(call.kind) && textual(call) && !Object.hasOwn(call, 'author') ? 'Note' : 'Unknown');
const posted = (call) => (textual(call) && !Object.hasOwn(call, 'author') ? 'Post' : 'Unknown');
const directed = (call) => (Number.isInteger(call.to) && call.to >= 1 && call.to <= 3 && textual(call) && !Object.hasOwn(call, 'from') ? 'Direct' : 'Unknown');
const proposed = (call) => (typeof call.area === 'string' && call.area.length > 0 ? 'Coord' : 'Unknown');
const claimed = (call) => (Number.isInteger(call.task) && call.task >= 1 ? 'Coord' : 'Unknown');

/** The registry (C5): each tool name a call may use and how its class is found, in the order the context lists them (C10). */
export const REGISTRY = [
  { tool: 'read', of: pathed('ReadInside') },
  { tool: 'write', of: pathed('WriteInside') },
  { tool: 'edit', of: pathed('WriteInside') },
  { tool: 'glob', of: searched },
  { tool: 'grep', of: searched },
  { tool: 'bash', of: (call) => commandClass(call.command) },
  { tool: 'board_write', of: noted },
  { tool: 'board_read', of: fixed('BoardRead') },
  { tool: 'board_grep', of: fixed('BoardRead') },
  { tool: 'post', of: posted },
  { tool: 'dm', of: directed },
  { tool: 'push', of: fixed('Push') },
  { tool: 'sync', of: fixed('Sync') },
  { tool: 'propose', of: proposed },
  { tool: 'claim', of: claimed },
  { tool: 'drop', of: fixed('Coord') },
  { tool: 'submit', of: fixed('Coord') },
  { tool: 'retire', of: fixed('Retire') },
];

/** C10: the registry's names, in order. */
export const TOOL_NAMES = Object.freeze(REGISTRY.map((r) => r.tool));

/** C10, part 2: the tool list the model is given, one line. */
export const TOOLS_LINE = `Tools: ${TOOL_NAMES.join(', ')}`;

const BY_NAME = new Map(REGISTRY.map((r) => [r.tool, r]));

/** The class of a call's text alone (C5). Anything that is not an object with a string `tool` is Unknown. */
export function classOfText(text) {
  let call;
  try { call = JSON.parse(text); } catch { return 'Unknown'; }
  if (!call || typeof call !== 'object' || Array.isArray(call) || typeof call.tool !== 'string') return 'Unknown';
  const entry = BY_NAME.get(call.tool);
  return entry ? entry.of(call) : 'Unknown';
}

/** C16: the class of a call, a JSON text, with the call handed back: `{ cls, call }`. */
export function classOf(text) {
  return { cls: classOfText(text), call: text };
}
