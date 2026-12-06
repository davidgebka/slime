// Figures beyond the live view, shared by both themes:
// - a time series (six snapshots a–f at a fixed interval, Abb. 2)
// - a chart of the measured quantities over time as small multiples (Abb. 3):
//   one quantity per panel, one axis each, thin line, values on hover, table view.
// Only values the simulation already exposes are plotted (no new calculations).
// Colours and fonts come from the theme's CSS variables (--chart-*).
(function (global) {
  'use strict';

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const PANELS = 6;
  const LETTERS = 'abcdefghij';

  // "nice" axis ticks: 1, 2, 2.5 or 5 × 10^k
  function ticks(max, count) {
    if (!(max > 0)) return [0, 1];
    const raw = max / count, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
    const out = [];
    for (let v = 0; v <= max + step * 1e-9; v += step) out.push(+v.toFixed(10));
    if (out[out.length - 1] < max) out.push(+(out[out.length - 1] + step).toFixed(10));
    return out;
  }

  function create(opts) {
    const { C, glCanvas, num, clock } = opts;   // num/clock: number and time typesetting
    const F = C.article.figures;
    const root = document.getElementById('fig-extra');
    const seriesEl = document.getElementById('fig-series');
    const chartEl = document.getElementById('fig-chart');
    const chartCanvas = chartEl.querySelector('canvas');
    const tip = chartEl.querySelector('.chart-tip');
    const tableBox = chartEl.querySelector('.chart-table');

    let sim = null, model = 'agents';
    let shots = [], recording = false, interval = 1500, nextShot = 0;
    let samples = [], every = 25, nextSample = 0;
    let dirty = true, lastDraw = 0, hover = -1;
    let geom = null;

    // ---- data -------------------------------------------------------------
    // which quantities exist for the current model
    function keys() {
      const k = [];
      if (model !== 'tubes') k.push(model === 'plasmodium' ? 'body' : 'agents');
      if (model !== 'agents' && samples.some((s) => s.total > 0)) k.push('sources');
      if (model === 'plasmodium') k.push('reserve');
      if (model === 'plasmodium' && samples.some((s) => s.ate)) k.push('diet');
      if (model === 'plasmodium' && samples.some((s) => s.hab > 0)) k.push('habit');
      if (model === 'plasmodium' && samples.some((s) => s.activity !== 100)) k.push('activity');
      if (model === 'plasmodium' && samples.some((s) => s.signal > 0)) k.push('signal');
      // network measures: plasmodium only (the tube models start from a full lattice)
      if (model === 'plasmodium' && samples.some((s) => s.length > 0)) k.push('length');
      if (model === 'plasmodium' && samples.some((s) => s.tolerance > 0)) k.push('tolerance');
      return k;
    }
    const calibrated = () => model === 'plasmodium';
    const xOf = (s) => calibrated() ? s.sec / 3600 : s.t;

    const tracker = global.PhysarumMetrics ? global.PhysarumMetrics.tracker(1200) : null;
    function sample() {
      const tb = sim.tubes && sim.model !== 'agents' ? sim.tubes : null;
      // all laboratory measurements (metrics.js) go into the CSV; the chart shows a few
      const M = tracker ? tracker.update(sim) : {};
      const fin = (v, d) => Number.isFinite(v) ? +v.toFixed(d) : '';
      const net = M.connected >= 2;
      samples.push({
        m: {
          area: fin(M.area, 1), explored: fin(M.explored, 1), biomass: fin(M.biomass, 0), speed: fin(M.speed, 2),
          connected: M.connected || 0, sources: M.sources || 0, length: fin(M.length, 1),
          cost: net ? fin(M.cost, 3) : '', detour: net ? fin(M.detour, 3) : '', tolerance: net ? fin(M.tolerance, 3) : '',
        },
        length: Math.round(M.length || 0),
        tolerance: M.connected >= 2 && Number.isFinite(M.tolerance) ? Math.round(M.tolerance * 100) : 0,
        t: sim.t, sec: sim.seconds,
        body: sim.n, agents: sim.n,
        sources: tb ? tb.active : 0, total: tb ? tb.terminals.length : 0,
        reserve: Math.max(0, sim.reserve),
        diet: Math.round(sim.diet * 100), ate: sim.intakeP + sim.intakeC > 1e-6,
        habit: Math.round(sim.habituation(0) * 100), hab: sim.innerAny ? 1 : 0,
        activity: sim.model === 'plasmodium' ? Math.round(sim.activity * 100) : 100,
        signal: sim.model === 'plasmodium' && sim.tubes && sim.tubes.sigAny ? Math.round(sim.tubes.sigMean * 100) : 0,
      });
      // long runs: keep at most ~1500 points by halving the resolution
      if (samples.length > 1500) { samples = samples.filter((_, i) => i % 2 === 0); every *= 2; }
      dirty = true;
    }

    function shoot() {
      const w = Math.min(480, glCanvas.width), h = Math.round(w * glCanvas.height / glCanvas.width);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(glCanvas, 0, 0, w, h);   // right after draw: the buffer is still valid
      shots.push({ url: c.toDataURL('image/jpeg', 0.88), t: sim.t, sec: sim.seconds, calibrated: calibrated(), w, h, light: !!(opts.isLight && opts.isLight()) });
      if (shots.length >= PANELS) recording = false;
      renderSeries();
    }

    // called after every renderer.draw()
    function afterDraw() {
      if (!sim) return;
      if (sim.t < (samples.length ? samples[samples.length - 1].t : 0)) reset();
      if (sim.t >= nextSample) { sample(); nextSample = sim.t + every; }
      if (recording && sim.t >= nextShot) { shoot(); nextShot = sim.t + interval; }
    }

    function reset() {
      samples = []; every = 25; nextSample = 0; hover = -1;
      if (tracker) tracker.reset();
      shots = []; recording = false;
      dirty = true; renderSeries(); renderCaption();
    }

    // ---- time series ------------------------------------------------------
    const timeLabel = (s) => s.calibrated ? (s.sec < 1 ? '0' : clock(s.sec)) : num(s.t) + ' ' + C.article.labels.steps;
    function renderSeries() {
      const grid = seriesEl.querySelector('.series-grid'), cap = seriesEl.querySelector('figcaption');
      const L = C.article.labels;
      if (!shots.length) {
        grid.innerHTML = `<p class="series-empty">${esc(recording ? C.text.recording + ' …' : F.seriesEmpty)}</p>`;
      } else {
        grid.innerHTML = shots.map((s, i) => `<div class="shot${s.light ? ' light' : ''}">
          <img src="${s.url}" width="${s.w}" height="${s.h}" alt="${esc(LETTERS[i] + ', ' + timeLabel(s))}">
          <span class="shot-letter">${LETTERS[i]}</span><span class="shot-time">${s.calibrated ? '<i>t</i> = ' : ''}${esc(timeLabel(s))}</span></div>`).join('');
      }
      const range = shots.length > 1 ? `<b>a</b>–<b>${LETTERS[shots.length - 1]}</b>, ` : shots.length ? '<b>a</b>, ' : '';
      const times = shots.map(timeLabel).join(', ');
      cap.innerHTML = `<b class="fig-label">${esc(L.fig)} 2 | ${esc(F.seriesTitle)}.</b> ` +
        (shots.length ? range + esc(F.seriesText.replace('{times}', times)) : esc(F.seriesEmpty));
      syncButtons();
    }
    function syncButtons() {
      document.querySelectorAll('.series-rec').forEach((b) => {
        b.textContent = recording ? `${C.text.recording} ${shots.length}/${PANELS}` : shots.length ? C.text.rerecord : C.text.record;
        b.classList.toggle('on', recording);
      });
    }
    function record() {
      if (!sim) return;
      shots = []; recording = true; nextShot = sim.t;
      renderSeries();
    }

    // ---- chart ------------------------------------------------------------
    function renderCaption() {
      const L = C.article.labels, ks = keys();
      const parts = ks.map((k, i) => `<b>${LETTERS[i]}</b>, ${esc(F.series[k])}.`).join(' ');
      chartEl.querySelector('figcaption').innerHTML = `<b class="fig-label">${esc(L.fig)} 3 | ${esc(F.chartTitle)}.</b> ` +
        (samples.length < 2 ? esc(F.chartEmpty) : `${parts} ${esc(F.chartSample.replace('{n}', num(every)))} ${esc(calibrated() ? F.chartTimeH : F.chartTimeSteps)}`);
    }

    function draw() {
      const wrap = chartCanvas.parentElement;
      const W = Math.max(200, wrap.clientWidth);
      const ks = keys(), n = ks.length;
      const cs = getComputedStyle(chartEl);
      const v = (name, fb) => cs.getPropertyValue(name).trim() || fb;
      const ink = v('--chart-ink', '#1b1b1b'), muted = v('--chart-muted', '#6f6f6f');
      const line = v('--chart-line', ink), font = v('--chart-font', '11px sans-serif');
      const ph = +v('--chart-panel', '104') || 104;
      const padL = 52, padR = 14, padT = 20, gap = 14, axisH = 34;
      const H = n * (ph + padT) + (n - 1) * gap + axisH;
      const dpr = window.devicePixelRatio || 1;
      chartCanvas.style.width = W + 'px'; chartCanvas.style.height = H + 'px';
      chartCanvas.width = Math.round(W * dpr); chartCanvas.height = Math.round(H * dpr);
      const g = chartCanvas.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      g.font = font; g.textBaseline = 'middle';

      const xs = samples.map(xOf);
      const xmax = Math.max(xs.length ? xs[xs.length - 1] : 1, calibrated() ? 0.5 : 100);
      const xt = ticks(xmax, Math.max(3, Math.floor((W - padL) / 90)));
      const X = (x) => padL + (x / xt[xt.length - 1]) * (W - padL - padR);
      geom = { X, padL, padR, W, xmaxT: xt[xt.length - 1], panels: [] };

      ks.forEach((k, i) => {
        const top = i * (ph + padT + gap) + padT, bottom = top + ph;
        const vals = samples.map((s) => s[k]);
        const vmax = k === 'sources' ? Math.max(1, ...samples.map((s) => s.total)) : Math.max(1, ...vals);
        const yt = ticks(vmax, 3);
        const Y = (y) => bottom - (y / yt[yt.length - 1]) * ph;
        geom.panels.push({ k, top, bottom, Y });

        // panel letter and quantity
        g.fillStyle = ink; g.textAlign = 'left';
        g.font = 'bold ' + font; g.fillText(LETTERS[i], 0, top - 10);
        g.font = font; g.fillText(W < 320 ? F.short[k] : F.series[k], 14, top - 10);   // narrow panel: short name
        // axes: left and bottom, ticks pointing inwards
        g.strokeStyle = ink; g.lineWidth = 1;
        g.beginPath(); g.moveTo(padL + 0.5, top); g.lineTo(padL + 0.5, bottom + 0.5); g.lineTo(W - padR, bottom + 0.5); g.stroke();
        g.fillStyle = muted; g.textAlign = 'right';
        for (const t of yt) {
          const y = Math.round(Y(t)) + 0.5;
          g.beginPath(); g.moveTo(padL, y); g.lineTo(padL + 4, y); g.stroke();
          g.fillText(num(t), padL - 6, y);
        }
        g.textAlign = 'center';
        for (const t of xt) {
          const x = Math.round(X(t)) + 0.5;
          g.beginPath(); g.moveTo(x, bottom); g.lineTo(x, bottom - 4); g.stroke();
          if (i === n - 1) g.fillText(num(t), x, bottom + 12);
        }
        // the data: one thin line
        if (samples.length > 1) {
          g.strokeStyle = line; g.lineWidth = 2; g.lineJoin = 'round';
          g.beginPath();
          samples.forEach((s, j) => { const x = X(xs[j]), y = Y(s[k]); j ? g.lineTo(x, y) : g.moveTo(x, y); });
          g.stroke();
        }
        // hover: crosshair and marker
        if (hover >= 0 && hover < samples.length) {
          const x = Math.round(X(xs[hover])) + 0.5;
          g.strokeStyle = muted; g.lineWidth = 1;
          g.beginPath(); g.moveTo(x, top); g.lineTo(x, bottom); g.stroke();
          g.fillStyle = line; g.beginPath(); g.arc(x, Y(samples[hover][k]), 4, 0, Math.PI * 2); g.fill();
        }
      });
      g.fillStyle = muted; g.textAlign = 'center';
      g.fillText(calibrated() ? F.axis.hours : F.axis.steps, padL + (W - padL - padR) / 2, H - 8);
      if (tableBox.open) renderTable();
    }

    function valueText(s, k) {
      if (k === 'sources') return `${s.sources}/${s.total}`;
      return num(Math.round(s[k]));
    }
    function timeText(s) { return calibrated() ? clock(s.sec) : num(s.t) + ' ' + C.article.labels.steps; }

    function onMove(e) {
      if (!geom || samples.length < 2) return;
      const r = chartCanvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const xv = (x - geom.padL) / (geom.W - geom.padL - geom.padR) * geom.xmaxT;
      let best = 0, bd = Infinity;
      samples.forEach((s, j) => { const d = Math.abs(xOf(s) - xv); if (d < bd) { bd = d; best = j; } });
      hover = best;
      const s = samples[best];
      tip.innerHTML = `<b>${esc(timeText(s))}</b><br>` + keys().map((k) => `${esc(F.short[k])} ${valueText(s, k)}`).join('<br>');
      tip.hidden = false;
      const left = Math.min(r.width - 150, Math.max(0, geom.X(xOf(s)) + 10));
      tip.style.left = left + 'px'; tip.style.top = '6px';
      draw();
    }
    function onLeave() { hover = -1; tip.hidden = true; draw(); }
    chartCanvas.addEventListener('pointermove', onMove);
    chartCanvas.addEventListener('pointerleave', onLeave);

    // table view: ten evenly spaced rows, plus all samples as CSV
    function renderTable() {
      const ks = keys(), L = C.article.labels;
      const idx = [];
      for (let i = 0; i < 10 && samples.length; i++) idx.push(Math.round(i * (samples.length - 1) / 9));
      const rows = [...new Set(idx)].map((j) => samples[j]);
      tableBox.querySelector('.tbl').innerHTML = `<table><thead><tr><th>${esc(F.step)}</th>${calibrated() ? `<th>${esc(F.time)}</th>` : ''}${ks.map((k) => `<th>${esc(F.short[k])}</th>`).join('')}</tr></thead>
        <tbody>${rows.map((s) => `<tr><td>${num(s.t)}</td>${calibrated() ? `<td>${esc(clock(s.sec))}</td>` : ''}${ks.map((k) => `<td>${valueText(s, k)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      void L;
    }
    tableBox.addEventListener('toggle', () => { if (tableBox.open) renderTable(); });
    chartEl.querySelector('.csv').addEventListener('click', () => {
      const ks = keys();
      // the chart's quantities, then every laboratory measurement (column names in content.js)
      const mk = Object.keys(F.csvMeasures);
      const head = ['schritt', 'sekunden', ...ks, ...mk.map((k) => F.csvMeasures[k])].join(',');
      const body = samples.map((s) => [s.t, s.sec.toFixed(1), ...ks.map((k) => k === 'sources' ? s.sources : Math.round(s[k])),
        ...mk.map((k) => s.m ? s.m[k] : '')].join(','));
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([head + '\n' + body.join('\n')], { type: 'text/csv' }));
      a.download = 'physarum-messwerte.csv';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });

    // redraw the chart at most twice a second, and only when it is on screen
    function tick(now) {
      if (!dirty || now - lastDraw < 500 || !chartEl.offsetParent) return;
      dirty = false; lastDraw = now;
      draw(); renderCaption();
    }

    // the figures live in the panel (lab) or below the article (paper)
    function place(where) {
      const target = where === 'article' ? root : document.getElementById('extra-slot');
      if (target && seriesEl.parentElement !== target) { target.appendChild(seriesEl); target.appendChild(chartEl); }
      dirty = true; lastDraw = 0;
    }

    function setSim(s, m) { sim = s; model = m; dirty = true; renderCaption(); }
    function setModel(m) { if (m !== model) { model = m; reset(); } }
    function setSpacing(steps) { interval = steps; }

    document.addEventListener('click', (e) => { if (e.target.closest('.series-rec')) { e.target.blur(); record(); } });
    renderSeries(); renderCaption();
    return { afterDraw, tick, reset, place, setSim, setModel, setSpacing, get interval() { return interval; }, record, invalidate() { dirty = true; } };
  }

  global.PhysarumFigures = { create };
})(window);
