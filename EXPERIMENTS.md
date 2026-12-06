# Versuche

Jedes Szenario bildet einen veröffentlichten Versuch nach. Je Versuch steht hier:

- das Vorbild mit seinem Protokoll;
- der Aufbau in der Simulation;
- was die Simulation zeigt, mit den Zahlen aus `test/run.js` oder einem Messlauf;
- wo sie abweicht.

Alle Zahlen gelten für den genannten Seed und die genannte Rastergröße. Ein anderer Seed oder
ein anderes Raster gibt ähnliche, aber nicht dieselben Werte. Biologie und Modellregeln stehen in
[SCIENCE.md](SCIENCE.md), das Röhrenmodell in [TUBES.md](TUBES.md).

Die **Messwerte** im Panel (Phase 5, `metrics.js`) gelten für alle Versuche, siehe
SCIENCE.md 3.8:

- Fläche, erkundete Fläche, Biomasse und Front-Geschwindigkeit;
- die Netzmaße nach Tero et al. 2010, jeweils gegen den minimalen Spannbaum (MST) der
  Futterquellen: Netzlänge, Kosten, Umweg und Ausfallsicherheit.

## Was ein Versuch zeigt: entstanden oder eingebaut

Ein nachgebildeter Versuch kann zweierlei zeigen (REVIEW.md, M2):

- **Entstanden.** Das Ergebnis folgt aus allgemeineren Regeln, die nicht für diesen Versuch
  gemacht wurden. Der Versuch prüft, ob das Modell den Befund *erklärt* (Validierung).
- **Eingebaut.** Eine Regel wurde nach dem Befund formuliert, und der Versuch misst genau die
  Größe, die sie erzeugt. Er prüft, ob der Code tut, was die Regel sagt (Verifikation). Er
  belegt nicht, dass der Mechanismus im Organismus so arbeitet.
- **Teilweise.** Ein Baustein ist eingebaut, das Ergebnis im Versuch hängt aber auch von
  anderen Regeln ab und ist nicht vorgegeben.

| Versuch | Art | Eingebaut ist | Entsteht |
|---|---|---|---|
| Petrischale | teilweise | Zusammenhalt des Körpers (Yokoi-Regel), stärkeres Pumpen auf Futter | das Adernetz zwischen den Quellen und seine Form |
| Labyrinth | entstanden | – | kürzester Weg aus der Tero-Dynamik (bekannte Eigenschaft des Modells, keine neue Erkenntnis) |
| Tokio | entstanden | – | das Netz zwischen den Städten (Tero-Dynamik) |
| Voronoi | entstanden | – | Linien gleichen Abstands (Eigenschaft des Jones-Modells) |
| U-Falle | teilweise | Meiden der eigenen Schleimspur | das Entkommen auf sauberem und das Steckenbleiben auf beschichtetem Agar |
| Diät | eingebaut | Zielverhältnis 2:1 und Appetit für den fehlenden Nährstoff | nur die Restabweichung vom Ziel (P-Regler) |
| Brücke, Training | eingebaut | stoffspezifische Gewöhnung, Speicher je Stoff, Vergessen | die Streuung zwischen Seeds; das Ansammeln über Tage aus Aufnahme und Halbwertszeit |
| Kälterhythmus | eingebaut | Oszillatorbank, Lernregel und Verlangsamung bei Erwartung | – |
| Licht, Lichtgrenze | entstanden | schnellerer Röhrenabbau im Licht (wie im Modell von Nakagaki 2007) | Ausweichen und Knick an der Grenze |
| Gedächtnis | eingebaut (Prägung), teilweise (Spur danach) | Weiten der Röhren mit viel Signal; Röhrenzeit und Volumengrenze an diesem Versuch gewählt | die Spur 1–2 h nach dem Reiz |

---

## Petrischale

- **Art.** Teilweise entstanden (siehe Tabelle oben).
- **Vorbild.** Der Grundversuch vieler Arbeiten, z. B. Tero et al. 2010 (*Science* 327:439):
  - das Plasmodium wird in der Mitte geimpft, die Futterstellen liegen ringsum;
  - es breitet sich als Fächer aus, findet die Quellen und baut sein Netz zu einigen
    kräftigen Adern zwischen ihnen um.
- **Aufbau.**
  - Modell Plasmodium.
  - 7 Futterstellen auf einem Ring.
  - Impfstück 7 % der Schalenbreite.
