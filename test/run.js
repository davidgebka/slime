// Behavioural tests for the simulation core. No dependencies: `node test/run.js`
'use strict';
const { Sim, T_WALL, T_FOOD, T_EMPTY } = require('../sim.js');

let failed = 0;
const results = [];
// ONLY=<regex> runs just the tests whose name matches
const only = process.env.ONLY ? new RegExp(process.env.ONLY, 'i') : null;
function test(name, fn) {
  if (only && !only.test(name)) return;
  const t0 = Date.now();
  try { const info = fn(); results.push(`  ok    ${name}${info ? ' – ' + info : ''} (${Date.now() - t0} ms)`); }
  catch (e) { failed++; results.push(`  FAIL  ${name}: ${e.message}`); }
  console.log(results[results.length - 1]);
}
const assert = (c, msg) => { if (!c) throw new Error(msg); };

// deterministic Math.random so failures are reproducible
let seed = 12345;
Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
// sim.js keeps its own reference to the random source: seed it too (scenarios reseed it)
require('../sim.js').setSeed(12345);

function wallWithGap(s, x, gapY0, gapY1) {
  for (let y = 0; y < s.H; y++) if (y < gapY0 || y > gapY1) s.paint('wall', x, y, 3);
}

// ---------------------------------------------------------------- agents
test('agents never stand on walls and stay inside the grid', () => {
  const s = new Sim(200, 150);
  wallWithGap(s, 100, 60, 90);
  s.paint('seed', 50, 75, 12);
  s.paint('food', 160, 75, 5);
  for (let i = 0; i < 1500; i++) s.step();
  for (let i = 0; i < s.n; i++) {
    const x = s.ax[i], y = s.ay[i];
    assert(x >= 0 && y >= 0 && x < s.W && y < s.H, `agent outside grid at ${x},${y}`);
    assert(s.type[(y | 0) * s.W + (x | 0)] !== T_WALL, `agent on wall at ${x},${y}`);
  }
  return `${s.n} agents`;
});

test('occupancy grid matches agent positions (one agent per cell)', () => {
  const s = new Sim(160, 120);
  s.paint('seed', 80, 60, 15);
  s.paint('food', 20, 20, 4);
  for (let i = 0; i < 800; i++) s.step();
  const seen = new Uint8Array(s.W * s.H);
  for (let i = 0; i < s.n; i++) {
    const c = (s.ay[i] | 0) * s.W + (s.ax[i] | 0);
    assert(!seen[c], 'two agents in one cell');
    seen[c] = 1;
  }
  let occ = 0;
  for (let c = 0; c < s.occ.length; c++) { occ += s.occ[c]; assert(s.occ[c] === seen[c], 'occ out of sync'); }
  return `${occ} cells occupied`;
});

test('trail and scent do not leak through walls', () => {
  const s = new Sim(120, 80);
  for (let y = 0; y < s.H; y++) s.paint('wall', 60, y, 2);
  s.trail.fill(0);
  for (let y = 0; y < s.H; y++) for (let x = 0; x < 50; x++) s.trail[y * s.W + x] = 100;
  for (let i = 0; i < 300; i++) s.diffuse(s.trail, 0.6, 0.999);
  let right = 0;
  for (let y = 0; y < s.H; y++) for (let x = 64; x < s.W; x++) right += s.trail[y * s.W + x];
  assert(right === 0, `trail leaked: ${right}`);
});

test('poison kills agents that walk into it', () => {
  const s = new Sim(100, 100);
  s.paint('poison', 50, 50, 20);
  s.paint('seed', 50, 50, 30);
  s.p.growth = 0; s.p.growthFood = 0;
  const before = s.n;
  for (let i = 0; i < 200; i++) s.step();
  let inside = 0;
  for (let i = 0; i < s.n; i++) if (Math.hypot(s.ax[i] - 50, s.ay[i] - 50) < 18) inside++;
  assert(inside === 0, `${inside} agents survive inside poison`);
  return `${before} → ${s.n} agents`;
});

test('food gets eaten and disappears', () => {
  const s = new Sim(80, 80);
  s.paint('food', 40, 40, 3);
  s.p.eat = 0.05;
  s.paint('seed', 40, 40, 8);
  let food0 = 0; for (let c = 0; c < s.type.length; c++) if (s.type[c] === T_FOOD) food0++;
  for (let i = 0; i < 2000; i++) s.step();
  let food1 = 0; for (let c = 0; c < s.type.length; c++) if (s.type[c] === T_FOOD) food1++;
  assert(food1 < food0, `food not consumed (${food0} → ${food1})`);
  return `${food0} → ${food1} food cells`;
});

test('slime does not crawl along the grid border', () => {
  const W = 300, H = 220, s = new Sim(W, H);
  s.paint('seed', W / 2, H / 2, 8);
  for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283; s.paint('food', W / 2 + Math.cos(a) * 110, H / 2 + Math.sin(a) * 75, 4); }
  for (let i = 0; i < 4000; i++) s.step();
  let edge = 0;
  for (let i = 0; i < s.n; i++) { const x = s.ax[i], y = s.ay[i]; if (x < 4 || y < 4 || x > W - 4 || y > H - 4) edge++; }
  const share = edge / Math.max(1, s.n);
  assert(share < 0.12, `${(share * 100).toFixed(1)}% of agents on the border`);
  return `${(share * 100).toFixed(1)}% on border`;
});

