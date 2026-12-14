// Electron smoke script for the HUD layout: 2v2, you shoot a jump shot from about 6 m released in the
// green, and the screenshot is taken while the shot feedback (top), your stats (top right) and the score
// box (bottom right) are showing. #info gets the text of each. Run with STREETBALL_SMOKE_WAIT=4200.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true;
  g.startMode('2v2', 0);
  const me = g.player;
  setTimeout(() => {
    const t = g.team;
    t.players.forEach((x) => (x.p.hasBall = false));
    // everyone else stays out of the way, so the shot is open and goes in
    const park = setInterval(() => t.players.forEach((x, i) => !x.isYou && x.p.placeAt(i % 2 ? -6 : 6, 5.5)), 16);
    setTimeout(() => clearInterval(park), 3600);
    me.placeAt(1.5, 0.4, Math.PI);
    me.hasBall = true;
    Object.assign(t.game, { offense: 0, needsClear: false });
    setTimeout(() => {
      inp.shootDown = true;
      requestAnimationFrame(() => requestAnimationFrame(() => (inp.shootDown = false)));
      let released = false;
      const watch = () => {
        const m = me.meter();
        if (!released && m != null && m >= 0.82) {
          released = true;
          inp.shootUp = true;
          requestAnimationFrame(() => requestAnimationFrame(() => (inp.shootUp = false)));
        }
        if (!released) requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
      setTimeout(() => {
        const txt = (id) => document.getElementById(id).innerText.replace(/\s+/g, ' ').trim();
        document.getElementById('info').textContent = `top: ${txt('contest')} | stats: ${txt('score')} | box: ${txt('teambox')}`;
      }, 2600);
    }, 400);
  }, 1300);
  return 1;
})();
