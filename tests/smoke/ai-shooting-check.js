// Electron smoke script for AI shooting: a team game (window.__teamMode, default 2v2) where you stand
// still (passing the ball away whenever you get it) and the AI plays for STREETBALL_SMOKE_WAIT ms. #info gets, per team: jump shots taken,
// greens, made, and layups / dunks taken and made. Run with STREETBALL_SMOKE_WAIT=90000.
(() => {
  const g = window.__streetball;
  g.input.active = true;
  g.startMode(window.__teamMode || '2v2', 0);
  const report = () => {
    const c = g.team.counts;
    const side = (i) => `jumpers ${c.jumpersMade[i]}/${c.jumpers[i]} (greens ${c.greens[i]}), finishes ${c.finishesMade[i]}/${c.finishes[i]}`;
    document.getElementById('info').textContent = `your team (AI mates + you idle): ${side(0)}; their team: ${side(1)}; score ${g.team.game.score.join('-')}`;
  };
  setInterval(report, 500);
  // whenever you have the ball, pass it to a teammate (so the AI does all the playing)
  setInterval(() => {
    if (g.player.hasBall && !g.team.dead) {
      g.input.pass = true;
      requestAnimationFrame(() => requestAnimationFrame(() => (g.input.pass = false)));
    }
  }, 400);
  return 1;
})();
