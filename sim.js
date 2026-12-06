// Physarum simulation core – agent model after Jones (2010),
// growth/shrinkage after Jones & Adamatzky. No DOM dependencies.
(function (global) {
  'use strict';

  const T_EMPTY = 0, T_WALL = 1, T_FOOD = 2, T_POISON = 3, T_REPEL = 4;
  const BLOCKED = -1e9; // sensor value for walls / outside
  const TAU = Math.PI * 2;
  // Replaceable random source: seeded for reproducible scenarios, Math.random otherwise.
  let random = Math.random;
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function setSeed(seed) { random = seed === null || seed === undefined ? Math.random : mulberry32(seed); }

  const TubesCls = typeof module !== 'undefined' && module.exports
    ? require('./tubes.js').Tubes
    : global.PhysarumTubes && global.PhysarumTubes.Tubes;
  const NB_DX = [1, 1, 0, -1, -1, -1, 0, 1], NB_DY = [0, 1, 1, 1, 0, -1, -1, -1];

  const DEFAULTS = {
    sa: 22.5,          // sensor angle (deg)
    ra: 45,            // rotation angle (deg)
    so: 9,             // sensor offset (cells)
    ss: 1,             // step size (cells)
    dep: 5,            // trail deposit per successful move
    trailDecay: 0.1,   // fraction lost per step
    trailDiff: 0.6,    // diffusion mix 0..1
    chemW: 1.0,        // weight of chemical field in sensing
    foodEmit: 6,       // attractant per food cell per step
    repelEmit: 8,      // repellent per cell per step
    poisonEmit: 10,    // poison emits repellent too
    chemDecay: 0.01,
    coverFactor: 0.35, // emission of food covered by slime
    eat: 0.002,        // food consumed per agent visit
    growth: 0.05,      // base division probability per growth tick
    growthFood: 0.35,  // extra division probability near food
    crowd: 20,         // >crowd agents in 5x5 -> may die
    shrink: 0.3,       // death probability when crowded
    hunger: 0.002,     // death probability far from food
    maxAgents: 60000,
    // tube network (see TUBES.md)
    mu: 1.3,           // selection: competition between tubes
    gamma: 1.0,        // decay of unused tubes
    flow: 1.0,         // protoplasm flow strength I0 (scaled with grid size)
    tdt: 0.1,          // adaptation time step
    tubeW: 20,         // coupling: weight of tubes in what agents sense
    tubeFeed: 1.0,     // coupling: tubes supply nutrients
    dBase: 0.1,        // conductivity of the plain plasma sheet (combined)
    iters: 30,         // max PCG iterations per solve (warm-started, stops early)
    lightDecay: 3.0,   // extra tube decay under repellent ('light', as in Tero 2010)
    tubeEvery: 2,      // combined: update tubes every n steps
    // plasmodium: the living organism (see SCIENCE.md)
    mucusDep: 0.03,    // extracellular slime laid down per step on occupied ground
    mucusHalfLife: 48, // hours until a slime trail has faded to half
    mucusW: 20,        // how strongly the front avoids its own slime trail (Reid 2012)
    chemLog: 15,       // plasmodium senses log concentration (scale of the log response)
    mucusGrowth: 0.5,  // growth into slime-covered ground is suppressed by this share
    cohesion: 2,       // plasmodium is one cell: a move needs this many neighbours at the target
    foodYield: 6,      // biomass (agents) gained per unit of food eaten
    metab: 0.00001,    // reserve burnt per agent and step (maintenance; starves over days)
    recycle: 0.998,    // share of a resorbed agent's mass returned to the reserve
    // signal and tube memory (Alim et al. 2017; Kramar & Alim 2021): food under the body
    // releases a substance that softens the tube walls; the flow spreads it along the tubes
    sigEmit: 0.5,      // release per minute at a covered food node (saturates at 1)
    sigHalfLife: 10,   // minutes
    sigDisp: 0.15,     // spreading along a tube per unit of its (filtered) flux: Taylor dispersion
    sigGrow: 2.5,      // widening of softened tubes at the expense of the others (saturating)
    sigPump: 1,        // softened tubes contract more strongly
    // bitter substances on the agar (quinine, caffeine): contact repellents without harm.
    // The plasmodium takes them up; what it holds inside dulls the aversion (habituation,
    // Boisseau et al. 2016; the memory is the absorbed substance, Boussard et al. 2019)
    bitterW: 1,        // aversion of a naive plasmodium to agar with the substance (per step onto it)
    habitK: 0.1,       // inner level (share of the agar concentration) that halves the aversion
    uptake: 6,         // hours for the inner level to approach the agar concentration on contact
    habitForget: 24,   // half-life (h) of the absorbed substance: the aversion comes back (12 h is too short for daily training, tools/training.js)
    mixTime: 1.5,      // hours for the cytoplasm to mix within one connected body
    // environment (plasmodium): see SCIENCE.md 1.10 and 3.4
    temp: 22,          // °C; activity doubles about every 7.5 °C (pulse period >10 min at 1 °C, 1–2 min at 22 °C)
    q10: 2.5,          // activity factor per 10 °C, estimated from the pulse period
    heatLimit: 30,     // °C above which activity drops (assumption; to zero 6 °C higher)
    humidity: 90,      // % relative humidity of the dish; dry air slows the plasmodium (assumption below 60 %)
    light: 0,          // illumination 0..1 (the lab keeps plasmodia in the dark)
    // cold, dry spells at regular intervals (Saigusa et al. 2008: 10 min every 60 min, three times)
    coldEvery: 0,      // minutes between the spells (0 = none)
    coldCount: 3,      // number of spells in the train
    coldLen: 10,       // minutes per spell
    coldDelay: 1,      // hours of simulated time until the first spell
    coldTemp: 17,      // °C during a spell
    coldHumidity: 55,  // % during a spell
    coldRecall: 0,     // hours after the first spell: one more single spell (0 = none)
    // anticipation: a bank of oscillators (periods 40–90 min) learns the interval of the spells
    anticipate: 0.6,   // depth of the spontaneous slowdown at an expected spell (0 = off)
    expectFade: 3,     // hours: expectations fade after the last spell
    expectMemory: 12,  // hours: the learnt interval fades (a single spell recalls it until then)
    // life cycle: sclerotium (dry, cold or hungry in the dark) and sporangia (hungry, then light)
    sclerotiumAfter: 36, // hours of stress until the plasmodium hardens to a sclerotium
    reviveAfter: 3,    // hours of moist, mild conditions until a sclerotium becomes active again
    sporeHunger: 96,   // hours without food after which light can trigger sporulation
    sporeCommit: 4,    // hours of light until sporulation is irreversible
    // nutrition (Dussutour et al. 2010): food has a protein share; growth is best at P:C 2:1
    dietTarget: 0.67,  // protein share of the diet with the best growth (P:C 2:1)
    dietWidth: 0.45,   // how fast growth drops away from the target share
    dietMemory: 6,     // hours over which the plasmodium "remembers" what it ate
    dietPull: 6,       // how much a lacking nutrient raises the attraction and intake of a food
    pump: 1,           // strength of the peristaltic pumping (tube flow without food)
    foodPump: 3,       // nodes on food contract this much harder (more flow towards food)
    pulsePeriod: 90,   // seconds per contraction cycle (1–2 min, Alim et al. 2013)
    waveLen: 1,        // contraction wavelength in body lengths (Alim et al. 2013)
    shearDelay: 120,   // seconds the tube radius lags behind the shear (Marbach et al. 2023)
    // tube radius: relaxation time and limited volume (REVIEW.md M5). After a local stimulus,
    // tubes all over the network change their size within about 15 min (Kramar & Alim 2021);
    // before, the tubes relaxed in 81 s (tdt), and an imprint vanished within minutes
    tubeTau: 900,      // s: relaxation time of a tube's radius (0: use tdt as the abstract models)
    tubeVol: 0.7,      // cap on the tube volume Σ√D·L per covered node: tubes compete for it (0: off)
    pressure: 0.3,     // a full reserve speeds up growth at the margin
    whole: 1,          // keep the body in one piece (digital topology, see cuts())
    wholeMove: 0,      // … also when moving off ground with at least this much slime (0: always, >1: never)
    split: 0,          // a bridge may tear if both halves keep at least this share (0: never)
    tipRetract: 8,     // strand ends on old slime are resorbed this much faster
    tear: 0.05,        // chance that a loop strand without a tube may tear (bridges never do)
    turnover: 0.03,    // the rear on old slime is resorbed and its mass streams to the front
    starve: 0.03,      // extra resorption while the reserve is used up
    dishMM: 140,       // physical width of the grid in mm
    secPerStep: 2.7,   // simulated seconds per step at 0.24 mm/cell: front ≈ 1.5 cm/h (SCIENCE.md)
    // Physical time and space (plasmodium; REVIEW.md M1). The step is chosen so that the front
    // moves a fixed number of cells per step: secPerStep grows with the cell size. What happens
    // at the margin of the body (moving, extending) therefore stays per step. Every other rate
    // (resorption anywhere in the body, decay, deposit, intake, upkeep, tube adaptation) is a
    // rate per second, and diffusion a constant in mm²/s. Their
    // values above are given per step of the grid on which the model was calibrated (389 cells
    // across the dish, ≈ 0.36 mm/cell, 4.05 s/step) and are converted for any other grid. The
    // sensor offset `so` is a length (in cells of that grid); the small neighbourhoods of the
    // body rules (cohesion, crowding, contact with food) stay in cells.
    refMM: 140 / 389,  // cell size (mm) of the calibration grid
  };

  class Sim {
    constructor(W, H) {
      this.W = W; this.H = H;
      this.events = [];
      const N = W * H;
      this.trail = new Float32Array(N);
      this.chem = new Float32Array(N);
      this.tmp = new Float32Array(N);
      this.type = new Uint8Array(N);
      this.food = new Float32Array(N);
      this.foodP = new Float32Array(N);   // protein share of the food in a cell (0..1)
      this.foodProtein = 0.67;            // protein share of newly painted food (balanced)
      this.intakeP = 0; this.intakeC = 0; // recently eaten protein and carbohydrate
      this.resetLife();
      this.bitter = [new Float32Array(N), new Float32Array(N)];   // quinine, caffeine on the agar (0..1)
      this.inner = [new Float32Array(N), new Float32Array(N)];    // absorbed by the body, per occupied cell
      this.bitterAny = false; this.innerAny = false; this.bitterVersion = 0;
      this.spore = new Uint8Array(N);     // sporangia heads (height 0..255) for the renderer
      this.sporeVersion = 0;
      this.occ = new Uint8Array(N);
      this.open = new Float32Array(N).fill(1); // 0 on walls: multiplicative mask for diffusion
      this.scent = new Float32Array(N); // trail + chemW*chem, BLOCKED on walls (what agents sense)
      this.sat = new Int32Array((W + 1) * (H + 1));
      this.sources = new Int32Array(0);
      this.sourcesDirty = true;
      this.version = 0;     // bumped on every change (renderer skips uploads otherwise)
      this.mapVersion = 0;  // type/food layout changed
      this.wallVersion = 0; // walls changed
      this.model = 'agents'; // 'agents' | 'tubes' | 'combined' | 'plasmodium'
      this.tube = new Float32Array(N); // tube thickness on the fine grid (rendering + coupling)
      this.tubeSig = new Float32Array(N); // signal in the tubes on the fine grid (rendering)
      this.mucus = new Float32Array(N); // extracellular slime left on the agar (0..1)
      this.chemOpen = new Float32Array(N).fill(1); // like open, but barriers let chemicals pass
      this.mucusVersion = 0;
      this.ring = new Uint8Array(8);
      this.reserve = 0;     // plasmodium: shared biomass reserve (in agents), fed by food
      this.p = Object.assign({}, DEFAULTS, { maxAgents: Math.round(N * 0.12) });
      this.cap = 0; this.n = 0; this.t = 0;
      this.ensureCap(Math.max(this.p.maxAgents, 1024));
      this.tubes = TubesCls ? new TubesCls(this) : null;
    }

    setModel(m) {
      if (m === this.model) return;
      this.model = m;
      if (!this.tubes) return;
      if (m === 'tubes') this.tubes.resetLattice();   // Tero: start from a full lattice
      else this.tubes.clear();                        // combined / plasmodium grow tubes from the sheet
      this.version++;
    }

    // agents and tubes interact (combined, and the living plasmodium built on it)
    get coupled() { return this.model === 'combined' || this.model === 'plasmodium'; }

    // physical scale: mm per cell, simulated seconds per step (slower cells = more time)
    get mmPerCell() { return this.p.dishMM / this.W; }
    get secPerStep() { return this.p.secPerStep * this.mmPerCell / 0.24; }
    get seconds() { return this.t * this.secPerStep; }
    // simulated time per step relative to the calibration grid (1 there and in the abstract
    // models, which count steps, not seconds)
    get rate() { return this.model === 'plasmodium' ? this.mmPerCell / this.p.refMM : 1; }
    // a length of one calibration cell in cells of this grid (lengths such as the sensor
    // offset are physical); also the diffusion per step in cell units relative to the
    // calibration grid: D·Δt/Δx² ∝ 1/Δx because Δt ∝ Δx
    get cellScale() { return this.model === 'plasmodium' ? this.p.refMM / this.mmPerCell : 1; }
    get diffRate() { return this.cellScale; }
    // a share lost or gained per calibration step, as a share per step of this grid
    perStep(k) { const r = this.rate; return r === 1 ? k : 1 - Math.pow(1 - k, r); }

    ensureCap(c) {
      if (c <= this.cap) return;
      const grow = (old, Ctor) => { const a = new Ctor(c); if (old) a.set(old.subarray(0, this.n)); return a; };
      this.ax = grow(this.ax, Float32Array);
      this.ay = grow(this.ay, Float32Array);
      this.dx = grow(this.dx, Float32Array);
      this.dy = grow(this.dy, Float32Array);
      this.moved = grow(this.moved, Uint8Array);
      this.cap = c;
    }

    // ---- agents -----------------------------------------------------------
    addAgent(x, y, a) {
      const W = this.W, H = this.H;
      // positions are stored as float32: derive the cell from the stored value,
      // or e.g. 79.99999999 is marked in cell 79 but stored as 80.0
      x = Math.fround(x); y = Math.fround(y);
      if (this.n >= this.p.maxAgents || !(x >= 0 && y >= 0 && x < W && y < H)) return false;
      const ci = (y | 0) * W + (x | 0);
      if (this.occ[ci] || this.type[ci] === T_WALL) return false;
      if (this.n >= this.cap) this.ensureCap(this.cap * 2);
      const i = this.n++;
      this.ax[i] = x; this.ay[i] = y;
      if (a === undefined) a = random() * TAU;
      this.dx[i] = Math.cos(a); this.dy[i] = Math.sin(a);
      this.moved[i] = 1;
      this.occ[ci] = 1;
      return true;
    }

    removeAgent(i) {
      const ci = (this.ay[i] | 0) * this.W + (this.ax[i] | 0);
      this.occ[ci] = 0;
      if (this.innerAny) { this.inner[0][ci] = 0; this.inner[1][ci] = 0; }
      const last = --this.n;
      if (i !== last) {
        this.ax[i] = this.ax[last]; this.ay[i] = this.ay[last];
        this.dx[i] = this.dx[last]; this.dy[i] = this.dy[last]; this.moved[i] = this.moved[last];
      }
    }

    removeAgentsWhere(pred) {
      const W = this.W;
      for (let i = this.n - 1; i >= 0; i--)
        if (pred((this.ay[i] | 0) * W + (this.ax[i] | 0))) this.removeAgent(i);
    }

    // ---- painting ---------------------------------------------------------
    forDisc(cx, cy, r, fn) {
      const W = this.W, H = this.H, r2 = r * r;
      const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
      const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
          if (dx * dx + dy * dy <= r2) fn(x, y, y * W + x);
        }
    }

    setCell(ci, t) {
      this.type[ci] = t;
      this.open[ci] = t === T_WALL ? 0 : 1;
      this.chemOpen[ci] = this.open[ci];
      this.food[ci] = t === T_FOOD ? 1 : 0;
      this.foodP[ci] = t === T_FOOD ? this.foodProtein : 0;
      if (t === T_WALL) { this.trail[ci] = 0; this.chem[ci] = 0; }
    }

    paint(tool, cx, cy, r) {
      r = Math.max(0.75, r);
      const tubes = this.model !== 'agents' ? this.tubes : null;
      if (tool === 'seed' && this.model === 'tubes') {
        tubes.paintDisc(cx, cy, r, 1);   // refill the lattice
        this.version++;
        return;
      }
      if (tool === 'seed') {
        this.forDisc(cx, cy, r, (x, y) => {
          if (random() < 0.5) this.addAgent(x + random(), y + random());
        });
        this.version++;
        return;
      }
      const bk = { quinine: 0, caffeine: 1 }[tool];
      if (bk !== undefined) {   // bitter agar: only one substance per cell
        this.forDisc(cx, cy, r, (x, y, ci) => {
          if (this.type[ci] === T_WALL) return;
          this.bitter[bk][ci] = 1; this.bitter[1 - bk][ci] = 0;
        });
        this.bitterAny = true; this.bitterVersion++; this.version++;
        return;
      }
      const t = { erase: T_EMPTY, wall: T_WALL, food: T_FOOD, poison: T_POISON, repel: T_REPEL }[tool];
      if (t === undefined) return;
      let kill = null;
      this.forDisc(cx, cy, r, (x, y, ci) => {
        this.setCell(ci, t);
        if (t === T_EMPTY) { this.trail[ci] = 0; this.mucus[ci] = 0; }
        if (t === T_EMPTY || t === T_WALL) { this.bitter[0][ci] = 0; this.bitter[1][ci] = 0; }
        if ((t === T_WALL || t === T_EMPTY) && this.occ[ci]) (kill || (kill = new Set())).add(ci);
      });
      if (kill) this.removeAgentsWhere((ci) => kill.has(ci));
      if (t === T_EMPTY) this.mucusVersion++;
      if (t === T_EMPTY || t === T_WALL) this.bitterVersion++;
      this.sourcesDirty = true; this.version++; this.mapVersion++;
      if (t === T_WALL || t === T_EMPTY) this.wallVersion++;
      if (tubes && t === T_EMPTY) tubes.paintDisc(cx, cy, r, 0);   // cut tubes
    }

    clearSlime() {
      this.n = 0; this.occ.fill(0); this.trail.fill(0); this.version++; this.reserve = 0;
      this.intakeP = this.intakeC = 0;
      if (this.spore) { this.spore.fill(0); this.sporeVersion++; }
      if (this.inner) { for (const v of this.inner) v.fill(0); this.innerAny = false; }
      this.resetLife();
      if (this.tubes && this.model !== 'agents') this.tubes.clear();   // tubes are slime too
    }

    clearAll() {
      this.clearSlime();
      this.type.fill(0); this.food.fill(0); this.foodP.fill(0); this.chem.fill(0); this.open.fill(1); this.chemOpen.fill(1);
      this.mucus.fill(0); this.mucusVersion++;
      for (const b of this.bitter) b.fill(0);
      this.bitterAny = false; this.bitterVersion++;
      this.t = 0; this.sourcesDirty = true; this.version++; this.mapVersion++; this.wallVersion++;
      this.events = [];   // scheduled scenario actions: {at: simulated seconds, fn(sim)}
      if (this.tubes) {
        // tube mode starts like Tero's experiment: the whole dish covered by a lattice
        if (this.model === 'tubes') this.tubes.resetLattice(); else this.tubes.clear();
      }
    }

    // ---- fields -----------------------------------------------------------
    rebuildSources() {
      const type = this.type, N = this.W * this.H;
      let c = 0;
      for (let i = 0; i < N; i++) { const t = type[i]; if (t >= T_FOOD) c++; }
      const s = new Int32Array(c);
      c = 0;
      for (let i = 0; i < N; i++) { const t = type[i]; if (t >= T_FOOD) s[c++] = i; }
      this.sources = s; this.sourcesDirty = false;
    }

    emit() {
      if (this.sourcesDirty) this.rebuildSources();
      const p = this.p, type = this.type, chem = this.chem, occ = this.occ, food = this.food, src = this.sources;
      const r = this.rate;   // emission per second: more per step on coarser grids
      const fe = p.foodEmit * r, cf = p.coverFactor, re = p.repelEmit * r, pe = p.poisonEmit * r;
      const bio = this.model === 'plasmodium';
      for (let k = 0; k < src.length; k++) {
        const i = src[k], t = type[i];
        if (t === T_FOOD) chem[i] += fe * (occ[i] ? cf : 1) * (0.3 + 0.7 * food[i]) * (bio ? this.appetite(this.foodP[i]) : 1);
        else if (t === T_REPEL) chem[i] -= re;
        else if (t === T_POISON) chem[i] -= pe;
      }
    }

    // Separable 3x3 box blur with mix + decay. Walls and the grid border are
    // absorbing (mask = 0 / outside = 0), so nothing leaks through walls and the
    // border does not hoard trail (which made the slime crawl along it).
    // Branch-free inner loops.
    // If `out` is given, it also writes out = f + cw*add + tw*add2, with walls set
    // to BLOCKED (fuses building the sensed field into the last pass).
    diffuse(f, mix, keep, out, add, cw, add2, tw, mask) {
      const W = this.W, H = this.H, m = mask || this.open, t = this.tmp, third = 1 / 3;
      for (let y = 0; y < H; y++) {
        const r = y * W, e = r + W - 1;
        t[r] = (f[r] + f[r + 1]) * third * m[r];
        for (let i = r + 1; i < e; i++) t[i] = (f[i - 1] + f[i] + f[i + 1]) * third * m[i];
        t[e] = (f[e - 1] + f[e]) * third * m[e];
      }
      const a = mix * third, b = 1 - mix, last = (H - 1) * W;
      for (let x = 0; x < W; x++) {
        f[x] = (f[x] * b + (t[x] + t[x + W]) * a) * keep * m[x];
        const j = last + x;
        f[j] = (f[j] * b + (t[j - W] + t[j]) * a) * keep * m[j];
      }
      if (out) {
        for (let i = W, e = last; i < e; i++) {
          const mi = m[i];
          const v = (f[i] * b + (t[i - W] + t[i] + t[i + W]) * a) * keep * mi;
          f[i] = v;
          out[i] = v + cw * add[i] + tw * add2[i] + (mi - 1) * -BLOCKED;
        }
        for (let x = 0; x < W; x++) {
          out[x] = f[x] + cw * add[x] + tw * add2[x] + (m[x] - 1) * -BLOCKED;
          const j = last + x;
          out[j] = f[j] + cw * add[j] + tw * add2[j] + (m[j] - 1) * -BLOCKED;
        }
      } else {
        for (let i = W, e = last; i < e; i++)
          f[i] = (f[i] * b + (t[i - W] + t[i] + t[i + W]) * a) * keep * m[i];
      }
    }

    // diffusion with physical constants: on a finer grid a step has to spread further (in
    // cells), so the blur runs in several passes; the decay is a rate per second.
    // mix: diffusion per calibration step (box-blur share, at most 1), decay: share lost per
    // calibration step. Runs diffuse() unchanged on the calibration grid and in the abstract models.
    diffuseN(f, mix, decay, out, add, cw, add2, tw, mask) {
      const g = mix * this.diffRate, n = Math.max(1, Math.ceil(g - 1e-9));
      const keep = Math.pow(1 - decay, this.rate / n), m = g / n;
      for (let k = 1; k < n; k++) this.diffuse(f, m, keep, null, null, 0, null, 0, mask);
      this.diffuse(f, m, keep, out, add, cw, add2, tw, mask);
    }
    // the scent field: emit, then spread and decay (every other step)
    chemStep() {
      this.emit();
      this.diffuseN(this.chem, 1, this.p.chemDecay, null, null, 0, null, 0, this.chemOpen);
    }

    moveAgents() {
      const p = this.p, W = this.W, H = this.H;
      // the sensor offset is a length in mm (given in calibration cells), the step stays one cell
      const SA = p.sa * Math.PI / 180, RA = p.ra * Math.PI / 180, SS = p.ss, SO = p.so * this.cellScale, dep = p.dep * this.rate;
      const cS = Math.cos(SA) * SO, sS = Math.sin(SA) * SO, cR = Math.cos(RA), sR = Math.sin(RA);
      const ax = this.ax, ay = this.ay, adx = this.dx, ady = this.dy, moved = this.moved;
      const occ = this.occ, type = this.type, trail = this.trail, food = this.food, sc = this.scent;
      const bio = this.model === 'plasmodium', coh = bio ? p.cohesion : 0;

      const act = bio ? this.activity : 1;
      for (let i = this.n - 1; i >= 0; i--) {
        if (act < 1 && random() >= act) { moved[i] = 0; continue; }
        const x = ax[i], y = ay[i];
        let c = adx[i], s = ady[i];
        // three sensors: forward, and (c, s) rotated by ±SA
        let px = x + c * SO, py = y + s * SO;
        const F = px >= 0 && py >= 0 && px < W && py < H ? sc[(py | 0) * W + (px | 0)] : BLOCKED;
        px = x + c * cS + s * sS; py = y + s * cS - c * sS;
        const L = px >= 0 && py >= 0 && px < W && py < H ? sc[(py | 0) * W + (px | 0)] : BLOCKED;
        px = x + c * cS - s * sS; py = y + s * cS + c * sS;
        const R = px >= 0 && py >= 0 && px < W && py < H ? sc[(py | 0) * W + (px | 0)] : BLOCKED;

        let turn = 0;
        if (F > L && F > R) turn = 0;
        else if (F < L && F < R) turn = random() < 0.5 ? -1 : 1;
        else if (L > R) turn = -1;
        else if (R > L) turn = 1;
        if (turn !== 0) { const nc = c * cR - turn * s * sR; s = s * cR + turn * c * sR; c = nc; }

        const nx = Math.fround(x + c * SS), ny = Math.fround(y + s * SS);   // as stored (float32)
        const oi = (y | 0) * W + (x | 0);
        let ni = -1;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H) {
          ni = (ny | 0) * W + (nx | 0);
          if (type[ni] === T_WALL || (ni !== oi && occ[ni])) ni = -1;
          else if (coh > 0 && ni !== oi) {
            // keep contact with the rest of the body (the plasmodium is a single cell)
            const nx0 = nx | 0, ny0 = ny | 0;
            let c = 0;
            for (let yy = ny0 - 1; yy <= ny0 + 1; yy++) {
              if (yy < 0 || yy >= H) continue;
              for (let xx = nx0 - 1; xx <= nx0 + 1; xx++)
                if (xx >= 0 && xx < W) c += occ[yy * W + xx];
            }
            if (c - 1 < coh) ni = -1;   // minus the mover itself, which is adjacent
            // and do not tear the body apart by leaving
            // the fluid front on fresh agar may pinch off pieces; on old slime (strands and
            // rear) a move must not tear the body
            else if (this.holdsMove(oi, x | 0, y | 0) && this.holds(x | 0, y | 0) && this.cuts(x | 0, y | 0, ni)) ni = -1;
          }
        }
        if (this.bitterAny && ni >= 0 && ni !== oi && random() * (1 + this.aversion(oi, ni)) >= 1) ni = -1;
        if (ni < 0) {
          const a = random() * TAU;
          adx[i] = Math.cos(a); ady[i] = Math.sin(a); moved[i] = 0;
          continue;
        }
        adx[i] = c; ady[i] = s;
        ax[i] = nx; ay[i] = ny;
        if (ni !== oi) {
          occ[oi] = 0; occ[ni] = 1;
          if (this.innerAny) { const q = this.inner[0], k = this.inner[1]; q[ni] = q[oi]; k[ni] = k[oi]; q[oi] = k[oi] = 0; }
        }
        moved[i] = 1;
        trail[ni] += dep;

        const t = type[ni];
        if (t === T_POISON) { this.removeAgent(i); continue; }
        if (t === T_FOOD) {
          // plasmodium: eats more of what its diet lacks (Dussutour et al. 2010)
          const bite = bio ? p.eat * this.rate * this.appetite(this.foodP[ni]) : p.eat;   // intake per second
          if (bio) this.eat(Math.min(food[ni], bite), this.foodP[ni]);
          const v = food[ni] - bite;
          if (v <= 0) { food[ni] = 0; type[ni] = T_EMPTY; this.sourcesDirty = true; this.mapVersion++; }
          else food[ni] = v;
        }
      }
    }

    // ---- population: growth & shrinkage ----------------------------------
    buildSat() {
      const W = this.W, H = this.H, occ = this.occ, sat = this.sat, SW = W + 1;
      for (let y = 0; y < H; y++) {
        let rowSum = 0;
        const o = (y + 1) * SW + 1, po = y * SW + 1, row = y * W;
        for (let x = 0; x < W; x++) { rowSum += occ[row + x]; sat[o + x] = sat[po + x] + rowSum; }
      }
    }

    count(x, y, r) {
      const W = this.W, H = this.H, SW = W + 1, sat = this.sat;
      const x0 = x - r < 0 ? 0 : x - r, y0 = y - r < 0 ? 0 : y - r;
      const x1 = x + r + 1 > W ? W : x + r + 1, y1 = y + r + 1 > H ? H : y + r + 1;
      const c = sat[y1 * SW + x1] - sat[y0 * SW + x1] - sat[y1 * SW + x0] + sat[y0 * SW + x0];
      // a window clipped by the border counts the missing area as occupied –
      // otherwise border agents see few neighbours and divide far too often
      return c + (2 * r + 1) * (2 * r + 1) - (x1 - x0) * (y1 - y0);
    }

    growShrink() {
      const p = this.p, W = this.W, H = this.H, chem = this.chem, occ = this.occ, type = this.type;
      const tube = this.tube, feed = this.coupled ? p.tubeFeed : 0;
      const mucus = this.mucus, bio = this.model === 'plasmodium', mg = bio ? p.mucusGrowth : 0;
      const act = bio ? this.activity : 1;
      if (bio) { this.reserve -= p.metab * this.n * 4 * act * this.rate; this.forgetDiet(); this.life(); }   // growShrink runs every 4th step
      if (bio && this.stage !== 'plasmodium') return;   // dormant or fruiting: no growth
      if (bio && (this.bitterAny || this.innerAny)) this.absorb();
      // 0 while there is a reserve, rising to 1 as it is used up
      const starving = bio ? Math.min(1, Math.max(0, -this.reserve) / (0.02 * this.n + 1)) : 0;
      if (bio && this.reserve < 0) this.reserve = Math.max(this.reserve, -0.02 * this.n - 1);
      this.buildSat();
      const invFoodRef = 1 / (p.foodEmit * 4);
      for (let i = this.n - 1; i >= 0; i--) {
        const x = this.ax[i] | 0, y = this.ay[i] | 0;
        const cv = chem[y * W + x];
        // Jones: being near food (its scent) feeds. Plasmodium: only real contact with food
        // does; a scent that diffuses under a barrier must not count as a meal
        let fed = bio ? this.touchesFood(x, y) : cv <= 0 ? 0 : Math.min(1, cv * invFoodRef);
        // tubes carry nutrients from the food sources (plasmodium: only in a part of the
        // network that reaches food; pumping alone moves protoplasm, not nutrients)
        let tf = tube[y * W + x] * feed;
        if (bio && tf > 0 && !this.tubes.nodeFed[this.tubes.nodeAt(x, y)]) tf = 0;
        if (tf > fed) fed = tf > 1 ? 1 : tf;

        // crowding kills in Jones' model; a single cell does not lose mass by being dense
        if (!bio && this.count(x, y, 2) - 1 > p.crowd && random() < p.shrink) { this.die(i, bio); continue; }
        // Jones: random death away from food. Plasmodium (mass budget): away from food the rear
        // on old, slime-covered ground is resorbed and its mass returns to the reserve, from
        // which the front grows, so the plasmodium migrates instead of thinning out
        let pd = bio
          ? (p.turnover * mucus[y * W + x] + p.starve * starving) * (1 - fed)
          : p.hunger * (1 - fed);
        // the loose end of a strand on old slime is reeled in quickly (its protoplasm
        // streams back into the body); a growing tip on fresh agar hardly has slime
        if (bio && pd > 0 && this.count(x, y, 1) <= 2) pd *= p.tipRetract;
        if (bio) pd = this.perStep(pd * act);   // resorption anywhere in the body: a rate per second
        if (pd > 0 && random() < pd && !(bio && this.holds(x, y) && this.cuts(x, y, -1) && !this.mayTear(x, y))) {
          this.die(i, bio); continue;
        }

        if ((!bio && !this.moved[i]) || this.n >= p.maxAgents) continue;
        if (bio && this.reserve < 1) continue;   // no material to grow
        if (bio) { if (act >= 1 || random() < act) this.extend(x, y, fed, mg); continue; }
        const c9 = this.count(x, y, 4) - 1;
        if (c9 < 1 || c9 > 10) continue;
        if (random() >= p.growth + p.growthFood * fed) continue;
        const k0 = (random() * 8) | 0;
        for (let k = 0; k < 8; k++) {
          const d = (k0 + k) & 7, nx = x + NB_DX[d], ny = y + NB_DY[d];
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const ni = ny * W + nx;
          if (occ[ni] || type[ni] === T_WALL) continue;
          this.addAgent(nx + 0.5, ny + 0.5);
          break;
        }
      }
    }

    // Plasmodium growth: any agent on the edge of the body can extend it into the free
    // neighbouring cell that attracts most (food scent, minus slime trail and repellents),
    // paid from the shared reserve
    extend(x, y, fed, mg) {
      const p = this.p, W = this.W, H = this.H, occ = this.occ, type = this.type, sc = this.scent;
      // mass that piles up in the reserve pushes out at the margin (protoplasm is conserved)
      const pr = this.reserve > 0 ? p.pressure * Math.min(1, this.reserve / (0.05 * this.n + 10)) : 0;
      if (random() >= p.growth + p.growthFood * fed + pr) return;
      let best = -1, bv = -Infinity;
      for (let d = 0; d < 8; d++) {
        const nx = x + NB_DX[d], ny = y + NB_DY[d];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const ni = ny * W + nx;
        if (occ[ni] || type[ni] === T_WALL) continue;
        const v = sc[ni] + random() * 2;   // a little noise breaks ties
        if (v > bv) { bv = v; best = ni; }
      }
      if (best < 0) return;
      if (mg > 0 && random() < mg * this.mucus[best]) return;   // explored ground is avoided
      const from = y * W + x;
      if (this.bitterAny && random() * (1 + this.aversion(from, best)) >= 1) return;
      if (this.addAgent(best % W + 0.5, ((best / W) | 0) + 0.5)) {
        this.reserve -= 1;
        if (this.innerAny) { this.inner[0][best] = this.inner[0][from]; this.inner[1][best] = this.inner[1][from]; }
      }
    }

    // Extracellular slime (Reid et al. 2012): the plasmodium coats the ground it covers and
    // avoids coated ground when it explores. Inside the body the coat is uniform and has no
    // gradient; at the front it points away from explored ground.
    slimeTrail() {
      const p = this.p, W = this.W, mucus = this.mucus, sc = this.scent, ax = this.ax, ay = this.ay;
      const dep = this.perStep(p.mucusDep);
      for (let i = 0; i < this.n; i++) {
        const c = (ay[i] | 0) * W + (ax[i] | 0);
        mucus[c] += dep * (1 - mucus[c]);
      }
      if ((this.t & 63) === 0) {   // slow fading, applied in batches
        const k = Math.pow(0.5, 64 * this.secPerStep / (p.mucusHalfLife * 3600));
        for (let c = 0; c < mucus.length; c++) mucus[c] *= k;
        this.mucusVersion++;
      }
      // sensing is relative (Weber–Fechner): the plasmodium reacts to log concentration,
      // so a strong source far away does not drown out everything else
      const w = p.mucusW, cw = p.chemW, chem = this.chem, k = p.chemLog;
      for (let c = 0; c < sc.length; c++) {
        const v = chem[c];
        const lg = v > 0 ? k * Math.log1p(v) : -k * Math.log1p(-v);
        sc[c] += cw * (lg - v) - w * mucus[c];
      }
    }

    touchesFood(x, y) {
      const W = this.W, H = this.H, food = this.food;
      for (let yy = Math.max(0, y - 2), y1 = Math.min(H - 1, y + 2); yy <= y1; yy++)
        for (let xx = Math.max(0, x - 2), x1 = Math.min(W - 1, x + 2); xx <= x1; xx++)
          if (food[yy * W + xx] > 0) return 1;
      return 0;
    }

    // Digital topology: would emptying cell (x, y) split its occupied 8-neighbours into
    // separate pieces? (Yokoi's connectivity number N8 > 1; `extra` counts as occupied.)
    // The plasmodium is one cell: retraction and movement only remove such "simple"
    // cells, so the body stays in one piece and leaves strands where it pulled back.
    cuts(x, y, extra) {
      const W = this.W, H = this.H, occ = this.occ, r = this.ring;
      for (let d = 0; d < 8; d++) {
        const nx = x + NB_DX[d], ny = y + NB_DY[d];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) { r[d] = 0; continue; }
        const c = ny * W + nx;
        r[d] = occ[c] || c === extra ? 1 : 0;
      }
      let n8 = 0;
      for (let d = 0; d < 8; d += 2) {
        const a = 1 - r[d], b = 1 - r[(d + 1) & 7], c = 1 - r[(d + 2) & 7];
        n8 += a - a * b * c;
      }
      return n8 > 1;
    }
    // where the body is held together: everywhere (whole 1), or only in parts of the
    // network that reach food (whole 2): a starving explorer may divide
    holds(x, y) {
      const w = this.p.whole;
      return w === 1 || (w === 2 && this.tubes && this.tubes.nodeFed[this.tubes.nodeAt(x, y)] === 1)
        || (w === 3 && this.tube[y * this.W + x] > 0.15);
    }

    // moving: wholeMove ≥ 0: hold on ground with at least that much slime; −1: hold on veins
    // only; −2: hold on veins and in parts of the network that reach food
    holdsMove(c, x, y) {
      const w = this.p.wholeMove;
      if (w >= 0) return this.mucus[c] >= w;
      if (this.tube[c] > 0.15) return true;
      return w === -2 && this.tubes && this.tubes.nodeFed[this.tubes.nodeAt(x, y)] === 1;
    }

    // A strand that closes a loop may tear when it carries no tube: unused connections are
    // pruned (Tero's adaptation). A bridge whose loss would split the body never tears.
    mayTear(x, y) {
      // only tubes that carry nutrients (a piece of the network reaching food) protect
      const T = this.tubes, t = T && T.nodeFed[T.nodeAt(x, y)] ? this.tube[y * this.W + x] : 0;
      if (t >= 0.15 || random() >= this.p.tear * (1 - t / 0.15)) return false;
      const reached = this.closesLoop(x, y, this.n, 0);
      if (reached < 0) return true;   // a loop: the body stays in one piece
      const other = this.closesLoop(x, y, this.n, this.lastUnreached);
      // a bridge: a plasmodium may split into two viable halves, but does not pinch off
      // small pieces (real plasmodia divide, e.g. when pulled two ways)
      const small = Math.min(reached, other < 0 ? 0 : other);
      return this.p.split > 0 && small >= this.p.split * this.n;
    }
    // are all occupied neighbours of (x, y) still connected without it? -1 if so, else the
    // size of the piece reached from the first neighbour (bounded search)
    closesLoop(x, y, budget, from) {
      const W = this.W, H = this.H, occ = this.occ, c0 = y * W + x;
      if (!this.mark || this.mark.length !== occ.length) { this.mark = new Int32Array(occ.length); this.stamp = 0; }
      const mark = this.mark, st = this.stack || (this.stack = []);
      const s = ++this.stamp;
      const nbs = [];
      for (let d = 0; d < 8; d++) {
        const nx = x + NB_DX[d], ny = y + NB_DY[d];
        if (nx >= 0 && ny >= 0 && nx < W && ny < H && occ[ny * W + nx]) nbs.push(ny * W + nx);
      }
      if (nbs.length < 2) return -1;
      const first = nbs[from] !== undefined ? nbs[from] : nbs[0];
      mark[c0] = s; mark[first] = s;
      st.length = 0; st.push(first);
      let left = nbs.length - 1, n = 0;
      while (st.length && n++ < budget) {
        const c = st.pop(), cx = c % W, cy = (c / W) | 0;
        for (let d = 0; d < 8; d++) {
          const nx = cx + NB_DX[d], ny = cy + NB_DY[d];
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const k = ny * W + nx;
          if (!occ[k] || mark[k] === s) continue;
          mark[k] = s;
          for (let j = 0; j < nbs.length; j++) if (nbs[j] === k && k !== first) { if (--left === 0) return -1; }
          st.push(k);
        }
      }
      // remember a neighbour on the other side, for measuring that piece too
      this.lastUnreached = 0;
      for (let j = 0; j < nbs.length; j++) if (mark[nbs[j]] !== s) { this.lastUnreached = j; break; }
      return n;   // cells reached from the first neighbour without closing the loop
    }

    // ---- nutrition (Dussutour et al. 2010) -------------------------------------
    // protein share of what the plasmodium ate recently (target share if it ate nothing)
    get diet() {
      const s = this.intakeP + this.intakeC;
      return s > 1e-9 ? this.intakeP / s : this.p.dietTarget;
    }
    // growth per unit eaten falls off away from the best protein share
    dietQuality(share) {
      const d = (share - this.p.dietTarget) / this.p.dietWidth;
      return Math.max(0.1, 1 - d * d);
    }
    eat(amount, protein) {
      if (amount > 0) this.hungry = 0;
      this.intakeP += amount * protein; this.intakeC += amount * (1 - protein);
      this.reserve += amount * this.p.foodYield * this.dietQuality(this.diet);
    }
    // how attractive a food of the given protein share is now: the nutrient that is lacking
    // in the recent diet draws more strongly (plasmodia mix complementary foods to the
    // target ratio when given the choice)
    appetite(protein) {
      const need = this.p.dietTarget - this.diet;   // > 0: wants protein
      const a = 1 + this.p.dietPull * need * (protein - 0.5) * 2;
      return a < 0.2 ? 0.2 : a > 3 ? 3 : a;
    }
    // the memory of the diet fades (called with growShrink, every 4 steps)
    forgetDiet() {
      const k = Math.pow(0.5, 4 * this.secPerStep / (this.p.dietMemory * 3600));
      this.intakeP *= k; this.intakeC *= k;
    }

    // ---- bitter substances and habituation ----------------------------------
    // aversion of the body at cell `from` to the agar at cell `to`: the substance it already
    // holds inside dulls the response, each substance on its own (Boisseau et al. 2016)
    aversion(from, to) {
      const b0 = this.bitter[0][to], b1 = this.bitter[1][to];
      if (b0 === 0 && b1 === 0) return 0;
      const K = this.p.habitK, bio = this.model === 'plasmodium';
      const s0 = bio ? 1 / (1 + this.inner[0][from] / K) : 1, s1 = bio ? 1 / (1 + this.inner[1][from] / K) : 1;
      return this.p.bitterW * (b0 * s0 + b1 * s1);
    }
    // every 4 steps: take up the substance on contact, lose it slowly, mix it within the body
    absorb() {
      const p = this.p, dt = 4 * this.secPerStep * this.activity, H = 3600, W = this.W;
      const up = 1 - Math.exp(-dt / (p.uptake * H)), keep = Math.pow(0.5, dt / (p.habitForget * H));
      const ax = this.ax, ay = this.ay, B = this.bitter, I = this.inner;
      let any = false;
      for (let i = 0; i < this.n; i++) {
        const ci = (ay[i] | 0) * W + (ax[i] | 0);
        for (let k = 0; k < 2; k++) {
          let v = I[k][ci] * keep;
          const b = B[k][ci];
          if (b > v) v += (b - v) * up;
          I[k][ci] = v < 1e-5 ? 0 : v;
          if (v >= 1e-5) any = true;
        }
      }
      this.innerAny = any;
      if (any && (this.t & 15) === 0) this.mixInner(1 - Math.exp(-16 * this.secPerStep * this.activity / (p.mixTime * H)));
    }
    // cytoplasmic streaming mixes each connected piece of the body towards its mean; two
    // pieces that fuse share what they hold (Vogel & Dussutour 2016)
    mixInner(rate) {
      const W = this.W, H = this.H, occ = this.occ, I = this.inner;
      const seen = this.mixSeen && this.mixSeen.length === occ.length ? this.mixSeen : (this.mixSeen = new Uint8Array(occ.length));
      const st = this.mixStack && this.mixStack.length >= this.n ? this.mixStack : (this.mixStack = new Int32Array(this.cap));
      seen.fill(0);
      for (let i = 0; i < this.n; i++) {
        const c0 = (this.ay[i] | 0) * W + (this.ax[i] | 0);
        if (seen[c0]) continue;
        let top = 0, head = 0, s0 = 0, s1 = 0;
        st[top++] = c0; seen[c0] = 1;
        while (head < top) {
          const c = st[head++], x = c % W, y = (c / W) | 0;
          s0 += I[0][c]; s1 += I[1][c];
          for (let d = 0; d < 8; d++) {
            const nx = x + NB_DX[d], ny = y + NB_DY[d];
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
            const m = ny * W + nx;
            if (occ[m] && !seen[m]) { seen[m] = 1; st[top++] = m; }
          }
        }
        const m0 = s0 / top, m1 = s1 / top;
        for (let j = 0; j < top; j++) { const c = st[j]; I[0][c] += (m0 - I[0][c]) * rate; I[1][c] += (m1 - I[1][c]) * rate; }
      }
    }
    // a trained plasmodium: give the whole body an inner level of substance k
    habituate(k, level) {
      const W = this.W;
      for (let i = 0; i < this.n; i++) this.inner[k][(this.ay[i] | 0) * W + (this.ax[i] | 0)] = level;
      this.innerAny = level > 0 || this.innerAny;
    }
    // how far the aversion to substance k is dulled, averaged over the body (0..1)
    habituation(k) {
      if (!this.innerAny || this.n === 0) return 0;
      const W = this.W, K = this.p.habitK, I = this.inner[k];
      let s = 0;
      for (let i = 0; i < this.n; i++) { const v = I[(this.ay[i] | 0) * W + (this.ax[i] | 0)]; s += v / (K + v); }
      return s / this.n;
    }

    // ---- environment and life cycle (plasmodium) -------------------------------
    // biological rate relative to 22 °C in moist air: Q10 law, heat stress above heatLimit,
    // slower in dry air (the last two are assumptions, see SCIENCE.md 3.4)
    get activity() { return this.envActivity * this.expectFactor; }
    get envActivity() {
      const p = this.p, T = this.tempNow, rh = this.humidityNow;
      let a = Math.pow(p.q10, (T - 22) / 10);
      if (T > p.heatLimit) a *= Math.max(0, 1 - (T - p.heatLimit) / 6);
      if (rh < 60) a *= Math.max(0.05, (rh - 20) / 40);
      return a;
    }
    // is a cold, dry spell of the programmed train on right now?
    get coldOn() {
      const p = this.p;
      if (!(p.coldEvery > 0) && !(p.coldRecall > 0)) return false;
      const t = this.seconds - p.coldDelay * 3600, len = p.coldLen * 60;
      if (t < 0) return false;
      if (p.coldEvery > 0) {
        const k = Math.floor(t / (p.coldEvery * 60));
        if (k < p.coldCount && t - k * p.coldEvery * 60 < len) return true;
      }
      const r = t - p.coldRecall * 3600;
      return p.coldRecall > 0 && r >= 0 && r < len;
    }
    get tempNow() { return this.coldOn ? Math.min(this.p.temp, this.p.coldTemp) : this.p.temp; }
    get humidityNow() { return this.coldOn ? Math.min(this.p.humidity, this.p.coldHumidity) : this.p.humidity; }

    // ---- anticipation of periodic events (Saigusa et al. 2008) ---------------
    // Each unfavourable spell resets the phases of a bank of oscillators. One whose period
    // matched the interval since the last spell (it was at its peak) is strengthened.
    // Strong oscillators near their peak slow the plasmodium
    // down by themselves: at the time the next spell would come, and after a single spell
    // again much later (one-shot recall), as long as the learnt amplitude has not faded.
    resetExpect() {
      const M = 24;
      this.osc = { P: new Float64Array(M), ph: new Float64Array(M), a: new Float64Array(M) };
      for (let i = 0; i < M; i++) this.osc.P[i] = 60 * 40 * Math.pow(90 / 40, i / (M - 1));
      this.expectFactor = 1; this.expect = 0;
      this.inSpell = false; this.lastSpell = -Infinity; this.envBase = 1; this.spells = 0;
    }
    expectStep(dt) {
      const p = this.p, o = this.osc, M = o.P.length, now = this.seconds, env = this.envActivity;
      // a spell starts when the environment cuts activity well below its recent level
      if (!this.inSpell && env < 0.85 * this.envBase) {
        this.inSpell = true; this.spells++;
        const first = this.lastSpell === -Infinity;
        for (let i = 0; i < M; i++) {
          const c = Math.max(0, Math.cos(o.ph[i]));
          if (!first) o.a[i] = Math.min(1, o.a[i] + 0.45 * c * c * c * c);
          o.ph[i] = 0;
        }
        this.lastSpell = now;
      } else if (this.inSpell && env >= 0.95 * this.envBase) this.inSpell = false;
      if (!this.inSpell) this.envBase += (env - this.envBase) * Math.min(1, dt / 7200);
      const keep = Math.exp(-dt / (p.expectMemory * 3600));
      let S = 0;
      for (let i = 0; i < M; i++) {
        o.ph[i] += TAU * dt / o.P[i];
        o.a[i] *= keep;
        const c = Math.max(0, Math.cos(o.ph[i])), e = o.a[i] * c * c;
        if (e > S) S = e;
      }
      this.expect = S * Math.exp(-(now - this.lastSpell) / (p.expectFade * 3600));
      const x = Math.min(1, Math.max(0, (this.expect - 0.2) / 0.3));
      this.expectFactor = this.inSpell ? 1 : 1 - p.anticipate * x * x * (3 - 2 * x);
    }
    resetLife() {
      this.stage = 'plasmodium';   // 'plasmodium' | 'sclerotium' | 'sporangia'
      this.stageMix = 0;           // 0..1: how far the change of stage has progressed (rendering)
      this.stress = 0;             // seconds of drought, cold or hunger (towards the sclerotium)
      this.hungry = 0;             // seconds since the plasmodium last ate
      this.wet = 0;                // seconds of moist, mild conditions (sclerotium revives)
      this.lightDose = 0;          // seconds of light after long hunger (towards sporulation)
      this.heads = [];             // sporangia: {x, y, r}
      this.pulsePhase = this.pulsePhase || 0;
      this.resetExpect();
    }
    // called every 4 steps. Sclerotium: drought, cold or long hunger in the dark harden the
    // plasmodium; moist, mild air revives it. Sporangia: after long hunger, light commits the
    // plasmodium to fruiting, irreversibly (Daniel & Rusch 1962; SCIENCE.md 1.10)
    life() {
      const p = this.p, dt = 4 * this.secPerStep, H = 3600;
      if (this.n === 0) { if (this.stage !== 'sporangia') this.resetLife(); return; }
      if (this.stage === 'plasmodium') this.expectStep(dt);
      this.stageMix = Math.min(1, this.stageMix + dt / H);   // a change of stage takes about an hour to show
      if (this.stage === 'sporangia') return;
      if (this.stage === 'sclerotium') {
        if (this.humidityNow >= 80 && this.tempNow >= 10) this.wet += dt; else this.wet = 0;
        if (this.wet >= p.reviveAfter * H) { this.stage = 'plasmodium'; this.stageMix = 0; this.stress = 0; this.wet = 0; this.hungry = 0; }
        return;
      }
      this.hungry += dt;
      // fruiting: hungry for long enough, then light
      if (this.hungry >= p.sporeHunger * H && p.light > 0.3) {
        this.lightDose += dt;
        if (this.lightDose >= p.sporeCommit * H) { this.sporulate(); return; }
      } else this.lightDose = 0;
      // dormancy: drought, cold, or (in the dark) long hunger
      const dry = Math.min(1, Math.max(0, (70 - this.humidityNow) / 40));
      const cold = Math.min(1, Math.max(0, (10 - this.tempNow) / 8));
      const starve = p.light <= 0.3 && this.hungry >= 24 * H ? 0.5 : 0;
      const s = Math.max(dry, cold, starve);
      this.stress = s > 0 ? this.stress + dt * s : Math.max(0, this.stress - dt);
      if (this.stress >= p.sclerotiumAfter * H) { this.stage = 'sclerotium'; this.stageMix = 0; this.wet = 0; }
    }
    // the body gathers into stalked heads, one per ~120 cells, at least a few
    sporulate() {
      this.stage = 'sporangia'; this.stageMix = 0;
      const k = Math.max(3, Math.round(this.n / 120)), heads = [];
      const r = Math.max(2.5, 0.7 / this.mmPerCell);   // heads about 1 mm across, on a short stalk
      for (let tries = 0; heads.length < k && tries < k * 40; tries++) {
        const i = (random() * this.n) | 0, x = this.ax[i], y = this.ay[i];
        if (heads.every((h) => Math.hypot(h.x - x, h.y - y) > r * 3)) heads.push({ x, y, r });
      }
      this.heads = heads;
    }
    // fruiting: the plasmodium streams into the heads, which grow
    fruit() {
      if ((this.t & 3) === 0) {
        this.stageMix = Math.min(1, this.stageMix + 4 * this.secPerStep / 3600);
        // the rest of the body is used up over the next hour
        const q = this.stageMix;
        this.removeAgentsWhere(() => random() < 0.004 + q * 0.03);
        // the emptied veins and the trail fade with the body
        const k = 1 - 0.01 - 0.03 * q, tb = this.tube, tr = this.trail;
        for (let i = 0; i < tb.length; i++) { tb[i] *= k; tr[i] *= k; }
      }
      if ((this.t & 15) === 0) this.paintHeads();
    }
    paintHeads() {
      const sp = this.spore, W = this.W, g = this.stageMix;
      sp.fill(0);
      for (const h of this.heads) {
        const r = h.r * (0.3 + 0.7 * g);
        this.forDisc(h.x, h.y, r, (x, y, ci) => {
          const d = Math.hypot(x + 0.5 - h.x, y + 0.5 - h.y) / r;
          const v = Math.sqrt(Math.max(0, 1 - d * d)) * 255;
          if (v > sp[ci]) sp[ci] = v;
        });
      }
      this.sporeVersion++;
    }

    die(i, bio) {
      this.removeAgent(i);
      if (bio) this.reserve += this.p.recycle;
    }

    // rotation by matrices accumulates float error; keep direction vectors unit length
    renormalize() {
      const dx = this.dx, dy = this.dy;
      for (let i = 0; i < this.n; i++) { const l = 1 / Math.hypot(dx[i], dy[i]); dx[i] *= l; dy[i] *= l; }
    }

    // a scenario can schedule actions, e.g. put a stimulus down after 1 h and take it away later
    schedule(atSec, fn) { this.events.push({ at: atSec, fn }); this.events.sort((a, b) => a.at - b.at); }

    step() {
      const p = this.p, tubesOnly = this.model === 'tubes' && this.tubes;
      while (this.events && this.events.length && this.events[0].at <= this.seconds) this.events.shift().fn(this);
      // The chemical field changes slowly: update it every other step. Emitting and
      // decaying at the same half rate keeps its spatial range and strength unchanged.
      if ((this.t & 1) === 0) {
        this.chemStep();
      }
      if (tubesOnly) {
        this.tubes.update();
      } else {
        const tw = this.coupled ? p.tubeW : 0;
        this.diffuseN(this.trail, p.trailDiff, p.trailDecay, this.scent, this.chem, p.chemW, this.tube, tw);
        const bio = this.model === 'plasmodium', live = !bio || this.stage === 'plasmodium';
        if (bio) {
          this.pulsePhase += 2 * Math.PI * this.secPerStep * this.activity / p.pulsePeriod;
          if (live) this.slimeTrail();
        }
        if (live) this.moveAgents();
        else if (this.stage === 'sporangia') this.fruit();
        if (this.t % 4 === 0) this.growShrink();
        if (this.t % 256 === 0) this.renormalize();
        if (this.coupled && this.tubes && live && this.t % p.tubeEvery === 0) this.tubes.update();
      }
      this.t++;
      this.version++;
    }
  }

  const api = { Sim, DEFAULTS, setSeed, mulberry32, T_EMPTY, T_WALL, T_FOOD, T_POISON, T_REPEL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.Physarum = api;
})(typeof window !== 'undefined' ? window : globalThis);
