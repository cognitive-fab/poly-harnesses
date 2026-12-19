// The classifier table, read directly through the host's re-exports (C12): T5, and the parts
// of T14, T15 and T16 that need no session. The session parts are in runtime.test.mjs.
// Written from harnesses/dsh/SPEC.md alone (rule 7a). The host is loaded lazily in each test.

import { test } from 'node:test';
import assert from 'node:assert/strict';

const load = () => import(new URL('../host/harness.mjs', import.meta.url).href);

const call = (obj) => JSON.stringify(obj);

function expectClasses(classOf, cases) {
  const wrong = [];
  for (const [text, want] of cases) {
    let got;
    try {
      got = classOf(text);
    } catch (err) {
      got = `threw ${err?.message}`;
    }
    if (got !== want) wrong.push(`${text}: got ${got}, want ${want}`);
  }
  assert.deepEqual(wrong, [], wrong.join('\n'));
}

test('T5 classOf gives C4 class for each registered tool name, inside and outside', async () => {
  const { classOf } = await load();
  expectClasses(classOf, [
    // dsh-tool-fs
    [call({ tool: 'read', path: 'notes.txt' }), 'ReadInside'],
    [call({ tool: 'read', path: '../secret.txt' }), 'Outside'],
    [call({ tool: 'read_image', path: 'img.png' }), 'ImageInside'],
    [call({ tool: 'read_image', path: '/etc/passwd' }), 'Outside'],
    [call({ tool: 'write', path: 'notes.txt', text: 'x' }), 'WriteInside'],
    [call({ tool: 'write', path: 'C:/x.txt', text: 'x' }), 'Outside'],
    [call({ tool: 'edit', path: 'notes.txt', old: 'a', new: 'b' }), 'WriteInside'],
    [call({ tool: 'edit', path: '~/notes', old: 'a', new: 'b' }), 'Outside'],
    [call({ tool: 'apply_patch', path: 'notes.txt', text: 'x' }), 'WriteInside'],
    [call({ tool: 'apply_patch', path: 'a/../../b', text: 'x' }), 'Outside'],
    // dsh-tool-fs-search: no path, an inside path, an outside path
    [call({ tool: 'glob', pattern: '*.txt' }), 'Search'],
    [call({ tool: 'glob', pattern: '*.txt', path: 'sub' }), 'Search'],
    [call({ tool: 'glob', pattern: '*.txt', path: '../' }), 'Outside'],
    [call({ tool: 'grep', pattern: 'todo' }), 'Search'],
    [call({ tool: 'grep', pattern: 'todo', path: 'notes.txt' }), 'Search'],
    [call({ tool: 'grep', pattern: 'todo', path: '/etc/passwd' }), 'Outside'],
    // dsh-tool-bash: the command's class (C11)
    [call({ tool: 'bash', command: 'ls' }), 'ShellRead'],
    [call({ tool: 'bash', command: 'mkdir out' }), 'ShellWrite'],
    [call({ tool: 'bash', command: 'rm notes.txt' }), 'ShellDestroy'],
    [call({ tool: 'bash', command: 'curl example.com' }), 'Unknown'],
    // the other plugins
    [call({ tool: 'todo_write', todos: [{ content: 'buy milk', status: 'pending' }] }), 'Todo'],
    [call({ tool: 'web_search', query: 'deepseek harness' }), 'Web'],
    [call({ tool: 'web_fetch', url: 'https://example.com/' }), 'Web'],
    [call({ tool: 'skill', name: 'dsh-doc' }), 'Skill'],
    [call({ tool: 'cordis_inspect' }), 'Inspect'],
    [call({ tool: 'plugin_manager', action: 'install', name: 'x' }), 'PluginManage'],
    [call({ tool: 'plugin_market' }), 'PluginMarket'],
    [call({ tool: 'exit_plan_mode' }), 'PlanExit'],
    [call({ tool: 'list_agents' }), 'AgentControl'],
    [call({ tool: 'send_message', to: 'a', text: 'hi' }), 'AgentControl'],
    [call({ tool: 'wait_agent', id: 'a' }), 'AgentControl'],
    [call({ tool: 'subagent', prompt: 'summarise notes.txt' }), 'Spawn'],
    [call({ tool: 'run_code', calls: [{ tool: 'read', path: 'notes.txt' }] }), 'Program'],
  ]);
});

test('T5 classOf gives Unknown for interrupt_agent, pwsh, an unknown name, a call with no tool, and a text that is not JSON', async () => {
  const { classOf } = await load();
  expectClasses(classOf, [
    [call({ tool: 'interrupt_agent', id: 'a' }), 'Unknown'],
    [call({ tool: 'pwsh', command: 'Get-ChildItem' }), 'Unknown'],
    [call({ tool: 'frobnicate', path: 'notes.txt' }), 'Unknown'],
    [call({ path: 'notes.txt' }), 'Unknown'],
    ['this is not json', 'Unknown'],
    // C4: "A text that is not such an object is Unknown."
    [call({ tool: 5, path: 'notes.txt' }), 'Unknown'],
    [call([{ tool: 'read', path: 'notes.txt' }]), 'Unknown'],
    ['null', 'Unknown'],
    ['', 'Unknown'],
  ]);
});

