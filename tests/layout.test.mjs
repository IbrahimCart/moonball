import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { MIRROR, mirror, toFrame, fromFrame, vecFrame, setFullCourt, layout, courtEndZ, fenceFrontZ, halfOf, FAR_BASELINE_Z } from '../src/sim/layout.js';
import { planShot, distanceToHoop, isThreePointer, METER } from '../src/sim/shooting.js';
import { planLayup } from '../src/sim/finish.js';
import { createBall, launchBall, stepBall } from '../src/sim/ballPhysics.js';
import { COURT } from '../src/courtDims.js';

afterEach(() => setFullCourt(false));

/** fly the ball until it scores (returns the hoop) or drops low (null) */
function scoresAt(ball) {
  for (let i = 0; i < 1200; i++) {
    const ev = stepBall(ball, 1 / 120, []);
    const s = ev.find((e) => e.type === 'score');
    if (s) return s.hoop;
    if (ball.p.y < 0.5) return null;
  }
  return null;
}

test('the mirror swaps the halves and is its own inverse', () => {
  const p = { x: 2, z: -3, y: 1 };
  assert.deepEqual(mirror(mirror(p)), p);
  assert.deepEqual(toFrame(p, 0), p);
  assert.deepEqual(fromFrame(toFrame(p, 1), 1), p);
  assert.equal(mirror({ x: 0, z: COURT.hoopZ }).z, MIRROR - COURT.hoopZ);
  assert.deepEqual(vecFrame({ x: 1, y: 2, z: 3 }, 1), { x: -1, y: 2, z: -3 });
});

test('full court: the court ends at the far baseline and the fence moves back', () => {
  assert.equal(courtEndZ(), COURT.halfLineZ);
  setFullCourt(true);
  assert.equal(layout.full, true);
  assert.equal(courtEndZ(), FAR_BASELINE_Z);
  assert.ok(fenceFrontZ() > FAR_BASELINE_Z);
  assert.equal(halfOf({ x: 0, z: 10 }), 1);
  assert.equal(halfOf({ x: 0, z: 2 }), 0);
});

test('distance and the 3-point line work at the far hoop', () => {
  const far = mirror({ x: 1, z: 3 });
  assert.equal(distanceToHoop(far.x, far.z, 1), distanceToHoop(1, 3));
  assert.equal(isThreePointer(far.x, far.z, 1), isThreePointer(1, 3));
  assert.equal(isThreePointer(0, MIRROR - COURT.hoopZ - 2, 1), false, 'close to the far rim');
});

test('a green jump shot at the far hoop goes through the far hoop', () => {
  setFullCourt(true);
  for (const spot of [{ x: 0, z: 1 }, { x: -4, z: -3 }, { x: 5.5, z: -5 }]) {
    const w = mirror(spot);
    const from = { x: w.x, y: 2.3, z: w.z };
    const shot = planShot(from, METER.sweet, { hoop: 1, rng: () => 0.5 });
    assert.equal(shot.grade, 'perfect');
    const b = createBall();
    launchBall(b, from, shot.velocity);
    assert.equal(scoresAt(b), 1, `from ${JSON.stringify(spot)}`);
  }
});

test('a made layup at the far hoop goes in there; the near hoop still works on a full court', () => {
  setFullCourt(true);
  const fromNear = { x: 0.4, y: 2.75, z: COURT.hoopZ + 0.9 };
  const fromFar = { ...mirror(fromNear), y: 2.75 };
  const far = createBall();
  launchBall(far, fromFar, vecFrame(planLayup(toFrame(fromFar, 1), true).velocity, 1));
  assert.equal(scoresAt(far), 1);
  const near = createBall();
  launchBall(near, fromNear, planLayup(fromNear, true).velocity);
  assert.equal(scoresAt(near), 0);
});
