import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gaitParams, footCycle, solveLegIK, legFK, makeSpring, ramp, LEG } from '../src/sim/gait.js';

test('ramp interpolates and clamps', () => {
  const p = [[0, 0], [2, 10]];
  assert.equal(ramp(p, -1), 0);
  assert.equal(ramp(p, 1), 5);
  assert.equal(ramp(p, 9), 10);
});

test('faster = longer strides and quicker steps; standing still = no stride', () => {
  const walk = gaitParams(1.5);
  const jog = gaitParams(5.2);
  const sprint = gaitParams(7.8);
  // stride = distance covered per full cycle; contact gets shorter at speed (quick, light steps) but
  // always stays within the legs' reach
  const stride = (g, v) => v / g.freq;
  assert.ok(stride(walk, 1.5) < stride(jog, 5.2) && stride(jog, 5.2) < stride(sprint, 7.8));
  for (const g of [walk, jog, sprint]) assert.ok(g.stance < 0.85, `contact ${g.stance}`);
  assert.ok(walk.cadence < jog.cadence && jog.cadence < sprint.cadence);
  assert.ok(sprint.lift > jog.lift && jog.lift > walk.lift, 'the foot comes higher off the floor at speed');
  const still = gaitParams(0);
  assert.equal(still.stance, 0);
  assert.equal(still.lift, 0);
});

test('a planted foot moves backward at exactly the body speed (no sliding)', () => {
  for (const speed of [1.5, 3, 4.6, 7]) {
    const g = gaitParams(speed);
    const dt = 1e-4;
    const u = g.duty / 2;
    const a = footCycle(u, g.duty, g.stance, g.lift);
    const b = footCycle(u + g.freq * dt, g.duty, g.stance, g.lift);
    assert.ok(a.planted && b.planted);
    const footSpeed = (a.fwd - b.fwd) / dt;
    assert.ok(Math.abs(footSpeed - speed) < 1e-6, `speed ${speed}: foot moved at ${footSpeed}`);
  }
});

test('walking always has a foot down; sprinting has moments with both feet in the air', () => {
  const both = (speed) => {
    const g = gaitParams(speed);
    let flight = false;
    for (let i = 0; i < 1000; i++) {
      const u = i / 1000;
      const l = footCycle(u, g.duty, g.stance, g.lift);
      const r = footCycle(u + 0.5, g.duty, g.stance, g.lift);
      if (!l.planted && !r.planted) flight = true;
    }
    return flight;
  };
  assert.equal(both(1.5), false);
  assert.equal(both(7), true);
});

test('foot cycle is continuous where stance meets swing', () => {
  const g = gaitParams(4.6);
  const e = 1e-7;
  const end = footCycle(g.duty - e, g.duty, g.stance, g.lift);
  const start = footCycle(g.duty + e, g.duty, g.stance, g.lift);
  assert.ok(Math.abs(end.fwd - start.fwd) < 1e-4);
  const wrapA = footCycle(1 - e, g.duty, g.stance, g.lift);
  const wrapB = footCycle(e, g.duty, g.stance, g.lift);
  assert.ok(Math.abs(wrapA.fwd - wrapB.fwd) < 1e-4);
});

test('leg IK reaches reachable targets (checked with forward kinematics)', () => {
  const targets = [
    [0, -0.8, 0],
    [0, -0.7, 0.3],
    [0, -0.75, -0.35],
    [0.1, -0.7, 0.2],
    [-0.08, -0.6, -0.1],
    [0.2, -0.65, 0.05],
  ];
  for (const [dx, dy, dz] of targets) {
    const s = solveLegIK(dx, dy, dz);
    const f = legFK(s.hipX, s.hipZ, s.knee);
    const err = Math.hypot(f.x - dx, f.y - dy, f.z - dz);
    assert.ok(err < 1e-6, `target ${[dx, dy, dz]} missed by ${err}`);
    assert.ok(s.knee >= 0, 'knee never bends the wrong way');
  }
});

test('leg IK straightens toward an out-of-reach target', () => {
  const s = solveLegIK(0, -2, 0.5);
  assert.ok(s.knee < 0.01);
  const f = legFK(s.hipX, s.hipZ, s.knee);
  const len = Math.hypot(f.x, f.y, f.z);
  assert.ok(Math.abs(len - (LEG.thigh + LEG.shin)) < 1e-3);
  assert.ok(Math.abs(Math.atan2(f.z, -f.y) - Math.atan2(0.5, 2)) < 1e-6, 'points at the target');
});

test('spring settles on its target, and overshoots when under-damped', () => {
  const s = makeSpring(200, 0.4);
  let peak = 0;
  for (let i = 0; i < 300; i++) peak = Math.max(peak, s.step(1, 1 / 60));
  assert.ok(Math.abs(s.value - 1) < 1e-3);
  assert.ok(peak > 1.05, 'bounces past the target');
  const c = makeSpring(200, 1);
  let cPeak = 0;
  for (let i = 0; i < 300; i++) cPeak = Math.max(cPeak, c.step(1, 1 / 60));
  assert.ok(cPeak < 1.001, 'critically damped does not overshoot');
});
