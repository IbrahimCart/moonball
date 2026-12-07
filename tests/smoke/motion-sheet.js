// Electron smoke script: a contact sheet of the player in motion, for judging animation.
// Freestyle, you dribble: jog right, cut back left, stop, then sprint right. A camera tracks you from
// the side; every ~90 ms a frame of the game canvas is copied into a 4x4 grid shown over the page
// before the screenshot. Set window.__sheetNoBall = true to run without the ball.
// Run with STREETBALL_SMOKE_WAIT=4200.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true;
  g.startMode('freestyle');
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
  let n = 0;
  const plan = [
    [0, { forward: 0, right: 1, sprint: false }],
    [800, { forward: 0, right: -1, sprint: false }],
    [1350, { forward: 0, right: 0, sprint: false }],
    [1800, { forward: 0, right: 1, sprint: true }],
  ];
  setTimeout(() => {
    me.placeAt(-5, 4, Math.PI / 2);
    if (window.__sheetNoBall) {
      me.hasBall = false;
      g.ball.p = { x: 8, y: 0.2, z: 6 };
    }
    g.trackCamera([0, 1.15, 3.4]); // from the side: the run goes across the picture
    const t0 = performance.now();
    for (const [at, v] of plan) setTimeout(() => Object.assign(inp, v), at);
    const grab = () => {
      // (copy the frame right after the game drew it, in the same animation frame)
      requestAnimationFrame(() => {
        const i = n++;
        const sx = game.width * 0.3;
        const sw = game.width * 0.4;
        ctx.drawImage(game, sx, 0, sw, game.height, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch);
        ctx.fillStyle = '#fff';
        ctx.font = '22px sans-serif';
        ctx.fillText(`${Math.round(performance.now() - t0)} ms`, (i % cols) * cw + 8, Math.floor(i / cols) * ch + 26);
        if (n < cols * rows) setTimeout(grab, 150);
        else {
          inp.forward = inp.right = 0;
          document.body.appendChild(sheet);
        }
      });
    };
    grab();
  }, 300);
  return 1;
})();
