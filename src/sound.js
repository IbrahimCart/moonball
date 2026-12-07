// Sound effects, all made in code with Web Audio (no sound files).
// whistle(): a referee's pea whistle. A high tone (about 2.9 kHz) whose pitch and loudness flutter
// about 30 times a second (the pea rattling in the chamber), with a little breath noise on top.

export function makeSound() {
  let ctx = null;
  let master = null;
  let noiseBuf = null;

  function ready() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      // one second of white noise, reused for the breath
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  /** one blast starting at time t0, `len` seconds long */
  function blast(t0, len, loud) {
    const tone = ctx.createOscillator();
    tone.type = 'sine';
    tone.frequency.value = 2900;
    const over = ctx.createOscillator(); // a touch of the second harmonic for the shrill edge
    over.type = 'sine';
    over.frequency.value = 5800;
    const overGain = ctx.createGain();
    overGain.gain.value = 0.12;
    // the pea: pitch and loudness flutter
    const trill = ctx.createOscillator();
    trill.type = 'triangle';
    trill.frequency.value = 31;
    const trillPitch = ctx.createGain();
    trillPitch.gain.value = 170;
    trill.connect(trillPitch);
    trillPitch.connect(tone.frequency);
    trillPitch.connect(over.frequency);
    const amp = ctx.createGain(); // the blast's envelope
    amp.gain.value = 0;
    const trem = ctx.createGain(); // the flutter in loudness, after the envelope (silent when it is)
    trem.gain.value = 0.72;
    const flutter = ctx.createGain();
    flutter.gain.value = 0.28;
    trill.connect(flutter);
    flutter.connect(trem.gain);
    // breath
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 3000;
    band.Q.value = 2.5;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noise.connect(band);
    band.connect(noiseGain);
    noiseGain.connect(master);

    tone.connect(amp);
    over.connect(overGain);
    overGain.connect(amp);
    amp.connect(trem);
    trem.connect(master);

    const env = (param, peak) => {
      param.setValueAtTime(0, t0);
      param.linearRampToValueAtTime(peak, t0 + 0.025);
      param.setValueAtTime(peak, t0 + len - 0.06);
      param.linearRampToValueAtTime(0, t0 + len);
    };
    env(amp.gain, 0.55 * loud);
    env(noiseGain.gain, 0.08 * loud);
    // the pitch rises a little as the blast starts
    tone.frequency.setValueAtTime(2700, t0);
    tone.frequency.linearRampToValueAtTime(2900, t0 + 0.06);
    for (const n of [tone, over, trill, noise]) {
      n.start(t0);
      n.stop(t0 + len + 0.02);
    }
  }

  return {
    /** @param kind 'short' (one sharp blast) | 'long' (one long blast) | 'double' (two short ones) */
    whistle(kind = 'short') {
      if (!ready()) return;
      const t = ctx.currentTime + 0.01;
      if (kind === 'double') {
        blast(t, 0.16, 0.9);
        blast(t + 0.24, 0.32, 1);
      } else blast(t, kind === 'long' ? 0.75 : 0.42, 1);
    },
  };
}
