// The plugin registry and the classifier table (SPEC C4, C11, W2). The classifier imports it, so admission hashes it into the
// certificate and the runtime refuses a changed copy (PT6.5, S142): the table is part of the checked build. The machine
// proves what follows from each class; that the class is right is this table's (assumption A2, gap G2).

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
 * One signature (W2.3). `shortValued` and `longValued` list `[name, kind, pattern]`: kind is FILE, NUM or TEXT, and
 * `pattern` is true for an option marked (p). A flag has the kind null.
 */
function signature(cls, shortFlags, shortValued, longFlags, longValued, operands) {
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
  return { cls, short, long, pattern, operands };
}

const HEAD = [[['n', 'NUM'], ['c', 'NUM']], '--quiet --verbose', [['--lines', 'NUM'], ['--bytes', 'NUM']]];
const NO_DIFF_PROGRAM = '--no-ext-diff --no-textconv';

/** W2.3: the signature of each program of the table, by its name (with the second word for git and npm). */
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
  find: { cls: 'ShellRead', find: true },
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

/** W2.3: find's primaries, whole words, with the kind of the value each takes (null for a flag). */
const FIND_PRIMARIES = {
  '-name': 'TEXT', '-iname': 'TEXT', '-path': 'TEXT', '-type': 'TEXT', '-maxdepth': 'NUM', '-mindepth': 'NUM', '-newer': 'FILE',
  '-print': null, '-empty': null,
};

/** W2.4: read the words after a program against its signature. The values as `[kind, value]`, or null if the reading fails. */
function readWords(sig, args) {
  const values = [];
  const operands = [];
  let patternGiven = false;
  for (let i = 0; i < args.length; i++) {
    const w = args[i];
    if (w === '--' || w === '-') return null;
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

/** W2.3: read find's words: start points, each a FILE, then whole-word primaries with their values. */
function readFind(args) {
  const values = [];
  let i = 0;
  for (; i < args.length && !args[i].startsWith('-'); i++) values.push(['FILE', args[i]]);
  for (; i < args.length; i++) {
    const w = args[i];
    if (!Object.hasOwn(FIND_PRIMARIES, w)) return null;
    const kind = FIND_PRIMARIES[w];
    if (kind === null) continue;
    if (i + 1 >= args.length) return null;
    values.push([kind, args[++i]]);
  }
  return values;
}

/** The class of a bash command (W2.2): read on words(text), with the path rule wherever a signature says FILE. */
export function commandClass(command) {
  const argv = words(command);
  if (argv === null) return 'Unknown';
  const two = argv[0] === 'git' || argv[0] === 'npm';
  const program = two ? `${argv[0]} ${argv[1] ?? ''}` : argv[0];
  if (!Object.hasOwn(SIGNATURES, program)) return 'Unknown';
  const sig = SIGNATURES[program];
  const args = argv.slice(two ? 2 : 1);
  const values = sig.find ? readFind(args) : readWords(sig, args);
  if (values === null) return 'Unknown';
  for (const [kind, value] of values) {
    if (kind === 'FILE' && !inside(value)) return 'Unknown';
    if (kind === 'NUM' && !/^[0-9]+$/.test(value)) return 'Unknown';
  }
  return sig.cls;
}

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
