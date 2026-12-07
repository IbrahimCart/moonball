import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FINISH, chooseFinish, finishChance, planLayup, planDunk, dunkSpot, layupSpot } from '../src/sim/finish.js';
import { createBall, launchBall, stepBall } from '../src/sim/ballPhysics.js';
import { COURT } from '../src/courtDims.js';

/** fly the ball until it scores or lands; true if it went through */
function goesIn(ball) {
  for (let i = 0; i < 600; i++) {
    const ev = stepBall(ball, 1 / 120, []);
    if (ev.some((e) => e.type === 'score')) return true;
    if (ball.p.y < 0.5) return false;
  }
  return false;
}

test('close = layup or dunk, far = jump shot', () => {
  assert.equal(chooseFinish({ dist: 5, towardRim: 4, dunk: 95 }), null);
  assert.equal(chooseFinish({ dist: 2, towardRim: 3, dunk: 92 }), 'dunk');
  assert.equal(chooseFinish({ dist: 2, towardRim: 3, dunk: 40 }), 'layup', 'a 40 dunker lays it in');
  assert.equal(chooseFinish({ dist: 2, towardRim: 0, dunk: 92 }), 'layup', 'standing still: no run-up for a dunk');
  assert.equal(chooseFinish({ dist: 0.9, towardRim: 0, dunk: 92 }), 'dunk', 'right under it a big can just go up');
  assert.ok(FINISH.dunkRange <= FINISH.range);
});

test('make chance: better finishers make more, contests take it away, dunks are surest', () => {
  assert.ok(finishChance('layup', 93, 0) > finishChance('layup', 68, 0));
  assert.ok(finishChance('layup', 80, 0.9) < finishChance('layup', 80, 0) - 0.3);
  assert.ok(finishChance('dunk', 92, 0) > 0.9);
  assert.ok(finishChance('dunk', 76, 0.5) > finishChance('layup', 76, 0.5));
  for (const k of ['layup', 'dunk']) for (const c of [0, 0.5, 1]) {
    const p = finishChance(k, 60, c);
    assert.ok(p > 0 && p < 1);
  }
});

test('a made layup goes in and a missed one does not, from both sides and straight on', () => {
  for (const x of [-1, 0, 1]) {
    const from = { x, y: 2.75, z: COURT.hoopZ + 0.9 };
    const made = createBall();
    launchBall(made, from, planLayup(from, true).velocity);
    assert.equal(goesIn(made), true, `made from x=${x}`);
    let misses = 0;
    for (let i = 0; i < 6; i++) {
      const b = createBall();
      launchBall(b, from, planLayup(from, false, () => i / 6).velocity);
      if (!goesIn(b)) misses++;
    }
    assert.ok(misses >= 5, `missed layups from x=${x}: ${misses}/6 stayed out`);
  }
});

test('a made dunk goes through; a missed one pops out', () => {
  for (const from of [{ x: 0, z: COURT.hoopZ + 1.5 }, { x: 1.5, z: COURT.hoopZ + 0.5 }, { x: -1, z: COURT.hoopZ - 0.5 }]) {
    const m = planDunk(from, true);
    const b = createBall();
    b.p = { ...m.pos };
    b.v = { ...m.vel };
    assert.equal(goesIn(b), true);
    const x = planDunk(from, false);
    const b2 = createBall();
    b2.p = { ...x.pos };
    b2.v = { ...x.vel };
    assert.equal(goesIn(b2), false);
  }
});

test('take-off spots stay in front of the backboard', () => {
  for (const from of [{ x: 0, z: 0 }, { x: 3, z: COURT.hoopZ }, { x: -2, z: COURT.baselineZ }]) {
    assert.ok(dunkSpot(from).z > COURT.backboardZ + 0.1);
    assert.ok(layupSpot(from).z > COURT.backboardZ + 0.1);
  }
});
