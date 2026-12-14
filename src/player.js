// The player you control: movement, dribbling, the charge-and-release jump shot, picking up rebounds.
import * as THREE from 'three';
import { COURT } from './courtDims.js';
import { makeAstronaut } from './astronaut.js';
import { makeAnimator } from './animator.js';
import { BALL_RADIUS, launchBall } from './sim/ballPhysics.js';
import { METER, SHOT_JUMP, meterValue, planShot, isThreePointer, distanceToHoop } from './sim/shooting.js';
import { greenScale, shotKind, speedScale, reboundBoost } from './sim/roles.js';
import { FINISH, chooseFinish, finishChance, planLayup, planDunk, dunkSpot, layupSpot } from './sim/finish.js';
import { toFrame, fromFrame, vecFrame, fenceFrontZ, layout, MIRROR } from './sim/layout.js';
import { MOVES, moveBall, movePose, moveSpeedScale, classifyFlick } from './sim/moves.js';
import { REB_JUMP_VEL, HIGH_GRAB, grabTop } from './sim/rebound.js';

const JOG = 5.2; // m/s
const SPRINT = 7.8;
const ACCEL = 24; // m/s² (quick first step and cuts)
const PICKUP_RANGE = 0.85;
export const REACH_TIME = 0.42; // a steal lunge: step, swipe, recover
const BODY_RADIUS = 0.35;
// speed boost when you keep running straight out of a dribble move
const BOOST_SPEED = 0.35; // +35% top speed at full boost
const BOOST_TIME = 0.9; // seconds to fade out
const smooth = (t) => t * t * (3 - 2 * t);

