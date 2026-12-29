"""Build the temporary instrumentation runner for the signed local Android preview only."""
from pathlib import Path
import os, subprocess, tempfile, zipfile

root = Path(__file__).resolve().parents[2]
here = Path(__file__).resolve().parent
work = root / 'work/phone'
sdk = Path(os.environ.get('ANDROID_HOME', work))
jdk = Path(os.environ['JAVA_HOME']) if os.getenv('JAVA_HOME') else next((work/'jdk').glob('jdk*'))
tools = sdk/'build-tools/35.0.0'
if not tools.exists():
    tools = work/'tools/android-15'
platform = sdk/'platforms/android-35/android.jar'
if not platform.exists():
    platform = work/'platform/android-35/android.jar'
env = {**os.environ, 'JAVA_HOME':str(jdk),'PATH':str(jdk/'bin')+os.pathsep+os.environ['PATH']}
suffix = '.exe' if os.name == 'nt' else ''
java = jdk/'bin'/('java'+suffix)
signer = tools/'lib/apksigner.jar'
qr = os.getenv('KOGG_TEST_QR')
release = Path(qr).parent/'receiver-test.apk' if qr else work/'presenter-tests.apk'

with tempfile.TemporaryDirectory(dir=work) as tmp:
    def run(*args):
        subprocess.run([str(x) for x in args],check=True,cwd=tmp,env=env)
    base = Path(tmp)
    (base/'classes').mkdir()
    (base/'dex').mkdir()
    run(tools/('aapt2'+suffix),'link','-I',platform,'--manifest',here/'AndroidManifest.xml','-o','runner.apk')
    run(jdk/'bin'/('javac'+suffix),'-encoding','UTF-8','--release','8','-classpath',platform,'-d','classes',here/'PresenterTest.java')
    run(java,'-Xmx384m','-cp',tools/'lib/d8.jar','com.android.tools.r8.D8','--min-api','26','--lib',platform,'--output','dex',*sorted((base/'classes').rglob('*.class')))
    with zipfile.ZipFile(base/'runner.apk','a') as apk:
        apk.write(base/'dex/classes.dex','classes.dex',compress_type=zipfile.ZIP_DEFLATED)
        if qr:
            apk.write(qr,'assets/test-qr.png')
    run(tools/('zipalign'+suffix),'-f','4','runner.apk','aligned.apk')
    env['KOGG_TEST_KEY']=(work/'preview-password').read_text()
    run(java,'-jar',signer,'sign','--ks',work/'preview.p12','--ks-pass','env:KOGG_TEST_KEY','--out',release,'aligned.apk')
    run(java,'-jar',signer,'verify',release)
    print('Verified local Android instrumentation runner')
