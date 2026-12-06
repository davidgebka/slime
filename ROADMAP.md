# Roadmap und Arbeitsstand

Stand: Dezember 2026. Biologie und Quellen stehen in [SCIENCE.md](SCIENCE.md), das Röhrenmodell
in [TUBES.md](TUBES.md), die Oberfläche in [THEMES.md](THEMES.md).

## Kurzfassung

| Phase | Inhalt | Stand |
|---|---|---|
| 1 | Maßstab, Uhr, Schleimspur als Gedächtnis, U-Falle | **fertig**, auf `main` |
| – | Darstellungen „Labor“ und „Artikel“ (Theme-Schicht) | **fertig**, auf `main`, siehe THEMES.md |
| 2 | Peristaltik, Pendelströmung, verzögerte Aderanpassung, Puls, ein Körper | **fertig**, auf `main` |
| 3 | zwei Nährstoffe (Protein:Kohlenhydrat), Feuchte/Temperatur, Lebenszyklus, Bitterstoff mit Gewöhnung, Vorwegnahme | **3a Nährstoffe** (SCIENCE.md 3.3) auf `main`; **3b Umwelt und Lebenszyklus** (3.4) auf `main`; **3c Bitterstoffe und Gewöhnung** (3.5) und **3d Vorwegnahme** (3.6) auf dem Entwicklungszweig: Phase 3 fertig |
| 4 | Signalstoff, der mit dem Strom wandert, und Gedächtnis in den Röhrendicken | **fertig** auf dem Entwicklungszweig (SCIENCE.md 3.7): Signal und Prägung ja, dauerhaftes Gedächtnis nach dem Reiz noch nicht |
| 5+6 | Laborpanel mit Messwerten und Netzkennzahlen, Versuchs-Szenarien, Doku | **fertig** auf dem Entwicklungszweig (SCIENCE.md 3.8, [EXPERIMENTS.md](EXPERIMENTS.md)): Messwerte-Panel, Netzmaße nach Tero 2010, Szenario Licht nach Nakagaki 2007 |

Zweige: `main` = Phasen 1–3 plus Theme-Schicht (über GitHub Pages online).
`claude/slime-mold-simulation-oubx0n` = zusätzlich Phasen 5 und 6.

Hinweis zu den Tests: `test/run.js` setzt jetzt auch den Zufall von `sim.js` fest
(`setSeed(12345)`). Vorher liefen die Tests ohne Szenario mit echtem Zufall, und der Test
„combined“ schlug gelegentlich fehl.

### Theme-Schicht (auf main)

Die Oberfläche ist in Inhalt, Markup und Darstellung getrennt (Einzelheiten in
[THEMES.md](THEMES.md)). Für die weitere Arbeit gilt:

- Alle Texte und Parameterdefinitionen stehen in `content.js` (normale Schreibweise; das
  Labor-Theme setzt per CSS klein). Neue Regler des Plasmodiums gehören nach `C.params.bio`,
  mit `label`, `unit` und `symbol`, wo es ein echtes gibt; sie erscheinen in beiden
  Darstellungen und in Tab. 2 des Artikels.
- `ui.js` baut das Bedienfeld; kein Markup in `index.html` oder `main.js` schreiben.
- Neue biologische Regeln bekommen eine Zeile in `C.article.models.plasmodium` mit Zitat
  (`[[schlüssel]]`); neue Quellen kommen nach `refs` (Nature-Format).
- Neue Messgrößen (Phase 5) kommen nach `figures.js` (`keys()`, `sample()`), Beschriftungen nach
  `C.article.figures.series`/`short`.
- Nach Änderungen am Bild beide Darstellungen prüfen (Adresse mit `~paper`).

## Phase 1 (fertig, auf main)

Neues Modell **Plasmodium** neben Agenten, Röhren und Kombi (baut auf Kombi auf). Einzelheiten
und Messwerte in SCIENCE.md, Abschnitt 3.1.

