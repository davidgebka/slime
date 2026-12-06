# Röhrenmodell und Kopplung mit dem Agentenmodell

Konzeptpapier für die drei Simulationsmodi **Agenten**, **Röhren** und **Kombiniert**.

## 1. Biologischer Hintergrund

Ein Physarum-Plasmodium ist ein Netz aus Röhren, durch das Protoplasma rhythmisch hin- und
herströmt. Röhren mit viel Durchfluss werden dicker, Röhren mit wenig Durchfluss verkümmern.
Futterquellen sind abwechselnd Quellen und Senken des Stroms. Aus dieser lokalen Rückkopplung
entstehen kürzeste Wege (Nakagaki 2000, Labyrinth) und Netze, die zwischen Kosten, Effizienz und
Ausfallsicherheit abwägen (Tero 2010, Tokio).

## 2. Das Röhrenmodell nach Tero et al. (2007, 2010)

Ein Graph aus Knoten *i* und Kanten (Röhren) *ij* mit Länge *L_ij* und Leitfähigkeit *D_ij*.

**Fluss (Hagen-Poiseuille):**  `Q_ij = D_ij / L_ij · (p_i − p_j)`

**Erhaltung (Kirchhoff):** An jedem Knoten summieren sich die Flüsse zur Einspeisung *b_i*:

    Σ_j  D_ij / L_ij · (p_i − p_j) = b_i

Das ist ein lineares Gleichungssystem `A·p = b`, und *A* ist eine gewichtete Graph-Laplace-Matrix.

**Anpassung der Röhren:**

    dD_ij/dt = f(|Q_ij|) − γ · D_ij ,      f(q) = q^μ / (1 + q^μ)

- *μ* (Selektion): Bei μ = 1 konvergiert das Netz bei zwei Futterquellen auf den kürzesten Weg.
  Bei μ > 1 konkurrieren die Röhren stärker, und es entstehen baumartige, sparsame Netze.
- *γ* (Abbau): Röhren ohne Fluss verschwinden mit der Rate γ.
- Die sättigende Funktion f begrenzt die Dicke auf höchstens 1/γ.

**Mehrere Futterquellen (Tero 2010):** In jedem Schritt wird eine Futterquelle zur Quelle
(+I₀), alle anderen werden gemeinsam zur Senke (je −I₀/(K−1)). Über die Zeit kommt jede Quelle
an die Reihe, und das Netz mittelt über alle Paarungen.

## 3. Umsetzung auf unserem Raster

### Grobes Knotengitter
- Das Röhrennetz liegt auf einem **gröberen Gitter**: Jeder Knoten fasst *k×k* Zellen zusammen.
  *k* wird so gewählt, dass es etwa 10.000 Knoten gibt (bei 584×430 Zellen ist k = 5).
- **8er-Nachbarschaft:** Waagrechte und senkrechte Kanten haben die Länge 1, diagonale √2.
  So entstehen Diagonalen statt Treppen. Gespeichert werden vier Kantenfelder pro Knoten:
  O, S, SO und SW.
- **Wände:** Ein Knoten ist gesperrt, wenn seine Mittelzelle eine Wand ist oder mindestens die
  Hälfte seiner Zellen. Eine Kante ist gesperrt, wenn die Verbindungslinie zwischen den
  Knotenmitten eine Wandzelle schneidet (abgetastet auf dem feinen Raster). Dadurch dringt
  auch durch dünne Wände nichts, und keine Röhre schneidet Ecken.
- **Futterquellen als Terminals:** Knoten, die Futterzellen enthalten, werden über die
  8er-Nachbarschaft zu zusammenhängenden Gruppen zusammengefasst. Jede Gruppe ist eine
  Futterquelle, ihre Einspeisung wird gleichmäßig auf ihre Knoten verteilt.
- Ändert sich die Karte (Wände, Futter gemalt oder aufgefressen), wird diese Topologie neu
  aufgebaut.

### Lösen des Gleichungssystems
- **Erdung:** Zur Diagonale kommt ein winziges ε = 10⁻⁷ hinzu, also `A = L(D) + ε·I`. Dadurch
  ist das System immer eindeutig lösbar (symmetrisch positiv definit), auch für abgeschnittene
  Netzteile. *Erkenntnis aus dem Test:* Mit ε = 10⁻³ summierte sich die Erdung über 10.000 Knoten
  so stark, dass der Strom neben der Quelle „in den Boden“ floss, statt lange Wege zu nehmen.
