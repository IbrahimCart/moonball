// Half-court team game rules (pure, unit-tested). Teams are 0 (yours) and 1 (theirs).
//   3v3: streetball to 21. After a basket the other team gets the ball.
//   2v2: make it, take it, to 21. The team that scores keeps the ball.
// Both: baskets are worth 2 or 3. When the ball changes teams during play (defensive rebound,
// steal, interception, loose ball), the new offense has to take it back behind the 3-point line
// before it can score. A basket scored without taking it back doesn't count, and the other team
// gets the ball.
// Shot clock: 12 s (the streetball / 3x3 standard). Resets on every change of possession, after
// baskets and out of bounds, and on an offensive rebound off the rim. Running out = the other
// team's ball, checked at the top.
import { isThreePointer } from './shooting.js';
import { COURT } from '../courtDims.js';

export const TARGET = 21;
export const SHOT_CLOCK = 12; // half court
export const FULL_SHOT_CLOCK = 24; // full court (time to bring it up)
/** world z of the far baseline of a full court */
const FAR_BASELINE_Z = 2 * COURT.halfLineZ - COURT.baselineZ;

export function createGame(mode) {
  return {
    mode,
    size: mode === '3v3' ? 3 : 2,
    target: TARGET,
    makeItTakeIt: mode === '2v2',
    // 3v3 is played full court: two hoops, no taking it back, inbound after a basket
    full: mode === '3v3',
    shotClock: mode === '3v3' ? FULL_SHOT_CLOCK : SHOT_CLOCK,
    score: [0, 0],
    offense: 0, // your team starts with the ball
    needsClear: false,
    winner: null,
    clock: mode === '3v3' ? FULL_SHOT_CLOCK : SHOT_CLOCK,
  };
}

/**
 * Out of bounds: beyond a sideline or the baseline; on a half court also past the half-court line,
 * on a full court past the far baseline.
 */
export function isOut(x, z, full = false) {
  return Math.abs(x) > COURT.halfWidth || z < COURT.baselineZ || z > (full ? FAR_BASELINE_Z : COURT.halfLineZ);
}

/**
 * The ball went out (or its holder stepped out); `lastTouch` team loses it and the other team
 * inbounds it where it went out. On a half court, if that changed teams, the new offense has to take
 * it back past the arc (like any turnover); if it stayed with them, they don't. Returns the team with the ball.
 */
export function outOfBounds(g, lastTouch) {
  if (g.winner != null) return g.offense;
  const changed = g.offense !== 1 - lastTouch;
  g.offense = 1 - lastTouch;
  g.needsClear = !g.full && changed;
  g.clock = g.shotClock;
  return g.offense;
}

/**
 * A player of `team` picked up a ball nobody was holding (rebound, steal, interception).
 * @returns 'turnover' when the ball changed teams, else 'kept'
 */
export function gainPossession(g, team) {
  if (g.winner != null || team === g.offense) return 'kept';
  g.offense = team;
  g.needsClear = !g.full; // half court: take it back past the arc (full court: just go the other way)
  g.clock = g.shotClock;
  return 'turnover';
}

/** The ball holder of `team` stands at (x, z). Returns true on the frame the ball is taken back. */
export function updateClear(g, team, x, z) {
  if (!g.needsClear || team !== g.offense || !isThreePointer(x, z)) return false;
  g.needsClear = false;
  return true;
}

/**
 * A shot by `team` went in.
 * @returns {{counted:boolean, points:number, reason?:string, next:number, winner:number|null}}
 */
export function scoreBasket(g, team, points) {
  if (g.winner != null) return { counted: false, points: 0, reason: 'over', next: g.offense, winner: g.winner };
  if (team !== g.offense || g.needsClear) {
    // didn't take it back: no basket, and the ball goes to the other team at the top
    g.offense = 1 - team;
    g.needsClear = false;
    g.clock = g.shotClock;
    return { counted: false, points: 0, reason: 'clear', next: g.offense, winner: null };
  }
  g.score[team] += points;
  if (g.score[team] >= g.target) g.winner = team;
  g.offense = g.makeItTakeIt ? team : 1 - team;
  g.needsClear = false;
  g.clock = g.shotClock;
  return { counted: true, points, next: g.offense, winner: g.winner };
}

/** Offensive rebound off the rim: a fresh shot clock. */
export function resetClock(g) {
  g.clock = g.shotClock;
}

/** Run the shot clock (call only while the offense has the ball or it's loose, not during a shot). Returns true when it runs out. */
export function tickClock(g, dt) {
  if (g.winner != null || g.clock <= 0) return false;
  g.clock = Math.max(0, g.clock - dt);
  return g.clock === 0;
}

/** Shot clock violation: the other team's ball, inbounded from the top (half court) or the sideline. Returns the team with the ball. */
export function shotClockViolation(g) {
  g.offense = 1 - g.offense;
  g.needsClear = false;
  g.clock = g.shotClock;
  return g.offense;
}
