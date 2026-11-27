// Camera views for looking at the court. A follow camera for the player comes in step 3.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const VIEWS = [
  { name: 'Broadcast', pos: [0, 5.2, 10.5], target: [0, 1.8, -3.2] },
  { name: 'Low corner', pos: [-7.2, 1.6, 3.5], target: [0, 2.6, -5.2] },
  { name: 'Behind the hoop', pos: [0, 7.5, -15.5], target: [0, 1, 1.5] },
  { name: 'Wide', pos: [16, 9, 14], target: [0, 1.5, -2] },
];

export function makeCameraRig(renderer) {
  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 900);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.49; // don't go under the ground
  controls.minDistance = 2;
  controls.maxDistance = 45;
  controls.enablePan = true;

  let index = 0;
  const setView = (i) => {
    index = ((i % VIEWS.length) + VIEWS.length) % VIEWS.length;
    const v = VIEWS[index];
    camera.position.set(...v.pos);
    controls.target.set(...v.target);
    controls.update();
    return v.name;
  };
  setView(0);

  return {
    camera,
    controls,
    setView,
    nextView: () => setView(index + 1),
    get viewName() {
      return VIEWS[index].name;
    },
    resize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    },
    update() {
      controls.update();
    },
  };
}