- **Verfahren:** konjugierte Gradienten mit Jacobi-Vorkonditionierung (PCG). Die Vorkonditionierung
  ist wichtig, weil sich die Leitfähigkeiten um viele Größenordnungen unterscheiden.
- **Warmstart je Futterquelle:** Für jede Futterquelle als Einspeiser wird ein eigenes
  Druckfeld gespeichert. Die Futterquellen kommen reihum dran, und jede Lösung startet von ihrem
  letzten Druckfeld. Weil sich *D* langsam ändert, reichen dann meist wenige Iterationen statt
  mehrerer hundert. Höchstens 30 Iterationen pro Lösung, bei ausreichender Genauigkeit früher
  Abbruch. Mit nur 15 rissen lange Umwege, etwa um eine Wand herum, anfangs ab.
- **Flussnormierung:** Anfangs verteilt sich der Zufluss über die ganze Gitterbreite. Damit der Fluss
  pro Röhre im empfindlichen Bereich von f(q) liegt, wird I₀ mit `max(GW, GH)/80` skaliert.
  Ohne diese Skalierung verkümmerte im Test alles, bevor sich ein Weg bilden konnte.
- **Viele Futterquellen:** Bei *K* Quellen erhält jede Senke nur 1/(K−1) des Zuflusses. Deshalb
  wächst I₀ zusätzlich mit √(K−1). *Erkenntnis aus dem Tokio-Szenario (27 Städte):* Ohne diesen
  Faktor zerfiel das Netz in über 20 Inseln, und die Röhren zu den äußeren Städten verkümmerten.
- **Zwei Futterquellen:** „A speist, B saugt“ ist genau das Negative von „B speist, A saugt“, und
  |Q| ist gleich. Statt abzuwechseln wird deshalb immer dasselbe Druckfeld weiter verfeinert.
- **Kosten** (gemessen): 2–7 ms pro Aktualisierung, viel am Anfang und wenig, sobald das Netz steht.
  Im kombinierten Modus wird jeden zweiten Simulationsschritt aktualisiert.

### Restdicke
Eine Röhre ohne Strom verkümmert bis auf eine unsichtbare Restdicke von 10⁻⁴, aber nie auf 0.
*Erkenntnis aus dem Labyrinth:* Anfangs ist das Druckfeld auf langen Wegen noch nicht aufgebaut,
und abgelegene Röhren erhalten kurz keinen Strom. Fielen sie auf exakt 0, konnten sie nie wieder
leiten, und der Weg blieb für immer unterbrochen (Seed 4). Mit Restdicke wachsen sie wieder, sobald
Strom ankommt. Ganz entfernt werden Röhren nur durch Gift, den Radierer oder Löschen.

### Licht und Gift
Wie bei Tero 2010 wirkt der Abstoßer wie Licht: In seinem Feld verkümmern Röhren schneller
(Abbau `γ + λ·Licht`), und das Netz weicht aus. Gift zerstört Röhren sofort.

### Darstellung
- Jede Kante mit nennenswerter Dicke wird als Linie in ein feines Feld `tube` gezeichnet
  (Maximum je Zelle). Die Amplitude ist `√(D·γ)`, so dass dickere Röhren nach dem
  Weichzeichnen breiter erscheinen.
- Der Renderer behandelt `tube` wie Schleimdichte. Dadurch funktionieren Pixel, Körper und Glanz
  ohne Sonderfall, und im Glanz-Modus werden dicke Röhren zu plastischen Adern.

## 4. Die drei Modi

### Agenten (wie bisher)
Jones-Modell mit Wachstum und Schrumpfen. Das Röhrennetz ruht.

### Röhren (Tero pur)
- Start: Das ganze freie Gitter ist mit Röhren der Dicke D₀ = 1 gefüllt, wie im Versuch, bei dem
  der Pilz die ganze Schale bedeckt.
- Mit mindestens zwei Futterquellen fließt Strom. Ungenutzte Röhren verkümmern, und übrig bleibt
  das optimierte Netz.
- **Werkzeuge:** *Impfen* füllt eine Fläche wieder mit Röhren, der *Radierer* schneidet Röhren
  durch, und Wände und Futter wirken sofort.