- **Ergebnis.**
  - Nach etwa 7 h (6000 Schritte bei 389×287) steht ein zusammenhängendes Adernetz zwischen
    4–6 von 7 Quellen (Test „dish“).
  - Messwerte nach 12 000 Schritten (≈ 14 h, 389×287, Seeds 1–3): siehe Tabelle in
    SCIENCE.md 3.8.
- **Statistik** (20 Seeds, 13,5 h, SCIENCE.md 3.11): verbunden Median 4 Quellen; Kosten 2,12
  (IQR 2,00–2,59), Umweg 1,51 (1,44–1,65), Ausfallsicherheit 44 % (40–51 %).
- **Abweichungen.**
  - Das Netz bleibt nah an einem Baum mit einzelnen Schleifen. Im Original bleiben, je nach
    Futtermenge, mehr Querverbindungen.
  - Auf kleinen Rastern (Handy) erreicht der Körper in gleicher Zeit weniger Quellen.

## Labyrinth

- **Art.** Entstanden aus der Tero-Dynamik.
- **Vorbild.** Nakagaki, Yamada & Tóth 2000 (*Nature* 407:470):
  - ein Labyrinth aus Agar wird ganz mit Plasmodium gefüllt, an zwei Ausgängen liegt Futter;
  - das Plasmodium zieht sich aus den Sackgassen zurück, bis nach einigen Stunden eine Röhre
    auf dem kürzesten Weg übrig bleibt.
- **Aufbau.**
  - Modell Röhren (Tero et al. 2007), Gitter voll gefüllt.
  - Futter an zwei Ausgängen.
- **Ergebnis.** Eine zusammenhängende Röhre zwischen den Quellen, ohne Sackgassen (Test „maze“,
  drei Seeds).
- **Abweichungen.**
  - Ohne Uhr: das Röhrenmodell zählt Schritte, nicht Stunden.
  - Bei zwei gleich langen Wegen bleiben im Modell oft beide stehen. Nakagaki sah das
    ebenfalls in einem Teil der Versuche.

## Tokio

- **Art.** Entstanden aus der Tero-Dynamik.
- **Vorbild.** Tero et al. 2010 (*Science* 327:439):
  - Haferflocken an den Orten von 36 Städten um Tokio;
  - Licht über Bergen und Küste schränkt das Gebiet ein;
  - das Netz des Plasmodiums gleicht dem Bahnnetz in Kosten, Effizienz und
    Ausfallsicherheit.
- **Aufbau.**
  - Modell Röhren.
  - 27 Städte als Futter.
  - Tokioter Bucht und Sagami-Bucht als Wand, Berge im Westen als Licht.
- **Ergebnis.**
  - Das Netz verbindet alle Städte (Test „tokyo“).
  - Messwerte nach 5000 Schritten (584×430): siehe SCIENCE.md 3.8.
- **Abweichungen.**
  - Das Meer ist eine Wand und kein Licht, sonst würde der Lichthof die Küstenstädte
    abschneiden.
  - Die Netzmaße sind auf einem Raster von etwa 3 mm gemessen und nicht auf dem Graphen der
    Originalarbeit. Darum sind sie nur untereinander vergleichbar, nicht mit den Zahlen von
    Tero et al.

## Voronoi

- **Art.** Entstanden aus dem Jones-Modell.
- **Vorbild.** Jones & Adamatzky 2015 (arXiv:1503.06973):
  - abstoßende Reize auf der Fläche;
  - das Agentenmodell bleibt auf den Linien gleichen Abstands, also auf einem
    Voronoi-Diagramm.
- **Aufbau.**
  - Modell Agenten.
  - 14 Abstoßer.
  - Fläche zu 90 % mit Agenten gefüllt.
- **Ergebnis.** Die Agenten meiden die Umgebung der Abstoßer (Test „voronoi“).
- **Abweichungen.** Keine bekannten. Das ist ein Modellversuch, kein Laborversuch.

## U-Falle und U-Falle +

- **Art.** Teilweise: Das Meiden der Spur ist eingebaut, das Entkommen nicht.
- **Vorbild.** Reid et al. 2012 (*PNAS* 109:17490):
  - Plasmodium in einer U-förmigen Barriere, Glukose hinter dem Boden des U;
  - auf sauberem Agar entkamen 23 von 24, auf schleimbeschichtetem 8 von 24 in 120 h.
