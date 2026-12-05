# PHYSARUM

Interaktive Schleimpilz-Simulation im Browser (Agentenmodell nach Jones 2010,
Wachstum/Schrumpfen nach Jones & Adamatzky). Hintergründe: [RESEARCH.md](RESEARCH.md).

**Start:** `index.html` im Browser öffnen – kein Build, keine Abhängigkeiten. Benötigt WebGL2.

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
| `F` | Duftfeld ein/aus |
| `C` | Pilz entfernen |

## Dateien
- `sim.js` – Simulation (ohne DOM, auch in Node testbar)
- `render.js` – WebGL2-Darstellung (Shader für alle drei Ansichten)
- `main.js` – Oberfläche, Eingabe, Hauptschleife
- `style.css` – Farben (CSS-Variablen) und Layout
