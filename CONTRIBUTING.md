# Mitmachen

Für kleine Fehler genügt ein Pull Request. Größere Änderungen besprich bitte vorher in einem [Issue](https://github.com/fbnkch/kickbase-dashboard/issues).

## Einrichten

Du brauchst Windows x64, Node.js 24, Python 3.13 und Microsoft Edge.

```powershell
npm ci
npx playwright install chromium
python -m pip install beautifulsoup4 cryptography pywin32
```

[index.html](index.html) zeigt im Browser eine Vorschau mit simulierter Saison.

## Testen

```powershell
npm run check
npm test
npm run test:daily
npm run test:ui
```

Die Tests brauchen keine Zugangsdaten. Das Windows-Paket baust und prüfst du so:

```powershell
npm run desktop -- --unsigned
npm run test:desktop
```

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src` | Oberfläche und Berechnungen |
| `styles` | Darstellung, Regeln in [docs/design.md](docs/design.md) |
| `scripts` | Datenabruf, Liga-Abgleich und Build |
| `desktop` | Windows-Fenster, Installer und Updates |
| `daten` | Spielerindex, Spielplan und CSV-Vorlagen |
| `tests` | Tests für alle Teile |

Das Setup enthält nur Dateien, die in [share.py](scripts/share.py) stehen. Neue Dateien trägst du dort ein.

## Branches und Commits

- Ein Branch je Thema, benannt nach der Änderung: `fix/league-sync`, `feat/season-review`, `docs/readme`
- Eine Änderung je Commit. Betreff auf Englisch, im Imperativ, höchstens 72 Zeichen: `Fix missing bids in the transfer list`
- Der Text darunter erklärt das Warum, wenn es nicht offensichtlich ist
- `main` bleibt lauffähig. Änderungen kommen per Pull Request mit grünen Tests

Ligen, Anmeldeprofile, eigene CSVs und Schlüssel gehören nie in einen Commit. Wie eine Version entsteht, steht in [docs/updates.md](docs/updates.md).
