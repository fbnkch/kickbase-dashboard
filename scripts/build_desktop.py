"""Build the Windows x64 setup from pinned packages. No local league data in the payload."""
import base64
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import urllib.request
import zipfile

from share import ROOT, build as share_zip
import release_signing as signing

SRC = ROOT / 'desktop'
BUILD = ROOT / '.desktop-build'
CACHE = BUILD / 'cache'
OUT = BUILD / 'payload'
RUNTIME = OUT / 'runtime'
NSIS = BUILD / 'nsis-bundle/windows'
VIEW = '1.0.4402.50'
URLS = {
    'nsis.tar.gz': ('https://github.com/electron-userland/electron-builder-binaries/releases/download/nsis%402.0.4/nsis-bundle-3.13.tar.gz',
                    'c18e9ad9684cf4c5bbd7b768cbf1b056d40771d7bd9ae1b513346452decf89d2'),
    'webview.zip': (f'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/{VIEW}/microsoft.web.webview2.{VIEW}.nupkg',
                    'ce932a5fc2e49a050839434eec3d31f8ff0b7cb8e2ffcc79cb541b256f4b1f2b'),
    'python.zip': ('https://www.python.org/ftp/python/3.13.14/python-3.13.14-embed-amd64.zip',
                   '90b4e5b9898b72d744650524bff92377c367f44bd5fbd09e3148656c080ad907'),
    'node.exe': ('https://nodejs.org/dist/v24.16.0/win-x64/node.exe',
                 'b3094d0b49f9ad602262a9921551737bb97637c05dd357a06ae98188d7290aa3'),
    'node-LICENSE.txt': ('https://raw.githubusercontent.com/nodejs/node/v24.16.0/LICENSE',
                         '4573185d56580da2b890ba34a85a409257640f1c5632eade4300137266194d18'),
}
WHEELS = {
    'beautifulsoup4-4.15.0-py3-none-any.whl': 'd6f88de62e1d4e38ecb1077eb9724cd0eff29d2a08ca16a401e9b9e93f117cf9',
    'soupsieve-2.8.3-py3-none-any.whl': 'ed64f2ba4eebeab06cc4962affce381647455978ffc1e36bb79a545b91f45a95',
    'typing_extensions-4.15.0-py3-none-any.whl': 'f0fa19c6845758ab08074a0cfa8b7aecb71c999ca73d62883bc25cc018c4e548',
}


def get(name, url, expected, algorithm='sha256'):
    path = CACHE / name
    if not path.exists():
        print('Download', name, flush=True)
        with urllib.request.urlopen(url, timeout=100) as response, path.with_suffix('.partial').open('wb') as out:
            shutil.copyfileobj(response, out)
        path.with_suffix('.partial').replace(path)
    with path.open('rb') as source:
        if hashlib.file_digest(source, algorithm).hexdigest() != expected:
            raise ValueError(f'Prüfsumme für {name} stimmt nicht. Cache prüfen.')
    return path


def dependencies():
    CACHE.mkdir(parents=True, exist_ok=True)
    for name, (url, digest) in URLS.items():
        get(name, url, digest)
    for name, digest in WHEELS.items():
        if not (CACHE/name).exists():
            package, version = name.split('-')[:2]
            with urllib.request.urlopen(f'https://pypi.org/pypi/{package}/{version}/json', timeout=30) as response:
                url = next(f['url'] for f in json.load(response)['urls'] if f['filename'] == name)
        else:
            url = None
        get(name, url, digest)
    lock = json.loads((ROOT/'package-lock.json').read_text('utf-8'))['packages']
    for name in ['playwright', 'playwright-core']:
        pkg = lock['node_modules/'+name]
        digest = base64.b64decode(pkg['integrity'].removeprefix('sha512-')).hex()
        path = get(name+'-'+pkg['version']+'.tgz', pkg['resolved'], digest, 'sha512')
        with tarfile.open(path) as archive:
            for entry in archive:
                if not entry.isfile() or not entry.name.startswith('package/'):
                    continue
                target = RUNTIME/'node_modules'/name/entry.name.removeprefix('package/')
                if not target.resolve().is_relative_to(RUNTIME.resolve()):
                    raise ValueError('Ungültiger Paketpfad')
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(archive.extractfile(entry).read())
    # Microsoft's Evergreen bootstrapper is versioned by Microsoft behind a stable link.
    bootstrap = CACHE/'webview-setup.exe'
    if not bootstrap.exists():
        urllib.request.urlretrieve('https://go.microsoft.com/fwlink/p/?LinkId=2124703', bootstrap)
    subprocess.run(['powershell.exe','-NoProfile','-NonInteractive','-Command',
                    "$sig=Get-AuthenticodeSignature -LiteralPath 'webview-setup.exe'; "
                    "if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch '^CN=Microsoft Corporation,') {exit 1}"],
                   cwd=CACHE, check=True)
    for name in ['node.exe','node-LICENSE.txt','webview-setup.exe']:
        shutil.copyfile(CACHE/name, RUNTIME/name)
    with tarfile.open(CACHE/'nsis.tar.gz') as tar:
        tar.extractall(BUILD, members=[m for m in tar if m.name.startswith('nsis-bundle/windows/')], filter='data')
    with zipfile.ZipFile(CACHE/'webview.zip') as archive:
        for name in ['lib/net462/Microsoft.Web.WebView2.WinForms.dll','lib/net462/Microsoft.Web.WebView2.Core.dll',
                     'runtimes/win-x64/native/WebView2Loader.dll','LICENSE.txt','NOTICE.txt']:
            target = 'WebView2-'+name if name.endswith('.txt') else Path(name).name
            (OUT/target).write_bytes(archive.read(name))
    for name in ['python.zip', *WHEELS]:
        with zipfile.ZipFile(CACHE/name) as archive:
            archive.extractall(RUNTIME/'python')
    shutil.copyfile(SRC/'runner.py', RUNTIME/'python/runner.py')


