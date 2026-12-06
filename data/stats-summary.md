# Statistik über viele Seeds (erzeugt mit `node tools/stats.js summary`)

Stand des Modells: nach M1 und M5 (SCIENCE.md 3.9, 3.10), Raster 389×287. Rohdaten: `data/stats.jsonl`.

## U-Falle (Reid et al. 2012: sauber 23/24, beschichtet 8/24 in 120 h)
- sauber: 24/24 entkommen in 120 h (100 %, 95 %-KI 86–100 %)
  - Anteil entkommen nach 24 / 48 / 72 / 96 / 120 h: 19/24 · 24/24 · 24/24 · 24/24 · 24/24
  - Zeit bis zum Futter (nur Entkommene): Median 21,2 (IQR 20,3–23,4, 95 %-KI 20,4–23,0), Mittel 23,4 ± 6,2, n = 24 h
  - am Ende lebend: 24/24
- beschichtet: 12/24 entkommen in 120 h (50 %, 95 %-KI 31–69 %)
  - Anteil entkommen nach 24 / 48 / 72 / 96 / 120 h: 0/24 · 1/24 · 6/24 · 8/24 · 12/24
  - Zeit bis zum Futter (nur Entkommene): Median 81,1 (IQR 63,0–103,5, 95 %-KI 62,5–104,5), Mittel 82,6 ± 24,4, n = 12 h
  - am Ende lebend: 24/24
- sauber gegen beschichtet: Fisher p < 0,001
- sauber gegen Reid (23/24): Fisher p = 1,000
- beschichtet gegen Reid (8/24): Fisher p = 0,380

## Petrischale nach 13,5 h (Netzmaße, SCIENCE.md 3,8)
- verbundene Quellen: Median 4,0 (IQR 3,0–4,0, 95 %-KI 3,5–4,0), Mittel 3,8 ± 1,0, n = 20
- Kosten (÷ MST): Median 2,12 (IQR 2,00–2,59, 95 %-KI 2,02–2,40), Mittel 2,63 ± 1,11, n = 20
- Umweg (÷ MST-Weg): Median 1,51 (IQR 1,44–1,65, 95 %-KI 1,45–1,62), Mittel 1,69 ± 0,53, n = 20
- Ausfallsicherheit: Median 0,44 (IQR 0,40–0,51, 95 %-KI 0,41–0,49), Mittel 0,48 ± 0,14, n = 20

## Diät (Dussutour et al. 2010: Ziel 67 % Eiweiß; Mittel der Futter 55 %)
- Kost (Eiweißanteil): Median 0,628 (IQR 0,612–0,642, 95 %-KI 0,615–0,640), Mittel 0,628 ± 0,023, n = 20
- Kost gegen 55 % (einfaches Mittel der Futter): Differenz Median 0,078 (IQR 0,062–0,092, 95 %-KI 0,065–0,090), Mittel 0,078 ± 0,023, n = 20; 20 größer, 0 kleiner; Wilcoxon p < 0,001
- Körper gemischt / nur Zucker: Median 4,08 (IQR 3,65–4,50, 95 %-KI 3,80–4,47), Mittel 4,01 ± 0,54, n = 20
- Körper gemischt gegen nur Zucker (Zellen): Differenz Median 2364 (IQR 2048–2638, 95 %-KI 2094–2607), Mittel 2286 ± 416, n = 20; 20 größer, 0 kleiner; Wilcoxon p < 0,001

