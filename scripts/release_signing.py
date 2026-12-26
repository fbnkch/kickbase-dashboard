"""Local build-time signing only. Nothing here is copied into the installer."""
import base64
import hashlib
import os
from pathlib import Path
import re
import sys

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
import win32crypt

ROOT = Path(__file__).resolve().parents[1]
KEY = Path(os.environ['LOCALAPPDATA'])/'Kadercheck/Release/key.dpapi'
PUBLIC = ROOT/'desktop/update-public.pem'
VERSION = (ROOT/'desktop/version.txt').read_text('ascii').strip()
REPO = 'fbnkch/kickbase-dashboard'


def validate_version(v):
    if not re.fullmatch(r'(?:0|[1-9][0-9]{0,4})(?:\.(?:0|[1-9][0-9]{0,4})){2}', v) or max(map(int,v.split('.'))) > 65535:
        raise ValueError('Erwartet wird eine dreiteilige Versionsnummer')
    return v


def initialize():
    if KEY.exists() or PUBLIC.exists():
        raise FileExistsError('Der vorhandene Veröffentlichungsschlüssel wird nicht ersetzt.')
    key = rsa.generate_private_key(public_exponent=65537, key_size=3072)
    raw = key.private_bytes(serialization.Encoding.DER, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
    KEY.parent.mkdir(parents=True, exist_ok=True)
    with KEY.open('xb') as f:
        f.write(win32crypt.CryptProtectData(raw, 'Kadercheck Releases', None, None, None, 1))
    with PUBLIC.open('xb') as f:
        f.write(key.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo))


def load_key():
    if not KEY.is_file():
        raise RuntimeError('Der lokale Veröffentlichungsschlüssel fehlt. Bestehende Installationen brauchen denselben Schlüssel.')
    raw = win32crypt.CryptUnprotectData(KEY.read_bytes(), None, None, None, 1)[1]
    key = serialization.load_der_private_key(raw, password=None)
    if key.public_key().public_numbers() != serialization.load_pem_public_key(PUBLIC.read_bytes()).public_numbers():
        raise ValueError('Der Schlüssel gehört nicht zu diesem Updatekanal.')
    return key


def constants(public_key, version):
    numbers = public_key.public_numbers()
    def encode(n):
        return base64.b64encode(n.to_bytes((n.bit_length()+7)//8, 'big')).decode('ascii')
    return f'''[assembly: System.Reflection.AssemblyVersion("{validate_version(version)}.0")]
internal static class ReleaseInfo {{
    public const string Version = "{version}";
    public const string Repository = "{REPO}";
    public const string Modulus = "{encode(numbers.n)}";
    public const string Exponent = "{encode(numbers.e)}";
}}
'''


def signed_metadata(key, version, file):
    with file.open('rb') as f:
        digest = hashlib.file_digest(f, 'sha256').hexdigest()
    message = f'Kadercheck-Windows-x64/1\n{validate_version(version)}\n{file.stat().st_size}\n{digest}\n'.encode('ascii')
    return message + base64.b64encode(key.sign(message, padding.PKCS1v15(), hashes.SHA256())) + b'\n'


def verify(directory):
    installer = directory/'Kadercheck-Setup.exe'
    metadata = (directory/'Kadercheck.update').read_bytes()
    lines = metadata.splitlines(keepends=True)
    if len(lines) != 5:
        raise ValueError('Update-Datei unvollständig')
    key = serialization.load_pem_public_key(PUBLIC.read_bytes())
    key.verify(base64.b64decode(lines[4].strip(),validate=True), b''.join(lines[:4]), padding.PKCS1v15(), hashes.SHA256())
    with installer.open('rb') as f:
        digest = hashlib.file_digest(f, 'sha256').hexdigest()
    if [line.decode('ascii').strip() for line in lines[:4]] != ['Kadercheck-Windows-x64/1', VERSION, str(installer.stat().st_size), digest]:
        raise ValueError('Version, Dateigröße oder Prüfsumme stimmt nicht.')


if __name__ == '__main__':
    if sys.argv[1:] == ['--init']:
        initialize()
    elif sys.argv[1:] == ['--verify']:
        verify(ROOT/'dist')
        print('Signatur, Version und Setup geprüft.')
    else:
        sys.exit('Option --init oder --verify angeben.')
