// Electron smoke script: jog, do a crossover, keep running, and report the top speed reached just
// after the move vs. normal jogging speed (4.6 m/s). Then the same with the stick let go during
// the move (no boost expected). Writes results into #info. Not a unit test.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true;
  const p = g.player;
  const log = [];
  const speed = () => Math.hypot(p.vel.x, p.vel.z);
  const watchPeak = (ms) =>
    new Promise((res) => {
      let peak = 0;
      const iv = setInterval(() => (peak = Math.max(peak, speed())), 10);
      setTimeout(() => {
        clearInterval(iv);
        res(peak);
      }, ms);
    });
  (async () => {
    p.placeAt(-6, 3, Math.PI / 2);
    inp.forward = 0;
    inp.right = 1;
    await new Promise((r) => setTimeout(r, 900));
    log.push(`jog ${speed().toFixed(2)} m/s`);
    inp.crossover = true;
    setTimeout(() => (inp.crossover = false), 30);
    await new Promise((r) => setTimeout(r, 600)); // the move (0.62 s)
    const peak = await watchPeak(500);
    log.push(`after crossover, still running: peak ${peak.toFixed(2)} m/s, boost=${p.boost.toFixed(2)}`);
    // second try: let go of the stick during the move
    p.placeAt(-6, 3, Math.PI / 2);
    await new Promise((r) => setTimeout(r, 900));
    inp.crossover = true;
    setTimeout(() => (inp.crossover = false), 30);
    inp.right = 0;
    await new Promise((r) => setTimeout(r, 700));
    log.push(`let go during the move: boost=${p.boost.toFixed(2)}`);
    document.getElementById('info').textContent = log.join('; ');
  })();
  return 1;
})();
