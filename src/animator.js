// Procedural animation for an astronaut rig (see astronaut.js). Built from:
// 1. an athletic ready stance (knees bent, hips low, chest forward, light bounce, guard arm out),
// 2. a speed-matched gait (stride and cadence follow speed, arms swing against the legs,
//    hips and shoulders counter-rotate),
// 3. planted feet: two-bone leg IK puts each foot exactly on its target, and planted feet move
//    back at the body's speed so they don't slide,
// 4. momentum: lean into acceleration, lean back when braking, bank into turns, step when turning,
// 5. overlap: springs make the head, backpack, arms, crouch and lean lag and settle,
// 6. jump-shot mechanics: dip to load, rise into the set point, release, hold the follow-through
//    (wrist snapped down), and absorb the landing.
import { gaitParams, footCycle, solveLegIK, makeSpring, ramp, LEG } from './sim/gait.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clamp01 = (v) => clamp(v, 0, 1);
const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

export function makeAnimator(rig) {
  const st = {
    phase: 0,
    time: 0,
    speed: 0,
    prevVel: null,
    ax: 0,
    az: 0,
    prevFacing: null,
    turnRate: 0,
    prevJump: 0,
    land: 0,
    followTime: Infinity,
    prevHipsY: LEG.hipY,
    hipsVy: 0,
    hipsAy: 0,
  };
  const sp = {
    drop: makeSpring(320, 0.6, 0.1),
    pitch: makeSpring(170, 0.65, 0.2),
    roll: makeSpring(140, 0.7),
    headX: makeSpring(240, 0.5),
    pack: makeSpring(110, 0.3),
  };
  const armSprings = () => ({ rx: makeSpring(), rz: makeSpring(), ex: makeSpring(), wx: makeSpring() });
  const armSp = { L: armSprings(), R: armSprings() };

  const anim = { drop: 0.1 };
  // the ankle undoes the leg's turn (pelvis yaw, then sideways swing, then pitch) to keep the sole flat
  rig.legL.ankle.rotation.order = 'XZY';
  rig.legR.ankle.rotation.order = 'XZY';

  /**
   * @param s {
   *   vel:{x,z} world m/s, facing (radians), hasBall, dribble (bool), hand (1 right, -1 left),
   *   ballY (world), move (movePose output or null), charging, chargeTime (s), meter (0..1.3),
   *   released (true on the frame the shot leaves), jump (m) }
   */
  anim.update = (dt, s) => {
    if (dt <= 0) return;
    st.time += dt;
    const H = rig.height;
    const B = rig.build;
    const f = s.facing;
    const sinF = Math.sin(f);
    const cosF = Math.cos(f);

    // ----- motion measurements -----
    const speedNow = Math.hypot(s.vel.x, s.vel.z);
    st.speed = lerp(st.speed, speedNow, 1 - Math.exp(-dt / 0.06));
    const speed = st.speed;
    if (st.prevVel) {
      const k = 1 - Math.exp(-dt / 0.1);
      st.ax = lerp(st.ax, (s.vel.x - st.prevVel.x) / dt, k);
      st.az = lerp(st.az, (s.vel.z - st.prevVel.z) / dt, k);
    }
    st.prevVel = { x: s.vel.x, z: s.vel.z };
    const accF = st.ax * sinF + st.az * cosF; // + speeding up forward
    const accR = -st.ax * cosF + st.az * sinF; // + toward the player's right
    if (st.prevFacing != null) {
      const d = Math.atan2(Math.sin(f - st.prevFacing), Math.cos(f - st.prevFacing));
      st.turnRate = lerp(st.turnRate, d / dt, 1 - Math.exp(-dt / 0.08));
    }
    st.prevFacing = f;
    const vF = s.vel.x * sinF + s.vel.z * cosF;
    const vR = -s.vel.x * cosF + s.vel.z * sinF;
    const stride = clamp01(speed / 7);
    const idle = 1 - clamp01(speed / 2);

    // jumps, landings and the shot's follow-through clock
    const airborne = s.jump > 0;
    if (st.prevJump > 0 && !airborne) st.land = 1;
    st.prevJump = s.jump;
    st.land = Math.max(0, st.land - dt * 2.6);
    if (s.released) st.followTime = 0;
    else st.followTime += dt;
    // hold the follow-through, then let it relax
    const follow = st.followTime < 0.45 ? 1 : clamp01(1 - (st.followTime - 0.45) / 0.4);
    const chargeW = s.charging ? clamp01(s.chargeTime / 0.12) : 0;
    const shotW = Math.max(chargeW, follow * (airborne || st.followTime < 0.6 ? 1 : 0.6));
    const mv = s.move;
    const mw = mv ? mv.weight : 0;

    // ----- gait -----
    const vEff = Math.max(speed, Math.abs(st.turnRate) * 0.3); // shuffle the feet when turning on the spot
    const g = gaitParams(vEff);
    st.phase = (st.phase + g.freq * dt) % 1;
    const ph = st.phase;
    const moving = speedNow > 0.05;
    const dirF = moving ? vF / speedNow : 1;
    const dirR = moving ? vR / speedNow : 0;

    // stance: wide and staggered when standing (off-hand foot forward), narrow when running,
    // square to the hoop when shooting (shooting foot slightly forward)
    let width = ramp([[0, 0.2], [2, 0.14], [5, 0.11]], speed);
    let stagger = (s.hasBall ? (s.hand > 0 ? 0.09 : -0.09) : 0.05) * idle; // + = left foot forward
    width = lerp(width, 0.17, chargeW);
    stagger = lerp(stagger, -0.06, chargeW); // right foot forward to shoot
    if (s.screen || s.boxOut) {
      width = s.boxOut ? 0.27 : 0.24; // screen / box-out: feet wide and square
      stagger = 0;
    }

    // hip drop (metres, local units): athletic crouch + moves + shot dip + landing + braking
    let drop = ramp([[0, s.hasBall ? 0.13 : 0.1], [2, 0.1], [4.6, 0.12], [7, 0.125]], speed);
    if (mv) drop += mv.crouch * 0.2 * mw;
    if (s.charging) {
      const t = s.chargeTime;
      // load: sink fast, then drive up through the legs to leave the floor at 0.36 s
      const dip = t < 0.2 ? smooth(t / 0.2) : 1 - smooth(clamp01((t - 0.2) / 0.16));
      drop = lerp(drop, 0.03 + dip * 0.18, chargeW);
    }
    if (airborne) drop = lerp(drop, 0.02, s.rebound || s.finish ? 1 : shotW); // legs extend in the air
    if (s.finish && !s.finish.air) drop += 0.12; // gather: sink into the last step before take-off
    drop += st.land * 0.16;
    drop += clamp(-accF * 0.01, 0, 0.06) * clamp01(speed / 2); // braking
    if (s.screen) drop += 0.07; // screen: sit down into it
    if (s.boxOut) drop += 0.11; // box-out: low, hips back into your man
    if (!s.hasBall && s.reach > 0) drop += 0.14 * Math.sin(Math.PI * Math.min(1, s.reach * 1.1)); // steal lunge: get low
    drop = sp.drop.step(drop, dt);
    anim.drop = drop;
    // vertical bob: lowest at mid-stance of each foot; a light bounce on the toes when standing
    const bob =
      -0.045 * clamp01(speed / 5.2) * Math.cos(2 * TAU * (ph - g.duty / 2)) +
      0.008 * idle * (1 - chargeW) * Math.sin(TAU * 1.7 * st.time);
    const hipsY = LEG.hipY - drop + bob;
    rig.hips.position.y = hipsY;
    rig.body.position.y = s.jump;

    // pelvis turns with the stride; shoulders turn the other way
    const yaw = -0.17 * stride * Math.cos(TAU * ph) * (1 - shotW);
    rig.hips.rotation.y = yaw;

    // ----- legs (IK) -----
    const legIK = (leg, out, phaseOff) => {
      const c = footCycle(ph + phaseOff, g.duty, g.stance, g.lift);
      let fwd = c.fwd / H;
      let up = c.up / H;
      // neutral foot spot
      let x = out * width;
      let z = out > 0 ? stagger : -stagger;
      // travel direction (local x is the player's left, so "right" is -x)
      x += (-dirR * fwd * H) / B;
      z += dirF * fwd;
      // dribble moves: lunge and stride-through steps
      if (mv) {
        const isFrom = (out < 0) === (s.moveFrom > 0);
        const l = isFrom ? mv.fromLeg : mv.toLeg;
        x += out * l.abd * 0.55 * mw;
        z += -l.hip * 0.7 * mw;
      }
      // tuck the legs a little in the air
      if (airborne) {
        up += 0.06;
        z -= 0.03;
      }
      // hip joint position (turned with the pelvis), then the target in the pelvis frame
      const jx = LEG.hipX * out * Math.cos(yaw);
      const jz = -LEG.hipX * out * Math.sin(yaw);
      const dxB = x - jx;
      const dzB = z - jz;
      const dx = dxB * Math.cos(yaw) - dzB * Math.sin(yaw);
      const dz = dxB * Math.sin(yaw) + dzB * Math.cos(yaw);
      const dy = up + LEG.ankleH - hipsY;
      const r = solveLegIK(dx, dy, dz);
      leg.hip.rotation.set(r.hipX, 0, r.hipZ);
      leg.knee.rotation.x = r.knee;
      // keep the sole flat on the floor; point the toes in the swing and in the air
      const toe = (c.planted ? 0 : 0.3 * Math.sin(Math.PI * clamp01(c.up / Math.max(g.lift, 1e-6)))) + (airborne ? 0.45 : 0);
      leg.ankle.rotation.x = -(r.hipX + r.knee) + toe;
      leg.ankle.rotation.z = -r.hipZ;
      leg.ankle.rotation.y = -yaw;
    };
    legIK(rig.legL, 1, 0);
    legIK(rig.legR, -1, 0.5);

    // ----- spine: lean forward, into acceleration, back when braking, into turns -----
    let pitch = s.hasBall
      ? ramp([[0, 0.32], [2, 0.22], [5.2, 0.2], [7.8, 0.32]], speed)
      : ramp([[0, 0.2], [2, 0.16], [5.2, 0.18], [7.8, 0.32]], speed); // a runner's forward lean
    pitch += clamp(accF * 0.03, -0.22, 0.25);
    if (mv) pitch += (mv.crouch * 0.35 + mv.pitch) * mw;
    pitch = lerp(pitch, airborne ? -0.04 : 0.06, shotW);
    // steal lunge: bend at the waist and stay low through the swipe
    const reachEnv = !s.hasBall && s.reach > 0 ? Math.sin(Math.PI * Math.min(1, s.reach * 1.1)) : 0;
    pitch += 0.42 * reachEnv;
    if (s.boxOut) pitch += 0.12; // box-out: chest up a bit forward, bottom back
    pitch = sp.pitch.step(pitch, dt);
    let roll = clamp(accR * 0.03, -0.3, 0.3) * (1 - shotW);
    if (mv) roll += -s.moveFrom * mv.lean * mw;
    roll = sp.roll.step(roll, dt);
    const twist = mv ? -s.moveFrom * mv.twist * mw : 0;
    rig.body.rotation.z = roll * 0.3;
    rig.spine.rotation.set(pitch * 0.55, -yaw * 1.7, 0);
    rig.torso.rotation.set(pitch * 0.45, twist, roll * 0.7);

    // head: stays level and looks up the floor, with a little lag
    const headX = sp.headX.step(-pitch * 0.85, dt);
    rig.neck.rotation.set(headX, -(twist + yaw * -0.7) * 0.8, -roll * 0.5);

    // backpack swings back when you speed up and bounces with each step
    const vy = (hipsY - st.prevHipsY) / dt;
    st.hipsAy = lerp(st.hipsAy, (vy - st.hipsVy) / dt, 1 - Math.exp(-dt / 0.05));
    st.hipsVy = vy;
    st.prevHipsY = hipsY;
    rig.packPivot.rotation.x = sp.pack.step(clamp(accF * 0.025 + st.hipsAy * 0.004, -0.25, 0.4), dt);

    // ----- arms -----
    const swingAmp = 0.15 + 0.65 * stride;
    const swing = Math.cos(TAU * ph); // +1 when the left foot is forward
    const ballFrac = clamp01((s.ballY / H - 0.15) / 0.8);
    const armTarget = (out) => {
      const isRight = out < 0;
      const sgn = isRight ? -1 : 1; // right arm forward when the left leg is forward
      const fwdness = clamp01(-sgn * swing);
      // running swing, elbows bend more at speed
      let a = {
        rx: sgn * swingAmp * swing * (1 - idle * 0.7) - 0.05,
        rz: 0.12 + 0.05 * stride,
        ex: -(0.35 + 1.05 * stride) - 0.3 * stride * fwdness,
        wx: 0,
      };
      // ready hands when standing without the ball
      if (!s.hasBall) a = mix(a, { rx: -0.45, rz: 0.22, ex: -1.0, wx: 0.1 }, idle);
      if (s.hasBall && !s.charging) {
        const dribbles = (isRight ? s.hand > 0 : s.hand < 0) && s.dribble;
        if (dribbles) {
          // the hand rides the ball: pushes down as it drops, catches it at the top
          const pump = 0.35 + 0.45 * (1 - ballFrac);
          a = { rx: -pump, rz: 0.3, ex: -1.0 - pump * 0.35, wx: 0.45 * (1 - ballFrac) - 0.2 }; // elbow bent, not a straight arm
        } else {
          // guard arm out to protect the ball, swinging more as speed builds
          // (forearm across in front, elbow bent; not stuck straight out)
          a = mix(a, { rx: -0.5, rz: 0.4, ex: -1.6, wx: 0 }, clamp01(1 - speed / 5));
        }
      }
      // defense: hands up (both arms high, a little wide), or a one-arm reach for a steal (right arm)
      if (!s.hasBall && s.handsUp) a = mix(a, { rx: -2.75, rz: 0.32, ex: -0.25, wx: 0.15 }, 1);
      // rebound / block jump: both arms straight up, close together, reaching for the ball
      if (!s.hasBall && s.rebound) a = mix(a, { rx: -3.0, rz: 0.12, ex: -0.1, wx: 0.3 }, 1);
      // a two-hand pass just made, or hands out for a pass on its way
      if (!s.hasBall && s.twoHands) a = mix(a, { rx: -1.35, rz: 0.12, ex: -0.45, wx: 0.1 }, 1);
      // screen: forearms crossed in front of the chest, elbows in
      if (s.screen) a = mix(a, { rx: -0.45, rz: -0.28, ex: -2.0, wx: 0 }, 1);
      // box-out: arms out wide, elbows bent, hands up to feel for your man and grab the ball
      if (s.boxOut) a = mix(a, { rx: -0.55, rz: 1.1, ex: -1.25, wx: 0.2 }, 1);
      // playing the passing lane: the arm on the ball's side out in the lane, palm up to the pass
      if (!s.hasBall && s.deny && !s.handsUp && isRight === s.deny > 0) a = mix(a, { rx: -1.2, rz: 0.85, ex: -0.25, wx: 0.25 }, 1);
      // steal: the near arm stabs out at the ball then swipes down and across; the other arm goes back
      if (!s.hasBall && s.reach > 0) {
        const t = s.reach;
        const env = Math.sin(Math.PI * Math.min(1, t * 1.1));
        const reachArm = isRight === (s.reachSide ?? 1) > 0;
        const pose = reachArm
          ? { rx: -1.5 + 0.75 * t, rz: 0.3 - 0.65 * t, ex: -0.12, wx: 0.35 }
          : { rx: 0.45, rz: 0.35, ex: -0.7, wx: 0 };
        a = mix(a, pose, env);
      }
      // dribble moves
      if (mv) {
        const isFrom = isRight === s.moveFrom > 0;
        const m = isFrom ? mv.fromArm : mv.toArm;
        a = mix(a, { rx: m.rx, rz: m.rz, ex: m.ex, wx: 0 }, mw);
      }
      // jump shot: set point, then follow-through (shooting hand is the right)
      // (by meter: gather at the chest in the dip, lift to the set point above the forehead with the
      // elbow under the ball as you rise, then start to extend just before the green at the top)
      const t = clamp01(s.meter ?? 0);
      // (upper arm angle rx + elbow ex = forearm angle: the set point has the forearm straight up)
      const chest = isRight ? { rx: -0.3, rz: 0.15, ex: -2.15, wx: -0.5 } : { rx: -0.3, rz: -0.05, ex: -2.05, wx: 0 };
      const setPt = isRight ? { rx: -2.0, rz: 0.08, ex: -1.15, wx: -1.1 } : { rx: -1.85, rz: -0.3, ex: -1.3, wx: 0.1 };
      const ready = isRight ? { rx: -2.3, rz: 0.04, ex: -0.75, wx: -0.9 } : { rx: -1.95, rz: -0.28, ex: -1.15, wx: 0.1 };
      const set =
        t < 0.2 ? chest : t < 0.62 ? mix(chest, setPt, smooth((t - 0.2) / 0.42)) : mix(setPt, ready, smooth(clamp01((t - 0.62) / 0.2)));
      const thru = isRight ? { rx: -2.9, rz: 0, ex: -0.1, wx: 1.2 } : { rx: -2.0, rz: 0.45, ex: -0.5, wx: 0.3 };
      if (s.charging) a = mix(a, set, chargeW);
      else if (follow > 0 && st.followTime < 1.2) a = mix(a, thru, follow);
      // layup / dunk: gather the ball at the chest with both hands, then reach for the rim
      const f = s.finish;
      if (f) {
        let pose;
        if (!f.air) pose = { rx: -0.95, rz: 0.12, ex: -1.35, wx: 0 };
        else if (f.kind === 'dunk') {
          // both hands up and back to load, then the slam pulls the arms down through the rim
          pose = f.done ? { rx: -2.1, rz: 0.2, ex: -0.15, wx: 0.6 } : { rx: -3.05, rz: 0.15, ex: -0.45, wx: -0.3 };
        } else {
          // finger roll: shooting arm straight up to the rim, off arm up and out for balance
          pose = isRight ? { rx: -2.95, rz: 0.05, ex: -0.15, wx: 0.7 } : { rx: -1.6, rz: 0.45, ex: -0.7, wx: 0.1 };
        }
        a = mix(a, pose, 1);
      }
      return a;
    };
    const fast = s.charging || mw > 0 || st.followTime < 0.2 || s.reach > 0 || s.twoHands || s.rebound || Boolean(s.finish);
    for (const [key, arm, out] of [['L', rig.armL, 1], ['R', rig.armR, -1]]) {
      const a = armTarget(out);
      const springs = armSp[key];
      for (const sprg of Object.values(springs)) setSpring(sprg, fast ? 900 : 260, fast ? 0.9 : 0.72);
      arm.shoulder.rotation.x = springs.rx.step(a.rx, dt);
      arm.shoulder.rotation.z = out * springs.rz.step(a.rz, dt);
      arm.elbow.rotation.x = springs.ex.step(a.ex, dt);
      arm.wrist.rotation.x = springs.wx.step(a.wx, dt);
    }
  };

  return anim;
}

function mix(a, b, t) {
  return { rx: lerp(a.rx, b.rx, t), rz: lerp(a.rz, b.rz, t), ex: lerp(a.ex, b.ex, t), wx: lerp(a.wx, b.wx, t) };
}

function setSpring(s, stiffness, ratio) {
  s.stiffness = stiffness;
  s.damping = 2 * ratio * Math.sqrt(stiffness);
}
