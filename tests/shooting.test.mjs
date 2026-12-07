import test from 'node:test';
import assert from 'node:assert/strict';
import { COURT } from '../src/courtDims.js';
import { createBall, launchBall, stepBall, BALL_RADIUS } from '../src/sim/ballPhysics.js';
import { METER, meterValue, gradeRelease, isThreePointer, solveLaunch, planShot } from '../src/sim/shooting.js';
import { makeRng } from '../src/rng.js';

/** Simulate a shot until it scores or 4 s pass. */
function simulate(from, meter, opts = {}) {
  const shot = planShot(from, meter, { rng: makeRng(opts.seed ?? 3), ...opts });
  const ball = createBall();
  launchBall(ball, from, shot.velocity);
  const events = [];
  for (let t = 0; t < 4; t += 1 / 120) {
    stepBall(ball, 1 / 120, events);
    if (ball.scored) break;
  }
  return { shot, ball, events, scored: ball.scored };
}

const releaseAt = (x, z) => ({ x, y: 2.75, z });

test('meter grades: perfect, good, early, late', () => {
  assert.equal(gradeRelease(METER.sweet).grade, 'perfect');
  assert.equal(gradeRelease(METER.sweet + 0.1).grade, 'good');
  assert.equal(gradeRelease(0.3).grade, 'early');
  assert.equal(gradeRelease(1.2).grade, 'late');
  assert.ok(gradeRelease(0.3).error < 0);
  assert.equal(meterValue(METER.fillTime), 1);
  assert.equal(meterValue(-1), 0);
});

test('three-point line: arc, corners, and inside', () => {
  assert.equal(isThreePointer(0, COURT.hoopZ + 7.2), true); // top of the arc, beyond 6.75
  assert.equal(isThreePointer(0, COURT.hoopZ + 6.0), false);
  assert.equal(isThreePointer(6.8, COURT.baselineZ + 0.5), true); // corner three
  assert.equal(isThreePointer(6.4, COURT.baselineZ + 0.5), false); // just inside the corner line
  assert.equal(isThreePointer(0, COURT.hoopZ + 1), false); // layup
});

test('solveLaunch hits its target in a vacuum', () => {
  const from = { x: 1, y: 2.5, z: 2 };
  const target = { x: 0, y: COURT.rimHeight, z: COURT.hoopZ };
  const v = solveLaunch(from, target, 52);
  // time to cover horizontal distance, then height at that time
  const d = Math.hypot(target.x - from.x, target.z - from.z);
  const t = d / Math.hypot(v.x, v.z);
  const y = from.y + v.y * t - 0.5 * 9.81 * t * t;
  assert.ok(Math.abs(y - target.y) < 1e-6);
  assert.equal(solveLaunch(from, { ...from, y: 50 }, 30), null);
});

test('perfect releases go in from many spots on the floor', () => {
  const spots = [
    [0, COURT.hoopZ + 2], // close
    [0, COURT.hoopZ + 4.6], // free-throw-ish
    [-3, COURT.hoopZ + 3],
    [4, COURT.hoopZ + 1.5],
    [0, COURT.hoopZ + 7.3], // top-of-key three
    [-5, COURT.hoopZ + 5], // wing three
    [6.9, COURT.baselineZ + 0.6], // corner three
  ];
  for (const [x, z] of spots) {
    for (const seed of [1, 2, 3]) {
      const r = simulate(releaseAt(x, z), METER.sweet, { seed });
      assert.ok(r.scored, `perfect shot from (${x}, ${z.toFixed(2)}) seed ${seed} missed`);
    }
  }
});

test('very early releases fall short and very late ones go long', () => {
  const from = releaseAt(0, COURT.hoopZ + 6);
  const early = simulate(from, 0.35);
  const late = simulate(from, 1.25);
  assert.equal(early.scored, false);
  assert.equal(late.scored, false);
  assert.ok(early.shot.target.z > COURT.hoopZ + 0.3, 'early shot should be aimed short (toward the shooter)');
  assert.ok(late.shot.target.z < COURT.hoopZ - 0.3, 'late shot should be aimed long (toward the backboard)');
});

