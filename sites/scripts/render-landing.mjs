import {readFile} from 'node:fs/promises';
import {parseHTML} from 'linkedom';
import {localizePage} from '../public/landing/page-copy.mjs';
import {downloads} from './site-downloads.mjs';

const load = name => readFile(new URL(`../landing/${name}.html`, import.meta.url), 'utf8');
const [settings, home, download, experience] = await Promise.all(
  ['settings', 'home', 'download', 'experience'].map(load)
);
const templates = {home, download, experience};

export function renderLanding({page, locale, base, linkHome, metadata}) {
  const isHome = page === 'home';
  const entry = locale === 'zh' ? 'zh-Hans' : locale;
  const defaultLanguage = locale === 'en' ? '' : entry;
  const styles = ['home-video.css', 'home-scenes.css', isHome ? 'home-layout.css' : 'utility.css'];
  const header = `<div class="lv-site-header"><header class="lr-top lr-wrap">
    <a class="lr-brand" href="${linkHome}"><img src="${base}lexicue-icon.png" alt="" width="28" height="28">LexiCue</a>
    ${settings}
  </header></div>`;
  const content = templates[page].replaceAll('{{BASE}}', base).replaceAll('{{HOME}}', linkHome)
    .replace('{{APPLE_INSTALLER}}', downloads.apple).replace('{{INTEL_INSTALLER}}', downloads.intel)
    .replace('{{WINDOWS_INSTALLER}}', downloads.windows).replace('{{ANDROID_INSTALLER}}', downloads.android)
    .replaceAll('{{MAC_VERSION}}', downloads.macVersion).replaceAll('{{BETA_VERSION}}', downloads.betaVersion);
  const resources = `<footer class="lv-resources lr-wrap">
    <a href="${linkHome}guide/quick-start/" data-guide-link>User guide</a>
    <a href="${linkHome}support/" data-support-link>Support</a>
  </footer>`;
  const {document} = parseHTML(`<!doctype html><html lang="${entry}" data-route-language="${defaultLanguage}"><head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="description" content="">
    <meta name="lexicue-site-root" content="${base}">
    <title>LexiCue</title>
    <link rel="icon" href="${base}lexicue-icon.png">
    ${metadata}
    ${styles.map(file => `<link rel="stylesheet" href="${base}landing/${file}">`).join('\n    ')}
    <script type="module" src="${base}landing/home-settings.js"></script>
    ${isHome ? `<script src="${base}landing/home-video.js" defer></script>
    <script src="${base}landing/home-scenes.js" defer></script>` : ''}
  </head><body data-page="${page}">
    <div id="lexicue-homepage-feature-demos">
      ${isHome ? `<main class="lr-site">${header}${content}${resources}</main>`
        : `<div class="lr-site">${header}${content}</div>`}
    </div>
  </body></html>`);
  localizePage(document, entry);
  return document.toString() + '\n';
}
