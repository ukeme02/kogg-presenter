"""Build a signed, local test APK with JDK 17, Android 35 and build tools 35.
Set JAVA_HOME and ANDROID_HOME or put unpacked archives in work/phone.
The preview signature is local and must not be used for the Play Store.
"""
import hashlib,json,os,pathlib,re,secrets,shutil,subprocess,zipfile
root=pathlib.Path(__file__).resolve().parents[1]
work=root/'work/phone'
work.mkdir(parents=True,exist_ok=True)
sdk=pathlib.Path(os.getenv('ANDROID_HOME',work))
jdk=pathlib.Path(os.environ['JAVA_HOME']) if os.getenv('JAVA_HOME') else next((work/'jdk').glob('jdk*'))
tools=sdk/'build-tools/35.0.0'
if not tools.is_dir():tools=work/'tools/android-15'
platform=sdk/'platforms/android-35/android.jar'
if not platform.exists():platform=work/'platform/android-35/android.jar'
out=work/'package'
if out.exists():
 assert out.resolve()==work.resolve()/'package'
 shutil.rmtree(out)
for d in ['classes','dex','res/drawable-nodpi','assets']: (out/d).mkdir(parents=True)
env={**os.environ,'JAVA_HOME':str(jdk),'PATH':str(jdk/'bin')+os.pathsep+os.environ.get('PATH','')}
exe='.exe' if os.name=='nt' else ''
def run(*args):subprocess.run([str(a) for a in args],cwd=out,env=env,check=True)
java=jdk/'bin'/('java'+exe)
lib=tools/'lib'
aapt=tools/('aapt2'+exe)
run('node',root/'scripts/update-asset-manifest.cjs')
# Ship the real operator including lazy decks, display, fonts and offline data.
# Never copy a working directory, server functions or a development config.
web=(root/'sw.js').read_text(encoding='utf-8')
assets=json.JSONDecoder().raw_decode(web.split('const ASSET_HASHES = ',1)[1])[0]
for url,digest in assets.items():
 assert url.startswith('./')
 src=(root/url).resolve()
 if src==root:continue
 rel=src.relative_to(root)
 if rel.parts[0]=='images' and len(rel.parts)>1 and rel.parts[1]=='landing':continue
 assert hashlib.sha256(src.read_bytes()).hexdigest()==digest,rel
 dest=out/'assets'/rel
 dest.parent.mkdir(parents=True,exist_ok=True)
 shutil.copyfile(src,dest)
for name in ['index.html','display.html','js/app.js','js/lyrics-sources.js','data/kjvs.json','js/slides-deck.js','js/stream-deck.js']:
 assert (out/'assets'/name).is_file(),name
worker=(root/'mobile/sw.js').read_text()
files=re.findall("'([^']+)'",re.search(r'const FILES=\[([^\]]+)\]',worker).group(1))
for name in files+['../js/vendor/jsqr.js','../js/vendor/jsqr-LICENSE.txt','../js/vendor/supabase-LICENSE.txt']:
 if name=='./':continue
 src=(root/'mobile'/name).resolve()
 dest=out/'assets'/src.relative_to(root)
 dest.parent.mkdir(parents=True,exist_ok=True)
 shutil.copyfile(src,dest)
shutil.copyfile(root/'icons/icon-192.png',out/'res/drawable-nodpi/icon.png')
run(aapt,'compile','--dir','res','-o','res.zip')
run(aapt,'link','-I',platform,'--manifest',root/'android/AndroidManifest.xml','-A','assets','-o','phone.apk','res.zip')
run(jdk/'bin'/('javac'+exe),'-encoding','UTF-8','--release','8','-classpath',platform,'-d','classes',root/'android/MainActivity.java')
run(java,'-Xmx512m','-cp',lib/'d8.jar','com.android.tools.r8.D8','--min-api','26','--lib',platform,'--output','dex',*sorted((out/'classes').rglob('*.class')))
with zipfile.ZipFile(out/'phone.apk') as old,zipfile.ZipFile(out/'bundle.apk','w') as package:
 for entry in old.infolist():
  package.writestr(entry.filename,old.read(entry),compress_type=entry.compress_type)
 package.write(out/'dex/classes.dex','classes.dex',compress_type=zipfile.ZIP_DEFLATED)
run(tools/('zipalign'+exe),'-f','4','bundle.apk','aligned.apk')
store=work/'preview.p12'
pw=work/'preview-password'
if not store.exists():
 pw.write_text(secrets.token_urlsafe(28))
env['KOGG_TEST_KEY']=pw.read_text()
if not store.exists():
 run(jdk/'bin'/('keytool'+exe),'-genkeypair','-keystore',store,'-storepass:env','KOGG_TEST_KEY','-keyalg','RSA','-keysize','3072','-validity','3650','-alias','preview','-dname','CN=KOGG Local Test Build')
version=re.search(r'android:versionName="([0-9.]+-preview)"',(root/'android/AndroidManifest.xml').read_text()).group(1)
release=root/'work/kogg-v198/Android'/f'kogg-presenter-{version}.apk'
release.parent.mkdir(parents=True,exist_ok=True)
run(java,'-jar',lib/'apksigner.jar','sign','--ks',store,'--ks-pass','env:KOGG_TEST_KEY','--out',release,'aligned.apk')
run(java,'-jar',lib/'apksigner.jar','verify','--verbose',release)
run(tools/('zipalign'+exe),'-c','4',release)
with zipfile.ZipFile(release) as package:
 for asset in (out/'assets').rglob('*'):
  if asset.is_file():assert package.read(asset.relative_to(out).as_posix())==asset.read_bytes()
print(release,hashlib.sha256(release.read_bytes()).hexdigest())
