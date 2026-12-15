"""Install/upgrade/uninstall acceptance in a known repository-local test folder.
Never touches a pre-existing desktop installation or browser library.
"""
import ctypes
from ctypes import wintypes
import hashlib
import http.client
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time
import winreg
ROOT=Path(__file__).resolve().parents[2]
work=ROOT/'work/desktop-build'
target=work/'installed-test'
key=r'Software\Microsoft\Windows\CurrentVersion\Uninstall\{B53D511A-126B-4F4A-91B3-570379846E86}_is1'
def installation():
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER,key) as k:return Path(winreg.QueryValueEx(k,'InstallLocation')[0])
    except FileNotFoundError:return None

def operator_windows():
    user32 = ctypes.windll.user32
    user32.IsWindowVisible.argtypes = [wintypes.HWND]
    user32.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
    callback_type = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    found = set()

    @callback_type
    def inspect(hwnd, _):
        if user32.IsWindowVisible(hwnd):
            title = ctypes.create_unicode_buffer(512)
            user32.GetWindowTextW(hwnd, title, len(title))
            if 'KOGG Presenter' in title.value and 'Operator' in title.value:
                pid = wintypes.DWORD()
                user32.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
                user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
                found.add(pid.value)
        return True

    user32.EnumWindows.argtypes = [callback_type, wintypes.LPARAM]
    user32.EnumWindows(inspect, 0)
    return found


def check_window(executable, expected_version):
    existing = operator_windows()
    with tempfile.TemporaryDirectory(dir=work, prefix='launch-test-', ignore_cleanup_errors=True) as local:
        profile = Path(local) / 'KOGG Presenter' / 'Desktop'
        runtime = executable.parent / 'runtime' / 'KOGG Runtime.exe'
        process = subprocess.Popen([str(executable)], env={**os.environ, 'LOCALAPPDATA': local})
        try:
            deadline = time.monotonic() + 45
            while time.monotonic() < deadline:
                if process.poll() is not None:
                    raise RuntimeError(f'Launcher exited before opening the app ({process.returncode & 0xffffffff:#010x})')
                windows = operator_windows() - existing
                if (profile / 'Local Storage').is_dir() and windows:
                    for pid in windows:
                        # Confirm the shipped executable owns the actual operator window.
                        query = subprocess.run(
                            ['tasklist', '/fi', f'PID eq {pid}', '/fo', 'csv', '/nh'],
                            capture_output=True, text=True, check=True)
                        if f'"{runtime.name}","{pid}"' in query.stdout:
                            break
                    else:
                        raise RuntimeError('The operator window does not belong to the bundled runtime')
                    break
                time.sleep(.25)
            else:
                raise RuntimeError('The installer did not open a dedicated operator window')
            conn = http.client.HTTPConnection('127.0.0.1', 8768, timeout=5)
            try:
                conn.request('GET', '/desktop-status')
                assert json.load(conn.getresponse())['version'] == expected_version
            finally:
                conn.close()
            print('PASS: installed launcher opens a standalone window with the included runtime and its own profile', flush=True)
        finally:
            if process.poll() is None:
                subprocess.run(['taskkill', '/PID', str(process.pid), '/T', '/F'],
                               capture_output=True, creationflags=subprocess.CREATE_NO_WINDOW)
                process.wait(timeout=10)


def main():
    previous = installation()
    if previous and previous.resolve() != target.resolve():
        raise RuntimeError('Existing user installation: do not replace it in acceptance tests')
    release = json.loads((work/'release/desktop-release.json').read_text())
    assert len(release['files']) == 1
    filename, metadata = next(iter(release['files'].items()))
    setup = work/'release'/filename
    assert hashlib.sha256(setup.read_bytes()).hexdigest() == metadata['sha256']
    try:
        for step in ['install', 'upgrade']:
            subprocess.run([str(setup), '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART',
                            '/NOICONS', '/DIR='+str(target), '/LOG='+str(work/('accept-'+step+'.log'))], check=True)
            assert installation().resolve() == target.resolve()
            header = (target/'README.txt').read_text(encoding='ascii').splitlines()[0]
            assert header == 'KOGG Presenter for Windows - ' + release['version'], header
            for src in (work/'package').rglob('*'):
                if src.is_file():
                    dest = target/src.relative_to(work/'package')
                    assert dest.read_bytes() == src.read_bytes(), dest
            print('PASS:', step, 'registry and all installed bytes match', flush=True)
        check_window(target/'KOGG Presenter.exe', release['version'])
    finally:
        if installation() == target:
            subprocess.run([str(target/'unins000.exe'), '/VERYSILENT', '/SUPPRESSMSGBOXES',
                            '/NORESTART', '/LOG='+str(work/'accept-uninstall.log')], check=True)
    assert installation() is None
    assert not (target/'KOGG Presenter.exe').exists()
    print('PASS: uninstall removes program/registration; browser profile is outside the installer file list')


if __name__ == '__main__':
    main()
