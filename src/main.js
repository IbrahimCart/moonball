// Main menu, then Freestyle (one astronaut, dribble moves, shooting, ball physics, scoring, a ball
// machine that passes you the ball) or a 2v2 / 3v3 team game against AI (src/team.js). Optional
// hand mode, and a settings screen where everything can be changed (keys, controller buttons,
// hand camera, graphics, game camera, gameplay).
import * as THREE from 'three';
import { makeMenu } from './menu.js';
import { makePick } from './pick.js';
import { setFullCourt, fromFrame } from './sim/layout.js';
import { COURT } from './courtDims.js';
import { makeTeamGame } from './team.js';
import { makeNetGame } from './netGame.js';
import { makeBallMachine } from './ballMachine.js';
import { makeHandMode, listCameras } from './handMode.js';
import { makeSettingsUI } from './settingsUI.js';
import { buildEnvironment } from './environment.js';
import { makeCrowd } from './crowd.js';
import { makeThemes } from './themes.js';
import { makeCameraRig } from './camera.js';
import { applyQuality } from './quality.js';
import { makeFpsMeter } from './fps.js';
import { loadSettings, saveSettings } from './settings.js';
import { makeBallTexture } from './textures.js';
import { makeKeyboard } from './input.js';
import { makePlayer } from './player.js';
import { makeHud } from './hud.js';
import { makeSound } from './sound.js';
import { readPad, pickPad } from './sim/gamepad.js';
import { keyLabel, padLabel } from './sim/settingsCore.js';
import { createBall, stepBall, isResting, BALL_RADIUS } from './sim/ballPhysics.js';

const canvas = document.getElementById('game');
const info = document.getElementById('info');
const qualityBtn = document.getElementById('qualityBtn');
const fpsEl = document.getElementById('fps');
const helpEl = document.getElementById('help');

const settings = await loadSettings();
const K = () => settings.controls.keys; // current key bindings

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
const env = buildEnvironment(scene);
const crowd = makeCrowd(scene, env); // astronaut fans around the court
const themes = makeThemes(scene, env, crowd); // Moon (default), Downtown, Jungle, Tokyo, Miami
themes.set(settings.gameplay.court);
const rig = makeCameraRig(renderer);
const fps = makeFpsMeter(fpsEl);
const hud = makeHud();
const sound = makeSound({ volume: () => settings.gameplay.volume }); // whistle (a CC0 recording), crowd (made in code)
const keys = makeKeyboard();

// ----- ball -----
const ball = createBall(0, 1, 2);
const ballMesh = new THREE.Mesh(
  new THREE.SphereGeometry(BALL_RADIUS, 48, 24),
  new THREE.MeshStandardMaterial({ map: makeBallTexture(), roughness: 0.75 })
);
ballMesh.castShadow = true;
scene.add(ballMesh);

// ----- player -----
const YOU_LOOK = { suit: 0xf1f0ea, accent: 0xd4521c, visor: 0xd8a640, number: 7 }; // Freestyle (team games use your role's look)
const player = makePlayer(scene, YOU_LOOK, { shooting: 0.55 });
player.placeAt(0, 2.5);

// ----- "you" marker (team games): a glowing ring on the floor under your player with a small arrow
// at the front, so you can find yourself when players bunch up. Not lit, drawn over the court lines.
const youMarker = new THREE.Group();
{
  const mat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.53, 48), mat);
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0, 0.86);
  arrowShape.lineTo(-0.17, 0.6);
  arrowShape.lineTo(0.17, 0.6);
  arrowShape.closePath();
  const arrow = new THREE.Mesh(new THREE.ShapeGeometry(arrowShape), mat);
  for (const m of [ring, arrow]) {
    m.rotation.x = -Math.PI / 2; // flat on the floor
    m.renderOrder = 2;
    youMarker.add(m);
  }
  arrow.rotation.z = Math.PI; // so the arrow points along +z (facing 0, the player's front)
  youMarker.visible = false;
  scene.add(youMarker);
}

