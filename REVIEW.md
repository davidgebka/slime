# Peer Review: „PHYSARUM – interaktive Schleimpilz-Simulation“

Gutachten zum Stand von `0c38255` (Dezember 2026). Geprüft wurden der Code (`sim.js`, `tubes.js`,
`metrics.js`, `scenarios.js`, `tools/`, `test/run.js`) und die Begleittexte (`SCIENCE.md`,
`TUBES.md`, `EXPERIMENTS.md`, `ROADMAP.md`, `RESEARCH.md`). Einige Größen habe ich selbst
nachgerechnet bzw. mit einem kleinen Node-Skript gegen den Code gemessen. Diese Stellen sind mit
**[nachgerechnet]** markiert.

---

## 0. Zusammenfassung und Empfehlung

Das Projekt verbindet drei etablierte Modellfamilien: Agenten nach Jones 2010, das adaptive
Röhrennetz nach Tero et al. 2007/2010 und eine Peristaltik nach Alim et al. 2013. Darauf setzt es
eine Reihe phänomenologischer Regeln für den lebenden Organismus: Schleimspur, Massenbilanz,
Ernährung, Gewöhnung, Vorwegnahme und Lebenszyklus. Die Dokumentation ist für ein
Hobby-/Lehrprojekt ungewöhnlich gut. Abweichungen und Fehlschläge werden offen benannt, etwa das
nicht erreichte Röhrengedächtnis oder die einzelne Halbwertszeit, die nicht zu beiden Befunden
passt.

Als **Lehr- und Anschauungsmodell** ist das überzeugend. Als **wissenschaftliches Modell**, das
Laborbefunde quantitativ nachbildet, trägt es in der jetzigen Form nicht. Die Hauptgründe:

1. **Gemischte Zeitbasis.** Ein Teil der Raten ist in physikalischer Zeit angegeben, der größere
   Teil pro Simulationsschritt. Die physikalische Bedeutung vieler Ergebnisse hängt deshalb von
   der Rastergröße ab (M1).
2. **Eingebaute statt entstandene Ergebnisse.** Mehrere „nachgebildete Versuche“ prüfen eine
   eigens eingebaute Regel, keine Eigenschaft, die aus dem Modell hervorgeht. Das ist legitim,
   muss aber anders beschrieben werden (M2).
3. **Kalibrierung ohne Sensitivitätsanalyse.** Rund 90 Parameter stehen wenigen Zielgrößen
   gegenüber. Mehrere Werte wurden nachgestellt, bis ein Test bestand (M3).
4. **Schwache Statistik.** n = 1–6 Seeds, keine Streumaße, keine Tests (M4).
5. **Röhrendynamik zeitlich und physikalisch ungenau.** Die Röhren passen sich in rund 1 min
   an statt in vielen Minuten bis Stunden. Es gibt keine Volumenerhaltung, und das „Röhrenvolumen“
   ist falsch definiert. Das erklärt vermutlich das gescheiterte Gedächtnis (M5).

**Empfehlung: Major Revision.** Für den Anspruch „Lern-Simulation mit Bezug zur Literatur“ reicht
eine Minor Revision, also vor allem klarere Begriffe in der Doku (Abschnitt 7).

---

## 1. Anspruch des Werks

Laut README und SCIENCE.md soll die Simulation „phänomenologisch und an den Messwerten
ausgerichtet“ sein. Kontinuumsmechanik ist ausdrücklich ausgeschlossen (Gel-Sol, Calcium,
Aktomyosin). Die Versuchs-Szenarien sollen veröffentlichte Experimente nachbilden. Daran messe ich
das Gutachten: Werden die Befunde **qualitativ**, **semi-quantitativ** oder **quantitativ**
getroffen, und aus welchem Grund?

---

## 2. Inventar: Formeln, Grundlagen, Berechnungen

### 2.1 Agentenmodell (Jones 2010) – `sim.js: moveAgents()`

| Element | Umsetzung | Quelle | Bewertung |
|---|---|---|---|
| 3 Sensoren | F, L, R im Abstand SO = 9 Zellen, Winkel SA = 22,5° | Jones 2010 | korrekt, Standardwerte |
| Drehregel | F max → geradeaus; F min → zufällig ±RA; sonst zur stärkeren Seite; RA = 45° | Jones 2010 | korrekt |
| Ausschluss | höchstens 1 Agent pro Zelle; ein blockierter Agent dreht sich zufällig und legt nichts ab | Jones 2010 | korrekt |
| Spur | +5 pro Schritt, 3×3-Box-Blur mit mix 0,6, Zerfall 10 %/Schritt | Jones 2010 | Standard |
| Wachstum | Teilung bei 1–10 Nachbarn im 9×9-Fenster, p = 0,05 + 0,35·fed | Jones & Adamatzky | korrekt |
| Schrumpfen | > 20 Nachbarn im 5×5-Fenster → p = 0,3 Tod; Hunger p = 0,002·(1−fed) | Jones & Adamatzky | korrekt |
| Rand | Ein abgeschnittenes Fenster zählt die fehlende Fläche als besetzt | eigene Korrektur | sinnvoll |

Das ist eine saubere Reimplementierung. Anmerkung: Die Agenten sind ein numerisches Hilfsmittel
für ein Synzytium. Sie sind keine biologischen Einheiten. „Zellen“ in Messwerten wie Biomasse
sind deshalb Gitterzellen, keine Zellen im biologischen Sinn.

### 2.2 Felder: Duft, Diffusion, Wahrnehmung – `emit()`, `diffuse()`, `slimeTrail()`

