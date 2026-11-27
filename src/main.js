// Step 2: dusk court with floodlights, shadows, camera views, Low/High quality and FPS readout.
import * as THREE from 'three';
import { buildEnvironment } from './environment.js';
import { makeCameraRig } from './camera.js';
import { applyQuality } from './quality.js';
import { makeFpsMeter } from './fps.js';
import { loadSettings, saveSettings } from './settings.js';
import { makeBallTexture } from './textures.js';
import { COURT } from './courtDims.js';

const canvas = document.getElementById('game');
const info = document.getElementById('info');
const qualityBtn = document.getElementById('qualityBtn');

const settings = await loadSettings();

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
const env = buildEnvironment(scene);

// placeholder ball resting near the free-throw line (real ball physics in step 3)
const ball = new THREE.Mesh(
  new THREE.SphereGeometry(0.12, 48, 24),
  new THREE.MeshStandardMaterial({ map: makeBallTexture(), roughness: 0.75 })
);
ball.castShadow = true;
ball.position.set(0.6, 0.12 + 0.01, COURT.baselineZ + COURT.keyLength + 0.4);
ball.rotation.set(0.4, 0.8, 0.2);
scene.add(ball);

const rig = makeCameraRig(renderer);
const fps = makeFpsMeter(document.getElementById('fps'));

function setQuality(q) {
  settings.quality = q === 'low' ? 'low' : 'high';
  applyQuality(settings.quality, { renderer, scene, shadowLights: env.shadowLights });
  qualityBtn.textContent = `Quality: ${settings.quality === 'high' ? 'High' : 'Low'}`;
  updateInfo();
  saveSettings(settings);
}

function updateInfo() {
  const where = window.streetball?.isDesktop ? `Electron ${window.streetball.versions.electron}` : 'Browser';
  info.textContent = `${where} · Three.js r${THREE.REVISION} · view: ${rig.viewName}`;
}

async function toggleFullscreen() {
  settings.fullscreen = !settings.fullscreen;
  if (window.streetball?.setFullscreen) {
    await window.streetball.setFullscreen(settings.fullscreen);
  } else if (settings.fullscreen) {
    await document.documentElement.requestFullscreen?.().catch(() => {});
  } else if (document.fullscreenElement) {
    await document.exitFullscreen().catch(() => {});
  }
  saveSettings(settings);
}

qualityBtn.addEventListener('click', () => setQuality(settings.quality === 'high' ? 'low' : 'high'));
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'KeyQ') setQuality(settings.quality === 'high' ? 'low' : 'high');
  if (e.code === 'KeyC') {
    rig.nextView();
    updateInfo();
  }
  if (e.code === 'KeyF') toggleFullscreen();
});
window.addEventListener('resize', () => {
  rig.resize();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});

setQuality(settings.quality);

// small hooks for automated screenshots and debugging (no game logic depends on them)
window.__streetball = {
  setQuality,
  setView: (i) => {
    rig.setView(i);
    updateInfo();
  },
  stats: () => ({ fps: fps.fps, worstMs: fps.worstMs, quality: settings.quality, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
};

const timer = new THREE.Timer();
renderer.setAnimationLoop((timestamp) => {
  timer.update(timestamp);
  rig.update();
  renderer.render(scene, rig.camera);
  fps.tick();
});