- `sim.js`
  - Schleimfilm `mucus` (0…1, Halbwertszeit `mucusHalfLife` 48 h), die Front meidet ihn
    (`mucusW`, `mucusGrowth`) – `slimeTrail()`
  - Barrieren: `chemOpen` – Wand für den Pilz, Duftstoffe diffundieren darunter durch
  - Massenbilanz: gemeinsamer Vorrat `reserve`; Wachstum kostet 1, Futter bringt
    `eat·foodYield`, Rückbau gibt `recycle` zurück, `metab` verbraucht; gestaute Masse drückt
    am Rand nach außen (`pressure`) – `extend()`, `die()`
  - Rückbau des hinteren Teils auf altem Schleim (`turnover`, `starve`), „satt“ nur bei echtem
    Futterkontakt (`touchesFood()`), Zusammenhalt (`cohesion`), logarithmische Duftwahrnehmung
    (`chemLog`)
  - Maßstab: `dishMM` 140 mm Schalenbreite, `secPerStep` 2,7 s bei 0,24 mm/Zelle (kalibriert
    auf eine Front von etwa 1,5 cm/h); Getter `mmPerCell`, `secPerStep`, `seconds`, `coupled`
- `scenarios.js`: `barrier()`, Szenarien **U-Falle** und **U-Falle +** (auf Hochkant-Schirmen
  breiter)
- `render.js`: Schleimfilm als matte Tönung des Agars
- `main.js` / `index.html` / `style.css`: Modellknöpfe als 2×2-Raster, Bereich „Biologie“
  mit Reglern, Uhr in der Statuszeile, 1-cm-Maßstabsbalken, Hinweis oben rechts
- `test/run.js`: Barrieren-Test, U-Fallen-Test (sauber entkommt, beschichtet nicht, lebt aber)

## Phase 2 (fertig, auf main)

### Was gebaut ist

- **Pumpströmung** (`tubes.js`, `pumpSources()`): Jeder bedeckte Knoten ändert sein Volumen
  als A·sin(ωt − φ), φ = k·u entlang der Körperachse (vom alten Schleim zur frischen Front),
  Wellenlänge = Körperlänge (Alim et al. 2013). Das System ist linear: zwei Lösungen
  (cos- und sin-Anteil, Felder `pc`/`ps`) geben die ganze Schwingung; das mittlere
  Flussquadrat (Amplitude²/2) geht in die Aderanpassung ein, zusammen mit dem Tero-Futterfluss.
  Knoten auf Futter kontrahieren stärker (`foodPump`), dadurch entstehen auch mit nur einer
  Futterquelle Adern zum Futter.
- **Volumenerhaltung pro Netzteil** (`zeroMeanPerPiece()`): Ohne das läuft der Druck in einem
  Teil mit Netto-Quelle davon und der Löser konvergiert nicht.
- **Verzögerte Anpassung** (Marbach et al. 2023): Die Scherung wird mit `shearDelay` 120 s
  tiefpassgefiltert (Feld `F`), bevor sie die Aderdicke ändert.
- **Löser schneller**: winzige Leitwerte (Bedeckung < 1 %) werden 0, nur Zeilen mit leitenden
  Kanten werden gerechnet (`lo`/`hi`), pro Update wird nur eins der beiden Pumpfelder
  verfeinert (abwechselnd, warmgestartet). Etwa 24 → 6,7 ms pro Update bei 584×430.
- **Adern nähren nur mit Futteranschluss** (`nodeFed`): Pumpen bewegt Protoplasma, keine
  Nährstoffe. Ohne diese Regel wurde der Körper in der Falle zu einem nie abgebauten Faden.
- **Ein Körper** (`sim.js`, `cuts()`, Yokoi-Zusammenhangszahl): Bewegen und Rückbau dürfen den
  Körper nicht zerschneiden. Schleifen ohne futterverbundene Ader dürfen reißen (`tear`,
  `closesLoop()`), Brücken nur, wenn beide Hälften ≥ `split`·n bleiben. Fadenenden auf altem
  Schleim werden schneller eingezogen (`tipRetract`).
- **Puls im Bild** (`render.js`, `waveUniforms()`): Die Kontraktionswelle moduliert Adern und
  Körper (Pixel, Körper, Glanz und die Dunkelfeld-Ansichten; das Schema im Artikel bleibt still);
  bei hohem Tempo wird sie ausgeblendet, damit nichts flackert.