- Die Agenten werden in diesem Modus weder simuliert noch gezeichnet, bleiben aber erhalten.

### Kombiniert (Erkunden plus Optimieren)
Der biologisch stimmigste Ablauf: Die Agenten breiten sich aus und finden Futter, das Röhrennetz
optimiert die Transportwege innerhalb des bedeckten Gebiets, und die Röhren wirken auf die
Agenten zurück.

1. **Pilz → Röhren:** Die Bedeckung *c* eines Knotens ergibt sich aus Agentendichte und Spur
   in seinem Block (0…1). Eine Kante leitet mit `D_eff = min(c_i, c_j) · (D_basis + D)`.
   *D_basis* steht für die dünne Plasmaschicht, durch die anfangs Strom fließt. Außerhalb des
   Pilzes fließt nichts.
2. **Terminals** sind nur die Futterquellen, die der Pilz schon erreicht hat. Erst ab zwei
   verbundenen Quellen fließt Strom.
3. **Röhren → Agenten:**
   - **Lenkung:** Das Feld `tube` geht mit dem Gewicht *Kopplung* in das wahrgenommene Feld ein,
     zusammen mit Spur und Duft. Agenten folgen also den Adern.
   - **Versorgung:** Röhren transportieren Nährstoffe. Der Versorgungsgrad eines Agenten ist
     `max(Futternähe, Röhrenstärke)`. Er senkt die Sterberate durch Hunger und erhöht das
     Wachstum. Der Körper zieht sich deshalb auf die versorgten Adern zurück, und an versorgten
     Fronten wächst er weiter.

## 5. Parameter

| Parameter | Bedeutung | Standard |
|---|---|---|
| Selektion μ | Konkurrenz zwischen Röhren | 1,3 |
| Abbau γ | Verkümmern ungenutzter Röhren | 1,0 |
| Fluss I₀ | Stärke des Protoplasmastroms (gitternormiert) | 1,0 |
| Röhren-Tempo | Zeitschritt dt der Anpassung (Plasmodium: pro Schritt des Eichrasters, also eine Rate pro Sekunde, SCIENCE.md 3.9) | 0,1 |
| Kopplung | Gewicht der Röhren im Agentensinn | 20 |
| Versorgung | Wie stark Röhren Agenten ernähren (kombiniert) | 1,0 |
| D_basis | Leitfähigkeit der Plasmaschicht (kombiniert) | 0,1 |
| Löser-Iterationen | Höchstzahl PCG-Iterationen pro Lösung | 30 |
| λ (Licht) | Zusätzlicher Röhrenabbau unter Abstoßern | 3,0 |

Parameter-Sweep für zwei Futterquellen und eine Wand mit Lücke: Bei μ = 2 reißen Wege ab, bei
großem I₀ bleiben breite Bänder stehen. Fluss 1 mit μ = 1,3–1,5 ergibt den kürzesten Weg.

## 6. Grenzen und Vereinfachungen
- Das echte Shuttle-Streaming (Umkehr etwa alle 1–2 Minuten) wird durch das reihum wechselnde
  Einspeisen nur zeitlich gemittelt nachgebildet.
- Die Auflösung des Röhrennetzes ist gröber als die der Agenten. Gänge eines Labyrinths
  sollten deshalb mindestens etwa 2·k Zellen breit sein. Sie sollten aber auch nicht viel breiter als
  4·k sein: In breiten Gängen bleiben mehrere parallele Röhren stehen (Messung: Gänge von etwa 6
  Knoten ergaben mehrere Spuren, bei 3–4 Knoten bleibt eine Röhre).

## 7. Szenarien
| Szenario | Einstellungen | Messung |
|---|---|---|
| Labyrinth | Gänge ≈ 4·k, μ 1,3, Tempo 0,15 | Seeds 1–5: Weg nach 1500 Schritten durchgehend |
| Tokio | μ 2, Fluss 3 (×√26) | 27 Städte, nach 4000 Schritten ein zusammenhängendes Netz |
| Voronoi | Agenten, Abstoßer 45, kein Hunger | genau eine Zelle je Abstoßer |

Im Tokio-Szenario ist das Meer Wand und nicht Licht wie bei Tero: Das Lichtfeld einer ganzen
Bucht reichte bis an die Küstenstädte und schnitt sie ab.
- Die Kopplung ist phänomenologisch gewählt und nicht aus der Biophysik hergeleitet.
