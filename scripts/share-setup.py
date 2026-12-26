"""Run from the extracted community package; all writes stay in LOCALAPPDATA."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import shutil
import subprocess
import sys
import webbrowser


def prepare(package, local):
    """Apply shipped files while preserving all user-owned runtime files."""
    app = local / 'Kadercheck' / 'Community'
    package, app = package.resolve(), app.resolve()
    if package == app or package in app.parents or app in package.parents:
        raise RuntimeError('Das Paket außerhalb des privaten Community-Ordners entpacken.')
    manifest = json.loads((package / 'community.flag').read_text(encoding='utf-8'))
    validated = []
    for name, digest in manifest['files'].items():
        relative = PurePosixPath(name)
        if (relative.is_absolute() or '..' in relative.parts or '\\' in name or ':' in name
                or '.local.' in name or relative.parts[0] in ('node_modules', '.venv', 'browsers', 'Liga-Browser')
                or name == 'community.flag'):
            raise RuntimeError('Ungültiger Paketpfad: ' + name)
        data = (package / name).read_bytes()
        if hashlib.sha256(data).hexdigest() != digest:
            raise RuntimeError('Paket unvollständig oder verändert: ' + name + '. Bitte erneut entpacken.')
        target = app / name
        if not target.resolve().is_relative_to(app):
            raise RuntimeError('Arbeitsverzeichnis enthält eine unerwartete Verknüpfung: ' + name)
        validated.append((target, data))
    app.mkdir(parents=True, exist_ok=True)
    for target, data in validated:
        target.parent.mkdir(parents=True, exist_ok=True)
        temporary = target.with_name(target.name + '.community-update')
        temporary.write_bytes(data)
        temporary.replace(target)
    for name, initial in [('leagues.local.js', 'window.LeagueData={"leagues":[],"actions":[]};\n'),
                          ('daily.local.js', 'const dailyData=null;\n')]:
        try:
            with (app / name).open('x', encoding='utf-8', newline='\n') as target:
                target.write(initial)
        except FileExistsError:
            pass
    (app / 'community.flag').write_text(json.dumps(manifest), encoding='utf-8')
    return app


def execute(command, app, environment):
    result = subprocess.run([str(part) for part in command], cwd=app, env=environment)
    if result.returncode:
        raise RuntimeError('Einrichtung fehlgeschlagen: ' + ' '.join(map(str, command[:3]))
                           + '. Internetverbindung und die Meldung oben prüfen; danach erneut starten.')


def dependencies(app):
    node, npm = shutil.which('node'), shutil.which('npm.cmd' if os.name == 'nt' else 'npm')
    if not node or not npm:
        raise RuntimeError('Node.js ab Version 20 mit npm fehlt im PATH. Von nodejs.org installieren und erneut starten.')
    version = subprocess.run([node, '--version'], capture_output=True, text=True, check=True).stdout.strip()
    if int(version.lstrip('v').split('.')[0]) < 20:
        raise RuntimeError('Node.js ' + version + ' ist zu alt. Bitte Node.js ab Version 20 installieren.')
    environment = dict(os.environ, PLAYWRIGHT_BROWSERS_PATH=str(app / 'browsers'),
                       npm_config_cache=str(app / 'npm-cache'), PYTHONUTF8='1',
                       PYTHONDONTWRITEBYTECODE='1')
    lock = hashlib.sha256((app / 'package-lock.json').read_bytes() + (app / 'package.json').read_bytes()).hexdigest()
    marker = app / '.npm-ready'
    if not marker.exists() or marker.read_text() != lock or not (app / 'node_modules/playwright/cli.js').is_file():
        print('Lokale Node-Abhängigkeiten werden eingerichtet …', flush=True)
        execute([npm, 'ci', '--include=dev', '--ignore-scripts', '--no-audit', '--no-fund'], app, environment)
        marker.write_text(lock)
    browser_check = subprocess.run([node, '-e', "const fs=require('fs');const {chromium}=require('playwright');process.exit(fs.existsSync(chromium.executablePath())?0:1)"], cwd=app, env=environment)
    if browser_check.returncode:
        print('Lokaler Chromium-Browser wird eingerichtet …', flush=True)
        execute([node, app / 'node_modules/playwright/cli.js', 'install', 'chromium'], app, environment)
    python = app / '.venv' / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
    if not python.is_file():
        print('Lokale Python-Umgebung wird eingerichtet …', flush=True)
        execute([sys.executable, '-m', 'venv', app / '.venv'], app, environment)
    checked = subprocess.run([str(python), '-c', 'import bs4, sqlite3'], cwd=app, env=environment, capture_output=True)
    if checked.returncode:
        execute([python, '-m', 'pip', 'install', '--disable-pip-version-check', '--cache-dir',
                 app / 'pip-cache', 'beautifulsoup4==4.12.3'], app, environment)
    return node, python, environment


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--prepare-only', action='store_true', help='Nur lokale App-Dateien vorbereiten; keine Downloads oder Anmeldung.')
    args = parser.parse_args()
    local = os.environ.get('LOCALAPPDATA')
    if not local:
        raise RuntimeError('LOCALAPPDATA fehlt. Bitte Kadercheck unter dem eigenen Windows-Benutzer starten.')
    if sys.version_info < (3, 9):
        raise RuntimeError('Bitte Python ab 3.9 mit pip installieren.')
    package = Path(__file__).resolve().parents[1]
    app = prepare(package, Path(local))
    if args.prepare_only:
        print(app)
        return
    node, python, environment = dependencies(app)
    print('Öffentliche Tagesdaten werden geprüft …', flush=True)
    daily = subprocess.run([str(python), '-X', 'utf8', 'scripts/daily.py', '--launch'], cwd=app, env=environment)
    if daily.returncode:
        print('Tagesdaten konnten nicht vollständig aktualisiert werden. Vorhandene Daten bleiben verfügbar.', flush=True)
    print('Liga-Browser: selbst anmelden; Schließen überspringt den Abgleich.', flush=True)
    league = subprocess.run([node, 'scripts/league-browser.cjs'], cwd=app, env=environment)
    if league.returncode:
        print('Liga-Abgleich unvollständig. Nur erfolgreich gelesene Ligen werden angezeigt.', flush=True)
    if not webbrowser.open((app / 'index.html').as_uri()):
        print('Dashboard im Browser öffnen: ' + str(app / 'index.html'))


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        print('Kadercheck: ' + str(error), file=sys.stderr)
        sys.exit(1)
