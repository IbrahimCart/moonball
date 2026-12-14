// Builds the static world: court, hoop, fence, floodlights, city backdrop and sky. The court theme
// (Moon, Downtown, Jungle, ...) is put on top of it by src/themes.js, through the handles in `env`.
// Two layouts: the half court (Freestyle, 2v2) and the full court (3v3) = the half court plus its
// mirror image across the half-court line (a second hoop, a longer fence). env.setFullCourt() switches.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COURT, COURT_TEX_SIZE_M } from './courtDims.js';
import { makeRng } from './rng.js';
import { MIRROR } from './sim/layout.js';
import {
  makeGroundTexture,
  makeCourtTextures,
  makeChainLinkTexture,
  makeWindowTextures,
  makeBackboardTexture,
  makeGlowTexture,
} from './textures.js';

const shadowy = (m, cast = true, receive = true) => {
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
};

export function buildEnvironment(scene) {
  const env = { shadowLights: [], lampGlows: [], net: null, fenceMats: [], layoutHooks: [], full: false };

  // ---------- sky ----------
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(400, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x0b1026) },
        mid: { value: new THREE.Color(0x2b2a5a) },
        horizon: { value: new THREE.Color(0xe0785a) },
        sunDir: { value: new THREE.Vector3(-0.6, 0.05, -0.8).normalize() },
        glow: { value: new THREE.Color(1.0, 0.45, 0.2) },
        glowAmt: { value: 0.55 },
        stars: { value: 0.7 },
        starLow: { value: 0.35 },
        starCells: { value: 180 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 top, mid, horizon, sunDir, glow;
        uniform float glowAmt, stars, starLow, starCells;
        varying vec3 vDir;
        float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        void main() {
          float h = vDir.y;
          vec3 col = mix(horizon, mid, smoothstep(0.0, 0.22, h));
          col = mix(col, top, smoothstep(0.18, 0.75, h));
          // warm glow toward where the sun went down
          float s = max(dot(vDir, sunDir), 0.0);
          col += glow * pow(s, 8.0) * glowAmt * (1.0 - smoothstep(0.0, 0.35, h));
          // stars (a few faint ones over the city; the whole sky full of them on the Moon)
          vec3 cell = floor(vDir * starCells);
          float star = step(0.9975 - stars * 0.0035, hash(cell)) * smoothstep(starLow, starLow + 0.45, h);
          col += vec3(star) * min(1.0, stars) * (0.6 + 0.4 * hash(cell + 1.7));
          if (h < 0.0) col = mix(horizon * 0.35, horizon, smoothstep(-0.15, 0.0, h));
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
  );
  scene.add(sky);
  env.sky = sky.material.uniforms;
  scene.fog = new THREE.Fog(0x2a2440, 45, 160);
  env.fog = scene.fog;

  // ---------- ground and court ----------
  const groundTex = makeGroundTexture();
  groundTex.repeat.set(40, 40);
  const ground = shadowy(
    new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.97, metalness: 0 })
    ),
    false
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  env.ground = ground;

  const courtTex = makeCourtTextures(2048);
  const court = shadowy(
    new THREE.Mesh(
      new THREE.PlaneGeometry(COURT_TEX_SIZE_M, COURT_TEX_SIZE_M),
      new THREE.MeshStandardMaterial({
        map: courtTex.map,
        bumpMap: courtTex.bump,
        bumpScale: 1.2,
        roughnessMap: courtTex.roughness,
        roughness: 0.92,
        metalness: 0,
      })
    ),
    false
  );
  court.rotation.x = -Math.PI / 2;
  court.position.y = 0.01;
  env.courtMaterial = court.material;

  // the two layouts: only one group is visible at a time
  const halfGroup = new THREE.Group();
  const fullGroup = new THREE.Group();
  fullGroup.visible = false;
  scene.add(halfGroup, fullGroup);
  halfGroup.add(court);
  // the far half of a full court: everything in it is the near half turned 180° about the
  // half-court line (x -> -x, z -> MIRROR - z)
  const farGroup = new THREE.Group();
  farGroup.rotation.y = Math.PI;
  farGroup.position.z = MIRROR;
  fullGroup.add(farGroup);
  // full court floor: the texture from the near baseline side up to the half-court line, twice
  const half = COURT_TEX_SIZE_M / 2;
  const cutLen = COURT.halfLineZ + half; // -half .. halfLineZ
  const cutGeo = new THREE.PlaneGeometry(COURT_TEX_SIZE_M, cutLen);
  const uv = cutGeo.attributes.uv;
  const vMin = (half - COURT.halfLineZ) / COURT_TEX_SIZE_M; // v of the half-court line
  for (let i = 0; i < uv.count; i++) uv.setY(i, vMin + uv.getY(i) * (1 - vMin));
  for (const g of [fullGroup, farGroup]) {
    const m = shadowy(new THREE.Mesh(cutGeo, court.material), false);
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, 0.01, -half + cutLen / 2);
    g.add(m);
  }

  // concrete curb around the court slab
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: 0.9 });
  const addCurbs = (g, z0, z1) => {
    const len = z1 - z0;
    for (const [w, d, x, z] of [
      [COURT_TEX_SIZE_M + 0.6, 0.3, 0, z0 - 0.15],
      [COURT_TEX_SIZE_M + 0.6, 0.3, 0, z1 + 0.15],
      [0.3, len, -half - 0.15, (z0 + z1) / 2],
      [0.3, len, half + 0.15, (z0 + z1) / 2],
    ]) {
      const curb = shadowy(new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), curbMat));
      curb.position.set(x, 0.06, z);
      g.add(curb);
    }
  };
  addCurbs(halfGroup, -half, half);
  addCurbs(fullGroup, -half, MIRROR + half);

  // ---------- hoop ----------
  buildHoop(scene, env);
  buildHoop(farGroup, {}); // the far hoop (full court)

  // ---------- fence ----------
  const fenceHalf = new THREE.Group();
  const fenceFull = new THREE.Group();
  halfGroup.add(fenceHalf);
  fullGroup.add(fenceFull);
  buildFence(fenceHalf, COURT.fenceFrontZ, env);
  buildFence(fenceFull, MIRROR - COURT.fenceBackZ, env);
  env.fences = [fenceHalf, fenceFull];

  // far floodlights (full court only, no shadows: the near four already cast them)
  buildFloodlights(farGroup, { shadowLights: [], lampGlows: env.lampGlows }, [[-10.6, -8.5], [10.6, -8.5]], false);

  /** switch between the half court and the full court */
  env.setFullCourt = (on) => {
    halfGroup.visible = !on;
    fullGroup.visible = Boolean(on);
    env.full = Boolean(on);
    for (const f of env.layoutHooks) f(env.full);
  };

  // ---------- props ----------
  env.props = new THREE.Group();
  scene.add(env.props);
  buildProps(env.props);

  // ---------- floodlights ----------
  buildFloodlights(scene, env);

  // ---------- city ----------
  env.city = new THREE.Group();
  scene.add(env.city);
  buildCity(env.city);

  // ---------- ambient dusk light ----------
  env.hemi = new THREE.HemisphereLight(0x6a6fb0, 0x2a2020, 0.55);
  scene.add(env.hemi);
  const dusk = new THREE.DirectionalLight(0xff9a66, 0.35);
  dusk.position.set(-60, 12, -80);
  scene.add(dusk);
  env.sun = dusk;

  return env;
}

