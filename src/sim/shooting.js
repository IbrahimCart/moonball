// Shot timing meter, shot aiming and 2/3-point rules. Pure functions (no Three.js), tested in Node.
import { COURT } from '../courtDims.js';
import { GRAVITY } from './ballPhysics.js';

export const METER = Object.freeze({
  fillTime: 0.8, // seconds to fill from 0 to 1
  sweet: 0.82, // centre of the green zone
  perfectHalf: 0.06, // green zone is sweet +- this
  goodHalf: 0.15, // white zone
  max: 1.3, // auto-release (very late) here
});

/** Meter value for how long Space has been held. */
export function meterValue(holdSeconds) {
  return Math.max(0, holdSeconds) / METER.fillTime;
}

/** Grades a release. error < 0 means early (short), > 0 means late (long). */
export function gradeRelease(value) {
  const error = value - METER.sweet;
  const a = Math.abs(error);
  let grade;
  if (a <= METER.perfectHalf) grade = 'perfect';
  else if (a <= METER.goodHalf) grade = 'good';
  else grade = error < 0 ? 'early' : 'late';
  return { error, grade };
}

/** Horizontal distance from the hoop centre. */
export function distanceToHoop(x, z) {
  return Math.hypot(x, z - COURT.hoopZ);
}

/** True if a shot taken with feet at (x, z) is worth 3. */
export function isThreePointer(x, z) {
  const cornerEndZ = COURT.hoopZ + Math.sqrt(COURT.threeR ** 2 - COURT.threeCornerX ** 2);
  if (z <= cornerEndZ) return Math.abs(x) >= COURT.threeCornerX;
  return distanceToHoop(x, z) > COURT.threeR;
}

/** Arc angle (degrees above horizontal): higher for close shots. */
export function shotAngle(distance) {
  return Math.min(60, Math.max(47, 60 - distance * 1.6));
}

/**
 * Velocity that sends a ball from `from` through `target` at `angleDeg`.
 * Returns null if impossible (target above the line of the launch angle).
 */
export function solveLaunch(from, target, angleDeg, g = GRAVITY) {
  const dx = target.x - from.x;
  const dz = target.z - from.z;
  const d = Math.hypot(dx, dz);
  const dy = target.y - from.y;
  const th = (angleDeg * Math.PI) / 180;
  const denom = 2 * Math.cos(th) ** 2 * (d * Math.tan(th) - dy);
  if (d < 1e-6 || denom <= 0) return null;
  const v = Math.sqrt((g * d * d) / denom);
  const vh = v * Math.cos(th);
  return { x: (dx / d) * vh, y: v * Math.sin(th), z: (dz / d) * vh };
}

function gaussian(rng) {
  // Box-Muller
  const u = Math.max(rng(), 1e-9);
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * Builds a shot: where the ball is aimed after timing error, and its launch velocity.
 * @param from      release point of the ball {x,y,z}
 * @param meter     meter value at release
 * @param opts.shooting  player's shooting rating 0..1 (0.5 = average)
 * @param opts.moving    true if the player was sprinting when they started the shot
 * @param opts.contest   how well a defender contested it, 0 (open) .. 1 (smothered); see sim/contest.js
 * @param opts.rng       random function (0..1), injectable for tests
 *
 * A release in the green goes in, unless it's contested: then the contest is (roughly) the chance
 * the shot is knocked off line (PERFECT_CONTEST_MISS at a full contest). Outside the green,
 * timing, skill, moving and the contest all spread the shot.
 */
export const PERFECT_CONTEST_MISS = 0.8;
export function planShot(from, meter, { shooting = 0.5, moving = false, contest = 0, rng = Math.random } = {}) {
  const { error, grade } = gradeRelease(meter);
  const dist = distanceToHoop(from.x, from.z);
  const skill = 1.25 - shooting * 0.5; // 1.0 at average, smaller is better
  const c = Math.max(0, Math.min(1, contest));

  // depth error: early = short, late = long (metres at the rim)
  let depth = 0;
  let lateral = 0;
  let knocked = false;
  if (grade === 'perfect') {
    // green: dead centre, unless the defender's contest knocks it off (short or long)
    if (c > 0 && rng() < c * PERFECT_CONTEST_MISS) {
      knocked = true;
      depth = rng() < 0.5 ? -(0.3 + 0.12 * rng()) : 0.45 + 0.15 * rng();
      lateral = (rng() - 0.5) * 0.2;
    }
  } else {
    const beyond = Math.sign(error) * (Math.abs(error) - METER.perfectHalf);
    // Short misses hit the front rim quickly, while long ones get help from the back rim and board,
    // so late errors are scaled up more than early ones to keep both sides of the meter equally fair.
    const sideScale = error < 0 ? 0.55 : 1.6;
    depth = beyond * (1.25 + 0.09 * dist) * skill * sideScale;
    let lateralSd = (0.03 + Math.abs(error) * 0.35) * skill;
    if (moving) lateralSd += 0.08;
    lateralSd += c * 0.12;
    depth += gaussian(rng) * (0.015 * skill + c * 0.08);
    lateral = gaussian(rng) * lateralSd;
  }

  // aim point at rim height, moved along / across the shot direction
  const dirX = (0 - from.x) / (dist || 1);
  const dirZ = (COURT.hoopZ - from.z) / (dist || 1);
  const target = {
    x: 0 + dirX * depth + -dirZ * lateral,
    y: COURT.rimHeight,
    z: COURT.hoopZ + dirZ * depth + dirX * lateral,
  };
  const angle = shotAngle(dist);
  const velocity = solveLaunch(from, target, angle);
  return { grade, error, target, angle, velocity, contest: c, knocked, points: isThreePointer(from.x, from.z) ? 3 : 2 };
}
