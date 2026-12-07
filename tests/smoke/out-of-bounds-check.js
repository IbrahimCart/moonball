// Electron smoke script for out of bounds: (1) you dribble over the right sideline: their ball;
// (2) after the check, a loose ball rolls out over the baseline. Reads the game state and the
// message each time. Writes into #info. Run with STREETBALL_SMOKE_WAIT=9000.
(() => {
  const g = window.__streetball;
  g.startMode('3v3');
  const t = g.team;
  const inp = g.input;
  inp.active = true;
  const me = g.player;
  const log = [];
  const toast = () => document.getElementById('toast').textContent;
  setTimeout(() => {
    t.players.forEach((x, i) => {
      if (!x.isYou) x.p.placeAt(i % 2 ? -6 : -3, 6);
    });
    me.placeAt(6.6, 0, -Math.PI / 2);
    g.trackCamera([0, 9, 9]);
    // walk right (world +x) with the camera's yaw: easier to just teleport over the line
    setTimeout(() => me.placeAt(7.7, 0, -Math.PI / 2), 300);
    setTimeout(() => {
      log.push(`stepped out: offense=${t.game.offense} you have ball=${me.hasBall} outs=${t.counts.outs.join('/')} msg="${toast()}"`);
    }, 450);
    setTimeout(() => {
      // after the check: drop the ball loose and roll it over the baseline
      t.players.forEach((x) => (x.p.hasBall = false));
      g.ball.p = { x: 4, y: 0.3, z: -6.8 }; // an empty spot just inside the baseline
      g.ball.v = { x: 0, y: 0, z: -6 };
    }, 2900);
    setTimeout(() => {
      log.push(`ball rolled out: outs=${t.counts.outs.join('/')} msg="${toast()}"`);
      document.getElementById('info').textContent = log.join('; ');
    }, 3500);
  }, 1300);
  return 1;
})();