// ----- Freestyle ball machine (by the baseline, right of the key) -----
const machine = makeBallMachine(scene, 2.6, -6.0);

// ----- modes: the main menu first, then Freestyle -----
let mode = null; // null = in the menu
let wasShootHeld = false;
let wasHandShoot = false;
const menu = makeMenu({
  // 2v2 / 3v3: pick your player first
  onStart: (m) => (isTeamMode(m) ? pick.open(m) : startMode(m)),
  onAction: (a) => {
    if (a === 'settings') settingsUI.open();
    if (a === 'lan') {
      menu.close();
      lan.open();
    }
    if (a === 'resume') resumeGame();
  },
});
const pick = makePick({ onPick: (m, role) => startMode(m, role), onBack: () => menu.open() });
let teamGame = null; // the running 2v2 / 3v3 game, if any
const isTeamMode = (m) => m === '2v2' || m === '3v3';
/**
 * @param netOpts a multiplayer game you host (src/netGame.js): {humans, remoteInput, tell, youName, hud, sound, onPlay}
 * @returns the team game, if any
 */
function startMode(m, youRole = 0, netOpts = null) {
  if (lan.playing && !netOpts) lan.leave(); // a mode from the menu ends a multiplayer game
  mode = m;
  pausedMode = null;
  menu.close();
  wasShootHeld = true; // a Space/A press that started the game must not also start a shot
  if (teamGame) {
    teamGame.dispose();
    teamGame = null;
  }
  machine.root.visible = m === 'freestyle';
  // 3v3 is played full court (two hoops); Freestyle and 2v2 on the half court
  const full = m === '3v3';
  setFullCourt(full);
  env.setFullCourt(full);
  player.hoop = 0; // your team always attacks the near hoop
  player.faceTarget = null;
  player.lookAt = null;
  if (isTeamMode(m)) {
    const n = netOpts || {};
    teamGame = makeTeamGame({
      scene, mode: m, you: player, ball, hud: n.hud || hud, rumble, youRole, sound: n.sound || sound,
      difficulty: () => settings.gameplay.difficulty,
      onPlay: (kind, team) => {
        crowd.react(kind, team);
        sound.crowd(kind === 'win' || kind === 'score' ? (team === 0 ? 'cheer' : 'boo') : team === 0 ? 'cheer' : null);
        n.onPlay?.(kind, team);
      },
      onOver: () => {
        if (!netOpts) return openMenu({ over: true });
        endNetGame();
        lan.gameOver(); // everyone back to the lobby
      },
      humans: n.humans, remoteInput: n.remoteInput, tell: n.tell, youName: n.youName ?? null,
    });
  } else {
    player.setLook(YOU_LOOK, null); // back to your own astronaut, average ratings
    player.placeAt(0, 2.5);
    player.hasBall = true;
    pendingShot = null;
    hud.setShotClock(null);
    hud.setScore(stats.points, stats.made, stats.attempts);
    hud.flash(`Freestyle: ${keyLabel(K().pass)} / ${padLabel(settings.controls.pad.pass)} for a pass`, 'info');
  }
  updateHelp();
  return teamGame;
}