function buildHoop(scene, env) {
  const steel = new THREE.MeshStandardMaterial({ color: 0x23402f, roughness: 0.55, metalness: 0.6 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd4521c, roughness: 0.35, metalness: 0.7 });

  const bbW = COURT.backboardWidth;
  const bbH = COURT.backboardHeight;
  const bbT = 0.05;
  const bbY = COURT.backboardBottom + bbH / 2;
  const bbZ = COURT.backboardZ - bbT / 2;

  // pole behind the baseline, arm reaching to the backboard
  const poleZ = COURT.baselineZ - 1.0;
  const poleH = bbY + 0.2;
  const pole = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, poleH, 20), steel));
  pole.position.set(0, poleH / 2, poleZ);
  scene.add(pole);
  const base = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.12, 20), steel));
  base.position.set(0, 0.06, poleZ);
  scene.add(base);
  const armLen = bbZ - bbT / 2 - poleZ;
  for (const y of [bbY + 0.25, bbY - 0.25]) {
    const arm = shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, armLen), steel));
    arm.position.set(0, y, poleZ + armLen / 2);
    scene.add(arm);
  }
  // diagonal brace
  const brace = shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, Math.hypot(armLen, 0.9)), steel));
  brace.position.set(0, bbY - 0.7, poleZ + armLen / 2);
  brace.rotation.x = Math.atan2(0.9, armLen);
  scene.add(brace);

  // backboard: face texture on the front, plain sides/back
  const faceMat = new THREE.MeshStandardMaterial({ map: makeBackboardTexture(), roughness: 0.4, metalness: 0.05 });
  const sideMat = new THREE.MeshStandardMaterial({ color: 0x9a9a96, roughness: 0.5, metalness: 0.4 });
  const board = shadowy(
    new THREE.Mesh(new THREE.BoxGeometry(bbW, bbH, bbT), [sideMat, sideMat, sideMat, sideMat, faceMat, sideMat])
  );
  board.position.set(0, bbY, bbZ);
  scene.add(board);

  // rim and bracket
  const rim = shadowy(new THREE.Mesh(new THREE.TorusGeometry(COURT.rimRadius, 0.011, 10, 48), rimMat));
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, COURT.rimHeight, COURT.hoopZ);
  scene.add(rim);
  const bracketLen = COURT.hoopZ - COURT.rimRadius - COURT.backboardZ;
  const bracket = shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, bracketLen + 0.02), rimMat));
  bracket.position.set(0, COURT.rimHeight - 0.02, COURT.backboardZ + bracketLen / 2);
  scene.add(bracket);

  env.net = buildNet(scene);
}

