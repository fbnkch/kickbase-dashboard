# Kadercheck, ein Kickbase Dashboard

Plane deine Startelf, vergleiche Spieler und prüfe das Restprogramm der Bundesliga. Kadercheck läuft auf deinem Windows-PC und liest die Ligen, die du in der Kickbase-Webapp siehst.

**[Windows-App herunterladen](https://github.com/fbnkch/kickbase-dashboard/releases/latest/download/Kadercheck-Setup.exe)**

[Releases](https://github.com/fbnkch/kickbase-dashboard/releases), [Daten und Berechnung](docs/daten.md), [Entwicklung](docs/entwicklung.md)

![Eigener Kader mit Marktwerten, Gewinnen, Punkten und Aufstellung im 3-4-3](docs/screenshots/kader.png)

*Aufnahme aus einem echten Kader vom 28. Dezember 2026. Der Ausschnitt zeigt keine Namen von Ligen oder Managern. Die abgebildeten Spielerfotos und Wappen stammen aus der lokalen Installation und sind im Setup nicht enthalten.*

## Erster Start

1. Installiere [Kadercheck für Windows](https://github.com/fbnkch/kickbase-dashboard/releases/latest/download/Kadercheck-Setup.exe). Du brauchst Windows 10 oder 11 auf einem x64-PC und Microsoft Edge. Falls WebView2 fehlt, bietet die App die Installation an.
2. Öffne **Kadercheck Desktop** und melde dich im separaten Browserfenster bei Kickbase an. Deine Ligen erscheinen links. Du brauchst keinen API-Schlüssel.
3. Wähle eine Liga. Unter **Kader** findest du deine Spieler mit Punkten, Prognose und Form sowie die Aufstellung. Unter **Transfers** siehst du den Markt und deine offenen Gebote. Die **Bilanz** vergleicht deine Punkte mit dem Ligaschnitt und zeigt Teamwert, Kadergewinn und deine besten und schlechtesten Verkäufe. Deine Änderungen im Planer bleiben lokal.

Ohne Anmeldung kannst du die öffentlichen Marktwerte, News und Spielpläne nutzen. Der **Datencheck** zeigt, welche Quellen zuletzt funktioniert haben. Nur wenn weder Kontodaten noch Marktwerte oder eine eigene Saison vorliegen, startet die gekennzeichnete Beispielsaison.

Mit dem Knopf **Ligen aktualisieren** oben rechts liest du Kader, Kontostand und Transfers aller angemeldeten Ligen neu ein. Öffne den **Datencheck**, um nur die Bundesliga-Daten oder alle Quellen abzurufen. Dort siehst du auch, welche Preise fehlen und wann jede Liga zuletzt geladen wurde.

**F11** schaltet das Vollbild ein und aus. Mit **Esc** verlässt du es. **Alt + ←** und **Alt + →** wechseln zwischen den zuletzt geöffneten Ansichten. Was ein Knopf ohne Beschriftung macht, steht im Hinweis, sobald der Mauszeiger darauf liegt.

## Was kostet die nächste Verstärkung?

Im **Planer** kannst du Positionen anklicken, die Formation wechseln und den geplanten Kaufpreis eintragen. Das Budget berücksichtigt deinen Aufpreis. Bei einem Gebot von 32 Mio. für einen Spieler mit 25 Mio. Marktwert bleiben dir also 7 Mio. weniger für die übrigen Positionen.

## Wer punktet unter seinen Möglichkeiten?

Die Spieleransicht zeigt Marktwert, Punkte und Schnitt. In deinem Kader und auf dem Transfermarkt haben die Werte der gewählten Liga Vorrang. Die Marktübersicht ergänzt die übrigen Spieler.

Für **Saison-xPts**, Spieltagsverläufe und persönliche Prognosen brauchst du eine Saison-CSV mit Einzelspielen, Minuten, xG und xA. Unter **CSV** am Seitenende findest du eine Vorlage. Fehlende Leistungsdaten bleiben offen.

![Nadiem Amiris Spielerprofil mit 1.320 Punkten und 1.578,5 erwarteten Punkten nach 13 Spieltagen](docs/screenshots/spieler.png)

*Das Beispiel zeigt echte Leistungsdaten bis Spieltag 13. Amiris Schnitt lag bei 101,5 Punkten. Aus seinen Chancen und Vorlagen errechnet das Modell 121,4 Punkte je Einsatz. Die Differenz ist keine Garantie für künftige Punkte.*

## Welche Gegner kommen als Nächstes?

Unter **Teams → Matchups** vergleichst du alle 18 Vereine. Die Skala reicht von **1** für leicht bis **5** für schwer. Die fünf Partien zählen mit **30, 25, 20, 15 und 10 Prozent**. Über den Positionsfilter kannst du zum Beispiel das Programm für Verteidiger vergleichen.

![Die nächsten fünf Gegner von Mainz mit Heimrecht und Schwierigkeitsgrad für die Abwehr](docs/screenshots/matchups.png)

## Was gibt es Neues?

**News** sammelt Meldungen von LigaInsider und kicker. Ein Klick öffnet den Anfang der Meldung in der App, darunter führt ein Link zum vollständigen Artikel. Du kannst nach Verein, Quelle und Stichwort filtern.

## Updates und Datenschutz

Die App sucht beim Start nach neuen Versionen und installiert geprüfte Updates nach dem Datenabgleich beim Schließen. Wer noch Version 1.0 nutzt, installiert das aktuelle Setup einmal manuell. Das erste Setup hat keine Windows-Authenticode-Signatur. [So prüft die App Updates](docs/updates.md).

Die Anmeldung erfolgt direkt bei Kickbase. Kadercheck veröffentlicht keine Kontodaten und gibt keine Gebote ab. Gespeicherte Ligen, Pläne und die Browseranmeldung bleiben auf dem PC. Nutze auf einem geteilten Rechner ein eigenes Windows-Konto.

Kadercheck ist ein unabhängiges Projekt. Die Spielplandaten stammen von [OpenLigaDB](https://www.openligadb.de/lizenz) und stehen einschließlich der aufbereiteten Fassungen unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Die mitgelieferte Schrift Archivo steht unter der [SIL Open Font License](assets/fonts/OFL-Archivo.txt).
