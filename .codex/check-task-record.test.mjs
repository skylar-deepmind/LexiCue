import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import config from './hooks.json' with { type: 'json' };

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'lexicue task hook '));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const run = (command, args, input) => execFileSync(command, args, { cwd: root, input, encoding: 'utf8' });
  const git = (...args) => run('git', args);
  const write = (path, text) => writeFileSync(join(root, path), text);
  const memory = (...args) => run('node', ['scripts/project-memory.mjs', ...args]);
  const record = (id, patch) => run('node', ['scripts/project-memory.mjs', 'record', id], JSON.stringify(patch));
  const commit = () => {
    git('add', '--all');
    git('commit', '-qm', 'Fixture');
  };
  for (const path of ['scripts/project-memory.mjs', '.codex/check-task-record.mjs']) {
    mkdirSync(join(root, dirname(path)), { recursive: true });
    copyFileSync(new URL(`../${path}`, import.meta.url), join(root, path));
  }
  git('init', '-q');
  git('config', 'user.name', 'Hook test');
  git('config', 'user.email', 'hook-test@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  mkdirSync(join(root, 'docs/tasks'), { recursive: true });
  write('.gitignore', readFileSync(new URL('../.gitignore', import.meta.url), 'utf8') + '\nscratch/\n');
  write('feature.txt', 'Initial behavior\n');
  write('docs/decisions.md', '# Decisions\n');
  write('docs/progress.md', '<!-- BEGIN PROJECT TASKS -->\n<!-- END PROJECT TASKS -->\n');
  write('docs/tasks/T-001-detail.md', '# Details\n\nInitial verification.\n');
  write('docs/tasks/T-001.json', JSON.stringify({
    baseline: 'abcdef0', updated: '2026-12-01', title: 'First task', summary: 'Existing behavior',
    status: 'closing', verification: 'Initial build checked', next: 'Verify the native package',
    detail: 'T-001-detail.md',
  }));
  memory('render');
  commit();

  const hook = (hook_event_name, extra = {}) => {
    const input = { hook_event_name, cwd: root, session_id: 'session-1', turn_id: 'turn-1', ...extra };
    const [{ hooks: [{ command }] }] = config.hooks[hook_event_name];
    return JSON.parse(run('sh', ['-c', command], JSON.stringify(input)));
  };
  return { root, git, write, record, commit, memory, hook };
}

test('start reminds each session and leaves pre-existing and ignored changes alone', t => {
  const { root, git, write, hook } = fixture(t);
  write('unrelated.txt', 'Pre-existing\n');
  git('add', 'unrelated.txt');
  const first = hook('UserPromptSubmit');
  assert.match(first.systemMessage, /T-001 待收尾 · Verify the native package/);
  assert.match(first.systemMessage, /1 个未提交路径/);
  mkdirSync(join(root, 'scratch'));
  write('scratch/build.txt', 'Ignored artifact\n');
  assert.deepEqual(hook('Stop'), {});

  const second = hook('UserPromptSubmit', { turn_id: 'turn-2' });
  assert.equal(second.systemMessage, undefined);
  assert.match(second.hookSpecificOutput.additionalContext, /T-001/);
  assert.match(hook('UserPromptSubmit', { session_id: 'session-2' }).systemMessage, /T-001/);
  assert.equal(git('status', '--porcelain').trim(), 'A  unrelated.txt');
});

test('committed code without a record requests one continuation', t => {
  const { write, commit, hook } = fixture(t);
  hook('UserPromptSubmit');
  write('feature.txt', 'Committed in this turn\n');
  commit();
  assert.equal(hook('Stop').decision, 'block');
  const last = hook('Stop', { stop_hook_active: true });
  assert.equal(last.decision, undefined);
  assert.match(last.systemMessage, /本轮有项目改动/);
  assert.deepEqual(hook('Stop'), {});
});

test('status or title edits do not count as evidence, but new verification does', t => {
  const { write, record, hook } = fixture(t);
  hook('UserPromptSubmit');
  write('feature.txt', 'Changed\n');
  record('T-001', { status: 'review', title: 'Renamed', next: 'Review the PR' });
  assert.equal(hook('Stop').decision, 'block');
  record('T-001', { verification: 'Checked the changed behavior' });
  assert.deepEqual(hook('Stop', { stop_hook_active: true }), {});
  assert.match(hook('UserPromptSubmit', { turn_id: 'turn-2' }).systemMessage, /T-001 待合入/);
});

