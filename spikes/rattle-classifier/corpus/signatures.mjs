// The signatures of dsh's W2.3, copied from the amendment text as data for the generated
// part of the corpus (E1). Nothing here is imported from dsh's code. The class of each
// program is kept only to describe the table; the corpus holds no expected class.
//
// shortValues and longValues: [name, kind, true when marked (p)].

function sig(cls, shortFlags, shortValues, longFlags, longValues, operands) {
  return {
    cls,
    shortFlags: shortFlags === '' ? [] : shortFlags.split(' '),
    shortValues,
    longFlags: longFlags === '' ? [] : longFlags.split(' '),
    longValues,
    operands,
  };
}

export const SIGNATURES = {
  'ls': sig('ShellRead', 'a A l h R r t S d 1 F', [],
    '--all --almost-all --human-readable --recursive --reverse', [], 'FILE*'),
  'cat': sig('ShellRead', 'n b s A E T v', [], '', [], 'FILE*'),
  'head': sig('ShellRead', 'q v', [['n', 'NUM'], ['c', 'NUM']],
    '--quiet --verbose', [['--lines', 'NUM'], ['--bytes', 'NUM']], 'FILE*'),
  'tail': sig('ShellRead', 'q v', [['n', 'NUM'], ['c', 'NUM']],
    '--quiet --verbose', [['--lines', 'NUM'], ['--bytes', 'NUM']], 'FILE*'),
  'wc': sig('ShellRead', 'l w c m L', [], '--lines --words --bytes --chars', [], 'FILE*'),
  'pwd': sig('ShellRead', 'L P', [], '', [], 'none'),
  'grep': sig('ShellRead', 'i v n c l L r R w x H h s q E F o',
    [['e', 'TEXT', true], ['f', 'FILE', true], ['m', 'NUM'], ['A', 'NUM'], ['B', 'NUM'], ['C', 'NUM']],
    '--ignore-case --invert-match --line-number --count --files-with-matches --recursive --word-regexp --line-regexp',
    [['--regexp', 'TEXT', true], ['--file', 'FILE', true], ['--max-count', 'NUM']], 'TEXT FILE*'),
  'rg': sig('ShellRead', 'i v n c l w x F s S H N',
    [['e', 'TEXT', true], ['f', 'FILE', true], ['g', 'TEXT'], ['t', 'TEXT'], ['T', 'TEXT'],
      ['m', 'NUM'], ['A', 'NUM'], ['B', 'NUM'], ['C', 'NUM']],
    '--hidden --ignore-case --fixed-strings --count --files-with-matches',
    [['--glob', 'TEXT'], ['--type', 'TEXT']], 'TEXT FILE*'),
  'git status': sig('ShellRead', 's b', [], '--short --branch --porcelain', [], 'FILE*'),
  'git diff': sig('ShellRead', 'w', [],
    '--stat --name-only --name-status --cached --staged --no-color --no-ext-diff --no-textconv', [], 'FILE*'),
  'git log': sig('ShellRead', 'p', [['n', 'NUM']],
    '--oneline --stat --graph --all --decorate --name-only --no-ext-diff --no-textconv',
    [['--max-count', 'NUM'], ['--author', 'TEXT'], ['--grep', 'TEXT'], ['--since', 'TEXT'],
      ['--until', 'TEXT'], ['--format', 'TEXT'], ['--pretty', 'TEXT']], 'FILE*'),
  'git show': sig('ShellRead', '', [],
    '--stat --name-only --oneline --no-ext-diff --no-textconv',
    [['--format', 'TEXT'], ['--pretty', 'TEXT']], 'FILE*'),
  'mkdir': sig('ShellWrite', 'p v', [['m', 'TEXT']], '--parents --verbose', [], 'FILE*'),
  'touch': sig('ShellWrite', 'a m c', [], '', [], 'FILE*'),
  'cp': sig('ShellWrite', 'r R a f i n p v u', [], '--recursive', [], 'FILE*'),
  'mv': sig('ShellWrite', 'f i n v u', [], '', [], 'FILE*'),
  'git add': sig('ShellWrite', 'A u v n', [], '--all --update --verbose --dry-run', [], 'FILE*'),
  'git commit': sig('ShellWrite', 'a q v', [['m', 'TEXT'], ['F', 'FILE']],
    '--all --amend --no-edit --allow-empty --quiet',
    [['--message', 'TEXT'], ['--file', 'FILE']], 'FILE*'),
  'npm test': sig('ShellWrite', '', [], '', [], 'none'),
  'npm run': sig('ShellWrite', '', [], '', [], 'TEXT'),
  'rm': sig('ShellDestroy', 'r R f i v d', [], '--recursive --force', [], 'FILE*'),
  'git push': sig('ShellDestroy', 'f u n v', [],
    '--force --set-upstream --dry-run --tags --verbose', [], 'FILE*'),
  'git reset': sig('ShellDestroy', 'q', [], '--hard --soft --mixed --keep --quiet', [], 'FILE*'),
  'git clean': sig('ShellDestroy', 'f d n x X q', [['e', 'TEXT']], '--force --dry-run --quiet', [], 'FILE*'),
};

// find (W2.3): start points, each a FILE, then whole-word primaries.
// Each primary: [word, kind of its value, or null for a flag].
export const FIND = {
  cls: 'ShellRead',
  primaries: [
    ['-name', 'TEXT'], ['-iname', 'TEXT'], ['-path', 'TEXT'], ['-type', 'TEXT'],
    ['-maxdepth', 'NUM'], ['-mindepth', 'NUM'], ['-newer', 'FILE'],
    ['-print', null], ['-empty', null],
  ],
};

export const PROGRAMS = [...Object.keys(SIGNATURES), 'find'];
