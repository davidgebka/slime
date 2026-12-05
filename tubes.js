// Tube network after Tero et al. (2007, 2010) on a coarse grid – see TUBES.md.
// Nodes are k×k blocks of simulation cells, edges connect 8 neighbours.
// Flow:       Q = D/L · (p_i − p_j),   Kirchhoff: (L(D) + εI) p = b   (solved with PCG)
// Adaptation: dD/dt = f(|Q|) − γ D,    f(q) = q^μ / (1 + q^μ)
(function (global) {
  'use strict';

  const T_WALL = 1, T_FOOD = 2, T_POISON = 3; // must match sim.js
  const D_MIN = 1e-4;                         // residual conductivity of a starved tube
  // grounding: keeps the system positive definite. Must stay tiny: summed over
  // all nodes it competes with long paths, and current would leak to ground.
  const EPS = 1e-7;
  const SQ2 = Math.SQRT2;
  const DIRS = ['E', 'S', 'SE', 'SW'];

  class Tubes {
    constructor(sim) {
      this.sim = sim;
      const W = sim.W, H = sim.H;
      const k = this.k = Math.max(2, Math.round(Math.sqrt(W * H / 10000)));
      const GW = this.GW = Math.ceil(W / k), GH = this.GH = Math.ceil(H / k);
      const G = this.G = GW * GH;
      // padded node indexing: node i lives at i + O, so all 8 neighbours stay in range
      const O = this.O = GW + 1, P = this.P = G + 2 * O;
      this.off = { E: 1, S: GW, SE: GW + 1, SW: GW - 1 };
      this.len = { E: 1, S: 1, SE: SQ2, SW: SQ2 };
      this.D = {}; this.C = {}; this.open = {};
      for (const d of DIRS) {
        this.D[d] = new Float32Array(P);   // conductivity (state)
        this.C[d] = new Float64Array(P);   // effective conductance D_eff / L for this solve
        this.open[d] = new Uint8Array(P);  // geometrically possible
      }
      this.nodeOpen = new Uint8Array(P);
      this.cx = new Float32Array(P); this.cy = new Float32Array(P);   // node centres (cells)
      this.cover = new Float32Array(P);
      this.light = new Float32Array(P);   // 0..1 repellent level per node; 1 marks poison
      this.poison = new Uint8Array(P);    // node contains any poison cell
      this.diag = new Float64Array(P);
      this.b = new Float64Array(P);
      this.r = new Float64Array(P); this.z = new Float64Array(P);
      this.d = new Float64Array(P); this.Ad = new Float64Array(P);
      this.terminals = [];   // arrays of padded node indices, one per food source
      this.pressure = [];    // warm-start pressure field per terminal as inlet
      this.active = 0;       // terminals taking part in the last solve
      this.turn = 0;
      this.wallVersion = -1;
      this.terminalsFrom = -1;
      this.solveMs = 0;
      this.flowScale = Math.max(GW, GH) / 80;
      this.iterations = 0;
      for (let gy = 0; gy < GH; gy++)
        for (let gx = 0; gx < GW; gx++) {
          const j = gy * GW + gx + O;
          this.cx[j] = Math.min(W - 1, gx * k + (k >> 1)) + 0.5;
          this.cy[j] = Math.min(H - 1, gy * k + (k >> 1)) + 0.5;
        }
    }

    // ---- topology ------------------------------------------------------------
    // walls changed: blocked nodes and edges (expensive, only on wall edits)
    rebuildGeometry() {
      const s = this.sim, W = s.W, H = s.H, type = s.type, k = this.k, GW = this.GW, GH = this.GH, O = this.O;
      for (let gy = 0; gy < GH; gy++)
        for (let gx = 0; gx < GW; gx++) {
          const j = gy * GW + gx + O;
          let walls = 0, cells = 0;
          for (let y = gy * k; y < Math.min(H, gy * k + k); y++)
            for (let x = gx * k; x < Math.min(W, gx * k + k); x++) { cells++; if (type[y * W + x] === T_WALL) walls++; }
          const centreWall = type[(this.cy[j] | 0) * W + (this.cx[j] | 0)] === T_WALL;
          this.nodeOpen[j] = !centreWall && walls * 2 < cells ? 1 : 0;
        }

      // an edge is open if both nodes are and the straight line between their
      // centres crosses no wall cell (stops leaks through thin walls and corner cutting)
      const clear = (a, b) => {
        const x0 = this.cx[a], y0 = this.cy[a], x1 = this.cx[b], y1 = this.cy[b];
        const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
        for (let i = 0; i <= n; i++) {
          const t = i / n;
          if (type[((y0 + (y1 - y0) * t) | 0) * W + ((x0 + (x1 - x0) * t) | 0)] === T_WALL) return false;
        }
        return true;
      };
      for (let gy = 0; gy < GH; gy++)
        for (let gx = 0; gx < GW; gx++) {
          const j = gy * GW + gx + O;
          const inRange = {
            E: gx < GW - 1, S: gy < GH - 1, SE: gx < GW - 1 && gy < GH - 1, SW: gx > 0 && gy < GH - 1,
          };
          for (const d of DIRS) {
            const nb = j + this.off[d];
            let ok = inRange[d] && this.nodeOpen[j] && this.nodeOpen[nb];
            if (ok && (d === 'SE' || d === 'SW')) {
              // no squeezing diagonally between two blocked nodes
              const a = j + (d === 'SE' ? 1 : -1), b = j + GW;
              if (!this.nodeOpen[a] && !this.nodeOpen[b]) ok = false;
            }
            if (ok) ok = clear(j, nb);
            this.open[d][j] = ok ? 1 : 0;
            if (!ok) this.D[d][j] = 0;
          }
        }

      this.wallVersion = s.wallVersion;
      this.terminalsFrom = -1;
    }

    // food changed: terminals = 8-connected groups of nodes containing food (cheap)
    rebuildTerminals() {
      const s = this.sim, W = s.W, k = this.k, GW = this.GW, GH = this.GH, O = this.O;
      if (s.sourcesDirty) s.rebuildSources();
      const isFood = new Uint8Array(this.P), src = s.sources, type = s.type, poison = this.poison;
      poison.fill(0);
      for (let n = 0; n < src.length; n++) {
        const i = src[n], t = type[i];
        const j = (((i / W) | 0) / k | 0) * GW + ((i % W) / k | 0) + O;
        if (t === T_FOOD && this.nodeOpen[j]) isFood[j] = 1;
        else if (t === T_POISON) poison[j] = 1;
      }
      const seen = new Uint8Array(this.P), terms = [];
      const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
      for (let i = 0; i < this.G; i++) {
        const j0 = i + O;
        if (!isFood[j0] || seen[j0]) continue;
        const group = [], stack = [j0];
        seen[j0] = 1;
        while (stack.length) {
          const j = stack.pop();
          group.push(j);
          const gx = (j - O) % GW, gy = ((j - O) / GW) | 0;
          for (const [dx, dy] of NB) {
            const nx = gx + dx, ny = gy + dy;
            if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
            const n = ny * GW + nx + O;
            if (isFood[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
          }
        }
        terms.push(group);
      }
      // keep warm-start pressures when the number of sources is unchanged
      if (terms.length !== this.terminals.length) this.pressure = terms.map(() => new Float64Array(this.P));
      this.terminals = terms;
      this.terminalsFrom = s.mapVersion;
    }

    sync() {
      if (this.wallVersion !== this.sim.wallVersion) this.rebuildGeometry();
      if (this.terminalsFrom !== this.sim.mapVersion) this.rebuildTerminals();
    }

    // ---- lattice manipulation ---------------------------------------------
    fill(value) {
      for (const d of DIRS) {
        const D = this.D[d], open = this.open[d];
        for (let j = 0; j < this.P; j++) D[j] = open[j] ? value : 0;
      }
    }
    resetLattice() { this.sync(); this.fill(1); this.splat(); }
    clear() { this.fill(0); this.sim.tube.fill(0); }

    // set D on every edge touching a node inside the disc
    paintDisc(cx, cy, r, value) {
      this.sync();
      const k = this.k, GW = this.GW, GH = this.GH, O = this.O;
      const rr = r + k * 0.5;
      for (let gy = Math.max(0, Math.floor((cy - rr) / k)); gy <= Math.min(GH - 1, Math.floor((cy + rr) / k)); gy++)
        for (let gx = Math.max(0, Math.floor((cx - rr) / k)); gx <= Math.min(GW - 1, Math.floor((cx + rr) / k)); gx++) {
          const j = gy * GW + gx + O;
          if (Math.hypot(this.cx[j] - cx, this.cy[j] - cy) > rr) continue;
          for (const d of DIRS) {
            const a = j, b = j - this.off[d];  // edges leaving j and edges arriving at j
            if (this.open[d][a]) this.D[d][a] = value === 0 ? 0 : Math.max(this.D[d][a], value);
            if (b >= 0 && this.open[d][b]) this.D[d][b] = value === 0 ? 0 : Math.max(this.D[d][b], value);
          }
        }
      this.splat();
    }

    // ---- coupling: how much of each node the slime covers -------------------
    computeCover() {
      const s = this.sim, W = s.W, H = s.H, k = this.k, GW = this.GW, O = this.O;
      const cover = this.cover, occ = s.occ, trail = s.trail;
      cover.fill(0);
      for (let y = 0; y < H; y++) {
        const row = ((y / k) | 0) * GW + O;
        for (let x = 0; x < W; x++) {
          const i = y * W + x;
          cover[row + ((x / k) | 0)] += occ[i] * 3 + trail[i] * 0.01;
        }
      }
      const inv = 1 / (k * k);
      for (let j = O; j < O + this.G; j++) cover[j] = Math.min(1, cover[j] * inv);
    }

    // repellent acts like light: tubes in it decay faster; poison nodes destroy tubes
    computeLight() {
      const s = this.sim, W = s.W, chem = s.chem, O = this.O, light = this.light, poison = this.poison;
      const ref = 1 / (s.p.repelEmit * 4);
      for (let j = O, e = O + this.G; j < e; j++) {
        const c = chem[(this.cy[j] | 0) * W + (this.cx[j] | 0)];
        light[j] = poison[j] ? 1 : c < 0 ? Math.min(0.99, -c * ref) : 0;
      }
    }

    // ---- linear algebra -----------------------------------------------------
    // out = (L(C) + εI) x
    matvec(x, out) {
      const GW = this.GW, O = this.O, E = this.C.E, S = this.C.S, SE = this.C.SE, SW = this.C.SW;
      for (let j = O, e = O + this.G; j < e; j++) {
        const xi = x[j];
        out[j] = EPS * xi
          + E[j] * (xi - x[j + 1]) + E[j - 1] * (xi - x[j - 1])
          + S[j] * (xi - x[j + GW]) + S[j - GW] * (xi - x[j - GW])
          + SE[j] * (xi - x[j + GW + 1]) + SE[j - GW - 1] * (xi - x[j - GW - 1])
          + SW[j] * (xi - x[j + GW - 1]) + SW[j - GW + 1] * (xi - x[j - GW + 1]);
      }
    }

    // preconditioned conjugate gradients, warm-started from p
    solve(p, maxIt, tol) {
      const O = this.O, e = O + this.G, b = this.b, r = this.r, z = this.z, d = this.d, Ad = this.Ad, M = this.diag;
      this.matvec(p, Ad);
      let bb = 0, rz = 0;
      for (let j = O; j < e; j++) {
        r[j] = b[j] - Ad[j]; z[j] = r[j] / M[j]; d[j] = z[j];
        rz += r[j] * z[j]; bb += b[j] * b[j];
      }
      const stop = tol * tol * bb;
      let it = 0;
      for (; it < maxIt; it++) {
        this.matvec(d, Ad);
        let dAd = 0;
        for (let j = O; j < e; j++) dAd += d[j] * Ad[j];
        if (dAd <= 0) break;
        const alpha = rz / dAd;
        let rr = 0, rz2 = 0;
        for (let j = O; j < e; j++) {
          p[j] += alpha * d[j];
          r[j] -= alpha * Ad[j];
          rr += r[j] * r[j];
          z[j] = r[j] / M[j];
          rz2 += r[j] * z[j];
        }
        if (rr < stop) { it++; break; }
        const beta = rz2 / rz;
        rz = rz2;
        for (let j = O; j < e; j++) d[j] = z[j] + beta * d[j];
      }
      return it;
    }

    // ---- one adaptation step -------------------------------------------------
    update() {
      const t0 = (typeof performance !== 'undefined' ? performance : Date).now();
      const s = this.sim, p = s.p, combined = s.model === 'combined';
      this.sync();
      if (combined) this.computeCover();
      const O = this.O, e = O + this.G, cover = this.cover;

      // effective conductances and the Jacobi preconditioner
      const M = this.diag;
      for (let j = O; j < e; j++) M[j] = EPS;
      for (const d of DIRS) {
        const D = this.D[d], C = this.C[d], open = this.open[d], off = this.off[d], invL = 1 / this.len[d];
        for (let j = O; j < e; j++) {
          if (!open[j]) { C[j] = 0; continue; }
          const c = combined ? Math.min(cover[j], cover[j + off]) * (p.dBase + D[j]) : D[j];
          C[j] = c * invL;
          M[j] += C[j]; M[j + off] += C[j];
        }
      }

      // terminals taking part: all of them, or (combined) those the slime reached
      const act = [];
      for (let t = 0; t < this.terminals.length; t++) {
        if (!combined) { act.push(t); continue; }
        if (this.terminals[t].some((j) => cover[j] > 0.3)) act.push(t);
      }
      this.active = act.length;

      // the inflow spreads over the whole lattice width at first: scale it with the
      // grid so that the per-tube flux starts in the sensitive range of f(q)
      // with K sources each drain only gets 1/(K−1) of the inflow: grow the inflow
      // with √(K−1), or the tubes to outlying sources starve (measured on the Tokyo map)
      const dt = p.tdt, gamma = p.gamma, mu = p.mu;
      const gain = p.flow * this.flowScale * Math.sqrt(Math.max(1, act.length - 1));
      this.computeLight();
      const light = this.light, ld = p.lightDecay;
      if (act.length >= 2) {
        // one food source feeds, all others drain (Tero 2010); round robin over sources
        // with two sources, "B feeds" is exactly the negative of "A feeds" (same |Q|):
        // keep refining one pressure field instead of alternating between two
        const inlet = act.length === 2 ? act[0] : act[this.turn++ % act.length];
        this.lastInlet = inlet;
        const b = this.b;
        b.fill(0);
        for (const t of act) {
          const nodes = this.terminals[t];
          const q = t === inlet ? 1 / nodes.length : -1 / ((act.length - 1) * nodes.length);
          for (const j of nodes) b[j] += q;
        }
        const pr = this.pressure[inlet];
        this.iterations = this.solve(pr, p.iters, 1e-3);

        for (const d of DIRS) {
          const D = this.D[d], C = this.C[d], open = this.open[d], off = this.off[d];
          for (let j = O; j < e; j++) {
            if (!open[j]) continue;
            const q = Math.abs(C[j] * (pr[j] - pr[j + off])) * gain;
            const qm = mu === 1 ? q : Math.pow(q, mu);
            const l = light[j] > light[j + off] ? light[j] : light[j + off];
            if (l >= 1) { D[j] = 0; continue; }                 // poison destroys tubes
            // semi-implicit Euler: stable for any dt, γ and light level
            const v = (D[j] + dt * qm / (1 + qm)) / (1 + dt * (gamma + ld * l));
            // a starved tube shrinks to an invisible residue but never to exactly 0: with
            // conductance 0 it could never carry current again, and a long path cut while
            // the pressure field is still building up (e.g. in a maze) would stay cut for good.
            // Only poison, the eraser and clearing remove tubes completely.
            D[j] = v < D_MIN ? (D[j] > 0 ? D_MIN : 0) : v;
          }
        }
      } else {
        this.iterations = 0;
        for (const d of DIRS) {
          const D = this.D[d], off = this.off[d];
          for (let j = O; j < e; j++) {
            const l = light[j] > light[j + off] ? light[j] : light[j + off];
            const v = D[j] / (1 + dt * (gamma + ld * l));
            D[j] = l >= 1 ? 0 : v < D_MIN ? (D[j] > 0 ? D_MIN : 0) : v;
          }
        }
      }
      this.splat();
      this.solveMs = this.solveMs * 0.8 + ((typeof performance !== 'undefined' ? performance : Date).now() - t0) * 0.2;
    }

    // draw every noticeable tube as a line into the fine field sim.tube
    // (amplitude √(Dγ) so thicker tubes look wider after blurring)
    splat() {
      const s = this.sim, W = s.W, tube = s.tube, O = this.O, e = O + this.G, gamma = s.p.gamma;
      tube.fill(0);
      for (const d of DIRS) {
        const D = this.D[d], open = this.open[d], off = this.off[d];
        for (let j = O; j < e; j++) {
          if (!open[j]) continue;
          const dn = D[j] * gamma;
          if (dn < 0.03) continue;
          const a = Math.sqrt(Math.min(1, dn));
          const x0 = this.cx[j], y0 = this.cy[j], x1 = this.cx[j + off], y1 = this.cy[j + off];
          const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)));
          for (let i = 0; i <= n; i++) {
            const t = i / n, c = ((y0 + (y1 - y0) * t) | 0) * W + ((x0 + (x1 - x0) * t) | 0);
            if (tube[c] < a) tube[c] = a;
          }
        }
      }
    }
  }

  const api = { Tubes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.PhysarumTubes = api;
})(typeof window !== 'undefined' ? window : globalThis);
