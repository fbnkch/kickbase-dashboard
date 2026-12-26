# Lokal entwickeln

Für eine Vorschau mit der mitgelieferten Beispielsaison genügt es, [index.html](../index.html) nach dem Herunterladen im Browser zu öffnen. Die Vorschau startet keinen Datenabruf.

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| [src](../src) | Dashboard, Kaderplanung, Berechnungen und Datenzusammenführung |
| [styles](../styles) | Layout und Darstellung der Ansichten |
| [daten](../daten) | Spielerzuordnung, CSV-Vorlagen und Spielplan |
| [scripts](../scripts) | Abruf öffentlicher Quellen, Liga-Abgleich, Datenexport und Build |
| [desktop](../desktop) | Windows-Fenster, WebView2, Installer und Updateprüfung |
| [tests](../tests) | Berechnungen, Browserabläufe, Datenimport und Paketprüfung |

## Umgebung und Tests

Für den Desktop-Build brauchst du Windows x64, .NET Framework 4.8, Python 3.13, Node.js 24 und Microsoft Edge mit WebView2. Führe die Befehle im Projektverzeichnis aus.

```powershell
npm ci
npx playwright install chromium
python -m pip install beautifulsoup4 cryptography pywin32
npm run check
npm test
npm run test:daily
npm run test:ui
```

Die Browsertests verwenden lokale Testkonten und simulierte Antworten. Sie brauchen keine Zugangsdaten. Die Tests in [first-start.cjs](../tests/first-start.cjs) und [league-browser.cjs](../tests/league-browser.cjs) prüfen getrennt, wie Werte in die Oberfläche gelangen und wie die Webapp gelesen wird.

## Windows-Paket bauen

```powershell
npm run desktop -- --unsigned
npm run test:desktop
```

Das Setup liegt unter `dist\Kadercheck-Setup.exe`. Der Build lädt die Laufzeiten nach `.desktop-build\cache` und prüft ihre Prüfsummen. Der private Schlüssel für offizielle Releases ist nicht im Repository enthalten. Weitere Hinweise stehen unter [Programmupdates](updates.md).

## Beispieldaten und Exporte

`npm run demo` erzeugt anhand des Spielerindex die simulierte Saison neu und aktualisiert die beiden CSV-Vorlagen. Dabei werden generierte Dateien im Projekt überschrieben. `npm run season` schreibt die ergänzenden Auswertungen nach `dist/exports`.

Das Setup übernimmt ausschließlich die in [share.py](../scripts/share.py) aufgeführten Dateien. Prüfe neue Abhängigkeiten vor dem Hinzufügen. Ligen, Anmeldeprofile, private CSVs, SQLite-Dateien und Veröffentlichungsschlüssel gehören nie ins Paket oder in einen Commit.
