"""Build the optional OBS frontend library with the same C++ ABI as OBS."""
import os
import subprocess
import zipfile
from pathlib import Path


def build(work, headers, source, download, run, destination):
    # OBS 32.0.2 buildspec and its exact obs-browser submodule revision.
    qt = download('qt6-2025-08-23.zip',
                  'https://github.com/obsproject/obs-deps/releases/download/2025-08-23/windows-deps-qt6-2025-08-23-x64.zip',
                  'c62e82483bc7c0bf199e8ac3220c66a85a6e8a0cd69a05b6d44f873b830e415f')
    download('browser-panel.hpp',
             'https://raw.githubusercontent.com/obsproject/obs-browser/a776dd6a1a0ded4a8a723f2f572f3f8a9707f5a8/panel/browser-panel.hpp',
             'd88f281decbd66a58644e27078531a5a514a75aada4fcc154ad315bb5823890d')
    with zipfile.ZipFile(headers) as z:
        path = 'obs-studio-32.0.2/frontend/api/obs-frontend-api.h'
        (work/'obs-frontend-api.h').write_bytes(z.read(path))
    root = work/'qt6-2025-08-23'
    with zipfile.ZipFile(qt) as z:
        suffix = 'include/QtWidgets/QWidget'
        prefix = next(n[:-len(suffix)] for n in z.namelist() if n.endswith(suffix))
        for name in z.namelist():
            if name.startswith(prefix + 'include/') or name in [
                    prefix + 'lib/Qt6' + module + '.lib' for module in ('Core', 'Gui', 'Widgets')]:
                z.extract(name, root)
    qt_dir = root/prefix
    qt_inc = qt_dir/'include'
    vswhere = Path(os.environ['ProgramFiles(x86)'])/'Microsoft Visual Studio/Installer/vswhere.exe'
    if not vswhere.is_file():
        raise RuntimeError('Install Visual Studio C++ Build Tools with the x64 Windows SDK to build KOGG Live.')
    vs = subprocess.check_output([str(vswhere), '-latest', '-products', '*', '-requires',
                                  'Microsoft.VisualStudio.Component.VC.Tools.x86.x64',
                                  '-property', 'installationPath'], text=True).strip()
    vcvars = Path(vs)/'VC/Auxiliary/Build/vcvars64.bat'
    if not vcvars.is_file():
        raise RuntimeError('Visual Studio x64 C++ Build Tools were not found.')

    # Import only documented frontend/libobs functions. No OBS or Qt runtime is shipped.
    imports = {
        'obs': 'obs_get_module obs_get_module_lib os_dlsym blog bfree config_get_bool config_set_bool config_get_string',
        'obs-frontend-api': 'obs_frontend_get_main_window obs_frontend_get_user_config obs_frontend_add_dock_by_id '
                            'obs_frontend_remove_dock obs_frontend_add_event_callback obs_frontend_remove_event_callback '
                            'obs_frontend_streaming_active obs_frontend_recording_active',
    }
    libs = []
    for dll, exports in imports.items():
        definition = work/('live-' + dll + '.def')
        definition.write_text('LIBRARY ' + dll + '.dll\nEXPORTS\n' + '\n'.join(exports.split()) + '\n')
        lib = definition.with_suffix('.lib')
        run('dlltool', '-d', definition, '-l', lib, '-m', 'i386:x86-64')
        libs.append(str(lib))
    includes = [work, work/'obs-studio-32.0.2/libobs', qt_inc,
                qt_inc/'QtCore', qt_inc/'QtGui', qt_inc/'QtWidgets']
    command = ['cl.exe', '/nologo', '/LD', '/MD', '/std:c++20', '/permissive-', '/Zc:__cplusplus',
               '/O2', '/EHsc', '/utf-8', '/DNDEBUG', '/DNOMINMAX', '/DQT_NO_DEBUG',
               *['/I'+str(path) for path in includes], str(source/'live.cpp'), '/link',
               '/OUT:'+str(destination), '/IMPLIB:live.lib', '/LIBPATH:'+str(qt_dir/'lib'),
               'Qt6Core.lib', 'Qt6Gui.lib', 'Qt6Widgets.lib', *libs]
    script = work/'compile-live.cmd'
    script.write_text('@echo off\ncall "' + str(vcvars) + '" || exit /b 1\n' +
                      subprocess.list2cmdline(command) + '\n')
    subprocess.run(['cmd.exe', '/d', '/c', script.name], cwd=work, check=True)
