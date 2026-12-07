// Layups and dunks (pure, unit-tested). Pressing shoot close to the rim finishes instead of a
// jump shot: no meter; the finishing or dunk rating and the contest decide if it goes in.
import { COURT } from '../courtDims.js';
import { solveLaunch } from './shooting.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** unit direction from the rim toward {x,z}, kept in front of the backboard (never from behind it) */
function approach(from) {
  let ux = from.x;
  let uz = Math.max(0.35, from.z - COURT.hoopZ);
  const d = Math.hypot(ux, uz) || 1;
  return { ux: ux / d, uz: uz / d };
}

export const FINISH = Object.freeze({
  range: 2.6, // m from the rim centre (on the floor): shoot inside this = layup or dunk
  dunkRange: 2.6, // dunks take off from here or closer (same as layups: a big with a run-up dunks)
  dunkMin: 70, // dunk rating needed to dunk at all
  dunkMove: 1.2, // m/s toward the rim needed to take off for a dunk (standing under it: a layup)
  layup: { gather: 0.16, jumpVel: 3.7 }, // ~0.7 m, release near the top
  dunk: { gather: 0.2, jumpVel: 4.6 }, // ~1.08 m, slam at the top
});

/** Layup, dunk, or null (too far: a jump shot). towardRim = speed toward the rim (m/s). */
export function chooseFinish({ dist, towardRim = 0, dunk = 75 }) {
  if (dist > FINISH.range) return null;
  if (dunk >= FINISH.dunkMin && dist <= FINISH.dunkRange && (towardRim >= FINISH.dunkMove || dist < 1.1)) return 'dunk';
  return 'layup';
}

/** Chance it goes in: rating (finish for layups, dunk for dunks) against the contest (0..1). */
export function finishChance(kind, rating = 80, contest = 0) {
  const c = clamp(contest, 0, 1);
  if (kind === 'dunk') return clamp(0.78 + (rating - 70) * 0.009 - c * 0.38, 0.1, 0.97);
  return clamp(0.55 + (rating - 60) * 0.011 - c * 0.5, 0.08, 0.95);
}

/**
 * Where a layup aims: made = soft off the glass into the rim centre; missed = rolls off the front
 * of the rim. Returns {target, velocity}.
 * @param from {x,y,z} release point
 */
export function planLayup(from, made, rng = Math.random) {
  const dx = 0 - from.x;
  const dz = COURT.hoopZ - from.z;
  const d = Math.hypot(dx, dz) || 1;
  let depth = 0;
  let lateral = 0;
  if (!made) {
    depth = -(0.24 + rng() * 0.1); // off the front of the rim (long ones bank in off the glass)
    lateral = (rng() - 0.5) * 0.2;
  }
  const target = {
    x: (dx / d) * depth - (dz / d) * lateral,
    y: COURT.rimHeight + 0.02,
    z: COURT.hoopZ + (dz / d) * depth + (dx / d) * lateral,
  };
  // a soft, high touch: steeper the closer you are
  const angle = clamp(70 - d * 6, 52, 68);
  return { target, velocity: solveLaunch(from, target, angle) };
}

/**
 * The slam: the ball is put through the rim from just above it (made), or hits the front of the
 * rim and pops out (missed). from = the side the dunker comes from {x,z}. Returns {pos, vel}.
 */
export function planDunk(from, made) {
  const { ux, uz } = approach(from);
  if (made) return { pos: { x: ux * 0.04, y: COURT.rimHeight + 0.2, z: COURT.hoopZ + uz * 0.04 }, vel: { x: -ux * 0.2, y: -5, z: -uz * 0.2 } };
  // off the front rim and back out toward the dunker
  return { pos: { x: ux * 0.2, y: COURT.rimHeight + 0.16, z: COURT.hoopZ + uz * 0.2 }, vel: { x: ux * 2.2, y: 2.4, z: uz * 2.2 } };
}

/** Where the dunker's feet should be at the top of the jump: just in front of the rim. */
export function dunkSpot(from) {
  const { ux, uz } = approach(from);
  return { x: ux * 0.6, z: COURT.hoopZ + uz * 0.6 };
}

/** Where a layup goes up from: about 1 m in front of the rim on the side you come from. */
export function layupSpot(from) {
  const { ux, uz } = approach(from);
  return { x: ux * 1.0, z: COURT.hoopZ + uz * 1.0 };
}
