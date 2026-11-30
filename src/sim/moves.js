// Dribble moves as keyframed timelines (pure maths, no Three.js, so Node tests can check them).
//
// Everything here is in the player's own
// frame: `lateral` is metres to the player's right (+) or left (-), `ahead` is metres in front (+)
// or behind (-), `y` is the ball's height. Body pose values are joint angles in radians.
//
// - cross: a hesitation crossover in the style of Allen Iverson. Sell one way with a wide, low
//   pound dribble and a shoulder dip, then whip the ball low across the body and explode the other
//   way with a long lunge step.
// - btb: a fluid behind-the-back in the style of Jamal Crawford. Stay upright and loose, sweep the
//   ball back with a long straight arm, wrap it round the hips with a hip turn while the opposite
//   leg strides through, head stays level.
// - inout: in-and-out. Fake the crossover (ball and body dip inward), then push the ball back out
//   to the same hand and burst that way.
// - hesi: hesitation. Rise up tall with a high hang dribble as if to pull up, then drop and explode
//   forward. Same hand.
// - legs: between the legs. Split the feet, bounce the ball through, switch hands.
// - spin: spin move. Pull the ball round the hip and turn a full circle toward the ball hand,
//   finish in the other hand and go forward.
//
// Each move says whether it `switches` hands and which way it bursts: 'switch' (toward the new
// hand's side), 'same' (toward the starting hand's side) or 'forward'.

export const BALL_R = 0.12;
export const DRIBBLE_SIDE = 0.32;
export const DRIBBLE_TOP = 0.95;

const smooth = (t) => t * t * (3 - 2 * t);

/** Smoothly interpolate a track of [t, value] keys (sorted by t). */
export function track(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, v0] = keys[i - 1];
      const [t1, v1] = keys[i];
      return v0 + (v1 - v0) * smooth((t - t0) / (t1 - t0));
    }
  }
  return keys[keys.length - 1][1];
}

/** Ball height for one bounce: falls from `a` (at t0) to the floor (at tb), rises to `b` (at t1). */
function bounceY(t, t0, tb, t1, a, b) {
  if (t <= tb) {
    const u = (t - t0) / (tb - t0);
    return BALL_R + (a - BALL_R) * (1 - u * u); // speeding up on the way down
  }
  const u = (t - tb) / (t1 - tb);
  return BALL_R + (b - BALL_R) * (1 - (1 - u) * (1 - u)); // slowing on the way up
}