- **Quellen.** Pro Futterzelle kommt `foodEmit·(0,35 falls bedeckt)·(0,3+0,7·food)·appetite`
  hinzu. Abstoßer und Gift ziehen 8 bzw. 10 ab.
- **Diffusion.** Separabler 3×3-Box-Blur (Kern [1,1,1]/3) mit Faktor (1 − `chemDecay`), jeden
  zweiten Schritt.
- **Wahrnehmung (Plasmodium).** `k·log1p(c)` mit k = 15, also Weber–Fechner. Dazu kommt
  −`mucusW`·Schleim.

**[nachgerechnet]** Der Box-Blur hat pro Achse die Varianz 2/3 Zelle². Alle 2 Schritte angewandt
ergibt das D = 1/6 Zelle²/Schritt. Mit Zerfall 0,5 %/Schritt liegt die Abklinglänge bei
λ = √(D/k) ≈ 5,8 Zellen. Gemessen am Code (Futterscheibe r = 3, 4000 Schritte):

| Raster | s/Schritt | D physikalisch | c bei 20 Zellen | c bei 40 Zellen | c bei 80 Zellen |
|---|---|---|---|---|---|
| 584×430 (0,24 mm/Zelle) | 2,70 | ≈ 12,8 mm²/h | 1,7 (4,8 mm) | 0,04 (9,6 mm) | 3·10⁻⁵ (19 mm) |
| 389×287 (0,36 mm/Zelle) | 4,05 | ≈ 19 mm²/h | 1,7 (7,2 mm) | 0,04 (14 mm) | 3·10⁻⁵ (29 mm) |

Das Profil ist **in Zellen gleich und in Millimetern verschieden**: Die Duftreichweite wächst
linear mit der Zellgröße. Zum Vergleich: Glucose diffundiert in Agar mit etwa 2–2,5 mm²/h, also
5–8-mal langsamer. Duft ist hier außerdem ein Feld mit Zerfall. Echte Lockstoffe sind über die
Versuchsdauer eher ein sich ausbreitendes Diffusionsprofil ohne nennenswerten Abbau (siehe M1).

Logarithmische Wahrnehmung: Weil das Profil exponentiell abfällt, macht `log` den Gradienten
nahezu **entfernungsunabhängig**. Das gilt, solange c ≫ 1 ist. Für c ≪ 1 gilt
log1p(c) ≈ c, und das Verhalten ist wieder linear. Der Übergang bei c ≈ 1 liegt zufällig bei rund
20 Zellen und damit ebenfalls rasterabhängig. Biologisch ist ein Weber-Fechner-Verhalten bei
Physarum-Chemotaxis plausibel, im Dokument aber nicht belegt (Tabelle 3.1: Bezug „–“).

### 2.3 Röhrennetz (Tero et al.) – `tubes.js`

| Formel | Code | Bewertung |
|---|---|---|
| Hagen–Poiseuille: Q_ij = D_ij/L_ij · (p_i − p_j) | `C[j] = D·invL` | korrekt; D ∝ r⁴ ist implizit |
| Kirchhoff: (L(D) + εI) p = b, ε = 10⁻⁷ | `matvec`, `solve` (PCG, Jacobi) | korrekt; ε-Wahl begründet |
| Adaptation: dD/dt = f(\|Q\|) − γD, f = q^μ/(1+q^μ) | semi-implizites Euler: D⁺ = (D + dt·f)/(1 + dt·(γ + λ·Licht)) | korrekt, unbedingt stabil im Zerfallsterm |
| Obergrenze D ≤ 1/γ | folgt aus f ≤ 1 | korrekt. Mit Signalterm gilt D ≤ (1 + sigGrow)/γ |
| Restdicke D_min = 10⁻⁴ | heuristisch, begründet (Labyrinth) | vertretbar |
| Einspeisung | eine Quelle +1, alle anderen −1/(K−1); I₀·max(GW,GH)/80·√(K−1) | **heuristisch, gitterabhängig** (s. M1, m2) |
| Gitter | k×k-Blöcke, ~10⁴ Knoten, 8er-Nachbarschaft, Diagonale √2 | Diskretisierung bevorzugt 8 Richtungen (Anisotropie, s. m10) |

Löser: PCG mit höchstens 30 Iterationen, Toleranz 10⁻³ (relatives Residuum), Warmstart je
Quelle. Die Pumpfelder bekommen nur ≥ 5 bzw. 15 Iterationen und werden abwechselnd verfeinert.
Siehe M8.

### 2.4 Peristaltik (Alim et al. 2013) – `pumpSources()`

- Volumenquelle je bedecktem Knoten: A·sin(ωt − k·u), mit
  A = cover·(1 + foodPump·food)·(1 + sigPump·sig) und Wellenlänge = Körperlänge·`waveLen`.
- Weil das System linear ist, ergibt sich p(t) = P_c sin ωt − P_s cos ωt mit zwei stationären
  Lösungen. Der zeitliche Mittelwert von Q² ist (Q_c² + Q_s²)/2. Mathematisch korrekt, **unter
  der Annahme quasistatischer Strömung ohne Wandnachgiebigkeit** (kein Speicherterm C·dp/dt).
- Der Mittelwert jedes zusammenhängenden Netzteils wird abgezogen (Volumenerhaltung). Korrekt
  und notwendig.
- Normierung: Σ|A| = 2, **unabhängig von der Körpergröße** (s. M6).
- `pulsePeriod` = 90 s geht **nur in die Darstellung** ein (`render.js:559`). In der Dynamik
  zählt nur das zeitliche Mittel. Die Pendelströmung ist also nicht zeitaufgelöst (s. M6).

### 2.5 Verzögerte Anpassung (Marbach et al. 2023)