def stage():
    public = signing.serialization.load_pem_public_key(signing.PUBLIC.read_bytes())
    # Build only in a dedicated subdirectory. Never package the checkout by glob.
    if OUT.resolve() != ROOT.resolve()/'.desktop-build/payload':
        raise ValueError('Unerwarteter Ausgabepfad')
    if OUT.exists():
        shutil.rmtree(OUT)
    RUNTIME.mkdir(parents=True)
    dependencies()
    with zipfile.ZipFile(share_zip(output=BUILD/'app.zip')) as source:
        for name in source.namelist():
            if name in {'package.json','package-lock.json','Kadercheck.cmd','START-HIER.txt','scripts/share-setup.py','community.flag'}:
                continue
            source.extract(name, OUT/'app')
    (OUT/'app/community.flag').write_text('desktop\n', encoding='utf-8')
    subprocess.run(['powershell.exe','-NoProfile','-NonInteractive','-File',SRC/'icon.ps1',OUT/'Kadercheck.ico'], check=True)
    csc = Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    info = BUILD/'ReleaseInfo.cs'
    info.write_text(signing.constants(public, signing.VERSION), encoding='ascii')
    manifest = BUILD/'app.manifest'
    manifest.write_text((SRC/'app.manifest').read_text('utf-8').replace('version="1.0.0.0"', f'version="{signing.VERSION}.0"'), encoding='utf-8')
    subprocess.run([csc, '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/codepage:65001',
                    '/win32icon:Kadercheck.ico', '/out:Kadercheck.Update.exe', SRC/'Updates.cs', SRC/'ApplyUpdate.cs', info],
                   cwd=OUT, check=True)
    subprocess.run([csc, '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/codepage:65001',
                    '/win32icon:Kadercheck.ico', '/win32manifest:'+str(manifest),
                    '/r:Microsoft.Web.WebView2.Core.dll','/r:Microsoft.Web.WebView2.WinForms.dll',
                    '/r:System.Windows.Forms.dll','/r:System.Drawing.dll','/r:System.Web.Extensions.dll','/out:Kadercheck.exe',SRC/'Kadercheck.cs',SRC/'Updates.cs',info],
                   cwd=OUT, check=True)


def installer():
    key = None if '--unsigned' in sys.argv else signing.load_key()
    if key is not None and not (OUT/'app/src/snapshot.js').read_text('utf-8').startswith('// DEMO:'):
        raise ValueError('Nur die öffentliche Projektkopie darf signiert werden.')
    version = signing.validate_version(signing.VERSION)
    # Never label a stale staged application with a newer version.
    for filename in ['Kadercheck.exe', 'Kadercheck.Update.exe']:
        actual = subprocess.check_output(['powershell.exe','-NoProfile','-NonInteractive','-Command',
                                         f"(Get-Item -LiteralPath '{filename}').VersionInfo.FileVersion"],cwd=OUT,text=True).strip()
        if actual != version+'.0':
            raise RuntimeError('Programm zuerst mit der neuen Version bauen.')
    lines = []
    for item in sorted(OUT.rglob('*'), key=lambda p: len(p.parts), reverse=True):
        relative = str(item.relative_to(OUT)).replace('$','$$')
        lines.append(('RMDir' if item.is_dir() else 'Delete')+' "$INSTDIR\\'+relative+'"')
    (BUILD/'uninstall-files.nsh').write_text('\n'.join(lines)+'\n', encoding='utf-8-sig')
    (ROOT/'dist').mkdir(exist_ok=True)
    subprocess.run([NSIS/'makensis.exe','/V2','/INPUTCHARSET','UTF8','/DVERSION='+version,SRC/'setup.nsi'],
                   env=dict(os.environ, NSISDIR=str(NSIS)), check=True)
    path = ROOT/'dist'
    if key is None:
        (path/'Kadercheck.update').unlink(missing_ok=True)
        print(path/'Kadercheck-Setup.exe', version, 'Lokaler Build ohne Update-Signatur')
        return
    (path/'Kadercheck.update').write_bytes(signing.signed_metadata(key, version, path/'Kadercheck-Setup.exe'))
    signing.verify(path)
    stage_update(path)
    print(path/'Kadercheck-Setup.exe', version, 'Update-Signatur geprüft')


def stage_update(source):
    """Offer the signed build to the app installed on this PC before it is published."""
    cache = Path(os.environ['LOCALAPPDATA'])/'Kadercheck/Updates'
    cache.mkdir(parents=True, exist_ok=True)
    # The app ignores a setup without metadata, so the metadata goes last.
    (cache/'Kadercheck.update').unlink(missing_ok=True)
    for name in ['Kadercheck-Setup.exe', 'Kadercheck.update']:
        shutil.copyfile(source/name, cache/name)


if __name__ == '__main__':
    if '--installer-only' not in sys.argv:
        stage()
    if '--stage-only' not in sys.argv:
        installer()
