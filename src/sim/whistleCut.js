// The referee's whistle is a real recording (src/sounds/referee-whistle.wav: "Referee whistle blow,
// gymnasium" by SpliceSound on Freesound, CC0 public domain, freesound.org/s/218318). One blast of about
// 0.45 s followed by the gym's echo. This cuts the game's three calls from it (pure: samples in,
// samples out; Node tests in tests/whistleCut.test.mjs):
//   short  (a basket)                 the blast and its echo
//   double (out of bounds)            a quick chirp, then the full blast
//   long   (shot clock, end of game)  the steady middle held to about 0.9 s, then the echo

/** where the blast is: first and last sample within 20 dB of the loudest 10 ms */
export function findBlast(x, rate) {
  const win = Math.max(1, Math.round(rate * 0.01));
  const levels = [];
  for (let i = 0; i < x.length; i += win) {
    let s = 0;
    const end = Math.min(x.length, i + win);
    for (let j = i; j < end; j++) s += x[j] * x[j];
    levels.push(s / (end - i));
  }
  const top = Math.max(...levels);
  const on = levels.findIndex((l) => l > top / 100); // -20 dB
  let off = levels.length - 1;
  while (off > on && levels[off] < top / 100) off--;
  return { start: Math.max(0, on * win), end: Math.min(x.length, (off + 1) * win) };
}

const fadeOut = (x, n) => {
  for (let i = 0; i < n; i++) x[x.length - 1 - i] *= i / n;
  return x;
};

/** a copy of x[a..b) */
const cut = (x, a, b) => x.slice(Math.max(0, Math.round(a)), Math.min(x.length, Math.round(b)));

/** b appended to a with an equal-power crossfade of n samples */
function join(a, b, n) {
  n = Math.min(n, a.length, b.length);
  const out = new Float32Array(a.length + b.length - n);
  out.set(a.subarray(0, a.length - n), 0);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    out[a.length - n + i] = a[a.length - n + i] * Math.cos((t * Math.PI) / 2) + b[i] * Math.sin((t * Math.PI) / 2);
  }
  out.set(b.subarray(n), a.length);
  return out;
}

/**
 * @param x    mono samples of the recording
 * @param rate sample rate
 * @returns {short, double, long} mono samples for each call
 */
export function cutWhistle(x, rate) {
  const ms = (s) => Math.round(s * rate);
  const { start, end } = findBlast(x, rate);
  const a = Math.max(0, start - ms(0.01)); // just before the blast
  const tail = ms(1.0); // the gym's echo after the blast
  const short = fadeOut(cut(x, a, end + tail), ms(0.25));

  // a chirp: the first 0.14 s with a quick fade, a gap, then the full blast
  const chirp = fadeOut(cut(x, a, a + ms(0.14)), ms(0.03));
  const gap = new Float32Array(ms(0.08));
  const double = new Float32Array(chirp.length + gap.length + short.length);
  double.set(chirp, 0);
  double.set(short, chirp.length + gap.length);

  // hold the steady middle (the blast between 30% and 80% of its length) until about 0.9 s
  const m0 = start + (end - start) * 0.3;
  const m1 = start + (end - start) * 0.8;
  const xf = ms(0.04);
  let long = cut(x, a, m1);
  const mid = cut(x, m0, m1);
  while (long.length < ms(0.9) && mid.length > xf * 2) long = join(long, mid, xf);
  long = join(long, cut(x, m1, end + tail), xf);
  fadeOut(long, ms(0.25));
  return { short, double, long };
}
