// Decisions for AI teammates and opponents (pure, unit-tested). The Three.js side (src/team.js)
// turns these into stick input, so AI players move, dribble and shoot with the same code as you.
import { COURT } from '../courtDims.js';
import { METER, distanceToHoop, isThreePointer, greenHalf, CONTEST_SHRINK } from './shooting.js';

const HOOP = { x: 0, z: COURT.hoopZ };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Where the ball is checked after a basket: the top, behind the 3-point line. */
export const CHECK = Object.freeze({ x: 0, z: 3.4 });

/** Spots off-ball attackers spread to (wings, corners, top, short corners). */
export const SPOTS = Object.freeze([
  { x: -4.9, z: -0.5 }, // left wing
  { x: 4.9, z: -0.5 }, // right wing
  { x: -6.9, z: -5.6 }, // left corner
  { x: 6.9, z: -5.6 }, // right corner
  { x: 0, z: 2.6 }, // top
  { x: -2.6, z: -4.4 }, // left short corner
  { x: 2.6, z: -4.4 }, // right short corner
]);

/**
 * Give each off-ball attacker a spot: not too close to the ball, nearest first, no sharing.
 * @param players  [{x,z}] current positions
 * @param ball     {x,z}
 * @returns [{x,z}] one spot per player, same order
 */
export function assignSpots(players, ball, spots = SPOTS) {
  const free = spots.filter((s) => dist(s, ball) > 3.5);
  const pool = free.length >= players.length ? free : [...spots];
  // greedy: repeatedly take the closest (player, spot) pair
  const out = new Array(players.length).fill(null);
  const used = new Set();
  for (let n = 0; n < players.length; n++) {
    let best = null;
    players.forEach((p, i) => {
      if (out[i]) return;
      pool.forEach((s, j) => {
        if (used.has(j)) return;
        const d = dist(p, s);
        if (!best || d < best.d) best = { i, j, d };
      });
    });
    if (!best) break;
    out[best.i] = pool[best.j];
    used.add(best.j);
  }
  return out.map((s, i) => s || players[i]);
}

/**
 * Where a defender stands: between their man and the hoop. Tight on the ball, sagging off it.
 * @param man      {x,z} the player being guarded
 * @param onBall   true if that player has the ball
 * @param ball     {x,z} ball position (off-ball defenders lean toward it)
 */
export function defendSpot(man, onBall, ball) {
  const toHoop = { x: HOOP.x - man.x, z: HOOP.z - man.z };
  const d = Math.hypot(toHoop.x, toHoop.z) || 1;
  const gap = onBall ? Math.min(1.1, d * 0.5) : Math.min(2.6, 0.9 + d * 0.25);
  let x = man.x + (toHoop.x / d) * gap;
  let z = man.z + (toHoop.z / d) * gap;
  if (!onBall && ball) {
    // help side: drift a little toward the ball
    x += (ball.x - x) * 0.2;
    z += (ball.z - z) * 0.2;
  }
  return { x, z };
}

/**
 * What an AI ball handler does next.
 * @param s.pos         {x,z}
 * @param s.holdTime    seconds since they got the ball
 * @param s.needsClear  the team still has to take it back behind the arc
 * @param s.openness    distance to the nearest defender (m)
 * @param s.mates       [{index, open}] teammates and how open they are
 * @param s.clock       seconds left on the shot clock
 * @param s.rng         () => 0..1
 * @returns {{action:'clear'|'shoot'|'pass'|'drive', mate?:number}}
 */
export function decideWithBall({ pos, holdTime, needsClear, openness, mates = [], clock = 12, threeOpen = 2.2, rng = Math.random }) {
  if (needsClear && !isThreePointer(pos.x, pos.z) && clock > 3) return { action: 'clear' };
  const d = distanceToHoop(pos.x, pos.z);
  if (clock < 2.5) return { action: 'shoot' }; // beat the shot clock
  const best = mates.reduce((a, m) => (!a || m.open > a.open ? m : a), null);
  // at the rim: go up for the layup or dunk (sooner when there's room)
  if (d < 2.4 && (openness > 0.5 || holdTime > 1.2)) return { action: 'shoot' };
  // threes need room (more for weaker shooters); mid-range a little less
  if (d < 7.4 && openness > (isThreePointer(pos.x, pos.z) ? threeOpen : 2.2) && holdTime > 0.5) return { action: 'shoot' };
  if (d < 4.6 && openness > 1.4 && holdTime > 0.7) return { action: 'shoot' };
  if (best && holdTime > 1.2 && best.open > openness + 0.8 && rng() < 0.55) return { action: 'pass', mate: best.index };
  if (holdTime > 4.5) {
    if (d < 7.4 || !best) return { action: 'shoot' };
    return { action: 'pass', mate: best.index };
  }
  return { action: 'drive' };
}

/**
 * The meter value an AI shooter lets go at: centred on the green zone, spread by skill
 * (0 = poor, 1 = great).
 */