- **Aufbau.**
  - Modell Plasmodium.
  - U-Barriere, unter der der Duft durchdiffundiert.
  - Glukose hinter dem Boden.
  - „+“: die ganze Schale ist mit Schleim beschichtet.
- **Ergebnis** (389×287, je 24 Seeds bis 120 h wie bei Reid, `tools/stats.js`, SCIENCE.md 3.11):
  - sauber 24/24 (95 %-KI 86–100 %), Median 21 h bis zum Futter;
  - beschichtet 12/24 (31–69 %), Median 81 h, keiner vor 48 h; alle leben am Ende;
  - sauber gegen beschichtet p < 0,001 (Fisher); gegen Reid sauber p = 1,0, beschichtet p = 0,38.
  - Der Test prüft Seed 1 bis 34 h: sauber entkommt, beschichtet nicht.
- **Abweichungen.**
  - Keine statistisch nachweisbare. Früher stand hier „beschichtet 0/6 in 34 h“. Das lag an der
    kurzen Beobachtung: Auf beschichtetem Agar entkommt der Pilz erst nach 2–5 Tagen.

## Diät und Diät −

- **Art.** Eingebaut: Das Zielverhältnis ist ein Parameter (`dietTarget`), der Appetit zieht
  dorthin. Der Versuch prüft die Regel, er erklärt die Regelung im Organismus nicht.
- **Vorbild.** Dussutour et al. 2010 (*PNAS* 107:4607):
  - das Plasmodium wählt zwischen Futtern mit verschiedenem Eiweißanteil;
  - es mischt sich eine Kost von etwa 2 : 1 (Eiweiß : Kohlenhydrat), bei der es am besten
    wächst.
- **Aufbau.**
  - 6 Futterstellen, abwechselnd 90 % und 20 % Eiweiß.
  - „−“: alle Futterstellen mit 20 % Eiweiß.
- **Ergebnis** (389×287, 3 Seeds, 8000 Schritte):
  - die Kost erreicht 62–64 % Eiweiß; der einfache Mittelwert der Futter wäre 55 %;
  - der Körper wird etwa 4,5-mal so groß wie in der Kontrolle.
- **Statistik** (20 Seeds, SCIENCE.md 3.11): Kost 62,8 % Eiweiß (95 %-KI 61,5–64,0 %), in allen
  20 Seeds über dem einfachen Mittel von 55 % (p < 0,001); Körper 4,1-mal so groß wie mit Zucker
  allein.
- **Abweichungen.**
  - Die Regelung erreicht 67 % nicht ganz.
  - Der Wachstumseinbruch bei sehr viel Zucker fehlt.

## Brücke und Brücke +

- **Art.** Eingebaut: Gewöhnung und Stoffspezifität sind Regeln. Entstanden ist nur, wie
  sich der Gehalt über die Tage ansammelt.
- **Vorbild.** Boisseau, Vogel & Dussutour 2016 (*Proc. R. Soc. B* 283:20160446):
  - Plasmodien kriechen täglich über eine Agarbrücke mit Chinin oder Koffein zum Futter;
  - anfangs zögern sie, nach einigen Tagen kaum noch;
  - die Gewöhnung gilt nur für den geübten Stoff und verschwindet nach einigen Tagen Pause.
- **Aufbau.**
  - Kasten, dessen einziger Ausgang eine Brücke von 12 mm × 3 mm mit Chinin ist.
  - Futter 8 mm hinter der Brücke.
  - „+“: der Pilz trägt schon Chinin in sich (Gehalt 0,5) und ist daran gewöhnt.
- **Ergebnis** (Test, 389×287): Futter erreicht nach
  - 2,1 h ohne Stoff;
  - 3,3 h ungewöhnt;
  - 2,2 h gewöhnt;
  - 3,3 h, wenn an Chinin gewöhnt und die Brücke Koffein trägt: die Gewöhnung gilt für einen
    Stoff.
  - Verschmilzt ein ungewöhntes Stück mit einem gewöhnten, hat es nach 6 h fast den ganzen
    Gehalt (Vogel & Dussutour 2016).