// ---------------------------------------------------------------- tubes
test('PCG solves the Kirchhoff system accurately', () => {
  const s = new Sim(200, 150);
  s.paint('food', 30, 30, 6); s.paint('food', 170, 120, 6); s.paint('food', 170, 30, 6);
  s.setModel('tubes');
  const T = s.tubes;
  // random conductivities
  for (const d of ['E', 'S', 'SE', 'SW']) for (let j = 0; j < T.P; j++) if (T.open[d][j]) T.D[d][j] = 0.05 + Math.random();
  s.p.iters = 2000;
  T.update();                       // assembles C and solves for one inlet
  const inlet = T.lastInlet;
  const p = T.pressure[inlet], Ap = new Float64Array(T.P);
  T.matvec(p, Ap);
  let rr = 0, bb = 0;
  for (let j = T.O; j < T.O + T.G; j++) { rr += (Ap[j] - T.b[j]) ** 2; bb += T.b[j] ** 2; }
  const rel = Math.sqrt(rr / bb);
  assert(rel < 2e-3, `relative residual ${rel}`);
  return `residual ${rel.toExponential(1)}, ${T.iterations} iterations`;
});

test('flow is conserved: inlet current reaches the outlets', () => {
  const s = new Sim(200, 150);
  s.paint('food', 30, 75, 6); s.paint('food', 170, 75, 6);
  s.setModel('tubes');
  const T = s.tubes;
  s.p.iters = 2000;
  T.update();
  const inlet = T.lastInlet, out = 1 - inlet, p = T.pressure[inlet];
  // net current leaving the outlet nodes through tubes
  const outNodes = new Set(T.terminals[out]);
  let q = 0;
  for (const d of ['E', 'S', 'SE', 'SW']) {
    const C = T.C[d], off = T.off[d];
    for (let j = T.O; j < T.O + T.G; j++) {
      const a = outNodes.has(j), b = outNodes.has(j + off);
      if (a === b || !C[j]) continue;
      const flow = C[j] * (p[j] - p[j + off]);   // from j to j+off
      q += a ? -flow : flow;                      // into the outlet group
    }
  }
  assert(Math.abs(q - 1) < 0.01, `outlet receives ${q.toFixed(4)} of 1`);
  return `outlet receives ${q.toFixed(4)}`;
});

test('tube network finds the path through a wall gap', () => {
  const W = 300, H = 220, s = new Sim(W, H);
  wallWithGap(s, 150, 160, 195);
  s.paint('food', 50, 50, 7); s.paint('food', 250, 50, 7);
  s.setModel('tubes');
  for (let i = 0; i < 1000; i++) s.step();
  let gap = 0, onWall = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = s.tube[y * W + x];
    if (v > 0 && s.type[y * W + x] === T_WALL) onWall++;
    if (v > 0.2 && x === 150 && y >= 160 && y <= 195) gap++;
  }
  assert(gap > 0, 'no tube through the gap');
  assert(onWall === 0, `${onWall} tube cells drawn on walls`);
  return `${gap} tube cells in the gap`;
});

test('tube network avoids repellent (light)', () => {
  const W = 300, H = 160, s = new Sim(W, H);
  s.paint('food', 40, 80, 7); s.paint('food', 260, 80, 7);
  s.paint('repel', 150, 80, 10);
  s.setModel('tubes');
  for (let i = 0; i < 1200; i++) s.step();
  let centre = 0, around = 0;
  for (let y = 0; y < H; y++) for (let x = 145; x < 156; x++) {
    if (s.tube[y * W + x] < 0.2) continue;
    if (Math.abs(y - 80) < 8) centre++; else around++;
  }
  assert(centre === 0, `${centre} tube cells straight through the light`);
  assert(around > 0, 'tube network broke instead of going around');
  return `${around} tube cells around the light`;
});

test('poison cuts tubes, even when smaller than a lattice node', () => {
  const W = 300, H = 160, s = new Sim(W, H);
  s.paint('food', 40, 80, 7); s.paint('food', 260, 80, 7);
  s.setModel('tubes');
  for (let i = 0; i < 600; i++) s.step();
  for (let y = 0; y < H; y += 2) s.paint('poison', 150, y, 1);   // thin poison line
  for (let i = 0; i < 50; i++) s.step();
  let crossing = 0;
  for (let y = 0; y < H; y++) if (s.tube[y * W + 150] > 0.05) crossing++;
  assert(crossing === 0, `${crossing} tube cells cross the poison line`);
});

test('adaptation stays stable at extreme settings', () => {
  const s = new Sim(200, 150);
  s.paint('food', 30, 75, 6); s.paint('food', 170, 75, 6); s.paint('repel', 100, 40, 12);
  s.p.tdt = 0.5; s.p.gamma = 3; s.p.flow = 5;
  s.setModel('tubes');
  for (let i = 0; i < 300; i++) s.step();
  for (const d of ['E', 'S', 'SE', 'SW'])
    for (const v of s.tubes.D[d]) assert(Number.isFinite(v) && v >= 0 && v <= 1 / s.p.gamma + 1e-6, `D out of range: ${v}`);
});

