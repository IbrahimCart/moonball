import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOVES, moveBall, movePose, track, classifyFlick, BALL_R, DRIBBLE_SIDE, DRIBBLE_TOP } from '../src/sim/moves.js';

const kinds = Object.keys(MOVES);
const samples = (n = 400) => Array.from({ length: n + 1 }, (_, i) => i / n);

test('track interpolates between keys and holds the ends', () => {
  const k = [[0, 0], [0.5, 1], [1, -1]];
  assert.equal(track(k, -1), 0);
  assert.equal(track(k, 0.5), 1);
  assert.equal(track(k, 2), -1);
  assert.equal(track(k, 0.25), 0.5);
});

test('there are six moves: crossover, behind the back, in-and-out, hesitation, between the legs, spin', () => {
  assert.deepEqual(kinds.sort(), ['btb', 'cross', 'hesi', 'inout', 'legs', 'spin']);
});

for (const kind of kinds) {
  const m = MOVES[kind];
  for (const from of [1, -1]) {
    test(`${kind} from the ${from > 0 ? 'right' : 'left'} hand starts in that hand and ends in the ${m.switches ? 'other' : 'same'} one`, () => {
      const start = moveBall(kind, 0, from, 0.6);
      const end = moveBall(kind, 1, from, 0.6);
      assert.ok(Math.abs(start.lateral - DRIBBLE_SIDE * from) < 1e-9);
      const endSide = m.switches ? -from : from;
      assert.ok(Math.abs(end.lateral - DRIBBLE_SIDE * endSide) < 1e-9);
      assert.ok(Math.abs(start.y - 0.6) < 1e-9);
      assert.ok(Math.abs(end.y - DRIBBLE_TOP) < 1e-9);
    });
  }

  test(`${kind}: ball never goes below the floor and bounces on it at least once`, () => {
    let minY = Infinity;
    for (const t of samples()) minY = Math.min(minY, moveBall(kind, t, 1, 0.9).y);
    assert.ok(minY >= BALL_R - 1e-9, `min y ${minY}`);
    assert.ok(minY < BALL_R + 0.01, 'touches the floor');
  });

  if (kind !== 'legs') {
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
  }

  test(`${kind}: pose blends in from and back out to the normal dribble`, () => {
    assert.equal(movePose(kind, 0).weight, 0);
    assert.ok(Math.abs(movePose(kind, 1).weight) < 1e-9);
    assert.equal(movePose(kind, 0.5).weight, 1);
  });

  test(`${kind}: bursts after it starts and before it ends`, () => {
    assert.ok(m.burstAt > 0 && m.burstAt < 1);
    assert.ok(['switch', 'same', 'forward'].includes(m.burstDir));
  });
}

test('between the legs: the ball passes the middle low, between the split feet', () => {
  for (const t of samples()) {
    const b = moveBall('legs', t, 1, 0.9);
    if (Math.abs(b.lateral) < 0.15) assert.ok(b.y < 0.4, `t=${t.toFixed(3)} y=${b.y.toFixed(2)} too high between the legs`);
  }
});

test('crossover crosses in front of the body, behind-the-back crosses behind it', () => {
  const crossing = (kind) => {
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

test('right-stick flick picks the move from its direction and the ball hand', () => {
  const at = (deg, hand) => {
    const r = (deg * Math.PI) / 180;
    return classifyFlick(Math.sin(r), Math.cos(r), hand); // deg: 0 = ahead, 90 = player's right
  };
  // ball in the right hand
  assert.equal(at(0, 1), 'hesi');
  assert.equal(at(-90, 1), 'cross'); // toward the other hand
  assert.equal(at(90, 1), 'inout'); // toward the ball hand
  assert.equal(at(-135, 1), 'btb'); // back, other side
  assert.equal(at(135, 1), 'spin'); // back, ball side
  assert.equal(at(180, 1), 'legs');
  // ball in the left hand: everything mirrors
  assert.equal(at(90, -1), 'cross');
  assert.equal(at(-90, -1), 'inout');
  assert.equal(at(135, -1), 'btb');
  assert.equal(at(-135, -1), 'spin');
  assert.equal(at(180, -1), 'legs');
  assert.equal(at(20, -1), 'hesi');
});
