import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOW_GRAB, HIGH_GRAB, REB_JUMP_VEL, grabTop, jumpPeak } from '../src/sim/rebound.js';

test('standing in a team game you only grab about waist high', () => {
  assert.equal(grabTop(LOW_GRAB, false, 0), LOW_GRAB);
  assert.ok(grabTop(LOW_GRAB) < 1.5); // a ball falling onto your head is not yours
});

test('a rebound jump reaches well above the head, more the higher you are', () => {
  const takeoff = grabTop(LOW_GRAB, true, 0);
  const peak = grabTop(LOW_GRAB, true, jumpPeak());
  assert.ok(takeoff > 1.9);
  assert.ok(peak > 2.7 && peak < 3.05, `peak reach ${peak} should be high but under the rim`);
});

test('jump height ignored unless it is a rebound jump; Freestyle keeps the chest-high grab', () => {
  assert.equal(grabTop(HIGH_GRAB, false, 0.5), HIGH_GRAB);
  assert.equal(grabTop(), HIGH_GRAB);
});

test('the rebound jump is about 0.9 m', () => {
  const h = jumpPeak(REB_JUMP_VEL);
  assert.ok(h > 0.8 && h < 1.0, `peak ${h}`);
});
