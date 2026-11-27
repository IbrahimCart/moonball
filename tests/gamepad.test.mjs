import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPad, pickPad, applyDeadzone, BUTTON } from '../src/sim/gamepad.js';

// a fake standard-layout controller: 4 axes, 17 buttons
const pad = ({ axes = [0, 0, 0, 0], down = [] } = {}) => ({
  mapping: 'standard',
  connected: true,
  axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })),
});

test('dead zone ignores stick drift and rescales the rest', () => {
  assert.deepEqual(applyDeadzone(0.1, -0.1), { x: 0, y: 0 });
  const full = applyDeadzone(1, 0);
  assert.ok(Math.abs(full.x - 1) < 1e-9);
  const half = applyDeadzone(0.6, 0);
  assert.ok(Math.abs(half.x - 0.5) < 1e-9);
});

test('left stick moves: up is forward, right is right, partial tilt is slower', () => {
  const r = readPad(pad({ axes: [0, -1, 0, 0] }));
  assert.ok(Math.abs(r.forward - 1) < 1e-9);
  assert.equal(r.right, 0);
  const r2 = readPad(pad({ axes: [0.6, 0, 0, 0] }));
  assert.ok(r2.right > 0.4 && r2.right < 0.6);
});

test('left stick keeps its exact angle (full 360°, not 8 directions)', () => {
  for (let deg = 0; deg < 360; deg += 7) {
    const r = (deg * Math.PI) / 180;
    const s = readPad(pad({ axes: [Math.sin(r) * 0.8, -Math.cos(r) * 0.8, 0, 0] }));
    let got = (Math.atan2(s.right, s.forward) * 180) / Math.PI;
    if (got < 0) got += 360;
    assert.ok(Math.abs(got - deg) < 1e-6, `${deg}° came out as ${got}°`);
  }
});

test('RT sprints, X holds the shot', () => {
  const r = readPad(pad({ down: [BUTTON.RT, BUTTON.X] }));
  assert.equal(r.sprint, true);
  assert.equal(r.shoot, true);
});

test('LB and RB fire a move once per press, not every frame', () => {
  const a = readPad(pad({ down: [BUTTON.LB] }), null);
  assert.equal(a.crossover, true);
  const b = readPad(pad({ down: [BUTTON.LB] }), a);
  assert.equal(b.crossover, false, 'held, not pressed again');
  const c = readPad(pad(), b);
  const d = readPad(pad({ down: [BUTTON.RB] }), c);
  assert.equal(d.behindBack, true);
  assert.equal(d.crossover, false);
});

test('right stick flick: sideways = crossover, down = behind the back, once per flick', () => {
  let s = readPad(pad({ axes: [0, 0, 0.95, 0.1] }), null);
  assert.equal(s.crossover, true);
  s = readPad(pad({ axes: [0, 0, 0.95, 0.1] }), s);
  assert.equal(s.crossover, false, 'holding the stick does not repeat');
  s = readPad(pad({ axes: [0, 0, 0.1, 0] }), s); // back to the middle
  s = readPad(pad({ axes: [0, 0, 0.1, 0.95] }), s);
  assert.equal(s.behindBack, true);
  assert.equal(s.crossover, false);
  s = readPad(pad(), s);
  s = readPad(pad({ axes: [0, 0, -0.9, 0] }), s);
  assert.equal(s.crossover, true, 'left flick works too');
});

test('View button changes the camera once per press', () => {
  const a = readPad(pad({ down: [BUTTON.VIEW] }));
  assert.equal(a.camera, true);
  assert.equal(readPad(pad({ down: [BUTTON.VIEW] }), a).camera, false);
});

test('pickPad prefers a connected standard-layout controller', () => {
  const odd = { ...pad(), mapping: '' };
  const std = pad();
  assert.equal(pickPad([null, odd, std]), std);
  assert.equal(pickPad([null, odd]), odd);
  assert.equal(pickPad([null, null]), null);
  assert.equal(pickPad([{ ...std, connected: false }]), null);
});
