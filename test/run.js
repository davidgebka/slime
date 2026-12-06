// Behavioural tests for the simulation core. No dependencies: `node test/run.js`
'use strict';
const { Sim, T_WALL, T_FOOD, T_EMPTY } = require('../sim.js');

let failed = 0;
const results = [];
function test(name, fn) {
  const t0 = Date.now();
  try { const info = fn(); results.push(`  ok    ${name}${info ? ' – ' + info : ''} (${Date.now() - t0} ms)`); }
  catch (e) { failed++; results.push(`  FAIL  ${name}: ${e.message}`); }
  console.log(results[results.length - 1]);
}
const assert = (c, msg) => { if (!c) throw new Error(msg); };

// deterministic Math.random so failures are reproducible
let seed = 12345;
Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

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

console.log(failed ? `\n${failed} test(s) failed` : '\nall tests passed');
process.exit(failed ? 1 : 0);
