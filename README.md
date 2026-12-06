# PHYSARUM

Interaktive Schleimpilz-Simulation im Browser mit vier Modellen:

- **Plasmodium** – der lebende Organismus: ein Zellkörper mit Massenbilanz, Schleimspur als Gedächtnis, Pumpströmung, zwei Nährstoffen, Signalstoff und Röhrengedächtnis, Gewöhnung an Bitterstoffe, Vorwegnahme periodischer Kälte, Temperatur, Luftfeuchte und Licht, Sklerotium und Sporangien, physikalischem Maßstab und Uhr (in Arbeit, siehe [ROADMAP.md](ROADMAP.md))
- **Agenten** – Agentenmodell nach Jones 2010, Wachstum/Schrumpfen nach Jones & Adamatzky
- **Röhren** – adaptives Röhrennetz nach Tero et al. 2007/2010 (Fluss, Kirchhoff, Röhrenanpassung)
- **Kombi** – Agenten erkunden, Röhren optimieren den Transport und lenken die Agenten zurück

Hintergründe: [RESEARCH.md](RESEARCH.md) · Röhrenmodell und Kopplung: [TUBES.md](TUBES.md) ·
Biologie und Quellen: [SCIENCE.md](SCIENCE.md) · Versuche: [EXPERIMENTS.md](EXPERIMENTS.md) · Stand und Plan: [ROADMAP.md](ROADMAP.md)

**Start:** `index.html` im Browser öffnen – kein Build, keine Abhängigkeiten. Benötigt WebGL2.

## Szenarien
| Szenario | Modell | Vorbild |
|---|---|---|
| **Petrischale** | Plasmodium | Pilz in der Mitte, Futter ringsum: der Körper findet die Quellen und verbindet sie zu einem Adernetz |
| **Labyrinth** | Röhren | Nakagaki et al. 2000: Der Pilz füllt das Labyrinth und zieht sich auf den kürzesten Weg zurück |
| **Tokio** | Röhren | Tero et al. 2010: 27 Städte als Futter, Meer als Wand, Berge im Westen als Licht |
| **Voronoi** | Agenten | Jones & Adamatzky: Abstoßer teilen die Fläche, der Pilz bleibt auf den Mittellinien |
| **U-Falle** | Plasmodium | Reid et al. 2012: Glukose hinter einer U-förmigen Barriere; die eigene Schleimspur hilft beim Ausbruch |
| **Diät** | Plasmodium | Dussutour et al. 2010: eiweiß- und zuckerreiches Futter im Wechsel; der Körper mischt sich seine Kost |
| **Diät −** | Plasmodium | Kontrolle: nur zuckerreiches Futter |
| **U-Falle +** | Plasmodium | dieselbe Falle auf schleimbedecktem Agar: das Gedächtnis ist überdeckt |
| **Brücke** | Plasmodium | Boisseau et al. 2016: der einzige Weg zum Futter führt über eine Brücke mit Chinin; der ungewöhnte Pilz zögert |
| **Brücke +** | Plasmodium | derselbe Aufbau mit einem an Chinin gewöhnten Pilz: er überquert die Brücke etwa so schnell wie ohne Bitterstoff |
| **Kälterhythmus** | Plasmodium | Saigusa et al. 2008: drei Kälteschübe im Abstand von 60 min in einer schmalen Bahn; danach bremst der Pilz von selbst, wenn der nächste fällig wäre |
| **Licht** | Röhren | Nakagaki et al. 2007: Licht über dem geraden Weg zwischen zwei Futterquellen; das Netz nimmt den längeren, dunklen Weg |
| **Licht −** | Röhren | Kontrolle ohne Licht: die gerade Verbindung |
| **Lichtgrenze** | Röhren | Nakagaki et al. 2007: die untere Hälfte ist beleuchtet; die Röhre knickt an der Grenze und läuft im Licht kürzer, je heller, desto mehr (Regler „Lichtwirkung“) |
| **Gedächtnis** | Plasmodium | Kramar & Alim 2021: ein fertiges Adernetz; nach 1 h ein Futterreiz auf einer Ader, nach 2 h entfernt |
| **Gedächtnis −** | Plasmodium | Kontrolle: dasselbe Netz ohne Reiz |
| **Leer** | – | leere Schale |

Protokoll, Ergebnis und Abweichungen jedes Versuchs: [EXPERIMENTS.md](EXPERIMENTS.md).
Das Panel **Messwerte** zeigt laufend Fläche, erkundete Fläche, Biomasse, Front-Geschwindigkeit
und die Netzmaße nach Tero et al. 2010 (Kosten und Umweg gegen den minimalen Spannbaum,
Ausfallsicherheit). Die CSV unter Abb. 3 enthält alle Messwerte zu jedem Abtastpunkt.

