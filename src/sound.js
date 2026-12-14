// Sound effects with Web Audio. The referee's whistle is a real recording (CC0, see sim/whistleCut.js),
// cut into its three calls when the sound starts; everything else (and a fallback whistle, if the
// recording can't be loaded) is made in code.
// whistle(): a referee's whistle: one clear high note (about 3 kHz) with a soft overtone an octave up,
// a slight wobble from the breath, a touch of breath noise, a small pitch jump as the blast starts and a
// sharp stop. (It used to be three close notes like a pealess whistle's chambers, but they beat against
// each other about 300 times a second, which sounded like a buzz: owner, 2026-12-13.)
// Loudness follows Settings > Gameplay > Sound volume.

import { cutWhistle } from './sim/whistleCut.js';

/** the recording, relative to the page (index.html) */
export const WHISTLE_FILE = './src/sounds/referee-whistle.wav';
/** the crowd murmur's level (slight: well under the whistle and the cheers) */
export const MURMUR_LEVEL = 0.08;
/** the recording's level in the game (its peak is about -4 dBFS; this puts it near the old whistle's -15) */
export const WHISTLE_LEVEL = 0.3;

/** Loads the recording and cuts it into AudioBuffers {short, double, long} for a context. */
export async function loadWhistleCalls(ctx, url = WHISTLE_FILE) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`whistle: ${res.status}`);
  const rec = await ctx.decodeAudioData(await res.arrayBuffer());
  const calls = cutWhistle(rec.getChannelData(0), rec.sampleRate);
  const out = {};
  for (const [k, x] of Object.entries(calls)) {
    const b = ctx.createBuffer(1, x.length, rec.sampleRate);
    b.copyToChannel(x, 0);
    out[k] = b;
  }
  return out;
}

/** the made-in-code fallback whistle: its notes (Hz) */
export const WHISTLE_TONES = Object.freeze([3000, 6000]); // the note and its octave (no beating)

/**
 * One blast into any audio context (a live one, or an OfflineAudioContext for checks).
 * @param ctx   AudioContext / OfflineAudioContext
 * @param out   node to connect to
 * @param t0    start time (s)
 * @param len   length (s)
 * @param loud  0..1
 * @param noiseBuf a buffer of white noise
 */
export function whistleBlast(ctx, out, t0, len, loud, noiseBuf) {
  const sum = ctx.createGain();
  sum.gain.value = 0;
  sum.connect(out);
  const nodes = [];
  WHISTLE_TONES.forEach((f, i) => {
    const o = ctx.createOscillator();
    o.type = 'sine';
    // the pitch starts a little low and jumps up as the breath builds, with a slight unsteady wobble
    o.frequency.setValueAtTime(f * 0.94, t0);
    o.frequency.exponentialRampToValueAtTime(f, t0 + 0.035);
    const wob = ctx.createOscillator();
    wob.frequency.value = 5.5; // (the same wobble on both, so they stay in tune)
    const wobGain = ctx.createGain();
    wobGain.gain.value = f * 0.003;
    wob.connect(wobGain);
    wobGain.connect(o.frequency);
    const g = ctx.createGain();
    g.gain.value = [1, 0.18][i];
    o.connect(g);
    g.connect(sum);
    nodes.push(o, wob);
  });
  // breath: noise around the whistle's pitch
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuf;
  noise.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 3000;
  band.Q.value = 1.2;
  const breath = ctx.createGain();
  breath.gain.value = 0.18;
  noise.connect(band);
  band.connect(breath);
  breath.connect(sum);
  nodes.push(noise);
  // envelope: a quick attack, held, and a sharp stop
  const peak = 0.11 * loud;
  sum.gain.setValueAtTime(0, t0);
  sum.gain.linearRampToValueAtTime(peak, t0 + 0.02);
  sum.gain.setValueAtTime(peak, t0 + len - 0.03);
  sum.gain.linearRampToValueAtTime(0, t0 + len);
  for (const n of nodes) {
    n.start(t0);
    n.stop(t0 + len + 0.02);
  }
}

/**
 * The crowd's murmur: a quiet, steady background of many people talking in the stands. Made in code:
 * a soft low rumble of noise, and eight "voices" (noise through a narrow filter at a vowel-like pitch
 * that drifts slowly) that swell and fade at speaking rhythm (3-5 times a second), each on its own
 * timing, so it sounds like chatter rather than a hiss. The whole thing breathes very slowly.
 * @param ctx  AudioContext / OfflineAudioContext
 * @param out  node to connect to
 * @returns {gain, stop()}: the murmur's own level (0..1 by ramping gain.gain) and a way to end it
 */
export function crowdMurmur(ctx, out) {
  // 4 s of noise, so the loop doesn't repeat audibly
  const len = ctx.sampleRate * 4;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const level = ctx.createGain();
  level.gain.value = 0;
  level.connect(out);
  const nodes = [];
  const noise = (offset) => {
    const n = ctx.createBufferSource();
    n.buffer = buf;
    n.loop = true;
    nodes.push([n, offset]);
    return n;
  };
  const lfo = (freq, depth, target, phase = 0) => {
    const o = ctx.createOscillator();
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = depth;
    o.connect(g);
    g.connect(target);
    nodes.push([o, phase]);
  };
  // the slow swell of the whole crowd
  const swell = ctx.createGain();
  swell.gain.value = 1;
  swell.connect(level);
  lfo(0.07, 0.18, swell.gain);
  // a low rumble: the room full of people
  const rumble = noise(0);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 900;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 150;
  const rg = ctx.createGain();
  rg.gain.value = 0.35;
  rumble.connect(lp);
  lp.connect(hp);
  hp.connect(rg);
  rg.connect(swell);
  // chatter: voices at vowel-like pitches, each talking at its own rhythm
  for (let i = 0; i < 8; i++) {
    const v = noise((i * 0.47) % 4);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 320 + ((i * 137) % 600);
    f.Q.value = 5;
    lfo(0.2 + (i % 4) * 0.13, 120, f.frequency, i); // the vowel drifts
    const g = ctx.createGain();
    g.gain.value = 0.55;
    lfo(3 + ((i * 0.61) % 2), 0.5, g.gain, i * 0.3); // syllables
    v.connect(f);
    f.connect(g);
    g.connect(swell);
  }
  const t0 = ctx.currentTime;
  for (const [n, offset] of nodes) {
    if (n.buffer) n.start(t0, offset);
    else n.start(t0 + offset * 0.01);
  }
  return {
    gain: level.gain,
    stop(at = ctx.currentTime) {
      for (const [n] of nodes) n.stop(at);
    },
  };
}

