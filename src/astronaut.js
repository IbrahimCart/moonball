// Code-made astronaut character with a joint rig. Looks are configurable so every character
// (players now, crowd later) can look different: suit colour, accent, visor tint, size.
// Animation lives in animator.js; this file only builds the model.
//
// Rig (the character faces +z, so its left side is at +x):
//   root (on the floor, turns to face)
//    body (scaled for height/build; lifts for jumps; small whole-body lean)
//     hips (pelvis: drops for crouches, turns and rolls with the stride)
//      legL/legR: hip (Euler 'ZYX') > knee > ankle (boot)
//      spine (lower back bend and twist)
//       torso (chest, backpack, neck/helmet, arms)
//        armL/armR: shoulder > elbow > wrist > hand
import * as THREE from 'three';
import { LEG } from './sim/gait.js';

const capsule = (r, len, mat) => {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), mat);
  m.castShadow = true;
  return m;
};

function numberTexture(number, accent) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#' + new THREE.Color(accent).getHexString();
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 150px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), 128, 140);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * @param {object} look
 * @param {number} look.suit    suit base colour
 * @param {number} look.accent  stripes, patch and backpack trim
 * @param {number} look.visor   visor tint
 * @param {number} look.height  overall scale (1 = about 1.9 m)
 * @param {number} look.build   width scale (0.9 slim .. 1.15 broad)
 * @param {number|string} look.number  jersey number on the backpack
 */
export function makeAstronaut(look = {}) {
  const {
    suit = 0xeeeeea,
    accent = 0xd4521c,
    visor = 0xd8a640,
    height = 1,
    build = 1,
    number = 7,
  } = look;

  const suitMat = new THREE.MeshStandardMaterial({ color: suit, roughness: 0.62, metalness: 0.05 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.5, metalness: 0.1 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a2c31, roughness: 0.7, metalness: 0.3 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: visor,
    roughness: 0.08,
    metalness: 1,
    envMapIntensity: 1,
  });

  const root = new THREE.Group(); // feet on the ground at y = 0
  const body = new THREE.Group();
  root.add(body);
  body.scale.set(build, height, build);

  // --- hips (pelvis) ---
  const hips = new THREE.Group();
  hips.position.y = LEG.hipY;
  body.add(hips);
  const pelvis = capsule(0.17, 0.12, suitMat);
  pelvis.rotation.z = Math.PI / 2;
  pelvis.position.y = 0.01;
  hips.add(pelvis);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.07, 18), accentMat);
  belt.scale.set(1.1, 1, 0.85);
  belt.position.y = 0.13;
  hips.add(belt);

  // --- legs ---
  const makeLeg = (side) => {
    const hip = new THREE.Group();
    hip.rotation.order = 'ZYX'; // pitch the leg first, then swing it sideways (matches solveLegIK)
    hip.position.set(LEG.hipX * side, 0, 0);
    const thigh = capsule(0.11, 0.26, suitMat);
    thigh.position.y = -0.22;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -LEG.thigh;
    hip.add(knee);
    const shin = capsule(0.098, 0.26, suitMat);
    shin.position.y = -0.2;
    knee.add(shin);
    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), accentMat);
    kneePad.position.set(0, 0, 0.04);
    knee.add(kneePad);
    const ankle = new THREE.Group();
    ankle.position.y = -LEG.shin;
    knee.add(ankle);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.13, 0.3), darkMat);
    boot.position.set(0, 0, 0.04); // sole is LEG.ankleH below the ankle
    boot.castShadow = true;
    ankle.add(boot);
    hips.add(hip);
    return { hip, knee, ankle };
  };
  const legL = makeLeg(1);
  const legR = makeLeg(-1);

  // --- spine and torso (torso origin sits where the old torso did, 1.0 above the floor) ---
  const spine = new THREE.Group();
  spine.position.y = 1.0 - LEG.hipY;
  hips.add(spine);
  const torso = new THREE.Group();
  spine.add(torso);
  const chest = capsule(0.23, 0.3, suitMat);
  chest.position.y = 0.32;
  chest.scale.set(1.15, 1, 0.9);
  torso.add(chest);
  const chestPanel = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.13, 0.05), darkMat);
  chestPanel.position.set(0, 0.36, 0.17);
  torso.add(chestPanel);
  for (const [i, col] of [0xff4040, 0x40ff80, 0x40a0ff].entries()) {
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.03, 0.01),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 2 })
    );
    led.position.set(-0.05 + i * 0.05, 0.36, 0.2);
    torso.add(led);
  }

  // backpack (life support) with the jersey number; hangs from a pivot so it can jiggle
  const packPivot = new THREE.Group();
  packPivot.position.set(0, 0.6, -0.24);
  torso.add(packPivot);
  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.5, 0.2),
    [suitMat, suitMat, suitMat, suitMat, suitMat, new THREE.MeshStandardMaterial({ map: numberTexture(number, accent), roughness: 0.6 })]
  );
  pack.position.set(0, -0.24, 0); // material 5 is the -z face = the back
  pack.castShadow = true;
  packPivot.add(pack);

  // --- head / helmet ---
  const neck = new THREE.Group();
  neck.position.y = 0.66;
  torso.add(neck);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 8, 20), accentMat);
  collar.rotation.x = Math.PI / 2;
  neck.add(collar);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.23, 28, 20), suitMat);
  helmet.position.y = 0.17;
  helmet.castShadow = true;
  neck.add(helmet);
  const visorMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.215, 28, 18, -Math.PI * 0.36, Math.PI * 0.72, Math.PI * 0.28, Math.PI * 0.36),
    visorMat
  );
  visorMesh.position.set(0, 0.17, 0.028);
  // the sphere segment is centred on -x; turn it so it faces +z (forward)
  visorMesh.rotation.y = Math.PI / 2;
  neck.add(visorMesh);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.05, 10), darkMat);
  lamp.rotation.x = Math.PI / 2;
  lamp.position.set(0.15, 0.3, 0.08);
  neck.add(lamp);

  // --- arms ---
  const makeArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.3 * side, 0.55, 0);
    torso.add(shoulder);
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), accentMat);
    shoulder.add(pad);
    const upper = capsule(0.088, 0.2, suitMat);
    upper.position.y = -0.17;
    shoulder.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -0.34;
    shoulder.add(elbow);
    const fore = capsule(0.08, 0.18, suitMat);
    fore.position.y = -0.15;
    elbow.add(fore);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 14), accentMat);
    cuff.position.y = -0.27;
    elbow.add(cuff);
    const wrist = new THREE.Group();
    wrist.position.y = -0.29;
    elbow.add(wrist);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), darkMat);
    glove.scale.set(0.9, 1.15, 0.8);
    glove.position.y = -0.03;
    glove.castShadow = true;
    wrist.add(glove);
    const hand = new THREE.Object3D(); // where the ball sits
    hand.position.y = -0.05;
    wrist.add(hand);
    return { shoulder, elbow, wrist, hand };
  };
  const armL = makeArm(1);
  const armR = makeArm(-1);

  return { root, body, hips, spine, torso, neck, packPivot, legL, legR, armL, armR, height, build };
}
