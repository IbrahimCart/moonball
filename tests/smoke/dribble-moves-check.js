// Electron smoke script: do a crossover, then a behind-the-back, and report which hand holds the
// ball after each one (and that the ball never left the player). Result is written into #info,
// which the smoke runner prints. Not a unit test.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true;
  g.player.placeAt(0, 2.5);
  const log = [`start hand=${g.player.hand}`];
  let maxDist = 0;
  const watch = setInterval(() => {
    const d = Math.hypot(g.ball.p.x - g.player.pos.x, g.ball.p.z - g.player.pos.z);
    maxDist = Math.max(maxDist, d);
  }, 10);
  const tap = (key) => {
    inp[key] = true;
    requestAnimationFrame(() => requestAnimationFrame(() => (inp[key] = false)));
  };
  setTimeout(() => tap('crossover'), 200);
  setTimeout(() => log.push(`after crossover hand=${g.player.hand}`), 1000);
  setTimeout(() => tap('behindBack'), 1100);
  setTimeout(() => log.push(`after behind-back hand=${g.player.hand}`), 1850);
  setTimeout(() => {
    clearInterval(watch);
    log.push(`hasBall=${g.player.hasBall} maxBallDist=${maxDist.toFixed(2)}m`);
    // stop the HUD from overwriting it before the runner reads it
    const info = document.getElementById('info');
    info.textContent = log.join('; ');
  }, 2000);
  return 1;
})();
