// Tube memory measurements (SCIENCE.md 3.7, EXPERIMENTS.md "Gedächtnis"): the share of the
// tube volume near a food stimulus, with and without the signal, over time.
//
//   node tools/memory.js stimulus [seeds]   petri dish grown 12 000 steps, stimulus on the strongest
//                                           vein away from food, removed after 1 h (SCIENCE.md 3.7)
//   node tools/memory.js scenario [seeds] [name=value ...]   scenario "Gedächtnis" against "Gedächtnis −"
//
// Prints the tube volume (√D·L, Poiseuille) within 20 cells of the stimulus as a share of the
// whole network, "with / without"; in brackets the old measure (sum of D, weights r⁴).
'use strict';
const { Sim, T_FOOD, T_EMPTY } = require(__dirname + '/../sim.js');
const { SCENARIOS, applyScenario } = require(__dirname + '/../scenarios.js');

// the old measure: sum of conductivities (∝ r⁴) instead of volume, every tube above D_MIN
function sumD(tb, x, y, r) {
  let s = 0, all = 0;
  for (const d of ['E', 'S', 'SE', 'SW']) {
    const D = tb.D[d], open = tb.open[d], off = tb.off[d];
    for (let j = tb.O; j < tb.O + tb.G; j++) {
      if (!open[j] || D[j] <= 0) continue;
      all += D[j];
      const mx = (tb.cx[j] + tb.cx[j + off]) / 2 - x, my = (tb.cy[j] + tb.cy[j + off]) / 2 - y;
      if (mx * mx + my * my <= r * r) s += D[j];
    }
  }
  return all > 0 ? s / all : 0;
}
const share = (s, x, y) => [s.tubes.shareVolume(x, y, 20), sumD(s.tubes, x, y, 20)];
const pc = (v) => (v * 100).toFixed(1);

function stimulus(seed, emit) {
  const s = new Sim(389, 287);
  applyScenario(s, SCENARIOS.find((x) => x.id === 'dish'), seed);
  Object.assign(s.p, over);
  s.p.sigEmit = 0;
  for (let i = 0; i < 12000; i++) s.step();
  let best = -1, bv = 0;
  for (let i = 0; i < s.tube.length; i++) {
    if (!s.occ[i] || s.tube[i] < 0.3) continue;
    let near = false;
    s.forDisc(i % s.W, (i / s.W) | 0, 25, (a, b, ci) => { if (s.type[ci] === T_FOOD) near = true; });
    if (!near && s.tube[i] > bv) { bv = s.tube[i]; best = i; }
  }
  const x = best % s.W, y = (best / s.W) | 0, t0 = s.seconds;
  const before = share(s, x, y);
  s.forDisc(x, y, 3, (a, b, ci) => s.setCell(ci, T_FOOD));
  s.sourcesDirty = true; s.mapVersion++;
  s.p.sigEmit = emit;
  s.schedule(t0 + 3600, (sim) => { sim.forDisc(x, y, 3, (a, b, ci) => sim.setCell(ci, T_EMPTY)); sim.sourcesDirty = true; sim.mapVersion++; });
  const out = { before };
  for (const [label, h] of [['30 min', 0.5], ['1 h', 1], ['2 h', 2], ['6 h', 6]]) {
    while (s.seconds < t0 + h * 3600) s.step();
    out[label] = share(s, x, y);
  }
  return out;
}

function scenario(seed, id) {
  const s = new Sim(389, 287);
  applyScenario(s, SCENARIOS.find((x) => x.id === id), seed);
  Object.assign(s.p, over);
  const out = {};
  for (const [label, h] of [['1 h', 1], ['1,5 h', 1.5], ['2 h', 2], ['2,5 h', 2.5], ['3 h', 3], ['4 h', 4], ['6 h', 6]]) {
    while (s.seconds < h * 3600) s.step();
    out[label] = share(s, s.memoryStim[0], s.memoryStim[1]);
  }
  return out;
}

const mode = process.argv[2] || 'stimulus', seeds = +(process.argv[3] || (mode === 'stimulus' ? 3 : 2));
const over = Object.fromEntries(process.argv.slice(4).map((kv) => { const [k, v] = kv.split('='); return [k, +v]; }));
for (let seed = 1; seed <= seeds; seed++) {
  const on = mode === 'stimulus' ? stimulus(seed, over.sigEmit ?? 0.5) : scenario(seed, 'memory');
  const off = mode === 'stimulus' ? stimulus(seed, 0) : scenario(seed, 'memory-control');
  const cells = Object.keys(on).map((k) => k === 'before'
    ? `vorher ${pc(on[k][0])} % (${pc(on[k][1])})`
    : `${k}: ${pc(on[k][0])} / ${pc(off[k][0])} % (${pc(on[k][1])} / ${pc(off[k][1])})`);
  console.log(`Seed ${seed} | ${cells.join(' | ')}`);
}
