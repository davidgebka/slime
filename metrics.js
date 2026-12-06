// Laboratory measurements of the simulated organism (Phase 5).
// Pure functions of the simulation state, usable in the browser and in node tests.
//
// Network measures follow Tero et al. 2010 (Science 327:439): the network of strong tubes
// between the food sources is compared with the minimum spanning tree (MST) of the sources:
//   cost      total tube length / MST length                           (≥ 1 when connected)
//   detour    mean path length between source pairs / same along the MST (≤ 1: shorter paths)
//   tolerance share of the tube length that is not a bridge: cutting it leaves the network
//             in one piece (0 for a tree, 1 for a ring)
// Thick tubes cover several lattice rows side by side, and the lattice model likes parallel
// strands; to keep those from counting as loops the tube graph is merged into blocks about
// 3 mm wide (and blocks whose tube centroids nearly coincide into one) before lengths,
// paths and bridges are measured.
(function (global) {
  'use strict';

  const DIRS = ['E', 'S', 'SE', 'SW'];
  const STRONG = 0.2;       // a tube counts when D·γ exceeds this (it is drawn from 0.03 on)
  const STRONG_BIO = 0.05;  // the same in the plasmodium model
  const BLOCK_MM = 3;   // tube graph resolution

  // ---- small graph helpers -----------------------------------------------
  class Heap {   // binary min-heap of [key, value]
    constructor() { this.k = []; this.v = []; }
    get size() { return this.k.length; }
    push(key, val) {
      const k = this.k, v = this.v;
      let i = k.length; k.push(key); v.push(val);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (k[p] <= key) break;
        k[i] = k[p]; v[i] = v[p]; i = p;
      }
      k[i] = key; v[i] = val;
    }
    pop() {
      const k = this.k, v = this.v, top = v[0], lk = k.pop(), lv = v.pop();
      if (k.length) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= k.length) break;
          if (c + 1 < k.length && k[c + 1] < k[c]) c++;
          if (k[c] >= lk) break;
          k[i] = k[c]; v[i] = v[c]; i = c;
        }
        k[i] = lk; v[i] = lv;
      }
      return top;
    }
  }

  function dijkstra(adj, n, sources) {
    const dist = new Float64Array(n).fill(Infinity), h = new Heap();
    for (const s of sources) { dist[s] = 0; h.push(0, s); }
    while (h.size) {
      const u = h.pop();
      for (const [w, len] of adj[u]) {
        const d = dist[u] + len;
        if (d < dist[w]) { dist[w] = d; h.push(d, w); }
      }
    }
    return dist;
  }

  // edges (by index) that are bridges: Tarjan's low-link, iterative
  function bridges(adj, n, edgeCount) {
    const disc = new Int32Array(n).fill(-1), low = new Int32Array(n), isBridge = new Uint8Array(edgeCount);
    let time = 0;
    for (let r = 0; r < n; r++) {
      if (disc[r] >= 0 || !adj[r].length) continue;
      const stack = [[r, -1, 0]];
      disc[r] = low[r] = time++;
      while (stack.length) {
        const top = stack[stack.length - 1], u = top[0];
        if (top[2] < adj[u].length) {
          const [w, , id] = adj[u][top[2]++];
          if (id === top[1]) continue;
          if (disc[w] < 0) { disc[w] = low[w] = time++; stack.push([w, id, 0]); }
          else if (disc[w] < low[u]) low[u] = disc[w];
        } else {
          stack.pop();
          if (stack.length) {
            const p = stack[stack.length - 1][0];
            if (low[u] < low[p]) low[p] = low[u];
            if (low[u] > disc[p]) isBridge[top[1]] = 1;
          }
        }
      }
    }
    return isBridge;
  }

  // ---- the tube network ----------------------------------------------------
  function network(sim) {
    const tb = sim.tubes, out = { length: 0, sources: 0, reached: 0, connected: 0, cost: NaN, detour: NaN, tolerance: NaN };
    if (!tb || sim.model === 'agents') return out;
    tb.sync();
    const mm = sim.mmPerCell, k = tb.k, GW = tb.GW, O = tb.O, gamma = sim.p.gamma;
    // blocks about BLOCK_MM wide: parallel strands closer than that count as one tube
    const B = Math.max(2, Math.round((global.PhysarumMetricsBlock || BLOCK_MM) / (k * mm)));
    const BW = Math.ceil(GW / B), BH = Math.ceil(tb.GH / B), nb = BW * BH;
    const block = (j) => ((((j - O) / GW) | 0) / B | 0) * BW + ((((j - O) % GW) / B) | 0);
    // each block stands at the centroid of its nodes on strong tubes: a straight oblique tube
    // then measures straight, not as a staircase of block centres
    const sx = new Float64Array(nb), sy = new Float64Array(nb), sn = new Float64Array(nb);
    // the tube models start from a full lattice whose faint remains must not count; the
    // plasmodium grows its tubes from nothing, and its thinner veins count from STRONG_BIO
    const thr = sim.model === 'plasmodium' ? STRONG_BIO : STRONG;
    const strong = (D, open, j) => open[j] && D[j] * gamma >= thr;
    for (const d of DIRS) {
      const D = tb.D[d], open = tb.open[d], off = tb.off[d];
      for (let j = O; j < O + tb.G; j++) {
        if (!strong(D, open, j)) continue;
        for (const n of [j, j + off]) { const b = block(n); sx[b] += tb.cx[n]; sy[b] += tb.cy[n]; sn[b]++; }
      }
    }
    // a thick tube that runs along a block boundary fills two rows of blocks and would count
    // twice, as a ladder: neighbouring blocks whose centroids lie closer than half a block
    // merge into one
    const root = new Int32Array(nb);
    for (let b = 0; b < nb; b++) root[b] = b;
    const find = (b) => { while (root[b] !== b) b = root[b] = root[root[b]]; return b; };
    const cmm = (b) => [sx[b] / sn[b] * mm, sy[b] / sn[b] * mm];
    const near = B * k * mm * 0.5;
    for (const d of DIRS) {
      const D = tb.D[d], open = tb.open[d], off = tb.off[d];
      for (let j = O; j < O + tb.G; j++) {
        if (!strong(D, open, j)) continue;
        const a = block(j), b = block(j + off);
        if (a === b) continue;
        const [ax, ay] = cmm(a), [bx2, by2] = cmm(b);
        if (Math.hypot(ax - bx2, ay - by2) < near) { const ra = find(a), rb = find(b); if (ra !== rb) root[ra] = rb; }
      }
    }
    // a food source is one node: every block with tubes that its nodes or their neighbours
    // lie in merges into one. Inside a large food source the tubes stay weak, and veins that
    // end at different points of its edge still meet there
    const NBR = [0, 1, -1, GW, -GW, GW + 1, GW - 1, -GW + 1, -GW - 1];
    for (const g of tb.terminals) {
      let first = -1;
      for (const j of g) for (const o of NBR) {
        const n = j + o;
        if (n < O || n >= O + tb.G) continue;
        const b = block(n);
        if (!sn[b]) continue;
        if (first < 0) first = find(b); else { const r = find(b); if (r !== find(first)) root[r] = find(first); }
      }
    }
    const gx = new Float64Array(nb), gy = new Float64Array(nb), gn = new Float64Array(nb);
    for (let b = 0; b < nb; b++) if (sn[b]) { const r = find(b); gx[r] += sx[b]; gy[r] += sy[b]; gn[r] += sn[b]; }
    const group = (j) => find(block(j));
    const bx = (b) => gx[b] / gn[b] * mm, by = (b) => gy[b] / gn[b] * mm;

    // strong tubes → graph of merged blocks (parallel lattice edges between two blocks merge)
    const adj = Array.from({ length: nb }, () => []), keys = new Map(), elen = [];
    for (const d of DIRS) {
      const D = tb.D[d], open = tb.open[d], off = tb.off[d];
      for (let j = O; j < O + tb.G; j++) {
        if (!strong(D, open, j)) continue;
        const a = group(j), b = group(j + off);
        if (a === b) continue;
        const key = a < b ? a * nb + b : b * nb + a;
        if (keys.has(key)) continue;
        const id = elen.length, len = Math.hypot(bx(a) - bx(b), by(a) - by(b));
        keys.set(key, id); elen.push(len);
        adj[a].push([b, len, id]); adj[b].push([a, len, id]);
      }
    }
    let length = 0;
    for (const l of elen) length += l;
    out.length = length;   // all strong tubes, parallel strands counted once (mm)

    // food sources: the block they were merged into, and their centres
    const N = nb;
    const terms = tb.terminals.map((g) => {
      const bs = [...new Set(g.map(group))].filter((b) => adj[b].length);
      let x = 0, y = 0;
      for (const j of g) { x += tb.cx[j]; y += tb.cy[j]; }
      return { blocks: bs, x: x / g.length * mm, y: y / g.length * mm };
    });
    out.sources = terms.length;
    const reached = terms.filter((t) => t.blocks.length);
    out.reached = reached.length;
    if (reached.length < 2) return out;

    // the piece of the network that links the most sources
    const comp = new Int32Array(N).fill(-1);
    let nc = 0;
    for (let b = 0; b < N; b++) {
      if (comp[b] >= 0 || !adj[b].length) continue;
      const st = [b]; comp[b] = nc;
      while (st.length) { const u = st.pop(); for (const [w] of adj[u]) if (comp[w] < 0) { comp[w] = nc; st.push(w); } }
      nc++;
    }
    const count = new Int32Array(nc);
    for (const t of reached) for (const c of new Set(t.blocks.map((b) => comp[b]))) count[c]++;
    let main = 0;
    for (let c = 1; c < nc; c++) if (count[c] > count[main]) main = c;
    const linked = reached.filter((t) => t.blocks.some((b) => comp[b] === main));
    out.connected = linked.length;
    if (linked.length < 2) return out;

    // length of that piece, measured on the block graph (parallel strands count once)
    let mainLen = 0;
    for (let b = 0; b < N; b++) if (comp[b] === main) for (const [w, len] of adj[b]) if (b < w) mainLen += len;

    // minimum spanning tree of the linked sources (Prim) and path lengths along it
    const T = linked.length, dE = (a, b) => Math.hypot(linked[a].x - linked[b].x, linked[a].y - linked[b].y);
    const inTree = new Uint8Array(T), best = new Float64Array(T).fill(Infinity), parent = new Int32Array(T).fill(-1);
    const tree = Array.from({ length: T }, () => []);
    let mst = 0;
    best[0] = 0;
    for (let it = 0; it < T; it++) {
      let u = -1;
      for (let i = 0; i < T; i++) if (!inTree[i] && (u < 0 || best[i] < best[u])) u = i;
      inTree[u] = 1; mst += best[u];
      if (parent[u] >= 0) { tree[u].push([parent[u], best[u]]); tree[parent[u]].push([u, best[u]]); }
      for (let i = 0; i < T; i++) if (!inTree[i] && dE(u, i) < best[i]) { best[i] = dE(u, i); parent[i] = u; }
    }
    let net = 0, viaTree = 0, pairs = 0;
    for (let a = 0; a < T; a++) {
      const dn = dijkstra(adj, N, linked[a].blocks);
      const dt = dijkstra(tree, T, [a]);
      for (let b = a + 1; b < T; b++) {
        let m = Infinity;
        for (const blk of linked[b].blocks) if (dn[blk] < m) m = dn[blk];
        net += m; viaTree += dt[b]; pairs++;
      }
    }
    out.cost = mst > 0 ? mainLen / mst : NaN;
    out.detour = viaTree > 0 ? net / viaTree : NaN;

    // tolerance: tube length (in the block graph) of the main piece not lying on a bridge
    const isB = bridges(adj, N, elen.length);
    let all = 0, safe = 0;
    for (let b = 0; b < N; b++) {
      if (comp[b] !== main) continue;
      for (const [w, len, id] of adj[b]) if (b < w) { all += len; if (!isB[id]) safe += len; }
    }
    out.tolerance = all > 0 ? safe / all : NaN;
    return out;
  }

  // ---- everything at once ----------------------------------------------------
  function measure(sim) {
    const mm = sim.mmPerCell, bio = sim.model === 'plasmodium';
    let explored = 0;
    if (bio) { const mu = sim.mucus; for (let i = 0; i < mu.length; i++) if (mu[i] > 0.05) explored++; }
    return {
      seconds: sim.seconds, t: sim.t,
      body: sim.n,
      area: sim.n * mm * mm,                       // mm² covered by the body now
      explored: explored * mm * mm,                // mm² ever covered (slime trail)
      biomass: sim.n + (bio ? Math.max(0, sim.reserve) : 0),   // cells, with the mass reserve
      ...network(sim),
    };
  }

  // front speed from the growth of the explored area: the radius of a disc of the same
  // area, differentiated over a window of simulated time (mm/h)
  function tracker(windowSec = 1200) {
    let hist = [];
    return {
      reset() { hist = []; },
      update(sim) {
        const m = measure(sim);
        hist.push([m.seconds, Math.sqrt(m.explored / Math.PI)]);
        while (hist.length > 2 && hist[1][0] <= m.seconds - windowSec) hist.shift();
        const [t0, r0] = hist[0];
        m.speed = m.seconds - t0 > 60 ? (Math.sqrt(m.explored / Math.PI) - r0) / ((m.seconds - t0) / 3600) : NaN;
        return m;
      },
    };
  }

  const api = { measure, network, tracker, STRONG };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.PhysarumMetrics = api;
})(typeof window !== 'undefined' ? window : globalThis);
