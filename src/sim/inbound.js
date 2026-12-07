// Dead balls and inbounds (pure, unit-tested). After a basket, an out of bounds or a shot clock
// violation the whistle blows, a player of the team getting the ball walks to it, carries it out of
// bounds and passes it in. This file says where they stand to pass it in.
//   Made basket, full court: on the baseline under that hoop, beside the backboard post.
//   Half court, after a basket, a basket that didn't count, or a shot clock violation: at the top,
//     just past the half-court line (like a check, behind the arc).
//   Out of bounds: on the line where it went out, at that spot (the nearest line to it).
//   Shot clock violation, full court: on the nearest sideline.
import { COURT } from '../courtDims.js';
import { FAR_BASELINE_Z, MIRROR } from './layout.js';

export const INBOUND = Object.freeze({
  outside: 0.5, // the inbounder stands this far outside the line
  post: 1.7, // keep this far to the side of the backboard post on a baseline
  edge: 1.0, // and this far from the corners
  topX: 1.8, // half court: inbound from the top just off the middle
});

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * @param kind 'basket' | 'top' | 'out' | 'violation'
 * @param at   where the ball went dead {x, z} (world)
 * @param o.full on a full court
 * @param o.hoop (made basket on a full court) the hoop it went through
 * @returns {{x, z, inward: {x, z}, line: 'near'|'far'|'top'|'left'|'right'}} where the inbounder
 *   stands (world) and the direction into the court
 */
export function inboundSpot(kind, at, { full = false, hoop = 0 } = {}) {
  const { outside, post, edge, topX } = INBOUND;
  const hw = COURT.halfWidth;
  const baselineX = (x) => {
    const s = x >= 0 ? 1 : -1;
    return s * clamp(Math.abs(x), post, hw - edge);
  };
  if (kind === 'basket' && full) {
    // under the hoop it went through, on the side the ball came down
    if (hoop === 1) return { x: -baselineX(-at.x), z: MIRROR - (COURT.baselineZ - outside), inward: { x: 0, z: -1 }, line: 'far' };
    return { x: baselineX(at.x), z: COURT.baselineZ - outside, inward: { x: 0, z: 1 }, line: 'near' };
  }
  if (!full && kind !== 'out') {
    return { x: at.x >= 0 ? topX : -topX, z: COURT.halfLineZ + outside, inward: { x: 0, z: -1 }, line: 'top' };
  }
  const endZ = full ? FAR_BASELINE_Z : COURT.halfLineZ;
  // the nearest line (a ball already past a line is "nearest" to it: its distance is negative)
  const lines = [
    { line: 'right', d: hw - at.x },
    { line: 'left', d: at.x + hw },
  ];
  if (kind !== 'violation') lines.push({ line: 'near', d: at.z - COURT.baselineZ }, { line: full ? 'far' : 'top', d: endZ - at.z });
  const { line } = lines.reduce((a, b) => (b.d < a.d ? b : a));
  const alongZ = clamp(at.z, COURT.baselineZ + edge, endZ - edge);
  switch (line) {
    case 'right':
      return { x: hw + outside, z: alongZ, inward: { x: -1, z: 0 }, line };
    case 'left':
      return { x: -hw - outside, z: alongZ, inward: { x: 1, z: 0 }, line };
    case 'near':
      return { x: baselineX(at.x), z: COURT.baselineZ - outside, inward: { x: 0, z: 1 }, line };
    case 'far':
      return { x: baselineX(at.x), z: endZ + outside, inward: { x: 0, z: -1 }, line };
    default:
      return { x: clamp(at.x, -hw + edge, hw - edge), z: endZ + outside, inward: { x: 0, z: -1 }, line };
  }
}

/**
 * Where the inbounder's teammates go to get open: the first a few metres in and to one side, the
 * second further in on the other side (3v3), each a different side of the inbounder.
 */
export function receiverSpots(spot, count) {
  const { inward: n } = spot;
  const side = { x: n.z, z: -n.x }; // along the line
  const out = [];
  for (let i = 0; i < count; i++) {
    const deep = i === 0 ? 3.0 : 6.0;
    const lat = (i % 2 === 0 ? 1 : -1) * (i === 0 ? 2.2 : 1.6);
    out.push({ x: spot.x + n.x * deep + side.x * lat, z: spot.z + n.z * deep + side.z * lat });
  }
  return out;
}