test('a shot counts once, with 3 points from behind the arc', () => {
  const r = simulate(releaseAt(0, COURT.hoopZ + 7.3), METER.sweet);
  assert.equal(r.shot.points, 3);
  assert.equal(r.events.filter((e) => e.type === 'score').length, 1);
});

test('a green release always goes in when open, even after sprinting into it', () => {
  const spots = [[0, COURT.hoopZ + 2], [-3, COURT.hoopZ + 3], [0, COURT.hoopZ + 7.3], [-5, COURT.hoopZ + 5], [6.9, COURT.baselineZ + 0.6]];
  for (const [x, z] of spots) {
    for (const meter of [METER.sweet - METER.perfectHalf * 0.95, METER.sweet, METER.sweet + METER.perfectHalf * 0.95]) {
      for (const seed of [1, 2, 3, 4, 5]) {
        const r = simulate(releaseAt(x, z), meter, { seed, moving: true, shooting: 0.3 });
        assert.ok(r.scored, `green shot from (${x}, ${z.toFixed(2)}) meter ${meter.toFixed(3)} seed ${seed} missed`);
      }
    }
  }
});

test('a contest shrinks the green, and anything inside the green you see still goes in', async () => {
  const { greenHalf } = await import('../src/sim/shooting.js');
  assert.equal(greenHalf(0), METER.perfectHalf);
  assert.ok(greenHalf(0.5) < greenHalf(0.2));
  assert.ok(greenHalf(1) > 0, 'never fully closed');
  const spots = [[0, COURT.hoopZ + 2], [-3, COURT.hoopZ + 4], [0, COURT.hoopZ + 7.3], [6.9, COURT.baselineZ + 0.6]];
  for (const contest of [0.3, 0.7, 1]) {
    const edge = greenHalf(contest) * 0.95;
    for (const [x, z] of spots) {
      for (const meter of [METER.sweet - edge, METER.sweet, METER.sweet + edge]) {
        for (const seed of [1, 2, 3]) {
          const r = simulate(releaseAt(x, z), meter, { seed, contest, moving: true });
          assert.equal(r.shot.grade, 'perfect');
          assert.ok(r.scored, `contest ${contest} meter ${meter.toFixed(3)} from (${x}, ${z.toFixed(2)}) missed`);
        }
      }
    }
  }
});

test('a release that was green when open is not green under a heavy contest', () => {
  const meter = METER.sweet + METER.perfectHalf * 0.9;
  assert.equal(gradeRelease(meter).grade, 'perfect');
  assert.equal(gradeRelease(meter, 1).grade, 'good');
  // and from a three, that shot mostly misses now
  let makes = 0;
  for (let seed = 1; seed <= 30; seed++) if (simulate(releaseAt(0, COURT.hoopZ + 7.3), meter, { seed, contest: 1 }).scored) makes++;
  assert.ok(makes < 22, `made ${makes}/30`);
});

test('jump shot: the top of the jump comes when the meter reaches the middle of the green', async () => {
  const { SHOT_JUMP, METER, meterValue } = await import('../src/sim/shooting.js');
  const apexTime = SHOT_JUMP.takeoff + SHOT_JUMP.vel / 9.81;
  assert.ok(Math.abs(meterValue(apexTime) - METER.sweet) < 1e-9);
  const height = (SHOT_JUMP.vel * SHOT_JUMP.vel) / (2 * 9.81);
  assert.ok(height > 0.3 && height < 0.6, `jump ${height.toFixed(2)} m`);
  assert.ok(meterValue(SHOT_JUMP.takeoff) < METER.sweet - METER.goodHalf, 'leaves the floor well before the release window');
});
