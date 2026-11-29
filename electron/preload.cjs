const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('aprovadoUpdater', {
  getVersion: () => ipcRenderer.invoke('app:get-version'),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  installNow: () => ipcRenderer.invoke('updater:install'),
  onStatus: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('updater:status', listener);
    return () => ipcRenderer.removeListener('updater:status', listener);
  },
});

contextBridge.exposeInMainWorld('aprovadoNotify', {
  send: (title, body) => ipcRenderer.invoke('app:notify', { title, body }),
});
