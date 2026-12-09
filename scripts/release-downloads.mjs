import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';

const repository = 'skylar-deepmind/LexiCue';
const repoUrl = `https://github.com/${repository}`;
const siteUrl = 'https://skylar-deepmind.github.io/LexiCue/';
const stableTag = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const markerStart = '<!-- lexicue-downloads:start -->';
const markerEnd = '<!-- lexicue-downloads:end -->';

export const fallbackDownloadTags = {mac: 'v0.4.7-macos', beta: 'v0.4.7'};

function installerNames(tag, platform) {
  const version = platform === 'mac' ? tag.slice(1, -6) : tag.slice(1);
  assert.match(`v${version}`, stableTag);
  if (platform === 'mac') {
    return [`LexiCue_${version}_aarch64.dmg`, `LexiCue_${version}_x64.dmg`];
  }
  return [`LexiCue_${version}_x64-setup.exe`, `LexiCue_${version}_universal.apk`];
}

function assetUrl(tag, name) {
  return `${repoUrl}/releases/download/${tag}/${name}`;
}

export function resolveDownloads(tags) {
  assert.match(tags.mac, /^v\d+\.\d+\.\d+-macos$/);
  assert.match(tags.beta, stableTag);
  const [apple, intel] = installerNames(tags.mac, 'mac').map(name => assetUrl(tags.mac, name));
  const [windows, android] = installerNames(tags.beta, 'beta').map(name => assetUrl(tags.beta, name));
  return {apple, intel, windows, android, macVersion: tags.mac.slice(1, -6), betaVersion: tags.beta.slice(1)};
}

export function selectDownloadTags(releases) {
  function latest(platform) {
    const eligible = releases.filter(release => {
      const tag = release.tag_name;
      const validTag = typeof tag === 'string' &&
        (platform === 'mac' ? tag.endsWith('-macos') && stableTag.test(tag.slice(0, -6)) : stableTag.test(tag));
      if (!validTag || release.draft || !release.published_at) return false;
      return installerNames(tag, platform).every(name => release.assets.some(asset =>
        asset.name === name && asset.state === 'uploaded' && asset.size > 0 &&
        asset.browser_download_url === assetUrl(tag, name)));
    });
    eligible.sort((left, right) => {
      const score = tag => tag.match(/\d+/g).map(Number);
      const [a, b, c] = score(left.tag_name);
      const [x, y, z] = score(right.tag_name);
      return x-a || y-b || z-c;
    });
    assert.ok(eligible.length, `No public release has both ${platform} installers`);
    return eligible[0].tag_name;
  }

  return {mac: latest('mac'), beta: latest('beta')};
}

export function latestDownloadNotes(body, tags) {
  const downloads = resolveDownloads(tags);
  const block = [
    markerStart,
    '## Downloads · 下载',
    '',
    `- **macOS ${downloads.macVersion}** · [Apple Silicon DMG](${downloads.apple}) · [Intel DMG](${downloads.intel})`,
    `- **Windows ${downloads.betaVersion} beta** · [x64 installer](${downloads.windows})`,
    `- **Android ${downloads.betaVersion} beta** · [arm64 APK](${downloads.android})`,
    '',
    `[Download page · 官网下载页](${siteUrl}zh/download/)`,
    markerEnd,
  ].join('\n');
  const start = body.indexOf(markerStart);
  const end = body.indexOf(markerEnd);
  if (start === -1 && end === -1) return `${block}\n\n${body}`;
  assert.ok(start >= 0 && end > start && body.lastIndexOf(markerStart) === start &&
    body.lastIndexOf(markerEnd) === end, 'Malformed download section in Latest release notes');
  return body.slice(0, start) + block + body.slice(end + markerEnd.length);
}

function api(args, input) {
  return JSON.parse(execFileSync('gh', ['api', ...args], {encoding: 'utf8', input}));
}

function publicTags() {
  const tags = selectDownloadTags(api(['--paginate', '--slurp', `repos/${repository}/releases?per_page=100`]).flat());
  const expected = process.env.LEXICUE_EXPECT_RELEASE;
  if (expected) assert.ok(Object.values(tags).includes(expected), `Published release ${expected} is not listed with both installers`);
  return tags;
}

async function verifyLive(tags) {
  const downloadUrls = Object.values(resolveDownloads(tags)).filter(value => value.startsWith('https://'));
  const path = `repos/${repository}/releases/latest`;
  const latest = api([path]);
  for (const url of downloadUrls) assert.ok(latest.body?.includes(url), `GitHub Latest is missing ${url}`);
  const localePaths = ['', 'zh/', 'ja/', 'de/'];
  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      await Promise.all([
        ...localePaths.map(async locale => {
          const url = `${siteUrl}${locale}download/`;
          const response = await fetch(url, {cache: 'no-store', signal: AbortSignal.timeout(12000)});
          assert.ok(response.ok, `${url} returned ${response.status}`);
          const html = await response.text();
          for (const asset of downloadUrls) assert.ok(html.includes(`href="${asset}"`), `${url} is missing ${asset}`);
        }),
        ...downloadUrls.map(async url => {
          const response = await fetch(url, {method: 'HEAD', signal: AbortSignal.timeout(12000)});
          assert.ok(response.ok, `${url} returned ${response.status}`);
        }),
      ]);
      console.log('Verified GitHub Latest, four live download pages, and all four public installer URLs.');
      return;
    } catch (error) {
      if (attempt === 11) throw error;
      await delay(10000);
    }
  }
}

async function main(mode) {
  if (mode === 'catalog') {
    console.log(JSON.stringify(publicTags()));
  } else if (mode === 'sync-latest') {
    const tags = publicTags();
    const path = `repos/${repository}/releases`;
    const release = api([`${path}/latest`]);
    const body = latestDownloadNotes(release.body ?? '', tags);
    const name = 'LexiCue downloads';
    if (body !== release.body || name !== release.name) {
      const update = {tag_name: release.tag_name, name, body};
      const updated = api(['--method', 'PATCH', `${path}/${release.id}`, '--input', '-'], JSON.stringify(update));
      assert.equal(updated.tag_name, release.tag_name);
      assert.equal(updated.body, body);
      assert.equal(api([`${path}/latest`]).id, release.id);
    }
    console.log(`Installer links verified on GitHub Latest (${release.tag_name}).`);
  } else if (mode === 'verify-live') {
    await verifyLive(JSON.parse(process.env.LEXICUE_PUBLIC_DOWNLOADS));
  } else {
    throw Error('Expected catalog, sync-latest, or verify-live.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv[2]);
}
