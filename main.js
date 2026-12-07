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

  const C = window.PhysarumContent;
  const UI = window.PhysarumUI;
  const Themes = window.PhysarumThemes, { THEMES } = Themes;
  const Article = window.PhysarumArticle;
  // numbers in the active theme's typesetting (the article theme writes 1,5 and 10 000)
  const tracker = window.PhysarumMetrics.tracker(1200);
  let measureT = -1e9;
  const fmtNum = (v) => theme.decimal === ',' ? Article.num(v) : String(v);
  const TOOLS = C.tools;
  const MODEL_NOTES = Object.fromEntries(C.models.map((m) => [m.id, m.note]));
  const PRESETS = Object.fromEntries(C.presets.map((p) => [p.id, p.values]));

  const MODES = ['pixel', 'body', 'gloss', 'photo'];
  const STEPS_PER_SEC = 60;  // simulation rate at tempo 1×, independent of the display's refresh rate
  const STEP_BUDGET_MS = 14; // never spend more than this on simulation per frame

  const state = {
    tool: 'food', brush: 5, protein: 67, scale: 2, running: true, speed: 1, model: 'agents',
    scenario: 'dish', seed: newSeed(),
    painting: false, paintTool: null, last: null,
  };

  let sim, renderer, figures, uiReady = false;
  // the theme was chosen in index.html before the first paint
  state.theme = THEMES[document.documentElement.dataset.theme] ? document.documentElement.dataset.theme : Themes.DEFAULT;
  let theme = THEMES[state.theme];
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
    sim.foodProtein = state.protein / 100;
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
    if (figures) { figures.setSim(sim, sc.model || state.model); figures.reset(); }
    measureT = -1e9; tracker.reset();
    const m = sc.model || state.model;
    if (uiReady) setModel(m); else { state.model = m; sim.setModel(m); }
    if (m === 'tubes') sim.tubes.resetLattice();
    syncParams();
    $$('#scenarios button[data-scenario]').forEach((b) => b.classList.toggle('on', b.dataset.scenario === sc.id));
    $('#scenario-note').textContent = (C.scenarios[sc.id] && C.scenarios[sc.id].note) || sc.text;
    $('#seed').textContent = sc.id === 'empty' ? '–' : seed;
    writeHash();
    markArticle();
  }
  // the address holds scenario, seed and a theme other than the default: #trap-coated-12~paper
  function writeHash() {
    const t = state.theme === Themes.DEFAULT ? '' : '~' + state.theme;
    history.replaceState(null, '', '#' + state.scenario + (state.scenario === 'empty' ? '' : '-' + state.seed) + t);
  }
  function scenarioFromHash() {
    const m = /^#([a-z]+(?:-[a-z]+)*)(?:-(\d+))?(?:~[a-z]+)?$/.exec(location.hash);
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
  // the panel markup comes from ui.js (built at startup); here only the behaviour
  const paramEls = [];
  let brushEl, speedEl, intervalEl, proteinEl;
  function buildUI() {
    $$('#tools button').forEach((b) => b.onclick = () => setTool(b.dataset.tool));
    $('#brush-slot').appendChild(brushEl = UI.slider(C.brush, () => state.brush, (v) => { state.brush = v; updateCursor(); }));
    $('#brush-slot').appendChild(proteinEl = UI.slider(C.protein, () => state.protein, (v) => { state.protein = v; sim.foodProtein = v / 100; }));
    $('#speed-slot').appendChild(speedEl = UI.slider(C.speed, () => state.speed, (v) => state.speed = v));
    $('#interval-slot').appendChild(intervalEl = UI.slider(C.interval, () => figures.interval, (v) => figures.setSpacing(v)));

    const addParams = (defs, slot, after) => {
      for (const d of defs) {
        const el = UI.slider(d, () => sim.p[d.k], (v) => { sim.p[d.k] = v; if (after) after(d, v); });
        el.dataset.only = d.only || '';
        paramEls.push(el); slot.appendChild(el);
      }
    };
    addParams(C.params.agents, $('#params'), (d, v) => { if (d.k === 'maxAgents') sim.ensureCap(v); markPreset(); });
    addParams(C.params.bio, $('#bio-params'));
    addParams(C.params.env, $('#env-params'));
    addParams(C.params.tubes, $('#tube-params'));

    $$('#scenarios button[data-scenario]').forEach((b) => {
      b.onclick = () => loadScenario(b.dataset.scenario, state.seed);
      b.classList.toggle('on', b.dataset.scenario === state.scenario);
    });
    $('#reroll').onclick = () => loadScenario(state.scenario, newSeed());
    $$('#model button').forEach((b) => b.onclick = () => setModel(b.dataset.model));
    $('#tube-reset').onclick = () => {
      if (sim.model === 'tubes') sim.tubes.resetLattice(); else sim.tubes.clear();
      sim.version++;
    };

    $$('#mode button').forEach((b) => b.onclick = () => setMode(b.dataset.mode));
    $$('#presets button').forEach((b) => b.onclick = () => { Object.assign(sim.p, PRESETS[b.dataset.preset]); syncParams(); });
    $$('#scale button').forEach((b) => b.onclick = () => { state.scale = +b.dataset.scale; markScale(); init(true); });
    $('#field').onchange = (e) => { renderer.showField = e.target.checked; e.target.blur(); markArticle(); };
    $('#agar').onchange = (e) => { renderer.agar = e.target.checked; e.target.blur(); markArticle(); };
    $$('.theme-toggle').forEach((b) => b.onclick = () => { b.blur(); setTheme(Themes.next(state.theme)); });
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
    $('#clear-all').onclick = () => { sim.clearAll(); figures.reset(); markArticle(); };

    // panel buttons must not keep keyboard focus, or Space would also "click" them
    $$('#panel button').forEach((b) => b.addEventListener('click', () => b.blur()));

    uiReady = true;
    syncThemeToggle();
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
    if (proteinEl) proteinEl.hidden = id !== 'food';   // protein share only matters for food
    $$('#tools button').forEach((b) => b.classList.toggle('on', b.dataset.tool === id));
    const t = TOOLS.find((t) => t.id === id);
    const special = C.modelHints[state.model] && C.modelHints[state.model][id];
    $('#hint').textContent = t.label + ' · ' + (special || t.hint);
    $('#tool-hint').textContent = t.label + ': ' + (special || t.hint) + '.';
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
    $('#env-section').hidden = m !== 'plasmodium';
    $('#scalebar').hidden = m !== 'plasmodium';
    $('#tube-reset').textContent = m === 'tubes' ? C.text.tubeLattice : C.text.tubeClear;
    $$('#tube-params .param').forEach((el) => { el.hidden = el.dataset.only === 'coupled' && !sim.coupled; });
    setTool(state.tool);
    if (figures) figures.setModel(m);
    syncOverlays();
    markArticle();
  }
  function setMode(m) {
    renderer.mode = m;
    $$('#mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
    $('#agar-row').hidden = m !== 'photo';
    syncOverlays();
    markArticle();
  }
  // labels drawn on the figure (article theme): ink on the light schema, white on the dark views
  function syncOverlays() {
    if (!renderer) return;
    $('#plate').dataset.ground = renderer.views[renderer.mode] === 'schema' ? 'light' : 'dark';
    const north = $('#fig-north');
    north.textContent = C.article.north;
    north.hidden = state.scenario !== 'tokyo';
    $('#fig-time').hidden = state.model !== 'plasmodium';
  }

  // ---- themes -------------------------------------------------------------
  async function setTheme(id) {
    theme = await Themes.activate(id);
    state.theme = document.documentElement.dataset.theme;
    renderer.views = theme.views;
    renderer.darkfield = !!theme.darkfield;
    renderer.readColors(); readToolColors();
    UI.setNumberStyle(theme);
    syncParams(); brushEl.sync(); speedEl.sync(); intervalEl.sync();
    figures.place(theme.figures);
    syncOverlays();
    syncThemeToggle();
    writeHash();
    fit(); updateCursor();
    markArticle();
  }
  // the toggle names the theme it switches to
  function syncThemeToggle() {
    const label = THEMES[Themes.next(state.theme)].label;
    $$('.theme-toggle .label').forEach((l) => { l.textContent = label; });
  }

  // ---- article ------------------------------------------------------------
  // re-rendered at most once per frame, and only while the article theme is shown
  let articleDirty = true;
  function markArticle() { articleDirty = true; }
  function presentCells() {
    const p = { wall: false, food: false, poison: false, repel: false }, ty = sim.type;
    for (let i = 0; i < ty.length; i++) {
      const v = ty[i];
      if (v === 1) p.wall = true; else if (v === 2) p.food = true; else if (v === 3) p.poison = true; else if (v === 4) p.repel = true;
    }
    if (sim.bitterAny) { p.quinine = sim.bitter[0].some((v) => v > 0); p.caffeine = sim.bitter[1].some((v) => v > 0); }
    return p;
  }
  function renderArticle() {
    const sc = SCENARIOS.find((x) => x.id === state.scenario);
    Article.render({
      C, sc, model: state.model, view: renderer.mode, shader: renderer.views[renderer.mode], field: renderer.showField, agar: renderer.agar, seed: state.seed,
      W: sim.W, H: sim.H, present: presentCells(), signal: sim.model === 'plasmodium' && !!sim.tubes && !!sim.tubes.sigAny, secPerStep: sim.secPerStep, dishMM: sim.p.dishMM,
      hash: location.hash, scaleLabel: $('#scalebar span').textContent.replace(' ', '\u2009'),
      visible: { tubes: state.model !== 'agents', bio: state.model === 'plasmodium', env: state.model === 'plasmodium', agents: state.model !== 'tubes' },
    });
  }
  function togglePlay() { state.running = !state.running; syncPlay(); }
  function singleStep() { state.running = false; syncPlay(); sim.step(); }
  function syncPlay() { UI.setPlaying(state.running, C); }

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
  const stop = (e) => { if (state.painting) markArticle(); state.painting = false; updateCursor(e); };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
  canvas.addEventListener('pointerenter', (e) => { cursor.hidden = e.pointerType === 'touch'; updateCursor(e); });
  canvas.addEventListener('pointerleave', () => cursor.hidden = true);

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k >= '1' && k <= String(TOOLS.length)) setTool(TOOLS[+k - 1].id);
    else if (k === ' ') { e.preventDefault(); togglePlay(); }
    else if (k === 'm' || k === 'M') setMode(MODES[(MODES.indexOf(renderer.mode) + 1) % MODES.length]);
    else if (k === 'n' || k === 'N') loadScenario(state.scenario, newSeed());
    else if (k === 't' || k === 'T') { const ms = C.models.map((x) => x.id); setModel(ms[(ms.indexOf(state.model) + 1) % ms.length]); }
    else if ((k === 'g' || k === 'G') && renderer.mode === 'photo') { const c = $('#agar'); c.checked = !c.checked; renderer.agar = c.checked; markArticle(); }
    else if (k === 'f' || k === 'F') { const c = $('#field'); c.checked = !c.checked; renderer.showField = c.checked; markArticle(); }
    else if (k === 'p' || k === 'P') setTheme(Themes.next(state.theme));
    else if (k === '.') singleStep();
    else if (k === '[') { state.brush = Math.max(1, state.brush - 1); brushEl.sync(); updateCursor(); }
    else if (k === ']') { state.brush = Math.min(40, state.brush + 1); brushEl.sync(); updateCursor(); }
    else if (k === 'c' || k === 'C') sim.clearSlime();
  });

  let resizeTimer = 0;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(fit, 100); });

  // ---- loop -------------------------------------------------------------
  let frames = 0, fps = 0, lastT = performance.now(), simMs = 0, statusT = 0;
  // ---- laboratory measurements (metrics.js), about once a second ----------
  function updateMeasures() {
    const m = tracker.update(sim), M = C.measures;
    const bio = sim.model === 'plasmodium', net = sim.model !== 'agents';
    for (const r of M.rows) {
      const el = document.querySelector(`#measures [data-k="${r.k}"]`);
      if (!el) continue;
      el.hidden = (r.bio && !bio) || (r.net && !net) || (r.k === 'area' && sim.model === 'tubes');
      let v = m[r.k], txt = M.none;
      if (r.k === 'connected') txt = m.sources ? `${m.connected}/${m.sources}` : M.none;
      else if (Number.isFinite(v) && !(r.net && r.k !== 'length' && m.connected < 2)) txt = UI.formatValue(r, v * (r.scale || 1));
      const dd = el.querySelector('dd');
      if (dd.textContent !== txt) dd.textContent = txt;
    }
  }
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
    const label = mm === 10 ? '1 cm' : '5 mm';
    if ($('#scalebar span').textContent !== label) { $('#scalebar span').textContent = label; markArticle(); }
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
    figures.afterDraw();
    figures.tick(now);
    if (articleDirty && theme.article) { articleDirty = false; renderArticle(); }
    frames++;
    if (now - lastT > 500) { fps = Math.round(frames * 1000 / (now - lastT)); frames = 0; lastT = now; }
    if (now - measureT > 1000) { measureT = now; updateMeasures(); }
    if (now - statusT > 250) {
      statusT = now;
      const L = C.status;
      const tb = sim.tubes && sim.model !== 'agents'
        ? `<span class="opt"> · ${L.tubes} <b>${sim.tubes.solveMs.toFixed(1)}ms</b></span> · ${L.sources} <b>${sim.tubes.active}/${sim.tubes.terminals.length}</b>` : '';
      const bio = sim.model === 'plasmodium';
      const ag = sim.model === 'tubes' ? '' : ` · ${bio ? L.body : L.agents} <b>${sim.n}</b>`;
      const t = bio ? `<b>${clock(sim.seconds)}</b><span class="opt"> · ${L.steps} <b>${pad(sim.t, 6)}</b></span>` : `${L.steps} <b>${pad(sim.t, 6)}</b>`;
      let dt = bio && sim.intakeP + sim.intakeC > 1e-6 ? ` · ${L.diet} <b>${Math.round(sim.diet * 100)} %</b>` : '';
      if (bio && sim.stage !== 'plasmodium') dt += ` · <b>${L.stage[sim.stage]}</b>`;
      if (bio && sim.stage === 'plasmodium' && sim.coldOn) dt += ` · <b>${L.cold}</b>`;
      else if (bio && sim.stage === 'plasmodium' && sim.expectFactor < 0.95) dt += ` · <b>${L.expect}</b>`;
      if (bio && sim.innerAny && sim.stage === 'plasmodium') {
        for (let k = 0; k < 2; k++) { const h = sim.habituation(k); if (h >= 0.05) dt += ` · ${L.habit} ${L.bitter[k]} <b>${Math.round(h * 100)}\u2009%</b>`; }
      }
      if (bio && sim.stage === 'plasmodium' && sim.n && sim.hungry > 6 * 3600) dt += ` · ${L.hungry} <b>${Math.round(sim.hungry / 3600)} h</b>`;
      if (bio) updateScaleBar();
      if (theme.article) {
        if (bio) $('#fig-time').innerHTML = `<i>t</i>\u2009=\u2009${Article.clock(sim.seconds)}`;
        $('#dataline').innerHTML = Article.dataline({
          C, model: sim.model, seconds: sim.seconds, t: sim.t, n: sim.n, running: state.running,
          sources: sim.tubes && sim.model !== 'agents' && sim.tubes.terminals.length ? `${sim.tubes.active}/${sim.tubes.terminals.length}` : '',
        });
      }
      status.innerHTML = `${t}${ag}${dt}${tb}<span class="opt"> · ${L.fps} <b>${fps}</b> · ${L.step} <b>${simMs.toFixed(1)}ms</b> · <b>${sim.W}×${sim.H}</b></span>${state.running ? '' : ` · <b>${L.paused}</b>`}`;
    }
    requestAnimationFrame(frame);
  }

  UI.buildPanel($('#panel'), C, SCENARIOS);
  UI.buildFigures($('#fig-extra'), C);
  try {
    renderer = new Renderer(canvas);
  } catch (err) {
    stage.innerHTML = `<p class="error">${err.message}</p>`;
    throw err;
  }
  renderer.views = theme.views;
  renderer.darkfield = !!theme.darkfield;
  UI.setNumberStyle(theme);
  figures = window.PhysarumFigures.create({
    C, glCanvas: canvas, num: (v) => fmtNum(v), clock: Article.clock,
    isLight: () => renderer.views[renderer.mode] === 'schema',   // snapshot labels: ink on the light schema
  });
  figures.place(theme.figures);
  readToolColors();
  window.app = { get sim() { return sim; }, get renderer() { return renderer; }, get figures() { return figures; }, init };
  scenarioFromHash();
  init(false);
  buildUI();
  requestAnimationFrame(frame);
})();
