"""Build the standalone Windows app and Inno installer from tracked files.
Prerequisites: pinned Zig 0.14.1 and Inno Setup 7.1.1 (official sources).
python desktop/windows/build.py --iscc path/to/ISCC.exe
No user data or untracked content enters the package.
"""
from pathlib import Path
import argparse, hashlib, json, re, shutil, struct, subprocess, urllib.request, zipfile

ROOT = Path(__file__).resolve().parents[2]
VERSION = '0.2.24-preview'
ELECTRON = '45.7.0'
ELECTRON_SHA256 = '911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82'
WORK = ROOT / 'work/desktop-build'
PACKAGE = WORK / 'package'
parser = argparse.ArgumentParser()
parser.add_argument('--iscc')
parser.add_argument('--zig', default=str(ROOT / 'work/obs-build/zig-x86_64-windows-0.14.1/zig.exe'))
args = parser.parse_args()
PACKAGE.mkdir(parents=True, exist_ok=True)
tracked = subprocess.check_output(['git', 'ls-files', '-z'], cwd=ROOT).decode().split('\0')
worker = (ROOT / 'sw.js').read_text(encoding='utf-8')

def worker_paths(group):
    block = re.search(rf'const {group} = \[([\s\S]*?)\];', worker).group(1)
    return {name.removeprefix('./') or 'index.html' for name in re.findall(r"'([^']+)'", block)}

core = worker_paths('ASSETS')
optional = worker_paths('OPTIONAL_ASSETS')
extra = {'sw.js', 'remote.html', 'cloud-remote.html', 'tour.html', 'js/cloud-remote.js', 'js/remote.js',
         'images/landing/android-launch.mp4', 'images/landing/android-launch.vtt', 'images/landing/android-poster.webp',
         'community.html', 'css/community.css', 'js/community-page.js', 'js/vendor/jsqr-LICENSE.txt'}
names = sorted(core | extra)
missing = set(names).difference(tracked)
if missing:
    raise RuntimeError('Missing tracked runtime files: ' + ', '.join(sorted(missing)))
# A fresh versioned staging directory prevents obsolete files from entering releases.
stage = PACKAGE / 'www'
if stage.exists():
    resolved = stage.resolve()
    if resolved != (WORK / 'package/www').resolve() or ROOT not in resolved.parents:
        raise RuntimeError('Unsafe staging directory')
    shutil.rmtree(resolved)
stage.mkdir()
for n in names:
    dest = stage / n
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(ROOT / n, dest)
# The companion shares the dock UI but talks to its own Presenter window.
for ext in ['html','css','js']:
    text = (ROOT / ('plugins/obs-kogg/dock.' + ext)).read_text(encoding='utf-8')
    if ext == 'html':
        text = text.replace('dock.css','vmix.css').replace('dock.js','vmix.js').replace('Live Dock','vMix Live').replace('KOGG Connect sources','vMix inputs').replace('OBS','vMix')
    (stage/('vmix.'+ext)).write_text(text,encoding='utf-8')
    names.append('vmix.'+ext)
(stage/'files.txt').write_text('\n'.join(sorted(set(names) | optional))+'\n', encoding='utf-8')
subprocess.run(['node',str(ROOT/'scripts/verify-release.cjs'),str(stage),'--core'],cwd=ROOT,check=True)
# Native ICO wraps our existing PNG unchanged; no redrawing of the official logo.
png = (ROOT/'icons/icon-192.png').read_bytes()
ico = struct.pack('<HHH',0,1,1)+struct.pack('<BBBBHHII',192,192,0,0,1,32,len(png),22)+png
(PACKAGE/'kogg.ico').write_bytes(ico)

runtime = PACKAGE / 'runtime'
if runtime.exists():
    assert runtime.resolve().is_relative_to(PACKAGE.resolve())
    shutil.rmtree(runtime)
asset = f'electron-v{ELECTRON}-win32-x64.zip'
archive = WORK / 'runtime' / asset
archive.parent.mkdir(exist_ok=True)
if not archive.exists():
    temporary = archive.with_suffix('.part')
    urllib.request.urlretrieve(f'https://github.com/electron/electron/releases/download/v{ELECTRON}/{asset}', temporary)
    temporary.replace(archive)
with archive.open('rb') as stream:
    if hashlib.file_digest(stream, 'sha256').hexdigest() != ELECTRON_SHA256:
        raise RuntimeError(f'Electron checksum mismatch: {archive}')
