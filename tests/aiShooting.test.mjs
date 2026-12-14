import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiGreenChance, aiReleaseMeter, DIFFICULTY } from '../src/sim/teamAI.js';
import { gradeRelease } from '../src/sim/shooting.js';
import { greenScale } from '../src/sim/roles.js';

// a seeded random, so the rates are the same every run
function rngOf(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** green rate of the AI release, with the frame it actually lets go on (up to one frame late) */
function greenRate(rating, contest, difficulty, n = 20000) {
  const rng = rngOf(rating * 7 + Math.round(contest * 100) + Math.round(difficulty * 10));
  const frame = 0.0208; // 60 fps, 0.8 s meter
  let g = 0;
  for (let i = 0; i < n; i++) {
    const m = aiReleaseMeter({ rating, contest, greenScale: greenScale(rating), difficulty, frame }, rng) + rng() * frame;
    if (gradeRelease(m, contest, greenScale(rating)).grade === 'perfect') g++;
  }
  return g / n;
}

test('AI greens follow the rating (Normal, open): far from always', () => {
  const r77 = greenRate(77, 0, 1);
  const r92 = greenRate(92, 0, 1);
  assert.ok(Math.abs(r77 - aiGreenChance(77)) < 0.02, `77: ${r77}`);
  assert.ok(Math.abs(r92 - aiGreenChance(92)) < 0.02, `92: ${r92}`);
  assert.ok(r92 > r77 + 0.1, 'better shooters green more');
  assert.ok(r92 < 0.6, `a great shooter still misses most of the time open: ${r92}`);
});

test('a contest and the difficulty change it', () => {
  assert.ok(greenRate(90, 0.6, 1) < greenRate(90, 0, 1) * 0.65, 'contested');
  const easy = greenRate(90, 0, DIFFICULTY.easy);
  const normal = greenRate(90, 0, DIFFICULTY.normal);
  const hard = greenRate(90, 0, DIFFICULTY.hard);
  assert.ok(easy < normal && normal < hard, `${easy} ${normal} ${hard}`);
});

test('misses land outside the green, both early and late, and stay on the meter', () => {
  const rng = rngOf(5);
  let early = 0;
  let late = 0;
  for (let i = 0; i < 4000; i++) {
    const m = aiReleaseMeter({ rating: 60, contest: 0.9 }, rng);
    assert.ok(m >= 0.3 && m < 1.2);
    const { grade, error } = gradeRelease(m, 0.9);
    if (grade !== 'perfect' && error < 0) early++;
    if (grade !== 'perfect' && error > 0) late++;
  }
  assert.ok(early > 500 && late > 500, `${early} ${late}`);
});