test('combined: tubes form between reached food sources and feed the slime', () => {
  const W = 300, H = 220, s = new Sim(W, H);
  s.paint('seed', W / 2, H / 2, 10);
  s.paint('food', 90, 110, 6); s.paint('food', 210, 110, 6);
  s.setModel('combined');
  for (let i = 0; i < 4000; i++) s.step();
  let tubes = 0; for (const v of s.tube) if (v > 0.3) tubes++;
  assert(s.tubes.active >= 2, `only ${s.tubes.active} food sources reached`);
  assert(tubes > 20, `only ${tubes} tube cells`);
  return `${tubes} tube cells, ${s.n} agents`;
});

// ---------------------------------------------------------------- scenarios
const { SCENARIOS, applyScenario } = require('../scenarios.js');
const scenario = (id, seed, W = 584, H = 430) => {
  const s = new Sim(W, H);
  applyScenario(s, SCENARIOS.find((x) => x.id === id), seed);
  return s;
};
// connected components of terminals over tubes with D ≥ thr
function tubeComponents(T, thr) {
  const comp = new Int32Array(T.P).fill(-1);
  let c = 0;
  for (const g of T.terminals) {
    if (g.some((j) => comp[j] >= 0)) continue;           // already reached through any of its nodes
    const q = [...g]; for (const j of g) comp[j] = c;   // a tube may attach to any node of the source
    while (q.length) {
      const j = q.pop();
      for (const d of ['E', 'S', 'SE', 'SW']) {
        const o = T.off[d];
        if (T.open[d][j] && T.D[d][j] >= thr && comp[j + o] < 0) { comp[j + o] = c; q.push(j + o); }
        if (T.open[d][j - o] && T.D[d][j - o] >= thr && comp[j - o] < 0) { comp[j - o] = c; q.push(j - o); }
      }
    }
    c++;
  }
  return c;
}

test('scenarios are reproducible from their seed', () => {
  const a = scenario('maze', 42), b = scenario('maze', 42), c = scenario('maze', 43);
  for (let i = 0; i < 50; i++) { a.step(); b.step(); }
  let same = true, diff = false;
  for (let i = 0; i < a.type.length; i++) { if (a.type[i] !== b.type[i]) same = false; if (a.type[i] !== c.type[i]) diff = true; }
  for (const d of ['E', 'S']) for (let j = 0; j < a.tubes.P; j++) if (a.tubes.D[d][j] !== b.tubes.D[d][j]) same = false;
  assert(same, 'same seed gave a different run');
  assert(diff, 'different seeds gave the same maze');
});

test('maze: one connected tube between the food sources', () => {
  // seed 4 used to break for good: tubes starved early on decayed to exactly 0
  for (const seed of [1, 4]) {
    const s = scenario('maze', seed);
    for (let i = 0; i < 1500; i++) s.step();
    const T = s.tubes;
    assert(T.terminals.length === 2, `seed ${seed}: ${T.terminals.length} food sources`);
    assert(tubeComponents(T, 0.09 / s.p.gamma) === 1, `seed ${seed}: path between the food sources is broken`);
  }
  return 'seeds 1 and 4';
});

test('tokyo: the network connects all cities', () => {
  const s = scenario('tokyo', 1);
  for (let i = 0; i < 4000; i++) s.step();
  const c = tubeComponents(s.tubes, 0.02);
  assert(c === 1, `${c} separate networks`);
  return `${s.tubes.terminals.length} cities`;
});

test('voronoi: slime keeps away from the repellent points', () => {
  const s = scenario('voronoi', 1, 400, 300);
  for (let i = 0; i < 2500; i++) s.step();
  const pts = [];
  for (let c = 0; c < s.type.length; c++) if (s.type[c] === 4) pts.push([c % s.W, (c / s.W) | 0]);
  const R = Math.min(s.W, s.H) * 0.06;
  let near = 0;
  for (let i = 0; i < s.n; i++) if (pts.some(([x, y]) => Math.hypot(s.ax[i] - x, s.ay[i] - y) < R)) near++;
  assert(s.n > 1000, `population died (${s.n})`);
  assert(near / s.n < 0.005, `${near} agents close to repellent points`);
  return `${s.n} agents, ${near} close to a point`;
});

// first step at which a slime cell is close to the food, or -1
function reachFood(s, steps, r) {
  let fx = 0, fy = 0, c = 0;
  for (let i = 0; i < s.type.length; i++) if (s.type[i] === T_FOOD) { fx += i % s.W; fy += (i / s.W) | 0; c++; }
  fx /= c; fy /= c;
  for (let k = 0; k < steps; k++) {
    s.step();
    if (k % 20 === 0) for (let i = 0; i < s.n; i++) if (Math.hypot(s.ax[i] - fx, s.ay[i] - fy) < r) return k;
  }
  return -1;
}

