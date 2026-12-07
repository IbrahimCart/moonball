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

test('a turnover means the ball has to be taken back', () => {
  const g = createGame('3v3');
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