export function makePlayer(scene, look, { shooting = 0.5, ratings = null } = {}) {
  let rig = makeAstronaut(look);
  scene.add(rig.root);
  let anim = makeAnimator(rig);

  const p = {
    rig,
    anim,
    justReleased: false,
    pos: new THREE.Vector3(0, 0, 2.5),
    vel: new THREE.Vector3(),
    facing: Math.PI, // radians around y; PI = facing -z (toward the hoop)
    hasBall: true,
    shooting,
    // shot state
    charging: false,
    chargeTime: 0,
    sprintAtStart: false,
    jump: 0,
    jumpVel: 0,
    dribblePhase: 0,
    hand: 1, // dribbling hand: 1 = right, -1 = left
    move: null, // active dribble move: {kind, t, from, y0, startFacing}
    boost: 0, // 0..1 speed boost after a move
    lastShot: null,
    pickupCooldown: 0,
    catchRange: PICKUP_RANGE, // widened briefly for passes from the ball machine
    faceRim: true, // turn to face the rim when standing still (Settings > Gameplay)
    handsUp: false, // hands up on defense (no ball): stronger contests, a bit slower
    reach: 0, // seconds left of a reach for a steal (animation; REACH_TIME long)
    reachSide: 1, // which arm reaches: 1 = right, -1 = left (the side the ball is on)
    screening: false, // setting a screen: planted, wide, arms crossed (team games; set by team.js)
    boxOut: false, // boxing out for a rebound: low, wide, arms out, back into your man (team games)
    screenedT: 0, // seconds left of being hung up on a screen (slowed)
    deny: 0, // off-ball defense: arm out in the passing lane on this side (1 right, -1 left, 0 none)
    passAnim: 0, // seconds left of a two-hand pass (animation)
    hoop: 0, // the hoop this player attacks: 0 = near, 1 = far (full-court 3v3; set by team.js)
    lookAt: null, // {x,z} to look at when standing without the ball (team games: defense = your man, offense = the ball; set by team.js)
    faceTarget: null, // {x,z} to stay facing while moving without the ball (defense: slide, don't turn and run; set by team.js)
    finish: null, // a layup or dunk in progress: {kind, phase: 'gather'|'air', t, from}
    rebJump: false, // in the air from the jump button (rebound / block): both arms up
    catchReady: false, // a pass is coming to this player: hands out (team games)
    ratings, // role ratings (sim/roles.js) in team games; null = average (Freestyle)
    finishScale: 1, // layup / dunk make chance multiplier (team games: the opponents' difficulty)
    greenScale: 1, // green window size for the shot you'd take from here (from your ratings)
    contest: 0, // how well the nearest defenders contest a shot right now, 0..1 (team games; set by team.js)
  };

  const handWorld = new THREE.Vector3();
  const handFor = (h) => (h > 0 ? rig.armR.hand : rig.armL.hand);

  /**
   * @param input {forward, right, sprint, shootDown, shootUp}  forward/right in camera space, -1..1
   * @param camYaw  camera yaw so movement is relative to the view
   */
  /** Pose and place the model from the state (also used on its own to draw a player in a
   *  multiplayer game you joined: the host plays the game, this PC only draws it). */
  function pose(dt, ballY) {
    rig.root.position.copy(p.pos);
    rig.root.rotation.y = p.facing;
    anim.update(dt, {
      vel: p.vel,
      facing: p.facing,
      hasBall: p.hasBall,
      dribble: p.hasBall && !p.charging && !p.finish,
      hand: p.move ? p.move.from : p.hand,
      moveFrom: p.move ? p.move.from : p.hand,
      move: p.move && p.hasBall ? movePose(p.move.kind, p.move.t) : null,
      ballY,
      charging: p.charging,
      chargeTime: p.chargeTime,
      meter: p.charging ? meterValue(p.chargeTime) : 0,
      released: p.justReleased,
      jump: p.jump,
      handsUp: p.handsUp && !p.hasBall,
      rebound: p.rebJump && p.jump > 0,
      screen: p.screening && !p.hasBall,
      boxOut: p.boxOut && !p.hasBall && p.jump === 0,
      finish: p.finish ? { kind: p.finish.kind, air: p.finish.phase === 'air', done: Boolean(p.finish.released), t: p.finish.t } : null,
      reach: p.reach > 0 ? 1 - p.reach / REACH_TIME : 0, // progress of the lunge, 0..1
      reachSide: p.reachSide,
      deny: p.hasBall ? 0 : p.deny,
      twoHands: !p.hasBall && (p.passAnim > 0 || p.catchReady),
    });
    p.reach = Math.max(0, p.reach - dt);
    p.passAnim = Math.max(0, p.passAnim - dt);
    p.justReleased = false;
  }
  p.pose = (dt, ballY) => {
    pose(dt, ballY);
    rig.root.updateMatrixWorld(true);
  };

  let ball = null; // the ball passed to update() (used by the finish helpers)
  p.update = (dt, input, camYaw, theBall, events) => {
    ball = theBall;
    // ----- movement -----
    // jump button without the ball: rebound / block jump (~0.9 m, both arms up)
    if (input.jump && !p.hasBall && !p.charging && p.jump === 0) {
      p.jumpVel = REB_JUMP_VEL * (p.ratings ? reboundBoost(p.ratings.rebound).vel : 1);
      p.jump = 0.001;
      p.rebJump = true;
    }
    const planted = p.charging || p.jump > 0 || Boolean(p.finish) || p.screening;
    p.handsUp = !p.hasBall && (Boolean(input.handsUp) || p.rebJump); // also in the air (jump to block with hands up)
    let wish = new THREE.Vector3();
    if (!planted) {
      const fwd = new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw));
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      wish.addScaledVector(fwd, input.forward).addScaledVector(right, input.right);
      if (wish.lengthSq() > 1) wish.normalize();
      // caught on a screen: you have to fight round it
      if (p.screenedT > 0) wish.multiplyScalar(0.3);
      if (p.boxOut) wish.multiplyScalar(0.45); // short, strong steps while boxing out
      wish.multiplyScalar((input.sprint ? SPRINT : JOG) * (p.ratings ? speedScale(p.ratings.speed) : 1) * (1 + BOOST_SPEED * p.boost) * (p.handsUp ? 0.8 : 1));
      if (p.move) {
        // dribble move: slow down to sell it, then burst (sideways or forward)
        const m = MOVES[p.move.kind];
        p.move.t = Math.min(1, p.move.t + dt / m.duration);
        wish.multiplyScalar(moveSpeedScale(p.move.kind, p.move.t));
        if (m.spin) {
          // turn a full circle toward the ball hand (turning right = facing angle going down)
          p.facing = p.move.startFacing - p.move.from * 2 * Math.PI * smooth(p.move.t);
        }
        if (p.move.t >= m.burstAt) {
          // the explosive step only when you attack out of the move (stick held); a move with the
          // stick let go stays in place (no drifting sideways)
          const drive = Math.min(1, Math.hypot(input.forward, input.right) / 0.5);
          const env = Math.sin((Math.PI * (p.move.t - m.burstAt)) / (1 - m.burstAt)) * drive;
          if (m.burstDir === 'forward') {
            wish.x += Math.sin(p.facing) * m.burst * env;
            wish.z += Math.cos(p.facing) * m.burst * env;
          } else {
            const side = m.burstDir === 'same' ? p.move.from : -p.move.from;
            // the player's right is (-cos f, sin f)
            wish.x += -Math.cos(p.facing) * side * m.burst * env;
            wish.z += Math.sin(p.facing) * side * m.burst * env;
          }
        }
      }
    }
    p.boost = Math.max(0, p.boost - dt / BOOST_TIME);
    p.screenedT = Math.max(0, p.screenedT - dt);
    // layup / dunk: the steps and the jump carry you to the rim (no stick control)
    if (p.finish) stepFinish(dt);
    const dv = p.finish ? new THREE.Vector3() : wish.sub(p.vel);
    const maxDv = ACCEL * dt * (planted ? 1.6 : 1) * (1 + p.boost);
    if (dv.length() > maxDv) dv.setLength(maxDv);
    p.vel.add(dv);
    p.pos.addScaledVector(p.vel, dt);

    // stay inside the fence and out of the hoop pole
    const lim = COURT.fenceX - BODY_RADIUS;
    p.pos.x = THREE.MathUtils.clamp(p.pos.x, -lim, lim);
    p.pos.z = THREE.MathUtils.clamp(p.pos.z, COURT.fenceBackZ + BODY_RADIUS, fenceFrontZ() - BODY_RADIUS);
    // the far hoop's pole on a full court is the near one mirrored
    const farPole = layout.full && p.pos.z > COURT.halfLineZ;
    const poleZ = farPole ? MIRROR - (COURT.baselineZ - 1.0) : COURT.baselineZ - 1.0;
    const toPole = new THREE.Vector2(p.pos.x, p.pos.z - poleZ);
    if (toPole.length() < BODY_RADIUS + 0.15) {
      toPole.setLength(BODY_RADIUS + 0.15);
      p.pos.x = toPole.x;
      p.pos.z = poleZ + toPole.y;
    }

    const speed = Math.hypot(p.vel.x, p.vel.z);
    // face movement direction; face the hoop while shooting
    let targetFacing = p.facing;
    let turnRate = 15;
    const rimW = fromFrame({ x: 0, z: COURT.hoopZ }, p.hoop); // the rim you attack, in the world
    const towardRim = Math.atan2(rimW.x - p.pos.x, rimW.z - p.pos.z);
    if ((planted || p.finish) && p.hasBall) targetFacing = towardRim;
    else if (p.faceTarget && !p.hasBall) {
      // defense: square to your man, side-step and backpedal (boxing out: face the rim)
      targetFacing = Math.atan2(p.faceTarget.x - p.pos.x, p.faceTarget.z - p.pos.z);
      turnRate = 14;
    }
    // with the ball and the stick let go (after a dribble move, or stopping): square up to the rim
    // straight away, while the last of the speed bleeds off
    else if (p.faceRim && !p.move && p.hasBall && Math.hypot(input.forward, input.right) < 0.2) {
      targetFacing = towardRim;
      turnRate = 11;
    }
    // (facing is held during a dribble move so its sideways burst doesn't spin the player)
    else if (speed > 0.4 && !p.move) targetFacing = Math.atan2(p.vel.x, p.vel.z);
    else if (p.lookAt && !p.hasBall && !p.move && speed <= 0.6) {
      // stopped without the ball in a team game: defense watches your man, offense watches the ball
      targetFacing = Math.atan2(p.lookAt.x - p.pos.x, p.lookAt.z - p.pos.z);
      turnRate = 9;
    } else if (p.faceRim && !p.move && speed <= 0.4 && (p.hasBall || !p.lookAt)) {
      // stopped with the ball (or in Freestyle): square up to the rim (a little slower, so it reads as a turn)
      targetFacing = towardRim;
      turnRate = 7;
    }
    let dF = targetFacing - p.facing;
    dF = Math.atan2(Math.sin(dF), Math.cos(dF));
    p.facing += dF * Math.min(1, dt * turnRate);

    // ----- dribble moves -----
    // C / LB = crossover, B / RB = behind the back; a right-stick flick (or arrow key) picks the
    // move from its direction relative to the player and the ball hand (see classifyFlick)
    let wantMove = input.crossover ? 'cross' : input.behindBack ? 'btb' : null;
    if (!wantMove && input.flick) {
      // flick is camera-relative like the left stick: turn it into the player's own frame
      const fx = -Math.sin(camYaw) * input.flick.forward + Math.cos(camYaw) * input.flick.right;
      const fz = -Math.cos(camYaw) * input.flick.forward - Math.sin(camYaw) * input.flick.right;
      const fwdLocal = fx * Math.sin(p.facing) + fz * Math.cos(p.facing);
      const rightLocal = -fx * Math.cos(p.facing) + fz * Math.sin(p.facing);
      wantMove = classifyFlick(rightLocal, fwdLocal, p.hand);
    }
    if (wantMove && p.hasBall && !p.charging && p.jump === 0 && !p.move) {
      p.move = { kind: wantMove, t: 0, from: p.hand, y0: ball.p.y, startFacing: p.facing };
      events.push({ type: 'move', kind: wantMove });
    }

    // ----- shooting -----
    // your rating for a shot from here (three / mid-range / close) sets the green window
    p.greenScale = p.ratings ? greenScale(p.ratings[shotKind(distanceToHoop(p.pos.x, p.pos.z, p.hoop), isThreePointer(p.pos.x, p.pos.z, p.hoop))]) : 1;
    if (p.hasBall && input.shootDown && !p.charging && p.jump === 0 && !p.finish) {
      p.move = null; // a shot cancels a dribble move
      // close to the rim: a layup or a dunk instead of a jump shot (no meter)
      const dist = distanceToHoop(p.pos.x, p.pos.z, p.hoop);
      const toR = { x: (rimW.x - p.pos.x) / (dist || 1), z: (rimW.z - p.pos.z) / (dist || 1) };
      const kind = chooseFinish({ dist, towardRim: p.vel.x * toR.x + p.vel.z * toR.z, dunk: p.ratings?.dunk ?? 75 });
      if (kind) p.finish = { kind, phase: 'gather', t: 0, from: { x: p.pos.x, z: p.pos.z } };
      else {
        p.charging = true;
        p.chargeTime = 0;
        p.shotJumped = false;
        p.sprintAtStart = speed > JOG + 0.5;
      }
    }
    let releasedNow = false;
    if (p.charging) {
      // let go: release at the value the meter showed last frame (what you saw), not one frame later
      if (input.shootUp) releasedNow = true;
      else {
        p.chargeTime += dt;
        if (meterValue(p.chargeTime) >= METER.max) releasedNow = true;
        // the rise: off the floor after the dip, so the top of the jump meets the green
        if (!p.shotJumped && p.chargeTime >= SHOT_JUMP.takeoff && p.jump === 0) {
          p.shotJumped = true;
          p.jumpVel = SHOT_JUMP.vel;
          p.jump = 0.001;
        }
      }
    }

    // jump physics (visual)
    if (p.jump > 0 || p.jumpVel > 0) {
      p.jumpVel -= 9.81 * dt;
      p.jump = Math.max(0, p.jump + p.jumpVel * dt);
      if (p.jump === 0) {
        p.jumpVel = 0;
        p.rebJump = false;
        if (p.finish?.phase === 'air') p.finish = null; // landed
      }
    }

    // ----- pose and place the model -----
    pose(dt, ball.p.y);
    rig.root.updateMatrixWorld(true);

    // ----- ball while held -----
    if (p.hasBall) {
      if (p.finish) {
        // gather: both hands at the chest; in the air: up in the shooting hand (or both, for a dunk)
        if (p.finish.phase === 'gather') {
          ball.p.x = p.pos.x + Math.sin(p.facing) * 0.3;
          ball.p.z = p.pos.z + Math.cos(p.facing) * 0.3;
          ball.p.y = (1.25 - anim.drop) * rig.height;
        } else {
          rig.armR.hand.getWorldPosition(handWorld);
          ball.p.x = handWorld.x + Math.sin(p.facing) * 0.06;
          ball.p.z = handWorld.z + Math.cos(p.facing) * 0.06;
          ball.p.y = handWorld.y + BALL_RADIUS * 0.7;
          // release at the top of the jump
          if (p.jumpVel <= 0.25 && !p.finish.released) releaseFinish(events);
        }
      } else if (p.charging) {
        // the ball sits in the shooting hand (posed by the animator): gathered at the chest in the
        // dip, then carried up to the set point above the forehead as you rise
        rig.armR.hand.getWorldPosition(handWorld);
        ball.p.x = handWorld.x + Math.sin(p.facing) * 0.07;
        ball.p.z = handWorld.z + Math.cos(p.facing) * 0.07;
        ball.p.y = handWorld.y + BALL_RADIUS * 0.75;
      } else {
        // dribble: the ball stays under the dribbling hand (its real position after posing), touches
        // the palm at the top of each bounce, and is pushed slightly ahead when running
        const prevY = ball.p.y;
        const palm = (h) => {
          handFor(h).getWorldPosition(handWorld);
          return { x: handWorld.x, y: handWorld.y - BALL_RADIUS * 0.85, z: handWorld.z };
        };
        if (p.move) {
          // keyframed move (see sim/moves.js); t was advanced in the movement step. The path is
          // blended with the real hands at the start and end so the ball leaves and lands in a palm.
          const m = MOVES[p.move.kind];
          const endHand = m.switches ? -p.move.from : p.move.from;
          const hp = palm(p.move.t < 0.5 ? p.move.from : endHand);
          const b = moveBall(p.move.kind, p.move.t, p.move.from, p.move.y0, palm(endHand).y);
          const px = p.pos.x - Math.cos(p.facing) * b.lateral + Math.sin(p.facing) * b.ahead;
          const pz = p.pos.z + Math.sin(p.facing) * b.lateral + Math.cos(p.facing) * b.ahead;
          const k = smooth(Math.min(1, p.move.t / 0.15, (1 - p.move.t) / 0.15));
          ball.p.x = hp.x + (px - hp.x) * k;
          ball.p.z = hp.z + (pz - hp.z) * k;
          ball.p.y = b.y;
          if (p.move.t >= 1) {
            p.hand = endHand;
            if (m.spin) p.facing = p.move.startFacing;
            p.move = null;
            p.dribblePhase = 0; // at the top of the bounce, in the hand
            // keep running out of the move = speed boost
            if (Math.hypot(input.forward, input.right) > 0.3) p.boost = 1;
          }
        } else {
          p.dribblePhase += dt * (2.2 + speed * 0.35) * Math.PI;
          const hp = palm(p.hand);
          const c = Math.abs(Math.cos(p.dribblePhase)); // 1 at the hand, 0 on the floor
          const lead = (1 - c) * 0.09; // the bounce lands a little ahead when moving
          ball.p.x = hp.x + p.vel.x * lead;
          ball.p.z = hp.z + p.vel.z * lead;
          ball.p.y = BALL_RADIUS + (hp.y - BALL_RADIUS) * c;
        }
        if (prevY > BALL_RADIUS + 0.05 && ball.p.y <= BALL_RADIUS + 0.05) events.push({ type: 'dribble' });
      }
      if (p.hasBall) {
        // (not on the frame a layup or dunk left the hand: it keeps its own flight)
        ball.v.x = p.vel.x;
        ball.v.y = 0;
        ball.v.z = p.vel.z;
      }
    }

    // ----- release -----
    if (releasedNow) {
      // hand mode reports the release a little late; take that delay off so timing feels the same
      const m = meterValue(Math.max(0, p.chargeTime - (input.shootUp ? input.shootLag || 0 : 0)));
      p.charging = false;
      p.justReleased = true; // the animator starts the follow-through next frame
      p.releases = (p.releases || 0) + 1; // (counted, so a multiplayer guest sees the follow-through too)
      // already in the air: the jump carries on; let go before the rise: a quick hop (a set shot)
      if (p.jump === 0 && !p.shotJumped) {
        p.jumpVel = 2.2;
        p.jump = 0.001;
      }
      rig.armR.hand.getWorldPosition(handWorld);
      const from = { x: ball.p.x, y: Math.max(ball.p.y, handWorld.y), z: ball.p.z };
      const shot = planShot(from, m, { shooting: p.shooting, moving: p.sprintAtStart, contest: p.contest, greenScale: p.greenScale, hoop: p.hoop });
      shot.points = isThreePointer(p.pos.x, p.pos.z, p.hoop) ? 3 : 2; // judged by the feet, not the ball
      // (the ball leaves exactly on the planned line: no running momentum is added, so a green
      // release stays a make)
      if (shot.velocity) launchBall(ball, from, shot.velocity);
      p.hasBall = false;
      p.pickupCooldown = 0.6;
      p.lastShot = { ...shot, meter: m, feet: { x: p.pos.x, z: p.pos.z } };
      events.push({ type: 'shot', shot: p.lastShot });
    }

    // ----- pick up a loose ball -----
    // (team games say canPickup: false while someone else holds the ball or a pass is meant for another)
    p.pickupCooldown = Math.max(0, p.pickupCooldown - dt);
    if (!p.hasBall && p.pickupCooldown === 0 && input.canPickup !== false) {
      const dx = ball.p.x - p.pos.x;
      const dz = ball.p.z - p.pos.z;
      // how high you can grab: team games keep it to about the waist standing (pickupTop), so a
      // ball overhead needs the jump; in the air, arms up add reach (Freestyle keeps 1.9 m)
      const top = grabTop(input.pickupTop ?? HIGH_GRAB, p.rebJump, p.jump) + (p.rebJump && p.ratings ? reboundBoost(p.ratings.rebound).reach : 0);
      if (Math.hypot(dx, dz) < p.catchRange && ball.p.y < top) {
        p.hasBall = true;
        p.dribblePhase = 0;
        p.catchRange = PICKUP_RANGE;
        events.push({ type: 'pickup' });
      }
    }
  };

  /** layup / dunk movement: gather steps toward the rim, then the jump carries you to the spot */
  function stepFinish(dt) {
    const f = p.finish;
    const F = FINISH[f.kind];
    f.t += dt;
    if (!p.hasBall && f.phase === 'gather') {
      p.finish = null; // stripped during the gather
      return;
    }
    if (f.phase === 'gather') {
      const spot = fromFrame(f.kind === 'dunk' ? dunkSpot(toFrame(p.pos, p.hoop)) : layupSpot(toFrame(p.pos, p.hoop)), p.hoop);
      const dx = spot.x - p.pos.x;
      const dz = spot.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      const sp = Math.min(Math.max(Math.hypot(p.vel.x, p.vel.z), 2.2), 5) * 0.85;
      if (d > 0.05) p.vel.set((dx / d) * sp, 0, (dz / d) * sp);
      if (f.t >= F.gather) {
        f.phase = 'air';
        const up = F.jumpVel * (p.ratings && f.kind === 'dunk' ? Math.min(1.08, Math.max(0.95, 0.6 + p.ratings.dunk / 200)) : 1);
        p.jumpVel = up;
        p.jump = 0.001;
        // reach the take-off spot by the top of the jump
        const T = up / 9.81;
        const spot2 = f.kind === 'dunk' ? fromFrame(dunkSpot(toFrame(p.pos, p.hoop)), p.hoop) : spot;
        const ex = spot2.x - p.pos.x;
        const ez = spot2.z - p.pos.z;
        const e = Math.hypot(ex, ez);
        const v = Math.min(6, e / T);
        p.vel.set(e > 0.01 ? (ex / e) * v : 0, 0, e > 0.01 ? (ez / e) * v : 0);
      }
    } else if (f.released) {
      p.vel.multiplyScalar(Math.max(0, 1 - dt * 4)); // coming down
    }
  }

  function releaseFinish(events) {
    const f = p.finish;
    f.released = true;
    const rating = f.kind === 'dunk' ? p.ratings?.dunk ?? 75 : p.ratings?.finish ?? 80;
    const chance = Math.min(0.97, finishChance(f.kind, rating, p.contest) * p.finishScale);
    const made = Math.random() < chance;
    if (f.kind === 'dunk') {
      const d = planDunk(toFrame(p.pos, p.hoop), made);
      ball.p = { ...fromFrame(d.pos, p.hoop) };
      ball.v = { ...vecFrame(d.vel, p.hoop) };
      ball.touchedRim = false;
      ball.touchedBoard = false;
    } else {
      const from = { x: ball.p.x, y: ball.p.y, z: ball.p.z };
      launchBall(ball, from, vecFrame(planLayup(toFrame(from, p.hoop), made).velocity, p.hoop));
    }
    p.hasBall = false;
    p.pickupCooldown = 0.6;
    p.lastShot = { kind: f.kind, grade: made ? 'made' : 'missed', chance, contest: p.contest, points: 2, greenScale: 1, feet: { x: p.pos.x, z: p.pos.z } };
    events.push({ type: 'shot', shot: p.lastShot });
  }

  /** Swap the body (a role's height, build, visor and number) and set the role's ratings. */
  p.setLook = (newLook, ratings = null) => {
    scene.remove(rig.root);
    rig = makeAstronaut(newLook);
    scene.add(rig.root);
    anim = makeAnimator(rig);
    p.rig = rig;
    p.anim = anim;
    p.ratings = ratings;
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
