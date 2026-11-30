// Electron main-process access to the settings rules. The rules themselves live in one ES module,
// src/sim/settingsCore.js (shared with the game page), so this just loads it.
'use strict';

const path = require('path');
const { pathToFileURL } = require('url');

let corePromise = null;
/** @returns Promise of { DEFAULTS, sanitizeSettings, parseSettings, ... } */
function loadSettingsCore() {
  corePromise = corePromise || import(pathToFileURL(path.join(__dirname, 'src', 'sim', 'settingsCore.js')).href);
  return corePromise;
}

module.exports = { loadSettingsCore };