with zipfile.ZipFile(archive) as bundle:
    bundle.extractall(runtime)
(runtime / 'electron.exe').rename(runtime / 'KOGG Runtime.exe')
(runtime / 'resources/default_app.asar').unlink(missing_ok=True)
application = runtime / 'resources/app'
application.mkdir()
shutil.copy2(ROOT / 'desktop/windows/main.cjs', application / 'main.cjs')
shutil.copy2(ROOT / 'desktop/windows/vmix.cjs', application / 'vmix.cjs')
shutil.copy2(ROOT / 'desktop/windows/preload.cjs', application / 'preload.cjs')
shutil.copy2(ROOT / 'desktop/windows/projector.cjs', application / 'projector.cjs')
(application / 'package.json').write_text(json.dumps({
    'name': 'kogg-presenter', 'productName': 'KOGG Presenter',
    'version': VERSION, 'main': 'main.cjs'
}), encoding='utf-8')
manifest_version = VERSION.split('-')[0] + '.0'
manifest = f'<?xml version="1.0"?><assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0"><assemblyIdentity version="{manifest_version}" processorArchitecture="amd64" name="KOGG.Presenter" type="win32"/><trustInfo xmlns="urn:schemas-microsoft-com:asm.v3"><security><requestedPrivileges><requestedExecutionLevel level="asInvoker" uiAccess="false"/></requestedPrivileges></security></trustInfo></assembly>'
(WORK/'app.manifest').write_text(manifest)
(WORK/'app.rc').write_text('1 ICON "'+(PACKAGE/'kogg.ico').as_posix()+'"\n1 24 "'+(WORK/'app.manifest').as_posix()+'"\n')
def run(*cmd):
    subprocess.run([str(c) for c in cmd], cwd=ROOT, check=True)
run(args.zig,'rc','/:no-preprocess','/:auto-includes','none','/fo',WORK/'app.res',WORK/'app.rc')
# Zig otherwise targets the build machine's CPU, which may have AVX-512.
run(args.zig,'cc','-target','x86_64-windows-gnu','-mcpu=baseline',
    '-Os','-Wall','-Wextra','-Werror',f'-DKOGG_RELEASE="{VERSION}"',
    ROOT/'desktop/windows/launcher.c',WORK/'app.res','-municode','-Wl,/subsystem:windows',
    '-lws2_32','-lwinhttp','-lshell32','-luser32','-o',PACKAGE/'KOGG Presenter.exe')
update_flags = ['-target','x86_64-windows-gnu','-mcpu=baseline',
                '-Os','-Wall','-Wextra','-Werror',f'-DKOGG_RELEASE="{VERSION}"']
update_libraries = ['-lwinhttp','-lbcrypt','-lole32','-luuid','-lshell32','-luser32']
run(args.zig,'cc',*update_flags,ROOT/'desktop/windows/update.c',WORK/'app.res',
    '-municode','-Wl,/subsystem:windows',*update_libraries,'-o',PACKAGE/'KOGG Update.exe')
run(args.zig,'cc',*update_flags,ROOT/'desktop/windows/test-update.c',
    *update_libraries,'-o',WORK/'test-update.exe')
run(WORK/'test-update.exe')
# Setup and the installed guide share one versioned document.
guide = (ROOT/'desktop/windows/README.txt').read_text(encoding='utf-8')
(PACKAGE/'README.txt').write_text(
    f'KOGG Presenter for Windows - {VERSION}\n\n{guide}', encoding='ascii', newline='\r\n')
print('Packaged',len(names),'runtime files;',sum(p.stat().st_size for p in PACKAGE.rglob('*') if p.is_file()),'bytes expanded')
if args.iscc:
    run(args.iscc,'/DPackageDir='+str(PACKAGE),'/DAppRelease='+VERSION,ROOT/'desktop/windows/setup.iss')
    release=WORK/'release'
    current = release/('kogg-presenter-'+VERSION+'-windows-x64-setup.exe')
    files={current.name:{'bytes':current.stat().st_size,'sha256':hashlib.sha256(current.read_bytes()).hexdigest()}}
    (release/'SHA256SUMS.txt').write_text(''.join(v['sha256']+'  '+n+'\n' for n,v in files.items()))
    (release/'desktop-release.json').write_text(json.dumps({'version':VERSION,'files':files},indent=2)+'\n')
    print(json.dumps(files,indent=2))
