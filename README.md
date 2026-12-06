# PHYSARUM

Interaktive Schleimpilz-Simulation im Browser mit drei Modellen:

- **Agenten** – Agentenmodell nach Jones 2010, Wachstum/Schrumpfen nach Jones & Adamatzky
- **Röhren** – adaptives Röhrennetz nach Tero et al. 2007/2010 (Fluss, Kirchhoff, Röhrenanpassung)
- **Kombi** – Agenten erkunden, Röhren optimieren den Transport und lenken die Agenten zurück

Hintergründe: [RESEARCH.md](RESEARCH.md) · Röhrenmodell und Kopplung: [TUBES.md](TUBES.md)

**Start:** `index.html` im Browser öffnen – kein Build, keine Abhängigkeiten. Benötigt WebGL2.

## Szenarien
| Szenario | Modell | Vorbild |
|---|---|---|
| **Petrischale** | Agenten | Pilz in der Mitte, Futter ringsum |
| **Labyrinth** | Röhren | Nakagaki et al. 2000: Der Pilz füllt das Labyrinth und zieht sich auf den kürzesten Weg zurück |
| **Tokio** | Röhren | Tero et al. 2010: 27 Städte als Futter, Meer als Wand, Berge im Westen als Licht |
| **Voronoi** | Agenten | Jones & Adamatzky: Abstoßer teilen die Fläche, der Pilz bleibt auf den Mittellinien |
| **Leer** | – | leere Schale |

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
| `1`–`6` | Impfen · Futter · Gift · Abstoßer · Wand · Radierer |
| Rechtsklick | radieren |
| `[` `]` | Pinselgröße |
| `Leertaste` | Pause / Start |
| `.` | Einzelschritt |
| `M` | Ansicht wechseln (Pixel → Körper → Glanz → Foto) |
| `G` | in der Ansicht Foto: Agar statt schwarzem Grund |
| `T` | Modell wechseln (Agenten → Röhren → Kombi) |
| `F` | Duftfeld ein/aus |
| `C` | Pilz entfernen |
| `N` | Szenario neu würfeln |
| `P` | Darstellung wechseln (Labor ↔ Artikel) |

## Tests
`node test/run.js` – Verhaltenstests für Agenten, Röhrennetz und Szenarien (ohne Abhängigkeiten).

## Dateien
- `sim.js` – Simulation (ohne DOM, auch in Node testbar)
- `tubes.js` – Röhrennetz: Gitter, PCG-Löser, Röhrenanpassung, Kopplung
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
