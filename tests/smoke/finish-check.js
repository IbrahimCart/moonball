// Electron smoke script for layups and dunks: as the Center (dunk 92), run at the rim and press
// shoot 4 times; then as the Point Guard (dunk 40) 4 times. Everyone else is parked far away, so
// the contest is 0. Records the finish kind, make chance, whether it went through, and the jump.
// Writes into #info. Run with STREETBALL_SMOKE_WAIT=58000.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true;
  const me = g.player;
  const out = [];
  let park = null;
  function start(role) {
    g.startMode('3v3', role);
    clearInterval(park);
    park = setInterval(() => g.team.players.forEach((x, i) => !x.isYou && x.p.placeAt(i % 2 ? 6.5 : -6.5, 5.5)), 100);
  }
  function attempt(label, x, done) {
    const t = g.team;
    t.game.clock = 12;
    t.game.offense = 0; // our ball (on a full court the follow camera faces the hoop of the team with the ball)
    t.players.forEach((p) => (p.p.hasBall = false));
    me.placeAt(x, -1.6, Math.PI);
    me.hasBall = true;
    me.lastShot = null;
    g.ball.scored = false;
    let wentIn = false;
    const before = t.game.score[0];
    let maxJump = 0;
    let rec = null;
    // (let the follow camera swing round behind you first: after a basket on a full court it faced
    // the other hoop, and the run is camera-relative)
    setTimeout(() => {
    me.placeAt(x, -1.6, Math.PI);
    inp.forward = 1; // run at the rim (follow camera: forward = toward the hoop)
    setTimeout(() => {
      inp.shootDown = true;
      requestAnimationFrame(() => requestAnimationFrame(() => (inp.shootDown = false)));
      const poll = () => {
        maxJump = Math.max(maxJump, me.jump);
        if (g.ball.scored) wentIn = true;
        if (!rec && me.lastShot && !me.hasBall) rec = { ...me.lastShot, ballY: g.ball.p.y };
        if (rec && me.jump === 0 && !me.finish) {
          inp.forward = 0;
          const watch = setInterval(() => g.ball.scored && (wentIn = true), 16);
          setTimeout(() => {
            clearInterval(watch);
            out.push(`${label}: ${rec.kind || 'jumper'} ${rec.grade} (chance ${Math.round((rec.chance || 0) * 100)}%), in=${wentIn} (+${t.game.score[0] - before}), jump ${maxJump.toFixed(2)} m, ball at ${rec.ballY.toFixed(2)} m`);
            setTimeout(done, 2200); // let the re-check after a basket finish
          }, 1300);
          return;
        }
        requestAnimationFrame(poll);
      };
      requestAnimationFrame(poll);
    }, 450);
    }, 1200);
  }
  const plan = [];
  for (let i = 0; i < 4; i++) plan.push(['C', 2, [-0.6, 0.4, 0, 0.8][i]]);
  for (let i = 0; i < 4; i++) plan.push(['PG', 0, [-0.6, 0.4, 0, 0.8][i]]);
  let k = 0;
  let role = -1;
  function next() {
    if (k >= plan.length) {
      clearInterval(park);
      document.getElementById('info').textContent = out.join('; ');
      return;
    }
    const [label, r, x] = plan[k++];
    if (r !== role) {
      role = r;
      start(r);
      setTimeout(() => attempt(label, x, next), 1500);
    } else attempt(label, x, next);
  }
  setTimeout(next, 500);
  return 1;
})();