// how many separate pieces the plasmodium body forms (8-connected occupied cells)
function pieces(s) {
  const W = s.W, H = s.H, seen = new Uint8Array(W * H), st = [];
  let c = 0;
  for (let i = 0; i < W * H; i++) {
    if (!s.occ[i] || seen[i]) continue;
    c++; seen[i] = 1; st.push(i);
    while (st.length) {
      const j = st.pop(), x = j % W, y = (j / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy, k = Y * W + X;
        if (X >= 0 && Y >= 0 && X < W && Y < H && s.occ[k] && !seen[k]) { seen[k] = 1; st.push(k); }
      }
    }
  }
  return c;
}

test('plasmodium: one connected vein network between the food sources', () => {
  const s = scenario('dish', 1, 389, 287);
  for (let i = 0; i < 6000; i++) s.step();
  let veins = 0;
  for (let i = 0; i < s.tube.length; i++) if (s.tube[i] > 0.2) veins++;
  const p = pieces(s);
  assert(p === 1, `body fell apart into ${p} pieces`);
  assert(s.tubes.active >= 3, `only ${s.tubes.active} food sources reached`);
  assert(veins > 300, `only ${veins} vein cells`);
  return `${s.tubes.active} sources, ${veins} vein cells, ${s.n} agents`;
});

test('diet: offered complementary foods, the plasmodium mixes its diet towards P:C 2:1 (Dussutour 2010)', () => {
  const mix = scenario('diet', 1, 389, 287), carb = scenario('diet-carb', 1, 389, 287);
  for (let i = 0; i < 6000; i++) { mix.step(); carb.step(); }
  // the foods hold 90 % and 20 % protein: their plain average would be 55 %
  assert(mix.diet > 0.58 && mix.diet < 0.75, `diet ${(mix.diet * 100).toFixed(0)} % protein`);
  assert(mix.n > 2 * carb.n, `mixed diet ${mix.n} vs carbohydrate only ${carb.n}: no growth advantage`);
  return `diet ${(mix.diet * 100).toFixed(0)} % protein, body ${mix.n} vs ${carb.n} on carbohydrate only`;
});

test('barriers stop the plasmodium but let the scent through', () => {
  const s = scenario('trap', 1, 389, 287);
  for (let i = 0; i < 600; i++) s.step();
  let onWall = 0, scentBehind = 0, open = 0;
  for (let i = 0; i < s.n; i++) if (s.type[(s.ay[i] | 0) * s.W + (s.ax[i] | 0)] === T_WALL) onWall++;
  for (let c = 0; c < s.type.length; c++) if (s.type[c] === T_WALL) { open += s.chemOpen[c]; if (s.chem[c] > 0) scentBehind++; }
  assert(onWall === 0, `${onWall} agents on the barrier`);
  assert(scentBehind > 0 && open > 0, 'glucose does not diffuse under the barrier');
  assert(s.n > 200, `plasmodium died (${s.n})`);
  return `${s.n} agents, scent on ${scentBehind} barrier cells`;
});

test('u-trap: own slime trail lets the plasmodium escape, a coated dish does not (Reid 2012)', () => {
  const r = 12 * 389 / 584;
  // the plasmodium stays one piece: it needs about 16–33 h (14 000–29 000 steps) to get out;
  // Reid et al. watched for 120 h
  const clean = reachFood(scenario('trap', 1, 389, 287), 30000, r);
  const sc = scenario('trap-coated', 1, 389, 287), coated = reachFood(sc, 30000, r);
  assert(clean >= 0, 'did not escape from the trap on clean agar');
  assert(coated < 0, `escaped on coated agar after ${coated} steps`);
  // it must still be searching, not have starved: a dead plasmodium never escapes either
  assert(sc.n > 300, `coated: plasmodium wasted away (${sc.n})`);
  return `clean: food after ${clean} steps, coated: not within 30000, ${sc.n} agents alive`;
});

// ---------------------------------------------------------------- environment and life cycle
const slimeCells = (s) => { let n = 0; for (let i = 0; i < s.mucus.length; i++) if (s.mucus[i] > 0.05) n++; return n; };
const starve = (s) => { for (let i = 0; i < s.type.length; i++) if (s.type[i] === T_FOOD) s.setCell(i, T_EMPTY); s.mapVersion++; };

test('environment: cold slows the plasmodium down (Q10)', () => {
  const warm = scenario('dish', 1, 260, 192), cold = scenario('dish', 1, 260, 192);
  cold.p.temp = 12;
  for (let i = 0; i < 2500; i++) { warm.step(); cold.step(); }
  const w = slimeCells(warm), c = slimeCells(cold);
  assert(Math.abs(cold.activity - 1 / 2.5) < 1e-9, `activity at 12 °C is ${cold.activity}`);
  assert(c < 0.75 * w, `slime trail at 12 °C ${c} cells vs ${w} at 22 °C`);
  return `slime trail ${c} cells at 12 °C vs ${w} at 22 °C`;
});