test('new linked Markdown evidence can record work', t => {
  const { write, hook } = fixture(t);
  hook('UserPromptSubmit');
  write('feature.txt', 'Changed\n');
  write('docs/tasks/T-001-detail.md', '# Renamed heading\n');
  assert.equal(hook('Stop').decision, 'block');
  write('docs/tasks/T-001-detail.md', '# Renamed heading\n\nChecked the real import on a test device.\n');
  assert.deepEqual(hook('Stop', { stop_hook_active: true }), {});
});

test('finish requires the index and completed changes to be committed', t => {
  const { git, write, record, hook } = fixture(t);
  hook('UserPromptSubmit');
  write('feature.txt', 'Finished\n');
  record('T-001', { status: 'done', verification: 'Final behavior checked', next: 'Resume when needed' });
  git('add', 'docs/tasks/T-001.json', 'feature.txt');
  git('commit', '-qm', 'Code and JSON without the index');
  assert.match(hook('Stop').reason, /尚待提交/);
  git('add', 'docs/progress.md');
  git('commit', '-qm', 'Finish the task');
  assert.match(hook('Stop', { stop_hook_active: true }).systemMessage, /已收尾 T-001/);
});

test('completed work may be committed separately from an older staged change', t => {
  const { git, write, record, hook } = fixture(t);
  write('unrelated.txt', 'Pending change\n');
  git('add', 'unrelated.txt');
  hook('UserPromptSubmit');
  write('feature.txt', 'Finished\n');
  record('T-001', { status: 'done', verification: 'Final behavior checked', next: 'Resume when needed' });
  git('add', 'feature.txt', 'docs/tasks/T-001.json', 'docs/progress.md');
  git('commit', '-qm', 'This task', '--', 'feature.txt', 'docs/tasks/T-001.json', 'docs/progress.md');
  assert.match(hook('Stop').systemMessage, /已收尾 T-001/);
  assert.equal(git('status', '--porcelain').trim(), 'A  unrelated.txt');
});

test('a stale index or malformed record can be repaired in the same turn', t => {
  const { write, memory, hook } = fixture(t);
  hook('UserPromptSubmit');
  write('feature.txt', 'Changed\n');
  write('docs/tasks/T-001.json', '{');
  assert.match(hook('Stop').reason, /校验任务 JSON/);
  write('docs/tasks/T-001.json', JSON.stringify({
    baseline: 'abcdef0', updated: '2026-12-01', title: 'First task', summary: 'Changed behavior',
    status: 'active', verification: 'New verification', next: 'Next check',
  }));
  assert.match(hook('Stop').reason, /进度索引/);
  memory('render');
  assert.deepEqual(hook('Stop', { stop_hook_active: true }), {});
});

test('a new task is recorded through the same CLI and retains its own status', t => {
  const { write, record, hook } = fixture(t);
  hook('UserPromptSubmit');
  write('feature.txt', 'New work\n');
  record('T-002', {
    title: 'New task', summary: 'Add new work', status: 'preview',
    verification: 'Checked the local preview', next: 'Open a pull request',
  });
  assert.deepEqual(hook('Stop'), {});
  const prompt = hook('UserPromptSubmit', { turn_id: 'turn-2' });
  assert.match(prompt.systemMessage, /T-002 本地已验/);
  assert.match(prompt.systemMessage, /T-001 待收尾/);
});

test('staged deletion, new files and mismatched turns are handled', t => {
  const { git, write, record, hook } = fixture(t);
  assert.deepEqual(hook('Stop'), {});
  hook('UserPromptSubmit');
  git('rm', 'feature.txt');
  write('replacement.txt', 'New path\n');
  assert.deepEqual(hook('Stop', { turn_id: 'different-turn' }), {});
  assert.equal(hook('Stop').decision, 'block');
  record('T-001', { verification: 'Verified the replacement and removal' });
  assert.deepEqual(hook('Stop', { stop_hook_active: true }), {});
});
