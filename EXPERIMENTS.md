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

---

## Petrischale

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
- **Abweichungen.**
  - Das Netz bleibt nah an einem Baum mit einzelnen Schleifen. Im Original bleiben, je nach
    Futtermenge, mehr Querverbindungen.
  - Auf kleinen Rastern (Handy) erreicht der Körper in gleicher Zeit weniger Quellen.

## Labyrinth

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

- **Vorbild.** Reid et al. 2012 (*PNAS* 109:17490):
  - Plasmodium in einer U-förmigen Barriere, Glukose hinter dem Boden des U;
  - auf sauberem Agar entkamen 23 von 24, auf schleimbeschichtetem 8 von 24 in 120 h.
- **Aufbau.**
  - Modell Plasmodium.
  - U-Barriere, unter der der Duft durchdiffundiert.
  - Glukose hinter dem Boden.
  - „+“: die ganze Schale ist mit Schleim beschichtet.
- **Ergebnis** (389×287, 6 Seeds, bis 30 000 Schritte ≈ 34 h):
  - sauber 6/6 nach 16–33 h;
  - beschichtet 0/6.
  - Beides ist als Test abgesichert.
- **Abweichungen.**
  - Gemessen sind 34 h statt 120 h. Auf beschichtetem Agar entkam bis dahin keiner; bei Reid
    entkam ein Drittel.

## Diät und Diät −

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
- **Abweichungen.**
  - Die Regelung erreicht 67 % nicht ganz.
  - Der Wachstumseinbruch bei sehr viel Zucker fehlt.

## Brücke und Brücke +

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
  - 4,1 h ungewöhnt;
  - 2,2 h gewöhnt;
  - 4,1 h, wenn an Chinin gewöhnt und die Brücke Koffein trägt: die Gewöhnung gilt für einen
    Stoff.
  - Verschmilzt ein ungewöhntes Stück mit einem gewöhnten, hat es nach 6 h fast den ganzen
    Gehalt (Vogel & Dussutour 2016).
- **Abweichungen.** Das Training über Tage ist nicht als Szenario da. „Brücke +“ startet
  gleich gewöhnt.

## Kälterhythmus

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
- **Abweichungen.** Das Modell lernt jeden Abstand von 40–90 min. Saigusa sahen bei 40 und
  80 min keinen Effekt.

## Licht und Licht − (neu in Phase 6)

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
- **Ergebnis** (Test, 389×287, Seed 1, 1500 Schritte): ohne Licht Kosten 0,93, davon 39 % der
  starken Röhren in der Scheibe; mit Licht Kosten 1,35 und 0 % in der Scheibe.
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
