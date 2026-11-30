// Turns tracked hands into the game's normal input (the same fields the keyboard and controller
// produce), so the game itself doesn't know hands are involved. Pure: no camera, no DOM.
//
// Layout (from the player's point of view, picture mirrored like a mirror):
//   LEFT hand  = joystick. Move it away from its centre point to run that way (up = forward).
//                Push it far out to sprint. The centre is set by calibrate() (hold still).
//   RIGHT hand = actions. Pinch and hold = charge the shot; open = release (shoot).
//                Quick swipe = dribble move in the swipe's direction (same as a right-stick flick).
//                Make a fist = ball-machine pass (Freestyle) / pass later.
// With only one hand in view it is treated by which half of the picture it is in.
import { pinchRatio, updatePinch, isFist, palmCentre, handSize, fingersUp } from './handGestures.js';

export const HAND_CFG = {
  stickRadius: 0.11, // how far (in picture widths) the left hand moves for full speed
  deadzone: 0.22, // fraction of stickRadius that does nothing
  sprintAt: 1.35, // push past this many radii to sprint
  swipeSpeed: 1.4, // picture widths per second (e.g. 20% of the picture in about 0.14 s)
  swipeRearm: 0.5, // speed must drop below this before the next swipe counts
  swipeCooldown: 0.4, // seconds between swipes
  fistHold: 0.2, // seconds a fist must be held to count
  lostGrace: 0.25, // keep a pinch "held" this long if the right hand drops out of view
  smoothing: 0.35, // 0..1, how much of the old position is kept each camera frame (jitter filter)
  pinchOn: 0.28, // pinch starts below this thumb-index gap (in hand sizes); stops above pinchOn + 0.12
};

/** Mirror the picture so moving your real left hand left moves it left on screen. */
const mirrorPoint = (p) => ({ x: 1 - p.x, y: p.y });

/**
 * Split detected hands into {left, right} by where they are in the mirrored picture.
 * @param hands array of landmark arrays (raw camera coordinates)
 */
export function assignHands(hands) {
  const withX = hands.filter(Boolean).map((lm) => ({ lm, x: 1 - palmCentre(lm).x }));
  if (withX.length === 0) return { left: null, right: null };
  if (withX.length === 1) return withX[0].x < 0.5 ? { left: withX[0].lm, right: null } : { left: null, right: withX[0].lm };
  withX.sort((a, b) => a.x - b.x);
  return { left: withX[0].lm, right: withX[withX.length - 1].lm };
}