Jedes Szenario wird aus einem **Seed** gebaut, und auch der Lauf ist damit reproduzierbar. Der Seed
steht in der Adresse (z. B. `index.html#maze-1234`), so dass sich ein Lauf weitergeben lässt.
**Würfeln** (`N`) baut dasselbe Szenario mit neuem Zufall. Eine andere Rastergröße baut das Szenario
mit demselben Seed neu und behält die eigenen Einstellungen.

## Ansichten
- **Pixel** – jede Zelle roh, jeder Agent ein Pixel
- **Körper** – weichgezeichneter, zusammenhängender Körper (Metaball-artig)
- **Glanz** – beleuchtete, nasse Oberfläche: Höhenfeld aus dem Körper, Normalen, Glanzlicht,
  Fresnel-Reflexion, Transluzenz, langsam treibende Körnung und Pulsieren
- **Foto** – wie Glanz, dazu fotografische Feinstruktur: glatte Röhren, am jungen Rand ein Fächer
  mit gekräuseltem Saum und Adernetz mit Löchern, Farbe nach Dicke (hellgrün bis orange), Futter als
  Haferflocken, schwarzer Grund oder Agar (`G`). Die Feinstruktur ist prozedural ergänzt, nicht
  simuliert: Sie folgt den simulierten Feldern, verändert die Simulation aber nicht.

## Darstellungen
- **Labor** – dunkle Terminal-Optik, Bedienfeld rechts
- **Artikel** – gesetzt wie ein Forschungsartikel in einer Fachzeitschrift: Titel, Zusammenfassung,
  Abbildung mit Legende („Abb. 1 |“), Methoden mit Parametertabellen, nummerierte Zitate,
  Literaturverzeichnis und Anmerkungen. Die Texte stehen in `content.js`, Quellen in SCIENCE.md.
  Körper und Glanz erscheinen als Dunkelfeld-Aufnahme (dunkler Agar, gelber Pilz), Pixel als
  Schema in Tusche (Raster, Röhren als Linien, Duftfeld als Höhenlinien, schraffierte Wände).

Unter **Auswertung** nimmt „Zeitreihe aufnehmen“ sechs Bilder in festem Abstand auf (Abb. 2), und
der Verlauf von Körpergröße, erreichten Futterquellen und Massevorrat wird laufend gezeichnet
(Abb. 3, mit Tabelle und CSV-Export). Aufbau und Konventionen: [THEMES.md](THEMES.md).

Umschalten mit `P` oder dem Knopf oben. Die Wahl wird gespeichert und steht in der Adresse
(`index.html#tokyo-1234~paper`).

## Bedienung
| Taste | Funktion |
|---|---|
| `1`–`8` | Impfen · Futter · Gift · Abstoßer · Chinin · Koffein · Wand · Radierer |
| Rechtsklick | radieren |
| `[` `]` | Pinselgröße |
| `Leertaste` | Pause / Start |
| `.` | Einzelschritt |
| `M` | Ansicht wechseln (Pixel → Körper → Glanz → Foto) |
| `G` | in der Ansicht Foto: Agar statt schwarzem Grund |
| `T` | Modell wechseln (Plasmodium → Agenten → Röhren → Kombi) |
| `F` | Duftfeld ein/aus |
| `C` | Pilz entfernen |
| `N` | Szenario neu würfeln |
| `P` | Darstellung wechseln (Labor ↔ Artikel) |

## Tests
`node test/run.js` – Verhaltenstests für Agenten, Röhrennetz und Szenarien (ohne Abhängigkeiten).
Auswertungs-Skripte für längere Versuchsreihen liegen in `tools/` (siehe [ROADMAP.md](ROADMAP.md)).

## Dateien
- `sim.js` – Simulation (ohne DOM, auch in Node testbar)
- `tubes.js` – Röhrennetz: Gitter, PCG-Löser, Röhrenanpassung, Kopplung
- `metrics.js` – Messwerte und Netzmaße (Tero 2010) für das Laborpanel, ohne DOM
- `scenarios.js` – Szenarien (Labyrinth, Tokio, Voronoi …) mit Seed
- `render.js` – WebGL2-Darstellung (Shader für Pixel, Körper, Glanz, Schema und Foto)
- `content.js` – alle Texte und Bedienelemente (Beschriftung, Symbol, Einheit getrennt)
- `ui.js` – baut das Bedienfeld aus `content.js` als neutrales Markup
- `article.js` – Artikel-Darstellung: Titel, Zusammenfassung, Legende, Zitate, Literatur, Anmerkungen
- `figures.js` – Zeitreihe (Abb. 2) und Verlauf der Messgrößen (Abb. 3) für beide Darstellungen
- `themes.js` – Liste der Darstellungen: Stylesheet und welcher Shader zu welcher Ansicht gehört
- `main.js` – Zustand, Eingabe, Hauptschleife
- `base.css` – Regeln, die jede Darstellung braucht
- `themes/lab.css` – Darstellung „Labor“: Farben (CSS-Variablen), Schrift, Layout, Symbole
- `themes/paper.css` – Darstellung „Artikel“