F ← F + (q − F)·Δt/τ mit τ = `shearDelay` = 120 s. Das ist ein Tiefpass 1. Ordnung auf |Q|, also
eine **Glättung**, keine reine Totzeit. Marbach beschreiben eine Verzögerung der Antwort und eine
Abhängigkeit von netzweiten Größen. Der zweite Teil fehlt im Modell (SCIENCE.md 1.4 nennt ihn,
umgesetzt ist er nicht).

### 2.6 Signalstoff (Alim 2017; Kramar & Alim 2021) – `signalStep()`

- Freisetzung: v ← v + (1 − v)·min(1, 0,5·Δt/min), gesättigt bei 1.
- Transport: symmetrischer Austausch pro Kante, k = min(0,1, (0,15·F + 0,01·min(1, D+0,2))·Δt/min·6).
- Zerfall: Halbwertszeit 10 min (Annahme).
- Wirkung: dD/dt += 2,5·(s̄_Kante − s̄_Netz)·D/(1+γD).

Bewertung: Das ist **reine Diffusion mit flussabhängigem Koeffizienten, keine Advektion**. Für
Taylor-Dispersion gilt D_eff = κ + U²a²/(48κ), sie skaliert also **quadratisch** mit der
Geschwindigkeit U = Q/(πa²), nicht linear mit Q. Der Abzug des Netzmittels macht den Term im
Mittel über **Knoten** null, nicht im Mittel über **Röhrenvolumen**. Volumen bleibt damit nicht
erhalten. Die Faktoren 6, 0,01 und 0,1 sind ohne Herleitung.

### 2.7 Organismus: Masse, Schleim, Zusammenhalt

| Regel | Formel / Code | Herkunft |
|---|---|---|
| Massenvorrat | reserve += eat·foodYield·Q(diet); Wachstum −1; Rückbau +0,998; Grundumsatz −1·10⁻⁵·n pro Schritt | phänomenologisch; Zahlen geschätzt |
| Rückbau | p = (0,03·Schleim + 0,03·Hunger)·(1−fed), ×8 an Fadenenden | eigene Regel |
| Schleim | m += 0,03·(1−m) pro Schritt; Halbwertszeit 48 h | Reid 2012 qualitativ; **48 h nicht belegt** |
| Meiden | Sinnesfeld −20·m; Wachstum auf Schleim mit p = 0,5·m unterdrückt | Reid 2012 qualitativ |
| Zusammenhalt | Yokoi-Zahl N8 > 1 verbietet das Leeren einer Zelle; ≥ 2 Nachbarn am Ziel | digitale Topologie; keine biologische Größe |
| „Satt“ | Futter im 5×5-Umfeld | eigene Regel |
| Kalibrierung | 0,047 Zellen/Schritt · 0,24 mm / 2,7 s = 15 mm/h **[nachgerechnet: stimmt]** | Ziel 1,5 cm/h (Übersichten) |

### 2.8 Ernährung (Dussutour et al. 2010)

- Güte: Q(x) = max(0,1; 1 − ((x − 0,67)/0,45)²), mit x = Eiweißanteil der Kost der letzten 6 h.
- Appetit: a = clip(1 + 6·(0,67 − x)·(2p − 1); 0,2; 3).

Bewertung: Dussutour et al. beschreiben eine **zweidimensionale** Leistungslandschaft über
Protein- **und** Kohlenhydratkonzentration. Das Wachstum hängt auch von der Gesamtkonzentration
ab, mit einem Einbruch bei hoher Zuckerkonzentration. Das Modell reduziert sie auf eine
eindimensionale Parabel im Verhältnis. Dass die Kost bei 62–64 % statt 67 % landet, ist **kein
offener Fehler, sondern zu erwarten**: Die Appetitregel ist ein Proportionalregler, und ein
reiner P-Regler hat einen bleibenden Regelfehler. Ein integrierender Anteil, etwa ein
Defizitspeicher, würde ihn beseitigen. Der Kontrollversuch (nur 20 % Eiweiß, Körper 4,5-mal
kleiner) folgt direkt aus Q(0,2) = max(0,1; 1 − 1,09) = 0,1, also 10 % Ertrag.

### 2.9 Bitterstoffe und Gewöhnung (Boisseau 2016; Boussard 2019)

- Abneigung: Schritt gelingt mit p = 1/(1 + bitterW·b·s), Empfindlichkeit s = 1/(1 + I/K), K = 0,1.
- Aufnahme: dI/dt = (b − I)/6 h, nur solange b > I. Vergessen: Halbwertszeit 24 h.
  Durchmischung je Körperstück: τ = 1,5 h.

Bewertung: Die Idee „das Gedächtnis ist der aufgenommene Stoff“ folgt Boussard 2019 und ist gut
gewählt. Das Einkompartiment-Modell kann aber, wie die Autoren selbst feststellen, Aufbau über
Tage **und** volle Erholung nach 2 Tagen nicht zugleich erklären. Naheliegende Alternativen:
(a) eine sättigende Ausscheidung (Michaelis-Menten) oder (b) zwei Kompartimente, also schnelle
Aufnahme in den Plasmastrom und langsamer Speicher. Bei Salz bieten sich auch eine
Konzentrationsschwelle oder ein Hill-Exponent n > 1 in s = 1/(1 + (I/K)ⁿ) an. Damit fällt die
Gewöhnung nach der Pause steiler ab, obwohl der Gehalt nur mäßig sinkt.

### 2.10 Umwelt

