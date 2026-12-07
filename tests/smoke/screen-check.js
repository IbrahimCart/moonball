// Electron smoke script for screens: 3v3 as the Center. Our AI Point Guard has the ball at the top,
// their PG guards him, everyone else is parked. You stand right beside the defender; with the
// screen held (trial 1) the PG comes off it and the defender runs into you; without it (trial 2)
// the defender just follows. Records the handler-defender gap after 1.2 s, whether the defender got
// hung up, and whether you held your spot. Ends with a screenshot of the screen.
// Run with STREETBALL_SMOKE_WAIT=9000.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true;
  g.startMode('3v3', 2);
  const me = g.player;
  const res = [];
  let park = null;
  function trial(withScreen, done) {
    const t = g.team;
    const pg = t.players.find((x) => x.team === 0 && x.slot === 0);
    const def = t.players.find((x) => x.team === 1 && x.slot === 0);
    clearInterval(park);
    park = setInterval(() => t.players.forEach((x, i) => x !== pg && x !== def && !x.isYou && x.p.placeAt(i % 2 ? 6.5 : -6.5, 6)), 50);
    t.players.forEach((x) => (x.p.hasBall = false));
    Object.assign(t.game, { offense: 0, needsClear: false, clock: 24 });
    pg.p.placeAt(0, 2.6, Math.PI);
    pg.p.hasBall = true;
    def.p.placeAt(0, 1.75, 0);
    def.p.screenedT = 0; // (left over from the last trial)
    def.ai.stealCd = 99;
    me.placeAt(0.72, 1.75, Math.PI / 2);
    inp.screen = withScreen;
    let hung = false;
    const spot = { x: me.pos.x, z: me.pos.z };
    const keep = setInterval(() => {
      pg.ai.action = 'drive';
      pg.ai.think = 9;
      def.ai.stealCd = 99;
      if (def.p.screenedT > 0) hung = true;
    }, 16);
    setTimeout(() => {
      clearInterval(keep);
      const gap = Math.hypot(pg.p.pos.x - def.p.pos.x, pg.p.pos.z - def.p.pos.z);
      const moved = Math.hypot(me.pos.x - spot.x, me.pos.z - spot.z);
      res.push(`${withScreen ? 'screen' : 'no screen'}: gap ${gap.toFixed(2)} m, defender hung up=${hung}, you moved ${moved.toFixed(2)} m`);
      done();
    }, 1200);
  }
  setTimeout(() => {
    trial(true, () =>
      setTimeout(
        () =>
          trial(false, () => {
            // screenshot of the screen: set it again and hold the pose
            const t = g.team;
            const pg = t.players.find((x) => x.team === 0 && x.slot === 0);
            t.players.forEach((x) => (x.p.hasBall = false));
            pg.p.placeAt(-1.5, 3.5, Math.PI);
            pg.p.hasBall = true;
            setInterval(() => {
              pg.p.placeAt(-1.5, 3.5, Math.PI);
              pg.ai.think = 9;
              pg.ai.action = 'none';
            }, 16);
            me.placeAt(0, 2, Math.PI / 2);
            inp.screen = true;
            g.trackCamera([2.2, 1.4, 2.4]);
            document.getElementById('info').textContent = res.join('; ');
          }),
        600
      )
    );
  }, 1500);
  return 1;
})();
