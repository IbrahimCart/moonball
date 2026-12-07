// Electron smoke script for box-outs: 2v2 as the Shooting Guard (you're parked out of the way).
// Their SG shoots from the top; their Center starts under the rim and our AI Center starts on the
// wrong side of him (further from the rim). While the shot is up, our Center should box out: get
// between his man and the rim, facing the rim. 8 frames from the side, then #info: per frame whether
// he's boxing out and who is nearer the rim, and who got the rebound. Run with STREETBALL_SMOKE_WAIT=6000.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true;
  g.startMode('2v2', 0);
  const me = g.player;
  const game = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  const sheet = document.createElement('canvas');
  sheet.width = game.width;
  sheet.height = game.height;
  Object.assign(sheet.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', zIndex: 50, background: '#000' });
  const ctx = sheet.getContext('2d');
  const cw = sheet.width / 4;
  const ch = sheet.height / 2;
  const notes = [];
  setTimeout(() => {
    const t = g.team;
    const sg = t.players.find((x) => x.team === 1 && x.slot === 0);
    const theirC = t.players.find((x) => x.team === 1 && x.slot === 1);
    const ourC = t.players.find((x) => x.team === 0 && x.slot === 1);
    t.players.forEach((x) => (x.p.hasBall = false));
    Object.assign(t.game, { offense: 1, needsClear: false, clock: 12 });
    sg.p.placeAt(0, 1.2, Math.PI);
    sg.p.hasBall = true;
    theirC.p.placeAt(1.0, -3.9, Math.PI);
    ourC.p.placeAt(1.3, -2.9, Math.PI);
    const park = setInterval(() => me.placeAt(-6.8, 6.5, 0), 16);
    g.setView(1); // Broadcast: looks down the court at the hoop
    const rim = { x: 0, z: -5.425 };
    const d = (p) => Math.hypot(p.pos.x - rim.x, p.pos.z - rim.z);
    // the SG shoots now
    sg.ai.action = 'shoot';
    sg.ai.think = 0.5;
    let n = 0;
    let started = false;
    const grab = () =>
      requestAnimationFrame(() => {
        if (!started && !sg.p.hasBall) started = true;
        if (!started) return setTimeout(grab, 30);
        const i = n++;
        ctx.drawImage(game, game.width * 0.25, game.height * 0.25, game.width * 0.5, game.height * 0.6, (i % 4) * cw, Math.floor(i / 4) * ch, cw, ch);
        notes.push(`${ourC.p.boxOut ? 'BOX' : '-'} ${d(ourC.p) < d(theirC.p) ? 'inside' : 'outside'}`);
        if (n < 8) setTimeout(grab, 110);
        else
          setTimeout(() => {
            clearInterval(park);
            const holder = t.players.find((x) => x.p.hasBall);
            document.getElementById('info').textContent = `our C per frame: ${notes.join(', ')}; rebound/ball: ${holder ? holder.name : 'loose'}; score ${t.game.score.join('-')}`;
            document.body.appendChild(sheet);
          }, 1200);
      });
    grab();
  }, 1300);
  return 1;
})();
