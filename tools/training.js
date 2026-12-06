// Habituation training over days (Boisseau, Vogel & Dussutour 2016).
// Every day the plasmodium crosses the bridge of the scenario "Brücke" to the food. What it
// absorbed on the way carries over to the next day, minus what it loses in the rest of the
// day (half-life habitForget). After the training days come days without the substance,
// then one more test on the bridge. Prints the crossing time per day.
//
//   node tools/training.js [training days] [rest days] [name=value ...]
//   node tools/training.js 6 2
//   node tools/training.js 6 2 seed=2 stay=8   (8 h in the setup every day, as in EXPERIMENTS.md)
//
// The day protocol is a function of its own (train) so that test/run.js can use it.
'use strict';
const { Sim, T_FOOD } = require(__dirname + '/../sim.js');
const { SCENARIOS, applyScenario } = require(__dirname + '/../scenarios.js');

// one crossing: start with inner level `level`, return hours to the food and the level after
function trial(level, opts) {
  const s = new Sim(opts.W || 389, opts.H || 287);
  applyScenario(s, SCENARIOS.find((x) => x.id === 'bridge'), opts.seed || 1);
  Object.assign(s.p, opts.params || {});
  if (opts.plain) { s.bitter[0].fill(0); s.bitterAny = false; }
  if (level > 0) s.habituate(0, level);
  const fx = [];
  for (let i = 0; i < s.type.length; i++) if (s.type[i] === T_FOOD) fx.push(i);
  const maxSteps = Math.round((opts.maxHours || 12) * 3600 / s.secPerStep);
  let hours = Infinity;
  // stay = hours in the setup each day: the trial runs on after the food is reached, and the
  // body that follows over the bridge takes up more of the substance (0 = stop at the food)
  const stay = opts.stay || 0, stopAt = Math.max(maxSteps, Math.round(stay * 3600 / s.secPerStep));
  for (let t = 1; t <= stopAt; t++) {
    s.step();
    if (hours === Infinity && t % 50 === 0 && fx.some((c) => s.occ[c] || s.food[c] < 0.99)) {
      hours = s.seconds / 3600;
      if (s.seconds >= stay * 3600) break;
    }
    if (hours === Infinity && t >= maxSteps) break;
    if (hours !== Infinity && s.seconds >= stay * 3600) break;
  }
  // the body's mean inner level (the substance mixes through the body anyway)
  let v = 0;
  for (let i = 0; i < s.n; i++) v += s.inner[0][(s.ay[i] | 0) * s.W + (s.ax[i] | 0)];
  return { hours, level: s.n ? v / s.n : 0, spent: s.seconds / 3600, forget: s.p.habitForget };
}

// days: training days with the bridge, then rest days without, then one test day
function train(days, rest, opts = {}) {
  const out = [];
  let level = 0;
  for (let d = 1; d <= days + 1; d++) {
    const r = trial(level, opts);
    out.push({ day: d, test: d > days, start: level, hours: r.hours, after: r.level });
    // the rest of the day on food, without the substance: it fades with its half-life
    const off = 24 - r.spent + (d === days ? 24 * rest : 0);
    level = r.level * Math.pow(0.5, off / r.forget);
  }
  return out;
}

if (require.main === module) {
  const days = +(process.argv[2] || 6), rest = +(process.argv[3] || 2);
  const params = Object.fromEntries(process.argv.slice(4).map((kv) => { const [k, v] = kv.split('='); return [k, +v]; }));
  const seed = params.seed || 1, stay = params.stay || 0; delete params.seed; delete params.stay;
  const plain = trial(0, { plain: true, params, seed });
  console.log(`ohne Bitterstoff: ${plain.hours.toFixed(1)} h`);
  for (const r of train(days, rest, { params, seed, stay })) {
    console.log(`${r.test ? `Test nach ${rest} Tagen Pause` : `Tag ${r.day}`}: Gehalt ${r.start.toFixed(3)} → ${r.hours.toFixed(1)} h bis zum Futter, danach ${r.after.toFixed(3)}`);
  }
}

module.exports = { trial, train };