export function makeHandInput(cfg = {}) {
  const c = { ...HAND_CFG, ...cfg };
  const st = {
    centre: { x: 0.27, y: 0.55 }, // default left-hand centre (mirrored picture coords)
    leftPos: null,
    rightPos: null,
    rightVel: { x: 0, y: 0 },
    pinching: false,
    rightLostFor: 0,
    swipeArmed: true,
    swipeCooldown: 0,
    fistTime: 0,
    fistFired: false,
    calib: null, // {sumX, sumY, n, time}
    lastFingers: 0,
  };
  const smoothTo = (old, p) => (old ? { x: old.x + (p.x - old.x) * (1 - c.smoothing), y: old.y + (p.y - old.y) * (1 - c.smoothing) } : { ...p });

  return {
    state: st,
    /** change sensitivity settings on the fly (stickRadius, swipeSpeed, pinchOn, ...) */
    setConfig(cfg) {
      Object.assign(c, cfg);
    },
    get config() {
      return c;
    },
    /** Start a calibration: the left hand's average position over `seconds` becomes its centre. */
    calibrate(seconds = 1.0) {
      st.calib = { sumX: 0, sumY: 0, n: 0, time: seconds };
    },
    get calibrating() {
      return Boolean(st.calib);
    },

    /**
     * One camera frame.
     * @param hands  array of landmark arrays (0, 1 or 2 hands), raw camera coordinates
     * @param dt     seconds since the previous camera frame
     * @returns input fields: forward, right, sprint, shoot (held), flick ({right, forward} or null),
     *          pass (edge), hands: {left, right} (which were seen), pinch ratio, fingers
     */
    update(hands, dt) {
      const { left, right } = assignHands(hands || []);
      const out = { forward: 0, right: 0, sprint: false, shoot: false, flick: null, pass: false, seen: { left: Boolean(left), right: Boolean(right) } };

      // ----- left hand: joystick -----
      if (left) {
        const p = mirrorPoint(palmCentre(left));
        st.leftPos = smoothTo(st.leftPos, p);
        if (st.calib) {
          st.calib.sumX += st.leftPos.x;
          st.calib.sumY += st.leftPos.y;
          st.calib.n++;
          st.calib.time -= dt;
          if (st.calib.time <= 0 && st.calib.n > 0) {
            st.centre = { x: st.calib.sumX / st.calib.n, y: st.calib.sumY / st.calib.n };
            st.calib = null;
          }
        } else {
          const dx = (st.leftPos.x - st.centre.x) / c.stickRadius;
          const dy = (st.leftPos.y - st.centre.y) / c.stickRadius;
          const m = Math.hypot(dx, dy);
          if (m > c.deadzone) {
            const amount = Math.min(1, (m - c.deadzone) / (1 - c.deadzone));
            out.right = (dx / m) * amount;
            out.forward = (-dy / m) * amount; // hand up (smaller y) = forward
            out.sprint = m > c.sprintAt;
          }
        }
      } else {
        st.leftPos = null; // hand gone: stop
      }

      // ----- right hand: pinch to shoot, swipe for moves, fist to pass -----
      st.swipeCooldown = Math.max(0, st.swipeCooldown - dt);
      if (right) {
        st.rightLostFor = 0;
        const p = mirrorPoint(palmCentre(right));
        const prev = st.rightPos;
        st.rightPos = smoothTo(prev, p);
        if (prev && dt > 0) {
          // velocity in picture units per second (lightly smoothed)
          const vx = (st.rightPos.x - prev.x) / dt;
          const vy = (st.rightPos.y - prev.y) / dt;
          st.rightVel = { x: st.rightVel.x * 0.4 + vx * 0.6, y: st.rightVel.y * 0.4 + vy * 0.6 };
        }
        st.pinching = updatePinch(st.pinching, pinchRatio(right), c.pinchOn, c.pinchOn + 0.12);
        out.shoot = st.pinching;
        out.pinchRatio = pinchRatio(right);

        // swipe = a fast movement while not pinching; one per swipe
        const speed = Math.hypot(st.rightVel.x, st.rightVel.y);
        if (!st.pinching && st.swipeArmed && st.swipeCooldown === 0 && speed > c.swipeSpeed) {
          out.flick = { right: st.rightVel.x / speed, forward: -st.rightVel.y / speed };
          st.swipeArmed = false;
          st.swipeCooldown = c.swipeCooldown;
        } else if (!st.swipeArmed && speed < c.swipeRearm) {
          st.swipeArmed = true;
        }

        // fist held briefly = pass (fires once per fist)
        if (isFist(right) && !st.pinching) {
          st.fistTime += dt;
          if (st.fistTime >= c.fistHold && !st.fistFired) {
            out.pass = true;
            st.fistFired = true;
          }
        } else {
          st.fistTime = 0;
          st.fistFired = false;
        }
        st.lastFingers = fingersUp(right);
        out.size = handSize(right);
      } else {
        // right hand out of view: keep a pinch briefly (tracking blips), then let go
        st.rightLostFor += dt;
        if (st.pinching && st.rightLostFor < c.lostGrace) out.shoot = true;
        else st.pinching = false;
        st.rightPos = null;
        st.rightVel = { x: 0, y: 0 };
        st.fistTime = 0;
      }
      out.fingers = st.lastFingers;
      return out;
    },
  };
}