- **Training über Tage** (`tools/training.js`, 389×287, Seeds 1–6):
  - Protokoll:
    - jeden Tag 8 h in der Anordnung mit der Chinin-Brücke;
    - in den übrigen 16 h verliert der Pilz den aufgenommenen Stoff mit seiner Halbwertszeit
      (`habitForget` = 24 h);
    - nach 6 Trainingstagen folgen 2 Tage Pause, dann ein Test auf der Brücke.
  - Stunden bis zum Futter:

    | Seed | ohne Stoff | Tag 1 | Tag 2 | Tag 3 | Tag 4 | Tag 5 | Tag 6 | nach 2 Tagen Pause |
    |---|---|---|---|---|---|---|---|---|
    | 1 | 2,1 | 3,3 | 2,7 | 2,2 | 2,3 | 2,3 | 2,3 | 2,9 |
    | 2 | 1,6 | 5,9 | 4,5 | 4,0 | 5,2 | 3,9 | 3,5 | 6,1 |
    | 3 | 1,9 | 3,9 | 2,9 | > 12 | 9,4 | 4,7 | 10,5 | 3,9 |
    | 4 | 1,9 | 6,4 | 2,8 | 3,0 | 2,7 | 2,9 | 3,1 | 3,1 |
    | 5 | 2,4 | > 12 | 9,0 | > 12 | 3,4 | > 12 | 6,0 | 6,6 |
    | 6 | 1,9 | 3,0 | 2,7 | 2,3 | 2,2 | 3,6 | 2,1 | 2,4 |

  - Der Gehalt im Körper steigt in etwa 4 Tagen auf einen Gleichstand von etwa 0,25 zu
    Tagesbeginn. Nach 2 Tagen Pause sind etwa 0,06 übrig.
  - Bei 4 von 6 Seeds (1, 2, 4, 6) wird der Pilz von Tag 1 bis Tag 6 deutlich schneller,
    fast so schnell wie ohne Stoff. Bei Seed 3 und 5 findet er die Brücke an manchen Tagen
    gar nicht. Diese Streuung hat schon der ungewöhnte Pilz.
  - Nach der Pause wird er bei Seed 1, 2 und 6 wieder langsamer, bei Seed 4 nicht.
- **Statistik** (20 Seeds, SCIENCE.md 3.11), Stunden bis zum Futter, Median: ohne Stoff 1,9;
  ungewöhnt 4,0 (4 von 20 nicht in 13,5 h); gewöhnt 2,5. Ungewöhnt langsamer in 19/20, gewöhnt
  schneller in 19/20 (je p < 0,001). Koffein nach Chinin-Gewöhnung ist in jedem Seed bitgleich mit
  ungewöhnt: Die Stoffspezifität ist eingebaut.
- **Abweichungen.**
  - Die Rückkehr der Abneigung nach der Pause ist schwächer als bei Boisseau: dort kehrt sie
    ganz zurück, hier nur teilweise.
  - Mit der früheren Halbwertszeit von 12 h sammelte sich über die Tage nichts an. Bei 24 h
    sammelt sich genug an, aber nach 2 Tagen bleibt mehr übrig. Beides passt nicht zugleich
    zu einer einzigen Halbwertszeit; im Original wirkt das Vergessen offenbar anders als ein
    einfacher Zerfall.
  - Das Training ist ein Skript, kein Szenario im Panel. „Brücke +“ startet gleich gewöhnt.

## Kälterhythmus

- **Art.** Eingebaut: Die Verlangsamung zum erwarteten Zeitpunkt ist die Regel selbst.
  Eine echte Prüfung wäre eine Vorhersage, etwa für einen Abstand, den das Original nicht
  getestet hat.
- **Vorbild.** Saigusa et al. 2008 (*Phys. Rev. Lett.* 100:018101):
  - Plasmodien wandern in einer schmalen Agarbahn;
  - drei kühle, trockene Phasen im Abstand von 60 min bremsen sie;
  - danach werden sie zur Zeit der nächsten fälligen Phase von selbst langsamer;
  - eine einzelne spätere Phase ruft das wieder hervor.
- **Aufbau.**
  - Bahn 8 mm breit.
  - Schübe von 10 min (17 °C, 55 % Luftfeuchte) nach 1, 2 und 3 h.
- **Ergebnis** (389×287):
  - die Front wandert etwa 12 mm/h;
  - um 4 h fällt sie ohne Reiz auf 3,6 mm/h, die Kontrolle bleibt bei 10,7 mm/h;
  - ein einzelner Schub 6,5 h nach dem ersten ruft die Verlangsamung 60 min später wieder
    hervor.