export const MOVES = {
  cross: {
    switches: true,
    burstDir: 'switch',
    duration: 0.62,
    burstAt: 0.55, // when the explosive step happens
    burst: 3.2, // m/s toward the new side
    // ball path (lateral is a multiple of DRIBBLE_SIDE x the starting hand)
    lateral: [[0, 1], [0.2, 1.4], [0.4, 1.3], [0.57, 0], [0.75, -1.15], [1, -1]],
    ahead: [[0, 0.25], [0.2, 0.3], [0.4, 0.34], [0.57, 0.42], [0.75, 0.32], [1, 0.25]],
    y(t, y0, top) {
      if (t < 0.4) return bounceY(t, 0, 0.2, 0.4, y0, 0.55); // the low "sell" pound
      if (t < 0.75) return bounceY(t, 0.4, 0.57, 0.75, 0.55, 0.75); // the cross, low and quick
      return 0.75 + (top - 0.75) * smooth((t - 0.75) / 0.25);
    },
    speedScale: [[0, 0.6], [0.2, 0.3], [0.45, 0.3], [0.6, 1], [1, 1]], // hesitation slows you down
    // arms: [shoulder forward(-)/back(+), shoulder outward, elbow bend(-)]
    // "from" = the hand that starts with the ball, "to" = the hand that receives it
    fromArm: {
      rx: [[0, -0.5], [0.2, -0.3], [0.4, -0.65], [0.55, -0.55], [0.75, -0.2], [1, -0.1]],
      rz: [[0, 0.45], [0.2, 0.6], [0.4, 0.45], [0.55, -0.35], [0.75, 0.1], [1, 0.12]],
      ex: [[0, -0.5], [0.2, -0.65], [0.4, -0.5], [0.55, -0.6], [0.75, -0.4], [1, -0.38]],
    },
    toArm: {
      rx: [[0, -0.2], [0.2, -0.3], [0.4, -0.5], [0.55, -0.6], [0.75, -0.75], [1, -0.6]],
      rz: [[0, 0.2], [0.4, 0.1], [0.55, 0.35], [0.75, 0.55], [1, 0.35]],
      ex: [[0, -0.5], [0.4, -0.6], [0.75, -0.7], [1, -0.7]],
    },
    crouch: [[0, 0.2], [0.2, 0.6], [0.45, 0.65], [0.6, 0.6], [0.8, 0.45], [1, 0.15]],
    lean: [[0, -0.1], [0.2, -0.22], [0.4, -0.12], [0.55, 0.15], [0.75, 0.28], [1, 0.05]], // + toward new side
    twist: [[0, 0], [0.2, -0.12], [0.4, 0], [0.55, 0.18], [0.75, 0.1], [1, 0]], // + = from-shoulder back
    pitch: [[0, 0], [1, 0]], // extra forward bend
    fromLeg: { abd: [[0, 0], [0.2, 0.28], [0.4, 0.25], [0.55, 0.05], [1, 0]], hip: [[0, 0], [1, 0]] },
    toLeg: { abd: [[0, 0], [0.45, 0], [0.62, 0.2], [0.78, 0.45], [1, 0.08]], hip: [[0, 0], [0.6, 0], [0.78, -0.3], [1, 0]] },
  },
  btb: {
    switches: true,
    burstDir: 'switch',
    duration: 0.5,
    burstAt: 0.5,
    burst: 1.8,
    lateral: [[0, 1], [0.25, 1.2], [0.5, 0], [0.75, -1.2], [1, -1]],
    ahead: [[0, 0.25], [0.25, -0.15], [0.5, -0.45], [0.75, -0.15], [1, 0.25]],
    y(t, y0, top) {
      if (t < 0.25) return y0 + (0.8 - y0) * smooth(t / 0.25); // gather at the hip
      if (t < 0.75) return bounceY(t, 0.25, 0.5, 0.75, 0.8, 0.75); // bounce behind the back
      return 0.75 + (top - 0.75) * smooth((t - 0.75) / 0.25);
    },
    speedScale: [[0, 0.85], [1, 0.85]], // stays in stride
    fromArm: {
      // long, nearly straight sweep back behind the hips
      rx: [[0, -0.5], [0.25, 0.5], [0.45, 0.95], [0.6, 0.75], [0.8, 0.2], [1, 0]],
      rz: [[0, 0.3], [0.25, 0.35], [0.45, -0.1], [0.6, -0.35], [0.8, 0.1], [1, 0.15]],
      ex: [[0, -0.5], [0.25, -0.3], [0.45, -0.15], [0.6, -0.35], [1, -0.38]],
    },
    toArm: {
      rx: [[0, 0], [0.3, 0.1], [0.55, 0.45], [0.75, 0.1], [1, -0.6]],
      rz: [[0, 0.15], [0.3, 0.2], [0.55, 0.3], [0.75, 0.45], [1, 0.35]],
      ex: [[0, -0.4], [0.55, -0.5], [0.75, -0.6], [1, -0.7]],
    },
    crouch: [[0, 0.1], [0.3, 0.25], [0.5, 0.3], [0.8, 0.2], [1, 0.1]],
    lean: [[0, 0], [0.5, 0.06], [0.8, 0.14], [1, 0.03]],
    twist: [[0, 0], [0.3, 0.25], [0.5, 0.42], [0.75, 0.15], [1, 0]],
    pitch: [[0, 0], [0.5, -0.12], [1, 0]], // stays tall, leans back a touch
    fromLeg: { abd: [[0, 0], [1, 0]], hip: [[0, 0], [0.4, 0.3], [0.7, 0.15], [1, 0]] },
    toLeg: { abd: [[0, 0], [0.5, 0.1], [1, 0]], hip: [[0, 0], [0.4, -0.5], [0.7, -0.3], [1, 0]] },
  },
  // For the moves below, "from" is always the hand that starts with the ball and "to" the other
  // one, even when the ball stays in the same hand. lean + is toward the "to" side.
  inout: {
    switches: false,
    burstDir: 'same',
    duration: 0.55,
    burstAt: 0.6,
    burst: 3.0,
    lateral: [[0, 1], [0.3, 0.2], [0.5, 0.3], [0.78, 1.3], [1, 1]],
    ahead: [[0, 0.25], [0.3, 0.42], [0.55, 0.38], [0.8, 0.3], [1, 0.25]],
    y(t, y0, top) {
      if (t < 0.5) return bounceY(t, 0, 0.26, 0.5, y0, 0.62); // dip inward, low
      return bounceY(t, 0.5, 0.7, 1, 0.62, top); // push it back out
    },
    speedScale: [[0, 0.6], [0.3, 0.35], [0.55, 0.35], [0.65, 1], [1, 1]],
    fromArm: {
      rx: [[0, -0.5], [0.3, -0.7], [0.55, -0.6], [0.8, -0.4], [1, -0.45]],
      rz: [[0, 0.35], [0.3, -0.3], [0.55, -0.15], [0.8, 0.55], [1, 0.3]],
      ex: [[0, -0.6], [0.3, -0.5], [0.8, -0.7], [1, -0.75]],
    },
    toArm: {
      rx: [[0, -0.6], [1, -0.6]],
      rz: [[0, 0.5], [0.3, 0.3], [0.8, 0.6], [1, 0.55]],
      ex: [[0, -1.2], [1, -1.2]],
    },
    crouch: [[0, 0.2], [0.3, 0.55], [0.7, 0.6], [1, 0.15]],
    lean: [[0, 0], [0.3, 0.24], [0.5, 0.12], [0.72, -0.26], [1, 0]], // sell inward, then go back out
    twist: [[0, 0], [0.3, 0.12], [0.6, -0.08], [1, 0]],
    pitch: [[0, 0], [1, 0]],
    fromLeg: { abd: [[0, 0], [0.55, 0], [0.8, 0.4], [1, 0.05]], hip: [[0, 0], [0.8, -0.2], [1, 0]] },
    toLeg: { abd: [[0, 0], [0.3, 0.3], [0.5, 0.2], [0.75, 0], [1, 0]], hip: [[0, 0], [1, 0]] },
  },
  hesi: {
    switches: false,
    burstDir: 'forward',
    duration: 0.62,
    burstAt: 0.6,
    burst: 3.2,
    lateral: [[0, 1], [0.3, 1.15], [0.6, 1.1], [1, 1]],
    ahead: [[0, 0.25], [0.3, 0.32], [0.6, 0.3], [0.8, 0.45], [1, 0.3]],
    y(t, y0, top) {
      if (t < 0.4) return bounceY(t, 0, 0.18, 0.4, y0, top + 0.12); // high "hang" dribble
      if (t < 0.55) return top + 0.12; // hang it at the hip as you rise
      return bounceY(t, 0.55, 0.75, 1, top + 0.12, top); // then attack
    },
    speedScale: [[0, 0.5], [0.15, 0.12], [0.55, 0.15], [0.68, 1.15], [1, 1.1]],
    fromArm: {
      rx: [[0, -0.5], [0.4, -0.75], [0.55, -0.8], [0.75, -0.4], [1, -0.45]],
      rz: [[0, 0.3], [0.4, 0.4], [1, 0.3]],
      ex: [[0, -0.7], [0.4, -0.95], [0.55, -1.0], [1, -0.75]],
    },
    toArm: {
      rx: [[0, -0.6], [0.4, -0.3], [0.7, -0.5], [1, -0.6]],
      rz: [[0, 0.5], [0.4, 0.3], [1, 0.5]],
      ex: [[0, -1.2], [0.4, -0.8], [1, -1.2]],
    },
    crouch: [[0, 0.15], [0.3, -0.35], [0.55, -0.3], [0.7, 0.55], [1, 0.25]], // rise tall, then drop
    lean: [[0, 0], [1, 0]],
    twist: [[0, 0], [0.4, -0.1], [0.7, 0.05], [1, 0]],
    pitch: [[0, 0], [0.3, -0.22], [0.55, -0.18], [0.72, 0.3], [1, 0.1]], // eyes up the rim, then attack
    fromLeg: { abd: [[0, 0], [1, 0]], hip: [[0, 0], [0.7, 0], [0.85, 0.25], [1, 0]] },
    toLeg: { abd: [[0, 0], [1, 0]], hip: [[0, 0], [0.7, -0.1], [0.85, -0.4], [1, 0]] },
  },
  legs: {
    switches: true,
    burstDir: 'switch',
    duration: 0.48,
    burstAt: 0.55,
    burst: 2.6,
    // through the split stance: the "to" foot steps forward, the ball bounces between the feet
    lateral: [[0, 1], [0.3, 0.75], [0.5, 0], [0.62, -0.7], [1, -1]],
    ahead: [[0, 0.25], [0.25, 0.12], [0.5, 0.04], [0.75, 0.12], [1, 0.25]],
    y(t, y0, top) {
      return bounceY(t, 0, 0.48, 1, y0, top); // low by the time it reaches the middle
    },
    speedScale: [[0, 0.6], [0.5, 0.45], [0.65, 1], [1, 1]],
    fromArm: {
      rx: [[0, -0.5], [0.3, -0.35], [0.5, -0.25], [0.7, 0], [1, 0]],
      rz: [[0, 0.3], [0.3, 0.05], [0.5, -0.1], [0.8, 0.15], [1, 0.15]],
      ex: [[0, -0.6], [0.5, -0.35], [1, -0.4]],
    },
    toArm: {
      rx: [[0, -0.2], [0.5, -0.3], [0.75, -0.45], [1, -0.6]],
      rz: [[0, 0.2], [0.5, 0.15], [0.75, 0.35], [1, 0.35]],
      ex: [[0, -0.5], [0.5, -0.4], [1, -0.7]],
    },
    crouch: [[0, 0.2], [0.3, 0.55], [0.6, 0.6], [1, 0.2]],
    lean: [[0, 0], [0.5, 0.05], [0.8, 0.18], [1, 0.03]],
    twist: [[0, 0], [0.5, 0.15], [1, 0]],
    pitch: [[0, 0], [1, 0]],
    fromLeg: { abd: [[0, 0], [0.3, 0.2], [0.7, 0.2], [1, 0]], hip: [[0, 0], [0.3, 0.35], [0.7, 0.3], [1, 0]] },
    toLeg: { abd: [[0, 0], [0.3, 0.2], [0.7, 0.2], [1, 0]], hip: [[0, 0], [0.3, -0.55], [0.7, -0.5], [1, 0]] },
  },
  spin: {
    switches: true,
    burstDir: 'forward',
    duration: 0.7,
    burstAt: 0.72,
    burst: 2.8,
    spin: true, // the player turns a full circle toward the ball hand during the move
    // pulled round at the hip on the ball-hand side, then dropped into the other hand
    lateral: [[0, 1], [0.2, 1.25], [0.7, 1.15], [0.86, 0.1], [1, -1]],
    ahead: [[0, 0.25], [0.2, 0.05], [0.68, 0.12], [0.8, 0.42], [0.9, 0.38], [1, 0.25]], // swings out in front to change hands
    y(t, y0, top) {
      if (t < 0.15) return y0 + (0.85 - y0) * smooth(t / 0.15); // gather it
      if (t < 0.7) return 0.85; // carried round through the spin
      return bounceY(t, 0.7, 0.86, 1, 0.85, top);
    },
    speedScale: [[0, 0.5], [0.6, 0.35], [0.75, 1], [1, 1]],
    fromArm: {
      rx: [[0, -0.5], [0.2, -0.35], [0.7, -0.35], [0.85, -0.5], [1, 0]],
      rz: [[0, 0.3], [0.2, 0.6], [0.7, 0.6], [0.85, 0.1], [1, 0.15]],
      ex: [[0, -0.6], [0.2, -0.5], [0.7, -0.5], [1, -0.4]],
    },
    toArm: {
      rx: [[0, -0.5], [0.3, -0.7], [0.7, -0.6], [1, -0.6]],
      rz: [[0, 0.4], [0.3, -0.1], [0.7, 0], [0.9, 0.4], [1, 0.35]],
      ex: [[0, -1.0], [0.3, -1.4], [0.7, -1.3], [1, -0.7]],
    },
    crouch: [[0, 0.2], [0.2, 0.5], [0.7, 0.5], [1, 0.2]],
    lean: [[0, 0], [1, 0]],
    twist: [[0, 0], [0.2, 0.2], [0.7, 0.1], [1, 0]],
    pitch: [[0, 0], [0.2, 0.12], [0.7, 0.12], [1, 0.05]],
    fromLeg: { abd: [[0, 0], [1, 0]], hip: [[0, 0], [1, 0]] },
    toLeg: { abd: [[0, 0], [1, 0]], hip: [[0, 0], [1, 0]] },
  },
};

