// Court themes: the same court, hoops and players in different places. All made in code (shapes and
// canvas textures, no downloaded models or images). Moon is the default.
//   moon      lunar plain, craters, boulders, black sky full of stars, the Earth overhead; the crowd
//             floats when it jumps (low gravity, crowd only)
//   downtown  the original dusk city court with a chain-link fence
//   jungle    a clearing at dusk under giant trees, with fireflies
//   tokyo     a night court between tall towers with neon signs
//   miami     a rooftop court at sunset above pastel buildings and the ocean
// A theme sets the sky, fog, lights, the ground, the fence style and the crowd's stands and gravity,
// and shows its own scenery (built the first time it's picked).
import * as THREE from 'three';
import { makeRng } from './rng.js';
import { MIRROR } from './sim/layout.js';
import { makeWindowTextures, makeGlowTexture } from './textures.js';

export const THEMES = [
  { id: 'moon', name: 'The Moon' },
  { id: 'downtown', name: 'Downtown' },
  { id: 'jungle', name: 'Jungle' },
  { id: 'tokyo', name: 'Tokyo' },
  { id: 'miami', name: 'Miami rooftop' },
];

function canvasTex(w, h, paint, { repeat = 1 } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  return t;
}

/** grey lunar dust with small craters */
function regolithTexture() {
  return canvasTex(
    1024,
    1024,
    (ctx, w, h) => {
      const rng = makeRng(31);
      const img = ctx.createImageData(w, h);
      for (let i = 0; i < w * h; i++) {
        const n = 118 + (rng() - 0.5) * 34;
        img.data[i * 4] = n;
        img.data[i * 4 + 1] = n;
        img.data[i * 4 + 2] = n + 4;
        img.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      for (let k = 0; k < 70; k++) {
        const x = rng() * w;
        const y = rng() * h;
        const r = 4 + rng() ** 3 * 60;
        const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
        g.addColorStop(0, 'rgba(40,40,44,0.35)');
        g.addColorStop(0.75, 'rgba(60,60,64,0.12)');
        g.addColorStop(0.9, 'rgba(210,210,215,0.28)');
        g.addColorStop(1, 'rgba(210,210,215,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { repeat: 24 }
  );
}

/** dark soil with moss and leaf litter */
function jungleFloorTexture() {
  return canvasTex(
    1024,
    1024,
    (ctx, w, h) => {
      const rng = makeRng(12);
      ctx.fillStyle = '#2a2a1a';
      ctx.fillRect(0, 0, w, h);
      for (let k = 0; k < 9000; k++) {
        const g = 40 + rng() * 60;
        ctx.fillStyle = rng() < 0.6 ? `rgba(${g * 0.5},${g},${g * 0.35},0.5)` : `rgba(${g * 1.1},${g * 0.8},${g * 0.4},0.45)`;
        const s = 2 + rng() * 9;
        ctx.beginPath();
        ctx.ellipse(rng() * w, rng() * h, s, s * 0.45, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { repeat: 30 }
  );
}

/** rooftop tiles (warm concrete pavers) */
function deckTexture() {
  return canvasTex(
    512,
    512,
    (ctx, w, h) => {
      const rng = makeRng(5);
      const n = 8;
      const s = w / n;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const v = 200 + (rng() - 0.5) * 24;
          ctx.fillStyle = `rgb(${v},${v * 0.92},${v * 0.84})`;
          ctx.fillRect(i * s + 1, j * s + 1, s - 2, s - 2);
        }
      }
    },
    { repeat: 10 }
  );
}

/** a neon sign: a glowing frame and blocky glyph shapes (made-up, not real text or brands) */
function neonTexture(seed, hue) {
  return canvasTex(128, 384, (ctx, w, h) => {
    const rng = makeRng(seed);
    ctx.fillStyle = '#07060c';
    ctx.fillRect(0, 0, w, h);
    const c = `hsl(${hue}, 100%, 62%)`;
    ctx.strokeStyle = c;
    ctx.fillStyle = c;
    ctx.shadowColor = c;
    ctx.shadowBlur = 14;
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    for (let k = 0; k < 4; k++) {
      const y = 40 + k * 82;
      for (let s = 0; s < 3; s++) {
        const x0 = 26 + rng() * 40;
        if (rng() < 0.5) ctx.fillRect(x0, y + rng() * 40, 40 + rng() * 30, 8);
        else ctx.fillRect(x0 + rng() * 20, y, 8, 30 + rng() * 30);
      }
    }
  });
}

export function makeThemes(scene, env, crowd) {
  const built = {};
  let current = null;
  let animate = null;
  const groundStock = env.ground.material;
  const lamps = env.lampGlows;

  // ---------- scenery builders (run once, the first time a theme is picked) ----------
  const builders = {
    moon() {
      const g = new THREE.Group();
      const rng = makeRng(404);
      const rock = new THREE.MeshStandardMaterial({ color: 0x8d8d92, roughness: 0.95 });
      const ground = new THREE.MeshStandardMaterial({ map: regolithTexture(), roughness: 1, color: 0xb8b8bc });
      // craters: a raised rim and a darker bowl, scattered outside the stands
      for (let i = 0; i < 26; i++) {
        const a = rng() * Math.PI * 2;
        const d = rng.range(26, 130);
        const r = rng.range(2.5, 14);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.14, 6, 28), rock);
        rim.rotation.x = Math.PI / 2;
        rim.scale.z = 0.45;
        rim.position.set(Math.cos(a) * d, 0, Math.sin(a) * d + 7);
        g.add(rim);
        const bowl = new THREE.Mesh(new THREE.CircleGeometry(r * 0.95, 24), new THREE.MeshStandardMaterial({ color: 0x5e5e63, roughness: 1 }));
        bowl.rotation.x = -Math.PI / 2;
        bowl.position.set(rim.position.x, 0.02, rim.position.z);
        g.add(bowl);
      }
      // boulders
      for (let i = 0; i < 60; i++) {
        const a = rng() * Math.PI * 2;
        const d = rng.range(18, 120);
        const s = rng.range(0.3, 2.2);
        const b = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rock);
        b.position.set(Math.cos(a) * d, s * 0.3, Math.sin(a) * d + 7);
        b.rotation.set(rng() * 3, rng() * 3, rng() * 3);
        b.scale.y = rng.range(0.5, 0.9);
        g.add(b);
      }
      // a ring of far mountains
      const peaks = [];
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        const h = rng.range(8, 30);
        const m = new THREE.ConeGeometry(rng.range(14, 30), h, 5);
        m.translate(Math.cos(a) * 210, h / 2 - 1, Math.sin(a) * 210 + 7);
        peaks.push(m);
      }
      for (const p of peaks) g.add(new THREE.Mesh(p, new THREE.MeshStandardMaterial({ color: 0x6f6f75, roughness: 1, flatShading: true })));
      // the Earth: blue oceans, green-brown land, white clouds, lit from the side
      const earthTex = canvasTex(512, 256, (ctx, w, h) => {
        const r2 = makeRng(3);
        ctx.fillStyle = '#1d4f9e';
        ctx.fillRect(0, 0, w, h);
        for (let k = 0; k < 26; k++) {
          ctx.fillStyle = r2() < 0.6 ? '#3f7a3a' : '#8a7a4a';
          ctx.beginPath();
          const x = r2() * w;
          const y = h * 0.2 + r2() * h * 0.6;
          for (let s = 0; s < 9; s++) {
            const aa = (s / 9) * Math.PI * 2;
            const rr = 12 + r2() * 30;
            ctx.lineTo(x + Math.cos(aa) * rr * 1.5, y + Math.sin(aa) * rr);
          }
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        for (let k = 0; k < 40; k++) {
          ctx.beginPath();
          ctx.ellipse(r2() * w, r2() * h, 20 + r2() * 40, 4 + r2() * 6, r2() * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#f4f8ff';
        ctx.fillRect(0, 0, w, 14);
        ctx.fillRect(0, h - 14, w, 14);
      });
      earthTex.wrapS = THREE.RepeatWrapping;
      earthTex.repeat.set(1, 1);
      const earth = new THREE.Mesh(
        new THREE.SphereGeometry(16, 48, 24),
        new THREE.MeshStandardMaterial({ map: earthTex, roughness: 0.7, emissive: 0x0a1a3a, emissiveIntensity: 0.4, fog: false })
      );
      earth.position.set(-70, 48, -210); // above the hoop, left of it, from behind the near baseline
      earth.rotation.z = 0.4;
      g.add(earth);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowTexture(), color: 0x6fa8ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5, fog: false }));
      halo.scale.set(52, 52, 1);
      halo.position.copy(earth.position);
      g.add(halo);
      // a lunar lander parked by the court
      const foil = new THREE.MeshStandardMaterial({ color: 0xd8a640, roughness: 0.35, metalness: 0.8 });
      const grey = new THREE.MeshStandardMaterial({ color: 0xc8c8cc, roughness: 0.5, metalness: 0.3 });
      const lander = new THREE.Group();
      const descent = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 1.4, 8), foil);
      descent.position.y = 1.9;
      const ascent = new THREE.Mesh(new THREE.BoxGeometry(2, 1.6, 2), grey);
      ascent.position.y = 3.4;
      lander.add(descent, ascent);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4), grey);
        leg.position.set(Math.cos(a) * 1.9, 1.1, Math.sin(a) * 1.9);
        leg.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4);
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 0.1, 12), grey);
        pad.position.set(Math.cos(a) * 2.3, 0.05, Math.sin(a) * 2.3);
        lander.add(leg, pad);
      }
      lander.position.set(-22, 0, -12);
      lander.traverse((o) => {
        if (o.isMesh) o.castShadow = o.receiveShadow = true;
      });
      g.add(lander);
      return { group: g, ground };
    },

    downtown() {
      return { group: new THREE.Group(), ground: groundStock, city: true, props: true };
    },

    jungle() {
      const g = new THREE.Group();
      const rng = makeRng(88);
      const bark = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.95 });
      const leaf = [0x2f6b2a, 0x3d7d32, 0x24561f, 0x4f8a36].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, flatShading: true }));
      const ground = new THREE.MeshStandardMaterial({ map: jungleFloorTexture(), roughness: 1 });
      const trunks = [];
      const crowns = [[], [], [], []];
      for (let i = 0; i < 140; i++) {
        const a = rng() * Math.PI * 2;
        const d = rng.range(20, 95);
        const x = Math.cos(a) * d;
        const z = Math.sin(a) * d + 7;
        const h = rng.range(14, 34);
        const tg = new THREE.CylinderGeometry(rng.range(0.4, 0.7), rng.range(0.9, 1.6), h, 7);
        tg.translate(x, h / 2, z);
        trunks.push(tg);
        for (let k = 0; k < 4; k++) {
          const cg = new THREE.IcosahedronGeometry(rng.range(3.5, 7), 0);
          cg.scale(1, 0.6, 1);
          cg.translate(x + rng.range(-3, 3), h - 1 + rng.range(-2, 3), z + rng.range(-3, 3));
          crowns[rng.int(0, 3)].push(cg);
        }
      }
      const merge = (list) => {
        const m = new THREE.BufferGeometry();
        // simple merge: concatenate non-indexed copies
        const parts = list.map((x) => x.toNonIndexed());
        const pos = new Float32Array(parts.reduce((s, p) => s + p.attributes.position.array.length, 0));
        let o = 0;
        for (const p of parts) {
          pos.set(p.attributes.position.array, o);
          o += p.attributes.position.array.length;
        }
        m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        m.computeVertexNormals();
        return m;
      };
      g.add(new THREE.Mesh(merge(trunks), bark));
      crowns.forEach((list, i) => list.length && g.add(new THREE.Mesh(merge(list), leaf[i])));
      // big leafy bushes along the stands
      for (let i = 0; i < 70; i++) {
        const a = rng() * Math.PI * 2;
        const d = rng.range(17, 30);
        const b = new THREE.Mesh(new THREE.IcosahedronGeometry(rng.range(1, 2.4), 0), leaf[rng.int(0, 3)]);
        b.position.set(Math.cos(a) * d, 0.6, Math.sin(a) * d + 7);
        b.scale.y = 0.7;
        g.add(b);
      }
      // fireflies: glowing points drifting around the court
      const n = 160;
      const fpos = new Float32Array(n * 3);
      const seeds = [];
      for (let i = 0; i < n; i++) {
        seeds.push({ x: rng.range(-30, 30), y: rng.range(1, 9), z: rng.range(-20, 34), p: rng() * 10 });
      }
      const fgeo = new THREE.BufferGeometry();
      fgeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
      const flies = new THREE.Points(fgeo, new THREE.PointsMaterial({ color: 0xd8ff7a, size: 0.35, map: makeGlowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      g.add(flies);
      let t = 0;
      const update = (dt) => {
        t += dt;
        seeds.forEach((s, i) => {
          fpos[i * 3] = s.x + Math.sin(t * 0.3 + s.p) * 2;
          fpos[i * 3 + 1] = s.y + Math.sin(t * 0.7 + s.p * 2) * 0.6;
          fpos[i * 3 + 2] = s.z + Math.cos(t * 0.25 + s.p) * 2;
        });
        fgeo.attributes.position.needsUpdate = true;
      };
      update(0);
      return { group: g, ground, update };
    },

    tokyo() {
      const g = new THREE.Group();
      const rng = makeRng(1964);
      const { map, emissive } = makeWindowTextures();
      const towers = [0xb0c8ff, 0xffd0f0, 0xd0fff4].map(
        (tint) => new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: tint, emissiveIntensity: 1.3, roughness: 0.6, metalness: 0.3, color: 0x9aa2bc })
      );
      for (let i = 0; i < 90; i++) {
        const a = rng() * Math.PI * 2;
        const d = rng.range(30, 120);
        const w = rng.range(7, 14);
        const h = rng.range(25, 90);
        const geo = new THREE.BoxGeometry(w, h, w);
        const uv = geo.attributes.uv;
        const nrm = geo.attributes.normal;
        for (let k = 0; k < uv.count; k++) {
          if (Math.abs(nrm.getY(k)) > 0.5) uv.setXY(k, 0, 0);
          else uv.setXY(k, uv.getX(k) * (w / 14.4), uv.getY(k) * (h / 36)); // smaller windows than downtown: towers
        }
        const b = new THREE.Mesh(geo, towers[i % 3]);
        b.position.set(Math.cos(a) * d, h / 2, Math.sin(a) * d + 7);
        b.rotation.y = -a;
        g.add(b);
        // a neon sign on the side facing the court
        if (rng() < 0.75) {
          const sign = new THREE.Mesh(
            new THREE.PlaneGeometry(2.4, 7.2),
            new THREE.MeshBasicMaterial({ map: neonTexture(i, rng.pick([330, 190, 50, 280, 0])), toneMapped: false, fog: false })
          );
          const toward = new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a));
          sign.position.copy(b.position).addScaledVector(toward, w / 2 + 0.6);
          sign.position.y = rng.range(8, Math.min(h - 6, 40));
          sign.lookAt(sign.position.clone().add(toward));
          g.add(sign);
        }
      }
      // lanterns strung over the stands
      const lantern = new THREE.MeshBasicMaterial({ color: 0xff5a3c, toneMapped: false });
      for (let i = 0; i < 40; i++) {
        const z = -10 + (i % 20) * 1.6;
        const x = (i < 20 ? -1 : 1) * 15.5;
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), lantern);
        l.scale.y = 1.3;
        l.position.set(x, 5.2 + Math.sin(i) * 0.2, z);
        g.add(l);
      }
      // the strings they hang from
      const wire = new THREE.LineBasicMaterial({ color: 0x18141c });
      for (const x of [-15.5, 15.5]) {
        const pts = [];
        for (let k = 0; k <= 40; k++) {
          const z = -10.6 + k * 0.8;
          pts.push(new THREE.Vector3(x, 5.55 - Math.sin(((k % 2) * 0.5 + k / 2) * Math.PI) ** 2 * 0.15, z));
        }
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wire));
      }
      return { group: g, ground: groundStock };
    },

    miami() {
      const g = new THREE.Group();
      const rng = makeRng(305);
      // the roof deck the court sits on, with a low wall around it
      const deck = new THREE.Mesh(new THREE.PlaneGeometry(40, 56), new THREE.MeshStandardMaterial({ map: deckTexture(), roughness: 0.85 }));
      deck.rotation.x = -Math.PI / 2;
      deck.position.set(0, -0.005, MIRROR / 2);
      deck.receiveShadow = true;
      g.add(deck);
      const wallMat = new THREE.MeshStandardMaterial({ color: 0xf2e6d8, roughness: 0.8 });
      for (const [w, d, x, z] of [
        [40, 0.4, 0, MIRROR / 2 - 28],
        [40, 0.4, 0, MIRROR / 2 + 28],
        [0.4, 56, -20, MIRROR / 2],
        [0.4, 56, 20, MIRROR / 2],
      ]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, d), wallMat);
        wall.position.set(x, 0.55, z);
        g.add(wall);
      }
      // the building under the deck
      const tower = new THREE.Mesh(new THREE.BoxGeometry(40, 60, 56), new THREE.MeshStandardMaterial({ color: 0xf0d8c8, roughness: 0.9 }));
      tower.position.set(0, -30.1, MIRROR / 2);
      g.add(tower);
      // pastel art-deco buildings below and around
      const pastels = [0xf7b2c4, 0x9fe2d8, 0xffe0a0, 0xc8b6f2, 0xf9c9a0, 0xffffff].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));
      for (let i = 0; i < 70; i++) {
        const a = rng() * Math.PI * 2;
        const d = rng.range(45, 160);
        const w = rng.range(10, 24);
        const top = rng.range(-35, 8);
        const h = top + 60;
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, rng.range(10, 24)), pastels[i % pastels.length]);
        b.position.set(Math.cos(a) * d, top - h / 2, Math.sin(a) * d + MIRROR / 2);
        if (Math.cos(a) > 0.55) continue; // keep the ocean side open
        g.add(b);
      }
      // the ocean to the east, and a strip of beach
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), new THREE.MeshStandardMaterial({ color: 0x2f7fa8, roughness: 0.25, metalness: 0.2 }));
      sea.rotation.x = -Math.PI / 2;
      sea.position.set(1000 + 60, -59, 0);
      g.add(sea);
      const sand = new THREE.Mesh(new THREE.PlaneGeometry(40, 2000), new THREE.MeshStandardMaterial({ color: 0xead2a4, roughness: 1 }));
      sand.rotation.x = -Math.PI / 2;
      sand.position.set(50, -58.9, 0);
      g.add(sand);
      // palm trees in planters on the roof corners
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.9 });
      const frond = new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 0.8, side: THREE.DoubleSide });
      const potMat = new THREE.MeshStandardMaterial({ color: 0xe8c8a8, roughness: 0.8 });
      for (const [x, z] of [[-17.5, -11], [17.5, -11], [-17.5, 25], [17.5, 25], [-17.5, 7], [17.5, 7]]) {
        const palm = new THREE.Group();
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.65, 0.9, 12), potMat);
        pot.position.y = 0.45;
        palm.add(pot);
        let y = 0.9;
        let lean = 0;
        for (let s = 0; s < 8; s++) {
          const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.1, 8), trunkMat);
          lean += 0.035;
          seg.position.set(lean * s * 0.6, y + 0.55, 0);
          seg.rotation.z = -lean;
          palm.add(seg);
          y += 1.05;
        }
        for (let f = 0; f < 8; f++) {
          const leafM = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 3.4), frond);
          leafM.position.set(lean * 8 * 0.6, y + 0.2, 0);
          leafM.rotation.set(Math.PI / 2.6, (f / 8) * Math.PI * 2, 0, 'YXZ');
          leafM.translateY(1.5);
          palm.add(leafM);
        }
        palm.position.set(x, 0, z);
        palm.rotation.y = rng() * Math.PI * 2;
        g.add(palm);
      }
      return { group: g, ground: null };
    },
  };

  // ---------- look of each theme: sky, fog, lights, fence, crowd ----------
  const LOOKS = {
    moon: {
      sky: { top: 0x000002, mid: 0x010208, horizon: 0x090b12, glowAmt: 0, stars: 1.6, starLow: -0.05, cells: 520 },
      fog: [0x000000, 120, 420],
      hemi: [0x9aa6c0, 0x1c1c22, 0.45],
      sun: [0xffffff, 1.3, [70, 45, 40]],
      fence: 'net',
      stands: 0x4a4c55,
      gravity: 1.62,
    },
    downtown: {
      sky: { top: 0x0b1026, mid: 0x2b2a5a, horizon: 0xe0785a, glowAmt: 0.55, stars: 0.7, starLow: 0.35, glow: [1, 0.45, 0.2] },
      fog: [0x2a2440, 45, 160],
      hemi: [0x6a6fb0, 0x2a2020, 0.55],
      sun: [0xff9a66, 0.35, [-60, 12, -80]],
      fence: 'chain',
      stands: 0x3a3f4a,
      gravity: 9.81,
    },
    jungle: {
      sky: { top: 0x0a1a22, mid: 0x2a5a48, horizon: 0xe0a058, glowAmt: 0.7, stars: 0.3, starLow: 0.5, glow: [1, 0.6, 0.25] },
      fog: [0x1c3a2c, 30, 120],
      hemi: [0x7fb08a, 0x1a2414, 0.6],
      sun: [0xffb070, 0.5, [-70, 18, -60]],
      fence: 'net',
      stands: 0x5a4430,
      gravity: 9.81,
    },
    tokyo: {
      sky: { top: 0x05030f, mid: 0x1c1040, horizon: 0x8a2c78, glowAmt: 0.25, stars: 0.15, starLow: 0.6, glow: [1, 0.3, 0.7] },
      fog: [0x1a1030, 40, 170],
      hemi: [0x8a6fd0, 0x201030, 0.55],
      sun: [0xff6ad0, 0.25, [50, 20, -70]],
      fence: 'chain',
      stands: 0x2c2840,
      gravity: 9.81,
    },
    miami: {
      sky: { top: 0x2c3a7a, mid: 0xd0688a, horizon: 0xffb070, glowAmt: 1.1, stars: 0, starLow: 0.9, glow: [1, 0.55, 0.3] },
      fog: [0xe0a090, 90, 420],
      hemi: [0xffc0b0, 0x6a4a50, 0.75],
      sun: [0xffa060, 0.9, [-80, 16, -60]],
      fence: 'net',
      stands: 0xf0f0f4,
      gravity: 9.81,
      sunDir: [-0.8, 0.06, -0.6],
    },
  };

  function setFence(style) {
    for (const m of env.fenceMats) {
      if (m.map) {
        // chain link: bright galvanised wire; net: dark sports netting, hard to see
        m.color.set(style === 'chain' ? 0xb8bcc4 : 0x14161c);
        m.metalness = style === 'chain' ? 0.7 : 0.1;
      } else m.color.set(style === 'chain' ? 0x6f747c : 0x1a1c22);
    }
  }

  function apply(id) {
    if (!LOOKS[id]) id = 'moon';
    if (!built[id]) {
      built[id] = builders[id]();
      scene.add(built[id].group);
    }
    for (const k of Object.keys(built)) built[k].group.visible = k === id;
    const look = LOOKS[id];
    const s = look.sky;
    env.sky.top.value.set(s.top);
    env.sky.mid.value.set(s.mid);
    env.sky.horizon.value.set(s.horizon);
    env.sky.glowAmt.value = s.glowAmt;
    env.sky.stars.value = s.stars;
    env.sky.starLow.value = s.starLow;
    env.sky.starCells.value = s.cells || 180;
    if (s.glow) env.sky.glow.value.setRGB(...s.glow);
    env.sky.sunDir.value.set(...(look.sunDir || [-0.6, 0.05, -0.8])).normalize();
    env.fog.color.set(look.fog[0]);
    env.fog.near = look.fog[1];
    env.fog.far = look.fog[2];
    env.hemi.color.set(look.hemi[0]);
    env.hemi.groundColor.set(look.hemi[1]);
    env.hemi.intensity = look.hemi[2];
    env.sun.color.set(look.sun[0]);
    env.sun.intensity = look.sun[1];
    env.sun.position.set(...look.sun[2]);
    const b = built[id];
    env.ground.visible = b.ground !== null;
    if (b.ground) env.ground.material = b.ground;
    env.city.visible = Boolean(b.city);
    env.props.visible = Boolean(b.props);
    setFence(look.fence);
    if (crowd) {
      crowd.standMaterial.color.set(look.stands);
      crowd.setGravity(look.gravity);
    }
    for (const l of lamps) l.visible = true;
    animate = b.update || null;
    current = id;
  }

  return {
    get current() {
      return current;
    },
    set: apply,
    update(dt) {
      if (animate) animate(dt);
    },
  };
}

export const THEME_IDS = THEMES.map((t) => t.id);