| Größe | Formel | Bewertung |
|---|---|---|
| Temperatur | a = 2,5^((T−22)/10) | Q₁₀ = 2,5 aus der Pulsperiode geschätzt: Faktor 5–10 zwischen 22 °C und 1 °C ergibt Q₁₀ ≈ 2,2–3,0 **[nachgerechnet]**. Plausibel |
| Hitze | ×max(0, 1 − (T − 30)/6) | Annahme |
| Trockenheit | ×max(0,05; (rh − 20)/40) unter 60 % | Annahme |
| Kälteschub | 17 °C, 55 % → a = 0,632·0,875 = 0,553 **[nachgerechnet: stimmt mit „etwa 0,55“]** | – |

Ein einziger Aktivitätsfaktor skaliert Bewegung, Wachstum, Rückbau, Grundumsatz, Aderanpassung
und Puls gleich. Das ist eine starke Annahme. Verschiedene Prozesse haben in der Regel
verschiedene Q₁₀-Werte, und das Verhältnis von Wachstum zu Grundumsatz bestimmt, ob ein
Organismus bei Kälte verhungert.

### 2.11 Vorwegnahme (Saigusa et al. 2008)

- 24 Oszillatoren, Perioden 40–90 min (geometrisch verteilt); jeder Reiz setzt alle Phasen auf 0.
- Lernregel a_i += 0,45·max(0, cos φ_i)⁴; Erwartung E = max_i a_i·cos²φ_i·exp(−Δt/3 h).
- Verlangsamung um bis zu 60 % über einer glatten Schwelle (smoothstep zwischen E = 0,2 und 0,5).

Bewertung: Das Prinzip (Oszillatorbank mit verteilten Perioden) stammt aus dem Original. Lernregel,
Exponent 4, Schwellen und Zeitkonstanten sind eigene Erfindungen. Gemessen wird dann genau die
Größe, die die Regel erzeugt (s. M2). Die gemeldete Selektivität des Originals (60 min ja,
40/80 min nein) beruht laut SCIENCE.md auf einem Abbildungstext und sollte im Volltext geprüft
werden, bevor man sie als Modellfehler wertet.

### 2.12 Lebenszyklus

Stress wird linear aufsummiert, max(trocken, kalt, ½·Hunger im Dunkeln); nach 36 h folgt das
Sklerotium, nach 3 h Feuchte das Erwachen. Sporulation nach 96 h Hunger und 4 h Licht über 0,3.
Das ist deterministisch und auf Schwellen gebaut. Die Zahlen sind teils belegt (4 Tage Hunger,
Festlegung nach rund 4 h nach Daniel & Rusch 1962), teils angenommen (36 h, 3 h, Schwelle 0,3).
In Wirklichkeit ist die Sporulation zusätzlich von Licht**dosis** und Wellenlänge abhängig
(Phytochrom-/Blaulichtrezeptoren) und an einer Population stochastisch.

### 2.13 Messgrößen – `metrics.js`

| Maß | Definition hier | Definition bei Tero 2010 |
|---|---|---|
| Kosten | Länge des Hauptnetzes / MST-Länge | TL/TL_MST: vergleichbar |
| Umweg | mittlerer Netzweg / mittlerer MST-Weg | Transporteffizienz relativ zum vollständigen Graphen: **nicht vergleichbar** |
| Ausfallsicherheit | Längenanteil nicht auf Brücken | Wahrscheinlichkeit, dass ein Kantenausfall Knoten trennt: **nicht vergleichbar** |
| Front | Ableitung des Radius eines flächengleichen Kreises | – |

Die Netzmaße hängen von zwei willkürlichen Größen ab: der Schwelle für „starke Röhre“
(D·γ ≥ 0,2 bzw. 0,05) und der Blockgröße (3 mm). Die Front-Metrik setzt eine kreisförmige
Ausbreitung voraus. In einer Bahn wächst die Fläche aber linear mit der Länge (A = L·w), also gilt
r = √(Lw/π) und dr/dt ∝ v/√L. Die **angezeigte Geschwindigkeit sinkt dann mit der Zeit, auch bei
konstanter Frontgeschwindigkeit**. Der Test zum Kälterhythmus misst richtigerweise die Frontlage,
das Panel nicht.

---

## 3. Parameter: Herkunft

Ich habe die rund 90 Einträge in `DEFAULTS` grob nach Herkunft eingeordnet:

| Klasse | Beispiele | Anteil (ca.) |
|---|---|---|
| aus der Literatur übernommen | SA, RA, SO (Jones); Pulsperiode 90 s; shearDelay 120 s; dietTarget 0,67; sporeHunger 96 h; sporeCommit 4 h | ~15 % |
| aus Literatur abgeleitet/geschätzt | Q₁₀ 2,5; secPerStep (aus 1,5 cm/h); dishMM 140 | ~10 % |
| Annahme mit Begründung | heatLimit, humidity-Kurve, sigHalfLife, mucusHalfLife, habitK, uptake | ~25 % |
| an Tests/Szenarien nachgestellt | habitForget 12→24 h; flowScale /80; √(K−1); iters 30 statt 15; lightDecay 1 statt 3 im Szenario; foodPump; cohesion; tear; tipRetract | ~30 % |
| numerische/technische Größen | EPS, D_MIN, tubeEvery, Blockgröße, Schwellen | ~20 % |

Das Verhältnis aus freien Parametern und unabhängigen Zielgrößen ist ungünstig. Ohne
Sensitivitätsanalyse lässt sich nicht sagen, welche Ergebnisse robust sind und welche an einer
bestimmten Einstellung hängen.

---

## 4. Hauptkritikpunkte (major)

### M1 – Gemischte Zeitbasis, Ergebnisse hängen vom Raster ab

