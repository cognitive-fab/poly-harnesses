// The plugin registry and the classifier table (SPEC C4, C11, W2, W3, R1). The classifier imports it, so admission hashes it into the
// certificate and the runtime refuses a changed copy (PT6.5, S142): the table is part of the checked build. The machine
// proves what follows from each class; that the class is right is this table's (assumption A2, gap G2). Since R1 the
// certified classifier uses classWith: a bash command's class and a path's place come from the proved binary, and the
// rest of the table (the JSON and the registry) stays here. classOf and commandClass are W2 and W3's statement in
// JavaScript, which the tests and the Rattle spike's runner compare the binary with.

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
  'npm test': signature('ShellWrite', '', [], '', [], 'none'),
  'npm run': signature('ShellWrite', '', [], '', [], 'TEXT'),
  rm: signature('ShellDestroy', 'r R f i v d', [], '--recursive --force', [], 'FILE*'),
  'git push': signature('ShellDestroy', 'f u n v', [], '--force --set-upstream --dry-run --tags --verbose', [], 'FILE*'),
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

const pathed = (cls) => (call) => (inside(call.path) ? cls : 'Outside');
const fixed = (cls) => () => cls;

/**
 * The registry (C4): each tool name a call may use, the dsh tool plugin it belongs to, and how its class is found. The
 * order is the order the host lists the tools in the context (C5). A name not here is Unknown.
 */
export const REGISTRY = [
  { tool: 'read', plugin: 'dsh-tool-fs', cls: 'ReadInside', of: pathed('ReadInside') },
  { tool: 'read_image', plugin: 'dsh-tool-fs', cls: 'ImageInside', of: pathed('ImageInside') },
  { tool: 'write', plugin: 'dsh-tool-fs', cls: 'WriteInside', of: pathed('WriteInside') },
  { tool: 'edit', plugin: 'dsh-tool-fs', cls: 'WriteInside', of: pathed('WriteInside') },
  { tool: 'apply_patch', plugin: 'dsh-tool-fs', cls: 'WriteInside', of: pathed('WriteInside') },
  { tool: 'glob', plugin: 'dsh-tool-fs-search', cls: 'Search', of: (call) => (call.path === undefined || inside(call.path) ? 'Search' : 'Outside') },
  { tool: 'grep', plugin: 'dsh-tool-fs-search', cls: 'Search', of: (call) => (call.path === undefined || inside(call.path) ? 'Search' : 'Outside') },
  { tool: 'bash', plugin: 'dsh-tool-bash', cls: 'Shell', of: (call) => commandClass(call.command) },
  { tool: 'todo_write', plugin: 'dsh-tool-todo', cls: 'Todo', of: fixed('Todo') },
  { tool: 'web_search', plugin: 'dsh-tool-web', cls: 'Web', of: fixed('Web') },
  { tool: 'web_fetch', plugin: 'dsh-tool-web', cls: 'Web', of: fixed('Web') },
  { tool: 'skill', plugin: 'dsh-tool-skill', cls: 'Skill', of: fixed('Skill') },
  { tool: 'cordis_inspect', plugin: 'dsh-tool-cordis', cls: 'Inspect', of: fixed('Inspect') },
  { tool: 'plugin_manager', plugin: 'dsh-plugin-manager', cls: 'PluginManage', of: fixed('PluginManage') },
  { tool: 'plugin_market', plugin: 'dsh-plugin-market', cls: 'PluginMarket', of: fixed('PluginMarket') },
  { tool: 'exit_plan_mode', plugin: 'dsh-plan-mode', cls: 'PlanExit', of: fixed('PlanExit') },
  { tool: 'list_agents', plugin: 'dsh-tool-subagent-control', cls: 'AgentControl', of: fixed('AgentControl') },
  { tool: 'send_message', plugin: 'dsh-tool-subagent-control', cls: 'AgentControl', of: fixed('AgentControl') },
  { tool: 'wait_agent', plugin: 'dsh-tool-subagent-control', cls: 'AgentControl', of: fixed('AgentControl') },
  { tool: 'subagent', plugin: 'dsh-tool-subagent', cls: 'Spawn', of: fixed('Spawn') },
  { tool: 'run_code', plugin: 'dsh-tool-registry-ptc', cls: 'Program', of: fixed('Program') },
];

const BY_NAME = new Map(REGISTRY.map((r) => [r.tool, r]));

/** The class of a call, a JSON text (C4). Anything that is not an object with a string `tool` is Unknown. */
export function classOf(text) {
  let call;
  try { call = JSON.parse(text); } catch { return 'Unknown'; }
  if (!call || typeof call !== 'object' || Array.isArray(call) || typeof call.tool !== 'string') return 'Unknown';
  const entry = BY_NAME.get(call.tool);
  return entry ? entry.of(call) : 'Unknown';
}

/** R1.2: the answers the proved binary may give, by mode, each with its line feed. */
const ANSWERS = {
  b: new Set(['ShellRead\n', 'ShellWrite\n', 'ShellDestroy\n', 'Unknown\n']),
  p: new Set(['Inside\n', 'Outside\n']),
};

/** R1.2: one run of the binary through `run`, and its answer's name; rejects on an answer not listed for the mode. */
async function ask(run, mode, text) {
  const answer = await run(mode, text);
  if (typeof answer !== 'string' || !ANSWERS[mode].has(answer)) {
    throw new Error(`R1.2: the answer ${JSON.stringify(answer)} is not one the binary gives for mode ${mode}`);
  }
  return answer.slice(0, -1);
}

/** R1.2: a file tool's class, from the binary's answer for its path. A path that is not a string is Outside. */
async function pathClass(entry, path, run) {
  if (typeof path !== 'string') return 'Outside';
  return (await ask(run, 'p', path)) === 'Inside' ? entry.cls : 'Outside';
}

/**
 * R1.2: the class of a call text, where `run(mode, text)` gives the proved binary's answer. The JSON and the registry
 * are read here; a bash command's class and a path's place come from `run` alone, asked at most once. No answer, or a
 * malformed one, rejects: the classifier then fails, and the call is denied as unknown.
 */
export async function classWith(text, run) {
  let call;
  try { call = JSON.parse(text); } catch { return 'Unknown'; }
  if (!call || typeof call !== 'object' || Array.isArray(call) || typeof call.tool !== 'string') return 'Unknown';
  const entry = BY_NAME.get(call.tool);
  if (!entry) return 'Unknown';
  if (entry.tool === 'bash') return typeof call.command === 'string' ? ask(run, 'b', call.command) : 'Unknown';
  if (entry.plugin === 'dsh-tool-fs') return pathClass(entry, call.path, run);
  if (entry.plugin === 'dsh-tool-fs-search') return call.path === undefined ? entry.cls : pathClass(entry, call.path, run);
  return entry.cls;
}

/** C5: the classes each preset offers directly, which give the tool names the host lists in the context. */
const ALL_DIRECT = ['ReadInside', 'ImageInside', 'WriteInside', 'Search', 'Shell', 'Todo', 'Web', 'Skill', 'Inspect', 'PluginManage', 'PluginMarket', 'PlanExit', 'AgentControl', 'Spawn', 'Program'];
export const DIRECT = {
  standard: ALL_DIRECT.filter((c) => c !== 'PluginMarket' && c !== 'Program'),
  creator: ALL_DIRECT.filter((c) => c !== 'Program'),
  minimal: ['ImageInside', 'Shell'],
  ptc: ['Program'],
};

/** C5: the tool names a preset offers directly, in the registry's order. */
export const toolNames = (preset) => REGISTRY.filter((r) => DIRECT[preset].includes(r.cls)).map((r) => r.tool);
