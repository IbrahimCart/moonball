// Electron smoke script for who looks where in team games: 2v2, let the AI play for a few seconds,
// then sample every player standing still (speed < 0.6) for a second. Expected: the ball handler
// faces the rim, defenders face their man, offensive players without the ball face the ball. #info
// gets the average and worst error per group in degrees. Run with STREETBALL_SMOKE_WAIT=9000.
(() => {
  const g = window.__streetball;
  g.input.active = true;
  g.startMode('2v2', 0);
  const groups = { handler: [], defense: [], offBall: [] };
  const ang = (p, t) => {
    const want = Math.atan2(t.x - p.pos.x, t.z - p.pos.z);
    const d = Math.atan2(Math.sin(want - p.facing), Math.cos(want - p.facing));
    return Math.abs(d) * (180 / Math.PI);
  };
  setTimeout(() => {
    const t = g.team;
    const sample = setInterval(() => {
      const holder = t.players.find((x) => x.p.hasBall);
      if (!holder || t.dead) return;
      for (const pl of t.players) {
        const sp = Math.hypot(pl.p.vel.x, pl.p.vel.z);
        if (sp > 0.6 || pl.p.move || pl.p.charging || pl.p.boxOut) continue;
        if (pl === holder) groups.handler.push(ang(pl.p, { x: 0, z: -5.425 }));
        else if (pl.team !== t.game.offense) {
          const man = t.players.find((x) => x.team !== pl.team && x.slot === pl.slot);
          groups.defense.push(ang(pl.p, man.p.pos));
        } else groups.offBall.push(ang(pl.p, holder.p.pos));
      }
    }, 100);
    setTimeout(() => {
      clearInterval(sample);
      const sum = (a) => (a.length ? `${a.length} samples, avg ${(a.reduce((s, x) => s + x, 0) / a.length).toFixed(0)}°, worst ${Math.max(...a).toFixed(0)}°` : 'no samples');
      document.getElementById('info').textContent = `handler→rim: ${sum(groups.handler)}; defense→man: ${sum(groups.defense)}; off-ball→ball: ${sum(groups.offBall)}`;
    }, 6500);
  }, 1500);
  return 1;
})();
