// Settings screen: tabs for keyboard keys, controller buttons, hand camera, graphics, game camera
// and gameplay. Every change is validated (sim/settingsCore.js), applied straight away and saved.
// Works with the mouse, the keyboard (Tab / Enter / Esc) and a controller (D-pad, A, B).
import {
  KEY_ACTIONS, PAD_ACTIONS, CAMERA_VIEWS, RANGES, DEFAULTS, RESERVED_KEYS,
  bindKey, bindPad, keyLabel, padLabel, sanitizeSettings,
} from './sim/settingsCore.js';
import { firstPressed } from './sim/gamepad.js';
import { cameraKind } from './sim/cameraPick.js';

const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const kid of kids) if (kid) e.append(kid);
  return e;
};
const get = (obj, path) => path.split('.').reduce((o, k) => o[k], obj);
const set = (obj, path, v) => {
  const ks = path.split('.');
  const last = ks.pop();
  ks.reduce((o, k) => o[k], obj)[last] = v;
};

/**
 * @param opts.settings     the live settings object (changed in place)
 * @param opts.onChange     (path) => void, after a change was made (apply + save)
 * @param opts.getRawPad    () => the connected Gamepad object or null
 * @param opts.hands        hand mode (for the camera list, status line, re-centre, on/off)
 * @param opts.listCameras  () => Promise<[{deviceId, label}]>
 * @param opts.onClose      () => void
 */