- **Statistik** (20 Seeds, SCIENCE.md 3.11): Zum erwarteten Zeitpunkt sinkt die Front auf 53 %
  der vorherigen Geschwindigkeit (IQR 36–73 %), in der Kontrolle auf 104 % (87–119 %);
  langsamer als die Kontrolle in 15/20 Seeds, p = 0,009. Seed 1: 63 % (bis zur Überarbeitung
  nach REVIEW.md M5: 30 %).
- **Abweichungen.** Das Modell lernt jeden Abstand von 40–90 min. Saigusa sahen bei 40 und
  80 min keinen Effekt.

## Licht und Licht − (neu in Phase 6)

- **Art.** Entstanden: Eingebaut ist nur der schnellere Röhrenabbau im Licht.
- **Vorbild.** Nakagaki et al. 2007 (*Phys. Rev. Lett.* 99:068104):
  - ein Plasmodium verbindet auf einem Agarfeld zwei Futterquellen;
  - ein Teil des Feldes wird beleuchtet; Licht schadet dem Plasmodium;
  - die Röhre verläuft im Licht kürzer, als es der gerade Weg verlangte, und umso kürzer, je
    heller das Licht ist;
  - der Weg folgt dem kleinsten über die Strecke aufsummierten Risiko, bei starkem Licht gut,
    bei schwachem weniger.
- **Aufbau.**
  - Modell Röhren.
  - Zwei Futterquellen.
  - Eine beleuchtete Scheibe (Radius 20 % der kürzeren Seite) auf der geraden Verbindung, um
    12 % nach unten verschoben; so ist der Weg oben herum kürzer als unten herum.
  - Im Licht zerfallen Röhren schneller (`lightDecay` = 1 in diesem Szenario).
  - „−“: derselbe Aufbau ohne Licht.
- **Ergebnis** (Test, 389×287, Seed 1, 1500 Schritte): Weg zwischen den Quellen ohne
  Licht 0,91 × MST, 39 % der starken Röhren in der Scheibe; mit Licht 1,01 × MST und 0 % in
  der Scheibe.
  - Ohne Licht zieht sich das Netz auf die gerade Verbindung zurück.
  - Mit Licht läuft keine starke Röhre durch die Scheibe. Das Netz nimmt den kürzeren der
    beiden dunklen Umwege oben herum und ist dabei länger als der Spannbaum.
  - Bei 260×192 und 584×430 ebenso.
- **Abweichungen.**
  - Im Original ist eine Hälfte des Feldes beleuchtet, und der Weg knickt an der Grenze wie
    ein Lichtstrahl. Das Brechungsgesetz ist hier nicht nachgemessen: die Scheibe zeigt nur
    das Ausweichen.
  - Mit dem Standardwert `lightDecay` = 3 zerreißt das Netz, statt auszuweichen. Das Licht
    reicht über den Duft-Hof weit über die Scheibe hinaus.
  - Die Helligkeit lässt sich nicht stufenlos stellen. Sie entspricht dem „starken Licht“ des
    Originals.

## Lichtgrenze

- **Art.** Entstanden: Eingebaut ist nur der schnellere Röhrenabbau im Licht.
- **Vorbild.** Der Hauptversuch von Nakagaki et al. 2007 (*Phys. Rev. Lett.* 99:068104):
  - ein Teil des Feldes ist beleuchtet, eine Futterquelle liegt im Dunkeln, die andere im
    Licht;
  - die Röhre knickt an der Grenze wie ein Lichtstrahl: sie läuft im Dunkeln länger und im
    Licht kürzer;
  - je heller das Licht, desto weiter wandert der Knick und desto kürzer wird der Weg im Licht.
- **Aufbau.**
  - Modell Röhren.
  - Die untere Hälfte ist beleuchtet.
  - Eine Futterquelle oben links im Dunkeln, eine unten rechts im Licht.
  - Der Regler **Lichtwirkung** (Abschnitt Röhren) stellt ein, wie schnell Röhren im Licht
    zerfallen. Er entspricht der Helligkeit; das Szenario startet mit 1.
