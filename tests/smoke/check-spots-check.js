// Electron smoke script for half-court dead balls (2v2): their guard steps out, and you hold the stick
// hard toward a corner the whole time. Everyone, you too, should walk to their starting spot on their
// own (you shouldn't go where the stick says), and the inbound should wait until they're all there.
// #info: the phases with times, where you ended up, each player's distance from their spot when the
// inbound was set, and who caught it. Run with STREETBALL_SMOKE_WAIT=12000.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true;
  g.startMode('2v2', 0);
  const me = g.player;
  const notes = [];
  setTimeout(() => {
    const t = g.team;
    t.players.forEach((x) => (x.p.hasBall = false));
    const sg = t.players.find((x) => x.team === 1 && x.slot === 0);
    t.game.offense = 1;
    sg.p.placeAt(7.3, 1.0, Math.PI / 2);
    sg.p.hasBall = true;
    setTimeout(() => sg.p.placeAt(7.8, 1.0, Math.PI / 2), 300);
    // you start away from the ball, so your teammate takes it out and you're a receiver
    me.placeAt(-5, 4, Math.PI);
    const mate = t.players.find((x) => x.team === 0 && !x.isYou);
    mate.p.placeAt(5, 1, Math.PI);
    // you push the stick toward the far left corner the whole time
    inp.forward = -1;
    inp.right = -1;
    const t0 = performance.now();
    let last = '';
    let atSet = null;
    const watch = setInterval(() => {
      const d = t.dead;
      const ph = d ? d.phase : 'live';
      if (ph !== last) {
        notes.push(`${((performance.now() - t0) / 1000).toFixed(1)}s ${ph}`);
        last = ph;
      }
      if (d && d.phase === 'set' && !atSet && !(d.waited > 0 && d.t <= d.waited)) {
        atSet = `${t.players.map((x) => `${x.name} ${(x.p.deadDist ?? 0).toFixed(2)}`).join(', ')}; inbounder ${d.inb.name}; you at (${me.pos.x.toFixed(1)}, ${me.pos.z.toFixed(1)})`;
      }
    }, 30);
    setTimeout(() => {
      clearInterval(watch);
      inp.forward = 0;
      inp.right = 0;
      const holder = t.players.find((x) => x.p.hasBall);
      document.getElementById('info').textContent = `phases: ${notes.join(', ')}; you ended at (${me.pos.x.toFixed(1)}, ${me.pos.z.toFixed(1)}) with the stick held toward (-7.5, 7); distances when the inbound went: ${atSet || '-'}; ball now: ${holder ? holder.name : 'loose / in the air'}`;
    }, 10500);
  }, 1300);
  return 1;
})();
