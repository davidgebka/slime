// Physarum simulation core – agent model after Jones (2010),
// growth/shrinkage after Jones & Adamatzky. No DOM dependencies.
(function (global) {
  'use strict';

  const T_EMPTY = 0, T_WALL = 1, T_FOOD = 2, T_POISON = 3, T_REPEL = 4;
  const BLOCKED = -1e6; // sensor value for walls / outside

  const DEFAULTS = {
    sa: 22.5,        // sensor angle (deg)
    ra: 45,          // rotation angle (deg)
    so: 9,           // sensor offset (cells)
    ss: 1,           // step size (cells)
    dep: 5,          // trail deposit per successful move
    trailDecay: 0.1, // fraction lost per step
    trailDiff: 0.6,  // diffusion mix 0..1
    chemW: 1.0,      // weight of chemical field in sensing
    foodEmit: 6,     // attractant per food cell per step
    repelEmit: 8,    // repellent per cell per step
    poisonEmit: 10,  // poison emits repellent too
    chemDecay: 0.01,
    coverFactor: 0.35, // emission of food covered by slime
    eat: 0.002,      // food consumed per agent visit
    growth: 0.05,    // base division probability per growth tick
    growthFood: 0.35,// extra division probability near food
    crowd: 20,       // >crowd agents in 5x5 -> may die
    shrink: 0.3,     // death probability when crowded
    hunger: 0.002,   // death probability far from food
    maxAgents: 60000,
  };

  class Sim {
    constructor(W, H) {
      this.W = W; this.H = H;
      const N = W * H;
      this.trail = new Float32Array(N);
      this.chem = new Float32Array(N);
      this.tmp = new Float32Array(N);
      this.type = new Uint8Array(N);
      this.wall = new Uint8Array(N);
      this.food = new Float32Array(N);
      this.occ = new Uint8Array(N);
      this.sat = new Int32Array((W + 1) * (H + 1));
      this.p = Object.assign({}, DEFAULTS, { maxAgents: Math.round(N * 0.12) });
      this.cap = 0;
      this.n = 0;
      this.t = 0;
      this.ensureCap(Math.max(this.p.maxAgents, 1024));
    }

    ensureCap(c) {
      if (c <= this.cap) return;
      const grow = (old, Ctor) => { const a = new Ctor(c); if (old) a.set(old.subarray(0, this.n)); return a; };
      this.ax = grow(this.ax, Float32Array);
      this.ay = grow(this.ay, Float32Array);
      this.aa = grow(this.aa, Float32Array);
      this.moved = grow(this.moved, Uint8Array);
      this.cap = c;
    }

    idx(x, y) { return (y | 0) * this.W + (x | 0); }

    addAgent(x, y, a) {
      if (this.n >= this.p.maxAgents) return false;
      const W = this.W, H = this.H;
      if (x < 0 || y < 0 || x >= W || y >= H) return false;
      const ci = this.idx(x, y);
      if (this.occ[ci] || this.wall[ci]) return false;
      this.ensureCap(this.n + 1 > this.cap ? this.cap * 2 : this.cap);
      const i = this.n++;
      this.ax[i] = x; this.ay[i] = y;
      this.aa[i] = a === undefined ? Math.random() * Math.PI * 2 : a;
      this.moved[i] = 1;
      this.occ[ci] = 1;
      return true;
    }

    removeAgent(i) {
      this.occ[this.idx(this.ax[i], this.ay[i])] = 0;
      const last = --this.n;
      if (i !== last) {
        this.ax[i] = this.ax[last]; this.ay[i] = this.ay[last];
        this.aa[i] = this.aa[last]; this.moved[i] = this.moved[last];
      }
    }

    // ---- painting -------------------------------------------------------
    forDisc(cx, cy, r, fn) {
      const W = this.W, H = this.H, r2 = r * r;
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, Math.ceil(cy + r)); y++)
        for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, Math.ceil(cx + r)); x++) {
          const dx = x - cx, dy = y - cy;
          if (dx * dx + dy * dy <= r2) fn(x, y, y * W + x);
        }
    }

    killAt(ci) {
      if (!this.occ[ci]) return;
      for (let i = this.n - 1; i >= 0; i--)
        if (this.idx(this.ax[i], this.ay[i]) === ci) { this.removeAgent(i); return; }
    }

    paint(tool, cx, cy, r) {
      if (tool === 'seed') {
        this.forDisc(cx, cy, r, (x, y, ci) => {
          if (Math.random() < 0.5) this.addAgent(x + Math.random(), y + Math.random());
        });
        return;
      }
      if (tool === 'erase') {
        const kill = new Set();
        this.forDisc(cx, cy, r, (x, y, ci) => {
          this.type[ci] = T_EMPTY; this.wall[ci] = 0; this.food[ci] = 0;
          this.trail[ci] = 0;
          if (this.occ[ci]) kill.add(ci);
        });
        if (kill.size) for (let i = this.n - 1; i >= 0; i--)
          if (kill.has(this.idx(this.ax[i], this.ay[i]))) this.removeAgent(i);
        return;
      }
      const t = { wall: T_WALL, food: T_FOOD, poison: T_POISON, repel: T_REPEL }[tool];
      if (t === undefined) return;
      const kill = new Set();
      this.forDisc(cx, cy, r, (x, y, ci) => {
        this.type[ci] = t;
        this.wall[ci] = t === T_WALL ? 1 : 0;
        this.food[ci] = t === T_FOOD ? 1 : 0;
        if (t === T_WALL) { this.trail[ci] = 0; this.chem[ci] = 0; if (this.occ[ci]) kill.add(ci); }
      });
      if (kill.size) for (let i = this.n - 1; i >= 0; i--)
        if (kill.has(this.idx(this.ax[i], this.ay[i]))) this.removeAgent(i);
    }

    clearSlime() {
      this.n = 0; this.occ.fill(0); this.trail.fill(0);
    }

    clearAll() {
      this.clearSlime();
      this.type.fill(0); this.wall.fill(0); this.food.fill(0); this.chem.fill(0);
      this.t = 0;
    }

    // ---- simulation -----------------------------------------------------
    // Separable 3x3 box blur that respects walls (reflective), with mix + decay.
    diffuse(f, mix, keep) {
      const W = this.W, H = this.H, wall = this.wall, tmp = this.tmp;
      for (let y = 0; y < H; y++) {
        const row = y * W;
        for (let x = 0; x < W; x++) {
          const i = row + x;
          if (wall[i]) { tmp[i] = 0; continue; }
          const c = f[i];
          const l = x > 0 && !wall[i - 1] ? f[i - 1] : c;
          const r = x < W - 1 && !wall[i + 1] ? f[i + 1] : c;
          tmp[i] = (l + c + r) * (1 / 3);
        }
      }
      for (let y = 0; y < H; y++) {
        const row = y * W;
        for (let x = 0; x < W; x++) {
          const i = row + x;
          if (wall[i]) { f[i] = 0; continue; }
          const c = tmp[i];
          const u = y > 0 && !wall[i - W] ? tmp[i - W] : c;
          const d = y < H - 1 && !wall[i + W] ? tmp[i + W] : c;
          const b = (u + c + d) * (1 / 3);
          const o = f[i];
          f[i] = (o + (b - o) * mix) * keep;
        }
      }
    }

    emit() {
      const p = this.p, type = this.type, chem = this.chem, occ = this.occ, food = this.food;
      const N = this.W * this.H;
      for (let i = 0; i < N; i++) {
        const t = type[i];
        if (t === T_EMPTY || t === T_WALL) continue;
        if (t === T_FOOD) chem[i] += p.foodEmit * (occ[i] ? p.coverFactor : 1) * (0.3 + 0.7 * food[i]);
        else if (t === T_REPEL) chem[i] -= p.repelEmit;
        else if (t === T_POISON) chem[i] -= p.poisonEmit;
      }
    }

    sense(x, y, ang) {
      const W = this.W, H = this.H;
      const sx = (x + Math.cos(ang) * this.p.so) | 0;
      const sy = (y + Math.sin(ang) * this.p.so) | 0;
      if (sx < 0 || sy < 0 || sx >= W || sy >= H) return BLOCKED;
      const i = sy * W + sx;
      if (this.wall[i]) return BLOCKED;
      return this.trail[i] + this.p.chemW * this.chem[i];
    }

    moveAgents() {
      const p = this.p, W = this.W, H = this.H;
      const SA = p.sa * Math.PI / 180, RA = p.ra * Math.PI / 180, SS = p.ss;
      const ax = this.ax, ay = this.ay, aa = this.aa, moved = this.moved;
      const occ = this.occ, wall = this.wall, trail = this.trail, type = this.type, food = this.food;
      for (let i = this.n - 1; i >= 0; i--) {
        const x = ax[i], y = ay[i];
        let a = aa[i];
        const F = this.sense(x, y, a);
        const L = this.sense(x, y, a - SA);
        const R = this.sense(x, y, a + SA);
        if (F > L && F > R) { /* keep heading */ }
        else if (F < L && F < R) a += Math.random() < 0.5 ? -RA : RA;
        else if (L > R) a -= RA;
        else if (R > L) a += RA;

        const nx = x + Math.cos(a) * SS, ny = y + Math.sin(a) * SS;
        const oi = (y | 0) * W + (x | 0);
        let ok = nx >= 0 && ny >= 0 && nx < W && ny < H;
        let ni = 0;
        if (ok) {
          ni = (ny | 0) * W + (nx | 0);
          if (wall[ni] || (ni !== oi && occ[ni])) ok = false;
        }
        if (!ok) {
          aa[i] = Math.random() * Math.PI * 2;
          moved[i] = 0;
          continue;
        }
        aa[i] = a;
        ax[i] = nx; ay[i] = ny;
        if (ni !== oi) { occ[oi] = 0; occ[ni] = 1; }
        moved[i] = 1;
        trail[ni] += p.dep;

        const t = type[ni];
        if (t === T_POISON) { this.removeAgent(i); continue; }
        if (t === T_FOOD) {
          food[ni] -= p.eat;
          if (food[ni] <= 0) { food[ni] = 0; type[ni] = T_EMPTY; }
        }
      }
    }

    buildSat() {
      const W = this.W, H = this.H, occ = this.occ, sat = this.sat, SW = W + 1;
      for (let y = 0; y < H; y++) {
        let rowSum = 0;
        const o = (y + 1) * SW, po = y * SW, row = y * W;
        for (let x = 0; x < W; x++) {
          rowSum += occ[row + x];
          sat[o + x + 1] = sat[po + x + 1] + rowSum;
        }
      }
    }

    count(x, y, r) {
      const W = this.W, H = this.H, SW = W + 1, sat = this.sat;
      const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r);
      const x1 = Math.min(W, x + r + 1), y1 = Math.min(H, y + r + 1);
      return sat[y1 * SW + x1] - sat[y0 * SW + x1] - sat[y1 * SW + x0] + sat[y0 * SW + x0];
    }

    growShrink() {
      const p = this.p, W = this.W, H = this.H, chem = this.chem, occ = this.occ, wall = this.wall;
      this.buildSat();
      const foodRef = p.foodEmit * 4;
      for (let i = this.n - 1; i >= 0; i--) {
        const x = this.ax[i] | 0, y = this.ay[i] | 0;
        const ci = y * W + x;
        const fed = Math.min(1, Math.max(0, chem[ci]) / foodRef);

        const c5 = this.count(x, y, 2) - 1;
        if (c5 > p.crowd && Math.random() < p.shrink) { this.removeAgent(i); continue; }
        if (p.hunger > 0 && Math.random() < p.hunger * (1 - fed)) { this.removeAgent(i); continue; }

        if (!this.moved[i] || this.n >= p.maxAgents) continue;
        const c9 = this.count(x, y, 4) - 1;
        if (c9 < 1 || c9 > 10) continue;
        if (Math.random() >= p.growth + p.growthFood * fed) continue;
        // divide into a random free neighbour cell
        const k0 = (Math.random() * 8) | 0;
        for (let k = 0; k < 8; k++) {
          const d = (k0 + k) & 7;
          const dx = [1, 1, 0, -1, -1, -1, 0, 1][d], dy = [0, 1, 1, 1, 0, -1, -1, -1][d];
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const ni = ny * W + nx;
          if (occ[ni] || wall[ni]) continue;
          this.addAgent(nx + 0.5, ny + 0.5);
          break;
        }
      }
    }

    step() {
      const p = this.p;
      this.emit();
      this.moveAgents();
      this.diffuse(this.trail, p.trailDiff, 1 - p.trailDecay);
      this.diffuse(this.chem, 1, 1 - p.chemDecay);
      if (this.t % 4 === 0) this.growShrink();
      this.t++;
    }
  }

  const api = { Sim, DEFAULTS, T_EMPTY, T_WALL, T_FOOD, T_POISON, T_REPEL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.Physarum = api;
})(typeof window !== 'undefined' ? window : globalThis);
