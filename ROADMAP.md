# Roadmap und Arbeitsstand

Stand: Dezember 2026. Entwicklung pausiert. Dieses Dokument hält fest, was gebaut ist, was
offen ist und wie es weitergeht. Biologie und Quellen stehen in [SCIENCE.md](SCIENCE.md),
das Röhrenmodell in [TUBES.md](TUBES.md).

## Kurzfassung

| Phase | Inhalt | Stand |
|---|---|---|
| 1 | Maßstab, Uhr, Schleimspur als Gedächtnis, U-Falle | **fertig**, auf `main` |
| 2 | Peristaltik, Pendelströmung, verzögerte Aderanpassung, Puls | **in Arbeit**, nur auf dem Entwicklungszweig, 1 Test rot |
| 3 | zwei Nährstoffe (Protein:Kohlenhydrat), Feuchte/Temperatur, Lebenszyklus, Bitterstoff mit Gewöhnung, Vorwegnahme | offen |
| 4 | Signalstoff, der mit dem Strom wandert, und Gedächtnis in den Röhrendicken | offen |
| 5+6 | Laborpanel mit Messwerten und Netzkennzahlen, Versuchs-Szenarien, Doku | offen |

Zweige: `main` = Stand nach Phase 1 (Commit `1eb2083`, über GitHub Pages online).
`claude/slime-mold-simulation-oubx0n` = zusätzlich der Phase-2-Zwischenstand.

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

## Phase 2 (in Arbeit, nur auf dem Entwicklungszweig)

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
  Körper in allen drei Ansichten; bei hohem Tempo wird sie ausgeblendet, damit nichts flackert.
- Neue Parameter (Standardwerte in `sim.js`): `pump` 1, `foodPump` 3, `pulsePeriod` 90 s,
  `waveLen` 1, `shearDelay` 120 s, `pressure` 0,3, `whole` 1, `wholeMove` 0, `split` 0,35,
  `tipRetract` 8, `tear` 0,05.

Ergebnis: In der Petrischale (großes Impfstück) bildet das Plasmodium ein zusammenhängendes
Adernetz zwischen den Futterquellen, mit Schleifen, das sich über die Zeit umbaut – deutlich
näher an echten Aufnahmen als vorher (dort ein Klumpen pro Futterquelle).

### Offenes Problem: Zusammenhalt gegen U-Falle

Der Test `u-trap: …` in `test/run.js` schlägt auf diesem Zweig fehl. Alle anderen Tests
laufen. Ursache ist die Zusammenhalt-Regel (`whole`):

| Einstellung | U-Falle sauber (6 Seeds, 12 000 Schritte) | beschichtet | Petrischale (Teile, 3 Seeds) |
|---|---|---|---|
| `whole: 1`, `split: 0` (streng) | 0/6 | 0/6 | **1, 1, 1** |
| `whole: 1`, `split: 0.35` (Standard jetzt) | 0–2/6 | 0/6 | 3, 3, 3 |
| `whole: 2` (nur futterverbundene Teile halten) | **6/6** | **0/6** | 4–5 |
| `whole: 3` (nur Zellen auf Adern halten) | **6/6** | **0/6** | 3–6 |
| `whole: 0` (aus, wie Phase 1) | 6/6 | – | 4–6 |

Beobachtung: In der Falle bildet die Front eine Sichel, deren Enden um beide Arme greifen. In
Phase 1 riss die Mitte am Fallenboden und beide Hälften liefen ums Hindernis zum Futter. Mit
strenger Topologie hält die Mitte als Brücke fest, der Körper zieht in beide Richtungen und
erkundet dann oft vom Futter weg.

Ideen für den Wiedereinstieg:
1. Laufen lassen, ob mit strenger Topologie die Flucht nur länger dauert (Reid beobachtete
   120 h; wir testen bis etwa 13,5 h). Ein Lauf bis 30 000 Schritte war angefangen, aber nicht
   fertig. Danach evtl. das Zeitfenster des Tests verlängern.
2. Eine Regel finden, die beides erfüllt, z. B. die Brücke darf reißen, wenn beide Hälften
   eine eigene Front auf frischem Agar haben (Zug in zwei Richtungen), oder das Reißen an
   die Duftrichtung koppeln.