export function makeSettingsUI({ settings, onChange, getRawPad, hands, listCameras, onClose }) {
  const tabs = [
    { id: 'keys', label: 'Keyboard', build: buildKeys },
    { id: 'pad', label: 'Controller', build: buildPad },
    { id: 'hands', label: 'Hand camera', build: buildHands },
    { id: 'graphics', label: 'Graphics', build: buildGraphics },
    { id: 'camera', label: 'Game camera', build: buildCamera },
    { id: 'gameplay', label: 'Gameplay', build: buildGameplay },
  ];
  let tab = 'keys';
  let capture = null; // { kind: 'key'|'pad', action, button, waitRelease, until }
  let cameras = [];
  let camerasHidden = true;

  const tabBar = el('div', { class: 'tabs', role: 'tablist' });
  const body = el('div', { class: 'body' });
  const hint = el('div', { class: 'hint' });
  const root = el(
    'div',
    { id: 'settings', role: 'dialog', 'aria-label': 'Settings' },
    el(
      'div',
      { class: 'panel' },
      el('div', { class: 'head' }, el('h2', { text: 'Settings' }), el('button', { type: 'button', class: 'close', text: 'Done', onclick: () => ui.close() })),
      tabBar,
      body,
      el(
        'div',
        { class: 'foot' },
        hint,
        el('button', { type: 'button', class: 'reset', text: 'Reset this tab', onclick: resetTab })
      )
    )
  );
  document.body.append(root);
  hint.textContent = 'Changes save automatically. Esc or B to go back.';

  const changed = (path) => {
    Object.assign(settings, sanitizeSettings(settings));
    onChange(path);
  };

  // ---------- row builders ----------
  const row = (label, control, note) =>
    el('div', { class: 'row' }, el('div', { class: 'lbl' }, el('span', { text: label }), note ? el('small', { text: note }) : null), control);

  function toggle(label, path, note) {
    const input = el('input', { type: 'checkbox' });
    input.checked = get(settings, path);
    input.addEventListener('change', () => {
      set(settings, path, input.checked);
      changed(path);
    });
    return row(label, el('label', { class: 'switch' }, input, el('span')), note);
  }

  function range(label, path, fmt = (v) => v.toFixed(2), note) {
    const [lo, hi, stepv] = RANGES[path];
    const input = el('input', { type: 'range', min: lo, max: hi, step: stepv });
    input.value = get(settings, path);
    const out = el('output', { text: fmt(Number(input.value)) });
    input.addEventListener('input', () => {
      set(settings, path, Number(input.value));
      out.textContent = fmt(Number(input.value));
      changed(path);
    });
    return row(label, el('div', { class: 'range' }, input, out), note);
  }

  function select(label, path, options, note, parse = (v) => v) {
    const s = el('select');
    for (const [value, text] of options) s.append(el('option', { value, text }));
    s.value = String(get(settings, path));
    s.addEventListener('change', () => {
      set(settings, path, parse(s.value));
      changed(path);
    });
    return row(label, s, note);
  }

  function button(label, text, onclick, note) {
    return row(label, el('button', { type: 'button', class: 'act', text, onclick }), note);
  }

  // ---------- tabs ----------
  function buildKeys() {
    const out = [el('p', { class: 'intro', text: 'Click a key, then press the new key. Backspace clears it, Esc cancels. A key can only do one thing.' })];
    let group = '';
    for (const a of KEY_ACTIONS) {
      if (a.group !== group) {
        group = a.group;
        out.push(el('h3', { text: group }));
      }
      const b = el('button', { type: 'button', class: 'bind', text: keyLabel(settings.controls.keys[a.id]) });
      b.addEventListener('click', () => startCapture({ kind: 'key', action: a.id, button: b }));
      out.push(row(a.label, b));
    }
    return out;
  }

  function buildPad() {
    const pad = getRawPad();
    const out = [
      el('p', { class: 'intro', text: pad ? `Controller: ${pad.id}` : 'No controller connected. Plug one in and press a button.' }),
      el('p', { class: 'intro', text: 'Click a button here (or press A on it), then press the controller button to use. Sticks are fixed: left stick = move, right stick flick = dribble moves. Menus always use A / B / D-pad.' }),
      el('h3', { text: 'Buttons' }),
    ];
    for (const a of PAD_ACTIONS) {
      const b = el('button', { type: 'button', class: 'bind', text: padLabel(settings.controls.pad[a.id]) });
      b.addEventListener('click', () => startCapture({ kind: 'pad', action: a.id, button: b }));
      out.push(row(a.label, b));
    }
    out.push(el('h3', { text: 'Sticks and rumble' }));
    out.push(range('Left stick dead zone', 'controls.deadzone', (v) => `${Math.round(v * 100)}%`, 'How much tilt is ignored (raise it if your player drifts)'));
    out.push(toggle('Vibration', 'controls.vibration', 'Short rumble when you score'));
    return out;
  }

  function buildHands() {
    const status = el('p', { class: 'status-line', 'data-live': 'hands' });
    const cam = el('select');
    const camNote = el('small', { class: 'cam-note' });
    const fillCams = () => {
      cam.replaceChildren(el('option', { value: '', text: 'Automatic (first real webcam)' }));
      const tag = { capture: ' (capture card)', virtual: ' (virtual camera)', webcam: '' };
      for (const c of cameras) cam.append(el('option', { value: c.deviceId, text: c.label + tag[cameraKind(c.label)] }));
      cam.value = cameras.some((c) => c.deviceId === settings.hands.deviceId) ? settings.hands.deviceId : '';
      camNote.textContent = camerasHidden
        ? 'Windows hides the camera names until a camera has been opened. Press "Find my cameras" (the camera turns on for a moment).'
        : `${cameras.length} camera${cameras.length === 1 ? '' : 's'} found.`;
    };
    fillCams();
    cam.addEventListener('change', () => {
      settings.hands.deviceId = cam.value;
      changed('hands.deviceId');
    });
    const refresh = async (unlock = false) => {
      const r = await listCameras({ unlock }).catch(() => ({ cameras: [], hidden: true }));
      cameras = r.cameras;
      camerasHidden = r.hidden;
      fillCams();
    };
    refresh(false);
    const findBtn = el('button', {
      type: 'button',
      class: 'act',
      text: 'Find my cameras',
      onclick: async () => {
        findBtn.textContent = 'Looking...';
        await refresh(true);
        findBtn.textContent = 'Find my cameras';
      },
    });
    return [
      el('p', { class: 'intro', text: 'The camera is only used while hand mode is on. Nothing is recorded or sent anywhere.' }),
      status,
      button('Hand mode', hands.on ? 'Turn off' : 'Turn on', async (e) => {
        e.target.textContent = '...';
        await hands.toggle();
        rebuild();
      }),
      row('Camera', el('div', { class: 'pair' }, cam, findBtn), 'Pick the webcam that should watch your hands'),
      camNote,
      toggle('Mirror the preview', 'hands.mirror', 'Like a mirror (your left hand shows on the left)'),
      toggle('Show the camera preview', 'hands.preview', 'Off = just the status line'),
      button('Left-hand centre', 'Re-centre now', () => hands.recenter(), 'Hold your left hand still for a second after pressing'),
      el('h3', { text: 'Sensitivity' }),
      range('Movement distance', 'hands.stickRadius', (v) => `${Math.round(v * 100)}% of the picture`, 'How far your left hand moves for full speed (smaller = more sensitive)'),
      range('Swipe speed needed', 'hands.swipeSpeed', (v) => v.toFixed(2), 'Higher = harder to trigger a dribble move by accident'),
      range('Pinch sensitivity', 'hands.pinchOn', (v) => v.toFixed(2), 'Higher = a looser pinch still counts'),
      range('Shot timing compensation', 'hands.shotLag', (v) => `${Math.round(v * 1000)} ms`, 'Raise it if hand-mode shots often come out Late'),
    ];
  }

  function buildGraphics() {
    return [
      select('Quality', 'graphics.quality', [['high', 'High (shadows, sharper)'], ['low', 'Low (no shadows, faster)']], 'Q also switches it'),
      range('Resolution', 'graphics.resolution', (v) => `${Math.round(v * 100)}%`, 'Lower = faster on weaker computers'),
      toggle('Show FPS counter', 'graphics.showFps'),
      toggle('Fullscreen', 'graphics.fullscreen', 'F also switches it'),
    ];
  }

  function buildCamera() {
    return [
      select('Starting view', 'camera.view', CAMERA_VIEWS.map((v, i) => [String(i), v]), 'V cycles views during play', Number),
      range('Field of view', 'graphics.fov', (v) => `${Math.round(v)}°`),
      range('Follow camera distance', 'camera.followDistance', (v) => `${Math.round(v * 100)}%`),
      range('Follow camera height', 'camera.followHeight', (v) => `${Math.round(v * 100)}%`),
    ];
  }

  function buildGameplay() {
    return [
      select('Court', 'gameplay.court', [['moon', 'The Moon'], ['downtown', 'Downtown'], ['jungle', 'Jungle'], ['tokyo', 'Tokyo'], ['miami', 'Miami rooftop']], 'Where you play'),
      range('Sound volume', 'gameplay.volume', (v) => `${Math.round(v * 100)}%`, 'The referee\'s whistle'),
      select('Difficulty', 'gameplay.difficulty', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], 'How well the other team shoots (2v2 / 3v3)'),
      toggle('Face the rim when you stop', 'gameplay.faceRim', 'With the ball, your player turns back to the basket'),
      toggle('Show the shot meter', 'gameplay.showMeter'),
      toggle('Show the controls line', 'gameplay.showHelp', 'The help text at the bottom of the screen'),
    ];
  }

  function resetTab() {
    const map = { keys: 'controls.keys', pad: 'controls.pad', hands: 'hands', graphics: 'graphics', camera: 'camera', gameplay: 'gameplay' };
    const path = map[tab];
    set(settings, path, structuredClone(get(DEFAULTS, path)));
    if (tab === 'pad') {
      settings.controls.deadzone = DEFAULTS.controls.deadzone;
      settings.controls.vibration = DEFAULTS.controls.vibration;
    }
    if (tab === 'camera') settings.graphics.fov = DEFAULTS.graphics.fov;
    changed(path);
    rebuild();
  }

  // ---------- capturing a key / button ----------
  function startCapture(c) {
    capture = { ...c, waitRelease: true, until: performance.now() + 8000 };
    c.button.textContent = c.kind === 'key' ? 'Press a key...' : 'Press a controller button...';
    c.button.classList.add('capturing');
  }
  function endCapture() {
    if (!capture) return;
    capture.button.classList.remove('capturing');
    capture = null;
    rebuild();
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (!ui.isOpen) return;
      if (capture?.kind === 'key') {
        e.preventDefault();
        e.stopImmediatePropagation(); // the game must not also act on this key
        const a = capture.action;
        if (e.code === 'Escape' && a !== 'menu') return endCapture();
        if (e.code === 'Backspace') settings.controls.keys = { ...settings.controls.keys, [a]: '' };
        else if (RESERVED_KEYS.has(e.code)) return;
        else settings.controls.keys = bindKey(settings.controls.keys, a, e.code);
        changed(`controls.keys.${a}`);
        endCapture();
        return;
      }
      if (e.code === 'Escape' && !capture) {
        e.preventDefault();
        e.stopImmediatePropagation();
        ui.close();
      }
    },
    true
  );

  // ---------- build / show ----------
  function rebuild() {
    tabBar.replaceChildren(
      ...tabs.map((t) =>
        el('button', {
          type: 'button',
          role: 'tab',
          class: t.id === tab ? 'tab on' : 'tab',
          'aria-selected': String(t.id === tab),
          text: t.label,
          onclick: () => {
            tab = t.id;
            rebuild();
          },
        })
      )
    );
    body.replaceChildren(...tabs.find((t) => t.id === tab).build());
  }

  const focusables = () => [...root.querySelectorAll('button, input, select')].filter((e) => e.offsetParent !== null && !e.disabled);
  function moveFocus(dir) {
    const list = focusables();
    const i = list.indexOf(document.activeElement);
    const next = list[(i + dir + list.length) % list.length] || list[0];
    next?.focus();
    next?.scrollIntoView({ block: 'nearest' });
  }
  function adjust(dir) {
    const a = document.activeElement;
    if (a?.type === 'range') {
      a.value = Number(a.value) + dir * Number(a.step);
      a.dispatchEvent(new Event('input'));
    } else if (a?.tagName === 'SELECT') {
      a.selectedIndex = Math.max(0, Math.min(a.options.length - 1, a.selectedIndex + dir));
      a.dispatchEvent(new Event('change'));
    } else if (a?.classList.contains('tab') || !root.contains(a)) {
      const i = tabs.findIndex((t) => t.id === tab);
      tab = tabs[(i + dir + tabs.length) % tabs.length].id;
      rebuild();
      root.querySelector('.tab.on')?.focus();
    }
  }

  const ui = {
    get isOpen() {
      return root.classList.contains('on');
    },
    get capturing() {
      return Boolean(capture);
    },
    open(which) {
      if (which) tab = which;
      root.classList.add('on');
      rebuild();
      root.querySelector('.tab.on')?.focus();
    },
    close() {
      if (capture) endCapture();
      root.classList.remove('on');
      onClose();
    },
    /** call every frame while open: controller navigation and "press a button" capture */
    update(pad) {
      const live = root.querySelector('[data-live="hands"]');
      if (live) live.textContent = `Status: ${document.querySelector('#hands .status')?.textContent || ''}`;
      const raw = getRawPad();
      if (capture?.kind === 'pad') {
        if (performance.now() > capture.until) return endCapture();
        if (!raw) return;
        const b = firstPressed(raw);
        if (capture.waitRelease) {
          if (b === -1) capture.waitRelease = false; // let go of the button that opened this first
          return;
        }
        if (b === -1) return; // (any button can be bound, B included; waiting 8 s cancels)
        settings.controls.pad = bindPad(settings.controls.pad, capture.action, b);
        changed(`controls.pad.${capture.action}`);
        endCapture();
        return;
      }
      if (capture || !pad) return;
      if (pad.up) moveFocus(-1);
      if (pad.down) moveFocus(1);
      if (pad.navLeft) adjust(-1);
      if (pad.navRight) adjust(1);
      if (pad.select) {
        const a = document.activeElement;
        if (a?.type === 'checkbox') {
          a.checked = !a.checked;
          a.dispatchEvent(new Event('change'));
        } else a?.click?.();
      }
      if (pad.back) ui.close();
    },
  };
  return ui;
}
