'use strict';
const { contextBridge, ipcRenderer } = require('electron');
if (process.isMainFrame) {
  contextBridge.exposeInMainWorld('KOGGDesktop', {
    version: () => ipcRenderer.invoke('presenter-version'),
    checkUpdates: () => ipcRenderer.invoke('presenter-update'),
  });
}
