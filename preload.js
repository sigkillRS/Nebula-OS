const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('osAPI', {
  getState: () => ipcRenderer.invoke('state:get'),
  saveState: (state) => ipcRenderer.invoke('state:set', state),

  pickExe: () => ipcRenderer.invoke('dialog:exe'),
  pickImage: () => ipcRenderer.invoke('dialog:image'),
  getFileIcon: (exePath) => ipcRenderer.invoke('icon:get', exePath),
  launchGame: (game) => ipcRenderer.invoke('game:launch', game),
  cancelGame: (id) => ipcRenderer.invoke('game:cancel', id),

  version: () => ipcRenderer.invoke('app:version'),
  openExternal: (url) => ipcRenderer.invoke('app:openExternal', url),
  userDataPath: () => ipcRenderer.invoke('paths:userData'),
  windowAction: (action) => ipcRenderer.invoke('window:action', action),
  isMaximized: () => ipcRenderer.invoke('window:isMaximized'),

  onGameExited: (callback) =>
    ipcRenderer.on('game:exited', (_event, id) => callback(id)),
  onWindowState: (callback) =>
    ipcRenderer.on('window:state', (_event, payload) => callback(payload)),
});
