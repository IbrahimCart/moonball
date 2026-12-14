// 2v2 / 3v3 team games. You are locked to one player; your teammates and the other team are AI, or
// people on the same WiFi (src/netGame.js): a human player is driven by their own input like yours.
// AI players are ordinary players driven by stick input from sim/teamAI.js, so they move, dribble
// and shoot with the same code (and the same shot meter) as you.
// Rules (sim/teamRules.js): 3v3 = streetball to 21 (the other team gets the ball after a basket),
// 2v2 = make it, take it, to 21. After a turnover the ball has to be taken back past the arc.
// 3v3 is played full court (sim/layout.js): your team attacks the near hoop, the other team the far
// one, nobody takes it back, and after a basket the other team inbounds under it. The AI works in the
// frame of the hoop being attacked (toFrame/fromFrame), so the half-court AI numbers work at both ends.
// Dead balls (a basket, out of bounds, a shot clock violation): the whistle, then a player of the team
// getting the ball walks to it, carries it out of bounds (where sim/inbound.js says) and passes it in.
import { makePlayer, REACH_TIME } from './player.js';
import { createGame, gainPossession, updateClear, scoreBasket, isOut, outOfBounds, tickClock, resetClock, shotClockViolation } from './sim/teamRules.js';
import { CHECK, assignSpots, defendSpot, decideWithBall, aiReleaseMeter, DIFFICULTY, choosePassTarget, stealChance, blockChance, isExposed, interceptChance } from './sim/teamAI.js';
import { stepBall, isResting, launchBall, BALL_RADIUS } from './sim/ballPhysics.js';
import { planPass, steerPass } from './sim/pass.js';
import { meterValue, METER, distanceToHoop, isThreePointer } from './sim/shooting.js';
import { COURT } from './courtDims.js';
import { contestFor } from './sim/contest.js';
import { LOW_GRAB, HIGH_GRAB } from './sim/rebound.js';
import { toFrame, fromFrame, courtEndZ } from './sim/layout.js';
import { inboundSpot, receiverSpots } from './sim/inbound.js';
import { lineup, shotKind, defenseScale, stripScale, tipScale, threeOpenness } from './sim/roles.js';

// Both teams have the same lineup of roles (sim/roles.js). Your team is the Moon team (white and moon
// blue), the other team the Sun team (gold and orange); each role has its own body size, visor and number.
export const HOME_COLOURS = { suit: 0xeef1f6, accent: 0x5b9dff }; // Moon team
export const AWAY_COLOURS = { suit: 0xe8a93a, accent: 0xd8501c }; // Sun team

const PICKUP_RANGE = 0.85; // same as player.js
const BODY_GAP = 0.7; // two players never get closer than this (centre to centre)
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * @param o.scene   Three.js scene
 * @param o.mode    '2v2' | '3v3'
 * @param o.you     your player (from makePlayer)
 * @param o.ball    the ball state (sim/ballPhysics.js)
 * @param o.hud     HUD (flash, setTeamScore, possession)
 * @param o.rumble  (weak, strong, ms) controller rumble
 * @param o.onOver  called a few seconds after someone reaches 21
 * @param o.youRole which role of the lineup you play (0 = Player 1); teammates take the others
 * @param o.sound   sound effects (whistle)
 * @param o.difficulty () => 'easy' | 'normal' | 'hard': how well the other team shoots (read live)
 * @param o.onPlay  (kind, team) a play the crowd reacts to: 'score' | 'steal' | 'block' | 'win'
 * @param o.humans  multiplayer: [{id, team, slot, name}] players controlled by people on other PCs
 * @param o.remoteInput (id) -> [input, camYaw] for this frame (multiplayer)
 * @param o.tell    (id, text, tone) a message just for that player (multiplayer)
 * @param o.youName your name in a multiplayer game (null: single player, texts say "you")
 */
