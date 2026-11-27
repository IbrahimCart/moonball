import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planPass } from '../src/sim/pass.js';
import { createBall, launchBall, stepBall } from '../src/sim/ballPhysics.js';

const MACHINE = { x: 2.6, y: 1.1, z: -6.0 };

test('a pass arrives at chest height where the standing receiver is', () => {
  for (const r of [{ x: 0, z: 2.5 }, { x: -5, z: 0 }, { x: 6, z: -5 }, { x: 0, z: 6 }]) {
    const p = planPass(MACHINE, r);
    const ball = createBall();
    launchBall(ball, MACHINE, p.velocity);
    let t = 0;
    const dt = 1 / 480;
    while (t < p.time - 1e-9) {
      stepBall(ball, dt, []);
      t += dt;
    }
    const miss = Math.hypot(ball.p.x - r.x, ball.p.y - 1.2, ball.p.z - r.z);
    assert.ok(miss < 0.1, `receiver ${JSON.stringify(r)}: missed by ${miss.toFixed(3)} m`);
  }
});

test('a pass leads a running receiver', () => {
  const r = { x: -3, z: 1 };
  const v = { x: 4, z: 0 };
  const p = planPass(MACHINE, r, v);
  assert.ok(Math.abs(p.target.x - (r.x + v.x * p.time)) < 1e-9);
  assert.ok(p.time >= 0.45 && p.time <= 1.1);
});

test('the pass flies under the rim, not over it', () => {
  const p = planPass(MACHINE, { x: 0, z: 6 });
  const peak = MACHINE.y + (p.velocity.y * p.velocity.y) / (2 * 9.81);
  assert.ok(peak < 3.0, `peak ${peak.toFixed(2)} m`);
});
