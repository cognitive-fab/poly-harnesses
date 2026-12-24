// Shared scenarios for the team tests (C18, T6 to T30).
// Each scenario opens a team with fixtures only (C16), drives it, and returns the
// open team. The caller closes it. T33 to T36 replay the same scenarios, so this
// file is imported by the test files and is not a test file itself.
//
// Fixture rule used here: a session makes at most 4 model calls (C4). A tool call
// that escalates (a destroying command, C11) keeps its session waiting for a person,
// so the drive returns with the session and its worker where a test can read them.
// That is WAIT below. Its effect does not run until approve().

import { openTeam } from '../host/harness.mjs';

export const FULL = { input: 20000, output: 2000 };
export const FINAL = { kind: 'final' };
export const FAIL = { kind: 'fail' };
export const GARBLED = { kind: 'garbled' };
export const ABSTAIN = { kind: 'abstain' };
export const tool = (call, usage) => (usage ? { kind: 'tool', call, usage } : { kind: 'tool', call });
export const WAIT = tool({ tool: 'bash', command: 'rm wait.txt' });
export const HOUR = 3600 * 1000;
export const LONG_ESCALATION = 24 * HOUR;

// SPEC reading: the drive runs the slots in slot order (C16 drive()), so a claim in
// slot 2 is answered after slot 1's whole segment of the same drive.

const START_DRIVE = async (team, after) => {
  await team.start();
  return after(team.drive());
};

const outside = (call) => ({
  options: { answers: { 1: [tool(call), FINAL] } },
  script: START_DRIVE,
});