- Neue Parameter (Standardwerte in `sim.js`): `pump` 1, `foodPump` 3, `pulsePeriod` 90 s,
  `waveLen` 1, `shearDelay` 120 s, `pressure` 0,3, `whole` 1, `wholeMove` 0, `split` 0,
  `tipRetract` 8, `tear` 0,05.

Ergebnis: In der Petrischale (großes Impfstück) bildet das Plasmodium ein zusammenhängendes
Adernetz zwischen den Futterquellen, mit Schleifen, das sich über die Zeit umbaut – deutlich
näher an echten Aufnahmen als vorher (dort ein Klumpen pro Futterquelle).

### Entscheidung: Zusammenhalt gegen U-Falle

Die strenge Zusammenhalt-Regel (`whole: 1`, `wholeMove: 0`, `split: 0`) hält den Körper beim
Bewegen und beim Abbau in einem Stück. Nur so bleibt das Netz in der Petrischale verbunden. Die
U-Falle verlässt der Körper damit langsamer, aber sicher: 6/6 nach 16–33 h, beschichtet 0/6
bis 34 h (Reid beobachtete 120 h). Der Fallen-Test prüft deshalb bis 30 000 Schritte.

Gemessene Alternativen (je 6 Seeds Falle bis 12 000 Schritte, 3 Seeds Schale):

| Einstellung | Falle sauber | beschichtet | Schale (Teile) |
|---|---|---|---|
| streng (gewählt) | 0/6 bis 12 000, **6/6 bis 30 000** | **0/6** | **1, 1, 1** |
| `split: 0.35` (Teilen in große Hälften) | 0–2/6 | 0/6 | 3, 3, 3 |
| `wholeMove: -2` (beim Bewegen nur Adern und Futternetz halten) | 6/6 | 0/6 | 4–5 |
| `whole: 2` / `whole: 3` (nur Futternetz / nur Adern halten) | 6/6 | 0/6 | 3–6 |

Die Varianten bleiben als Parameter erhalten (`holds()`, `holdsMove()` in `sim.js`).

### Noch offen (kann später kommen)

- Plasmaströmung als sichtbare Körnchen, die in den Adern hin und her laufen.
- Rechenzeit: ein Schritt kostet in der Petrischale etwa 6–8 ms (Röhren etwa 3 ms pro Schritt).
- Auf dem Handy (kleines Raster) wächst das Netz langsamer und erreicht in gleicher Zeit
  weniger Quellen.
- Die Falle braucht mit einem Stück Körper bis 33 h; eine Regel, die den Körper beim Zug in
  zwei Richtungen teilt, ohne das Schalennetz zu zerlegen, wäre biologisch interessant.

## Phasen 4–6

Phase 3 ist fertig (SCIENCE.md 3.3–3.6). Noch offen daraus: der Wachstumseinbruch bei sehr
viel Zucker, Hitzetod, tägliches Gewöhnungstraining über Tage als Szenario.

- **4 – Signal und Gedächtnis**: umgesetzt (SCIENCE.md 3.7). Offen: ein ruhendes Netz, in
  dem die Prägung nach dem Reiz dauerhaft bleibt (heute nach etwa 1 h verschwunden); ein Szenario, das mit einem fertigen Netz
  startet (heute: Futter in der Petrischale auf eine Ader setzen).
- **5 – Laborpanel**: umgesetzt (SCIENCE.md 3.8). Messwerte im Panel; Netzlänge und
  Ausfallsicherheit als Verlauf in Abb. 3; alle Messwerte in der CSV.
- **6 – Versuchs-Szenarien**: umgesetzt. Diät, Kälterhythmus und Brücke gab es schon. Neu sind
  Licht und Lichtgrenze nach Nakagaki 2007 und Gedächtnis nach Kramar & Alim 2021, dazu das
  Gewöhnungstraining über Tage als Skript. Jeder Versuch steht in
  [EXPERIMENTS.md](EXPERIMENTS.md) mit Vorbild, Aufbau, Ergebnis und Abweichungen.
- **Noch offen:**
  - Ein Gedächtnis, das nach dem Reiz bleibt. Dafür müssten ausgedünnte Adern endgültig
    verschwinden.
  - Die volle Rückkehr der Abneigung nach 2 Tagen Pause bei gleichzeitigem Aufbau über Tage.
  - Ein Brechungsgesetz mit gemessenen Risiken.

