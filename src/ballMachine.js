// Code-made ball machine for Freestyle: a wheeled base, a column and a turret with a launcher
// tube that turns to aim at the player and fires a pass. Physics ignores the machine itself.
import * as THREE from 'three';
import { launchBall } from './sim/ballPhysics.js';
import { planPass } from './sim/pass.js';

export function makeBallMachine(scene, x = 2.6, z = -6.0) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  scene.add(root);

  const dark = new THREE.MeshStandardMaterial({ color: 0x23262d, roughness: 0.6, metalness: 0.5 });
  const body = new THREE.MeshStandardMaterial({ color: 0x2f6fd6, roughness: 0.45, metalness: 0.3 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bec6, roughness: 0.3, metalness: 0.9 });
  const lightMat = new THREE.MeshStandardMaterial({ color: 0x40ff80, emissive: 0x40ff80, emissiveIntensity: 0.6 });
  const shadow = (m) => ((m.castShadow = true), m);

  const base = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.7), body));
  base.position.y = 0.2;
  root.add(base);
  for (const [wx, wz] of [[0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 14), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.07, wz);
    root.add(wheel);
  }
  const column = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.62, 14), steel));
  column.position.y = 0.62;
  root.add(column);
  // hopper with spare balls
  const hopper = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.25, 18, 1, true), body));
  hopper.material = body.clone();
  hopper.material.side = THREE.DoubleSide;
  hopper.position.set(0, 0.42, -0.05);
  root.add(hopper);

  const turret = new THREE.Group();
  turret.position.y = 0.98;
  root.add(turret);
  const head = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.34), body));
  turret.add(head);
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), lightMat);
  light.position.set(0, 0.15, -0.1);
  turret.add(light);
  const pitch = new THREE.Group(); // tilts the tube up/down
  pitch.position.set(0, 0.04, 0);
  turret.add(pitch);
  const tube = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.5, 18, 1, true), dark));
  tube.material = dark.clone();
  tube.material.side = THREE.DoubleSide;
  tube.rotation.x = Math.PI / 2; // along +z
  tube.position.z = 0.2;
  pitch.add(tube);
  const muzzle = new THREE.Object3D();
  muzzle.position.z = 0.48;
  pitch.add(muzzle);

  let recoil = 0;
  let flash = 0;
  const mouth = new THREE.Vector3();
  const aim = { yaw: 0, pitch: -0.15 };

  return {
    root,
    /** aim at the player every frame and animate the recoil */
    update(dt, playerPos) {
      const want = Math.atan2(playerPos.x - x, playerPos.z - z);
      let d = want - aim.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      aim.yaw += d * Math.min(1, dt * 8);
      turret.rotation.y = aim.yaw;
      pitch.rotation.x = aim.pitch;
      recoil = Math.max(0, recoil - dt * 4);
      pitch.position.z = -0.08 * Math.sin(recoil * Math.PI);
      flash = Math.max(0, flash - dt * 3);
      lightMat.emissiveIntensity = 0.6 + 3 * flash;
    },
    /** the old ball vanishes and a new one is fired from the tube toward the player */
    feed(ball, player) {
      turret.rotation.y = aim.yaw = Math.atan2(player.pos.x - x, player.pos.z - z);
      root.updateMatrixWorld(true);
      muzzle.getWorldPosition(mouth);
      const pass = planPass({ x: mouth.x, y: mouth.y, z: mouth.z }, player.pos, player.vel, 1.2);
      // tilt the tube along the launch direction (visual only)
      const v = pass.velocity;
      aim.pitch = -Math.atan2(v.y, Math.hypot(v.x, v.z));
      launchBall(ball, { x: mouth.x, y: mouth.y, z: mouth.z }, v);
      recoil = 1;
      flash = 1;
      return pass;
    },
  };
}
