// Tube network after Tero et al. (2007, 2010) on a coarse grid – see TUBES.md.
// Nodes are k×k blocks of simulation cells, edges connect 8 neighbours.
// Flow:       Q = D/L · (p_i − p_j),   Kirchhoff: (L(D) + εI) p = b   (solved with PCG)
// Adaptation: dD/dt = f(|Q|) − γ D,    f(q) = q^μ / (1 + q^μ)
// Plasmodium: the body itself pumps (peristalsis, Alim et al. 2013). Each covered node
// changes its volume as A·sin(ωt − φ), φ = k·u along the body axis. The system is linear,
// so p(t) = P_c·sin ωt − P_s·cos ωt with L P_c = A cos φ, L P_s = A sin φ: two solves per
// update give the whole oscillation, and its mean square flux feeds the adaptation.
// The tubes react to that shear with a delay of about two minutes (Marbach et al. 2023).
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
      this.D = {}; this.C = {}; this.open = {}; this.F = {};
      for (const d of DIRS) {
        this.F[d] = new Float32Array(P);   // plasmodium: delayed (low-pass) shear signal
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
      this.pc = new Float64Array(P); this.ps = new Float64Array(P);   // pumping pressure fields
      this.ac = new Float64Array(P); this.as = new Float64Array(P);   // pumping sources
      this.foodNode = new Uint8Array(P);
      this.sig = new Float32Array(P); this.sigNext = new Float32Array(P);   // wall-softening signal per node
      this.pumpTurn = 0;
      this.lo = this.O; this.hi = this.O + this.G;   // solver row range
      this.nodeFed = new Uint8Array(P);   // node belongs to a piece of the network that touches food
      this.comp = new Int32Array(P); this.compStack = new Int32Array(P);   // pieces of the network
      // the contraction wave: origin and axis in cells, wave number (rad per cell)
      this.wave = { ox: 0, oy: 0, ax: 1, ay: 0, kw: 0, on: false };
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

    nodeAt(x, y) { return ((y / this.k) | 0) * this.GW + ((x / this.k) | 0) + this.O; }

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
      this.foodNode.set(isFood);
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
    clear() { this.fill(0); for (const d of DIRS) this.F[d].fill(0); this.sig.fill(0); this.sim.tube.fill(0); this.sim.tubeSig.fill(0); }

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
      const GW = this.GW, E = this.C.E, S = this.C.S, SE = this.C.SE, SW = this.C.SW;
      for (let j = this.lo, e = this.hi; j < e; j++) {
        const xi = x[j];
        out[j] = EPS * xi
          + E[j] * (xi - x[j + 1]) + E[j - 1] * (xi - x[j - 1])
          + S[j] * (xi - x[j + GW]) + S[j - GW] * (xi - x[j - GW])
          + SE[j] * (xi - x[j + GW + 1]) + SE[j - GW - 1] * (xi - x[j - GW - 1])
          + SW[j] * (xi - x[j + GW - 1]) + SW[j - GW + 1] * (xi - x[j - GW + 1]);
      }
    }

    // preconditioned conjugate gradients, warm-started from p
    // (only over the rows [lo, hi) that hold conducting edges: elsewhere nothing flows)
    solve(p, maxIt, tol) {
      const O = this.lo, e = this.hi, b = this.b, r = this.r, z = this.z, d = this.d, Ad = this.Ad, M = this.diag;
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

    // ---- peristalsis ----------------------------------------------------------
    // Sources of the contraction wave. It runs along the body from the old, slime-covered
    // rear towards the fresh front; its wavelength is the body's length (Alim et al. 2013).
    // Nodes on food contract harder. Returns false if there is no body to pump.
    pumpSources() {
      const s = this.sim, p = s.p, W = s.W, O = this.O, e = O + this.G, cover = this.cover;
      const mucus = s.mucus, food = this.foodNode, ac = this.ac, as = this.as, wv = this.wave;
      let sw = 0, sx = 0, sy = 0, fw = 0, fx = 0, fy = 0, nodes = 0;
      for (let j = O; j < e; j++) {
        const c = cover[j];
        if (c < 0.05) continue;
        nodes++;
        const x = this.cx[j], y = this.cy[j], fresh = c * (1 - mucus[(y | 0) * W + (x | 0)]);
        sw += c; sx += c * x; sy += c * y;
        fw += fresh; fx += fresh * x; fy += fresh * y;
      }
      if (nodes < 3) { wv.on = false; return false; }
      const ox = sx / sw, oy = sy / sw;
      let ax = wv.ax, ay = wv.ay;
      if (fw > 1e-6) {
        const dx = fx / fw - ox, dy = fy / fw - oy, l = Math.hypot(dx, dy);
        if (l > 0.5) { ax = dx / l; ay = dy / l; }
      }
      let umin = Infinity, umax = -Infinity;
      for (let j = O; j < e; j++) {
        if (cover[j] < 0.05) continue;
        const u = (this.cx[j] - ox) * ax + (this.cy[j] - oy) * ay;
        if (u < umin) umin = u;
        if (u > umax) umax = u;
      }
      const kw = 2 * Math.PI / (Math.max(umax - umin, 4 * this.k) * p.waveLen);
      for (let j = O; j < e; j++) {
        const c = cover[j];
        if (c < 0.05) { ac[j] = as[j] = 0; continue; }
        const A = c * (1 + p.foodPump * food[j]) * (1 + p.sigPump * this.sig[j]);
        const ph = kw * ((this.cx[j] - ox) * ax + (this.cy[j] - oy) * ay);
        ac[j] = A * Math.cos(ph); as[j] = A * Math.sin(ph);
      }
      // volume is conserved within each connected piece of the network: remove each
      // piece's mean, or its pressure would run away (only the tiny grounding holds it)
      this.zeroMeanPerPiece();
      let norm = 0;
      for (let j = O; j < e; j++) norm += Math.hypot(ac[j], as[j]);
      // like the unit inflow of a food source: half the pumped volume flows each way
      norm = norm > 1e-9 ? 2 / norm : 0;
      for (let j = O; j < e; j++) { ac[j] *= norm; as[j] *= norm; }
      wv.ox = ox; wv.oy = oy; wv.ax = ax; wv.ay = ay; wv.kw = kw; wv.on = true;
      return true;
    }

    zeroMeanPerPiece() {
      const O = this.O, e = O + this.G, GW = this.GW, comp = this.comp, st = this.compStack;
      const C = this.C, ac = this.ac, as = this.as, cover = this.cover;
      comp.fill(-1);
      const fed = this.nodeFed, food = this.foodNode;
      fed.fill(0);
      const nb = [1, -1, GW, -GW, GW + 1, -GW - 1, GW - 1, -GW + 1];
      const edge = (j, k) => {   // conductance between j and neighbour slot k
        switch (k) {
          case 0: return C.E[j]; case 1: return C.E[j - 1];
          case 2: return C.S[j]; case 3: return C.S[j - GW];
          case 4: return C.SE[j]; case 5: return C.SE[j - GW - 1];
          case 6: return C.SW[j]; default: return C.SW[j - GW + 1];
        }
      };
      let id = 0;
      for (let j0 = O; j0 < e; j0++) {
        if (comp[j0] >= 0 || (ac[j0] === 0 && as[j0] === 0)) continue;
        let top = 0, w = 0, sc = 0, ss = 0, n = 0;
        st[top++] = j0; comp[j0] = id;
        // first pass: collect the piece and its sums
        let head = 0, hasFood = 0;
        while (head < top) {
          const j = st[head++];
          n++; w += cover[j]; sc += ac[j]; ss += as[j];
          if (food[j] && cover[j] > 0.05) hasFood = 1;
          for (let k = 0; k < 8; k++) {
            const m = j + nb[k];
            if (m < O || m >= e || comp[m] >= 0 || edge(j, k) <= 0) continue;
            comp[m] = id; st[top++] = m;
          }
        }
        // a piece too small to pump, or isolated nodes, get no source at all
        if (hasFood) for (let i = 0; i < top; i++) fed[st[i]] = 1;
        if (n < 3 || w <= 0) { for (let i = 0; i < top; i++) ac[st[i]] = as[st[i]] = 0; }
        else {
          const mc = sc / w, ms = ss / w;
          for (let i = 0; i < top; i++) { const j = st[i]; ac[j] -= cover[j] * mc; as[j] -= cover[j] * ms; }
        }
        id++;
      }
    }

    // ---- one adaptation step -------------------------------------------------
    update() {
      const t0 = (typeof performance !== 'undefined' ? performance : Date).now();
      const s = this.sim, p = s.p, combined = s.coupled;
      this.sync();
      if (combined) this.computeCover();
      const O = this.O, e = O + this.G, cover = this.cover;

      // effective conductances and the Jacobi preconditioner
      const M = this.diag;
      for (let j = O; j < e; j++) M[j] = EPS;
      let jmin = e, jmax = O;
      for (const d of DIRS) {
        const D = this.D[d], C = this.C[d], open = this.open[d], off = this.off[d], invL = 1 / this.len[d];
        for (let j = O; j < e; j++) {
          if (!open[j]) { C[j] = 0; continue; }
          // (combined: a barely covered node does not conduct; vanishing conductances
          // would only wreck the conditioning of the solve)
          const cv = combined ? Math.min(cover[j], cover[j + off]) : 1;
          const c = combined ? (cv < 0.01 ? 0 : cv * (p.dBase + D[j])) : D[j];
          C[j] = c * invL;
          M[j] += C[j]; M[j + off] += C[j];
          if (c > 0) { if (j < jmin) jmin = j; if (j + off > jmax) jmax = j + off; }
        }
      }
      // rows the solver has to visit (whole rows plus one: keeps the stencil inside)
      const GW = this.GW;
      this.lo = jmin > jmax ? O : Math.max(O, O + (((jmin - O) / GW | 0) - 1) * GW);
      this.hi = jmin > jmax ? O : Math.min(e, O + (((jmax - O) / GW | 0) + 2) * GW);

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
      // plasmodium: the tubes adapt at the organism's current rate (temperature, humidity)
      // and per second of simulated time (s.rate: per calibration step, REVIEW.md M1)
      // tubeTau > 0: the relaxation time in seconds (REVIEW.md M5)
      const dt = s.model !== 'plasmodium' ? p.tdt
        : p.tubeTau > 0 ? p.tubeEvery * s.secPerStep * s.activity / p.tubeTau : p.tdt * s.activity * s.rate;
      const gamma = p.gamma, mu = p.mu;
      const gain = p.flow * this.flowScale * Math.sqrt(Math.max(1, act.length - 1));
      this.computeLight();
      const light = this.light, ld = p.lightDecay;
      const bio = s.model === 'plasmodium';
      const pump = bio && p.pump > 0 && this.pumpSources();
      if (!pump) this.wave.on = false;
      if (act.length >= 2 || pump) {
        const b = this.b, haveFood = act.length >= 2;
        let pr = null;
        if (haveFood) {
          // one food source feeds, all others drain (Tero 2010); round robin over sources
          // with two sources, "B feeds" is exactly the negative of "A feeds" (same |Q|):
          // keep refining one pressure field instead of alternating between two
          const inlet = act.length === 2 ? act[0] : act[this.turn++ % act.length];
          this.lastInlet = inlet;
          b.fill(0);
          for (const t of act) {
            const nodes = this.terminals[t];
            const q = t === inlet ? 1 / nodes.length : -1 / ((act.length - 1) * nodes.length);
            for (const j of nodes) b[j] += q;
          }
          pr = this.pressure[inlet];
          this.iterations = this.solve(pr, p.iters, 1e-3);
        } else this.iterations = 0;
        const pc = this.pc, ps = this.ps;
        if (pump) {
          // the shear signal is low-pass filtered anyway: refine one of the two warm-started
          // fields per update, in turn, with a small iteration budget (long thin strands
          // are nearly 1D chains, on which CG converges slowly)
          const it = Math.max(5, p.iters >> 1);
          if ((this.pumpTurn++ & 1) === 0) { b.set(this.ac); this.iterations += this.solve(pc, it, 1e-3); }
          else { b.set(this.as); this.iterations += this.solve(ps, it, 1e-3); }
        }
        // pumping gain; the oscillating flux enters with its mean square (amplitude²/2)
        const gp2 = pump ? Math.pow(p.pump * this.flowScale, 2) * 0.5 : 0;
        const sig = this.sig, sigOn = bio && this.sigAny, sigMean = sigOn ? this.sigMean : 0;
        // low-pass filter of the shear: the tube wall lags behind the flow
        const lag = bio ? Math.min(1, p.tubeEvery * s.secPerStep / Math.max(1e-3, p.shearDelay)) : 1;

        for (const d of DIRS) {
          const D = this.D[d], C = this.C[d], open = this.open[d], off = this.off[d], F = this.F[d];
          for (let j = O; j < e; j++) {
            if (!open[j]) continue;
            const Cj = C[j];
            let q2 = 0;
            if (haveFood) { const qf = Cj * (pr[j] - pr[j + off]) * gain; q2 = qf * qf; }
            if (pump) {
              const qc = Cj * (pc[j] - pc[j + off]), qs = Cj * (ps[j] - ps[j + off]);
              q2 += gp2 * (qc * qc + qs * qs);
            }
            let q = Math.sqrt(q2);
            if (bio) q = F[j] += (q - F[j]) * lag;
            const qm = mu === 1 ? q : Math.pow(q, mu);
            // softened walls widen at the expense of the others (Kramar & Alim 2021): tubes with
            // more signal than the network's mean grow, the rest shrink; bounded by the tube's size
            const sg = bio && sigOn ? p.sigGrow * (0.5 * (sig[j] + sig[j + off]) - sigMean) * D[j] / (1 + gamma * D[j]) : 0;
            const l = light[j] > light[j + off] ? light[j] : light[j + off];
            if (l >= 1) { D[j] = 0; continue; }                 // poison destroys tubes
            // semi-implicit Euler: stable for any dt, γ and light level
            const v = Math.max(0, D[j] + dt * (qm / (1 + qm) + sg)) / (1 + dt * (gamma + ld * l));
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
      if (bio && p.tubeVol > 0) this.capVolume(p.tubeVol, Math.min(1, dt));
      if (bio) this.signalStep(p.tubeEvery * s.secPerStep * s.activity);
      this.splat();
      this.solveMs = this.solveMs * 0.8 + ((typeof performance !== 'undefined' ? performance : Date).now() - t0) * 0.2;
    }

    // ---- limited volume (REVIEW.md M5; Marbach et al. 2023, Kramar & Alim 2021) -----
    // The protoplasm in the tubes is part of a body of limited mass: when the network holds
    // more than `perNode` volume (√D·L, Poiseuille) per covered node, all tubes shrink in
    // proportion, so a tube can only widen at the expense of the others. `a` (0..1) is the
    // share of the excess removed in this update (the tubes' own relaxation rate).
    tubeVolume() {
      let v = 0;
      for (const d of DIRS) {
        const D = this.D[d], open = this.open[d], L = this.len[d];
        for (let j = this.O, e = this.O + this.G; j < e; j++) if (open[j] && D[j] > D_MIN) v += Math.sqrt(D[j]) * L;
      }
      return v;
    }
    capVolume(perNode, a) {
      const O = this.O, e = O + this.G, cover = this.cover;
      let nodes = 0;
      for (let j = O; j < e; j++) if (cover[j] > 0.05) nodes++;
      const V = this.tubeVolume(), cap = perNode * nodes;
      if (!(V > cap) || cap <= 0) return;
      const f = Math.pow(cap / V, 2 * a);   // D ∝ r⁴, V ∝ r²: scaling D by f² scales V by f
      for (const d of DIRS) {
        const D = this.D[d], open = this.open[d];
        for (let j = O; j < e; j++) if (open[j] && D[j] > D_MIN) D[j] = Math.max(D_MIN, D[j] * f);
      }
    }

    // ---- signal (Alim et al. 2017) --------------------------------------------
    // released at food the body covers; spread along the tubes in proportion to their
    // filtered flux (the oscillating flow disperses it, Taylor dispersion), slowly through
    // the plasma elsewhere; decays with its half-life
    signalStep(dtSec) {
      const p = this.sim.p, O = this.O, e = O + this.G, cover = this.cover, food = this.foodNode;
      const sig = this.sig, nx = this.sigNext, m = dtSec / 60;
      let any = false;
      for (let j = O; j < e; j++) {
        let v = sig[j];
        if (food[j] && cover[j] > 0.3) v += (1 - v) * Math.min(1, p.sigEmit * m);
        sig[j] = v; nx[j] = v;
        if (v > 1e-4) any = true;
      }
      if (!any) { if (this.sigAny) { sig.fill(0); this.sigAny = false; } return; }
      for (const d of DIRS) {
        const F = this.F[d], D = this.D[d], open = this.open[d], off = this.off[d];
        for (let j = O; j < e; j++) {
          if (!open[j]) continue;
          const a = sig[j], b = sig[j + off];
          if (a === b || cover[j] < 0.05 || cover[j + off] < 0.05) continue;
          const k = Math.min(0.1, (p.sigDisp * F[j] + 0.01 * Math.min(1, D[j] + 0.2)) * m * 6);
          const f = k * (a - b);
          nx[j] -= f; nx[j + off] += f;
        }
      }
      const keep = Math.pow(0.5, m / p.sigHalfLife);
      any = false;
      let ss = 0, sn = 0;
      for (let j = O; j < e; j++) {
        const v = nx[j] * keep;
        sig[j] = v < 1e-4 ? 0 : v;
        if (v >= 1e-4) any = true;
        if (cover[j] > 0.05) { ss += sig[j]; sn++; }
      }
      this.sigAny = any;
      this.sigMean = sn ? ss / sn : 0;   // over the body's nodes
    }
    // share of the network's tube volume within r cells of (x, y). Poiseuille: D ∝ r⁴, so the
    // volume of a tube is ∝ r²·L ∝ √D·L (REVIEW.md M5.3; summing D would weight thick tubes
    // with r⁴). Only visible tubes count (D·γ ≥ 0.03, as drawn), not the starved residue.
    shareVolume(x, y, r) {
      const O = this.O, e = O + this.G, r2 = r * r, min = 0.03 / this.sim.p.gamma;
      let s = 0, all = 0;
      for (const d of DIRS) {
        const D = this.D[d], open = this.open[d], off = this.off[d], L = this.len[d];
        for (let j = O; j < e; j++) {
          if (!open[j] || D[j] < min) continue;
          const v = Math.sqrt(D[j]) * L;
          all += v;
          const mx = (this.cx[j] + this.cx[j + off]) / 2 - x, my = (this.cy[j] + this.cy[j + off]) / 2 - y;
          if (mx * mx + my * my <= r2) s += v;
        }
      }
      return all > 0 ? s / all : 0;
    }
    // mean conductivity of the tubes whose midpoint lies within r cells of (x, y)
    meanD(x, y, r) {
      const O = this.O, e = O + this.G, r2 = r * r;
      let s = 0, n = 0;
      for (const d of DIRS) {
        const D = this.D[d], open = this.open[d], off = this.off[d];
        for (let j = O; j < e; j++) {
          if (!open[j] || D[j] <= 0) continue;
          const mx = (this.cx[j] + this.cx[j + off]) / 2 - x, my = (this.cy[j] + this.cy[j + off]) / 2 - y;
          if (mx * mx + my * my <= r2) { s += D[j]; n++; }
        }
      }
      return n ? s / n : 0;
    }

    // draw every noticeable tube as a line into the fine field sim.tube
    // (amplitude √(Dγ) so thicker tubes look wider after blurring)
    splat() {
      const s = this.sim, W = s.W, tube = s.tube, O = this.O, e = O + this.G, gamma = s.p.gamma;
      const ts = s.tubeSig, sig = this.sig, showSig = this.sigAny || this.sigShown;
      tube.fill(0);
      if (showSig) ts.fill(0);
      this.sigShown = this.sigAny;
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
            if (showSig) { const g = sig[j] + (sig[j + off] - sig[j]) * t; if (ts[c] < g) ts[c] = g; }
          }
        }
      }
    }
  }

  const api = { Tubes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.PhysarumTubes = api;
})(typeof window !== 'undefined' ? window : globalThis);