test('life cycle: drought turns the plasmodium into a sclerotium, moisture revives it', () => {
  const s = scenario('dish', 1, 260, 192);
  for (let i = 0; i < 800; i++) s.step();
  s.p.humidity = 40; s.p.sclerotiumAfter = 1; s.p.reviveAfter = 1;
  let i = 0;
  while (s.stage === 'plasmodium' && i++ < 4000) s.step();
  assert(s.stage === 'sclerotium', `no sclerotium after ${i} dry steps (stress ${(s.stress / 3600).toFixed(2)} h)`);
  const n = s.n, x = Float32Array.from(s.ax.subarray(0, n));
  for (let k = 0; k < 400; k++) s.step();
  assert(s.n === n && s.ax.subarray(0, n).every((v, k) => v === x[k]), 'the sclerotium moved or changed');
  s.p.humidity = 90;
  let j = 0;
  while (s.stage === 'sclerotium' && j++ < 4000) s.step();
  assert(s.stage === 'plasmodium', `still a sclerotium ${j} steps after wetting`);
  for (let k = 0; k < 300; k++) s.step();
  assert(s.ax.subarray(0, Math.min(n, s.n)).some((v, k) => v !== x[k]), 'revived plasmodium does not move');
  return `sclerotium after ${i} dry steps, ${n} cells; revived ${j} steps after wetting`;
});

test('life cycle: only light after long hunger makes sporangia, irreversibly (Daniel & Rusch 1962)', () => {
  const s = scenario('dish', 1, 260, 192);
  for (let i = 0; i < 600; i++) s.step();
  starve(s);
  s.p.sporeHunger = 2; s.p.sporeCommit = 1;
  for (let i = 0; i < 1500; i++) s.step();   // hungry, but in the dark
  assert(s.stage === 'plasmodium', `stage ${s.stage} in the dark`);
  assert(s.hungry >= 2 * 3600, `only ${(s.hungry / 3600).toFixed(1)} h hungry`);
  s.p.light = 1;
  let i = 0;
  while (s.stage === 'plasmodium' && i++ < 3000) s.step();
  assert(s.stage === 'sporangia', `no sporangia after ${i} steps of light`);
  s.p.light = 0; s.p.humidity = 90;
  for (let k = 0; k < 1500; k++) s.step();
  let heads = 0;
  for (let k = 0; k < s.spore.length; k++) if (s.spore[k] > 200) heads++;
  assert(s.stage === 'sporangia', 'sporulation was reversed');
  assert(s.heads.length >= 3 && heads > 0, `${s.heads.length} heads`);
  assert(s.n < 50, `${s.n} cells left of the plasmodium`);
  return `sporangia after ${i} steps of light, ${s.heads.length} heads`;
});

// ---------------------------------------------------------------- bitter substances
function bridgeTime(tweak) {
  const s = scenario('bridge-trained', 1, 389, 287);
  tweak(s);
  const fx = []; for (let i = 0; i < s.type.length; i++) if (s.type[i] === T_FOOD) fx.push(i);
  for (let t = 1; t <= 12000; t++) {
    s.step();
    if (t % 50 === 0 && fx.some((c) => s.occ[c] || s.food[c] < 0.99)) return s.seconds / 3600;
  }
  return Infinity;
}
test('bitter bridge: quinine delays a naive plasmodium, a trained one crosses sooner, only for quinine (Boisseau 2016)', () => {
  const untrain = (s) => s.inner[0].fill(0);
  const toCaffeine = (s) => { s.bitter[1].set(s.bitter[0]); s.bitter[0].fill(0); };
  const plain = bridgeTime((s) => { untrain(s); s.bitter[0].fill(0); s.bitterAny = false; });
  const naive = bridgeTime(untrain), trained = bridgeTime(() => {}), other = bridgeTime(toCaffeine);
  const f = (h) => h.toFixed(1) + ' h';
  assert(naive > 1.4 * plain, `naive ${f(naive)} vs plain agar ${f(plain)}: quinine does not deter`);
  assert(trained < 0.7 * naive, `trained ${f(trained)} vs naive ${f(naive)}: no habituation`);
  assert(other > 0.85 * naive, `caffeine after quinine training ${f(other)} vs naive ${f(naive)}: habituation not specific`);
  return `food reached after: plain ${f(plain)}, quinine naive ${f(naive)}, trained ${f(trained)}, caffeine with quinine training ${f(other)}`;
});

test('habituation: the absorbed substance spreads into a fused partner and fades with its half-life (Vogel & Dussutour 2016)', () => {
  const s = new Sim(160, 120);
  s.setModel('plasmodium');
  s.paint('seed', 62, 60, 12); s.paint('seed', 98, 60, 12);
  const W = s.W, mean = (x0, x1) => {
    let v = 0, n = 0;
    for (let i = 0; i < s.n; i++) if (s.ax[i] >= x0 && s.ax[i] < x1) { v += s.inner[0][(s.ay[i] | 0) * W + (s.ax[i] | 0)]; n++; }
    return n ? v / n : 0;
  };
  for (let i = 0; i < s.n; i++) if (s.ax[i] < 80) s.inner[0][(s.ay[i] | 0) * W + (s.ax[i] | 0)] = 0.5;
  s.innerAny = true;
  s.p.habitForget = 1000;   // first only the mixing
  const steps = Math.round(6 * 3600 / s.secPerStep);
  for (let k = 0; k < steps; k++) s.step();
  const left = mean(0, 75), right = mean(85, 160);
  assert(right > 0.6 * left && right > 0.1, `partner holds ${right.toFixed(3)} vs ${left.toFixed(3)} after 6 h`);
  assert(s.inner[1].every((v) => v === 0), 'caffeine appeared from nowhere');
  // then forgetting: one half-life halves what the body holds
  s.p.habitForget = 2;
  const before = mean(0, 160), hl = Math.round(2 * 3600 / s.secPerStep);
  for (let k = 0; k < hl; k++) s.step();
  const after = mean(0, 160);
  assert(Math.abs(after / before - 0.5) < 0.12, `after one half-life ${after.toFixed(3)} of ${before.toFixed(3)}`);
  return `after 6 h the partner holds ${(right / left * 100).toFixed(0)} %; one half-life leaves ${(after / before * 100).toFixed(0)} %`;
});

