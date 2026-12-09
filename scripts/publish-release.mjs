import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');

export function releaseRequest(sha, version) {
  assert.match(sha ?? '', /^[a-f0-9]{40}$/, 'Supply the full source commit SHA');
  assert.match(version ?? '', /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/, 'Supply the exact stable app version');
  return { sha, version, tag: `v${version}` };
}

export function checkSource(run, { repository, sha }) {
  assert.equal(run.repository.full_name, repository, 'Wrong repository');
  assert.equal(run.head_repository.full_name, repository, 'Fork builds cannot be published');
  assert.equal(run.path, '.github/workflows/build-installers.yml', 'Wrong source workflow');
  assert.equal(run.event, 'workflow_dispatch', 'Wrong source trigger');
  assert.equal(run.head_branch, 'main', 'Source run must come from main');
  assert.equal(run.head_sha, sha, 'Source run does not match the requested SHA');
  assert.equal(run.conclusion, 'success', 'Source build did not pass');
}

function filesFor(version) {
  const exe = `LexiCue_${version}_x64-setup.exe`;
  const apk = `LexiCue_${version}_universal.apk`;
  return { exe, sig: exe + '.sig', apk, checksum: apk + '.sha256' };
}

function run(executable, args) {
  const result = spawnSync(executable, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(`${executable} ${args[0]} failed: ${result.stderr.trim() || result.status}`);
  return result.stdout.trim();
}

const gh = (...args) => run('gh', args);
const api = (...args) => JSON.parse(gh('api', ...args));

function verifyWindows(installer, signature, publicKey, temporary) {
  const keyPath = join(temporary, 'release-updater.pub');
  const signaturePath = join(temporary, 'release-updater.minisig');
  for (const [path, encoded] of [[keyPath, publicKey], [signaturePath, signature]]) {
    const decoded = Buffer.from(encoded, 'base64');
    assert.equal(decoded.toString('base64'), encoded, 'Expected canonical base64 updater metadata');
    writeFileSync(path, decoded);
  }
  run('minisign', ['-Vm', installer, '-x', signaturePath, '-p', keyPath]);
}

export function stageRelease(request, config, paths, repositoryUrl, verifySignature) {
  assert.equal(config.version, request.version, 'Source version differs from requested release');
  assert.equal(config.identifier, 'com.lexicue.app', 'Source app identifier differs from LexiCue');
  const { exe, sig, apk, checksum } = filesFor(request.version);
  const signature = readFileSync(join(paths.windows, sig), 'utf8').trim();
  verifySignature(join(paths.windows, exe), signature, config.plugins.updater.pubkey);

  const apkBytes = readFileSync(join(paths.android, apk));
  assert.ok(apkBytes.length, 'Android installer is empty');
  assert.equal(readFileSync(join(paths.android, checksum), 'utf8').trim(),
    `${sha256(apkBytes)}  ${apk}`, 'Android checksum does not match the signed build');

  const directory = join(paths.staged, 'assets');
  mkdirSync(directory, { recursive: true });
  for (const name of [exe, sig]) copyFileSync(join(paths.windows, name), join(directory, name));
  for (const name of [apk, checksum]) copyFileSync(join(paths.android, name), join(directory, name));
  writeJson(join(directory, 'latest.json'), {
    version: request.version,
    platforms: {
      'windows-x86_64': {
        signature,
        url: `${repositoryUrl}/releases/download/${request.tag}/${exe}`,
      },
    },
  });
  const assets = [exe, sig, apk, checksum, 'latest.json'].map(name => ({
    name, digest: `sha256:${sha256(readFileSync(join(directory, name)))}`,
  }));
  writeJson(join(paths.staged, 'release-plan.json'), { ...request, assets });
}

function loadStaged(request, staged) {
  const plan = json(join(staged, 'release-plan.json'));
  for (const key of ['sha', 'version', 'tag']) assert.equal(plan[key], request[key], 'Staged release differs from dispatch');
  const directory = join(staged, 'assets');
  const expected = [...Object.values(filesFor(request.version)), 'latest.json'].sort();
  assert.deepEqual(plan.assets.map(asset => asset.name).sort(), expected, 'Unexpected release plan assets');
  assert.deepEqual(readdirSync(directory).sort(), expected, 'Unexpected staged files');
  for (const { name, digest } of plan.assets) {
    assert.equal(`sha256:${sha256(readFileSync(join(directory, name)))}`, digest, `Staged bytes changed: ${name}`);
  }
  return { ...plan, directory };
}

function verifyRelease(release, plan, draft, tagSha) {
  assert.equal(release.tag_name, plan.tag, 'Wrong GitHub Release tag');
  assert.equal(release.draft, draft, draft ? 'Release is already public' : 'Release is still a draft');
  assert.equal(release.prerelease, false, 'Unexpected prerelease');
  if (tagSha) assert.equal(tagSha, plan.sha, 'Existing tag points to a different commit');
  else {
    assert.ok(draft, 'Published release has no tag');
    assert.equal(release.target_commitish, plan.sha, 'Draft targets a different commit');
  }
  const uploaded = release.assets.map(asset => {
    assert.equal(asset.state, 'uploaded', `Asset is incomplete: ${asset.name}`);
    return { name: asset.name, digest: asset.digest };
  });
  const byName = (left, right) => left.name.localeCompare(right.name);
  assert.deepEqual(uploaded.sort(byName), [...plan.assets].sort(byName),
    'Existing draft assets differ from verified files. Inspect the draft before retrying');
}

export function applyRelease(plan, mode, remote) {
  assert.ok(mode === 'draft' || mode === 'publish', 'A write requires an explicit draft or publish mode');
  const tagSha = remote.tagSha(plan.tag);
  if (tagSha) assert.equal(tagSha, plan.sha, 'Existing tag points to a different commit');

  let release = remote.find(plan.tag);
  if (!release) release = remote.createDraft(plan);
  verifyRelease(release, plan, true, remote.tagSha(plan.tag));
  if (mode === 'draft') return release;

  const previousLatest = remote.latest();
  const published = remote.publishDraft(release.id, plan);
  verifyRelease(published, plan, false, remote.tagSha(plan.tag));
  if (previousLatest && remote.latest()?.id === published.id) {
    remote.markLatest(previousLatest.tag_name);
    assert.equal(remote.latest()?.id, previousLatest.id, 'Could not preserve the previous Latest release');
  }
  return published;
}

function releaseRemote(repository, repositoryUrl) {
  const releases = `repos/${repository}/releases`;
  return {
    tagSha(tag) {
      const ref = `refs/tags/${tag}`;
      const rows = run('git', ['ls-remote', repositoryUrl, ref, ref + '^{}']);
      const refs = new Map(rows.split('\n').filter(Boolean).map(row => row.split('\t').reverse()));
      return refs.get(ref + '^{}') || refs.get(ref);
    },
    find(tag) {
      const matches = api('--paginate', '--slurp', `${releases}?per_page=100`)
        .flat().filter(release => release.tag_name === tag);
      assert.ok(matches.length <= 1, 'Multiple releases match this tag');
      return matches[0];
    },
    createDraft(plan) {
      gh('release', 'create', plan.tag, '--repo', repository, '--target', plan.sha,
        '--draft', '--title', `LexiCue ${plan.version} for Windows and Android`, '--generate-notes',
        ...plan.assets.map(asset => join(plan.directory, asset.name)));
      const draft = this.find(plan.tag);
      assert.ok(draft, 'Created draft cannot be read back');
      return draft;
    },
    latest() {
      try {
        return api(`${releases}/latest`);
      } catch (error) {
        if (!error.message.includes('HTTP 404')) throw error;
        return undefined;
      }
    },
    publishDraft(id, plan) {
      // Stable macOS clients use the shared latest endpoint. This platform
      // release does not contain their signed updater archives.
      return api('--method', 'PATCH', `${releases}/${id}`,
        '-f', `tag_name=${plan.tag}`, '-f', `target_commitish=${plan.sha}`,
        '-F', 'draft=false', '-f', 'make_latest=false');
    },
    markLatest(tag) {
      gh('release', 'edit', tag, '--repo', repository, '--latest');
    },
  };
}

function main(command, env) {
  const request = releaseRequest(env.RELEASE_SHA, env.RELEASE_VERSION);
  const repository = env.GITHUB_REPOSITORY;
  assert.match(repository ?? '', /^[\w.-]+\/[\w.-]+$/, 'Expected an Actions repository');
  assert.equal(env.GITHUB_REF, 'refs/heads/main', 'Run the release workflow from main');
  assert.ok(env.RUNNER_TEMP, 'Expected an Actions temporary directory');
  const repositoryUrl = `${env.GITHUB_SERVER_URL}/${repository}`;
  const prefix = `repos/${repository}`;
  const configPath = join(env.RUNNER_TEMP, 'release-source.json');
  const paths = {
    staged: join(env.RUNNER_TEMP, 'release-staged'),
    windows: join(env.RUNNER_TEMP, 'release-windows'),
    android: join(env.RUNNER_TEMP, 'release-android'),
  };

  if (command === 'source') {
    assert.match(env.BUILD_RUN ?? '', /^[1-9]\d*$/, 'Supply a numeric build run ID');
    checkSource(api(`${prefix}/actions/runs/${env.BUILD_RUN}`), { ...request, repository });
    const comparison = api(`${prefix}/compare/${request.sha}...main`);
    assert.equal(comparison.merge_base_commit.sha, request.sha, 'Build commit is no longer on main');
    const config = api(`${prefix}/contents/src-tauri/tauri.conf.json?ref=${request.sha}`);
    writeFileSync(configPath, Buffer.from(config.content, 'base64'));
    assert.equal(json(configPath).version, request.version, 'Source version differs from requested release');
    console.log(`Verified build run ${env.BUILD_RUN}, source ${request.sha}, ${request.tag}`);
  } else if (command === 'stage') {
    stageRelease(request, json(configPath), paths, repositoryUrl,
      (installer, signature, key) => verifyWindows(installer, signature, key, env.RUNNER_TEMP));
    console.log(`Verified installer bytes and updater feed for ${request.tag} at ${request.sha}`);
  } else if (command === 'write') {
    const plan = loadStaged(request, paths.staged);
    const release = applyRelease(plan, env.RELEASE_MODE, releaseRemote(repository, repositoryUrl));
    console.log(`${release.draft ? 'Verified draft' : 'Verified public release'}: ${release.html_url}`);
  } else throw Error('Expected source, stage, or write');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv[2], process.env);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
