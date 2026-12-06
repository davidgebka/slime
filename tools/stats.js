// Statistics over many seeds (REVIEW.md, M4). Every experiment is run once per seed; the raw
// results are kept as JSON lines (data/stats.jsonl) so that the summary can be recomputed.
//
//   node tools/stats.js run <experiment> <seed>     one run, prints one JSON line
//   node tools/stats.js jobs <experiment> <n> [first]  prints the run commands for seeds first…first+n−1
//   node tools/stats.js summary [file]              statistics from the JSON lines
//
// Run in parallel, e.g.:
//   node tools/stats.js jobs trap 24 | xargs -P 4 -I{} sh -c "{} >> data/stats.jsonl"
//
// Experiments (all 389×287, the calibration grid):
//   trap, trap-coated  U-trap, Reid et al. 2012: hours until the body reaches the glucose, up to 120 h
//   dish               petri dish after 13.5 h (12 000 steps): network measures (Tero 2010)
//   diet               diet share and body size with mixed foods and with carbohydrate only (6000 steps)
//   bridge             hours to the food over the quinine bridge: plain agar, naive, trained, caffeine
//   rhythm             front speed when the 4th cold spell is due, trained and control (Saigusa 2008)
//   memory             tube volume near the stimulus, with and without it (Kramar & Alim 2021)
//   risk, refraction   tube model under light (Nakagaki 2007)
'use strict';
const fs = require('fs');
const { Sim, T_FOOD, T_EMPTY } = require(__dirname + '/../sim.js');
const { SCENARIOS, applyScenario } = require(__dirname + '/../scenarios.js');
const Metrics = require(__dirname + '/../metrics.js');

const W = 389, H = 287;
const scenario = (id, seed) => { const s = new Sim(W, H); applyScenario(s, SCENARIOS.find((x) => x.id === id), seed); return s; };
const hoursOf = (s) => s.seconds / 3600;

// ---- experiments ------------------------------------------------------------------------
const EXP = {
  // first time a body cell comes within 12 cells (of the 584 grid) of the glucose
  trapRun(id, seed, maxH = 120) {
    const s = scenario(id, seed), r = 12 * W / 584;
    let fx = 0, fy = 0, c = 0;
    for (let i = 0; i < s.type.length; i++) if (s.type[i] === T_FOOD) { fx += i % W; fy += (i / W) | 0; c++; }
    fx /= c; fy /= c;
    for (let k = 0; hoursOf(s) < maxH; k++) {
      s.step();
      if (k % 20 === 0) for (let i = 0; i < s.n; i++) if (Math.hypot(s.ax[i] - fx, s.ay[i] - fy) < r) return { escaped: 1, hours: hoursOf(s), alive: s.n };
      if (s.n === 0) break;
    }
    return { escaped: 0, hours: maxH, alive: s.n };
  },
  trap(seed) { return EXP.trapRun('trap', seed); },
  'trap-coated'(seed) { return EXP.trapRun('trap-coated', seed); },

  dish(seed) {
    const s = scenario('dish', seed);
    for (let i = 0; i < 12000; i++) s.step();
    const m = Metrics.network(s);
    return { hours: hoursOf(s), sources: m.sources, connected: m.connected, cost: m.cost, detour: m.detour, tolerance: m.tolerance, length: m.length };
  },

  diet(seed) {
    const mix = scenario('diet', seed), carb = scenario('diet-carb', seed);
    for (let i = 0; i < 6000; i++) mix.step();
    for (let i = 0; i < 6000; i++) carb.step();
    return { diet: mix.diet, body: mix.n, dietCarb: carb.diet, bodyCarb: carb.n };
  },

  bridge(seed) {
    const time = (tweak) => {
      const s = scenario('bridge-trained', seed);
      tweak(s);
      const fx = []; for (let i = 0; i < s.type.length; i++) if (s.type[i] === T_FOOD) fx.push(i);
      for (let t = 1; t <= 12000; t++) {
        s.step();
        if (t % 50 === 0 && fx.some((c) => s.occ[c] || s.food[c] < 0.99)) return hoursOf(s);
      }
      return null;   // not within 12 000 steps (13.5 h)
    };
    const untrain = (s) => s.inner[0].fill(0);
    return {
      plain: time((s) => { untrain(s); s.bitter[0].fill(0); s.bitterAny = false; }),
      naive: time(untrain),
      trained: time(() => {}),
      caffeine: time((s) => { s.bitter[1].set(s.bitter[0]); s.bitter[0].fill(0); }),
    };
  },

  rhythm(seed) {
    const lane = (tweak) => {
      const s = scenario('rhythm', seed);
      if (tweak) tweak(s);
      const front = () => { const a = Array.from(s.ax.subarray(0, s.n)).sort((x, y) => y - x); return a[Math.min(a.length - 1, 12)] || 0; };
      const v = [];
      let last = 0, lx = front();
      while (s.seconds < 4.6 * 3600) {
        s.step();
        if (s.seconds - last >= 300) { last = s.seconds; const f = front(); v.push({ h: hoursOf(s), v: (f - lx) * s.mmPerCell * 12 }); lx = f; }
      }
      const mean = (h0, h1) => { const w = v.filter((x) => x.h > h0 && x.h <= h1); return w.reduce((a, x) => a + x.v, 0) / w.length; };
      return { before: mean(3.35, 3.85), due: mean(3.9, 4.3) };
    };
    const tr = lane(), ctl = lane((s) => { s.p.coldEvery = 0; });
    return { before: tr.before, due: tr.due, ctlBefore: ctl.before, ctlDue: ctl.due };
  },

  memory(seed) {
    const run = (id) => {
      const s = scenario(id, seed), out = {};
      for (const h of [1.5, 2, 2.5, 3, 4, 6]) {
        while (s.seconds < h * 3600) s.step();
        out['h' + h] = s.tubes.shareVolume(s.memoryStim[0], s.memoryStim[1], 20);
      }
      return out;
    };
    const on = run('memory'), off = run('memory-control'), r = {};
    for (const k of Object.keys(on)) { r['on_' + k] = on[k]; r['off_' + k] = off[k]; }
    return r;
  },

  tubeLight(id, seed) {
    const s = scenario(id, seed);
    for (let i = 0; i < 1500; i++) s.step();
    const m = Metrics.network(s);
    return { connected: m.connected, detour: m.detour, cost: m.cost };
  },
  risk(seed) { return { light: EXP.tubeLight('risk', seed), dark: EXP.tubeLight('risk-dark', seed) }; },
  refraction(seed) { return EXP.tubeLight('refraction', seed); },
};