// ---------------------------------------------------------------- anticipation
// front speed (mm/h) of the plasmodium in the lane, sampled every 5 min of simulated time
function laneRun(hours, tweak) {
  const s = scenario('rhythm', 1, 389, 287);
  if (tweak) tweak(s);
  const front = () => { const a = Array.from(s.ax.subarray(0, s.n)).sort((x, y) => y - x); return a[Math.min(a.length - 1, 12)] || 0; };
  const v = [], fac = [];
  let last = 0, lx = front();
  while (s.seconds < hours * 3600) {
    s.step();
    if (s.seconds - last >= 300) { last = s.seconds; const f = front(); v.push({ h: s.seconds / 3600, v: (f - lx) * s.mmPerCell * 12 }); fac.push({ h: s.seconds / 3600, f: s.expectFactor }); lx = f; }
  }
  const mean = (h0, h1) => { const w = v.filter((x) => x.h > h0 && x.h <= h1); return w.reduce((a, x) => a + x.v, 0) / w.length; };
  const minFac = (h0, h1) => Math.min(...fac.filter((x) => x.h > h0 && x.h <= h1).map((x) => x.f));
  return { s, mean, minFac };
}
test('anticipation: after three cold spells 60 min apart the plasmodium slows down when the next is due (Saigusa 2008)', () => {
  const tr = laneRun(4.6), ctl = laneRun(4.6, (s) => { s.p.coldEvery = 0; });
  const due = tr.mean(3.9, 4.3), before = tr.mean(3.35, 3.85), cDue = ctl.mean(3.9, 4.3), cBefore = ctl.mean(3.35, 3.85);
  assert(tr.s.spells === 3, `${tr.s.spells} spells seen`);
  // over 20 seeds the ratio has a median of 0.53 (IQR 0.36–0.73), the control 1.04 (data/stats.jsonl)
  assert(due < 0.75 * before, `speed when the spell is due ${due.toFixed(1)} vs ${before.toFixed(1)} mm/h before`);
  assert(cDue > 0.75 * cBefore && ctl.minFac(0, 4.6) === 1, `control slows down too: ${cDue.toFixed(1)} vs ${cBefore.toFixed(1)} mm/h`);
  return `speed ${before.toFixed(1)} → ${due.toFixed(1)} mm/h when the 4th spell is due; control ${cBefore.toFixed(1)} → ${cDue.toFixed(1)}`;
});

test('anticipation: one spell hours later recalls the interval (one-shot recall), an untrained plasmodium does not', () => {
  const tr = laneRun(8.5, (s) => { s.p.coldRecall = 6.5; });   // single spell at 7.5 h
  const naive = laneRun(8.5, (s) => { s.p.coldEvery = 0; s.p.coldRecall = 6.5; });
  const quiet = tr.minFac(6, 7.4), recall = tr.minFac(8.2, 8.75), nr = naive.minFac(8.2, 8.75);
  assert(quiet > 0.95, `still slowing down before the single spell (${quiet.toFixed(2)})`);
  assert(recall < 0.7, `no slowdown 60 min after the single spell (${recall.toFixed(2)})`);
  assert(nr === 1, `untrained plasmodium anticipates (${nr.toFixed(2)})`);
  return `activity factor 60 min after the single spell ${recall.toFixed(2)} (untrained ${nr.toFixed(2)})`;
});