`secPerStep` wird mit der Zellgröße skaliert (`secPerStep = 2,7·mmPerCell/0,24`). So bleibt die
**Frontgeschwindigkeit** in mm/h ungefähr gleich. Dieser Ansatz setzt voraus, dass alle übrigen
Prozesse ebenfalls „in Zellen pro Schritt“ invariant sind. Das gilt aber nur für die Front. Die
übrigen Raten fallen in zwei Gruppen:

- **in physikalischer Zeit** (über `secPerStep` umgerechnet): Schleimabbau, dietMemory,
  Aufnahme/Vergessen der Bitterstoffe, Signal, shearDelay, Lebenszyklus, Vorwegnahme, Puls;
- **pro Schritt** (also in Sekunden rasterabhängig): Spur- und Duftzerfall, Diffusion, eat,
  growth, turnover, starve, tear, Grundumsatz `metab`, Schleimablage `mucusDep`, Röhrenzeitschritt
  `tdt` (nur mit `activity` skaliert, nicht mit `secPerStep`).

Folgen **[nachgerechnet]**:

- Duftdiffusion 12,8 → 19 mm²/h, Duftreichweite 1,2 → 1,8 mm je e-Faktor (584 → 389 Zellen).
- Röhrenrelaxation τ_D ≈ tubeEvery·secPerStep/(tdt·γ) = 54 s → 81 s.
- Grundumsatz pro Stunde: 1·10⁻⁵·3600/2,7 = 0,013 bzw. 0,0089 Agenten pro Agent und Stunde.

Ein Rasterwechsel ändert damit das Verhältnis von Duftreichweite zu Schalengröße, von
Röhrenanpassung zur Wanderung und von Hunger zu Wachstum. Die Doku stellt fest, dass der Pilz auf
kleinen Rastern (Handy) weniger Quellen erreicht. Das ist vermutlich eine Folge davon.

**Forderung:** Alle Raten in physikalischen Einheiten (1/s, mm²/s) angeben und pro Schritt mit
Δt = secPerStep umrechnen: k_Schritt = 1 − exp(−k·Δt), D_Zelle = D·Δt/Δx². Danach eine
Konvergenzstudie über mindestens drei Raster.

### M2 – Eingebaute Regeln werden als nachgebildete Versuche dargestellt

| Versuch | Ergebnis | entsteht es oder ist es eingebaut? |
|---|---|---|
| Labyrinth, Tokio | kürzester Weg, Netz | **entsteht** aus der Tero-Dynamik (bekannte Eigenschaft) |
| U-Falle | sauber entkommt, beschichtet nicht | **teilweise**: Meiden ist eingebaut (mucusW, mucusGrowth). Der Ausgang aus der Falle entsteht aus Meiden, Duft unter der Barriere und Massenbilanz |
| Diät | Kost nahe 2:1 | **eingebaut**: Appetitregel zieht zum Zielwert 0,67 |
| Brücke/Gewöhnung | gewöhnt schneller, stoffspezifisch | **eingebaut**: getrennte Speicher je Stoff, s = 1/(1+I/K) |
| Kälterhythmus | Verlangsamung zum erwarteten Zeitpunkt | **eingebaut**: Oszillatorbank mit expliziter Verlangsamung |
| Lichtgrenze | Knick an der Grenze | **entsteht** aus Tero-Dynamik mit ortsabhängigem γ (Nakagaki 2007 hat dasselbe Modell) |
| Signal/Prägung | Adern wachsen um den Reiz | **eingebaut** (sigGrow-Term) |

Bei den eingebauten Fällen sind die Tests **Verifikation** (der Code tut, was die Regel sagt),
keine **Validierung** (das Modell erklärt den Befund). EXPERIMENTS.md sollte das je Versuch
ausdrücklich so einordnen. Auf echte Vorhersagen hinweisen, etwa: „Bei Abstand 30 min sagt das
Modell … voraus.“

### M3 – Kalibrierung und Überanpassung

Mehrere Parameter wurden geändert, **damit ein bestimmter Test besteht**: habitForget 12 → 24 h,
iters 15 → 30, Fluss ×√(K−1) nach dem Tokio-Test, lightDecay 1 statt 3 im Lichtszenario,
Zusammenhaltsregeln nach Falle gegen Schale. Das ist im Entwicklungsalltag normal. Es
heißt aber, dass dieselben Daten zum Einstellen und zum Bestätigen dienten.

**Forderung:**

1. Kalibrierdaten und Prüfdaten trennen: welche Befunde wurden zum Einstellen genutzt, welche
   nicht.
2. Eine lokale Sensitivitätsanalyse (±50 % je Parameter) auf die Kerngrößen: Fallenaustritt,
   Kost, Netzkosten, Front.
3. Wo möglich, eine globale Analyse (Morris-Screening oder Sobol) über die etwa 20 wichtigsten
   Parameter.

### M4 – Statistik

- **U-Falle:** 6/6 gegen 0/6. Fisher exakt, zweiseitig p = 0,0022 **[nachgerechnet]**. Der
  Unterschied ist also signifikant. Der Vergleich mit Reid (beschichtet 0/6 gegen 8/24) ergibt
  p = 0,155. Das heißt: **mit 6 Seeds lässt sich keine Abweichung vom Original zeigen, aber auch
  keine Übereinstimmung**. Dazu kommt die verschiedene Beobachtungsdauer (34 h gegen 120 h).
  Für einen fairen Vergleich: Kaplan-Meier-Kurven bis 120 h, n ≥ 24.
- **Petrischale, Netzmaße:** n = 3, Kosten 1,67–3,68. Bei dieser Streuung ist der Mittelwert
  bedeutungslos. Nötig sind ≥ 20 Seeds mit Median und Quartilen.
