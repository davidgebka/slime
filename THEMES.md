# Darstellungen (Themes)

Die Oberfläche hat zwei Darstellungen, **Labor** und **Artikel**. Beide zeigen dieselbe Simulation
mit denselben Bedienelementen; nur Aussehen, Anordnung und Begleittexte unterscheiden sich.
`sim.js`, `tubes.js` und `scenarios.js` wissen nichts von Darstellungen.

## Aufbau

| Schicht | Datei | Inhalt |
|---|---|---|
| Inhalt | `content.js` | alle Texte in normaler Schreibweise; Parameter mit getrennter Beschriftung, Symbol, Notation und Einheit; Artikeltexte, Legenden, Literatur |
| Markup | `ui.js` | baut Bedienfeld und Abb. 2/3 als neutrales Markup; Symbole sind leere `.ico-…`-Spans |
| Artikel | `article.js` | Titel, Zusammenfassung, Legende, Modelltext, Tabellenköpfe, Zitate, Literatur, Anmerkungen, Datenzeile |
| Abbildungen | `figures.js` | Zeitreihe (sechs Bilder a–f) und Verlauf der Messgrößen (kleine Vielfache, je eine Achse) |
| Darstellung | `themes.js` + `themes/*.css` | Stylesheet, Zuordnung Ansicht → Shader, Dezimalzeichen, Ort der Abbildungen |
| Zeichnen | `render.js` | Shader `pixel`, `body`, `gloss`, `schema`, `photo`; Farben aus den CSS-Variablen der Darstellung |

Ein Eintrag in `themes.js`:

```js
paper: {
  label: 'Artikel',
  views: { pixel: 'schema', body: 'body', gloss: 'gloss', photo: 'photo' },  // Ansicht → Shader
  darkfield: true,      // dunkle Ansichten mit Agar-Grund, Vignette, Körnung
  decimal: ',',         // 1,5 statt 1.5
  article: true,        // article.js rendert Titel, Legende, Literatur
  figures: 'article',   // Abb. 2/3 unter dem Artikel ('panel': im Bedienfeld)
}
```

`index.html` bindet alle Stylesheets ein (`<link id="theme-…">`) und schaltet vor dem ersten
Zeichnen die gewählte Darstellung frei: Adresse (`#tokyo-12~paper`) vor gespeicherter Wahl vor
Labor. Umschalten: `P` oder der Knopf.

## Neue Darstellung hinzufügen

1. `themes/<id>.css` anlegen. Die Farben, die der Renderer liest, als CSS-Variablen setzen:
   `--slime --food --poison --repel --wall --wall-edge`, für dunkle Ansichten `--ground`, für das
   Schema `--paper --ink`. Fehlende Variablen fallen auf Standardwerte zurück.
2. In `index.html` einen `<link rel="stylesheet" href="themes/<id>.css" id="theme-<id>">` ergänzen.
3. In `themes.js` einen Eintrag wie oben anlegen.
4. Elemente der Artikel-Darstellung tragen `.article-only`; eine Darstellung ohne Artikel blendet sie
   aus (siehe `themes/lab.css`).

## Konventionen der Artikel-Darstellung

Ausgerichtet an Nature:

- Abbildungen: Kleinbuchstaben fett als Teilbildbuchstaben (**a**, **b**), Legende „**Abb. 1 |** Titel.“,
  Maßstabsbalken im Bild, Zeit oben rechts nur im geeichten Modell Plasmodium (sonst Schritte in
  der Datenzeile), Nordpfeil im Szenario Tokio.
- Tabellen: drei Linien (über und unter dem Kopf, unter der letzten Zeile), „Tab. N |“ wird per
  CSS-Zähler fortlaufend nummeriert, Variablen kursiv (*μ*, *γ*, *I*₀), Notation nach Jones 2010
  (SA, RA, SO, SS, depT) aufrecht.
- Zitate: hochgestellt nach dem Satzzeichen, in Lesereihenfolge nummeriert, Bereiche als 1–3.
  Im Literaturverzeichnis stehen nur zitierte Werke, im Format
  „Tero, A. et al. Titel. *Science* **327**, 439–442 (2010).“ (bis fünf Autoren alle, sonst
  „et al.“; Preprints als „Preprint at …“).
