import {homeCopy, sceneCopy} from './home-locales.mjs';
import {utilityCopy} from './utility-locales.mjs';

const navigation = {
  'zh-Hans': ['使用指南', '支持'],
  'zh-Hant': ['使用指南', '支援'],
  en: ['User guide', 'Support'],
  ja: ['ユーザーガイド', 'サポート'],
  de: ['Benutzerhandbuch', 'Unterstützen'],
  fr: ['Guide d’utilisation', 'Soutenir'],
  es: ['Guía de usuario', 'Apoyar'],
  pt: ['Guia do usuário', 'Apoiar'],
};

export function legacyLocale(locale) {
  if (locale === 'zh-Hans' || locale === 'zh-Hant') return 'zh';
  return locale === 'ja' || locale === 'de' ? locale : 'en';
}

export function localizePage(document, locale) {
  const root = document.documentElement;
  const strings = homeCopy[locale];
  const utility = utilityCopy[locale];
  const page = document.body.dataset.page;
  const isHome = page === 'home';
  const isExperience = page === 'experience';
  const language = legacyLocale(locale);
  const base = document.querySelector('meta[name="lexicue-site-root"]').content;
  const localizedHome = base + (language === 'en' ? '' : language + '/');
  const separator = strings.compactScript ? '' : ' ';
  const title = isHome ? 'LexiCue · ' + strings.headline.join(separator)
    : isExperience ? utility.experienceTitle + ' · LexiCue' : utility.downloadTitle;
  root.lang = locale;
  root.dataset.writing = strings.compactScript ? 'compact' : 'spaced';
  document.title = title;
  document.querySelector('meta[name="description"]').content = isHome ? strings.description
    : isExperience ? utility.experienceNote : utility.downloadNote;

  const set = (selector, value, attribute) => {
    for (const node of document.querySelectorAll(selector)) {
      if (attribute) node.setAttribute(attribute, value);
      else node.textContent = value;
    }
  };
  set('.lv-languages summary', strings.language + ' · ' + strings.name, 'aria-label');
  set('[data-current-language]', strings.name);
  set('.lv-options button[value="auto"]', strings.browserLanguage);
  set('a.lr-brand', 'LexiCue · ' + utility.home, 'aria-label');
  set('a.lr-brand', localizedHome, 'href');
  set('.lv-workspace', title, 'title');

  for (const node of document.querySelectorAll('[data-utility]')) {
    node.textContent = utility[node.dataset.utility];
  }
  if (!isHome) return;

  set('.lv-download', strings.download);
  set('.lv-download', localizedHome + 'download/', 'href');
  set('[data-workspace-label]', strings.workspace);
  set('.lv-end-actions .lr-cta', localizedHome + 'experience/', 'href');
  set('[data-guide-link]', navigation[locale][0]);
  set('[data-guide-link]', localizedHome + 'guide/quick-start/', 'href');
  set('[data-support-link]', navigation[locale][1]);
  set('[data-support-link]', localizedHome + 'support/', 'href');

  const emphasis = document.createElement('em');
  emphasis.textContent = strings.headline[1];
  document.querySelector('.lr-hero h1').replaceChildren(strings.headline[0], separator, emphasis);
  set('.lv-motion-devices', strings.devices, 'aria-label');
  set('.lv-motion-screen video', strings.preview, 'aria-label');
  set('.lv-flow', strings.featureDemos, 'aria-label');
  set('.lr-end-art', strings.endArt, 'aria-label');

  [...document.querySelectorAll('.lv-scene')].forEach((feature, index) => {
    feature.querySelector('h2').textContent = strings.features[index];
    feature.querySelector('figure').setAttribute('aria-label', sceneCopy[locale].descriptions[index]);
  });
  const scenes = {clipboard: strings.clipboard, ...sceneCopy[locale]};
  for (const node of document.querySelectorAll('[data-scene-copy]')) {
    const value = scenes[node.dataset.sceneCopy];
    node.textContent = value;
    node.hidden = value === '';
  }

  const ending = document.querySelector('.lr-end-copy h2');
  if (strings.compactScript) {
    ending.replaceChildren(strings.ending[0], document.createElement('br'), strings.ending[1]);
  } else {
    const phrases = strings.ending.map((text) => {
      const phrase = document.createElement('span');
      phrase.className = 'lv-ending-phrase';
      phrase.textContent = text;
      return phrase;
    });
    ending.replaceChildren(phrases[0], separator, phrases[1]);
  }
}
