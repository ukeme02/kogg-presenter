'use strict';
const { app, BrowserWindow, dialog, session, shell, ipcMain, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const origin = 'http://127.0.0.1:8768';
const directory = path.join(process.env.LOCALAPPDATA || app.getPath('userData'), 'KOGG Presenter');
const profile = path.join(directory, 'Desktop');
const oldProfile = path.join(directory, 'Browser', 'Default');
const operatorPaths = new Set(['/', '/index', '/index.html']);
const outputPaths = new Set(['/display', '/display.html']);
const pages = new Set([...operatorPaths, ...outputPaths, '/remote.html', '/cloud-remote.html', '/vmix.html',
  '/try', '/try.html', '/setup', '/setup.html', '/landing', '/landing.html',
  '/tour', '/tour.html', '/community.html', '/wifi-remote/', '/wifi-remote/index.html']);

function localPage(url, allowed = pages) {
  try {
    const parsed = new URL(url);
    return parsed.origin === origin && allowed.has(parsed.pathname);
  } catch {
    return false;
  }
}

function openLink(url) {
  try {
    const parsed = new URL(url);
    if (parsed.origin === origin && ['/mobile/', '/tv.html'].includes(parsed.pathname)) {
      void shell.openExternal('https://kogg-presenter.pages.dev' + parsed.pathname).catch(() => {});
      return;
    }
    if (parsed.protocol === 'https:' && parsed.hostname) void shell.openExternal(parsed.href).catch(() => {});
  } catch {}
}

function migrateLibrary() {
  if (fs.existsSync(profile)) return;
  fs.mkdirSync(directory, { recursive: true });
  const pending = fs.mkdtempSync(path.join(directory, 'migration-'));
  try {
    // The prior app used a separate Edge profile and the same loopback origin.
    // Keep the original files and transfer the databases, excluding cache and cookies.
    for (const name of ['Local Storage', 'IndexedDB']) {
      const source = path.join(oldProfile, name);
      if (fs.existsSync(source)) fs.cpSync(source, path.join(pending, name), {
        recursive: true, filter: file => path.basename(file) !== 'LOCK',
      });
    }
    fs.renameSync(pending, profile);
  } catch (error) {
    fs.rmSync(pending, { recursive: true, force: true });
    throw error;
  }
}

app.setName('KOGG Presenter');
app.enableSandbox();

try {
  migrateLibrary();
  app.setPath('userData', profile);
  app.setPath('sessionData', profile);
} catch {
  dialog.showErrorBox('KOGG Presenter', 'Close any earlier KOGG Presenter windows and reopen the app to finish bringing across your library.');
  app.exit(1);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let operator, projector;
  // Keep live cues, timers and the OBS connection running when OBS has focus.
  const preferences = { backgroundThrottling: false, sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false };

  function protect(contents) {
    const navigate = (event, url) => {
      if (localPage(url)) return;
      event.preventDefault();
      openLink(url);
    };
    contents.on('will-navigate', navigate);
    contents.on('will-redirect', (event, url) => {
      if (!localPage(url)) event.preventDefault();
    });
    contents.on('will-attach-webview', event => event.preventDefault());
    contents.setWindowOpenHandler(({ url }) => {
      if (localPage(url)) return {
        action: 'allow',
        overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: preferences },
      };
      openLink(url);
      return { action: 'deny' };
    });
  }

  function permissionAllowed(contents, permission, url) {
    if (!localPage(url)) return false;
    if (permission === 'automatic-fullscreen') return localPage(contents?.getURL(), outputPaths);
    return ['window-management', 'clipboard-sanitized-write'].includes(permission);
  }

  function checkOperator(event) {
    if (!operator || operator.isDestroyed() || event.sender !== operator.webContents ||
        event.senderFrame !== operator.webContents.mainFrame ||
        !localPage(event.senderFrame.url, operatorPaths)) throw Error('Operator window required.');
  }
  ipcMain.handle('presenter-version', event => {
    checkOperator(event);
    return app.getVersion();
  });
  ipcMain.handle('presenter-projector', (event, action, id) => {
    checkOperator(event);
    return projector.command(action, id);
  });
  const vmix = require('./vmix.cjs').createFeed(path.resolve(process.resourcesPath, '..', '..', 'www'));
  ipcMain.handle('presenter-vmix', (event, action, value) => {
    checkOperator(event);
    return vmix.command(action, value);
  });
  app.on('before-quit', () => vmix.stop());
  let checking;
  ipcMain.handle('presenter-update', event => {
    checkOperator(event);
    // Accept no executable path, URL or arguments from the renderer.
    if (!checking) {
      const file = path.resolve(process.resourcesPath, '..', '..', 'KOGG Update.exe');
      checking = new Promise(resolve => {
        require('node:child_process').execFile(file, ['--install'], {windowsHide:true}, error => resolve(!error));
      }).finally(() => { checking = null; });
    }
    return checking;
  });

  app.on('web-contents-created', (_event, contents) => protect(contents));
  app.on('second-instance', () => {
    if (operator?.isMinimized()) operator.restore();
    operator?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(async () => {
    const currentSession = session.defaultSession;
    // A previous worker serves its cached shell until every old window closes.
    // At a binary upgrade only, load the bundled UI on the very first launch.
    const stamp = path.join(profile, 'installed-ui-version');
    try {
      if (!fs.existsSync(stamp) || fs.readFileSync(stamp, 'utf8') !== app.getVersion()) {
        await currentSession.clearStorageData({ origin, storages: ['serviceworkers'] });
        fs.writeFileSync(stamp, app.getVersion());
      }
    } catch { /* The regular worker update can still finish after a restart. */ }
    currentSession.setPermissionCheckHandler((contents, permission, requestingOrigin, details) =>
      permissionAllowed(contents, permission, details.requestingUrl || contents?.getURL() || requestingOrigin));
    currentSession.setPermissionRequestHandler((contents, permission, callback, details) => {
      if (permission === 'media' && localPage(details.requestingUrl, operatorPaths)) {
        const devices = details.mediaTypes?.includes('video') ? 'camera' : 'microphone';
        dialog.showMessageBox(BrowserWindow.fromWebContents(contents), {
          type: 'question', title: 'KOGG Presenter', message: 'Allow KOGG Presenter to use the ' + devices + '?',
          buttons: ['Allow', 'Cancel'], defaultId: 1, cancelId: 1,
        }).then(result => callback(result.response === 0), () => callback(false));
        return;
      }
      callback(permissionAllowed(contents, permission, details.requestingUrl));
    });
    operator = new BrowserWindow({
      show: false, title: 'KOGG Presenter â€” Operator', autoHideMenuBar: true,
      icon: path.join(process.resourcesPath, '..', '..', 'kogg.ico'),
      webPreferences: { ...preferences, preload: path.join(__dirname, 'preload.cjs') },
    });
    projector = require('./projector.cjs').createProjector({
      screen, operator, settingsPath: path.join(profile, 'projector.json'),
      createWindow(bounds, index) {
        const win = new BrowserWindow({
          ...bounds, show:false, backgroundColor:'#000000', autoHideMenuBar:true,
          title:'KOGG Presenter â€” Output', webPreferences:preferences,
        });
        win.setMenu(null);
        void win.loadURL(origin + '/display.html?managed=1&native=1&out=' + index).catch(() => {
          if (!win.isDestroyed()) {
            win.destroy();
            if (!operator.isDestroyed()) void dialog.showMessageBox(operator, {
              type:'error', message:'Output could not open. Please try Output again.',
            });
          }
        });
        return win;
      },
      onChange(state) {
        if (!operator.webContents.isDestroyed()) operator.webContents.send('projector-state', state);
      },
    });
    operator.webContents.on('did-start-navigation', (_event, _url, inPlace, main) => {
      if (main && !inPlace) vmix.stop();
    });
    operator.webContents.on('render-process-gone', () => vmix.stop());
    operator.once('closed', () => { vmix.stop(); projector.dispose(); });
    operator.once('ready-to-show', () => {
      operator.maximize();
      operator.show();
    });
    void operator.loadURL(origin + '/index.html').catch(() => {
      dialog.showErrorBox('KOGG Presenter', 'The local presentation files could not open. Reopen KOGG Presenter and try again.');
      app.quit();
    });
  });
}
