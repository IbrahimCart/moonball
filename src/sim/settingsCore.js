// Settings: every option, its default and its allowed range, plus validation. Pure (no DOM, no
// Electron). Used by the page (src/settings.js, the settings screen) and by Electron's main
// process (via settings-core.js), so there is one source of truth. Unit-tested.

/** Keyboard actions, in the order the settings screen lists them. Codes are physical keys (KeyW...). */
export const KEY_ACTIONS = [
  { id: 'moveUp', label: 'Move forward', def: 'KeyW', group: 'Movement' },
  { id: 'moveDown', label: 'Move back', def: 'KeyS', group: 'Movement' },
  { id: 'moveLeft', label: 'Move left', def: 'KeyA', group: 'Movement' },
  { id: 'moveRight', label: 'Move right', def: 'KeyD', group: 'Movement' },
  { id: 'sprint', label: 'Sprint (hold)', def: 'ShiftLeft', group: 'Movement' },
  { id: 'shoot', label: 'Shoot (hold, release in the green)', def: 'Space', group: 'Ball' },
  { id: 'crossover', label: 'Crossover', def: 'KeyC', group: 'Ball' },
  { id: 'behindBack', label: 'Behind the back', def: 'KeyB', group: 'Ball' },
  { id: 'flickUp', label: 'Dribble move: forward / hands up (hold, on defense)', def: 'ArrowUp', group: 'Ball' },
  { id: 'flickDown', label: 'Dribble move: back', def: 'ArrowDown', group: 'Ball' },
  { id: 'flickLeft', label: 'Dribble move: left', def: 'ArrowLeft', group: 'Ball' },
  { id: 'flickRight', label: 'Dribble move: right', def: 'ArrowRight', group: 'Ball' },
  { id: 'pass', label: 'Pass / call for the ball / ball machine', def: 'KeyE', group: 'Ball' },
  { id: 'steal', label: 'Steal / block (team games)', def: 'KeyX', group: 'Ball' },
  { id: 'jump', label: 'Jump: rebound / block (no ball)', def: 'KeyZ', group: 'Ball' },
  { id: 'teammate1', label: 'Pass to or call Teammate 1', def: 'Digit1', group: 'Team games' },
  { id: 'teammate2', label: 'Pass to or call Teammate 2 (3v3)', def: 'Digit2', group: 'Team games' },
  { id: 'cameraView', label: 'Change camera view', def: 'KeyV', group: 'Game' },
  { id: 'menu', label: 'Main menu / pause', def: 'Escape', group: 'Game' },
  { id: 'hands', label: 'Hand mode on/off', def: 'KeyH', group: 'Game' },
  { id: 'recenter', label: 'Hand mode: re-centre', def: 'KeyG', group: 'Game' },
  { id: 'quality', label: 'Quality Low/High', def: 'KeyQ', group: 'Game' },
  { id: 'fullscreen', label: 'Fullscreen', def: 'KeyF', group: 'Game' },
];

/** Controller buttons (standard layout indexes; -1 = not bound). Sticks are fixed: left = move, right = moves. */
export const PAD_ACTIONS = [
  { id: 'shoot', label: 'Shoot (hold)', def: 2 },
  { id: 'sprint', label: 'Sprint (hold)', def: 7 },
  { id: 'crossover', label: 'Crossover', def: 4 },
  { id: 'behindBack', label: 'Behind the back', def: 5 },
  { id: 'pass', label: 'Pass / call for the ball / ball machine', def: 0 },
  { id: 'steal', label: 'Steal / block (team games)', def: 1 },
  { id: 'jump', label: 'Jump: rebound / block (no ball)', def: 3 },
  { id: 'cameraView', label: 'Change camera view', def: 8 },
  { id: 'menu', label: 'Main menu / pause', def: 9 },
  { id: 'hands', label: 'Hand mode on/off', def: -1 },
  { id: 'recenter', label: 'Hand mode: re-centre', def: -1 },
];

export const PAD_BUTTON_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'Left stick click', 'Right stick click', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Xbox'];

export const CAMERA_VIEWS = ['Follow', 'Broadcast', 'Low corner', 'Behind the hoop', 'Wide'];

const fromList = (list) => Object.fromEntries(list.map((a) => [a.id, a.def]));

export const DEFAULTS = Object.freeze({
  graphics: { quality: 'high', resolution: 1, showFps: true, fullscreen: false, fov: 55 },
  camera: { view: 0, followDistance: 1, followHeight: 1 },
  controls: { keys: fromList(KEY_ACTIONS), pad: fromList(PAD_ACTIONS), deadzone: 0.2, vibration: true },
  hands: { deviceId: '', mirror: true, preview: true, stickRadius: 0.11, swipeSpeed: 1.4, pinchOn: 0.28, shotLag: 0.06 },
  gameplay: { faceRim: true, showMeter: true, showHelp: true, volume: 0.8, difficulty: 'normal', court: 'moon', name: '' },
});

/** Court themes (src/themes.js), Moon first (the default). */
export const COURTS = ['moon', 'downtown', 'jungle', 'tokyo', 'miami'];

