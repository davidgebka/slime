// Article theme: renders title, abstract, figure caption, methods text, table captions,
// references and footnotes from content.js. Citations are numbered in order of first
// appearance (Nature style: superscript, after punctuation, ranges as 1–3); footnotes get
// symbols. Only works cited on the page are listed.
(function (global) {
  'use strict';

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const FN_SYMBOLS = ['†', '‡', '§', '¶', '‖'];

  // ---- numbers in German typesetting ---------------------------------------
  // decimal comma; thin space as thousands separator from five digits on (10 000)
  function num(v, digits) {
    let s = digits === undefined ? String(v) : (+v).toFixed(digits);
    let [i, f] = s.split('.');
    const neg = i.startsWith('-');
    if (neg) i = i.slice(1);
    if (i.length > 4) i = i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return (neg ? '−' : '') + i + (f ? ',' + f : '');
  }
  function clock(sec) {
    const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = Math.floor(sec) % 60;
    const p2 = (n) => String(n).padStart(2, '0');
    return h ? `${h} h ${p2(m)} min` : `${m} min ${p2(s)} s`;
  }

  // ---- citations and footnotes -----------------------------------------------
  class Notes {
    constructor(refs) { this.refs = refs; this.cited = []; this.fns = []; }
    cite(keys) {
      const ns = keys.map((k) => {
        if (!this.refs[k]) { console.warn('unknown reference', k); return null; }
        let i = this.cited.indexOf(k);
        if (i < 0) { this.cited.push(k); i = this.cited.length - 1; }
        return i + 1;
      }).filter(Boolean).sort((a, b) => a - b);
      // compress runs: 1,2,3,5 → 1–3,5
      const parts = [];
      for (let i = 0; i < ns.length; i++) {
        let j = i;
        while (j + 1 < ns.length && ns[j + 1] === ns[j] + 1) j++;
        const a = `<a href="#ref-${ns[i]}">${ns[i]}</a>`, b = `<a href="#ref-${ns[j]}">${ns[j]}</a>`;
        parts.push(j - i >= 2 ? a + '–' + b : j > i ? a + ',' + b : a);
        i = j;
      }
      return `<sup class="cite">${parts.join(',')}</sup>`;
    }
    footnote(id) {
      let i = this.fns.indexOf(id);
      if (i < 0) { this.fns.push(id); i = this.fns.length - 1; }
      return `<sup class="fn"><a href="#fn-${id}">${FN_SYMBOLS[i] || '*'}</a></sup>`;
    }
    // inline markup → HTML
    text(s) {
      return esc(s)
        .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
        .replace(/\*(.+?)\*/g, '<i>$1</i>')
        .replace(/\[\[([\w,\s]+)\]\]/g, (_, ks) => this.cite(ks.split(',').map((k) => k.trim())))
        .replace(/\{\{fn:(\w+)\}\}/g, (_, id) => this.footnote(id));
    }
  }

  // Nature: "Tero, A. et al. Title. *Journal* **327**, 439–442 (2010)."
  function formatRef(r, notes) {
    const a = r.authors;
    const authors = a.length > 5 ? a[0] + ' et al.'
      : a.length === 1 ? a[0] : a.slice(0, -1).join(', ') + ' & ' + a[a.length - 1];
    const title = notes.text(r.title) + (/[?!.]$/.test(r.title) ? '' : '.');
    const where = r.preprint
      ? `Preprint at <a href="${esc(r.preprint)}">${esc(r.preprint)}</a> (${r.year}).`
      : `<i>${esc(r.journal)}</i> <b>${esc(r.volume)}</b>, ${esc(r.pages)} (${r.year}).`;
    const link = r.url ? ` <a class="ref-link" href="${esc(r.url)}">Quelle</a>` : '';
    return `${esc(authors)} ${title} ${where}${link}`;
  }

  const $ = (s) => document.querySelector(s);
  const set = (sel, html) => { const el = $(sel); if (el) el.innerHTML = html; };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // ctx: { C, sc: {id, name}, model, view, field, seed, W, H, present, secPerStep, dishMM, hash, visible }
  function render(ctx) {
    const A = ctx.C.article, L = A.labels;
    const sa = A.scenarios[ctx.sc.id] || { subject: '', title: ctx.sc.name, abstract: '', caption: ctx.sc.name };
    const modelLabel = (ctx.C.models.find((m) => m.id === ctx.model) || {}).label || ctx.model;
    const notes = new Notes(ctx.C.refs);

    // head (no citations)
    set('#article-head .kicker', `<span class="type">${esc(A.type)}</span><span class="subject">${esc(sa.subject)}</span>`);
    set('#article-head .title', notes.text(sa.title));
    set('#article-head .meta', [
      `${esc(L.model)} ${esc(modelLabel)}`, `${esc(L.scenario)} ${esc(ctx.sc.name)}`,
      ctx.sc.id === 'empty' ? '' : `${esc(L.seed)} ${ctx.seed}`,
      `${esc(L.grid)} ${num(ctx.W)} × ${num(ctx.H)} ${esc(L.cells)}`,
    ].filter(Boolean).join(' · '));

    // the order below is the reading order: it decides the numbering
    set('#article-abstract', `<h2>${esc(L.abstract)}</h2><p>${notes.text(sa.abstract)}</p>`);

    // the colour key follows what is in the dish and how the view draws it
    const shader = ctx.shader || ctx.view, schema = shader === 'schema';
    const leg = schema ? A.legendSchema : shader === 'photo' ? Object.assign({}, A.legend, A.legendPhoto) : A.legend;
    const p = ctx.present, items = [leg.slime];
    if (schema && ctx.model !== 'agents') items.push(leg.tubes);
    if (ctx.model === 'plasmodium') items.push(leg.mucus);
    if (ctx.signal) items.push(leg.signal);
    for (const k of ['food', 'wall', 'repel', 'poison', 'quinine', 'caffeine']) if (p[k]) items.push(leg[k]);
    if (ctx.field && (p.food || p.repel)) items.push(leg.field);
    const calibrated = ctx.model === 'plasmodium';
    set('#fig-caption', `<b class="fig-label">${esc(L.fig)} 1 | ${notes.text(sa.caption)}.</b> ` +
      `${esc(cap(items.join('; ')))}. ${esc(cap(A.views[shader]))}. ` +
      (shader === 'photo' ? `${esc(A.ground[ctx.agar ? 'agar' : 'velvet'])}. ` : '') +
      `${esc(calibrated ? A.scale.calibrated.replace('{len}', ctx.scaleLabel || '1\u2009cm') : A.scale.none)}`);

    set('#model-text', notes.text(A.models[ctx.model] || ''));
    document.querySelectorAll('.tcap[data-group]').forEach((el) => {
      const g = el.dataset.group;
      el.innerHTML = ctx.visible[g] ? `<b>${esc(L.table)} <span class="tnum"></span> | </b>${notes.text(A.tables[g])}` : '';
    });

    // footnotes may cite as well, so they are rendered before the reference list
    const fnVals = { dish: num(ctx.dishMM / 10) + ' cm', sec: num(ctx.secPerStep, 1) + ' s' };
    const fnHTML = [];
    for (let i = 0; i < notes.fns.length; i++) {
      const id = notes.fns[i];
      const t = (A.footnotes[id] || '').replace(/\{(\w+)\}/g, (_, k) => fnVals[k] || '');
      fnHTML.push(`<li id="fn-${id}"><span class="fn-sym">${FN_SYMBOLS[i]}</span> ${notes.text(t)}</li>`);
    }
    const refs = notes.cited.map((k, i) => `<li id="ref-${i + 1}">${formatRef(ctx.C.refs[k], notes)}</li>`);
    set('#article-end', `
      <section class="refs"><h2>${esc(L.references)}</h2><ol>${refs.join('')}</ol></section>
      ${fnHTML.length ? `<section class="notes"><h2>${esc(L.notes)}</h2><ul>${fnHTML.join('')}</ul></section>` : ''}
      <section class="data"><h2>${esc(L.data)}</h2><p>${esc(A.data).replace('{hash}', `<code>${esc(ctx.hash)}</code>`)}</p></section>`);
  }

  // the data line under the figure: "t = 15 min 37 s · 300 Schritte · Zellkörper n = 3 091 · Quellen 0/1"
  function dataline(ctx) {
    const L = ctx.C.article.labels, parts = [];
    if (ctx.model === 'plasmodium') parts.push(`<i>t</i> = ${clock(ctx.seconds)}`);
    parts.push(`${num(ctx.t)} ${esc(L.steps)}`);
    if (ctx.model !== 'tubes') parts.push(`${esc(ctx.model === 'plasmodium' ? L.body : L.agents)} <i>n</i> = ${num(ctx.n)}`);
    if (ctx.sources) parts.push(`${esc(L.sources)} ${ctx.sources}`);
    if (!ctx.running) parts.push(esc(L.paused));
    return parts.join(' · ');
  }

  global.PhysarumArticle = { render, dataline, num, clock };
})(window);