- Anmerkungen mit †, ‡, § …; Zahlen mit Dezimalkomma und schmalem Leerzeichen als
  Tausendertrennung ab fünf Stellen (10 000).

In Artikeltexten (`content.js`, `article`) gilt: `*kursiv*`, `**fett**`, `[[schlüssel]]` oder
`[[a,b]]` für Zitate, `{{fn:id}}` für Anmerkungen. Die Schlüssel stehen in `refs`.

## Ansicht Foto

Der Shader `photo` ergänzt unterhalb der Zellgröße eine Feinstruktur, die die Simulation nicht
auflöst. Sie wird aus den simulierten Feldern abgeleitet und ist reiner Anzeigezustand:

- **Alter:** eine eigene GPU-Textur folgt der Körperdichte mit etwa 150 Schritten Zeitkonstante
  (`FS_AGE`, `advanceAge()`). Wo Körper ist, das Mittel aber noch niedrig, ist junge Front. Die
  Richtung vom alten Körper zur Front ist die Flussrichtung.
- **Struktur:** der simulierte Körper erscheint als glatte Röhre. An junger Front reicht ein Fächer
  etwas darüber hinaus: geschlossener, gekräuselter Saum, dahinter ein Adernetz (zelluläres
  Rauschen, entlang der Flussrichtung gestreckt) mit Löchern; im dicken Körper schimmern Adern durch.
  Das Muster ist an der Schale verankert, es wächst mit, statt zu flimmern.
- **Material:** Farbe nach Dicke (hellgrün, zitronengelb, dottergelb, orange in den Hauptadern aus
  Röhrenfeld bzw. Spur), Transluzenz, kleine harte Glanzlichter, Futter als Haferflocken, Grund
  schwarz oder Agar (Kontrollkästchen bzw. `G`), Vignette und Körnung.

Die Legende sagt das ausdrücklich („prozedural ergänzt, nicht simuliert“). Kosten: etwa das Doppelte
von Glanz.

## Abb. 2 und 3

- **Zeitreihe:** „Zeitreihe aufnehmen“ hält ab jetzt sechs Bilder im eingestellten Abstand fest
  (Bildabstand in Schritten). Die Bilder sind Kopien der Leinwand direkt nach dem Zeichnen.
- **Verlauf der Messgrößen:** abgetastet alle 25 Schritte (bei langen Läufen gröber, höchstens
  etwa 1500 Punkte). Gezeigt werden nur Werte, die die Simulation ohnehin führt: belegte Zellen
  bzw. Agenten (`sim.n`), Futterquellen im Netz (`tubes.active` von `tubes.terminals.length`),
  Massevorrat (`sim.reserve`). Eine Größe je Teilbild, eine Achse je Teilbild, Werte beim
  Überfahren, Tabellenansicht und CSV-Export.
- Weitere Messgrößen (etwa die Netzkennzahlen aus Phase 5 der Roadmap) kommen als Schlüssel in
  `keys()` und `sample()` in `figures.js` dazu, Beschriftungen in `content.js`
  (`article.figures.series`/`short`).

## Hinweis zum Zusammenführen mit Phase 2

Der Phase-2-Zweig (`claude/slime-mold-simulation-oubx0n`) ändert `render.js` (Kontraktionswelle:
`uWave`, `uWavePh`, `uWaveAmp`, `wave()`, `waveUniforms()`) und `main.js` (`T`-Taste, Statuszeile).
Beim Zusammenführen:

- `render.js`: Die Wellen-Uniforms und `wave()` gehören in den Composite-Shader wie bisher; der
  neue Schema-Shader (`schemaMode`) kann die Welle auslassen, die Dunkelfeld-Ansichten nutzen
  `body`/`gloss` und bekommen sie damit automatisch. `readColors()` ist jetzt robust gegen fehlende
  Variablen, sonst unverändert.
- `main.js`: Texte und Parameter stehen nicht mehr in `main.js`, sondern in `content.js`. Neue
  Parameter aus Phase 2 (`pump`, `foodPump`, `pulsePeriod` …) als Einträge in `C.params.bio`
  ergänzen; Symbole und Einheiten getrennt angeben.
