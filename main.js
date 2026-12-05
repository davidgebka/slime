// UI wiring and main loop.
(function () {
  'use strict';
  const { Sim } = window.Physarum;
  const { SCENARIOS, applyScenario } = window.PhysarumScenarios;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => document.querySelectorAll(s);
  const canvas = $('#view');
  const stage = $('#stage');
  const cursor = $('#cursor');

  const TOOLS = [
    { id: 'seed',   label: 'Impfen',   color: '--slime',     hint: 'schleimpilz ansiedeln' },
    { id: 'food',   label: 'Futter',   color: '--food',      hint: 'zucker · lockt an, nährt, wird verbraucht' },
    { id: 'poison', label: 'Gift',     color: '--poison',    hint: 'stößt ab · tötet bei berührung' },
    { id: 'repel',  label: 'Abstoßer', color: '--repel',     hint: 'wie licht · wird gemieden, tötet nicht' },
    { id: 'wall',   label: 'Wand',     color: '--wall-edge', hint: 'undurchdringlich' },
    { id: 'erase',  label: 'Radierer', color: '--text-dim',  hint: 'entfernt alles', ring: true },
  ];

  const PARAMS = [
    { k: 'sa', label: 'Sensorwinkel', min: 5, max: 90, step: 0.5, unit: '°' },
    { k: 'ra', label: 'Drehwinkel', min: 5, max: 90, step: 0.5, unit: '°' },
    { k: 'so', label: 'Sensordistanz', min: 1, max: 30, step: 1 },
    { k: 'ss', label: 'Schrittweite', min: 0.3, max: 3, step: 0.1 },
    { k: 'dep', label: 'Spur-Ablage', min: 0.5, max: 20, step: 0.5 },
    { k: 'trailDecay', label: 'Verblassen', min: 0.01, max: 0.5, step: 0.01 },
    { k: 'trailDiff', label: 'Diffusion', min: 0, max: 1, step: 0.05 },
    { k: 'chemW', label: 'Duft-Gewicht', min: 0, max: 4, step: 0.1 },
    { k: 'growth', label: 'Wachstum', min: 0, max: 0.2, step: 0.005 },
    { k: 'growthFood', label: 'Futter-Bonus', min: 0, max: 1, step: 0.05 },
    { k: 'hunger', label: 'Hunger', min: 0, max: 0.02, step: 0.0005 },
    { k: 'maxAgents', label: 'Max. Agenten', min: 1000, max: 200000, step: 1000 },
  ];

  const TUBE_PARAMS = [
    { k: 'mu', label: 'Selektion μ', min: 1, max: 2.5, step: 0.05 },
    { k: 'gamma', label: 'Abbau γ', min: 0.2, max: 3, step: 0.05 },
    { k: 'flow', label: 'Fluss I₀', min: 0.2, max: 5, step: 0.1 },
    { k: 'tdt', label: 'Röhren-Tempo', min: 0.02, max: 0.5, step: 0.01 },
    { k: 'tubeW', label: 'Kopplung Lenkung', min: 0, max: 60, step: 1, only: 'coupled' },
    { k: 'tubeFeed', label: 'Kopplung Versorgung', min: 0, max: 2, step: 0.05, only: 'coupled' },
    { k: 'dBase', label: 'Plasmaschicht', min: 0.01, max: 0.5, step: 0.01, only: 'coupled' },
    { k: 'iters', label: 'Löser-Iterationen', min: 5, max: 60, step: 1 },
  ];

  // the living organism (see SCIENCE.md for the sources)
  const BIO_PARAMS = [
    { k: 'mucusW', label: 'Schleim meiden', min: 0, max: 60, step: 1 },
    { k: 'mucusHalfLife', label: 'Schleim-Halbwertszeit', min: 1, max: 200, step: 1, unit: ' h' },
    { k: 'chemLog', label: 'Duft-Empfindlichkeit', min: 0, max: 40, step: 1 },
    { k: 'cohesion', label: 'Zusammenhalt', min: 0, max: 4, step: 1 },
    { k: 'turnover', label: 'Rückbau hinten', min: 0, max: 0.1, step: 0.005 },
    { k: 'foodYield', label: 'Futter-Ertrag', min: 0, max: 20, step: 0.5 },
  ];

  const MODEL_NOTES = {
    plasmodium: 'ein einziger riesiger zellkörper · begrenzte masse · meidet die eigene schleimspur · röhren tragen den strom',
    agents: 'jones · agenten folgen ihrer spur, wachsen und sterben',
    tubes: 'tero · röhrennetz passt sich dem fluss zwischen den futterquellen an',
    combined: 'agenten erkunden · röhren optimieren den transport und lenken zurück',
  };
  const MODEL_HINTS = {
    tubes: { seed: 'röhrengitter auffüllen', erase: 'röhren durchtrennen · entfernt alles' },
  };

  const PRESETS = {
    net:     { sa: 22.5, ra: 45,   so: 9 },
    branch:  { sa: 20,   ra: 70,   so: 7 },
    compact: { sa: 45,   ra: 22.5, so: 9 },
  };

  const MODES = ['pixel', 'body', 'gloss'];
  const STEPS_PER_SEC = 60;  // simulation rate at tempo 1×, independent of the display's refresh rate
  const STEP_BUDGET_MS = 14; // never spend more than this on simulation per frame

  const state = {
    tool: 'food', brush: 5, scale: 2, running: true, speed: 1, model: 'agents',
    scenario: 'dish', seed: newSeed(),
    painting: false, paintTool: null, last: null,
  };

  let sim, renderer, uiReady = false;
  function newSeed() { return 1 + Math.floor(Math.random() * 99999); }
  const colorOf = {};
  const readToolColors = () => {
    const cs = getComputedStyle(document.documentElement);
    for (const t of TOOLS) colorOf[t.id] = cs.getPropertyValue(t.color).trim();
  };

  // ---- setup ------------------------------------------------------------
  function init(keepParams) {
    const W = Math.max(40, Math.floor(stage.clientWidth / state.scale));
    const H = Math.max(40, Math.floor(stage.clientHeight / state.scale));
    const oldP = sim && keepParams ? Object.assign({}, sim.p) : null;
    sim = new Sim(W, H);
    if (oldP) Object.assign(sim.p, oldP, { maxAgents: Math.round(W * H * 0.12) });
    renderer.setSim(sim);
    fit();
    loadScenario(state.scenario, state.seed);
    // a new grid size rebuilds the scenario with the same seed, but keeps the user's settings
    if (oldP) { Object.assign(sim.p, oldP, { maxAgents: Math.round(W * H * 0.12) }); syncParams(); }
  }

  // ---- scenarios --------------------------------------------------------
  // build a scenario from its seed; the seed is kept in the URL (#maze-1234)
  function loadScenario(id, seed) {
    const sc = SCENARIOS.find((x) => x.id === id) || SCENARIOS[0];
    state.scenario = sc.id; state.seed = seed;
    applyScenario(sim, sc, seed);
    const m = sc.model || state.model;
    if (uiReady) setModel(m); else { state.model = m; sim.setModel(m); }
    if (m === 'tubes') sim.tubes.resetLattice();
    syncParams();
    $$('#scenarios button[data-scenario]').forEach((b) => b.classList.toggle('on', b.dataset.scenario === sc.id));
    $('#scenario-note').textContent = sc.text;
    $('#seed').textContent = sc.id === 'empty' ? '–' : seed;
    history.replaceState(null, '', '#' + sc.id + (sc.id === 'empty' ? '' : '-' + seed));
  }
  function scenarioFromHash() {
    const m = /^#([a-z]+)(?:-(\d+))?$/.exec(location.hash);
    if (m && SCENARIOS.some((x) => x.id === m[1])) { state.scenario = m[1]; if (m[2]) state.seed = +m[2]; }
  }

  // fit the canvas into the stage, keeping the grid's aspect ratio
  function fit() {
    if (!sim) return;
    const k = Math.min(stage.clientWidth / sim.W, stage.clientHeight / sim.H);
    const w = Math.floor(sim.W * k), h = Math.floor(sim.H * k);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    renderer.resize(w, h);
  }

  // ---- UI building ------------------------------------------------------
  function slider(def, get, set, fmt) {
    const wrap = document.createElement('div');
    wrap.className = 'param';
    wrap.innerHTML = `<div class="row"><span>${def.label}</span><span class="val"></span></div>
      <input type="range" min="${def.min}" max="${def.max}" step="${def.step}">`;
    const input = wrap.querySelector('input'), val = wrap.querySelector('.val');
    const show = () => { val.textContent = fmt ? fmt(get()) : get() + (def.unit || ''); };
    input.addEventListener('input', () => { set(parseFloat(input.value)); show(); });
    wrap.sync = () => { input.value = get(); show(); };
    wrap.sync();
    return wrap;
  }

  const paramEls = [];
  let brushEl;
  function buildUI() {
    const tools = $('#tools');
    TOOLS.forEach((t, i) => {
      const b = document.createElement('button');
      b.dataset.tool = t.id;
      b.innerHTML = `<span class="swatch${t.ring ? ' ring' : ''}" style="--c: var(${t.color})"></span>${t.label}<kbd>${i + 1}</kbd>`;
      b.onclick = () => setTool(t.id);
      tools.appendChild(b);
    });
    $('#brush-slot').appendChild(brushEl = slider(
      { label: 'Pinsel', min: 1, max: 40, step: 1 }, () => state.brush, (v) => { state.brush = v; updateCursor(); }));
    $('#speed-slot').appendChild(slider(
      { label: 'Tempo', min: 1, max: 8, step: 1 }, () => state.speed, (v) => state.speed = v, (v) => v + '×'));

    const params = $('#params');
    for (const d of PARAMS) {
      const fmt = d.k === 'maxAgents' ? (v) => (v / 1000).toFixed(0) + 'k' : (v) => (+v.toFixed(4)) + (d.unit || '');
      const el = slider(d, () => sim.p[d.k], (v) => { sim.p[d.k] = v; if (d.k === 'maxAgents') sim.ensureCap(v); markPreset(); }, fmt);
      paramEls.push(el); params.appendChild(el);
    }
    for (const d of BIO_PARAMS) {
      const el = slider(d, () => sim.p[d.k], (v) => { sim.p[d.k] = v; }, (v) => (+v.toFixed(4)) + (d.unit || ''));
      paramEls.push(el); $('#bio-params').appendChild(el);
    }
    for (const d of TUBE_PARAMS) {
      const el = slider(d, () => sim.p[d.k], (v) => { sim.p[d.k] = v; }, (v) => String(+v.toFixed(3)));
      el.dataset.only = d.only || '';
      paramEls.push(el); $('#tube-params').appendChild(el);
    }
    const scen = $('#scenarios');
    for (const sc of SCENARIOS) {
      const b = document.createElement('button');
      b.dataset.scenario = sc.id; b.textContent = sc.name;
      b.onclick = () => loadScenario(sc.id, state.seed);
      scen.appendChild(b);
    }
    const reroll = document.createElement('button');
    reroll.innerHTML = '⟳ Würfeln<kbd>N</kbd>';
    reroll.title = 'gleiches Szenario, neuer Zufall';
    reroll.onclick = () => loadScenario(state.scenario, newSeed());
    scen.appendChild(reroll);
    $$('#scenarios button[data-scenario]').forEach((b) => b.classList.toggle('on', b.dataset.scenario === state.scenario));
    $$('#model button').forEach((b) => b.onclick = () => setModel(b.dataset.model));
    $('#tube-reset').onclick = () => {
      if (sim.model === 'tubes') sim.tubes.resetLattice(); else sim.tubes.clear();
      sim.version++;
    };

    $$('#mode button').forEach((b) => b.onclick = () => setMode(b.dataset.mode));
    $$('#presets button').forEach((b) => b.onclick = () => { Object.assign(sim.p, PRESETS[b.dataset.preset]); syncParams(); });
    $$('#scale button').forEach((b) => b.onclick = () => { state.scale = +b.dataset.scale; markScale(); init(true); });
    $('#field').onchange = (e) => { renderer.showField = e.target.checked; e.target.blur(); };
    $('#play').onclick = togglePlay;
    $('#m-play').onclick = togglePlay;
    $('#panel-toggle').onclick = () => {
      const open = $('#panel').classList.toggle('open');
      $('#panel-toggle').setAttribute('aria-expanded', open);
      // the stage changes size: refit the canvas (the grid stays)
      requestAnimationFrame(fit);
    };
    $('#step').onclick = singleStep;
    $('#clear-slime').onclick = () => sim.clearSlime();
    $('#clear-all').onclick = () => sim.clearAll();

    // panel buttons must not keep keyboard focus, or Space would also "click" them
    $$('#panel button').forEach((b) => b.addEventListener('click', () => b.blur()));

    uiReady = true;
    setTool(state.tool); setMode('body'); markScale(); syncPlay(); setModel(state.model);
    if (state.model === 'tubes') sim.tubes.resetLattice();
  }

  function syncParams() { paramEls.forEach((e) => e.sync()); markPreset(); }
  function markPreset() {
    $$('#presets button').forEach((b) => {
      const p = PRESETS[b.dataset.preset];
      b.classList.toggle('on', Object.keys(p).every((k) => sim.p[k] === p[k]));
    });
  }
  function markScale() { $$('#scale button').forEach((b) => b.classList.toggle('on', +b.dataset.scale === state.scale)); }
  function setTool(id) {
    state.tool = id;
    $$('#tools button').forEach((b) => b.classList.toggle('on', b.dataset.tool === id));
    const t = TOOLS.find((t) => t.id === id);
    const special = MODEL_HINTS[state.model] && MODEL_HINTS[state.model][id];
    $('#hint').textContent = t.label + ' · ' + (special || t.hint);
    updateCursor();
  }
  function setModel(m) {
    state.model = m;
    sim.setModel(m);
    $$('#model button').forEach((b) => b.classList.toggle('on', b.dataset.model === m));
    $('#model-note').textContent = MODEL_NOTES[m];
    $('#tube-section').hidden = m === 'agents';
    $('#agent-section').hidden = m === 'tubes';
    $('#bio-section').hidden = m !== 'plasmodium';
    $('#scalebar').hidden = m !== 'plasmodium';
    $('#tube-reset').textContent = m === 'tubes' ? 'Röhrengitter neu' : 'Röhren entfernen';
    $$('#tube-params .param').forEach((el) => { el.hidden = el.dataset.only === 'coupled' && !sim.coupled; });
    setTool(state.tool);
  }
  function setMode(m) {
    renderer.mode = m;
    $$('#mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
  }
  function togglePlay() { state.running = !state.running; syncPlay(); }
  function singleStep() { state.running = false; syncPlay(); sim.step(); }
  function syncPlay() {
    $('#play').innerHTML = state.running ? '❚❚ Pause<kbd>␣</kbd>' : '▶ Start<kbd>␣</kbd>';
    $('#m-play').textContent = state.running ? '❚❚' : '▶';
  }

  // ---- input ------------------------------------------------------------
  function cellPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * sim.W, y: (e.clientY - r.top) / r.height * sim.H };
  }
  function updateCursor(e) {
    if (e) { cursor.style.left = e.clientX + 'px'; cursor.style.top = e.clientY + 'px'; }
    const px = state.brush * 2 * canvas.getBoundingClientRect().width / (sim ? sim.W : 1);
    cursor.style.width = cursor.style.height = Math.max(4, px) + 'px';
    cursor.style.borderColor = colorOf[state.painting ? state.paintTool : state.tool];
  }
  function paintLine(a, b, tool) {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.ceil(d / Math.max(0.75, state.brush * 0.5)));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      sim.paint(tool, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, state.brush);
    }
  }
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    state.painting = true;
    state.paintTool = e.button === 2 ? 'erase' : state.tool;
    state.last = cellPos(e);
    sim.paint(state.paintTool, state.last.x, state.last.y, state.brush);
    updateCursor(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    updateCursor(e);
    if (!state.painting) return;
    const p = cellPos(e);
    paintLine(state.last, p, state.paintTool);
    state.last = p;
  });
  const stop = (e) => { state.painting = false; updateCursor(e); };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
  canvas.addEventListener('pointerenter', (e) => { cursor.hidden = e.pointerType === 'touch'; updateCursor(e); });
  canvas.addEventListener('pointerleave', () => cursor.hidden = true);

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k >= '1' && k <= '6') setTool(TOOLS[+k - 1].id);
    else if (k === ' ') { e.preventDefault(); togglePlay(); }
    else if (k === 'm' || k === 'M') setMode(MODES[(MODES.indexOf(renderer.mode) + 1) % MODES.length]);
    else if (k === 'n' || k === 'N') loadScenario(state.scenario, newSeed());
    else if (k === 't' || k === 'T') { const ms = ['plasmodium', 'agents', 'tubes', 'combined']; setModel(ms[(ms.indexOf(state.model) + 1) % ms.length]); }
    else if (k === 'f' || k === 'F') { const c = $('#field'); c.checked = !c.checked; renderer.showField = c.checked; }
    else if (k === '.') singleStep();
    else if (k === '[') { state.brush = Math.max(1, state.brush - 1); brushEl.sync(); updateCursor(); }
    else if (k === ']') { state.brush = Math.min(40, state.brush + 1); brushEl.sync(); updateCursor(); }
    else if (k === 'c' || k === 'C') sim.clearSlime();
  });

  let resizeTimer = 0;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(fit, 100); });

  // ---- loop -------------------------------------------------------------
  let frames = 0, fps = 0, lastT = performance.now(), simMs = 0, statusT = 0;
  const status = $('#status');
  const pad = (n, l) => String(n).padStart(l, '0');
  // simulated time of the calibrated plasmodium model
  function clock(s) {
    const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    return h ? `${h}h ${pad(m, 2)}m` : `${m}m ${pad(Math.floor(s) % 60, 2)}s`;
  }
  // a 1 cm bar (or 1 mm on tiny dishes) in canvas pixels
  function updateScaleBar() {
    const pxPerMM = canvas.getBoundingClientRect().width / sim.W / sim.mmPerCell;
    const mm = pxPerMM * 10 > 30 ? 10 : 5;
    $('#scalebar i').style.width = (pxPerMM * mm).toFixed(1) + 'px';
    $('#scalebar span').textContent = mm === 10 ? '1 cm' : '5 mm';
    $('#sec-per-step').textContent = sim.secPerStep.toFixed(1) + ' s';
    $('#dish-mm').textContent = (sim.p.dishMM / 10).toFixed(0) + ' cm';
  }

  let acc = 0, prevNow = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - prevNow) / 1000); // clamp after hidden tabs / stalls
    prevNow = now;
    if (state.running) {
      acc += dt * STEPS_PER_SEC * state.speed;
      const t0 = performance.now();
      let n = 0;
      while (acc >= 1) {
        sim.step(); acc -= 1; n++;
        if (performance.now() - t0 > STEP_BUDGET_MS) { acc = 0; break; } // too slow: drop the backlog
      }
      if (n) simMs = simMs * 0.9 + (performance.now() - t0) / n * 0.1;
    }
    renderer.draw();
    frames++;
    if (now - lastT > 500) { fps = Math.round(frames * 1000 / (now - lastT)); frames = 0; lastT = now; }
    if (now - statusT > 250) {
      statusT = now;
      const tb = sim.tubes && sim.model !== 'agents'
        ? `<span class="opt"> · Röhren <b>${sim.tubes.solveMs.toFixed(1)}ms</b></span> · Quellen <b>${sim.tubes.active}/${sim.tubes.terminals.length}</b>` : '';
      const bio = sim.model === 'plasmodium';
      const ag = sim.model === 'tubes' ? '' : ` · ${bio ? 'Zellkörper' : 'Agenten'} <b>${sim.n}</b>`;
      const t = bio ? `<b>${clock(sim.seconds)}</b><span class="opt"> · T <b>${pad(sim.t, 6)}</b></span>` : `T <b>${pad(sim.t, 6)}</b>`;
      if (bio) updateScaleBar();
      status.innerHTML = `${t}${ag}${tb}<span class="opt"> · FPS <b>${fps}</b> · Schritt <b>${simMs.toFixed(1)}ms</b> · <b>${sim.W}×${sim.H}</b></span>${state.running ? '' : ' · <b>pausiert</b>'}`;
    }
    requestAnimationFrame(frame);
  }

  try {
    renderer = new Renderer(canvas);
  } catch (err) {
    stage.innerHTML = `<p class="error">${err.message}</p>`;
    throw err;
  }
  readToolColors();
  window.app = { get sim() { return sim; }, get renderer() { return renderer; }, init };
  scenarioFromHash();
  init(false);
  buildUI();
  requestAnimationFrame(frame);
})();