// ----- multiplayer on the same WiFi (src/netGame.js) -----
/** a game drawn from the host's PC: the court only; the players come from the host */
function startGuestView(m, court) {
  if (teamGame) teamGame.dispose();
  teamGame = null;
  mode = m;
  pausedMode = null;
  menu.close();
  menu.setResumable(false);
  wasShootHeld = true;
  machine.root.visible = false;
  const full = m === '3v3';
  setFullCourt(full);
  env.setFullCourt(full);
  player.rig.root.visible = false; // (this PC's own player isn't used: the host's players are drawn)
  player.hasBall = false;
  if (court) themes.set(court); // the host's court
  hud.setTeamScore(0, 0, 0, '');
  updateHelp();
}
/** a multiplayer game ended or you left it */
function endNetGame() {
  if (teamGame) teamGame.dispose();
  teamGame = null;
  mode = null;
  pausedMode = null;
  player.rig.root.visible = true;
  hud.setShotClock(null);
  menu.setResumable(false);
  if (themes.current !== settings.gameplay.court) themes.set(settings.gameplay.court);
}
const lan = makeNetGame({
  scene, hud, sound, crowd, settings, saveSettings,
  startHostGame: (m, slot, opts) => startMode(m, slot, opts),
  startGuestView,
  endGame: endNetGame,
  onBack: () => menu.open(),
});
let pausedMode = null; // the mode paused by Esc (Resume goes back to it)
const canResume = () => Boolean(pausedMode) && (pausedMode === 'freestyle' || lan.playing || (teamGame && teamGame.game.winner == null));
/** Esc mid-game: pause and show the menu (with Resume). After a game ends: the menu without Resume. */
function openMenu({ over = false } = {}) {
  if (mode && !over) pausedMode = mode;
  if (over) pausedMode = null;
  mode = null;
  menu.setResumable(canResume());
  menu.open();
}
function resumeGame() {
  if (!canResume()) return;
  mode = pausedMode;
  pausedMode = null;
  menu.setResumable(false);
  menu.close();
  wasShootHeld = true; // the key that resumed must not also start a shot
  updateHelp();
}

// ----- score -----
const stats = { points: 0, made: 0, attempts: 0 };
let pendingShot = null; // shot in the air that has not scored yet
let looseTime = 0;
hud.setScore(0, 0, 0);

function onEvents(events) {
  for (const e of events) {
    if (e.type === 'shot') {
      stats.attempts++;
      pendingShot = e.shot;
      const fin = e.shot.kind;
      hud.shotFeedback({
        who: `Your ${fin || (e.shot.points === 3 ? 'three' : 'shot')}`,
        ours: true,
        timing: fin ? `${fin === 'dunk' ? 'Dunk' : 'Layup'} ${Math.round(e.shot.chance * 100)}%` : e.shot.grade,
        contest: Math.round((e.shot.contest || 0) * 100),
        distance: Math.hypot(player.pos.x, player.pos.z - COURT.hoopZ),
      });
      hud.setScore(stats.points, stats.made, stats.attempts);
    } else if (e.type === 'score' && pendingShot) {
      stats.made++;
      stats.points += pendingShot.points;
      hud.shotResult(`${e.swish ? 'Swish' : 'Made'} +${pendingShot.points}`, true);
      rumble(0.25, 0.5, 180);
      hud.setScore(stats.points, stats.made, stats.attempts);
      pendingShot = null;
    } else if (e.type === 'pickup') {
      if (pendingShot) hud.shotResult('Missed', false);
      pendingShot = null;
    }
  }
}

