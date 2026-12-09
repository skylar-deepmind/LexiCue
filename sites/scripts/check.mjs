import {experienceCopy,guides} from '../src/experience-copy.mjs';
import {manualContent} from '../src/manual-content.mjs';
import {manualCopy} from '../src/manual-copy.mjs';
import {homeCopy} from '../src/home-copy.mjs';
import assert from 'node:assert/strict';
import {readFile,stat,access,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {prepareVideoFixture} from './video-fixture.mjs';
import {screenshotPath,screenshotScenes} from '../src/current-copy.mjs';
import {copy,locales,features,horizontalTimeline,verticalTimeline,siteUrl} from '../src/catalogue.mjs';
import {homeCopy as landingCopy,sceneCopy} from '../public/landing/home-locales.mjs';
import {utilityCopy} from '../public/landing/utility-locales.mjs';
import {downloads} from './site-downloads.mjs';
const site=resolve(import.meta.dirname,'..'),root=resolve(site,'..'),output=resolve(site,'dist');let checks=0;
const check=(condition,label)=>{assert.ok(condition,label);checks++;};
const publicEntries=['index.html','download','experience','guide','support','_marketing','_demo','landing','media','lexicue-icon.png','robots.txt','sitemap.xml',...locales.filter(locale=>locale!=='en')];
const readmeMedia='media/readme';
const readmeCapture=JSON.parse(await readFile(resolve(site,'public',readmeMedia,'manifest.json'),'utf8'));
const readmeShots=['materials-desktop','import-desktop','lookup-desktop','saved-desktop','recall-desktop','lookup-mobile'];
check(/^[a-f0-9]{40}$/.test(readmeCapture.source),'README screenshots pin the source commit');
assert.deepEqual(readmeCapture.images.map(image=>image.path).sort(),locales.flatMap(locale=>readmeShots.map(shot=>`${locale}/${shot}.webp`)).sort(),'all localized README screenshots in manifest');
assert.deepEqual((await readdir(output)).sort(),publicEntries.sort(),'Pages artifact contains only website output');
checks++;
// The video adapter and semantic theme tokens are generated, ignored build inputs.
// Prepare them here so a clean checkout can run the same TypeScript check as a developer machine.
await prepareVideoFixture();
function keys(value,prefix=''){return Object.entries(value).flatMap(([k,v])=>v&&typeof v==='object'&&!Array.isArray(v)?keys(v,prefix+k+'.'):[prefix+k]);}
assert.deepEqual(Object.keys(landingCopy).sort(),['de','en','es','fr','ja','pt','zh-Hans','zh-Hant']);
for(const locale of Object.keys(landingCopy)){
 check(JSON.stringify(keys(landingCopy[locale]).filter(key=>key!=='compactScript').sort())===JSON.stringify(keys(landingCopy.en).sort()),'landing translations '+locale);
 check(JSON.stringify(keys(utilityCopy[locale]).sort())===JSON.stringify(keys(utilityCopy.en).sort()),'utility translations '+locale);
 check(sceneCopy[locale].descriptions.length===landingCopy[locale].features.length,'feature scene descriptions '+locale);
}
for(const locale of locales){
 check(JSON.stringify(Object.keys(manualCopy[locale]).sort())===JSON.stringify(Object.keys(manualCopy.en).sort()),`manual translations ${locale}`);check(Object.values(manualCopy[locale].descriptions).every(v=>v.trim()),`manual descriptions ${locale}`);
 check(JSON.stringify(Object.keys(homeCopy[locale]).sort())===JSON.stringify(Object.keys(homeCopy.en).sort()),`homepage translations ${locale}`);
 check(Object.values(homeCopy[locale]).every(v=>typeof v==='string'&&v.trim()),`homepage translation values ${locale}`);
 check(JSON.stringify(keys(experienceCopy[locale]).sort())===JSON.stringify(keys(experienceCopy.en).sort()),`experience translations ${locale}`);
 for(const chapter of guides[locale]){
  const manual=await readFile(resolve(output,`${locale==='en'?'':locale+'/'}guide/${chapter.id}/index.html`),'utf8');check(manual.includes(`<h1>${chapter.title}</h1>`),`static manual ${locale}/${chapter.id}`);check(manual.includes(manualCopy[locale].descriptions[chapter.id]),'chapter intro');
  check(manual.includes('download/')&&manual.includes('support/')&&manual.includes('guide/quick-start/'),'public navigation has separate destinations');check(!manual.includes('manual-animation')&&!manual.includes('?demo='),'standard docs without demo CTA');
  const content=manualContent[locale][chapter.id];check(JSON.stringify(content.sections.map(s=>s.id))===JSON.stringify(manualContent.en[chapter.id].sections.map(s=>s.id)),'shared translated section IDs');
  for(const section of content.sections){check(section.title.trim()&&manual.includes(`id="${section.id}"`),'translated static section');check(section.body.every(p=>p.trim())&&section.steps.every(p=>p.trim()),'nonempty translated text');if(section.image){const scene={files:'materials',reading:'lookup',vocabulary:'saved',review:'recall',settings:'settings'}[section.image];for(const theme of ['ocean','midnight'])for(const device of ['desktop','mobile']){await access(resolve(output,screenshotPath(locale,scene,theme,device)));checks++;}}for(const target of section.related||[]){const [id,anchor]=target.split('#');check(manualContent[locale][id]&&(!anchor||manualContent[locale][id].sections.some(s=>s.id===anchor)),'related chapter/section exists');}}
  check(!manual.includes('sync recovery code')&&!manual.includes('同步恢复码'),'no obsolete sync recovery-code instructions');
  for(const match of manual.matchAll(/(?:src|href)="([^"]+)"/g)){if(/^(?:https?:|#|data:)/.test(match[1])||match[1].includes('?'))continue;await access(resolve(output,`${locale==='en'?'':locale+'/'}guide/${chapter.id}/`,match[1].split('#')[0]));checks++;}
 }
 check(JSON.stringify(keys(copy[locale]).sort())===JSON.stringify(keys(copy.en).sort()),`translation keys ${locale}`);
 check(copy[locale].titles.length===features.length&&copy[locale].descriptions.length===features.length,`translated feature count ${locale}`);
 check(['PDF','DOCX','EPUB','Markdown','TXT','SRT','VTT','ZIP'].every(format=>copy[locale].descriptions[0].includes(format)),'all currently supported file formats');
 const readme=await readFile(resolve(root,locale==='en'?'README.md':`README.${locale==='zh'?'zh-CN':locale}.md`),'utf8');
 check(readme.includes('SRT'),'README retains the subtitle workflow alongside supported document formats');
 check(readme.includes(`/commit/${readmeCapture.source}`),'README links the screenshot revision');
 const downloadPage=siteUrl+(locale==='en'?'':locale+'/')+'download/';
 check(['macos','windows-android'].every(platform=>readme.includes(`](${downloadPage}#${platform})`)),'README uses stable localized platform links');
 for(const shot of readmeShots){const path=`${readmeMedia}/${locale}/${shot}.webp`;check(readme.includes(`sites/public/${path}`),'README uses its localized '+shot+' screenshot');await access(resolve(output,path));}
 for(const match of readme.matchAll(/\]\((?!https?:)([^)]+)\)/g)){await access(resolve(root,match[1]));checks++;}
 for(const id of ['hero','lookup','phrases','review'])check((await stat(resolve(output,`media/demo/${id}.gif`))).size<3*1024*1024,`shared GIF under 3 MiB: ${id}`);
 const html=await readFile(resolve(output,locale==='en'?'index.html':`${locale}/index.html`),'utf8');
 const schema=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
 check(schema.softwareVersion===JSON.parse(await readFile(resolve(root,'package.json'),'utf8')).version+' (main, unreleased)',`source version distinct from public release ${locale}`);
 const download=await readFile(resolve(output,`${locale==='en'?'':locale+'/'}download/index.html`),'utf8');
 const experience=await readFile(resolve(output,`${locale==='en'?'':locale+'/'}experience/index.html`),'utf8');
 const support=await readFile(resolve(output,`${locale==='en'?'':locale+'/'}support/index.html`),'utf8');
 const translated=locale==='zh'?'zh-Hans':locale;
 check(readme.includes(copy[locale].releaseNote),'release distinction in README');
 check(download.includes(utilityCopy[translated].downloadNote)&&[...download.matchAll(/\.dmg"/g)].length===2,'Mac downloads and beta availability');
 check([downloads.apple,downloads.intel,downloads.windows,downloads.android].every(url=>download.includes(`href="${url}"`)),'all published installers are linked');
 check(html.includes('lv-motion-devices')&&html.includes('lv-flow')&&!html.includes('<iframe'),'landing uses dual-device playback and separate features');
 check(html.includes(landingCopy[translated].headline[0])&&html.includes('experience/'),'localized hero and online experience link');
 check(experience.includes('<iframe')&&experience.includes('class="lv-workspace"'),'separate online experience embeds the live app');
 check(!download.includes('<iframe')&&!support.includes('<iframe'),'download and support pages have their own purpose');
 check(support.includes('https://www.ifdian.net/a/skylar-lexicue')&&(locale==='zh'||support.includes('https://www.patreon.com/16942122/join')),'support destinations retained');
 for(const [name,page] of [['home',html],['download',download],['experience',experience],['support',support]])for(const match of page.matchAll(/(?:src|href|poster|data-source)="([^"]+)"/g)){if(/^(?:https?:|#|data:)/.test(match[1]))continue;const file=match[1].split(/[?#]/)[0];check(!file.startsWith('/'),'asset or link is relative under the project URL');await access(resolve(output,`${locale==='en'?'':locale+'/'}${name==='home'?'':name+'/'}`,file));checks++;}
 check(!readme.includes('sites/public/media/demo/'),'no obsolete README GIF');
 check(html.includes(screenshotPath(locale,'reading','ocean')),'current product in social preview');
 check(JSON.stringify(schema.featureList)===JSON.stringify(copy[locale].titles),'source capability metadata remains localized');
 for(const scene of screenshotScenes)for(const theme of ['ocean','midnight'])for(const device of ['desktop','mobile']){await access(resolve(output,screenshotPath(locale,scene,theme,device)));checks++;}
 if(locale!=='zh')check(readme.includes('https://www.patreon.com/16942122/join'),'localized membership link retained');
 check(!html.includes('Ollama')&&!readme.includes('无需安装'),`no obsolete claims ${locale}`);
}
for(const [timeline,duration] of [[horizontalTimeline,90],[verticalTimeline,30]]){check(timeline[0].start===0,'timeline begins at zero');for(let n=1;n<timeline.length;n++)check(timeline[n].start===timeline[n-1].end,'no timeline gaps');check(timeline.at(-1).end===duration,`timeline duration ${duration}`);}
const typecheck=spawnSync(resolve(site,'node_modules/.bin/tsc'),['--noEmit'],{cwd:site,stdio:'inherit'});check(typecheck.status===0,'marketing TypeScript');
console.log(`${checks} marketing content and type checks passed.`);
