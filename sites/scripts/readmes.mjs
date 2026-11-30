import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {copy,locales,features,siteUrl,repoUrl,macReleaseUrl,windowsAndroidReleaseUrl} from '../src/catalogue.mjs';
const root=resolve(import.meta.dirname,'../..');
const files={en:'README.md',zh:'README.zh-CN.md',ja:'README.ja.md',de:'README.de.md'};
for(const locale of locales){const c=copy[locale],r=c.readme;
 const md=`<p align="center"><img src="sites/public/lexicue-icon.png" width="88" alt="LexiCue"></p>
<h1 align="center">LexiCue</h1>
<p align="center"><strong>${c.tag}</strong></p>
<p align="center">${locales.map(l=>`<a href="${files[l]}">${{en:'English',zh:'简体中文',ja:'日本語',de:'Deutsch'}[l]}</a>`).join(' · ')}</p>

<p align="center">
  <a href="${repoUrl}/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/skylar-deepmind/LexiCue?style=flat-square&color=2563eb"></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-2563eb?style=flat-square"></a>
  <a href="${repoUrl}/actions/workflows/ci.yml"><img alt="CI status" src="${repoUrl}/actions/workflows/ci.yml/badge.svg"></a>
  <a href="${repoUrl}/releases"><img alt="macOS, Windows, Android" src="https://img.shields.io/badge/platforms-macOS%20%7C%20Windows%20%7C%20Android-526177?style=flat-square"></a>
  <a href="${siteUrl}${locale==='en'?'':locale+'/'}#feature-languages"><img alt="Interface: English, Japanese, German, Chinese" src="https://img.shields.io/badge/interface-EN%20%7C%20JA%20%7C%20DE%20%7C%20ZH-526177?style=flat-square"></a>
</p>

<p align="center"><a href="${siteUrl}${locale==='en'?'':locale+'/'}download/"><strong>${c.download}</strong></a> · <a href="${siteUrl}${locale==='en'?'':locale+'/'}experience/">${c.features}</a> · <a href="DISTRIBUTION.md">${c.installGuide}</a></p>

[![${c.titles[0]}](sites/public/media/current/${locale}/materials-ocean-desktop.webp)](${siteUrl}${locale==='en'?'':locale+'/'})

## ${r.heading}

${c.intro}

> ${c.releaseNote}

## ${r.quick}

${c.steps.map((s,i)=>`${i+1}. **${s}** — ${c.stepDescriptions[i]}`).join('\n')}

## ${r.demos}

${['lookup','saved','recall'].map((scene,i)=>`### ${r.demoLinks[i]}\n\n[![${r.demoLinks[i]}](sites/public/media/current/${locale}/${scene}-ocean-desktop.webp)](${siteUrl}${locale==='en'?'':locale+'/'}guide/${['reading','vocabulary','review'][i]}/)\n\n${c.descriptions[[1,3,4][i]]}`).join('\n\n')}

> ${r.limitations}

## ${r.all}

${features.map(f=>`- **[${c.titles[f.index]}](${siteUrl}${locale==='en'?'':locale+'/'}guide/${({import:'files',lookup:'reading',phrases:'reading',collect:'vocabulary',review:'review',progress:'insights',baseline:'files',languages:'settings',privacy:'faq',sync:'settings'})[f.id]}/)** — ${c.descriptions[f.index]}`).join('\n')}

## ${r.install}

${c.installBody}

[**macOS v0.4.7**](${macReleaseUrl}) · [**Windows / Android v0.4.5**](${windowsAndroidReleaseUrl})

${c.installNote} [${c.installGuide}](DISTRIBUTION.md).


## ${r.privacy}

${c.privacyBody}

## ${r.support}

${locale==='zh'?'':`[${c.support} — Patreon](https://www.patreon.com/16942122/join) · `}[爱发电 / Aifadian](https://www.ifdian.net/a/skylar-lexicue) · [GitHub Star](${repoUrl})

## ${r.development}

Node.js 22.12+ · Rust · CMake 3.22+ · C++17.

\`\`\`sh
npm ci
npm run tauri dev
npm run build
npm test
cd src-tauri && cargo test
\`\`\`

[Marketing / README / Website / Video](sites/README.md)

## ${r.license}

[MIT](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.md) · [Dictionary packs](DICTIONARY_PACK.md)
`;
 await writeFile(resolve(root,files[locale]),md);
}console.log('Updated four localized READMEs.');
