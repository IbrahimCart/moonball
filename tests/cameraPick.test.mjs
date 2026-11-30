import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cameraKind, pickCamera } from '../src/sim/cameraPick.js';

// the owner's three cameras, in the order the game listed them
const OWNER = [
  { deviceId: 'hd60', label: 'Game Capture HD60 S (0fd9:005e)' },
  { deviceId: 'c920', label: 'HD Pro Webcam C920 (046d:082d)' },
  { deviceId: 'obs', label: 'OBS Virtual Camera' },
];

test('tells webcams from capture cards and virtual cameras by name', () => {
  assert.equal(cameraKind('Game Capture HD60 S (0fd9:005e)'), 'capture');
  assert.equal(cameraKind('Elgato Cam Link 4K'), 'capture');
  assert.equal(cameraKind('OBS Virtual Camera'), 'virtual');
  assert.equal(cameraKind('Snap Camera'), 'virtual');
  assert.equal(cameraKind('HD Pro Webcam C920 (046d:082d)'), 'webcam');
  assert.equal(cameraKind('Integrated Webcam'), 'webcam');
  assert.equal(cameraKind('Logitech BRIO'), 'webcam');
  assert.equal(cameraKind('USB2.0 HD UVC WebCam'), 'webcam', '"webcam" in the name wins');
});

test('Automatic skips the capture card and the virtual camera and picks the C920', () => {
  assert.equal(pickCamera(OWNER, ''), 'c920');
});

test("a camera the player picked is used, even if it's a capture card", () => {
  assert.equal(pickCamera(OWNER, 'hd60'), 'hd60');
});

test('a picked camera that is unplugged falls back to Automatic', () => {
  assert.equal(pickCamera(OWNER, 'gone'), 'c920');
});

test('no usable webcam (or a hidden list) lets the system choose', () => {
  assert.equal(pickCamera([{ deviceId: 'obs', label: 'OBS Virtual Camera' }], ''), '');
  assert.equal(pickCamera([{ deviceId: '', label: '' }], ''), '');
  assert.equal(pickCamera([], ''), '');
});
