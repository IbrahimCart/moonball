// Electron smoke script for "green = bucket": 5 open jumpers and 5 with a hands-up defender in your
// face, each released on the frame the meter (as drawn) reaches the middle of the green. Every one
// should grade perfect and go in. Also reads the green zone's drawn height while contested.
// Writes into #info. Run with STREETBALL_SMOKE_WAIT=56000.
(() => {
  const g = window.__streetball;
  g.startMode('3v3');
  const t = g.team;
  const inp = g.input;
  inp.active = true;
  const me = g.player;
  const res = { open: [0, 0], guarded: [0, 0], grades: [], zone: { open: '', guarded: '' } };
  const zoneH = () => document.querySelector('#meter .zone').style.height;
  const SWEET = 0.82;
  const progress = (m) => (document.getElementById('info').textContent = `[${n}] ${m}`);
  function shot(guarded, done) {
    // hand you the ball at the left elbow, park everyone else (or one defender in your face)
    t.players.forEach((x, i) => {
      x.p.hasBall = false;
      if (!x.isYou) x.p.placeAt(i % 2 ? 8.6 : -8.6, 8.4);
    });
    me.placeAt(-2.4, -2.2, Math.PI);
    me.hasBall = true;
    const d = t.players.find((x) => x.team === 1 && x.slot === 0);
    if (guarded) d.p.placeAt(-2.4, -2.95, 0);
    d.ai.stealCd = guarded ? 99 : 0; // this check is about shooting, not steals
    const before = t.game.score[0];
    setTimeout(() => {
      inp.shootDown = true;
      requestAnimationFrame(() => requestAnimationFrame(() => (inp.shootDown = false)));
      progress(`shot started, hasBall=${me.hasBall} charging=${me.charging}`);
      const poll = () => {
        if (guarded) d.ai.stealCd = 99;
        if (guarded) d.p.placeAt(-2.4, -2.95, 0); // keep him in your face, hands up (AI raises them on a shooter)
        const m = me.meter();
        if (m != null && m >= SWEET) {
          res.zone[guarded ? 'guarded' : 'open'] = zoneH();
          inp.shootUp = true;
          requestAnimationFrame(() => requestAnimationFrame(() => (inp.shootUp = false)));
          setTimeout(() => {
            const k = guarded ? 'guarded' : 'open';
            res[k][1]++;
            res.grades.push(`${me.lastShot?.grade}@${Math.round((me.lastShot?.contest || 0) * 100)}%`);
            if (g.ball.scored) res[k][0]++; // through the hoop (the team rules may not count it: possession)
            setTimeout(done, 2400);
          }, 1700);
          // (then wait out the re-check at the top that follows a basket before the next shot)
          return;
        }
        requestAnimationFrame(poll);
      };
      requestAnimationFrame(poll);
    }, 400);
  }
  let n = 0;
  function next() {
    if (n >= 10) {
      document.getElementById('info').textContent = `open made ${res.open[0]}/${res.open[1]} (green drawn ${res.zone.open}); guarded made ${res.guarded[0]}/${res.guarded[1]} (green drawn ${res.zone.guarded}); grades ${res.grades.join(' ')}`;
      return;
    }
    const guarded = n >= 5;
    n++;
    shot(guarded, next);
  }
  setTimeout(next, 1300);
  return 1;
})();
