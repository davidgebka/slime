# PHYSARUM

Interaktive Schleimpilz-Simulation im Browser (Agentenmodell nach Jones 2010,
Wachstum/Schrumpfen nach Jones & Adamatzky). Hintergründe: [RESEARCH.md](RESEARCH.md).

**Start:** `index.html` im Browser öffnen – kein Build, keine Abhängigkeiten.

## Bedienung
| Taste | Funktion |
|---|---|
| `1`–`6` | Impfen · Futter · Gift · Abstoßer · Wand · Radierer |
| Rechtsklick | radieren |
| `[` `]` | Pinselgröße |
| `Leertaste` | Pause / Start |
| `.` | Einzelschritt |
| `M` | Pixel- / Körper-Modus |
| `F` | Duftfeld ein/aus |
| `C` | Pilz entfernen |

## Dateien
- `sim.js` – Simulation (ohne DOM, auch in Node testbar)
- `render.js` – Darstellung (Pixel / Körper)
- `main.js` – Oberfläche, Eingabe, Hauptschleife
- `style.css` – Farben (CSS-Variablen) und Layout
