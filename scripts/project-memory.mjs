import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const docs = resolve(root, 'docs');
const tasks = resolve(docs, 'tasks');
const progress = resolve(docs, 'progress.md');
const start = '<!-- BEGIN PROJECT TASKS -->';
const end = '<!-- END PROJECT TASKS -->';
const taskId = /^T-\d{3,}$/;
export const statuses = {
  active: '进行中',
  blocked: '受阻',
  review: '待合入',
  preview: '本地已验',
  closing: '待收尾',
  done: '已完成',
};
const contentFields = ['title', 'status', 'summary', 'verification', 'next'];
const fields = new Set([...contentFields, 'updated', 'baseline', 'decisions', 'detail', 'reference']);
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });

function validate(id, record, decisions) {
  assert.match(id, taskId, 'Task IDs look like T-001');
  assert.ok(record && typeof record === 'object' && !Array.isArray(record), id + ' must be an object');
  for (const key of Object.keys(record)) assert.ok(fields.has(key), id + ' has unknown field ' + key);
  for (const key of contentFields) {
    const value = record[key];
    assert.ok(typeof value === 'string' && value.trim() && !/[\r\n]/.test(value), id + ' needs one line for ' + key);
  }
  assert.ok(Object.hasOwn(statuses, record.status), id + ' has an unknown status');
  assert.match(record.updated, /^\d{4}-\d{2}-\d{2}$/, id + ' needs an ISO date');
  const date = new Date(record.updated);
  assert.ok(!Number.isNaN(date.getTime()) && date.toISOString().startsWith(record.updated), id + ' has an invalid date');
  assert.match(record.baseline, /^[a-f0-9]{7,40}$/, id + ' needs the baseline commit SHA');
  if (record.reference !== undefined) {
    assert.match(record.reference, /^https:\/\/[^\s()<>]+$/, id + ' reference must be an HTTPS URL');
  }
  if (record.detail !== undefined) {
    assert.ok(typeof record.detail === 'string' && basename(record.detail) === record.detail &&
      record.detail.startsWith(id + '-') && record.detail.endsWith('.md') && existsSync(resolve(tasks, record.detail)),
    id + ' detail must name an existing Markdown file for this task');
  }
  if (record.decisions !== undefined) {
    assert.ok(Array.isArray(record.decisions) && record.decisions.every(decision => decisions.has(decision)),
      id + ' references a missing decision');
  }
}

export function readTasks() {
  const decisions = new Set([...readFileSync(resolve(docs, 'decisions.md'), 'utf8')
    .matchAll(/^### (D-\d{3,})$/gm)].map(match => match[1]));
  const records = new Map();
  for (const filename of readdirSync(tasks).filter(name => name.endsWith('.json'))) {
    const id = basename(filename, '.json');
    const record = JSON.parse(readFileSync(resolve(tasks, filename), 'utf8'));
    validate(id, record, decisions);
    records.set(id, record);
  }
  return { decisions, records };
}

const cell = value => value.replaceAll('|', '\\|');

function taskTable(records, links) {
  const rows = [...records].sort(([a, first], [b, second]) => second.updated.localeCompare(first.updated) || a.localeCompare(b, 'en', { numeric: true }));
  const heading = '| 任务 | 状态 | 更新日期 | 验证 | 下一步 |';
  const alignment = '| --- | --- | --- | --- | --- |';
  const body = rows.map(([id, task]) => {
    const subject = cell(id + ' ' + task.title);
    const label = links ? '[' + subject + '](tasks/' + (task.detail ?? id + '.json') + ')' : subject;
    const verification = cell(task.verification) + (task.reference ? ' [证据](' + task.reference + ')' : '');
    return '| ' + [label, statuses[task.status], task.updated, verification, cell(task.next)].join(' | ') + ' |';
  });
  return ['## 任务索引', '', heading, alignment, ...body].join('\n');
}

export function renderProgress(source, records) {
  const opening = source.indexOf(start);
  const closing = source.indexOf(end);
  assert.ok(opening !== -1 && closing > opening && opening === source.lastIndexOf(start) &&
    closing === source.lastIndexOf(end), 'progress.md needs one pair of task index markers');
  return source.slice(0, opening + start.length) + '\n\n' + taskTable(records, true) +
    '\n\n' + source.slice(closing);
}

function checkLinks() {
  const markdown = new Set(git('ls-files', '-z', '--cached', '--others', '--exclude-standard', '--',
    'docs', 'AGENTS.md', 'DISTRIBUTION.md', 'THIRD-PARTY-NOTICES.md', 'src-tauri/tests/fixtures/README.md')
    .split('\0').filter(path => path.endsWith('.md') && existsSync(resolve(root, path))));
  const broken = [];
  for (const path of markdown) {
    const source = readFileSync(resolve(root, path), 'utf8')
      .replace(/^ {0,3}(```+|~~~+)[^\n]*\n[\s\S]*?^ {0,3}\1[ \t]*$/gm, '');
    for (const match of source.matchAll(/\]\((?:<([^>]+)>|([^\s)]+))/g)) {
      const target = match[1] ?? match[2];
      if (/^(?:[a-z][a-z\d+.-]*:|#|\/)/i.test(target)) continue;
      const filename = decodeURIComponent(target.split(/[?#]/, 1)[0]);
      if (!filename || isAbsolute(filename)) continue;
      const absolute = resolve(root, dirname(path), filename);
      const fromRoot = relative(root, absolute);
      if (fromRoot === '..' || fromRoot.startsWith('..' + sep) || !existsSync(absolute)) {
        broken.push(path + ' → ' + target);
      }
    }
  }
  assert.equal(broken.length, 0, 'Broken repository links:\n' + broken.join('\n'));
  return markdown.size;
}

function main() {
  const [command, id, ...extra] = process.argv.slice(2);
  const { decisions, records } = readTasks();
  const source = readFileSync(progress, 'utf8');
  if (command === 'record') {
    assert.match(id ?? '', taskId, 'Usage: project-memory.mjs record T-001 < update.json');
    assert.equal(extra.length, 0, 'Provide a single task ID');
    const patch = JSON.parse(readFileSync(0, 'utf8'));
    assert.ok(patch && typeof patch === 'object' && !Array.isArray(patch), 'Task update must be a JSON object');
    const previous = records.get(id);
    const updated = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', dateStyle: 'short' }).format(new Date());
    const record = { baseline: previous?.baseline ?? git('rev-parse', '--short=12', 'HEAD').trim(), ...previous, updated, ...patch };
    validate(id, record, decisions);
    records.set(id, record);
    const index = renderProgress(source, records);
    writeFileSync(resolve(tasks, id + '.json'), JSON.stringify(record, null, 2) + '\n');
    writeFileSync(progress, index);
    console.log('Recorded ' + id + ' and regenerated docs/progress.md');
    return;
  }
  assert.equal(id, undefined, 'Usage: project-memory.mjs check|render|summary');
  if (command === 'summary') {
    console.log(taskTable(records, false));
    return;
  }
  const index = renderProgress(source, records);
  if (command === 'render') {
    writeFileSync(progress, index);
    console.log('Regenerated docs/progress.md');
  } else if (command === 'check') {
    assert.equal(source, index, 'Task index is stale. Run node scripts/project-memory.mjs render');
    console.log('Verified ' + records.size + ' task records, the task index and links in ' + checkLinks() + ' Markdown files.');
  } else {
    throw new Error('Usage: project-memory.mjs record T-001|check|render|summary');
  }
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