/** Net as line segments in a diamond pattern. Positions are kept so step 5 can make it move. */
function buildNet(scene) {
  const strands = 12;
  const rings = 6;
  const depth = 0.42;
  const rTop = COURT.rimRadius - 0.005;
  const rBottom = 0.13;
  const points = []; // rest positions [ring][strand] -> Vector3
  for (let i = 0; i < rings; i++) {
    const t = i / (rings - 1);
    const r = rTop + (rBottom - rTop) * Math.pow(t, 0.8);
    const y = COURT.rimHeight - depth * t;
    const row = [];
    for (let j = 0; j < strands; j++) {
      const a = ((j + (i % 2) * 0.5) / strands) * Math.PI * 2;
      row.push(new THREE.Vector3(Math.cos(a) * r, y, COURT.hoopZ + Math.sin(a) * r));
    }
    points.push(row);
  }
  const idx = [];
  const flat = points.flat();
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < strands; j++) {
      const a = i * strands + j;
      const b1 = (i + 1) * strands + j;
      const b2 = (i + 1) * strands + ((i % 2 === 0 ? j - 1 + strands : j + 1) % strands);
      idx.push(a, b1, a, b2);
    }
  }
  const geo = new THREE.BufferGeometry().setFromPoints(flat);
  geo.setIndex(idx);
  const net = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xf2f2ee }));
  scene.add(net);
  return { mesh: net, rest: flat.map((p) => p.clone()), strands, rings };
}

function buildFence(scene, zf = COURT.fenceFrontZ, env = { fenceMats: [] }) {
  const linkTex = makeChainLinkTexture();
  const H = COURT.fenceHeight;
  const meshMat = (len) => {
    const t = linkTex.clone();
    t.needsUpdate = true;
    t.repeat.set(len / 0.11, H / 0.11);
    const mat = new THREE.MeshStandardMaterial({
      map: t,
      alphaTest: 0.35,
      // with MSAA this keeps thin wire visible at a distance instead of vanishing
      alphaToCoverage: true,
      transparent: false,
      side: THREE.DoubleSide,
      metalness: 0.7,
      roughness: 0.45,
      color: 0xb8bcc4,
    });
    env.fenceMats.push(mat);
    return mat;
  };
  const postMat = new THREE.MeshStandardMaterial({ color: 0x6f747c, roughness: 0.5, metalness: 0.7 });
  env.fenceMats.push(postMat);

  const fx = COURT.fenceX;
  const zb = COURT.fenceBackZ;
  // [x1, z1, x2, z2] segments; the front has a gap as an entrance
  const segments = [
    [-fx, zb, fx, zb],
    [-fx, zb, -fx, zf],
    [fx, zb, fx, zf],
    [-fx, zf, -2, zf],
    [2, zf, fx, zf],
  ];
  const metalParts = []; // posts and rails, merged into one mesh at the end
  const addPart = (geo, pos, rot) => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')),
      new THREE.Vector3(1, 1, 1)
    );
    metalParts.push(geo.applyMatrix4(m));
  };
  for (const [x1, z1, x2, z2] of segments) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const angle = Math.atan2(z2 - z1, x2 - x1);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, H), meshMat(len));
    panel.position.set((x1 + x2) / 2, H / 2, (z1 + z2) / 2);
    panel.rotation.y = -angle;
    panel.castShadow = true;
    panel.receiveShadow = false;
    // fence shadows need the alpha cut-out, otherwise the whole panel would cast a solid shadow
    panel.customDepthMaterial = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: panel.material.map,
      alphaTest: 0.5,
    });
    scene.add(panel);

    // top and bottom rails
    for (const y of [H, 0.08]) {
      addPart(new THREE.CylinderGeometry(0.03, 0.03, len, 8), [(x1 + x2) / 2, y, (z1 + z2) / 2], [0, -angle, Math.PI / 2]);
    }

    // posts every ~3 m
    const n = Math.max(1, Math.round(len / 3));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      addPart(new THREE.CylinderGeometry(0.045, 0.05, H + 0.1, 10), [x1 + (x2 - x1) * t, (H + 0.1) / 2, z1 + (z2 - z1) * t], [0, 0, 0]);
    }
  }
  scene.add(shadowy(new THREE.Mesh(mergeGeometries(metalParts), postMat)));
}

