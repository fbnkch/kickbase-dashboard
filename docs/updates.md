# Programmupdates für Windows

Die App liest beim Start [Kadercheck.update aus dem neuesten stabilen Release](https://github.com/fbnkch/kickbase-dashboard/releases/latest/download/Kadercheck.update). Dafür sind weder ein GitHub-Konto noch ein persönlicher Zugriffsschlüssel erforderlich. Der Abruf überträgt keine Ligadaten. GitHub erhält dabei die üblichen Verbindungsdaten und die Programmversion.

Die Update-Datei enthält die Kennung der Windows-x64-App, die Versionsnummer, die Größe des Setups in Bytes und dessen SHA-256-Prüfsumme. Die letzte Zeile enthält die RSA-Signatur über die vier vorangehenden Zeilen einschließlich der Zeilenumbrüche. Das Programm enthält den [öffentlichen Prüfschlüssel](../desktop/update-public.pem).

Nach erfolgreicher Prüfung lädt Kadercheck nur eine höhere Version vom zugehörigen GitHub-Tag. Ein bereits geprüftes Paket lässt sich auch ohne Netz installieren. Der Updatehelfer wartet auf das Ende der App und prüft das Paket unmittelbar vor dem Start des Setups erneut. Der Installer entpackt die neue Version in einen separaten Ordner. Der bisherige Programmordner bleibt bis zum Austausch erhalten.

## Eine Version vorbereiten

1. Erhöhe die dreiteilige Nummer in [desktop/version.txt](../desktop/version.txt). Gleiche die Versionsangaben in den beiden npm-Dateien ab.
2. Prüfe, dass die Beispieldaten keine privaten oder fremden Leistungsdaten enthalten. Erzeuge sie bei Bedarf mit `npm run demo` und kontrolliere die Änderungen.
3. Führe die Tests aus der [README](../README.md) aus. Baue auf dem Veröffentlichungsrechner mit `npm run desktop` und prüfe mit `npm run test:desktop` sowie `python scripts/release_signing.py --verify`.
4. Erstelle auf GitHub einen Release-Entwurf mit dem Tag `vX.Y.Z` für genau den geprüften Quellstand. Hänge ausschließlich `dist/Kadercheck-Setup.exe` und `dist/Kadercheck.update` an. Veröffentliche beide zusammen als jüngste stabile Version.
5. Lade beide Dateien über den öffentlichen Downloadlink in einen leeren Ordner und vergleiche die SHA-256-Prüfsummen mit dem lokalen Build.

Eine neue Version braucht eine neue Nummer. Bereits veröffentlichte Pakete bleiben unverändert. Ein Fehler lässt sich mit einer höheren Korrekturversion beheben.

Der private Veröffentlichungsschlüssel ist an das Windows-Konto des Herausgebers gebunden. Er gehört weder ins Repository noch ins Setup. Geht der Zugriff verloren, können bestehende Installationen Updates mit einem anderen Schlüssel nicht prüfen. In diesem Fall ist eine erneute manuelle Installation über einen vertrauenswürdigen Weg nötig.
