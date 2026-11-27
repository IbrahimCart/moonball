// The player you control: movement, dribbling, the charge-and-release jump shot, picking up rebounds.
import * as THREE from 'three';
import { COURT } from './courtDims.js';
import { makeAstronaut, poseAstronaut } from './astronaut.js';
import { BALL_RADIUS, launchBall } from './sim/ballPhysics.js';
import { METER, meterValue, planShot, isThreePointer } from './sim/shooting.js';

const JOG = 4.6; // m/s
const SPRINT = 7.0;
const ACCEL = 18;
const PICKUP_RANGE = 0.85;
const BODY_RADIUS = 0.35;

// Dribble moves: the ball switches hands with one bounce in front (crossover) or behind the body.
const MOVES = {
  cross: { duration: 0.32, ahead: 0.42, kick: 2.2 },
  btb: { duration: 0.42, ahead: -0.42, kick: 1.3 },
};
const DRIBBLE_SIDE = 0.32;
const smooth = (t) => t * t * (3 - 2 * t);

export function makePlayer(scene, look, { shooting = 0.5 } = {}) {
  const rig = makeAstronaut(look);
  scene.add(rig.root);

  const p = {
    rig,
    pos: new THREE.Vector3(0, 0, 2.5),
    vel: new THREE.Vector3(),
    facing: Math.PI, // radians around y; PI = facing -z (toward the hoop)
    runPhase: 0,
    hasBall: true,
    shooting,
    // shot state
    charging: false,
    chargeTime: 0,
    sprintAtStart: false,
    shotAnim: 0, // 0..1 shooting pose weight
    jump: 0,
    jumpVel: 0,
    dribblePhase: 0,
    hand: 1, // dribbling hand: 1 = right, -1 = left
    move: null, // active dribble move: {kind, t, from, y0}
    lastShot: null,
    pickupCooldown: 0,
  };

  const handWorld = new THREE.Vector3();

  /**
   * @param input {forward, right, sprint, shootDown, shootUp}  forward/right in camera space, -1..1
   * @param camYaw  camera yaw so movement is relative to the view
   */
  p.update = (dt, input, camYaw, ball, events) => {
    // ----- movement -----
    const planted = p.charging || p.jump > 0;
    let wish = new THREE.Vector3();
    if (!planted) {
      const fwd = new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw));
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      wish.addScaledVector(fwd, input.forward).addScaledVector(right, input.right);
      if (wish.lengthSq() > 1) wish.normalize();
      wish.multiplyScalar(input.sprint ? SPRINT : JOG);
    }
    const dv = wish.sub(p.vel);
    const maxDv = ACCEL * dt * (planted ? 1.6 : 1);
    if (dv.length() > maxDv) dv.setLength(maxDv);
    p.vel.add(dv);
    p.pos.addScaledVector(p.vel, dt);

    // stay inside the fence and out of the hoop pole
    const lim = COURT.fenceX - BODY_RADIUS;
    p.pos.x = THREE.MathUtils.clamp(p.pos.x, -lim, lim);
    p.pos.z = THREE.MathUtils.clamp(p.pos.z, COURT.fenceBackZ + BODY_RADIUS, COURT.fenceFrontZ - BODY_RADIUS);
    const poleZ = COURT.baselineZ - 1.0;
    const toPole = new THREE.Vector2(p.pos.x, p.pos.z - poleZ);
    if (toPole.length() < BODY_RADIUS + 0.15) {
      toPole.setLength(BODY_RADIUS + 0.15);
      p.pos.x = toPole.x;
      p.pos.z = poleZ + toPole.y;
    }

    const speed = Math.hypot(p.vel.x, p.vel.z);
    // face movement direction; face the hoop while shooting
    let targetFacing = p.facing;
    if (planted && p.hasBall) targetFacing = Math.atan2(0 - p.pos.x, COURT.hoopZ - p.pos.z);
    else if (speed > 0.4 && !p.move) targetFacing // hold facing during a dribble move's sideways burst = Math.atan2(p.vel.x, p.vel.z);
    let dF = targetFacing - p.facing;
    dF = Math.atan2(Math.sin(dF), Math.cos(dF));
    p.facing += dF * Math.min(1, dt * 12);
    p.runPhase += speed * dt * 2.4;

    // ----- dribble moves (C = crossover, B = behind the back) -----
    const wantMove = input.crossover ? 'cross' : input.behindBack ? 'btb' : null;
    if (wantMove && p.hasBall && !p.charging && p.jump === 0 && !p.move) {
      p.move = { kind: wantMove, t: 0, from: p.hand, y0: ball.p.y };
      // burst toward the new hand's side: the player's right is (-cos f, sin f)
      const newSide = -p.hand;
      const kick = MOVES[wantMove].kick;
      p.vel.x += -Math.cos(p.facing) * newSide * kick;
      p.vel.z += Math.sin(p.facing) * newSide * kick;
      events.push({ type: 'move', kind: wantMove });
    }

    // ----- shooting -----
    if (p.hasBall && input.shootDown && !p.charging && p.jump === 0) {
      p.move = null; // a shot cancels a dribble move
      p.charging = true;
      p.chargeTime = 0;
      p.sprintAtStart = speed > JOG + 0.5;
    }
    let releasedNow = false;
    if (p.charging) {
      p.chargeTime += dt;
      const m = meterValue(p.chargeTime);
      if (input.shootUp || m >= METER.max) releasedNow = true;
    }
    p.shotAnim = THREE.MathUtils.damp(p.shotAnim, p.charging || p.jump > 0 ? 1 : 0, 10, dt);

    // jump physics (visual)
    if (p.jump > 0 || p.jumpVel > 0) {
      p.jumpVel -= 9.81 * dt;
      p.jump = Math.max(0, p.jump + p.jumpVel * dt);
      if (p.jump === 0) p.jumpVel = 0;
    }

    // ----- pose and place the model -----
    rig.root.position.copy(p.pos);
    rig.root.rotation.y = p.facing;
    const dribbling = p.hasBall && !p.charging ? 1 : 0;
    poseAstronaut(
      rig,
      {
        runPhase: p.runPhase,
        speed: speed / SPRINT,
        dribble: dribbling,
        hand: p.move ? p.move.from : p.hand,
        move: p.move ? p.move.kind : null,
        moveT: p.move ? p.move.t : 0,
        ballY: ball.p.y,
        shoot: p.shotAnim,
        jump: p.jump,
      },
      dt
    );
    rig.root.updateMatrixWorld(true);

    // ----- ball while held -----
    if (p.hasBall) {
      if (p.charging) {
        // ball rises from chest to above the head as the meter fills
        const t = Math.min(1, meterValue(p.chargeTime));
        const lift = 1.35 + t * 1.0 + p.jump;
        const fwd = 0.28 - t * 0.12;
        ball.p.x = p.pos.x + Math.sin(p.facing) * fwd;
        ball.p.z = p.pos.z + Math.cos(p.facing) * fwd;
        ball.p.y = lift * rig.height;
      } else {
        // dribble: ball bounces between the dribbling hand and the floor beside the player
        const top = 0.95 * rig.height;
        const prevY = ball.p.y;
        const baseAhead = 0.25 + speed * 0.04;
        let lateral; // + = player's right
        let ahead;
        if (p.move) {
          // switch hands with one bounce, in front of (crossover) or behind (behind the back) the body
          const m = MOVES[p.move.kind];
          p.move.t = Math.min(1, p.move.t + dt / m.duration);
          const t = p.move.t;
          const arc = Math.sin(Math.PI * t);
          if (p.move.kind === 'cross') {
            lateral = DRIBBLE_SIDE * p.move.from * (1 - 2 * smooth(t));
            ahead = baseAhead + (m.ahead - baseAhead) * arc;
          } else {
            // swing back first, then across, so the ball goes round the legs
            lateral = p.move.from * Math.cos(Math.PI * t) * (DRIBBLE_SIDE + 0.12 * arc);
            ahead = baseAhead + (m.ahead - baseAhead) * arc;
          }
          // down to the floor by half way, then back up to the new hand
          if (t < 0.5) {
            const u = t / 0.5;
            ball.p.y = BALL_RADIUS + (p.move.y0 - BALL_RADIUS) * (1 - u * u);
          } else {
            const u = (t - 0.5) / 0.5;
            ball.p.y = BALL_RADIUS + (top - BALL_RADIUS) * (1 - (1 - u) * (1 - u));
          }
          if (t >= 1) {
            p.hand = -p.move.from;
            p.move = null;
            p.dribblePhase = 0; // at the top of the bounce, in the new hand
          }
        } else {
          p.dribblePhase += dt * (2.2 + speed * 0.35) * Math.PI;
          lateral = DRIBBLE_SIDE * p.hand;
          ahead = baseAhead;
          ball.p.y = BALL_RADIUS + (top - BALL_RADIUS) * Math.abs(Math.cos(p.dribblePhase));
        }
        // for facing direction (sin f, cos f) the player's right is (-cos f, sin f)
        ball.p.x = p.pos.x - Math.cos(p.facing) * lateral + Math.sin(p.facing) * ahead;
        ball.p.z = p.pos.z + Math.sin(p.facing) * lateral + Math.cos(p.facing) * ahead;
        if (prevY > BALL_RADIUS + 0.05 && ball.p.y <= BALL_RADIUS + 0.05) events.push({ type: 'dribble' });
      }
      ball.v.x = p.vel.x;
      ball.v.y = 0;
      ball.v.z = p.vel.z;
    }

    // ----- release -----
    if (releasedNow) {
      const m = meterValue(p.chargeTime);
      p.charging = false;
      p.jumpVel = 3.0; // ~0.45 m jump
      p.jump = 0.001;
      rig.armR.hand.getWorldPosition(handWorld);
      const from = { x: ball.p.x, y: Math.max(ball.p.y, handWorld.y), z: ball.p.z };
      const shot = planShot(from, m, { shooting: p.shooting, moving: p.sprintAtStart });
      shot.points = isThreePointer(p.pos.x, p.pos.z) ? 3 : 2; // judged by the feet, not the ball
      if (shot.velocity) {
        launchBall(ball, from, shot.velocity);
        // a little backspin feel: carry some of the player's momentum
        ball.v.x += p.vel.x * 0.15;
        ball.v.z += p.vel.z * 0.15;
      }
      p.hasBall = false;
      p.pickupCooldown = 0.6;
      p.lastShot = { ...shot, meter: m, feet: { x: p.pos.x, z: p.pos.z } };
      events.push({ type: 'shot', shot: p.lastShot });
    }

    // ----- pick up a loose ball -----
    p.pickupCooldown = Math.max(0, p.pickupCooldown - dt);
    if (!p.hasBall && p.pickupCooldown === 0) {
      const dx = ball.p.x - p.pos.x;
      const dz = ball.p.z - p.pos.z;
      if (Math.hypot(dx, dz) < PICKUP_RANGE && ball.p.y < 1.7) {
        p.hasBall = true;
        p.dribblePhase = 0;
        events.push({ type: 'pickup' });
      }
    }
  };

  /** meter value while charging (for the HUD), or null */
  p.meter = () => (p.charging ? meterValue(p.chargeTime) : null);

  p.placeAt = (x, z, facing = Math.PI) => {
    p.pos.set(x, 0, z);
    p.vel.set(0, 0, 0);
    p.facing = facing;
  };

  return p;
}
