'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSettingsCore } = require('../settings-core');

test('missing or broken input gives complete defaults', async () => {
  const { DEFAULTS, sanitizeSettings, parseSettings } = await loadSettingsCore();
  const d = sanitizeSettings(undefined);
  assert.deepEqual(d, JSON.parse(JSON.stringify(DEFAULTS)));
  assert.deepEqual(sanitizeSettings('nope'), d);
  assert.deepEqual(parseSettings('{not json'), d);
  assert.deepEqual(parseSettings(''), d);
});

test('valid values are kept', async () => {
  const { sanitizeSettings } = await loadSettingsCore();
  const s = sanitizeSettings({
    graphics: { quality: 'low', resolution: 0.75, showFps: false, fullscreen: true, fov: 60 },
    camera: { view: 2, followDistance: 1.2, followHeight: 0.8 },
    controls: { keys: { shoot: 'KeyJ' }, pad: { shoot: 0 }, deadzone: 0.15, vibration: false },
    hands: { deviceId: 'abc123', mirror: false, preview: false, stickRadius: 0.15, swipeSpeed: 2, pinchOn: 0.3, shotLag: 0.1 },
    gameplay: { faceRim: false, showMeter: false, showHelp: false, volume: 0.25 },
  });
  assert.equal(s.graphics.quality, 'low');
  assert.equal(s.graphics.resolution, 0.75);
  assert.equal(s.graphics.fullscreen, true);
  assert.equal(s.camera.view, 2);
  assert.equal(s.controls.keys.shoot, 'KeyJ');
  assert.equal(s.controls.keys.moveUp, 'KeyW', 'other keys keep defaults');
  assert.equal(s.controls.pad.shoot, 0);
  assert.equal(s.hands.deviceId, 'abc123');
  assert.equal(s.hands.mirror, false);
  assert.equal(s.gameplay.faceRim, false);
  assert.equal(s.gameplay.volume, 0.25);
});

test('bad values fall back, numbers are clamped, unknown keys dropped', async () => {
  const { DEFAULTS, sanitizeSettings } = await loadSettingsCore();
  const s = sanitizeSettings({
    graphics: { quality: 'ultra', fullscreen: 'yes', fov: 500, resolution: NaN },
    camera: { view: 99 },
    controls: { keys: { shoot: '<script>', moveUp: 7 }, pad: { shoot: 99, sprint: 1.5 } },
    hands: { pinchOn: -3, deviceId: 'x'.repeat(500) },
    evil: '<script>',
  });
  assert.equal(s.graphics.quality, DEFAULTS.graphics.quality);
  assert.equal(s.graphics.fullscreen, DEFAULTS.graphics.fullscreen);
  assert.equal(s.graphics.fov, 80, 'clamped to max');
  assert.equal(s.graphics.resolution, DEFAULTS.graphics.resolution);
  assert.equal(s.camera.view, 0);
  assert.equal(s.controls.keys.shoot, 'Space');
  assert.equal(s.controls.keys.moveUp, 'KeyW');
  assert.equal(s.controls.pad.shoot, 2);
  assert.equal(s.controls.pad.sprint, 7);
  assert.equal(s.hands.pinchOn, 0.15, 'clamped to min');
  assert.equal(s.hands.deviceId, '');
  assert.equal('evil' in s, false);
});

test('older settings files (quality/fullscreen/volume at the top) carry over', async () => {
  const { sanitizeSettings } = await loadSettingsCore();
  const s = sanitizeSettings({ quality: 'low', fullscreen: true, handMode: true, volume: 0.3 });
  assert.equal(s.graphics.quality, 'low');
  assert.equal(s.graphics.fullscreen, true);
  assert.equal(s.gameplay.volume, 0.3);
  assert.equal('handMode' in s, false, 'hand mode is never saved as on (camera only when switched on)');
});

test('binding a key or button takes it away from any other action', async () => {
  const { DEFAULTS, bindKey, bindPad } = await loadSettingsCore();
  const k = bindKey(DEFAULTS.controls.keys, 'shoot', 'KeyW');
  assert.equal(k.shoot, 'KeyW');
  assert.equal(k.moveUp, '', 'W no longer moves forward');
  const p = bindPad(DEFAULTS.controls.pad, 'pass', 2);
  assert.equal(p.pass, 2);
  assert.equal(p.shoot, -1);
});

test('key and button names read nicely', async () => {
  const { keyLabel, padLabel } = await loadSettingsCore();
  assert.equal(keyLabel('KeyW'), 'W');
  assert.equal(keyLabel('ShiftLeft'), 'Left Shift');
  assert.equal(keyLabel('ArrowUp'), '↑');
  assert.equal(keyLabel('Digit3'), '3');
  assert.equal(keyLabel(''), '(none)');
  assert.equal(padLabel(7), 'RT');
  assert.equal(padLabel(-1), '(none)');
});

test('difficulty: easy / normal / hard, anything else is normal', async () => {
  const { sanitizeSettings } = await import('../src/sim/settingsCore.js');
  assert.equal(sanitizeSettings({}).gameplay.difficulty, 'normal');
  assert.equal(sanitizeSettings({ gameplay: { difficulty: 'hard' } }).gameplay.difficulty, 'hard');
  assert.equal(sanitizeSettings({ gameplay: { difficulty: 'insane' } }).gameplay.difficulty, 'normal');
});

test('court: the Moon by default, one of the themes, anything else is the Moon', async () => {
  const { sanitizeSettings, COURTS } = await import('../src/sim/settingsCore.js');
  assert.equal(sanitizeSettings({}).gameplay.court, 'moon');
  for (const c of COURTS) assert.equal(sanitizeSettings({ gameplay: { court: c } }).gameplay.court, c);
  assert.equal(sanitizeSettings({ gameplay: { court: 'mars' } }).gameplay.court, 'moon');
});
