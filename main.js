// UI wiring and main loop.
(function () {
  'use strict';
  const { Sim } = window.Physarum;
  const $ = (s) => document.querySelector(s);
  const canvas = $('#view');
  const stage = $('#stage');

  const TOOLS = [
    { id: 'seed',   label: 'Impfen',    color: '--slime',  hint: 'schleimpilz ansiedeln' },
    { id: 'food',   label: 'Futter',    color: '--food',   hint: 'zucker · lockt an, nährt, wird verbraucht' },
    { id: 'poison', label: 'Gift',      color: '--poison', hint: 'stößt ab · tötet bei berührung' },
    { id: 'repel',  label: 'Abstoßer',  color: '--repel',  hint: 'wie licht · wird gemieden, tötet nicht' },
    { id: 'wall',   label: 'Wand',      color: '--wall-edge', hint: 'undurchdringlich' },
    { id: 'erase',  label: 'Radierer',  color: '--text-dim', hint: 'entfernt alles', ring: true },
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

  const PRESETS = {
    net:     { sa: 22.5, ra: 45, so: 9 },
    branch:  { sa: 20,   ra: 70, so: 7 },
    compact: { sa: 45,   ra: 22.5, so: 9 },
  };

  const state = {
    tool: 'food', brush: 5, scale: 2, running: true, speed: 1,
    mouse: null, painting: false, paintTool: null, last: null,
  };

  let sim, renderer;

  // ---- setup ------------------------------------------------------------
  function init(keepParams) {
    const W = Math.max(40, Math.floor(stage.clientWidth / state.scale));
    const H = Math.max(40, Math.floor(stage.clientHeight / state.scale));
    const oldP = sim && keepParams ? Object.assign({}, sim.p) : null;
    sim = new Sim(W, H);
    if (oldP) { Object.assign(sim.p, oldP); sim.p.maxAgents = Math.round(W * H * 0.12); }
    canvas.width = W * state.scale; canvas.height = H * state.scale;
    canvas.style.width = canvas.width + 'px'; canvas.style.height = canvas.height + 'px';
    renderer = new Renderer(sim, canvas);
    renderer.mode = $('#mode .on') ? $('#mode .on').dataset.mode : 'pixel';
    renderer.showField = $('#field').checked;
    demoScene();
    syncParams();
  }

  function demoScene() {
    const W = sim.W, H = sim.H, cx = W / 2, cy = H / 2;
    const R = Math.min(W, H) * 0.36;
    const fr = Math.max(2, Math.round(Math.min(W, H) * 0.012));
    sim.paint('seed', cx, cy, fr * 2);
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * Math.PI * 2 + 0.3;
      const rr = R * (0.65 + 0.35 * ((k * 37) % 5) / 4);
      sim.paint('food', cx + Math.cos(a) * rr * (W / H > 1.3 ? 1.5 : 1), cy + Math.sin(a) * rr, fr);
    }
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
  function buildUI() {
    const tools = $('#tools');
    TOOLS.forEach((t, i) => {
      const b = document.createElement('button');
      b.dataset.tool = t.id;
      b.innerHTML = `<span class="swatch${t.ring ? ' ring' : ''}" style="--c: var(${t.color})"></span>${t.label}<kbd>${i + 1}</kbd>`;
      b.onclick = () => setTool(t.id);
      tools.appendChild(b);
    });
    $('#brush-slot').appendChild(paramEls.brush = slider(
      { label: 'Pinsel', min: 1, max: 40, step: 1 }, () => state.brush, (v) => state.brush = v));
    $('#speed-slot').appendChild(slider(
      { label: 'Tempo', min: 1, max: 6, step: 1 }, () => state.speed, (v) => state.speed = v, (v) => v + '×'));

    const params = $('#params');
    for (const d of PARAMS) {
      const fmt = d.k === 'maxAgents' ? (v) => (v / 1000).toFixed(0) + 'k'
        : (v) => (+v.toFixed(4)) + (d.unit || '');
      const el = slider(d, () => sim.p[d.k], (v) => { sim.p[d.k] = v; if (d.k === 'maxAgents') sim.ensureCap(v); markPreset(); }, fmt);
      paramEls.push(el); params.appendChild(el);
    }

    document.querySelectorAll('#mode button').forEach((b) => b.onclick = () => setMode(b.dataset.mode));
    document.querySelectorAll('#presets button').forEach((b) => b.onclick = () => {
      Object.assign(sim.p, PRESETS[b.dataset.preset]); syncParams();
    });
    document.querySelectorAll('#scale button').forEach((b) => b.onclick = () => {
      state.scale = +b.dataset.scale; markScale(); init(true);
    });
    $('#field').onchange = (e) => renderer.showField = e.target.checked;
    $('#play').onclick = togglePlay;
    $('#step').onclick = () => { state.running = false; syncPlay(); sim.step(); };
    $('#clear-slime').onclick = () => sim.clearSlime();
    $('#clear-all').onclick = () => sim.clearAll();

    setTool(state.tool); setMode('pixel'); markScale(); syncPlay();
  }

  function syncParams() { paramEls.forEach((e) => e.sync()); markPreset(); }
  function markPreset() {
    document.querySelectorAll('#presets button').forEach((b) => {
      const p = PRESETS[b.dataset.preset];
      b.classList.toggle('on', Object.keys(p).every((k) => sim.p[k] === p[k]));
    });
  }
  function markScale() {
    document.querySelectorAll('#scale button').forEach((b) => b.classList.toggle('on', +b.dataset.scale === state.scale));
  }
  function setTool(id) {
    state.tool = id;
    document.querySelectorAll('#tools button').forEach((b) => b.classList.toggle('on', b.dataset.tool === id));
    const t = TOOLS.find((t) => t.id === id);
    $('#hint').textContent = t.label + ' · ' + t.hint;
  }
  function setMode(m) {
    if (renderer) renderer.mode = m;
    document.querySelectorAll('#mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
  }
  function togglePlay() { state.running = !state.running; syncPlay(); }
  function syncPlay() { $('#play').innerHTML = state.running ? '❚❚ Pause<kbd>␣</kbd>' : '▶ Start<kbd>␣</kbd>'; }

  // ---- input ------------------------------------------------------------
  function cellPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / state.scale, y: (e.clientY - r.top) / state.scale };
  }
  function paintLine(a, b, tool) {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const stepLen = Math.max(1, state.brush * 0.5);
    const n = Math.max(1, Math.ceil(d / stepLen));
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
    const p = cellPos(e);
    state.last = p;
    sim.paint(state.paintTool, p.x, p.y, state.brush);
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = cellPos(e);
    state.mouse = p;
    if (state.painting) { paintLine(state.last, p, state.paintTool); state.last = p; }
  });
  const stop = () => { state.painting = false; };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
  canvas.addEventListener('pointerleave', () => { state.mouse = null; });

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
    const k = e.key;
    if (k >= '1' && k <= '6') setTool(TOOLS[+k - 1].id);
    else if (k === ' ') { e.preventDefault(); togglePlay(); }
    else if (k === 'm' || k === 'M') setMode(renderer.mode === 'pixel' ? 'body' : 'pixel');
    else if (k === 'f' || k === 'F') { const c = $('#field'); c.checked = !c.checked; renderer.showField = c.checked; }
    else if (k === '.') { state.running = false; syncPlay(); sim.step(); }
    else if (k === '[') { state.brush = Math.max(1, state.brush - 1); paramEls.brush.sync(); }
    else if (k === ']') { state.brush = Math.min(40, state.brush + 1); paramEls.brush.sync(); }
    else if (k === 'c' || k === 'C') sim.clearSlime();
  });

  // ---- loop -------------------------------------------------------------
  let frames = 0, fps = 0, lastT = performance.now();
  const status = $('#status');
  const pad = (n, l) => String(n).padStart(l, '0');

  function drawCursor() {
    if (!state.mouse) return;
    const ctx = renderer.ctx, s = state.scale;
    const t = TOOLS.find((t) => t.id === (state.painting ? state.paintTool : state.tool));
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue(t.color).trim();
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(state.mouse.x * s, state.mouse.y * s, Math.max(2, state.brush * s), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    if (state.running) for (let i = 0; i < state.speed; i++) sim.step();
    renderer.draw();
    drawCursor();
    frames++;
    if (now - lastT > 500) { fps = Math.round(frames * 1000 / (now - lastT)); frames = 0; lastT = now; }
    status.innerHTML = `T <b>${pad(sim.t, 6)}</b> · Agenten <b>${sim.n}</b> · FPS <b>${fps}</b> · <b>${sim.W}×${sim.H}</b>${state.running ? '' : ' · <b>pausiert</b>'}`;
    requestAnimationFrame(frame);
  }

  window.app = { get sim() { return sim; }, get renderer() { return renderer; } };
  init(false);
  buildUI();
  requestAnimationFrame(frame);
})();
