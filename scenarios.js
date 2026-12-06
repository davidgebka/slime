// Scenarios: reproducible starting setups after classic Physarum experiments.
// Each build(sim, rng) paints the map and seeds slime; rng is a seeded random.
(function (global) {
  'use strict';
  const P = typeof module !== 'undefined' && module.exports ? require('./sim.js') : global.Physarum;
  const { T_EMPTY, T_WALL, T_FOOD, T_REPEL, mulberry32 } = P;

  // ---- helpers ------------------------------------------------------------
  // direct map edits, committed once (much faster than thousands of paint calls)
  function commit(sim) {
    sim.sourcesDirty = true; sim.mapVersion++; sim.wallVersion++; sim.version++;
  }

  function line(sim, x0, y0, x1, y1, r, t) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      sim.forDisc(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, r, (x, y, ci) => sim.setCell(ci, t));
    }
  }

  function disc(sim, x, y, r, t) { sim.forDisc(x, y, r, (cx, cy, ci) => sim.setCell(ci, t)); }

  function polygon(sim, pts, t) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(sim.H - 1, Math.ceil(y1)); y++)
      for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(sim.W - 1, Math.ceil(x1)); x++) {
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j];
          if ((yi > y + 0.5) !== (yj > y + 0.5) && x + 0.5 < (xj - xi) * (y + 0.5 - yi) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) sim.setCell(y * sim.W + x, t);
      }
  }

  // a barrier (acetate strip on the agar): the slime cannot cross it, but chemicals
  // diffuse underneath through the agar
  function barrier(sim, x0, y0, x1, y1, r) {
    line(sim, x0, y0, x1, y1, r, T_WALL);
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      sim.forDisc(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, r, (x, y, ci) => { sim.chemOpen[ci] = 1; });
    }
  }

  // scatter agents over all free cells up to the given fraction of the agent budget
  function fillAgents(sim, rng, share) {
    const free = [];
    for (let i = 0; i < sim.W * sim.H; i++) if (sim.type[i] !== T_WALL && sim.type[i] !== T_REPEL) free.push(i);
    const want = Math.min(free.length, Math.floor(sim.p.maxAgents * share));
    for (let k = 0; k < want; k++) {
      const j = k + Math.floor(rng() * (free.length - k));
      const c = free[j]; free[j] = free[k]; free[k] = c;
      sim.addAgent(c % sim.W + rng(), Math.floor(c / sim.W) + rng(), rng() * Math.PI * 2);
    }
  }

  // ---- maze (Nakagaki, Yamada & Tóth 2000) ---------------------------------
  function buildMaze(sim, rng) {
    const W = sim.W, H = sim.H;
    const k = sim.tubes ? sim.tubes.k : 5;
    // about 430 maze cells whatever the aspect ratio (portrait phones too);
    // corridors ≥ 4 lattice nodes wide: one tube, no parallel lanes
    const cell = Math.max(4 * k, Math.floor(Math.sqrt(W * H / 432)));
    const cols = Math.floor((W - 4) / cell), rows = Math.floor((H - 4) / cell);
    const ox = Math.floor((W - cols * cell) / 2), oy = Math.floor((H - rows * cell) / 2);
    const wr = Math.max(2, cell * 0.08);   // wall half-thickness: ≥ 5 cells wide, still solid after blurring

    // walls[0][y][x]: wall right of (x,y); walls[1][y][x]: wall below (x,y)
    const right = [], down = [];
    for (let y = 0; y < rows; y++) { right.push(new Array(cols).fill(true)); down.push(new Array(cols).fill(true)); }
    // depth-first carving gives a perfect maze (exactly one route)
    const seen = rows && cols ? new Uint8Array(rows * cols) : null;
    const stack = [[0, 0]]; seen[0] = 1;
    while (stack.length) {
      const [x, y] = stack[stack.length - 1];
      const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([dx, dy]) => [x + dx, y + dy, dx, dy])
        .filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[ny * cols + nx]);
      if (!nb.length) { stack.pop(); continue; }
      const [nx, ny, dx, dy] = nb[Math.floor(rng() * nb.length)];
      if (dx === 1) right[y][x] = false; else if (dx === -1) right[y][nx] = false;
      else if (dy === 1) down[y][x] = false; else down[ny][x] = false;
      seen[ny * cols + nx] = 1;
      stack.push([nx, ny]);
    }
    // open a few extra walls: alternative routes of different length, as in the
    // original experiment (the slime has to pick the shortest one)
    const extra = Math.round(cols * rows * 0.06);
    for (let n = 0; n < extra; n++) {
      const x = Math.floor(rng() * (cols - 1)), y = Math.floor(rng() * (rows - 1));
      if (rng() < 0.5) right[y][x] = false; else down[y][x] = false;
    }

    // outer frame, then inner walls
    const X = (gx) => ox + gx * cell, Y = (gy) => oy + gy * cell;
    line(sim, X(0), Y(0), X(cols), Y(0), wr, T_WALL);
    line(sim, X(0), Y(rows), X(cols), Y(rows), wr, T_WALL);
    line(sim, X(0), Y(0), X(0), Y(rows), wr, T_WALL);
    line(sim, X(cols), Y(0), X(cols), Y(rows), wr, T_WALL);
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        if (right[y][x] && x < cols - 1) line(sim, X(x + 1), Y(y), X(x + 1), Y(y + 1), wr, T_WALL);
        if (down[y][x] && y < rows - 1) line(sim, X(x), Y(y + 1), X(x + 1), Y(y + 1), wr, T_WALL);
      }
    // the area outside the frame is closed off as well
    for (let i = 0; i < W * H; i++) {
      const x = i % W, y = (i / W) | 0;
      if (x < X(0) || x > X(cols) || y < Y(0) || y > Y(rows)) sim.setCell(i, T_WALL);
    }
    // food at entrance and exit (opposite corners)
    const fr = Math.max(3, cell * 0.22);
    disc(sim, X(0) + cell / 2, Y(0) + cell / 2, fr, T_FOOD);
    disc(sim, X(cols - 1) + cell / 2, Y(rows - 1) + cell / 2, fr, T_FOOD);
    commit(sim);
    fillAgents(sim, rng, 0.9);   // the maze starts filled with plasmodium
  }

  // ---- Tokyo (Tero et al. 2010) ---------------------------------------------
  // approximate positions (lat, lon) of cities around Tokyo
  const CITIES = [
    ['Tokio', 35.68, 139.77, 1.6], ['Yokohama', 35.45, 139.62], ['Kawasaki', 35.53, 139.70],
    ['Chiba', 35.61, 140.12], ['Saitama', 35.86, 139.65], ['Hachiōji', 35.66, 139.32],
    ['Tachikawa', 35.70, 139.41], ['Machida', 35.55, 139.45], ['Atsugi', 35.44, 139.36],
    ['Fujisawa', 35.34, 139.49], ['Yokosuka', 35.28, 139.67], ['Narita', 35.78, 140.32],
    ['Kashiwa', 35.87, 139.98], ['Funabashi', 35.70, 139.98], ['Kawagoe', 35.93, 139.49],
    ['Tokorozawa', 35.80, 139.47], ['Ōme', 35.79, 139.26], ['Hiratsuka', 35.33, 139.35],
    ['Kisarazu', 35.38, 139.93], ['Ichihara', 35.50, 140.11], ['Sakura', 35.72, 140.22],
    ['Odawara', 35.26, 139.16], ['Kumagaya', 36.15, 139.39], ['Koshigaya', 35.89, 139.79],
    ['Tsukuba', 36.08, 140.11], ['Kasukabe', 35.98, 139.75], ['Toride', 35.91, 140.05],
  ];
  // Tokyo Bay and Sagami Bay coastlines (lat, lon), mountains in the west
  const TOKYO_BAY = [
    [35.66, 139.78], [35.63, 139.88], [35.68, 139.98], [35.62, 140.06], [35.57, 140.08],
    [35.50, 140.04], [35.42, 139.95], [35.36, 139.88], [35.29, 139.81], [35.24, 139.74],
    [35.28, 139.69], [35.33, 139.66], [35.40, 139.66], [35.46, 139.65], [35.52, 139.73], [35.58, 139.76],
  ];
  const SAGAMI_BAY = [
    [35.30, 139.55], [35.32, 139.40], [35.29, 139.25], [35.24, 139.15], [35.10, 139.10],
    [35.10, 139.75], [35.20, 139.70], [35.26, 139.62],
  ];
  const BOUNDS = { lat0: 35.12, lat1: 36.22, lon0: 139.05, lon1: 140.42 };

  function buildTokyo(sim, rng) {
    const W = sim.W, H = sim.H, B = BOUNDS;
    // keep the map's aspect ratio: 1° longitude ≈ cos(35.7°) ≈ 0.81 × 1° latitude
    const mw = (B.lon1 - B.lon0) * 0.812, mh = B.lat1 - B.lat0;
    const sc = Math.min((W * 0.94) / mw, (H * 0.94) / mh);
    const ox = (W - mw * sc) / 2, oy = (H - mh * sc) / 2;
    const map = (lat, lon) => [ox + (lon - B.lon0) * 0.812 * sc, oy + (B.lat1 - lat) * sc];

    // the sea is impassable; Tero used light for it, but light from a whole bay
    // would also reach the coastal cities
    polygon(sim, TOKYO_BAY.map(([la, lo]) => map(la, lo)), T_WALL);
    polygon(sim, SAGAMI_BAY.map(([la, lo]) => map(la, lo)), T_WALL);
    // mountains in the west as light (Tero imposed terrain constraints with light)
    polygon(sim, [map(36.22, 139.05), map(36.22, 139.13), map(35.95, 139.15), map(35.72, 139.12),
      map(35.50, 139.08), map(35.40, 139.05)], T_REPEL);

    const fr = Math.max(2, Math.min(W, H) * 0.009);
    let tokyo = null;
    for (const [name, la, lo, big] of CITIES) {
      const [x, y] = map(la, lo);
      disc(sim, x, y, fr * (big || 1), T_FOOD);
      if (name === 'Tokio') tokyo = [x, y];
    }
    commit(sim);
    // the plasmodium was placed at Tokyo
    sim.forDisc(tokyo[0], tokyo[1], fr * 4, (x, y) => { if (rng() < 0.6) sim.addAgent(x + rng(), y + rng(), rng() * Math.PI * 2); });
  }

  // ---- Voronoi (Jones & Adamatzky: repellent stimuli) --------------------------
  function buildVoronoi(sim, rng) {
    const W = sim.W, H = sim.H, n = 14, minD = Math.min(W, H) * 0.17, pts = [];
    for (let tries = 0; pts.length < n && tries < 5000; tries++) {
      const x = W * (0.07 + 0.86 * rng()), y = H * (0.07 + 0.86 * rng());
      if (pts.every(([px, py]) => Math.hypot(px - x, py - y) > minD)) pts.push([x, y]);
    }
    const r = Math.max(2, Math.min(W, H) * 0.012);
    for (const [x, y] of pts) disc(sim, x, y, r, T_REPEL);
    commit(sim);
    fillAgents(sim, rng, 0.9);
  }

  // ---- petri dish: inoculation in the middle, food around ----------------------
  function buildDish(sim, rng) {
    const W = sim.W, H = sim.H, cx = W / 2, cy = H / 2;
    const R = Math.min(W, H) * 0.36, fr = Math.max(2, Math.round(Math.min(W, H) * 0.012));
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * Math.PI * 2 + 0.3 + (rng() - 0.5) * 0.4;
      const rr = R * (0.6 + 0.4 * rng());
      disc(sim, cx + Math.cos(a) * rr * (W / H > 1.3 ? 1.5 : 1), cy + Math.sin(a) * rr * (H / W > 1.3 ? 1.5 : 1), fr, T_FOOD);
    }
    commit(sim);
    // a plasmodium needs a real inoculum (a few mm across) to get going; the agent models
    // start from a small spot as before
    const r0 = sim.model === 'plasmodium' ? Math.max(fr * 2, Math.min(W, H) * 0.07) : fr * 2;
    sim.forDisc(cx, cy, r0, (x, y) => { if (rng() < (sim.model === 'plasmodium' ? 0.6 : 0.5)) sim.addAgent(x + rng(), y + rng(), rng() * Math.PI * 2); });
  }

  // ---- U-shaped trap (Reid et al. 2012) ------------------------------------
  // The plasmodium starts inside a U-shaped barrier; 2 % glucose lies behind its base.
  // The glucose diffuses under the barrier and pulls the slime against the base; to reach
  // it, the slime has to turn away and leave the trap through the opening. Its own slime
  // trail tells it where it has already searched. On a dish pre-coated with slime that
  // memory is masked (Reid: 23 of 24 escaped on clean agar, 8 of 24 on coated agar).
  function buildTrap(coated) {
    return function (sim, rng) {
      const W = sim.W, H = sim.H;
      // landscape: the trap and the food side by side; portrait screens get the full width
      const s = Math.max(Math.min(W / 1.6, H), Math.min(W / 1.05, H / 1.6));
      const cx = W * 0.5, cy = H * 0.5, r = Math.max(1.5, s * 0.008);
      const bx = cx + s * 0.16, ax = cx - s * 0.2, top = cy - s * 0.22, bot = cy + s * 0.22;
      barrier(sim, bx, top, bx, bot, r);           // base
      barrier(sim, ax, top, bx, top, r);           // arms, opening towards the left
      barrier(sim, ax, bot, bx, bot, r);
      disc(sim, cx + s * 0.42, cy, Math.max(3, s * 0.035), T_FOOD);
      commit(sim);
      if (coated) { sim.mucus.fill(1); sim.mucusVersion++; }
      sim.forDisc(bx - s * 0.1, cy, s * 0.085, (x, y) => { if (rng() < 0.6) sim.addAgent(x + rng(), y + rng(), rng() * Math.PI * 2); });
    };
  }

  // ---- diet choice (Dussutour et al. 2010) ---------------------------------
  // Foods with different protein shares around the inoculum. Offered complementary foods,
  // a plasmodium spreads over them so that its diet comes out near P:C 2:1. The control
  // dish holds only carbohydrate-rich food.
  function buildDiet(shares) {
    return function (sim, rng) {
      const W = sim.W, H = sim.H, cx = W / 2, cy = H / 2;
      const R = Math.min(W, H) * 0.32, fr = Math.max(3, Math.round(Math.min(W, H) * 0.03));
      const n = shares.length;
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2 + (rng() - 0.5) * 0.3;
        sim.foodProtein = shares[k];
        disc(sim, cx + Math.cos(a) * R * (W / H > 1.3 ? 1.4 : 1), cy + Math.sin(a) * R * (H / W > 1.3 ? 1.4 : 1), fr, T_FOOD);
      }
      sim.foodProtein = 0.67;
      commit(sim);
      sim.forDisc(cx, cy, Math.min(W, H) * 0.07, (x, y) => { if (rng() < 0.6) sim.addAgent(x + rng(), y + rng(), rng() * Math.PI * 2); });
    };
  }

  // Boisseau et al. 2016: two agar patches joined by a narrow bridge that holds a bitter
  // substance (k = 0 quinine, 1 caffeine, -1 plain agar). The plasmodium has to cross it to
  // reach the food; a trained one holds quinine already and crosses sooner.
  function buildBridge(k, trained) {
    return function (sim, rng) {
      const W = sim.W, H = sim.H, cx = W / 2, cy = H / 2;
      const mm = 1 / sim.mmPerCell;
      const half = Math.min(W * 0.08, 6 * mm), w = Math.max(5, 1.6 * mm);   // bridge 12 mm long, ~3 mm wide
      // the start patch: a box whose only exit is the bridge
      const bh = Math.min(H * 0.3, 12 * mm), bx0 = cx - half - 2 * bh, r = Math.max(1.5, 0.4 * mm);
      for (const [y0, y1] of [[cy - bh - r, cy - w], [cy + w, cy + bh + r]])
        polygon(sim, [[cx - half, y0], [cx + half, y0], [cx + half, y1], [cx - half, y1]], T_WALL);
      barrier(sim, bx0, cy - bh, cx - half, cy - bh, r);
      barrier(sim, bx0, cy + bh, cx - half, cy + bh, r);
      barrier(sim, bx0, cy - bh, bx0, cy + bh, r);
      // the walls are strips on the agar: the scent of the food diffuses underneath
      for (let y = 0; y < H; y++) for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) if (x >= 0 && x < W) sim.chemOpen[y * W + x] = 1;
      if (k >= 0) {
        for (let y = Math.floor(cy - w); y <= Math.ceil(cy + w); y++)
          for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) {
            const ci = y * W + x;
            if (x >= 0 && y >= 0 && x < W && y < H && sim.type[ci] !== T_WALL) sim.bitter[k][ci] = 1;
          }
        sim.bitterAny = true; sim.bitterVersion++;
      }
      disc(sim, cx + half + 8 * mm, cy, Math.max(3, 2.5 * mm), T_FOOD);
      commit(sim);
      sim.forDisc(cx - half - bh, cy, Math.max(8, bh * 0.6), (x, y) => { if (rng() < 0.6) sim.addAgent(x + rng(), y + rng(), rng() * Math.PI * 2); });
      if (trained) sim.habituate(0, 0.5);
    };
  }

  // Saigusa et al. 2008: the plasmodium migrates along a narrow agar lane; three cold, dry
  // spells at 60 min intervals slow it down, and later it slows down by itself when the next
  // spell would have come
  function buildLane(sim, rng) {
    const W = sim.W, H = sim.H, cy = H / 2, mm = 1 / sim.mmPerCell;
    const w = Math.max(6, 4 * mm), r = Math.max(1.5, 0.4 * mm);   // lane 8 mm wide
    polygon(sim, [[0, 0], [W, 0], [W, cy - w], [0, cy - w]], T_WALL);
    polygon(sim, [[0, cy + w], [W, cy + w], [W, H], [0, H]], T_WALL);
    disc(sim, W - 6 * mm, cy, Math.max(3, 2.5 * mm), T_FOOD);   // far ahead: keeps the direction
    commit(sim);
    for (let y = Math.ceil(cy - w + 1); y < cy + w - 1; y++)
      for (let x = Math.round(3 * mm); x < 15 * mm; x++) if (rng() < 0.6) sim.addAgent(x + rng(), y + rng(), rng() * Math.PI * 2);
  }

  // Nakagaki et al. 2007: a plasmodium spread over a whole agar sheet links two food sources.
  // Light over part of the sheet weakens the tubes there; the network settles on a path that
  // avoids the light at the price of a longer route (minimum-risk path). The light is a
  // disc on the straight line between the foods, a little off centre so one detour is shorter
  function buildRisk(lit) {
    return function (sim, rng) {
      const W = sim.W, H = sim.H, cx = W / 2, cy = H / 2, m = Math.min(W, H);
      const fr = Math.max(3, m * 0.03), dx = Math.min(W * 0.32, m * 0.62);
      disc(sim, cx - dx, cy, fr, T_FOOD);
      disc(sim, cx + dx, cy, fr, T_FOOD);
      if (lit) disc(sim, cx, cy + m * RISK_SHIFT, m * RISK_R, T_REPEL);
      commit(sim);
    };
  }
  const RISK_R = 0.2, RISK_SHIFT = 0.12;

  // Nakagaki et al. 2007, the original setup: the lower half of the field is lit, one food
  // source lies in the dark, the other in the light. The tube crosses the boundary further
  // towards the lit source than the straight line does, so less of it lies in the light:
  // the brighter, the more so (like a ray of light refracted at the boundary)
  function buildRefraction(sim, rng) {
    const W = sim.W, H = sim.H, m = Math.min(W, H), fr = Math.max(3, m * 0.03);
    const dx = Math.min(W * 0.3, m * 0.55), dy = H * 0.28;
    disc(sim, W / 2 - dx, H / 2 - dy, fr, T_FOOD);
    disc(sim, W / 2 + dx, H / 2 + dy, fr, T_FOOD);
    polygon(sim, [[0, H / 2], [W, H / 2], [W, H], [0, H]], T_REPEL);
    disc(sim, W / 2 + dx, H / 2 + dy, fr, T_FOOD);   // the food stays food inside the light
    commit(sim);
  }

  // Kramar & Alim 2021: memory in the tube diameters. The scenario starts with a grown
  // network: food on a ring and in the centre, linked by veins along the ring and three
  // spokes. After 1 h a food stimulus lands on one ring vein; after 2 h it is taken away.
  // Does the network keep a trace of where the stimulus was? The control gets none.
  const MEM_STIM_ON = 3600, MEM_STIM_OFF = 7200;
  function memoryLayout(sim) {
    const W = sim.W, H = sim.H, cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.34;
    const pts = [[cx, cy]];
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 - Math.PI / 2; pts.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]); }
    const links = [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 1], [0, 1], [0, 3], [0, 5]];
    // the stimulus: the middle of the ring vein between food 1 and 2
    const stim = [(pts[1][0] + pts[2][0]) / 2, (pts[1][1] + pts[2][1]) / 2];
    return { pts, links, stim };
  }
  function buildMemory(withStimulus) {
    return function (sim, rng) {
      const { pts, links, stim } = memoryLayout(sim), m = Math.min(sim.W, sim.H);
      const fr = Math.max(3, m * 0.022), w = Math.max(2, 0.7 / sim.mmPerCell);   // veins ~1.4 mm wide
      for (const [x, y] of pts) disc(sim, x, y, fr, T_FOOD);
      commit(sim);
      // the body: the veins and a cover over each food source
      const put = (x, y) => { const ci = (y | 0) * sim.W + (x | 0); if (!sim.occ[ci] && sim.type[ci] !== T_WALL) sim.addAgent(x + rng() * 0.5, y + rng() * 0.5, rng() * Math.PI * 2); };
      for (const [x, y] of pts) sim.forDisc(x, y, fr * 1.6, (a, b) => put(a, b));
      for (const [a, b] of links) {
        const [x0, y0] = pts[a], [x1, y1] = pts[b], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
        for (let i = 0; i <= n; i++) sim.forDisc(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, w, (x, y) => put(x, y));
      }
      // the veins carry grown tubes, and the body has left slime where it lies
      const tb = sim.tubes;
      tb.sync();
      const v = 1 / sim.p.gamma;
      for (const d of ['E', 'S', 'SE', 'SW']) {
        const D = tb.D[d], open = tb.open[d], off = tb.off[d];
        for (let j = tb.O; j < tb.O + tb.G; j++) {
          if (!open[j]) continue;
          const c0 = (tb.cy[j] | 0) * sim.W + (tb.cx[j] | 0), c1 = (tb.cy[j + off] | 0) * sim.W + (tb.cx[j + off] | 0);
          if (sim.occ[c0] && sim.occ[c1]) D[j] = v;
        }
      }
      tb.splat();
      for (let i = 0; i < sim.n; i++) sim.mucus[(sim.ay[i] | 0) * sim.W + (sim.ax[i] | 0)] = 1;
      sim.mucusVersion++;
      // the network has moved a little by then: the stimulus goes onto the strongest vein near
      // the planned spot (the control picks the same spot and puts nothing down)
      sim.memoryStim = stim.slice();
      const r = Math.max(3, 0.8 / sim.mmPerCell);
      const paint = (t) => { sim.forDisc(sim.memoryStim[0], sim.memoryStim[1], r, (x, y, ci) => sim.setCell(ci, t)); sim.sourcesDirty = true; sim.mapVersion++; sim.version++; };
      sim.schedule(MEM_STIM_ON, () => {
        let best = -1, bv = 0;
        sim.forDisc(stim[0], stim[1], m * 0.1, (x, y, ci) => { if (sim.occ[ci] && sim.tube[ci] > bv && sim.type[ci] !== T_FOOD) { bv = sim.tube[ci]; best = ci; } });
        if (best >= 0) sim.memoryStim = [best % sim.W + 0.5, ((best / sim.W) | 0) + 0.5];
        if (withStimulus) paint(T_FOOD);
      });
      if (withStimulus) sim.schedule(MEM_STIM_OFF, () => paint(T_EMPTY));
    };
  }

  const SCENARIOS = [
    { id: 'dish', name: 'Petrischale', model: 'plasmodium', build: buildDish,
      text: 'pilz in der mitte, futter ringsum · beobachte, wie er das futter findet und vernetzt' },
    { id: 'maze', name: 'Labyrinth', model: 'tubes', build: buildMaze, params: { tdt: 0.15 },
      text: 'nakagaki 2000 · der pilz füllt das labyrinth und zieht sich auf den kürzesten weg zwischen den futterquellen zurück' },
    { id: 'tokyo', name: 'Tokio', model: 'tubes', build: buildTokyo, params: { mu: 2, flow: 3 },
      text: 'tero 2010 · städte als futter, meer als wand, berge als licht · vergleiche das netz mit dem bahnnetz' },
    { id: 'voronoi', name: 'Voronoi', model: 'agents', build: buildVoronoi, params: { hunger: 0, growth: 0.08, repelEmit: 45 },
      text: 'jones & adamatzky · abstoßer teilen die fläche · der pilz bleibt auf den mittellinien' },
    { id: 'trap', name: 'U-Falle', model: 'plasmodium', build: buildTrap(false),
      text: 'reid 2012 · glucose hinter der falle zieht den pilz gegen die wand · seine schleimspur zeigt ihm, wo er schon gesucht hat' },
    { id: 'trap-coated', name: 'U-Falle +', model: 'plasmodium', build: buildTrap(true),
      text: 'reid 2012 · dieselbe falle auf schleim-beschichtetem agar: das gedächtnis ist überdeckt, der pilz irrt länger umher' },
    { id: 'diet', name: 'Diät', model: 'plasmodium', build: buildDiet([0.9, 0.2, 0.9, 0.2, 0.9, 0.2]),
      text: 'dussutour 2010 · eiweiß- und zuckerreiches futter abwechselnd · der pilz mischt sich seine kost' },
    { id: 'diet-carb', name: 'Diät −', model: 'plasmodium', build: buildDiet([0.2, 0.2, 0.2, 0.2, 0.2, 0.2]),
      text: 'kontrolle · nur zuckerreiches futter · die kost bleibt einseitig, der pilz wächst schlechter' },
    { id: 'bridge', name: 'Brücke', model: 'plasmodium', build: buildBridge(0, false),
      text: 'boisseau 2016 · der weg zum futter führt über eine brücke mit chinin · der pilz zögert lange' },
    { id: 'bridge-trained', name: 'Brücke +', model: 'plasmodium', build: buildBridge(0, true),
      text: 'boisseau 2016 · derselbe aufbau, aber der pilz ist an chinin gewöhnt · er überquert die brücke früher' },
    { id: 'rhythm', name: 'Kälterhythmus', model: 'plasmodium', build: buildLane, params: { coldEvery: 60, coldCount: 3, coldDelay: 1 },
      text: 'saigusa 2008 · drei kalte, trockene phasen im abstand von 60 min bremsen den pilz · danach bremst er von selbst, wenn die nächste fällig wäre' },
    { id: 'risk', name: 'Licht', model: 'tubes', build: buildRisk(true), params: { tdt: 0.15, lightDecay: 1 },
      text: 'nakagaki 2007 · licht über dem direkten weg · das netz weicht auf einen längeren, dunklen weg aus' },
    { id: 'risk-dark', name: 'Licht −', model: 'tubes', build: buildRisk(false), params: { tdt: 0.15, lightDecay: 1 },
      text: 'kontrolle ohne licht · das netz zieht sich auf die gerade verbindung zurück' },
    { id: 'refraction', name: 'Lichtgrenze', model: 'tubes', build: buildRefraction, params: { tdt: 0.15, lightDecay: 1 },
      text: 'nakagaki 2007 · die untere hälfte ist beleuchtet · die röhre knickt an der grenze und läuft im licht kürzer' },
    // a resting network: no resorption at the rear, so the body does not migrate away from it
    { id: 'memory', name: 'Gedächtnis', model: 'plasmodium', build: buildMemory(true), params: { turnover: 0 },
      text: 'kramar & alim 2021 · fertiges adernetz · nach 1 h kommt ein futterreiz auf eine ader, nach 2 h wird er entfernt · bleibt eine spur?' },
    { id: 'memory-control', name: 'Gedächtnis −', model: 'plasmodium', build: buildMemory(false), params: { turnover: 0 },
      text: 'kontrolle · dasselbe netz ohne reiz' },
    { id: 'empty', name: 'Leer', model: null, build: () => {}, text: 'leere schale · baue selbst' },
  ];

  // reset to defaults, apply scenario params, build with a seeded random
  function applyScenario(sim, sc, seed) {
    const keepMax = sim.p.maxAgents;
    sim.clearAll();
    Object.assign(sim.p, P.DEFAULTS, { maxAgents: keepMax }, sc.params || {});
    if (sc.model) sim.setModel(sc.model);
    P.setSeed(seed);                    // the simulation run is reproducible too
    sc.build(sim, mulberry32(seed ^ 0x9e3779b9));
    if (sim.model === 'tubes' && sim.tubes) sim.tubes.resetLattice();
    sim.t = 0;
    sim.version++;
  }

  const api = { SCENARIOS, applyScenario };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.PhysarumScenarios = api;
})(typeof window !== 'undefined' ? window : globalThis);
