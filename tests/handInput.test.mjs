import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeHandInput, assignHands, HAND_CFG } from '../src/sim/handInput.js';
import { pinchRatio, updatePinch, isFist, fingersUp, handSize } from '../src/sim/handGestures.js';

// Build a fake MediaPipe hand (21 points) in RAW camera coordinates (not mirrored).
// cx, cy: where the palm is; s: hand size (wrist to middle knuckle, picture units).
// pose: 'open' | 'pinch' | 'fist'
function fakeHand(cx, cy, pose = 'open', s = 0.08) {
  const P = (x, y) => ({ x, y, z: 0 });
  const mcp = { 5: [-0.3, -0.95], 9: [0, -1], 13: [0.28, -0.95], 17: [0.52, -0.85] };
  const pts = new Array(21);
  pts[0] = [0, 0];
  pts[1] = [-0.35, -0.25];
  pts[2] = [-0.55, -0.45];
  pts[3] = [-0.72, -0.6];
  pts[4] = [-0.85, -0.75];
  for (const m of [5, 9, 13, 17]) {
    const [x, y] = mcp[m];
    if (pose === 'fist') {
      pts[m + 1] = [x, y - 0.3];
      pts[m + 2] = [x, y - 0.15];
      pts[m + 3] = [x, y + 0.1];
    } else {
      pts[m + 1] = [x, y - 0.45];
      pts[m + 2] = [x, y - 0.75];
      pts[m + 3] = [x, y - 1.0];
    }
    pts[m] = [x, y];
  }
  if (pose === 'pinch') pts[4] = [pts[8][0] + 0.05, pts[8][1] + 0.05]; // thumb tip on index tip
  // palm centre of this shape (average of 0,5,9,13,17) so we can place it at (cx, cy)
  const ids = [0, 5, 9, 13, 17];
  const ox = ids.reduce((a, i) => a + pts[i][0], 0) / 5;
  const oy = ids.reduce((a, i) => a + pts[i][1], 0) / 5;
  return pts.map(([x, y]) => P(cx + (x - ox) * s, cy + (y - oy) * s));
}
// raw camera x for a hand that appears at mirrored x
const raw = (mirroredX) => 1 - mirroredX;
const DT = 1 / 30;

test('fake hands: gestures read as expected', () => {
  const open = fakeHand(0.5, 0.5, 'open');
  const pinch = fakeHand(0.5, 0.5, 'pinch');
  const fist = fakeHand(0.5, 0.5, 'fist');
  assert.ok(Math.abs(handSize(open) - 0.08) < 1e-9);
  assert.equal(fingersUp(open), 4);
  assert.equal(fingersUp(fist), 0);
  assert.equal(isFist(fist), true);
  assert.equal(isFist(open), false);
  assert.ok(pinchRatio(pinch) < 0.28);
  assert.ok(pinchRatio(open) > 0.4);
});

test('pinch has hysteresis (Air Orchestra rule): starts below 0.28, only stops above 0.4', () => {
  assert.equal(updatePinch(false, 0.3), false);
  assert.equal(updatePinch(false, 0.2), true);
  assert.equal(updatePinch(true, 0.35), true);
  assert.equal(updatePinch(true, 0.45), false);
});

test('hands are split by side of the mirrored picture', () => {
  const a = fakeHand(raw(0.25), 0.5);
  const b = fakeHand(raw(0.75), 0.5);
  const { left, right } = assignHands([b, a]);
  assert.equal(left, a);
  assert.equal(right, b);
  assert.deepEqual(assignHands([fakeHand(raw(0.3), 0.5)]).right, null, 'one hand on the left half = left hand');
  assert.deepEqual(assignHands([]), { left: null, right: null });
});

test('no hands = no input', () => {
  const h = makeHandInput();
  const o = h.update([], DT);
  assert.equal(o.forward, 0);
  assert.equal(o.right, 0);
  assert.equal(o.shoot, false);
  assert.equal(o.flick, null);
  assert.equal(o.pass, false);
});

test('left hand is a joystick around its calibrated centre', () => {
  const h = makeHandInput({ smoothing: 0 });
  // calibrate at mirrored (0.3, 0.6)
  h.calibrate(0.5);
  for (let i = 0; i < 20; i++) h.update([fakeHand(raw(0.3), 0.6)], DT);
  assert.equal(h.calibrating, false);
  assert.ok(Math.abs(h.state.centre.x - 0.3) < 1e-6 && Math.abs(h.state.centre.y - 0.6) < 1e-6);
  // at the centre: still
  let o = h.update([fakeHand(raw(0.3), 0.6)], DT);
  assert.equal(o.forward, 0);
  assert.equal(o.right, 0);
  // hand up by one radius: full speed forward
  o = h.update([fakeHand(raw(0.3), 0.6 - HAND_CFG.stickRadius)], DT);
  assert.ok(Math.abs(o.forward - 1) < 1e-6 && Math.abs(o.right) < 1e-6);
  assert.equal(o.sprint, false);
  // hand to the (mirrored) right by half a radius: partial speed right
  o = h.update([fakeHand(raw(0.3 + HAND_CFG.stickRadius * 0.5), 0.6)], DT);
  assert.ok(o.right > 0.2 && o.right < 0.6 && Math.abs(o.forward) < 1e-6);
  // pushed far: sprint
  o = h.update([fakeHand(raw(0.3), 0.6 + HAND_CFG.stickRadius * 1.6)], DT);
  assert.ok(o.forward < -0.99 && o.sprint);
});

