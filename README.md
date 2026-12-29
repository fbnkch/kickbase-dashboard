<img src="docs/icon.png" width="64" alt="">

# Kadercheck

Kadercheck ist eine Windows-App für Kickbase. Sie liest deine Ligen und zeigt, welche Spieler ihr Geld wert sind.

[![Neueste Version](https://img.shields.io/github/v/release/fbnkch/kickbase-dashboard?label=Version)](https://github.com/fbnkch/kickbase-dashboard/releases/latest)
[![Tests](https://github.com/fbnkch/kickbase-dashboard/actions/workflows/tests.yml/badge.svg)](https://github.com/fbnkch/kickbase-dashboard/actions/workflows/tests.yml)

**[Für Windows herunterladen](https://github.com/fbnkch/kickbase-dashboard/releases/latest/download/Kadercheck-Setup.exe)**

![Kader als Spielerkarten mit Rating, Marktwert und Punkten, daneben die Aufstellung](docs/screenshots/kader.png)

## Funktionen

- **Rating:** vergleicht jeden Spieler mit anderen seiner Position zum gleichen Preis und nennt den höchsten Preis, der noch fair ist
- **Kader und Transfers:** Marktwert, Punkte, Form und Gewinn deiner Spieler, dazu Transfermarkt, eigene Gebote und der Kontostand danach
- **Bilanz:** deine Punkte im Vergleich zum Ligaschnitt, Teamwert und Verkäufe
- **Teams:** Schwierigkeit der nächsten fünf Gegner, auch nach Position
- **News:** Meldungen und Ausfälle von LigaInsider und kicker

![Rangliste nach Rating mit fairem Höchstpreis und Diagramm](docs/screenshots/rating.png)

![Schwierigkeit der nächsten fünf Gegner je Verein](docs/screenshots/matchups.png)

## Installation

Du brauchst Windows 10 oder 11 (x64) und Microsoft Edge.

1. Lade das [Setup](https://github.com/fbnkch/kickbase-dashboard/releases/latest/download/Kadercheck-Setup.exe) herunter und starte es. Windows warnt vor einem unbekannten Herausgeber, weil das Setup kein kostenpflichtiges Zertifikat hat.
2. Öffne **Kadercheck Desktop** und melde dich im Kickbase-Fenster an.

Deine Ligen erscheinen danach links. Ohne Anmeldung siehst du Marktwerte, News und Spielpläne. Neue Versionen meldet die App selbst.

Die erwarteten Punkte (xPts) brauchen eine CSV mit Einzelspielen. Ohne sie zählt im Rating nur die Saison. [Daten und Berechnung](docs/daten.md) beschreibt Format, Quellen und Modell.

## Datenschutz

Du meldest dich direkt bei Kickbase an. Ligen, Pläne und Anmeldung bleiben auf deinem PC. Kadercheck liest nur und gibt keine Gebote ab.

## Mitmachen

Fehler und Ideen gehören in die [Issues](https://github.com/fbnkch/kickbase-dashboard/issues). Wie du das Projekt baust und testest, steht in [CONTRIBUTING.md](CONTRIBUTING.md).

## Lizenz

Der Code steht unter der [MIT-Lizenz](LICENSE). Spielplandaten stammen von [OpenLigaDB](https://www.openligadb.de/lizenz) und stehen unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), die Schrift Hanken Grotesk unter der [SIL Open Font License](assets/fonts/OFL-HankenGrotesk.txt), die Icons unter der [Lucide-Lizenz](assets/icons/LICENSE-Lucide.txt).

Kadercheck ist ein unabhängiges Projekt und gehört nicht zu Kickbase. Spielerfotos und Wappen in den Screenshots sind nicht Teil des Setups.