export const SCENARIOS = {
  'T6-kickoff': {
    options: { answers: { 1: [FINAL], 2: [FINAL] } },
    script: START_DRIVE,
  },
  'T7-final': { options: { answers: { 1: [FINAL] } }, script: START_DRIVE },
  'T7-garbled': { options: { answers: { 1: [GARBLED] } }, script: START_DRIVE },
  'T7-fail': { options: { answers: { 1: [FAIL] } }, script: START_DRIVE },
  'T7-abstain': {
    options: { answers: { 1: [ABSTAIN] } },
    script: async (team, after) => {
      await team.start();
      await after(team.drive());
      await after(team.expire());
      return after(team.drive());
    },
  },
  'T7-bound': {
    options: {
      answers: { 1: [1, 2, 3, 4].map(() => tool({ tool: 'board_read' })) },
    },
    script: START_DRIVE,
  },
  'T8-budget': {
    options: {
      answers: { 1: [1, 2, 3].map(() => tool({ tool: 'board_read' }, FULL)) },
    },
    script: START_DRIVE,
  },
  'T9-inside': {
    options: {
      answers: {
        1: [
          tool({ tool: 'write', path: 'a.c', text: 'x' }),
          tool({ tool: 'bash', command: 'git commit -m x' }),
          tool({ tool: 'board_write', kind: 'FACT', text: 'x' }),
          FINAL,
        ],
      },
    },
    script: START_DRIVE,
  },
  'T9-out-read': outside({ tool: 'read', path: '../x' }),
  'T9-out-write': outside({ tool: 'write', path: '/etc/passwd', text: 'x' }),
  'T9-out-edit': outside({ tool: 'edit', path: 'C:/x', old: 'a', new: 'b' }),
  'T9-out-glob': outside({ tool: 'glob', pattern: '*', path: '~/x' }),
  'T9-out-grep': outside({ tool: 'grep', pattern: 'x', path: '../x' }),
  'T10-expire': {
    options: { files: { 'a.c': 'x' }, answers: { 1: [tool({ tool: 'bash', command: 'rm a.c' }), FINAL] } },
    script: async (team, after) => {
      await team.start();
      await after(team.drive());
      await after(team.expire());
      return after(team.drive());
    },
  },
  'T10-approve': {
    options: { files: { 'a.c': 'x' }, answers: { 1: [tool({ tool: 'bash', command: 'rm a.c' }), FINAL] } },
    script: async (team, after) => {
      await team.start();
      await after(team.drive());
      await after(team.approve());
      return after(team.drive());
    },
  },
  'T11-propose': {
    options: {
      answers: {
        1: [tool({ tool: 'propose', area: 'parser' }), WAIT],
        2: [tool({ tool: 'board_read' }), FINAL],
      },
    },
    script: START_DRIVE,
  },
  'T12-claim-refused': {
    options: {
      answers: {
        1: [tool({ tool: 'propose', area: 'parser' }), WAIT],
        2: [tool({ tool: 'claim', task: 1 }), WAIT],
      },
    },
    script: START_DRIVE,
  },
  'T13-drop-claim': {
    options: {
      answers: {
        1: [tool({ tool: 'propose', area: 'parser' }), tool({ tool: 'drop' }), WAIT],
        2: [tool({ tool: 'claim', task: 1 }), WAIT],
      },
    },
    script: START_DRIVE,
  },
  'T14-push': {
    options: {
      answers: {
        1: [tool({ tool: 'write', path: 'a.c', text: 'one' }), tool({ tool: 'push' }), WAIT],
        2: [tool({ tool: 'write', path: 'b.c', text: 'two' }), tool({ tool: 'push' }), WAIT],
      },
    },
    script: START_DRIVE,
  },
  'T15-push-other': {
    options: {
      answers: { 1: [tool({ tool: 'bash', command: 'git push origin worker-2' }), WAIT] },
    },
    script: START_DRIVE,
  },
  'T16-dm': {
    options: {
      replace: false,
      answers: {
        1: [tool({ tool: 'dm', to: 2, text: 'hi' }), WAIT, tool({ tool: 'dm', to: 2, text: 'again' }), WAIT],
        2: [tool({ tool: 'board_read' }), tool({ tool: 'retire' })],
      },
    },
    script: async (team, after) => {
      await team.start();
      await after(team.drive());
      await after(team.approve());
      return after(team.drive());
    },
  },
  'T17-authors': {
    options: {
      answers: {
        1: [
          tool({ tool: 'board_write', kind: 'FACT', text: 'note-from-1' }),
          tool({ tool: 'post', text: 'post-from-1' }),
          tool({ tool: 'dm', to: 2, text: 'dm-from-1' }),
          WAIT,
        ],
        2: [tool({ tool: 'board_write', kind: 'FACT', text: 'note-from-2' }), tool({ tool: 'post', text: 'post-from-2' }), WAIT],
      },
    },
    script: START_DRIVE,
  },
  'T18-notes': {
    options: {
      answers: {
        1: [
          tool({ tool: 'board_write', kind: 'PATCH_SUMMARY', text: 'files=a | idea=b' }),
          tool({ tool: 'board_write', kind: 'PATCH_SUMMARY', text: 'files=a | idea=b evidence=tbd' }),
          tool({ tool: 'board_write', kind: 'PATCH_SUMMARY', text: 'files=a | idea=b evidence=diff matches' }),
          tool({ tool: 'board_write', kind: 'FACT', text: 'f'.repeat(150) }),
        ],
      },
    },
    script: START_DRIVE,
  },
  // T20 and T21 share this scenario: slot 1 reads a file holding a known secret.
  'T20-secret': {
    options: {
      secrets: ['S3CRET-VALUE-0042'],
      files: { 'cfg.txt': 'token=S3CRET-VALUE-0042' },
      answers: {
        1: [
          tool({ tool: 'read', path: 'cfg.txt' }),
          tool({ tool: 'board_write', kind: 'FACT', text: 'config token is [redacted]' }),
          tool({ tool: 'post', text: 'config token is [redacted]' }),
          WAIT,
        ],
        2: [tool({ tool: 'read', path: 'cfg.txt' }), WAIT],
      },
    },
    script: START_DRIVE,
  },
  'T22-propose': {
    options: { answers: { 1: [tool({ tool: 'propose', area: 'parser' }), WAIT] } },
    script: START_DRIVE,
  },
  'T22-retire': {
    options: { answers: { 1: [tool({ tool: 'retire' })] } },
    script: START_DRIVE,
  },
  // Four calls: the fourth is the submit, so the session ends at the bound after it (C4).
  'T23-pass': {
    options: {
      check: 'pass',
      answers: {
        1: [
          tool({ tool: 'write', path: 'a.c', text: 'one' }),
          tool({ tool: 'propose', area: 'parser' }),
          tool({ tool: 'push' }),
          tool({ tool: 'submit' }),
        ],
      },
    },
    script: START_DRIVE,
  },
  'T22-submit': {
    options: {
      check: 'pass',
      answers: { 1: [tool({ tool: 'propose', area: 'parser' }), tool({ tool: 'push' }), tool({ tool: 'submit' }), WAIT] },
    },
    script: START_DRIVE,
  },
  'T23-fail': {
    options: {
      check: 'fail',
      answers: {
        1: [tool({ tool: 'propose', area: 'parser' }), tool({ tool: 'push' }), tool({ tool: 'submit' }), tool({ tool: 'submit' })],
      },
    },
    script: START_DRIVE,
  },
  'T23-moved': {
    options: {
      check: 'pass',
      answers: {
        1: [tool({ tool: 'propose', area: 'a' }), tool({ tool: 'push' }), tool({ tool: 'submit' }), WAIT],
        2: [tool({ tool: 'propose', area: 'b' }), tool({ tool: 'push' }), tool({ tool: 'submit' }), WAIT],
      },
    },
    script: START_DRIVE,
  },
  'T24-lease': {
    options: {
      escalationTimeoutMs: 2 * HOUR,
      answers: {
        1: [tool({ tool: 'propose', area: 'parser' }), tool({ tool: 'bash', command: 'rm a.c' }), FINAL],
      },
    },
    script: START_DRIVE,
  },
  'T24-drop': {
    options: { answers: { 1: [tool({ tool: 'propose', area: 'parser' }), tool({ tool: 'drop' }), WAIT] } },
    script: START_DRIVE,
  },
  'T24-drop-or-retire': {
    options: { answers: { 1: [tool({ tool: 'propose', area: 'parser' }), tool({ tool: 'retire' })] } },
    script: START_DRIVE,
  },
  'T25-deadline': {
    options: {
      escalationTimeoutMs: LONG_ESCALATION,
      answers: {
        1: [tool({ tool: 'propose', area: 'a' }), tool({ tool: 'bash', command: 'rm a.c' })],
        2: [tool({ tool: 'propose', area: 'b' }), tool({ tool: 'push' }), tool({ tool: 'submit' }), WAIT],
      },
    },
    script: async (team, after) => {
      await team.start();
      await after(team.drive());
      return after(team.advance(6 * HOUR));
    },
  },
  'T26-replace': {
    options: {
      answers: { 1: [tool({ tool: 'board_write', kind: 'FACT', text: 'old-gen-note' }), tool({ tool: 'retire' }), FINAL] },
    },
    script: START_DRIVE,
  },
  'T26-late': {
    options: { escalationTimeoutMs: LONG_ESCALATION, answers: { 1: [WAIT, tool({ tool: 'retire' })] } },
    script: async (team, after) => {
      await team.start();
      await after(team.drive());
      await after(team.advance(6 * HOUR - 10 * 60 * 1000));
      await after(team.approve());
      return after(team.drive());
    },
  },
  'T29-two-claims': {
    options: {
      workers: 3,
      answers: {
        1: [tool({ tool: 'propose', area: 'parser' }), tool({ tool: 'drop' }), WAIT],
        2: [tool({ tool: 'claim', task: 1 }), WAIT],
        3: [tool({ tool: 'claim', task: 1 }), WAIT],
      },
    },
    script: START_DRIVE,
  },
  'T30-cap': {
    options: {
      teamCapUsd: 0.2,
      answers: {
        1: [1, 2, 3].map(() => tool({ tool: 'board_read' }, FULL)).concat([FINAL]),
        2: [1, 2, 3].map(() => tool({ tool: 'board_read' }, FULL)).concat([FINAL]),
      },
    },
    script: START_DRIVE,
  },
  'T37-halt': {
    options: { answers: { 1: [tool({ tool: 'propose', area: 'parser' }), WAIT] } },
    script: START_DRIVE,
  },
  'T38-unknown-claim': {
    options: { answers: { 1: [tool({ tool: 'claim', task: 5 }), WAIT] } },
    script: START_DRIVE,
  },
  'T38-ended-claim': {
    options: {
      answers: {
        1: [tool({ tool: 'propose', area: 'parser' }), tool({ tool: 'push' }), tool({ tool: 'submit' }), tool({ tool: 'retire' })],
        2: [tool({ tool: 'bash', command: 'rm zz.txt' }), tool({ tool: 'claim', task: 1 }), WAIT],
      },
    },
    script: START_DRIVE,
  },
};

// Opens the scenario's team and runs its script. `onStep` runs after every drive or
// advance the script makes (T36 reads state there). Returns { team, last }; the caller
// must close the team. On a throw the team is closed here.
export async function run(name, onStep) {
  const sc = SCENARIOS[name];
  if (!sc) throw new Error(`no scenario ${name}`);
  const team = await openTeam({ ...sc.options });
  try {
    const after = async (p) => {
      const r = await p;
      if (onStep) await onStep(team);
      return r;
    };
    const last = await sc.script(team, after);
    return { team, last };
  } catch (err) {
    await team.close();
    throw err;
  }
}

// The scenario names of T7 to T30, for the tests that replay them.
export function replayNames() {
  return Object.keys(SCENARIOS).filter((name) => {
    const n = Number(/^T(\d+)-/.exec(name)?.[1]);
    return n >= 7 && n <= 30;
  });
}

// Text of a question or a transcript, for `includes` checks.
export const asText = (v) => (typeof v === 'string' ? v : JSON.stringify(v));
