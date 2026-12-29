# Updates und Releases

## So aktualisiert sich die App

Beim Start liest Kadercheck die Datei `Kadercheck.update` aus dem [neuesten Release](https://github.com/fbnkch/kickbase-dashboard/releases/latest). Gibt es eine höhere Version, lädt die App das Setup und prüft Signatur, Größe und SHA-256-Prüfsumme. Danach erscheint ein Hinweis. **Installieren** schließt Kadercheck, führt das Setup aus und öffnet die App wieder. Ohne Klick folgt die Installation beim nächsten Schließen.

Schlägt das Setup fehl, bleibt die bisherige Version erhalten. Persönliche Daten rührt ein Update nicht an. GitHub erhält nur die üblichen Verbindungsdaten und die Programmversion.

`Kadercheck.update` enthält Kennung, Version, Größe und Prüfsumme des Setups und eine RSA-Signatur darüber. Der [öffentliche Schlüssel](../desktop/update-public.pem) steckt in der App.

## Eine Version veröffentlichen

1. Nummer in [desktop/version.txt](../desktop/version.txt), `package.json` und `package-lock.json` erhöhen.
2. Alle Tests aus [CONTRIBUTING.md](../CONTRIBUTING.md) ausführen.
3. Mit `npm run desktop` bauen, dann `npm run test:desktop` und `python scripts/release_signing.py --verify`. Der signierte Build steht der auf diesem PC installierten App sofort als Update bereit.
4. Den geprüften Commit mit `vX.Y.Z` taggen und ein Release mit `Kadercheck-Setup.exe` und `Kadercheck.update` anlegen.
5. Beide Dateien über den öffentlichen Link laden und die Prüfsummen vergleichen.

Veröffentlichte Pakete werden nicht ersetzt. Fehler behebt eine höhere Version.

Der private Schlüssel ist an das Windows-Konto des Herausgebers gebunden. Geht er verloren, nehmen installierte Apps keine Updates mehr an und müssen einmal von Hand neu installiert werden.