/** one second of white noise for a context */
export function noiseBuffer(ctx) {
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

/** blasts per kind: [start, length] in seconds */
export const WHISTLE_KINDS = Object.freeze({
  short: [[0, 0.32]], // a basket
  double: [[0, 0.14], [0.22, 0.3]], // out of bounds
  long: [[0, 0.85]], // shot clock violation, end of the game
});

/** @param o.volume () => 0..1 (Settings > Gameplay > Sound volume) */
export function makeSound({ volume = () => 0.8 } = {}) {
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let calls = null; // the recording's calls, once loaded
  let murmur = null; // the crowd's background murmur, once started
  let murmurOn = false;

  function ready() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.connect(ctx.destination);
      noiseBuf = noiseBuffer(ctx);
      loadWhistleCalls(ctx)
        .then((c) => (calls = c))
        .catch((e) => console.warn(`[sound] using the made-in-code whistle: ${e.message}`));
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  /** A crowd cheer: a roar of noise that swells and fades, with a few rising "woo"s on top. */
  function cheer(t) {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1100;
    band.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.25);
    g.gain.setValueAtTime(0.09, t + 0.9);
    g.gain.linearRampToValueAtTime(0, t + 2.2);
    noise.connect(band);
    band.connect(g);
    g.connect(master);
    noise.start(t);
    noise.stop(t + 2.3);
    for (let i = 0; i < 6; i++) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      const f0 = 500 + Math.random() * 400;
      const t0 = t + Math.random() * 0.5;
      o.frequency.setValueAtTime(f0, t0);
      o.frequency.linearRampToValueAtTime(f0 * 1.5, t0 + 0.4);
      o.frequency.linearRampToValueAtTime(f0 * 1.2, t0 + 1.1);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0, t0);
      og.gain.linearRampToValueAtTime(0.012, t0 + 0.1);
      og.gain.linearRampToValueAtTime(0, t0 + 1.1);
      o.connect(og);
      og.connect(master);
      o.start(t0);
      o.stop(t0 + 1.2);
    }
  }

  /** A crowd boo: many low voices on an "oo" sound (soft triangle waves, filtered: no buzz). */
  function boo(t) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    lp.Q.value = 0.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.06, t + 0.35);
    g.gain.setValueAtTime(0.06, t + 1.1);
    g.gain.linearRampToValueAtTime(0, t + 1.8);
    lp.connect(g);
    g.connect(master);
    for (let i = 0; i < 9; i++) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      const f = 95 + Math.random() * 80;
      o.frequency.setValueAtTime(f * 1.05, t);
      o.frequency.linearRampToValueAtTime(f * 0.92, t + 1.8);
      o.connect(lp);
      o.start(t + Math.random() * 0.15);
      o.stop(t + 1.9);
    }
  }

  return {
    /**
     * The crowd's background murmur, slight: on while a game is on screen, off in menus. Call every
     * frame; it only changes when on/off or the volume changes (and fades in and out).
     */
    murmur(on) {
      const v = Math.max(0, Math.min(1, volume()));
      const want = Boolean(on) && v > 0;
      if (want === murmurOn && (!murmur || master.gain.value === v)) return;
      if (want && !ready()) return;
      if (!ctx) return;
      murmurOn = want;
      master.gain.value = v;
      if (want && !murmur) murmur = crowdMurmur(ctx, master);
      if (murmur) {
        const t = ctx.currentTime;
        murmur.gain.cancelScheduledValues(t);
        murmur.gain.setValueAtTime(murmur.gain.value, t);
        murmur.gain.linearRampToValueAtTime(want ? MURMUR_LEVEL : 0, t + (want ? 1.5 : 0.6));
      }
    },
    /** the crowd: 'cheer' | 'boo' (null: nothing) */
    crowd(kind) {
      const v = Math.max(0, Math.min(1, volume()));
      if (!kind || v <= 0 || !ready()) return;
      master.gain.value = v;
      if (kind === 'cheer') cheer(ctx.currentTime + 0.05);
      else boo(ctx.currentTime + 0.05);
    },
    /** @param kind 'short' (a basket) | 'double' (out of bounds) | 'long' (shot clock, end of game) */
    whistle(kind = 'short') {
      const v = Math.max(0, Math.min(1, volume()));
      if (v <= 0 || !ready()) return;
      master.gain.value = v;
      const t = ctx.currentTime + 0.01;
      const rec = calls?.[kind] || calls?.short;
      if (rec) {
        const src = ctx.createBufferSource();
        src.buffer = rec;
        const g = ctx.createGain();
        g.gain.value = WHISTLE_LEVEL;
        src.connect(g);
        g.connect(master);
        src.start(t);
        return;
      }
      for (const [at, len] of WHISTLE_KINDS[kind] || WHISTLE_KINDS.short) whistleBlast(ctx, master, t + at, len, 1, noiseBuf);
    },
  };
}
