# Datenquellen und Berechnung

| Bereich | Was die App verwendet |
| --- | --- |
| [Kickbase-Webapp](https://play.kickbase.com/) | Die sichtbaren Seiten für Teamwert, Budget, Kader, Aufstellung, Transfermarkt, eigene Gebote und Verkaufsangebote. Für die Bilanz zusätzlich Rangliste, Managerprofile und deine Transferhistorie. Von anderen Managern wird nur der Ligaschnitt, die Höchstpunktzahl und deine Platzierung je Spieltag gespeichert, keine Namen. Für die Spieler in deiner Liga gelten die dort angezeigten Preise, Punkte und Durchschnittswerte. |
| [Kickbased](https://kickbased.de/kickbase-marktwerte/) | Die öffentliche Marktübersicht ergänzt Preise, Tages- und Wochentrends, Gesamtpunkte und verfügbare Durchschnittswerte. Nur eindeutig zugeordnete Spieler werden übernommen. |
| [LigaInsider](https://www.ligainsider.de/) und [kicker](https://www.kicker.de/bundesliga) | Meldungen, Ausfälle und voraussichtliche Aufstellungen. Die App speichert Überschrift und Anfang einer Meldung und verlinkt den Originalartikel. Vollständige Artikel lädt sie nicht. |
| [OpenLigaDB](https://www.openligadb.de/lizenz) | Spielplan und Ergebnisse der Bundesliga. Daten und aufbereitete Spielpläne stehen unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). |

## Was beim Start passiert

Die Desktop-App öffnet ein eigenes Browserprofil und aktualisiert unabhängig davon die öffentlichen Quellen. Wenn du bereits angemeldet bist, erkennt sie deine Ligen automatisch. Schließt du das Fenster vor der Anmeldung, bleiben die öffentlichen Daten verfügbar. Ein fehlgeschlagener Abruf und ein echter Punktestand von null werden getrennt behandelt.

Der Liga-Abgleich liest die sichtbaren Webseiten. Er braucht keinen Zugang zu einer privaten API. Änderungen an der Webapp können den Abruf unterbrechen. Doppelte Ligennamen oder nicht eindeutig zuordenbare Spieler können dazu führen, dass eine Liga fehlt. Prüfe in diesem Fall den **Datencheck** und klicke erneut auf **Ligen aktualisieren**. Ein Strich bei der Restzeit bedeutet, dass Kickbase für das Angebot keine Frist anzeigt.

## Saisonwerte ergänzen

Speichere die Vorlage unter **CSV öffnen** und ersetze die Beispielwerte durch deine eigenen Daten. Verwende UTF-8 und Semikolon als Trennzeichen. Lass bei einem fehlenden Einsatz das Feld des Spieltags leer. Trage eine Null ein, wenn der Spieler eingesetzt wurde und null Punkte geholt hat.

Die importierte Saison bleibt im lokalen Profil. Sie dient als gemeinsame sportliche Grundlage für alle Ligen. Der Import ersetzt die Saisonwerte der Spieleransicht. Die Ansichten **Kader** und **Transfers** zeigen weiterhin den jeweiligen Ligastand. Mit **CSV entfernen** kehrst du zu den automatisch geladenen Daten zurück.

Die CSV enthält keine minutengenaue Einsatzhistorie. Kadercheck schätzt die Einsatzdauer aus dem Saisonschnitt. Er ordnet frühere Gegner dem angegebenen Verein zu. Nach einem Vereinswechsel kann das abweichen.

## Punkte einordnen

Die Saison-xPts ersetzen den Anteil der Tore und Vorlagen durch die Erwartungswerte aus xG und xA. Die [positionsabhängigen Punktwerte](../src/model.js) bestimmen, wie viel eine Abweichung ausmacht. Ein Stürmer mit vier Toren bei 5,5 xG erhält rechnerisch 120 zusätzliche Punkte. Bei zehn Einsätzen entspricht das 12 Punkten je Spiel.

Die [Prognose](../src/forecast.js) gewichtet unter anderem Einsatzdauer, Heimvorteil, gegnerische Stärke und Spielstil. Wenn Einzelspiele fehlen, bleibt die persönliche Prognose leer. Im Teamvergleich bleibt der Anteil der positionsbezogenen Gegnerpunkte dann neutral. Erst die Einzelwerte ermöglichen diesen Teil der Auswertung.

## Rating

Das [Rating](../src/rating.js) vergleicht einen Spieler mit anderen seiner Position zum gleichen Preis. 50 ist üblich, ab 80 lohnt er sich, unter 20 ist er überteuert.

| Anteil | Wert |
| --- | --- |
| 40 % | Punkte pro Spieltag in der Saison |
| 20 % | Punkte pro Spieltag in den letzten fünf Spieltagen |
| 40 % | xPts pro Spieltag in den nächsten fünf |

Verpasste Spiele zählen null. Die übliche Leistung ist eine Ausgleichsgerade über der Wurzel des Marktwerts. Ein Rating braucht mindestens drei Einsätze und 180 Minuten. Liegen nur Ligadaten vor, zählt allein die Saison. Gibt es auf einer Position weniger als zwölf Spieler, werden alle Positionen verglichen.

**Fair bis** ist der höchste Preis, bei dem das Rating noch 40 erreicht. Ein + heißt, dass kein Vergleichsspieler teurer ist. Beim Verkauf zählt trotzdem nur der Marktwert.

## Lokale Speicherorte unter Windows

- `%LOCALAPPDATA%\Kadercheck\Desktop` enthält Arbeitsdaten, WebView-Profil, importierte Saison und Pläne.
- `%LOCALAPPDATA%\Kadercheck\Community\Liga-Browser` enthält das Browserprofil der Anmeldung.
- `%LOCALAPPDATA%\Kadercheck\Updates` enthält geprüfte Programmpakete.

Updates und Deinstallation lassen deine persönlichen Daten bestehen. Über **Datencheck → Pläne sichern** exportierst du deine Planung. Teile die Sicherungsdatei oder das Browserprofil nicht mit anderen.
