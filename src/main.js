// Step 1: empty 3D scene (dusk sky colour, ground plane, placeholder ball) to prove the pipeline works.
import * as THREE from './three.js';

const canvas = document.getElementById('game');
const info = document.getElementById('info');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1f3a);
scene.fog = new THREE.Fog(0x1a1f3a, 30, 90);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, 6, 14);
camera.lookAt(0, 1, 0);

scene.add(new THREE.HemisphereLight(0x8899ff, 0x332211, 0.6));
const sun = new THREE.DirectionalLight(0xffc89a, 1.6);
sun.position.set(-8, 12, 6);
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.MeshStandardMaterial({ color: 0x2b2d33, roughness: 0.95 })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const grid = new THREE.GridHelper(30, 30, 0x555a66, 0x3a3e48);
grid.position.y = 0.01;
scene.add(grid);

const ball = new THREE.Mesh(
  new THREE.SphereGeometry(0.48, 32, 16), // oversized placeholder so it's easy to see
  new THREE.MeshStandardMaterial({ color: 0xd9692b, roughness: 0.7 })
);
ball.position.set(0, 1, 0);
scene.add(ball);

const env = window.streetball?.isDesktop
  ? `Electron ${window.streetball.versions.electron}`
  : 'Browser';
info.textContent = `${env} · Three.js r${THREE.REVISION} · empty scene`;

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
}
window.addEventListener('resize', onResize);

const timer = new THREE.Timer();
renderer.setAnimationLoop((timestamp) => {
  timer.update(timestamp);
  const t = timer.getElapsed();
  ball.position.y = 0.48 + Math.abs(Math.sin(t * 3)) * 1.2;
  ball.rotation.x = t * 2;
  renderer.render(scene, camera);
});
