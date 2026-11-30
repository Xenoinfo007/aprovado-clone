const { contextBridge, ipcRenderer } = require('electron');

const apiArgPrefix = '--aprovado-api-url=';
const argMatch = Array.isArray(process?.argv)
  ? process.argv.find((a) => typeof a === 'string' && a.startsWith(apiArgPrefix))
  : null;

const apiUrl = argMatch
  ? argMatch.slice(apiArgPrefix.length)
  : ipcRenderer.sendSync('app:get-api-url');

contextBridge.exposeInMainWorld('aprovadoConfig', {
  apiUrl: apiUrl || 'http://127.0.0.1:3333/api',
});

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
