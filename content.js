// All user-facing text and control definitions, in normal sentence case. Themes decide how it
// looks (the lab theme lowercases notes and uppercases labels with CSS). Parameters keep name,
// symbol and unit apart so a theme can show "Selektion μ" or a table row "μ · Selektion · 1,3".
(function (global) {
  'use strict';

  const C = {
    app: { title: 'Physarum', subtitle: 'Schleimpilz-Simulation · v0.1' },

    sections: {
      scenario: 'Szenario', model: 'Modell', tools: 'Werkzeug', view: 'Ansicht',
      sim: 'Simulation', tubes: 'Röhren', bio: 'Biologie', agents: 'Verhalten', grid: 'Raster',
    },

    // color: CSS variable of the active theme
    tools: [
      { id: 'seed',   label: 'Impfen',   color: '--slime',     hint: 'Schleimpilz ansiedeln' },
      { id: 'food',   label: 'Futter',   color: '--food',      hint: 'Zucker · lockt an, nährt, wird verbraucht' },
      { id: 'poison', label: 'Gift',     color: '--poison',    hint: 'stößt ab · tötet bei Berührung' },
      { id: 'repel',  label: 'Abstoßer', color: '--repel',     hint: 'wie Licht · wird gemieden, tötet nicht' },
      { id: 'wall',   label: 'Wand',     color: '--wall-edge', hint: 'undurchdringlich' },
      { id: 'erase',  label: 'Radierer', color: '--text-dim',  hint: 'entfernt alles', ring: true },
    ],

    models: [
      { id: 'plasmodium', label: 'Plasmodium',
        note: 'Ein einziger riesiger Zellkörper · begrenzte Masse · meidet die eigene Schleimspur · Röhren tragen den Strom' },
      { id: 'agents', label: 'Agenten', note: 'Jones · Agenten folgen ihrer Spur, wachsen und sterben' },
      { id: 'tubes', label: 'Röhren', note: 'Tero · Röhrennetz passt sich dem Fluss zwischen den Futterquellen an' },
      { id: 'combined', label: 'Kombi', note: 'Agenten erkunden · Röhren optimieren den Transport und lenken zurück' },
    ],
    // tool hints that differ per model
    modelHints: {
      tubes: { seed: 'Röhrengitter auffüllen', erase: 'Röhren durchtrennen · entfernt alles' },
    },

    views: [
      { id: 'pixel', label: 'Pixel' },
      { id: 'body', label: 'Körper' },
      { id: 'gloss', label: 'Glanz' },
    ],

    presets: [
      { id: 'net',     label: 'Netz',      values: { sa: 22.5, ra: 45,   so: 9 } },
      { id: 'branch',  label: 'Verästelt', values: { sa: 20,   ra: 70,   so: 7 } },
      { id: 'compact', label: 'Kompakt',   values: { sa: 45,   ra: 22.5, so: 9 } },
    ],

    scales: [1, 2, 3, 4],

    // name · symbol · unit are separate; digits = decimals shown at most
    params: {
      agents: [
        { k: 'sa', label: 'Sensorwinkel', min: 5, max: 90, step: 0.5, unit: '°' },
        { k: 'ra', label: 'Drehwinkel', min: 5, max: 90, step: 0.5, unit: '°' },
        { k: 'so', label: 'Sensordistanz', min: 1, max: 30, step: 1 },
        { k: 'ss', label: 'Schrittweite', min: 0.3, max: 3, step: 0.1 },
        { k: 'dep', label: 'Spur-Ablage', min: 0.5, max: 20, step: 0.5 },
        { k: 'trailDecay', label: 'Verblassen', min: 0.01, max: 0.5, step: 0.01 },
        { k: 'trailDiff', label: 'Diffusion', min: 0, max: 1, step: 0.05 },
        { k: 'chemW', label: 'Duft-Gewicht', min: 0, max: 4, step: 0.1 },
        { k: 'growth', label: 'Wachstum', min: 0, max: 0.2, step: 0.005 },
        { k: 'growthFood', label: 'Futter-Bonus', min: 0, max: 1, step: 0.05 },
        { k: 'hunger', label: 'Hunger', min: 0, max: 0.02, step: 0.0005 },
        { k: 'maxAgents', label: 'Max. Agenten', min: 1000, max: 200000, step: 1000, format: 'k' },
      ],
      tubes: [
        { k: 'mu', label: 'Selektion', symbol: 'μ', min: 1, max: 2.5, step: 0.05, digits: 3 },
        { k: 'gamma', label: 'Abbau', symbol: 'γ', min: 0.2, max: 3, step: 0.05, digits: 3 },
        { k: 'flow', label: 'Fluss', symbol: 'I₀', min: 0.2, max: 5, step: 0.1, digits: 3 },
        { k: 'tdt', label: 'Röhren-Tempo', min: 0.02, max: 0.5, step: 0.01, digits: 3 },
        { k: 'tubeW', label: 'Kopplung Lenkung', min: 0, max: 60, step: 1, digits: 3, only: 'coupled' },
        { k: 'tubeFeed', label: 'Kopplung Versorgung', min: 0, max: 2, step: 0.05, digits: 3, only: 'coupled' },
        { k: 'dBase', label: 'Plasmaschicht', min: 0.01, max: 0.5, step: 0.01, digits: 3, only: 'coupled' },
        { k: 'iters', label: 'Löser-Iterationen', min: 5, max: 60, step: 1, digits: 3 },
      ],
      // the living organism (see SCIENCE.md for the sources)
      bio: [
        { k: 'mucusW', label: 'Schleim meiden', min: 0, max: 60, step: 1 },
        { k: 'mucusHalfLife', label: 'Schleim-Halbwertszeit', min: 1, max: 200, step: 1, unit: 'h' },
        { k: 'chemLog', label: 'Duft-Empfindlichkeit', min: 0, max: 40, step: 1 },
        { k: 'cohesion', label: 'Zusammenhalt', min: 0, max: 4, step: 1 },
        { k: 'turnover', label: 'Rückbau hinten', min: 0, max: 0.1, step: 0.005 },
        { k: 'foodYield', label: 'Futter-Ertrag', min: 0, max: 20, step: 0.5 },
      ],
    },
    brush: { label: 'Pinsel', min: 1, max: 40, step: 1 },
    speed: { label: 'Tempo', min: 1, max: 8, step: 1, unit: '×' },

    // scenario notes (scenarios.js keeps its own lowercase text as fallback)
    scenarios: {
      dish: { note: 'Pilz in der Mitte, Futter ringsum · beobachte, wie er das Futter findet und vernetzt' },
      maze: { note: 'Nakagaki 2000 · der Pilz füllt das Labyrinth und zieht sich auf den kürzesten Weg zwischen den Futterquellen zurück' },
      tokyo: { note: 'Tero 2010 · Städte als Futter, Meer als Wand, Berge als Licht · vergleiche das Netz mit dem Bahnnetz' },
      voronoi: { note: 'Jones & Adamatzky · Abstoßer teilen die Fläche · der Pilz bleibt auf den Mittellinien' },
      trap: { note: 'Reid 2012 · Glucose hinter der Falle zieht den Pilz gegen die Wand · seine Schleimspur zeigt ihm, wo er schon gesucht hat' },
      'trap-coated': { note: 'Reid 2012 · dieselbe Falle auf schleimbeschichtetem Agar: das Gedächtnis ist überdeckt, der Pilz irrt länger umher' },
      empty: { note: 'Leere Schale · baue selbst' },
    },

    text: {
      seed: 'Seed',
      reroll: 'Würfeln', rerollTitle: 'Gleiches Szenario, neuer Zufall',
      field: 'Duftfeld zeigen',
      pause: 'Pause', start: 'Start', step: 'Schritt',
      clearSlime: 'Pilz weg', clearAll: 'Alles leer',
      tubeLattice: 'Röhrengitter neu', tubeClear: 'Röhren entfernen',
      secPerStep: '1 Schritt ≈', dish: 'Schale',
      gridNote: 'Pixel pro Zelle · Ändern setzt das Feld neu auf',
      play: 'Pause / Start', settings: 'Einstellungen',
    },

    // keyboard help: [keys, label]; a key pair is a range
    keys: [
      [['1', '6'], 'Werkzeug'], [['leer'], 'Pause'], [['M'], 'Ansicht'], [['T'], 'Modell'],
      [['N'], 'Würfeln'], [['[', ']'], 'Pinsel', 'pair'], [[], 'Rechtsklick radiert'],
    ],

    status: {
      steps: 'T', agents: 'Agenten', body: 'Zellkörper', tubes: 'Röhren', sources: 'Quellen',
      fps: 'FPS', step: 'Schritt', paused: 'pausiert',
    },
  };

  global.PhysarumContent = C;
})(typeof window !== 'undefined' ? window : globalThis);
