// Settings for the page. In Electron they live in a JSON file (main process validates them);
// in Chrome dev mode they fall back to localStorage.
const DEFAULTS = { quality: 'high', fullscreen: false, handMode: false, volume: 0.8 };
const KEY = 'streetball.settings';

export async function loadSettings() {
  if (window.streetball?.settings) {
    return { ...DEFAULTS, ...(await window.streetball.settings.load()) };
  }
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

export async function saveSettings(settings) {
  if (window.streetball?.settings) {
    return window.streetball.settings.save(settings);
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // private mode or storage blocked: settings just won't persist
  }
  return settings;
}