- **Licht, Lichtgrenze, Brücke:** jeweils Seed 1, also n = 1. Das ist ein Einzelfall.
- **Training über Tage:** Die Wirkung „bei 4 von 6 Seeds“ braucht einen gepaarten Test oder
  ein gemischtes Modell; der Seed ist ein Zufallseffekt.

### M5 – Röhrendynamik: Zeitskala, Volumen, Gedächtnis

1. **Zeitskala.** τ_D ≈ 1 min (siehe M1). Im Labor dauert das Ausdünnen eines Netzes Stunden.
   Das Labyrinth bei Nakagaki 2000 brauchte mehrere Stunden bis zum kürzesten Weg. Die App stellt
   selbst fest: „die Adern passen sich in etwa einer Minute dem Fluss an“. Bei einer so schnellen
   Anpassung kann eine Prägung **nicht** überdauern, denn jede Information verschwindet in
   ≈ τ_D. Das erklärt das gescheiterte Gedächtnis vermutlich besser als das „fehlende ruhende
   Netz“.
2. **Keine Volumenerhaltung.** Die Tero-Gleichung erhält das Röhrenvolumen nicht. Bei Physarum
   ist das Gesamtvolumen begrenzt, und Marbach 2023 sowie Kramar & Alim 2021 betonen genau das
   als Grund für die Konkurrenz. Hier gibt es nur den Netzmittelwert des Signals, über Knoten
   gemittelt und nicht volumengewichtet.
3. **„Röhrenvolumen“ falsch definiert.** `shareD()` summiert D. Nach Poiseuille gilt aber
   D ∝ r⁴, das Volumen ist ∝ r²·L ∝ √D·L. Die Diagonalkanten (L = √2) gehen außerdem
   ungewichtet ein. Die Tabellen in SCIENCE.md 3.7 und EXPERIMENTS.md („Anteil des
   Röhrenvolumens“) messen also eine **r⁴-gewichtete Größe**. Diese überbetont dicke Röhren
   stark.
4. Bei Kramar & Alim entsteht das Gedächtnis durch die **Hierarchie** der Röhrendicken, die sich
   bei Volumenerhaltung nur langsam umordnet. Ein Term wie dD/dt = f(Q) − γD + λ·(V₀ − V(t))
   oder eine globale Normierung wäre der naheliegende nächste Schritt.

### M6 – Pendelströmung und Pumpe

1. **Nur Zeitmittel.** Die Pendelströmung (Periode 90 s) wird nicht zeitaufgelöst gerechnet. Die
   Anpassung erhält f(Q_rms), nicht ⟨f(|Q(t)|)⟩. Bei μ ≠ 1 und sättigendem f ist das nicht
   dasselbe (Jensen-Ungleichung). Bei μ = 1,3 dürfte der Unterschied klein sein, er sollte aber
   genannt werden.
2. **Doppelte Antriebe.** Der Tero-Futterfluss (eine Quelle, viele Senken) ist schon ein
   **Ersatz** für die zeitgemittelte Pendelströmung. Zusätzlich kommt die Peristaltik dazu
   (q² = q_f² + q_p²). Biologisch gibt es nur einen Antrieb, die Kontraktion. Futter
   verändert die Kontraktion (Alim 2017), es ist keine eigene Druckquelle. Mit `foodPump` ist das
   schon angelegt. Ich würde prüfen, ob der Tero-Teil im Modell Plasmodium ganz entfallen kann.
3. **Pumpleistung unabhängig von der Größe.** Σ|A| = 2 bedeutet: Ein doppelt so großer Körper
   pumpt pro Knoten halb so viel. Physikalisch skaliert das gepumpte Volumen mit dem
   Körpervolumen.
4. Quasistatische Lösung: Ohne Wandnachgiebigkeit gibt es keine Laufzeiteffekte. Das ist
   vertretbar, solange die Wellenlänge ≈ Körperlänge ist, wie bei Alim gezeigt.

### M7 – Netzmaße nicht mit Tero 2010 vergleichbar

Die Autoren sagen das selbst (SCIENCE.md 3.8). Damit fehlt aber der zentrale quantitative
Vergleich des Tokio-Szenarios. Vorschlag: Das Netz zu einem Graphen aus Städten und Kanten
skelettieren und die drei Maße **exakt nach Tero 2010** berechnen: TL/TL_MST, MD/MD_MST, FT.
Dann ist ein Vergleich mit den publizierten Werten von Physarum und Bahn möglich.

### M8 – Nicht auskonvergierte Löser beeinflussen das Ergebnis

Der PCG bricht nach 30 Iterationen ab, die Pumpfelder nach ≤ 15. Auf langen, fast
eindimensionalen Fäden braucht CG O(N) Iterationen. Die Doku belegt selbst, dass die Wahl der
Iterationszahl das **Ergebnis** verändert: Mit 15 Iterationen rissen Umwege ab. Damit ist der
Iterationsabbruch faktisch ein Modellparameter, eine Art künstliche Dämpfung der Fernwirkung.

**Forderung:** Für die Messläufe der Doku einmal mit voller Konvergenz (Residuum 10⁻⁶)
vergleichen. Unterscheiden sich die Ergebnisse, gehört das als Einschränkung in die Doku.

---

## 5. Kleinere Punkte (minor)

- **m1 Begriffe.** SCIENCE.md 1.11 schreibt: „größeres γ zu Netzen nahe am MST“. In Tero 2010
  ist γ der **Exponent** von f(Q). Das entspricht dem μ der App, nicht ihrem γ (Abbau). Im
  Kontext der App ist das irreführend.