// ---- statistics --------------------------------------------------------------------------
const sorted = (xs) => xs.slice().sort((a, b) => a - b);
function quantile(xs, q) {
  const s = sorted(xs), i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}
const median = (xs) => quantile(xs, 0.5);
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const sd = (xs) => { const m = mean(xs); return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, xs.length - 1)); };
// 95 % bootstrap interval of the median (percentile method, fixed seed: reproducible)
function bootMedian(xs, B = 2000) {
  let a = 0x2545f491;
  const rnd = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  const ms = [];
  for (let b = 0; b < B; b++) { const r = xs.map(() => xs[(rnd() * xs.length) | 0]); ms.push(median(r)); }
  return [quantile(ms, 0.025), quantile(ms, 0.975)];
}
// Wilson score interval for a proportion k/n
function wilson(k, n, z = 1.96) {
  if (!n) return [NaN, NaN];
  const p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - h) / d, (c + h) / d];
}
// two-sided Fisher exact test for [[a, b], [c, d]]
function fisher(a, b, c, d) {
  const lf = (n) => { let s = 0; for (let i = 2; i <= n; i++) s += Math.log(i); return s; };
  const r1 = a + b, r2 = c + d, c1 = a + c, n = r1 + r2;
  const pr = (x) => Math.exp(lf(r1) + lf(r2) + lf(c1) + lf(n - c1) - lf(n) - lf(x) - lf(r1 - x) - lf(c1 - x) - lf(r2 - c1 + x));
  const p0 = pr(a);
  let p = 0;
  for (let x = Math.max(0, c1 - r2); x <= Math.min(r1, c1); x++) { const px = pr(x); if (px <= p0 * (1 + 1e-9)) p += px; }
  return Math.min(1, p);
}
// Wilcoxon signed-rank test for paired differences, exact two-sided p (zeros dropped)
function wilcoxon(diffs) {
  const d = diffs.filter((x) => x !== 0 && Number.isFinite(x));
  const n = d.length;
  if (!n) return { n: 0, p: 1, W: 0 };
  const idx = d.map((x, i) => [Math.abs(x), i]).sort((a, b) => a[0] - b[0]);
  const rank = new Array(n);
  for (let i = 0; i < n;) { let j = i; while (j + 1 < n && idx[j + 1][0] === idx[i][0]) j++; for (let k = i; k <= j; k++) rank[idx[k][1]] = (i + j) / 2 + 1; i = j + 1; }
  // ranks doubled to integers (ties give halves); exact distribution by dynamic programming
  const r2 = rank.map((r) => Math.round(2 * r)), tot = r2.reduce((a, b) => a + b, 0);
  let dist = new Float64Array(tot + 1); dist[0] = 1;
  for (const r of r2) { const nx = new Float64Array(tot + 1); for (let s = 0; s <= tot; s++) if (dist[s]) { nx[s] += dist[s] / 2; nx[s + r] += dist[s] / 2; } dist = nx; }
  const Wp = d.reduce((a, x, i) => a + (x > 0 ? r2[i] : 0), 0), Wm = tot - Wp, lo = Math.min(Wp, Wm);
  let p = 0; for (let s = 0; s <= lo; s++) p += dist[s];
  return { n, p: Math.min(1, 2 * p), W: Wp / 2 };
}

