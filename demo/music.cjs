// Background music for the demo video, made in code (no downloaded music): a slow, quiet lo-fi loop:
// a warm chord pad (Am - F - C - G), a soft bass, a muffled kick and light hi-hats at 84 BPM.
// makeMusic(file, seconds) writes a 16-bit stereo WAV. Run directly to put the music under an existing
// video: node demo/music.cjs  (adds it to demo/moonball-demo.mp4 in place).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const RATE = 44100;
const BPM = 84;
const BEAT = 60 / BPM;
const midi = (n) => 440 * 2 ** ((n - 69) / 12);
// one chord per bar (4 beats): Am7, Fmaj7, Cmaj7, G6
const CHORDS = [
  [57, 60, 64, 67],
  [53, 57, 60, 64],
  [48, 55, 59, 64],
  [55, 59, 62, 64],
];
const BASS = [45, 41, 36, 43];

function makeMusic(file, seconds) {
  const n = Math.floor(seconds * RATE);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const bar = BEAT * 4;
  // pad: each chord note as two slightly detuned soft tones, swelling in and out over its bar
  for (let b = 0; b * bar < seconds; b++) {
    const t0 = b * bar;
    CHORDS[b % 4].forEach((note, k) => {
      const f = midi(note);
      for (let i = Math.floor(t0 * RATE); i < Math.min(n, Math.floor((t0 + bar + 0.6) * RATE)); i++) {
        const t = i / RATE - t0;
        const env = Math.min(1, t / 0.8) * Math.max(0, Math.min(1, (bar + 0.6 - t) / 1.0));
        const ph = 2 * Math.PI * f * t;
        const v = (Math.sin(ph * 1.003) + Math.sin(ph * 0.997) + 0.25 * Math.sin(ph * 2)) * env * 0.05;
        const pan = (k - 1.5) * 0.25;
        L[i] += v * (1 - pan);
        R[i] += v * (1 + pan);
      }
    });
    // bass: a round note on beats 1 and 3
    for (const beat of [0, 2]) {
      const s = t0 + beat * BEAT;
      const f = midi(BASS[b % 4]);
      for (let i = Math.floor(s * RATE); i < Math.min(n, Math.floor((s + BEAT * 1.8) * RATE)); i++) {
        const t = i / RATE - s;
        const v = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 1.6) * Math.min(1, t / 0.01) * 0.22;
        L[i] += v;
        R[i] += v;
      }
    }
  }
  // drums: muffled kick on 1 and 3, a soft snap on 2 and 4, hi-hats on the off-beats
  for (let k = 0; k * BEAT < seconds; k++) {
    const s = k * BEAT;
    const beatInBar = k % 4;
    if (beatInBar === 0 || beatInBar === 2) {
      for (let i = Math.floor(s * RATE); i < Math.min(n, Math.floor((s + 0.35) * RATE)); i++) {
        const t = i / RATE - s;
        const v = Math.sin(2 * Math.PI * (48 + 60 * Math.exp(-t * 30)) * t) * Math.exp(-t * 9) * 0.35;
        L[i] += v;
        R[i] += v;
      }
    } else {
      let lp = 0;
      for (let i = Math.floor(s * RATE); i < Math.min(n, Math.floor((s + 0.18) * RATE)); i++) {
        const t = i / RATE - s;
        lp += (rnd() - lp) * 0.35;
        const v = lp * Math.exp(-t * 22) * 0.12;
        L[i] += v;
        R[i] += v;
      }
    }
    const h = s + BEAT / 2;
    let prev = 0;
    for (let i = Math.floor(h * RATE); i < Math.min(n, Math.floor((h + 0.05) * RATE)); i++) {
      const t = i / RATE - h;
      const w = rnd();
      const v = (w - prev) * Math.exp(-t * 70) * 0.05;
      prev = w;
      L[i] += v * 0.8;
      R[i] += v * 1.2;
    }
  }
  // fade in and out, normalise to a peak of -3 dBFS (the mix sets the final level)
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const g = Math.min(1, t / 2) * Math.min(1, (seconds - t) / 3);
    L[i] *= g;
    R[i] *= g;
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  const gain = 0.7 / peak;
  const out = Buffer.alloc(44 + n * 4);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + n * 4, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(2, 22);
  out.writeUInt32LE(RATE, 24);
  out.writeUInt32LE(RATE * 4, 28);
  out.writeUInt16LE(4, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * gain)) * 32767), 44 + i * 4);
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * gain)) * 32767), 46 + i * 4);
  }
  fs.writeFileSync(file, out);
}

/** puts the music under a video (quiet: -14 dB), replacing any audio it had */
function addMusic(video, seconds) {
  const wav = path.join(path.dirname(video), 'music.wav');
  const tmp = video.replace(/\.mp4$/, '.music.mp4');
  makeMusic(wav, seconds);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', video, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', 'volume=-14dB', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', tmp]);
  fs.unlinkSync(wav);
  fs.renameSync(tmp, video);
}

module.exports = { makeMusic, addMusic };

if (require.main === module) {
  const video = path.join(__dirname, 'moonball-demo.mp4');
  const len = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video]).toString());
  addMusic(video, len);
  console.log(`[music] added to ${video} (${len.toFixed(1)} s)`);
}
