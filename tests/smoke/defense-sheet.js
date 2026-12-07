// Electron smoke script: a contact sheet of a defender sliding. 3v3, everyone parked except you and
// the opponent who guards you; you dribble left, right and left again at the top of the key while
// the camera looks from behind you, so the defender (between you and the hoop) faces the camera.
// Every ~150 ms a frame is copied into a 4x4 grid shown before the screenshot; #info gets the
// defender's facing error (degrees from facing you) and speed at each frame.
// Run with STREETBALL_SMOKE_WAIT=4200.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true;
  g.startMode('3v3', 0);
  const me = g.player;
  const game = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  const cols = 4;
  const rows = 4;
  const sheet = document.createElement('canvas');
  sheet.width = game.width;
  sheet.height = game.height;
  Object.assign(sheet.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', zIndex: 50, background: '#000' });
  const ctx = sheet.getContext('2d');
  const cw = sheet.width / cols;
  const ch = sheet.height / rows;
  const notes = [];
  let n = 0;
  setTimeout(() => {
    const t = g.team;
    const def = t.players.find((x) => x.team === 1 && x.slot === 0); // guards you (you play the PG, slot 0)
    const park = setInterval(() => t.players.forEach((x, i) => x !== def && !x.isYou && x.p.placeAt(i % 2 ? 6.5 : -6.5, 6)), 100);
    me.placeAt(0, 1.5, Math.PI);
    t.game.clock = 24;
    g.trackCamera([0, 2.4, 4.8]);
    const t0 = performance.now();
    const plan = [[0, -1], [900, 1], [1800, -1]];
    for (const [at, r] of plan) setTimeout(() => (inp.right = r * 0.55), at);
    const grab = () => {
      requestAnimationFrame(() => {
        const i = n++;
        const sx = game.width * 0.2;
        const sw = game.width * 0.6;
        ctx.drawImage(game, sx, 0, sw, game.height, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch);
        ctx.fillStyle = '#fff';
        ctx.font = '22px sans-serif';
        ctx.fillText(`${Math.round(performance.now() - t0)} ms`, (i % cols) * cw + 8, Math.floor(i / cols) * ch + 26);
        const want = Math.atan2(me.pos.x - def.p.pos.x, me.pos.z - def.p.pos.z);
        const err = Math.abs(Math.atan2(Math.sin(want - def.p.facing), Math.cos(want - def.p.facing))) * 57.3;
        notes.push(`${Math.round(err)}°/${Math.hypot(def.p.vel.x, def.p.vel.z).toFixed(1)}`);
        if (n < cols * rows) setTimeout(grab, 150);
        else {
          inp.right = 0;
          clearInterval(park);
          document.getElementById('info').textContent = `defender facing error / speed: ${notes.join(' ')}`;
          document.body.appendChild(sheet);
        }
      });
    };
    grab();
  }, 1200);
  return 1;
})();
