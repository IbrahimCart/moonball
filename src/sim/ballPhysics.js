// Ball physics with normal Earth gravity. Pure math (no Three.js), so it runs in Node tests.
// Vectors are plain {x, y, z} objects in metres; see courtDims.js for the axes.
import { COURT } from '../courtDims.js';
import { layout, fenceFrontZ, MIRROR } from './layout.js';

export const BALL_RADIUS = 0.12;
export const GRAVITY = 9.81;

const RESTITUTION = { ground: 0.78, rim: 0.58, board: 0.6, fence: 0.35, pole: 0.5 };
const RIM_TUBE = 0.011;
const BOARD_THICK = 0.05;
const POLE = { z: COURT.baselineZ - 1.0, radius: 0.12, height: 3.6 };
const NET_DEPTH = 0.42;

export function createBall(x = 0, y = BALL_RADIUS, z = 0) {
  return {
    p: { x, y, z },
    v: { x: 0, y: 0, z: 0 },
    scored: false, // already counted a basket during this shot
    touchedRim: false,
    touchedBoard: false,
  };
}

/** Launch the ball as a shot: resets per-shot flags. */
export function launchBall(ball, from, velocity) {
  ball.p = { ...from };
  ball.v = { ...velocity };
  ball.scored = false;
  ball.touchedRim = false;
  ball.touchedBoard = false;
}

function reflect(v, n, e, tangentKeep = 0.92) {
  const vn = v.x * n.x + v.y * n.y + v.z * n.z;
  if (vn >= 0) return false; // already moving away
  // split into normal and tangential parts
  const tx = v.x - vn * n.x;
  const ty = v.y - vn * n.y;
  const tz = v.z - vn * n.z;
  v.x = tx * tangentKeep - e * vn * n.x;
  v.y = ty * tangentKeep - e * vn * n.y;
  v.z = tz * tangentKeep - e * vn * n.z;
  return -vn; // impact speed
}

function collideRim(ball, events) {
  const r = BALL_RADIUS;
  const dx = ball.p.x;
  const dz = ball.p.z - COURT.hoopZ;
  const h = Math.hypot(dx, dz);
  if (h < 1e-6) return;
  // closest point on the rim circle
  const px = (dx / h) * COURT.rimRadius;
  const pz = COURT.hoopZ + (dz / h) * COURT.rimRadius;
  const py = COURT.rimHeight;
  let nx = ball.p.x - px;
  let ny = ball.p.y - py;
  let nz = ball.p.z - pz;
  const d = Math.hypot(nx, ny, nz);
  const minD = r + RIM_TUBE;
  if (d >= minD || d < 1e-9) return;
  nx /= d;
  ny /= d;
  nz /= d;
  ball.p.x = px + nx * minD;
  ball.p.y = py + ny * minD;
  ball.p.z = pz + nz * minD;
  const speed = reflect(ball.v, { x: nx, y: ny, z: nz }, RESTITUTION.rim, 0.88);
  if (speed) {
    ball.touchedRim = true;
    events.push({ type: 'rim', speed });
  }
}

function collideBox(ball, min, max, e, type, events) {
  const r = BALL_RADIUS;
  const cx = Math.min(Math.max(ball.p.x, min.x), max.x);
  const cy = Math.min(Math.max(ball.p.y, min.y), max.y);
  const cz = Math.min(Math.max(ball.p.z, min.z), max.z);
  let nx = ball.p.x - cx;
  let ny = ball.p.y - cy;
  let nz = ball.p.z - cz;
  const d = Math.hypot(nx, ny, nz);
  if (d >= r) return false;
  if (d < 1e-9) {
    // centre inside the box: push out the front (+z) face
    nx = 0;
    ny = 0;
    nz = 1;
    ball.p.z = max.z + r;
  } else {
    nx /= d;
    ny /= d;
    nz /= d;
    ball.p.x = cx + nx * r;
    ball.p.y = cy + ny * r;
    ball.p.z = cz + nz * r;
  }
  const speed = reflect(ball.v, { x: nx, y: ny, z: nz }, e);
  if (speed) events.push({ type, speed });
  return Boolean(speed);
}

function collideBoard(ball, events) {
  const w = COURT.backboardWidth / 2;
  const hit = collideBox(
    ball,
    { x: -w, y: COURT.backboardBottom, z: COURT.backboardZ - BOARD_THICK },
    { x: w, y: COURT.backboardBottom + COURT.backboardHeight, z: COURT.backboardZ },
    RESTITUTION.board,
    'board',
    events
  );
  if (hit) ball.touchedBoard = true;
}

