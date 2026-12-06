// Theme registry. A theme is a stylesheet (colours, typography, layout, icons) plus the choice
// of shader for each view. The views themselves (Pixel, Körper, Glanz, Foto) are the
// same in every theme; only how they are drawn differs. index.html links every theme's
// stylesheet and enables the right one before the first paint.
(function (global) {
  'use strict';

  const THEMES = {
    lab: {
      label: 'Labor',
      views: { pixel: 'pixel', body: 'body', gloss: 'gloss', photo: 'photo' },  // view → shader in render.js
      decimal: '.',
      figures: 'panel',
    },
    paper: {
      label: 'Artikel',
      // Pixel becomes a line drawing, Körper and Glanz become dark-field photographs
      views: { pixel: 'schema', body: 'body', gloss: 'gloss', photo: 'photo' },
      darkfield: true,
      decimal: ',',
      article: true,      // title, captions, references (article.js)
      figures: 'article', // time series and chart sit below the article, not in the panel
    },
  };
  const DEFAULT = 'lab';
  const STORE = 'physarum.theme';

  // enable one theme's <link>, disable the others; resolves once its stylesheet is loaded
  function activate(id) {
    if (!THEMES[id]) id = DEFAULT;
    let active;
    document.querySelectorAll('link[id^="theme-"]').forEach((l) => {
      l.disabled = l.id !== 'theme-' + id;
      if (!l.disabled) active = l;
    });
    document.documentElement.dataset.theme = id;
    try { localStorage.setItem(STORE, id); } catch (e) { /* private mode */ }
    return new Promise((resolve) => {
      if (!active || active.sheet) resolve(THEMES[id]);
      else active.addEventListener('load', () => resolve(THEMES[id]), { once: true });
    });
  }
  const next = (id) => { const ks = Object.keys(THEMES); return ks[(ks.indexOf(id) + 1) % ks.length]; };

  global.PhysarumThemes = { THEMES, DEFAULT, activate, next };
})(window);
