"""Verify the exact packaged app, including a real hidden WebView2 window."""
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / '.desktop-build/payload'


class Desktop(unittest.TestCase):
    def test_self_contained_launch_and_updates(self):
        with tempfile.TemporaryDirectory(prefix='Kadercheck Test ') as temp:
            isolated = dict(os.environ, LOCALAPPDATA=temp, PATH=os.environ['SystemRoot'] + r'\System32')
            exe = APP/'Kadercheck.exe'
            # No system node/python or real profile in this test.
            for run in range(2):
                check = subprocess.run([exe, '--self-test'], env=isolated, cwd=temp, timeout=60)
                status = Path(temp)/'Kadercheck/Desktop/self-test.txt'
                self.assertEqual(check.returncode, 0, status.read_text('utf-8') if status.exists() else 'Start fehlgeschlagen')
                state = Path(temp)/'Kadercheck/Desktop/Daten'
                if run == 0:
                    (state/'daily.local.js').write_text('const dailyData=null; // kept', encoding='utf-8')
                self.assertIn('kept', (state/'daily.local.js').read_text('utf-8'))
                self.assertIn('OK', status.read_text('utf-8'))
                self.assertIn('"leagues":[]', (state/'leagues.local.js').read_text('utf-8'))

    def test_public_payload(self):
        self.assertTrue((ROOT/'dist/Kadercheck-Setup.exe').is_file())
        self.assertTrue((APP/'app/community.flag').is_file())
        for file in APP.rglob('*'):
            name = file.relative_to(APP).as_posix()
            self.assertNotIn('.local.', name)
            self.assertFalse(name.startswith(('app/daten/bilder/', 'app/assets/kb/', 'app/assets/clubs/')))
            self.assertNotIn('projekt.txt', name.lower())
            self.assertFalse(name.endswith(('.sqlite','.eml','.lnk')))


if __name__ == '__main__':
    unittest.main()