- **m2 Einspeisung.** Die App nutzt „eine Quelle, alle anderen Senken“, reihum. Nach meiner
  Erinnerung wählt Tero 2010 in jedem Schritt zufällig ein Paar aus Quelle und Senke, als
  Durchschnitt über Paarungen. Das bitte gegen das Supplement prüfen. Die Skalierung
  I₀·max(GW,GH)/80·√(K−1) ist empirisch, und das Verhältnis I₀/γ bestimmt nach Tero die
  Netzstruktur.
- **m3 Taylor-Dispersion** sollte mit der Geschwindigkeit quadratisch skalieren (2.6). Außerdem
  fehlt der advektive Anteil.
- **m4 Ernährung:** nur das Verhältnis, nicht die Konzentration. Der bleibende Regelfehler ist zu
  erwarten (2.8). Die 60-g/L-Grenze fehlt (bekannt).
- **m5 Gewöhnung:** ein Kompartiment, Exponent 1. Alternativen siehe 2.9. `uptake` = 6 h ist
  nicht belegt.
- **m6 Vorwegnahme:** Selektivität 40/80 min im Original prüfen. Lernregel und Konstanten sind
  eigene Annahmen und sollten als solche markiert werden (Tabelle 3.6 nennt „Saigusa 2008
  (Modell im Original)“ für die Lernregel, das ist zu stark).
- **m7 Front-Metrik:** setzt Kreisausbreitung voraus (2.13). In Bahnen ist sie systematisch zu
  niedrig.
- **m8 Licht:** „Lichtwirkung“ ist eine Zerfallsrate und keine Intensität. Im Plasmodium wirkt
  Licht über das abstoßende Duftfeld, das mit Diffusion weit über die beleuchtete Fläche reicht.
  Die Doku beobachtet das: Mit lightDecay = 3 reißt das Netz. Licht ist physikalisch ein
  scharfes Feld. Es sollte als eigenes Feld ohne Diffusion modelliert werden.
- **m9 Quellenqualität:** Wikipedia, eine CNRS-Pressemeldung und Angaben „laut Zusammenfassung“
  stützen Parameter. Die Kennzeichnung ist vorbildlich. Für eine wissenschaftliche Fassung
  müssen sie durch Primärquellen ersetzt werden, zum Beispiel Vogel & Dussutour 2016 statt der
  Pressemeldung oder die Arbeiten zur Pulsperiode bei Kälte (Wohlfarth-Bottermann) mit vollem
  Zitat.
- **m10 Gitteranisotropie:** Das 8er-Gitter bevorzugt Winkel in Vielfachen von 45°. Wege auf
  einem solchen Gitter sind im Mittel um einige Prozent länger als die euklidische Strecke
  (Mittelwert über alle Winkel ≈ 5,5 %). Die Längenmessung über Blockschwerpunkte mildert das,
  der Löser bleibt aber anisotrop.
- **m11 Kosten < 1** bei einer geraden Röhre (0,93): Die Röhre endet am Rand der Futterquelle, der
  MST misst von Mitte zu Mitte. Besser den MST ebenfalls von Rand zu Rand messen oder den
  Radius der Quellen abziehen.
- **m12 Schleim-Halbwertszeit 48 h** ohne Beleg. Reid et al. testeten beschichteten Agar ohne
  Angabe einer Abbaurate. Der Wert beeinflusst den Fallenversuch direkt.
- **m13 Ein Aktivitätsfaktor für alles** (2.10). Getrennte Q₁₀-Werte für Wachstum und Grundumsatz
  würden Kälte-Hunger-Effekte überhaupt erst möglich machen.
- **m14 Stochastik der Lebensphasen:** deterministische Schwellen; eine Hazard-Rate wäre
  realistischer.
- **m15 Reproduzierbarkeit:** Ohne Szenario läuft die App mit `Math.random`. Für die Messläufe
  ist der Seed gesetzt, das ist gut. Bitte in jeder Tabelle Commit, Raster, Seed und Schrittzahl
  nennen (meist erfüllt).

---

## 6. Stärken

- **Transparenz:** Fehlschläge (Gedächtnis), Abweichungen und verworfene Alternativen stehen mit
  Zahlen in der Doku. Das ist besser als in vielen Fachartikeln.
- **Saubere Numerik im Kern:** semi-implizites Euler, PCG mit Jacobi-Vorkonditionierung,
  Warmstart, ε-Erdung mit begründetem Wert, Volumenerhaltung der Pumpe je Netzteil, Einsicht in
  das lineare cos/sin-Splitting.
- **Mehrere Modellebenen** (Agenten, Röhren, Kombi, Plasmodium) erlauben einen didaktischen
  Vergleich.
- **Tests mit festen Seeds** und Werkzeuge zum Nachmessen (`tools/`).
- **Physikalischer Maßstab und Uhr** sind für eine Browser-Simulation selten und wertvoll, auch
  wenn sie noch nicht konsistent sind (M1).
- Gute Auswahl der Befunde: Die zitierten Arbeiten sind die einschlägigen Primärarbeiten.

---

## 7. Empfehlungen, nach Priorität

