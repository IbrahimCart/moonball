// The crowd: astronaut fans in stands around the court, all made in code. Most of them support your
// team (the Moon team, white and blue suits); some support the Sun team (gold and orange). When the
// Moon team scores, steals or blocks, Moon fans jump and Sun fans sag (boo); the other way round for
// the Sun team. Each fan is a body, a helmet and a visor (three instanced meshes, so the whole crowd
// is three draw calls). Jumps follow the theme's gravity: on the Moon they float (low gravity is only
// for the crowd; the players and the ball keep Earth gravity).
import * as THREE from 'three';
import { COURT } from './courtDims.js';
import { MIRROR } from './sim/layout.js';
import { makeRng } from './rng.js';

const ROW_RISE = 0.45; // each row of the stands is this much higher
const ROW_DEPTH = 0.9;
const SEAT = 0.62; // fan spacing along a row

/** suit colours: Moon fans (most), Sun fans, and a few in their own colours */
const MOON_SUITS = [0xeef1f6, 0xdfe6ef, 0xc9d8ee, 0x9fc4ff, 0x5b9dff];
const SUN_SUITS = [0xe8a93a, 0xf0c060, 0xd8501c];
const OTHER_SUITS = [0x7e8a99, 0x56607a, 0x8f6fb0, 0x4f9a7a];

/**
 * Stand positions for one layout: [{x, z, y, facing}] seats, plus the boxes for the stand tiers.
 * full = the 3v3 full court (longer sides, stands behind both baselines).
 */
function seatsFor(full) {
  const seats = [];
  const tiers = [];
  const rows = 4;
  const sideX = COURT.fenceX + 1.6; // first row behind the fence and the floodlight poles
  const z0 = COURT.fenceBackZ + 0.6;
  const z1 = (full ? MIRROR - COURT.fenceBackZ : COURT.fenceFrontZ) - 0.6;
  // the two long sides
  for (const s of [-1, 1]) {
    for (let r = 0; r < rows; r++) {
      const x = s * (sideX + r * ROW_DEPTH);
      tiers.push({ x, z: (z0 + z1) / 2, w: ROW_DEPTH, d: z1 - z0 + 1.2, h: (r + 1) * ROW_RISE });
      for (let z = z0; z <= z1; z += SEAT) seats.push({ x, z, y: (r + 1) * ROW_RISE, facing: s > 0 ? -Math.PI / 2 : Math.PI / 2 });
    }
  }
  // behind the near baseline (and the far one on a full court)
  const ends = full ? [[COURT.fenceBackZ - 1.1, 1], [MIRROR - COURT.fenceBackZ + 1.1, -1]] : [[COURT.fenceBackZ - 1.1, 1]];
  for (const [zEnd, dir] of ends) {
    for (let r = 0; r < rows; r++) {
      const z = zEnd - dir * r * ROW_DEPTH;
      tiers.push({ x: 0, z, w: 2 * COURT.fenceX - 1, d: ROW_DEPTH, h: (r + 1) * ROW_RISE });
      for (let x = -COURT.fenceX + 1; x <= COURT.fenceX - 1; x += SEAT) seats.push({ x, z, y: (r + 1) * ROW_RISE, facing: dir > 0 ? 0 : Math.PI });
    }
  }
  return { seats, tiers };
}