/** Allowed ranges for number settings (min, max) and the screen's step. */
export const RANGES = {
  'graphics.resolution': [0.5, 1, 0.05],
  'graphics.fov': [40, 80, 1],
  'camera.followDistance': [0.6, 1.6, 0.05],
  'camera.followHeight': [0.6, 1.6, 0.05],
  'controls.deadzone': [0.05, 0.45, 0.01],
  'hands.stickRadius': [0.05, 0.2, 0.005],
  'hands.swipeSpeed': [0.6, 3, 0.05],
  'hands.pinchOn': [0.15, 0.4, 0.01],
  'hands.shotLag': [0, 0.2, 0.01],
  'gameplay.volume': [0, 1, 0.05],
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const KEY_CODE = /^[A-Za-z0-9]{1,24}$/;

function num(v, path, def) {
  const [lo, hi] = RANGES[path];
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def;
}
const bool = (v, def) => (typeof v === 'boolean' ? v : def);

/** Returns a clean, complete settings object: unknown keys dropped, bad values replaced by defaults. */
export function sanitizeSettings(input) {
  const s = isObj(input) ? input : {};
  const D = DEFAULTS;
  const g = isObj(s.graphics) ? s.graphics : {};
  const cam = isObj(s.camera) ? s.camera : {};
  const c = isObj(s.controls) ? s.controls : {};
  const h = isObj(s.hands) ? s.hands : {};
  const gp = isObj(s.gameplay) ? s.gameplay : {};

  // older settings files kept quality / fullscreen / volume at the top level
  const quality = g.quality ?? s.quality;
  const fullscreen = g.fullscreen ?? s.fullscreen;
  const volume = gp.volume ?? s.volume;

  const keys = {};
  const ck = isObj(c.keys) ? c.keys : {};
  for (const a of KEY_ACTIONS) keys[a.id] = typeof ck[a.id] === 'string' && (ck[a.id] === '' || KEY_CODE.test(ck[a.id])) ? ck[a.id] : a.def;
  const pad = {};
  const cp = isObj(c.pad) ? c.pad : {};
  for (const a of PAD_ACTIONS) pad[a.id] = Number.isInteger(cp[a.id]) && cp[a.id] >= -1 && cp[a.id] <= 16 ? cp[a.id] : a.def;

  return {
    graphics: {
      quality: quality === 'low' || quality === 'high' ? quality : D.graphics.quality,
      resolution: num(g.resolution, 'graphics.resolution', D.graphics.resolution),
      showFps: bool(g.showFps, D.graphics.showFps),
      fullscreen: bool(fullscreen, D.graphics.fullscreen),
      fov: num(g.fov, 'graphics.fov', D.graphics.fov),
    },
    camera: {
      view: Number.isInteger(cam.view) && cam.view >= 0 && cam.view < CAMERA_VIEWS.length ? cam.view : D.camera.view,
      followDistance: num(cam.followDistance, 'camera.followDistance', D.camera.followDistance),
      followHeight: num(cam.followHeight, 'camera.followHeight', D.camera.followHeight),
    },
    controls: {
      keys,
      pad,
      deadzone: num(c.deadzone, 'controls.deadzone', D.controls.deadzone),
      vibration: bool(c.vibration, D.controls.vibration),
    },
    hands: {
      deviceId: typeof h.deviceId === 'string' && h.deviceId.length <= 200 ? h.deviceId : D.hands.deviceId,
      mirror: bool(h.mirror, D.hands.mirror),
      preview: bool(h.preview, D.hands.preview),
      stickRadius: num(h.stickRadius, 'hands.stickRadius', D.hands.stickRadius),
      swipeSpeed: num(h.swipeSpeed, 'hands.swipeSpeed', D.hands.swipeSpeed),
      pinchOn: num(h.pinchOn, 'hands.pinchOn', D.hands.pinchOn),
      shotLag: num(h.shotLag, 'hands.shotLag', D.hands.shotLag),
    },
    gameplay: {
      faceRim: bool(gp.faceRim, D.gameplay.faceRim),
      showMeter: bool(gp.showMeter, D.gameplay.showMeter),
      showHelp: bool(gp.showHelp, D.gameplay.showHelp),
      volume: num(volume, 'gameplay.volume', D.gameplay.volume),
      difficulty: ['easy', 'normal', 'hard'].includes(gp.difficulty) ? gp.difficulty : D.gameplay.difficulty,
      court: COURTS.includes(gp.court) ? gp.court : D.gameplay.court,
      // your name in multiplayer games (letters, digits, spaces and . _ ' - ; 16 at most)
      name: String(gp.name ?? '').replace(/[^\p{L}\p{N} ._'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16),
    },
  };
}

/** Parses settings file text; any parse error gives defaults. */
export function parseSettings(text) {
  try {
    return sanitizeSettings(JSON.parse(text));
  } catch {
    return sanitizeSettings({});
  }
}

/** Bind a key to an action. A key can only do one thing: any other action using it is unbound. */
export function bindKey(keys, action, code) {
  const out = { ...keys };
  for (const id of Object.keys(out)) if (out[id] === code && id !== action) out[id] = '';
  out[action] = code;
  return out;
}

/** Same for controller buttons. */
export function bindPad(pad, action, button) {
  const out = { ...pad };
  for (const id of Object.keys(out)) if (out[id] === button && id !== action) out[id] = -1;
  out[action] = button;
  return out;
}

/** Friendly name for a key code. */
export function keyLabel(code) {
  if (!code) return '(none)';
  const named = {
    Space: 'Space', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace',
    ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl',
    AltLeft: 'Left Alt', AltRight: 'Right Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
    CapsLock: 'Caps Lock', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\',
    BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`',
  };
  if (named[code]) return named[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad\d$/.test(code)) return `Num ${code.slice(6)}`;
  return code;
}

export const padLabel = (i) => (i >= 0 ? PAD_BUTTON_NAMES[i] || `Button ${i}` : '(none)');

/** Keys the game won't let you bind (they'd break the window or the settings screen itself). */
export const RESERVED_KEYS = new Set(['F11', 'F12', 'MetaLeft', 'MetaRight', 'ContextMenu']);
