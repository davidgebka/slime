# Recherche: Schleimpilz-Simulationen – was es gibt und was wir lernen

Stand: Dezember 2026. Grundlage sind Websuchen. Die Projektseiten selbst ließen sich aus der
Sandbox nicht abrufen. Die Angaben stützen sich daher auf Suchergebnisse und auf die bekannte Fachliteratur.

## 1. Wissenschaftliche Grundlagen

### Jones (2010) – das Agentenmodell
„Characteristics of pattern formation and evolution in approximations of Physarum transport networks“,
*Artificial Life* 16(2). Fast alle Browser-Demos bauen darauf auf.

- Agenten liegen auf einem 2D-Gitter und haben **drei Sensoren** nach vorne (links, Mitte, rechts).
- Wichtige Parameter: **SA** (Sensorwinkel), **RA** (Drehwinkel), **SO** (Sensordistanz), Schrittweite,
  Ablagemenge, Diffusion und Verblassen.
- Gebräuchliche Werte: SA 22,5°, RA 45°, SO 9 px, oder SA = RA = 60°, SO 5.
- **Das Verhältnis von SA zu RA bestimmt den Charakter:**
  - RA < SA: Die Netze ziehen sich zusammen und werden dicker.
  - RA > SA: Es entstehen spontan Verzweigungen.
  - Damit hat man einen einzigen Regler für „verästelt“ gegenüber „kompakt“.
- Im Originalmodell darf jede Zelle **nur einen Agenten** enthalten. Ist die Zielzelle besetzt, dreht sich der
  Agent zufällig und legt keine Spur ab. Das hält den Körper zusammen und verhindert, dass alles
  zu haarfeinen Linien kollabiert.

### Jones & Adamatzky – Wachstum, Schrumpfen, Reize
- **Wachstum:** Ein Agent mit 1–10 Nachbarn im 9×9-Umfeld, der sich erfolgreich vorwärts bewegt hat,
  teilt sich, wenn im 3×3-Umfeld ein Platz frei ist.
- **Schrumpfen:** Ein Agent mit mehr als etwa 20 Nachbarn im 5×5-Umfeld stirbt (Überfüllung).
- Diese beiden Regeln regeln die Population selbst. Es braucht kein festes Agentenbudget, und das Netz passt sich laufend an.
- **Lockstoffe** (Futter) führen zu Nachbarschaftsgraphen bis hin zum minimalen Spannbaum, also
  Netzwerken zwischen den Futterquellen.
- **Abstoßende Stoffe** führen zu Voronoi-artigen Aufteilungen: Der Pilz weicht aus und verläuft entlang der
  Mittellinien zwischen den Quellen.

### Tero et al. (2010) – Tokio-Bahnnetz
*Science*, „Rules for Biologically Inspired Adaptive Network Design“.
- Haferflocken wurden an die Orte der Städte gelegt. Gebirge und Seen wurden durch **Licht** nachgebildet, denn
  Physarum meidet helles Licht.
- Röhrenmodell: Starker Fluss verdickt eine Röhre, schwacher Fluss lässt sie verkümmern.
- Für uns: Abstoßer und Licht sind in der Biologie dasselbe, nämlich ein Gebiet, das der Pilz meidet, ohne zu sterben.

### Nakagaki et al. (2000) – Labyrinth
*Nature*, „Maze-solving by an amoeboid organism“. Der Plasmodien-Körper füllt das Labyrinth und zieht
sich dann auf den kürzesten Weg zwischen zwei Futterquellen zurück. Simulationen konvergieren
nachweislich zum kürzesten Weg.

## 2. Browser-Simulationen (Auswahl)

| Projekt | Technik | Besonderheit |
|---|---|---|
| Sage Jenson, „physarum“ | GPU | Ästhetische Referenz. Parameter hängen vom gemessenen Wert ab, was organischere Formen erzeugt |
| Bleuje / interactive-physarum | GPU | Baut auf Jenson auf, viele Presets und interaktive Parameter |
| Amanda Ghassaei, gpu-io | WebGL | Eng an Jones 2010 angelehnt, alles in Fragment-Shadern |
| brandosha/physarum, n-1x/websarum | WebGL / WebGL2 | Über 1 Mio. Partikel in Echtzeit |
| Maximilian Klein | WebGL2 | Write-up: Daten bleiben als Texturen auf der GPU, kein Hin- und Herkopieren zwischen CPU und GPU |
| tom-strowger.github.io | WebGPU | Nur in aktuellem Chrome auf dem Desktop |
| nicoptere/physarum | WebGL | Zeichnen per Maus, Doppelklick erzeugt eine Scheibe mit Partikeln |
| kody-w „Tokyo Subway“ | Canvas | Lern-Demo mit Tokio-Preset aus Lockstofffeld und Agenten |
| NetLogo „Slime Mold Network“ | NetLogo | Klassisches Lehrmodell mit Futterquellen |
| Sebastian Lague, „Ant and Slime Simulations“ | Unity Compute | Diffusion als Weichzeichner und Verdunstung, **mehrere Spezies**, die sich anziehen oder meiden |

**Beobachtung:** Fast alle Browser-Demos sind **generative Kunst**. Sie zeigen das Spurenmuster ohne Futter,
ohne Wände, ohne Wachstum und ohne Tod. Die biologisch interessanten Teile (Futtersuche, Labyrinth, Meiden) kommen
kaum vor. Genau das ist unsere Nische.

