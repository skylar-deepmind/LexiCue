import {spawnSync} from 'node:child_process';

const base = process.env.LEXICUE_STATIC_URL || 'http://127.0.0.1:4190/sites/dist/';
const onlyHome = process.argv.includes('--home');
const owned = !process.env.LEXICUE_EGO_SPACE;

function browser(source) {
  const result = spawnSync('ego-browser', ['nodejs'], {input: source, encoding: 'utf8', timeout: 90000});
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error('LexiCue browser checks failed.');
  return (result.stdout ?? '') + (result.stderr ?? '');
}

const taskId = owned
  ? Number(browser("const task = await taskSpace('LexiCue website checks'); console.log('QA_SPACE=' + task.spaceId);").match(/QA_SPACE=(\d+)/)?.[1])
  : Number(process.env.LEXICUE_EGO_SPACE);
if (!taskId) throw Error('An Ego Browser TaskSpace is required.');

const testSite = async (taskId, pageLabel, base, onlyHome) => {
  const task = await taskSpace(taskId);
  const page = task.page(pageLabel);
  const check = (condition, message) => { if (!condition) throw Error(message); };
  const go = path => page.goto(new URL(path, base).href);
  const resize = (width, height) => page.cdp('Emulation.setDeviceMetricsOverride',
    {width, height, deviceScaleFactor: 1, mobile: width < 650});
  const language = async locale => {
    await page.hover('.lv-languages summary', {label:'Open website language menu'});
    await page.click('.lv-options button[value="' + locale + '"]', {label:'Choose website language'});
    if (locale !== 'auto') await page.waitForFunction(value => document.documentElement.lang === value, locale);
  };
  const cleanLayout = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

  await resize(1440, 900);
  await go('?lang=en');
  await page.waitForFunction(() => document.querySelector('[data-phone-cue][data-active]')?.dataset.phoneCue !== '0' &&
    document.querySelector('video')?.currentTime > .45);
  check(await page.evaluate(() => document.querySelector('.lv-flow').getBoundingClientRect().top >= innerHeight),
    'The features must begin below the first viewport');
  await page.mouse.move(710, 430);
  await page.mouse.wheel(0, 4000, {label:'Scroll rapidly into features'});
  await page.waitForFunction(() => scrollY > 0);
  check(await page.evaluate(() => {
    const scenes = [...document.querySelectorAll('.lv-scene')];
    const visible = scenes.filter(scene => scene.hasAttribute('data-current'));
    return visible.length === 1 && scenes.indexOf(visible[0]) <= 1 &&
      document.querySelector('.lv-site-header').getBoundingClientRect().top === 0;
  }), 'Fast scrolling must preserve adjacent scenes and the fixed header');
  console.log('Desktop video, linked phone cues, fixed header and fast-scroll protection verified.');

  await resize(390, 844);
  await go('');
  for (const locale of ['en', 'zh-Hant', 'ja', 'de', 'fr', 'es', 'pt', 'zh-Hans']) {
    await language(locale);
    check(await cleanLayout(), 'Mobile horizontal overflow in ' + locale);
  }
  const initialTheme = await page.evaluate(() => document.documentElement.dataset.appearance);
  await page.click('.lv-theme', {label:'Toggle website color scheme'});
  const theme = initialTheme === 'light' ? 'dark' : 'light';
  await page.waitForFunction(value => document.documentElement.dataset.appearance === value, theme);

  await go('download/');
  await page.waitForFunction(({theme}) => document.documentElement.lang === 'zh-Hans' &&
    document.documentElement.dataset.appearance === theme, {theme});
  check(await cleanLayout(), 'Download page overflows on mobile');
  check(await page.evaluate(() => {
    const downloads = [...document.querySelectorAll('.lv-platforms dd a')].map(node => node.getAttribute('href'));
    const iosStatus = document.querySelector('.lv-platforms [data-utility="testing"]')?.textContent;
    return document.querySelectorAll('.lv-installers a[href$=".dmg"]').length === 2 &&
      downloads.length === 2 && downloads.some(url => /\/LexiCue_\d+\.\d+\.\d+_x64-setup\.exe$/.test(url)) &&
      downloads.some(url => /\/LexiCue_\d+\.\d+\.\d+_universal\.apk$/.test(url)) && iosStatus === '正在内测';
  }), 'Unexpected platform availability on the download page');
  console.log('Eight mobile site languages, saved preferences and platform download links verified.');

  if (!onlyHome) {
    for (const width of [1440, 390]) {
      await resize(width, width === 390 ? 844 : 900);
      await go('experience/');
      await page.waitForFunction(theme => {
        const doc = document.querySelector('iframe').contentDocument;
        return doc.documentElement.dataset.theme === (theme === 'dark' ? 'midnight' : 'ocean') &&
          !!doc.querySelector('[data-testid=desk-continue]');
      }, theme);
      await page.click('[data-testid=desk-continue]', {label:'Open illustrated reading sample'});
      await page.waitForFunction(() => !!document.querySelector('iframe').contentDocument.querySelector('.reading-word'));
      check(await page.evaluate(() => document.querySelector('iframe').contentDocument.querySelector('.reading-paper')
        .textContent.includes('I finally made time for a walk by the sea.')), 'Unexpected reading sample');
      await page.click('.reading-breadcrumb .page-back', {label:'Return to material library'});
      await page.waitForFunction(() => {
        const doc = document.querySelector('iframe').contentDocument;
        return !!doc.querySelector('[data-testid=desk-continue]') && !doc.querySelector('.approved-reading-hold');
      }, undefined, {timeout: 3000});
      console.log('One-click reader return verified at width ' + width + '.');
    }
    await go('#feature-sync');
    await page.waitForSelector('#device-sync');
    check((await page.url()).includes('/zh/guide/settings/#device-sync'), 'Legacy guide fragment missed its destination');
    console.log('Legacy guide link verified.');
  }
};
browser('const verify = ' + testSite + '; await verify(' + [taskId, process.env.LEXICUE_EGO_PAGE || 'p1', base, onlyHome].map(x => JSON.stringify(x)).join(',') + ');');
if (owned) browser('const task = await taskSpace(' + taskId + '); await task.finish({keep: []});');