function buildProps(scene) {
  // bench on the right side, outside the sideline
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.8 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x2c2f35, roughness: 0.5, metalness: 0.6 });
  const bench = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const slat = shadowy(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.04, 0.11), wood));
    slat.position.set(0, 0.45, -0.14 + i * 0.14);
    bench.add(slat);
  }
  const back = shadowy(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.3, 0.04), wood));
  back.position.set(0, 0.72, 0.22);
  bench.add(back);
  for (const x of [-0.95, 0.95]) {
    const leg = shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.45), metal));
    leg.position.set(x, 0.225, 0);
    bench.add(leg);
  }
  bench.position.set(8.6, 0, 1.5);
  bench.rotation.y = Math.PI / 2;
  scene.add(bench);

  // trash can
  const can = shadowy(
    new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.25, 0.9, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x2f4a3a, roughness: 0.6, metalness: 0.5, side: THREE.DoubleSide })
    )
  );
  can.position.set(8.7, 0.45, -1.2);
  scene.add(can);
}

function buildFloodlights(scene, env, spots = [[-10.6, -8.5], [10.6, -8.5], [-10.6, 6.5], [10.6, 6.5]], shadows = true) {
  const glowTex = makeGlowTexture();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x4a4e55, roughness: 0.6, metalness: 0.6 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.5, metalness: 0.5 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff1d6, emissiveIntensity: 3 });
  const H = 9;
  const target = new THREE.Object3D();
  target.position.set(0, 0, -1.5);
  scene.add(target);

  spots.forEach(([x, z], i) => {
    const pole = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, H, 12), poleMat));
    pole.position.set(x, H / 2, z);
    scene.add(pole);

    // head angled toward the court
    const head = new THREE.Group();
    head.position.set(x * 0.95, H + 0.2, z);
    head.lookAt(target.position);
    const housing = shadowy(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 0.18), headMat));
    head.add(housing);
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.38), lampMat);
    lamp.position.z = 0.1;
    head.add(lamp);
    scene.add(head);

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xfff0d0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        fog: false,
      })
    );
    glow.scale.set(4, 4, 1);
    glow.position.copy(head.position).add(new THREE.Vector3(0, 0, 0).sub(head.position).normalize().multiplyScalar(0.3));
    scene.add(glow);
    env.lampGlows.push(glow);

    const spot = new THREE.SpotLight(0xffe9c8, 900, 0, 0.62, 0.55, 2);
    spot.position.copy(head.position);
    spot.target = target;
    spot.castShadow = shadows;
    spot.shadow.mapSize.set(2048, 2048);
    spot.shadow.camera.near = 2;
    spot.shadow.camera.far = 40;
    spot.shadow.bias = -0.0004;
    spot.shadow.normalBias = 0.02;
    spot.shadow.radius = 4;
    spot.userData.index = i;
    scene.add(spot);
    if (shadows) env.shadowLights.push(spot);
  });
}

function buildCity(scene) {
  const rng = makeRng(2024);
  const { map, emissive } = makeWindowTextures();
  const shared = new THREE.MeshStandardMaterial({
    map,
    emissiveMap: emissive,
    emissive: 0xffffff,
    emissiveIntensity: 1.1,
    roughness: 0.85,
    metalness: 0.1,
  });
  const parts = [];

  for (let i = 0; i < 110; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = rng.range(55, 150);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const w = rng.range(10, 22);
    const d = rng.range(10, 22);
    const h = rng.range(7, 16) + (dist > 90 ? rng.range(6, 38) : 0);
    const geo = new THREE.BoxGeometry(w, h, d);
    // scale UVs so a window bay is ~2.4 m wide and ~3 m tall on every face.
    // Roofs map to uv (0,0), which is plain dark wall in the window texture.
    const uv = geo.attributes.uv;
    const normal = geo.attributes.normal;
    // per-building offset into the window grid so neighbours don't share the same lit pattern
    const ox = rng.int(0, 11) / 12;
    const oy = rng.int(0, 23) / 24;
    for (let k = 0; k < uv.count; k++) {
      const nx = Math.abs(normal.getX(k));
      const ny = Math.abs(normal.getY(k));
      const faceW = nx > 0.5 ? d : w;
      if (ny > 0.5) {
        uv.setXY(k, 0, 0);
        continue;
      }
      uv.setXY(k, uv.getX(k) * (faceW / 28.8) + ox, uv.getY(k) * (h / 72) + oy);
    }
    geo.clearGroups();
    // face the court roughly, with some jitter
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, h / 2, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -angle + rng.range(-0.3, 0.3)),
      new THREE.Vector3(1, 1, 1)
    );
    parts.push(geo.applyMatrix4(m));
  }
  // one mesh, one draw call for the whole skyline
  scene.add(new THREE.Mesh(mergeGeometries(parts), shared));
}
