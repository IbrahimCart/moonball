// Electron smoke script for dead balls and inbounds. 3v3 (full court) as the Center: you dunk, the
// whistle blows, and the other team should walk to the ball, carry it out past the baseline and
// pass it in. 8 frames ~0.75 s apart from the basket (Broadcast view), then #info: the phases with
// times, who took it out, where they stood (out of bounds?), and who caught the inbound.
// Set STREETBALL_SMOKE_MODE='2v2-out' for the other case: in 2v2 their player steps out on the
// sideline and your team inbounds it there. Run with STREETBALL_SMOKE_WAIT=9000.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true;
  const outCase = (window.__smokeMode || '') === '2v2-out';
  g.startMode(outCase ? '2v2' : '3v3', outCase ? 0 : 2);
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
    g.setView(1);
    t.players.forEach((x) => (x.p.hasBall = false));
    t.game.needsClear = false;
    if (outCase) {
      // their guard has it and walks out over the right sideline
      const sg = t.players.find((x) => x.team === 1 && x.slot === 0);
      t.game.offense = 1;
      sg.p.placeAt(7.3, 1.0, Math.PI / 2);
      sg.p.hasBall = true;
      setTimeout(() => sg.p.placeAt(7.8, 1.0, Math.PI / 2), 300);
    } else {
      t.game.offense = 0;
      me.placeAt(0.3, -4.3, Math.PI);
      me.hasBall = true;
      setTimeout(() => {
        inp.shootDown = true;
        requestAnimationFrame(() => requestAnimationFrame(() => (inp.shootDown = false)));
      }, 200);
    }
    const t0 = performance.now();
    let last = '';
    let inb = null;
    let spotOut = null;
    const watch = setInterval(() => {
      const d = t.dead;
      const ph = d ? d.phase : 'live';
      if (d && d.inb) inb = d.inb;
      if (d && d.phase === 'set' && spotOut == null) spotOut = `${inb.name} at (${inb.p.pos.x.toFixed(1)}, ${inb.p.pos.z.toFixed(1)}) line ${d.spot.line}`;
      if (ph !== last) {
        const at = inb ? ` [${inb.p.pos.x.toFixed(1)},${inb.p.pos.z.toFixed(1)} ball ${g.ball.p.x.toFixed(1)},${g.ball.p.z.toFixed(1)}${d ? ` spot ${d.spot.x.toFixed(1)},${d.spot.z.toFixed(1)}` : ''}]` : '';
        notes.push(`${((performance.now() - t0) / 1000).toFixed(1)}s ${ph}${at}`);
        last = ph;
      }
    }, 50);
    let n = 0;
    let started = false;
    const grab = () =>
      requestAnimationFrame(() => {
        if (!started && !t.dead) return setTimeout(grab, 40);
        started = true;
        const i = n++;
        ctx.drawImage(game, 0, 0, game.width, game.height, (i % 4) * cw, Math.floor(i / 4) * ch, cw, ch);
        if (n < 8) setTimeout(grab, 750);
        else
          setTimeout(() => {
            clearInterval(watch);
            const holder = t.players.find((x) => x.p.hasBall);
            document.getElementById('info').textContent = `phases: ${notes.join(', ')}; end ${inb ? inb.p.pos.x.toFixed(1) + ',' + inb.p.pos.z.toFixed(1) : '-'} ${t.dead ? t.dead.phase : 'live'}; took it out: ${spotOut || (inb ? inb.name : 'nobody')}; ball now: ${holder ? holder.name : 'loose'}; offense ${t.game.offense}; score ${t.game.score.join('-')}`;
            document.body.appendChild(sheet);
          }, 1500);
      });
    grab();
  }, 1300);
  return 1;
})();
