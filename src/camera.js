// Cameras: a follow camera behind the player (default), plus fixed views you can drag around.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { COURT } from './courtDims.js';

export const VIEWS = [
  { name: 'Follow' },
  { name: 'Broadcast', pos: [0, 5.2, 10.5], target: [0, 1.8, -3.2] },
  { name: 'Low corner', pos: [-7.2, 1.6, 3.5], target: [0, 2.6, -5.2] },
  { name: 'Behind the hoop', pos: [0, 7.5, -15.5], target: [0, 1, 1.5] },
  { name: 'Wide', pos: [16, 9, 14], target: [0, 1.5, -2] },
];

// the hoop the follow camera looks toward (full court: the one the team with the ball attacks)
const HOOP = new THREE.Vector3(0, 0, COURT.hoopZ);

export function makeCameraRig(renderer) {
  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 900);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 2;
  controls.maxDistance = 45;

  const followPos = new THREE.Vector3(0, 4, 10);
  const followLook = new THREE.Vector3(0, 1.5, 0);
  let snap = true;

  let index = 0;
  const setView = (i) => {
    index = ((i % VIEWS.length) + VIEWS.length) % VIEWS.length;
    const v = VIEWS[index];
    controls.enabled = Boolean(v.pos);
    if (v.pos) {
      camera.position.set(...v.pos);
      controls.target.set(...v.target);
      controls.update();
    } else {
      snap = true;
    }
    return v.name;
  };

  const tmp = new THREE.Vector3();
  const opts = { followDistance: 1, followHeight: 1 };
  return {
    /** Settings > Game camera: field of view and follow-camera distance / height multipliers */
    setOptions({ fov, followDistance, followHeight }) {
      if (fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      if (followDistance) opts.followDistance = followDistance;
      if (followHeight) opts.followHeight = followHeight;
    },
    camera,
    controls,
    setView,
    nextView: () => setView(index + 1),
    get viewName() {
      return VIEWS[index].name;
    },
    get isFollow() {
      return !VIEWS[index].pos;
    },
    /** yaw of the camera's view direction, for camera-relative movement */
    yaw() {
      camera.getWorldDirection(tmp);
      return Math.atan2(-tmp.x, -tmp.z);
    },
    resize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    },
    /** @param focus  player position; @param ballPos  where the ball is (camera leans toward it) */
    /** the follow camera looks toward the hoop at (x, z) */
    setHoop(x, z) {
      HOOP.set(x, 0, z);
    },
    /** debug only (smoke screenshots): track the player from a fixed world offset, or null */
    debugTrack: null,
    update(dt, focus, ballPos) {
      if (this.debugTrack && focus) {
        const o = this.debugTrack;
        camera.position.set(focus.x + o[0], o[1], focus.z + o[2]);
        camera.lookAt(focus.x, 0.95, focus.z);
      } else if (!VIEWS[index].pos && focus) {
        // stand behind the player on the line from the hoop, looking past them at the hoop
        const away = new THREE.Vector3(focus.x, 0, focus.z).sub(HOOP);
        const dist = away.length();
        if (dist < 3) away.setLength(3); // don't swing wildly under the basket
        away.y = 0;
        away.normalize();
        const back = (6.2 + Math.min(dist, 9) * 0.12) * opts.followDistance;
        const wantPos = new THREE.Vector3(focus.x, 0, focus.z).addScaledVector(away, back);
        wantPos.y = 3.4 * opts.followHeight;
        const wantLook = new THREE.Vector3().lerpVectors(new THREE.Vector3(focus.x, 1.4, focus.z), HOOP.clone().setY(2.6), 0.45);
        if (ballPos && ballPos.y > 3.2) wantLook.y += (ballPos.y - 3.2) * 0.3; // tilt up for high shots
        const k = snap ? 1 : 1 - Math.exp(-dt * 4.5);
        followPos.lerp(wantPos, k);
        followLook.lerp(wantLook, snap ? 1 : 1 - Math.exp(-dt * 6));
        snap = false;
        camera.position.copy(followPos);
        camera.lookAt(followLook);
      } else {
        controls.update();
      }
    },
  };
}
