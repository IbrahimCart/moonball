// Main menu, then Freestyle: one astronaut, dribble moves, shooting, ball physics, scoring and a
// ball machine that passes you the ball. (2v2 / 3v3 come in step 4.)
import * as THREE from 'three';
import { makeMenu } from './menu.js';
import { makeBallMachine } from './ballMachine.js';
import { makeHandMode } from './handMode.js';
import { buildEnvironment } from './environment.js';
import { makeCameraRig } from './camera.js';
import { applyQuality } from './quality.js';
import { makeFpsMeter } from './fps.js';
import { loadSettings, saveSettings } from './settings.js';
import { makeBallTexture } from './textures.js';
import { makeKeyboard } from './input.js';
import { makePlayer } from './player.js';
import { makeHud } from './hud.js';
import { readPad, pickPad } from './sim/gamepad.js';
import { createBall, stepBall, isResting, BALL_RADIUS } from './sim/ballPhysics.js';

const canvas = document.getElementById('game');
const info = document.getElementById('info');
const qualityBtn = document.getElementById('qualityBtn');

const settings = await loadSettings();

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
const env = buildEnvironment(scene);
const rig = makeCameraRig(renderer);
const fps = makeFpsMeter(document.getElementById('fps'));
const hud = makeHud();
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
const player = makePlayer(scene, { suit: 0xf1f0ea, accent: 0xd4521c, visor: 0xd8a640, number: 7 }, { shooting: 0.55 });
player.placeAt(0, 2.5);

// ----- Freestyle ball machine (by the baseline, right of the key) -----
const machine = makeBallMachine(scene, 2.6, -6.0);

// ----- modes: the main menu first, then Freestyle -----
let mode = null; // null = in the menu
let wasShootHeld = false;
let wasHandShoot = false;
const menu = makeMenu({ onStart: (m) => startMode(m) });
function startMode(m) {
  mode = m;
  menu.close();
  wasShootHeld = true; // a Space/A press that started the game must not also start a shot
  if (m === 'freestyle') hud.flash('Freestyle: press A / E for a pass', 'info');
}
function openMenu() {
  mode = null;
  menu.open();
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
      const g = e.shot.grade;
      if (g === 'perfect') hud.flash('Perfect release', 'good');
      else if (g === 'early') hud.flash('Early', 'bad');
      else if (g === 'late') hud.flash('Late', 'bad');
      hud.setScore(stats.points, stats.made, stats.attempts);
    } else if (e.type === 'score' && pendingShot) {
      stats.made++;
      stats.points += pendingShot.points;
      hud.flash(`${e.swish ? 'Swish! ' : ''}+${pendingShot.points}`, 'good');
      rumble(0.25, 0.5, 180);
      hud.setScore(stats.points, stats.made, stats.attempts);
      pendingShot = null;
    } else if (e.type === 'pickup') {
      pendingShot = null;
    }
  }
}

// ----- Xbox controller (Gamepad API; no permission needed, nothing leaves the PC) -----
const helpEl = document.getElementById('help');
const KEYBOARD_HELP = helpEl.textContent;
const PAD_HELP =
  'Left stick move · RT sprint · hold X to shoot · flick right stick for moves · LB crossover · RB behind the back · A ball machine · Menu: main menu · View: camera';
let padState = null;
let activePad = null;
const getPads = () => (navigator.getGamepads ? navigator.getGamepads() : []);
window.addEventListener('gamepadconnected', (e) => {
  hud.flash('Controller connected', 'good');
  helpEl.textContent = PAD_HELP;
  console.info(`[pad] connected: ${e.gamepad.id} (mapping: ${e.gamepad.mapping || 'none'})`);
});
window.addEventListener('gamepaddisconnected', () => {
  if (!pickPad(getPads())) {
    hud.flash('Controller disconnected', 'bad');
    helpEl.textContent = KEYBOARD_HELP;
    padState = null;
  }
});
// ----- hand mode (webcam gestures). Off by default; the camera starts only when switched on. -----
const handsBtn = document.getElementById('handsBtn');
const HANDS_HELP =
  'Hands: LEFT hand = move (away from the circle), push far = sprint · RIGHT hand: pinch & hold = shoot, swipe = dribble move, fist = ball machine · G re-centre · H turn off';
