// Theme registry. A theme is a stylesheet (colours, typography, layout, icons) plus the choice
// of shader for each of the three views. The views themselves (Pixel, Körper, Glanz) are the
// same in every theme; only how they are drawn differs.
(function (global) {
  'use strict';

  const THEMES = {
    lab: {
      label: 'Labor',
      css: 'themes/lab.css',
      // view → shader in render.js
      views: { pixel: 'pixel', body: 'body', gloss: 'gloss' },
    },
  };
  const DEFAULT = 'lab';

  // one <link> per theme, only the active one enabled; resolves once its stylesheet is loaded
  function activate(id) {
    if (!THEMES[id]) id = DEFAULT;
    let active;
    for (const k in THEMES) {
      let link = document.getElementById('theme-' + k);
      if (!link && k === id) {
        link = document.createElement('link');
        link.id = 'theme-' + k; link.rel = 'stylesheet'; link.href = THEMES[k].css;
        document.head.appendChild(link);
      }
      if (link) link.disabled = k !== id;
      if (k === id) active = link;
    }
    document.documentElement.dataset.theme = id;
    return new Promise((resolve) => {
      if (active.sheet) resolve(THEMES[id]);
      else active.addEventListener('load', () => resolve(THEMES[id]), { once: true });
    });
  }

  global.PhysarumThemes = { THEMES, DEFAULT, activate };
})(window);
