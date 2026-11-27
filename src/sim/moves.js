// Dribble moves as keyframed timelines (pure maths, no Three.js, so Node tests can check them).
//
// Each move switches the ball from one hand to the other. Everything here is in the player's own
// frame: `lateral` is metres to the player's right (+) or left (-), `ahead` is metres in front (+)
// or behind (-), `y` is the ball's height. Body pose values are joint angles in radians.
//
// - cross: a hesitation crossover in the style of Allen Iverson. Sell one way with a wide, low
//   pound dribble and a shoulder dip, then whip the ball low across the body and explode the other
//   way with a long lunge step.
// - btb: a fluid behind-the-back in the style of Jamal Crawford. Stay upright and loose, sweep the
//   ball back with a long straight arm, wrap it round the hips with a hip turn while the opposite
//   leg strides through, head stays level.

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
};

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
