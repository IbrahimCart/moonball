// Electron smoke script for contests: in a 3v3, you shoot (1) wide open, with everyone moved away,
// then (2) with the AI defender right in front of you with hands up. Reads the contest % banner
// each time. Also checks your own hands-up flag from the hands-up input. Writes into #info.
(() => {
  const g = window.__streetball;
  g.startMode('3v3');
  const t = g.team;
  const inp = g.input;
  inp.active = true;
  const log = [];
  const me = g.player;
  const banner = () => document.getElementById('contest').textContent;
  const others = t.players.filter((x) => !x.isYou);
  const park = () => others.forEach((x, i) => x.p.placeAt(-7 + i * 0.9, 6.5)); // everyone far away
  const shoot = (holdMs, after) => {
    inp.shootDown = true;
    setTimeout(() => (inp.shootDown = false), 30);
    setTimeout(() => (inp.shootUp = true), holdMs);
    setTimeout(() => (inp.shootUp = false), holdMs + 30);
    setTimeout(after, holdMs + 250);
  };
  setTimeout(() => {
    me.placeAt(0, 0, Math.PI);
    park();
    shoot(656, () => {
      log.push(`open: "${banner()}"`);
      // second shot: give the ball back, defender 0.7 m in front with hands up
      setTimeout(() => {
        for (const x of t.players) x.p.hasBall = false;
        me.hasBall = true;
        me.placeAt(0, 0, Math.PI);
        park();
        const d = t.players.find((x) => x.team === 1 && x.slot === 0);
        d.p.placeAt(0, -0.7, 0);
        d.p.handsUp = true;
        log.push(`defender handsUp before shot=${d.p.handsUp}`);
        shoot(656, () => {
          log.push(`guarded: "${banner()}"`);
          // you: hands up without the ball
          inp.handsUp = true;
          setTimeout(() => {
            log.push(`your handsUp flag=${me.handsUp} (hasBall=${me.hasBall})`);
            inp.handsUp = false;
            document.getElementById('info').textContent = log.join('; ');
          }, 300);
        });
      }, 3200); // after the re-check that follows a basket
    });
  }, 1300);
  return 1;
})();
