// Settings for the page. In Electron they live in a JSON file (the main process validates them);
// in a browser they are kept in localStorage. Either way they pass through sanitizeSettings, so the
// game always gets a complete, valid settings object (see sim/settingsCore.js).
import { sanitizeSettings } from './sim/settingsCore.js';

const KEY = 'streetball.settings';

export async function loadSettings() {
  if (window.streetball?.settings) {
    return sanitizeSettings(await window.streetball.settings.load());
  }
  try {
    return sanitizeSettings(JSON.parse(localStorage.getItem(KEY) || '{}'));
  } catch {
    return sanitizeSettings({});
  }
}

let timer = null;
/** Save (debounced a little, so dragging a slider doesn't write the file 60 times a second). */
export function saveSettings(settings) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const clean = sanitizeSettings(settings);
    if (window.streetball?.settings) {
      window.streetball.settings.save(clean);
      return;
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(clean));
    } catch {
      // private mode or storage blocked: settings just won't persist
    }
  }, 250);
}
