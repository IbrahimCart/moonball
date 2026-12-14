// Electron smoke script for the whistle: renders each kind offline (no speakers needed) at full and at
// the default volume and reports its length, peak and loudness (RMS) in dBFS, and the strongest
// frequency. #info gets the numbers. Run with STREETBALL_SMOKE_WAIT=2500.
(async () => {
  const { whistleBlast, noiseBuffer, WHISTLE_KINDS } = await import('./src/sound.js');
  const out = [];
  for (const kind of Object.keys(WHISTLE_KINDS)) {
    const rate = 44100;
    const ctx = new OfflineAudioContext(1, rate * 1.2, rate);
    const buf = noiseBuffer(ctx);
    const gain = ctx.createGain();
    gain.gain.value = 0.8; // the default Sound volume
    gain.connect(ctx.destination);
    for (const [at, len] of WHISTLE_KINDS[kind]) whistleBlast(ctx, gain, 0.01 + at, len, 1, buf);
    const data = (await ctx.startRendering()).getChannelData(0);
    let peak = 0;
    let sum = 0;
    let n = 0;
    for (const v of data) {
      peak = Math.max(peak, Math.abs(v));
      if (Math.abs(v) > 1e-4) {
        sum += v * v;
        n++;
      }
    }
    // strongest frequency in a 4096-sample window in the middle of the first blast (plain DFT, 100 Hz steps)
    const start = Math.round(0.08 * rate);
    let best = 0;
    let bestF = 0;
    for (let f = 1500; f <= 5000; f += 50) {
      let re = 0;
      let im = 0;
      for (let i = 0; i < 4096; i++) {
        const a = (2 * Math.PI * f * i) / rate;
        re += data[start + i] * Math.cos(a);
        im -= data[start + i] * Math.sin(a);
      }
      const m = Math.hypot(re, im);
      if (m > best) {
        best = m;
        bestF = f;
      }
    }
    const db = (x) => (20 * Math.log10(x)).toFixed(1);
    out.push(`${kind}: ${(n / rate).toFixed(2)} s sounding, peak ${db(peak)} dBFS, loudness ${db(Math.sqrt(sum / Math.max(1, n)))} dBFS, strongest ${bestF} Hz`);
  }
  document.getElementById('info').textContent = out.join('; ');
})();
1;