test('right hand pinch = shoot held; opening releases it', () => {
  const h = makeHandInput();
  const L = fakeHand(raw(0.27), 0.55);
  assert.equal(h.update([L, fakeHand(raw(0.75), 0.5, 'open')], DT).shoot, false);
  assert.equal(h.update([L, fakeHand(raw(0.75), 0.5, 'pinch')], DT).shoot, true);
  assert.equal(h.update([L, fakeHand(raw(0.75), 0.5, 'pinch')], DT).shoot, true);
  assert.equal(h.update([L, fakeHand(raw(0.75), 0.5, 'open')], DT).shoot, false);
});

test('a short tracking blip during a pinch does not fire the shot early', () => {
  const h = makeHandInput();
  const L = fakeHand(raw(0.27), 0.55);
  h.update([L, fakeHand(raw(0.75), 0.5, 'pinch')], DT);
  assert.equal(h.update([L], DT).shoot, true, 'right hand gone for one frame: still held');
  assert.equal(h.update([L, fakeHand(raw(0.75), 0.5, 'pinch')], DT).shoot, true);
  // gone for longer than the grace time: released
  let o;
  for (let i = 0; i < 12; i++) o = h.update([L], DT);
  assert.equal(o.shoot, false);
});

test('a fast right-hand swipe is one flick in its direction; slow moves are not', () => {
  const h = makeHandInput({ smoothing: 0 });
  const L = fakeHand(raw(0.27), 0.55);
  // slow drift to the right: no flick
  let flicks = [];
  for (let i = 0; i < 10; i++) {
    const o = h.update([L, fakeHand(raw(0.7 + i * 0.005), 0.5)], DT);
    if (o.flick) flicks.push(o.flick);
  }
  assert.equal(flicks.length, 0);
  // fast swipe to the right (mirrored): 0.07 per frame = 2.1 picture widths/s
  for (let i = 0; i < 4; i++) {
    const o = h.update([L, fakeHand(raw(0.75 + i * 0.07), 0.5)], DT);
    if (o.flick) flicks.push(o.flick);
  }
  assert.equal(flicks.length, 1, 'one swipe = one flick');
  assert.ok(flicks[0].right > 0.95, `flick ${JSON.stringify(flicks[0])}`);
  // stop, wait for the cooldown, move slowly to the start point, then swipe up
  for (let i = 0; i < 15; i++) h.update([L, fakeHand(raw(0.96), 0.5)], DT);
  for (let i = 0; i <= 20; i++) h.update([L, fakeHand(raw(0.96 - i * 0.008), 0.5 + i * 0.005)], DT);
  for (let i = 0; i < 10; i++) h.update([L, fakeHand(raw(0.8), 0.6)], DT);
  flicks = [];
  for (let i = 0; i < 4; i++) {
    const o = h.update([L, fakeHand(raw(0.8), 0.6 - i * 0.07)], DT);
    if (o.flick) flicks.push(o.flick);
  }
  assert.equal(flicks.length, 1);
  assert.ok(flicks[0].forward > 0.95, 'hand up = forward flick');
});

test('a pinch that moves does not count as a swipe', () => {
  const h = makeHandInput({ smoothing: 0 });
  let flick = null;
  for (let i = 0; i < 5; i++) {
    const o = h.update([fakeHand(raw(0.6 + i * 0.07), 0.5, 'pinch')], DT);
    flick = flick || o.flick;
  }
  assert.equal(flick, null);
});

test('a fist held briefly = one pass', () => {
  const h = makeHandInput();
  const L = fakeHand(raw(0.27), 0.55);
  let passes = 0;
  for (let i = 0; i < 20; i++) if (h.update([L, fakeHand(raw(0.75), 0.5, 'fist')], DT).pass) passes++;
  assert.equal(passes, 1);
  h.update([L, fakeHand(raw(0.75), 0.5, 'open')], DT);
  for (let i = 0; i < 20; i++) if (h.update([L, fakeHand(raw(0.75), 0.5, 'fist')], DT).pass) passes++;
  assert.equal(passes, 2, 'open then fist again = another pass');
});
