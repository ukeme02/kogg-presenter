'use strict';
const { contextBridge, ipcRenderer } = require('electron');
if (process.isMainFrame) {
  contextBridge.exposeInMainWorld('KOGGDesktop', {
    projector: (action, id) => ipcRenderer.invoke('presenter-projector', action, id),
    onProjectorChange(callback) {
      const receive = (_event, state) => callback(state);
      ipcRenderer.on('projector-state', receive);
      return () => ipcRenderer.removeListener('projector-state', receive);
    },
    vmix: (action, value) => ipcRenderer.invoke('presenter-vmix', action, value),
    version: () => ipcRenderer.invoke('presenter-version'),
    checkUpdates: () => ipcRenderer.invoke('presenter-update'),
  });
}