const f = (x, d = 2) => (x === null || !Number.isFinite(x) ? '–' : x.toFixed(d));
const pfmt = (p) => (p < 0.001 ? 'p < 0,001' : 'p = ' + p.toFixed(3)).replace('.', ',');
function describe(xs, d = 2) {
  const v = xs.filter((x) => x !== null && Number.isFinite(x));
  if (!v.length) return 'keine Werte';
  const [lo, hi] = v.length > 2 ? bootMedian(v) : [NaN, NaN];
  return `Median ${f(median(v), d)} (IQR ${f(quantile(v, 0.25), d)}–${f(quantile(v, 0.75), d)}, 95 %-KI ${f(lo, d)}–${f(hi, d)}), ` +
    `Mittel ${f(mean(v), d)} ± ${f(sd(v), d)}, n = ${v.length}${v.length < xs.length ? ` (${xs.length - v.length} ohne Wert)` : ''}`;
}
function paired(name, a, b, d = 2) {
  const diffs = a.map((x, i) => (x === null || b[i] === null ? NaN : x - b[i]));
  const w = wilcoxon(diffs);
  const pos = diffs.filter((x) => x > 0).length, neg = diffs.filter((x) => x < 0).length;
  return `${name}: Differenz ${describe(diffs.filter(Number.isFinite), d)}; ${pos} größer, ${neg} kleiner; Wilcoxon ${pfmt(w.p)}`;
}

