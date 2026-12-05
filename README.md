# PHYSARUM

Interaktive Schleimpilz-Simulation im Browser mit drei Modellen:

- **Agenten** – Agentenmodell nach Jones 2010, Wachstum/Schrumpfen nach Jones & Adamatzky
- **Röhren** – adaptives Röhrennetz nach Tero et al. 2007/2010 (Fluss, Kirchhoff, Röhrenanpassung)
- **Kombi** – Agenten erkunden, Röhren optimieren den Transport und lenken die Agenten zurück

Hintergründe: [RESEARCH.md](RESEARCH.md) · Röhrenmodell und Kopplung: [TUBES.md](TUBES.md)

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
| `T` | Modell wechseln (Agenten → Röhren → Kombi) |
| `F` | Duftfeld ein/aus |
| `C` | Pilz entfernen |

## Tests
`node test/run.js` – Verhaltenstests für Agenten und Röhrennetz (ohne Abhängigkeiten).

## Dateien
- `sim.js` – Simulation (ohne DOM, auch in Node testbar)
- `tubes.js` – Röhrennetz: Gitter, PCG-Löser, Röhrenanpassung, Kopplung
- `render.js` – WebGL2-Darstellung (Shader für alle drei Ansichten)
- `main.js` – Oberfläche, Eingabe, Hauptschleife
- `style.css` – Farben (CSS-Variablen) und Layout
