"""Offline deployment boundary: package privacy and user-state preservation."""
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('share', ROOT / 'scripts/share.py')
share = importlib.util.module_from_spec(spec)
spec.loader.exec_module(share)


class ShareDeploymentTest(unittest.TestCase):
    def test_package_updates_app_without_copying_or_overwriting_private_state(self):
        with tempfile.TemporaryDirectory() as temporary:
            base = Path(temporary)
            source = base / 'source'
            for name in share.FILES:
                target = source / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes((ROOT / name).read_bytes())
            for name in ('leagues.local.js', 'daily.local.js', 'daten/private.local.csv',
                         'assets/clubs/private.png', 'assets/kb/private.woff2',
                         'node_modules/private.txt', 'cookies.json', 'unknown.js'):
                target = source / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text('PRIVATE-CANARY', encoding='utf-8')
            # A package must remain safe even if the developer's index has private defaults.
            index = source / 'index.html'
            index.write_text('<html><head><link rel="preload" href="assets/kb/test.woff2" as="font"></head>'
                             '<body><script src="src/dashboard.js"></script></body></html>', encoding='utf-8')
            archive = base / 'first.zip'
            share.build(source, archive)
            with zipfile.ZipFile(archive) as packed:
                names = packed.namelist()
                self.assertIn('Kadercheck.cmd', names)
                self.assertIn('daten/spieler-index.json', names)
                self.assertNotIn('scripts/league-snapshot.cjs', names)
                self.assertFalse(any('.local.' in name or name.startswith(('node_modules/', 'assets/kb/', 'assets/clubs/')) for name in names))
                self.assertFalse(any(b'PRIVATE-CANARY' in packed.read(name) for name in names))
                self.assertNotIn('scripts', json.loads(packed.read('package.json')))
                html = packed.read('index.html').decode('utf-8')
                self.assertLess(html.index('window.communityEdition=true'), html.index('src="src/dashboard.js"'))
                self.assertNotIn('assets/kb/', html)
                self.assertNotIn('assets/kb/', packed.read('styles/styles.css').decode('utf-8'))
                packed.extractall(base / 'unpacked')
            unpacked = base / 'unpacked'
            original = {p.relative_to(unpacked): p.read_bytes() for p in unpacked.rglob('*') if p.is_file()}
            environment = dict(os.environ, LOCALAPPDATA=str(base / 'user'))
            command = [sys.executable, str(unpacked / 'scripts/share-setup.py'), '--prepare-only']
            run = subprocess.run(command, env=environment, capture_output=True, text=True)
            self.assertEqual(run.returncode, 0, run.stderr)
            app = base / 'user/Kadercheck/Community'
            self.assertEqual((app / 'leagues.local.js').read_text(), 'window.LeagueData={"leagues":[],"actions":[]};\n')
            self.assertEqual((app / 'daily.local.js').read_text(), 'const dailyData=null;\n')
            (app / 'leagues.local.js').write_text('PRIVATE-LEAGUE', encoding='utf-8')
            (app / 'daily.local.js').write_text('PRIVATE-DAILY', encoding='utf-8')
            (app / 'daten/private.local.sqlite').write_bytes(b'PRIVATE-DATABASE')
            # A new extraction at the same path must refresh shipped app files.
            index.write_text('<html><head></head><body>UPDATED<script src="src/dashboard.js"></script></body></html>', encoding='utf-8')
            share.build(source, base / 'second.zip')
            with zipfile.ZipFile(base / 'second.zip') as packed:
                packed.extractall(unpacked)
            updated_package = {p.relative_to(unpacked): p.read_bytes() for p in unpacked.rglob('*') if p.is_file()}
            run = subprocess.run(command, env=environment, capture_output=True, text=True)
            self.assertEqual(run.returncode, 0, run.stderr)
            self.assertIn('UPDATED', (app / 'index.html').read_text())
            self.assertEqual((app / 'leagues.local.js').read_text(), 'PRIVATE-LEAGUE')
            self.assertEqual((app / 'daily.local.js').read_text(), 'PRIVATE-DAILY')
            self.assertEqual((app / 'daten/private.local.sqlite').read_bytes(), b'PRIVATE-DATABASE')
            self.assertEqual(updated_package, {p.relative_to(unpacked): p.read_bytes() for p in unpacked.rglob('*') if p.is_file()})
            self.assertNotEqual(original[Path('index.html')], updated_package[Path('index.html')])


if __name__ == '__main__':
    unittest.main()
