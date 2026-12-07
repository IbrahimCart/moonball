import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignSpots, defendSpot, decideWithBall, pickReleaseMeter, choosePassTarget, stealChance, blockChance, isExposed, interceptChance, SPOTS, CHECK } from '../src/sim/teamAI.js';
import { isThreePointer, METER } from '../src/sim/shooting.js';
import { COURT } from '../src/courtDims.js';

const seq = (...v) => {
  let i = 0;
  return () => v[i++ % v.length];
};

test('the check spot and the wing and corner spots are behind the 3-point line', () => {
  assert.ok(isThreePointer(CHECK.x, CHECK.z));
  for (const s of SPOTS.slice(0, 5)) assert.ok(isThreePointer(s.x, s.z), JSON.stringify(s));
});

test('off-ball spots: one each, none shared, away from the ball', () => {
  const ball = { x: 0, z: 2.6 };
  const spots = assignSpots([{ x: -3, z: 0 }, { x: 3, z: 0 }], ball);
  assert.equal(spots.length, 2);
  assert.notDeepEqual(spots[0], spots[1]);
  for (const s of spots) assert.ok(Math.hypot(s.x - ball.x, s.z - ball.z) > 3.5);
  assert.ok(spots[0].x < 0 && spots[1].x > 0, 'each takes the side they are on');
});

test('a defender stands between their man and the hoop, closer when he has the ball', () => {
  const man = { x: 0, z: 2 };
  const on = defendSpot(man, true, man);
  const off = defendSpot(man, false, { x: 5, z: 0 });
  assert.ok(on.z < man.z && on.z > COURT.hoopZ);
  const gapOn = Math.hypot(on.x - man.x, on.z - man.z);
  const gapOff = Math.hypot(off.x - man.x, off.z - man.z);
  assert.ok(gapOn < gapOff);
  assert.ok(off.x > 0, 'help side leans toward the ball');
});

test('AI handler takes it back first after a turnover', () => {
  const r = decideWithBall({ pos: { x: 0, z: -2 }, holdTime: 3, needsClear: true, openness: 5 });
  assert.equal(r.action, 'clear');
});

test('AI handler shoots when open in range, drives when guarded', () => {
  assert.equal(decideWithBall({ pos: { x: 0, z: 1 }, holdTime: 1, needsClear: false, openness: 3 }).action, 'shoot');
  assert.equal(decideWithBall({ pos: { x: 0, z: -4.5 }, holdTime: 0, needsClear: false, openness: 1 }).action, 'shoot', 'layup');
  assert.equal(decideWithBall({ pos: { x: 0, z: 1 }, holdTime: 1, needsClear: false, openness: 0.9, rng: () => 0.9 }).action, 'drive');
});

test('AI handler passes to a much more open teammate', () => {
  const r = decideWithBall({ pos: { x: 0, z: 3 }, holdTime: 2, needsClear: false, openness: 0.9, mates: [{ index: 4, open: 3 }], rng: () => 0.1 });
  assert.deepEqual(r, { action: 'pass', mate: 4 });
});

test('AI handler does not hold the ball forever', () => {
  const r = decideWithBall({ pos: { x: 0, z: 0 }, holdTime: 5, needsClear: false, openness: 0.5, rng: () => 0.9 });
  assert.equal(r.action, 'shoot');
});

test('AI release points stay on the meter and good shooters are tighter', () => {
  const spread = (skill) => {
    const rng = seq(0.05, 0.95, 0.2, 0.8, 0.5, 0.33, 0.66, 0.1);
    let worst = 0;
    for (let i = 0; i < 40; i++) {
      const m = pickReleaseMeter(skill, rng);
      assert.ok(m > 0 && m < METER.max);
      worst = Math.max(worst, Math.abs(m - METER.sweet));
    }
    return worst;
  };
  assert.ok(spread(1) < spread(0));
});

test('pass target: the teammate in the direction you face', () => {
  const mates = [{ x: -4, z: 0, open: 2 }, { x: 4, z: 0, open: 2 }];
  assert.equal(choosePassTarget({ x: 0, z: 0 }, { x: 1, z: 0 }, mates), 1);
  assert.equal(choosePassTarget({ x: 0, z: 0 }, { x: -1, z: 0 }, mates), 0);
  assert.equal(choosePassTarget({ x: 0, z: 0 }, { x: 0, z: 0 }, []), -1);
});

test('steals: only up close, harder during a dribble move', () => {
  assert.equal(stealChance({ dist: 2 }), 0);
  const close = stealChance({ dist: 0.8 });
  assert.ok(close > 0.15);
  assert.ok(stealChance({ dist: 0.8, inMove: true }) < close);
  assert.ok(stealChance({ dist: 0.8, charging: true }) > close);
});

test('blocks: only near the ball, low, and right after the release', () => {
  assert.equal(blockChance({ dist: 2, height: 2.5, age: 0.1 }), 0);
  assert.equal(blockChance({ dist: 0.5, height: 3.6, age: 0.1 }), 0);
  assert.equal(blockChance({ dist: 0.5, height: 2.5, age: 0.7 }), 0);
  assert.ok(blockChance({ dist: 0.3, height: 2.6, age: 0.05 }) > 0.4);
});

test('an exposed move is easier to steal from than a tucked one or no move', () => {
  const plain = stealChance({ dist: 0.8 });
  const tucked = stealChance({ dist: 0.8, inMove: true });
  const exposed = stealChance({ dist: 0.8, inMove: true, exposed: true });
  assert.ok(exposed > plain && plain > tucked);
});

test('exposed: the ball away from the body, on the defender side', () => {
  const holder = { x: 0, z: 0 };
  const def = { x: 0, z: -1.2 };
  assert.equal(isExposed(holder, { x: 0.1, z: -0.15 }, def), false, 'tight to the body');
  assert.equal(isExposed(holder, { x: 0.3, z: -0.45 }, def), true, 'swung out in front');
  assert.equal(isExposed(holder, { x: 0.2, z: 0.5 }, def), false, 'away from the defender (behind the back)');
});

test('passes can be tipped only within reach and below about head height', () => {
  assert.equal(interceptChance({ dist: 2, height: 1.2 }), 0);
  assert.equal(interceptChance({ dist: 0.5, height: 2.6 }), 0);
  assert.ok(interceptChance({ dist: 0.3, height: 1.4 }) > 0.5);
  assert.ok(interceptChance({ dist: 0.3, height: 1.4 }) > interceptChance({ dist: 1.2, height: 1.4 }));
});

test('AI handler hurries a shot when the shot clock is about to run out', () => {
  const r = decideWithBall({ pos: { x: 0, z: 3 }, holdTime: 0.2, needsClear: false, openness: 0.5, clock: 2, rng: () => 0.9 });
  assert.equal(r.action, 'shoot');
  const early = decideWithBall({ pos: { x: 0, z: 3 }, holdTime: 0.2, needsClear: false, openness: 0.5, clock: 10, rng: () => 0.9 });
  assert.equal(early.action, 'drive');
});