// ---------------------------------------------------------------- signal and tube memory
// a matured dish network gets a small food stimulus on a strong vein, away from the food
function stimulusRun(emit) {
  const s = scenario('dish', 1, 389, 287);
  s.p.sigEmit = 0;
  for (let i = 0; i < 12000; i++) s.step();
  let best = -1, bv = 0;
  for (let i = 0; i < s.tube.length; i++) {
    if (!s.occ[i] || s.tube[i] < 0.3) continue;
    let near = false;
    s.forDisc(i % s.W, (i / s.W) | 0, 25, (a, b, ci) => { if (s.type[ci] === T_FOOD) near = true; });
    if (!near && s.tube[i] > bv) { bv = s.tube[i]; best = i; }
  }
  const x = best % s.W, y = (best / s.W) | 0;
  s.forDisc(x, y, 3, (a, b, ci) => s.setCell(ci, T_FOOD));
  s.sourcesDirty = true; s.mapVersion++;
  s.p.sigEmit = emit;
  return { s, x, y };
}
test('signal: a food stimulus softens the tubes around it, which grow at the expense of the others (Alim 2017, Kramar & Alim 2021)', () => {
  const on = stimulusRun(0.5), off = stimulusRun(0);
  const tb = on.s.tubes, n10 = Math.round(600 / on.s.secPerStep), n30 = Math.round(1800 / on.s.secPerStep);
  for (let k = 0; k < n10; k++) { on.s.step(); off.s.step(); }
  // after 10 min the signal has travelled further along strong tubes than through weak ones
  const strong = [], weak = [];
  for (let j = tb.O; j < tb.O + tb.G; j++) {
    if (tb.cover[j] < 0.3) continue;
    const d = Math.hypot(tb.cx[j] - on.x, tb.cy[j] - on.y);
    if (d < 8 || d > 18) continue;
    let dm = 0;
    for (const dir of ['E', 'S', 'SE', 'SW']) dm = Math.max(dm, tb.D[dir][j], tb.D[dir][j - tb.off[dir]] || 0);
    (dm * on.s.p.gamma > 0.3 ? strong : weak).push(tb.sig[j]);
  }
  const avg = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  for (let k = n10; k < n30; k++) { on.s.step(); off.s.step(); }
  const a = on.s.tubes.shareVolume(on.x, on.y, 20), b = off.s.tubes.shareVolume(off.x, off.y, 20);
  assert(strong.length && weak.length && avg(strong) > 1.5 * avg(weak), `signal on strong tubes ${avg(strong).toFixed(3)} vs weak ${avg(weak).toFixed(3)}`);
  assert(a > 1.15 * b, `tube volume near the stimulus ${(a * 100).toFixed(1)} % vs ${(b * 100).toFixed(1)} % without signal`);
  return `signal 10 min after: strong tubes ${avg(strong).toFixed(2)}, weak ${avg(weak).toFixed(2)}; tube volume near the stimulus after 30 min ${(a * 100).toFixed(1)} % vs ${(b * 100).toFixed(1)} % without signal`;
});

// ---------------------------------------------------------------- lab measurements
const Metrics = require('../metrics.js');
// a tube network drawn by hand: food discs at the given points, strong tubes between them
function handNetwork(points, links) {
  const s = new Sim(300, 220);
  for (const [x, y] of points) s.paint('food', x, y, 4);
  s.setModel('tubes');
  const tb = s.tubes;
  tb.sync();
  for (const d of ['E', 'S', 'SE', 'SW']) tb.D[d].fill(0);
  const k = tb.k, GW = tb.GW, O = tb.O;
  const set = (gx, gy, dx, dy) => {
    const j = gy * GW + gx + O, v = 1 / s.p.gamma;
    if (dy === 0) tb.D.E[dx > 0 ? j : j - 1] = v;
    else if (dx === 0) tb.D.S[dy > 0 ? j : j - GW] = v;
    else if (dx === dy) tb.D.SE[dx > 0 ? j : j - GW - 1] = v;
    else tb.D.SW[dy > 0 ? j : j - GW + 1] = v;
  };
  for (const [a, b] of links) {
    let gx = (points[a][0] / k) | 0, gy = (points[a][1] / k) | 0;
    const tx = (points[b][0] / k) | 0, ty = (points[b][1] / k) | 0;
    while (gx !== tx || gy !== ty) {   // straight in node steps (8 directions)
      const ex = tx - gx, ey = ty - gy, l = Math.max(Math.abs(ex), Math.abs(ey));
      const dx = Math.round(ex / l), dy = Math.round(ey / l);
      set(gx, gy, dx, dy); gx += dx; gy += dy;
    }
  }
  return Metrics.network(s);
}
test('lab: network measures (Tero 2010) are right on hand-drawn networks', () => {
  const line = handNetwork([[60, 110], [240, 110]], [[0, 1]]);
  assert(line.connected === 2 && Math.abs(line.cost - 1) < 0.15 && line.tolerance === 0 && Math.abs(line.detour - 1) < 0.15,
    `straight tube: ${JSON.stringify(line)}`);
  const P = [[70, 170], [230, 170], [150, 31]];   // equilateral, side 160
  const ring = handNetwork(P, [[0, 1], [1, 2], [2, 0]]);
  assert(ring.connected === 3 && Math.abs(ring.cost - 1.5) < 0.2 && ring.tolerance > 0.9 && Math.abs(ring.detour - 0.75) < 0.12,
    `ring: ${JSON.stringify(ring)}`);
  const tree = handNetwork(P, [[0, 1], [1, 2]]);
  assert(Math.abs(tree.cost - 1) < 0.15 && tree.tolerance === 0, `tree: ${JSON.stringify(tree)}`);
  const f = (v) => v.toFixed(2);
  return `line cost ${f(line.cost)}; ring cost ${f(ring.cost)}, detour ${f(ring.detour)}, tolerance ${f(ring.tolerance)}; tree cost ${f(tree.cost)}`;
});

