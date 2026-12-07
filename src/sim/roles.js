// Player roles for 2v2 / 3v3 (pure, unit-tested). Both teams use the same lineup; you pick which
// role you play after choosing the mode, and your AI teammates take the others.
// Ratings are 0..99 like a sports game; the functions below turn them into game numbers.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * three: 3-pointers, mid: mid-range, finish: close shots / layups, dunk: dunk ability,
 * playmaking: passing (fewer tipped passes), dribble: ball security in moves, defense: steals,
 * blocks and contests, rebound: jump height and reach, speed: run and sprint speed.
 * look: body (height, build), visor colour and number; suit colours come from the team.
 */
export const ROLES = Object.freeze({
  pg: {
    id: 'pg', name: 'Point Guard', short: 'PG',
    blurb: 'Elite shooter, playmaker and ball handler. Average finisher and defender.',
    look: { height: 0.95, build: 0.92, visor: 0x5fb4ff, number: 3 },
    ratings: { three: 92, mid: 90, finish: 68, dunk: 40, playmaking: 93, dribble: 93, defense: 64, rebound: 45, speed: 93 },
  },
  lock: {
    id: 'lock', name: 'Lockdown Defender', short: 'LOCK',
    blurb: 'Smothers ball handlers. Steady corner three, decent dunker, poor playmaker.',
    look: { height: 1.02, build: 1.05, visor: 0x8cff7a, number: 23 },
    ratings: { three: 78, mid: 76, finish: 74, dunk: 76, playmaking: 50, dribble: 66, defense: 93, rebound: 66, speed: 88 },
  },
  center: {
    id: 'center', name: 'Center', short: 'C',
    blurb: 'Owns the glass and the rim. Shoots like the lockdown, good defender, slowest on the team.',
    look: { height: 1.1, build: 1.18, visor: 0xd8a640, number: 33 },
    ratings: { three: 77, mid: 76, finish: 93, dunk: 92, playmaking: 62, dribble: 55, defense: 85, rebound: 95, speed: 82 },
  },
  sg: {
    id: 'sg', name: 'Shooting Guard', short: 'SG',
    blurb: 'Taller guard, deadly from mid-range, consistent from three. Good defender, decent finisher.',
    look: { height: 1.0, build: 0.97, visor: 0xff6f6f, number: 11 },
    ratings: { three: 86, mid: 95, finish: 76, dunk: 58, playmaking: 84, dribble: 87, defense: 84, rebound: 52, speed: 91 },
  },
});

/** Each mode's lineup, Player 1 first. Both teams use it. */
export const LINEUPS = Object.freeze({ '3v3': ['pg', 'lock', 'center'], '2v2': ['sg', 'center'] });

export function lineup(mode) {
  return (LINEUPS[mode] || LINEUPS['3v3']).map((id) => ROLES[id]);
}

/** Close shots (layup range) are graded with finishing; otherwise 3 or mid-range. */
export const CLOSE_RANGE = 2.0;
export function shotKind(distToHoop, three) {
  if (three) return 'three';
  return distToHoop < CLOSE_RANGE ? 'finish' : 'mid';
}

/** Size of the green window vs. an average shooter (1 at 80, ~1.2 at 92, ~0.83 at 70). */
export function greenScale(rating = 80) {
  return clamp(1 + (rating - 80) * 0.0165, 0.5, 1.35);
}

/** AI release accuracy, 0 (poor) .. 1 (great), for pickReleaseMeter. */
export function aiShootSkill(rating = 80) {
  return clamp((rating - 55) / 40, 0, 1);
}

/** Run / sprint speed multiplier (1 at 90). */
export function speedScale(rating = 90) {
  return clamp(1 + (rating - 90) * 0.012, 0.8, 1.15);
}

/** Defender strength for steals, blocks and contests (1 at 80, ~1.25 at 93, ~0.7 at 64). */
export function defenseScale(rating = 80) {
  return clamp(1 + (rating - 80) * 0.019, 0.5, 1.4);
}

/** How easy a ball handler is to strip (1 at 75; good dribblers are harder). */
export function stripScale(dribble = 75) {
  return clamp(1 - (dribble - 75) * 0.016, 0.6, 1.4);
}

/** How easy this player's passes are to tip (1 at 75; good playmakers thread them). */
export function tipScale(playmaking = 75) {
  return clamp(1 - (playmaking - 75) * 0.016, 0.6, 1.4);
}

/** Rebound jump: take-off speed multiplier and extra reach (m). */
export function reboundBoost(rating = 70) {
  return { vel: clamp(1 + (rating - 70) * 0.004, 0.85, 1.15), reach: clamp((rating - 70) * 0.01, -0.3, 0.3) };
}

/** Lowest openness (m to the nearest defender) at which the AI takes a three: worse shooters wait for more room. */
export function threeOpenness(three = 80) {
  return clamp(2.2 + (85 - three) * 0.06, 1.6, 3.4);
}
