// Settings shape, defaults and validation. Pure (no Electron), so it is unit-tested.
'use strict';

const DEFAULTS = Object.freeze({
  quality: 'high', // 'low' | 'high'
  fullscreen: false,
  handMode: false,
  volume: 0.8, // 0..1
});

/** Returns a clean settings object: unknown keys dropped, bad values replaced by defaults. */
function sanitizeSettings(input) {
  const s = input && typeof input === 'object' ? input : {};
  const out = { ...DEFAULTS };
  if (s.quality === 'low' || s.quality === 'high') out.quality = s.quality;
  if (typeof s.fullscreen === 'boolean') out.fullscreen = s.fullscreen;
  if (typeof s.handMode === 'boolean') out.handMode = s.handMode;
  if (typeof s.volume === 'number' && Number.isFinite(s.volume)) {
    out.volume = Math.min(1, Math.max(0, s.volume));
  }
  return out;
}

/** Parses settings file text; any parse error gives defaults. */
function parseSettings(text) {
  try {
    return sanitizeSettings(JSON.parse(text));
  } catch {
    return { ...DEFAULTS };
  }
}

module.exports = { DEFAULTS, sanitizeSettings, parseSettings };
