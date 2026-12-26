"""Exercise the actual .NET updater with a temporary publisher and offline transport."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'scripts'))
import release_signing as signing


class Updates(unittest.TestCase):
    def test_release_flow(self):
        with tempfile.TemporaryDirectory(prefix='Kadercheck Update ') as temp:
            path = Path(temp)
            key = rsa.generate_private_key(public_exponent=65537, key_size=3072)
            (path/'Info.cs').write_text(signing.constants(key.public_key(), '1.1.0'), encoding='ascii')
            installer = path/'setup'
            installer.write_bytes(b'local test bytes')
            for version in ['1.0.9', '1.1.0', '1.10.0']:
                (path/version).write_bytes(signing.signed_metadata(key, version, installer))
            csc = Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
            subprocess.run([csc, '/nologo', '/out:check.exe', 'Info.cs',
                            ROOT/'desktop/Updates.cs', ROOT/'tests/UpdatesTest.cs'], cwd=temp, check=True)
            subprocess.run([path/'check.exe'], cwd=temp, check=True, timeout=30)


if __name__ == '__main__':
    unittest.main()
