// Electron smoke script for reach steals: 12 times, one opponent passes to another right past you
// and you press steal while the ball goes by; then 12 times you press steal on a standing ball
// handler 0.8 m away. Counts tips and steals (team.counts). Everyone else is parked far away.
// Writes into #info. Run with STREETBALL_SMOKE_WAIT=36000.
(() => {
  const g = window.__streetball;
  g.startMode('3v3');
  const t = g.team;
  const inp = g.input;
  inp.active = true;
  const me = g.player;
  const opp = t.players.filter((x) => x.team === 1);
  const [A, B] = opp;
  const park = (except) =>
    t.players.forEach((x, i) => {
      if (!except.includes(x)) x.p.placeAt(i % 2 ? 8.6 : -8.6, 8.4);
    });
  const press = () => {
    inp.steal = true;
    setTimeout(() => (inp.steal = false), 30);
  };
  const res = { tips: 0, passTrials: 0, steals: 0, stealTrials: 0 };
  let i = 0;
  function passTrial() {
    if (i >= 12) return stealPhase();
    i++;
    t.players.forEach((x) => (x.p.hasBall = false));
    park([me, A, B]);
    A.p.placeAt(0, 3.2, 0);
    B.p.placeAt(0, -3.2, Math.PI);
    me.placeAt(0.25, 0, 0);
    A.p.hasBall = true;
    setTimeout(() => (A.ai.passTo = B), 120);
    setTimeout(press, 120 + 330);
    setTimeout(() => {
      res.passTrials++;
      passTrial();
    }, 1500);
  }
  let j = 0;
  function stealPhase() {
    if (j >= 12) return done();
    j++;
    t.players.forEach((x) => (x.p.hasBall = false));
    park([me, A]);
    A.p.placeAt(0, 1, 0);
    A.ai.think = 9;
    A.ai.action = 'clear';
    me.placeAt(0, 1.8, Math.PI);
    A.p.hasBall = true;
    setTimeout(press, 150);
    setTimeout(() => {
      res.stealTrials++;
      stealPhase();
    }, 1200);
  }
  function done() {
    document.getElementById('info').textContent = `pass tips ${t.counts.tips[0]}/${res.passTrials}; steals on a standing handler ${t.counts.steals[0]}/${res.stealTrials}; your reach timer now ${me.reach.toFixed(2)}`;
  }
  setTimeout(passTrial, 1300);
  return 1;
})();