export function pickReleaseMeter(skill = 0.5, rng = Math.random) {
  const spread = 0.13 - 0.08 * Math.max(0, Math.min(1, skill));
  const g = (rng() + rng() + rng() - 1.5) / 0.5; // about -3..3, roughly normal
  return Math.max(0.3, Math.min(METER.max - 0.01, METER.sweet + g * spread * 0.6));
}

/**
 * Difficulty: how often AI shooters hit the green, as a multiple of the Normal rate. Opponents use the
 * setting (Settings > Gameplay); your AI teammates always play Normal.
 */
export const DIFFICULTY = Object.freeze({ easy: 0.65, normal: 1, hard: 1.3 });

/**
 * Chance that an AI jump shot is released in the green, on Normal: about what a decent human gets
 * from the same rating. Open: 38% at a rating of 80, about 0.011 more per point (rating 92 ~ 51%,
 * 77 ~ 35%), between 12% and 62%. A contest shrinks it like it shrinks the green window.
 */
export function aiGreenChance(rating = 80, contest = 0, difficulty = 1) {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const open = clamp(0.38 + (rating - 80) * 0.011, 0.12, 0.62);
  return clamp(open * (1 - CONTEST_SHRINK * clamp(contest, 0, 1)) * difficulty, 0.02, 0.85);
}

/**
 * The meter value an AI shooter lets go at: in the green with aiGreenChance (aimed a little early,
 * so the frame it actually lets go on still lands in it), otherwise early or late past the green.
 * @param o.rating      the shooter's rating for this shot (three / mid)
 * @param o.contest     0..1 at the moment of the shot
 * @param o.greenScale  the shooter's green window size (roles.greenScale)
 * @param o.difficulty  a DIFFICULTY value
 * @param o.frame       meter added per frame (the release lands up to this much after the target)
 */
export function aiReleaseMeter({ rating = 80, contest = 0, greenScale = 1, difficulty = 1, frame = 0.02 } = {}, rng = Math.random) {
  const g = greenHalf(contest, greenScale);
  if (rng() < aiGreenChance(rating, contest, difficulty)) {
    // anywhere in the green once the frame lag is added
    const lo = METER.sweet - g * 0.85;
    const hi = Math.max(lo, METER.sweet + g * 0.85 - frame);
    return lo + rng() * (hi - lo);
  }
  const side = rng() < 0.5 ? -1 : 1;
  const off = g + 0.012 + rng() * 0.1; // past the green: from just off it to well off
  return Math.max(0.3, Math.min(METER.max - 0.01, METER.sweet + side * off - (side > 0 ? 0 : frame)));
}

/**
 * Pick who to pass to: the teammate most in the direction you face or move, favouring open ones.
 * @param from    {x,z}
 * @param dir     {x,z} facing or stick direction (any length; zero = no preference)
 * @param mates   [{x,z,open}]
 * @returns index into mates, or -1 if none
 */
export function choosePassTarget(from, dir, mates) {
  const dl = Math.hypot(dir.x, dir.z);
  let best = -1;
  let bestScore = -Infinity;
  mates.forEach((m, i) => {
    const dx = m.x - from.x;
    const dz = m.z - from.z;
    const d = Math.hypot(dx, dz) || 1;
    const aim = dl > 0.01 ? (dx * dir.x + dz * dir.z) / (d * dl) : 0;
    const score = aim * 2 + Math.min(m.open ?? 0, 4) * 0.5 - d * 0.05;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

/**
 * Chance a steal attempt knocks the ball loose.
 * @param s.dist      defender's reach to the ball (m)
 * @param s.charging  the handler is rising into a shot
 * @param s.inMove    the handler is in a dribble move
 * @param s.exposed   ...and the move swings the ball out toward the defender (see isExposed)
 */
export function stealChance({ dist: d, charging = false, inMove = false, exposed = false }) {
  if (d > 1.45) return 0;
  let c = 0.22 * (1 - Math.max(0, d - 0.7) / 0.75);
  if (charging) c += 0.12;
  if (inMove) c *= exposed ? 1.8 : 0.4; // a crossover in front of a defender is a gift; a tucked move is safe
  return Math.max(0, Math.min(0.7, c));
}

/**
 * True when the ball is out away from the handler's body and on the defender's side of it
 * (e.g. a crossover swung right in front of a defender).
 */
export function isExposed(holder, ball, defender) {
  const off = dist(ball, holder);
  return off > 0.4 && dist(ball, defender) < dist(holder, defender);
}

/**
 * Chance a reach tips a pass in the air.
 * @param s.dist    defender to ball, horizontal (m)
 * @param s.height  ball height (m)
 */
export function interceptChance({ dist: d, height }) {
  if (d > 1.4 || height > 2.3) return 0;
  return Math.min(0.85, 0.75 * (1 - d / 1.4) + 0.15);
}

/**
 * Chance a block attempt swats a shot.
 * @param s.dist    defender to ball, horizontal (m)
 * @param s.height  ball height (m)
 * @param s.age     seconds since release
 */
export function blockChance({ dist: d, height, age }) {
  if (d > 1.15 || height > 3.4 || age > 0.5) return 0;
  return Math.max(0, 0.65 * (1 - d / 1.15) * (1 - age / 0.5) + 0.1);
}
