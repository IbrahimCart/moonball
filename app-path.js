// Maps an app://game/... URL to a file inside the app folder.
// Pure function (no Electron imports) so it can be unit-tested with plain Node.
'use strict';

const path = require('path');

const APP_HOST = 'game';

/**
 * @param {string} requestUrl  e.g. "app://game/src/main.js"
 * @param {string} rootDir     absolute path of the app folder
 * @returns {string|null}      absolute file path, or null if the request is not allowed
 */
function resolveAppPath(requestUrl, rootDir) {
  let url;
  try {
    url = new URL(requestUrl);
  } catch {
    return null;
  }
  if (url.protocol !== 'app:' || url.host !== APP_HOST) return null;

  let rel;
  try {
    rel = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
  if (rel === '/' || rel === '') rel = '/index.html';
  if (rel.includes('\0')) return null;

  const root = path.resolve(rootDir);
  const full = path.resolve(root, '.' + rel);
  // Block "..", absolute paths and anything else that escapes the app folder.
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  return full;
}

module.exports = { resolveAppPath, APP_HOST };
