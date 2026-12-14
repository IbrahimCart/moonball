// Small, explicit bridge between the sandboxed page and Electron.
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('streetball', {
  isDesktop: true,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
  },
  settings: {
    load: () => ipcRenderer.invoke('settings:load'),
    save: (settings) => ipcRenderer.invoke('settings:save', settings),
  },
  setFullscreen: (on) => ipcRenderer.invoke('window:fullscreen', Boolean(on)),
  // same-WiFi multiplayer (the sockets live in the main process: net-main.js)
  net: {
    host: (name, mode) => ipcRenderer.invoke('net:host', { name, mode }),
    join: (address) => ipcRenderer.invoke('net:join', { address }),
    find: (on) => ipcRenderer.invoke('net:find', { on }),
    stop: () => ipcRenderer.invoke('net:stop', {}),
    kick: (id) => ipcRenderer.invoke('net:kick', { id }),
    setInfo: (info) => ipcRenderer.invoke('net:info', info),
    send: (to, msg, except) => ipcRenderer.send('net:send', { to, msg, except }),
    on: (fn) => {
      for (const ch of ['net:msg', 'net:joined', 'net:left', 'net:status', 'net:found']) ipcRenderer.on(ch, (_e, data) => fn(ch.slice(4), data));
    },
  },
});
