import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const project = join(root, 'src-tauri/gen/android');
if (!existsSync(join(project, 'app/build.gradle.kts'))) {
  throw new Error('Generate the Android project first: npx tauri android init --ci --skip-targets-install');
}
for (const [source, destination] of [
  ['MainActivity.kt', 'com/lexicue/app/MainActivity.kt'],
  ['YoutubeCaptionPlugin.kt', 'com/lexicue/app/YoutubeCaptionPlugin.kt'],
  ['Keyring.kt', 'io/crates/keyring/Keyring.kt'],
]) {
  const target = join(project, 'app/src/main/java', destination);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(root, 'src-tauri/android-template', source), target);
}
// The Tauri project is generated per checkout. Keep the association in the
// template and refresh only that marked block to preserve local build settings.
const manifestPath = join(project, 'app/src/main/AndroidManifest.xml');
const openFilter = readFileSync(join(root, 'src-tauri/android-template/document-intent.xml'), 'utf8').trimEnd();
const manifest = readFileSync(manifestPath, 'utf8')
  .replace(/^ +<!-- LexiCue document import -->[\s\S]*?<!-- End LexiCue document import -->\r?\n/m, '');
const mainActivity = /(<activity\b(?=[^>]*\bandroid:name="(?:\.MainActivity|com\.lexicue\.app\.MainActivity)")[^>]*>[\s\S]*?)(^[ \t]*<\/activity>)/m;
if (!mainActivity.test(manifest)) throw new Error('Cannot find the Android main activity');
writeFileSync(manifestPath, manifest.replace(mainActivity, (_, body, end) => body + openFilter + '\n' + end));

const icons = join(root, 'src-tauri/icons/android');
const resources = join(project, 'app/src/main/res');
cpSync(icons, resources, { recursive: true });
function verifyIcons(directory, relative = '') {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(relative, entry.name);
    if (entry.isDirectory()) verifyIcons(join(directory, entry.name), path);
    else if (!readFileSync(join(icons, path)).equals(readFileSync(join(resources, path)))) {
      throw new Error(`Android icon was not copied correctly: ${path}`);
    }
  }
}
verifyIcons(icons);
for (const icon of [
  'mipmap-anydpi-v26/ic_launcher.xml',
  'mipmap-xxxhdpi/ic_launcher.png',
  'mipmap-xxxhdpi/ic_launcher_foreground.png',
  'mipmap-xxxhdpi/ic_launcher_round.png',
]) {
  if (!existsSync(join(resources, icon))) throw new Error(`Required Android icon missing: ${icon}`);
}
console.log('Android activity, credential initialization, and launcher icons prepared and verified.');

const native = spawnSync(process.execPath, [join(root, 'scripts/prepare-gemma.mjs'), '--target', 'aarch64-linux-android'], { stdio: 'inherit' });
if (native.error || native.status !== 0) throw native.error || new Error('Android Gemma native preparation failed');
// Tauri resource copies do not remove assets from earlier builds.
rmSync(join(project, 'app/src/main/assets/resources/gemma-runtime'), { recursive: true, force: true });
const runtime = join(root, 'scripts/cache/gemma-native/runtime/aarch64-linux-android');
const jni = join(project, 'app/src/main/jniLibs/arm64-v8a');
mkdirSync(jni, { recursive: true });
for (const name of readdirSync(runtime).filter(name => name.endsWith('.so'))) copyFileSync(join(runtime, name), join(jni, name));
cpSync(runtime, join(project, 'app/src/main/assets/gemma-runtime'), { recursive: true, filter: path => !path.endsWith('.so') });

