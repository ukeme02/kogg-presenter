import subprocess,sys,concurrent.futures
from pathlib import Path
zig='work/obs-build/zig-x86_64-windows-0.14.1/zig.exe'
files=['0.2.25','0.2.26','0.1.23','0.1.24']
def exe(v):return 'work/v206-updater-'+v+'.exe'
def build(v):
 cmd=[zig,'cc','-target','x86_64-windows-gnu','-mcpu=baseline','-Os','-Wall','-Wextra','-Werror',f'-DKOGG_RELEASE="{v}-preview"']
 if v.startswith('0.1.'):cmd.append('-DKOGG_CONNECT')
 subprocess.run(cmd+['desktop/windows/update.c','-municode','-Wl,/subsystem:windows','-lwinhttp','-lbcrypt','-lole32','-luuid','-lshell32','-luser32','-o',exe(v)],check=True)
 testfile=exe(v).replace('.exe','-test.exe')
 subprocess.run(cmd+['desktop/windows/test-update.c','-lwinhttp','-lbcrypt','-lole32','-luuid','-lshell32','-luser32','-o',testfile],check=True)
 subprocess.run([testfile],check=True)
 print('built',v,flush=True)
def check(spec):
 v,manual=spec
 r=subprocess.run([exe(v),'--check']+(['--manual'] if manual else []),timeout=44)
 print(v,'manual' if manual else 'setup',r.returncode,flush=True)
 return r.returncode
with concurrent.futures.ThreadPoolExecutor(2) as ex:
 if '--build' in sys.argv:list(ex.map(build,files))
if '--compile' in sys.argv:sys.exit(0)
with concurrent.futures.ThreadPoolExecutor(6) as ex:
 results=list(ex.map(check,[(v,False) for v in files]+[(v,True) for v in files[2:]]))
 print('UPDATER CHECK',results)
 if '--live' in sys.argv:assert results==[10,0,10,0,10,0]

