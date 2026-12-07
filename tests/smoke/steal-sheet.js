// Electron smoke script: frames of a steal reach (lunge + swipe) from the side, then a wide shot of
// the other defenders playing the passing lanes. 3v3; their PG holds the ball standing still (kept in
// place), you face him 1.2 m away and press steal. 8 frames ~55 ms apart fill the top two rows; the
// bottom half is one wide frame 1.5 s later with you parked, so the AI defenders deny their men.
// #info: reach progress per frame and each AI defender's deny side. Run with STREETBALL_SMOKE_WAIT=4800.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true;
  g.startMode('3v3', 0);
  const me = g.player;
  const game = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  const sheet = document.createElement('canvas');
  sheet.width = game.width;
  sheet.height = game.height;
  Object.assign(sheet.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', zIndex: 50, background: '#000' });
  const ctx = sheet.getContext('2d');
  const cw = sheet.width / 4;
  const ch = sheet.height / 4;
  const notes = [];
  setTimeout(() => {
    const t = g.team;
    t.game.offense = 1;
    const pg = t.players.find((x) => x.team === 1 && x.slot === 0);
    t.players.forEach((x) => (x.p.hasBall = false));
    pg.p.hasBall = true;
    pg.ai.passTo = null;
    let hold = setInterval(() => {
      pg.p.placeAt(0, 1.5, 0);
      pg.ai.think = 9;
      pg.ai.action = 'none';
      t.game.clock = 24;
    }, 16);
    me.placeAt(0, 0.3, 0);
    me.stealCd = 0;
    t.players.find((x) => x.isYou).ai.stealCd = 0;
    g.trackCamera([3.2, 1.3, 0.6]);
    setTimeout(() => {
      inp.steal = true;
      requestAnimationFrame(() => requestAnimationFrame(() => (inp.steal = false)));
      let n = 0;
      const grab = () =>
        requestAnimationFrame(() => {
          const i = n++;
          ctx.drawImage(game, game.width * 0.3, 0, game.width * 0.4, game.height, (i % 4) * cw, Math.floor(i / 4) * ch, cw, ch);
          notes.push(me.reach.toFixed(2));
          if (n < 8) setTimeout(grab, 55);
          else {
            // wide shot: you out of the way, their offense live, our AI defenders deny
            clearInterval(hold);
            // (2v2, half court: their offense and our defense in front of the fixed Broadcast view)
            g.trackCamera(null);
            g.startMode('2v2', 0);
            const t2 = g.team;
            t2.players.forEach((x) => (x.p.hasBall = false));
            const h2 = t2.players.find((x) => x.team === 1 && x.slot === 0);
            h2.p.hasBall = true;
            Object.assign(t2.game, { offense: 1, needsClear: false, clock: 12 });
            g.setView(1);
            const park2 = setInterval(() => {
              me.placeAt(-6.8, 6.5, 0);
              h2.p.placeAt(1.5, 2.5, Math.PI);
              h2.ai.think = 9;
              h2.ai.action = 'none';
            }, 16);
            setTimeout(() => {
              requestAnimationFrame(() => {
                clearInterval(park2);
                ctx.drawImage(game, 0, 0, game.width, game.height, 0, 2 * ch, sheet.width, 2 * ch);
                const denies = t2.players.filter((x) => x.team === 0 && !x.isYou).map((x) => `${x.name} deny=${x.p.deny}`);
                document.getElementById('info').textContent = `reach progress left: ${notes.join(' ')}; ${denies.join(', ')}`;
                document.body.appendChild(sheet);
              });
            }, 1500);
          }
        });
      grab();
    }, 600);
  }, 1200);
  return 1;
})();
