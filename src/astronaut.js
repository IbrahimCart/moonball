// Code-made astronaut character with a simple joint rig. Looks are configurable so every
// character (players now, crowd later) can look different: suit colour, accent, visor tint, size.
import * as THREE from 'three';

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
  const body = new THREE.Group(); // bobs and leans
  root.add(body);
  body.scale.set(build, height, build);

  // --- legs (hip pivots at y ~ 0.95) ---
  const makeLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(0.12 * side, 0.95, 0);
    const thigh = capsule(0.11, 0.26, suitMat);
    thigh.position.y = -0.22;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.45;
    hip.add(knee);
    const shin = capsule(0.098, 0.26, suitMat);
    shin.position.y = -0.2;
    knee.add(shin);
    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), accentMat);
    kneePad.position.set(0, 0, 0.04);
    knee.add(kneePad);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.13, 0.3), darkMat);
    boot.position.set(0, -0.43, 0.04);
    boot.castShadow = true;
    knee.add(boot);
    body.add(hip);
    return { hip, knee };
  };
  // the character faces +z, so its right side is at -x
  const legL = makeLeg(1);
  const legR = makeLeg(-1);

  // --- torso ---
  const torso = new THREE.Group();
  torso.position.y = 1.0;
  body.add(torso);
  const chest = capsule(0.23, 0.3, suitMat);
  chest.position.y = 0.32;
  chest.scale.set(1.15, 1, 0.9);
  torso.add(chest);
  // pelvis closes the gap between the legs and the torso
  const pelvis = capsule(0.17, 0.12, suitMat);
  pelvis.rotation.z = Math.PI / 2;
  pelvis.position.y = -0.04;
  torso.add(pelvis);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.07, 18), accentMat);
  belt.scale.set(1.1, 1, 0.85);
  belt.position.y = 0.08;
  torso.add(belt);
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

  // backpack (life support) with the jersey number
  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.5, 0.2),
    [suitMat, suitMat, suitMat, suitMat, suitMat, new THREE.MeshStandardMaterial({ map: numberTexture(number, accent), roughness: 0.6 })]
  );
  pack.position.set(0, 0.36, -0.24); // material 5 is the -z face = the back
  pack.castShadow = true;
  torso.add(pack);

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

  // --- arms (shoulder pivots) ---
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
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), darkMat);
    glove.position.y = -0.31;
    glove.castShadow = true;
    elbow.add(glove);
    const hand = new THREE.Object3D(); // where the ball sits
    hand.position.y = -0.34;
    elbow.add(hand);
    return { shoulder, elbow, hand };
  };
  const armL = makeArm(1);
  const armR = makeArm(-1);

  return {
    root,
    body,
    torso,
    neck,
    legL,
    legR,
    armL,
    armR,
    height,
  };
}

const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Pose the rig. `state` fields:
 *  runPhase (radians, advances with distance), speed (0..1 of sprint),
 *  dribble (0..1 how much the right arm follows the ball), ballY (world y of ball when dribbling),
 *  shoot (0..1 shooting pose), jump (metres off the ground)
 */
export function poseAstronaut(rig, s, dt) {
  const k = 1 - Math.exp(-dt * 14); // smoothing
  const stride = Math.min(1, s.speed);
  const ph = s.runPhase;

  // legs
  const legSwing = 0.75 * stride;
  rig.legL.hip.rotation.x = lerp(rig.legL.hip.rotation.x, Math.sin(ph) * legSwing - s.shoot * 0.15, k);
  rig.legR.hip.rotation.x = lerp(rig.legR.hip.rotation.x, -Math.sin(ph) * legSwing - s.shoot * 0.15, k);
  rig.legL.knee.rotation.x = lerp(rig.legL.knee.rotation.x, Math.max(0, -Math.cos(ph)) * 1.1 * stride + s.shoot * 0.35, k);
  rig.legR.knee.rotation.x = lerp(rig.legR.knee.rotation.x, Math.max(0, Math.cos(ph)) * 1.1 * stride + s.shoot * 0.35, k);

  // body bob and lean
  rig.body.position.y = Math.abs(Math.sin(ph)) * 0.05 * stride + s.jump;
  rig.torso.rotation.x = lerp(rig.torso.rotation.x, 0.18 * stride - s.shoot * 0.1, k);

  // Arms. `hand` says which hand dribbles (1 right, -1 left). During a dribble move both arms
  // reach for the ball: forward and inward for a crossover, back and inward behind the back.
  const hand = s.hand ?? 1;
  const moveW = s.move ? Math.sin(Math.PI * (s.moveT ?? 0)) : 0;
  const pump = 0.35 + 0.45 * (1 - Math.min(1, (s.ballY - 0.2) / 0.9));
  // out = +1 for the left arm (at +x), -1 for the right arm (at -x): z rotation * out swings outward
  const poseArm = (arm, out, isRight) => {
    const dribbleW = s.dribble * ((isRight ? hand > 0 : hand < 0) ? 1 : 0);
    const run = Math.sin(ph) * 0.6 * stride * (isRight ? 1 : -1) * (1 - dribbleW) * (1 - s.shoot);
    let rx = run - dribbleW * pump - s.shoot * (isRight ? 2.75 : 2.5);
    let rz = out * (isRight ? 0.15 + dribbleW * 0.2 - s.shoot * 0.1 : 0.12 + dribbleW * 0.2 + s.shoot * 0.25);
    let ex = -0.38 - dribbleW * 0.35 - s.shoot * (isRight ? 1.1 : 0.9);
    if (s.move === 'cross') {
      rx += -0.55 * moveW;
      rz += -out * 0.35 * moveW;
      ex += -0.3 * moveW;
    } else if (s.move === 'btb') {
      const leading = (isRight ? 1 : -1) === hand; // the hand that pushes the ball behind
      rx += (leading ? 0.95 : 0.55) * moveW;
      rz += -out * (leading ? 0.45 : 0.25) * moveW;
      ex += -0.5 * moveW;
    }
    arm.shoulder.rotation.x = lerp(arm.shoulder.rotation.x, rx, k);
    arm.shoulder.rotation.z = lerp(arm.shoulder.rotation.z, rz, k);
    arm.elbow.rotation.x = lerp(arm.elbow.rotation.x, ex, k);
  };
  poseArm(rig.armL, 1, false);
  poseArm(rig.armR, -1, true);

  // lean and twist into the move
  const lean = s.move === 'cross' ? -hand * 0.16 * moveW : 0;
  const twist = s.move === 'btb' ? -hand * 0.3 * moveW : 0; // dribbling shoulder turns back
  rig.torso.rotation.z = lerp(rig.torso.rotation.z, lean, k);
  rig.torso.rotation.y = lerp(rig.torso.rotation.y, twist, k);
}