const hands = makeHandMode({
  onError: (msg) => {
    hud.flash(msg, 'bad');
    updateHandsUi();
  },
});
function updateHandsUi() {
  const on = hands.on || hands.starting;
  handsBtn.textContent = `Hands: ${on ? 'On' : 'Off'}`;
  handsBtn.classList.toggle('on', on);
  helpEl.textContent = on ? HANDS_HELP : activePad ? PAD_HELP : KEYBOARD_HELP;
}
async function toggleHands() {
  handsBtn.blur();
  const p = hands.toggle();
  updateHandsUi();
  await p;
  updateHandsUi();
}
handsBtn.addEventListener('click', toggleHands);
// small extra delay of hand tracking, taken off the shot timing so the meter feels the same
const HAND_SHOT_LAG = 0.06;

function rumble(weak, strong, ms) {
  try {
    activePad?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, weakMagnitude: weak, strongMagnitude: strong });
  } catch {
    /* not every controller or browser supports rumble */
  }
}

// ----- quality / fullscreen / views -----
function setQuality(q) {
  settings.quality = q === 'low' ? 'low' : 'high';
  applyQuality(settings.quality, { renderer, scene, shadowLights: env.shadowLights });
  qualityBtn.textContent = `Quality: ${settings.quality === 'high' ? 'High' : 'Low'}`;
  qualityBtn.blur();
  updateInfo();
  saveSettings(settings);
}
function updateInfo() {
  const where = window.streetball?.isDesktop ? `Electron ${window.streetball.versions.electron}` : 'Browser';
  info.textContent = `${where} · Three.js r${THREE.REVISION} · camera: ${rig.viewName}`;
}
async function toggleFullscreen() {
  settings.fullscreen = !settings.fullscreen;
  if (window.streetball?.setFullscreen) await window.streetball.setFullscreen(settings.fullscreen);
  else if (settings.fullscreen) await document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
  saveSettings(settings);
}
qualityBtn.addEventListener('click', () => setQuality(settings.quality === 'high' ? 'low' : 'high'));
window.addEventListener('resize', () => {
  rig.resize();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});
setQuality(settings.quality);

// ----- debug hooks for automated screenshots (game logic does not depend on these) -----
const scripted = { forward: 0, right: 0, sprint: false, shootDown: false, shootUp: false, crossover: false, behindBack: false, flick: null, pass: false, active: false };
window.__streetball = {
  setQuality,
  startMode, // e.g. startMode('freestyle'); scripted input also skips the menu
  openMenu,
  get mode() {
    return mode;
  },
  machine,
  setView: (i) => {
    rig.setView(i);
    updateInfo();
  },
  stats: () => ({ fps: fps.fps, worstMs: fps.worstMs, quality: settings.quality, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, ...stats }),
  input: scripted,
  trackCamera: (offset) => (rig.debugTrack = offset), // e.g. [0, 1.2, 4.5]; null to stop
  hands, // hands.feed(fakeHands, dt) drives hand input without a camera; hands.loadTracker() loads MediaPipe
  player,
  ball,
};

