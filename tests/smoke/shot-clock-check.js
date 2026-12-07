// Electron smoke script for the shot clock: you hold the ball at the top and do nothing (everyone
// else is kept away). Reads the clock after 3 s, then waits for the violation. Writes into #info.
// Run with STREETBALL_SMOKE_WAIT=15000.
(() => {
  const g = window.__streetball;
  g.startMode('2v2'); // the 12 s half-court clock (3v3 is full court, 24 s)
  const t = g.team;
  g.input.active = true;
  const log = [];
  const clock = () => document.getElementById('shotclock').textContent;
  const park = setInterval(() => t.players.forEach((x, i) => !x.isYou && x.p.placeAt(i % 2 ? -6.5 : 6.5, -6)), 200);
  setTimeout(() => log.push(`after ~3 s of play: clock shows ${clock()} (game ${t.game.clock.toFixed(1)})`), 900 + 3000);
  let seen = false;
  const watch = setInterval(() => {
    if (!seen && /Shot clock violation/.test(document.querySelector('#teambox .pop').textContent)) {
      seen = true;
      log.push(`violation: "${document.querySelector('#teambox .pop').textContent}", offense=${t.game.offense}, clock reset to ${t.game.clock.toFixed(0)}`);
    }
  }, 20);
  setTimeout(() => {
    clearInterval(park);
    clearInterval(watch);
    if (!seen) log.push('no violation seen');
    document.getElementById('info').textContent = log.join('; ');
  }, 14200);
  return 1;
})();