// ----- help line (built from the current bindings) -----
function keyboardHelp() {
  const k = K();
  const L = keyLabel;
  if (isTeamMode(mode)) {
    return [
      `${L(k.moveUp)}${L(k.moveLeft)}${L(k.moveDown)}${L(k.moveRight)} move`,
      `${L(k.sprint)} sprint`,
      `hold ${L(k.shoot)} to shoot (no ball: steal)`,
      `${L(k.pass)} pass / call for the ball`,
      `${L(k.teammate1)}${mode === '3v3' ? `/${L(k.teammate2)}` : ''} pass to / call teammate`,
      `${L(k.steal)} steal / block (hold: screen on offense, box out on a shot)`,
      `${L(k.jump)} jump (rebound)`,
      `hold ${L(k.flickUp)} hands up (defense)`,
      `${L(k.flickUp)}${L(k.flickLeft)}${L(k.flickDown)}${L(k.flickRight)} dribble moves`,
      `${L(k.menu)} menu`,
      `${L(k.cameraView)} camera`,
    ].join(' · ');
  }
  return [
    `${L(k.moveUp)}${L(k.moveLeft)}${L(k.moveDown)}${L(k.moveRight)} move`,
    `${L(k.sprint)} sprint`,
    `hold ${L(k.shoot)} to shoot`,
    `${L(k.flickUp)}${L(k.flickLeft)}${L(k.flickDown)}${L(k.flickRight)} dribble moves`,
    `${L(k.crossover)} crossover`,
    `${L(k.behindBack)} behind the back`,
    `${L(k.pass)} ball machine`,
    `${L(k.hands)} hands`,
    `${L(k.menu)} menu / settings`,
    `${L(k.cameraView)} camera`,
  ].join(' · ');
}
function padHelp() {
  const p = settings.controls.pad;
  if (isTeamMode(mode)) {
    return `Left stick move · ${padLabel(p.sprint)} sprint · hold ${padLabel(p.shoot)} to shoot (no ball: steal) · ${padLabel(p.pass)} pass / call for the ball · ${padLabel(p.steal)} steal / block (hold: screen on offense, box out on a shot) · ${padLabel(p.jump)} jump (rebound) · hold right stick up = hands up · flick right stick for moves · ${padLabel(p.menu)} menu · ${padLabel(p.cameraView)} camera`;
  }
  return `Left stick move · ${padLabel(p.sprint)} sprint · hold ${padLabel(p.shoot)} to shoot · flick right stick for moves · ${padLabel(p.crossover)} crossover · ${padLabel(p.behindBack)} behind the back · ${padLabel(p.pass)} ball machine · ${padLabel(p.menu)} menu · ${padLabel(p.cameraView)} camera`;
}
const HANDS_HELP = () =>
  `Hands: LEFT hand = move (away from the circle), push far = sprint · RIGHT hand: pinch & hold = shoot, swipe = dribble move, fist = ${isTeamMode(mode) ? 'pass / call for the ball' : 'ball machine'} ·${keyLabel(K().recenter)} re-centre · ${keyLabel(K().hands)} turn off`;
function updateHelp() {
  helpEl.style.display = settings.gameplay.showHelp ? '' : 'none';
  helpEl.textContent = hands.on || hands.starting ? HANDS_HELP() : activePad ? padHelp() : keyboardHelp();
}

// ----- Xbox controller (Gamepad API; no permission needed, nothing leaves the PC) -----
let padState = null;
let activePad = null;
const getPads = () => (navigator.getGamepads ? navigator.getGamepads() : []);
window.addEventListener('gamepadconnected', (e) => {
  hud.flash('Controller connected', 'good');
  console.info(`[pad] connected: ${e.gamepad.id} (mapping: ${e.gamepad.mapping || 'none'})`);
  activePad = pickPad(getPads());
  updateHelp();
});
window.addEventListener('gamepaddisconnected', () => {
  if (!pickPad(getPads())) {
    hud.flash('Controller disconnected', 'bad');
    padState = null;
    activePad = null;
    updateHelp();
  }
});
function rumble(weak, strong, ms) {
  if (!settings.controls.vibration) return;
  try {
    activePad?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, weakMagnitude: weak, strongMagnitude: strong });
  } catch {
    /* not every controller or browser supports rumble */
  }
}

// ----- hand mode (webcam gestures). Off by default; the camera starts only when switched on. -----
const handsBtn = document.getElementById('handsBtn');
const hands = makeHandMode({
  getSettings: () => settings.hands,
  onError: (msg) => {
    hud.flash(msg, 'bad');
    updateHandsUi();
  },
});
function updateHandsUi() {
  const on = hands.on || hands.starting;
  handsBtn.textContent = `Hands: ${on ? 'On' : 'Off'}`;
  handsBtn.classList.toggle('on', on);
  updateHelp();
}
async function toggleHands() {
  handsBtn.blur();
  const p = hands.toggle();
  updateHandsUi();
  await p;
  updateHandsUi();
}
handsBtn.addEventListener('click', toggleHands);

