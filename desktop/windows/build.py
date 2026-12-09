"""Build the small native host and Inno installer from tracked runtime files.
Prerequisites: pinned Zig 0.14.1 and Inno Setup 7.1.1 (official sources).
python desktop/windows/build.py --iscc path/to/ISCC.exe
No user data or untracked content enters the package.
"""
from pathlib import Path
import argparse, hashlib, json, re, shutil, struct, subprocess

ROOT = Path(__file__).resolve().parents[2]
VERSION = '0.1.6-preview'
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
(stage/'files.txt').write_text('\n'.join(sorted(set(names) | optional))+'\n', encoding='utf-8')
subprocess.run(['node',str(ROOT/'scripts/verify-release.cjs'),str(stage),'--core'],cwd=ROOT,check=True)
# Native ICO wraps our existing PNG unchanged; no redrawing of the official logo.
png = (ROOT/'icons/icon-192.png').read_bytes()
ico = struct.pack('<HHH',0,1,1)+struct.pack('<BBBBHHII',192,192,0,0,1,32,len(png),22)+png
(PACKAGE/'kogg.ico').write_bytes(ico)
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
shutil.copy2(ROOT/'desktop/windows/README.txt',PACKAGE/'README.txt')
print('Packaged',len(names),'runtime files;',sum(p.stat().st_size for p in PACKAGE.rglob('*') if p.is_file()),'bytes expanded')
if args.iscc:
    run(args.iscc,'/DPackageDir='+str(PACKAGE),'/DAppRelease='+VERSION,ROOT/'desktop/windows/setup.iss')
    release=WORK/'release'
    current = release/('kogg-presenter-'+VERSION+'-windows-x64-setup.exe')
    files={current.name:{'bytes':current.stat().st_size,'sha256':hashlib.sha256(current.read_bytes()).hexdigest()}}
    (release/'SHA256SUMS.txt').write_text(''.join(v['sha256']+'  '+n+'\n' for n,v in files.items()))
    (release/'desktop-release.json').write_text(json.dumps({'version':VERSION,'files':files},indent=2)+'\n')
    print(json.dumps(files,indent=2))