function collidePole(ball, events) {
  if (ball.p.y > POLE.height) return;
  const dx = ball.p.x;
  const dz = ball.p.z - POLE.z;
  const d = Math.hypot(dx, dz);
  const minD = BALL_RADIUS + POLE.radius;
  if (d >= minD || d < 1e-9) return;
  const n = { x: dx / d, y: 0, z: dz / d };
  ball.p.x = n.x * minD;
  ball.p.z = POLE.z + n.z * minD;
  const speed = reflect(ball.v, n, RESTITUTION.pole);
  if (speed) events.push({ type: 'pole', speed });
}

function collideGroundAndFence(ball, dt, events) {
  const r = BALL_RADIUS;
  if (ball.p.y < r) {
    ball.p.y = r;
    if (ball.v.y < 0) {
      const speed = -ball.v.y;
      ball.v.y = speed > 0.4 ? speed * RESTITUTION.ground : 0;
      ball.v.x *= 0.9;
      ball.v.z *= 0.9;
      if (speed > 0.4) events.push({ type: 'ground', speed });
    }
  }
  // rolling friction when resting on the ground
  if (ball.p.y <= r + 1e-4 && Math.abs(ball.v.y) < 1e-3) {
    const k = Math.max(0, 1 - 0.8 * dt);
    ball.v.x *= k;
    ball.v.z *= k;
  }
  const fx = COURT.fenceX - r;
  const zb = COURT.fenceBackZ + r;
  const zf = fenceFrontZ() - r; // (behind the far baseline on a full court)
  if (ball.p.x > fx || ball.p.x < -fx) {
    ball.p.x = Math.sign(ball.p.x) * fx;
    if (Math.sign(ball.v.x) === Math.sign(ball.p.x)) {
      events.push({ type: 'fence', speed: Math.abs(ball.v.x) });
      ball.v.x *= -RESTITUTION.fence;
    }
  }
  if (ball.p.z < zb) {
    ball.p.z = zb;
    if (ball.v.z < 0) {
      events.push({ type: 'fence', speed: -ball.v.z });
      ball.v.z *= -RESTITUTION.fence;
    }
  }
  if (ball.p.z > zf) {
    ball.p.z = zf;
    if (ball.v.z > 0) {
      events.push({ type: 'fence', speed: ball.v.z });
      ball.v.z *= -RESTITUTION.fence;
    }
  }
}

/** True when the ball centre crossed the rim plane downward, inside the hoop. */
export function crossedHoop(prevY, ball) {
  if (!(prevY >= COURT.rimHeight && ball.p.y < COURT.rimHeight && ball.v.y < 0)) return false;
  const h = Math.hypot(ball.p.x, ball.p.z - COURT.hoopZ);
  return h < COURT.rimRadius - BALL_RADIUS * 0.35;
}

/**
 * Advance the ball by dt seconds. Returns a list of events:
 * {type: 'rim'|'board'|'ground'|'fence'|'pole', speed} and {type: 'score'}.
 */
export function stepBall(ball, dt, events = []) {
  const steps = Math.max(1, Math.ceil(dt / (1 / 480)));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const prevY = ball.p.y;
    ball.v.y -= GRAVITY * h;
    ball.p.x += ball.v.x * h;
    ball.p.y += ball.v.y * h;
    ball.p.z += ball.v.z * h;

    // the near hoop, and on a full court the far one (the same code on the mirrored ball)
    hoopStep(ball, prevY, h, events, 0);
    if (layout.full) {
      flip(ball);
      hoopStep(ball, prevY, h, events, 1);
      flip(ball);
    }
    collideGroundAndFence(ball, h, events);
  }
  return events;
}

/** mirror the ball into the other half of the court (its own inverse) */
function flip(ball) {
  ball.p.x = -ball.p.x;
  ball.p.z = MIRROR - ball.p.z;
  ball.v.x = -ball.v.x;
  ball.v.z = -ball.v.z;
}

/** rim, backboard, pole, scoring and net for one hoop (the ball in that hoop's frame) */
function hoopStep(ball, prevY, h, events, hoop) {
  collideRim(ball, events);
  collideBoard(ball, events);
  collidePole(ball, events);
  if (!ball.scored && crossedHoop(prevY, ball)) {
    ball.scored = true;
    events.push({ type: 'score', swish: !ball.touchedRim && !ball.touchedBoard, hoop });
  }
  // the net slows the ball down while it falls through
  const inNet =
    ball.p.y < COURT.rimHeight &&
    ball.p.y > COURT.rimHeight - NET_DEPTH &&
    Math.hypot(ball.p.x, ball.p.z - COURT.hoopZ) < COURT.rimRadius;
  if (inNet) {
    const k = Math.max(0, 1 - 4 * h);
    ball.v.x *= k;
    ball.v.z *= k;
    ball.v.y *= Math.max(0, 1 - 1.5 * h);
  }
}

/** True when the ball is basically lying still on the ground. */
export function isResting(ball) {
  return ball.p.y <= BALL_RADIUS + 0.01 && Math.hypot(ball.v.x, ball.v.y, ball.v.z) < 0.15;
}
