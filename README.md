# Kadercheck

**Ein lokales Kickbase-Dashboard für die Bundesliga 2026/27.** Wie viel kannst du für einen Stürmer über Marktwert bieten, wenn dir noch zwei Verteidiger fehlen? Im Kaderplan probierst du das direkt auf dem Spielfeld aus. Daneben siehst du, wie sich dein Restbudget und die erwarteten Punkte verändern.

[**Für Windows herunterladen**](https://github.com/fbnkch/kickbase-dashboard/releases/latest/download/Kadercheck-Setup.exe) · [Alle Versionen](https://github.com/fbnkch/kickbase-dashboard/releases) · [Daten und Modell](#daten-und-modell) · [Selbst bauen](#selbst-bauen)

![Kaderplan mit einer 4-3-3-Formation, verbleibendem Budget und möglichen Alternativen im Sturm](docs/screenshots/planer.png)

> Die Screenshots zeigen die **Beispielsaison**. Die historischen Spielerleistungen, Preise und daraus berechneten Prognosen im Download sind simuliert. Für deine Analyse kannst du eigene Saisonwerte als CSV laden. Marktwerte, News, Aufstellungen und deine Ligen haben jeweils einen eigenen Datenstand.

## In die erste Liga wechseln

1. Lade das [Setup](https://github.com/fbnkch/kickbase-dashboard/releases/latest/download/Kadercheck-Setup.exe) herunter und installiere es unter Windows 10 oder 11 auf einem x64-PC. Du brauchst Microsoft Edge. Falls WebView2 fehlt, fragt Kadercheck vor der Installation nach.
2. Öffne **Kadercheck Desktop** über das Startmenü. Melde dich im separaten Browserfenster direkt bei Kickbase an. Wenn du das Fenster schließt, kannst du die App ohne Liga ausprobieren.
3. Wähle links deine Liga. Über **Kader** und **Transfers** gelangst du zu deinen Spielern und zum Markt. Die Planung löst keine Gebote oder Transfers aus.
4. Über **CSV öffnen** bekommst du eine Vorlage. Nach dem Import bleibt die Saison in deinem lokalen Profil gespeichert. Mit **Beispielsaison laden** entfernst du den Import.

### Spieler vergleichen

Die Spielerliste zeigt den tatsächlichen Punkteschnitt und die erwarteten Punkte pro Einsatz nebeneinander. Im Profil siehst du, wie stark ein Spieler von Toren und Vorlagen abhängt. Über das Punkteprofil findest du Spieler mit ähnlichen Werten. Welche Vergleiche möglich sind, hängt von den verfügbaren Aktionsdaten ab.

![Spielerliste mit Punktedifferenz und geöffnetem Profil samt Vorschau auf die nächsten fünf Partien](docs/screenshots/spieler.png)

### Das Restprogramm einschätzen

Wähle unter **Teams → Matchups** eine Position. Die Skala reicht von **1** für leicht bis **5** für schwer. Die nächsten fünf Spiele zählen der Reihe nach **30, 25, 20, 15 und 10 Prozent**. Ein Klick auf einen Verein zeigt Gegner und Spielort. Unter **Aufstellungen** siehst du die voraussichtliche Elf, sobald eine passende Prognose vorliegt.

![Matchups für Verteidiger mit den kommenden Gegnern von Mainz und der jeweiligen Schwierigkeit](docs/screenshots/matchups.png)

## Daten und Modell

Die bisherige Saison und die nächsten Spiele beantworten unterschiedliche Fragen.

- **Saison-xPts** ersetzen den Punktebeitrag von Toren und Vorlagen durch die Erwartungswerte aus xG und xA. Beispiel für einen Stürmer mit 800 Punkten, vier Toren und 5,5 xG bei unveränderten Vorlagenwerten. Die Differenz von 1,5 Toren ergibt bei 80 Punkten je Tor zusätzlich 120 Punkte. Bei zehn Einsätzen stehen damit 80 tatsächliche Punkte pro Spiel einem Erwartungswert von 92 gegenüber.
- **Prognose** berücksichtigt unter anderem Einsatzchance, Minuten, Heimvorteil und Gegner. Eine große Lücke in der Hinrunde garantiert keine Aufholjagd.
- **CSV** benötigt UTF-8 und Semikolon als Trennzeichen. Lass einen Spieltag ohne Einsatz leer. Eine Null bedeutet, dass der Spieler eingesetzt wurde und null Punkte geholt hat. Bei der einfachen Vorlage schätzt die App Minuten aus dem Saisonschnitt und ordnet frühere Gegner dem angegebenen Verein zu. Bei Vereinswechseln kann das abweichen.

| Bereich | Quelle und Grenzen |
| --- | --- |
| Liga und Transfermarkt | Sichtbare Seiten der [Kickbase-Webapp](https://play.kickbase.com/) im eigenen Browserprofil. Änderungen der Webapp können den Abgleich unterbrechen. |
| Marktwerte | [Kickbased](https://kickbased.de/kickbase-marktwerte/). Ein neuer Preis ersetzt keine fehlenden Einzelpunkte. |
| Bundesliga-News und Personal | [LigaInsider](https://www.ligainsider.de/) und [kicker](https://www.kicker.de/bundesliga). Öffne die verlinkte Originalmeldung für den vollständigen Artikel. |
| Spielplan und Ergebnisse | Daten von [OpenLigaDB](https://www.openligadb.de/lizenz). Die enthaltenen Spielplandaten und ihre aufbereiteten Fassungen stehen unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). |

Im **Datencheck** stehen Zeitstempel und fehlgeschlagene Abrufe je Quelle. Die öffentlichen Abrufe hängen von der jeweiligen Website ab. Beachte die Nutzungsbedingungen und verwende nur Daten, auf die du zugreifen darfst. Kadercheck ist ein unabhängiges Projekt ohne offizielle Verbindung zu Kickbase.

## Updates und lokale Daten

Ab Version 1.1.0 prüft die Windows-App beim Start die jüngste stabile GitHub-Veröffentlichung. Ein Klick auf die Versionsnummer wiederholt die Prüfung. Die App prüft die RSA-Signatur der Update-Datei, die Dateigröße und die SHA-256-Prüfsumme des Setups. Schließe die App nach dem Datenabgleich, um das Update zu installieren. Beim nächsten Öffnen läuft die neue Version.

Das erste Setup hat keine Windows-Authenticode-Signatur. Verwende den Download aus diesem Repository. Für eine vorhandene Version 1.0 ist die Installation einmal von Hand nötig.

Die Desktop-App speichert Daten unter `%LOCALAPPDATA%\Kadercheck\Desktop`. Das Anmeldeprofil liegt unter `%LOCALAPPDATA%\Kadercheck\Community\Liga-Browser`. Updates und Deinstallation lassen diese Ordner bestehen. Auf gemeinsam genutzten PCs sollte jede Person ein eigenes Windows-Konto verwenden. Teile den Downloadlink und behalte Sicherungen deiner Kaderpläne für dich.

## Selbst bauen

Für die Offline-Vorschau reicht es, [index.html](index.html) lokal im Browser zu öffnen. Der Desktop-Build benötigt Windows x64, das .NET Framework 4.8, Node.js 24 und Python 3.13. Die Abhängigkeiten für die Windows-App werden während des Builds heruntergeladen.

```powershell
npm ci
npx playwright install chromium
python -m pip install beautifulsoup4 cryptography pywin32
npm run check
npm test
npm run test:daily
npm run test:ui
npm run desktop -- --unsigned
npm run test:desktop
```

Der lokale Build liegt unter `dist\Kadercheck-Setup.exe`. Der private Schlüssel für offizielle Updates ist ausschließlich beim Herausgeber vorhanden. [Hinweise zum Updateverfahren](docs/updates.md) erklären, welche Dateien zu einer Veröffentlichung gehören.

Das [Saisonmodell](model.js), die [Spielprognose](forecast.js) und der [Kaderplaner](planner.js) laufen lokal. Die [Beispielsaison](scripts/demo.cjs) lässt sich mit `npm run demo` neu erzeugen. Das überschreibt die generierten Beispieldateien im Projekt. Die [Screenshots](tests/screenshots.cjs) entstehen mit `node tests/screenshots.cjs` in einem leeren Offline-Profil.

Die mitgelieferte Schrift Barlow Condensed steht unter der [SIL Open Font License](assets/OFL.txt).
