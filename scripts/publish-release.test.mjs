import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { applyRelease, checkSource, releaseRequest, stageRelease } from './publish-release.mjs';

const request = releaseRequest('a'.repeat(40), '0.4.7');
const repository = 'owner/LexiCue';

test('only a successful installer run from this repository and the exact main commit is eligible', () => {
  const run = {
    repository: { full_name: repository }, head_repository: { full_name: repository },
    path: '.github/workflows/build-installers.yml', event: 'workflow_dispatch',
    head_branch: 'main', head_sha: request.sha, conclusion: 'success',
  };
  checkSource(run, { ...request, repository });
  for (const overrides of [
    { path: '.github/workflows/ci.yml' }, { head_branch: 'codex/test' },
    { conclusion: 'failure' }, { head_sha: 'b'.repeat(40) },
    { head_repository: { full_name: 'fork/LexiCue' } }, { event: 'pull_request' },
  ]) assert.throws(() => checkSource({ ...run, ...overrides }, { ...request, repository }));
  assert.throws(() => releaseRequest('main', '0.4.7'));
  assert.throws(() => releaseRequest(request.sha, '0.4.7-rc.1'));
});

test('staging verifies exact package names and bytes and preserves the Windows updater feed', t => {
  const root = mkdtempSync(join(tmpdir(), 'lexicue-publish-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const paths = Object.fromEntries(['windows', 'android', 'staged'].map(name => [name, join(root, name)]));
  for (const path of Object.values(paths)) mkdirSync(path);
  const installer = join(paths.windows, 'LexiCue_0.4.7_x64-setup.exe');
  const apk = 'LexiCue_0.4.7_universal.apk';
  const digest = createHash('sha256').update('signed APK').digest('hex');
  writeFileSync(installer, 'signed installer');
  writeFileSync(installer + '.sig', 'signature\n');
  writeFileSync(join(paths.android, apk), 'signed APK');
  writeFileSync(join(paths.android, apk + '.sha256'), digest + '  ' + apk + '\n');
  const config = { version: request.version, identifier: 'com.lexicue.app', plugins: { updater: { pubkey: 'key' } } };
  const url = 'https://github.com/' + repository;
  let verified = 0;
  const verify = (...values) => { assert.deepEqual(values, [installer, 'signature', 'key']); verified++; };
  stageRelease(request, config, paths, url, verify);
  assert.equal(verified, 1);
  const feed = JSON.parse(readFileSync(join(paths.staged, 'assets/latest.json')));
  assert.deepEqual(feed, { version: '0.4.7', platforms: { 'windows-x86_64': {
    signature: 'signature', url: url + '/releases/download/v0.4.7/LexiCue_0.4.7_x64-setup.exe',
  } } });
  const plan = JSON.parse(readFileSync(join(paths.staged, 'release-plan.json')));
  assert.equal(plan.sha, request.sha);
  assert.equal(plan.assets.length, 5);
  assert.throws(() => stageRelease(request, config, paths, url, () => { throw Error('bad signature'); }), /bad signature/);
  writeFileSync(join(paths.android, apk), 'changed APK');
  assert.throws(() => stageRelease(request, config, paths, url, verify), /checksum/);
});

function scenario(existing, initialTag, latestAfterPublish) {
  const plan = { ...request, assets: [{ name: 'test.apk', digest: 'sha256:fixture' }] };
  const draft = { id: 4, tag_name: plan.tag, target_commitish: plan.sha, draft: true, prerelease: false,
    assets: plan.assets.map(asset => ({ state: 'uploaded', ...asset })) };
  const writes = [];
  let tag = initialTag;
  const macRelease = { id: 2, tag_name: 'v0.4.7-macos' };
  let latest = macRelease;
  const remote = {
    tagSha: () => tag,
    find: () => typeof existing === 'function' ? existing(draft) : existing,
    createDraft: input => { writes.push(['draft', input.sha]); return draft; },
    latest: () => latest,
    publishDraft: id => {
      writes.push(['publish', id]);
      tag = request.sha;
      const publicRelease = { ...draft, draft: false };
      latest = latestAfterPublish?.(publicRelease) ?? latest;
      return publicRelease;
    },
    markLatest: tagName => { writes.push(['markLatest', tagName]); latest = macRelease; },
  };
  return { plan, remote, writes };
}

test('draft creation is private and explicit publish reuses only a matching verified draft', () => {
  const fresh = scenario();
  assert.equal(applyRelease(fresh.plan, 'draft', fresh.remote).draft, true);
  assert.deepEqual(fresh.writes, [['draft', request.sha]]);
  const repeat = scenario(draft => draft);
  assert.equal(applyRelease(repeat.plan, 'draft', repeat.remote).draft, true);
  assert.deepEqual(repeat.writes, []);
  assert.equal(applyRelease(repeat.plan, 'publish', repeat.remote).draft, false);
  assert.deepEqual(repeat.writes, [['publish', 4]]);
});

test('publishing preserves the macOS updater release if GitHub changes Latest', () => {
  const autoPromotion = scenario(draft => draft, undefined, published => published);
  applyRelease(autoPromotion.plan, 'publish', autoPromotion.remote);
  assert.deepEqual(autoPromotion.writes, [['publish', 4], ['markLatest', 'v0.4.7-macos']]);

  const concurrent = scenario(draft => draft, undefined, () => ({ id: 3, tag_name: 'other-release' }));
  applyRelease(concurrent.plan, 'publish', concurrent.remote);
  assert.deepEqual(concurrent.writes, [['publish', 4]]);
});

test('public releases, mismatched drafts, tags, and check mode cannot call a write', () => {
  for (const [existing, tag, mode, message] of [
    [draft => ({ ...draft, draft: false }), request.sha, 'publish', /already public/],
    [draft => ({ ...draft, assets: [] }), undefined, 'publish', /assets differ/],
    [draft => ({ ...draft, target_commitish: 'main' }), undefined, 'draft', /different commit/],
    [undefined, 'b'.repeat(40), 'publish', /different commit/],
    [undefined, undefined, 'check', /explicit/],
  ]) {
    const { plan, remote, writes } = scenario(existing, tag);
    assert.throws(() => applyRelease(plan, mode, remote), message);
    assert.deepEqual(writes, []);
  }
});

test('installer workflow only writes artifacts, and check mode has no Release writer', () => {
  const build = readFileSync(new URL('../.github/workflows/build-installers.yml', import.meta.url), 'utf8');
  const publish = readFileSync(new URL('../.github/workflows/publish-release.yml', import.meta.url), 'utf8');
  assert.match(build, /^permissions:\n  contents: read$/m);
  assert.doesNotMatch(build, /contents: write|publish_release|gh release|tauri-apps\/tauri-action|tagName:|GITHUB_TOKEN:|GH_TOKEN:/);
  assert.match(build, /nsis\/\*\.exe\.sig/);
  assert.equal((build.match(/inputs\.platform == 'windows-android'/g) ?? []).length, 2);
  const [verify, writer] = publish.split('\n  release:\n');
  assert.match(verify, /default: check/);
  assert.doesNotMatch(verify, /contents: write|publish-release\.mjs write/);
  assert.match(writer, /needs: verify/);
  assert.match(writer, /github\.ref == 'refs\/heads\/main' && \(inputs\.mode == 'draft' \|\| inputs\.mode == 'publish'\)/);
  assert.match(writer, /contents: write/);
});