export function makeTeamGame({ scene, mode, you, ball, hud, rumble = () => {}, onOver = () => {}, youRole = 0, sound = { whistle() {} }, difficulty = () => 'normal', onPlay = () => {}, humans = [], remoteInput = () => null, tell = () => {}, youName = null }) {
  const game = createGame(mode);
  const n = game.size;
  const all = [];
  const add = (p, team, slot, isYou, name) =>
    all.push({ p, team, slot, isYou, name, stats: { pts: 0, reb: 0, ast: 0, fgm: 0, fga: 0 }, ai: { think: 0, action: null, mate: -1, releaseAt: 0.82, stealCd: 0, passTo: null } });
  // slot = role index, so matchups are role against role (point guard on point guard)
  const roles = lineup(mode);
  const youSlot = Math.max(0, Math.min(n - 1, youRole));
  you.setLook({ ...HOME_COLOURS, ...roles[youSlot].look }, roles[youSlot].ratings);
  const net = youName != null;
  add(you, 0, youSlot, true, net ? youName : 'You');
  const humanAt = (team, slot) => humans.find((h) => h.team === team && h.slot === slot);
  let mateNo = 0;
  for (let i = 0; i < n; i++) {
    if (i === youSlot) continue;
    const h = humanAt(0, i);
    const label = `Teammate ${++mateNo}`;
    add(makePlayer(scene, { ...HOME_COLOURS, ...roles[i].look }, { ratings: roles[i].ratings }), 0, i, false, h ? h.name : label);
    if (h) all[all.length - 1].human = h.id;
  }
  for (let i = 0; i < n; i++) {
    const h = humanAt(1, i);
    add(makePlayer(scene, { ...AWAY_COLOURS, ...roles[i].look }, { ratings: roles[i].ratings }), 1, i, false, h ? h.name : `Sun ${roles[i].short}`);
    if (h) all[all.length - 1].human = h.id;
  }
  /** you, or a person on another PC (not the AI) */
  const isHuman = (x) => x.isYou || Boolean(x.human);
  /** a player's name in texts ("you" for you in a single-player game) */
  const nm = (pl) => (pl.isYou && !net ? 'you' : pl.name);
  /** a message for one human player */
  const say = (pl, text, tone) => (pl.isYou ? hud.flash(text, tone) : pl.human && tell(pl.human, text, tone));
  // this frame's input for each human player: [input, camera yaw]
  const idleIn = { forward: 0, right: 0, sprint: false, shootDown: false, shootUp: false };
  let youIn = idleIn;
  let youYaw = 0;
  let frameIn = new Map();
  const inOf = (pl) => (pl.isYou ? [youIn, youYaw] : frameIn.get(pl) || [idleIn, 0]);
  for (const x of all) x.role = roles[x.slot];
  /** the hoop a team attacks: on a full court your team the near one (0), the other team the far one (1) */
  const hoopOf = (t) => (game.full ? t : 0);
  for (const x of all) x.p.hoop = hoopOf(x.team);
  /** world -> frame of hoop h, and back (frame: that hoop is the near hoop) */
  const F = (p, h) => toFrame({ x: p.x, z: p.z }, h);
  const W = (p, h) => fromFrame(p, h);
  /** a facing angle in the frame of hoop h, in the world (the mirror is a half turn) */
  const WF = (facing, h) => (h ? facing + Math.PI : facing);
  const R = (pl, k) => pl.p.ratings?.[k] ?? 80;
  /** shooting difficulty multiplier: the setting for the other team, Normal for your teammates */
  const diffFor = (pl) => (pl.team === 1 ? DIFFICULTY[difficulty()] ?? 1 : 1);
  const FINISH_DIFF = { easy: 0.85, normal: 1, hard: 1.08 };
  const team = (t) => all.filter((x) => x.team === t);
  const manOf = (pl) => all.find((x) => x.team !== pl.team && x.slot === pl.slot); // matchups by slot
  const opponents = (pl) => all.filter((x) => x.team !== pl.team);
  const openness = (pl) => Math.min(...opponents(pl).map((o) => flat(o.p.pos, pl.p.pos)));
  const nearestOpp = (pl) => opponents(pl).reduce((a, o) => (!a || flat(o.p.pos, pl.p.pos) < flat(a.p.pos, pl.p.pos) ? o : a), null);

  let shot = null; // {team, points, by, age, blocked}: a shot in the air
  let pass = null; // {to, age, grace}: a pass in the air (only the receiver can catch it at first)
  // a dead ball being walked out and inbounded: {kind, spot, phase: 'whistle'|'fetch'|'walk'|'set', t,
  // inb (the inbounder), carry (has it in their hands), callFor (you asked for the inbound pass)}
  let dead = null;
  let freeze = 0; // short pause at the check
  let overT = 0;
  let looseT = 0;
  let lastHolder = null;
  let holdTime = 0;
  let scoreText = '';
  let lastTouch = 0; // team that touched the ball last (out of bounds goes against them)
  let looseWhy = ''; // why the ball is loose (steal, tip, block): said when someone picks it up
  const yourStats = all[0].stats; // your stats (top right); every player has their own
  let gameT = 0; // seconds of play (for assists: a pass that leads to a shot within 5 s)
  const counts = { tips: [0, 0], steals: [0, 0], blocks: [0, 0], outs: [0, 0], jumpers: [0, 0], jumpersMade: [0, 0], greens: [0, 0], finishes: [0, 0], finishesMade: [0, 0] }; // per team (for checks and a future box score)

  function place(pl, x, z, facing) {
    const p = pl.p;
    p.placeAt(x, z, facing);
    Object.assign(p, { hasBall: false, charging: false, move: null, finish: null, rebJump: false, deny: 0, reach: 0, screening: false, boxOut: false, screenedT: 0, jump: 0, jumpVel: 0, pickupCooldown: 0, catchRange: PICKUP_RANGE, boost: 0 });
    pl.ai.action = null;
    pl.ai.passTo = null;
  }

  /** Check the ball at the top: the offense spreads out, each defender picks up their man. */
  function setup(off) {
    game.offense = off;
    const offense = team(off);
    const handler = off === 0 ? all[0] : offense[0];
    const others = offense.filter((x) => x !== handler);
    const h = hoopOf(off); // everything below in the frame of the hoop the offense attacks
    const spots = assignSpots(others.map((x) => ({ x: x.slot === 1 ? -4 : 4, z: 0 })), CHECK);
    const at = (pl, p, facing) => {
      const w = W(p, h);
      place(pl, w.x, w.z, WF(facing, h));
    };
    at(handler, CHECK, Math.PI);
    others.forEach((x, i) => at(x, spots[i], Math.PI));
    for (const d of team(1 - off)) {
      const man = manOf(d);
      at(d, defendSpot(F(man.p.pos, h), man === handler, CHECK), 0);
    }
    handler.p.hasBall = true;
    handler.p.dribblePhase = 0;
    lastTouch = off;
    const cw = W(CHECK, h);
    ball.p = { x: cw.x, y: 1, z: cw.z };
    ball.v = { x: 0, y: 0, z: 0 };
    shot = null;
    pass = null;
    freeze = 0.9;
    holdTime = 0;
    hud.possession(off, 'Check ball');
    showScore();
  }

  /**
   * The whistle: the ball is dead. `kind` 'basket' | 'top' | 'out' | 'violation' (sim/inbound.js),
   * `hoop` the hoop a basket went through, `at` where the ball went dead. game.offense already says
   * who gets it.
   */
  function deadBall(kind, hoop = 0, at = ball.p) {
    sound.whistle(kind === 'basket' ? 'short' : kind === 'violation' ? 'long' : 'double');
    const spot = inboundSpot(kind, { x: at.x, z: at.z }, { full: game.full, hoop });
    dead = { kind, spot, phase: 'whistle', t: 0, inb: null, carry: false, callFor: false };
    shot = null;
    pass = null;
    for (const x of all) Object.assign(x.p, { hasBall: false, charging: false, move: null, screening: false, boxOut: false, deny: 0, pickupCooldown: 1 });
  }

  /** your pass target: Teammate 1 / 2 by their button, else the one toward the stick (or where you face) */
  function aimedMate(me, input, camYaw, mates) {
    if (input.mate1 && mates[0]) return mates[0];
    if (input.mate2 && mates[1]) return mates[1];
    if (!input.pass || !mates.length) return null;
    let dir = {
      x: -Math.sin(camYaw) * input.forward + Math.cos(camYaw) * input.right,
      z: -Math.cos(camYaw) * input.forward - Math.sin(camYaw) * input.right,
    };
    if (Math.hypot(dir.x, dir.z) < 0.2) dir = { x: Math.sin(me.facing), z: Math.cos(me.facing) };
    const i = choosePassTarget(me.pos, dir, mates.map((m) => ({ x: m.p.pos.x, z: m.p.pos.z, open: openness(m) })));
    return mates[i] || null;
  }

  /** Runs the dead ball: whistle -> walk to the ball -> walk it out -> pass it in. */
  function stepDead(dt, youInput, camYaw) {
    const d = dead;
    d.t += dt;
    const off = team(game.offense);
    if (d.phase === 'whistle') {
      // everyone pulls up; the nearest player of the team getting the ball goes to get it
      if (d.t > 0.7) {
        d.phase = 'fetch';
        d.t = 0;
        d.inb = off.reduce((a, x) => (!a || flat(x.p.pos, ball.p) < flat(a.p.pos, ball.p) ? x : a), null);
        if (isHuman(d.inb)) say(d.inb, 'You take it out', 'info');
      }
    } else if (d.phase === 'fetch') {
      if ((flat(d.inb.p.pos, ball.p) < 0.75 && ball.p.y < 1.6) || d.t > 6) {
        d.phase = 'walk';
        d.t = 0;
        d.carry = true;
      }
    } else if (d.phase === 'walk') {
      if (flat(d.inb.p.pos, d.spot) < 0.3 || d.t > 8) {
        d.phase = 'set';
        d.t = 0;
        if (isHuman(d.inb)) say(d.inb, 'Inbound it: pass', 'info');
      }
    } else if (!game.full && d.t < 4 && all.some((x) => x !== d.inb && (x.p.deadDist ?? 0) > 0.45)) {
      // half court: wait until everyone is at their starting spot (at most 4 s)
      d.waited = d.t;
    } else if (d.t - (d.waited ?? 0) > 0.35) {
      // set out of bounds, facing in: pass it in
      const mates = off.filter((x) => x !== d.inb);
      let to = null;
      if (isHuman(d.inb)) {
        const [ii, yy] = inOf(d.inb);
        to = aimedMate(d.inb.p, ii, yy, mates);
        if (!to && d.t - (d.waited ?? 0) > 4) to = mates.reduce((a, x) => (!a || openness(x) > openness(a) ? x : a), null);
      } else if (d.callFor && mates.includes(d.callFor) && d.t - (d.waited ?? 0) > 0.35) to = d.callFor;
      else if (d.t - (d.waited ?? 0) > 0.9) {
        // the most open teammate (you, if you're about as open as the best)
        const score = (x) => openness(x) + (isHuman(x) ? 0.4 : 0);
        to = mates.reduce((a, x) => (!a || score(x) > score(a) ? x : a), null);
      }
      if (to) {
        d.inb.p.hasBall = true;
        d.inb.p.pickupCooldown = 0;
        passBall(d.inb, to);
        d.inb.p.faceTarget = null;
        dead = null;
      }
    }
  }

  /** Stick input for a player while the ball is dead (you move freely unless you're taking it out). */
  function deadInput(pl, youInput) {
    const d = dead;
    const me = pl.p;
    const idle = { forward: 0, right: 0, sprint: false, shootDown: false, shootUp: false };
    Object.assign(me, { deny: 0, boxOut: false, screening: false });
    me.deadDist = 0; // how far from their spot (half court: the inbound waits until everyone is there)
    if (isHuman(pl) && pl !== d.inb) {
      if (youInput.pass && game.offense === pl.team) d.callFor = pl; // call for the inbound
      // full court: move freely. Half court: everyone, you too, walks to a starting spot on their own,
      // so nobody gets a head start before the check.
      if (game.full) return { ...idle, forward: youInput.forward, right: youInput.right, sprint: youInput.sprint };
    }
    if (d.phase === 'whistle') return idle;
    let target = null;
    if (pl === d.inb) target = d.phase === 'fetch' ? ball.p : d.phase === 'walk' ? d.spot : null;
    else if (pl.team === game.offense) {
      // get open for the inbound: a few metres in, one each side
      const mates = team(pl.team).filter((x) => x !== d.inb);
      target = receiverSpots(d.spot, mates.length)[mates.indexOf(pl)];
    } else {
      const man = manOf(pl);
      const h = hoopOf(1 - pl.team); // the hoop this player defends
      if (man === d.inb) target = { x: d.spot.x + d.spot.inward.x * 1.2, z: d.spot.z + d.spot.inward.z * 1.2 };
      else target = W(defendSpot(F(man.p.pos, h), false, F(d.spot, h)), h);
    }
    if (!target) return idle;
    if (pl !== d.inb) target = { x: Math.max(-COURT.halfWidth + 0.5, Math.min(COURT.halfWidth - 0.5, target.x)), z: Math.max(COURT.baselineZ + 0.5, Math.min(courtEndZ() - 0.5, target.z)) };
    const handsUp = manOf(pl) === d.inb && d.phase === 'set';
    const dx = target.x - me.pos.x;
    const dz = target.z - me.pos.z;
    const dist = Math.hypot(dx, dz);
    if (pl !== d.inb) me.deadDist = dist;
    if (dist < 0.2) return { ...idle, handsUp };
    const k = 0.55 * Math.min(1, dist / 0.8); // a brisk walk (about 2.9 m/s)
    return { ...idle, right: (dx / dist) * k, forward: (-dz / dist) * k, handsUp };
  }

  function showScore() {
    const [us, them] = game.score;
    let note = `${mode === '2v2' ? '2v2 · make it, take it' : '3v3 · full court'} · to 21`;
    if (game.winner != null) note = net ? `${game.winner === 0 ? 'Moon' : 'Sun'} team wins!` : game.winner === 0 ? 'You win!' : 'They win';
    else if (game.needsClear) note = `${game.offense === 0 ? 'Take it back' : 'They have to take it back'} past the arc`;
    const text = `${us}|${them}|${game.offense}|${note}`;
    if (text !== scoreText) {
      scoreText = text;
      hud.setTeamScore(us, them, game.winner == null ? game.offense : -1, note);
    }
  }

  function passBall(from, to) {
    // the passer squares up to the receiver and pushes the ball out from the chest
    const f = from.p;
    f.facing = Math.atan2(to.p.pos.x - f.pos.x, to.p.pos.z - f.pos.z);
    f.rig.root.rotation.y = f.facing;
    const start = { x: f.pos.x + Math.sin(f.facing) * 0.35, y: 1.25 * f.rig.height, z: f.pos.z + Math.cos(f.facing) * 0.35 };
    const plan = planPass(start, to.p.pos, to.p.vel, 1.2);
    launchBall(ball, start, plan.velocity);
    Object.assign(f, { hasBall: false, move: null, pickupCooldown: 0.45, passAnim: 0.3 });
    to.p.catchRange = 1.15;
    pass = { from, to, age: 0, grace: 0.3, time: plan.time };
    to.assistFrom = from;
    to.assistT = gameT;
    lastTouch = from.team;
    shot = null;
  }

  function jump(pl) {
    if (pl.p.jump === 0 && !pl.p.hasBall) {
      pl.p.jumpVel = 3.4; // about 0.6 m
      pl.p.jump = 0.001;
      pl.p.rebJump = true; // arms up
    }
  }

  /** A shot is up and still high (or rising): time to box out, before going for the ball. */
  function boxPhase() {
    return Boolean(shot) && !shot.blocked && !all.some((x) => x.p.hasBall) && shot.age > 0.15 && (ball.v.y > 0 || ball.p.y > 3.3);
  }

  /** The steal animation: a quick lunge toward the ball with the arm on the ball's side. */
  function lunge(pl) {
    const p = pl.p;
    const dx = ball.p.x - p.pos.x;
    const dz = ball.p.z - p.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    p.reach = REACH_TIME;
    // the player's right is (-cos f, sin f)
    p.reachSide = dx * -Math.cos(p.facing) + dz * Math.sin(p.facing) >= 0 ? 1 : -1;
    if (d < 2.5 && p.jump === 0) {
      // a step at the ball (adds to whatever you were doing, capped)
      p.vel.x += (dx / d) * 2.4;
      p.vel.z += (dz / d) * 2.4;
      const v = Math.hypot(p.vel.x, p.vel.z);
      if (v > 5) p.vel.multiplyScalar(5 / v);
    }
  }

  /** Steal (on the ball handler) or block (on a shot just released). */
  function tryDefend(pl, holder) {
    if (pl.ai.stealCd > 0) return;
    if (holder && !holder.p.hasBall) holder = null; // passed or shot earlier this frame
    pl.ai.stealCd = 0.8;
    const mine = pl.team === 0;
    // a pass in the air: reach in and try to tip it
    if (!holder && pass && pass.from.team !== pl.team) {
      lunge(pl);
      const d = flat(ball.p, pl.p.pos);
      if (Math.random() < interceptChance({ dist: d, height: ball.p.y }) * defenseScale(R(pl, 'defense')) * tipScale(R(pass.from, 'playmaking'))) {
        // tipped: the ball pops up and drops near the defender; anyone can grab it
        const tx = pl.p.pos.x - ball.p.x;
        const tz = pl.p.pos.z - ball.p.z;
        ball.v = { x: tx * 1.6, y: 1.6, z: tz * 1.6 };
        pass = null;
        counts.tips[pl.team]++;
        looseWhy = `Tipped pass: ${nm(pl)}`;
        lastTouch = pl.team;
        rumble(0.3, 0.5, 140);
      }
      return;
    }
    if (!holder && shot && shot.team !== pl.team && !shot.blocked) {
      jump(pl);
      const d = flat(ball.p, pl.p.pos);
      if (Math.random() < blockChance({ dist: d, height: ball.p.y, age: shot.age }) * defenseScale(R(pl, 'defense'))) {
        shot.blocked = true;
        counts.blocks[pl.team]++;
        looseWhy = 'Blocked shot';
        onPlay('block', pl.team);
        lastTouch = pl.team;
        const ax = ball.p.x - pl.p.pos.x;
        const az = ball.p.z - pl.p.pos.z;
        const al = Math.hypot(ax, az) || 1;
        ball.v = { x: (ax / al) * 4.5, y: -1, z: (az / al) * 4.5 };
        hud.shotResult(`Blocked by ${nm(pl)}`, mine);
        if (mine) rumble(0.4, 0.8, 200);
      }
      return;
    }
    if (!holder || holder.team === pl.team) return;
    lunge(pl);
    pl.ai.stealCd = 1.2; // a missed reach costs you a moment (set back to 0.8 on a steal)
    // reach for the ball itself: easier when a move swings it out in front of you
    const d = Math.min(flat(ball.p, pl.p.pos), flat(holder.p.pos, pl.p.pos));
    const exposed = Boolean(holder.p.move) && isExposed(holder.p.pos, ball.p, pl.p.pos);
    if (Math.random() < stealChance({ dist: d, charging: holder.p.charging, inMove: Boolean(holder.p.move), exposed }) * defenseScale(R(pl, 'defense')) * stripScale(R(holder, 'dribble'))) {
      Object.assign(holder.p, { hasBall: false, charging: false, move: null, finish: null, pickupCooldown: 0.7 });
      const dx = pl.p.pos.x - holder.p.pos.x;
      const dz = pl.p.pos.z - holder.p.pos.z;
      const dl = Math.hypot(dx, dz) || 1;
      launchBall(ball, { x: ball.p.x, y: Math.max(ball.p.y, 0.6), z: ball.p.z }, { x: (dx / dl) * 2.2, y: 1.8, z: (dz / dl) * 2.2 });
      shot = null;
      pass = null;
      counts.steals[pl.team]++;
      looseWhy = `Steal: ${nm(pl)}`;
      onPlay('steal', pl.team);
      lastTouch = pl.team;
      pl.ai.stealCd = 0.8;
      rumble(0.3, 0.6, 160);
    }
  }

  // ----- your controls on top of the normal ones: pass / call for the ball / 1 / 2 / steal -----
  function youControls(pl, input, holder, camYaw) {
    const me = pl.p;
    const mates = team(pl.team).filter((x) => x !== pl);
    if (me.hasBall && !me.charging && !me.finish && me.jump === 0) {
      const to = aimedMate(me, input, camYaw, mates);
      if (to) passBall(pl, to);
    } else if (!me.hasBall && holder && holder.team === pl.team && !isHuman(holder)) {
      // call for the ball: the teammate passes it to you
      if (input.pass || (input.mate1 && holder === mates[0]) || (input.mate2 && holder === mates[1])) holder.ai.passTo = pl;
    }
    // hold the steal button while a teammate has the ball: set a screen where you stand
    me.screening = Boolean(input.screen) && !me.hasBall && Boolean(holder) && holder.team === pl.team;
    // the same button while a shot is up and you're near its rim: box out
    me.boxOut = Boolean(input.screen) && !me.hasBall && boxPhase() && distanceToHoop(me.pos.x, me.pos.z, shot.hoop) < 6;
    if (input.steal && !me.screening) tryDefend(pl, holder);
    return { ...input };
  }

  // ----- AI -----
  function spotFor(pl) {
    const offBall = team(pl.team).filter((x) => !isHuman(x) && !x.p.hasBall);
    const h = hoopOf(pl.team);
    const spots = assignSpots(offBall.map((x) => F(x.p.pos, h)), F(ball.p, h));
    const s = spots[offBall.indexOf(pl)];
    return s ? W(s, h) : pl.p.pos;
  }
  /** nearest AI player of this team to the ball (the one who chases rebounds and loose balls) */
  function isChaser(pl) {
    const mates = team(pl.team).filter((x) => !isHuman(x));
    const best = mates.reduce((a, x) => (!a || flat(x.p.pos, ball.p) < flat(a.p.pos, ball.p) ? x : a), null);
    return best === pl;
  }

  function aiControls(pl, dt, holder) {
    const me = pl.p;
    const ai = pl.ai;
    const out = { forward: 0, right: 0, sprint: false, shootDown: false, shootUp: false };
    me.deny = 0; // (set again below while playing a passing lane)
    me.boxOut = false; // (and below while boxing out)
    let target = null;
    let sprint = false;
    if (me.hasBall) {
      if (me.finish) return out; // layup / dunk in progress
      if (me.charging) {
        if (meterValue(me.chargeTime) >= ai.releaseAt) out.shootUp = true;
        return out;
      }
      if (me.jump > 0) return out;
      if (ai.passTo) {
        const t = ai.passTo;
        ai.passTo = null;
        if (t.team === pl.team && !t.p.hasBall) {
          passBall(pl, t);
          return out;
        }
      }
      ai.think -= dt;
      if (ai.think <= 0 || !ai.action) {
        ai.think = 0.3 + Math.random() * 0.2;
        const mates = team(pl.team)
          .filter((x) => x !== pl)
          .map((x) => ({ index: all.indexOf(x), open: openness(x) }));
        const d = decideWithBall({ pos: F(me.pos, me.hoop), holdTime, needsClear: game.needsClear && game.offense === pl.team, openness: openness(pl), mates, clock: game.clock, threeOpen: threeOpenness(R(pl, 'three')) });
        ai.action = d.action;
        ai.mate = d.mate;
      }
      if (ai.action === 'shoot') {
        // how often they hit the green follows their rating (and the difficulty, for the other team)
        const rating = R(pl, shotKind(distanceToHoop(me.pos.x, me.pos.z, me.hoop), isThreePointer(me.pos.x, me.pos.z, me.hoop)));
        ai.releaseAt = aiReleaseMeter({ rating, contest: me.contest, greenScale: me.greenScale, difficulty: diffFor(pl), frame: dt / METER.fillTime });
        ai.action = null;
        out.shootDown = true;
        return out;
      }
      if (ai.action === 'pass') {
        const t = all[ai.mate];
        ai.action = null;
        if (t && t.team === pl.team) passBall(pl, t);
        return out;
      }
      if (ai.action === 'clear') {
        target = W({ x: F(me.pos, me.hoop).x * 0.6, z: CHECK.z + 0.3 }, me.hoop);
      } else {
        // drive at the rim, going around the nearest defender (bringing it up the floor first on a full court)
        const def = nearestOpp(pl);
        const side = def ? Math.sign(F(me.pos, me.hoop).x - F(def.p.pos, me.hoop).x) || 1 : 1;
        target = W({ x: side * 0.9, z: COURT.hoopZ + 1.2 }, me.hoop);
        // a teammate screening close by: come off the screen, brushing past it on the far side from
        // your defender so he has to go through it
        const scr = team(pl.team).find((x) => x !== pl && x.p.screening && flat(x.p.pos, me.pos) < 4);
        if (scr && def) {
          const ux = scr.p.pos.x - def.p.pos.x;
          const uz = scr.p.pos.z - def.p.pos.z;
          const ul = Math.hypot(ux, uz) || 1;
          const past = { x: scr.p.pos.x + (ux / ul) * 1.1, z: scr.p.pos.z + (uz / ul) * 1.1 };
          if (flat(past, me.pos) > 0.6) target = past;
        }
        sprint = openness(pl) > 1.2;
        if (!me.move && Math.random() < dt * 0.4) out.crossover = true; // a bit of flair
      }
    } else if (!holder) {
      // ball in the air or on the floor
      if (pass && pass.to === pl) {
        // come to meet the pass: a short step toward the ball, facing it
        const bx = ball.p.x - me.pos.x;
        const bz = ball.p.z - me.pos.z;
        const bl = Math.hypot(bx, bz) || 1;
        target = { x: me.pos.x + (bx / bl) * Math.min(1, bl), z: me.pos.z + (bz / bl) * Math.min(1, bl) };
      }
      else if (!dead && !pass && boxPhase() && distanceToHoop(me.pos.x, me.pos.z, shot.hoop) < 5.5) {
        // a shot is up: find your man and get between him and the rim, back into him
        const man = manOf(pl);
        const rim = W({ x: 0, z: COURT.hoopZ }, shot.hoop);
        const ux = rim.x - man.p.pos.x;
        const uz = rim.z - man.p.pos.z;
        const ul = Math.hypot(ux, uz) || 1;
        target = { x: man.p.pos.x + (ux / ul) * 0.65, z: man.p.pos.z + (uz / ul) * 0.65 };
        me.boxOut = true;
      } else if (!dead && !pass && isChaser(pl)) {
        const high = shot && ball.p.y > 2.4;
        target = high ? W({ x: F(me.pos, shot.hoop).x * 0.3, z: COURT.hoopZ + 1.6 }, shot.hoop) : { x: ball.p.x + ball.v.x * 0.25, z: ball.p.z + ball.v.z * 0.25 };
        sprint = true;
      } else if (game.offense === pl.team) target = spotFor(pl);
      else {
        const h = hoopOf(1 - pl.team); // the hoop this player defends
        target = W(defendSpot(F(manOf(pl).p.pos, h), false, F(ball.p, h)), h);
      }
      if (shot && shot.team !== pl.team && shot.age < 0.6 && flat(shot.by.p.pos, me.pos) < 2.4) out.handsUp = true;
      // jump for a rebound: a ball coming down overhead, close by (too high to grab standing)
      if (!dead && !pass && ball.v.y < 0 && ball.p.y > LOW_GRAB && ball.p.y < 2.9 && flat(ball.p, me.pos) < 1.2) out.jump = true;
      // reach for a pass going by
      // (not right at the release: the passer protects it as it leaves the hands)
      if (pass && pass.from.team !== pl.team && pass.age > 0.18 && flat(ball.p, me.pos) < 1.05 && ball.p.y < 2.3 && Math.random() < dt * 2.2) tryDefend(pl, null);
      // block a shot that was just released nearby
      if (shot && shot.team !== pl.team && shot.age < 0.35 && flat(ball.p, me.pos) < 1.2 && Math.random() < dt * 8) tryDefend(pl, null);
    } else if (holder.team === pl.team) {
      target = spotFor(pl);
    } else {
      // defense: stay between your man and the hoop; reach for steals on the ball
      const man = manOf(pl);
      const onBall = man === holder;
      const h = holder.p.hoop; // the hoop this player defends
      target = W(defendSpot(F(man.p.pos, h), onBall, F(holder.p.pos, h)), h);
      // off the ball and one pass away: play the passing lane (a step into the line from the ball to
      // your man, arm out in it)
      const toMan = flat(man.p.pos, holder.p.pos);
      if (!onBall && toMan < 7.5 && toMan > 1.5) {
        const k = 1.1 / toMan;
        target = { x: man.p.pos.x + (holder.p.pos.x - man.p.pos.x) * k * 1.0 + (target.x - man.p.pos.x) * 0.35, z: man.p.pos.z + (holder.p.pos.z - man.p.pos.z) * k + (target.z - man.p.pos.z) * 0.35 };
        const bx = holder.p.pos.x - me.pos.x;
        const bz = holder.p.pos.z - me.pos.z;
        me.deny = bx * -Math.cos(me.facing) + bz * Math.sin(me.facing) >= 0 ? 1 : -1;
      }
      sprint = flat(target, me.pos) > 2;
      // hands up on the ball when the handler rises to shoot or gets near the rim
      const near = flat(holder.p.pos, me.pos) < 2.4;
      out.handsUp = onBall && near && (holder.p.charging || distanceToHoop(holder.p.pos.x, holder.p.pos.z, h) < 4.5);
      const exposed = onBall && holder.p.move && isExposed(holder.p.pos, ball.p, me.pos);
      if (onBall && flat(holder.p.pos, me.pos) < 1.4 && Math.random() < dt * (exposed ? 3 : 0.45)) tryDefend(pl, holder);
    }
    if (target) {
      // AI players stay inside the lines
      target = { x: Math.max(-COURT.halfWidth + 0.5, Math.min(COURT.halfWidth - 0.5, target.x)), z: Math.max(COURT.baselineZ + 0.5, Math.min(courtEndZ() - 0.5, target.z)) };
      const dx = target.x - me.pos.x;
      const dz = target.z - me.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.25) {
        const s = Math.min(1, d / 1.2);
        out.right = (dx / d) * s; // AI input is in world space (camera yaw 0): right = +x, forward = -z
        out.forward = (-dz / d) * s;
      }
      out.sprint = sprint && d > 1.5;
    }
    return out;
  }

  // ----- events -----
  let ballFree = false;
  function onEvent(pl, e) {
    if (e.type === 'shot') {
      lastTouch = pl.team;
      shot = { team: pl.team, points: e.shot.points, by: pl, age: 0, blocked: false, hoop: pl.p.hoop, finish: Boolean(e.shot.kind) };
      if (e.shot.kind) counts.finishes[pl.team]++;
      else {
        counts.jumpers[pl.team]++;
        if (e.shot.grade === 'perfect') counts.greens[pl.team]++;
      }
      pass = null;
      const fin = e.shot.kind; // 'layup' | 'dunk' | undefined (jump shot)
      const whose = pl.isYou && !net ? 'Your' : `${pl.name}'s`;
      hud.shotFeedback({
        who: `${whose} ${fin || (e.shot.points === 3 ? 'three' : 'shot')}`,
        ours: pl.team === 0,
        timing: fin ? `${fin === 'dunk' ? 'Dunk' : 'Layup'} ${Math.round(e.shot.chance * 100)}%` : e.shot.grade,
        contest: Math.round((e.shot.contest || 0) * 100),
        distance: distanceToHoop(pl.p.pos.x, pl.p.pos.z, pl.p.hoop),
      });
      // an assist: a teammate's pass caught less than 5 s before the shot
      shot.assistFrom = pl.p.assistFrom && pl.p.assistFrom.team === pl.team && gameT - pl.p.assistT < 5 ? pl.p.assistFrom : null;
      pl.stats.fga++;
      // defenders close by jump to contest
      for (const o of opponents(pl)) if (!isHuman(o) && flat(o.p.pos, pl.p.pos) < 1.8 && Math.random() < 0.7) jump(o);
    } else if (e.type === 'pickup') {
      // offensive rebound off the rim: a fresh shot clock
      if (shot && shot.rim && shot.team === pl.team) resetClock(game);
      const wasShot = Boolean(shot);
      const wasPass = Boolean(pass) && pass.to !== pl;
      if (!(pass && pass.to === pl)) pl.p.assistFrom = null; // only a pass caught sets up an assist
      if (wasShot) {
        if (!shot.blocked) hud.shotResult('Missed', shot.team !== 0);
        pl.stats.reb++;
      }
      ballFree = false;
      lastTouch = pl.team;
      pass = null;
      shot = null;
      looseT = 0;
      for (const x of all) if (x !== pl) x.p.catchRange = PICKUP_RANGE;
      const why = looseWhy || (wasShot ? 'Rebound' : wasPass ? 'Interception' : 'Loose ball');
      looseWhy = '';
      if (gainPossession(game, pl.team) === 'turnover') hud.possession(pl.team, `${why}${game.needsClear ? ' · take it back' : ''}`);
    }
  }

  function onBasket(e) {
    if (!shot || shot.blocked || dead) return;
    if ((e.hoop ?? 0) !== shot.hoop) return; // (through the other team's hoop: nothing)
    const s = shot;
    shot = null;
    const r = scoreBasket(game, s.team, s.points);
    if (r.counted) {
      if (s.finish) counts.finishesMade[s.team]++;
      else counts.jumpersMade[s.team]++;
      const ours = s.team === 0;
      s.by.stats.fgm++;
      s.by.stats.pts += s.points;
      if (s.assistFrom) s.assistFrom.stats.ast++;
      onPlay(r.winner != null ? 'win' : 'score', r.winner != null ? r.winner : s.team);
      hud.shotResult(`${e.swish ? 'Swish' : 'Made'} +${s.points}${s.assistFrom ? ` · assist ${nm(s.assistFrom)}` : ''}`, ours);
      if (ours) rumble(0.25, 0.5, 180);
      if (r.winner != null) {
        if (net) hud.flash(`${r.winner === 0 ? 'Moon' : 'Sun'} team wins ${game.score[r.winner]}–${game.score[1 - r.winner]}!`, r.winner === 0 ? 'good' : 'bad');
        else hud.flash(r.winner === 0 ? `You win ${game.score[0]}–${game.score[1]}!` : `They win ${game.score[1]}–${game.score[0]}`, r.winner === 0 ? 'good' : 'bad');
        if (r.winner === 0) rumble(0.5, 1, 500);
        sound.whistle('long');
      } else {
        hud.possession(game.offense, game.makeItTakeIt ? 'Make it, take it' : 'After the basket');
        deadBall('basket', s.hoop);
      }
    } else if (r.reason === 'clear') {
      hud.possession(game.offense, 'No basket: not taken back');
      hud.shotResult('No basket: take it back first', s.team !== 0);
      deadBall('top');
    }
    showScore();
  }

  /** Out of bounds: the ball landed or hit the fence outside the lines, or `stepper` walked out with it. */
  function callOut(stepper) {
    if (dead || game.winner != null) return;
    const at = stepper ? { x: stepper.p.pos.x, z: stepper.p.pos.z } : { x: ball.p.x, z: ball.p.z };
    const loser = stepper ? stepper.team : lastTouch;
    const next = outOfBounds(game, loser);
    if (stepper) Object.assign(stepper.p, { hasBall: false, charging: false, move: null, pickupCooldown: 1.5 });
    shot = null;
    pass = null;
    counts.outs[loser]++;
    hud.possession(next, `Out of bounds${stepper ? `: ${nm(stepper)} stepped out` : ''}`);
    deadBall('out', 0, at);
    // stepped out with it: the ball drops where they stood
    if (stepper) {
      ball.p = { x: at.x, y: 0.5, z: at.z };
      ball.v = { x: 0, y: 0, z: 0 };
    }
    showScore();
  }

  // ----- every frame -----
  function update(dt, youInput, camYaw) {
    youIn = youInput;
    youYaw = camYaw;
    frameIn = new Map(all.filter((x) => x.human).map((x) => [x, remoteInput(x.human) || [idleIn, 0]]));
    freeze = Math.max(0, freeze - dt);
    gameT += dt;
    hud.setStats([['PTS', yourStats.pts], ['REB', yourStats.reb], ['AST', yourStats.ast], ['FG%', yourStats.fga ? Math.round((yourStats.fgm / yourStats.fga) * 100) : '–']]);
    if (game.winner != null) {
      overT += dt;
      if (overT > 4.5) {
        overT = -Infinity; // only once
        onOver();
      }
    }
    if (dead) stepDead(dt, youInput, camYaw);
    const holder = all.find((x) => x.p.hasBall) || null;
    if (holder !== lastHolder) {
      lastHolder = holder;
      holdTime = 0;
    } else holdTime += dt;
    if (holder && freeze <= 0 && isOut(holder.p.pos.x, holder.p.pos.z, game.full)) callOut(holder);
    if (holder && updateClear(game, holder.team, holder.p.pos.x, holder.p.pos.z)) {
      hud.possession(holder.team, 'Taken back: live');
    }
    if (shot) shot.age += dt;
    // shot clock: runs while the offense has the ball or it's loose; stops while a shot is up
    const shotUp = shot && !shot.blocked && !holder;
    if (freeze <= 0 && !dead && game.winner == null && !shotUp && tickClock(game, dt)) {
      const next = shotClockViolation(game);
      const at = holder ? { x: holder.p.pos.x, z: holder.p.pos.z } : { x: ball.p.x, z: ball.p.z };
      hud.possession(next, 'Shot clock violation');
      deadBall('violation', 0, at);
    }
    hud.setShotClock(game.winner == null ? game.clock : null);
    if (pass) {
      pass.age += dt;
      if (pass.age > 2) pass = null;
    }

    ballFree = !holder && !dead && game.winner == null;
    // the other team's layups and dunks follow the difficulty too
    for (const x of all) x.p.finishScale = x.team === 1 ? FINISH_DIFF[difficulty()] ?? 1 : 1;
    const idle = { forward: 0, right: 0, sprint: false, shootDown: false, shootUp: false };
    for (const pl of all) {
      pl.ai.stealCd = Math.max(0, pl.ai.stealCd - dt);
      let inp;
      if (freeze > 0 || game.winner != null) inp = { ...idle, shootUp: pl.p.charging };
      else if (dead) inp = deadInput(pl, inOf(pl)[0]);
      else if (isHuman(pl)) inp = youControls(pl, inOf(pl)[0], holder, inOf(pl)[1]);
      else inp = aiControls(pl, dt, holder);
      // a pass in the air is the receiver's: others have to tip it (steal button) or wait until it's missed
      // and a shot on its way up can't be grabbed (blocks go through the block roll)
      inp.canPickup = ballFree && (!pass || pass.to === pl || pass.age > pass.time + 0.4) && !(shot && !shot.rim && ball.v.y > 0);
      // standing, you only grab a ball about waist high: higher needs a jump (Y / triangle). A pass
      // coming to you is caught at the chest.
      inp.pickupTop = pass && pass.to === pl ? HIGH_GRAB : LOW_GRAB;
      pl.p.contest = pl.p.hasBall
        ? contestFor(pl.p.pos, opponents(pl).map((o) => ({ x: o.p.pos.x, z: o.p.pos.z, handsUp: o.p.handsUp, facing: o.p.facing, airborne: o.p.jump > 0, strength: defenseScale(R(o, 'defense')) })))
        : 0;
      const ev = [];
      pl.p.update(dt, inp, isHuman(pl) ? inOf(pl)[1] : 0, ball, ev);
      for (const e of ev) onEvent(pl, e);
    }

    // keep bodies apart
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i].p.pos;
        const b = all[j].p.pos;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d < BODY_GAP && d > 1e-4) {
          // a screener (or a player boxing out) holds their ground against an opponent: the other one
          // gets moved, and a player who runs into a screen is hung up on it for a moment
          const A = all[i];
          const B = all[j];
          const rivals = A.team !== B.team;
          const holdA = rivals && (A.p.screening || A.p.boxOut);
          const holdB = rivals && (B.p.screening || B.p.boxOut);
          const wa = holdA && !holdB ? 0 : holdB && !holdA ? 1 : 0.5;
          const push = BODY_GAP - d;
          a.x -= (dx / d) * push * wa;
          a.z -= (dz / d) * push * wa;
          b.x += (dx / d) * push * (1 - wa);
          b.z += (dz / d) * push * (1 - wa);
          if (A.p.screening && rivals && !B.p.hasBall) B.p.screenedT = 0.7;
          if (B.p.screening && rivals && !A.p.hasBall) A.p.screenedT = 0.7;
        }
      }
    }
    for (const pl of all) {
      pl.p.rig.root.position.copy(pl.p.pos);
      // defenders stay square to the player they guard and slide (side steps, backpedal) instead of
      // turning and running, unless they're far away or at full speed. The turn is quick but not a snap.
      const nowHolder = all.find((x) => x.p.hasBall);
      const spd = Math.hypot(pl.p.vel.x, pl.p.vel.z);
      if (!pl.p.hasBall && nowHolder && nowHolder.team !== pl.team) {
        // (you face the ball handler when you're close to them, so your contest counts; you turn and
        // run when you push the stick all the way)
        const man = isHuman(pl) ? (flat(nowHolder.p.pos, pl.p.pos) < 3.5 && spd < 3.2 ? nowHolder.p.pos : null) : manOf(pl).p.pos;
        pl.p.faceTarget = !man || (!isHuman(pl) && (spd > 4.6 || flat(man, pl.p.pos) > 4.5)) ? null : { x: man.x, z: man.z };
      } else pl.p.faceTarget = null;
      // standing still: the defense watches its man, the offense watches the ball (the handler, or the
      // ball itself when it's shot, passed or loose). Only the ball handler squares up to the rim.
      if (pl.p.hasBall) pl.p.lookAt = null;
      else if (pl.team !== game.offense) {
        const man = manOf(pl).p.pos;
        pl.p.lookAt = { x: man.x, z: man.z };
      } else pl.p.lookAt = nowHolder ? { x: nowHolder.p.pos.x, z: nowHolder.p.pos.z } : { x: ball.p.x, z: ball.p.z };
      // boxing out: face the rim the shot is going at
      if (pl.p.boxOut && shot) pl.p.faceTarget = W({ x: 0, z: COURT.hoopZ }, shot.hoop);
    }

    // a pass in the air keeps steering to the receiver's chest (until it's caught or tipped)
    for (const pl of all) pl.p.catchReady = Boolean(pass && pass.to === pl && !pl.p.hasBall);
    // a dead ball: the inbounder carries it in both hands, and faces in once out of bounds
    const carrier = dead && dead.carry ? dead.inb.p : null;
    if (dead && dead.inb && dead.phase === 'set') dead.inb.p.faceTarget = { x: dead.spot.x + dead.spot.inward.x * 5, z: dead.spot.z + dead.spot.inward.z * 5 };
    if (carrier) {
      carrier.catchReady = true;
      ball.p = { x: carrier.pos.x + Math.sin(carrier.facing) * 0.33, y: 1.12 * carrier.rig.height, z: carrier.pos.z + Math.cos(carrier.facing) * 0.33 };
      ball.v = { x: 0, y: 0, z: 0 };
    }
    if (pass && !all.some((x) => x.p.hasBall) && pass.age < pass.time) {
      const r = pass.to.p;
      ball.v = steerPass(ball.p, r.pos, r.vel, pass.time - pass.age, 1.2 * r.rig.height);
    }
    // the ball flies on its own when nobody holds it
    if (!all.some((x) => x.p.hasBall) && !carrier) {
      // a dead ball rolls to a stop sooner
      if (dead && ball.p.y < 0.4) {
        const k = Math.exp(-2.5 * dt);
        ball.v.x *= k;
        ball.v.z *= k;
      }
      const ev = stepBall(ball, dt, []);
      for (const e of ev) if (e.type === 'score') onBasket(e);
      if (shot && ev.some((e) => e.type === 'rim')) shot.rim = true;
      const hitFence = ev.some((e) => e.type === 'fence');
      if (hitFence || (ball.p.y <= BALL_RADIUS + 0.03 && isOut(ball.p.x, ball.p.z, game.full))) callOut(null);
      // stuck somewhere: give it to the nearest player
      looseT = isResting(ball) ? looseT + dt : 0;
      if (looseT > 3 && !dead) {
        looseT = 0;
        const near = all.reduce((a, x) => (!a || flat(x.p.pos, ball.p) < flat(a.p.pos, ball.p) ? x : a), null);
        ball.p = { x: near.p.pos.x, y: 0.8, z: near.p.pos.z };
        ball.v = { x: 0, y: 0, z: 0 };
      }
    }
    showScore();
  }

  function dispose() {
    hud.setShotClock(null);
    for (const x of all) if (!x.isYou) scene.remove(x.p.rig.root);
    you.contest = 0;
    you.catchRange = PICKUP_RANGE;
    you.finishScale = 1;
  }

  setup(0);
  return {
    update,
    dispose,
    game,
    counts,
    /** your stats */
    yourStats,
    players: all,
    /** the dead ball being walked out and inbounded, or null (for checks) */
    get dead() {
      return dead;
    },
    get holder() {
      return all.find((x) => x.p.hasBall) || null;
    },
  };
}
