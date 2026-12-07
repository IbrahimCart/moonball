import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPad, pickPad, applyDeadzone, firstPressed, BUTTON, DEFAULT_PAD_BINDS } from '../src/sim/gamepad.js';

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

test('right stick flick reports its direction once per flick', () => {
  let s = readPad(pad({ axes: [0, 0, 0.95, 0] }), null);
  assert.ok(s.flick && Math.abs(s.flick.right - 1) < 1e-9 && Math.abs(s.flick.forward) < 1e-9);
  s = readPad(pad({ axes: [0, 0, 0.95, 0] }), s);
  assert.equal(s.flick, null, 'holding the stick does not repeat');
  s = readPad(pad({ axes: [0, 0, 0.1, 0] }), s); // back to the middle
  s = readPad(pad({ axes: [0, 0, 0, 0.95] }), s);
  assert.ok(Math.abs(s.flick.forward + 1) < 1e-9, 'down = backward');
  s = readPad(pad(), s);
  s = readPad(pad({ axes: [0, 0, -0.6, -0.6] }), s);
  assert.ok(s.flick.right < 0 && s.flick.forward > 0, 'diagonals keep their angle');
});

test('A, B, Menu and D-pad fire once per press', () => {
  const a = readPad(pad({ down: [BUTTON.A, BUTTON.MENU, BUTTON.DOWN] }));
  assert.equal(a.pass, true);
  assert.equal(a.select, true);
  assert.equal(a.menu, true);
  assert.equal(a.down, true);
  const b = readPad(pad({ down: [BUTTON.A, BUTTON.MENU, BUTTON.DOWN] }), a);
  assert.equal(b.pass || b.menu || b.down || b.select, false);
});

test('rebound buttons: the game uses the bindings, menus still use A/B/D-pad', () => {
  const binds = { ...DEFAULT_PAD_BINDS, shoot: BUTTON.A, pass: BUTTON.Y, sprint: -1 };
  const r = readPad(pad({ down: [BUTTON.A, BUTTON.RT] }), null, { binds });
  assert.equal(r.shoot, true, 'A now shoots');
  assert.equal(r.pass, false, 'A no longer passes');
  assert.equal(r.select, true, 'A still selects in menus');
  assert.equal(r.sprint, false, 'sprint unbound');
  assert.equal(readPad(pad({ down: [BUTTON.Y] }), null, { binds }).pass, true);
});

test('dead zone setting changes how much tilt is ignored', () => {
  assert.equal(readPad(pad({ axes: [0.25, 0, 0, 0] }), null, { deadzone: 0.3 }).right, 0);
  assert.ok(readPad(pad({ axes: [0.25, 0, 0, 0] }), null, { deadzone: 0.1 }).right > 0);
});

test('firstPressed finds the button being held (for rebinding)', () => {
  assert.equal(firstPressed(pad({ down: [BUTTON.RB] })), BUTTON.RB);
  assert.equal(firstPressed(pad()), -1);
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

test('the shoot button reports its press (team games use it to steal without the ball)', () => {
  const a = readPad(pad({ down: [BUTTON.X] }), null);
  assert.equal(a.shootPressed, true);
  const b = readPad(pad({ down: [BUTTON.X] }), a);
  assert.equal(b.shootPressed, false, 'held, not pressed again');
  assert.equal(b.shoot, true);
});

test('Y (triangle) is the rebound jump, on the press only', () => {
  const a = readPad(pad({ down: [BUTTON.Y] }), null);
  assert.equal(a.jump, true);
  const b = readPad(pad({ down: [BUTTON.Y] }), a);
  assert.equal(b.jump, false, 'held, not pressed again');
});
