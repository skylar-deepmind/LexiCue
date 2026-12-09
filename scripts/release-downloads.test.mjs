import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {latestDownloadNotes, resolveDownloads, selectDownloadTags} from './release-downloads.mjs';

const root = 'https://github.com/skylar-deepmind/LexiCue/releases/download/';
function release(tag, {draft = false, omit = '', prerelease = false} = {}) {
  const mac = tag.endsWith('-macos');
  const version = mac ? tag.slice(1, -6) : tag.slice(1);
  const names = mac ? [`LexiCue_${version}_aarch64.dmg`, `LexiCue_${version}_x64.dmg`]
    : [`LexiCue_${version}_x64-setup.exe`, `LexiCue_${version}_universal.apk`];
  return {
    tag_name: tag, draft, prerelease, published_at: '2026-12-09T02:00:00Z',
    assets: names.filter(name => !omit || !name.endsWith(omit)).map(name => ({
      name, state: 'uploaded', size: 100, browser_download_url: `${root}${tag}/${name}`,
    })),
  };
}

test('future releases replace their platform independently and drafts or partial uploads are ignored', () => {
  const malformed = release('v1.2.0');
  malformed.assets[0].browser_download_url = 'https://example.com/other.exe';
  const tags = selectDownloadTags([
    release('v0.4.7'), release('v0.4.7-macos'), release('v0.4.8-macos'),
    release('v0.4.9-macos', {draft: true}),
    release('v1.0.0', {omit: '.apk'}), release('v0.4.10', {prerelease: true}),
    release('v0.4.9'), malformed, {tag_name: 'dictionary-en-20261209'},
  ]);
  assert.deepEqual(tags, {mac: 'v0.4.8-macos', beta: 'v0.4.10'});
  const {apple, intel, windows, android} = resolveDownloads(tags);
  assert.equal(apple, root + 'v0.4.8-macos/LexiCue_0.4.8_aarch64.dmg');
  assert.equal(intel, root + 'v0.4.8-macos/LexiCue_0.4.8_x64.dmg');
  assert.equal(windows, root + 'v0.4.10/LexiCue_0.4.10_x64-setup.exe');
  assert.equal(android, root + 'v0.4.10/LexiCue_0.4.10_universal.apk');
});

test('the public download block is idempotent and preserves the rest of the release notes', () => {
  const tags = {mac: 'v0.4.7-macos', beta: 'v0.4.7'};
  const body = 'Original release notes\n\nBuilt and notarized for macOS.\n';
  const first = latestDownloadNotes(body, tags);
  const next = latestDownloadNotes(first, {...tags, beta: 'v0.4.8'});
  assert.equal(latestDownloadNotes(first, tags), first);
  assert.match(next, /LexiCue_0\.4\.8_universal\.apk/);
  assert.doesNotMatch(next, /LexiCue_0\.4\.7_universal\.apk/);
  assert.ok(next.endsWith(body));
  assert.throws(() => latestDownloadNotes('<!-- lexicue-downloads:start -->', tags), /Malformed/);
});

test('public promotion invokes site synchronization and draft or check modes do not', () => {
  const read = name => readFileSync(new URL(`../.github/workflows/${name}.yml`, import.meta.url), 'utf8');
  const [, downloads] = read('publish-release').split('\n  downloads:\n');
  assert.match(downloads, /needs: release/);
  assert.match(downloads, /inputs\.mode == 'publish'/);
  assert.doesNotMatch(downloads, /inputs\.mode == 'draft'|inputs\.mode == 'check'/);
  assert.match(downloads, /uses: \.\/\.github\/workflows\/marketing\.yml/);
  assert.match(read('marketing'), /uses: actions\/deploy-pages@v4[\s\S]+release-downloads\.mjs verify-live/);
});
