# PHYSARUM

Interaktive Schleimpilz-Simulation im Browser mit vier Modellen:

- **Plasmodium** – der lebende Organismus: ein Zellkörper mit Massenbilanz, Schleimspur als Gedächtnis, Pumpströmung, physikalischem Maßstab und Uhr (in Arbeit, siehe [ROADMAP.md](ROADMAP.md))
- **Agenten** – Agentenmodell nach Jones 2010, Wachstum/Schrumpfen nach Jones & Adamatzky
- **Röhren** – adaptives Röhrennetz nach Tero et al. 2007/2010 (Fluss, Kirchhoff, Röhrenanpassung)
- **Kombi** – Agenten erkunden, Röhren optimieren den Transport und lenken die Agenten zurück

Hintergründe: [RESEARCH.md](RESEARCH.md) · Röhrenmodell und Kopplung: [TUBES.md](TUBES.md) ·
Biologie und Quellen: [SCIENCE.md](SCIENCE.md) · Stand und Plan: [ROADMAP.md](ROADMAP.md)

**Start:** `index.html` im Browser öffnen – kein Build, keine Abhängigkeiten. Benötigt WebGL2.

## Szenarien
| Szenario | Modell | Vorbild |
|---|---|---|
| **Petrischale** | Agenten | Pilz in der Mitte, Futter ringsum |
| **Labyrinth** | Röhren | Nakagaki et al. 2000: Der Pilz füllt das Labyrinth und zieht sich auf den kürzesten Weg zurück |
| **Tokio** | Röhren | Tero et al. 2010: 27 Städte als Futter, Meer als Wand, Berge im Westen als Licht |
| **Voronoi** | Agenten | Jones & Adamatzky: Abstoßer teilen die Fläche, der Pilz bleibt auf den Mittellinien |
| **U-Falle** | Plasmodium | Reid et al. 2012: Glukose hinter einer U-förmigen Barriere; die eigene Schleimspur hilft beim Ausbruch |
| **U-Falle +** | Plasmodium | dieselbe Falle auf schleimbedecktem Agar: das Gedächtnis ist überdeckt |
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

## Bedienung
| Taste | Funktion |
|---|---|
| `1`–`6` | Impfen · Futter · Gift · Abstoßer · Wand · Radierer |
| Rechtsklick | radieren |
| `[` `]` | Pinselgröße |
| `Leertaste` | Pause / Start |
| `.` | Einzelschritt |
| `M` | Ansicht wechseln (Pixel → Körper → Glanz) |
| `T` | Modell wechseln (Plasmodium → Agenten → Röhren → Kombi) |
| `F` | Duftfeld ein/aus |
| `C` | Pilz entfernen |
| `N` | Szenario neu würfeln |

## Tests
`node test/run.js` – Verhaltenstests für Agenten, Röhrennetz und Szenarien (ohne Abhängigkeiten).
Auswertungs-Skripte für längere Versuchsreihen liegen in `tools/` (siehe [ROADMAP.md](ROADMAP.md)).

## Dateien
- `sim.js` – Simulation (ohne DOM, auch in Node testbar)
- `tubes.js` – Röhrennetz: Gitter, PCG-Löser, Röhrenanpassung, Kopplung
- `scenarios.js` – Szenarien (Labyrinth, Tokio, Voronoi …) mit Seed
- `render.js` – WebGL2-Darstellung (Shader für alle drei Ansichten)
- `main.js` – Oberfläche, Eingabe, Hauptschleife
- `style.css` – Farben (CSS-Variablen) und Layout
