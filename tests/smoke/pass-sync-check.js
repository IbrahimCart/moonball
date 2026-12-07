// Electron smoke script for passes to a moving receiver: 10 times a teammate passes to you while you
// sprint one way, and halfway through the pass you turn and sprint the other way. Counts catches.
// Opponents are parked far away so nobody else can touch the ball. Writes into #info.
// Run with STREETBALL_SMOKE_WAIT=19000.
(() => {
  const g = window.__streetball;
  g.startMode('3v3');
  const t = g.team;
  const inp = g.input;
  inp.active = true;
  const me = g.player;
  const mate = t.players.find((x) => x.team === 0 && !x.isYou);
  const meW = t.players.find((x) => x.isYou); // the team-game wrapper (has .team)
  let caught = 0;
  let tries = 0;
  let worst = 0;
  function trial() {
    if (tries >= 10) {
      inp.right = 0;
      document.getElementById('info').textContent = `caught ${caught}/${tries} passes while changing direction; farthest miss ${worst.toFixed(2)} m`;
      return;
    }
    tries++;
    t.players.forEach((x, i) => {
      x.p.hasBall = false;
      if (!x.isYou && x !== mate) x.p.placeAt(i % 2 ? 8.6 : -8.6, 8.4);
    });
    mate.p.placeAt(-4, 1, Math.PI / 2);
    me.placeAt(2, -1, 0);
    mate.p.hasBall = true;
    const dir = tries % 2 ? 1 : -1;
    inp.sprint = true;
    inp.right = dir; // camera-relative, roughly across the court
    let got = false;
    const watch = setInterval(() => (got = got || me.hasBall), 10);
    setTimeout(() => (mate.ai.passTo = meW), 250);
    setTimeout(() => (inp.right = -dir), 250 + 350); // turn around mid-flight
    setTimeout(() => {
      clearInterval(watch);
      if (got) caught++;
      else worst = Math.max(worst, Math.hypot(g.ball.p.x - me.pos.x, g.ball.p.z - me.pos.z));
      inp.right = 0;
      inp.sprint = false;
      setTimeout(trial, 200);
    }, 1500);
  }
  setTimeout(trial, 1300);
  return 1;
})();
