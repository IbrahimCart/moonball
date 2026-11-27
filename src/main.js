// Step 3: one astronaut player, dribbling, charge-and-release shooting, ball physics and scoring.
import * as THREE from 'three';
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
  'Left stick move · RT sprint · hold X to shoot, release in the green · LB or flick right stick sideways: crossover · RB or flick right stick down: behind the back · View: camera';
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
const scripted = { forward: 0, right: 0, sprint: false, shootDown: false, shootUp: false, crossover: false, behindBack: false, active: false };
window.__streetball = {
  setQuality,
  setView: (i) => {
    rig.setView(i);
    updateInfo();
  },
  stats: () => ({ fps: fps.fps, worstMs: fps.worstMs, quality: settings.quality, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, ...stats }),
  input: scripted,
  trackCamera: (offset) => (rig.debugTrack = offset), // e.g. [0, 1.2, 4.5]; null to stop
  player,
  ball,
};

// ----- main loop -----
const timer = new THREE.Timer();
const anchor = new THREE.Vector3();
let wasShootHeld = false;
renderer.setAnimationLoop((timestamp) => {
  timer.update(timestamp);
  const dt = Math.min(timer.getDelta(), 1 / 30); // avoid huge steps after a stall

  // controller snapshot (if one is plugged in)
  activePad = pickPad(getPads());
  const pad = activePad ? (padState = readPad(activePad, padState)) : null;

  if (keys.wasPressed('KeyQ')) setQuality(settings.quality === 'high' ? 'low' : 'high');
  if (keys.wasPressed('KeyF')) toggleFullscreen();
  if (keys.wasPressed('KeyV') || pad?.camera) {
    rig.nextView();
    updateInfo();
  }

  // keyboard and controller work together; shooting starts on the first press of either
  // and releases when neither is held
  const shootHeld = keys.isDown('Space') || Boolean(pad?.shoot);
  const clamp1 = (v) => Math.max(-1, Math.min(1, v));
  const input = scripted.active
    ? scripted
    : {
        forward: clamp1((keys.isDown('KeyW') ? 1 : 0) - (keys.isDown('KeyS') ? 1 : 0) + (pad?.forward ?? 0)),
        right: clamp1((keys.isDown('KeyD') ? 1 : 0) - (keys.isDown('KeyA') ? 1 : 0) + (pad?.right ?? 0)),
        sprint: keys.isDown('ShiftLeft') || keys.isDown('ShiftRight') || Boolean(pad?.sprint),
        shootDown: shootHeld && !wasShootHeld,
        shootUp: !shootHeld && wasShootHeld,
        crossover: keys.wasPressed('KeyC') || Boolean(pad?.crossover),
        behindBack: keys.wasPressed('KeyB') || Boolean(pad?.behindBack),
      };
  wasShootHeld = shootHeld;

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
