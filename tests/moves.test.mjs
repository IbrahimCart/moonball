import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOVES, moveBall, movePose, track, BALL_R, DRIBBLE_SIDE, DRIBBLE_TOP } from '../src/sim/moves.js';

const kinds = Object.keys(MOVES);
const samples = (n = 400) => Array.from({ length: n + 1 }, (_, i) => i / n);

test('track interpolates between keys and holds the ends', () => {
  const k = [[0, 0], [0.5, 1], [1, -1]];
  assert.equal(track(k, -1), 0);
  assert.equal(track(k, 0.5), 1);
  assert.equal(track(k, 2), -1);
  assert.equal(track(k, 0.25), 0.5);
});

for (const kind of kinds) {
  for (const from of [1, -1]) {
    test(`${kind} from the ${from > 0 ? 'right' : 'left'} hand starts in that hand and ends in the other`, () => {
      const start = moveBall(kind, 0, from, 0.6);
      const end = moveBall(kind, 1, from, 0.6);
      assert.ok(Math.abs(start.lateral - DRIBBLE_SIDE * from) < 1e-9);
      assert.ok(Math.abs(end.lateral + DRIBBLE_SIDE * from) < 1e-9);
      assert.ok(Math.abs(start.y - 0.6) < 1e-9);
      assert.ok(Math.abs(end.y - DRIBBLE_TOP) < 1e-9);
    });
  }

  test(`${kind}: ball never goes below the floor and the hand switch bounces on it`, () => {
    let minY = Infinity;
    for (const t of samples()) minY = Math.min(minY, moveBall(kind, t, 1, 0.9).y);
    assert.ok(minY >= BALL_R - 1e-9, `min y ${minY}`);
    assert.ok(minY < BALL_R + 0.01, 'touches the floor');
  });

  test(`${kind}: ball stays clear of the legs`, () => {
    // legs hang at 0.12 m either side of centre with ~0.11 m radius, up to the hips at ~0.95 m
    for (const t of samples()) {
      const b = moveBall(kind, t, 1, 0.9);
      if (b.y > 0.95) continue;
      for (const legX of [0.12, -0.12]) {
        const d = Math.hypot(b.lateral - legX, b.ahead);
        assert.ok(d > BALL_R + 0.1, `t=${t.toFixed(3)} too close to leg (${d.toFixed(3)} m)`);
      }
    }
  });

  test(`${kind}: pose blends in from and back out to the normal dribble`, () => {
    assert.equal(movePose(kind, 0).weight, 0);
    assert.ok(Math.abs(movePose(kind, 1).weight) < 1e-9);
    assert.equal(movePose(kind, 0.5).weight, 1);
  });
}

test('crossover crosses in front of the body, behind-the-back crosses behind it', () => {
  const crossing = (kind) => {
    // ball position when it passes the middle of the body
    let prev = moveBall(kind, 0, 1, 0.9);
    for (const t of samples()) {
      const b = moveBall(kind, t, 1, 0.9);
      if (prev.lateral > 0 && b.lateral <= 0) return b;
      prev = b;
    }
    return null;
  };
  assert.ok(crossing('cross').ahead > 0.3);
  assert.ok(crossing('btb').ahead < -0.3);
});
