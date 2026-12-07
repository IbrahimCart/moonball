import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inboundSpot, receiverSpots, INBOUND } from '../src/sim/inbound.js';
import { isOut } from '../src/sim/teamRules.js';
import { COURT } from '../src/courtDims.js';
import { FAR_BASELINE_Z } from '../src/sim/layout.js';

const inside = (p, full) => !isOut(p.x, p.z, full);

test('full court basket: on the baseline under that hoop, beside the post, facing in', () => {
  const s = inboundSpot('basket', { x: 0.3, z: COURT.hoopZ }, { full: true, hoop: 0 });
  assert.equal(s.line, 'near');
  assert.ok(s.z < COURT.baselineZ, 'out of bounds');
  assert.ok(Math.abs(s.x) >= INBOUND.post, 'not behind the backboard');
  assert.deepEqual(s.inward, { x: 0, z: 1 });
  const f = inboundSpot('basket', { x: 0.3, z: 14 - COURT.hoopZ }, { full: true, hoop: 1 });
  assert.equal(f.line, 'far');
  assert.ok(f.z > FAR_BASELINE_Z, 'past the far baseline');
  assert.ok(Math.abs(f.x) >= INBOUND.post);
  assert.deepEqual(f.inward, { x: 0, z: -1 });
});

test('half court: baskets and shot clock violations are inbounded from the top', () => {
  for (const kind of ['basket', 'top', 'violation']) {
    const s = inboundSpot(kind, { x: -1, z: -4 }, { full: false });
    assert.equal(s.line, 'top', kind);
    assert.ok(s.z > COURT.halfLineZ);
    assert.ok(s.x < 0, 'on the side the ball was');
  }
});

test('out of bounds: from the line it crossed, at that spot', () => {
  const r = inboundSpot('out', { x: 8.2, z: 1.5 }, { full: false });
  assert.equal(r.line, 'right');
  assert.equal(r.z, 1.5);
  assert.ok(r.x > COURT.halfWidth);
  const l = inboundSpot('out', { x: -7.9, z: -6.9 }, { full: false });
  assert.equal(l.line, 'left', 'past the sideline near the corner: the sideline');
  assert.ok(l.z >= COURT.baselineZ + INBOUND.edge, 'not right in the corner');
  const b = inboundSpot('out', { x: 0.2, z: -7.6 }, { full: false });
  assert.equal(b.line, 'near');
  assert.ok(Math.abs(b.x) >= INBOUND.post, 'moved out from behind the backboard');
  const t = inboundSpot('out', { x: 3, z: 7.4 }, { full: false });
  assert.equal(t.line, 'top');
  const far = inboundSpot('out', { x: 2.5, z: FAR_BASELINE_Z + 0.4 }, { full: true });
  assert.equal(far.line, 'far');
  const mid = inboundSpot('out', { x: 2, z: 7.4 }, { full: true });
  assert.notEqual(mid.line, 'top', 'the half-court line is not out on a full court');
});

test('full court shot clock violation: the nearest sideline', () => {
  const s = inboundSpot('violation', { x: -2, z: 10 }, { full: true });
  assert.equal(s.line, 'left');
  assert.equal(s.z, 10);
});

test('receivers start in bounds, on different sides of the inbounder', () => {
  const cases = [
    [inboundSpot('basket', { x: 0, z: COURT.hoopZ }, { full: true, hoop: 0 }), true],
    [inboundSpot('basket', { x: 0, z: 14 - COURT.hoopZ }, { full: true, hoop: 1 }), true],
    [inboundSpot('top', { x: 0, z: 0 }), false],
    [inboundSpot('out', { x: 8, z: 0 }), false],
    [inboundSpot('out', { x: -8, z: 12 }, { full: true }), true],
  ];
  for (const [s, full] of cases) {
    const r = receiverSpots(s, 2);
    for (const p of r) assert.ok(inside(p, full), `${s.line}: ${JSON.stringify(p)}`);
    const side = { x: s.inward.z, z: -s.inward.x };
    const a = (r[0].x - s.x) * side.x + (r[0].z - s.z) * side.z;
    const b = (r[1].x - s.x) * side.x + (r[1].z - s.z) * side.z;
    assert.ok(a * b < 0, 'one each side');
  }
});