function summary(file) {
  const rows = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const by = {};
  for (const r of rows) (by[r.exp] || (by[r.exp] = new Map())).set(r.seed, r);   // last run per seed wins
  const get = (exp) => [...(by[exp] || new Map()).values()].sort((a, b) => a.seed - b.seed);
  const out = [];
  const say = (s) => out.push(s);

  const trap = get('trap'), coated = get('trap-coated');
  if (trap.length || coated.length) {
    say('## U-Falle (Reid et al. 2012: sauber 23/24, beschichtet 8/24 in 120 h)');
    const esc = (rs, h) => rs.filter((r) => r.escaped && r.hours <= h).length;
    for (const [name, rs] of [['sauber', trap], ['beschichtet', coated]]) {
      if (!rs.length) continue;
      const k = esc(rs, 120), [lo, hi] = wilson(k, rs.length);
      say(`- ${name}: ${k}/${rs.length} entkommen in 120 h (${f(100 * k / rs.length, 0)} %, 95 %-KI ${f(100 * lo, 0)}–${f(100 * hi, 0)} %)`);
      say(`  - Anteil entkommen nach 24 / 48 / 72 / 96 / 120 h: ${[24, 48, 72, 96, 120].map((h) => esc(rs, h) + '/' + rs.length).join(' · ')}`);
      const t = rs.filter((r) => r.escaped).map((r) => r.hours);
      if (t.length) say(`  - Zeit bis zum Futter (nur Entkommene): ${describe(t, 1)} h`);
      say(`  - am Ende lebend: ${rs.filter((r) => r.alive > 0).length}/${rs.length}`);
    }
    if (trap.length && coated.length) {
      const a = esc(trap, 120), c = esc(coated, 120);
      say(`- sauber gegen beschichtet: Fisher ${pfmt(fisher(a, trap.length - a, c, coated.length - c))}`);
    }
    if (trap.length) { const a = esc(trap, 120); say(`- sauber gegen Reid (23/24): Fisher ${pfmt(fisher(a, trap.length - a, 23, 1))}`); }
    if (coated.length) { const c = esc(coated, 120); say(`- beschichtet gegen Reid (8/24): Fisher ${pfmt(fisher(c, coated.length - c, 8, 16))}`); }
    say('');
  }

  const dish = get('dish');
  if (dish.length) {
    say('## Petrischale nach 13,5 h (Netzmaße, SCIENCE.md 3.8)');
    say(`- verbundene Quellen: ${describe(dish.map((r) => r.connected), 1)}`);
    say(`- Kosten (÷ MST): ${describe(dish.map((r) => r.cost))}`);
    say(`- Umweg (÷ MST-Weg): ${describe(dish.map((r) => r.detour))}`);
    say(`- Ausfallsicherheit: ${describe(dish.map((r) => r.tolerance))}`);
    say('');
  }

  const diet = get('diet');
  if (diet.length) {
    say('## Diät (Dussutour et al. 2010: Ziel 67 % Eiweiß; Mittel der Futter 55 %)');
    say(`- Kost (Eiweißanteil): ${describe(diet.map((r) => r.diet), 3)}`);
    say(`- ${paired('Kost gegen 55 % (einfaches Mittel der Futter)', diet.map((r) => r.diet), diet.map(() => 0.55), 3)}`);
    say(`- Körper gemischt / nur Zucker: ${describe(diet.map((r) => r.body / r.bodyCarb))}`);
    say(`- ${paired('Körper gemischt gegen nur Zucker (Zellen)', diet.map((r) => r.body), diet.map((r) => r.bodyCarb), 0)}`);
    say('');
  }

  const br = get('bridge');
  if (br.length) {
    say('## Brücke (Boisseau et al. 2016), Stunden bis zum Futter, ohne Wert = nicht in 13,5 h');
    for (const k of ['plain', 'naive', 'trained', 'caffeine']) say(`- ${{ plain: 'ohne Stoff', naive: 'Chinin, ungewöhnt', trained: 'Chinin, gewöhnt', caffeine: 'Koffein, an Chinin gewöhnt' }[k]}: ${describe(br.map((r) => r[k]), 1)}`);
    // not reaching the food counts as the longest time (13.5 h) for the paired comparisons
    const v = (k) => br.map((r) => (r[k] === null ? 13.5 : r[k]));
    say(`- ${paired('ungewöhnt gegen ohne Stoff', v('naive'), v('plain'), 1)}`);
    say(`- ${paired('gewöhnt gegen ungewöhnt', v('trained'), v('naive'), 1)}`);
    say(`- ${paired('Koffein (an Chinin gewöhnt) gegen ungewöhnt', v('caffeine'), v('naive'), 1)}`);
    say('');
  }

  const rh = get('rhythm');
  if (rh.length) {
    say('## Kälterhythmus (Saigusa et al. 2008), Front in mm/h');
    say(`- trainiert, Verhältnis fällig / vorher: ${describe(rh.map((r) => r.due / r.before))}`);
    say(`- Kontrolle, Verhältnis: ${describe(rh.map((r) => r.ctlDue / r.ctlBefore))}`);
    say(`- ${paired('Verhältnis trainiert gegen Kontrolle', rh.map((r) => r.due / r.before), rh.map((r) => r.ctlDue / r.ctlBefore))}`);
    say('');
  }

  const mem = get('memory');
  if (mem.length) {
    say('## Gedächtnis (Kramar & Alim 2021): Anteil des Röhrenvolumens um den Reiz in %, Reiz von 1 h bis 2 h');
    for (const h of [1.5, 2, 2.5, 3, 4, 6]) {
      const on = mem.map((r) => 100 * r['on_h' + h]), off = mem.map((r) => 100 * r['off_h' + h]);
      say(`- ${String(h).replace('.', ',')} h: mit ${f(median(on))} %, ohne ${f(median(off))} % (Mediane); ${paired('mit − ohne', on, off)}`);
    }
    say('');
  }

  const risk = get('risk');
  if (risk.length) {
    say('## Licht (Nakagaki et al. 2007), Röhrenmodell');
    say(`- Umweg mit Licht: ${describe(risk.map((r) => r.light.detour))}; ohne: ${describe(risk.map((r) => r.dark.detour))}`);
    const same = risk.every((r) => r.light.detour === risk[0].light.detour && r.dark.detour === risk[0].dark.detour);
    if (risk.length === 1) say('- n = 1 mit Absicht: das Röhrenmodell ist deterministisch (Seeds 1 und 2 von Hand geprüft: bitgleich)');
    else if (same) say('- alle Seeds geben dasselbe Ergebnis: das Röhrenmodell ist deterministisch, der Seed wirkt nur auf den Aufbau, und der hängt hier nicht vom Zufall ab');
    say('');
  }
  return out.join('\n');
}

// ---- command line ------------------------------------------------------------------------
if (require.main === module) {
  const [cmd, a, b, c] = process.argv.slice(2);
  if (cmd === 'run') {
    const t0 = Date.now(), seed = +b, r = EXP[a](seed);
    console.log(JSON.stringify({ exp: a, seed, ...r, ms: Date.now() - t0 }));
  } else if (cmd === 'jobs') {
    const first = +(c || 1);
    for (let s = first; s < first + +b; s++) console.log(`node ${__filename} run ${a} ${s}`);
  } else if (cmd === 'summary') {
    console.log(summary(a || __dirname + '/../data/stats.jsonl'));
  } else {
    console.log('usage: node tools/stats.js run <experiment> <seed> | jobs <experiment> <n> [first] | summary [file]');
    console.log('experiments: ' + Object.keys(EXP).filter((k) => !/Run$|Light$/.test(k)).join(', '));
  }
}

module.exports = { EXP, wilson, fisher, wilcoxon, median, quantile, summary };
