import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTasks, renderProgress, statuses } from '../scripts/project-memory.mjs';

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const progressPath = 'docs/progress.md';
const stateDir = join(root, '.codex-task-record');
const taskPath = /^docs\/tasks\/T-\d{3,}(?:\.json|-[^/]+\.md)$/;
const gitAt = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const git = (...args) => gitAt(root, ...args);
const digest = value => createHash('sha256').update(value).digest('hex');
const parts = value => value.split('\0').filter(Boolean);
const detailPath = record => record.detail ? `docs/tasks/${record.detail}` : '';
const normalize = value => value.trim().replace(/\s+/g, ' ');

function fileFingerprint(name) {
  const path = join(root, name);
  try {
    const parent = realpathSync(dirname(path));
    if (parent !== root && !parent.startsWith(root + sep)) return null;
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) return `link:${digest(readlinkSync(path))}`;
    if (stat.isFile()) return `file:${stat.mode & 0o100}:${digest(readFileSync(path))}`;
    return null;
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  }
}

function snapshot() {
  const paths = new Set(parts(git('ls-files', '-z', '--cached', '--others', '--exclude-standard')));
  const files = Object.fromEntries([...paths].map(name => [name, fileFingerprint(name)]));
  try {
    const { records } = readTasks();
    const progress = readFileSync(join(root, progressPath), 'utf8');
    const tasks = Object.fromEntries([...records].map(([id, record]) => {
      const path = detailPath(record);
      const detail = files[path]?.startsWith('file:') ? readFileSync(join(root, path), 'utf8') : '';
      const evidence = detail.split(/\r?\n/).map(normalize).filter(line => line && !/^(?:#|<!--)/.test(line));
      return [id, { ...record, evidence }];
    }));
    return { files, tasks, progress, valid: progress === renderProgress(progress, records) };
  } catch {
    return { files, tasks: {}, progress: '', valid: false };
  }
}

function dirtyPaths() {
  return new Set(parts(git('status', '--porcelain=v1', '--no-renames', '--untracked-files=all', '-z'))
    .map(entry => entry.slice(3)));
}

function pendingCompleted(snapshot, ids, dirty) {
  const completed = ids.filter(id => snapshot.tasks[id]?.status === 'done');
  if (!completed.length || !dirty.size) return [];
  let committedProgress = '';
  if (dirty.has(progressPath)) {
    try {
      committedProgress = git('show', `HEAD:${progressPath}`);
    } catch {
      // The index may be new in a repository without a committed progress file.
    }
  }
  const row = (text, id) => text.split('\n').find(line => line.startsWith(`| [${id} `));
  return completed.filter(id =>
    dirty.has(`docs/tasks/${id}.json`) || dirty.has(detailPath(snapshot.tasks[id])) ||
    (dirty.has(progressPath) && row(snapshot.progress, id) !== row(committedProgress, id)));
}

function saveState(path, state) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = `${path}.${process.pid}`;
  writeFileSync(temporary, JSON.stringify(state), { mode: 0o600 });
  renameSync(temporary, path);
}

function startTurn(event, state, path) {
  if (state.turnId === event.turn_id) return {};
  const before = snapshot();
  const dirty = dirtyPaths();
  const pending = new Set(pendingCompleted(before, Object.keys(before.tasks), dirty));
  const unfinished = Object.entries(before.tasks)
    .filter(([id, record]) => pending.has(id) || record.status !== 'done')
    .sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));
  const lines = unfinished.slice(0, 5).map(([id, record]) => pending.has(id)
    ? `${id} 的完成记录待提交。`
    : `${id} ${statuses[record.status]} · ${record.next}`);
  if (unfinished.length > 5) lines.push(`另有 ${unfinished.length - 5} 项见 ${progressPath}。`);
  if (dirty.size) lines.push(`工作树有 ${dirty.size} 个未提交路径，开始独立任务前先核对归属。`);
  if (!before.valid) lines.push('任务记录或进度索引需要校验，请运行 node scripts/project-memory.mjs check。');

  const notice = lines.length ? `LexiCue 任务提醒\n${lines.join('\n')}` : '';
  const previous = state.notice;
  const fingerprint = digest(notice);
  saveState(path, { turnId: event.turn_id, before, notice: fingerprint });
  if (!notice) return {};
  const output = { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: notice } };
  if (fingerprint !== previous) output.systemMessage = notice;
  return output;
}

function newEvidence(previous, record) {
  const oldLines = new Set(previous?.evidence ?? []);
  return normalize(record.verification) !== normalize(previous?.verification ?? '') ||
    record.evidence.some(line => !oldLines.has(line));
}

function finishTurn(event, state, path) {
  if (state.turnId !== event.turn_id) return {};
  const { before, notice } = state;
  const after = snapshot();
  const changed = new Set([...Object.keys(before.files), ...Object.keys(after.files)]
    .filter(name => before.files[name] !== after.files[name]));
  const projectFiles = [...changed].filter(name => name !== progressPath && !taskPath.test(name));
  const touched = Object.entries(after.tasks)
    .filter(([id, record]) => changed.has(`docs/tasks/${id}.json`) || changed.has(detailPath(record)));
  const problems = [];
  if (changed.size && !after.valid) {
    problems.push('请校验任务 JSON 并重新生成进度索引，再运行 node scripts/project-memory.mjs check。');
  } else if (projectFiles.length && !touched.some(([id, record]) => newEvidence(before.tasks[id], record))) {
    problems.push('本轮有项目改动。请沿用对应任务编号，补记实际改动和验证结果，再更新进度表。');
  }

  const completed = touched.filter(([, record]) => record.status === 'done').map(([id]) => id);
  if (completed.length) {
    const dirty = dirtyPaths();
    const pending = completed.length === touched.length && projectFiles.some(name => dirty.has(name))
      ? completed
      : pendingCompleted(after, completed, dirty);
    if (pending.length) {
      problems.push(`${pending.join('、')} 标为已完成，但本轮改动或任务记录尚待提交。仍有后续工作时请更新状态和下一步。`);
    }
  }

  const message = `LexiCue 收尾检查\n${problems.join('\n')}`;
  if (problems.length && !event.stop_hook_active) return { decision: 'block', reason: message };
  saveState(path, { notice });
  if (problems.length) return { systemMessage: message };
  const newlyClosed = completed.filter(id => before.tasks[id]?.status !== 'done');
  return newlyClosed.length ? { systemMessage: `LexiCue 已收尾 ${newlyClosed.join('、')}。` } : {};
}

function run(event) {
  if (!event.cwd || !event.session_id || !event.turn_id) return {};
  if (realpathSync(gitAt(event.cwd, 'rev-parse', '--show-toplevel').trimEnd()) !== root) return {};
  const path = join(stateDir, `${digest(event.session_id)}.json`);
  const state = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  if (event.hook_event_name === 'UserPromptSubmit') return startTurn(event, state, path);
  if (event.hook_event_name === 'Stop') return finishTurn(event, state, path);
  return {};
}

try {
  console.log(JSON.stringify(run(JSON.parse(readFileSync(0, 'utf8')))));
} catch {
  console.log(JSON.stringify({ systemMessage: 'LexiCue 任务记录检查未完成，请手动核对本轮任务记录。' }));
}