/**
 * Pick a dribble move from a right-stick flick, relative to the player and the ball hand.
 * @param right    flick component toward the player's right (any length)
 * @param forward  flick component toward where the player faces
 * @param hand     1 = ball in the right hand, -1 = left
 * Zones (mirrored for the left hand), measured from straight ahead toward the ball hand:
 *   within 45°: hesitation · 45–112.5° toward the ball hand: in-and-out ·
 *   45–112.5° toward the other hand: crossover · 112.5–157.5° back on the ball-hand side: spin ·
 *   112.5–157.5° back on the other side: behind the back · straight back (within 22.5°): between the legs
 */
export function classifyFlick(right, forward, hand) {
  const deg = (Math.atan2(right * hand, forward) * 180) / Math.PI; // + = toward the ball hand
  const a = Math.abs(deg);
  if (a <= 45) return 'hesi';
  if (a >= 157.5) return 'legs';
  if (a <= 112.5) return deg > 0 ? 'inout' : 'cross';
  return deg > 0 ? 'spin' : 'btb';
}

/**
 * Ball position for a move at progress t (0..1).
 * @param from  1 = started in the right hand, -1 = left
 * @param y0    ball height when the move started
 */
export function moveBall(kind, t, from, y0, top = DRIBBLE_TOP) {
  const m = MOVES[kind];
  return {
    lateral: DRIBBLE_SIDE * from * track(m.lateral, t),
    ahead: track(m.ahead, t),
    y: m.y(t, y0, top),
  };
}

/** Body pose offsets for a move at progress t (signs relative to the hands, see MOVES). */
export function movePose(kind, t) {
  const m = MOVES[kind];
  const arm = (a) => ({ rx: track(a.rx, t), rz: track(a.rz, t), ex: track(a.ex, t) });
  const leg = (l) => ({ abd: track(l.abd, t), hip: track(l.hip, t) });
  return {
    fromArm: arm(m.fromArm),
    toArm: arm(m.toArm),
    crouch: track(m.crouch, t),
    lean: track(m.lean, t),
    twist: track(m.twist, t),
    pitch: track(m.pitch, t),
    fromLeg: leg(m.fromLeg),
    toLeg: leg(m.toLeg),
    // blend in and out so the move joins the normal dribble smoothly
    weight: Math.min(1, t / 0.08, (1 - t) / 0.12),
  };
}

export const moveSpeedScale = (kind, t) => track(MOVES[kind].speedScale, t);