// ----- settings: apply everything (called at start and after every change) -----
function updateInfo() {
  const where = window.streetball?.isDesktop ? `Electron ${window.streetball.versions.electron}` : 'Browser';
  info.textContent = `${where} · Three.js r${THREE.REVISION} · camera: ${rig.viewName}`;
}
async function setFullscreen(onOff) {
  settings.graphics.fullscreen = onOff;
  if (window.streetball?.setFullscreen) await window.streetball.setFullscreen(onOff);
  else if (onOff) await document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
  saveSettings(settings);
}
let lastDeviceId = settings.hands.deviceId;
function applySettings(path = '') {
  const g = settings.graphics;
  if (!path || path.startsWith('graphics.quality') || path.startsWith('graphics.resolution') || path === 'graphics') {
    applyQuality(g.quality, { renderer, scene, shadowLights: env.shadowLights, resolution: g.resolution });
    qualityBtn.textContent = `Quality: ${g.quality === 'high' ? 'High' : 'Low'}`;
  }
  fpsEl.style.display = g.showFps ? '' : 'none';
  if (path === 'graphics.fullscreen') setFullscreen(g.fullscreen);
  rig.setOptions({ fov: g.fov, followDistance: settings.camera.followDistance, followHeight: settings.camera.followHeight });
  if (!path || path === 'camera.view' || path === 'camera') rig.setView(settings.camera.view);
  player.faceRim = settings.gameplay.faceRim;
  if (themes.current !== settings.gameplay.court) themes.set(settings.gameplay.court);
  hands.applySettings();
  if (settings.hands.deviceId !== lastDeviceId) {
    lastDeviceId = settings.hands.deviceId;
    hands.restart(); // switch to the newly chosen camera if hand mode is on
  }
  updateInfo();
  updateHelp();
  saveSettings(settings);
}
const settingsUI = makeSettingsUI({
  settings,
  onChange: (path) => applySettings(path),
  getRawPad: () => activePad,
  hands,
  listCameras,
  onClose: () => menu.open(),
});
function setQuality(q) {
  settings.graphics.quality = q === 'low' ? 'low' : 'high';
  qualityBtn.blur();
  applySettings('graphics.quality');
}
qualityBtn.addEventListener('click', () => setQuality(settings.graphics.quality === 'high' ? 'low' : 'high'));
window.addEventListener('resize', () => {
  rig.resize();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});
applySettings();

// ----- debug hooks for automated screenshots (game logic does not depend on these) -----
const scripted = { forward: 0, right: 0, sprint: false, shootDown: false, shootUp: false, crossover: false, behindBack: false, flick: null, pass: false, active: false };
window.__streetball = {
  setQuality,
  themes, // themes.set("jungle")
  lan, // multiplayer (lan.debug.host() etc. for automated checks)
  crowd,
  startMode, // e.g. startMode('freestyle'); scripted input also skips the menu
  openMenu,
  resumeGame,
  get mode() {
    return mode;
  },
  get team() {
    return teamGame;
  },
  machine,
  setView: (i) => {
    rig.setView(i);
    updateInfo();
  },
  stats: () => ({ fps: fps.fps, worstMs: fps.worstMs, quality: settings.graphics.quality, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, ...stats }),
  input: scripted,
  trackCamera: (offset) => (rig.debugTrack = offset), // e.g. [0, 1.2, 4.5]; null to stop
  hands, // hands.feed(fakeHands, dt) drives hand input without a camera; hands.loadTracker() loads MediaPipe
  settings,
  settingsUI,
  applySettings,
  keys,
  player,
  ball,
};

