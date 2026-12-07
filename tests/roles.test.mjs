import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROLES, lineup, shotKind, greenScale, aiShootSkill, speedScale, defenseScale, stripScale, tipScale, reboundBoost, threeOpenness } from '../src/sim/roles.js';
import { greenHalf, gradeRelease, METER } from '../src/sim/shooting.js';
import { defenderContest } from '../src/sim/contest.js';

test('lineups: 3v3 = point guard, lockdown, center; 2v2 = shooting guard, center', () => {
  assert.deepEqual(lineup('3v3').map((r) => r.id), ['pg', 'lock', 'center']);
  assert.deepEqual(lineup('2v2').map((r) => r.id), ['sg', 'center']);
});

test('roles match the brief', () => {
  const { pg, lock, center, sg } = ROLES;
  const r = (x) => x.ratings;
  // point guard: high shooting, playmaking, dribbling; mediocre finishing and defense
  assert.ok(r(pg).three >= 90 && r(pg).playmaking >= 90 && r(pg).dribble >= 90);
  assert.ok(r(pg).finish < 75 && r(pg).defense < 70);
  // lockdown: best defender, 75-80 three, bad playmaking, decent dunking
  assert.ok(r(lock).defense >= Math.max(r(pg).defense, r(center).defense));
  assert.ok(r(lock).three >= 75 && r(lock).three <= 80);
  assert.ok(r(lock).playmaking <= 55 && r(lock).dunk >= 70);
  // center: slowest on the team but not slow, best rebounder and finisher, shoots like the lockdown
  assert.ok(r(center).speed < r(lock).speed && r(center).speed < r(pg).speed && r(center).speed >= 80);
  assert.ok(r(center).rebound > r(lock).rebound && r(center).finish > r(lock).finish);
  assert.ok(Math.abs(r(center).three - r(lock).three) <= 2 && r(center).defense >= 80);
  // shooting guard: taller than the PG, a bit less from three, very high mid-range, good defender
  assert.ok(sg.look.height > pg.look.height && r(sg).three < r(pg).three && r(sg).three >= 84);
  assert.ok(r(sg).mid >= 94 && r(sg).defense >= 80 && r(sg).finish >= 72);
  // the center is the biggest body
  assert.ok(center.look.height > lock.look.height && center.look.build > lock.look.build);
});

test('shot kind: threes past the arc, close shots finish, mid-range in between', () => {
  assert.equal(shotKind(7, true), 'three');
  assert.equal(shotKind(1.2, false), 'finish');
  assert.equal(shotKind(4, false), 'mid');
});

test('better shooters get a bigger green window; contest still shrinks it', () => {
  assert.ok(greenScale(92) > greenScale(78));
  assert.equal(greenScale(80), 1);
  assert.ok(greenHalf(0, greenScale(92)) > greenHalf(0, 1));
  assert.ok(greenHalf(0.8, greenScale(92)) < greenHalf(0, greenScale(92)));
  // a release just outside an average green is green for an elite shooter
  const v = METER.sweet + greenHalf(0, 1) * 1.1;
  assert.notEqual(gradeRelease(v, 0, 1).grade, 'perfect');
  assert.equal(gradeRelease(v, 0, greenScale(92)).grade, 'perfect');
});

test('ratings turn into game numbers in the right direction', () => {
  assert.ok(aiShootSkill(92) > aiShootSkill(77));
  assert.ok(speedScale(93) > speedScale(82));
  assert.ok(defenseScale(93) > defenseScale(64));
  assert.ok(stripScale(93) < stripScale(55)); // good handlers are harder to strip
  assert.ok(tipScale(93) < tipScale(50)); // good playmakers' passes are harder to tip
  assert.ok(reboundBoost(95).reach > reboundBoost(45).reach);
  assert.ok(threeOpenness(77) > threeOpenness(92)); // weaker shooters wait for more room
});

test('a stronger defender contests more from the same spot', () => {
  const shooter = { x: 0, z: 0 };
  const d = { x: 0, z: 1.2, handsUp: true, facing: Math.PI };
  assert.ok(defenderContest(shooter, { ...d, strength: defenseScale(93) }) > defenderContest(shooter, { ...d, strength: defenseScale(64) }));
});