## Brücke (Boisseau et al. 2016), Stunden bis zum Futter, ohne Wert = nicht in 13,5 h
- ohne Stoff: Median 1,9 (IQR 1,8–2,2, 95 %-KI 1,9–2,1), Mittel 2,1 ± 0,5, n = 20
- Chinin, ungewöhnt: Median 4,0 (IQR 3,4–5,4, 95 %-KI 3,4–5,3), Mittel 4,6 ± 1,9, n = 16 (4 ohne Wert)
- Chinin, gewöhnt: Median 2,5 (IQR 2,2–2,9, 95 %-KI 2,2–2,9), Mittel 2,7 ± 1,0, n = 20
- Koffein, an Chinin gewöhnt: Median 4,0 (IQR 3,4–5,4, 95 %-KI 3,4–5,3), Mittel 4,6 ± 1,9, n = 16 (4 ohne Wert)
- ungewöhnt gegen ohne Stoff: Differenz Median 2,2 (IQR 1,5–5,7, 95 %-KI 1,5–5,1), Mittel 4,3 ± 4,1, n = 20; 19 größer, 1 kleiner; Wilcoxon p < 0,001
- gewöhnt gegen ungewöhnt: Differenz Median -1,5 (IQR -5,6–-0,9, 95 %-KI -4,7–-1,0), Mittel -3,6 ± 4,0, n = 20; 1 größer, 19 kleiner; Wilcoxon p < 0,001
- Koffein (an Chinin gewöhnt) gegen ungewöhnt: Differenz Median 0,0 (IQR 0,0–0,0, 95 %-KI 0,0–0,0), Mittel 0,0 ± 0,0, n = 20; 0 größer, 0 kleiner; Wilcoxon p = 1,000

## Kälterhythmus (Saigusa et al. 2008), Front in mm/h
- trainiert, Verhältnis fällig / vorher: Median 0,53 (IQR 0,36–0,73, 95 %-KI 0,38–0,67), Mittel 0,69 ± 0,77, n = 20
- Kontrolle, Verhältnis: Median 1,04 (IQR 0,87–1,19, 95 %-KI 0,90–1,15), Mittel 1,15 ± 0,70, n = 20
- Verhältnis trainiert gegen Kontrolle: Differenz Median -0,53 (IQR -0,81–-0,01, 95 %-KI -0,72–-0,16), Mittel -0,46 ± 1,03, n = 20; 5 größer, 15 kleiner; Wilcoxon p = 0,009

## Gedächtnis (Kramar & Alim 2021): Anteil des Röhrenvolumens um den Reiz in %, Reiz von 1 h bis 2 h
- 1,5 h: mit 3,25 %, ohne 1,75 % (Mediane); mit − ohne: Differenz Median 1,46 (IQR 0,76–1,85, 95 %-KI 1,07–1,66), Mittel 1,73 ± 1,37, n = 20; 20 größer, 0 kleiner; Wilcoxon p < 0,001
- 2 h: mit 3,26 %, ohne 1,67 % (Mediane); mit − ohne: Differenz Median 1,60 (IQR 0,63–3,04, 95 %-KI 0,77–2,44), Mittel 1,83 ± 1,52, n = 20; 19 größer, 1 kleiner; Wilcoxon p < 0,001
- 2,5 h: mit 2,34 %, ohne 1,63 % (Mediane); mit − ohne: Differenz Median 0,84 (IQR 0,45–1,39, 95 %-KI 0,46–1,26), Mittel 1,11 ± 0,94, n = 20; 19 größer, 1 kleiner; Wilcoxon p < 0,001
- 3 h: mit 1,95 %, ohne 1,59 % (Mediane); mit − ohne: Differenz Median 0,41 (IQR 0,00–0,56, 95 %-KI 0,02–0,56), Mittel 0,36 ± 0,47, n = 20; 15 größer, 5 kleiner; Wilcoxon p = 0,003
- 4 h: mit 1,62 %, ohne 1,52 % (Mediane); mit − ohne: Differenz Median 0,12 (IQR -0,01–0,26, 95 %-KI 0,02–0,22), Mittel 0,18 ± 0,32, n = 20; 14 größer, 6 kleiner; Wilcoxon p = 0,014
- 6 h: mit 1,54 %, ohne 1,51 % (Mediane); mit − ohne: Differenz Median 0,05 (IQR -0,03–0,13, 95 %-KI -0,02–0,11), Mittel 0,07 ± 0,19, n = 20; 13 größer, 7 kleiner; Wilcoxon p = 0,097

## Licht (Nakagaki et al. 2007), Röhrenmodell
- Umweg mit Licht: Median 1,01 (IQR 1,01–1,01, 95 %-KI –––), Mittel 1,01 ± 0,00, n = 1; ohne: Median 0,91 (IQR 0,91–0,91, 95 %-KI –––), Mittel 0,91 ± 0,00, n = 1
- n = 1 mit Absicht: das Röhrenmodell ist deterministisch (Seeds 1 und 2 von Hand geprüft: bitgleich)