// ----- main loop -----
const timer = new THREE.Timer();
const anchor = new THREE.Vector3();
renderer.setAnimationLoop((timestamp) => {
  timer.update(timestamp);
  const dt = Math.min(timer.getDelta(), 1 / 30); // avoid huge steps after a stall

  // controller snapshot (if one is plugged in)
  activePad = pickPad(getPads());
  const pad = activePad ? (padState = readPad(activePad, padState)) : null;

  // hand mode (camera frames are processed as they arrive)
  if (keys.wasPressed('KeyH')) toggleHands();
  if (keys.wasPressed('KeyG') && hands.on) hands.recenter();
  const hand = hands.tick(timestamp);

  if (keys.wasPressed('KeyQ')) setQuality(settings.quality === 'high' ? 'low' : 'high');
  if (keys.wasPressed('KeyF')) toggleFullscreen();
  if (keys.wasPressed('KeyV') || pad?.camera) {
    rig.nextView();
    updateInfo();
  }

  // ----- menu -----
  if (scripted.active && !mode) startMode('freestyle'); // automated checks skip the menu
  const inMenu = !mode;
  if (inMenu) menu.update(keys, pad);
  else if (keys.wasPressed('Escape') || pad?.menu) openMenu();

  // keyboard and controller work together; shooting starts on the first press of either
  // and releases when neither is held
  const shootHeld = keys.isDown('Space') || Boolean(pad?.shoot) || Boolean(hand?.shoot);
  const handShooting = Boolean(hand?.shoot) || (wasHandShoot && !shootHeld);
  const clamp1 = (v) => Math.max(-1, Math.min(1, v));
  // arrow keys act like right-stick flicks (camera-relative)
  const arrow = (code, right, forward) => (keys.wasPressed(code) ? { right, forward } : null);
  const keyFlick = arrow('ArrowUp', 0, 1) || arrow('ArrowDown', 0, -1) || arrow('ArrowLeft', -1, 0) || arrow('ArrowRight', 1, 0);
  const idleInput = { forward: 0, right: 0, sprint: false, shootDown: false, shootUp: false };
  const input = scripted.active
    ? scripted
    : inMenu
      ? idleInput
      : {
          forward: clamp1((keys.isDown('KeyW') ? 1 : 0) - (keys.isDown('KeyS') ? 1 : 0) + (pad?.forward ?? 0) + (hand?.forward ?? 0)),
          right: clamp1((keys.isDown('KeyD') ? 1 : 0) - (keys.isDown('KeyA') ? 1 : 0) + (pad?.right ?? 0) + (hand?.right ?? 0)),
          sprint: keys.isDown('ShiftLeft') || keys.isDown('ShiftRight') || Boolean(pad?.sprint) || Boolean(hand?.sprint),
          shootDown: shootHeld && !wasShootHeld,
          shootUp: !shootHeld && wasShootHeld,
          shootLag: handShooting ? HAND_SHOT_LAG : 0,
          crossover: keys.wasPressed('KeyC') || Boolean(pad?.crossover),
          behindBack: keys.wasPressed('KeyB') || Boolean(pad?.behindBack),
          flick: pad?.flick || keyFlick || hand?.flick || null,
          pass: keys.wasPressed('KeyE') || Boolean(pad?.pass) || Boolean(hand?.pass),
        };
  wasShootHeld = inMenu ? true : shootHeld;
  wasHandShoot = Boolean(hand?.shoot);

  // ----- Freestyle ball machine: A / E when you don't have the ball -----
  if (mode === 'freestyle' && input.pass && !player.hasBall) {
    machine.feed(ball, player); // the old ball vanishes; a new one is fired at you
    player.catchRange = 1.15;
    pendingShot = null;
    looseTime = 0;
  }
  machine.update(dt, player.pos);

  const events = [];
  player.update(dt, input, rig.yaw(), ball, events);
  if (!player.hasBall) {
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

  // spin the ball mesh with its motion
  ballMesh.position.set(ball.p.x, ball.p.y, ball.p.z);
  const sp = Math.hypot(ball.v.x, ball.v.z);
  if (sp > 0.01) {
    const axis = new THREE.Vector3(ball.v.z, 0, -ball.v.x).normalize();
    ballMesh.rotateOnWorldAxis(axis, (sp * dt) / BALL_RADIUS);
  }

  rig.update(dt, player.pos, ball.p);
  anchor.set(player.pos.x, 1.6, player.pos.z);
  hud.setMeter(player.meter(), anchor, rig.camera);
  hud.update(dt);

  renderer.render(scene, rig.camera);
  fps.tick();
  keys.endFrame();
});

updateInfo();
