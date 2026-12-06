// Builds the control panel from content.js as plain, semantic markup. No theme-specific
// characters here: icons are empty <span class="ico ico-…"> that each theme draws itself.
// main.js attaches the behaviour by id / data attribute.
(function (global) {
  'use strict';

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ico = (name) => `<span class="ico ico-${name}" aria-hidden="true"></span>`;
  const kbd = (k) => `<kbd>${esc(k)}</kbd>`;

  // "Selektion" + "μ" → name and symbol as separate spans
  const labelHTML = (d) => `<span class="name">${esc(d.label)}</span>${d.symbol ? ` <span class="sym">${esc(d.symbol)}</span>` : ''}`;

  // decimal separator of the active theme (the article theme typesets German: 1,5)
  const numberStyle = { decimal: '.' };
  function setNumberStyle(theme) { numberStyle.decimal = theme.decimal || '.'; }

  // table symbol (article theme): Jones notation upright (SA), *x* italic, Greek symbols italic
  const tableSym = (d) => d.notation ? esc(d.notation).replace(/\*(.+?)\*/g, '<i>$1</i>') : d.symbol ? `<i>${esc(d.symbol)}</i>` : '';

  // number with unit: degrees and × attach, other units get a space
  function formatValue(d, v) {
    if (d.format === 'k') return (v / 1000).toFixed(0) + 'k';
    const n = String(+(+v).toFixed(d.digits === undefined ? 4 : d.digits)).replace('.', numberStyle.decimal);
    if (!d.unit) return n;
    return n + (d.unit === '°' || d.unit === '×' ? d.unit : ' ' + d.unit);
  }

  function slider(d, get, set) {
    const wrap = document.createElement('div');
    wrap.className = 'param';
    wrap.dataset.k = d.k || '';
    wrap.innerHTML = `<div class="row"><span class="label"><span class="tsym">${tableSym(d)}</span>${labelHTML(d)}</span><span class="val"></span></div>
      <input type="range" min="${d.min}" max="${d.max}" step="${d.step}" aria-label="${esc(d.label)}">`;
    const input = wrap.querySelector('input'), val = wrap.querySelector('.val');
    const show = () => { val.textContent = formatValue(d, get()); };
    input.addEventListener('input', () => { set(parseFloat(input.value)); show(); });
    wrap.sync = () => { input.value = get(); show(); };
    wrap.sync();
    return wrap;
  }

  function keyHelp(keys) {
    return keys.map(([ks, label, pair]) => {
      const k = ks.length === 2 ? kbd(ks[0]) + (pair ? ' ' : '–') + kbd(ks[1]) : ks.map(kbd).join('');
      return (k ? k + ' ' : '') + `<span class="note">${esc(label)}</span>`;
    }).join(' · ');
  }

  function buildPanel(root, C, scenarios) {
    const S = C.sections, T = C.text;
    const AL = C.article.labels;
    // caption and header row of a parameter table (shown by the article theme only)
    const table = (g) => `<p class="tcap article-only" data-group="${g}"></p>
    <div class="thead article-only"><span>${esc(AL.symbol)}</span><span>${esc(AL.quantity)}</span><span>${esc(AL.value)}</span><span></span></div>`;
    const segButtons = (items, attr) => items.map((x) => `<button data-${attr}="${x.id}">${esc(x.label)}</button>`).join('');
    root.innerHTML = `
  <header>
    <h1>${esc(C.app.title)}</h1>
    <p class="dim note">${esc(C.app.subtitle)}</p>
    <button class="theme-toggle"><span class="label"></span>${kbd('P')}</button>
    <div class="mbar">
      <button id="m-play" aria-label="${esc(T.play)}">${ico('pause')}</button>
      <button id="panel-toggle" aria-label="${esc(T.settings)}" aria-expanded="false">${ico('menu')}</button>
    </div>
  </header>

  <h2 class="methods-title article-only">${esc(C.article.labels.methods)}</h2>

  <section id="scenario-section">
    <h2>${esc(S.scenario)}</h2>
    <div id="scenarios" class="grid2">
      ${scenarios.map((sc) => `<button data-scenario="${sc.id}">${esc(sc.name)}</button>`).join('')}
      <button id="reroll" title="${esc(T.rerollTitle)}">${ico('reroll')}<span>${esc(T.reroll)}</span>${kbd('N')}</button>
    </div>
    <p class="dim small note" id="scenario-note"></p>
    <p class="dim small"><span class="note">${esc(T.seed)}</span> <b id="seed"></b></p>
  </section>

  <section id="model-section">
    <h2>${esc(S.model)}</h2>
    <div class="grid2" id="model">${segButtons(C.models, 'model')}</div>
    <p class="dim small note" id="model-note"></p>
    <p class="article-only" id="model-text"></p>
  </section>

  <section id="tool-section">
    <h2>${esc(S.tools)}</h2>
    <div id="tools" class="grid2">
      ${C.tools.map((t, i) => `<button data-tool="${t.id}"><span class="swatch${t.ring ? ' ring' : ''}" style="--c: var(${t.color})"></span><span>${esc(t.label)}</span>${kbd(i + 1)}</button>`).join('')}
    </div>
    <p class="article-only" id="tool-hint"></p>
    <div id="brush-slot"></div>
  </section>

  <section id="view-section">
    <h2>${esc(S.view)}</h2>
    <div class="seg" id="mode">${segButtons(C.views, 'mode')}</div>
    <label class="check"><input type="checkbox" id="field" checked> <span>${esc(T.field)}</span> ${kbd('F')}</label>
    <label class="check" id="agar-row" hidden><input type="checkbox" id="agar"> <span>${esc(T.agar)}</span> ${kbd('G')}</label>
  </section>

  <section id="sim-section">
    <h2>${esc(S.sim)}</h2>
    <div class="grid2">
      <button id="play">${ico('pause')}<span class="label">${esc(T.pause)}</span>${kbd('␣')}</button>
      <button id="step"><span>${esc(T.step)}</span>${kbd('.')}</button>
      <button id="clear-slime">${esc(T.clearSlime)}</button>
      <button id="clear-all">${esc(T.clearAll)}</button>
    </div>
    <div id="speed-slot"></div>
  </section>

  <section id="tube-section">
    <h2>${esc(S.tubes)}</h2>
    <button id="tube-reset" class="wide">${esc(T.tubeLattice)}</button>
    ${table('tubes')}<div id="tube-params" class="ptable"></div>
  </section>

  <section id="bio-section">
    <h2>${esc(S.bio)}</h2>
    ${table('bio')}<div id="bio-params" class="ptable"></div>
    <p class="dim small"><span class="note">${esc(T.secPerStep)}</span> <b id="sec-per-step"></b> · <span class="note">${esc(T.dish)}</span> <b id="dish-mm"></b></p>
  </section>

  <section id="env-section">
    <h2>${esc(S.env)}</h2>
    ${table('env')}<div id="env-params" class="ptable"></div>
  </section>

  <section id="agent-section">
    <h2>${esc(S.agents)}</h2>
    <div class="seg" id="presets">${segButtons(C.presets, 'preset')}</div>
    ${table('agents')}<div id="params" class="ptable"></div>
  </section>

  <section id="analysis-section">
    <h2>${esc(S.analysis)}</h2>
    <button class="series-rec wide"></button>
    <div id="interval-slot"></div>
    <div id="extra-slot"></div>
  </section>

  <section id="measure-section">
    <h2>${esc(S.measure)}</h2>
    <dl id="measures" class="measures">${C.measures.rows.map((r) => `<div data-k="${r.k}" title="${esc(r.title)}"><dt>${esc(r.label)}</dt><dd>${esc(C.measures.none)}</dd></div>`).join('')}</dl>
    <p class="dim small note">${esc(C.measures.note)}</p>
  </section>

  <section id="grid-section">
    <h2>${esc(S.grid)}</h2>
    <div class="seg" id="scale">${C.scales.map((s) => `<button data-scale="${s}">${s}px</button>`).join('')}</div>
    <p class="dim small note">${esc(T.gridNote)}</p>
  </section>

  <footer class="dim small"><span class="article-only">${esc(AL.keys)}: </span>${keyHelp(C.keys)}</footer>`;
  }

  // time series and chart (figures.js); each theme decides where they sit
  function buildFigures(root, C) {
    const F = C.article.figures;
    root.innerHTML = `
  <figure id="fig-series">
    <div class="series-head"><button class="series-rec"></button></div>
    <div class="series-grid"></div>
    <figcaption></figcaption>
  </figure>
  <figure id="fig-chart">
    <div class="chart-wrap"><canvas class="chart" role="img" aria-label="${esc(F.chartTitle)}"></canvas><div class="chart-tip" hidden></div></div>
    <figcaption></figcaption>
    <details class="chart-table"><summary>${esc(F.table)}</summary><div class="tbl"></div><button class="csv">${esc(F.csv)}</button></details>
  </figure>`;
  }

  // the play / pause buttons: icon and label follow the state
  function setPlaying(running, C) {
    for (const id of ['play', 'm-play']) {
      const b = document.getElementById(id);
      if (!b) continue;
      const i = b.querySelector('.ico');
      i.className = 'ico ico-' + (running ? 'pause' : 'play');
      const l = b.querySelector('.label');
      if (l) l.textContent = running ? C.text.pause : C.text.start;
    }
  }

  global.PhysarumUI = { buildPanel, buildFigures, slider, formatValue, setPlaying, setNumberStyle };
})(window);