// QuickJS is a pinned static ARM64 PIE. Put it in Android's extracted native
// library directory so the app can launch it without executing writable files.
const quickjsVersion = 'v0.18.0';
const quickjsCache = join(root, 'scripts/cache/android-youtube', quickjsVersion);
mkdirSync(quickjsCache, { recursive: true });
const quickjsFiles = [
  ['qjs-linux-aarch64', `https://github.com/quickjs-ng/quickjs/releases/download/${quickjsVersion}/qjs-linux-aarch64`,
    '2c005c7171424a598d31c53c8dc4a0ae2e4958eb6fbb37908c885a307c78187c'],
  ['LICENSE-QuickJS', `https://raw.githubusercontent.com/quickjs-ng/quickjs/${quickjsVersion}/LICENSE`,
    '96f73f9d2a16c21a36b418f06073be26e7d6d5e7c1bc99756b21a4f2c74ef171'],
  ['COPYRIGHT-musl', 'https://git.musl-libc.org/cgit/musl/plain/COPYRIGHT?h=v1.2.6',
    'b870108ec5e7790e9f9919064f1b9421d62d5f9b0e6c230c6adf7ea2da62e97b'],
];
const releaseDigest = path => createHash('sha256').update(readFileSync(path)).digest('hex');
for (const [name, url, digest] of quickjsFiles) {
  const local = join(quickjsCache, name);
  if (!existsSync(local) || releaseDigest(local) !== digest) {
    const temporary = `${local}.download`;
    const download = spawnSync('curl', ['--fail', '--silent', '--show-error', '--location',
      '--retry', '2', '--max-time', '90', '--output', temporary, url], { stdio: 'inherit' });
    if (download.error || download.status !== 0 || releaseDigest(temporary) !== digest) {
      throw download.error || new Error(`Android YouTube dependency could not be verified: ${name}`);
    }
    copyFileSync(temporary, local);
    rmSync(temporary);
  }
}
copyFileSync(join(quickjsCache, 'qjs-linux-aarch64'), join(jni, 'liblexicue_qjs.so'));
const notices = join(project, 'app/src/main/assets/youtube-captions');
mkdirSync(notices, { recursive: true });
for (const name of ['LICENSE-QuickJS', 'COPYRIGHT-musl']) {
  copyFileSync(join(quickjsCache, name), join(notices, name));
}
const python = join(project, 'app/src/main/python');
mkdirSync(python, { recursive: true });
copyFileSync(join(root, 'src-tauri/android-template/youtube_captions.py'), join(python, 'youtube_captions.py'));
copyFileSync(join(root, 'src-tauri/android-template/youtube-requirements.txt'), join(project, 'app/youtube-requirements.txt'));

const settings = join(project, 'settings.gradle');
const settingsSource = readFileSync(settings, 'utf8');
if (!settingsSource.includes('pluginManagement')) {
  writeFileSync(settings, `pluginManagement {
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
${settingsSource}`);
}
const rootGradle = join(project, 'build.gradle.kts');
const rootSource = readFileSync(rootGradle, 'utf8');
if (!rootSource.includes('com.chaquo.python')) {
  if (!rootSource.includes('allprojects {')) throw new Error('Cannot configure the Android Python plugin');
  writeFileSync(rootGradle, rootSource.replace('allprojects {', `plugins {
    id("com.chaquo.python") version "17.2.0" apply false
}

allprojects {`));
}
const gradle = join(project, 'app/build.gradle.kts');
let gradleSource = readFileSync(gradle, 'utf8').replace(/minSdk\s*=\s*\d+/, 'minSdk = 28');
if (!gradleSource.includes('com.chaquo.python')) {
  if (!gradleSource.includes('id("rust")') || !gradleSource.includes('defaultConfig {')) {
    throw new Error('Cannot configure the Android YouTube runtime');
  }
  gradleSource = gradleSource
    .replace('id("rust")', 'id("rust")\n    id("com.chaquo.python")')
    .replace('defaultConfig {', `packaging.jniLibs.useLegacyPackaging = true
    packaging.jniLibs.keepDebugSymbols.add("**/liblexicue_qjs.so")
    defaultConfig {
        ndk.abiFilters += "arm64-v8a"`);
  gradleSource += `
chaquopy {
    defaultConfig {
        version = "3.12"
        buildPython("python3.12")
        pip {
            options("--require-hashes")
            install("-r", "youtube-requirements.txt")
        }
    }
}
`;
}
// LexiCue ships only arm64 on Android. Disable the unused Tauri ABI variants
// before Chaquopy validates their Python runtimes.
if (!gradleSource.includes('LexiCue arm64 YouTube variants')) {
  gradleSource += `
androidComponents {
    // LexiCue arm64 YouTube variants
    beforeVariants { variant ->
        if (variant.productFlavors.any { it.second !in setOf("arm64", "universal") }) {
            variant.enable = false
        }
    }
}
`;
}
writeFileSync(gradle, gradleSource);
