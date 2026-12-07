// Procedural locomotion maths (pure, no Three.js, so Node tests can check it):
// - a running/walking gait whose stride and cadence follow speed, with planted feet that move
//   backward at exactly the body's speed while on the ground (so they don't slide),
// - a two-bone leg IK solve (hip + knee) so a foot reaches its target,
// - a damped spring for secondary motion (things that lag and settle).

/** Leg proportions in the astronaut's local units (see astronaut.js). */
export const LEG = { thigh: 0.45, shin: 0.43, ankleH: 0.065, hipY: 0.95, hipX: 0.12 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => t * t * (3 - 2 * t);

/** Piecewise-linear lookup in [[x, y], ...] (sorted by x). */
export function ramp(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    if (x <= x1) {
      const [x0, y0] = points[i - 1];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return points[points.length - 1][1];
}

/**
 * Gait for a given ground speed (m/s).
 * cadence: steps per second; duty: fraction of the cycle each foot is on the ground;
 * freq: full cycles (two steps) per second; stance: distance a planted foot travels under the body;
 * lift: swing-foot height.
 */
export function gaitParams(speed) {
  // tuned so a planted foot stays within reach of these legs (thigh + shin = 0.88)
  // quick, light steps: an athlete's cadence (about 3.6 steps/s jogging, 4.3 sprinting) and a short
  // ground contact, so the legs cycle instead of sliding in a long, low lunge
  const cadence = ramp([[0, 2.0], [1.5, 2.4], [5.2, 3.6], [7.8, 4.3]], speed);
  const duty = ramp([[0, 0.62], [1.5, 0.56], [5.2, 0.27], [7.8, 0.21]], speed);
  const freq = cadence / 2;
  const stance = (speed * duty) / freq; // foot speed while planted = speed exactly
  // the swing foot comes well off the floor at speed (heel kick, knee drive)
  const lift = (0.05 + 0.24 * clamp(speed / 7.8, 0, 1)) * clamp(speed / 0.6, 0, 1);
  return { cadence, duty, freq, stance, lift };
}

/**
 * Where one foot is in its cycle. u = 0..1 (0 = foot touches down at the front).
 * Returns fwd (metres ahead of the hip along the direction of travel), up (metres off the
 * ground) and whether it is planted.
 */
export function footCycle(u, duty, stance, lift) {
  u = ((u % 1) + 1) % 1;
  if (u < duty) {
    return { fwd: stance / 2 - (stance * u) / duty, up: 0, planted: true };
  }
  const w = (u - duty) / (1 - duty);
  // the foot lingers behind as the heel kicks up, then the knee drives it forward to land softly
  const fw = smooth(clamp((w - 0.12) / 0.88, 0, 1));
  return { fwd: -stance / 2 + stance * fw, up: lift * Math.sin(Math.PI * Math.pow(w, 0.75)), planted: false };
}

/**
 * Two-bone leg IK. Target is the ankle position relative to the hip joint, in the hip's frame:
 * dx = outward-left (+x), dy = up (negative = below), dz = forward.
 * Returns joint angles for a hip using Euler order 'ZYX' (pitch first, then sideways):
 * hipX (negative swings the leg forward), hipZ (positive swings it toward +x), knee (positive
 * bends the shin back). Unreachable targets give a straight leg pointing at the target.
 */
export function solveLegIK(dx, dy, dz, L1 = LEG.thigh, L2 = LEG.shin) {
  const hipZ = Math.atan2(dx, -dy);
  const down = Math.hypot(dx, dy); // distance below the hip within the leg's swing plane
  let D = Math.hypot(down, dz);
  D = clamp(D, Math.abs(L1 - L2) + 0.05, L1 + L2 - 1e-6);
  const theta = Math.atan2(dz, down); // forward of straight down
  const cosKnee = clamp((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1);
  const knee = Math.PI - Math.acos(cosKnee);
  const cosA = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1);
  const hipX = -(theta + Math.acos(cosA));
  return { hipX, hipZ, knee };
}

/** Forward kinematics for the same chain (used by tests and to place the foot). */
export function legFK(hipX, hipZ, knee, L1 = LEG.thigh, L2 = LEG.shin) {
  // in the swing plane: thigh then shin, both hanging along -y before rotation
  const y1 = -L1 * Math.cos(hipX) - L2 * Math.cos(hipX + knee);
  const z1 = -L1 * Math.sin(hipX) - L2 * Math.sin(hipX + knee);
  // then the whole plane swings sideways about z
  return { x: -y1 * Math.sin(hipZ), y: y1 * Math.cos(hipZ), z: z1 };
}

/** A damped spring that chases a target (for overlap and settle). dampingRatio < 1 overshoots. */
export function makeSpring(stiffness = 200, dampingRatio = 0.7, value = 0) {
  const s = { value, vel: 0, stiffness, damping: 2 * dampingRatio * Math.sqrt(stiffness) };
  s.step = (target, dt) => {
    // sub-step so big frames stay stable
    const n = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const acc = s.stiffness * (target - s.value) - s.damping * s.vel;
      s.vel += acc * h;
      s.value += s.vel * h;
    }
    return s.value;
  };
  return s;
}
