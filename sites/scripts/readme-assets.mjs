import {spawnSync} from 'node:child_process';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import sharp from 'sharp';
import {locales} from '../src/catalogue.mjs';

const base = new URL(process.env.LEXICUE_STATIC_URL || 'http://127.0.0.1:4190/sites/dist/');
if (base.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(base.hostname) || !base.pathname.endsWith('/')) {
  throw Error('Use the local static build URL with a trailing slash.');
}

const output = resolve(import.meta.dirname, '../public/media/readme');
const temp = await mkdtemp(resolve(tmpdir(), 'lexicue-readme-assets-'));
const article = resolve(temp, 'An Evening Ferry.txt');
await writeFile(article, 'When the ferry finally arrived, we made time to walk along the harbor.\nEvening light softened the colors of the boats.\nWe stopped by the pier before heading home.\n');

function ego(source) {
  const result = spawnSync('ego-browser', ['nodejs'], {input: source, encoding: 'utf8', timeout: 120000});
  for (const log of [result.stdout, result.stderr]) if (log) process.stdout.write(log);
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error('README screenshot capture failed.');
  return (result.stdout ?? '') + (result.stderr ?? '');
}

const supplied = process.env.LEXICUE_EGO_SPACE;
const taskId = Number(supplied || ego("const task = await taskSpace('LexiCue README illustrations'); console.log('CAPTURE_SPACE=' + task.spaceId);").match(/CAPTURE_SPACE=([0-9]+)/)?.[1]);
if (!taskId) throw Error('An Ego Browser TaskSpace is required.');
const desktop = ['materials', 'import', 'lookup', 'saved', 'recall'];
const mobile = ['lookup'];

const capture = async ({taskId, pageLabel, base, locale, temp, article}) => {
  const task = await taskSpace(taskId);
  const page = task.page(pageLabel);
  const fs = await import('node:fs/promises');
  let device = 'desktop';
  const path = route => base + '_demo/index.html?locale=' + locale + '&theme=ocean#' + route;
  const go = route => page.goto(path(route));
  const ready = async (source, width, height, mobile) => {
    await page.cdp('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile});
    await page.cdp('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await page.goto(base + 'robots.txt');
    await page.evaluate(() => sessionStorage.removeItem('lexicue-current-demo-v1'));
    await go(source);
    await page.waitForFunction(({locale, width, height}) => document.documentElement.lang === locale &&
      document.documentElement.dataset.theme === 'ocean' && innerWidth === width && innerHeight === height,
    {locale, width, height});
  };
  const shot = async scene => {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await page.waitForFunction(() => !document.querySelector('.approved-handoff, .approved-reading-hold'));
    const screenshot = await page.cdp('Page.captureScreenshot', {format:'png', captureBeyondViewport:false, fromSurface:true});
    await fs.writeFile(temp + '/' + locale + '-' + scene + '-' + device + '.png', Buffer.from(screenshot.data, 'base64'));
  };
  const pressWord = async selector => {
    await page.focus(selector);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.lookup-stage[data-lookup-state="ready"]')?.textContent.includes('make time for something'));
  };
  const lookup = async () => {
    await page.waitForSelector('[data-testid=desk-continue]');
    await page.click('[data-testid=desk-continue]', {label:'Open sample reading material'});
    await page.waitForSelector('.reading-word[data-recall=time]');
    await pressWord('.reading-word[data-recall=time]');
  };

  await ready('/files', 1280, 850, false);
  await page.waitForSelector('[data-testid=desk-continue]');
  const nextArticle = await page.evaluate(() => document.querySelector('.approved-card-open[aria-label*="A Call Before Dinner"]')
    ?.closest('[data-motion-file]')?.getAttribute('data-motion-file'));
  if (!nextArticle) throw Error('The re-encounter sample is missing.');
  await page.waitForFunction(() => document.querySelector('[data-testid=desk-continue] img')?.naturalWidth > 0);
  await shot('materials');
  const picker = page.waitForFileChooser({timeout:10000});
  await page.click('.home-import-action', {label:'Open sample file picker'});
  await (await picker).setFiles(article);
  await page.waitForFunction(() => document.querySelector('.import-card-modal')?.innerText.includes('When the ferry finally arrived'));
  await shot('import');

  await page.goto(path('/files').replace('#', '&screenshot=reader#'));
  await lookup();
  await shot('lookup');
  await go('/saved');
  await page.waitForSelector('.approved-saved-word');
  await page.evaluate(() => [...document.querySelectorAll('.approved-saved-word')].find(node => node.textContent.trim() === 'time').focus());
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('.approved-saved-detail')?.textContent.includes('I finally made time for a walk by the sea.'));
  await shot('saved');

  await page.goto(path('/files/' + nextArticle).replace('#', '&screenshot=recall#'));
  await page.waitForSelector('.reading-word[data-recall=time]');
  await pressWord('.reading-word[data-recall=time]');
  await page.click('.context-panel .quiet-pocket', {label:'Open previously saved context'});
  await page.waitForFunction(() => document.querySelector('.context-panel')?.textContent.includes('I finally made time for a walk by the sea.'));
  await shot('recall');

  device = 'mobile';
  await ready('/files', 390, 844, true);
  await lookup();
  await page.waitForFunction(() => {
    const word = document.querySelector('.reading-word[aria-pressed=true]');
    const sheet = document.querySelector('.context-panel');
    return word && sheet && word.getBoundingClientRect().bottom <= sheet.getBoundingClientRect().top + 1;
  });
  await shot('lookup');
  console.log('Captured the README workflow in ' + locale);
};

for (const locale of locales) {
  ego('const capture = ' + capture + '; await capture(' + JSON.stringify({
    taskId, pageLabel: process.env.LEXICUE_EGO_PAGE || 'p1', base: base.href, locale, temp, article,
  }) + ');');
}
if (!supplied) ego('const task = await taskSpace(' + taskId + '); await task.finish({keep: []});');

const source = spawnSync('git', ['rev-parse', 'HEAD'], {encoding:'utf8'}).stdout.trim();
const images = [];
for (const locale of locales) {
  await mkdir(resolve(output, locale), {recursive:true});
  for (const [device, scenes] of [['desktop', desktop], ['mobile', mobile]]) {
    for (const scene of scenes) {
      const image = sharp(resolve(temp, locale + '-' + scene + '-' + device + '.png'));
      const {width, height} = await image.metadata();
      const expected = device === 'desktop' ? [1280, 850] : [390, 844];
      if (width !== expected[0] || height !== expected[1]) throw Error('Unexpected screenshot dimensions for ' + locale + '/' + scene);
      const path = locale + '/' + scene + '-' + device + '.webp';
      await image.webp({quality:86}).toFile(resolve(output, path));
      images.push({path, width, height});
    }
  }
}
await writeFile(resolve(output, 'manifest.json'), JSON.stringify({
  source, scope: 'Current app components in the browser workspace, using original sample material and glossary.', images,
}, null, 2) + '\n');
await rm(temp, {recursive:true});
console.log('Recorded ' + images.length + ' README screenshots from ' + source);