3. Prüfen, ob die Röhrenlenkung (`tubeW` 20) beim reinen Erkunden zu stark ist: Ohne Futter
   lenken die Pump-Adern die Agenten zurück in den Körper statt nach vorn.

Weitere offene Punkte in Phase 2:
- Plasmaströmung als sichtbare Körnchen entlang der Adern (hin und her) ist noch nicht
  gebaut; derzeit nur der Puls.
- Das Szenario Petrischale impft für das Plasmodium zu wenig (Radius ≈ 2 % der Schale); mit
  ~800 Agenten bleibt es liegen. Ein eigenes Impfstück für das Plasmodium (Radius ≈ 20 Zellen
  bei 389×287) funktioniert.
- Rechenzeit: Ein Schritt kostet in der Petrischale etwa 7–8 ms (davon Röhren etwa 3 ms pro
  Schritt). Bei Tempo 1× gehen sich 60 Schritte/s nicht ganz aus.
- SCIENCE.md um einen Abschnitt „Stand Phase 2“ mit Messwerten ergänzen, Screenshots.

## Phasen 3–6 (Plan, unverändert aus SCIENCE.md)

- **3 – Ernährung, Umwelt, Lebenszyklus**: ein Futterwerkzeug mit Protein-Anteil (bestes
  Wachstum bei P:C 2:1, Dussutour 2010); Feuchte und Temperatur; bei Hunger und Trockenheit
  Sklerotium, bei Hunger und Licht Sporangien; Bitterstoff mit Gewöhnung (Boisseau 2016) und
  Weitergabe durch Verschmelzen (Vogel & Dussutour 2016); Vorwegnahme periodischer Kälte mit
  einer Oszillatorbank (Saigusa 2008: Effekt bei 60 min, nicht bei 40/80 min).
- **4 – Signal und Gedächtnis**: Ein weichmachender Stoff wird vom Strom mitgenommen (Alim 2017)
  und verdickt die Adern auf dem Weg; die Aderdicken speichern, wo Futter war (Kramar & Alim
  2021).
- **5 – Laborpanel**: Zeit, Fläche, Biomasse, Netzlänge, Tero-Kennzahlen gegen den minimalen
  Spannbaum (Kosten, Effizienz, Ausfallsicherheit über Brücken), Geschwindigkeits-Verlauf.
- **6 – Versuchs-Szenarien**: Diät-Wahl, periodische Kälte, Gedächtnis, Licht-Risiko-Route,
  Gewöhnung; Doku und Bildvergleich. Danach: Plasmodium als Standardmodell der Petrischale.

## Werkzeuge zum Weitermachen

Alle Skripte laufen mit `node` ohne Abhängigkeiten, aus dem Repo-Verzeichnis. Parameter lassen
sich als `name=wert` anhängen und überschreiben die Standardwerte.

| Skript | Zweck | Beispiel |
|---|---|---|
| `tools/trap.js` | Fallen-Versuch über 6 Seeds, gibt den Schritt aus, in dem das Futter erreicht wird (— = nie) | `GW=389 GH=287 node tools/trap.js trap 12000 whole=2` |
| `tools/dishnet.js` | Petrischale mit großem Impfstück, 3 Seeds: Agenten, Anzahl Körperteile, Aderzellen, erreichte Quellen | `node tools/dishnet.js split=0` |
| `tools/view.js` | ASCII-Ansicht eines Szenarios im Verlauf (Körper, Adern, Wände, Futter) | `N=9000 E=3000 GW=389 GH=287 node tools/view.js trap` |
| `tools/life.js` | Körpergröße und Vorrat über die Zeit | `node tools/life.js trap-coated 389 287 8000` |

Ein Fallen-Lauf über 6 Seeds dauert bei 389×287 und 12 000 Schritten etwa 2–3 Minuten.
`node test/run.js` dauert etwa 3 Minuten (der Fallen-Test allein etwa 1 Minute).

Bildschirmfotos im Browser: Playwright mit Chromium und SwiftShader
(`--use-gl=angle --use-angle=swiftshader`), Seite `index.html#trap-1`, über `window.app.sim`
lässt sich die Simulation vorspulen (`for (...) app.sim.step()`).
