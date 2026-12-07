import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contestFor, defenderContest, CONTEST } from '../src/sim/contest.js';

const shooter = { x: 0, z: 0 };
// a defender 0.8 m in front of the shooter (toward -z), facing him (+z = facing 0)
const at = (dist, extra = {}) => ({ x: 0, z: -dist, facing: 0, handsUp: false, airborne: false, ...extra });

test('nobody near = open shot', () => {
  assert.equal(contestFor(shooter, []), 0);
  assert.equal(contestFor(shooter, [at(4, { handsUp: true })]), 0);
});

test('hands up contests much harder than hands down, but hands down still counts', () => {
  const down = contestFor(shooter, [at(0.8)]);
  const up = contestFor(shooter, [at(0.8, { handsUp: true })]);
  assert.ok(down > 0.15 && down < 0.45, `hands down ${down}`);
  assert.ok(up > 0.8, `hands up ${up}`);
});

test('hands up reaches further', () => {
  assert.equal(defenderContest(shooter, at(2)), 0);
  assert.ok(defenderContest(shooter, at(2, { handsUp: true })) > 0);
});

test('closer is stronger, and facing away is weaker', () => {
  const near = defenderContest(shooter, at(0.7, { handsUp: true }));
  const far = defenderContest(shooter, at(1.8, { handsUp: true }));
  const away = defenderContest(shooter, at(0.7, { handsUp: true, facing: Math.PI }));
  assert.ok(near > far);
  assert.ok(away < near);
});

test('a jump with hands up adds a little; a second defender adds a little; never 100%', () => {
  const stand = contestFor(shooter, [at(1.2, { handsUp: true })]);
  const jump = contestFor(shooter, [at(1.2, { handsUp: true, airborne: true })]);
  assert.ok(jump > stand);
  const two = contestFor(shooter, [at(1.2, { handsUp: true }), { x: 1, z: 0, facing: -Math.PI / 2, handsUp: true }]);
  assert.ok(two > stand);
  const max = contestFor(shooter, [at(0.3, { handsUp: true, airborne: true }), at(0.4, { handsUp: true })]);
  assert.ok(max <= CONTEST.max);
});
