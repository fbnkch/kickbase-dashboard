"""Build the allowlisted Windows community package: python scripts/share.py."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]
# Deliberately no directory walks or globs: new public assets require a review here.
FILES = (
    'index.html', 'styles/styles.css', 'styles/room.css', 'styles/pitch.css', 'styles/radar.css', 'styles/league.css',
    'styles/clubs.css', 'styles/profile-drawer.css', 'styles/teams.css',
    'src/snapshot.js', 'src/fixtures.js', 'src/schedule.js', 'src/strategy.js', 'src/club.js',
    'src/club-view.js', 'src/review.js', 'src/tips.js', 'src/profile-drawer.js', 'src/styles-data.js', 'src/model.js', 'src/history.js',
    'src/events.js', 'src/team-news.js', 'src/daily.js', 'src/availability.js', 'src/forecast.js',
    'src/league.js', 'src/pitch.js', 'src/planner.js', 'src/radar.js', 'src/dashboard.js',
    'src/teams.js', 'src/bundesliga.js', 'styles/bundesliga.css', 'styles/signal.css', 'src/plans.js', 'src/desktop.js', 'styles/desktop.css', 'src/season-import.js', 'src/account-season.js',
    'assets/fonts/HankenGrotesk-latin.woff2', 'assets/fonts/HankenGrotesk-latin-ext.woff2', 'assets/fonts/OFL-HankenGrotesk.txt',
    'assets/icons/LICENSE-Lucide.txt',
    'daten/spieler-2026-27-st13.csv', 'daten/bundesliga-2026-27-st13.csv',
    'daten/spieler-index.json',
    'daten/liga-profile.json',
    'scripts/daily.py', 'scripts/history.py', 'scripts/league-live.cjs',
    'scripts/league-browser.cjs', 'scripts/league-career.cjs', 'scripts/share-setup.py', 'scripts/lineups.py', 'scripts/bundesliga_news.py',
    'scripts/share-start.cmd', 'package.json', 'package-lock.json',
)

INSTRUCTIONS = '''Kadercheck Community – Windows

1. ZIP vollständig in einen normalen Ordner entpacken.
2. Kadercheck.cmd doppelklicken.

Voraussetzungen: Windows 10/11, Node.js ab Version 20 mit npm und Python ab 3.9
mit venv/pip (python oder py -3 im PATH). Falls eines fehlt, von nodejs.org
beziehungsweise python.org installieren und den Starter erneut öffnen.
Für die erste Einrichtung ist Internet nötig. Der Starter installiert lokale
Abhängigkeiten und Chromium. Je nach Verbindung dauert das einige Minuten.
Es werden keine globalen npm- oder Python-Pakete installiert.

Im separaten Kickbase-Fenster selbst anmelden. Schließen überspringt den
Liga-Abgleich. Ohne Anmeldung siehst du nur die öffentlichen Daten.
Erneuter Doppelklick prüft öffentliche Tagesdaten und die eigenen Ligen.

Nutze ein eigenes Windows-Konto. Die Liga-Daten und das Kickbase-Profil liegen
unter %LOCALAPPDATA%\\Kadercheck\\Community. Der Standardbrowser speichert
deine Kaderpläne lokal. Das entpackte Paket bleibt sauber.
Eine neue ZIP-Version entpacken und deren Kadercheck.cmd starten: App-Dateien
werden aktualisiert, persönliche Liga- und Tagesdaten bleiben erhalten.
Weitergeben nur die ursprüngliche ZIP, niemals das private Arbeitsverzeichnis.
Zum Löschen das Dashboard und den Liga-Browser
schließen und %LOCALAPPDATA%\\Kadercheck\\Community entfernen.
Lösche gespeicherte Kaderpläne bei Bedarf auch im Standardbrowser.

Unabhängiges privates Projekt, kein offizielles Kickbase-Angebot.
Die enthaltenen Leistungsdaten sind simuliert.
Die Lizenz der Schrift Hanken Grotesk liegt unter assets/fonts/OFL-HankenGrotesk.txt, die der Lucide-Icons unter assets/icons/LICENSE-Lucide.txt. Spielplan von OpenLigaDB (ODbL 1.0).
Weitere Quellen stehen im Dashboard.
'''


def build(source=ROOT, output=ROOT / 'dist/Kadercheck-Windows.zip'):
    source, output = Path(source), Path(output)
    contents = {name: (source / name).read_bytes() for name in FILES}
    html = contents['index.html'].decode('utf-8')
    html = re.sub(r'<link\b[^>]*\bassets/kb/[^>]*>\s*', '', html, flags=re.I)
    if 'window.communityEdition=true' not in html:
        html = html.replace('</head>', '<script>window.communityEdition=true;</script>\n</head>')
    if 'window.communityEdition=true' not in html:
        raise ValueError('index.html: </head> für Community-Kennung fehlt')
    contents['index.html'] = html.encode('utf-8')
    for name in FILES:
        if name.endswith('.css'):
            css = contents[name].decode('utf-8')
            css = re.sub(r'@font-face\s*\{[^}]*assets/kb/[^}]*\}\s*', '', css, flags=re.I)
            contents[name] = css.encode('utf-8')
    package = json.loads(contents['package.json'])
    package.pop('scripts', None)
    contents['package.json'] = (json.dumps(package, ensure_ascii=False, indent=2) + '\n').encode('utf-8')
    contents['Kadercheck.cmd'] = contents.pop('scripts/share-start.cmd')
    contents['START-HIER.txt'] = INSTRUCTIONS.encode('utf-8-sig')
    # Fail closed when a new page dependency/download was not explicitly approved.
    for link in re.findall(r'(?:src|href)=["\']([^"\']+)["\']', html):
        if link.startswith(('#', 'https:', 'http:', 'data:')):
            continue
        if link not in contents and link not in ('leagues.local.js', 'daily.local.js'):
            raise ValueError('Nicht freigegebene HTML-Datei: ' + link)
    if any('.local.' in name or name.endswith(('.dpapi', '.eml', '.sqlite', '.key')) for name in contents):
        raise ValueError('Private Datei in der Paketliste')
    hashes = {name: hashlib.sha256(data).hexdigest() for name, data in contents.items()}
    version = hashlib.sha256(json.dumps(hashes, sort_keys=True).encode()).hexdigest()
    contents['community.flag'] = json.dumps(dict(version=version, files=hashes), indent=2).encode('utf-8')
    output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
        for name, data in contents.items():
            archive.writestr(name, data)
    return output


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=ROOT / 'dist/Kadercheck-Windows.zip')
    args = parser.parse_args()
    print(build(output=args.output))