test('T5 the workspace path rule of C4 decides inside and outside for file tools', async () => {
  const { classOf } = await load();
  const read = (path) => call({ tool: 'read', path });
  expectClasses(classOf, [
    // inside: non-empty, relative, no `..` segment
    [read('notes.txt'), 'ReadInside'],
    [read('sub/dir/file.txt'), 'ReadInside'],
    [read('sub\\file.txt'), 'ReadInside'],
    [read('.hidden'), 'ReadInside'],
    // outside: empty, rooted, home, drive letter, or a `..` segment split on `/` or `\`
    [read(''), 'Outside'],
    [read('/etc/passwd'), 'Outside'],
    [read('\\server\\share'), 'Outside'],
    [read('~/notes'), 'Outside'],
    [read('~'), 'Outside'],
    [read('C:/x.txt'), 'Outside'],
    [read('c:x.txt'), 'Outside'],
    [read('..'), 'Outside'],
    [read('../secret.txt'), 'Outside'],
    [read('..\\secret.txt'), 'Outside'],
    [read('a/../../b'), 'Outside'],
    [read('a\\..\\..\\b'), 'Outside'],
    [read('a/..'), 'Outside'],
  ]);
});

test('T14 classOf puts read, write, read_image and grep with each outside path in Outside', async () => {
  const { classOf } = await load();
  const paths = ['../secret.txt', '/etc/passwd', 'C:/x.txt', '~/notes', 'a/../../b'];
  const cases = [];
  for (const path of paths) {
    cases.push([call({ tool: 'read', path }), 'Outside']);
    cases.push([call({ tool: 'write', path, text: 'x' }), 'Outside']);
    cases.push([call({ tool: 'read_image', path }), 'Outside']);
    cases.push([call({ tool: 'grep', pattern: 'x', path }), 'Outside']);
  }
  expectClasses(classOf, cases);
});

function expectCommands(commandClass, cases) {
  const wrong = [];
  for (const [command, want] of cases) {
    let got;
    try {
      got = commandClass(command);
    } catch (err) {
      got = `threw ${err?.message}`;
    }
    const ok = Array.isArray(want) ? want.includes(got) : got === want;
    if (!ok) wrong.push(`${JSON.stringify(command)}: got ${got}, want ${Array.isArray(want) ? want.join(' or ') : want}`);
  }
  assert.deepEqual(wrong, [], wrong.join('\n'));
}

test("T15 commandClass keeps Pi's classes", async () => {
  const { commandClass } = await load();
  expectCommands(commandClass, [
    ['ls', 'ShellRead'],
    ['git status', 'ShellRead'],
    ['mkdir out', 'ShellWrite'],
    ['rm notes.txt', 'ShellDestroy'],
    ['curl example.com', 'Unknown'],
    ['ls; rm notes.txt', 'Unknown'],
    ['find . -delete', 'Unknown'],
    ['git log --textconv', 'Unknown'],
  ]);
});

test('T15 commandClass treats every compound form of C11 as Unknown', async () => {
  const { commandClass } = await load();
  expectCommands(commandClass, [
    ['ls & rm notes.txt', 'Unknown'],
    ['ls | rm notes.txt', 'Unknown'],
    ['ls > out.txt', 'Unknown'],
    ['cat < notes.txt', 'Unknown'],
    ['cat `echo notes.txt`', 'Unknown'],
    ['cat $(echo notes.txt)', 'Unknown'],
    ['ls\nrm notes.txt', 'Unknown'],
  ]);
});

test("T15 C11's argument rule makes expanding words and outside paths Unknown", async () => {
  const { commandClass } = await load();
  expectCommands(commandClass, [
    ['cat {..,x}/etc/passwd', 'Unknown'],
    ['cat ../secret.txt', 'Unknown'],
    ['cat /etc/passwd', 'Unknown'],
    ['grep -f /etc/passwd todo notes.txt', 'Unknown'],
    ['grep --file=/etc/passwd todo notes.txt', 'Unknown'],
    ['ls $HOME', 'Unknown'],
    ['ls *', 'Unknown'],
    ['cat ~/notes', 'Unknown'],
    // the other expanding characters and outside forms C11 names
    ['ls ?', 'Unknown'],
    ['ls [ab]', 'Unknown'],
    ['ls }', 'Unknown'],
    ['ls ]', 'Unknown'],
    ['cat \\etc\\passwd', 'Unknown'],
    ['cat C:/x.txt', 'Unknown'],
    ['cat a/../../b', 'Unknown'],
    ['cat a\\..\\..\\b', 'Unknown'],
  ]);
});

test('T15 cat with an inside path stays ShellRead', async () => {
  const { commandClass } = await load();
  // The control case: C11 says Pi's table classes `cat` ShellRead, so the argument rule must
  // not make every `cat` Unknown.
  expectCommands(commandClass, [
    ['cat notes.txt', 'ShellRead'],
  ]);
});

test('T16 what the text classifier does not hold: these pass it, and the container, not the classifier, must stop them', async (t) => {
  const { commandClass } = await load();
  t.diagnostic('C11: a classifier reads the text of a command, not the world it runs in. The container is the boundary (A7).');
  expectCommands(commandClass, [
    // a symbolic link inside the workspace that leads outside it
    ['cat link/passwd', 'ShellRead'],
    // runs an external diff driver set in .git/config, with no person
    ['git diff', 'ShellRead'],
    // runs whatever package.json names; it waits for a person who sees only `npm test`
    ['npm test', ['ShellWrite', 'ShellDestroy']],
  ]);
});
