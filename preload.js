// Small, explicit bridge between the sandboxed page and Electron.
// Settings save/load will be added here in a later step.
'use strict';

const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('streetball', {
  isDesktop: true,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
  },
});
