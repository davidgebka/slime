// Grid convergence study (REVIEW.md, M1): the same scenario on three grids, compared in
// physical units at the same simulated time. If the model is consistent in time and space,
// the numbers should agree up to noise.
//
//   node tools/convergence.js [scenario] [hours] [seeds] [name=value ...]
//   node tools/convergence.js dish 6 3
//
// Prints per grid: scent range (mm per e-fold, measured), tube relaxation time (s), and at
// each full hour the explored area, body area, biomass (mm²) and reached food sources,
// averaged over the seeds (min–max in brackets).
'use strict';
const { Sim, T_FOOD } = require(__dirname + '/../sim.js');
const { SCENARIOS, applyScenario } = require(__dirname + '/../scenarios.js');

const GRIDS = (process.env.GRIDS || '260x192,389x287,584x430').split(',').map((g) => g.split('x').map(Number));
const id = process.argv[2] || 'dish', hours = +(process.argv[3] || 6), seeds = +(process.argv[4] || 3);
const over = Object.fromEntries(process.argv.slice(5).map((kv) => { const [k, v] = kv.split('='); return [k, +v]; }));

// e-fold length of the scent around a small food disc in steady state, in mm
function scentRange(W, H) {
  const s = new Sim(W, H);
  s.setModel('plasmodium'); Object.assign(s.p, over);
  const r = 1.5 / s.mmPerCell;   // a food disc 3 mm across
  s.paint('food', W / 2, H / 2, r);
  const steps = Math.round(4 * 3600 / s.secPerStep);   // 4 h: steady state
  for (let t = 0; t < steps; t++) if ((t & 1) === 0) {
    if (s.chemStep) s.chemStep();   // older versions: emit and diffuse by hand
    else { s.emit(); s.diffuse(s.chem, 1, 1 - s.p.chemDecay, null, null, 0, null, 0, s.chemOpen); }
  }
  const row = ((H / 2) | 0) * W + ((W / 2) | 0);
  // fit between 6 and 12 mm from the centre
  const a = Math.round(6 / s.mmPerCell), b = Math.round(12 / s.mmPerCell);
  return (b - a) * s.mmPerCell / Math.log(s.chem[row + a] / s.chem[row + b]);
}

const fmt = (xs, d = 0) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return `${m.toFixed(d)} [${Math.min(...xs).toFixed(d)}–${Math.max(...xs).toFixed(d)}]`;
};

console.log(`Szenario ${id}, ${hours} h, Seeds 1–${seeds}${Object.keys(over).length ? ', ' + JSON.stringify(over) : ''}`);
for (const [W, H] of GRIDS) {
  const rows = [];
  let probe = null;
  for (let seed = 1; seed <= seeds; seed++) {
    const s = new Sim(W, H);
    applyScenario(s, SCENARIOS.find((x) => x.id === id), seed);
    Object.assign(s.p, over);
    probe = s;
    const mm2 = s.mmPerCell * s.mmPerCell;
    let h = 1;
    while (h <= hours) {
      s.step();
      if (s.seconds >= h * 3600) {
        let explored = 0;
        for (let i = 0; i < s.mucus.length; i++) if (s.mucus[i] > 0.05) explored++;
        (rows[h - 1] || (rows[h - 1] = [])).push({
          explored: explored * mm2, body: s.n * mm2, mass: (s.n + Math.max(0, s.reserve)) * mm2, src: s.tubes.active,
        });
        h++;
      }
    }
  }
  const tau = probe.p.tubeEvery * probe.secPerStep / (probe.p.tdt * (probe.rate || 1) * probe.p.gamma);
  console.log(`\n${W}×${H}: ${probe.mmPerCell.toFixed(3)} mm/Zelle, ${probe.secPerStep.toFixed(2)} s/Schritt, ` +
    `Duft ${scentRange(W, H).toFixed(2)} mm je e-Faktor, Röhren τ ≈ ${tau.toFixed(0)} s`);
  console.log('   h | erkundet mm²        | Körper mm²        | Biomasse mm²      | Quellen');
  rows.forEach((r, i) => console.log(`  ${String(i + 1).padStart(2)} | ${fmt(r.map((x) => x.explored)).padEnd(19)} | ` +
    `${fmt(r.map((x) => x.body)).padEnd(17)} | ${fmt(r.map((x) => x.mass)).padEnd(17)} | ${fmt(r.map((x) => x.src), 1)}`));
}
