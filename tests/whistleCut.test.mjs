import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findBlast, cutWhistle } from '../src/sim/whistleCut.js';

// a stand-in recording: 0.1 s quiet, a 0.45 s 3 kHz blast, then a fading echo
const rate = 8000;
function fake() {
  const x = new Float32Array(Math.round(rate * 2));
  for (let i = 0; i < x.length; i++) {
    const t = i / rate;
    const s = Math.sin(2 * Math.PI * 3000 * t);
    if (t >= 0.1 && t < 0.55) x[i] = 0.5 * s;
    else if (t >= 0.55) x[i] = 0.5 * s * Math.exp(-(t - 0.55) * 8) * 0.05;
  }
  return x;
}

test('finds the blast in the recording', () => {
  const { start, end } = findBlast(fake(), rate);
  assert.ok(Math.abs(start / rate - 0.1) < 0.015, `start ${start / rate}`);
  assert.ok(Math.abs(end / rate - 0.55) < 0.015, `end ${end / rate}`);
});

test('cuts a short, a double and a long call', () => {
  const c = cutWhistle(fake(), rate);
  // seconds of blast: 10 ms windows louder than a third of the blast
  const loud = (x) => {
    const w = rate / 100;
    let n = 0;
    for (let i = 0; i + w <= x.length; i += w) {
      let e = 0;
      for (let j = i; j < i + w; j++) e += x[j] * x[j];
      if (Math.sqrt(e / w) > 0.12) n++;
    }
    return n / 100;
  };
  assert.ok(Math.abs(loud(c.short) - 0.45) < 0.05, `short ${loud(c.short)}`);
  assert.ok(loud(c.double) > loud(c.short) + 0.08, `double ${loud(c.double)}`);
  assert.ok(loud(c.long) > 0.8 && loud(c.long) < 1.1, `long ${loud(c.long)}`);
  for (const x of Object.values(c)) {
    assert.ok(Math.abs(x[x.length - 1]) < 1e-3, 'ends faded out');
    assert.ok(x.every((v) => Number.isFinite(v) && Math.abs(v) <= 1), 'no clipping');
  }
});