// Nakagaki et al. 2007: light over the straight route; the network takes a longer, dark path
test('lab: under light the tube network takes the dark detour (minimum-risk path)', () => {
  const run = (id) => {
    const s = new Sim(389, 287);
    applyScenario(s, SCENARIOS.find((x) => x.id === id), 1);
    for (let i = 0; i < 1500; i++) s.step();
    const tb = s.tubes, m = s.H, cy = s.H / 2 + 0.12 * m;   // the lit disc of the scenario
    let n = 0, lit = 0;
    for (const d of ['E', 'S', 'SE', 'SW']) for (let j = tb.O; j < tb.O + tb.G; j++) {
      if (!tb.open[d][j] || tb.D[d][j] * s.p.gamma < Metrics.STRONG) continue;
      n++; if (Math.hypot(tb.cx[j] - s.W / 2, tb.cy[j] - cy) < 0.2 * m) lit++;
    }
    return { ...Metrics.network(s), lit: lit / n };
  };
  const dark = run('risk-dark'), light = run('risk');
  // the path between the sources (Umweg): straight in the dark, longer around the light
  assert(dark.connected === 2 && dark.detour < 1.1 && dark.lit > 0.1, `control should run straight through the (dark) disc: ${JSON.stringify(dark)}`);
  assert(light.connected === 2 && light.lit < 0.02 && light.detour > 1.05 * dark.detour, `under light the path should avoid the disc and be longer: ${JSON.stringify(light)}`);
  const f = (v) => v.toFixed(2);
  return `path between the sources ${f(dark.detour)} × MST without light, ${Math.round(dark.lit * 100)} % of the tubes in the disc; with light ${f(light.detour)} × MST, ${Math.round(light.lit * 100)} % in the disc`;
});

// Nakagaki et al. 2007: lower half lit, one food in the dark, one in the light. The tube
// crosses the boundary nearer the lit food than the straight line, the more so in brighter light
test('lab: at a light boundary the tube bends and runs shorter in the light, more so when brighter', () => {
  const cross = (ld) => {
    const s = new Sim(389, 287);
    applyScenario(s, SCENARIOS.find((x) => x.id === 'refraction'), 1);
    s.p.lightDecay = ld;
    for (let i = 0; i < 1500; i++) s.step();
    const tb = s.tubes;
    let x = 0, n = 0;
    for (const d of ['E', 'S', 'SE', 'SW']) for (let j = tb.O; j < tb.O + tb.G; j++)
      if (tb.open[d][j] && tb.D[d][j] * s.p.gamma >= 0.05 && Math.abs(tb.cy[j] - s.H / 2) < 3) { x += tb.cx[j]; n++; }
    assert(n > 0, `no tube crosses the boundary at light ${ld}`);
    // length in the light, if the tube runs straight from the crossing to the lit food
    const xB = s.W / 2 + Math.min(s.W * 0.3, s.H * 0.55), yB = s.H / 2 + s.H * 0.28;
    return { x: x / n / s.W, lit: Math.hypot(xB - x / n, yB - s.H / 2) / Math.hypot(xB - s.W / 2, yB - s.H / 2) };
  };
  const dark = cross(0), dim = cross(0.2), bright = cross(1);
  assert(Math.abs(dark.x - 0.5) < 0.03, `without light the tube should cross in the middle: ${dark.x.toFixed(3)}`);
  assert(dim.x > dark.x + 0.04 && bright.x > dim.x + 0.04, `the crossing should move towards the lit food with brighter light: ${[dark, dim, bright].map((c) => c.x.toFixed(3))}`);
  return `crossing at ${[dark, dim, bright].map((c) => c.x.toFixed(2)).join(' → ')} of the width; length in the light ${[dark, dim, bright].map((c) => Math.round(c.lit * 100) + ' %').join(' → ')}`;
});

// Kramar & Alim 2021, scenario "Gedächtnis": a resting network, a food stimulus from 1 h to 2 h.
// While it lies there the veins around it grow; with slow tubes and a limited volume a trace is
// left 30 min after its removal (SCIENCE.md 3.10; over 20 seeds 2.3 vs 1.6 %, 19 of 20 seeds)
test('memory scenario: a stimulus thickens the veins around it, and a trace remains after its removal', () => {
  const run = (id) => {
    const s = scenario(id, 1, 389, 287), r = [];
    for (const h of [1.75, 2.5]) {
      while (s.seconds < h * 3600) s.step();
      r.push(s.tubes.shareVolume(s.memoryStim[0], s.memoryStim[1], 20));
    }
    return r;
  };
  const [on, onAfter] = run('memory'), [off, offAfter] = run('memory-control');
  const pc = (v) => (v * 100).toFixed(1) + ' %';
  assert(on > 1.4 * off, `tube volume near the stimulus ${pc(on)} vs ${pc(off)} without`);
  assert(onAfter > 1.3 * offAfter, `30 min after the removal ${pc(onAfter)} vs ${pc(offAfter)} without: no trace`);
  return `tube volume near the stimulus after 45 min ${pc(on)} vs ${pc(off)}; 30 min after its removal ${pc(onAfter)} vs ${pc(offAfter)}`;
});

console.log(failed ? `\n${failed} test(s) failed` : '\nall tests passed');
process.exit(failed ? 1 : 0);