// ----- main loop -----
const timer = new THREE.Timer();
const anchor = new THREE.Vector3();
renderer.setAnimationLoop((timestamp) => {
  timer.update(timestamp);
  const dt = Math.min(timer.getDelta(), 1 / 30); // avoid huge steps after a stall

  // controller snapshot (if one is plugged in), read through the player's button bindings
  activePad = pickPad(getPads());
  const pad = activePad ? (padState = readPad(activePad, padState, { binds: settings.controls.pad, deadzone: settings.controls.deadzone })) : null;
  const pressedK = (action) => Boolean(K()[action]) && keys.wasPressed(K()[action]);
  const downK = (action) => Boolean(K()[action]) && keys.isDown(K()[action]);

  // hand mode (camera frames are processed as they arrive)
  const inSettings = settingsUI.isOpen;
  if (!inSettings) {
    if (pressedK('hands') || pad?.hands) toggleHands();
    if ((pressedK('recenter') || pad?.recenter) && hands.on) hands.recenter();
  }
  const hand = hands.tick(timestamp);

  if (!inSettings) {
    if (pressedK('quality')) setQuality(settings.graphics.quality === 'high' ? 'low' : 'high');
    if (pressedK('fullscreen')) setFullscreen(!settings.graphics.fullscreen);
    if (pressedK('cameraView') || pad?.camera) {
      rig.nextView();
      updateInfo();
    }
  }

  // ----- menu / settings -----
  if (scripted.active && !mode && !teamGame) startMode('freestyle'); // automated checks skip the menu
  const inMenu = !mode;
  if (inSettings) settingsUI.update(pad);
  else if (pick.isOpen) pick.update(keys, pad);
  else if (lan.isOpen) {
    /* the Multiplayer screen: mouse and keyboard */
  }
  else if (inMenu) {
    if (canResume() && (pressedK('menu') || pad?.menu || pad?.start || pad?.back)) resumeGame();
    else menu.update(keys, pad);
  }
  else if (pressedK('menu') || pad?.menu || pad?.start) openMenu();

  // keyboard, controller and hands work together; shooting starts on the first press of any of
  // them and releases when none is held
  const shootHeld = downK('shoot') || Boolean(pad?.shoot) || Boolean(hand?.shoot);
  const handShooting = Boolean(hand?.shoot) || (wasHandShoot && !shootHeld);
  const clamp1 = (v) => Math.max(-1, Math.min(1, v));
  // dribble-move keys act like right-stick flicks (camera-relative)
  const flickKey = (action, right, forward) => (pressedK(action) ? { right, forward } : null);
  const keyFlick = flickKey('flickUp', 0, 1) || flickKey('flickDown', 0, -1) || flickKey('flickLeft', -1, 0) || flickKey('flickRight', 1, 0);
  const idleInput = { forward: 0, right: 0, sprint: false, shootDown: false, shootUp: false };
  const input = scripted.active
    ? scripted
    : inMenu || inSettings || lan.isOpen
      ? idleInput
      : {
          forward: clamp1((downK('moveUp') ? 1 : 0) - (downK('moveDown') ? 1 : 0) + (pad?.forward ?? 0) + (hand?.forward ?? 0)),
          right: clamp1((downK('moveRight') ? 1 : 0) - (downK('moveLeft') ? 1 : 0) + (pad?.right ?? 0) + (hand?.right ?? 0)),
          sprint: downK('sprint') || Boolean(pad?.sprint) || Boolean(hand?.sprint),
          shootDown: shootHeld && !wasShootHeld,
          shootUp: !shootHeld && wasShootHeld,
          shootLag: handShooting ? settings.hands.shotLag : 0,
          crossover: pressedK('crossover') || Boolean(pad?.crossover),
          behindBack: pressedK('behindBack') || Boolean(pad?.behindBack),
          flick: pad?.flick || keyFlick || hand?.flick || null,
          pass: pressedK('pass') || Boolean(pad?.pass) || Boolean(hand?.pass),
          // steal: its own key/button, or the shoot button when you don't have the ball (X / □, like 2K)
          steal: pressedK('steal') || Boolean(pad?.steal) || (isTeamMode(mode) && !(lan.me || player).hasBall && (Boolean(pad?.shootPressed) || pressedK('shoot'))),
          screen: downK('steal') || Boolean(pad?.stealHeld), // held: set a screen when a teammate has the ball
          jump: pressedK('jump') || Boolean(pad?.jump), // rebound / block jump, without the ball
          handsUp: downK('flickUp') || Boolean(pad?.handsUp), // held, without the ball
          mate1: pressedK('teammate1'),
          mate2: pressedK('teammate2'),
        };
  wasShootHeld = inMenu || inSettings ? true : shootHeld;
  wasHandShoot = Boolean(hand?.shoot);

  // ----- Freestyle ball machine: pass button when you don't have the ball -----
  if (mode === 'freestyle' && input.pass && !player.hasBall) {
    machine.feed(ball, player); // the old ball vanishes; a new one is fired at you
    player.catchRange = 1.15;
    pendingShot = null;
    looseTime = 0;
  }
  if (!teamGame) machine.update(dt, player.pos);

  const events = [];
  if (teamGame) {
    // 2v2 / 3v3: the team game moves everyone and the ball (paused while the menu is open)
    // (a multiplayer game you host keeps going while your menu is open)
    if (!inMenu || lan.playing) teamGame.update(dt, input, rig.yaw());
    lan.tick(dt, { ball });
  } else if (lan.isGuest) {
    // a game you joined: send your controls to the host, draw what it sends back
    lan.tick(dt, { input, camYaw: rig.yaw(), shootHeld: !(inMenu || inSettings) && shootHeld, ball });
  } else player.update(dt, input, rig.yaw(), ball, events);
  if (!teamGame && !lan.isGuest && !player.hasBall) {
    stepBall(ball, dt, events);
    // if the ball ends up stuck somewhere, give it back after a while
    looseTime = isResting(ball) ? looseTime + dt : 0;
    if (looseTime > 6) {
      looseTime = 0;
      ball.p = { x: player.pos.x, y: 1, z: player.pos.z };
      ball.v = { x: 0, y: 0, z: 0 };
    }
  }
  onEvents(events);
  // your marker: on the floor under you in team games, turned to where you face
  const me = lan.me || player; // (in a game you joined: your player as the host sends it)
  youMarker.visible = Boolean(teamGame) || lan.isGuest;
  if (youMarker.visible) {
    youMarker.position.set(me.pos.x, 0.015, me.pos.z);
    youMarker.rotation.y = me.facing;
  }

  // spin the ball mesh with its motion
  ballMesh.position.set(ball.p.x, ball.p.y, ball.p.z);
  const sp = Math.hypot(ball.v.x, ball.v.z);
  if (sp > 0.01) {
    const axis = new THREE.Vector3(ball.v.z, 0, -ball.v.x).normalize();
    ballMesh.rotateOnWorldAxis(axis, (sp * dt) / BALL_RADIUS);
  }

  // full court: the follow camera looks toward the hoop the team with the ball attacks
  const camHoop = fromFrame({ x: 0, z: COURT.hoopZ }, lan.isGuest ? (lan.full ? lan.offense : 0) : teamGame?.game.full ? teamGame.game.offense : 0);
  rig.setHoop(camHoop.x, camHoop.z);
  rig.update(dt, me.pos, ball.p);
  anchor.set(me.pos.x, 1.6, me.pos.z);
  hud.setMeter(settings.gameplay.showMeter ? me.meter() : null, anchor, rig.camera, me.contest, me.greenScale);
  hud.update(dt);
  sound.murmur(Boolean(mode) && !settingsUI.isOpen); // the crowd talking in the stands (quiet in menus)
  crowd.update(dt);
  themes.update(dt);

  renderer.render(scene, rig.camera);
  fps.tick();
  keys.endFrame();
});

updateInfo();
