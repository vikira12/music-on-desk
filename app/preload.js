const { contextBridge, ipcRenderer } = require('electron');
const EVENTS = ['state', 'layout', 'settings', 'visible', 'fold', 'open', 'volume', 'notice', 'tracks'];
contextBridge.exposeInMainWorld('gyeot', {
  init: () => ipcRenderer.invoke('init'),
  player: (cmd, ...args) => ipcRenderer.invoke('player', cmd, args),
  match: (song) => ipcRenderer.invoke('match', song),
  clipboard: () => ipcRenderer.invoke('clipboard'),
  clientId: () => ipcRenderer.invoke('client-id'),
  ui: (cmd, a, b) => ipcRenderer.send('ui', cmd, a, b),
  on: (ch, cb) => { if (EVENTS.includes(ch)) ipcRenderer.on(ch, (_e, data) => cb(data)); }
});
