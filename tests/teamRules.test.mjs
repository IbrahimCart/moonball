import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, gainPossession, updateClear, scoreBasket } from '../src/sim/teamRules.js';
import { CHECK } from '../src/sim/teamAI.js';

test('3v3 is streetball: after a basket the other team gets the ball', () => {
  const g = createGame('3v3');
  assert.equal(g.size, 3);
  assert.equal(g.makeItTakeIt, false);
  const r = scoreBasket(g, 0, 2);
  assert.ok(r.counted);
  assert.deepEqual(g.score, [2, 0]);
  assert.equal(g.offense, 1);
});

test('2v2 is make it, take it: the scoring team keeps the ball', () => {
  const g = createGame('2v2');
  assert.equal(g.size, 2);
  scoreBasket(g, 0, 3);
  assert.equal(g.offense, 0);
  assert.deepEqual(g.score, [3, 0]);
});

test('first to 21 wins, and nothing counts after that', () => {
  const g = createGame('3v3');
  g.score = [20, 18];
  const r = scoreBasket(g, 0, 2);
  assert.equal(r.winner, 0);
  assert.equal(g.winner, 0);
  const after = scoreBasket(g, 1, 3);
  assert.equal(after.counted, false);
  assert.deepEqual(g.score, [22, 18]);
});

test('half court (2v2): a turnover means the ball has to be taken back', () => {
  const g = createGame('2v2');
  assert.equal(gainPossession(g, 0), 'kept', 'offensive rebound keeps it');
  assert.equal(g.needsClear, false);
  assert.equal(gainPossession(g, 1), 'turnover');
  assert.equal(g.offense, 1);
  assert.equal(g.needsClear, true);
});

test('taking it back only counts behind the 3-point line, for the team on offense', () => {
  const g = createGame('2v2');
  gainPossession(g, 1);
  assert.equal(updateClear(g, 1, 0, -3), false, 'inside the arc');
  assert.equal(updateClear(g, 0, CHECK.x, CHECK.z), false, 'wrong team');
  assert.equal(updateClear(g, 1, CHECK.x, CHECK.z), true);
  assert.equal(g.needsClear, false);
});

test('a basket without taking it back does not count and the ball changes teams', () => {
  const g = createGame('2v2');
  gainPossession(g, 1);
  const r = scoreBasket(g, 1, 2);
  assert.equal(r.counted, false);
  assert.equal(r.reason, 'clear');
  assert.deepEqual(g.score, [0, 0]);
  assert.equal(g.offense, 0);
  assert.equal(g.needsClear, false);
});

test('out of bounds: past the sidelines, the baseline or the half-court line', async () => {
  const { isOut } = await import('../src/sim/teamRules.js');
  const { COURT } = await import('../src/courtDims.js');
  assert.equal(isOut(0, 0), false);
  assert.equal(isOut(COURT.halfWidth - 0.1, COURT.baselineZ + 0.1), false, 'corner, just inside');
  assert.equal(isOut(COURT.halfWidth + 0.1, 0), true);
  assert.equal(isOut(-COURT.halfWidth - 0.1, 0), true);
  assert.equal(isOut(0, COURT.baselineZ - 0.1), true);
  assert.equal(isOut(0, COURT.halfLineZ + 0.1), true);
});

test('the team that touched it last loses it; on a half court a change of teams means take it back', async () => {
  const { outOfBounds } = await import('../src/sim/teamRules.js');
  const g = createGame('2v2');
  gainPossession(g, 1); // their ball, still to be taken back
  assert.equal(outOfBounds(g, 1), 0);
  assert.equal(g.offense, 0);
  assert.equal(g.needsClear, true, 'a turnover: ours to take back');
  g.needsClear = false;
  assert.equal(outOfBounds(g, 1), 0, 'their touch again: still ours');
  assert.equal(g.needsClear, false, 'kept it: nothing to take back');
  const f = createGame('3v3');
  outOfBounds(f, 0);
  assert.equal(f.offense, 1);
  assert.equal(f.needsClear, false, 'full court: never');
});

test('shot clock: 12 s on the half court, runs out once, resets on turnovers, baskets and outs', async () => {
  const { tickClock, shotClockViolation, outOfBounds, SHOT_CLOCK } = await import('../src/sim/teamRules.js');
  assert.equal(SHOT_CLOCK, 12);
  const g = createGame('2v2');
  assert.equal(g.clock, 12);
  let ran = 0;
  for (let t = 0; t < 13; t += 0.1) if (tickClock(g, 0.1)) ran++;
  assert.equal(ran, 1, 'runs out exactly once');
  assert.equal(shotClockViolation(g), 1);
  assert.equal(g.clock, 12);
  tickClock(g, 5);
  gainPossession(g, 0);
  assert.equal(g.clock, 12, 'turnover');
  tickClock(g, 5);
  updateClear(g, 0, 0, 3.4);
  scoreBasket(g, g.offense, 2);
  assert.equal(g.clock, 12, 'basket');
  tickClock(g, 5);
  outOfBounds(g, 1);
  assert.equal(g.clock, 12, 'out of bounds');
});

test('3v3 is full court: no taking it back, 24 s shot clock, out past the far baseline only', async () => {
  const { isOut, FULL_SHOT_CLOCK } = await import('../src/sim/teamRules.js');
  const { COURT } = await import('../src/courtDims.js');
  const g = createGame('3v3');
  assert.equal(g.full, true);
  assert.equal(g.clock, FULL_SHOT_CLOCK);
  assert.equal(gainPossession(g, 1), 'turnover');
  assert.equal(g.needsClear, false, 'a defensive rebound goes straight the other way');
  const r = scoreBasket(g, 1, 2);
  assert.ok(r.counted);
  assert.equal(g.clock, FULL_SHOT_CLOCK);
  assert.equal(isOut(0, COURT.halfLineZ + 3, true), false, 'the other half is in');
  assert.equal(isOut(0, 2 * COURT.halfLineZ - COURT.baselineZ + 0.1, true), true, 'past the far baseline');
  assert.equal(createGame('2v2').full, false);
});
