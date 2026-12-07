// All user-facing text and control definitions, in normal sentence case. Themes decide how it
// looks (the lab theme lowercases notes and uppercases labels with CSS). Parameters keep name,
// symbol and unit apart so a theme can show "Selektion μ" or a table row "μ · Selektion · 1,3".
(function (global) {
  'use strict';

  const C = {
    app: { title: 'Physarum', subtitle: 'Schleimpilz-Simulation · v0.1' },

    sections: {
      scenario: 'Szenario', model: 'Modell', tools: 'Werkzeug', view: 'Ansicht',
      sim: 'Simulation', tubes: 'Röhren', bio: 'Biologie', env: 'Umwelt', agents: 'Verhalten', grid: 'Raster',
      analysis: 'Auswertung', measure: 'Messwerte',
    },

    // color: CSS variable of the active theme
    tools: [
      { id: 'seed',   label: 'Impfen',   color: '--slime',     hint: 'Schleimpilz ansiedeln' },
      { id: 'food',   label: 'Futter',   color: '--food',      hint: 'Zucker · lockt an, nährt, wird verbraucht' },
      { id: 'poison', label: 'Gift',     color: '--poison',    hint: 'stößt ab · tötet bei Berührung' },
      { id: 'repel',  label: 'Abstoßer', color: '--repel',     hint: 'wie Licht · wird gemieden, tötet nicht' },
      { id: 'quinine', label: 'Chinin',  color: '--quinine',   hint: 'Bitterstoff im Agar · wird bei Berührung gemieden · Gewöhnung möglich' },
      { id: 'caffeine', label: 'Koffein', color: '--caffeine', hint: 'zweiter Bitterstoff · die Gewöhnung gilt nur für den einen Stoff' },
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
      plasmodium: { food: 'Zucker · lockt an, nährt · auf eine Ader gesetzt, schickt es einen Signalstoff durchs Netz, der die Adern weitet' },
    },

    views: [
      { id: 'pixel', label: 'Pixel' },
      { id: 'body', label: 'Körper' },
      { id: 'gloss', label: 'Glanz' },
      { id: 'photo', label: 'Foto' },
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
        { k: 'lightDecay', label: 'Lichtwirkung', min: 0, max: 4, step: 0.05, digits: 2 },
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
        { k: 'dietPull', label: 'Appetit-Regelung', min: 0, max: 15, step: 0.5 },
        { k: 'dietMemory', label: 'Gedächtnis der Kost', min: 0.5, max: 48, step: 0.5, unit: 'h' },
        { k: 'pressure', label: 'Wachstumsdruck', min: 0, max: 1, step: 0.05 },
        { k: 'tipRetract', label: 'Fadenenden einziehen', min: 1, max: 30, step: 1, unit: '×' },
        { k: 'tear', label: 'Schleifen reißen', min: 0, max: 0.5, step: 0.01 },
        { k: 'tubeTau', label: 'Aderzeit', min: 0, max: 3600, step: 60, unit: 's', symbol: 'τ' },
        { k: 'tubeVol', label: 'Adervolumen je Knoten', min: 0, max: 2, step: 0.05 },
        // bitter substances and habituation (Phase 3c)
        { k: 'bitterW', label: 'Bitterstoff meiden', min: 0, max: 5, step: 0.1 },
        { k: 'uptake', label: 'Aufnahme des Bitterstoffs', min: 0.5, max: 48, step: 0.5, unit: 'h' },
        { k: 'habitForget', label: 'Halbwertszeit der Gewöhnung', min: 1, max: 96, step: 1, unit: 'h' },
        { k: 'mixTime', label: 'Durchmischung im Körper', min: 0.1, max: 12, step: 0.1, unit: 'h' },
        // signal and tube memory (Phase 4)
        { k: 'sigEmit', label: 'Signal aus Futter', min: 0, max: 2, step: 0.05, unit: '/min' },
        { k: 'sigHalfLife', label: 'Halbwertszeit des Signals', min: 1, max: 60, step: 1, unit: 'min' },
        { k: 'sigDisp', label: 'Signal reist mit dem Strom', min: 0, max: 0.5, step: 0.01 },
        { k: 'sigGrow', label: 'Weichmacher weitet Adern', min: 0, max: 5, step: 0.1 },
        { k: 'sigPump', label: 'Weichmacher verstärkt Pumpen', min: 0, max: 4, step: 0.1 },
        // peristalsis and vein adaptation (Phase 2)
        { k: 'pump', label: 'Pumpstärke', min: 0, max: 4, step: 0.1 },
        { k: 'foodPump', label: 'Pumpen auf Futter', min: 0, max: 10, step: 0.5 },
        { k: 'pulsePeriod', label: 'Pulsperiode', symbol: 'T', min: 30, max: 300, step: 5, unit: 's' },
        { k: 'waveLen', label: 'Wellenlänge', symbol: 'λ', min: 0.25, max: 3, step: 0.05, unit: 'Körperlängen' },
        { k: 'shearDelay', label: 'Verzögerung der Adern', symbol: 'τ', min: 0, max: 600, step: 10, unit: 's' },
      ],
      // the dish and the life cycle (Phase 3b)
      env: [
        { k: 'temp', label: 'Temperatur', min: 0, max: 40, step: 1, unit: '°C' },
        { k: 'humidity', label: 'Luftfeuchte', min: 20, max: 100, step: 5, unit: '%' },
        { k: 'light', label: 'Licht', min: 0, max: 1, step: 0.05 },
        { k: 'q10', label: 'Temperaturkoeffizient', symbol: 'Q₁₀', min: 1, max: 4, step: 0.1 },
        { k: 'sclerotiumAfter', label: 'Stress bis Sklerotium', min: 1, max: 96, step: 1, unit: 'h' },
        { k: 'reviveAfter', label: 'Erwachen nach', min: 0.5, max: 24, step: 0.5, unit: 'h' },
        { k: 'sporeHunger', label: 'Hunger vor Sporenbildung', min: 6, max: 200, step: 2, unit: 'h' },
        { k: 'sporeCommit', label: 'Licht bis Sporenbildung', min: 0.5, max: 12, step: 0.5, unit: 'h' },
        // periodic cold, dry spells and their anticipation (Saigusa et al. 2008)
        { k: 'coldEvery', label: 'Abstand der Kälteschübe', min: 0, max: 120, step: 5, unit: 'min' },
        { k: 'coldCount', label: 'Anzahl der Kälteschübe', min: 1, max: 10, step: 1 },
        { k: 'coldLen', label: 'Dauer eines Kälteschubs', min: 2, max: 30, step: 1, unit: 'min' },
        { k: 'coldDelay', label: 'Erster Kälteschub nach', min: 0, max: 12, step: 0.25, unit: 'h' },
        { k: 'coldRecall', label: 'Einzelner Schub nach', min: 0, max: 24, step: 0.5, unit: 'h' },
        { k: 'anticipate', label: 'Vorwegnahme', min: 0, max: 1, step: 0.05 },
      ],
    },
    brush: { label: 'Pinsel', min: 1, max: 40, step: 1 },
    // protein share of newly painted food (P:C 2:1 = 67 % is balanced)
    protein: { label: 'Eiweißanteil', min: 0, max: 100, step: 5, unit: '%', only: 'food' },
    speed: { label: 'Tempo', min: 1, max: 8, step: 1, unit: '×' },
    interval: { label: 'Bildabstand', min: 100, max: 4000, step: 100, unit: 'Schritte' },

    // scenario notes (scenarios.js keeps its own lowercase text as fallback)
    scenarios: {
      dish: { note: 'Pilz in der Mitte, Futter ringsum · beobachte, wie er das Futter findet und vernetzt' },
      maze: { note: 'Nakagaki 2000 · der Pilz füllt das Labyrinth und zieht sich auf den kürzesten Weg zwischen den Futterquellen zurück' },
      tokyo: { note: 'Tero 2010 · Städte als Futter, Meer als Wand, Berge als Licht · vergleiche das Netz mit dem Bahnnetz' },
      voronoi: { note: 'Jones & Adamatzky · Abstoßer teilen die Fläche · der Pilz bleibt auf den Mittellinien' },
      trap: { note: 'Reid 2012 · Glucose hinter der Falle zieht den Pilz gegen die Wand · seine Schleimspur zeigt ihm, wo er schon gesucht hat' },
      diet: { note: 'Dussutour 2010 · eiweiß- und zuckerreiches Futter im Wechsel · der Pilz mischt sich seine Kost auf etwa 2 : 1' },
      'diet-carb': { note: 'Kontrolle · nur zuckerreiches Futter · die Kost bleibt einseitig, der Pilz wächst schlechter' },
      rhythm: { note: 'Saigusa 2008 · drei kalte, trockene Phasen im Abstand von 60 min bremsen den Pilz · danach bremst er von selbst, wenn die nächste fällig wäre' },
      bridge: { note: 'Boisseau 2016 · der Weg zum Futter führt über eine Brücke mit Chinin · der Pilz zögert lange' },
      'bridge-trained': { note: 'Boisseau 2016 · derselbe Aufbau, aber der Pilz ist an Chinin gewöhnt · er überquert die Brücke früher' },
      'trap-coated': { note: 'Reid 2012 · dieselbe Falle auf schleimbeschichtetem Agar: das Gedächtnis ist überdeckt, der Pilz irrt länger umher' },
      risk: { note: 'Nakagaki 2007 · Licht über dem direkten Weg schwächt die Röhren · das Netz nimmt den längeren, dunklen Weg' },
      refraction: { note: 'Nakagaki 2007 · die untere Hälfte ist beleuchtet · die Röhre knickt an der Grenze und läuft im Licht kürzer · Regler „Lichtwirkung“ bei den Röhren' },
      memory: { note: 'Kramar & Alim 2021 · fertiges Adernetz · nach 1 h landet ein Futterreiz auf einer Ader, nach 2 h wird er entfernt · bleibt eine Spur im Netz?' },
      'memory-control': { note: 'Kontrolle · dasselbe Netz ohne Reiz' },
      'risk-dark': { note: 'Kontrolle ohne Licht · das Netz zieht sich auf die gerade Verbindung zurück' },
      empty: { note: 'Leere Schale · baue selbst' },
    },

    text: {
      seed: 'Seed',
      reroll: 'Würfeln', rerollTitle: 'Gleiches Szenario, neuer Zufall',
      field: 'Duftfeld zeigen',
      agar: 'Agar statt schwarzem Grund',
      pause: 'Pause', start: 'Start', step: 'Schritt',
      clearSlime: 'Pilz weg', clearAll: 'Alles leer',
      tubeLattice: 'Röhrengitter neu', tubeClear: 'Röhren entfernen',
      secPerStep: '1 Schritt ≈', dish: 'Schale',
      gridNote: 'Pixel pro Zelle · Ändern setzt das Feld neu auf',
      play: 'Pause / Start', settings: 'Einstellungen',
      record: 'Zeitreihe aufnehmen', recording: 'Aufnahme', rerecord: 'Neu aufnehmen',
    },

    // keyboard help: [keys, label]; a key pair is a range
    keys: [
      [['1', '8'], 'Werkzeug'], [['leer'], 'Pause'], [['M'], 'Ansicht'], [['G'], 'Agar (Foto)'], [['T'], 'Modell'],
      [['N'], 'Würfeln'], [['[', ']'], 'Pinsel', 'pair'], [[], 'Rechtsklick radiert'],
    ],

    status: {
      steps: 'T', agents: 'Agenten', body: 'Zellkörper', tubes: 'Röhren', sources: 'Quellen',
      fps: 'FPS', step: 'Schritt', paused: 'pausiert', diet: 'Eiweiß', hungry: 'hungrig',
      stage: { sclerotium: 'Sklerotium', sporangia: 'Sporangien' },
      habit: 'gewöhnt', bitter: ['Chinin', 'Koffein'], cold: 'Kälteschub', expect: 'erwartet Kälte',
    },

    // laboratory measurements (metrics.js), refreshed about once a second. Network measures
    // after Tero et al. 2010: the strong tubes between the food sources against the minimum
    // spanning tree (MST) of the sources
    measures: {
      rows: [
        { k: 'area', label: 'Fläche', unit: 'mm²', digits: 0, title: 'vom Zellkörper jetzt bedeckt' },
        { k: 'explored', label: 'Erkundet', unit: 'mm²', digits: 0, title: 'je von der Schleimspur bedeckt', bio: true },
        { k: 'biomass', label: 'Biomasse', unit: 'Zellen', digits: 0, title: 'Zellkörper und Massevorrat', bio: true },
        { k: 'speed', label: 'Front', unit: 'mm/h', digits: 1, title: 'Wachstum des Radius der erkundeten Fläche', bio: true },
        { k: 'connected', label: 'Verbunden', title: 'Futterquellen in einem zusammenhängenden Röhrennetz', net: true },
        { k: 'length', label: 'Netzlänge', unit: 'mm', digits: 0, title: 'Länge der starken Röhren, parallele Stränge einfach gezählt', net: true },
        { k: 'cost', label: 'Kosten', unit: '× MST', digits: 2, title: 'Netzlänge geteilt durch den minimalen Spannbaum der Quellen', net: true },
        { k: 'detour', label: 'Umweg', unit: '× MST', digits: 2, title: 'mittlerer Weg zwischen zwei Quellen, verglichen mit dem Weg entlang des Spannbaums', net: true },
        { k: 'tolerance', label: 'Ausfallsicherheit', unit: '%', digits: 0, scale: 100, title: 'Anteil der Netzlänge, dessen Ausfall das Netz nicht zerteilt', net: true },
      ],
      none: '–',
      note: 'Netzmaße nach Tero et al. 2010 · Kosten 1 = so kurz wie der Spannbaum · Ausfallsicherheit 0 % = ein Baum, 100 % = jede Röhre hat einen Umweg',
    },

    // ---- article theme ---------------------------------------------------
    // Inline markup in article texts: *italic*, **bold**, [[key]] or [[key1,key2]] = citation
    // (numbered in order of first appearance), {{fn:id}} = footnote marker.
    article: {
      type: 'Simulation',
      labels: {
        abstract: 'Zusammenfassung', methods: 'Methoden', references: 'Literatur',
        notes: 'Anmerkungen', data: 'Daten und Code', fig: 'Abb.', table: 'Tab.',
        model: 'Modell', scenario: 'Szenario', seed: 'Seed', grid: 'Raster', cells: 'Zellen',
        steps: 'Schritte', paused: 'pausiert', sources: 'Quellen', agents: 'Agenten', body: 'Zellkörper',
        symbol: 'Symbol', quantity: 'Größe', value: 'Wert', keys: 'Tastatur',
      },
      scenarios: {
        dish: {
          subject: 'Biophysik',
          title: 'Netzbildung zwischen verteilten Futterquellen',
          abstract: 'Das Plasmodium von *Physarum polycephalum* ist eine einzige vielkernige Zelle ohne Nervensystem. Zwischen Futterquellen bildet es ein Netz aus Röhren, das Transportweg, Materialaufwand und Ausfallsicherheit gegeneinander abwägt.[[tero2010]] In dieser Simulation liegt das Impfstück in der Mitte der Schale, das Futter ist ringsum verteilt. Beobachtet wird, wie der Körper die Quellen findet und zu einem Netz verbindet.',
          caption: 'Netzbildung in der Petrischale',
        },
        maze: {
          subject: 'Verhaltensbiologie',
          title: 'Kürzeste Wege durch ein Labyrinth',
          abstract: 'Nakagaki und Kollegen füllten ein Labyrinth aus Agar mit einem Plasmodium und legten an zwei Ausgängen Futter aus. Der Körper zog sich aus den Sackgassen zurück, bis eine Röhre entlang des kürzesten Weges übrig blieb.[[nakagaki2000]] Hier füllt ein adaptives Röhrennetz das Labyrinth: Röhren mit starkem Fluss werden dicker, die übrigen bilden sich zurück.[[tero2007]]',
          caption: 'Ein Röhrennetz zieht sich auf den kürzesten Weg zurück',
        },
        tokyo: {
          subject: 'Netzwerkbiologie',
          title: 'Ein adaptives Röhrennetz im Vergleich zum Bahnnetz um Tokio',
          abstract: 'Tero et al. legten Futter an die Orte der Städte im Großraum Tokio und bildeten Hindernisse durch Licht nach, das der Schleimpilz meidet. Das entstandene Netz war in Kosten, Transport-Effizienz und Ausfallsicherheit mit dem realen Bahnnetz vergleichbar.[[tero2010]] Die Simulation verwendet ein Röhrenmodell derselben Arbeitsgruppe[[tero2007]]: 27 Städte als Futter, das Meer als Wand, die Berge im Westen als Licht.',
          caption: 'Röhrennetz zwischen 27 Städten um Tokio',
        },
        voronoi: {
          subject: 'Morphogenese',
          title: 'Voronoi-Zerlegung durch abstoßende Reize',
          abstract: 'Abstoßende Reize verformen das Netz eines Schleimpilzes so, dass seine Stränge entlang der Mittellinien zwischen den Reizquellen verlaufen. Jones und Adamatzky nutzten das in einem Agentenmodell, um verallgemeinerte Voronoi-Diagramme anzunähern.[[jonesAdamatzky2015]] In der Simulation teilen Abstoßer die Fläche, und der Körper bleibt auf den Mittellinien.',
          caption: 'Abstoßer zerlegen die Fläche in Voronoi-Zellen',
        },
        trap: {
          subject: 'Verhaltensbiologie',
          title: 'Die eigene Schleimspur als ausgelagertes Gedächtnis',
          abstract: 'Ein wanderndes Plasmodium hinterlässt extrazellulären Schleim und meidet beim Erkunden Boden, der schon damit bedeckt ist. Reid et al. setzten Plasmodien vor eine U-förmige Barriere mit Glucose dahinter: Auf sauberem Agar erreichten 23 von 24 das Futter, auf vorab mit Schleim beschichtetem Agar nur 8 von 24.[[reid2012]] Die Simulation stellt diesen Versuch mit geeichter Zeit und geeichtem Maßstab nach.{{fn:calib}}',
          caption: 'Ausbruch aus einer U-förmigen Falle',
        },
        diet: {
          subject: 'Ernährungsphysiologie',
          title: 'Ein Einzeller mischt sich seine Kost',
          abstract: 'Dussutour et al. boten Plasmodien Futter mit unterschiedlichem Verhältnis von Eiweiß zu Kohlenhydrat an. Die Tiere wuchsen am besten bei etwa 2 : 1 und verteilten sich bei freier Wahl so über die Quellen, dass ihre Kost diesem Verhältnis nahekam.[[dussutour2010]] In der Simulation liegen eiweißreiche (bernsteinfarben) und zuckerreiche Futterstellen (weiß) im Wechsel um das Impfstück.',
          caption: 'Wahl zwischen eiweiß- und zuckerreichem Futter',
        },
        'diet-carb': {
          subject: 'Ernährungsphysiologie',
          title: 'Kontrollversuch: nur zuckerreiches Futter',
          abstract: 'Derselbe Aufbau wie im Diät-Versuch, aber alle Futterstellen sind zuckerreich. Die Kost bleibt einseitig, und das Plasmodium wächst deutlich schlechter.[[dussutour2010]]',
          caption: 'Einseitige Kost',
        },
        risk: {
          subject: 'Biophysik',
          title: 'Der Weg mit dem geringsten Risiko',
          abstract: 'Nakagaki et al. beleuchteten einen Teil eines Agarfeldes, auf dem ein Plasmodium zwei Futterquellen verband. Licht schadet dem Plasmodium; die verbindende Röhre verlief im Licht kürzer, als es der gerade Weg verlangt hätte, und umso kürzer, je heller das Licht war. Das Netz fand den Weg, der das Risiko entlang der Strecke klein hält, auf Kosten eines längeren Weges.[[nakagaki2007]] Hier liegt eine beleuchtete Scheibe auf der geraden Verbindung, etwas aus der Mitte gerückt; im Licht zerfallen die Röhren schneller.[[tero2007]] Die Messwerte zeigen, wie viel länger als der gerade Weg das Netz wird.',
          caption: 'Ein Röhrennetz weicht dem Licht aus',
        },
        refraction: {
          subject: 'Biophysik',
          title: 'Eine Röhre wird an der Lichtgrenze gebrochen',
          abstract: 'Im Versuch von Nakagaki et al. war ein Teil des Feldes beleuchtet, eine Futterquelle lag im Dunkeln, die andere im Licht. Die verbindende Röhre knickte an der Grenze wie ein Lichtstrahl beim Übergang in ein anderes Medium: sie lief im Dunkeln länger und im Licht kürzer, je heller, desto deutlicher.[[nakagaki2007]] Hier ist die untere Hälfte beleuchtet; der Regler „Lichtwirkung“ stellt ein, wie schnell Röhren im Licht zerfallen.[[tero2007]]',
          caption: 'Ein Röhrennetz an einer Lichtgrenze',
        },
        memory: {
          subject: 'Biophysik',
          title: 'Gedächtnis in der Architektur des Adernetzes',
          abstract: 'Kramar und Alim setzten einen Futterreiz auf ein Adernetz von *Physarum*. Ein Signalstoff breitete sich mit dem Plasmastrom aus und weitete die Adern nahe dem Reiz, die übrigen wurden dünner; die Umgestaltung blieb im Netz erhalten, auch als der Reiz verbraucht war.[[kramar2021]] Hier startet die Simulation mit einem fertigen Netz zwischen sieben Futterquellen. Nach 1 h kommt ein Futterreiz auf eine Ader, nach 2 h wird er wieder entfernt; die Kontrolle bekommt keinen.',
          caption: 'Ein fertiges Adernetz mit einem Futterreiz',
        },
        'memory-control': {
          subject: 'Biophysik',
          title: 'Kontrolle: ein fertiges Adernetz ohne Reiz',
          abstract: 'Dasselbe Netz zwischen sieben Futterquellen wie im Gedächtnis-Versuch, aber ohne Futterreiz.[[kramar2021]]',
          caption: 'Ein fertiges Adernetz ohne Reiz',
        },
        'risk-dark': {
          subject: 'Biophysik',
          title: 'Kontrolle: zwei Futterquellen im Dunkeln',
          abstract: 'Derselbe Aufbau wie im Licht-Versuch, aber ohne Beleuchtung. Das Röhrennetz zieht sich auf die gerade Verbindung der beiden Futterquellen zurück; die Kosten liegen nahe beim minimalen Spannbaum.[[nakagaki2007,tero2007]]',
          caption: 'Zwei Futterquellen im Dunkeln',
        },
        rhythm: {
          subject: 'Biophysik',
          title: 'Ein Einzeller nimmt periodische Ereignisse vorweg',
          abstract: 'Saigusa et al. ließen Plasmodien in einer schmalen Agarbahn wandern und machten die Luft dreimal im Abstand von 60 min für 10 min kühler und trockener. Die Plasmodien wurden bei jeder Phase langsamer, und danach auch ohne Reiz zu der Zeit, zu der die nächste Phase fällig gewesen wäre. Eine einzelne Phase Stunden später rief die Verlangsamung erneut hervor.[[saigusa2008]] In der Simulation kommen die Phasen nach 1, 2 und 3 h; die Kurve der Aktivität zeigt die spontane Verlangsamung nach 4 h.',
          caption: 'Plasmodium in einer Bahn mit drei Kälteschüben',
        },
        bridge: {
          subject: 'Verhaltensbiologie',
          title: 'Gewöhnung an einen Bitterstoff ohne Nervensystem',
          abstract: 'Boisseau et al. ließen Plasmodien täglich über eine Agarbrücke mit Chinin oder Koffein zu Futter kriechen. Anfangs zögerten sie lange, nach einigen Tagen überquerten sie die Brücke so schnell wie Tiere ohne Bitterstoff; die Gewöhnung galt nur für den geübten Stoff und verschwand nach einigen Tagen Pause.[[boisseau2016]] Das Gedächtnis ist der aufgenommene Stoff selbst.[[boussard2019]] Hier startet ein ungewöhntes Plasmodium in einem Kasten, dessen einziger Ausgang die Brücke mit Chinin ist.',
          caption: 'Ungewöhntes Plasmodium vor einer Brücke mit Chinin',
        },
        'bridge-trained': {
          subject: 'Verhaltensbiologie',
          title: 'Ein gewöhntes Plasmodium überquert die Brücke früher',
          abstract: 'Derselbe Aufbau wie im Brücken-Versuch, aber das Plasmodium trägt schon Chinin in sich, wie nach einigen Tagen Übung. Es überquert die Brücke etwa so schnell wie ohne Bitterstoff. Eine Brücke mit Koffein würde es dagegen meiden wie ein ungewöhntes.[[boisseau2016]]',
          caption: 'An Chinin gewöhntes Plasmodium',
        },
        'trap-coated': {
          subject: 'Verhaltensbiologie',
          title: 'Kontrollversuch: U-Falle auf schleimbedecktem Agar',
          abstract: 'Derselbe Aufbau wie im Fallen-Versuch, aber der Agar ist vorab vollständig mit Schleim bedeckt. Damit fehlt dem Plasmodium der Hinweis, wo es schon gesucht hat. Bei Reid et al. erreichten unter dieser Bedingung nur 8 von 24 Plasmodien das Futter.[[reid2012]]{{fn:calib}}',
          caption: 'U-Falle auf schleimbedecktem Agar',
        },
        empty: {
          subject: 'Methoden',
          title: 'Freier Versuchsaufbau',
          abstract: 'Eine leere Schale. Impfstücke, Futter, Barrieren, Abstoßer und Gift werden mit den Werkzeugen selbst gesetzt (siehe Methoden).',
          caption: 'Freier Versuchsaufbau',
        },
      },
      models: {
        plasmodium: 'Das Modell Plasmodium koppelt Agenten und Röhrennetz und ergänzt eigene Regeln: Die Front meidet die eigene Schleimspur,[[reid2012]] Wachstum und Futter bilanzieren einen gemeinsamen Massevorrat, und der hintere Körper wird auf altem Schleim abgebaut, sodass der Körper wandert. Der Körper pumpt selbst: Eine peristaltische Kontraktionswelle mit der Periode *T* und einer Wellenlänge von etwa einer Körperlänge treibt eine Pendelströmung durch das Netz, auf Futter kontrahiert er stärker.[[alim2013]] Die Adern passen ihre Dicke dem mittleren Fluss an, aber mit einer Verzögerung *τ* von etwa zwei Minuten.[[marbach2023]] Futter unter dem Körper setzt einen Stoff frei, der die Röhrenwände weich macht; die Pendelströmung trägt ihn entlang der Adern, und Adern mit mehr davon weiten sich auf Kosten der übrigen, sodass sich die Dickenordnung des Netzes um das Futter herum neu ordnet.[[alim2017]][[kramar2021]] Ein dauerhaftes Gedächtnis nach dem Reiz bildet das Modell noch nicht ab. Nährstoffe tragen nur Adern, die mit Futter verbunden sind. Futter hat einen Eiweißanteil; der Körper wächst am besten bei Eiweiß zu Kohlenhydrat 2 : 1 und nimmt von dem Futter mehr auf, dessen Nährstoff seiner Kost gerade fehlt.[[dussutour2010]] Bitterstoffe wie Chinin und Koffein meidet er bei Berührung. Er nimmt sie aber auf, und was er im Inneren trägt, dämpft die Abneigung gegen genau diesen Stoff;[[boisseau2016]][[boussard2019]] der Stoff verteilt sich mit der Plasmaströmung im Körper und geht beim Verschmelzen auf den anderen Teil über.[[vogel2016]] Der Körper bleibt ein Stück: Bewegung und Abbau dürfen ihn nicht zerschneiden, nur Schleifen ohne versorgende Ader reißen.[[tero2010]] Wärme beschleunigt alles, was der Körper tut, Kälte und trockene Luft bremsen es.{{fn:env}} Trocknet die Schale aus, wird es kalt oder hungert der Körper lange im Dunkeln, verhärtet er zu einem ruhenden Sklerotium, das bei feuchter, milder Luft wieder erwacht. Hat er lange gehungert und fällt dann Licht auf ihn, bildet er unumkehrbar gestielte Sporangien.[[daniel1962]] Kommen kalte, trockene Phasen in festem Abstand, lernt er den Takt: Eine Bank von Oszillatoren mit Perioden von 40 bis 90 min wird bei jeder Phase zurückgesetzt, die passenden werden verstärkt, und zur Zeit der nächsten erwarteten Phase bremst er von selbst; eine einzelne Phase Stunden später ruft den Takt wieder auf.[[saigusa2008]] Uhr und Maßstab sind auf eine Wanderungsgeschwindigkeit von etwa 1,5 cm/h geeicht.[[alim2018]]{{fn:calib}}{{fn:pheno}}',
        agents: 'Agentenmodell nach Jones[[jones2010]]: Jeder Agent tastet mit drei Sensoren die Spur vor sich ab, dreht sich zum stärksten Reiz, bewegt sich und legt Spur ab. Je nach Umgebung vermehren sich Agenten oder sterben.{{fn:pheno}}',
        tubes: 'Röhrenmodell nach Tero et al.[[tero2007]]: Auf einem Gitter fließt Protoplasma nach den Kirchhoffschen Regeln zwischen den Futterquellen. Die Leitfähigkeit einer Röhre wächst mit dem Fluss durch sie (Exponent *μ*) und zerfällt sonst (Rate *γ*); der Gesamtfluss ist *I*₀.{{fn:pheno}}',
        combined: 'Kopplung beider Modelle: Agenten erkunden die Fläche,[[jones2010]] das Röhrennetz optimiert den Transport zwischen den erreichten Quellen[[tero2007]] und lenkt die Agenten zurück auf die Röhren.{{fn:pheno}}',
      },
      // what each view shows, per shader
      views: {
        pixel: 'Rohdaten, jede Zelle einzeln',
        body: 'Dunkelfeld-Darstellung der geglätteten Körperdichte',
        gloss: 'Dunkelfeld-Darstellung, beleuchtetes Höhenfeld aus der Körperdichte',
        schema: 'Schema: Körperdichte als Raster, Röhren als Linien',
        photo: 'Fotografische Darstellung: beleuchtetes Höhenfeld, Farbe nach Dicke; Feinstruktur (Adern, Saum, Haferflocken) prozedural ergänzt, nicht simuliert',
      },
      ground: { velvet: 'Grund schwarz', agar: 'Grund Agar' },
      // what the legend says for each kind of cell present in the dish
      legend: {
        slime: 'gelb: Plasmodium', food: 'weiß: Futter', wall: 'grau: Barriere',
        repel: 'blau: Abstoßer (wirkt wie Licht)', poison: 'rot: Gift', mucus: 'matter Schleier: Schleimspur',
        field: 'Hof: Duftfeld', signal: 'hell leuchtend: Signalstoff in den Adern', quinine: 'violett: Agar mit Chinin', caffeine: 'braun: Agar mit Koffein',
      },
      legendSchema: {
        slime: 'Rasterfläche: Plasmodium', tubes: 'schwarze Linien: Röhren', food: 'schwarze Scheiben: Futter',
        wall: 'schraffiert: Barriere', repel: 'blau gestrichelt: Abstoßer (wirkt wie Licht)', poison: 'rot umrandet: Gift',
        mucus: 'grauer Ton: Schleimspur', field: 'Höhenlinien: Duftfeld, eine Linie je Verdopplung',
        signal: 'rote Linien: Adern mit Signalstoff', quinine: 'violett punktiert: Agar mit Chinin', caffeine: 'braun punktiert: Agar mit Koffein',
      },
      // the photo view draws food as oat flakes and colours the body by thickness
      legendPhoto: {
        slime: 'hellgrün bis orange: Plasmodium, nach Dicke', food: 'hell, faserig: Futter (Haferflocken)',
      },
      north: 'N',
      figures: {
        seriesTitle: 'Zeitreihe',
        seriesEmpty: 'Noch keine Aufnahme. „Zeitreihe aufnehmen“ (Methoden, Auswertung) hält sechs Bilder in festem Abstand fest.',
        seriesText: 'Zustand nach {times}. Darstellung wie in Abb. 1.',
        chartTitle: 'Verlauf der Messgrößen',
        chartSample: 'Abtastung alle {n} Schritte.',
        chartTimeH: 'Zeit in Stunden (Modell Plasmodium, geeicht).',
        chartTimeSteps: 'Zeit in Simulationsschritten.',
        chartEmpty: 'Noch keine Messwerte.',
        series: {
          body: 'Größe des Zellkörpers (belegte Zellen)', agents: 'Anzahl der Agenten',
          sources: 'Futterquellen im Netz', reserve: 'Massevorrat (in Zellen)',
          diet: 'Eiweißanteil der Kost (%)',
          habit: 'Gewöhnung an Chinin (%)',
          activity: 'Aktivität (%)',
          signal: 'Signalstoff in den Adern (Mittel, %)',
          length: 'Länge des Röhrennetzes (mm)',
          tolerance: 'Ausfallsicherheit des Netzes (%)',
        },
        short: { body: 'Zellkörper', agents: 'Agenten', sources: 'Quellen', reserve: 'Vorrat', diet: 'Eiweiß', habit: 'Gewöhnung', activity: 'Aktivität', signal: 'Signal', length: 'Netzlänge', tolerance: 'Ausfallsich.' },
        axis: { hours: 'Zeit (h)', steps: 'Schritte' },
        table: 'Daten als Tabelle', csv: 'CSV herunterladen', time: 'Zeit', step: 'Schritt',
        // extra CSV columns: the laboratory measurements (metrics.js); empty where not defined
        csvMeasures: {
          area: 'flaeche_mm2', explored: 'erkundet_mm2', biomass: 'biomasse_zellen', speed: 'front_mm_pro_h',
          connected: 'quellen_verbunden', sources: 'quellen', length: 'netzlaenge_mm',
          cost: 'kosten_x_mst', detour: 'umweg_x_mst', tolerance: 'ausfallsicherheit',
        },
      },
      scale: { calibrated: 'Maßstabsbalken: {len}.', none: 'Ohne physikalischen Maßstab; Zeit in Simulationsschritten.' },
      tables: {
        agents: 'Parameter des Agentenmodells[[jones2010]]',
        tubes: 'Parameter des Röhrenmodells[[tero2007]]',
        bio: 'Parameter des Plasmodiums',
        env: 'Umwelt und Lebenszyklus',
      },
      footnotes: {
        calib: 'Zeit und Maßstab sind nur im Modell Plasmodium physikalisch geeicht: Schalenbreite {dish}, bei diesem Raster entspricht ein Schritt etwa {sec}. Bewegung, Wachstum und Rückbau laufen pro Schritt; Zerfall, Ablage, Aufnahme, Grundumsatz, Röhrenanpassung und Diffusion sind Raten pro Sekunde bzw. Konstanten in mm²/s. Ihre Werte in den Tabellen gelten pro Schritt des Eichrasters (389 Zellen Schalenbreite, etwa 0,36 mm und 4,05 s je Schritt) und werden für andere Raster umgerechnet. Die übrigen Modelle zählen Simulationsschritte.',
        env: 'Die Temperatur wirkt mit einem Faktor *Q*₁₀ je 10 °C auf alle Raten; der Wert 2,5 ist aus der Pulsperiode geschätzt (über 10 min bei 1 °C, 1–2 min bei 22 °C). Hitzestress über 30 °C, die Wirkung trockener Luft und die Dauer bis zum Sklerotium sind Annahmen.',
        pheno: 'Die Modelle sind phänomenologisch. Kontinuumsmechanik (Gel-Sol-Übergang, Calcium, Aktomyosin) wird nicht simuliert.',
      },
      data: 'Jeder Lauf ist über Szenario und Seed reproduzierbar; dieser Lauf hat die Adresse {hash}. Biologische Grundlagen und Messwerte: SCIENCE.md; Röhrenmodell: TUBES.md.',
      // table symbols (paper only); Jones 2010 notation for the agent parameters
      notation: { sa: 'SA', ra: 'RA', so: 'SO', ss: 'SS', dep: 'depT', tdt: 'Δ*t*' },
    },

    // Nature reference style: up to five authors, otherwise first author et al.
    refs: {
      reid2012: { authors: ['Reid, C. R.', 'Latty, T.', 'Dussutour, A.', 'Beekman, M.'], title: 'Slime mold uses an externalized spatial “memory” to navigate in complex environments', journal: 'Proc. Natl Acad. Sci. USA', volume: '109', pages: '17490–17494', year: 2012, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3491460' },
      alim2013: { authors: ['Alim, K.', 'Amselem, G.', 'Peaudecerf, F.', 'Brenner, M. P.', 'Pringle, A.'], title: 'Random network peristalsis in *Physarum polycephalum* organizes fluid flows across an individual', journal: 'Proc. Natl Acad. Sci. USA', volume: '110', pages: '13306–13311', year: 2013, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3746869' },
      alim2017: { authors: ['Alim, K.', 'Andrew, N.', 'Pringle, A.', 'Brenner, M. P.'], title: 'Mechanism of signal propagation in *Physarum polycephalum*', journal: 'Proc. Natl Acad. Sci. USA', volume: '114', pages: '5136–5141', year: 2017, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5441820' },
      alim2018: { authors: ['Alim, K.'], title: 'Fluid flows shaping organism morphology', journal: 'Phil. Trans. R. Soc. B', volume: '373', pages: '20170112', year: 2018, url: 'https://doi.org/10.1098/rstb.2017.0112' },
      kramar2021: { authors: ['Kramar, M.', 'Alim, K.'], title: 'Encoding memory in tube diameter hierarchy of living flow network', journal: 'Proc. Natl Acad. Sci. USA', volume: '118', pages: 'e2007815118', year: 2021, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7958412' },
      marbach2023: { authors: ['Marbach, S.', 'Ziethen, N.', 'Bastin, L.', 'Bäuerle, F. K.', 'Alim, K.'], title: 'Vein fate determined by flow-based but time-delayed integration of network architecture', journal: 'eLife', volume: '12', pages: 'e78100', year: 2023, url: 'https://doi.org/10.7554/eLife.78100' },
      dussutour2010: { authors: ['Dussutour, A.', 'Latty, T.', 'Beekman, M.', 'Simpson, S. J.'], title: 'Amoeboid organism solves complex nutritional challenges', journal: 'Proc. Natl Acad. Sci. USA', volume: '107', pages: '4607–4611', year: 2010, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2842061' },
      saigusa2008: { authors: ['Saigusa, T.', 'Tero, A.', 'Nakagaki, T.', 'Kuramoto, Y.'], title: 'Amoebae anticipate periodic events', journal: 'Phys. Rev. Lett.', volume: '100', pages: '018101', year: 2008, url: 'https://eprints.lib.hokudai.ac.jp/repo/huscap/all/33004/PhysRevLett_100_018101.pdf' },
      boisseau2016: { authors: ['Boisseau, R. P.', 'Vogel, D.', 'Dussutour, A.'], title: 'Habituation in non-neural organisms: evidence from slime moulds', journal: 'Proc. R. Soc. B', volume: '283', pages: '20160446', year: 2016, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4855389' },
      vogel2016: { authors: ['Vogel, D.', 'Dussutour, A.'], title: 'Direct transfer of learned behaviour via cell fusion in non-neural organisms', journal: 'Proc. R. Soc. B', volume: '283', pages: '20162382', year: 2016 },
      latty2011: { authors: ['Latty, T.', 'Beekman, M.'], title: 'Speed–accuracy trade-offs during foraging decisions in the acellular slime mould *Physarum polycephalum*', journal: 'Proc. R. Soc. B', volume: '278', pages: '539–545', year: 2011, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3025689' },
      tero2010: { authors: ['Tero, A.', 'Takagi, S.', 'Saigusa, T.', 'Ito, K.', 'Bebber, D. P.', 'Fricker, M. D.', 'Yumiki, K.', 'Kobayashi, R.', 'Nakagaki, T.'], title: 'Rules for biologically inspired adaptive network design', journal: 'Science', volume: '327', pages: '439–442', year: 2010, url: 'https://pubmed.ncbi.nlm.nih.gov/20093467/' },
      tero2007: { authors: ['Tero, A.', 'Kobayashi, R.', 'Nakagaki, T.'], title: 'A mathematical model for adaptive transport network in path finding by true slime mold', journal: 'J. Theor. Biol.', volume: '244', pages: '553–564', year: 2007, url: 'https://www.iasi.cnr.it/~vbonifaci/semcn/Tero2007.pdf' },
      nakagaki2000: { authors: ['Nakagaki, T.', 'Yamada, H.', 'Tóth, Á.'], title: 'Maze-solving by an amoeboid organism', journal: 'Nature', volume: '407', pages: '470', year: 2000, url: 'https://ui.adsabs.harvard.edu/abs/2000Natur.407..470N/abstract' },
      nakagaki2007: { authors: ['Nakagaki, T.', 'Iima, M.', 'Ueda, T.', 'Nishiura, Y.', 'Saigusa, T.', 'Tero, A.', 'Kobayashi, R.', 'Showalter, K.'], title: 'Minimum-risk path finding by an adaptive amoebal network', journal: 'Phys. Rev. Lett.', volume: '99', pages: '068104', year: 2007, url: 'https://doi.org/10.1103/PhysRevLett.99.068104' },
      jones2010: { authors: ['Jones, J.'], title: 'Characteristics of pattern formation and evolution in approximations of *Physarum* transport networks', journal: 'Artif. Life', volume: '16', pages: '127–153', year: 2010, url: 'https://uwe-repository.worktribe.com/output/980579' },
      jonesAdamatzky2015: { authors: ['Jones, J.', 'Adamatzky, A.'], title: 'Slime mould inspired generalised Voronoi diagrams with repulsive fields', preprint: 'https://arxiv.org/abs/1503.06973', year: 2015 },
      boussard2019: { authors: ['Boussard, A.', 'Delescluse, J.', 'Pérez-Escudero, A.', 'Dussutour, A.'], title: 'Memory inception and preservation in slime moulds: the quest for a common mechanism', journal: 'Phil. Trans. R. Soc. B', volume: '374', pages: '20180368', year: 2019, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6553583' },
      daniel1962: { authors: ['Daniel, J. W.', 'Rusch, H. P.'], title: 'Method for inducing sporulation of pure cultures of the myxomycete *Physarum polycephalum*', journal: 'J. Bacteriol.', volume: '83', pages: '234–240', year: 1962, url: 'https://doi.org/10.1128/jb.83.2.234-240.1962' },
    },
  };

  // table notation (article theme) travels with the parameter definition
  for (const g in C.params) for (const d of C.params[g]) if (C.article.notation[d.k]) d.notation = C.article.notation[d.k];

  global.PhysarumContent = C;
})(typeof window !== 'undefined' ? window : globalThis);
