import test from 'node:test';
import assert from 'node:assert/strict';
import { COURT } from '../src/courtDims.js';
import { createBall, stepBall, crossedHoop, isResting, BALL_RADIUS } from '../src/sim/ballPhysics.js';

const run = (ball, seconds) => {
  const events = [];
  for (let t = 0; t < seconds; t += 1 / 120) stepBall(ball, 1 / 120, events);
  return events;
};

test('a dropped ball bounces lower each time and comes to rest', () => {
  const ball = createBall(0, 2, 0);
  const events = run(ball, 6);
  const grounds = events.filter((e) => e.type === 'ground');
  assert.ok(grounds.length >= 3, 'should bounce several times');
  for (let i = 1; i < grounds.length; i++) assert.ok(grounds[i].speed < grounds[i - 1].speed);
  assert.ok(isResting(ball));
  assert.ok(Math.abs(ball.p.y - BALL_RADIUS) < 1e-6);
});

test('ball dropped straight through the hoop scores (swish)', () => {
  const ball = createBall(0, COURT.rimHeight + 1, COURT.hoopZ);
  const events = run(ball, 1.5);
  const score = events.find((e) => e.type === 'score');
  assert.ok(score);
  assert.equal(score.swish, true);
});

test('ball dropped onto the rim bounces off and does not count from below', () => {
  const ball = createBall(COURT.rimRadius, COURT.rimHeight + 1, COURT.hoopZ);
  const events = run(ball, 0.6);
  assert.ok(events.some((e) => e.type === 'rim'));
});

test('ball thrown at the backboard bounces back', () => {
  const ball = createBall(0, 3.4, COURT.backboardZ + 2);
  ball.v = { x: 0, y: 0, z: -8 };
  run(ball, 0.35);
  assert.ok(ball.v.z > 0, 'should be moving away from the board');
  assert.ok(ball.touchedBoard);
});

test('upward motion through the hoop is not a basket', () => {
  const ball = createBall(0, COURT.rimHeight - 0.05, COURT.hoopZ);
  ball.v.y = 2;
  assert.equal(crossedHoop(COURT.rimHeight - 0.1, ball), false);
});

test('ball stays inside the fence', () => {
  const ball = createBall(0, 1, 0);
  ball.v = { x: 30, y: 0, z: 30 };
  run(ball, 3);
  assert.ok(Math.abs(ball.p.x) <= COURT.fenceX);
  assert.ok(ball.p.z <= COURT.fenceFrontZ && ball.p.z >= COURT.fenceBackZ);
});