| Prio | Maßnahme | Aufwand |
|---|---|---|
| 1 | Alle Raten in SI-Einheiten, Umrechnung über Δt und Δx; Konvergenztest über 3 Raster (M1) | mittel |
| 1 | Je Versuch angeben: eingebaut, teilweise entstanden oder entstanden (M2) | gering |
| 1 | `shareD` auf Volumen √D·L umstellen, Tabellen neu messen (M5.3) | gering |
| 2 | Röhrenzeitskala physikalisch kalibrieren (Minuten bis Stunden), Volumenbeschränkung einführen, dann Gedächtnis erneut testen (M5) | mittel |
| 2 | Statistik: ≥ 20 Seeds, Median/IQR, Fisher bzw. Kaplan-Meier; Falle bis 120 h (M4) | Rechenzeit |
| 2 | Sensitivitätsanalyse ±50 % für die etwa 20 wichtigsten Parameter (M3) | mittel |
| 3 | Netzmaße exakt nach Tero 2010 auf einem skelettierten Graphen (M7) | mittel |
| 3 | Löser-Konvergenz prüfen (M8) | gering |
| 3 | Taylor-Dispersion ∝ U², Advektion (m3); Licht als scharfes Feld (m8) | gering |
| 3 | Ernährung als 2D-Landschaft mit Konzentration; integrierender Regler (m4) | mittel |
| 3 | Gewöhnung mit zwei Kompartimenten oder Hill-Exponent (m5) | gering |
| 4 | Begriffe (m1), Primärquellen (m9), Front-Metrik (m7), MST von Rand zu Rand (m11) | gering |

---

## 7a. Stand der Umsetzung (Prio 1)

| Maßnahme | Stand | Ergebnis |
|---|---|---|
| M1 Raten in physikalischen Einheiten, Konvergenztest | **umgesetzt, Konvergenz teilweise** | Im Modell Plasmodium sind Zerfall, Abgabe, Ablage, Fressen, Grundumsatz, Rückbau und Röhrenanpassung Raten pro Sekunde. Diffusion ist eine Konstante in mm²/s, die Sensordistanz eine Länge. Die Werte gelten auf dem Eichraster 389×287 (dort bitgleich, alle 33 Tests grün) und werden für andere Raster umgerechnet. Duftreichweite (1,86 mm) und Röhrenzeit (81 s) sind jetzt rasterunabhängig. Die erkundete Fläche stimmt nach 3 h auf ±2 %, nach 6 h auf ±12 % (vorher Faktor > 2). Die erste Stunde und die Zahl erreichter Quellen hängen weiter vom Raster ab. Grund sind vermutlich die Nachbarschaften, die noch in Zellen zählen. Siehe SCIENCE.md 3.9, `tools/convergence.js` |
| M2 Einordnung entstanden oder eingebaut | **umgesetzt** | Tabelle und je Versuch eine Zeile „Art“ in EXPERIMENTS.md |
| M5.3 Röhrenvolumen √D·L | **umgesetzt** | `shareVolume()` statt `shareD()`; Tabellen in SCIENCE.md 3.7 und EXPERIMENTS.md neu gemessen, altes Maß in Klammern (`tools/memory.js`). Am Befund ändert sich nichts: Prägung während des Reizes ja, Gedächtnis danach nein |

## 7b. Stand der Umsetzung (Prio 2: M4 und M5)

| Maßnahme | Stand | Ergebnis |
|---|---|---|
| M5 Röhrenzeit und Volumen | **umgesetzt** | Röhrenzeit τ_D = 900 s in physikalischer Zeit (vorher 81 s); Röhrenvolumen Σ√D·L je bedecktem Knoten auf 0,7 begrenzt; Gedächtnis-Versuch mit ruhendem Netz. Erstmals bleibt nach dem Reiz eine Spur, gesichert über 20 Seeds bis 2 h danach (30 min: p < 0,001; 2 h: p = 0,014), nach 4 h nicht mehr nachweisbar. Beide Werte sind an diesem Versuch ausgewählt (M3 bleibt offen). SCIENCE.md 3.10 |
| M4 Statistik | **umgesetzt** | `tools/stats.js` mit Wilson, Fisher, Wilcoxon und Bootstrap; 149 Läufe, Rohdaten in `data/stats.jsonl`, Auswertung in `data/stats-summary.md`. U-Falle bis 120 h mit je 24 Seeds: sauber 24/24, beschichtet 12/24, beides nicht vom Original unterscheidbar (p = 1,0 bzw. 0,38). Die frühere Abweichung „beschichtet 0/6“ war ein Artefakt der kurzen Beobachtung. SCIENCE.md 3.11 |

Weitere Befunde aus M4:

- Die Stoffspezifität der Gewöhnung ist in jedem Seed bitgleich mit dem ungewöhnten Lauf. Sie ist
  vollständig eingebaut (bestätigt M2).
- Der Kälterhythmus wirkt im Mittel (p = 0,009), aber nur in 15 von 20 Seeds. Die Testschwelle
  war an Seed 1 eingestellt und ist jetzt aus der Verteilung begründet.
- Das Röhrenmodell ist deterministisch. Für Labyrinth, Tokio und Licht ist n = 1 korrekt.

Noch offen: M3 (Sensitivitätsanalyse), M6, M7, M8 und die Punkte aus Abschnitt 5.

## 8. Fazit

Das Projekt reiht bekannte Modelle richtig aneinander und dokumentiert seine Grenzen ehrlich.
Die Grundgleichungen (Jones, Tero, Poiseuille, Kirchhoff, Peristaltik nach Alim) sind korrekt
umgesetzt. Schwächen gibt es an drei Stellen: in der **Zeitbasis**, die nicht durchgängig
physikalisch ist; in der **Darstellung**, die eingebaute Regeln als nachgebildete Befunde zeigt;
und in der **Statistik**. Werden diese Punkte behoben, und wird vor allem die Röhrenzeitskala
korrigiert, ist eine semi-quantitative Lern- und Forschungssimulation realistisch. Das
Röhrengedächtnis hätte dann eine echte Chance.
