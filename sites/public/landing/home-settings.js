import {homeCopy as copy} from './home-locales.mjs';
import {legacyLocale, localizePage} from './page-copy.mjs';

(() => {
  const localeKey = 'lexicue-site-language';
  const themeKey = 'lexicue-site-appearance';
  const root = document.documentElement;
  const validLocale = (locale) => Object.hasOwn(copy, locale);

  function getSaved(key) {
    try { return localStorage.getItem(key); } catch { return undefined; }
  }

  function save(key, value) {
    try {
      if (value === 'auto' && key === themeKey) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
      return true;
    } catch { return false; }
  }

  function browserLocale() {
    for (const language of navigator.languages?.length ? navigator.languages : [navigator.language]) {
      try {
        const tag = new Intl.Locale(language.replaceAll('_', '-'));
        if (tag.language === 'zh' || tag.language === 'yue') {
          return tag.maximize().script === 'Hant' ? 'zh-Hant' : 'zh-Hans';
        }
        if (validLocale(tag.language)) return tag.language;
      } catch { /* Try the next preferred language. */ }
    }
    return 'en';
  }

  function timeTheme() {
    const hour = new Date().getHours();
    return hour >= 7 && hour < 19 ? 'light' : 'dark';
  }

  const routeLanguage = new URLSearchParams(location.search).get('lang') || root.dataset.routeLanguage;
  const initialChoice = routeLanguage === 'zh' ? 'zh-Hans' : validLocale(routeLanguage) ? routeLanguage : 'auto';
  const siteBase = new URL(document.querySelector('meta[name="lexicue-site-root"]').content, location.href);

  function readLocaleChoice() {
    const saved = getSaved(localeKey);
    if (saved === undefined) return undefined;
    return saved === 'auto' || validLocale(saved) ? saved : initialChoice;
  }

  const savedTheme = getSaved(themeKey);
  let localeChoice = readLocaleChoice() ?? initialChoice;
  let canRestoreLocaleChoice = true;
  let themeChoice = ['light', 'dark'].includes(savedTheme) ? savedTheme : 'auto';

  const effectiveTheme = () => themeChoice === 'auto' ? timeTheme() : themeChoice;
  const effectiveLocale = () => localeChoice === 'auto' ? browserLocale() : localeChoice;
  root.lang = effectiveLocale();
  root.dataset.writing = copy[root.lang].compactScript ? 'compact' : 'spaced';
  root.dataset.appearance = effectiveTheme();

  document.addEventListener('DOMContentLoaded', () => {
    const site = document.querySelector('.lr-site');
    const languagePicker = document.querySelector('.lv-languages');
    const languageTrigger = languagePicker.querySelector('summary');
    const themeSwitch = document.querySelector('.lv-theme');
    const workspace = site.querySelector('.lv-workspace');
    function sendWorkspacePreferences() {
      if (!workspace) return;
      const locale = legacyLocale(root.lang);
      const theme = effectiveTheme() === 'dark' ? 'midnight' : 'ocean';
      if (!workspace.hasAttribute('src')) {
        const url = new URL('_demo/index.html', siteBase);
        url.search = new URLSearchParams({locale, theme});
        url.hash = '/files';
        workspace.src = url.href;
      } else {
        workspace.contentWindow?.postMessage({type: 'lexicue-demo-preferences', locale, theme}, location.origin);
      }
    }
    if (workspace) {
      window.addEventListener('message', (event) => {
        if (event.origin === location.origin && event.source === workspace.contentWindow && event.data?.type === 'lexicue-demo-ready') {
          sendWorkspacePreferences();
        }
      });
    }
    const languageOptions = languagePicker.querySelector('.lv-options');
    for (const [locale, strings] of Object.entries(copy)) {
      const option = document.createElement('button');
      option.type = 'button';
      option.value = locale;
      option.lang = locale;
      option.textContent = strings.name;
      languageOptions.append(option);
    }

    function renderTheme() {
      const theme = effectiveTheme();
      const strings = copy[root.lang];
      root.dataset.appearance = theme;
      themeSwitch.setAttribute('aria-label', strings.darkMode);
      themeSwitch.setAttribute('aria-pressed', String(theme === 'dark'));
      themeSwitch.title = theme === 'dark' ? strings.useLight : strings.useDark;
      sendWorkspacePreferences();
    }

    function renderLocale() {
      localizePage(document, effectiveLocale());
      for (const button of languageOptions.querySelectorAll('button')) {
        button.setAttribute('aria-pressed', String(localeChoice === button.value));
      }
      renderTheme();
    }

    function syncLocaleChoice() {
      const saved = readLocaleChoice();
      if (saved === undefined) return;
      canRestoreLocaleChoice = true;
      if (localeChoice === saved && root.lang === effectiveLocale()) return;
      localeChoice = saved;
      renderLocale();
    }

    languagePicker.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') languagePicker.open = true;
    });
    languagePicker.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'mouse' && !languagePicker.querySelector('.lv-options').contains(document.activeElement)) {
        languagePicker.open = false;
      }
    });
    languageTrigger.addEventListener('click', (event) => {
      if (event.pointerType === 'mouse') {
        event.preventDefault();
        languagePicker.open = true;
      }
    });
    languagePicker.addEventListener('click', (event) => {
      const option = event.target.closest('button');
      if (!option) return;
      localeChoice = option.value;
      canRestoreLocaleChoice = save(localeKey, localeChoice);
      renderLocale();
      languagePicker.open = false;
      languageTrigger.focus({ preventScroll: true });
    });
    languagePicker.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !languagePicker.open) return;
      event.preventDefault();
      languagePicker.open = false;
      languageTrigger.focus({ preventScroll: true });
    });
    languagePicker.addEventListener('focusout', (event) => {
      if (!languagePicker.contains(event.relatedTarget)) languagePicker.open = false;
    });
    document.addEventListener('click', (event) => {
      if (!languagePicker.contains(event.target)) languagePicker.open = false;
    });

    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    if (!document.startViewTransition && !reduceMotion.matches) root.classList.add('lv-theme-fade');
    reduceMotion.addEventListener('change', () => {
      root.classList.toggle('lv-theme-fade', !document.startViewTransition && !reduceMotion.matches);
    });
    let appearanceTransition;
    themeSwitch.addEventListener('click', () => {
      const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
      themeChoice = next === timeTheme() ? 'auto' : next;
      save(themeKey, themeChoice);
      if (!document.startViewTransition || reduceMotion.matches) {
        renderTheme();
        return;
      }
      appearanceTransition?.skipTransition();
      const transition = document.startViewTransition(renderTheme);
      appearanceTransition = transition;
      transition.finished.finally(() => {
        if (appearanceTransition === transition) appearanceTransition = undefined;
      });
    });
    window.addEventListener('languagechange', () => {
      if (localeChoice === 'auto' && root.lang !== effectiveLocale()) renderLocale();
    });
    window.addEventListener('storage', (event) => {
      if ((event.key === localeKey || event.key === null) && event.storageArea === localStorage) syncLocaleChoice();
    });
    window.addEventListener('pageshow', (event) => {
      if (event.persisted && canRestoreLocaleChoice) syncLocaleChoice();
    });
    window.addEventListener('focus', renderTheme);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) renderTheme(); });
    window.setInterval(() => { if (!document.hidden && themeChoice === 'auto' && effectiveTheme() !== root.dataset.appearance) renderTheme(); }, 30000);
    localeChoice = readLocaleChoice() ?? localeChoice;
    renderLocale();

    if (document.body.dataset.page === 'home') {
      const language = legacyLocale(root.lang);
      const home = new URL(language === 'en' ? './' : language + '/', siteBase);
      const chapters = {
        import: 'files', lookup: 'reading', phrases: 'reading', collect: 'vocabulary',
        review: 'review', progress: 'insights', baseline: 'files', languages: 'settings',
        privacy: 'faq', sync: 'settings/#device-sync',
      };
      if (location.hash === '#experience') location.replace(new URL('experience/', home));
      const feature = location.hash.match(/^#feature-(.+)$/)?.[1];
      if (Object.hasOwn(chapters, feature)) {
        const chapter = chapters[feature];
        location.replace(new URL('guide/' + chapter + (chapter.includes('#') ? '' : '/'), home));
      }
    }
  });
})();
