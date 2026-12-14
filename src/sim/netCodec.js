// Same-WiFi multiplayer, the pure parts (no DOM, no Three.js; Node tests in tests/netCodec.test.mjs):
// - names: what a player may call themselves
// - input: a guest sends its controls every frame; presses (pass, steal, jump, a dribble move...) are
//   counted so the host sees each press exactly once even if a message is lost or arrives twice
// - snapshots: the host sends where everyone and the ball are, 60 times a second, as small arrays
//
// The host runs the whole game (team.js); guests only send input and draw what the host sends.

import { MOVES as MOVE_TABLE } from './moves.js';

/** a player's name: letters, digits, spaces and . _ ' - only, at most 16 characters */
export function cleanName(s) {
  return String(s ?? '')
    .replace(/[^\p{L}\p{N} ._'-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
}

const num = (v, lo = -1e4, hi = 1e4) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 0);
const r3 = (v) => Math.round(v * 1000) / 1000;

/** the presses a guest counts (each one is an edge: it happens once) */
export const PRESSES = ['pass', 'steal', 'jump', 'flick', 'mate1', 'mate2', 'crossover', 'behindBack'];

/** Guest side: turns this frame's input into a message, counting presses. */
export function makeInputSender() {
  const count = Object.fromEntries(PRESSES.map((k) => [k, 0]));
  let flick = [0, 0];
  return (input, camYaw, shootHeld) => {
    for (const k of PRESSES) if (input[k]) count[k]++;
    if (input.flick) flick = [r3(input.flick.right), r3(input.flick.forward)];
    return {
      t: 'i',
      f: r3(input.forward || 0),
      r: r3(input.right || 0),
      sp: input.sprint ? 1 : 0,
      sh: shootHeld ? 1 : 0,
      hu: input.handsUp ? 1 : 0,
      sc: input.screen ? 1 : 0,
      y: r3(camYaw || 0),
      fl: flick,
      c: { ...count },
    };
  };
}

/** Host side: reads a guest's messages and gives that guest's input for each game frame. */
export function makeInputReader() {
  let last = null; // latest message
  const seen = Object.fromEntries(PRESSES.map((k) => [k, 0])); // press counts already used (the guest counts from the start of the game)
  let wasShoot = false;
  return {
    /** a message from the guest (anything malformed is ignored) */
    take(msg) {
      if (!msg || typeof msg !== 'object' || !msg.c || typeof msg.c !== 'object') return;
      last = msg;
    },
    /** this frame's input and camera yaw: [input, yaw] */
    frame() {
      const m = last;
      if (!m) return [{ forward: 0, right: 0, sprint: false, shootDown: false, shootUp: false }, 0];
      const press = {};
      for (const k of PRESSES) {
        const c = num(m.c[k], 0, 1e9);
        press[k] = c > seen[k];
        if (press[k]) seen[k] = c; // (several presses in one frame count once)
      }
      const shoot = Boolean(m.sh);
      const fl = Array.isArray(m.fl) ? m.fl : [0, 0];
      const input = {
        forward: num(m.f, -1, 1),
        right: num(m.r, -1, 1),
        sprint: Boolean(m.sp),
        shootDown: shoot && !wasShoot,
        shootUp: !shoot && wasShoot,
        handsUp: Boolean(m.hu),
        screen: Boolean(m.sc),
        flick: press.flick ? { right: num(fl[0], -1, 1), forward: num(fl[1], -1, 1) } : null,
        pass: press.pass,
        steal: press.steal,
        jump: press.jump,
        mate1: press.mate1,
        mate2: press.mate2,
        crossover: press.crossover,
        behindBack: press.behindBack,
      };
      wasShoot = shoot;
      return [input, num(m.y, -100, 100)];
    },
  };
}

// player flags in a snapshot
const FLAGS = ['hasBall', 'charging', 'handsUp', 'rebJump', 'screening', 'boxOut', 'catchReady'];
const MOVES = Object.keys(MOVE_TABLE); // dribble move kinds, by number
const FINISH = ['layup', 'dunk'];

/** Host side: the state of every player and the ball, as arrays of numbers. */
export function encodeSnapshot({ players, ball, offense, full }) {
  return {
    t: 's',
    b: [ball.p.x, ball.p.y, ball.p.z, ball.v.x, ball.v.y, ball.v.z].map(r3),
    o: offense,
    fc: full ? 1 : 0,
    p: players.map(({ p, stats }) => {
      let flags = 0;
      FLAGS.forEach((k, i) => {
        if (p[k]) flags |= 1 << i;
      });
      if (p.finish?.released) flags |= 1 << 7;
      if (p.finish?.phase === 'air') flags |= 1 << 8;
      return [
        p.pos.x, p.pos.z, p.jump, p.vel.x, p.vel.z, p.facing,
        flags, p.chargeTime || 0, p.hand,
        p.move ? MOVES.indexOf(p.move.kind) : -1, p.move ? p.move.t : 0, p.move ? p.move.from : 0,
        p.finish ? FINISH.indexOf(p.finish.kind) : -1, p.finish ? p.finish.t : 0,
        p.reach || 0, p.reachSide || 1, p.deny || 0, p.passAnim || 0, p.releases || 0,
        p.contest || 0, p.greenScale || 1,
        stats.pts, stats.reb, stats.ast, stats.fgm, stats.fga,
      ].map((v) => (typeof v === 'number' ? r3(v) : 0));
    }),
  };
}

/** Guest side: a snapshot back into plain values (checked; bad numbers become 0). */
export function decodeSnapshot(msg, count) {
  if (!msg || !Array.isArray(msg.b) || !Array.isArray(msg.p) || msg.p.length !== count) return null;
  const b = msg.b.map((v) => num(v));
  return {
    ball: { p: { x: b[0], y: b[1], z: b[2] }, v: { x: b[3], y: b[4], z: b[5] } },
    offense: msg.o === 1 ? 1 : 0,
    full: Boolean(msg.fc),
    players: msg.p.map((a) => {
      const v = Array.isArray(a) ? a.map((x) => num(x)) : [];
      const flags = v[6] | 0;
      const s = {};
      FLAGS.forEach((k, i) => (s[k] = Boolean(flags & (1 << i))));
      return {
        x: v[0], z: v[1], jump: Math.max(0, v[2]), vx: v[3], vz: v[4], facing: v[5],
        ...s,
        chargeTime: v[7], hand: v[8] < 0 ? -1 : 1,
        move: v[9] >= 0 && MOVES[v[9]] ? { kind: MOVES[v[9]], t: v[10], from: v[11] < 0 ? -1 : 1 } : null,
        finish: v[12] >= 0 && FINISH[v[12]] ? { kind: FINISH[v[12]], t: v[13], phase: flags & (1 << 8) ? 'air' : 'gather', released: Boolean(flags & (1 << 7)) } : null,
        reach: v[14], reachSide: v[15] < 0 ? -1 : 1, deny: Math.sign(v[16]), passAnim: v[17], releases: v[18],
        contest: v[19], greenScale: v[20] || 1,
        stats: { pts: v[21], reb: v[22], ast: v[23], fgm: v[24], fga: v[25] },
      };
    }),
  };
}