export function makeCrowd(scene, env) {
  const root = new THREE.Group();
  scene.add(root);
  const standMat = new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.8 });
  const bodyGeo = new THREE.CapsuleGeometry(0.2, 0.42, 4, 10);
  bodyGeo.translate(0, 0.42, 0);
  const helmetGeo = new THREE.SphereGeometry(0.19, 14, 10);
  helmetGeo.translate(0, 0.93, 0);
  const visorGeo = new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  visorGeo.rotateX(Math.PI / 2);
  visorGeo.scale(1, 0.8, 0.55);
  visorGeo.translate(0, 0.94, 0.1);
  const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.05 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.35, metalness: 0.1 });
  const visorMat = new THREE.MeshStandardMaterial({ roughness: 0.15, metalness: 0.8 });

  const layouts = [false, true].map((full, li) => {
    const { seats, tiers } = seatsFor(full);
    const group = new THREE.Group();
    group.visible = !full;
    root.add(group);
    for (const t of tiers) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.d), standMat);
      box.position.set(t.x, t.h / 2, t.z);
      box.receiveShadow = true;
      group.add(box);
    }
    const rng = makeRng(77 + li);
    const n = seats.length;
    const body = new THREE.InstancedMesh(bodyGeo, bodyMat, n);
    const helmet = new THREE.InstancedMesh(helmetGeo, helmetMat, n);
    const visor = new THREE.InstancedMesh(visorGeo, visorMat, n);
    const fans = seats.map((s, i) => {
      const roll = rng();
      const side = roll < 0.68 ? 0 : roll < 0.9 ? 1 : -1; // 0 Moon fan, 1 Sun fan, -1 neutral
      const suit = side === 0 ? rng.pick(MOON_SUITS) : side === 1 ? rng.pick(SUN_SUITS) : rng.pick(OTHER_SUITS);
      body.setColorAt(i, new THREE.Color(suit));
      visor.setColorAt(i, new THREE.Color(rng.pick([0xd8a640, 0x1c2230, 0x3a6fb0, 0xb0b8c4])));
      // sizes differ: kids to big adults
      const size = rng.range(0.82, 1.12);
      return { ...s, side, size, phase: rng() * Math.PI * 2, y: 0, vy: 0, wait: -1, sag: 0, jitter: rng.range(-0.08, 0.08) };
    });
    for (const m of [body, helmet, visor]) {
      m.castShadow = false;
      m.receiveShadow = false;
      m.frustumCulled = false;
      group.add(m);
    }
    return { full, group, fans, body, helmet, visor };
  });

  env.layoutHooks.push((full) => {
    for (const l of layouts) l.group.visible = l.full === full;
  });

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  let gravity = 9.81;
  let t = 0;

  function draw(l) {
    l.fans.forEach((f, i) => {
      const bob = Math.sin(t * 2.2 + f.phase) * 0.02; // shifting in their seats
      // facing the court, turning a little now and then; sagging fans slump forward
      e.set(f.sag * 0.45, f.facing + Math.sin(t * 0.7 + f.phase) * 0.12, 0, 'YXZ');
      q.setFromEuler(e);
      scl.setScalar(f.size);
      m4.compose(pos.set(f.x + f.jitter, f.yb + f.y + bob - f.sag * 0.12, f.z), q, scl);
      l.body.setMatrixAt(i, m4);
      l.helmet.setMatrixAt(i, m4);
      l.visor.setMatrixAt(i, m4);
    });
    l.body.instanceMatrix.needsUpdate = true;
    l.helmet.instanceMatrix.needsUpdate = true;
    l.visor.instanceMatrix.needsUpdate = true;
  }
  for (const l of layouts) {
    for (const f of l.fans) {
      f.yb = f.y; // seat height
      f.y = 0; // height of the current jump
    }
    draw(l);
    if (l.body.instanceColor) l.body.instanceColor.needsUpdate = true;
    if (l.visor.instanceColor) l.visor.instanceColor.needsUpdate = true;
  }

  const crowd = {
    root,
    standMaterial: standMat,
    /** the theme's gravity for the crowd's jumps (m/s²) */
    setGravity(g) {
      gravity = g;
    },
    /**
     * Something happened: `team` 0 (Moon) or 1 (Sun) did `kind` ('score' | 'steal' | 'block' | 'win').
     * That team's fans jump (more of them for a score or a win), the other side's fans sag.
     */
    react(kind, team) {
      const big = kind === 'score' || kind === 'win';
      const share = kind === 'win' ? 1 : big ? 0.85 : 0.5;
      // a jump that rises about 0.35 m with Earth gravity; the same push floats much higher on the Moon
      const v0 = kind === 'win' ? 3.0 : 2.6;
      for (const l of layouts) {
        for (const f of l.fans) {
          if (f.side === team) {
            if (Math.random() < share) {
              f.wait = Math.random() * 0.35;
              f.v0 = v0 * (0.85 + Math.random() * 0.3);
            }
          } else if (f.side === 1 - team && big) f.sagT = 1.2 + Math.random() * 0.8;
        }
      }
    },
    update(dt) {
      t += dt;
      const l = layouts.find((x) => x.group.visible) || layouts[0];
      for (const f of l.fans) {
        if (f.wait >= 0) {
          f.wait -= dt;
          if (f.wait < 0 && f.y === 0) f.vy = f.v0;
        }
        if (f.y > 0 || f.vy > 0) {
          f.vy -= gravity * dt;
          f.y = Math.max(0, f.y + f.vy * dt);
          if (f.y === 0) f.vy = 0;
        }
        if (f.sagT > 0) {
          f.sagT -= dt;
          f.sag = Math.min(1, f.sag + dt * 4);
        } else f.sag = Math.max(0, f.sag - dt * 2);
      }
      draw(l);
    },
  };
  return crowd;
}
