'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULTS, sanitizeSettings, parseSettings } = require('../settings-core');

test('missing or broken input gives defaults', () => {
  assert.deepEqual(sanitizeSettings(undefined), DEFAULTS);
  assert.deepEqual(sanitizeSettings('nope'), DEFAULTS);
  assert.deepEqual(parseSettings('{not json'), DEFAULTS);
  assert.deepEqual(parseSettings(''), DEFAULTS);
});

test('valid values are kept', () => {
  const s = sanitizeSettings({ quality: 'low', fullscreen: true, handMode: true, volume: 0.25 });
  assert.deepEqual(s, { quality: 'low', fullscreen: true, handMode: true, volume: 0.25 });
});

test('bad values fall back, volume is clamped, unknown keys dropped', () => {
  const s = sanitizeSettings({ quality: 'ultra', fullscreen: 'yes', volume: 7, evil: '<script>' });
  assert.equal(s.quality, DEFAULTS.quality);
  assert.equal(s.fullscreen, DEFAULTS.fullscreen);
  assert.equal(s.volume, 1);
  assert.equal('evil' in s, false);
  assert.equal(sanitizeSettings({ volume: -3 }).volume, 0);
  assert.equal(sanitizeSettings({ volume: NaN }).volume, DEFAULTS.volume);
});