- **Ergebnis** (Test, 389×287, Seed 1, 1500 Schritte), bei Lichtwirkung 0 / 0,2 / 1:
  - Die Röhre quert die Grenze bei 50 % / 59 % / 79 % der Breite. Die gerade Linie quert
    bei 50 %.
  - Der Weg im Licht ist 100 % / 81 % / 57 % so lang wie auf der geraden Linie.
  - Bei 260×192 ergeben sich dieselben Werte.
- **Abweichungen.**
  - Die Lichtwirkung ist keine gemessene Helligkeit. Ein Brechungsgesetz mit dem Verhältnis
    der Risiken habe ich nicht nachgerechnet; gezeigt ist die Richtung des Effekts und dass er
    mit der Helligkeit wächst.
  - Bei Lichtwirkung 1 liegen die Röhren im Licht unter der Schwelle der Netzmaße (D·γ < 0,2).
    Sie sind im Bild zu sehen, das Panel zählt die Quellen aber als nicht verbunden.

## Gedächtnis und Gedächtnis −

- **Art.** Die Prägung während des Reizes ist eingebaut (`sigGrow`). Die Spur danach entsteht
  aus langsamen Röhren und begrenztem Volumen; beide sind aber an diesem Versuch eingestellt.
- **Vorbild.** Kramar & Alim 2021 (*PNAS* 118:e2007815118):
  - ein Futterreiz auf einem Adernetz setzt einen Signalstoff frei;
  - der Stoff wandert mit dem Plasmastrom und weitet die Adern in seiner Nähe, die übrigen
    werden dünner;
  - die neue Verteilung der Aderdicken bleibt, auch als der Reiz verbraucht ist: das Netz
    speichert, wo das Futter lag.
- **Aufbau.**
  - Modell Plasmodium. Die Simulation startet mit einem fertigen Netz:
    - sieben Futterquellen, sechs auf einem Ring und eine in der Mitte;
    - Adern entlang des Rings und drei Speichen;
    - die Adern tragen schon kräftige Röhren und liegen auf Schleim;
    - ruhendes Netz: kein Rückbau am Hinterende (`turnover` = 0), sonst wandert der Körper aus
      dem Netz weg (SCIENCE.md 3.10).
  - Nach 1 h landet ein Futterreiz auf der kräftigsten Ader nahe der Mitte zwischen zwei
    Ringquellen. Nach 2 h wird er entfernt.
  - „−“: dasselbe Netz ohne Reiz. Gemessen wird an derselben Stelle.
- **Ergebnis** mit langsamen Röhren (τ_D = 15 min) und begrenztem Volumen (SCIENCE.md 3.10),
  20 Seeds (`tools/stats.js`, SCIENCE.md 3.11). Anteil des Röhrenvolumens (√D·L der sichtbaren
  Röhren) im Umkreis von 20 Zellen um den Reiz, mit / ohne Reiz, Mediane:

  | | 1,5 h (Reiz liegt) | 2 h | 2,5 h | 3 h | 4 h | 6 h |
  |---|---|---|---|---|---|---|
  | mit / ohne | 3,3 / 1,7 % | 3,3 / 1,7 % | 2,3 / 1,6 % | 1,95 / 1,6 % | 1,6 / 1,5 % | 1,5 / 1,5 % |
  | mit > ohne | 20/20 | 19/20 | 19/20 | 15/20 | 14/20 | 13/20 |
  | Wilcoxon | p < 0,001 | p < 0,001 | p < 0,001 | p = 0,003 | p = 0,014 | p = 0,10 |

  - Solange der Reiz liegt, wachsen die Adern um ihn.
  - Nach dem Entfernen bleibt eine Spur, die über 1–2 h verblasst. Der Test prüft Seed 1 nach
    45 min Reiz und 30 min nach dem Entfernen.
  - Bis zur Überarbeitung (Röhrenzeit 81 s, kein Volumen, wandernder Körper) war die Spur
    30 min nach dem Entfernen weg (SCIENCE.md 3.7 und 3.10).
- **Abweichungen.**
  - Ein Gedächtnis über 1–2 h ist erreicht, ein dauerhaftes über viele Stunden nicht.
  - Röhrenzeit und Volumengrenze wurden an diesem Versuch ausgewählt (REVIEW.md, M3).
  - Das ruhende Netz ist eine Versuchsbedingung. Im Modell wandert der Körper auf eigenem Schleim
    sonst immer weiter.
