// All textures are drawn in code on <canvas>. No downloaded images.
import * as THREE from 'three';
import { makeRng } from './rng.js';
import { COURT, COURT_TEX_SIZE_M } from './courtDims.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(c, { srgb = true, repeat = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// ---------- asphalt ----------

function paintAsphaltBase(ctx, w, h, rng, { base = [58, 59, 63], noise = 26 } = {}) {
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let i = 0; i < w * h; i++) {
    const n = (rng() - 0.5) * noise;
    // occasional light aggregate stone
    const stone = rng() < 0.035 ? 28 + rng() * 30 : 0;
    d[i * 4] = base[0] + n + stone;
    d[i * 4 + 1] = base[1] + n + stone;
    d[i * 4 + 2] = base[2] + n + stone * 1.05;
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  // large soft light/dark patches (wear, patch repairs)
  for (let i = 0; i < 40; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = (0.04 + rng() * 0.16) * w;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = rng() < 0.6;
    const a = 0.05 + rng() * 0.1;
    g.addColorStop(0, dark ? `rgba(10,10,14,${a})` : `rgba(150,150,150,${a * 0.6})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function paintCracks(ctx, w, h, rng, count, scale) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const crack = (x, y, angle, len, width, depth) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    const steps = Math.max(4, Math.floor(len / (6 * scale)));
    for (let s = 0; s < steps; s++) {
      angle += (rng() - 0.5) * 0.9;
      x += Math.cos(angle) * (len / steps);
      y += Math.sin(angle) * (len / steps);
      ctx.lineTo(x, y);
      if (depth < 2 && rng() < 0.08) {
        const save = { x, y };
        ctx.strokeStyle = 'rgba(12,12,14,0.85)';
        ctx.lineWidth = width;
        ctx.stroke();
        crack(save.x, save.y, angle + (rng() < 0.5 ? 1 : -1) * (0.6 + rng()), len * 0.45, width * 0.7, depth + 1);
        ctx.beginPath();
        ctx.moveTo(x, y);
      }
    }
    // light edge then dark core gives a bit of depth
    ctx.strokeStyle = 'rgba(120,120,120,0.18)';
    ctx.lineWidth = width + 2 * scale;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(12,12,14,0.85)';
    ctx.lineWidth = width;
    ctx.stroke();
  };
  for (let i = 0; i < count; i++) {
    crack(rng() * w, rng() * h, rng() * Math.PI * 2, (0.08 + rng() * 0.3) * w, (0.8 + rng() * 1.6) * scale, 0);
  }
}

function paintStains(ctx, w, h, rng, count) {
  for (let i = 0; i < count; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = (0.01 + rng() * 0.03) * w;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(8,8,10,0.35)');
    g.addColorStop(0.7, 'rgba(8,8,10,0.15)');
    g.addColorStop(1, 'rgba(8,8,10,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.5 + rng() * 0.5), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Tileable-ish dark asphalt for the area around the court. */
export function makeGroundTexture() {
  const size = 1024;
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  const rng = makeRng(7);
  paintAsphaltBase(ctx, size, size, rng, { base: [44, 45, 49], noise: 22 });
  paintCracks(ctx, size, size, rng, 6, 1);
  paintStains(ctx, size, size, rng, 6);
  return toTexture(c, { repeat: true });
}

// ---------- court (asphalt + painted lines) ----------

/** One big texture covering COURT_TEX_SIZE_M x COURT_TEX_SIZE_M metres centred on the court. */
export function makeCourtTextures(size = 2048) {
  const rng = makeRng(42);
  const ppm = size / COURT_TEX_SIZE_M; // pixels per metre
  const half = COURT_TEX_SIZE_M / 2;
  const X = (x) => (x + half) * ppm; // world x -> canvas x
  const Z = (z) => (z + half) * ppm; // world z -> canvas y (canvas top = far end, -z)

  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  paintAsphaltBase(ctx, size, size, rng);

  // --- paint layer (drawn separately, then worn, then composited) ---
  const p = canvas(size, size);
  const pc = p.getContext('2d');
  const lw = COURT.lineWidth * ppm;
  const hoopZ = COURT.hoopZ;

  // painted key
  pc.fillStyle = 'rgba(128, 44, 38, 0.92)';
  pc.fillRect(X(-COURT.keyWidth / 2), Z(COURT.baselineZ), COURT.keyWidth * ppm, COURT.keyLength * ppm);
  // painted centre half-circle
  pc.fillStyle = 'rgba(30, 64, 122, 0.85)';
  pc.beginPath();
  pc.arc(X(0), Z(COURT.halfLineZ), COURT.centreCircleR * ppm, Math.PI, 0);
  pc.fill();

  pc.strokeStyle = 'rgba(236, 232, 220, 0.95)';
  pc.lineWidth = lw;
  pc.lineCap = 'butt';

  // court boundary (sidelines, baseline, half-court line)
  pc.strokeRect(X(-COURT.halfWidth), Z(COURT.baselineZ), COURT.halfWidth * 2 * ppm, (COURT.halfLineZ - COURT.baselineZ) * ppm);

  // key outline + free-throw circle
  pc.strokeRect(X(-COURT.keyWidth / 2), Z(COURT.baselineZ), COURT.keyWidth * ppm, COURT.keyLength * ppm);
  const ftZ = COURT.baselineZ + COURT.keyLength;
  pc.beginPath();
  pc.arc(X(0), Z(ftZ), COURT.ftCircleR * ppm, 0, Math.PI); // solid half (away from hoop)
  pc.stroke();
  pc.setLineDash([0.35 * ppm, 0.3 * ppm]);
  pc.beginPath();
  pc.arc(X(0), Z(ftZ), COURT.ftCircleR * ppm, Math.PI, Math.PI * 2); // dashed half (inside key)
  pc.stroke();
  pc.setLineDash([]);

  // restricted-area arc
  pc.beginPath();
  pc.arc(X(0), Z(hoopZ), COURT.restrictedR * ppm, 0, Math.PI);
  pc.stroke();

  // three-point line: straight corner lines then arc
  const r3 = COURT.threeR;
  const cx = COURT.threeCornerX;
  const cornerEndZ = hoopZ + Math.sqrt(r3 * r3 - cx * cx);
  pc.beginPath();
  pc.moveTo(X(-cx), Z(COURT.baselineZ));
  pc.lineTo(X(-cx), Z(cornerEndZ));
  const a0 = Math.atan2(cornerEndZ - hoopZ, -cx);
  const a1 = Math.atan2(cornerEndZ - hoopZ, cx);
  pc.arc(X(0), Z(hoopZ), r3 * ppm, a0, a1, true);
  pc.lineTo(X(cx), Z(COURT.baselineZ));
  pc.stroke();

  // centre circle outline at half-court
  pc.beginPath();
  pc.arc(X(0), Z(COURT.halfLineZ), COURT.centreCircleR * ppm, Math.PI, 0);
  pc.stroke();

  // lane hash marks
  for (const side of [-1, 1]) {
    for (const d of [1.75, 2.6, 3.45, 4.3]) {
      const x0 = side * (COURT.keyWidth / 2);
      pc.beginPath();
      pc.moveTo(X(x0), Z(COURT.baselineZ + d));
      pc.lineTo(X(x0 + side * 0.15), Z(COURT.baselineZ + d));
      pc.stroke();
    }
  }

  // court name in the centre circle
  pc.save();
  pc.fillStyle = 'rgba(236, 232, 220, 0.9)';
  pc.font = `900 ${0.62 * ppm}px "Segoe UI", system-ui, sans-serif`;
  pc.textAlign = 'center';
  pc.textBaseline = 'middle';
  pc.fillText('MOONBALL', X(0), Z(COURT.halfLineZ - 0.75));
  pc.restore();

  // wear: knock holes out of the paint, more where players run (key, top of arc)
  pc.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 26000; i++) {
    const nearKey = rng() < 0.45;
    const x = nearKey ? rng.range(-3.5, 3.5) : rng.range(-half, half);
    const z = nearKey ? rng.range(COURT.baselineZ, ftZ + 2) : rng.range(-half, half);
    const r = (0.6 + rng() * 2.2) * (size / 2048);
    pc.fillStyle = `rgba(0,0,0,${0.25 + rng() * 0.6})`;
    pc.beginPath();
    pc.arc(X(x), Z(z), r, 0, Math.PI * 2);
    pc.fill();
  }
  pc.globalCompositeOperation = 'source-over';

  ctx.drawImage(p, 0, 0);

  // cracks and stains go over the paint (paint cracks with the asphalt)
  paintCracks(ctx, size, size, rng, 22, size / 2048);
  paintStains(ctx, size, size, rng, 14);

  // bump: luminance of the colour map (cracks are dark = low)
  const map = toTexture(c);
  const bump = toTexture(c, { srgb: false });

  // roughness: paint is a little smoother than bare asphalt
  const r = canvas(size / 2, size / 2);
  const rc = r.getContext('2d');
  rc.fillStyle = 'rgb(240,240,240)';
  rc.fillRect(0, 0, r.width, r.height);
  rc.globalAlpha = 0.55;
  rc.filter = 'invert(1) brightness(1.6)';
  rc.drawImage(p, 0, 0, r.width, r.height);
  rc.filter = 'none';
  const roughness = toTexture(r, { srgb: false });

  return { map, bump, roughness };
}

// ---------- chain-link fence ----------

export function makeChainLinkTexture() {
  const s = 128;
  const c = canvas(s, s);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(190, 196, 204, 1)';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  // diamonds: two diagonal families, wrapped so the tile repeats seamlessly
  for (const off of [-s, 0, s]) {
    ctx.beginPath();
    ctx.moveTo(off, 0);
    ctx.lineTo(off + s, s);
    ctx.moveTo(off + s, 0);
    ctx.lineTo(off, s);
    ctx.stroke();
  }
  return toTexture(c, { repeat: true });
}

// ---------- building windows ----------

export function makeWindowTextures() {
  const w = 512;
  const h = 1024;
  const cols = 12;
  const rows = 24;
  const rng = makeRng(99);
  const color = canvas(w, h);
  const cc = color.getContext('2d');
  const emis = canvas(w, h);
  const ec = emis.getContext('2d');

  cc.fillStyle = '#1b1d24';
  cc.fillRect(0, 0, w, h);
  ec.fillStyle = '#000';
  ec.fillRect(0, 0, w, h);

  const cw = w / cols;
  const rh = h / rows;
  const warm = ['#ffcf8a', '#ffd9a0', '#ffc070', '#fff0c8'];
  const cool = ['#bcd4ff', '#d8e6ff', '#9fc0ff'];
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = col * cw + cw * 0.22;
      const y = r * rh + rh * 0.25;
      const ww = cw * 0.56;
      const wh = rh * 0.5;
      const lit = rng() < 0.2;
      cc.fillStyle = lit ? '#3a3a3a' : '#0d0f14';
      cc.fillRect(x, y, ww, wh);
      if (lit) {
        const col2 = rng() < 0.75 ? rng.pick(warm) : rng.pick(cool);
        ec.globalAlpha = 0.45 + rng() * 0.55;
        ec.fillStyle = col2;
        ec.fillRect(x, y, ww, wh);
        // blinds / curtains
        if (rng() < 0.4) {
          ec.globalAlpha = 0.5;
          ec.fillStyle = '#000';
          ec.fillRect(x, y, ww, wh * rng.range(0.2, 0.7));
        }
        ec.globalAlpha = 1;
      }
    }
  }
  return {
    map: toTexture(color, { repeat: true }),
    emissive: toTexture(emis, { repeat: true }),
  };
}

// ---------- ball ----------

export function makeBallTexture() {
  const w = 1024;
  const h = 512;
  const rng = makeRng(5);
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c4561f';
  ctx.fillRect(0, 0, w, h);
  // pebble grain
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < w * h; i++) {
    const n = (rng() - 0.5) * 30;
    d[i * 4] += n;
    d[i * 4 + 1] += n * 0.6;
    d[i * 4 + 2] += n * 0.4;
  }
  ctx.putImageData(img, 0, 0);

  ctx.strokeStyle = '#141010';
  ctx.lineWidth = 7;
  // equator
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();
  // one meridian great circle (two vertical lines in equirect)
  for (const x of [w * 0.25, w * 0.75]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  // two curved seams: lens-shaped loops centred on opposite sides (x = 0 wraps to x = w)
  for (const cx of [0, w * 0.5, w]) {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let y = 0; y <= h; y += 4) {
        const lat = (y / h - 0.5) * Math.PI;
        const x = cx + side * w * 0.14 * Math.cos(lat);
        if (y === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  return toTexture(c);
}

// ---------- backboard ----------

export function makeBackboardTexture() {
  const w = 720;
  const h = 420;
  const rng = makeRng(11);
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e8e8e4';
  ctx.fillRect(0, 0, w, h);
  // grime
  for (let i = 0; i < 60; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 20 + rng() * 80;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(90,85,70,${0.03 + rng() * 0.07})`);
    g.addColorStop(1, 'rgba(90,85,70,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // ball marks
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = `rgba(60,40,30,${0.05 + rng() * 0.08})`;
    ctx.beginPath();
    ctx.arc(w * 0.5 + rng.range(-150, 150), h * 0.55 + rng.range(-90, 70), 18 + rng() * 10, 0, Math.PI * 2);
    ctx.fill();
  }
  // border and shooter's square
  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, w - 18, h - 18);
  ctx.strokeStyle = '#d4521c';
  ctx.lineWidth = 14;
  const sqW = w * (0.59 / 1.8);
  const sqH = h * (0.45 / 1.05);
  ctx.strokeRect((w - sqW) / 2, h - sqH - h * (0.15 / 1.05), sqW, sqH);
  return toTexture(c);
}

// ---------- glow sprite for lamp heads ----------

export function makeGlowTexture() {
  const s = 128;
  const c = canvas(s, s);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.15, 'rgba(255,240,210,0.8)');
  g.addColorStop(0.45, 'rgba(255,200,140,0.18)');
  g.addColorStop(1, 'rgba(255,200,140,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  return toTexture(c);
}