## Überarbeitung nach dem Review (REVIEW.md, Prio 1)

- **Physikalische Zeit (M1):** Im Modell Plasmodium sind Raten jetzt Raten pro Sekunde,
  Diffusion ist eine Konstante in mm²/s, die Sensordistanz eine Länge. Die Werte gelten pro
  Schritt des Eichrasters 389×287 und werden umgerechnet (SCIENCE.md 3.9). Auf dem Eichraster
  bleibt alles bitgleich. Die Konvergenz über drei Raster ist deutlich besser, aber nicht
  vollständig.
- **Entstanden oder eingebaut (M2):** Jeder Versuch in EXPERIMENTS.md ist eingeordnet.
- **Röhrenvolumen (M5.3):** `shareVolume()` misst √D·L statt ΣD. Die Tabellen sind neu
  gemessen (SCIENCE.md 3.7, EXPERIMENTS.md „Gedächtnis“).
- **Röhrenzeit und Volumen (M5):** τ_D = 15 min, Volumen begrenzt; der Gedächtnis-Versuch zeigt
  eine Spur bis 2 h nach dem Reiz (SCIENCE.md 3.10).
- **Statistik (M4):** `tools/stats.js`, 149 Läufe mit 20–24 Seeds, Rohdaten in `data/`
  (SCIENCE.md 3.11). `ONLY=<regex> node test/run.js` führt einzelne Tests aus.
- **Offen aus dem Review:** Sensitivitätsanalyse (M3), Pumpe (M6), Netzmaße exakt nach Tero (M7),
  Löser-Konvergenz (M8), ein Gedächtnis über viele Stunden. Für M1 außerdem: Nachbarschaften der
  Körperregeln in mm.

## Werkzeuge zum Weitermachen

Alle Skripte laufen mit `node` ohne Abhängigkeiten, aus dem Repo-Verzeichnis. Parameter lassen
sich als `name=wert` anhängen und überschreiben die Standardwerte.

| Skript | Zweck | Beispiel |
|---|---|---|
| `tools/trap.js` | Fallen-Versuch über 6 Seeds, gibt den Schritt aus, in dem das Futter erreicht wird (— = nie) | `GW=389 GH=287 node tools/trap.js trap 12000 whole=2` |
| `tools/dishnet.js` | Petrischale mit großem Impfstück, 3 Seeds: Agenten, Anzahl Körperteile, Aderzellen, erreichte Quellen | `node tools/dishnet.js split=0` |
| `tools/view.js` | ASCII-Ansicht eines Szenarios im Verlauf (Körper, Adern, Wände, Futter) | `N=9000 E=3000 GW=389 GH=287 node tools/view.js trap` |
| `tools/life.js` | Körpergröße und Vorrat über die Zeit | `node tools/life.js trap-coated 389 287 8000` |
| `tools/convergence.js` | dasselbe Szenario auf drei Rastern, Vergleich in mm², mm und s (SCIENCE.md 3.9) | `node tools/convergence.js dish 6 3` |
| `tools/stats.js` | Versuche über viele Seeds mit Statistik (SCIENCE.md 3.11) | `node tools/stats.js jobs trap 24 \| xargs -P 4 -I{} sh -c "{} >> data/stats.jsonl"` |
| `tools/memory.js` | Röhrenvolumen um einen Futterreiz, mit und ohne Signal (SCIENCE.md 3.7) | `node tools/memory.js stimulus 3` |
| `tools/training.js` | Gewöhnungstraining über Tage auf der Chinin-Brücke (Tage, Pausentage, `stay` = Stunden pro Tag) | `node tools/training.js 6 2 stay=8 seed=4` |

Ein Fallen-Lauf über 6 Seeds dauert bei 389×287 und 12 000 Schritten etwa 2–3 Minuten.
`node test/run.js` dauert etwa 3 Minuten (der Fallen-Test allein etwa 1 Minute); auf einer
langsamen Maschine (Cloud-Container mit 4 Kernen) waren es 19 Minuten.

Bildschirmfotos im Browser: Playwright mit Chromium und SwiftShader
(`--use-gl=angle --use-angle=swiftshader`), Seite `index.html#trap-1`, über `window.app.sim`
lässt sich die Simulation vorspulen (`for (...) app.sim.step()`).
