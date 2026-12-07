// Electron smoke script: frames of a jump shot from the side (Freestyle, 4 m from the rim), released
// when the meter reaches the middle of the green. 16 frames ~60 ms apart from the press; #info gets
// the jump height and meter at each frame, the release, and whether it went in.
// Run with STREETBALL_SMOKE_WAIT=4200.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true;
  g.startMode('freestyle');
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
    me.placeAt(0, -1.4, Math.PI);
    me.hasBall = true;
    g.trackCamera([3.0, 1.3, 0.2]);
    setTimeout(() => {
      g.ball.scored = false;
      inp.shootDown = true;
      requestAnimationFrame(() => requestAnimationFrame(() => (inp.shootDown = false)));
      let released = false;
      const watch = () => {
        const m = me.meter();
        if (!released && m != null && m >= 0.82) {
          released = true;
          notes.push(`RELEASE jump ${me.jump.toFixed(2)}`);
          inp.shootUp = true;
          requestAnimationFrame(() => requestAnimationFrame(() => (inp.shootUp = false)));
        }
        if (!released) requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
      let n = 0;
      const grab = () =>
        requestAnimationFrame(() => {
          const i = n++;
          ctx.drawImage(game, game.width * 0.3, 0, game.width * 0.4, game.height, (i % 4) * cw, Math.floor(i / 4) * ch, cw, ch);
          const m = me.meter();
          notes.push(`${(me.jump).toFixed(2)}${m != null ? '@' + m.toFixed(2) : ''}`);
          if (n < 16) setTimeout(grab, 55);
          else
            setTimeout(() => {
              document.getElementById('info').textContent = `jump(m)@meter per frame: ${notes.join(' ')}; grade ${me.lastShot?.grade}; in=${g.ball.scored}`;
              document.body.appendChild(sheet);
            }, 900);
        });
      grab();
    }, 500);
  }, 600);
  return 1;
})();
