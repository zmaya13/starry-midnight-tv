'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('shelf', {
  get: () => ipcRenderer.invoke('get'), scan: () => ipcRenderer.invoke('scan'), choose: () => ipcRenderer.invoke('choose'), remove: f => ipcRenderer.invoke('remove', f), like: (i, on) => ipcRenderer.invoke('like', i, on), show: i => ipcRenderer.invoke('show', i), full: () => ipcRenderer.invoke('full'),
  drop: files => ipcRenderer.invoke('drop', [...files].map(f => webUtils.getPathForFile(f)).filter(Boolean)), on: fn => ipcRenderer.on('lib', (e, k, d) => fn(k, d))
});