## 3. Spiele

- **PHYSARUM: Slime Mold Simulator** (Ka Hin Yuen, 2021, Steam): ein entspannter Sandkasten mit Millionen Partikeln.
  Kritik in Rezensionen: kaum Spielmechanik, und einige Features aus dem Trailer sind im Spiel nicht erreichbar.
- **Idle- bzw. Incremental-Spiel mit Glukose** (Steam): Die einzige Eingabe des Spielers ist Glukose. Der Pilz
  findet sie, wächst und erobert nacheinander fünf Lebensräume von der Petrischale bis zur Stadt.
- **Ein weiteres Steam-Spiel** baut auf echter Forschung auf (Tokio, Labyrinth, Tschernobyl-Pilze) und sagt
  ausdrücklich, wo es vereinfacht.
- **Physarium** (itch.io): „werde der klügste Schleimpilz“, der Spieler steuert den Pilz.
- Diverse Shader-Demos auf itch.io, oft nur für Windows/DX11.

## 4. Was wir daraus lernen

1. **Einschränkungen machen es interessant.** Ein reines Spurenmuster ist hübsch, aber beliebig. Futter, Wände
   und Gift erzeugen das, was Physarum ausmacht. Daran bleiben wir.
2. **Belegte Zellen nach Jones** (ein Agent pro Zelle) übernehmen wir. Das hält den Körper zusammen,
   und der Körper-Modus sieht dadurch plausibel aus.
3. **Die Population über Wachstum und Schrumpfen regeln**, statt nur über Energie: Teilung an der freien Front,
   Absterben bei Überfüllung, dazu Futter als Wachstumsbonus. So entsteht von selbst die Erkundung
   gefolgt vom Zurückziehen auf effiziente Adern, also das Labyrinth- und Tokio-Verhalten.
4. **Futter als Lockstoffquelle**, die direkt in das Feld schreibt. Wenn Pilz das Futter bedeckt, sinkt die
   Abgabe (biologisch: aufgenommen). Das stabilisiert das Netz, statt alles auf einen Punkt zu ziehen.
5. **Gift und Abstoßer klar trennen:** Abstoßer stehen für Licht (meiden, Voronoi-Effekt), Gift tötet zusätzlich.
   Das entspricht der Biologie.
6. **Einen SA/RA-Regler mit Presets** anbieten, etwa „Netzwerk“, „Verästelt“ und „Kompakt“, statt nur rohe Werte.
7. **Szenarien bzw. Presets** wie Labyrinth, Tokio-artige Punkte und Voronoi zwischen Abstoßern. Bei Lern-Demos
   sind sie der stärkste Einstieg und machen die emergente Wegfindung sofort sichtbar.
8. **Nicht zu viel versprechen** (die Kritik am Steam-Titel): lieber wenige Mechaniken, die wirklich
   funktionieren und erklärt werden, zum Beispiel ein kurzer Hinweistext pro Werkzeug.
9. **Darstellung:** die Spurdichte über eine Kurve (Wurzel oder Gamma) auf die Deckkraft abbilden. Der Körper-Modus entsteht durch
   Weichzeichnen und eine weiche Schwelle, mit dezentem additivem Leuchten an der Wachstumsfront.
10. **Technik:** Auf der CPU mit Typed Arrays (`Float32Array` für die Felder, getrennte Arrays für x, y und Winkel)
    und getrennten Durchläufen (bewegen, ablegen, verteilen) reicht es für etwa 100.000 Agenten. WebGL2 bleibt
    der Weg für mehr. Die Architektur so halten, dass ein späterer Umzug auf die GPU möglich ist.

## Quellen
- Jones 2010, Artificial Life: https://uwe-repository.worktribe.com/output/980579
- Jones/Adamatzky, Wachstum und Schrumpfen: https://arxiv.org/pdf/1511.05862 · https://arxiv.org/pdf/1511.05774
- Repellents und Voronoi: https://arxiv.org/pdf/1503.06973
- Parameter SA/RA/SO: https://media.springernature.com/original/springer-static/esm/art%3A10.1038%2Fs41598-017-06961-y/MediaObjects/41598_2017_6961_MOESM1_ESM.pdf
- Tero 2010: https://pubmed.ncbi.nlm.nih.gov/20093467/
- Nakagaki 2000: https://ui.adsabs.harvard.edu/abs/2000Natur.407..470N/abstract
- Bleuje: https://github.com/Bleuje/interactive-physarum
- Ghassaei: https://apps.amandaghassaei.com/gpu-io/examples/physarum/
- Klein: https://maximilianklein.github.io/showcase/physarum
- brandosha: https://www.github.com/brandosha/physarum · websarum: https://github.com/n-1x/websarum
- Tokio-Demo: https://kody-w.github.io/learnwithkody/examples/slime-mold/
- NetLogo: https://ccl.northwestern.edu/netlogo/models/SlimeMoldNetwork
- Lague: https://rosetta.to/u/sebastianlague/coding-adventure-ant-and-slime-simulations
- PHYSARUM (Steam): https://store.steampowered.com/app/1667120
- Steam-Spiele: https://store.steampowered.com/app/5200830/ · https://store.steampowered.com/app/5143760
- Physarium: https://steffko.itch.io/physarium/purchase
